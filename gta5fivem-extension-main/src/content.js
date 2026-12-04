// Content script: injeta o botão "Convert to FiveM" no gta5-mods.com,
// submete a conversão à API, faz polling do estado e atualiza o UI.
// Sem dependências externas (vanilla JS, sem jQuery/SweetAlert2).

(function () {
  "use strict";

  const CONFIG = {
    apiBaseUrl: "https://convert.cfx.rs",
    fileContainerSelector: "#file-container",
    downloadButtonHookSelector: ".btn-download",
    buttonClass: "g2f-convert-btn",
    storageKey: "activeConversions",
    historyKey: "conversionHistory",
    pollIntervalMs: 1500,
    successResetDelayMs: 4000,
    maxHistory: 20,
  };

  const TEXTS = {
    en: {
      buttonText: "Convert to FiveM resource",
      submitting: "Submitting...",
      submitted: "Task submitted, ID: ",
      converting: "",
      success: "Convert finished: ",
      restoring: "Restoring state...",
      errorTitle: "Conversion Error",
      submitError: "Failed to submit the task to the server.",
      submitErrorDetails: "Failed to submit the task: ",
      statusFetchError: "Failed to get task status from the server.",
      convertError: "Conversion failed: ",
      parseError: "An error occurred while processing the server response. Please try again.",
      taskNotFound: "Task not found or expired.",
      downloadReady: "Download ready",
      buttonRetry: "Convert again",
    },
    zh: {
      buttonText: "转换为 FiveM 资源",
      submitting: "提交中...",
      submitted: "任务已提交，ID: ",
      converting: "",
      success: "转换完成: ",
      restoring: "恢复状态中...",
      errorTitle: "转换错误",
      submitError: "提交任务到服务器失败。",
      submitErrorDetails: "提交任务失败: ",
      statusFetchError: "从服务器获取任务状态失败。",
      convertError: "转换失败: ",
      parseError: "处理服务器响应时发生错误，请重试。",
      taskNotFound: "任务未找到或已过期。",
      downloadReady: "下载就绪",
      buttonRetry: "再次转换",
    },
  };

  let currentLang = "en";
  if (window.location.hostname === "zh.gta5-mods.com") currentLang = "zh";
  const T = TEXTS[currentLang];
  const apiLang = currentLang === "zh" ? "zh-CN" : "en";

  let convertButton = null;
  let pollTimer = null;
  let toastContainer = null;

  // ----------------------------------------------------------------
  // Toast notification system (substitui SweetAlert2)
  // ----------------------------------------------------------------
  function ensureToastContainer() {
    if (toastContainer && document.body.contains(toastContainer)) return;
    toastContainer = document.createElement("div");
    toastContainer.className = "g2f-toast-container";
    document.body.appendChild(toastContainer);
  }

  function showToast(message, type) {
    ensureToastContainer();
    const toast = document.createElement("div");
    toast.className = "g2f-toast g2f-toast-" + (type || "info");
    toast.textContent = message;
    toastContainer.appendChild(toast);
    // Animate in
    requestAnimationFrame(() => toast.classList.add("g2f-toast-show"));
    // Auto dismiss
    setTimeout(() => {
      toast.classList.remove("g2f-toast-show");
      toast.classList.add("g2f-toast-hide");
      setTimeout(() => toast.remove(), 300);
    }, 5000);
    // Click to dismiss
    toast.addEventListener("click", () => {
      toast.classList.remove("g2f-toast-show");
      toast.classList.add("g2f-toast-hide");
      setTimeout(() => toast.remove(), 300);
    });
  }

  // ----------------------------------------------------------------
  // Button UI management
  // ----------------------------------------------------------------
  function setButtonState(state, extraText) {
    if (!convertButton) return;
    convertButton.className = CONFIG.buttonClass + " g2f-btn-" + state;

    const icons = {
      idle: "⟳",
      submitting: "⊙",
      submitted: "✓",
      converting: "⊙",
      success: "✓",
      error: "✕",
      restoring: "⊙",
    };

    const labels = {
      idle: T.buttonText,
      submitting: T.submitting,
      submitted: T.submitted + (extraText || ""),
      converting: (extraText || T.converting),
      success: T.success + (extraText || ""),
      error: (extraText || T.convertError),
      restoring: T.restoring,
    };

    const icon = icons[state] || "";
    const label = labels[state] || T.buttonText;
    const spinClass = (state === "submitting" || state === "converting" || state === "restoring") ? " g2f-spin" : "";

    convertButton.innerHTML = '<span class="g2f-btn-icon' + spinClass + '">' + icon + '</span><span class="g2f-btn-label">' + label + "</span>";
    convertButton.disabled = state !== "idle" && state !== "error";
  }

  function resetButton() {
    clearTimeout(pollTimer);
    pollTimer = null;
    setButtonState("idle");
    updateBadge("");
    removeActiveConversion();
  }

  // ----------------------------------------------------------------
  // Badge
  // ----------------------------------------------------------------
  function updateBadge(text) {
    let color = "#6366f1";
    if (text === "done") { text = "✓"; color = "#16a34a"; }
    else if (text === "err") { text = "✕"; color = "#dc2626"; }
    else if (text === "busy") { text = "…"; color = "#6366f1"; }
    chrome.runtime.sendMessage({ type: "UPDATE_BADGE", text, color });
  }

  // ----------------------------------------------------------------
  // Storage helpers
  // ----------------------------------------------------------------
  function getPageKey() {
    return window.location.href.split("#")[0];
  }

  async function getActiveConversions() {
    const data = await chrome.storage.local.get(CONFIG.storageKey);
    return data[CONFIG.storageKey] || {};
  }

  async function setActiveConversion(info) {
    const active = await getActiveConversions();
    active[getPageKey()] = Object.assign({ timestamp: Date.now() }, info);
    await chrome.storage.local.set({ [CONFIG.storageKey]: active });
  }

  async function removeActiveConversion() {
    const active = await getActiveConversions();
    delete active[getPageKey()];
    await chrome.storage.local.set({ [CONFIG.storageKey]: active });
  }

  async function addToHistory(entry) {
    const data = await chrome.storage.local.get(CONFIG.historyKey);
    const history = data[CONFIG.historyKey] || [];
    history.unshift(entry);
    if (history.length > CONFIG.maxHistory) history.length = CONFIG.maxHistory;
    await chrome.storage.local.set({ [CONFIG.historyKey]: history });
  }

  // ----------------------------------------------------------------
  // API calls
  // ----------------------------------------------------------------
  async function submitConversion(pageUrl) {
    const resp = await fetch(CONFIG.apiBaseUrl + "/api/convert", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "url=" + encodeURIComponent(pageUrl) + "&lang=" + apiLang,
    });
    const json = await resp.json();
    return json;
  }

  async function queryConversion(uuid) {
    const resp = await fetch(CONFIG.apiBaseUrl + "/api/query", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "uuid=" + encodeURIComponent(uuid) + "&lang=" + apiLang,
    });
    const json = await resp.json();
    return json;
  }

  function triggerDownload(downloadUrl, filename) {
    chrome.runtime.sendMessage(
      { type: "DOWNLOAD_FILE", url: downloadUrl, filename: filename },
      (response) => {
        if (response && response.ok) {
          showToast(T.downloadReady + ": " + filename, "success");
        }
      }
    );
  }

  // ----------------------------------------------------------------
  // Polling
  // ----------------------------------------------------------------
  function pollStatus(uuid) {
    pollTimer = setTimeout(async () => {
      try {
        const json = await queryConversion(uuid);
        if (json.status === 200) {
          // Conversão completa
          setButtonState("success", json.name);
          updateBadge("done");
          const downloadUrl = CONFIG.apiBaseUrl + "/" + json.file;
          triggerDownload(downloadUrl, json.name);
          addToHistory({ url: getPageKey(), filename: json.name, downloadUrl, timestamp: Date.now() });
          await removeActiveConversion();
          setTimeout(() => resetButton(), CONFIG.successResetDelayMs);
        } else if (json.status === 101) {
          // Ainda a converter
          setButtonState("converting", json.message || "");
          updateBadge("busy");
          await setActiveConversion({ uuid, status: "converting", message: json.message });
          pollStatus(uuid);
        } else {
          // Erro da API
          showToast(T.convertError + (json.message || "Unknown error"), "error");
          setButtonState("error", T.convertError + (json.message || ""));
          updateBadge("err");
          await removeActiveConversion();
        }
      } catch (e) {
        console.error("G2F polling error:", e);
        showToast(T.statusFetchError, "error");
        setButtonState("error", T.statusFetchError);
        updateBadge("err");
        await removeActiveConversion();
      }
    }, CONFIG.pollIntervalMs);
  }

  // ----------------------------------------------------------------
  // Click handler
  // ----------------------------------------------------------------
  async function handleConvertClick() {
    const pageUrl = window.location.href.split("#")[0];
    if (!pageUrl) return;

    setButtonState("submitting");
    updateBadge("busy");

    try {
      const json = await submitConversion(pageUrl);
      if (json.status === 200) {
        const uuid = json.message;
        setButtonState("submitted", uuid);
        await setActiveConversion({ uuid, status: "submitted" });
        pollStatus(uuid);
      } else {
        showToast(T.submitErrorDetails + (json.message || "No details."), "error");
        setButtonState("error", T.submitErrorDetails + (json.message || ""));
        updateBadge("err");
      }
    } catch (e) {
      console.error("G2F submit error:", e);
      showToast(T.submitError, "error");
      setButtonState("error", T.submitError);
      updateBadge("err");
    }
  }

  // ----------------------------------------------------------------
  // Initialization
  // ----------------------------------------------------------------
  function injectButton() {
    // Verificar se a página tem o contentor de ficheiros
    if (!document.querySelector(CONFIG.fileContainerSelector)) return;

    const hook = document.querySelector(CONFIG.downloadButtonHookSelector);
    if (!hook) return;

    // Evitar duplicação
    if (document.querySelector("." + CONFIG.buttonClass)) return;

    convertButton = document.createElement("button");
    convertButton.className = CONFIG.buttonClass + " g2f-btn-idle";
    convertButton.type = "button";
    setButtonState("idle");
    convertButton.addEventListener("click", handleConvertClick);

    // Inserir após o botão de download
    if (hook.parentNode) {
      hook.parentNode.insertBefore(convertButton, hook.nextSibling);
    }
  }

  async function restoreState() {
    const active = await getActiveConversions();
    const entry = active[getPageKey()];
    if (entry && entry.uuid) {
      setButtonState("restoring");
      updateBadge("busy");
      pollStatus(entry.uuid);
    }
  }

  function init() {
    injectButton();
    if (convertButton) {
      restoreState();
    }
  }

  // Aguardar DOM ready (content script corre em document_idle, mas garantimos)
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  // Observar mudanças na DOM (páginas SPA podem carregar conteúdo dinamicamente)
  const observer = new MutationObserver(() => {
    if (!convertButton && document.querySelector(CONFIG.fileContainerSelector)) {
      init();
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
})();
