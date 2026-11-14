// Floating VerifAI drop zone: drag an image or video from the page onto it.
(() => {
  if (window.__verifaiDrop) return; window.__verifaiDrop = true;
  const box = document.createElement("div");
  box.setAttribute("role", "region"); box.setAttribute("aria-label", "VerifAI drop zone");
  box.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483647;width:220px;padding:12px;border-radius:14px;background:#0f0d1f;color:#ece9ff;font:13px/1.4 system-ui,sans-serif;border:2px dashed #7c5cff;box-shadow:0 8px 30px rgba(0,0,0,.4)";
  const out = document.createElement("div"); out.setAttribute("aria-live", "polite");
  out.textContent = "VerifAI: drop an image or video here";
  const close = document.createElement("button"); close.textContent = "×"; close.setAttribute("aria-label", "Hide VerifAI drop zone");
  close.style.cssText = "position:absolute;top:2px;right:6px;background:none;border:0;color:#a9a3cf;font-size:16px;cursor:pointer";
  close.onclick = () => box.remove();
  box.append(close, out); document.documentElement.append(box);
  const say = (t) => { out.textContent = t; };
  const send = (m) => new Promise((res, rej) => chrome.runtime.sendMessage(m, (r) => r?.ok ? res(r.d) : rej(new Error(r?.error || "Extension error"))));
  const b64 = async (blob) => { const u = new Uint8Array(await blob.arrayBuffer()); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
  const fromB64 = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));

  async function imageToClip(blob) {
    const bmp = await createImageBitmap(blob);
    const sc = Math.min(1, 960 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * sc / 2) * 2; c.height = Math.round(bmp.height * sc / 2) * 2;
    const ctx = c.getContext("2d"); const draw = () => ctx.drawImage(bmp, 0, 0, c.width, c.height); draw();
    const rec = new MediaRecorder(c.captureStream(15), { mimeType: "video/webm" }); const ch = [];
    rec.ondataavailable = (e) => e.data.size && ch.push(e.data); const done = new Promise((r) => (rec.onstop = r));
    rec.start(250); const iv = setInterval(draw, 66); await new Promise((r) => setTimeout(r, 3000)); clearInterval(iv); rec.stop(); await done;
    return new Blob(ch, { type: "video/webm" });
  }

  box.addEventListener("dragover", (e) => { e.preventDefault(); box.style.borderColor = "#22d3ee"; });
  box.addEventListener("dragleave", () => { box.style.borderColor = "#7c5cff"; });
  box.addEventListener("drop", async (e) => {
    e.preventDefault(); box.style.borderColor = "#7c5cff";
    try {
      let blob = e.dataTransfer.files?.[0] || null;
      if (!blob) {
        const url = e.dataTransfer.getData("text/uri-list") || e.dataTransfer.getData("text/plain");
        if (!/^https?:/.test(url)) throw new Error("Drag an image or video (not text).");
        say("Downloading media…");
        const r = await send({ type: "fetch-media", url });
        blob = new Blob([fromB64(r.b64)], { type: r.type });
      }
      let mime = blob.type || "";
      if (mime.startsWith("image/")) { say("Preparing image…"); blob = await imageToClip(blob); mime = "video/webm"; }
      else if (!/^video\/(mp4|webm|quicktime)/.test(mime)) throw new Error("Only images or MP4/WebM/MOV videos work.");
      say("Checking with VerifAI…");
      const j = await send({ type: "analyze", b64: await b64(blob), mime: mime.split(";")[0], name: mime.includes("mp4") ? "clip.mp4" : "clip.webm" });
      const v = j.report?.verdict || j.verdict;
      const label = { fake: "Likely Fake", real: "Likely Real", uncertain: "Uncertain" }[v] || String(v);
      const pf = j.report?.fake_probability ?? j.fake_probability;
      out.textContent = "";
      const p = document.createElement("p"); p.style.margin = "0 0 6px"; p.textContent = `${label}${typeof pf === "number" ? ` · ${(pf * 100).toFixed(1)}% fake` : ""} — estimate, not proof.`;
      const a = document.createElement("a"); a.href = j.receipt_url; a.target = "_blank"; a.rel = "noopener"; a.textContent = "Open full report"; a.style.color = "#b8a8ff";
      out.append(p, a);
    } catch (err) { say(err.message); }
  });
})();
