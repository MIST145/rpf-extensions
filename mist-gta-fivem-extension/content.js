(() => {
  'use strict';
  if (window.__mistGtaFiveMInstalled) return;
  window.__mistGtaFiveMInstalled = true;

  const isModPage = /gta5-mods\.com$/i.test(location.hostname) && /\/(vehicles|scripts|maps|player|tools|weapons)\//i.test(location.pathname);
  if (!isModPage) return;

  const links = [...document.querySelectorAll('a[href]')]
    .map(a => ({ href: a.href, text: (a.innerText || a.getAttribute('aria-label') || 'Download').trim() }))
    .filter(x => /download|\.zip(?:$|\?)|\.rar(?:$|\?)|\.7z(?:$|\?)|\.rpf(?:$|\?)/i.test(x.text + ' ' + x.href))
    .slice(0, 30);
  chrome.runtime.sendMessage({ type: 'MIST_PAGE_INFO', page: location.href, links }).catch(() => {});

  const button = document.createElement('button');
  button.id = 'mist-gta-fivem-launcher';
  button.type = 'button';
  button.innerHTML = '<span class="mist-mark">M</span><span><b>MIST GTA → FiveM</b><small>Converter independente</small></span>';
  button.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'MIST_OPEN_CONVERTER', url: location.href });
  });
  document.documentElement.appendChild(button);
})();
