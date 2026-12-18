# Rally Riot — faces v2 + body types (owner 2026-12-17: "more body types, more faces, differentiate them and fix them: there are
# 2 eyebrows, add a fat body type, add a feminine body type"). Exec'd by build_models.py AFTER avatar_toy.py; overrides the v3 face
# part builders (build_eyes / build_brows / build_mouth / build_face_option + their id lists) and adds `post_hair` / `post_rig`
# hooks that build_avatar_rig calls.
#
# The "two eyebrows" bug: every eye style had a thick ink lid line floating ~1 cm above the eye, tilted up at the outer end, and the
# real brow sat higher, mostly hidden behind the fringe -> the lid line read as a brow with a second brow peeking out of the hair.
# Now the lid line hugs the eye's own outline (same ellipse, same tilt), the brows sit in a band of their own above every eye
# style, and `post_hair` lifts the fringe tips above that band so brows always show.
#
# Body types = glTF morph targets on the body and on every garment ("Fat", "Fem"), made by ONE displacement field per type and
# blended per vertex by its bone weights (torso / arm / leg regions), so clothes keep sitting just outside the body (same field ->
# layers keep their order). The game sets morphTargetInfluences per build (assets.js BUILDS).
import bpy, bmesh, math, random
from mathutils import Vector

FACE_EYES = {   # half sizes (x, depth, z) before the head warp, tilt (outer corner up), shines, lid kind
    "round": dict(sc=(0.042, 0.02, 0.052), tilt=0.0, shines=2, lid="lash"),
    "sharp": dict(sc=(0.042, 0.02, 0.036), tilt=0.16, shines=1, lid=None),   # no lid line: any stroke above it read as eyeshadow (owner)
    "narrow": dict(sc=(0.043, 0.02, 0.03), tilt=0.06, shines=1, lid="heavy"),
    "fierce": dict(sc=(0.038, 0.02, 0.03), tilt=0.42, shines=1, lid="bold", lower=True),
    "dot": dict(sc=(0.03, 0.015, 0.037), tilt=0.0, shines=1, lid=None),   # was 0.021 x 0.025: read as broken from the game camera
    "sparkle": dict(sc=(0.044, 0.02, 0.054), tilt=0.0, shines=0, lid="lash", star=True),
    "lashes": dict(sc=(0.042, 0.02, 0.046), tilt=0.12, shines=2, lid="lashes", lower=True),
    "happy": dict(closed=True),
    "wink": dict(sc=(0.042, 0.02, 0.05), tilt=0.0, shines=2, lid="lash", wink=True),
}
EYES = list(FACE_EYES)
BROWS = ["soft", "thick", "angry", "raised", "thin", "worried", "bushy", "dots"]
MOUTHS = ["smile", "grin", "neutral", "smirk", "open", "cat", "frown", "tongue"]
FACES = ["scar", "blush", "freckles", "bandaid", "eyeblack", "mole", "whiskers", "star"]
BROW_Z = 0.083            # brow band centre above the eye centre (pre-warp); every eye top + lid stays under ~0.066
FRINGE_MIN_Z = 1.405      # post-warp: no hair over the brows (|x| < 0.2, front) lower than this


def _rot_tilt(x, z, tilt):
    """same rotation the eye ellipsoid gets (rotation_euler y = tilt): x' = x cos + z sin, z' = -x sin + z cos"""
    c, s = math.cos(tilt), math.sin(tilt)
    return x * c + z * s, -x * s + z * c


def _rim(ex, ez, a, b, tilt, t0, t1, n, grow=1.12, off=0.004, dz=0.0):
    """points along the eye's own outline (ellipse a x b, tilted), from angle t0 to t1 (degrees, 0 = outer side... see sx below)"""
    pts = []
    for k in range(n):
        t = math.radians(t0 + (t1 - t0) * k / (n - 1))
        x, z = _rot_tilt(a * grow * math.cos(t), b * grow * math.sin(t) + dz, tilt)
        pts.append(on_head(ex + x, ez + z, off))
    return pts


def build_eyes(M, style, head):
    C = FACE_EYES[style]; out = []
    for sx in (-1, 1):
        ex, ez = sx * EYE_X, EYE_Z
        yaw = sx * math.atan2(abs(ex), -head_y(ex, ez)) * 0.9
        if C.get("closed") or (C.get("wink") and sx < 0):
            # closed, smiling eye: an upward arc (^), thick in the middle
            pts = [on_head(ex + sx * d, ez + 0.012 + 0.024 * (1 - (d / 0.04) ** 2), 0.004) for d in (-0.04, -0.02, 0.0, 0.02, 0.04)]
            out.append(stroke("Lash", pts, 0.009, M["ink"], lambda t: 0.5 + 0.6 * math.sin(t * math.pi)))
            continue
        a, dep, b = C["sc"]; tilt = -sx * C["tilt"]
        out.append(ico_s("Eye", 1, on_head(ex, ez, -0.012), M["eye"], 3, scale=(a, dep, b), rot=(0.08, tilt, yaw)))
        # shines (upper inner) + small lower one
        if C["shines"]:
            out.append(ico_s("EyeShine", 1, on_head(ex - sx * a * 0.3, ez + b * 0.38, 0.004), M["shine"], 2,
                             scale=(min(0.011, a * 0.3), 0.006, min(0.015, b * 0.3)), rot=(0, 0, yaw)))
        if C["shines"] > 1:
            out.append(ico_s("EyeShine", 1, on_head(ex + sx * a * 0.33, ez - b * 0.45, 0.003), M["shine"], 1, scale=(0.006, 0.004, 0.006), rot=(0, 0, yaw)))
        if C.get("star"):   # four-point star sparkle + a small dot
            c = on_head(ex - sx * a * 0.22, ez + b * 0.25, 0.006)
            for r in (0.0, math.pi / 2):
                out.append(ico_s("EyeShine", 1, c, M["shine"], 2, scale=(0.0035, 0.004, 0.019), rot=(0, r, yaw)))
            out.append(ico_s("EyeShine", 1, on_head(ex + sx * a * 0.35, ez - b * 0.45, 0.004), M["shine"], 1, scale=(0.006, 0.004, 0.006), rot=(0, 0, yaw)))
        lid = C["lid"]
        # rim angles: 180 -> 0 runs over the top from one corner to the other; with sx the outer corner is the +sx side
        t_in, t_out = (180, 0) if sx > 0 else (0, 180)
        if lid == "lash":      # thin lid line on the rim + a short flick at the outer corner
            pts = _rim(ex, ez, a, b, tilt, 25 if sx < 0 else 155, 155 if sx < 0 else 25, 6)
            x1, z1 = _rot_tilt(sx * a * 1.34, b * 0.42, tilt)       # short flick straight out of the outer corner
            tip = on_head(ex + x1, ez + z1, 0.004)
            out.append(stroke("Lash", pts + [tip], 0.0075, M["ink"], lambda t: 0.5 + 0.7 * t))
        elif lid == "bold":    # plain lid line ON the eye's top edge (owner: the thick band above the eye read as eyeshadow)
            pts = _rim(ex, ez, a, b, tilt, 35 if sx < 0 else 145, 145 if sx < 0 else 35, 5, grow=0.98, off=0.006)
            out.append(stroke("Lash", pts, 0.0058, M["ink"]))
        elif lid == "heavy":   # calm: heavy skin lid over the top half + a straight lid line across it
            out.append(ico_s("Lid", 1, on_head(ex, ez + b * 0.6, -0.011), M["skin"], 2, scale=(a * 1.1, 0.02, b * 0.55), rot=(0.08, tilt, yaw)))
            pts = [on_head(ex + sx * d, ez + b * 0.12, 0.012) for d in (-a * 1.05, 0.0, a * 1.05)]
            out.append(stroke("Lash", pts, 0.008, M["ink"]))
        elif lid == "lashes":  # feminine: lid line + three curled lashes at the outer corner
            pts = _rim(ex, ez, a, b, tilt, 25 if sx < 0 else 155, 155 if sx < 0 else 25, 6)
            out.append(stroke("Lash", pts, 0.0085, M["ink"], lambda t: 0.6 + 0.6 * t))
            for k, ang in enumerate((30, 50, 72)):
                t = math.radians(ang if sx > 0 else 180 - ang)
                x0, z0 = _rot_tilt(a * 1.1 * math.cos(t), b * 1.1 * math.sin(t), tilt)
                x1, z1 = _rot_tilt(a * 1.55 * math.cos(t), b * 1.55 * math.sin(t) + 0.006, tilt)
                out.append(stroke("Lash", [on_head(ex + x0, ez + z0, 0.004), on_head(ex + x1, ez + z1, 0.004)], 0.0045, M["ink"], lambda t: 1.0 - 0.7 * t))
        if C.get("lower"):     # short lower lid at the outer corner
            pts = _rim(ex, ez, a, b, tilt, -20 if sx > 0 else 200, -60 if sx > 0 else 240, 4, grow=1.1)
            out.append(stroke("Lash", pts, 0.005, M["ink"], lambda t: 1.0 - 0.6 * t))
    return _strokes_to_mesh(out, ("Lash",))


def build_brows(M, style, head):
    out = []
    for sx in (-1, 1):
        ex, ez = sx * EYE_X, EYE_Z + BROW_Z
        P = lambda d, z: on_head(ex + sx * d, ez + z, 0.006)
        if style == "soft":
            out.append(stroke("Brow", [P(d, 0.01 * math.sin((d + 0.04) / 0.085 * math.pi)) for d in (-0.035, -0.01, 0.015, 0.042)], 0.0085, M["hair"], lambda t: 1.0 - 0.5 * t))
        elif style == "thick":
            out.append(stroke("Brow", [P(d, 0.004 * math.sin((d + 0.045) / 0.1 * math.pi)) for d in (-0.042, -0.014, 0.014, 0.044)], 0.0135, M["hair"], lambda t: 1.0 - 0.3 * t))
        elif style == "angry":    # inner ends low, a hard slant
            out.append(stroke("Brow", [P(d, -0.006 + 0.3 * (d + 0.042)) for d in (-0.042, -0.014, 0.014, 0.04)], 0.012, M["hair"], lambda t: 1.0 - 0.35 * t))
        elif style == "raised":   # high round arch
            out.append(stroke("Brow", [P(d, 0.008 + 0.016 * math.sin((d + 0.04) / 0.085 * math.pi)) for d in (-0.035, -0.01, 0.015, 0.04)], 0.0095, M["hair"], lambda t: 1.0 - 0.5 * t))
        elif style == "thin":     # a fine straight line
            out.append(stroke("Brow", [P(d, 0.002) for d in (-0.038, 0.0, 0.04)], 0.005, M["hair"]))
        elif style == "worried":  # inner ends up
            out.append(stroke("Brow", [P(d, 0.016 - 0.28 * (d + 0.04)) for d in (-0.04, -0.012, 0.016, 0.04)], 0.0095, M["hair"], lambda t: 1.0 - 0.4 * t))
        elif style == "bushy":    # chunky, short and square
            out.append(stroke("Brow", [P(d, 0.0) for d in (-0.036, 0.0, 0.034)], 0.018, M["hair"], lambda t: 1.0 - 0.15 * t))
        elif style == "dots":     # round "maro" brows
            out.append(ico_s("BrowDot", 1, on_head(ex - sx * 0.008, ez + 0.006, -0.002), M["hair"], 2, scale=(0.017, 0.008, 0.013)))
    out = [shrink_onto(o, head, 0.003) if o.type == "CURVE" else o for o in out]
    out = _strokes_to_mesh(out, ("Brow",))
    dots = [o for o in out if o.name.startswith("BrowDot")]
    if dots: out = [o for o in out if o not in dots] + [to_mesh(dots, "Brow")]
    return out


def build_mouth(M, style, head):
    out = []
    if style == "smile":
        pts = [on_head(x, -0.118 - 0.012 * (1 - (x / 0.032) ** 2), 0.004) for x in (-0.032, -0.016, 0.0, 0.016, 0.032)]
        out.append(stroke("Mouth", pts, 0.0055, M["mouth"], lambda t: 0.6 + 0.4 * math.sin(t * math.pi)))
    elif style == "neutral":
        out.append(stroke("Mouth", [on_head(x, -0.122 + 0.002 * (x / 0.022) ** 2, 0.004) for x in (-0.022, 0.0, 0.022)], 0.0055, M["mouth"]))
    elif style == "smirk":
        out.append(stroke("Mouth", [on_head(x, -0.124 + 2.4 * max(0.0, x) ** 1.6, 0.004) for x in (-0.024, -0.006, 0.012, 0.03)], 0.0055, M["mouth"], lambda t: 0.7 + 0.3 * t))
    elif style == "grin":     # open, cheering mouth with a row of teeth
        out.append(ico_s("Mouth", 1, on_head(0, -0.124, -0.004), M["mouth"], 2, scale=(0.038, 0.012, 0.026)))
        out.append(ico_s("Teeth", 1, on_head(0, -0.108, -0.001), M["teeth"], 2, scale=(0.03, 0.008, 0.008)))
    elif style == "open":     # small surprised "o"
        out.append(ico_s("Mouth", 1, on_head(0, -0.125, -0.003), M["mouth"], 2, scale=(0.014, 0.01, 0.018)))
    elif style == "cat":      # ":3"
        for sg in (-1, 1):
            out.append(stroke("Mouth", [on_head(sg * x, -0.118 - 0.012 * math.sin(x / 0.026 * math.pi), 0.004) for x in (0.0, 0.007, 0.014, 0.02, 0.026)],
                              0.005, M["mouth"]))
    elif style == "frown":    # sulky down-curve
        out.append(stroke("Mouth", [on_head(x, -0.13 + 0.009 * (1 - (x / 0.026) ** 2), 0.004) for x in (-0.026, -0.012, 0.0, 0.012, 0.026)], 0.0055, M["mouth"]))
    elif style == "tongue":   # cheeky smile with the tongue poking out
        pts = [on_head(x, -0.116 - 0.01 * (1 - (x / 0.03) ** 2), 0.004) for x in (-0.03, -0.015, 0.0, 0.015, 0.03)]
        out.append(stroke("Mouth", pts, 0.005, M["mouth"]))
        out.append(ico_s("Tongue", 1, on_head(0.008, -0.134, 0.0), M["inner"], 2, scale=(0.013, 0.008, 0.012), rot=(0.3, 0, 0)))
    out = [shrink_onto(o, head, 0.002) if o.type == "CURVE" else o for o in out]
    return _strokes_to_mesh(out, ("Mouth",))


_old_face_option = build_face_option


def build_face_option(M, kind, head):
    if kind not in ("mole", "whiskers", "star"): return _old_face_option(M, kind, head)
    o = []
    if kind == "mole":
        o.append(ico_s("Mole", 1, on_head(-0.062, -0.106, 0.001), M["ink"], 2, scale=(0.0055, 0.003, 0.0055)))
    elif kind == "whiskers":   # three thin whisker marks on each cheek
        for sx in (-1, 1):
            for k in range(3):
                z = -0.058 - k * 0.016
                o.append(shrink_onto(stroke("Whisker", [on_head(sx * 0.12, z + 0.004 * (k - 1)), on_head(sx * 0.165, z + 0.006 * (k - 1))], 0.0035, M["ink"],
                                            lambda t: 1.0 - 0.6 * t), head, 0.002))
    elif kind == "star":       # star sticker under the left eye
        # every point sits on the cheek's own surface and faces out with it (owner: the points sank into the curved cheek)
        sx0, sz0 = -0.13, -0.07; yaw = -math.atan2(abs(sx0), -head_y(sx0, sz0)) * 0.9
        for k in range(5):
            a = math.radians(90 + k * 72)
            o.append(ico_s("Star", 1, on_head(sx0 + math.cos(a) * 0.011, sz0 + math.sin(a) * 0.011, 0.005), M["gold"], 1, scale=(0.006, 0.003, 0.012),
                           rot=(0, -(a - math.pi / 2), yaw)))
        o.append(ico_s("Star", 1, on_head(sx0, sz0, 0.005), M["gold"], 2, scale=(0.01, 0.004, 0.01), rot=(0, 0, yaw)))
    o = _finish_group(o, "FaceDetails")
    for x in o: apply_mods(x)
    return o


# ---------------------------------------------------------------- fringe above the brows
def post_hair(objs):
    """squash every hair tip that hangs over the brow band up to FRINGE_MIN_Z (front of the face only; side locks untouched)"""
    top = FRINGE_MIN_Z + 0.05
    for o in objs:
        if o.type != "MESH": continue
        mw = o.matrix_world; inv = mw.inverted()
        for v in o.data.vertices:
            p = mw @ v.co
            if p.y > -0.12 or p.z >= top or p.z < 1.2: continue
            fx = 1.0 - max(0.0, min(1.0, (abs(p.x) - 0.2) / 0.07))
            if fx <= 0: continue
            k = (top - FRINGE_MIN_Z) / (top - 1.3)          # 1.3 -> FRINGE_MIN_Z, top stays put
            z2 = top - (top - p.z) * k if p.z > 1.3 else FRINGE_MIN_Z
            p.z = p.z + (z2 - p.z) * fx
            v.co = inv @ p
        o.data.update()


# ---------------------------------------------------------------- body types (morph targets)
def _tab(T, z):
    if z <= T[0][0]: return T[0][1]
    for (z0, a), (z1, b) in zip(T, T[1:]):
        if z <= z1: t = (z - z0) / (z1 - z0); return a + (b - a) * t * t * (3 - 2 * t)
    return T[-1][1]


def _bump(v, c, w): return math.exp(-((v - c) / w) ** 2)


# torso tables: (height z, scale) with smooth easing between the knots (straight lines made the belly a wedge); limbs: radial scale per bone.
# v2 (owner 2026-12-17: "no difference besides a millimeter"): far bigger shapes, plus Buff for Strong
BODY_MORPHS = {
    "Fat": dict(sx=[(0.0, 1.32), (0.42, 1.45), (0.52, 1.62), (0.6, 1.68), (0.7, 1.48), (0.8, 1.24), (0.92, 1.06), (1.0, 1.0)],
                syf=[(0.0, 1.3), (0.4, 1.6), (0.48, 2.25), (0.57, 2.55), (0.66, 2.25), (0.75, 1.7), (0.84, 1.3), (0.93, 1.06), (1.0, 1.0)],   # owner: bigger belly
                syb=[(0.0, 1.35), (0.42, 1.5), (0.55, 1.35), (0.7, 1.22), (0.85, 1.1), (1.0, 1.0)],
                limb={"Arm": 1.42, "Forearm": 1.32, "Hand": 1.15, "Leg": 1.55, "Shin": 1.3, "Neck": 1.3}, bust=0.0, arm_out=0.06),
    "Fem": dict(sx=[(0.0, 1.12), (0.4, 1.28), (0.48, 1.3), (0.56, 1.05), (0.62, 0.8), (0.68, 0.82), (0.76, 0.96), (0.86, 0.86), (0.94, 0.92), (1.0, 1.0)],
                syf=[(0.0, 1.0), (0.5, 1.0), (0.62, 0.86), (0.7, 1.0), (1.0, 1.0)],
                syb=[(0.0, 1.1), (0.42, 1.35), (0.52, 1.15), (0.64, 0.9), (0.8, 1.0), (1.0, 1.0)],
                limb={"Arm": 0.85, "Forearm": 0.85, "Hand": 0.9, "Leg": 1.12, "Shin": 0.95, "Neck": 0.85}, bust=0.06),
    "Buff": dict(sx=[(0.0, 1.05), (0.5, 1.0), (0.6, 0.97), (0.7, 1.12), (0.78, 1.3), (0.88, 1.4), (0.96, 1.15), (1.0, 1.0)],
                 syf=[(0.0, 1.05), (0.55, 1.0), (0.66, 1.05), (0.76, 1.32), (0.86, 1.18), (1.0, 1.0)],
                 syb=[(0.0, 1.1), (0.55, 1.0), (0.7, 1.15), (0.82, 1.25), (0.92, 1.1), (1.0, 1.0)],
                 limb={"Arm": 1.4, "Forearm": 1.3, "Hand": 1.15, "Leg": 1.22, "Shin": 1.18, "Neck": 1.35}, bust=0.0, arm_out=0.04),
}
TORSO_BONES = ("Hips", "Spine", "Chest")
INNER_LAYERS = ("Torso", "Shorts", "Waistband", "Joggers", "Trousers", "Pants")   # worn under a shirt: grow a little less so the shirt stays on top
INNER_K = 0.68


def _morph_point(p, bone, D, segs):
    """displaced position of rest point p for one bone's region"""
    if bone in TORSO_BONES:
        z = p.z
        sx = _tab(D["sx"], z); sy = _tab(D["syf"] if p.y < 0 else D["syb"], z)
        q = Vector((p.x * sx, p.y * sy, p.z))
        if D["bust"] and p.y < 0:
            q.y -= D["bust"] * _bump(z, 0.775, 0.065) * _bump(abs(p.x), 0.072, 0.06)
        return q
    base = bone.rstrip("LR") if bone not in ("Neck",) else bone
    k = D["limb"].get(base)
    if not k or bone not in segs: return p.copy()
    a, b = segs[bone]
    ab = b - a; t = max(0.0, min(1.0, (p - a).dot(ab) / max(1e-9, ab.length_squared)))
    c = a + ab * t
    q = c + (p - c) * k
    out = D.get("arm_out", 0.0)   # arms hang further out so a wider belly / chest doesn't grow into them
    if out and base in ("Arm", "Forearm"):   # out most at the elbow, back to 0 at the wrist (the racket hangs on the hand bone, the hand can't move)
        q.x += math.copysign(out * (0.35 + 0.65 * t if base == "Arm" else 1.0 - t), a.x)
    return q


def _hug(body, objs, near=0.018, keep=0.3, cap=0.055):
    """pull loose cloth (the lowered hood) in against the body: each vertex's distance to the body becomes near + keep * (the rest),
    at most cap, so inner / outer shells keep their order and thickness but nothing hangs off the back (owner 2026-12-17)"""
    inv = body.matrix_world.inverted(); bm = body.matrix_world
    for o in objs:
        mw = o.matrix_world; oi = mw.inverted()
        for v in o.data.vertices:
            p = mw @ v.co; ok, q, nrm, _ = body.closest_point_on_mesh(inv @ p)
            if not ok: continue
            q = bm @ q; d = (p - q).length
            if d < near: continue
            v.co = oi @ (q + (p - q).normalized() * min(cap, near + keep * (d - near)))
        o.data.update()


def _region(bone):   # torso / each limb side: what a garment vertex may borrow displacement from
    return "torso" if bone in TORSO_BONES else bone


ARM_GROUPS = ("ArmL", "ArmR", "ForearmL", "ForearmR", "HandL", "HandR")


def _torso_lock(o, segs, inner=0.05, ramp=0.06):
    """garment vertices inside the torso (inward of the shoulder joint) drop their arm weights and ride the chest instead.
    Copied body weights gave a tank top's sides / a shirt's armpits arm weight, so they tore open when the racket arm lifted (owner).
    Fades from |x| = shoulder - inner (torso only) to shoulder - inner + ramp (weights as copied); sleeves sit further out."""
    gi = {g.name: g for g in o.vertex_groups}
    if not any(n in gi for n in ARM_GROUPS): return
    chest = gi.get("Chest") or o.vertex_groups.new(name="Chest")
    shx = {n: abs(segs[n][0].x) for n in ("ArmL", "ArmR") if n in segs}
    if not shx: return
    sh = sum(shx.values()) / len(shx)
    idx = {g.index: g.name for g in o.vertex_groups}
    mw = o.matrix_world
    for v in o.data.vertices:
        p = mw @ v.co
        t = (abs(p.x) - (sh - inner)) / ramp; keep = 0.0 if t <= 0 else 1.0 if t >= 1 else t * t * (3 - 2 * t)
        if keep >= 1: continue
        moved = 0.0
        for g in v.groups:
            if idx.get(g.group) in ARM_GROUPS and g.weight > 0:
                moved += g.weight * (1 - keep); gi[idx[g.group]].add([v.index], g.weight * keep, "REPLACE")
        if moved > 0:
            cur = next((g.weight for g in v.groups if g.group == chest.index), 0.0)
            chest.add([v.index], cur + moved, "REPLACE")


def _seg_dist(p, a, b):
    ab = b - a; t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-9)))
    return (p - (a + ab * t)).length, a + ab * t


def _sleeve_split(o, body, segs, smooth_iters=4):
    """re-skin a garment so sleeves follow ONLY the arm and the torso part ONLY the torso (owner: tank / shirt sides tore and sleeves
    hung like curtains when the racket arm lifted). In the rest pose the arms hang against the torso, so the nearest body surface of a
    sleeve's inner face is the torso side (and the other way round). Labels come from mesh connectivity instead: clear sleeve points
    (outer side of the arm, below the shoulder) and clear torso points are seeds, every vertex takes the seed it reaches first along
    the surface (Dijkstra), then copies weights from body vertices of its own kind; a few smoothing passes soften the seam."""
    import heapq
    from mathutils.kdtree import KDTree
    names = {g.index: g.name for g in o.vertex_groups}
    if not any(n in ARM_GROUPS for n in names.values()): return
    mw = o.matrix_world; P = [mw @ v.co for v in o.data.vertices]; n = len(P)
    sides = {"L": (segs["ArmL"][0], segs["ForearmL"][1]), "R": (segs["ArmR"][0], segs["ForearmR"][1])}
    shz = (segs["ArmL"][0].z + segs["ArmR"][0].z) / 2; shx = (abs(segs["ArmL"][0].x) + abs(segs["ArmR"][0].x)) / 2
    label = [None] * n; dist = [1e9] * n; heap = []
    for i, p in enumerate(P):
        sd = "L" if (p.x > 0) == (segs["ArmL"][0].x > 0) else "R"; a, b = sides[sd]
        d, q = _seg_dist(p, a, b); out = (p - q); out.z = 0
        if p.z < shz - 0.04 and d < 0.11 and out.length > 1e-6 and out.normalized().x * (1 if q.x > 0 else -1) > 0.35:
            label[i] = "arm" + sd
        elif abs(p.x) < shx - 0.09 or p.z > shz + 0.02:
            label[i] = "torso"
        if label[i]: dist[i] = 0.0; heapq.heappush(heap, (0.0, i))
    adj = [[] for _ in range(n)]
    for e in o.data.edges:
        i, j = e.vertices; w = (P[i] - P[j]).length; adj[i].append((j, w)); adj[j].append((i, w))
    # per island (a "Details" mesh is many strands: zip, drawstrings, arm stripes): an island that runs onto the arm keeps its copied
    # weights (sleeve bands, jacket stripes); every other island rides the torso only (the sleeves themselves are body zones)
    isl = [-1] * n; k = 0
    for i in range(n):
        if isl[i] >= 0: continue
        st = [i]; isl[i] = k
        while st:
            a = st.pop()
            for j, _ in adj[a]:
                if isl[j] < 0: isl[j] = k; st.append(j)
        k += 1
    army = {isl[i] for i in range(n) if label[i] and label[i].startswith("arm")}
    while heap:   # inside islands that reach the arm: the part nearer (along the surface) to an arm seed is sleeve, the rest torso
        d, i = heapq.heappop(heap)
        if d > dist[i]: continue
        for j, w in adj[i]:
            if d + w < dist[j]: dist[j] = d + w; label[j] = label[i]; heapq.heappush(heap, (d + w, j))
    label = [(label[i] or "torso") if isl[i] in army else "torso" for i in range(n)]
    # torso-labelled vertices give their arm weight to the chest (legs / hips weights stay); sleeve-labelled ones copy the body's arm
    arms = {"armL": [], "armR": []}; bn = {g.index: g.name for g in body.vertex_groups if g.name in segs}; bmw = body.matrix_world
    if any(l.startswith("arm") for l in label):
        for bv in body.data.vertices:
            ws = [(bn[g.group], g.weight) for g in bv.groups if g.group in bn and g.weight > 0.001]
            if not ws: continue
            top = max(ws, key=lambda x: x[1])[0]
            if top in ("ArmL", "ForearmL", "HandL"): arms["armL"].append((bmw @ bv.co, ws))
            elif top in ("ArmR", "ForearmR", "HandR"): arms["armR"].append((bmw @ bv.co, ws))
    trees = {}
    for k_, lst in arms.items():
        if not lst: continue
        t = KDTree(len(lst))
        for j, (q, _) in enumerate(lst): t.insert(q, j)
        t.balance(); trees[k_] = t
    W = []
    for i, v in enumerate(o.data.vertices):
        ws = {names[g.group]: g.weight for g in v.groups if g.group in names and names[g.group] in segs and g.weight > 0}
        if label[i] in trees:
            acc = {}; tot = 0.0
            for _, j, d in trees[label[i]].find_n(P[i], 3):
                f = 1.0 / (d + 0.003); tot += f
                for b, w in arms[label[i]][j][1]: acc[b] = acc.get(b, 0.0) + w * f
            ws = {b: w / tot for b, w in acc.items()}
        elif label[i] == "torso":
            moved = sum(ws.pop(b) for b in ARM_GROUPS if b in ws)
            if moved: ws["Chest"] = ws.get("Chest", 0.0) + moved
        W.append(ws)
    for g in list(o.vertex_groups):
        if g.name in segs: o.vertex_groups.remove(g)
    groups = {}
    for i, ws in enumerate(W):
        tot = sum(ws.values()) or 1.0
        for b, w in ws.items():
            if w / tot < 0.002: continue
            g = groups.get(b) or groups.setdefault(b, o.vertex_groups.new(name=b))
            g.add([i], w / tot, "REPLACE")
    print("sleeve split", o.name, sum(1 for l in label if l.startswith("arm")), "sleeve /", n)


def _body_torso_lock(body, segs, keep_top=0.6):
    """body skin that is mostly torso (top weight on Hips / Spine / Chest) drops its arm weights, like the garments above it, so the
    belly / chest side under a shirt no longer follows a lifted arm out through the cloth (Chubby showed skin through shirts).
    Vertices where the arm already holds >= keep_top stay as they are (the arm itself, the armpit crease)."""
    names = {g.index: g.name for g in body.vertex_groups}
    chest = next((g for g in body.vertex_groups if g.name == "Chest"), None)
    if not chest: return
    gi = {g.name: g for g in body.vertex_groups}; n = 0
    for v in body.data.vertices:
        ws = [(names[g.group], g.weight) for g in v.groups if names.get(g.group) in segs and g.weight > 0]
        if not ws: continue
        top, tw = max(ws, key=lambda x: x[1])
        if top not in TORSO_BONES: continue
        arm = sum(w for b, w in ws if b in ARM_GROUPS)
        if arm <= 0 or arm >= keep_top: continue
        for b, w in ws:
            if b in ARM_GROUPS: gi[b].add([v.index], 0.0, "REPLACE")
        cur = next((w for b, w in ws if b == "Chest"), 0.0)
        chest.add([v.index], cur + arm, "REPLACE"); n += 1
    print("body torso lock", n)


def post_rig(scene, rig):
    """bake modifiers (shape keys need a modifier-free mesh), then add Fat / Fem shape keys to the body + every garment.
    Region weights: the body uses its own bone weights; a multi-bone garment takes the body's weights at its nearest body vertices
    (so a shirt and the band on top of it get the SAME blend and keep their layering); rigid pieces (skirts on Hips, cuffs, socks,
    wristbands, scarf) use their one bone."""
    from mathutils.kdtree import KDTree
    segs = {b.name: (rig.matrix_world @ b.head_local, rig.matrix_world @ b.tail_local) for b in rig.data.bones}
    meshes = []
    for o in list(scene.objects):
        if o.type != "MESH": continue
        nm = o.name
        if nm.startswith(("hair_", "hat_", "eyewear_", "face_", "eyes_", "brows_", "mouth_")): continue
        if nm.startswith("base__") and not nm.startswith(("base__Body", "base__Cuff", "base__Sock")): continue
        bpy.context.view_layer.objects.active = o
        for md in list(o.modifiers):
            if md.type != "ARMATURE": bpy.ops.object.modifier_apply(modifier=md.name)
        meshes.append(o)
    body = next(o for o in meshes if o.name.startswith("base__Body"))
    _hug(body, [o for o in meshes if o.name.endswith("HoodDown")])
    for o in [o for o in scene.objects if o.type == "MESH" and o.name.split("__")[-1].split(".")[0] in ("Pocket", "PocketFlap")]:   # kangaroo pocket flared off the hoodie
        pre = o.name.split("__")[0]; main = next((m for m in scene.objects if m.type == "MESH" and m.name.split("__")[0] == pre and m.name.split("__")[-1] in ("Hoodie", "Shirt", "Jacket", "Tunic", "Bodice")), None)
        if main: _hug(main, [o], near=0.008, keep=0.25, cap=0.02)
    for o in meshes:
        if o is not body and o.name.startswith("outfit_"): _sleeve_split(o, body, segs)
    _body_torso_lock(body, segs)
    bg = {g.index: g.name for g in body.vertex_groups if g.name in segs}
    bw = [[(bg[g.group], g.weight) for g in v.groups if g.group in bg and g.weight > 0.001] for v in body.data.vertices]
    kd = KDTree(len(body.data.vertices))
    for v in body.data.vertices: kd.insert(body.matrix_world @ v.co, v.index)
    kd.balance()
    # the body is reshaped by the tables; every garment vertex then MOVES by the body's displacement at its nearest body points (it is not scaled:
    # scaling pushed outer layers further out, so pockets / hems stood off the shirt like a beak on Chubby). Rigid one-bone pieces still scale.
    bmw = body.matrix_world; disp = {k: [] for k in BODY_MORPHS}
    dom = [_region(max(ws, key=lambda x: x[1])[0]) if ws else None for ws in bw]
    for v in body.data.vertices:
        p = bmw @ v.co; ws = bw[v.index]; tot = sum(w for _, w in ws)
        for key, D in BODY_MORPHS.items():
            q = Vector()
            if tot > 0:
                for bone, w in ws: q += _morph_point(p, bone, D, segs) * (w / tot)
            else: q = p.copy()
            disp[key].append(q - p)
    n = 0
    for o in meshes:
        groups = {g.index: g.name for g in o.vertex_groups if g.name in segs}
        if not groups: continue
        mw = o.matrix_world; inv = mw.inverted()
        own = [[(groups[g.group], g.weight) for g in v.groups if g.group in groups and g.weight > 0.001] for v in o.data.vertices]
        rigid = len({b for ws in own for b, _ in ws}) <= 1
        inner = o.name.split("__")[-1].split(".")[0].split("_")[0] in INNER_LAYERS
        o.shape_key_add(name="Basis", from_mix=False)
        keys = {k: o.shape_key_add(name=k, from_mix=False) for k in BODY_MORPHS}
        for v in o.data.vertices:
            p = mw @ v.co
            # nearest body points on the same part of the body (an armpit point of a shirt must not copy the arm's displacement)
            # (the torso wins when it is nearly as close: a tank top's side lies against the arm and must follow the belly, not the arm)
            near = kd.find_n(p, 40); mine = dom[near[0][1]]; tor = [x for x in near if dom[x[1]] == "torso"]
            if o is body: mine = dom[v.index]     # the body samples the same smoothed field as the clothes on it, so layers stay in order
            elif tor and tor[0][2] <= near[0][2] + 0.035: mine = "torso"
            # smooth field (Gaussian over ~12 points): stacked layers (tank skin piece / shirt, waistband / hem) sampled at slightly
            # different points must move the same, or a big belly closes the gap between them and the lower layer shows through
            same = [x for x in near if dom[x[1]] == mine][:12]; near = same or near[:12]
            d0 = near[0][2]; wts = [math.exp(-((d - d0) / 0.035) ** 2) for _, _, d in near]; wsum = sum(wts)
            for key in BODY_MORPHS:
                dq = Vector()
                for (_, idx, d), w in zip(near, wts): dq += disp[key][idx] * (w / wsum)
                if inner and mine == "torso": dq *= INNER_K
                keys[key].data[v.index].co = inv @ (p + dq)
        n += 1
    print("body morphs on", n, "meshes")
