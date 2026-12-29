// Records the game to a video file (.webm, 60 frames a second) with the browser's own video
// encoder (WebCodecs), and packs it into a WebM file here, so no other library is needed.
// main.js makes every frame from several pictures (real motion blur), so recording runs
// slower than real time, but the video plays back at the normal speed.
export const REC_FPS = 60;

export class Recorder {
  constructor() {
    this.active = false;
    this.busy = false;
  }

  static supported() {
    return typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';
  }

  async start(canvas) {
    if (this.active || this.busy) return false;
    const width = canvas.width & ~1, height = canvas.height & ~1; // (even sizes for the encoder)
    const base = { width, height, framerate: REC_FPS, bitrate: Math.round(width * height * REC_FPS * 0.12) };
    let config = null, codecId = '';
    for (const [codec, id] of [['vp09.00.10.08', 'V_VP9'], ['vp8', 'V_VP8']]) {
      try {
        const res = await VideoEncoder.isConfigSupported({ ...base, codec });
        if (res.supported) {
          config = { ...base, codec };
          codecId = id;
          break;
        }
      } catch (e) {
        // try the next one
      }
    }
    if (!config) return false;
    this.chunks = [];
    this.error = null;
    this.encoder = new VideoEncoder({
      output: (chunk) => {
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        this.chunks.push({ data, ms: Math.round(chunk.timestamp / 1000), key: chunk.type === 'key' });
      },
      error: (e) => (this.error = e),
    });
    this.encoder.configure(config);
    Object.assign(this, { width, height, codecId, frames: 0, active: true });
    return true;
  }

  // add what's on the canvas right now as the next frame
  addFrame(canvas) {
    if (!this.active) return;
    if (canvas.width < this.width || canvas.height < this.height || this.error) return this.stop();
    const frame = new VideoFrame(canvas, {
      timestamp: Math.round((this.frames * 1e6) / REC_FPS),
      duration: Math.round(1e6 / REC_FPS),
      visibleRect: { x: 0, y: 0, width: this.width, height: this.height },
    });
    this.encoder.encode(frame, { keyFrame: this.frames % (REC_FPS * 2) === 0 });
    frame.close();
    this.frames++;
  }

  get seconds() {
    return this.frames / REC_FPS;
  }

  // finish the file and download it. Returns how many seconds of video it was.
  async stop() {
    if (!this.active) return 0;
    this.active = false;
    this.busy = true;
    try {
      await this.encoder.flush();
      this.encoder.close();
      const secs = this.seconds;
      if (this.chunks.length) {
        const blob = new Blob(makeWebM(this.chunks, this.width, this.height, this.codecId, (this.frames * 1000) / REC_FPS), { type: 'video/webm' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        const t = new Date();
        const two = (n) => String(n).padStart(2, '0');
        a.download = `JetVibe ${t.getFullYear()}-${two(t.getMonth() + 1)}-${two(t.getDate())} ${two(t.getHours())}-${two(t.getMinutes())}-${two(t.getSeconds())}.webm`;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      }
      this.chunks = [];
      return secs;
    } finally {
      this.busy = false;
    }
  }
}

// ---------- a small WebM (Matroska) writer ----------
// Every element is: its ID, its size (always written as 8 bytes, which keeps the maths easy),
// then its contents. Returns a list of byte arrays for a Blob.
function idBytes(id) {
  const out = [];
  for (let v = id; v > 0; v = Math.floor(v / 256)) out.unshift(v % 256);
  return new Uint8Array(out);
}
function sizeBytes(n) {
  const b = new Uint8Array(8);
  b[0] = 0x01; // "the size takes 8 bytes"
  for (let i = 7, v = n; i >= 1; i--, v = Math.floor(v / 256)) b[i] = v % 256;
  return b;
}
function uintBytes(v, len = 0) {
  const out = [];
  for (let x = v; x > 0 || out.length === 0; x = Math.floor(x / 256)) out.unshift(x % 256);
  while (out.length < len) out.unshift(0);
  return new Uint8Array(out);
}
const length = (parts) => parts.reduce((s, p) => s + p.length, 0);
function el(id, children) {
  const parts = children.flat(Infinity);
  return [idBytes(id), sizeBytes(length(parts)), ...parts];
}
const uint = (id, v, len = 0) => el(id, [uintBytes(v, len)]);
const str = (id, s) => el(id, [new TextEncoder().encode(s)]);
function float(id, v) {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setFloat64(0, v);
  return el(id, [b]);
}

function makeWebM(chunks, width, height, codecId, durationMs) {
  const header = el(0x1a45dfa3, [uint(0x4286, 1), uint(0x42f7, 1), uint(0x42f2, 4), uint(0x42f3, 8), str(0x4282, 'webm'), uint(0x4287, 4), uint(0x4285, 2)]);
  const info = el(0x1549a966, [uint(0x2ad7b1, 1000000), str(0x4d80, 'JetVibe'), str(0x5741, 'JetVibe'), float(0x4489, durationMs)]);
  const tracks = el(0x1654ae6b, [
    el(0xae, [uint(0xd7, 1), uint(0x73c5, 1), uint(0x83, 1), str(0x86, codecId), uint(0x23e383, Math.round(1e9 / REC_FPS)), el(0xe0, [uint(0xb0, width), uint(0xba, height)])]),
  ]);

  // a new cluster at every key frame (every 2 seconds)
  const clusters = [];
  let cur = null;
  for (const c of chunks) {
    if (!cur || c.key) {
      cur = { ms: c.ms, blocks: [] };
      clusters.push(cur);
    }
    const head = new Uint8Array(4);
    const rel = c.ms - cur.ms;
    head[0] = 0x81; // track 1
    head[1] = (rel >> 8) & 0xff;
    head[2] = rel & 0xff;
    head[3] = c.key ? 0x80 : 0x00;
    cur.blocks.push(el(0xa3, [head, c.data]));
  }
  const clusterEls = clusters.map((c) => el(0x1f43b675, [uint(0xe7, c.ms), c.blocks]));

  // the seek head points to the cues (the list of where each cluster starts, for skipping
  // around in the video); its size doesn't depend on the numbers in it (fixed 8-byte position)
  const seekHead = (cuesPos) => el(0x114d9b74, [el(0x4dbb, [el(0x53ab, [idBytes(0x1c53bb6b)]), uint(0x53ac, cuesPos, 8)])]);
  let pos = length(seekHead(0).flat(Infinity)) + length(info) + length(tracks);
  const cuePoints = [];
  clusters.forEach((c, i) => {
    cuePoints.push(el(0xbb, [uint(0xb3, c.ms), el(0xb7, [uint(0xf7, 1), uint(0xf1, pos)])]));
    pos += length(clusterEls[i]);
  });
  const cues = el(0x1c53bb6b, cuePoints);
  const segment = el(0x18538067, [seekHead(pos), info, tracks, clusterEls, cues]);
  return [...header, ...segment];
}
