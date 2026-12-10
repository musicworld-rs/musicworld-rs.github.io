import init, { MusicWorldWeb, import_firmware } from "./pkg/mw_web.js";

const SAVE_KEY = "musicworld_rs_save";
const DB_NAME = "musicworld_rs_cache";
const DB_STORE = "files";
const SCALES = [1, 1.5, 2, 3];

const $ = (id) => document.getElementById(id);

const canvas = $("game-canvas");
const dropOverlay = $("drop-overlay");
const statusBanner = $("status-banner");
const slotPxoName = $("slot-pxo-name");
const slotSf2Name = $("slot-sf2-name");

const btnResumeCached = $("btn-resume-cached");
const btnPickPxo = $("btn-pick-pxo");
const btnPickSf2 = $("btn-pick-sf2");
const btnSwapPxo = $("btn-swap-pxo");
const btnSwapSf2 = $("btn-swap-sf2");
const chkRemember = $("chk-remember");

const btnPause = $("btn-pause");
const btnScale = $("btn-scale");
const btnUnlock = $("btn-unlock");
const btnForgetCache = $("btn-forget-cache");
const btnVolDown = $("btn-vol-down");
const btnVolUp = $("btn-vol-up");
const volReadout = $("vol-readout");

const btnExportSave = $("btn-export-save");
const btnImportSave = $("btn-import-save");
const btnResetSave = $("btn-reset-save");

const inputPxo = $("input-pxo");
const inputSf2 = $("input-sf2");
const inputSave = $("input-save");

let wasmReady = false;
let game = null;
let currentPxo = null;
let currentPxoName = null;
let currentSf2 = null;
let currentSf2Name = null;
let scaleIdx = 1; // 1.5x default (360x600)
let pointerDown = false;
let lastFrameTime = 0;
let saveTimer = 0;
let rafId = 0;
let resetArmed = false;
let resetTimer = 0;

function setStatus(message, tone = "neutral") {
  statusBanner.textContent = message;
  statusBanner.classList.remove("is-ok", "is-error");
  if (tone === "ok") statusBanner.classList.add("is-ok");
  if (tone === "error") statusBanner.classList.add("is-error");
}

function formatBytes(n) {
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.round(n / 1024)} KB`;
}

function applyScale() {
  const s = SCALES[scaleIdx];
  const maxW = Math.min(240 * s, Math.max(240, window.innerWidth - 56));
  const w = Math.round(maxW);
  const h = Math.round((w * 400) / 240);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  btnScale.textContent = `Scale: ${s}×`;
}

function setRunningUi(running) {
  btnPause.disabled = !running;
  btnUnlock.disabled = !running;
  btnVolDown.disabled = !running;
  btnVolUp.disabled = !running;
  btnExportSave.disabled = !running;
  btnImportSave.disabled = !running;
  if (running && game) {
    volReadout.textContent = `${game.volume()} / 7`;
  }
}

function toGameCoords(e) {
  const rect = canvas.getBoundingClientRect();
  const gx = Math.round(((e.clientX - rect.left) / rect.width) * 240);
  const gy = Math.round(((e.clientY - rect.top) / rect.height) * 400);
  return [Math.max(0, Math.min(239, gx)), Math.max(0, Math.min(399, gy))];
}

/* IndexedDB helper for optional local file cache */
function openCacheDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(DB_STORE)) {
        req.result.createObjectStore(DB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function cachePut(key, value) {
  try {
    const db = await openCacheDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, "readwrite");
      tx.objectStore(DB_STORE).put(value, key);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    btnForgetCache.disabled = false;
  } catch {
    // Private browsing or quota limits — continue without caching.
  }
}

async function cacheGet(key) {
  try {
    const db = await openCacheDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, "readonly");
      const req = tx.objectStore(DB_STORE).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function cacheClear() {
  try {
    const db = await openCacheDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, "readwrite");
      tx.objectStore(DB_STORE).clear();
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage clear errors.
  }
  btnResumeCached.hidden = true;
  btnForgetCache.disabled = true;
}

/* Save persistence */
function persistSave() {
  if (!game) return;
  try {
    const bytes = game.save_bytes();
    let bin = "";
    for (let i = 0; i < bytes.length; i += 1) {
      bin += String.fromCharCode(bytes[i]);
    }
    localStorage.setItem(SAVE_KEY, btoa(bin));
  } catch {
    // Ignore localStorage quota errors.
  }
}

function loadSavedIntoGame() {
  if (!game) return;
  const saved = localStorage.getItem(SAVE_KEY);
  if (!saved) return;
  try {
    const bytes = Uint8Array.from(atob(saved), (c) => c.charCodeAt(0));
    if (bytes.length === 4096) {
      game.load_save(bytes);
    }
  } catch {
    // Ignore corrupt localStorage entry.
  }
}

/* Core boot loop */
async function startEngine() {
  if (!currentPxo) {
    setStatus("Select a MusicWorld.pxo (or uncompressed.pxo) file to start.", "error");
    return;
  }
  setStatus("Initializing WebAssembly engine…");

  try {
    if (!wasmReady) {
      await init();
      wasmReady = true;
    }

    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }

    if (game) {
      persistSave();
      game.free();
      game = null;
    }

    game = new MusicWorldWeb(currentPxo, currentSf2 || new Uint8Array(0), canvas);
    loadSavedIntoGame();
    if (btnUnlock.dataset.on === "1") {
      game.set_unlock_all(true);
    }

    dropOverlay.classList.add("is-hidden");
    setRunningUi(true);
    applyScale();

    if (game.has_soundfont()) {
      setStatus("Running — PXO4 + SoundFont loaded (MIDI & WAV audio active).", "ok");
    } else {
      setStatus("Running — PXO4 loaded (WAV SFX active; add an .sf2 for MIDI music).", "ok");
    }

    lastFrameTime = performance.now();
    saveTimer = 0;
    rafId = requestAnimationFrame(loop);
  } catch (err) {
    setRunningUi(false);
    setStatus(`Could not load binary: ${err}`, "error");
    console.error(err);
  }
}

function loop(now) {
  if (!game) return;
  const dt = Math.min(100, Math.max(0, now - lastFrameTime));
  lastFrameTime = now;
  game.tick(dt);
  saveTimer += dt;
  if (saveTimer >= 2000) {
    saveTimer = 0;
    persistSave();
  }
  rafId = requestAnimationFrame(loop);
}

/* Infineon FLS container (MPEH.fls, CUST .dfat): starts with 0x000003E8. */
function isFirmwareFile(name, bytes) {
  const lower = name.toLowerCase();
  return lower.endsWith(".fls") || lower.endsWith(".dfat") ||
    (bytes.length >= 4 && bytes[0] === 0xe8 && bytes[1] === 0x03 && bytes[2] === 0 && bytes[3] === 0);
}

function showFirmwareReport(text) {
  $("firmware-report").textContent = text;
  $("firmware-report-box").hidden = false;
}

$("btn-copy-report").addEventListener("click", () => {
  navigator.clipboard.writeText($("firmware-report").textContent).then(
    () => setStatus("Report copied. Paste it into a GitHub issue.", "ok"),
    () => setStatus("Could not copy; select the report text instead.", "error"),
  );
});

async function ingestFiles(fileList) {
  let gotPxo = false;
  let gotSf2 = false;
  const firmware = [];

  for (const file of fileList) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const lower = file.name.toLowerCase();
    if (isFirmwareFile(file.name, bytes)) {
      firmware.push(bytes);
    } else if (lower.endsWith(".sf2")) {
      currentSf2 = bytes;
      currentSf2Name = `${file.name} (${formatBytes(bytes.length)})`;
      slotSf2Name.textContent = currentSf2Name;
      gotSf2 = true;
      if (chkRemember.checked) {
        await cachePut("sf2", { name: file.name, bytes });
      }
    } else if (lower.endsWith(".pxo") || (!currentPxo && !lower.endsWith(".txt"))) {
      currentPxo = bytes;
      currentPxoName = `${file.name} (${formatBytes(bytes.length)})`;
      slotPxoName.textContent = currentPxoName;
      gotPxo = true;
      if (chkRemember.checked) {
        await cachePut("pxo", { name: file.name, bytes });
      }
    }
  }

  if (firmware.length > 0) {
    setStatus("Reading firmware…");
    await new Promise((r) => setTimeout(r, 0));
    if (!wasmReady) {
      await init();
      wasmReady = true;
    }
    let result;
    try {
      result = import_firmware(firmware);
    } catch (err) {
      console.error(err);
      setStatus(`Firmware import failed: ${err}`, "error");
      return;
    }
    showFirmwareReport(result.report);
    if (result.ready) {
      const bytes = result.pxo();
      currentPxo = bytes;
      currentPxoName = `MusicWorld.pxo from firmware (${formatBytes(bytes.length)})`;
      slotPxoName.textContent = currentPxoName;
      gotPxo = true;
      if (chkRemember.checked) {
        await cachePut("pxo", { name: "MusicWorld.pxo (from firmware)", bytes });
      }
    } else {
      result.free();
      setStatus("The game could not be extracted from that firmware. See the report below.", "error");
      return;
    }
    result.free();
  }

  if (gotPxo || (gotSf2 && currentPxo)) {
    await startEngine();
  } else if (gotSf2) {
    setStatus("SoundFont ready — now choose your MusicWorld.pxo file.");
  } else {
    setStatus("No .pxo, .sf2 or firmware file detected in that selection.", "error");
  }
}

/* Check cached local files on load */
async function checkCachedFiles() {
  const cachedPxo = await cacheGet("pxo");
  const cachedSf2 = await cacheGet("sf2");

  if (cachedSf2 && cachedSf2.bytes) {
    currentSf2 = cachedSf2.bytes;
    currentSf2Name = `${cachedSf2.name} (${formatBytes(cachedSf2.bytes.length)})`;
    slotSf2Name.textContent = `${currentSf2Name} · cached`;
    btnForgetCache.disabled = false;
  }

  if (cachedPxo && cachedPxo.bytes) {
    currentPxo = cachedPxo.bytes;
    currentPxoName = `${cachedPxo.name} (${formatBytes(cachedPxo.bytes.length)})`;
    slotPxoName.textContent = `${currentPxoName} · cached`;
    btnResumeCached.textContent = `Resume ${cachedPxo.name}`;
    btnResumeCached.hidden = false;
    btnPickPxo.classList.remove("btn-primary");
    btnPickPxo.classList.add("btn-dark-secondary");
    btnForgetCache.disabled = false;
    setStatus("Cached PXO found locally. Click Resume to launch.");
  }
}

/* File pickers & drag-drop */
btnResumeCached.addEventListener("click", () => startEngine());
btnPickPxo.addEventListener("click", () => inputPxo.click());
btnSwapPxo.addEventListener("click", () => inputPxo.click());
btnPickSf2.addEventListener("click", () => inputSf2.click());
btnSwapSf2.addEventListener("click", () => inputSf2.click());

inputPxo.addEventListener("change", () => {
  if (inputPxo.files && inputPxo.files.length) ingestFiles(inputPxo.files);
  inputPxo.value = "";
});

inputSf2.addEventListener("change", () => {
  if (inputSf2.files && inputSf2.files.length) ingestFiles(inputSf2.files);
  inputSf2.value = "";
});

["dragenter", "dragover"].forEach((ev) => {
  window.addEventListener(ev, (e) => {
    e.preventDefault();
    dropOverlay.classList.add("is-dragover");
  });
});

["dragleave", "drop"].forEach((ev) => {
  window.addEventListener(ev, (e) => {
    e.preventDefault();
    dropOverlay.classList.remove("is-dragover");
  });
});

window.addEventListener("drop", (e) => {
  if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
    ingestFiles(e.dataTransfer.files);
  }
});

/* Canvas pointer events */
canvas.addEventListener("pointerdown", (e) => {
  if (!game) return;
  e.preventDefault();
  pointerDown = true;
  canvas.setPointerCapture(e.pointerId);
  const [x, y] = toGameCoords(e);
  game.pointer_down(x, y);
});

canvas.addEventListener("pointermove", (e) => {
  if (!game || !pointerDown) return;
  const [x, y] = toGameCoords(e);
  game.pointer_move(x, y);
});

function releasePointer(e) {
  if (!game || !pointerDown) return;
  pointerDown = false;
  const [x, y] = toGameCoords(e);
  game.pointer_up(x, y);
}

canvas.addEventListener("pointerup", releasePointer);
canvas.addEventListener("pointercancel", releasePointer);

/* Keyboard shortcuts */
const DJ_LANES = { KeyA: 0, KeyS: 1, KeyD: 2, KeyF: 3, KeyG: 4 };
window.addEventListener("keydown", (e) => {
  if (!game) return;
  if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;

  if (e.code in DJ_LANES) {
    game.dj_lane(DJ_LANES[e.code]);
    e.preventDefault();
    return;
  }

  switch (e.code) {
    case "KeyP":
    case "Space":
    case "Escape":
      game.toggle_pause();
      e.preventDefault();
      break;
    case "Equal":
    case "NumpadAdd":
    case "ArrowUp":
      game.set_volume(Math.min(7, game.volume() + 1));
      volReadout.textContent = `${game.volume()} / 7`;
      e.preventDefault();
      break;
    case "Minus":
    case "NumpadSubtract":
    case "ArrowDown":
      game.set_volume(Math.max(0, game.volume() - 1));
      volReadout.textContent = `${game.volume()} / 7`;
      e.preventDefault();
      break;
    case "Digit1":
      scaleIdx = 0;
      applyScale();
      break;
    case "Digit2":
      scaleIdx = 2;
      applyScale();
      break;
    case "Digit3":
      scaleIdx = 3;
      applyScale();
      break;
    default:
      break;
  }
});

/* Sidebar controls */
btnPause.addEventListener("click", () => {
  if (game) game.toggle_pause();
});

btnScale.addEventListener("click", () => {
  scaleIdx = (scaleIdx + 1) % SCALES.length;
  applyScale();
});

btnVolUp.addEventListener("click", () => {
  if (!game) return;
  game.set_volume(Math.min(7, game.volume() + 1));
  volReadout.textContent = `${game.volume()} / 7`;
});

btnVolDown.addEventListener("click", () => {
  if (!game) return;
  game.set_volume(Math.max(0, game.volume() - 1));
  volReadout.textContent = `${game.volume()} / 7`;
});

btnUnlock.addEventListener("click", () => {
  if (!game) return;
  const on = btnUnlock.dataset.on !== "1";
  btnUnlock.dataset.on = on ? "1" : "0";
  btnUnlock.classList.toggle("is-active", on);
  btnUnlock.textContent = on ? "Unlock All: On" : "Unlock All";
  game.set_unlock_all(on);
});

btnForgetCache.addEventListener("click", async () => {
  await cacheClear();
  setStatus("Cleared cached files from this browser.");
});

/* Save Export / Import / Reset */
btnExportSave.addEventListener("click", () => {
  if (!game) return;
  const bytes = game.save_bytes();
  const blob = new Blob([bytes], { type: "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "MusicWorld.txt";
  a.click();
  URL.revokeObjectURL(url);
  setStatus("Exported 4,096-byte MusicWorld.txt save file.", "ok");
});

btnImportSave.addEventListener("click", () => inputSave.click());
inputSave.addEventListener("change", async () => {
  if (!game || !inputSave.files || !inputSave.files.length) return;
  const bytes = new Uint8Array(await inputSave.files[0].arrayBuffer());
  inputSave.value = "";
  if (bytes.length !== 4096) {
    setStatus(`Expected a 4,096-byte MusicWorld.txt file (got ${bytes.length} bytes).`, "error");
    return;
  }
  game.load_save(bytes);
  persistSave();
  setStatus("Imported MusicWorld.txt save file.", "ok");
});

btnResetSave.addEventListener("click", () => {
  if (!resetArmed) {
    resetArmed = true;
    btnResetSave.textContent = "Confirm?";
    resetTimer = window.setTimeout(() => {
      resetArmed = false;
      btnResetSave.textContent = "Reset";
    }, 3500);
    return;
  }
  window.clearTimeout(resetTimer);
  resetArmed = false;
  btnResetSave.textContent = "Reset";
  localStorage.removeItem(SAVE_KEY);
  if (game && currentPxo) {
    startEngine();
    setStatus("Save data cleared and game restarted.");
  } else {
    setStatus("Browser save data cleared.");
  }
});

window.addEventListener("resize", applyScale);
window.addEventListener("beforeunload", persistSave);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) persistSave();
});

applyScale();
checkCachedFiles();
