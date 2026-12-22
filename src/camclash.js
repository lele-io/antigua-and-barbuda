// Camera domain clashes (owner 2026-12-21): online, player vs player only (never with bots). Two rounds use the webcam:
//  - "mog" (after Omoggle: both faces are rated, the higher score mogs): MediaPipe Face Landmarker gives 478 face points,
//    the score is pure geometry from them (symmetry, eye tilt, face width / height, jaw, eye spacing), like Omoggle's
//    landmark score. Omoggle's own code / weights aren't public, so the weights here are ours (MOG_W).
//  - "sixseven" (the "67 speed" challenge OhnePixel set a record in: pump your arms up and down as fast as you can):
//    MediaPipe Pose Landmarker (lite) tracks both wrists; every time the higher wrist swaps = one pump.
// MediaPipe Tasks Vision (Apache-2.0) loads from jsDelivr, the models from Google's model storage, only when a camera round
// starts. During the round the other players see you (owner 2026-12-21, like Omoggle: a wireframe alone looked "black"): a small
// 192x144 JPEG about 8 times a second (`snap`, sent in cmf) + your landmark outline on top. Nothing is stored or recorded.
// The camera is on only during the round (stopCamera in Match.endClash / dispose).

const MP = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0";
const MODEL = {
  face: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
  pose: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
};
export const CAM_KIND = { mog: "face", sixseven: "pose" };
// can this device play a camera round at all? (no permission needed: enumerateDevices lists cameras without labels)
export async function hasCamera() {
  if (!navigator.mediaDevices?.enumerateDevices || !navigator.mediaDevices.getUserMedia) return false;
  try { return (await navigator.mediaDevices.enumerateDevices()).some((d) => d.kind === "videoinput"); } catch (e) { return false; }
}

let vision = null, fileset = null, stream = null, video = null;
const tasks = {};
function task(kind) {
  return tasks[kind] ||= (async () => {
    vision ||= await import(/* @vite-ignore */ MP + "/vision_bundle.mjs");
    fileset ||= await vision.FilesetResolver.forVisionTasks(MP + "/wasm");
    const T = kind === "face" ? vision.FaceLandmarker : vision.PoseLandmarker;
    const opt = (delegate) => ({ baseOptions: { modelAssetPath: MODEL[kind], delegate }, runningMode: "VIDEO", ...(kind === "face" ? { numFaces: 1 } : { numPoses: 1 }) });
    try { return await T.createFromOptions(fileset, opt("GPU")); } catch (e) { return await T.createFromOptions(fileset, opt("CPU")); }
  })().catch((e) => { delete tasks[kind]; throw e; });
}
async function camera() {
  if (video && stream?.active) return video;
  stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: "user" }, audio: false });
  video = document.createElement("video"); video.muted = true; video.playsInline = true; video.srcObject = stream;
  await video.play();
  return video;
}
// download + start both models in the background (online match start, when camera rounds can happen): ~14 MB the first time,
// then cached by the browser; the camera itself stays off
export function preloadCam() { for (const k of ["face", "pose"]) task(k).catch(() => {}); }
export function stopCamera() { stream?.getTracks().forEach((t) => t.stop()); stream = null; video = null; }

// ---------------------------------------------------------------- mog score (0..10) from one frame's face landmarks
const MOG_W = { sym: 0.3, tilt: 0.2, fwhr: 0.2, jaw: 0.15, eyes: 0.15 };
const PAIRS = [[33, 263], [133, 362], [61, 291], [234, 454], [172, 397], [70, 300], [50, 280], [58, 288], [105, 334]];
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const bell = (x, mid, w) => Math.exp(-(((x - mid) / w) ** 2));
export function mogScore(lm, aspect = 4 / 3) {
  const P = (i) => [lm[i].x * aspect, lm[i].y], d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const nose = P(1), cl = P(234), cr = P(454), faceW = d(cl, cr);
  if (faceW < 0.08) return null;   // too far from the camera
  const yaw = (d(nose, cl) - d(nose, cr)) / (d(nose, cl) + d(nose, cr));
  if (Math.abs(yaw) > 0.22) return null;   // not facing the camera: the frame doesn't count
  // face frame: x along the inner eye corners, y down the midline (rolling your head doesn't change the score)
  const il = P(133), ir = P(362), roll = Math.atan2(ir[1] - il[1], ir[0] - il[0]), c = Math.cos(-roll), s = Math.sin(-roll);
  const mid = P(168), F = (i) => { const p = P(i), x = p[0] - mid[0], y = p[1] - mid[1]; return [x * c - y * s, x * s + y * c]; };
  // symmetry: each left / right pair should sit at the same distance from the midline and the same height
  let asym = 0;
  for (const [a, b] of PAIRS) { const A = F(a), B = F(b); asym += Math.abs(Math.abs(A[0]) - Math.abs(B[0])) + Math.abs(A[1] - B[1]); }
  const sym = clamp01(1 - (asym / PAIRS.length / faceW) * 9);
  // canthal tilt: outer eye corner above the inner one (degrees, y is down)
  const tiltOf = (inner, outer) => { const I = F(inner), O = F(outer); return Math.atan2(I[1] - O[1], Math.abs(O[0] - I[0])) * 180 / Math.PI; };
  const tiltDeg = (tiltOf(133, 33) + tiltOf(362, 263)) / 2, tilt = clamp01((tiltDeg + 2) / 9);
  // face width / height ratio (cheekbones / brow to upper lip)
  const brow = [(F(105)[0] + F(334)[0]) / 2, (F(105)[1] + F(334)[1]) / 2], lip = F(0), fwhr = bell(faceW / Math.max(1e-6, lip[1] - brow[1]), 1.95, 0.4);
  const jaw = bell(d(F(172), F(397)) / faceW, 0.86, 0.14);
  const eyeW = (d(F(33), F(133)) + d(F(263), F(362))) / 2, eyes = bell(d(F(133), F(362)) / Math.max(1e-6, eyeW), 1.05, 0.3);
  const parts = { sym, tilt, fwhr, jaw, eyes };
  const w = Object.entries(MOG_W).reduce((t, [k, v]) => t + v * parts[k], 0);
  return { total: 2 + 7.8 * w, parts, tiltDeg };
}

// ---------------------------------------------------------------- what gets drawn / sent: a few landmark points per frame
const FACE_LINES = [
  [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109, 10],
  [33, 160, 158, 133, 153, 144, 33], [362, 385, 387, 263, 373, 380, 362], [70, 63, 105, 66, 107], [336, 296, 334, 293, 300],
  [61, 40, 37, 0, 267, 270, 291, 321, 314, 17, 84, 91, 61], [168, 6, 197, 195, 5, 4, 1]];
const POSE_IDX = [0, 11, 12, 13, 14, 15, 16, 23, 24], POSE_LINES = [[5, 3, 1, 2, 4, 6], [1, 7, 8, 2], [0, 0]];   // (indexes into POSE_IDX)
const FACE_IDX = [...new Set(FACE_LINES.flat())], FACE_AT = Object.fromEntries(FACE_IDX.map((v, i) => [v, i]));
const FACE_LINES_I = FACE_LINES.map((l) => l.map((v) => FACE_AT[v]));
// landmarks -> flat [x0, y0, x1, y1...] 0..255 (mirrored like a selfie)
const pack = (lm, idx) => idx.flatMap((i) => [Math.round((1 - lm[i].x) * 255), Math.round(lm[i].y * 255)]);
// draw a packed point list as glowing lines
export function drawPoints(g, f, kind, W, H, color) {
  if (!f?.length) return;
  const lines = kind === "face" ? FACE_LINES_I : POSE_LINES, X = (i) => (f[2 * i] / 255) * W, Y = (i) => (f[2 * i + 1] / 255) * H;
  g.save(); g.strokeStyle = color; g.lineWidth = 2; g.shadowColor = color; g.shadowBlur = 8; g.lineJoin = "round";
  for (const l of lines) { g.beginPath(); l.forEach((i, k) => (k ? g.lineTo(X(i), Y(i)) : g.moveTo(X(i), Y(i)))); g.stroke(); }
  if (kind === "pose") { g.fillStyle = color; for (const i of [5, 6]) { g.beginPath(); g.arc(X(i), Y(i), 6, 0, Math.PI * 2); g.fill(); } }
  g.restore();
}

const PUMP_H = 0.07;   // 6-7: dead zone in shoulder widths (~3 cm) around your hands' resting height difference
// ---------------------------------------------------------------- one player's camera round
export class CamRound {
  constructor(mode) {
    this.mode = mode; this.kind = CAM_KIND[mode]; this.state = "loading"; this.err = "";
    this.live = null; this.best = 0; this.reps = 0; this.side = 0; this.f = null; this.parts = null; this.lastT = -1; this.ts = 0; this.miss = 0;
    Promise.all([task(this.kind), camera()]).then(([t, v]) => { this.t = t; this.v = v; this.state = "on"; })
      .catch((e) => { this.state = "err"; this.err = e?.name === "NotAllowedError" ? "Camera blocked" : e?.name === "NotFoundError" ? "No camera" : "Camera / AI didn't load"; });
  }
  // the player's score in this round: mog = best 10x score (0..100), sixseven = pumps
  get points() { return this.mode === "mog" ? Math.round(this.best * 10) : this.reps; }
  get shown() { return this.mode === "mog" ? (this.live == null ? "—" : this.live.toFixed(1)) : String(this.reps); }
  // run the model on the newest camera frame (≈30 Hz); count only while `counting`
  step(counting) {
    if (this.state !== "on" || this.v.readyState < 2 || this.v.currentTime === this.lastT) return;
    this.lastT = this.v.currentTime;
    const now = performance.now(); this.ts = Math.max(this.ts + 1, now);   // timestamps must keep rising
    let r; try { r = this.t.detectForVideo(this.v, this.ts); } catch (e) { return; }
    if (this.kind === "face") {
      const lm = r.faceLandmarks?.[0];
      if (!lm) { this.f = null; this.miss++; return; }
      this.f = pack(lm, FACE_IDX);
      const s = mogScore(lm, this.v.videoWidth / this.v.videoHeight || 4 / 3);
      if (!s) { this.miss++; return; }
      this.miss = 0; this.parts = s.parts;
      this.live = this.live == null ? s.total : this.live * 0.85 + s.total * 0.15;   // smoothed: one lucky frame can't win it
      if (counting) this.best = Math.max(this.best, this.live);
    } else {
      const lm = r.landmarks?.[0];
      if (!lm) { this.f = null; this.miss++; return; }
      this.f = pack(lm, POSE_IDX); this.miss = 0;
      const ls = lm[11], rs = lm[12], lw = lm[15], rw = lm[16];
      if ((lw.visibility ?? 1) < 0.2 || (rw.visibility ?? 1) < 0.2) return;
      // which hand is higher, measured from where your hands usually sit (slow average), so small natural pumps count
      // (owner: the fixed 0.28-shoulder-width gap needed exaggerated moves). Small dead zone PUMP_H: jitter isn't a pump.
      const sw = Math.max(0.05, Math.hypot(ls.x - rs.x, ls.y - rs.y)), dy = (lw.y - rw.y) / sw;
      this.mid = this.mid == null ? dy : this.mid + (dy - this.mid) * 0.04;
      const d = dy - this.mid, side = d > PUMP_H ? 1 : d < -PUMP_H ? -1 : 0;
      if (side && side !== this.side) { if (this.side && counting) this.reps++; this.side = side; }
    }
  }
  // a small mirrored JPEG of the camera for the other players (data URL, ~6-9 KB)
  snap() {
    if (this.state !== "on" || this.v.readyState < 2) return null;
    const c = this.sc ||= Object.assign(document.createElement("canvas"), { width: 192, height: 144 }), g = c.getContext("2d");
    g.save(); g.translate(192, 0); g.scale(-1, 1); g.drawImage(this.v, 0, 0, 192, 144); g.restore();
    try { return c.toDataURL("image/jpeg", 0.55); } catch (e) { return null; }
  }
  // my own preview: the mirrored camera + my wireframe
  drawSelf(g, W, H, color) {
    g.clearRect(0, 0, W, H);
    if (this.state === "on" && this.v.readyState >= 2) { g.save(); g.translate(W, 0); g.scale(-1, 1); g.globalAlpha = 0.85; g.drawImage(this.v, 0, 0, W, H); g.restore(); }
    drawPoints(g, this.f, this.kind, W, H, color);
  }
}
