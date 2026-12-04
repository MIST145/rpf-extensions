// Content script: injeta o botão "Converter para FiveM" na página de um mod
// do gta5-mods.com e gere o estado visual (submitting / converting / done / error).

(function () {
  "use strict";

  const FILE_CONTAINER_SELECTOR = "#file-container";
  const DOWNLOAD_BTN_SELECTOR   = ".btn-download";
  const BUTTON_ID = "g2f-convert-btn";

  // Detecta língua do site.
  const isZh  = window.location.hostname === "zh.gta5-mods.com";
  const lang  = isZh ? "zh" : "en";

  const TEXTS = {
    en: {
      idle:        "Convert to FiveM resource",
      submitting:  "Submitting…",
      converting:  "Converting…",
      done:        "✓ Done — click to download",
      error:       "⚠ Error — click to retry",
      tooltip_done:  "Click to download the converted resource",
      tooltip_error: "Click to try again",
    },
    zh: {
      idle:        "转换为 FiveM 资源",
      submitting:  "提交中…",
      converting:  "转换中…",
      done:        "✓ 完成 — 点击下载",
      error:       "⚠ 错误 — 点击重试",
      tooltip_done:  "点击下载转换后的资源",
      tooltip_error: "点击重试",
    },
  }[lang];

  // Só corre em páginas de mod que tenham o contentor de ficheiros.
  if (!document.querySelector(FILE_CONTAINER_SELECTOR)) return;

  let currentState = { status: "idle" };
  let btn = null;

  // -------------------------------------------------------------------------
  // Criação do botão
  // -------------------------------------------------------------------------

  function createButton() {
    const el = document.createElement("button");
    el.id   = BUTTON_ID;
    el.type = "button";
    el.className = "g2f-btn g2f-btn--idle";

    const icon = document.createElement("span");
    icon.className = "g2f-icon";
    icon.innerHTML = iconSvg("download");

    const label = document.createElement("span");
    label.className = "g2f-label";
    label.textContent = TEXTS.idle;

    el.appendChild(icon);
    el.appendChild(label);

    el.addEventListener("click", handleClick);
    return el;
  }

  function insertButton() {
    if (document.getElementById(BUTTON_ID)) return; // já existe

    const hook = document.querySelector(DOWNLOAD_BTN_SELECTOR);
    if (!hook) return;

    btn = createButton();

    // Inserir antes do botão de download original.
    hook.parentNode.insertBefore(btn, hook);
    // Adiciona uma quebra visual entre os botões.
    hook.parentNode.insertBefore(document.createElement("br"), hook);
  }

  // -------------------------------------------------------------------------
  // Actualização da UI
  // -------------------------------------------------------------------------

  function updateButton(state) {
    currentState = state;
    if (!btn) return;

    const label = btn.querySelector(".g2f-label");
    const icon  = btn.querySelector(".g2f-icon");

    btn.removeAttribute("disabled");
    btn.className = "g2f-btn";
    btn.title = "";

    switch (state.status) {
      case "idle":
        btn.classList.add("g2f-btn--idle");
        icon.innerHTML = iconSvg("download");
        label.textContent = TEXTS.idle;
        break;

      case "submitting":
        btn.classList.add("g2f-btn--busy");
        btn.setAttribute("disabled", "disabled");
        icon.innerHTML = iconSvg("spinner");
        label.textContent = TEXTS.submitting;
        break;

      case "converting":
        btn.classList.add("g2f-btn--busy");
        btn.setAttribute("disabled", "disabled");
        icon.innerHTML = iconSvg("spinner");
        label.textContent = state.progress
          ? TEXTS.converting + " " + state.progress
          : TEXTS.converting;
        break;

      case "done":
        btn.classList.add("g2f-btn--done");
        icon.innerHTML = iconSvg("check");
        label.textContent = TEXTS.done;
        btn.title = TEXTS.tooltip_done;
        break;

      case "error":
        btn.classList.add("g2f-btn--error");
        icon.innerHTML = iconSvg("warning");
        label.textContent = TEXTS.error;
        btn.title = state.message || TEXTS.tooltip_error;
        break;
    }
  }

  // -------------------------------------------------------------------------
  // Gestão de cliques
  // -------------------------------------------------------------------------

  function handleClick() {
    if (currentState.status === "submitting" || currentState.status === "converting") return;

    if (currentState.status === "done" && currentState.downloadUrl) {
      window.location.href = currentState.downloadUrl;
      return;
    }

    // idle ou error → inicia/reinicia conversão.
    const pageUrl = window.location.href.split("#")[0];
    updateButton({ status: "submitting" });
    chrome.runtime.sendMessage({ type: "SUBMIT_CONVERSION", pageUrl, lang });
  }

  // -------------------------------------------------------------------------
  // Mensagens vindas do service worker
  // -------------------------------------------------------------------------

  chrome.runtime.onMessage.addListener((message) => {
    switch (message.type) {
      case "CONVERSION_SUBMITTED":
        updateButton({ status: "converting", uuid: message.uuid });
        break;

      case "CONVERSION_PROGRESS":
        updateButton({ status: "converting", progress: message.message });
        break;

      case "CONVERSION_DONE":
        updateButton({
          status: "done",
          downloadUrl: message.downloadUrl,
          filename: message.filename,
        });
        // Dispara o download automaticamente.
        window.location.href = message.downloadUrl;
        break;

      case "CONVERSION_ERROR":
        updateButton({ status: "error", message: message.message });
        break;
    }
  });

  // -------------------------------------------------------------------------
  // Restaura estado se a aba já tiver uma conversão em curso (ex. reload)
  // -------------------------------------------------------------------------

  async function restoreState() {
    const tab  = await getActiveTabId();
    if (!tab) return;

    const response = await chrome.runtime.sendMessage({ type: "GET_STATE", tabId: tab });
    const state    = (response && response.state) || { status: "idle" };

    if (state.status !== "idle") {
      updateButton(state);
    }
  }

  // O content script não tem acesso a chrome.tabs.query; pede ao background.
  function getActiveTabId() {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: "GET_STATE", tabId: -1 }, () => {
        // Não precisamos do tabId aqui — o background usa sender.tab.id
        // quando recebe SUBMIT_CONVERSION. Resolve com null.
        resolve(null);
      });
    });
  }

  // -------------------------------------------------------------------------
  // SVG inline simples
  // -------------------------------------------------------------------------

  function iconSvg(name) {
    const icons = {
      download: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" width="16" height="16">
        <path d="M10 3a1 1 0 011 1v7.586l2.293-2.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 111.414-1.414L9 11.586V4a1 1 0 011-1z"/>
        <path d="M3 15a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z"/>
      </svg>`,
      spinner: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" width="16" height="16" class="g2f-spin">
        <path fill-rule="evenodd" d="M10 2a8 8 0 100 16A8 8 0 0010 2zm0 2a6 6 0 110 12A6 6 0 0110 4z" clip-rule="evenodd" opacity=".3"/>
        <path d="M10 4a6 6 0 016 6h-2a4 4 0 00-4-4V4z"/>
      </svg>`,
      check: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" width="16" height="16">
        <path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 13.586l7.293-7.293a1 1 0 011.414 0z" clip-rule="evenodd"/>
      </svg>`,
      warning: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" width="16" height="16">
        <path fill-rule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clip-rule="evenodd"/>
      </svg>`,
    };
    return icons[name] || "";
  }

  // -------------------------------------------------------------------------
  // Arranque
  // -------------------------------------------------------------------------

  insertButton();
  restoreState();

  // Tenta inserir o botão novamente se a página carregar conteúdo dinâmico.
  const observer = new MutationObserver(() => {
    if (!document.getElementById(BUTTON_ID)) {
      insertButton();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
})();
