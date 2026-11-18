// Read real width/height/duration from file headers (MP4/MOV, WebM, PNG, JPEG, WebP, GIF).
// Pure byte parsing: runs on the server without storing anything.
export type Probe = { width: number; height: number; seconds?: number };

function u32(b: Uint8Array, o: number) { return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0; }

function probeMp4(b: Uint8Array): Probe | null {
  let width = 0, height = 0, seconds: number | undefined;
  const walk = (start: number, end: number) => {
    let o = start;
    while (o + 8 <= end) {
      let size = u32(b, o);
      const type = String.fromCharCode(b[o + 4], b[o + 5], b[o + 6], b[o + 7]);
      let hdr = 8;
      if (size === 1) { size = u32(b, o + 8) * 2 ** 32 + u32(b, o + 12); hdr = 16; }
      if (size === 0) size = end - o;
      if (size < hdr || o + size > end) break;
      if (type === "moov" || type === "trak") walk(o + hdr, o + size);
      else if (type === "mvhd") {
        const v = b[o + hdr];
        const ts = v === 1 ? u32(b, o + hdr + 20) : u32(b, o + hdr + 12);
        const dur = v === 1 ? u32(b, o + hdr + 24) * 2 ** 32 + u32(b, o + hdr + 28) : u32(b, o + hdr + 16);
        if (ts) seconds = dur / ts;
      } else if (type === "tkhd") {
        const w = u32(b, o + size - 8) / 65536, h = u32(b, o + size - 4) / 65536;
        if (w > 0 && h > 0 && w * h > width * height) { width = Math.round(w); height = Math.round(h); }
      }
      o += size;
    }
  };
  walk(0, b.length);
  return width && height ? { width, height, seconds } : null;
}

function readVint(b: Uint8Array, o: number, keepMarker: boolean): [number, number] | null {
  const first = b[o]; if (first === undefined) return null;
  let len = 1, mask = 0x80;
  while (len <= 8 && !(first & mask)) { len++; mask >>= 1; }
  if (len > 8) return null;
  let v = keepMarker ? first : first & (mask - 1);
  for (let i = 1; i < len; i++) v = v * 256 + b[o + i];
  return [v, len];
}

function probeWebm(b: Uint8Array): Probe | null {
  let width = 0, height = 0, seconds: number | undefined, scale = 1_000_000;
  const CONTAINERS = new Set([0x18538067, 0x1549a966, 0x1654ae6b, 0xae, 0xe0]);
  const walk = (start: number, end: number, depth: number) => {
    let o = start;
    while (o < end && depth < 6) {
      const id = readVint(b, o, true); if (!id) return;
      const sz = readVint(b, o + id[1], false); if (!sz) return;
      const data = o + id[1] + sz[1];
      const unknown = sz[0] >= 2 ** (7 * sz[1]) - 1;
      const stop = unknown ? end : Math.min(end, data + sz[0]);
      const uint = () => { let v = 0; for (let i = data; i < stop; i++) v = v * 256 + b[i]; return v; };
      if (CONTAINERS.has(id[0])) walk(data, stop, depth + 1);
      else if (id[0] === 0xb0) width = uint();
      else if (id[0] === 0xba) height = uint();
      else if (id[0] === 0x2ad7b1) scale = uint();
      else if (id[0] === 0x4489) {
        const dv = new DataView(b.buffer, b.byteOffset + data, stop - data);
        seconds = (stop - data === 4 ? dv.getFloat32(0) : dv.getFloat64(0));
      } else if (id[0] === 0x1f43b675) return; // first Cluster: headers done
      if (unknown) return;
      o = stop;
    }
  };
  walk(0, b.length, 0);
  if (seconds !== undefined) seconds = (seconds * scale) / 1e9;
  return width && height ? { width, height, seconds } : null;
}

function probeImage(b: Uint8Array): Probe | null {
  if (b[0] === 0x89 && b[1] === 0x50) return { width: u32(b, 16), height: u32(b, 20) };
  if (b[0] === 0x47 && b[1] === 0x49) return { width: b[6] | (b[7] << 8), height: b[8] | (b[9] << 8) };
  if (b[0] === 0xff && b[1] === 0xd8) {
    let o = 2;
    while (o + 9 < b.length) {
      if (b[o] !== 0xff) { o++; continue; }
      const m = b[o + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { height: (b[o + 5] << 8) | b[o + 6], width: (b[o + 7] << 8) | b[o + 8] };
      o += 2 + ((b[o + 2] << 8) | b[o + 3]);
    }
    return null;
  }
  if (String.fromCharCode(...b.slice(8, 12)) === "WEBP") {
    const t = String.fromCharCode(...b.slice(12, 16));
    if (t === "VP8X") return { width: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), height: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)) };
    if (t === "VP8 ") return { width: (b[26] | (b[27] << 8)) & 0x3fff, height: (b[28] | (b[29] << 8)) & 0x3fff };
    if (t === "VP8L") { const v = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24); return { width: (v & 0x3fff) + 1, height: ((v >> 14) & 0x3fff) + 1 }; }
  }
  return null;
}

export function probeMedia(bytes: Uint8Array): Probe | null {
  if (bytes.length < 16) return null;
  if (u32(bytes, 0) === 0x1a45dfa3) return probeWebm(bytes);
  if (String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]) === "ftyp") return probeMp4(bytes);
  return probeImage(bytes);
}
