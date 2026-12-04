# MIST GTA → FiveM Converter — Chrome Extension

**Version:** 1.0.0  
**Manifest:** Chrome Extension Manifest V3  
**Processing:** Local in the browser; no conversion server and no `convert.cfx.rs` dependency.

## Install in Chrome

1. Extract `MIST-GTA-FiveM-Extension-v1.0.0.zip` to a folder.
2. Open `chrome://extensions`.
3. Enable **Developer mode**.
4. Select **Load unpacked** and choose the extracted `mist-gta-fivem-extension` folder.
5. Open a supported GTA5-Mods vehicle/map/script page. The MIST launcher appears in the lower-right corner, or open the extension from the Chrome toolbar.

## Usage

1. On a GTA5-Mods page, click **MIST GTA → FiveM**. The converter opens with the source page attached and detected download links (when present).
2. Download the mod file from GTA5-Mods using its normal download flow.
3. Import the downloaded ZIP/RPF or extracted files in the converter.
4. Set the resource folder name and click **Build Resource ZIP**.
5. Extract the generated resource into your FiveM server's `resources` folder and add `ensure resource_name` to `server.cfg`.

You can also open the extension directly and import files without visiting GTA5-Mods.

## Included files

- `manifest.json` — Manifest V3 definition and permissions.
- `background.js` — extension message routing and converter tab launch.
- `content.js` / `content.css` — GTA5-Mods page integration and detected download links.
- `popup.html` / `popup.css` / `popup.js` — toolbar popup.
- `converter.html` / `converter.css` / `converter.js` — standalone local conversion interface and engine.
- `icons/` — 16, 48 and 128 pixel extension icons.

## Conversion engine

The parser and resource-generation logic are adapted from the supplied `gta-to-fivem-deep.html` source. The extension includes its own ZIP reader/writer, so it has no CDN or external JavaScript library dependency.

Supported input types:

- ZIP archives (stored and DEFLATE entries; ZIP64 is not supported).
- RPF7 archives with the source parser's supported, non-encrypted entry formats.
- Individual stream files: `yft`, `ytd`, `ydr`, `ydd`, `ybn`, `ymap`, `ytyp`, `ycd`, `ymt`, `ynv`, `ypt`, `yld`.
- Recognized META/XML types: handling, vehicles, carcols, carvariations and vehiclelayouts.
- GXT2 vehicle label lookup and JOAAT hashing.

The generated resource can include `fxmanifest.lua`, `data/*.meta`, `stream/*`, `client.lua` (when vehicle labels are detected) and `NOTES.md`.

## Important limitations

- Chrome extensions cannot silently read arbitrary files downloaded by the browser from another domain. The page integration detects the mod page and download links, but the user must download the mod and import the file into the converter.
- The RPF7 parser preserves the supplied source's limitations: encrypted or unsupported entries are skipped/reported; it is not a universal RPF decryption tool.
- ZIP64 archives and ZIP compression methods other than STORE/DEFLATE are not supported.
- The parser does not claim that every GTA V mod can be converted automatically. Review the generated notes and test the resource in a development server.

## Privacy

All file parsing and ZIP generation happen inside the extension page in Chrome. The extension does not upload source files or generated resources to a remote service. The only website integration is the content script on GTA5-Mods pages, used to identify the page and visible download links.
