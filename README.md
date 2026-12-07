# Picnic

*Restored by MK.*

واجهة عربية مع تبديل الإنجليزية من الإعدادات. يعمل على Cloudflare Pages وGitHub Pages أو عبر سيرفر محلي (`python -m http.server 8000`).

## Original

Original loads the exact original `Picnic.swf` file through Ruffle 0.8.0. The SHA-256 digest is verified before playback. The original file is also included unmodified under `original/`.

The source calls the legacy phone `FSCommand2("GetTimeHours")` service, which Ruffle does not implement. After verifying the original SHA-256 digest, the player emulates that clock call in memory so all six original scenes, local time, and time-of-day controls work inside Ruffle as well as in Enhanced mode.

Original has the complete original stage, no cropping, no corner clipping and no SVG replacement. Ruffle is an emulator, so this is original file playback rather than a guarantee of pixel-identical Adobe Flash rendering.

## Hosting

Upload the contents of this folder to **Cloudflare Pages** (Direct Upload or private/public Git repository) or **GitHub Pages** (root directory). No build step is required. Every file is under 15 MB, and Ruffle's two WASM builds (`ruffle/core.ruffle.ext.wasm` and `ruffle/core.ruffle.wasm`) are served separately so browsers only download the matching build.

Ruffle is distributed under its included MIT and Apache licenses.
