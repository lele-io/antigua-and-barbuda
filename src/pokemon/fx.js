// Pokémon Season juice: one pooled particle system, camera shake, screen flashes / vignette, and the DOM text beats of the catch
// (big odds, slammed tags, typed name, count-ups, banners, name cards). Every strength goes through `fxK()` (reduce shake / flashes setting).
import * as THREE from "three";

export const opts = { reduce: false, particles: 1 };
const fxK = () => (opts.reduce ? 0.25 : 1);

// ---- particles: one Points cloud, fixed pool, round soft dots in any colour, additive or not
const N = 3000;
export class Particles {
  constructor(scene, additive = true) {
    this.p = new Float32Array(N * 3); this.c = new Float32Array(N * 3); this.s = new Float32Array(N); this.a = new Float32Array(N);
    this.v = new Float32Array(N * 3); this.life = new Float32Array(N); this.max = new Float32Array(N); this.g = new Float32Array(N); this.drag = new Float32Array(N); this.s0 = new Float32Array(N);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.p, 3)); geo.setAttribute("color", new THREE.BufferAttribute(this.c, 3));
    geo.setAttribute("size", new THREE.BufferAttribute(this.s, 1)); geo.setAttribute("alpha", new THREE.BufferAttribute(this.a, 1));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA;
        void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * 300.0 / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vC; varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d); if (r > 0.5) discard; gl_FragColor = vec4(vC, vA * smoothstep(0.5, 0.15, r)); }`,
    });
    this.pts = new THREE.Points(geo, this.mat); this.pts.frustumCulled = false; scene.add(this.pts);
    this.i = 0;
  }
  // emit n particles at (x,y,z): o = { color, speed, up, size, life, gravity, spread, drag }
  emit(x, y, z, n, o = {}) {
    n = Math.max(1, Math.round(n * opts.particles));
    const col = new THREE.Color(o.color || "#ffffff");
    for (let k = 0; k < n; k++) {
      const i = this.i; this.i = (this.i + 1) % N;
      const sp = (o.speed ?? 4) * (0.4 + Math.random() * 0.8), th = Math.random() * 6.283, ph = Math.acos(1 - 2 * Math.random() * (o.spread ?? 1));
      this.p.set([x + (Math.random() - 0.5) * (o.jitter || 0), y, z + (Math.random() - 0.5) * (o.jitter || 0)], i * 3);
      this.v.set([Math.sin(ph) * Math.cos(th) * sp, Math.cos(ph) * sp + (o.up || 0), Math.sin(ph) * Math.sin(th) * sp], i * 3);
      const cc = o.colors ? new THREE.Color(o.colors[(Math.random() * o.colors.length) | 0]) : col;
      this.c.set([cc.r, cc.g, cc.b], i * 3);
      this.s0[i] = (o.size || 0.3) * (0.6 + Math.random() * 0.8); this.max[i] = this.life[i] = (o.life || 0.8) * (0.7 + Math.random() * 0.6);
      this.g[i] = o.gravity ?? 6; this.drag[i] = o.drag ?? 1.5;
    }
  }
  update(dt) {
    for (let i = 0; i < N; i++) {
      if (this.life[i] <= 0) { if (this.a[i]) { this.a[i] = 0; this.s[i] = 0; } continue; }
      this.life[i] -= dt; const k = Math.max(0, this.life[i] / this.max[i]), dr = Math.exp(-this.drag[i] * dt);
      this.v[i * 3] *= dr; this.v[i * 3 + 2] *= dr; this.v[i * 3 + 1] = this.v[i * 3 + 1] * dr - this.g[i] * dt;
      this.p[i * 3] += this.v[i * 3] * dt; this.p[i * 3 + 1] += this.v[i * 3 + 1] * dt; this.p[i * 3 + 2] += this.v[i * 3 + 2] * dt;
      this.a[i] = Math.min(1, k * 2); this.s[i] = this.s0[i] * (0.4 + 0.6 * k);
    }
    const g = this.pts.geometry; g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = g.attributes.size.needsUpdate = g.attributes.alpha.needsUpdate = true;
  }
  dispose() { this.pts.geometry.dispose(); this.mat.dispose(); this.pts.removeFromParent(); }
}

// ---- camera shake (trauma model) + FOV kick
export const cam = { trauma: 0, fov: 0 };
export const shake = (s) => { cam.trauma = Math.min(1, cam.trauma + s * fxK()); };
export const kick = (deg) => { cam.fov = Math.max(cam.fov, deg * fxK()); };
export function applyCam(camera, baseFov, t, dt) {
  const s = cam.trauma * cam.trauma;
  camera.position.x += Math.sin(t * 47) * s * 0.6; camera.position.y += Math.sin(t * 39 + 1) * s * 0.4;
  camera.rotation.z += Math.sin(t * 31 + 2) * s * 0.04;
  cam.trauma = Math.max(0, cam.trauma - dt * 1.6); cam.fov = Math.max(0, cam.fov - dt * 30);
  if (Math.abs(camera.fov - (baseFov + cam.fov)) > 0.01) { camera.fov = baseFov + cam.fov; camera.updateProjectionMatrix(); }
}

// ---- DOM layer for the catch beats
const $ = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
let layer = null;
export function fxLayer() { if (!layer) { layer = $("div", "pkfx"); document.body.append(layer); } return layer; }
export function flash(color = "#fff", dur = 0.25, peak = 0.9) {
  const e = $("div", "pkfx-flash"); e.style.background = color; e.style.setProperty("--p", peak * (opts.reduce ? 0.3 : 1)); e.style.animationDuration = dur + "s";
  fxLayer().append(e); setTimeout(() => e.remove(), dur * 1000 + 50);
}
const vig = () => { let v = fxLayer().querySelector(".pkfx-vig"); if (!v) { v = $("div", "pkfx-vig"); fxLayer().append(v); } return v; };
export function vignette(k, color = "#000") { const v = vig(); v.style.setProperty("--k", k); v.style.setProperty("--vc", color); }
// a text that slams in with overshoot; returns the element (caller removes it, or pass ttl)
export function slam(text, cls = "", ttl = 0, color = null) {
  const e = $("div", "pkfx-slam " + cls, text); if (color) e.style.setProperty("--c", color);
  fxLayer().append(e); if (ttl) setTimeout(() => e.remove(), ttl * 1000); return e;
}
export function punch(e) { e.classList.remove("punch"); void e.offsetWidth; e.classList.add("punch"); }
// odds rolling (numbers never jump): from a to b over dur, onStep(i) each new number
export function rollNumber(el, a, b, dur, fmt, onStep) {
  const steps = Math.max(1, Math.min(14, Math.round(dur / 0.08))); let i = 0;
  return new Promise((res) => { const go = () => { i++; const v = Math.round(a + (b - a) * (1 - Math.pow(1 - i / steps, 2))); el.textContent = fmt(v); onStep && onStep(i); if (i < steps) setTimeout(go, (dur / steps) * 1000); else res(); }; go(); });
}
export function typeText(el, text, step, onStep) {
  return new Promise((res) => { let i = 0; const go = () => { i++; el.textContent = text.slice(0, i); onStep && onStep(i); if (i < text.length) setTimeout(go, step * 1000); else res(); }; go(); });
}
export function confetti(n, colors) {
  n = Math.round(n * (opts.reduce ? 0.4 : 1));
  const box = $("div", "pkfx-conf"); fxLayer().append(box);
  for (let i = 0; i < n; i++) { const c = $("i"); c.style.cssText = `--x:${Math.random() * 100}vw;--dx:${(Math.random() - 0.5) * 30}vw;--r:${Math.random() * 1080 - 540}deg;--d:${1.6 + Math.random() * 1.4}s;--del:${Math.random() * 0.3}s;background:${colors[i % colors.length]}`; box.append(c); }
  setTimeout(() => box.remove(), 3600);
}
export function banner(title, sub, color, ttl = 4.5) {
  const e = $("div", "pkfx-banner"); e.style.setProperty("--c", color);
  e.append($("small", "", sub), $("b", "", title)); fxLayer().append(e); setTimeout(() => e.remove(), ttl * 1000);
}
export function nameCard(title, sub) {
  const e = $("div", "pkfx-card"); e.append($("b", "", title), $("small", "", sub)); fxLayer().append(e); setTimeout(() => e.remove(), 3200);
}
export const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
