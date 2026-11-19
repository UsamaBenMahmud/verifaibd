const API = "https://verifaibd.lovable.app/v1/analyze";
const $ = (id) => document.getElementById(id);
const out = (t) => { $("out").textContent = t; };

(async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let host = "";
  try { host = new URL(tab.url).hostname; } catch { host = ""; }
  $("host").textContent = host || "this page";
  const { key = "", sites = [] } = await chrome.storage.local.get(["key", "sites"]);
  $("key").value = key;
  $("allow").checked = sites.includes(host);
  const refresh = () => { $("go").disabled = !($("allow").checked && $("key").value.trim()); };
  refresh();
  $("key").oninput = async () => { await chrome.storage.local.set({ key: $("key").value.trim() }); refresh(); };
  $("allow").onchange = async () => {
    const s = new Set((await chrome.storage.local.get("sites")).sites || []);
    if ($("allow").checked) {
      const ok = await chrome.permissions.request({ origins: ["<all_urls>"] }).catch(() => false);
      if (!ok) { $("allow").checked = false; out("Permission is needed to read dragged media."); return; }
      s.add(host);
      chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["dropzone.js"] }).catch(() => {});
    } else s.delete(host);
    await chrome.storage.local.set({ sites: [...s] });
    refresh();
  };

  $("go").onclick = async () => {
    $("go").disabled = true;
    out("Recording up to 5 seconds…");
    try {
      const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: captureClip });
      if (!result || result.error) throw new Error(result?.error || "No playable video found.");
      out("Checking credit cost…");
      const bytes = Uint8Array.from(atob(result.b64), (c) => c.charCodeAt(0));
      const fd = new FormData();
      fd.append("file", new File([bytes], "clip.webm", { type: "video/webm" }));
      fd.append("media_kind", "video");
      fd.append("video_width", String(result.width)); fd.append("video_height", String(result.height));
      fd.append("video_seconds", String(result.seconds)); fd.append("max_credits", "0");
      const send = () => fetch(API, { method: "POST", headers: { "x-api-key": $("key").value.trim() }, body: fd });
      let res = await send();
      let j = await res.json().catch(() => ({}));
      if (res.status === 409 && j.code === "PRICE_CHANGED") {
        const cost = Number(j.credits);
        if (!Number.isInteger(cost) || cost <= 0) throw new Error("Could not read credit cost.");
        const approved = await new Promise((resolve) => {
          out(`This check costs ${cost} credit${cost === 1 ? "" : "s"}.`);
          const yes = document.createElement("button"), no = document.createElement("button");
          yes.textContent = "Confirm check"; no.textContent = "Cancel";
          yes.onclick = () => resolve(true); no.onclick = () => resolve(false); $("out").append(yes, no);
        });
        if (!approved) { out("Cancelled. No credits charged."); return; }
        fd.set("max_credits", String(cost)); out("Sending clip to VerifAI…");
        res = await send(); j = await res.json().catch(() => ({}));
      }
      if (!res.ok) throw new Error(j.error || `Request failed (${res.status})`);
      const v = j.report?.verdict || j.verdict;
      const label = { fake: "Likely Fake", real: "Likely Real", uncertain: "Uncertain" }[v] || String(v);
      $("out").innerHTML = "";
      const p = document.createElement("p"); const pill = document.createElement("span"); pill.className = `pill ${v}`; pill.textContent = label; p.append(pill, " automated estimate, not proof.");
      const a = document.createElement("a"); a.href = j.receipt_url; a.target = "_blank"; a.textContent = "Open signed report";
      $("out").append(p, a);
    } catch (e) {
      out(e.message);
    } finally { $("go").disabled = false; }
  };
})();

// Runs inside the page: records up to 5 s of the largest <video> and returns base64 WebM.
async function captureClip() {
  const vids = [...document.querySelectorAll("video")].filter((v) => v.videoWidth > 0);
  if (!vids.length) return { error: "No playing video found on this page." };
  const v = vids.sort((a, b) => b.videoWidth * b.videoHeight - a.videoWidth * a.videoHeight)[0];
  let stream;
  try { stream = v.captureStream ? v.captureStream() : v.mozCaptureStream(); }
  catch { return { error: "This site blocks capturing its video (protected or cross-origin)." }; }
  const vt = stream.getVideoTracks();
  if (!vt.length) return { error: "Could not read video frames from this player." };
  const rec = new MediaRecorder(new MediaStream(vt), { mimeType: "video/webm" });
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise((r) => (rec.onstop = r));
  if (v.paused) await v.play().catch(() => {});
  const started = performance.now();
  rec.start();
  setTimeout(() => rec.state !== "inactive" && rec.stop(), 5000);
  await done;
  const seconds = (performance.now() - started) / 1000;
  vt.forEach((track) => track.stop());
  const buf = new Uint8Array(await new Blob(chunks, { type: "video/webm" }).arrayBuffer());
  if (!buf.length) return { error: "Recorded clip was empty." };
  let s = ""; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return { b64: btoa(s), width: v.videoWidth, height: v.videoHeight, seconds };
}
