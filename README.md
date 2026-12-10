# musicworld-rs.github.io

Website and live WebAssembly player for [**musicworld-rs**](https://github.com/musicworld-rs) — a clean-room Rust reimplementation of *Music World* (2007, Com2uS / LG GS290 Cookie Fresh).

- **Live site:** https://musicworld-rs.github.io/
- **Web player:** https://musicworld-rs.github.io/play/

## How Deployment Works

GitHub Actions (`.github/workflows/deploy.yml`) checks out [`musicworld-rs/core`](https://github.com/musicworld-rs/core) (`main`), compiles `mw-web` to `wasm32-unknown-unknown` with `wasm-bindgen`, and publishes the static site + WebAssembly bundle to GitHub Pages.

No copyrighted game binaries, soundfonts, or audio files are stored in this repository or hosted on GitHub Pages — users supply their own `MusicWorld.pxo` (or their phone's firmware files, from which the game is extracted) locally in the browser.

## Local Preview

```bash
# Build mw-web into play/pkg from a sibling musicworld-rs checkout
cd ../musicworld-rs
cargo build --release -p mw-web --target wasm32-unknown-unknown
wasm-bindgen --target web --out-dir ../musicworld-site/play/pkg target/wasm32-unknown-unknown/release/mw_web.wasm

# Serve locally
cd ../musicworld-site
python -m http.server 8765
```

## License

Apache-2.0 — see [LICENSE](LICENSE).
