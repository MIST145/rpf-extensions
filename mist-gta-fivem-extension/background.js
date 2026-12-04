'use strict';

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'MIST_OPEN_CONVERTER') {
    const target = chrome.runtime.getURL('converter.html') + (message.url ? `?source=${encodeURIComponent(message.url)}` : '');
    chrome.tabs.create({ url: target });
    sendResponse({ ok: true });
  }
  if (message?.type === 'MIST_PAGE_INFO') {
    chrome.storage.session.set({ lastGtaPage: message.page, lastDownloadLinks: message.links || [] });
    sendResponse({ ok: true });
  }
  if (message?.type === 'MIST_GET_PAGE_INFO') {
    chrome.storage.session.get(['lastGtaPage', 'lastDownloadLinks']).then(sendResponse);
    return true;
  }
  return true;
});
