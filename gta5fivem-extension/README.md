# GTA5 Mods → FiveM Converter

Extensão para Google Chrome (Manifest V3) que injeta um botão **"Convert to FiveM resource"** nas páginas de mods do site [gta5-mods.com](https://www.gta5-mods.com), convertendo automaticamente o mod num recurso pronto a usar no FiveM.

## Como funciona

1. O **content script** deteta páginas de mods (presença de `#file-container`) e injeta um botão junto ao botão de download original.
2. Ao clicar, o botão pede ao **service worker** para submeter a URL da página à API `convert.cfx.rs/api/convert`.
3. O service worker faz polling a `convert.cfx.rs/api/query` enquanto a conversão decorre (estado 101), e notifica o content script quando termina (estado 200).
4. O **download** do recurso FiveM é iniciado automaticamente.
5. O **popup** (ícone da extensão) mostra o estado atual da conversão e permite descarregar o ficheiro manualmente se necessário.

## Instalar em modo desenvolvedor

1. Abre `chrome://extensions` no Chrome.
2. Ativa o **Modo do desenvolvedor** (canto superior direito).
3. Clica em **Carregar sem compactação** e seleciona esta pasta.
4. O ícone aparece na barra de ferramentas.

## Utilização

1. Vai a qualquer página de mod em `gta5-mods.com`.
2. Clica no botão roxo **"Convert to FiveM resource"** que aparece junto ao botão de download.
3. Aguarda a conversão — o botão mostra o progresso em tempo real.
4. O ficheiro é descarregado automaticamente quando terminar.
5. Clica no ícone da extensão para ver o estado ou descarregar novamente.

## Suporte de línguas

- Inglês (`gta5-mods.com`)
- Chinês (`zh.gta5-mods.com`)

## Limitações

- Depende da API pública `convert.cfx.rs` (serviço externo, não controlado por esta extensão).
- Só funciona em páginas de mods com ficheiros disponíveis (`#file-container`).
- Não suporta mods com DRM ou restrições de download.

## Estrutura

```
manifest.json             Configuração (MV3)
src/background.js         Service worker: chamadas à API, estado, badge
src/content.js            Botão injectado na página do mod
src/content.css           Estilos do botão
src/popup.html/css/js     UI do popup (estado e download manual)
icons/                    Ícones 16 / 48 / 128 px
```
