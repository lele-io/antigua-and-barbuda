// Awakening cutscene poses (owner: "customize each awakening like WuWa resonance liberations"). While a player's awakening cutscene
// runs (match.cine), Player.render blends its normal pose into the technique's signature pose. Poses are original, built from a few
// archetypes; each technique picks one (POSE_OF) and may tweak it. Rig.set(bone, x, y, z) = model-axis rotations
// (arms: x negative = forward / up, ArmR z negative / ArmL z positive = out to the side; legs: x negative = knee forward).
const P = {
  // arms flung wide and up, head thrown back laughing, one knee up, bouncing (a rubbery, joyful power-up)
  joy: (t) => ({ ArmR: [-2.5, 0, -1.0], ArmL: [-2.5, 0, 1.0], ForearmR: [-0.3], ForearmL: [-0.3], Spine: [-0.28, 0, 0], Head: [-0.45, 0, 0],
    LegL: [-1.05, 0, 0.1], ShinL: [1.3], LegR: [0.05], ShinR: [0.1], bob: Math.abs(Math.sin(t * 9)) * 0.08 }),
  // one fist thrust at the sky, the other arm back (a giant awakening / a domain called down)
  sky: () => ({ ArmR: [-3.05, 0, -0.15], ForearmR: [-0.15], ArmL: [0.35, 0, 0.45], ForearmL: [-0.4], Spine: [-0.15, 0, 0], Head: [-0.4, 0, 0],
    LegL: [-0.3, 0, 0.12], ShinL: [0.35], LegR: [0.2, 0, -0.12], ShinR: [0.1] }),
  // low crouch, blade hand at the hip ready to draw (iaido / sword stances)
  draw: () => ({ ArmR: [-1.0, 0, 0.75], ForearmR: [-0.45], HandR: [-0.4, 0, 0], ArmL: [-0.8, 0, -0.55], ForearmL: [-0.9], Spine: [0.38, -0.55, 0], Head: [-0.25, 0.5, 0],
    LegL: [-0.95, 0, 0.15], ShinL: [1.35], LegR: [0.55, 0, -0.1], ShinR: [0.95], bob: -0.12 }),
  // wide-legged power-up: elbows bent, fists low and out, chest forward (aura flaring)
  flex: (t) => ({ ArmR: [-0.25, 0, -0.95], ForearmR: [-1.7], ArmL: [-0.25, 0, 0.95], ForearmL: [-1.7], Spine: [0.3, 0, 0], Head: [-0.15 + Math.sin(t * 30) * 0.02, 0, 0],
    LegL: [-0.35, 0, 0.4], ShinL: [0.7], LegR: [-0.35, 0, -0.4], ShinR: [0.7], bob: -0.08 }),
  // arm straight out, finger pointed at the other side (beams, snipes, hacks)
  point: () => ({ ArmR: [-1.58, 0, -0.05], ForearmR: [0], HandR: [0.2, 0, 0], ArmL: [0.15, 0, 0.2], ForearmL: [-0.5], Spine: [0, 0.45, 0], Head: [0, -0.35, 0],
    LegL: [-0.2, 0, 0.1], ShinL: [0.2], LegR: [0.25, 0, -0.1], ShinR: [0.05] }),
  // arms crossed, chin up, still (cold, untouchable)
  cross: () => ({ ArmR: [-1.25, 0, 0.75], ForearmR: [-1.75], ArmL: [-1.25, 0, -0.75], ForearmL: [-1.75], Spine: [-0.12, 0, 0], Head: [-0.18, 0, 0],
    LegL: [0, 0, 0.1], LegR: [0, 0, -0.1] }),
  // sprinter crouch, coiled to explode forward (speed techniques)
  sprint: () => ({ ArmR: [0.7, 0, -0.3], ForearmR: [-0.6], ArmL: [-0.9, 0, 0.3], ForearmL: [-1.2], Spine: [0.75, 0, 0], Head: [-0.55, 0, 0],
    LegL: [-1.25, 0, 0.1], ShinL: [1.7], LegR: [0.35, 0, -0.05], ShinR: [1.45], bob: -0.18 }),
  // floating, arms open with palms up, head back (elemental spirits, levitation)
  float: (t) => ({ ArmR: [-0.45, 0, -1.25], ForearmR: [-0.35], ArmL: [-0.45, 0, 1.25], ForearmL: [-0.35], Spine: [-0.15, 0, 0], Head: [-0.35, 0, 0],
    LegL: [-0.25], ShinL: [0.55], LegR: [0.1], ShinR: [0.75], bob: 0.25 + Math.sin(t * 3) * 0.05 }),
  // hand clawed over the face, other arm low (dark / sinister awakenings)
  mask: () => ({ ArmR: [-1.5, 0, 0.55], ForearmR: [-2.1], HandR: [-0.5, 0, 0], ArmL: [-0.2, 0, 0.5], ForearmL: [-0.3], Spine: [0.12, 0, 0], Head: [0.2, 0.15, 0],
    LegL: [0, 0, 0.12], LegR: [0.1, 0, -0.12] }),
};
// technique → archetype
export const POSE_OF = {
  rubber: "joy", bungee: "joy", berserk: "flex",
  titan: "sky", colossal: "sky", susanoo: "sky", quake: "sky", rumbling: "sky", domain: "sky", infinity: "sky", shrine: "mask",
  blink: "draw", splitter: "draw", anti: "draw", cyclone: "draw", thunder: "draw", hypnosis: "draw", darkness: "draw", verdict: "cross",
  wind: "flex", demon: "flex", armored: "flex", haki: "flex", flame: "flex", meteor: "flex", compass: "flex",
  deathbeam: "point", spark: "point", mirage: "point", phantom: "point", quickhack: "point", decay: "mask",
  frost: "cross", wall: "cross", vision: "cross", zawarudo: "cross",
  overclock: "sprint", bolt: "sprint", odm: "sprint",
  valkyrie: "float", zephyr: "float", thorns: "float", portal: "float", flow: "float", gravity: "float", feather: "float",
};
// blend the current (athlete) pose toward the technique's pose; t = cutscene time (s). Per bone: slerp from the pose the game just set
// to the target (Rig.set computes the target rotation in the bone's own space).
export function applyAwakenPose(rig, skill, t) {
  const f = P[POSE_OF[skill] || "flex"]; if (!f || !rig?.b) return;
  const pose = f(t), k = Math.min(1, t / 0.45) * (1 - Math.max(0, (t - 2.35) / 0.25));
  const ease = k * k * (3 - 2 * k);
  for (const [bone, v] of Object.entries(pose)) {
    if (bone === "bob") continue;
    const r = rig.b[bone]; if (!r) continue;
    const q0 = r.bone.quaternion.clone();
    rig.set(bone, v[0] ?? 0, v[1] ?? 0, v[2] ?? 0);
    r.bone.quaternion.copy(q0.slerp(r.bone.quaternion, ease));
  }
  if (rig.b.Hips) { const cur = rig.b.Hips.bone.position.y - rig.hipsY; rig.bob(cur + ((pose.bob || 0) - cur) * ease); }
}
