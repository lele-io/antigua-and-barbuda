// Awakening cutscenes as WuWa-style liberations (owner: "they all pan from the body to the head and the pose is barely
// noticeable ... like Cantarella looking at the screen with a jellyfish, Cartethyia smashing a sword down"). Every technique
// plays one of ten choreographies (LIB_OF): its own three-shot camera, a full-body keyframed action with root motion (leaps,
// flash steps, levitation, dashes) and set pieces (a giant spirit rising behind, a beam, ice spikes, slash lines, shockwave
// cracks, the technique's emblem). The awakening transformation (aw_<technique> model) is revealed on the first cut.
// Match.startCine makes one; Player.render calls pose(); Match.renderCine calls camera() + tick(); endCine calls dispose().
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { skillGlyph } from "./skills.js";
import { bossModelClone } from "./bossmodel.js";
import { prop, fade, dropProp, mikasaId, makeLiebe, dropLiebe, fadeLiebe } from "./abmodels.js";
import { sfx } from "./sfx.js";
import { upd } from "./flags.js";

export const LIB_OF = {
  splitter: "slam", demon: "slam", meteor: "slam", quake: "slam", verdict: "slam", anti: "slam", gravity: "slam",
  asura: "onigiri", wheel: "roar", blink: "iaido", thunder: "iaido", cyclone: "iaido", shrine: "iaido", mirage: "iaido", phantom: "iaido",
  domain: "gaze", infinity: "gaze", hypnosis: "gaze", zawarudo: "gaze", amenominaka: "gaze", darkness: "gaze", vision: "gaze",
  spark: "beam", deathbeam: "beam", quickhack: "beam", flame: "beam", decay: "beam",
  valkyrie: "ascend", zephyr: "ascend", flow: "ascend", portal: "ascend", thorns: "ascend", hollow: "ascend", feather: "ascend", wind: "ascend",
  titan: "giant", colossal: "giant", susanoo: "giant", rumbling: "giant",
  haki: "roar", berserk: "roar", armored: "roar", compass: "roar", wall: "roar",
  overclock: "dash", bolt: "dash", odm: "dash",
  rubber: "joy", bungee: "joy", bunch: "roar", robin: "joy",
  hsin: "slam", lucilla: "gaze", denia: "joy", hiyuki: "iaido", aemeath: "ascend", lynae: "joy", chisa: "slam", galbrena: "roar", qiuyuan: "iaido", augusta: "gaze", phrolova: "gaze", carlotta: "beam", camellya: "ascend", shorekeeper: "ascend", changli: "beam", jinhsi: "giant", rover: "gaze", cartethyia: "giant", phoebe: "ascend",
  frost: "frost",
};

// ---- body actions. Rig.set(bone, x, y, z): model-axis rotations (arms: x negative = forward / up, ArmR z negative / ArmL z
// positive = out to the side; Forearm x negative = elbow bent; legs: x negative = thigh forward, Shin x positive = knee bent;
// Spine x positive = lean forward; Head x negative = look up). A key's missing bones are at rest. y/f = root lift / forward
// travel (m), yaw = turn (rad), bob = hips drop.
const K = (t, b, root = {}) => ({ t, b, ...root });
const CROUCH = { Spine: [0.3], LegL: [-0.7, 0, 0.1], ShinL: [1.1], LegR: [-0.7, 0, -0.1], ShinR: [1.1], ArmR: [-0.5, 0, -0.35], ArmL: [-0.5, 0, 0.35] };
const ACT = {
  // leap high, weapon overhead, crash down onto one knee
  slam: [K(0, CROUCH, { bob: -0.22 }), K(0.32, { ...CROUCH, Spine: [0.45] }, { bob: -0.32 }),
    K(0.75, { ArmR: [-3.0, 0, -0.1], ArmL: [-3.0, 0, 0.1], ForearmR: [-0.3], ForearmL: [-0.3], Spine: [-0.3], Head: [-0.3], LegL: [-1.2], ShinL: [1.8], LegR: [-0.4], ShinR: [1.2] }, { y: 2.3 }),
    K(1.45, { ArmR: [-3.1, 0, -0.1], ArmL: [-3.1, 0, 0.1], ForearmR: [-0.5], ForearmL: [-0.5], Spine: [-0.5], Head: [-0.35], LegL: [-1.0], ShinL: [1.9], LegR: [-0.2], ShinR: [1.5] }, { y: 2.6 }),
    K(1.6, { ArmR: [-0.9, 0, -0.1], ArmL: [-0.9, 0, 0.1], Spine: [0.85], Head: [-0.6], LegL: [-1.45, 0, 0.1], ShinL: [1.9], LegR: [0.5, 0, -0.1], ShinR: [1.7] }, { y: 0, bob: -0.45 }),
    K(3.0, { ArmR: [-0.8, 0, -0.15], ArmL: [-0.8, 0, 0.15], Spine: [0.7], Head: [-0.75], LegL: [-1.45, 0, 0.1], ShinL: [1.9], LegR: [0.5, 0, -0.1], ShinR: [1.7] }, { y: 0, bob: -0.45 })],
  // hand on the hilt, a long breath, then gone: reappears 3.5 m on with the blade already through
  iaido: [K(0, { ArmR: [-1.0, 0, 0.75], ForearmR: [-0.45], HandR: [-0.4], ArmL: [-0.8, 0, -0.55], ForearmL: [-0.9], Spine: [0.38, -0.55], Head: [-0.25, 0.5], LegL: [-0.95, 0, 0.15], ShinL: [1.35], LegR: [0.55, 0, -0.1], ShinR: [0.95] }, { bob: -0.28 }),
    K(1.0, { ArmR: [-1.0, 0, 0.8], ForearmR: [-0.5], HandR: [-0.45], ArmL: [-0.8, 0, -0.6], ForearmL: [-1.0], Spine: [0.5, -0.6], Head: [-0.35, 0.55], LegL: [-1.05, 0, 0.15], ShinL: [1.5], LegR: [0.65, 0, -0.1], ShinR: [1.05] }, { bob: -0.36 }),
    K(1.08, { ArmR: [-1.6, 0, -1.45], ForearmR: [0], HandR: [0.2], ArmL: [0.3, 0, 0.5], ForearmL: [-0.6], Spine: [0.25, 0.65], Head: [-0.1, -0.45], LegL: [-1.2, 0, 0.2], ShinL: [1.5], LegR: [0.85, 0, -0.1], ShinR: [0.45] }, { f: 2.6, bob: -0.42 }),
    K(2.8, { ArmR: [-1.5, 0, -1.4], ForearmR: [-0.1], HandR: [0.2], ArmL: [0.3, 0, 0.5], ForearmL: [-0.6], Spine: [0.2, 0.6], Head: [-0.1, -0.5], LegL: [-1.2, 0, 0.2], ShinL: [1.5], LegR: [0.85, 0, -0.1], ShinR: [0.45] }, { f: 2.6, bob: -0.42 })],
  // Zoro (owner: like his Purgatory Onigiri on Killer in Wano; anime ep. 934 / ch. 937): the scythe is stuck in his chest, he rips it
  // out and bites it as his third sword (prelude 0-0.72 s), then a low three-sword stance with both arms crossed, a flash dash
  // straight through, then he stops with his back to the cuts (arms flung wide) and straightens up while they erupt behind him
  onigiri: [K(0, { ArmR: [-0.7, 0, 0.35], ForearmR: [-1.3], HandR: [0.3], ArmL: [-0.7, 0, -0.35], ForearmL: [-1.3], HandL: [0.3], Spine: [0.15], Head: [-0.05], LegL: [-0.5, 0, 0.25], ShinL: [0.7], LegR: [0.25, 0, -0.25], ShinR: [0.5] }, { bob: -0.15 }),
    K(1.5, { ArmR: [-0.75, 0, 0.4], ForearmR: [-1.4], HandR: [0.3], ArmL: [-0.75, 0, -0.4], ForearmL: [-1.4], HandL: [0.3], Spine: [0.3], Head: [-0.2], LegL: [-0.8, 0, 0.25], ShinL: [1.2], LegR: [0.35, 0, -0.25], ShinR: [0.9] }, { bob: -0.35 }),
    K(1.62, { ArmR: [-1.2, 0, 0.65], ForearmR: [-0.7], HandR: [-0.3], ArmL: [-1.2, 0, -0.65], ForearmL: [-0.7], HandL: [-0.3], Spine: [0.7], Head: [-0.4], LegL: [-0.3, 0, 0.1], ShinL: [0.6], LegR: [0.7, 0, -0.1], ShinR: [0.3] }, { y: 0.4, f: 0.4, bob: 0 }),
    K(2.25, { ArmR: [-1.25, 0, 0.7], ForearmR: [-0.75], HandR: [-0.3], ArmL: [-1.25, 0, -0.7], ForearmL: [-0.75], HandL: [-0.3], Spine: [0.8], Head: [-0.5], LegL: [0.3, 0, 0.1], ShinL: [1.0], LegR: [0.6, 0, -0.1], ShinR: [0.8] }, { y: 3.4, f: 3.6 }),
    K(2.85, { ArmR: [-1.35, 0, -1.55], ForearmR: [0], HandR: [0.2], ArmL: [-1.35, 0, 1.55], ForearmL: [0], HandL: [0.2], Spine: [0.6], Head: [-0.3], LegL: [-0.6, 0, 0.1], ShinL: [1.4], LegR: [0.4, 0, -0.1], ShinR: [1.0] }, { y: 2.2, f: 5.4 }),
    K(3.0, { ArmR: [-1.35, 0, -1.55], ForearmR: [0], HandR: [0.2], ArmL: [-1.35, 0, 1.55], ForearmL: [0], HandL: [0.2], Spine: [0.4], Head: [-0.05], LegL: [-1.15, 0, 0.2], ShinL: [1.45], LegR: [0.9, 0, -0.1], ShinR: [0.4] }, { y: 0, f: 6.0, bob: -0.32 }),
    K(3.4, { ArmR: [-1.3, 0, -1.5], ForearmR: [-0.05], HandR: [0.2], ArmL: [-1.3, 0, 1.5], ForearmL: [-0.05], HandL: [0.2], Spine: [0.35], Head: [-0.05], LegL: [-1.15, 0, 0.2], ShinL: [1.45], LegR: [0.9, 0, -0.1], ShinR: [0.4] }, { y: 0, f: 6.6, bob: -0.3 }),
    K(3.9, { ArmR: [-0.45, 0, -0.85], ForearmR: [-0.2], ArmL: [-0.45, 0, 0.85], ForearmL: [-0.2], Spine: [0.05], Head: [0.05], LegL: [-0.15, 0, 0.1], ShinL: [0.25], LegR: [0.1, 0, -0.1], ShinR: [0.15] }, { y: 0, f: 6.6, bob: -0.05 })],
  // a hand over the eyes, pulled away to stare straight down the lens; then arms open, lifting off the floor
  gaze: [K(0, { ArmR: [-0.2, 0, -0.2], ArmL: [-0.2, 0, 0.2], Head: [0.25], Spine: [0.1] }),
    K(1.0, { ArmR: [-1.5, 0, 0.55], ForearmR: [-2.1], HandR: [-0.5], ArmL: [-0.2, 0, 0.3], Head: [0.2, 0.1], Spine: [0.1] }),
    K(1.55, { ArmR: [-1.25, 0, -1.0], ForearmR: [-0.4], HandR: [0.3], ArmL: [-0.2, 0, 0.3], Head: [-0.08, 0.2, 0.18], Spine: [-0.05] }),
    K(2.05, { ArmR: [-1.2, 0, -1.05], ForearmR: [-0.4], ArmL: [-0.2, 0, 0.3], Head: [-0.08, 0.15, 0.18], Spine: [-0.05] }),
    K(2.7, { ArmR: [-0.6, 0, -1.25], ForearmR: [-0.2], ArmL: [-0.6, 0, 1.25], ForearmL: [-0.2], Head: [-0.25], Spine: [-0.15], LegL: [-0.2], ShinL: [0.5], ShinR: [0.3] }, { y: 0.55 }),
    K(3.0, { ArmR: [-0.65, 0, -1.3], ForearmR: [-0.2], ArmL: [-0.65, 0, 1.3], ForearmL: [-0.2], Head: [-0.3], Spine: [-0.18], LegL: [-0.2], ShinL: [0.5], ShinR: [0.3] }, { y: 0.65 })],
  // pull the arm back gathering an orb, thrust it at the far court: the beam fires
  beam: [K(0, { ArmR: [0.3, 0, -0.6], ForearmR: [-1.2], ArmL: [-1.2, 0, 0.4], ForearmL: [-0.4], Spine: [0.1, -0.6], Head: [0, 0.4], LegL: [-0.5, 0, 0.3], ShinL: [0.6], LegR: [0.3, 0, -0.3], ShinR: [0.3] }, { bob: -0.12 }),
    K(1.1, { ArmR: [0.45, 0, -0.7], ForearmR: [-1.4], ArmL: [-1.3, 0, 0.45], ForearmL: [-0.3], Spine: [0.15, -0.85], Head: [0, 0.6], LegL: [-0.6, 0, 0.3], ShinL: [0.8], LegR: [0.35, 0, -0.3], ShinR: [0.4] }, { bob: -0.16 }),
    K(1.22, { ArmR: [-1.58, 0, -0.05], ForearmR: [0], HandR: [0.35], ArmL: [0.4, 0, 0.6], ForearmL: [-0.8], Spine: [0, 0.5], Head: [0, -0.3], LegL: [-0.85, 0, 0.2], ShinL: [0.95], LegR: [0.65, 0, -0.1], ShinR: [0.2] }, { bob: -0.2 }),
    K(1.6, { ArmR: [-1.5, 0, -0.05], ForearmR: [-0.1], HandR: [0.35], ArmL: [0.4, 0, 0.6], ForearmL: [-0.8], Spine: [-0.12, 0.45], Head: [0, -0.3], LegL: [-0.85, 0, 0.2], ShinL: [0.95], LegR: [0.65, 0, -0.1], ShinR: [0.2] }, { bob: -0.2, f: -0.25 }),
    K(3.0, { ArmR: [-1.5, 0, -0.05], ForearmR: [-0.1], HandR: [0.35], ArmL: [0.4, 0, 0.6], ForearmL: [-0.8], Spine: [-0.1, 0.45], Head: [0, -0.3], LegL: [-0.85, 0, 0.2], ShinL: [0.95], LegR: [0.65, 0, -0.1], ShinR: [0.2] }, { bob: -0.2, f: -0.25 })],
  // rise into the air, arms opening into a V, rings of light turning around
  ascend: [K(0, { ArmR: [-0.1, 0, -0.3], ArmL: [-0.1, 0, 0.3], Head: [0.15] }),
    K(0.8, { ArmR: [-0.6, 0, -1.3], ForearmR: [-0.3], ArmL: [-0.6, 0, 1.3], ForearmL: [-0.3], Head: [-0.35], Spine: [-0.15], LegL: [-0.3], ShinL: [0.6], LegR: [0.15], ShinR: [0.9] }, { y: 0.6 }),
    K(2.1, { ArmR: [-2.6, 0, -0.6], ForearmR: [-0.15], ArmL: [-2.6, 0, 0.6], ForearmL: [-0.15], Head: [-0.6], Spine: [-0.3], LegL: [-0.35], ShinL: [0.7], LegR: [0.1], ShinR: [1.0] }, { y: 1.9 }),
    K(3.2, { ArmR: [-2.7, 0, -0.65], ForearmR: [-0.1], ArmL: [-2.7, 0, 0.65], ForearmL: [-0.1], Head: [-0.65], Spine: [-0.32], LegL: [-0.35], ShinL: [0.7], LegR: [0.1], ShinR: [1.0] }, { y: 2.1 })],
  // kneel, fist to the ground; rise and roar while a giant of you climbs out of the earth behind
  giant: [K(0, { LegL: [-1.4, 0, 0.1], ShinL: [2.0], LegR: [0.2], ShinR: [1.9], Spine: [0.6], ArmR: [-0.7, 0, -0.3], ForearmR: [-0.2], ArmL: [-0.4, 0, 0.4], ForearmL: [-1.4], Head: [0.25] }, { bob: -0.55 }),
    K(1.0, { LegL: [-1.4, 0, 0.1], ShinL: [2.0], LegR: [0.2], ShinR: [1.9], Spine: [0.7], ArmR: [-0.75, 0, -0.3], ForearmR: [-0.1], ArmL: [-0.4, 0, 0.4], ForearmL: [-1.4], Head: [0.35] }, { bob: -0.55 }),
    K(1.6, { ArmR: [-0.3, 0, -1.2], ForearmR: [-1.6], ArmL: [-0.3, 0, 1.2], ForearmL: [-1.6], Spine: [-0.2], Head: [-0.55], LegL: [-0.2, 0, 0.35], ShinL: [0.3], LegR: [-0.2, 0, -0.35], ShinR: [0.3] }, { bob: -0.1 }),
    K(3.4, { ArmR: [-0.35, 0, -1.25], ForearmR: [-1.65], ArmL: [-0.35, 0, 1.25], ForearmL: [-1.65], Spine: [-0.25], Head: [-0.6], LegL: [-0.2, 0, 0.35], ShinL: [0.3], LegR: [-0.2, 0, -0.35], ShinR: [0.3] }, { bob: -0.1 })],
  // fists to the chest gathering, then the aura explodes: arms flung out, head back
  roar: [K(0, { Spine: [0.65], ArmR: [-0.3, 0, 0.6], ForearmR: [-1.9], ArmL: [-0.3, 0, -0.6], ForearmL: [-1.9], Head: [0.35], LegL: [-0.7, 0, 0.35], ShinL: [1.2], LegR: [-0.7, 0, -0.35], ShinR: [1.2] }, { bob: -0.35 }),
    K(0.75, { Spine: [0.75], ArmR: [-0.3, 0, 0.65], ForearmR: [-2.0], ArmL: [-0.3, 0, -0.65], ForearmL: [-2.0], Head: [0.45], LegL: [-0.8, 0, 0.35], ShinL: [1.35], LegR: [-0.8, 0, -0.35], ShinR: [1.35] }, { bob: -0.4 }),
    K(0.88, { ArmR: [-0.7, 0, -1.55], ForearmR: [-0.25], ArmL: [-0.7, 0, 1.55], ForearmL: [-0.25], Spine: [-0.4], Head: [-0.75], LegL: [-0.3, 0, 0.42], ShinL: [0.5], LegR: [-0.3, 0, -0.42], ShinR: [0.5] }, { bob: -0.15 }),
    K(1.75, { ArmR: [-0.75, 0, -1.6], ForearmR: [-0.2], ArmL: [-0.75, 0, 1.6], ForearmL: [-0.2], Spine: [-0.45], Head: [-0.8], LegL: [-0.3, 0, 0.42], ShinL: [0.5], LegR: [-0.3, 0, -0.42], ShinR: [0.5] }, { bob: -0.15 }),
    K(2.05, { ArmR: [-0.25, 0, -0.95], ForearmR: [-1.7], ArmL: [-0.25, 0, 0.95], ForearmL: [-1.7], Spine: [0.3], Head: [-0.1], LegL: [-0.35, 0, 0.4], ShinL: [0.7], LegR: [-0.35, 0, -0.4], ShinR: [0.7] }, { bob: -0.1 }),
    K(2.8, { ArmR: [-0.25, 0, -0.95], ForearmR: [-1.75], ArmL: [-0.25, 0, 0.95], ForearmL: [-1.75], Spine: [0.32], Head: [-0.12], LegL: [-0.35, 0, 0.4], ShinL: [0.7], LegR: [-0.35, 0, -0.4], ShinR: [0.7] }, { bob: -0.1 })],
  // coil like a sprinter, explode down the court leaving afterimages, skid round to face the lens
  dash: [K(0, { ArmR: [0.7, 0, -0.3], ForearmR: [-0.6], ArmL: [-0.9, 0, 0.3], ForearmL: [-1.2], Spine: [0.75], Head: [-0.55], LegL: [-1.25, 0, 0.1], ShinL: [1.7], LegR: [0.35, 0, -0.05], ShinR: [1.45] }, { bob: -0.2 }),
    K(0.82, { ArmR: [0.8, 0, -0.3], ForearmR: [-0.6], ArmL: [-1.0, 0, 0.3], ForearmL: [-1.3], Spine: [0.85], Head: [-0.65], LegL: [-1.35, 0, 0.1], ShinL: [1.8], LegR: [0.4, 0, -0.05], ShinR: [1.55] }, { bob: -0.26 }),
    K(0.95, { ArmR: [0.9, 0, -0.2], ArmL: [-1.2, 0, 0.2], ForearmL: [-1.2], Spine: [0.5], Head: [-0.4], LegL: [-1.3], ShinL: [0.6], LegR: [0.7], ShinR: [1.6] }, { f: 1.5, bob: -0.1 }),
    K(1.25, { ArmR: [-0.9, 0, 0.2], ArmL: [0.9, 0, -0.2], ForearmR: [-1.2], Spine: [0.5], Head: [-0.4], LegL: [0.7], ShinL: [1.6], LegR: [-1.3], ShinR: [0.6] }, { f: 6, bob: -0.1 }),
    K(1.5, { ArmR: [-1.5, 0, -0.6], ArmL: [-0.4, 0, 0.9], ForearmL: [-0.5], Spine: [-0.2, 0.3], Head: [0, -0.2], LegL: [-0.6, 0, 0.3], ShinL: [0.3], LegR: [0.4, 0, -0.2], ShinR: [1.2] }, { f: 6.8, yaw: Math.PI, bob: -0.3 }),
    K(2.6, { ArmR: [-1.55, 0, -0.6], ArmL: [-0.4, 0, 0.9], ForearmL: [-0.5], Spine: [-0.2, 0.3], Head: [0, -0.2], LegL: [-0.6, 0, 0.3], ShinL: [0.3], LegR: [0.4, 0, -0.2], ShinR: [1.2] }, { f: 6.8, yaw: Math.PI, bob: -0.3 })],
  // bouncing sky-high, laughing, arms flung wide
  joy: [K(0, { ArmR: [-2.5, 0, -1.0], ArmL: [-2.5, 0, 1.0], ForearmR: [-0.3], ForearmL: [-0.3], Spine: [-0.28], Head: [-0.45], LegL: [-1.05, 0, 0.1], ShinL: [1.3], LegR: [0.05], ShinR: [0.1] }),
    K(1.5, { ArmR: [-2.0, 0, -1.4], ArmL: [-2.0, 0, 1.4], ForearmR: [-0.2], ForearmL: [-0.2], Spine: [-0.35], Head: [-0.55], LegL: [-1.3, 0, 0.15], ShinL: [1.6], LegR: [-0.2], ShinR: [0.4] }),
    K(2.1, { ArmR: [-0.2, 0, -0.95], ForearmR: [-1.7], ArmL: [-0.2, 0, 0.95], ForearmL: [-1.7], Spine: [0.15], Head: [-0.25], LegL: [-0.4, 0, 0.4], ShinL: [0.6], LegR: [-0.4, 0, -0.4], ShinR: [0.6] }, { bob: -0.15 }),
    K(3.0, { ArmR: [-0.2, 0, -1.0], ForearmR: [-1.75], ArmL: [-0.2, 0, 1.0], ForearmL: [-1.75], Spine: [0.15], Head: [-0.3], LegL: [-0.4, 0, 0.4], ShinL: [0.6], LegR: [-0.4, 0, -0.4], ShinR: [0.6] }, { bob: -0.15 })],
  // still and cold: arms crossed, chin lifting while ice climbs out of the floor around
  frost: [K(0, { ArmR: [-0.3, 0, -0.5], ArmL: [-0.3, 0, 0.5], Head: [0.35], Spine: [0.15] }),
    K(0.9, { ArmR: [-1.25, 0, 0.75], ForearmR: [-1.75], ArmL: [-1.25, 0, -0.75], ForearmL: [-1.75], Spine: [-0.05], Head: [0.1], LegL: [0, 0, 0.1], LegR: [0, 0, -0.1] }),
    K(2.0, { ArmR: [-1.25, 0, 0.75], ForearmR: [-1.75], ArmL: [-1.25, 0, -0.75], ForearmL: [-1.75], Spine: [-0.12], Head: [-0.22, -0.15], LegL: [0, 0, 0.1], LegR: [0, 0, -0.1] }),
    K(2.4, { ArmR: [-0.4, 0, -1.3], ForearmR: [-0.2], HandR: [0.4], ArmL: [-1.25, 0, -0.75], ForearmL: [-1.75], Spine: [-0.1, 0.3], Head: [-0.15, -0.3], LegL: [0, 0, 0.1], LegR: [0, 0, -0.1] }),
    K(3.0, { ArmR: [-0.4, 0, -1.35], ForearmR: [-0.2], HandR: [0.4], ArmL: [-1.25, 0, -0.75], ForearmL: [-1.75], Spine: [-0.1, 0.3], Head: [-0.15, -0.3], LegL: [0, 0, 0.1], LegR: [0, 0, -0.1] })],
};

// ---- cameras: three shots with hard cuts between them. Key = [t, side, up, fwd, lookSide, lookUp, lookFwd, fov, roll], in the
// awakener's frame (fwd = where they faced when it started, × their size). at "C" = from where they stood, "R" = follows the
// root motion (the look always follows it).
const CAM = {
  slam: [{ at: "C", k: [[0, 3.2, 0.4, 2.2, 0, 1.0, 0, 45, 0.1], [0.9, 3.6, 0.3, 1.6, 0, 1.2, 0, 56, 0.04]] },
    { at: "R", k: [[0.9, -1.0, 2.0, -3.0, 0, 0.6, 1.2, 48, 0], [1.5, -0.8, 2.5, -2.6, 0, 0.4, 1.4, 52, -0.06]] },
    { at: "C", k: [[1.5, 1.8, 0.22, 5.0, 0, 0.8, 0, 62, -0.1], [3.0, 2.4, 0.5, 7.6, 0, 0.9, 0, 54, 0]] }],
  iaido: [{ at: "R", k: [[0, 1.9, 0.75, 1.3, 0, 0.8, 0, 40, 0.05], [1.0, 1.6, 0.7, 1.1, 0, 0.8, 0, 34, 0.02]] },
    { at: "C", k: [[1.0, 4.2, 1.1, 2.0, 0, 1.0, 1.8, 56, 0], [1.35, 4.3, 1.1, 2.2, 0, 1.0, 2.2, 56, 0]] },
    { at: "R", k: [[1.35, -0.9, 1.35, -2.3, 0, 1.15, 1.8, 44, 0], [2.8, -1.5, 1.6, -3.5, 0, 1.2, 1.5, 50, 0]] }],
  // close on the crossed swords, a wide side shot of the dash and the hanging cuts, then from in front: his back to the eruption
  onigiri: [{ at: "R", k: [[0, -1.6, 0.7, -3.6, 0, 1.3, 0, 52, 0.04], [0.9, -1.3, 0.6, -3.0, 0, 1.4, 0, 46, 0]] },
    { at: "R", k: [[0.9, 0.05, 1.44, 0.75, 0, 1.42, 0, 30, 0], [1.5, 0.03, 1.43, 0.6, 0, 1.42, 0, 24, 0]] },
    { at: "C", k: [[1.5, 3.4, 0.25, 0.6, 0, 2.2, 2.6, 62, 0.12], [2.25, 3.8, 0.25, 0.9, 0, 3.4, 3.6, 64, 0.12]] },
    { at: "R", k: [[2.25, 2.0, 1.25, 0.9, 0, 1.3, 0.2, 40, 0.15], [2.85, 1.8, 1.2, 1.1, 0, 1.3, 0.2, 36, 0.1]] },
    { at: "C", k: [[2.85, 9.0, 1.5, 5.4, 0, 2.2, 6.6, 62, 0], [3.9, 9.8, 1.7, 5.2, 0, 2.4, 6.8, 60, 0]] }],
  gaze: [{ at: "R", k: [[0, 3.0, 1.0, 0.6, 0, 1.4, -0.6, 42, 0], [1.1, 2.6, 1.15, 0.5, 0, 1.45, -0.6, 38, 0]] },
    { at: "R", k: [[1.1, 0.04, 1.43, 0.8, 0, 1.42, 0, 30, 0], [2.05, 0, 1.43, 0.58, 0, 1.43, 0, 25, 0]] },
    { at: "C", k: [[2.05, 0, 1.15, 3.0, 0, 1.9, 0, 52, 0], [3.0, 0, 1.0, 5.6, 0, 2.3, 0, 56, 0]] }],
  beam: [{ at: "C", k: [[0, 2.6, 0.6, 1.6, 0, 1.1, 0, 42, 0.06], [1.0, 2.2, 0.7, 1.2, 0, 1.15, 0, 37, 0.03]] },
    { at: "C", k: [[1.0, -0.7, 1.6, -1.6, 0.3, 1.3, 6, 44, 0], [1.8, -0.85, 1.75, -2.1, 0.3, 1.3, 6, 56, 0]] },
    { at: "C", k: [[1.8, 2.3, 1.0, 6.2, 0, 1.3, 0, 50, -0.05], [3.0, 2.7, 1.1, 7.8, 0, 1.3, 0, 50, 0]] }],
  ascend: [{ at: "C", k: [[0, 1.5, 0.15, 1.5, 0, 1.4, 0, 55, 0], [1.2, 1.3, 0.15, 1.3, 0, 1.5, 0, 62, 0.04]] },
    { at: "R", k: [[1.2, 2.6, 0.9, 0.5, 0, 1.2, 0, 40, 0], [1.7, 1.6, 1.0, 2.4, 0, 1.2, 0, 40, 0], [2.2, -0.6, 1.1, 2.7, 0, 1.2, 0, 40, 0]] },
    { at: "C", k: [[2.2, 3.0, 7.0, 6.0, 0, 2.0, 0, 50, 0], [3.2, 4.0, 9.0, 8.0, 0, 2.0, 0, 56, 0]] }],
  giant: [{ at: "C", k: [[0, 1.4, 0.35, 3.6, 0, 0.6, 0, 44, 0], [1.0, 1.2, 0.3, 3.2, 0, 0.6, 0, 42, 0]] },
    { at: "C", k: [[1.0, 0.6, 0.4, 3.2, 0, 1.6, -2, 55, 0], [2.2, 0.6, 0.3, 3.6, 0, 9, -6, 66, 0]] },
    { at: "C", k: [[2.2, 6, 3, 16, 0, 8, -6, 55, 0], [3.4, 7, 3.5, 20, 0, 8.5, -6, 55, 0]] }],
  roar: [{ at: "C", k: [[0, 1.3, 1.1, 3.4, 0, 0.8, 0, 42, 0], [0.8, 1.1, 1.0, 3.0, 0, 0.8, 0, 40, 0]] },
    { at: "C", k: [[0.8, 0.6, 1.0, 2.0, 0, 1.2, 0, 45, 0], [1.1, 1.5, 1.4, 5.5, 0, 1.3, 0, 56, 0.05], [1.8, 1.8, 1.5, 6.5, 0, 1.3, 0, 56, 0]] },
    { at: "C", k: [[1.8, 2.4, 0.3, 2.6, 0, 1.4, 0, 46, -0.06], [2.8, 2.8, 0.3, 3.2, 0, 1.4, 0, 46, 0]] }],
  dash: [{ at: "R", k: [[0, -0.6, 0.4, -1.8, 0, 0.8, 2, 45, 0], [0.82, -0.5, 0.35, -1.5, 0, 0.8, 2, 40, 0.05]] },
    { at: "C", k: [[0.82, 2.4, 1.0, 3.4, 0, 1.0, 0, 52, 0], [1.4, 2.4, 1.0, 3.4, 0, 1.0, 0, 52, 0]], look: "R" },
    { at: "R", k: [[1.4, 0.4, 1.2, -2.2, 0, 1.1, 0, 40, 0], [2.6, 0.6, 1.3, -3.3, 0, 1.15, 0, 46, 0]] }],
  joy: [{ at: "C", k: [[0, 1.2, 0.2, 1.4, 0, 1.6, 0, 60, 0.08], [1.0, 1.4, 0.2, 1.6, 0, 1.8, 0, 62, -0.05]], look: "R" },
    { at: "R", k: [[1.0, 0.5, 1.35, 2.2, 0, 1.3, 0, 38, 0], [1.9, 0.35, 1.35, 1.9, 0, 1.3, 0, 36, 0]] },
    { at: "C", k: [[1.9, 2.5, 1.6, 6.0, 0, 1.4, 0, 50, 0], [3.0, 3.0, 1.8, 7.5, 0, 1.4, 0, 50, 0]] }],
  frost: [{ at: "C", k: [[0, 1.2, 0.25, 1.6, 0, 0.2, 0, 45, 0], [1.0, 1.0, 0.3, 1.3, 0, 0.6, 0, 45, 0]] },
    { at: "R", k: [[1.0, 2.8, 0.7, 1.6, 0, 0.9, 0, 38, 0], [2.0, 1.0, 1.6, 3.0, 0, 1.3, 0, 38, 0]] },
    { at: "C", k: [[2.0, -2.5, 1.4, 5.5, 0, 1.3, 0, 50, 0], [3.0, -3.0, 1.8, 7.0, 0, 1.3, 0, 52, 0]] }],
};
const DUR = { onigiri: 3.9, slam: 3.0, iaido: 2.8, gaze: 3.0, beam: 3.0, ascend: 3.2, giant: 3.4, roar: 2.8, dash: 2.6, joy: 3.0, frost: 3.0 };

const BONES = ["Spine", "Chest", "Neck", "Head", "ArmL", "ForearmL", "HandL", "ArmR", "ForearmR", "HandR", "LegL", "ShinL", "FootL", "LegR", "ShinR", "FootR"];
const Z = [0, 0, 0];
const sm = (x) => { x = THREE.MathUtils.clamp(x, 0, 1); return x * x * (3 - 2 * x); };
function keyAt(keys, t) {
  let i = 0; while (i < keys.length - 2 && t >= keys[i + 1].t) i++;
  const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)];
  return [a, b, b.t > a.t ? sm((t - a.t) / (b.t - a.t)) : 1];
}
const lerp = THREE.MathUtils.lerp;

export class Liberation {
  constructor(match, p, S) {
    this.m = match; this.p = p; this.S = S;
    this.kind = LIB_OF[S.id] || "roar";
    this.dur = DUR[this.kind]; this.keys = ACT[this.kind]; this.cams = CAM[this.kind];
    this.reveal = this.cams[1].k[0][0];   // the transformation appears on the first cut
    this.col = new THREE.Color(S.color); if (this.col.getHSL({}).l < 0.25) this.col.offsetHSL(0, 0, 0.3);   // (Anti Magic's near-black)
    this.sc = p.avatar.scale.y || 1;
    this.C0 = p.pos.clone().setY(0);
    this.fwd = new THREE.Vector3(p.facing.x, 0, p.facing.z).normalize();
    if (this.fwd.lengthSq() < 0.5) this.fwd.set(-p.side, 0, 0);
    if (this.kind === "onigiri") this.fwd.set(0, 0, p.pos.z > 0 ? -1 : 1);   // the dash runs across his own half, never through the net
    this.right = new THREE.Vector3(-this.fwd.z, 0, this.fwd.x);
    if (this.kind === "onigiri") this.right.set(p.side, 0, 0);   // side shots from his back court, not through the net
    this.objs = []; this.disp = []; this.fired = {};
    this.root = { y: 0, f: 0, yaw: 0, bob: 0 };
  }

  // root motion at time t (also used for the camera, so both agree)
  rootAt(t) {
    const [a, b, u] = keyAt(this.keys, t), r = this.root;
    r.y = lerp(a.y || 0, b.y || 0, u); r.f = lerp(a.f || 0, b.f || 0, u); r.yaw = lerp(a.yaw || 0, b.yaw || 0, u); r.bob = lerp(a.bob || 0, b.bob || 0, u);
    if (this.kind === "joy" && t < 1.6) r.y += Math.abs(Math.sin(t * 5.2)) * 1.6 * (1 - t / 1.6);   // rubbery bounces
    if (this.kind === "ascend" || this.kind === "gaze") r.y += Math.sin(t * 3) * 0.05 * sm(t);
    return r;
  }
  rootPos(t, out = new THREE.Vector3()) {
    const r = this.rootAt(t);
    return out.copy(this.C0).addScaledVector(this.fwd, r.f * this.sc).setY(r.y * this.sc);
  }

  // Player.render: full-weight keyframed pose (eased in over 0.2 s, out over the last 0.25 s) + root motion
  pose(rig, p, t) {
    if (!rig?.b) return;
    const [a, b, u] = keyAt(this.keys, t), w = sm(t / 0.2) * (1 - sm((t - this.dur + 0.25) / 0.25));
    const q0 = new THREE.Quaternion();
    for (const bone of BONES) {
      const r = rig.b[bone]; if (!r) continue;
      const va = a.b[bone] || Z, vb = b.b[bone] || Z;
      q0.copy(r.bone.quaternion);
      rig.set(bone, lerp(va[0] || 0, vb[0] || 0, u), lerp(va[1] || 0, vb[1] || 0, u), lerp(va[2] || 0, vb[2] || 0, u));
      r.bone.quaternion.copy(q0.slerp(r.bone.quaternion, w));
    }
    const R = this.rootAt(t);
    if (rig.b.Hips) { const cur = rig.b.Hips.bone.position.y - rig.hipsY; rig.bob(cur + (R.bob - cur) * w); }
    p.root.position.addScaledVector(this.fwd, R.f * this.sc * w); p.root.position.y += R.y * this.sc * w;
    p.root.rotation.y += R.yaw * w;
    if (this.kind === "onigiri") p.root.rotation.y = Math.atan2(this.fwd.x, this.fwd.z);   // he faces his dash (it runs along the court)
  }

  // Match.renderCine: where the camera is; shot index for the cuts
  camera(t, cam) {
    let i = 0; while (i < this.cams.length - 1 && t >= this.cams[i + 1].k[0][0]) i++;
    const shot = this.cams[i], [ka, kb, u] = keyAt(shot.k.map((k) => ({ t: k[0], k })), t);
    const v = ka.k.map((x, j) => lerp(x, kb.k[j], u)), s = this.sc;
    const R = this.rootPos(t), base = shot.at === "R" ? R : this.C0;
    const at = (o, sd, up, fw) => o.clone().addScaledVector(this.right, sd * s).addScaledVector(this.fwd, fw * s).setY(o.y + up * s);
    cam.position.copy(at(base, v[1], v[2], v[3]));
    const lookBase = shot.look === "C" ? this.C0 : R;
    cam.lookAt(at(lookBase, v[4], v[5], v[6]));
    cam.rotateZ(v[8]);
    if (this.kind === "onigiri" && i === 1) {   // the face close-up frames his real head (the transformation is taller than the avatar)
      const hp = this.headPos(), d = lerp(0.85, 0.62, u) * s;
      cam.position.copy(hp).addScaledVector(this.fwd, d).add(new THREE.Vector3(0, 0.02 * s, 0)); cam.lookAt(hp); cam.rotateZ(v[8]);
    }
    if (this.kind === "onigiri" && i === 4) {   // the wide shot: centred between where he landed and the cuts bursting in the air
      const R2 = this.p.root.position.clone().setY(0), tg = R2.clone().lerp(this.cutMid ? this.cutMid.clone().setY(0) : R2, 0.5).setY(2.0 * s);
      cam.position.copy(tg).addScaledVector(this.right, lerp(10, 10.8, u) * s).setY(1.6 * s); cam.lookAt(tg);
    }
    if (this.kind === "roar" && t > 0.85 && t < 1.8) cam.position.add(new THREE.Vector3((Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.08, 0));
    if (Math.abs(cam.fov - v[7]) > 0.01) { cam.fov = v[7]; cam.updateProjectionMatrix(); }
    return i;
  }

  // ---- set pieces
  // world position of the head that's on screen: the transformation's (aw_ model) if he has one, else the avatar's
  headPos(out = new THREE.Vector3()) {
    const f = this.p.awForm?.obj, hb = (f && f.getObjectByName("Head")) || this.p.avatar.getObjectByName("Head") || this.p.avatar;
    hb.getWorldPosition(out); if (f && hb !== f) out.y -= 0.02 * this.sc; return out;
  }
  add(o, ...disp) { this.m.scene.add(o); this.objs.push(o); this.disp.push(...disp); return o; }
  glow(color = this.col, opacity = 1) {
    const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
    this.disp.push(m); return m;
  }
  // an owner's helper model (abmodels.js) as a set piece; null if it isn't loaded
  prop(id, o) { const g = prop(id, o); if (!g) return null; this.m.scene.add(g); this.objs.push(g); this.disp.push({ dispose: () => dropProp(g) }); return g; }
  once(k, t, at) { if (t >= at && !this.fired[k]) { this.fired[k] = true; return true; } return false; }
  handPos(out = new THREE.Vector3()) { (this.p.hand || this.p.avatar).getWorldPosition(out); return out; }
  // a translucent spirit copy of the awakener (giant, afterimages); geometry is shared with the avatar (only the material is ours)
  ghost(opacity, scale = 1, color = this.col) {
    const av = this.p.avatar; av.updateWorldMatrix(true, true);
    const g = cloneSkinned(av), mat = this.glow(color, opacity);
    g.traverse((o) => { if (o.isMesh) { if (o.userData.outline) o.visible = false; o.material = mat; o.castShadow = false; o.frustumCulled = false; } });
    av.matrixWorld.decompose(g.position, g.quaternion, g.scale); g.scale.multiplyScalar(scale);
    return this.add(g);
  }
  emblem(size) {
    const c = document.createElement("canvas"); c.width = c.height = 512;
    const x = c.getContext("2d"), tex = new THREE.CanvasTexture(c); this.disp.push(tex);
    const hex = "#" + this.col.getHexString();
    x.strokeStyle = hex; x.lineWidth = 6; x.shadowColor = hex; x.shadowBlur = 24;
    for (const r of [236, 200]) { x.beginPath(); x.arc(256, 256, r, 0, Math.PI * 2); x.stroke(); }
    for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2; x.beginPath(); x.moveTo(256 + Math.cos(a) * 200, 256 + Math.sin(a) * 200); x.lineTo(256 + Math.cos(a) * (k % 2 ? 214 : 226), 256 + Math.sin(a) * (k % 2 ? 214 : 226)); x.stroke(); }
    const svg = skillGlyph(this.S.id, 300, true).innerHTML.replace('stroke="currentColor"', `stroke="${hex}"`).replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" ');
    const img = new Image(); img.onload = () => { x.drawImage(img, 106, 106, 300, 300); tex.needsUpdate = true; };
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    const m = this.glow("#ffffff", 0); m.map = tex;
    const g = new THREE.PlaneGeometry(size, size);
    return this.add(new THREE.Mesh(g, m), g);
  }
  crack(at, R) {
    const c = document.createElement("canvas"); c.width = c.height = 512;
    const x = c.getContext("2d"), hex = "#" + this.col.getHexString();
    x.lineCap = "round";
    for (let k = 0; k < 16; k++) {
      let a = k / 16 * Math.PI * 2 + Math.random() * 0.3, r = 20, px = 256, py = 256;
      x.beginPath(); x.moveTo(px, py);
      while (r < 250) { r += 18 + Math.random() * 26; a += (Math.random() - 0.5) * 0.5; px = 256 + Math.cos(a) * r; py = 256 + Math.sin(a) * r; x.lineTo(px, py); }
      x.strokeStyle = "rgba(10,8,14,.9)"; x.lineWidth = 9; x.stroke(); x.strokeStyle = hex; x.lineWidth = 3; x.shadowColor = hex; x.shadowBlur = 14; x.stroke(); x.shadowBlur = 0;
    }
    const tex = new THREE.CanvasTexture(c), g = new THREE.PlaneGeometry(R * 2, R * 2);
    const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4 });
    const o = this.add(new THREE.Mesh(g, m), g, m, tex); o.rotation.x = -Math.PI / 2; o.position.copy(at).setY(0.04); return o;
  }
  ringAt(at, color = this.col, size = 6, life = 0.6) { this.m.fx.ring(at.clone().setY(Math.max(0.1, at.y)), color, size, life); }

  // Match.renderCine, every frame
  tick(t, dt) {
    const m = this.m, fx = m.fx, s = this.sc, col = this.col, C = this.C0, R = this.rootPos(t);
    // Lucy (quickhack): her netrunner tablet floats up in front of her once she transforms, like her resonance liberation
    // (model "awt_quickhack", uploaded on dev.html → Boss models; nothing if it isn't there)
    if (this.S.id === "quickhack" && t >= this.reveal) {
      if (this.tab === undefined) { this.tab = bossModelClone("awt_quickhack"); if (this.tab) { const c = this.tab.children[0]; c.position.set(0, 0, 0); c.scale.setScalar(1); this.add(this.tab); } }   // (undo prepare(): keep real metres)
      if (this.tab) {
        const k = Math.min(1, (t - this.reveal) / 0.4);
        this.tab.position.copy(R).addScaledVector(this.fwd, 0.5 * s).addScaledVector(this.right, 0.18 * s).setY((0.9 + 0.35 * k + Math.sin(t * 3) * 0.03) * s);
        this.tab.scale.setScalar(s * k);
        this.tab.lookAt(this.tab.position.clone().sub(this.fwd));
        this.tab.rotateX(-0.35); this.tab.rotateZ(Math.PI / 2);
        if (Math.random() < 0.4) fx.emit(this.tab.position, "#00f0ff", 2, 0.6, 0.4, 0, 0);
      }
    }
    const up = (y) => C.clone().setY(y * s);
    switch (this.kind) {
      case "slam": {
        if (t > 0.35 && t < 0.8 && Math.random() < 0.6) fx.emit(R.clone().setY(0.2), "#cdb89a", 3, 3, 0.6, 2, 6);
        if (t > 0.75 && t < 1.5) fx.emit(this.handPos(), col, 2, 0.8, 0.5, 0, 0);
        if (this.once("hit", t, 1.6)) {
          this.crack(C, 5 * s); sfx.boom(); fx.shake(1.2);
          for (let k = 0; k < 3; k++) setTimeout(() => this.ringAt(C, k ? col : "#ffffff", 8 + k * 5, 0.7), k * 90);
          fx.emit(C.clone().setY(0.3), col, 160, 14, 1.0, 4, 8); fx.emit(C.clone().setY(0.2), "#bfa98a", 80, 9, 1.2, 6, 10);
          this.rocks = [];
          for (let k = 0; k < 18; k++) {
            const g = new THREE.DodecahedronGeometry(0.12 + Math.random() * 0.18), mat = new THREE.MeshLambertMaterial({ color: "#6f6456" });
            const o = this.add(new THREE.Mesh(g, mat), g, mat), a = Math.random() * Math.PI * 2, r = 0.6 + Math.random() * 2;
            o.position.copy(C).add(new THREE.Vector3(Math.cos(a) * r, 0.1, Math.sin(a) * r));
            this.rocks.push({ o, v: new THREE.Vector3(Math.cos(a) * 2, 6 + Math.random() * 6, Math.sin(a) * 2), w: Math.random() * 8 });
          }
        }
        for (const r of this.rocks || []) { r.v.y -= 9 * dt; r.o.position.addScaledVector(r.v, dt); r.o.rotation.x += r.w * dt; if (r.o.position.y < 0.1) { r.o.position.y = 0.1; r.v.set(0, 0, 0); } }
        break;
      }
      case "onigiri": {   // Purgatory Onigiri, shot for shot after ep. 934 (snowfield): purple aura pillar, face close-up, he launches into
        // the sky as a red streak, flies past with white blades, lands skidding on a magenta trail while white shockwave rings rise
        const red = "#ff3b3b", mag = "#ff3df0", pur = "#a04aff", P = (tt) => this.rootPos(tt);
        if (!this.snow) {   // falling snow + a white floor
          const n = 500, pos = new Float32Array(n * 3), g = new THREE.BufferGeometry();
          for (let k = 0; k < n; k++) pos.set([(Math.random() - 0.5) * 26, Math.random() * 10, (Math.random() - 0.5) * 26], k * 3);
          g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
          const mt = new THREE.PointsMaterial({ color: "#ffffff", size: 0.07, transparent: true, opacity: 0.9, depthWrite: false });
          this.snow = this.add(new THREE.Points(g, mt), g, mt); this.snow.position.copy(C.clone().lerp(P(3), 0.5)).setY(0); this.snow.frustumCulled = false;
          const fg = new THREE.CircleGeometry(11 * s, 40), fm = new THREE.MeshBasicMaterial({ color: "#eef3ff", transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
          const fl = this.add(new THREE.Mesh(fg, fm), fg, fm); fl.rotation.x = -Math.PI / 2; fl.position.copy(C.clone().lerp(P(3), 0.5)).setY(0.03);
          // the scythe he bit as his third sword
          const sm2 = new THREE.MeshLambertMaterial({ color: "#3a3330" }), bm = new THREE.MeshLambertMaterial({ color: "#c9ced6" });
          const hg = new THREE.CylinderGeometry(0.012, 0.012, 1.1, 8), bg = new THREE.TorusGeometry(0.32, 0.018, 6, 20, Math.PI * 0.7);
          const sc = new THREE.Group(), hd = new THREE.Mesh(hg, sm2), bl = new THREE.Mesh(bg, bm);
          hd.rotation.x = Math.PI / 2; bl.position.set(0, 0.28, 0.52); bl.rotation.y = Math.PI / 2; sc.add(hd, bl); sc.scale.setScalar(s);
          this.add(sc); this.disp.push(sm2, bm, hg, bg); this.scythe = sc;
          // the purple aura pillar around him (shot 1)
          const pg = new THREE.CylinderGeometry(1.0 * s, 1.25 * s, 7 * s, 24, 1, true); this.pillar = this.add(new THREE.Mesh(pg, this.glow(pur, 0.5)), pg);
          this.pillar.material.side = THREE.DoubleSide;
          const eg = new THREE.SphereGeometry(0.004 * s, 8, 8); this.eye = this.add(new THREE.Mesh(eg, this.glow("#ff5ad0", 1)), eg);
        }
        { const a = this.snow.geometry.attributes.position; for (let k = 0; k < a.count; k++) { let y = a.getY(k) - dt * 1.3; if (y < 0) y += 10; a.setY(k, y); } a.needsUpdate = true; }
        const hp = this.headPos();
        const up = new THREE.Vector3(0, 1, 0), fw = this.fwd.clone().applyAxisAngle(up, this.p.root.rotation.y - Math.atan2(this.fwd.x, this.fwd.z));
        // scythe across his teeth the whole time
        this.scythe.position.copy(hp).addScaledVector(fw, (this.p.awForm ? 0.12 : 0.36) * s).addScaledVector(up, (this.p.awForm ? -0.01 : -0.04) * s);
        this.scythe.visible = !(t > 0.9 && t < 1.55);
        if (!this.rkHid && this.p.racketObj?.visible) { const r = this.p.racketObj; r.visible = false; this.disp.push({ dispose: () => { r.visible = true; } }); this.rkHid = true; }   // swords only   // out of frame in the face close-up (it filled the screen)
        // the scythe replaces his usual mouth sword (Wado) for this; put back when the cutscene ends
        if (this.p.awForm && !this.mouthHid) { const ms = this.p.awForm.obj.getObjectByName("bm_aww_asura_m"); if (ms && ms.visible) { ms.visible = false; this.disp.push({ dispose: () => { ms.visible = true; } }); } this.mouthHid = true; } this.scythe.lookAt(this.scythe.position.clone().add(this.right));
        // shot 1-2: aura pillar, flickering, with purple sparks climbing it; the glowing eye in the close-up
        if (this.pillar) { const on = t < 1.55; this.pillar.visible = on; this.pillar.position.copy(P(t)).setY(3.5 * s);
          this.pillar.material.opacity = 0.35 + 0.15 * Math.sin(t * 30); this.pillar.rotation.y += dt * 2;
          if (on && Math.random() < 0.7) fx.emit(P(t).add(new THREE.Vector3((Math.random() - 0.5) * 1.6 * s, Math.random() * 3 * s, (Math.random() - 0.5) * 1.6 * s)), Math.random() < 0.5 ? pur : "#ffffff", 1, 1, 0.5, 4, 0); }
        if (this.eye) { this.eye.visible = t > 0.9 && t < 1.55; this.eye.position.copy(hp).addScaledVector(fw, (this.p.awForm ? 0.1 : 0.33) * s).addScaledVector(this.right, (this.p.awForm ? -0.035 : 0.09) * s).addScaledVector(up, (this.p.awForm ? 0.055 : 0.17) * s); this.eye.scale.setScalar(1 + 0.4 * Math.sin(t * 25)); }
        if (this.once("face", t, 0.9)) sfx.boom();
        if (t > 0.9 && t < 1.55 && (this.tint = (this.tint || 0) - dt) <= 0) { this.tint = 0.12; m.vfx.bfx?.flash?.("#c040ff", 0.2, 0.32); }   // the purple wash of the close-up
        // shot 3: launch into the sky as a red streak
        if (this.once("go", t, 1.55)) {
          fx.shake(0.8); sfx.boom(); m.vfx.bfx?.flash?.(red, 0.2, 0.4);
          const a = C.clone().setY(1.0 * s), b = P(2.25).setY(3.4 * s + 1.0 * s);
          const g = new THREE.BoxGeometry(0.18 * s, 0.18 * s, 1), o = this.add(new THREE.Mesh(g, this.glow(red, 1)), g);
          o.position.copy(a).lerp(b, 0.5); o.lookAt(b); o.scale.z = a.distanceTo(b); this.streak = o;
          for (let k = 0; k < 14; k++) fx.emit(C.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, 0.2, (Math.random() - 0.5) * 2)), "#ffffff", 4, 3, 0.8, 3, 6);   // snow blown up
        }
        if (this.streak) { const e = (t - 1.55) / 0.7; this.streak.material.opacity = Math.max(0, 1 - e); this.streak.scale.x = this.streak.scale.y = 1 + e * 3; }
        // shot 4: in the air, white-hot blades
        if (t > 1.6 && t < 2.95) { fx.emit(this.handPos(), "#ffffff", 2, 0.6, 0.3, 0, 0); fx.emit(P(t).setY(this.rootAt(t).y * s + 1.0 * s), t < 2.3 ? red : mag, 3, 0.5, 0.6, 0, 0); }
        // the cuts: an X and one across, left hanging where he flew through
        if (this.once("cuts", t, 2.4)) {
          const mid = P(2.4).setY((this.rootAt(2.4).y + 1.0) * s);
          this.cuts = [0.8, -0.8, 0].map((roll, k) => {
            const pg = new THREE.PlaneGeometry(1, 0.11 * s), po = this.add(new THREE.Mesh(pg, this.glow(k === 2 ? "#ffffff" : red, 1)), pg);
            po.position.copy(mid); po.userData.roll = roll; return { o: po, L: (k === 2 ? 5.5 : 4.5) * s };
          });
          this.cutMid = mid;
        }
        for (const c of this.cuts || []) {
          c.o.lookAt(m.camera.position); c.o.rotateZ(c.o.userData.roll);
          c.o.scale.x = c.L * sm((t - 2.4) / 0.1) * (1 + 0.3 * sm((t - 3.0) / 0.15));
          c.o.scale.y = 1 + 3 * sm((t - 3.0) / 0.15) * (1 - sm((t - 3.3) / 0.4));
          c.o.material.opacity = (0.85 + 0.15 * Math.sin(t * 40)) * (1 - sm((t - 3.4) / 0.5));
        }
        // shot 5: he lands skidding on a magenta trail; the cuts burst, white shockwave rings rise behind him
        if (t > 2.95 && t < 3.45 && Math.random() < 0.9) fx.emit(P(t).setY(0.15), mag, 3, 1.2, 0.8, 0.5, 0);
        if (this.once("erupt", t, 3.0)) {
          fx.shake(1.3); sfx.boom(); m.vfx.bfx?.flash?.("#ffffff", 0.25, 0.7);
          const mid = this.cutMid || P(2.4); fx.emit(mid, pur, 120, 11, 0.9, 1.5, 2); fx.emit(mid, red, 80, 9, 0.8, 1, 2);
          this.rings = [3, 5, 7.5].map((r, k) => {
            const tg = new THREE.TorusGeometry(r * s, 0.35 * s, 8, 48, Math.PI), o = this.add(new THREE.Mesh(tg, this.glow("#ffffff", 0.9)), tg);
            o.position.copy(mid).setY(0); o.lookAt(o.position.clone().add(this.right)); o.userData.d = k * 0.08; return o;   // arches facing the wide shot
          });
        }
        for (const o of this.rings || []) { const e = (t - 3.0 - o.userData.d) / 0.6; o.visible = e > 0; o.scale.setScalar(0.3 + 0.9 * sm(e)); o.material.opacity = 0.9 * (1 - sm((t - 3.3) / 0.6)); }
        if (this.once("flashP", t, 3.2)) m.vfx.bfx?.flash?.("#7a2cff", 0.35, 0.45);
        // he becomes Asura: the giant apparition rises behind him as he straightens up
        if (this.once("asura", t, 3.3)) this.asuraG = this.ghost(0, 1.9, new THREE.Color("#7affb0"));
        if (this.asuraG) { const k = sm((t - 3.3) / 0.5); this.asuraG.position.copy(R).addScaledVector(this.fwd, -0.7 * s); this.asuraG.position.y = -1.4 * s * (1 - k);
          this.asuraG.traverse((o) => { if (o.isMesh) o.material.opacity = 0.28 * k; }); }
        break;
      }
      case "iaido": {
        if (t < 1.0 && Math.random() < 0.25) fx.emit(this.handPos(), col, 1, 0.5, 0.4, 0, 0);
        if (this.once("go", t, 1.02)) {
          fx.shake(0.6); sfx.boom();
          const a = C.clone().setY(1.0 * s), b = R.clone().setY(1.0 * s);
          for (let k = 0; k <= 14; k++) fx.emit(a.clone().lerp(b, k / 14), col, 6, 1.5, 0.6, 0, 0);
          const g = new THREE.BoxGeometry(0.05, 0.05, 1), o = this.add(new THREE.Mesh(g, this.glow("#ffffff", 1)), g);
          o.position.copy(a).lerp(b, 0.5); o.lookAt(b); o.scale.z = a.distanceTo(b) + 1.5; this.streak = o;
        }
        if (this.streak) { this.streak.material.opacity = Math.max(0, 1 - (t - 1.02) / 0.6); this.streak.scale.x = this.streak.scale.y = 1 + (t - 1.02) * 8; }
        if (this.once("cuts", t, 1.6)) {   // the delayed cuts open in the air behind them
          fx.shake(0.9); sfx.boom(); this.cuts = [];
          const mid = C.clone().lerp(R, 0.5).setY(1.2 * s);
          for (let k = 0; k < 7; k++) {
            const g = new THREE.PlaneGeometry(1, 0.07 * s), o = this.add(new THREE.Mesh(g, this.glow(k % 2 ? "#ffffff" : col, 1)), g);
            o.position.copy(mid).add(new THREE.Vector3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 1.6 * s, (Math.random() - 0.5) * 2));
            o.lookAt(m.camera.position); o.rotateZ(Math.random() * Math.PI); this.cuts.push({ o, L: (4 + Math.random() * 4) * s });
          }
          fx.emit(mid, col, 120, 10, 0.8, 0, 2);
        }
        for (const c of this.cuts || []) { const e = (t - 1.6) / 0.12; c.o.scale.x = c.L * sm(e); c.o.material.opacity = 1 - sm((t - 2.1) / 0.6); }
        break;
      }
      case "gaze": {
        if (!this.emb) { this.emb = this.emblem(7 * s); this.emb.position.copy(C).addScaledVector(this.fwd, -3.5 * s).setY(2.6 * s); this.emb.lookAt(C.clone().addScaledVector(this.fwd, 8).setY(2.6 * s)); }
        const e = this.emb; e.material.opacity = 0.9 * sm(t / 0.9) * (1 - sm((t - this.dur + 0.3) / 0.3));
        e.rotateZ(dt * (t > 2.05 ? 0.8 : 0.25)); const k = 1 + sm((t - 2.05) / 0.6) * 0.6; e.scale.setScalar(k);
        if (this.once("eyes", t, 1.55)) { fx.shake(0.5); sfx.boom(); fx.emit(R.clone().setY(1.45 * s), col, 60, 6, 0.9, 0, 0); }
        if (t > 2.05 && Math.random() < 0.7) fx.emit(C.clone().add(new THREE.Vector3((Math.random() - 0.5) * 8, Math.random() * 4, (Math.random() - 0.5) * 8)), col, 1, 0.3, 1.2, 0.4, 0);
        break;
      }
      case "beam": {
        if (!this.orb) { const g = new THREE.SphereGeometry(1, 20, 14); this.orb = this.add(new THREE.Mesh(g, this.glow(col, 0.9)), g); const g2 = new THREE.SphereGeometry(0.55, 16, 10); this.core = new THREE.Mesh(g2, this.glow("#ffffff", 1)); this.orb.add(this.core); this.disp.push(g2); }
        const hp = this.handPos();
        this.orb.position.copy(hp); this.orb.scale.setScalar(t < 1.2 ? 0.05 + sm(t / 1.15) * 0.35 * s : Math.max(0.001, 0.4 * s * (1 - (t - 1.2) / 0.4)));
        if (t < 1.2 && Math.random() < 0.8) { const d = new THREE.Vector3((Math.random() - 0.5), (Math.random() - 0.5), (Math.random() - 0.5)).setLength(1.6 * s); fx.emit(hp.clone().add(d), col, 1, 0.1, 0.35, 0, 0); }
        if (this.once("fire", t, 1.22)) {
          sfx.boom(); fx.shake(1.0);
          const L = 40, g = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true); g.rotateX(Math.PI / 2); g.translate(0, 0, 0.5);
          this.beam = this.add(new THREE.Mesh(g, this.glow(col, 0.85)), g); this.beamCore = new THREE.Mesh(g, this.glow("#ffffff", 1)); this.beam.add(this.beamCore); this.beamCore.scale.set(0.45, 0.45, 1);
          this.beam.position.copy(hp); this.beam.lookAt(hp.clone().addScaledVector(this.fwd, 10)); this.beamL = L;
          for (let k = 1; k < 6; k++) setTimeout(() => this.ringAt(hp.clone().addScaledVector(this.fwd, k * 4), col, 2.5, 0.5), k * 40);
        }
        if (this.beam) {
          const e = t - 1.22, r = (0.42 + Math.sin(t * 60) * 0.05) * s * (1 - sm((e - 1.2) / 0.5));
          this.beam.scale.set(r, r, this.beamL * sm(e / 0.15)); this.beam.position.copy(hp);
          if (Math.random() < 0.9) fx.emit(hp.clone().addScaledVector(this.fwd, Math.random() * 20), col, 2, 2, 0.4, 0, 0);
        }
        break;
      }
      case "ascend": {
        if (!this.rings) {
          this.rings = [];
          for (let k = 0; k < 3; k++) { const g = new THREE.TorusGeometry((1.1 + k * 0.45) * s, 0.025 * s, 8, 64); const o = this.add(new THREE.Mesh(g, this.glow(k === 1 ? "#ffffff" : col, 0)), g); o.userData.tilt = [0.4 + k * 0.5, k * 1.3]; this.rings.push(o); }
        }
        this.rings.forEach((o, k) => { o.position.copy(R).setY(R.y + 1.0 * s); o.rotation.set(o.userData.tilt[0] + Math.sin(t + k) * 0.3, t * (1.5 + k * 0.7) + o.userData.tilt[1], 0); o.material.opacity = 0.9 * sm((t - 0.2 - k * 0.15) / 0.4) * (1 - sm((t - this.dur + 0.3) / 0.3)); });
        if (Math.random() < 0.9) fx.emit(C.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, 0.05, (Math.random() - 0.5) * 3)), col, 1, 0.5, 1.4, 3, -1);
        if (this.once("light", t, 2.2)) { m.vfx.sigil(C.clone().setY(0.06), col, 4.5 * s, 1.2); this.ringAt(C, col, 10, 0.9); fx.emit(R.clone().setY(R.y + 1 * s), "#ffffff", 80, 7, 0.9, 0, 0); }
        break;
      }
      case "giant": {
        if (t < 1.0 && Math.random() < 0.5) fx.emit(C.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, 0.05, (Math.random() - 0.5) * 2)), "#bfa98a", 2, 2, 0.6, 2, 6);
        if (t < 2.4) fx.shake(0.12);
        if (this.once("crack", t, 1.0)) { this.crack(C.clone().addScaledVector(this.fwd, -5 * s), 6 * s); sfx.boom(); }
        if (this.once("giant", t, 1.62)) { this.big = this.ghost(0.5, 5.5); this.bigBase = C.clone().addScaledVector(this.fwd, -6 * s); }
        if (this.big) {
          const e = sm((t - 1.62) / 1.0); this.big.position.copy(this.bigBase).setY(lerp(-9 * s, 0, e));
          this.big.traverse((o) => { if (o.isMesh) o.material.opacity = 0.45 * sm((t - 1.62) / 0.4) * (1 - sm((t - this.dur + 0.3) / 0.3)); });
          if (Math.random() < 0.9) fx.emit(this.bigBase.clone().add(new THREE.Vector3((Math.random() - 0.5) * 5, Math.random() * 1, (Math.random() - 0.5) * 5)), "#ffffff", 2, 3, 1.4, 5, -1);
          if (this.once("roar", t, 2.3)) { fx.shake(1.3); sfx.boom(); this.ringAt(this.bigBase, col, 18, 1.0); }
        }
        break;
      }
      case "roar": {
        if (t < 0.85 && Math.random() < 0.7) { const a = Math.random() * Math.PI * 2; fx.emit(R.clone().add(new THREE.Vector3(Math.cos(a) * 2.5, Math.random() * 2, Math.sin(a) * 2.5)), col, 1, 0.2, 0.5, 0, 0); }
        if (this.once("burst", t, 0.88)) {
          sfx.boom(); fx.shake(1.4); this.crack(C, 4 * s);
          for (let k = 0; k < 4; k++) setTimeout(() => this.ringAt(up(0.3 + k * 0.6), k % 2 ? "#ffffff" : col, 6 + k * 4, 0.7), k * 120);
          fx.emit(up(1.0), col, 220, 13, 1.1, 3, 1);
        }
        if (t > 0.88 && t < 2.6 && Math.random() < 0.95) fx.emit(R.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.9, 0.2 + Math.random() * 1.6 * s, (Math.random() - 0.5) * 0.9)), col, 2, 0.8, 0.8, 4, -2);
        break;
      }
      case "dash": {
        if (t > 0.86 && t < 1.3 && !this.fired["g" + Math.floor(t * 18)]) { this.fired["g" + Math.floor(t * 18)] = true; (this.ghosts ||= []).push({ o: this.ghost(0.4, 1, col), t }); }
        for (const g of this.ghosts || []) g.o.traverse((o) => { if (o.isMesh) o.material.opacity = 0.4 * (1 - sm((t - g.t) / 1.2)); });
        if (this.once("go", t, 0.86)) { sfx.boom(); fx.shake(0.6); this.ringAt(C, col, 4, 0.4); }
        if (t > 0.86 && t < 1.5) fx.emit(R.clone().setY(0.9 * s), col, 4, 1.5, 0.5, 0, 0);
        if (this.once("stop", t, 1.42)) { fx.shake(0.5); fx.emit(R.clone().setY(0.1), "#d8c8a8", 50, 5, 0.8, 2, 6); }
        break;
      }
      case "joy": {
        const r = this.rootAt(t); if (t < 1.6 && r.y < 0.06 && !this.fired["b" + Math.floor(t * 1.65)]) { this.fired["b" + Math.floor(t * 1.65)] = true; this.ringAt(R, "#ffffff", 3, 0.4); fx.emit(R.clone().setY(0.2), "#ffffff", 30, 4, 0.8, 1, 1); }
        if (Math.random() < 0.6) fx.emit(R.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 2.5, (Math.random() - 0.5) * 3)), Math.random() < 0.5 ? "#ffffff" : col, 2, 1.0, 1.0, 1, 0);
        if (this.once("laugh", t, 2.0)) { fx.shake(0.7); sfx.boom(); fx.emit(up(1.2), "#ffffff", 160, 9, 1.4, 1, 0.5); this.ringAt(C, col, 9, 0.8); }
        break;
      }
      case "frost": {
        if (!this.spikes) {
          this.spikes = []; const mat = new THREE.MeshLambertMaterial({ color: "#cfefff", emissive: col, emissiveIntensity: 0.35, transparent: true, opacity: 0.88 }); this.disp.push(mat);
          for (let k = 0; k < 22; k++) {
            const hgt = (0.8 + Math.random() * 2.2) * s, g = new THREE.ConeGeometry(0.18 * s + Math.random() * 0.22 * s, hgt, 5); g.translate(0, hgt / 2, 0);
            const o = this.add(new THREE.Mesh(g, mat), g), a = k / 22 * Math.PI * 2 + Math.random() * 0.2, r = (1.6 + Math.random() * 2.6) * s;
            o.position.copy(C).add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)); o.rotation.set((Math.random() - 0.5) * 0.6, Math.random() * 3, (Math.random() - 0.5) * 0.6); o.scale.setScalar(0.001);
            this.spikes.push({ o, at: 0.15 + (r / s - 1.6) * 0.25 + Math.random() * 0.25 });
          }
          const fl = this.crack(C, 5 * s); fl.material.opacity = 0;
          this.floor = fl;
        }
        for (const sp of this.spikes) { const e = sm((t - sp.at) / 0.25); sp.o.scale.setScalar(Math.max(0.001, e)); if (e > 0 && e < 0.3 && Math.random() < 0.3) fx.emit(sp.o.position.clone().setY(0.2), "#ffffff", 4, 2, 0.5, 1, 4); }
        this.floor.material.opacity = sm(t / 0.8);
        if (Math.random() < 0.6) fx.emit(C.clone().add(new THREE.Vector3((Math.random() - 0.5) * 7, 0.1 + Math.random(), (Math.random() - 0.5) * 7)), "#e8fbff", 1, 0.3, 1.5, 0.3, 0);
        if (this.once("snap", t, 2.4)) { fx.shake(0.8); sfx.boom(); fx.emit(this.handPos(), col, 120, 9, 1.0, 0, 1); this.ringAt(up(1.2), col, 9, 0.8); }
        break;
      }
    }
    if (upd("dom")) this.extra(t, dt);
  }

  // per-technique set pieces on top of the choreography (2026-12-09 update, upd("dom")): what the awakening brings in shows up
  // in its cutscene (the lion, the illusions, the vines, the wall, Mikasa, the meteor, the portals...)
  extra(t, dt) {
    const m = this.m, fx = m.fx, s = this.sc, C = this.C0, R = this.rootPos(t), id = this.S.id, col = this.col, B = m.vfx.bfx;
    const behind = (d, y = 0) => C.clone().addScaledVector(this.fwd, -d * s).setY(y * s);
    const side = (d, f = 0, y = 0) => C.clone().addScaledVector(this.right, d * s).addScaledVector(this.fwd, f * s).setY(y * s);
    switch (id) {
      case "flame": {   // Salamander: a giant fire spirit of the awakener bounds past behind
        if (this.once("lion", t, 0.6)) { this.lionM = this.prop("ab_lion", { scale: 3.2 * s, emissive: ["#ff5a1f", 0.8] }); if (this.lionM) { this.lionM.rotation.y = Math.atan2(-this.right.z, this.right.x); this.lionM.play("walk"); } else { this.lion = this.ghost(0.0, 1.6, new THREE.Color("#ff7a2d")); this.lion.rotation.y += Math.PI / 2; } }
        if (this.lionM) {   // the owner's lion model, burning, bounds past behind
          const k = Math.min(1, (t - 0.6) / 1.4); this.lionM.position.copy(side(-7 + 10 * k, -2.5, Math.abs(Math.sin(k * Math.PI * 3)) * 0.3)); this.lionM.tick(dt * 2.2); fade(this.lionM, Math.min(1, (t - 0.6) / 0.3) * (1 - Math.max(0, t - this.dur + 0.4) / 0.4));
          for (let i = 0; i < 3; i++) fx.emit(this.lionM.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2 * s, (0.5 + Math.random() * 1.5) * s, (Math.random() - 0.5) * 1.2 * s)), Math.random() < 0.3 ? "#ffd23d" : "#ff5a1f", 2, 2, 0.6, -2, 0);
        }
        if (this.lion) { const k = Math.min(1, (t - 0.6) / 1.2); this.lion.position.copy(side(-6 + 8 * k, -2.5, Math.sin(k * Math.PI) * 1.2)); this.lion.traverse((o) => { if (o.isMesh) o.material.opacity = 0.45 * Math.min(1, (t - 0.6) / 0.3) * (1 - Math.max(0, t - this.dur + 0.4) / 0.4); });
          if (Math.random() < 0.9) fx.emit(this.lion.position.clone().setY(1 * s), Math.random() < 0.3 ? "#ffd23d" : "#ff5a1f", 3, 2, 0.6, -2, 0); }
        break;
      }
      case "thorns": {  // vines burst out of the floor in a ring
        if (!this.vines) { this.vines = []; const mt = new THREE.MeshLambertMaterial({ color: "#3f9a49" }); this.disp.push(mt);
          for (let k = 0; k < 14; k++) { const hgt = (1.5 + Math.random() * 2.5) * s, g = new THREE.ConeGeometry(0.12 * s, hgt, 5); g.translate(0, hgt / 2, 0); const o = this.add(new THREE.Mesh(g, mt), g), a = k / 14 * Math.PI * 2, r = (2 + Math.random()) * s;
            o.position.copy(C).add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)); o.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4); o.scale.setScalar(0.001); this.vines.push({ o, at: 0.5 + Math.random() * 0.8 }); } }
        for (const v of this.vines) v.o.scale.setScalar(Math.max(0.001, sm((t - v.at) / 0.3)));
        break;
      }
      case "wall": {    // Read Block: a wall of light slams up in front
        if (!this.wallM) { const g = new THREE.PlaneGeometry(6 * s, 3 * s); this.wallM = this.add(new THREE.Mesh(g, this.glow(new THREE.Color("#ffcf6b"), 0)), g); this.wallM.position.copy(C).addScaledVector(this.fwd, 2.2 * s); this.wallM.lookAt(C.clone().setY(this.wallM.position.y)); }
        const k = sm((t - 0.9) / 0.25); this.wallM.position.y = (-1.5 + 3 * k) * s; this.wallM.material.opacity = 0.4 * k * (1 - sm((t - this.dur + 0.3) / 0.3));
        if (this.once("slam", t, 1.15)) { fx.shake(0.8); sfx.boom(); B?.groundRing(this.wallM.position.clone().setY(0.05), "#ffcf6b", 6, 0.6); }
        break;
      }
      case "valkyrie": {   // a water dragon coils around her
        const n = 30; if (t > 0.5) for (let i = 0; i < 2; i++) { const u = (t * 0.8 + i / 2) % 1, a = u * Math.PI * 4; fx.emit(R.clone().add(new THREE.Vector3(Math.cos(a) * 2.2 * s, (0.3 + u * 3) * s, Math.sin(a) * 2.2 * s)), i ? "#ffffff" : "#5fc8ff", 3, 0.6, 0.6, 0, 0); }
        if (this.once("splash", t, 2.2)) { B?.shell(C.clone().setY(1.2 * s), "#5fc8ff", 6, 0.6); fx.emit(C.clone().setY(1 * s), "#5fc8ff", 160, 10, 1, 5, 6); void n; }
        break;
      }
      case "haki": {    // Conqueror's Haki: red-black lightning crackles off him, the sky flashes red
        if (t > 0.88 && t < 2.4 && Math.random() < 0.35) { const a = Math.random() * Math.PI * 2; m.vfx.bolt(R.clone().setY(1.2 * s), R.clone().add(new THREE.Vector3(Math.cos(a) * 6 * s, (Math.random() * 3 - 0.5) * s, Math.sin(a) * 6 * s)), Math.random() < 0.6 ? "#ff1f3d" : "#14060a", 0.3); }
        if (this.once("hflash", t, 0.88) && B) { B.flash("#b0102a", 0.5, 0.5); B.shell(R.clone().setY(1.2 * s), "#14060a", 10, 0.6); }
        break;
      }
      case "domain": case "infinity": {   // Unlimited Void: a sphere of stars opens around the frame
        if (t > 1.5 && Math.random() < 0.9) for (let i = 0; i < 3; i++) { const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).setLength((6 + Math.random() * 6) * s); fx.emit(C.clone().add(v), Math.random() < 0.7 ? "#ffffff" : "#b9a8ff", 1, 0.1, 1.4, 0, 0); }
        break;
      }
      case "titan": {   // Mikasa swings past on her wires
        if (this.once("mk", t, 1.4)) { this.mkM = this.prop(mikasaId(), { scale: s }); this.mkM?.play("fly"); if (!this.mkM) this.mk = this.ghost(0.5, 0.95, new THREE.Color("#e04a4a")); }
        if (this.mkM) { const k = Math.min(1, (t - 1.4) / 1.6); this.mkM.position.copy(side(-5 + 10 * k, -1.5, 3 - Math.sin(k * Math.PI) * 1.6)); this.mkM.tick(dt);   // (owner: she was too fast to notice) this.mkM.rotation.set(0.35, Math.atan2(this.right.x, this.right.z), 0, "YXZ");
          if (Math.random() < 0.8) fx.emit(this.mkM.position.clone(), "#d8e0ea", 2, 1, 0.4, 0, 0); }
        if (this.mk) { const k = Math.min(1, (t - 1.9) / 0.7); this.mk.position.copy(side(-7 + 14 * k, -1.5, 3 - Math.sin(k * Math.PI) * 2)); if (Math.random() < 0.8) fx.emit(this.mk.position.clone().setY(this.mk.position.y + 1), "#d8e0ea", 2, 1, 0.4, 0, 0); }
        break;
      }
      case "gravity": {  // Meteor: a burning rock falls out of the sky behind
        if (!this.rock) { const g = new THREE.DodecahedronGeometry(1.4 * s); const mt = new THREE.MeshLambertMaterial({ color: "#5a3a2a", emissive: "#ff5a1f", emissiveIntensity: 0.5 }); this.rock = this.add(new THREE.Mesh(g, mt), g, mt); this.rockAt = behind(7); }
        const k = Math.min(1, t / 1.6); this.rock.position.copy(this.rockAt).add(new THREE.Vector3(0, 30 * s * (1 - k), 0)).addScaledVector(this.right, 8 * s * (1 - k)); this.rock.visible = k < 1;
        if (k < 1) fx.emit(this.rock.position, Math.random() < 0.5 ? "#ff7a2d" : "#ffd23d", 4, 2, 0.6, 0, 0);
        if (this.once("boom", t, 1.6)) { fx.shake(1.2); sfx.boom(); this.crack(this.rockAt, 4 * s); B?.burst(this.rockAt.clone().setY(1), "#ff7a2d", 4, 1); B?.shell(this.rockAt.clone().setY(0.5), "#ff7a2d", 8, 0.6); }
        break;
      }
      case "meteor": {   // Explosion Storm: a fire tornado climbs behind
        if (!this.torn) { const g = new THREE.CylinderGeometry(2.4 * s, 0.6 * s, 9 * s, 24, 1, true); g.translate(0, 4.5 * s, 0); this.torn = this.add(new THREE.Mesh(g, this.glow(new THREE.Color("#ff7a2d"), 0)), g); this.torn.position.copy(behind(4)); }
        this.torn.rotation.y += dt * 8; this.torn.scale.y = sm((t - 0.3) / 1.2); this.torn.material.opacity = 0.4 * sm((t - 0.3) / 0.4) * (1 - sm((t - this.dur + 0.3) / 0.3));
        if (Math.random() < 0.8) fx.emit(this.torn.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3 * s, Math.random() * 8 * s, (Math.random() - 0.5) * 3 * s)), Math.random() < 0.4 ? "#ffd23d" : "#ff5a1f", 2, 2, 0.6, -2, 0);
        break;
      }
      case "portal": {   // portals tear open on both sides
        if (this.once("pt", t, 0.5)) for (const k of [-1, 1]) { const o = m.vfx.sigil(side(k * 2.6, 0.5, 1.4), col, 2.4, this.dur, 1.5 * k); o.rotation.set(0, Math.atan2(this.right.x, this.right.z), 0); }
        break;
      }
      case "splitter": {   // Mugetsu: one enormous black-red crescent splits the frame
        if (this.once("mg", t, 1.6) && B) { B.crescent(C.clone().addScaledVector(this.fwd, 3 * s).setY(2 * s), this.fwd, "#ff1a3a", 12 * s, 0.6, 0.3); B.crescent(C.clone().addScaledVector(this.fwd, 3 * s).setY(2 * s), this.fwd, "#140006", 10 * s, 0.7, 0.3); B.flash("#2a0008", 0.4, 0.6); }
        break;
      }
      case "spark": {   // The Zone: black lightning crackles along the arm
        if (t > 0.6 && Math.random() < 0.3) { const hp = this.handPos(); m.vfx.bolt(hp, hp.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2)), Math.random() < 0.5 ? "#ff1a3a" : "#0a0008", 0.2); }
        break;
      }
      case "zawarudo": {   // The World: the world greys out in an expanding sphere
        if (this.once("tw", t, 1.55) && B) { B.shell(R.clone().setY(1.2 * s), "#ffd23d", 14, 1.0); B.shell(R.clone().setY(1.2 * s), "#5a5aff", 10, 1.2); B.flash("#ffe9a0", 0.6, 0.35); }
        break;
      }
      case "blink": case "thunder": case "compass": {   // flash steps: afterimages along the cut, lightning for Zenitsu
        if (t > 0.98 && t < 1.12 && !this.fired["ai" + Math.floor(t * 40)]) { this.fired["ai" + Math.floor(t * 40)] = true; (this.ais ||= []).push({ o: this.ghost(0.35, 1, col), t }); }
        for (const g of this.ais || []) g.o.traverse((o) => { if (o.isMesh) o.material.opacity = 0.35 * (1 - sm((t - g.t) / 0.9)); });
        if (id === "thunder" && this.once("th", t, 1.05)) m.vfx.bolt(R.clone().setY(16 * s), R.clone().setY(0.2), "#ffe14d", 0.4);
        break;
      }
      case "decay": case "shrine": {   // the floor crumbles to dust / is carved by slashes
        if (this.once("dc", t, 1.2)) { if (id === "decay") { this.crack(C, 6 * s); fx.emit(C.clone().setY(0.3), "#9aa3ad", 160, 8, 1.4, 3, 2); } else if (B) for (let k = 0; k < 6; k++) setTimeout(() => B.crescent(C.clone().add(new THREE.Vector3((Math.random() - 0.5) * 6, 1 + Math.random() * 2, (Math.random() - 0.5) * 6).multiplyScalar(s)), new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5), "#ff1a3a", 4 * s, 0.3, Math.random() * 3), k * 70); }
        break;
      }
      case "susanoo": {   // Perfect Susanoo rises behind Madara (owner's model)
        if (this.once("su", t, 0.5)) { this.su = this.prop("ab_susanoo", { scale: 1.5 * s, glow: "#6a4cff", opacity: 0.55, emissive: 0.9 }); if (this.su) this.su.rotation.y = Math.atan2(this.fwd.x, this.fwd.z); }
        if (this.su) { this.su.position.copy(behind(3, -6 * (1 - sm((t - 0.5) / 1.2)))); fade(this.su, sm((t - 0.5) / 0.5) * (1 - sm((t - this.dur + 0.3) / 0.3)));
          if (Math.random() < 0.7) fx.emit(this.su.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 4 * s, Math.random() * 5 * s, (Math.random() - 0.5) * 2 * s)), "#8a6cff", 2, 1.5, 0.7, 1, 0); }
        break;
      }
      case "bolt": {   // Killua's yo-yos whirl around him on their strings
        if (this.once("yo", t, 0.4)) this.yos = [0, 1].map(() => this.prop("ab_yoyo", { scale: 1.3 * s })).filter(Boolean);
        for (const [i, y] of (this.yos || []).entries()) { const a = t * 7 + i * Math.PI, r = 1.1 * s; y.position.copy(R).add(new THREE.Vector3(Math.cos(a) * r, (1 + 0.4 * Math.sin(t * 5 + i)) * s, Math.sin(a) * r)); y.rotation.x += dt * 25; y.rotation.y = -a;
          if (Math.random() < 0.5) m.vfx.bolt(y.position, y.position.clone().add(new THREE.Vector3((Math.random() - 0.5), (Math.random() - 0.5), (Math.random() - 0.5))), "#8fe8ff", 0.12); }
        break;
      }
      case "demon": {   // Union Mode: Liebe rises behind
        if (this.once("lb", t, 0.8)) { const L = makeLiebe("loom"); if (L.userData.ready) { L.scale.setScalar(2.2 * s); L.rotation.y = Math.atan2(this.fwd.x, this.fwd.z); this.m.scene.add(L); this.objs.push(L); this.disp.push({ dispose: () => dropLiebe(L) }); this.lbM = L; } else this.lb = this.ghost(0, 2.2, new THREE.Color("#2a0010")); }
        if (this.lbM) { this.lbM.position.copy(behind(2.5, -1.5 * (1 - sm((t - 0.8) / 0.7)))); fadeLiebe(this.lbM, sm((t - 0.8) / 0.5) * (1 - sm((t - this.dur + 0.3) / 0.3))); if (Math.random() < 0.6) fx.emit(this.lbM.position.clone().setY(Math.random() * 3 * s), Math.random() < 0.6 ? "#14060a" : "#3a0018", 2, 2, 0.8, 1, 0); }
        if (this.lb) { this.lb.position.copy(behind(2.5)); this.lb.traverse((o) => { if (o.isMesh) { o.material.blending = THREE.NormalBlending; o.material.opacity = 0.55 * sm((t - 0.8) / 0.6) * (1 - sm((t - this.dur + 0.3) / 0.3)); } }); }
        break;
      }
    }
  }

  dispose() {
    for (const o of this.objs) o.parent?.remove(o);
    for (const d of this.disp) d?.dispose?.();
    this.objs.length = 0; this.disp.length = 0;
  }
}
