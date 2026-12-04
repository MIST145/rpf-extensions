// Service worker: faz as chamadas à API convert.cfx.rs em nome do content
// script, evitando problemas de CORS (requests de um SW não têm restrições
// de origem). Também gere o badge do ícone e o estado de conversão por aba.

const API_BASE = "https://convert.cfx.rs";
const SUBMIT_ENDPOINT = API_BASE + "/api/convert";
const QUERY_ENDPOINT  = API_BASE + "/api/query";
const POLL_INTERVAL_MS = 1500;
const RETRIES = 2;

// Map<tabId, { uuid, status, message, downloadUrl }>
const stateByTab = new Map();

function setBadge(tabId, text, color) {
  chrome.action.setBadgeText({ tabId, text: text || "" });
  if (color) {
    chrome.action.setBadgeBackgroundColor({ tabId, color });
  }
}

async function fetchWithRetry(url, options) {
  let lastError;
  for (let attempt = 0; attempt <= RETRIES; attempt++) {
    try {
      const res = await fetch(url, options);
      const text = await res.text();
      return { status: res.status, text };
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError;
}

async function submitConversion(tabId, pageUrl, lang) {
  stateByTab.set(tabId, { status: "submitting" });
  setBadge(tabId, "…", "#6366f1");

  const langParam = lang === "zh" ? "zh-CN" : "en";

  let res;
  try {
    res = await fetchWithRetry(SUBMIT_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: `url=${encodeURIComponent(pageUrl)}&lang=${langParam}`,
    });
  } catch (e) {
    stateByTab.set(tabId, { status: "error", message: "Falha de rede ao submeter a tarefa." });
    setBadge(tabId, "!", "#ef4444");
    notifyTab(tabId, { type: "CONVERSION_ERROR", message: "Falha de rede ao submeter a tarefa." });
    return;
  }

  let json;
  try {
    json = JSON.parse(res.text);
  } catch (e) {
    stateByTab.set(tabId, { status: "error", message: "Resposta inválida do servidor." });
    setBadge(tabId, "!", "#ef4444");
    notifyTab(tabId, { type: "CONVERSION_ERROR", message: "Resposta inválida do servidor." });
    return;
  }

  if (res.status < 200 || res.status >= 300 || json.status !== 200) {
    const msg = (json && json.message) ? json.message : `Erro HTTP ${res.status}`;
    stateByTab.set(tabId, { status: "error", message: msg });
    setBadge(tabId, "!", "#ef4444");
    notifyTab(tabId, { type: "CONVERSION_ERROR", message: msg });
    return;
  }

  const uuid = json.message;
  stateByTab.set(tabId, { status: "converting", uuid, lang });
  setBadge(tabId, "⟳", "#6366f1");
  notifyTab(tabId, { type: "CONVERSION_SUBMITTED", uuid });
  pollStatus(tabId, uuid, langParam);
}

async function pollStatus(tabId, uuid, langParam) {
  let res;
  try {
    res = await fetchWithRetry(QUERY_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: `uuid=${encodeURIComponent(uuid)}&lang=${langParam}`,
    });
  } catch (e) {
    stateByTab.set(tabId, { status: "error", message: "Falha de rede ao verificar estado." });
    setBadge(tabId, "!", "#ef4444");
    notifyTab(tabId, { type: "CONVERSION_ERROR", message: "Falha de rede ao verificar estado." });
    return;
  }

  let json;
  try {
    json = JSON.parse(res.text);
  } catch (e) {
    stateByTab.set(tabId, { status: "error", message: "Resposta inválida do servidor." });
    setBadge(tabId, "!", "#ef4444");
    notifyTab(tabId, { type: "CONVERSION_ERROR", message: "Resposta inválida do servidor." });
    return;
  }

  if (json.status === 200) {
    // Conversão concluída.
    const downloadUrl = API_BASE + "/" + json.file;
    stateByTab.set(tabId, { status: "done", uuid, downloadUrl, filename: json.name });
    setBadge(tabId, "✓", "#22c55e");
    notifyTab(tabId, { type: "CONVERSION_DONE", downloadUrl, filename: json.name });

    // Limpa o badge após 5 s.
    setTimeout(() => {
      const current = stateByTab.get(tabId);
      if (current && current.status === "done") {
        setBadge(tabId, "");
        stateByTab.delete(tabId);
      }
    }, 5000);

  } else if (json.status === 101) {
    // Ainda a converter — atualiza mensagem e volta a perguntar.
    const current = stateByTab.get(tabId) || {};
    stateByTab.set(tabId, { ...current, status: "converting", progress: json.message });
    notifyTab(tabId, { type: "CONVERSION_PROGRESS", message: json.message });
    setTimeout(() => pollStatus(tabId, uuid, langParam), POLL_INTERVAL_MS);

  } else {
    const msg = (json && json.message) ? json.message : "Erro desconhecido na conversão.";
    stateByTab.set(tabId, { status: "error", message: msg });
    setBadge(tabId, "!", "#ef4444");
    notifyTab(tabId, { type: "CONVERSION_ERROR", message: msg });
  }
}

function notifyTab(tabId, message) {
  chrome.tabs.sendMessage(tabId, message).catch(() => {
    // A aba pode ter navegado — ignora silenciosamente.
  });
}

// Limpa o estado quando a aba navega ou é fechada.
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === "loading" && changeInfo.url) {
    stateByTab.delete(tabId);
    setBadge(tabId, "");
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  stateByTab.delete(tabId);
});

// Mensagens vindas do content script e do popup.
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Content script pede para iniciar uma conversão.
  if (message.type === "SUBMIT_CONVERSION" && sender.tab) {
    submitConversion(sender.tab.id, message.pageUrl, message.lang);
    sendResponse({ ok: true });
    return false;
  }

  // Popup (ou content script) pede o estado atual de uma aba.
  if (message.type === "GET_STATE") {
    const tabId = message.tabId;
    const state = stateByTab.get(tabId) || { status: "idle" };
    sendResponse({ state });
    return false;
  }

  // Content script avisa que a conversão anterior foi perdida (ex. reload).
  if (message.type === "CLEAR_STATE" && sender.tab) {
    stateByTab.delete(sender.tab.id);
    setBadge(sender.tab.id, "");
    sendResponse({ ok: true });
    return false;
  }

  return false;
});
