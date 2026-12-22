const STORAGE_KEY = "tabungin_data_v1";

let appData = {
  targets: [],
  transactions: []
};

let deferredInstallPrompt = null;

// Format Rupiah
function formatRupiah(amount) {
  return "Rp " + Number(amount || 0).toLocaleString("id-ID");
}

// Format Tanggal Indonesia
function formatDateTime(isoString) {
  const date = new Date(isoString);
  return date.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

// Hindari XSS pada teks input pengguna
function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

// Simpan & Muat Data dari localStorage
function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.targets) && Array.isArray(parsed.transactions)) {
        appData = parsed;
      }
    }
  } catch (err) {
    console.error("Gagal membaca data:", err);
  }
}

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
}

// Notifikasi Toast
let toastTimer = null;
function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.add("hidden");
  }, 2400);
}

// Navigasi Bottom Tab
function initNavigation() {
  const navItems = document.querySelectorAll(".nav-item");
  const views = document.querySelectorAll(".view");

  navItems.forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetId = btn.dataset.target;
      navItems.forEach((i) => i.classList.remove("active"));
      views.forEach((v) => v.classList.remove("active"));

      btn.classList.add("active");
      document.getElementById(targetId).classList.add("active");
    });
  });
}

// Modal Controls
function openModal(id) {
  document.getElementById(id).classList.remove("hidden");
}

function closeModal(id) {
  document.getElementById(id).classList.add("hidden");
}

function initModals() {
  document.querySelectorAll("[data-close]").forEach((el) => {
    el.addEventListener("click", () => {
      closeModal(el.dataset.close);
    });
  });
}

// Render Dashboard & Daftar Target
function renderTargets() {
  const totalBalanceEl = document.getElementById("total-balance");
  const activeCountEl = document.getElementById("active-targets-count");
  const completedCountEl = document.getElementById("completed-targets-count");
  const listEl = document.getElementById("targets-list");

  let totalBalance = 0;
  let activeCount = 0;
  let completedCount = 0;

  appData.targets.forEach((t) => {
    totalBalance += t.current;
    if (t.current >= t.goal) {
      completedCount++;
    } else {
      activeCount++;
    }
  });

  totalBalanceEl.textContent = formatRupiah(totalBalance);
  activeCountEl.textContent = activeCount;
  completedCountEl.textContent = completedCount;

  if (appData.targets.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state">
        <p>Belum ada celengan/target tabungan.<br>Ketuk <strong>+ Target Baru</strong> untuk mulai menabung.</p>
      </div>
    `;
    return;
  }

  listEl.innerHTML = appData.targets
    .map((t) => {
      const pctRaw = t.goal > 0 ? (t.current / t.goal) * 100 : 0;
      const pctDisplay = Math.min(100, Math.round(pctRaw * 10) / 10);
      const isDone = t.current >= t.goal;
      const remaining = Math.max(0, t.goal - t.current);

      return `
        <article class="target-card">
          <div class="target-top">
            <div>
              <div class="target-name">${escapeHtml(t.name)}</div>
              <span class="target-status ${isDone ? "status-done" : "status-ongoing"}">
                ${isDone ? "Tercapai" : "Berjalan"}
              </span>
            </div>
            <div class="target-menu">
              <button class="icon-btn" type="button" title="Edit Target" onclick="editTarget('${t.id}')">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                </svg>
              </button>
              <button class="icon-btn delete" type="button" title="Hapus Target" onclick="deleteTarget('${t.id}')">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="3 6 5 6 21 6"></polyline>
                  <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
                  <path d="M10 11v6"></path>
                  <path d="M14 11v6"></path>
                  <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path>
                </svg>
              </button>
            </div>
          </div>

          <div class="target-amounts">
            <span class="current-amt">${formatRupiah(t.current)}</span>
            <span class="goal-amt">Target: ${formatRupiah(t.goal)}</span>
          </div>

          <div class="progress-track">
            <div class="progress-fill" style="width: ${pctDisplay}%"></div>
          </div>

          <div class="progress-meta">
            <span>${pctDisplay}% terkumpul</span>
            <span>${isDone ? "Selamat!" : "Kurang " + formatRupiah(remaining)}</span>
          </div>

          <div class="target-actions">
            <button class="btn btn-sm btn-deposit" type="button" onclick="openTxModal('${t.id}', 'in')">
              + Tabung
            </button>
            <button class="btn btn-sm btn-withdraw" type="button" onclick="openTxModal('${t.id}', 'out')">
              - Tarik
            </button>
          </div>
        </article>
      `;
    })
    .join("");
}

// Render Dropdown Filter & Riwayat Transaksi
function renderHistoryFilter() {
  const filterSelect = document.getElementById("history-filter");
  const currentVal = filterSelect.value;

  const options = ['<option value="all">Semua Target</option>'];
  appData.targets.forEach((t) => {
    options.push(`<option value="${t.id}">${escapeHtml(t.name)}</option>`);
  });
  filterSelect.innerHTML = options.join("");

  if (currentVal && [...filterSelect.options].some((o) => o.value === currentVal)) {
    filterSelect.value = currentVal;
  } else {
    filterSelect.value = "all";
  }
}

function renderHistory() {
  const filterVal = document.getElementById("history-filter").value;
  const historyEl = document.getElementById("history-list");

  const filtered = appData.transactions
    .filter((tx) => filterVal === "all" || tx.targetId === filterVal)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  if (filtered.length === 0) {
    historyEl.innerHTML = `
      <div class="empty-state">
        <p>Belum ada riwayat transaksi untuk filter ini.</p>
      </div>
    `;
    return;
  }

  historyEl.innerHTML = filtered
    .map((tx) => {
      const targetObj = appData.targets.find((t) => t.id === tx.targetId);
      const targetLabel = targetObj ? targetObj.name : tx.targetName || "Target Dihapus";
      const isDeposit = tx.type === "in";

      return `
        <div class="history-item">
          <div class="history-info">
            <div class="history-target">${escapeHtml(targetLabel)}</div>
            <div class="history-note">${escapeHtml(tx.note || (isDeposit ? "Setor tabungan" : "Tarik tabungan"))}</div>
            <div class="history-date">${formatDateTime(tx.createdAt)}</div>
          </div>
          <div class="history-amount ${isDeposit ? "amount-in" : "amount-out"}">
            ${isDeposit ? "+" : "-"}${formatRupiah(tx.amount)}
          </div>
        </div>
      `;
    })
    .join("");
}

function renderAll() {
  renderTargets();
  renderHistoryFilter();
  renderHistory();
}

// Tambah / Edit Target
document.getElementById("btn-open-target-modal").addEventListener("click", () => {
  document.getElementById("modal-target-title").textContent = "Target Tabungan Baru";
  document.getElementById("target-id").value = "";
  document.getElementById("target-name").value = "";
  document.getElementById("target-goal").value = "";
  openModal("modal-target");
});

window.editTarget = function (id) {
  const target = appData.targets.find((t) => t.id === id);
  if (!target) return;

  document.getElementById("modal-target-title").textContent = "Edit Target";
  document.getElementById("target-id").value = target.id;
  document.getElementById("target-name").value = target.name;
  document.getElementById("target-goal").value = target.goal;
  openModal("modal-target");
};

window.deleteTarget = function (id) {
  const target = appData.targets.find((t) => t.id === id);
  if (!target) return;

  const ok = confirm(`Hapus target "${target.name}"? Riwayat transaksi yang terkait tetap tersimpan.`);
  if (!ok) return;

  appData.targets = appData.targets.filter((t) => t.id !== id);
  saveData();
  renderAll();
  showToast("Target dihapus");
};

document.getElementById("form-target").addEventListener("submit", (e) => {
  e.preventDefault();
  const id = document.getElementById("target-id").value.trim();
  const name = document.getElementById("target-name").value.trim();
  const goal = Number(document.getElementById("target-goal").value);

  if (!name || !goal || goal <= 0) return;

  if (id) {
    const target = appData.targets.find((t) => t.id === id);
    if (target) {
      target.name = name;
      target.goal = goal;
      showToast("Target diperbarui");
    }
  } else {
    appData.targets.push({
      id: "tgt_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
      name,
      goal,
      current: 0,
      createdAt: new Date().toISOString()
    });
    showToast("Target baru dibuat");
  }

  saveData();
  renderAll();
  closeModal("modal-target");
});

// Transaksi Tabung & Tarik
window.openTxModal = function (targetId, type) {
  const target = appData.targets.find((t) => t.id === targetId);
  if (!target) return;

  const isDeposit = type === "in";
  document.getElementById("modal-tx-title").textContent = isDeposit ? "Tambah Tabungan (+)" : "Tarik Tabungan (-)";
  document.getElementById("tx-target-id").value = target.id;
  document.getElementById("tx-type").value = type;
  document.getElementById("tx-target-info").textContent =
    `${target.name} • Saldo saat ini: ${formatRupiah(target.current)}`;
  document.getElementById("tx-amount").value = "";
  document.getElementById("tx-note").value = "";

  const submitBtn = document.getElementById("btn-tx-submit");
  submitBtn.textContent = isDeposit ? "Simpan Tabungan" : "Tarik Dana";
  submitBtn.className = isDeposit ? "btn btn-primary" : "btn btn-danger";

  openModal("modal-tx");
};

document.getElementById("form-tx").addEventListener("submit", (e) => {
  e.preventDefault();
  const targetId = document.getElementById("tx-target-id").value;
  const type = document.getElementById("tx-type").value;
  const amount = Number(document.getElementById("tx-amount").value);
  const note = document.getElementById("tx-note").value.trim();

  const target = appData.targets.find((t) => t.id === targetId);
  if (!target || !amount || amount <= 0) return;

  if (type === "out" && amount > target.current) {
    alert("Saldo celengan tidak cukup untuk penarikan sebesar " + formatRupiah(amount));
    return;
  }

  target.current = type === "in" ? target.current + amount : target.current - amount;

  appData.transactions.push({
    id: "tx_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
    targetId: target.id,
    targetName: target.name,
    type,
    amount,
    note,
    createdAt: new Date().toISOString()
  });

  saveData();
  renderAll();
  closeModal("modal-tx");
  showToast(type === "in" ? "Tabungan ditambahkan!" : "Penarikan berhasil!");
});

// Filter Riwayat
document.getElementById("history-filter").addEventListener("change", renderHistory);

// Export Data (JSON)
document.getElementById("btn-export-data").addEventListener("click", () => {
  const payload = JSON.stringify(appData, null, 2);
  const blob = new Blob([payload], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const dateTag = new Date().toISOString().slice(0, 10);

  a.href = url;
  a.download = `tabungin-backup-${dateTag}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast("File backup JSON diunduh");
});

// Import Data (JSON)
const importInput = document.getElementById("input-import-file");
document.getElementById("btn-import-data").addEventListener("click", () => {
  importInput.value = "";
  importInput.click();
});

importInput.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function (ev) {
    try {
      const parsed = JSON.parse(ev.target.result);
      if (!Array.isArray(parsed.targets) || !Array.isArray(parsed.transactions)) {
        throw new Error("Format file tidak valid");
      }

      const ok = confirm("Data saat ini akan diganti dengan data dari file backup. Lanjutkan?");
      if (!ok) return;

      appData = parsed;
      saveData();
      renderAll();
      showToast("Data berhasil dipulihkan!");
    } catch (err) {
      alert("Gagal memulihkan data. Pastikan file JSON berasal dari Export Tabungin.");
    }
  };
  reader.readAsText(file);
});

// Reset Semua Data
document.getElementById("btn-reset-data").addEventListener("click", () => {
  const ok = confirm("Yakin ingin menghapus SEMUA target dan riwayat tabungan? Pastikan Anda sudah Export JSON terlebih dahulu.");
  if (!ok) return;

  appData = { targets: [], transactions: [] };
  saveData();
  renderAll();
  showToast("Semua data telah direset");
});

// PWA Install Prompt
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  document.getElementById("btn-install-pwa").classList.remove("hidden");
});

document.getElementById("btn-install-pwa").addEventListener("click", async () => {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  document.getElementById("btn-install-pwa").classList.add("hidden");
});

// Registrasi Service Worker
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((err) => {
      console.error("Gagal mendaftarkan Service Worker:", err);
    });
  });
}

// Inisialisasi Aplikasi
loadData();
initNavigation();
initModals();
renderAll();
