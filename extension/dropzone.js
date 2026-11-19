// Floating VerifAI drop zone: drag an image or video from the page onto it.
(() => {
  if (window.__verifaiDrop) return; window.__verifaiDrop = true;
  const box = document.createElement("div");
  box.setAttribute("role", "region"); box.setAttribute("aria-label", "VerifAI drop zone");
  box.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483647;width:220px;padding:12px;border-radius:14px;background:#FAFAF7;color:#1B1F3B;font:13px/1.4 system-ui,sans-serif;border:2px dashed #2F5DFF;box-shadow:0 8px 30px rgba(27,31,59,.18)";
  const out = document.createElement("div"); out.setAttribute("aria-live", "polite");
  out.textContent = "VerifAI: drop an image or video here";
  const close = document.createElement("button"); close.textContent = "×"; close.setAttribute("aria-label", "Hide VerifAI drop zone");
  close.style.cssText = "position:absolute;top:2px;right:6px;background:none;border:0;color:#5B5F78;font-size:16px;cursor:pointer";
  close.onclick = () => box.remove();
  box.append(close, out); document.documentElement.append(box);
  const say = (t) => { out.textContent = t; };
  const send = (m) => new Promise((res, rej) => chrome.runtime.sendMessage(m, (r) => r?.ok ? res(r.d) : rej(new Error(r?.error || "Extension error"))));
  const b64 = async (blob) => { const u = new Uint8Array(await blob.arrayBuffer()); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
  const fromB64 = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));

  async function imageToClip(blob) {
    const bmp = await createImageBitmap(blob);
    const media = { media_kind: "image", image_width: bmp.width, image_height: bmp.height, image_bytes: blob.size };
    const sc = Math.min(1, 960 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * sc / 2) * 2; c.height = Math.round(bmp.height * sc / 2) * 2;
    const ctx = c.getContext("2d"); const draw = () => ctx.drawImage(bmp, 0, 0, c.width, c.height); draw();
    const rec = new MediaRecorder(c.captureStream(15), { mimeType: "video/webm" }); const ch = [];
    rec.ondataavailable = (e) => e.data.size && ch.push(e.data); const done = new Promise((r) => (rec.onstop = r));
    rec.start(250); const iv = setInterval(draw, 66); await new Promise((r) => setTimeout(r, 3000)); clearInterval(iv); rec.stop(); await done;
    rec.stream.getTracks().forEach((track) => track.stop()); bmp.close();
    return { blob: new Blob(ch, { type: "video/webm" }), media };
  }

  async function videoInfo(blob) {
    const url = URL.createObjectURL(blob), video = document.createElement("video");
    try {
      await new Promise((resolve, reject) => { video.onloadedmetadata = resolve; video.onerror = () => reject(new Error("Could not read video details.")); video.src = url; });
      if (!Number.isFinite(video.duration)) {
        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error("Could not read video length. Use the page capture instead.")), 5000);
          video.ontimeupdate = () => { if (Number.isFinite(video.duration)) { clearTimeout(timer); resolve(); } };
          video.currentTime = 1e10;
        });
      }
      if (!(video.duration > 0) || video.duration > 30) throw new Error("Choose a video up to 30 seconds, or use the page capture.");
      return { media_kind: "video", video_width: video.videoWidth, video_height: video.videoHeight, video_seconds: video.duration };
    } finally { video.removeAttribute("src"); video.load(); URL.revokeObjectURL(url); }
  }

  box.addEventListener("dragover", (e) => { e.preventDefault(); box.style.borderColor = "#1B1F3B"; });
  box.addEventListener("dragleave", () => { box.style.borderColor = "#2F5DFF"; });
  async function run(blob, url) {
    try {
      if (!blob) {
        if (!/^https?:/.test(url)) throw new Error("Drag an image or video (not text).");
        say("Downloading media…");
        const r = await send({ type: "fetch-media", url });
        blob = new Blob([fromB64(r.b64)], { type: r.type });
      }
      let mime = blob.type || "";
      let media;
      if (mime.startsWith("image/")) { say("Preparing image…"); const prepared = await imageToClip(blob); blob = prepared.blob; media = prepared.media; mime = "video/webm"; }
      else if (!/^video\/(mp4|webm|quicktime)/.test(mime)) throw new Error("Only images or MP4/WebM/MOV videos work.");
      else media = await videoInfo(blob);
      const request = { type: "analyze", b64: await b64(blob), mime: mime.split(";")[0], name: mime.includes("mp4") ? "clip.mp4" : "clip.webm", media, max_credits: 0 };
      say("Checking credit cost…");
      let j = await send(request);
      if (j.code === "PRICE_CHANGED") {
        const cost = Number(j.credits);
        if (!Number.isInteger(cost) || cost <= 0) throw new Error("Could not read credit cost.");
        const approved = await new Promise((resolve) => {
          out.textContent = `This check costs ${cost} credit${cost === 1 ? "" : "s"}. `;
          const yes = document.createElement("button"), no = document.createElement("button");
          yes.textContent = "Confirm check"; no.textContent = "Cancel";
          for (const button of [yes, no]) button.style.cssText = "display:block;width:100%;margin-top:6px;padding:6px;border:1px solid currentColor;border-radius:6px;cursor:pointer;font:inherit";
          yes.onclick = () => resolve(true); no.onclick = () => resolve(false);
          out.append(yes, no);
        });
        if (!approved) { say("Cancelled. No credits charged."); return; }
        request.max_credits = cost;
        say("Checking with VerifAI…");
        j = await send(request);
        if (j.code === "PRICE_CHANGED") throw new Error("Price changed. No credits charged. Start again to confirm the new cost.");
      }
      const label = String(j.verdict || "").replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
      const pf = typeof j.score === "number" ? (j.score > 1 ? j.score / 100 : j.score) : null;
      out.textContent = "";
      const p = document.createElement("p"); p.style.margin = "0 0 6px"; const v = String(j.verdict || "").toLowerCase(); const col = v.includes("fake") ? "#C62828" : v.includes("real") ? "#1E7D4F" : "#B26A00";
      const pill = document.createElement("span"); pill.textContent = label; pill.style.cssText = `display:inline-block;padding:2px 9px;border-radius:999px;background:${col};color:#fff;font-weight:700;margin-right:4px`;
      p.append(pill, `${typeof pf === "number" ? `${(pf * 100).toFixed(1)}% fake · ` : ""}estimate, not proof. Media deleted after check.`);
      const a = document.createElement("a"); a.href = j.receipt_url; a.target = "_blank"; a.rel = "noopener"; a.textContent = "Open full report"; a.style.color = "#2F5DFF";
      out.append(p, a);
    } catch (err) { say(err.message); }
  }
  window.__verifaiRun = (url) => { if (!box.isConnected) document.documentElement.append(box); run(null, url); };
  box.addEventListener("drop", (e) => {
    e.preventDefault(); box.style.borderColor = "#2F5DFF";
    run(e.dataTransfer.files?.[0] || null, e.dataTransfer.getData("text/uri-list") || e.dataTransfer.getData("text/plain"));
  });
})();
