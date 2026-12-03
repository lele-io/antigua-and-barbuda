// Shuttle flight model + shot solver. Pure math (no three.js) so the bot, the network code and
// tools/tune.mjs can all run the exact same simulation. Units: metres, seconds. y is up,
// x runs along the court (net at x = 0), z across it.
export const COURT = { halfL: 9, halfW: 5, netH: 1.55, arenaX: 21.6, arenaZ: 14.6, ceiling: 18 };
// bigger court for big parties vs Ironclad: scales the court + arena in x/z (net height and ceiling stay). The match that set
// it puts it back when it ends (owner check: a new match can be built before the old one is disposed).
const COURT0 = { ...COURT };
let courtOwner = null;
export function setCourtScale(k, owner) {
  courtOwner = owner;
  COURT.halfL = COURT0.halfL * k; COURT.halfW = COURT0.halfW * k; COURT.arenaX = COURT0.arenaX * k; COURT.arenaZ = COURT0.arenaZ * k;
}
export function releaseCourt(owner) { if (courtOwner === owner) setCourtScale(1, null); }
export const PHYS = {
  g: 13,          // a bit more than real gravity: snappier rallies
  drag: 0.05,     // quadratic drag k in a = -k|v|v  (terminal speed ~16 m/s)
  magnus: 0.08,   // sideways push per unit spin per m/s
  spinDecay: 0.6, // spin halves roughly every second
  dt: 1 / 120,
};

// state: {p:[x,y,z], v:[x,y,z], s: sidespin (+ curves to the left of travel), t: topspin (+ dips),
//         dv?: smash dive = extra downward pull (m/s²) once past the net (moving away from it: p.x and v.x share a sign),
//         j?: juke {at, dur, a} = sideways (z) push of `a` m/s² from `at` s into the flight for `dur` s, jt = flight time}
export function step(st, dt = PHYS.dt) {
  const [vx, vy, vz] = st.v;
  const sp = Math.hypot(vx, vy, vz);
  const k = PHYS.drag * sp;
  let ax = -k * vx, ay = -PHYS.g - k * vy, az = -k * vz;
  if (st.dv && st.p[0] * vx > 0) ay -= st.dv;
  const h = Math.hypot(vx, vz);
  if (h > 0.5) {
    // sidespin: perpendicular to horizontal travel; topspin: pushes down along travel's normal
    const m = PHYS.magnus * sp;
    ax += (vz / h) * st.s * m; az += (-vx / h) * st.s * m; // left of travel = (vz, 0, -vx)/h
    ay -= st.t * m;
  }
  // swerve push eases in and out (sine profile) so the shot bends in a smooth curve instead of a sudden jerk
  if (st.j) { const t = (st.jt || 0) + dt; st.jt = t; if (t > st.j.at && t <= st.j.at + st.j.dur) az += st.j.a * Math.sin(Math.PI * (t - st.j.at) / st.j.dur); }
  st.v[0] += ax * dt; st.v[1] += ay * dt; st.v[2] += az * dt;
  st.p[0] += st.v[0] * dt; st.p[1] += st.v[1] * dt; st.p[2] += st.v[2] * dt;
  const d = Math.exp(-PHYS.spinDecay * dt);
  st.s *= d; st.t *= d;
}

export const clone = (st) => ({ p: [...st.p], v: [...st.v], s: st.s, t: st.t, dv: st.dv || 0, j: st.j || null, jt: st.jt || 0 });

// Fly a shuttle until it lands / leaves the arena. Returns {land:[x,z], time, netCross:y at x=0 or null, hitNet}
export function simulate(st0, maxT = 6, sample = null) {
  const st = clone(st0);
  let t = 0, netY = null, hitNet = false, apex = st.p[1];
  const side0 = Math.sign(st.p[0]);
  while (t < maxT) {
    const px = st.p[0];
    step(st); t += PHYS.dt;
    if (st.p[1] > apex) apex = st.p[1];
    if (sample) sample(st, t);
    if (netY == null && Math.sign(st.p[0]) !== Math.sign(px) && px !== 0) {
      const f = px / (px - st.p[0]);
      netY = st.p[1] - st.v[1] * PHYS.dt * (1 - f);
      if (netY < COURT.netH && Math.abs(st.p[2]) < COURT.halfW + 0.4) { hitNet = true; break; }
    }
    if (st.p[1] <= 0) break;
    if (Math.abs(st.p[0]) > COURT.arenaX || Math.abs(st.p[2]) > COURT.arenaZ || st.p[1] > COURT.ceiling) break;
  }
  return { land: [st.p[0], st.p[2]], time: t, netCross: netY, hitNet, side0, end: st, apex };
}

// Find a launch velocity that lands the shuttle at `target` [x,z] from `from` [x,y,z] at `speed`.
// Prefers the flattest arc that clears the net (`clear` m above the tape). Spin is included, so
// curving shots are aimed off-line and bend back on target. Returns {v, err, time}.
export function solveShot(from, target, speed, spin = 0, topspin = 0, opts = {}) {
  // a real player softens a drive that would sail long: try a few speeds, keep the first flat-ish answer
  let best = null;
  for (const f of opts.fixedSpeed ? [1] : [1, 0.86, 0.74, 0.63, 0.55, 0.47, 0.4]) {
    const r = solveAt(from, target, speed * f, spin * Math.sqrt(f), topspin, opts);
    r.speedFrac = f;
    if (!best || (r.err < 0.5 && (best.err >= 0.5 || r.pitch < best.pitch - 1e-9)) || (best.err >= 0.5 && r.err < best.err)) best = r;
    if (r.err < 0.5 && r.pitch < 0.6) break;
  }
  return best;
}

// MAX_APEX: the follow camera can't show a shuttle much higher than this, so no shot may climb above it
export const MAX_APEX = 5.0; // (was 7.5: still went off the top of the screen near the player)
function solveAt(from, target, speed, spin, topspin, { clear = 0.25, preferHigh = false, maxApex = MAX_APEX, dive = 0 } = {}) {
  let aim = [target[0], target[1]];
  let best = null;
  for (let it = 0; it < 4; it++) {
    const dx = aim[0] - from[0], dz = aim[1] - from[2];
    const yaw = Math.atan2(dz, dx), dist = Math.hypot(dx, dz);
    const ux = Math.cos(yaw), uz = Math.sin(yaw);
    const shoot = (pitch) => {
      const v = [Math.cos(pitch) * ux * speed, Math.sin(pitch) * speed, Math.cos(pitch) * uz * speed];
      const r = simulate({ p: [...from], v, s: spin, t: topspin, dv: dive });
      const along = (r.land[0] - from[0]) * ux + (r.land[1] - from[2]) * uz;
      const ok = r.apex <= Math.max(maxApex, from[1] + 0.3) && !r.hitNet && !(r.netCross != null && r.netCross < COURT.netH + clear) && Math.sign(r.land[0]) !== Math.sign(from[0]);
      return { v, r, f: along - dist, ok, pitch };
    };
    // scan pitch, bisect every sign change of (range - wanted range)
    const roots = [], grid = [];
    for (let deg = -60; deg <= 75; deg += 3) grid.push(shoot((deg * Math.PI) / 180));
    for (let i = 1; i < grid.length; i++) {
      let a = grid[i - 1], b = grid[i];
      if (Math.sign(a.f) === Math.sign(b.f)) continue;
      for (let k = 0; k < 9; k++) { const m = shoot((a.pitch + b.pitch) / 2); if (Math.sign(m.f) === Math.sign(a.f)) a = m; else b = m; }
      const m = Math.abs(a.f) < Math.abs(b.f) ? a : b;
      if (m.ok) roots.push(m);
    }
    let pick = roots.length ? roots[preferHigh ? roots.length - 1 : 0] : null;
    if (!pick) { // out of range: the clearing shot that gets closest
      for (const g of grid) if (g.ok && (!pick || Math.abs(g.f) < Math.abs(pick.f))) pick = g;
    }
    if (!pick) break;
    const land = pick.r.land;
    best = { v: pick.v, pitch: pick.pitch, err: Math.hypot(land[0] - target[0], land[1] - target[1]), time: pick.r.time, land, apex: pick.r.apex };
    if (best.err < 0.15 || !roots.length) break;
    aim = [aim[0] + (target[0] - land[0]), aim[1] + (target[1] - land[1])];
  }
  if (!best) {
    // nothing clears the net: a gentle, fixed-size lob over it (never scaled by shot speed: a smash used to rocket off-screen here)
    const dir = Math.sign(target[0] - from[0]) || 1;
    best = { v: [dir * 7, Math.max(4, 9.5 - from[1]), 0], pitch: 1, err: 99, time: 2 };
  }
  return best;
}

// Swerve (code: juke): a sideways curve so the shot lands `shift` m (signed, z) away from where it was aimed.
// `st` is the launched shot, `T` its flight time. The curve starts right off the racket (`late` = share of the flight
// before it kicks in, at least 0.03 s) and is spread over 80% of the rest of the flight, so it reads as one smooth bend.
// A shift too big for the time left (> SWERVE_SPEED m per second of remaining flight) is refused: it would look like
// a teleport and be unreturnable.  Returns {at, dur, a} or null.
export const SWERVE_SPEED = 8;
export function solveJuke(st, T, shift, late) {
  const base = simulate(st, 6);
  const at = Math.max(0.03, late * T), rest = T - at;
  if (rest < 0.3 || Math.abs(shift) > SWERVE_SPEED * rest) return null;
  const dur = 0.8 * rest;
  const tryA = (a) => simulate({ ...clone(st), j: { at, dur, a }, jt: 0 }, 6);
  let a = (Math.PI / 2) * shift / (dur * Math.max(0.1, T - at - dur / 2)), r = null;
  for (let i = 0; i < 3; i++) {
    r = tryA(a);
    const got = r.land[1] - base.land[1];
    if (Math.abs(got) < 1e-3) return null;
    a *= shift / got;
  }
  r = tryA(a);
  const z = r.land[1], x = r.land[0];
  if (r.hitNet || Math.abs(z) > COURT.halfW - 0.2 || Math.abs(x) > COURT.halfL || Math.sign(x) !== Math.sign(base.land[0])) return null;
  return { at, dur, a };
}
