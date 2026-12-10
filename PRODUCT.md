# musicworld-rs Website (`musicworld-rs.github.io`)

- **Product:** Clean-room Rust reimplementation of *Music World* (2007, Com2uS / LG GS290 Cookie Fresh).
- **Audience:** Retro mobile game preservationists, LG Cookie / PXE enthusiasts, and players on Web, Android, and Desktop who own `MusicWorld.pxo` or their phone's firmware.
- **Surfaces:**
  1. `index.html` (`Persuade`): Clear overview, live Android APK download + SHA-256 verification, desktop build command, bring-your-own-game explanation (PXO or firmware import), and preservation credits.
  2. `play/index.html` (`Operate`): Live client-side WebAssembly player (`mw-web`) with drag-and-drop `MusicWorld.pxo` (or firmware files, with a copyable import report) + optional `.sf2`, optional IndexedDB local cache, `MusicWorld.txt` save import/export, viewport scaling, volume, and keyboard/touch controls.
- **Constraints:** Clean, organized, readable, modern aesthetic; zero copyrighted game assets hosted or bundled; Apache-2.0 open source.
