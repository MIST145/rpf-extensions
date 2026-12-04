// Popup: mostra o estado da conversão atual e o histórico.

const STORAGE_KEY = "activeConversions";
const HISTORY_KEY = "conversionHistory";

const statusEl = document.getElementById("current-status");
const historyListEl = document.getElementById("history-list");
const historyEmptyEl = document.getElementById("history-empty");
const clearHistoryBtn = document.getElementById("clear-history");

function formatTime(ts) {
  const d = new Date(ts);
  const now = Date.now();
  const diff = now - ts;
  if (diff < 60000) return "agora";
  if (diff < 3600000) return Math.floor(diff / 60000) + " min atrás";
  if (diff < 86400000) return Math.floor(diff / 3600000) + " h atrás";
  return d.toLocaleDateString();
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function renderCurrentStatus() {
  const tab = await getActiveTab();
  if (!tab || !tab.url) return;

  const pageUrl = tab.url.split("#")[0];
  const data = await chrome.storage.local.get(STORAGE_KEY);
  const active = data[STORAGE_KEY] || {};
  const entry = active[pageUrl];

  if (!entry) {
    statusEl.innerHTML = '<p class="status-idle">Nenhuma conversão ativa nesta aba.</p>';
    return;
  }

  if (entry.status === "converting" || entry.status === "submitted") {
    statusEl.innerHTML =
      '<div class="status-busy"><span class="spinner"></span><span>Convertendo... ' +
      (entry.message || "Aguarde") + "</span></div>";
  } else {
    statusEl.innerHTML = '<p class="status-idle">Aguardando conversão...</p>';
  }
}

async function renderHistory() {
  const data = await chrome.storage.local.get(HISTORY_KEY);
  const history = data[HISTORY_KEY] || [];

  if (history.length === 0) {
    historyListEl.innerHTML = "";
    historyEmptyEl.classList.remove("hidden");
    return;
  }

  historyEmptyEl.classList.add("hidden");
  historyListEl.innerHTML = "";

  history.forEach((item) => {
    const li = document.createElement("li");
    li.className = "history-item";

    const info = document.createElement("div");
    info.className = "history-info";

    const name = document.createElement("span");
    name.className = "history-name";
    name.textContent = item.filename || "Recurso FiveM";
    name.title = item.filename || "";

    const time = document.createElement("span");
    time.className = "history-time";
    time.textContent = formatTime(item.timestamp);

    info.appendChild(name);
    info.appendChild(time);

    const btn = document.createElement("button");
    btn.className = "btn-download";
    btn.textContent = "Baixar";
    btn.addEventListener("click", () => {
      chrome.runtime.sendMessage({
        type: "DOWNLOAD_FILE",
        url: item.downloadUrl,
        filename: item.filename,
      });
    });

    li.appendChild(info);
    li.appendChild(btn);
    historyListEl.appendChild(li);
  });
}

clearHistoryBtn.addEventListener("click", async () => {
  await chrome.storage.local.remove(HISTORY_KEY);
  renderHistory();
});

// Atualizar ao abrir o popup
renderCurrentStatus();
renderHistory();

// Atualizar estado a cada 2s enquanto o popup estiver aberto
const refreshTimer = setInterval(() => {
  renderCurrentStatus();
  renderHistory();
}, 2000);

// Limpar timer ao fechar
window.addEventListener("unload", () => clearInterval(refreshTimer));
