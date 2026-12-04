# GTA5Mods → FiveM Converter

Extensão para Google Chrome (Manifest V3) que converte mods do site
[gta5-mods.com](https://gta5-mods.com) em resources FiveM com um clique.

## Como funciona

1. Visita uma página de mod no **gta5-mods.com**.
2. A extensão injeta um botão **"Convert to FiveM resource"** junto ao botão de download.
3. Ao clicar, a extensão envia o URL da página para a API `convert.cfx.rs`, que converte o mod num resource FiveM.
4. O progresso é mostrado no próprio botão (estados: submitting → converting → done).
5. Quando a conversão termina, o ficheiro é descarregado automaticamente.
6. O ícone da extensão mostra um badge com o estado (… = a converter, ✓ = concluído, ✕ = erro).
7. O popup (ícone da extensão) mostra o estado atual e o histórico de conversões, com botão de re-download.

## Estrutura

```
gta5fivem-extension/
├── manifest.json          Configuração MV3
├── README.md
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── src/
    ├── background.js       Service worker (downloads + badge)
    ├── content.js          Botão injectado + API + polling
    ├── content.css         Estilos do botão e toasts
    ├── popup.html          UI do popup
    ├── popup.css           Estilos do popup
    └── popup.js            Estado atual + histórico
```

## Como instalar

1. Descompacta o ZIP.
2. Abre `chrome://extensions` no Chrome.
3. Ativa o **Modo do desenvolvedor** (canto superior direito).
4. Clica em **Carregar sem compactação** e seleciona a pasta `gta5fivem-extension`.
5. O ícone aparece na barra de ferramentas.

## Permissões

| Permissão | Motivo |
|---|---|
| `storage` | Guardar estado das conversões e histórico |
| `downloads` | Descarregar o resource convertido automaticamente |
| `activeTab` | Ler o URL da aba ativa no popup |
| `scripting` | Injectar o botão na página |
| `*://*.gta5-mods.com/*` | Correr o content script no site de mods |
| `https://convert.cfx.rs/*` | Comunicar com a API de conversão |

## Notas

- A API `convert.cfx.rs` é um serviço de terceiros. A extensão depende dela estar funcionar.
- Suporta i18n (inglês e chinês, detetado automaticamente pelo subdomínio).
- Não tem dependências externas (sem jQuery, sem SweetAlert2) — tudo em JS puro.
- Sem telemetria nem auto-update (o Chrome gere atualizações da extensão nativamente).
