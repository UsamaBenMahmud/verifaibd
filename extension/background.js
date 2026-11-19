// Fetches dragged media and sends it to VerifAI with the user's own API key.
const API = "https://verifaibd.lovable.app/v1/analyze";
const MAX = 25 * 1024 * 1024;
const toB64 = (buf) => { let s = ""; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const fromB64 = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));

chrome.runtime.onMessage.addListener((msg, _s, reply) => {
  (async () => {
    if (msg.type === "fetch-media") {
      const r = await fetch(msg.url, { credentials: "omit" });
      if (!r.ok) throw new Error(`Could not download media (${r.status})`);
      const buf = await r.arrayBuffer();
      if (buf.byteLength > MAX) throw new Error("Media is larger than 25 MB.");
      return { b64: toB64(buf), type: r.headers.get("content-type") || "" };
    }
    if (msg.type === "analyze") {
      const { key = "" } = await chrome.storage.local.get("key");
      if (!key) throw new Error("Add your API key in the VerifAI popup first.");
      const fd = new FormData();
      fd.append("file", new File([fromB64(msg.b64)], msg.name || "clip.webm", { type: msg.mime || "video/webm" }));
      for (const field of ["media_kind", "image_width", "image_height", "image_bytes", "video_width", "video_height", "video_seconds"]) {
        if (msg.media?.[field] !== undefined) fd.append(field, String(msg.media[field]));
      }
      fd.append("max_credits", String(Number.isFinite(msg.max_credits) ? msg.max_credits : 0));
      const res = await fetch(API, { method: "POST", headers: { "x-api-key": key }, body: fd });
      const j = await res.json().catch(() => ({}));
      if (res.status === 409 && j.code === "PRICE_CHANGED") return j;
      if (!res.ok) throw new Error(j.error || `Request failed (${res.status})`);
      return j;
    }
  })().then((d) => reply({ ok: true, d }), (e) => reply({ ok: false, error: e.message }));
  return true;
});

// Inject the drop zone on allowed sites only.
chrome.tabs.onUpdated.addListener(async (tabId, info, tab) => {
  if (info.status !== "complete" || !tab.url?.startsWith("http")) return;
  const { sites = [] } = await chrome.storage.local.get("sites");
  if (!sites.includes(new URL(tab.url).hostname)) return;
  chrome.scripting.executeScript({ target: { tabId }, files: ["dropzone.js"] }).catch(() => {});
});

// Right-click "Verify with VerifAI" on any image or video.
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: "verifai-check", title: "Verify with VerifAI", contexts: ["image", "video"] });
});
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== "verifai-check" || !tab?.id || !info.srcUrl) return;
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["dropzone.js"] });
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: (u) => window.__verifaiRun?.(u), args: [info.srcUrl] });
  } catch { /* page blocks scripts (e.g. browser pages) */ }
});
