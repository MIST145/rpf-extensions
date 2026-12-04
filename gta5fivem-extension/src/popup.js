// Popup: mostra o estado atual da conversão para a aba ativa.

const states = {
  idle:       document.getElementById("state-idle"),
  converting: document.getElementById("state-converting"),
  done:       document.getElementById("state-done"),
  error:      document.getElementById("state-error"),
};

const convertingMsg  = document.getElementById("converting-msg");
const doneFilename   = document.getElementById("done-filename");
const errorMsg       = document.getElementById("error-msg");
const btnDownload    = document.getElementById("btn-download");
const btnRetry       = document.getElementById("btn-retry");

let currentDownloadUrl = null;

function showState(name) {
  for (const [key, el] of Object.entries(states)) {
    el.classList.toggle("hidden", key !== name);
  }
}

function render(state) {
  switch (state.status) {
    case "idle":
    case undefined:
      showState("idle");
      break;

    case "submitting":
      showState("converting");
      convertingMsg.textContent = "A submeter tarefa ao servidor…";
      break;

    case "converting":
      showState("converting");
      convertingMsg.textContent = state.progress || "A processar ficheiros…";
      break;

    case "done":
      showState("done");
      currentDownloadUrl = state.downloadUrl || null;
      doneFilename.textContent = state.filename
        ? `Ficheiro: ${state.filename}`
        : "O ficheiro está pronto para descarregar.";
      break;

    case "error":
      showState("error");
      errorMsg.textContent = state.message || "Ocorreu um erro desconhecido.";
      break;

    default:
      showState("idle");
  }
}

// Botão de download no popup.
btnDownload.addEventListener("click", () => {
  if (currentDownloadUrl) {
    chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
      if (tab) {
        chrome.tabs.update(tab.id, { url: currentDownloadUrl });
      }
    });
  }
});

// Botão de retry: pede ao content script para re-iniciar a conversão.
btnRetry.addEventListener("click", () => {
  chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
    if (tab) {
      chrome.tabs.sendMessage(tab, { type: "RETRY_CONVERSION" }).catch(() => {});
      // Mostra estado de espera imediatamente.
      render({ status: "submitting" });
    }
  });
});

// Lê o estado actual do background assim que o popup abre.
async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) {
    showState("idle");
    return;
  }

  // Verifica se a aba está num domínio gta5-mods.com.
  const isGtaMods = /gta5-mods\.com/i.test(tab.url || "");
  if (!isGtaMods) {
    showState("idle");
    return;
  }

  const response = await chrome.runtime.sendMessage({ type: "GET_STATE", tabId: tab.id });
  const state    = (response && response.state) || { status: "idle" };
  render(state);
}

init();
