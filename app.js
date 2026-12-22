const STORAGE_KEY = "tabungin_data_v2";
const SESSION_KEY = "tabungin_session_v2";
const PREFS_KEY = "tabungin_prefs_v2";

let appData = {
  targets: [],
  transactions: []
};

let prefs = {
  darkMode: false,
  hideBalance: false
};

let currentUser = null;
let deferredInstallPrompt = null;
let modalCloseTimer = null;

function formatRupiah(amount) {
  return "Rp " + Number(amount || 0).toLocaleString("id-ID");
}

function displayMoney(amount) {
  return prefs.hideBalance ? "Rp •••••••" : formatRupiah(amount);
}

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

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

function getInitials(name) {
  const parts = String(name || "TB").trim().split(/\s+/);
  return ((parts[0]?.[0] || "") + (parts[1]?.[0] || parts[0]?.[1] || "")).toUpperCase() || "TB";
}

function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) prefs = { ...prefs, ...JSON.parse(raw) };
  } catch (e) {}
}

function savePrefs() {
  localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
}

function applyPrefs() {
  document.body.classList.toggle("dark", Boolean(prefs.darkMode));
  document.getElementById("icon-moon").classList.toggle("hidden", Boolean(prefs.darkMode));
  document.getElementById("icon-sun").classList.toggle("hidden", !prefs.darkMode);

  document.getElementById("icon-eye-open").classList.toggle("hidden", Boolean(prefs.hideBalance));
  document.getElementById("icon-eye-off").classList.toggle("hidden", !prefs.hideBalance);
}

function loadSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
    if (raw) currentUser = JSON.parse(raw);
  } catch (e) {}
}

function saveSession(user, remember) {
  currentUser = user;
  localStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(SESSION_KEY);
  const storage = remember ? localStorage : sessionStorage;
  storage.setItem(SESSION_KEY, JSON.stringify(user));
}

function clearSession() {
  currentUser = null;
  localStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(SESSION_KEY);
}

function syncAuthScreen() {
  const authScreen = document.getElementById("auth-screen");
  const appShell = document.getElementById("app-shell");

  if (!currentUser) {
    authScreen.classList.remove("hidden");
    appShell.classList.add("hidden");
    return;
  }

  authScreen.classList.add("hidden");
  appShell.classList.remove("hidden");

  const initials = getInitials(currentUser.name);
  document.getElementById("user-greeting").textContent = `Halo, ${currentUser.name} 👋`;
  document.getElementById("user-provider-badge").textContent = currentUser.providerLabel || "Mode Offline";
  document.getElementById("user-avatar").textContent = initials;
  document.getElementById("profile-avatar-lg").textContent = initials;
  document.getElementById("profile-name").textContent = currentUser.name;
  document.getElementById("profile-email").textContent = currentUser.email || "mode-offline@tabungin.local";
}

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.targets) && Array.isArray(parsed.transactions)) {
        appData = parsed;
        return;
      }
    }
    // Migrasi data v1 jika ada
    const legacy = localStorage.getItem("tabungin_data_v1");
    if (legacy) {
      const parsedLegacy = JSON.parse(legacy);
      if (Array.isArray(parsedLegacy.targets) && Array.isArray(parsedLegacy.transactions)) {
        appData = parsedLegacy;
        saveData();
      }
    }
  } catch (err) {
    console.error("Gagal membaca data:", err);
  }
}

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
}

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

// Kalkulator Estimasi Nabung Otomatis
function buildEstimatorHtml(target) {
  const remaining = Math.max(0, target.goal - target.current);
  if (remaining === 0) {
    return `<div class="estimator-box"><strong>Target tercapai!</strong> Celengan sudah penuh.</div>`;
  }
  if (!target.deadline) return "";

  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const due = new Date(target.deadline + "T00:00:00");
  const diffDays = Math.ceil((due - now) / (1000 * 60 * 60 * 24));

  if (diffDays <= 0) {
    return `<div class="estimator-box">Tenggat terlewati &bull; Sisa <strong>${displayMoney(remaining)}</strong></div>`;
  }

  const daily = Math.ceil(remaining / diffDays);
  const weekly = Math.ceil(remaining / Math.max(1, diffDays / 7));

  return `
    <div class="estimator-box">
      Target tercapai dalam <strong>${diffDays} hari</strong> &bull; Rekomendasi: <strong>${displayMoney(daily)}/hari</strong> (${displayMoney(weekly)}/minggu)
    </div>
  `;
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

  document.getElementById("user-avatar").addEventListener("click", () => {
    document.querySelector('.nav-item[data-target="view-backup"]').click();
  });
}

// Modal Controls
function openModal(id) {
  const modal = document.getElementById(id);
  clearTimeout(modalCloseTimer);
  modal.classList.remove("hidden");
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      modal.classList.add("open");
    });
  });
}

function closeModal(id) {
  const modal = document.getElementById(id);
  modal.classList.remove("open");
  clearTimeout(modalCloseTimer);
  modalCloseTimer = setTimeout(() => {
    modal.classList.add("hidden");
  }, 250);
}

function initModals() {
  document.querySelectorAll("[data-close]").forEach((el) => {
    el.addEventListener("click", () => closeModal(el.dataset.close));
  });
}

// Render Targets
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
    if (t.current >= t.goal) completedCount++;
    else activeCount++;
  });

  totalBalanceEl.textContent = displayMoney(totalBalance);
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
            <span class="current-amt">${displayMoney(t.current)}</span>
            <span class="goal-amt">Target: ${displayMoney(t.goal)}</span>
          </div>

          <div class="progress-track">
            <div class="progress-fill" style="width: ${pctDisplay}%"></div>
          </div>

          <div class="progress-meta">
            <span>${pctDisplay}% terkumpul</span>
            <span>${isDone ? "Selamat!" : "Kurang " + displayMoney(remaining)}</span>
          </div>

          ${buildEstimatorHtml(t)}

          <div class="target-actions">
            <button class="btn btn-sm btn-deposit" type="button" onclick="openTxModal('${t.id}', 'in')">+ Tabung</button>
            <button class="btn btn-sm btn-withdraw" type="button" onclick="openTxModal('${t.id}', 'out')">- Tarik</button>
          </div>
        </article>
      `;
    })
    .join("");
}

// Statistik & Grafik Ringkas Bulan Ini + 4 Minggu Terakhir
function renderStats() {
  const now = new Date();
  const curMonth = now.getMonth();
  const curYear = now.getFullYear();

  let monthIn = 0;
  let monthOut = 0;

  const buckets = [
    { label: "Mgg 1", inAmt: 0, outAmt: 0 },
    { label: "Mgg 2", inAmt: 0, outAmt: 0 },
    { label: "Mgg 3", inAmt: 0, outAmt: 0 },
    { label: "Mgg 4+", inAmt: 0, outAmt: 0 }
  ];

  appData.transactions.forEach((tx) => {
    const d = new Date(tx.createdAt);
    if (d.getMonth() === curMonth && d.getFullYear() === curYear) {
      if (tx.type === "in") monthIn += tx.amount;
      else monthOut += tx.amount;

      const idx = Math.min(3, Math.floor((d.getDate() - 1) / 7));
      if (tx.type === "in") buckets[idx].inAmt += tx.amount;
      else buckets[idx].outAmt += tx.amount;
    }
  });

  document.getElementById("stat-month-in").textContent = displayMoney(monthIn);
  document.getElementById("stat-month-out").textContent = displayMoney(monthOut);

  const maxVal = Math.max(
    1,
    ...buckets.flatMap((b) => [b.inAmt, b.outAmt])
  );

  document.getElementById("stats-chart").innerHTML = buckets
    .map((b) => {
      const inPct = Math.round((b.inAmt / maxVal) * 100);
      const outPct = Math.round((b.outAmt / maxVal) * 100);
      return `
        <div class="chart-row">
          <span class="chart-label">${b.label}</span>
          <div class="chart-bars">
            <div class="chart-bar in" style="width:${inPct}%"></div>
            <div class="chart-bar out" style="width:${outPct}%"></div>
          </div>
          <span class="chart-val">${prefs.hideBalance ? "•••" : "+" + Math.round(b.inAmt / 1000) + "k"}</span>
        </div>
      `;
    })
    .join("");
}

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
            ${isDeposit ? "+" : "-"}${displayMoney(tx.amount)}
          </div>
        </div>
      `;
    })
    .join("");
}

function renderAll() {
  renderTargets();
  renderStats();
  renderHistoryFilter();
  renderHistory();
}

// Auth Handlers
document.getElementById("form-login").addEventListener("submit", (e) => {
  e.preventDefault();
  const nameInput = document.getElementById("auth-name").value.trim();
  const email = document.getElementById("auth-email").value.trim();
  const remember = document.getElementById("auth-remember").checked;
  const derivedName = nameInput || email.split("@")[0] || "Pengguna";

  saveSession({
    name: derivedName,
    email,
    providerLabel: "Email Lokal"
  }, remember);
  syncAuthScreen();
  showToast(`Selamat datang, ${derivedName}!`);
});

document.getElementById("btn-login-google").addEventListener("click", () => {
  saveSession({
    name: "Difa",
    email: "difa.google@tabungin.local",
    providerLabel: "Google (Lokal)"
  }, true);
  syncAuthScreen();
  showToast("Masuk dengan Google (Lokal)");
});

document.getElementById("btn-login-facebook").addEventListener("click", () => {
  saveSession({
    name: "Difa",
    email: "difa.fb@tabungin.local",
    providerLabel: "Facebook (Lokal)"
  }, true);
  syncAuthScreen();
  showToast("Masuk dengan Facebook (Lokal)");
});

document.getElementById("btn-guest-mode").addEventListener("click", () => {
  saveSession({
    name: "Tamu",
    email: "tamu@tabungin.local",
    providerLabel: "Mode Tamu"
  }, true);
  syncAuthScreen();
  showToast("Mode Tamu aktif");
});

document.getElementById("btn-logout").addEventListener("click", () => {
  clearSession();
  syncAuthScreen();
  showToast("Anda telah keluar");
});

// Dark Mode & Hide Saldo
document.getElementById("btn-toggle-theme").addEventListener("click", () => {
  prefs.darkMode = !prefs.darkMode;
  savePrefs();
  applyPrefs();
  showToast(prefs.darkMode ? "Mode Gelap aktif" : "Mode Terang aktif");
});

document.getElementById("btn-toggle-balance").addEventListener("click", () => {
  prefs.hideBalance = !prefs.hideBalance;
  savePrefs();
  applyPrefs();
  renderAll();
});

// Target CRUD
document.getElementById("btn-open-target-modal").addEventListener("click", () => {
  document.getElementById("modal-target-title").textContent = "Target Tabungan Baru";
  document.getElementById("target-id").value = "";
  document.getElementById("target-name").value = "";
  document.getElementById("target-goal").value = "";
  document.getElementById("target-deadline").value = "";
  openModal("modal-target");
});

window.editTarget = function (id) {
  const target = appData.targets.find((t) => t.id === id);
  if (!target) return;

  document.getElementById("modal-target-title").textContent = "Edit Target";
  document.getElementById("target-id").value = target.id;
  document.getElementById("target-name").value = target.name;
  document.getElementById("target-goal").value = target.goal;
  document.getElementById("target-deadline").value = target.deadline || "";
  openModal("modal-target");
};

window.deleteTarget = function (id) {
  const target = appData.targets.find((t) => t.id === id);
  if (!target) return;
  if (!confirm(`Hapus target "${target.name}"? Riwayat transaksi tetap tersimpan.`)) return;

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
  const deadline = document.getElementById("target-deadline").value || "";

  if (!name || !goal || goal <= 0) return;

  if (id) {
    const target = appData.targets.find((t) => t.id === id);
    if (target) {
      target.name = name;
      target.goal = goal;
      target.deadline = deadline;
      showToast("Target diperbarui");
    }
  } else {
    appData.targets.push({
      id: "tgt_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
      name,
      goal,
      deadline,
      current: 0,
      createdAt: new Date().toISOString()
    });
    showToast("Target baru dibuat");
  }

  saveData();
  renderAll();
  closeModal("modal-target");
});

// Transaksi
window.openTxModal = function (targetId, type) {
  const target = appData.targets.find((t) => t.id === targetId);
  if (!target) return;

  const isDeposit = type === "in";
  document.getElementById("modal-tx-title").textContent = isDeposit ? "Tambah Tabungan (+)" : "Tarik Tabungan (-)";
  document.getElementById("tx-target-id").value = target.id;
  document.getElementById("tx-type").value = type;
  document.getElementById("tx-target-info").textContent =
    `${target.name} • Saldo: ${displayMoney(target.current)}`;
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

  appData.transactions.push({  appData.transactions.push({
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

document.getElementById("history-filter").addEventListener("change", renderHistory);

// Backup & Restore
document.getElementById("btn-export-data").addEventListener("click", () => {
  const payload = JSON.stringify({ user: currentUser, ...appData }, null, 2);
  const blob = new Blob([payload], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `tabungin-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast("File backup JSON diunduh");
});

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
        throw new Error("Format tidak valid");
      }
      if (!confirm("Data saat ini akan diganti dengan data dari file backup. Lanjutkan?")) return;

      appData = { targets: parsed.targets, transactions: parsed.transactions };
      saveData();
      renderAll();
      showToast("Data berhasil dipulihkan!");
    } catch (err) {
      alert("Gagal memulihkan data. Pastikan file JSON berasal dari Export Tabungin.");
    }
  };
  reader.readAsText(file);
});

document.getElementById("btn-reset-data").addEventListener("click", () => {
  if (!confirm("Yakin ingin menghapus SEMUA target dan riwayat tabungan?")) return;
  appData = { targets: [], transactions: [] };
  saveData();
  renderAll();
  showToast("Semua data telah direset");
});

// PWA Install & Service Worker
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

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch((err) => {
      console.error("Gagal mendaftarkan Service Worker:", err);
    });
  });
}

// Init
loadPrefs();
applyPrefs();
loadSession();
syncAuthScreen();
loadData();
initNavigation();
initModals();
renderAll();

    id: "tx_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
    targetId: target.id,
    targetName: target.name,
    type,
    amount,
    note,
    createdAt: 
