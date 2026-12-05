// Domain clash intro (owner's ref: the anime's three-way domain clash, done here with two people): the screen splits into two
// slanted panels with a black gap, each a live close-up of one domain owner, duotoned in their technique color, with falling
// light streaks, grain and a vignette. Both close-ups are rendered into render targets and composited by one shader quad,
// drawn over the normal frame (Match.postRender) while the clash announcement runs.
import * as THREE from "three";

const VERT = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D tA, tB;
uniform vec3 cA, cB;
uniform float time, k, aspect;
float hash(float n) { return fract(sin(n) * 43758.5453); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 duo(vec3 src, vec3 col) {
  float l = dot(src, vec3(0.299, 0.587, 0.114));
  l = pow(smoothstep(0.0, 0.62, l), 0.95);                           // punchy: deep shadows, hot highlights
  vec3 dark = col * 0.07, light = mix(col, vec3(1.0), 0.55);
  vec3 c = l < 0.55 ? mix(dark, col * 0.75, l / 0.55) : mix(col * 0.75, light, (l - 0.55) / 0.45);
  return mix(c, src * col * 1.3, 0.12);
}
vec3 streaks(vec2 uv, vec3 col, float seed) {
  float n = floor(uv.x * 180.0);
  float r = hash(n + seed), r2 = hash(n * 1.7 + seed + 3.1);
  float speed = 0.9 + r * 2.6, len = 0.15 + r2 * 0.5;
  float y = fract(uv.y * 0.6 + time * speed + r * 7.0);
  float s = smoothstep(1.0 - len, 1.0, y) * step(0.45, r2);
  float x = abs(fract(uv.x * 180.0) - 0.5);
  float core = smoothstep(0.5, 0.0, x);
  return (col * 1.4 + vec3(0.35)) * s * core * (0.35 + r * 0.9);
}
void main() {
  vec2 uv = vUv;
  float e = 1.0 - pow(1.0 - clamp(k * 3.2, 0.0, 1.0), 3.0);          // slide-in
  float edge = 0.5 + (0.5 - uv.y) * 0.16;                            // the slanted split
  float d = uv.x - edge;
  float gap = 0.014 + 0.05 * (1.0 - e);
  bool left = d < 0.0;
  // each panel samples its close-up re-centered on the panel (subject in the middle of its half)
  float slide = (1.0 - e) * 0.6;
  vec2 su = left ? vec2(uv.x + 0.24 + slide, uv.y) : vec2(uv.x - 0.24 - slide, uv.y);
  vec3 col = left ? cA : cB;
  vec3 src = left ? texture2D(tA, su).rgb : texture2D(tB, su).rgb;
  vec3 c = duo(src, col);
  c += streaks(uv + vec2(0.0, left ? 0.0 : 0.37), col, left ? 1.0 : 9.0);
  // panel vignette + rim light toward the gap
  float pd = abs(d);
  c *= 0.55 + 0.45 * smoothstep(0.0, 0.25, pd);
  c += col * smoothstep(0.05, 0.0, pd - gap) * 0.6;
  vec2 q = uv - 0.5; c *= 1.0 - dot(q * vec2(1.1, 1.4), q * vec2(1.1, 1.4)) * 0.9;
  // grain
  c += (hash2(uv * vec2(aspect * 900.0, 900.0) + time * 37.0) - 0.5) * 0.09;
  // the black gap, and a thin black frame
  if (pd < gap) c = vec3(0.0);
  float fr = min(min(uv.x, 1.0 - uv.x) * aspect, min(uv.y, 1.0 - uv.y));
  if (fr < 0.012) c = vec3(0.0);
  // a white flash at the very start
  c = mix(c, vec3(1.0), smoothstep(0.08, 0.0, k) * 0.9);
  gl_FragColor = vec4(pow(max(c, 0.0), vec3(1.0 / 2.2)), 1.0);
}`;

export class ClashPanels {
  constructor() {
    this.rtA = new THREE.WebGLRenderTarget(16, 16); this.rtB = new THREE.WebGLRenderTarget(16, 16);
    this.camA = new THREE.PerspectiveCamera(32, 1, 0.1, 400); this.camB = this.camA.clone();
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: { tA: { value: this.rtA.texture }, tB: { value: this.rtB.texture }, cA: { value: new THREE.Color() }, cB: { value: new THREE.Color() }, time: { value: 0 }, k: { value: 0 }, aspect: { value: 1 } },
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); this.quad.frustumCulled = false;
    this.qScene = new THREE.Scene(); this.qScene.add(this.quad);
    this.qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
  // camera on one player's face: in front of them, a bit low, tilted (left panel leans one way, right the other)
  aim(cam, p, t, lean) {
    const s = p.avatar?.scale.y || 1, head = p.root.position.clone(); head.y += 1.2 * s;
    const f = p.facing.clone().setY(0); if (f.lengthSq() < 1e-4) f.set(p.side ? -p.side : 1, 0, 0); f.normalize();
    const side = new THREE.Vector3(-f.z, 0, f.x), r = THREE.MathUtils.lerp(2.9, 2.3, Math.min(1, t / 2.4)) * s;
    cam.position.copy(head).addScaledVector(f, r).addScaledVector(side, lean * 0.5 * s); cam.position.y -= 0.28 * s;
    cam.up.set(Math.sin(lean * 0.1), 1, 0).normalize();
    cam.lookAt(head.x, head.y - 0.12 * s, head.z);
    cam.rotateZ(lean * 0.09);
  }
  draw(renderer, scene, a, b, colA, colB, t, k) {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const w = Math.max(64, Math.round(size.x * 0.7)), hh = Math.max(64, Math.round(size.y * 0.7));
    if (this.rtA.width !== w || this.rtA.height !== hh) { this.rtA.setSize(w, hh); this.rtB.setSize(w, hh); }
    for (const c of [this.camA, this.camB]) { c.aspect = w / hh; c.updateProjectionMatrix(); }
    this.aim(this.camA, a, t, 1); this.aim(this.camB, b, t, -1);
    const vis = [a, b].map((p) => [p, p.avatar?.visible, p.root.visible]);
    for (const [p] of vis) { p.root.visible = true; if (p.avatar) p.avatar.visible = true; }
    const prev = renderer.getRenderTarget(), auto = renderer.autoClear; renderer.autoClear = true;
    renderer.setRenderTarget(this.rtA); renderer.render(scene, this.camA);
    renderer.setRenderTarget(this.rtB); renderer.render(scene, this.camB);
    renderer.setRenderTarget(null);
    const u = this.mat.uniforms; u.cA.value.set(colA); u.cB.value.set(colB); u.time.value = t; u.k.value = k; u.aspect.value = size.x / size.y;
    renderer.render(this.qScene, this.qCam);
    renderer.setRenderTarget(prev); renderer.autoClear = auto;
    for (const [p, av, rv] of vis) { p.root.visible = rv; if (p.avatar) p.avatar.visible = av; }
  }
  dispose() { this.rtA.dispose(); this.rtB.dispose(); this.mat.dispose(); this.quad.geometry.dispose(); }
}
