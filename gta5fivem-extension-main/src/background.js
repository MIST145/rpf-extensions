// Service worker: gere downloads, badge e limpeza de estado.
// A lógica de conversão (API + polling) corre no content script.

const API_BASE = "https://convert.cfx.rs";

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Descarregar ficheiro convertido
  if (message.type === "DOWNLOAD_FILE") {
    chrome.downloads.download(
      { url: message.url, filename: message.filename || undefined },
      (downloadId) => {
        sendResponse({ ok: true, downloadId });
      }
    );
    return true; // async
  }

  // Atualizar badge
  if (message.type === "UPDATE_BADGE") {
    const text = message.text || "";
    const color = message.color || "#6366f1";
    if (sender.tab) {
      chrome.action.setBadgeText({ tabId: sender.tab.id, text });
      chrome.action.setBadgeBackgroundColor({ tabId: sender.tab.id, color });
    }
    return false;
  }

  // Obter tab ID (para content script)
  if (message.type === "GET_TAB_ID") {
    sendResponse({ tabId: sender.tab ? sender.tab.id : null });
    return false;
  }

  return false;
});

// Limpar estado quando a aba fecha
chrome.tabs.onRemoved.addListener(async (tabId) => {
  const data = await chrome.storage.local.get("activeConversions");
  const active = data.activeConversions || {};
  // Remover conversas associadas a este tab (não temos tabId na key, 
  // mas limpamos conversas antigas)
  const now = Date.now();
  for (const url in active) {
    if (active[url] && active[url].timestamp && now - active[url].timestamp > 3600000) {
      delete active[url];
    }
  }
  await chrome.storage.local.set({ activeConversions: active });
});
