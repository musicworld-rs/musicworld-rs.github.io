const RELEASE_API = "https://api.github.com/repos/musicworld-rs/android/releases/latest";

async function hydrateLatestRelease() {
  try {
    const res = await fetch(RELEASE_API, {
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!res.ok) return;
    const rel = await res.json();
    const tag = rel.tag_name;
    const apk = (rel.assets || []).find((a) => a.name && a.name.endsWith(".apk"));
    if (!tag || !apk) return;

    const sizeMb = (apk.size / (1024 * 1024)).toFixed(2);
    const heroBtn = document.getElementById("hero-apk-btn");
    const heroLabel = document.getElementById("hero-apk-label");
    const rowBtn = document.getElementById("row-apk-btn");
    const versionMeta = document.getElementById("apk-version-meta");
    const notesLink = document.getElementById("row-release-notes");
    const shaEl = document.getElementById("apk-sha256");

    if (heroBtn) heroBtn.href = apk.browser_download_url;
    if (heroLabel) heroLabel.textContent = `Download Android APK (${tag})`;
    if (rowBtn) rowBtn.href = apk.browser_download_url;
    if (versionMeta) versionMeta.textContent = `${tag} · ${sizeMb} MB`;
    if (notesLink && rel.html_url) notesLink.href = rel.html_url;

    const body = rel.body || "";
    const shaMatch = body.match(/SHA-256:\*?\*?\s*`?([a-f0-9]{64})`?/i);
    if (shaMatch && shaEl) {
      shaEl.textContent = shaMatch[1];
    }
  } catch {
    // Keep static fallback metadata when offline or rate-limited.
  }
}

function wireCopyButtons() {
  document.querySelectorAll("[data-copy-target]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.getAttribute("data-copy-target");
      const target = id ? document.getElementById(id) : null;
      if (!target) return;
      const original = btn.textContent;
      try {
        await navigator.clipboard.writeText(target.textContent.trim());
        btn.textContent = "Copied";
        window.setTimeout(() => {
          btn.textContent = original;
        }, 1600);
      } catch {
        btn.textContent = "Copy failed";
        window.setTimeout(() => {
          btn.textContent = original;
        }, 1600);
      }
    });
  });
}

wireCopyButtons();
hydrateLatestRelease();
