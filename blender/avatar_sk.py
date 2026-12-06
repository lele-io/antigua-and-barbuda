# Rally Riot — hair + outfits cut from CC BY Sketchfab characters (owner: "take actual hair and clothing models from sketchfab",
# matching hair and outfit sets). Exec'd by build_models.py after avatar_toy.py.
#
# Two steps:
#  1. sk_extract_*() (run once, by hand, on a downloaded source in scene "sk_src"): split the baked-texture character by texture
#     colour into hair / garment faces, map them from the source's real proportions onto the designer-toy body (big round head,
#     short limbs), decimate, give them the game's recolor material names and save blender/sk_parts/<slot>_<id>.glb.
#  2. build_avatar_rig(): the sk ids sit in HAIR_STYLES / OUTFITS like any other option; their builder imports the saved part
#     (already in toy space, so `warp` leaves it alone) and the normal pipeline names, fits and skins it.
# Credits (How to play -> Credits, bossmodel.js CREDITS): "Cute Anime Girl 3D Model – Stylized Blue Hair" and
# "Anime Girl Casual Outfit | Stylized 3D Character" by AoG.01, CC BY 4.0.
import bpy, bmesh, colorsys, math, os
from mathutils import Vector

SK_DIR = r"C:/games/racket-game/blender/sk_parts"
SK_HAIR = ["twintails", "longsoft"]
SK_OUTFIT = ["croptank", "offtee"]
TOY_HEAD_C, TOY_HEAD_R = Vector((0, 0.005, 1.28)), 0.33


# ---------------------------------------------------------------- 1. extraction helpers (source scene)
def sk_classify(ob, rules):
    """label each face by the colour of its baked texture at the face's UV centre. rules(h, s, v) -> label"""
    import numpy as np
    nodes = [n for n in ob.data.materials[0].node_tree.nodes if n.type == "TEX_IMAGE" and n.image]
    col = [n for n in nodes if any(l.to_socket.name in ("Base Color", "Emission Color") for l in n.outputs[0].links)]
    img = (col or nodes)[0].image
    W, H = img.size; px = np.array(img.pixels[:], dtype=np.float32).reshape(H, W, 4)
    uv = ob.data.uv_layers.active.data; out = []
    for p in ob.data.polygons:
        us = [uv[i].uv for i in p.loop_indices]
        u = sum(x.x for x in us) / len(us); v = sum(x.y for x in us) / len(us)
        r, g, b = px[int((v % 1) * (H - 1)), int((u % 1) * (W - 1))][:3]
        out.append(rules(*colorsys.rgb_to_hsv(r, g, b)))
    return out


def sk_smooth_labels(ob, labels, passes=3):
    """majority filter over edge neighbours: kills speckles where the baked texture edge is fuzzy"""
    bm = bmesh.new(); bm.from_mesh(ob.data); bm.faces.ensure_lookup_table()
    nb = [[g.index for e in f.edges for g in e.link_faces if g.index != f.index] for f in bm.faces]
    bm.free()
    from collections import Counter
    for _ in range(passes):
        new = list(labels)
        for i, n in enumerate(nb):
            if len(n) < 2: continue
            l, c = Counter(labels[j] for j in n).most_common(1)[0]
            if l != labels[i] and c >= max(2, len(n) * 0.6): new[i] = l
        labels = new
    return labels


def sk_drop_islands(o, min_faces=40):
    bm = bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table()
    seen, dead = set(), []
    for f in bm.faces:
        if f.index in seen: continue
        st, isl = [f], []; seen.add(f.index)
        while st:
            a = st.pop(); isl.append(a)
            for e in a.edges:
                for g in e.link_faces:
                    if g.index not in seen: seen.add(g.index); st.append(g)
        if len(isl) < min_faces: dead += isl
    bmesh.ops.delete(bm, geom=dead, context="FACES"); bm.to_mesh(o.data); bm.free(); o.data.update()


def sk_take(ob, labels, keep, name, mats):
    """copy of `ob` (world space) with only faces whose label is in `keep`; mats = {label: material}"""
    me = ob.data.copy(); me.transform(ob.matrix_world)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
    o.data.materials.clear()
    order = list(dict.fromkeys(mats.values()))
    for m in order: o.data.materials.append(m)
    dead = []
    for f, l in zip(bm.faces, labels):
        if l in keep: f.material_index = order.index(mats[l])
        else: dead.append(f)
    bmesh.ops.delete(bm, geom=dead, context="FACES")
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0004)
    bm.to_mesh(me); bm.free()
    for uvl in list(me.uv_layers): me.uv_layers.remove(uvl)
    return o


def sk_decimate(o, ratio):
    m = o.modifiers.new("dec", "DECIMATE"); m.ratio = ratio
    bpy.context.view_layer.objects.active = o
    with bpy.context.temp_override(object=o): bpy.ops.object.modifier_apply(modifier=m.name)


def _smooth(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a))); return t * t * (3 - 2 * t)


def _pw(P, z, lo_k, hi_k):
    """piecewise-linear map through [(src, toy)], extrapolated with slopes lo_k / hi_k"""
    if z <= P[0][0]: return P[0][1] + (z - P[0][0]) * lo_k
    for (a, A), (b, B) in zip(P, P[1:]):
        if z <= b: return A + (B - A) * (z - a) / (b - a)
    return P[-1][1] + (z - P[-1][0]) * hi_k


def sk_map_hair(o, C, Z, rx=0.093, ry=0.105, rz=0.11, R=0.335, thick=1.7, hangk=1.0, chin=(1.40, 1.30)):
    """source hair -> toy head. C = source skull centre, (rx, ry, rz) its radii; Z = [(src z, toy z)] through chin, eye top and
    skull top (bangs end at the toy brows, so the face shows). Around the head every point keeps its direction from the head axis
    and its place in the skull shell (thickness × `thick`); below the chin (`chin` = blend band in source z) hair hangs at
    0.30 m + (r - 0.07) × hangk from the axis, so twin tails / long hair end near the hips instead of the floor"""
    TC = TOY_HEAD_C
    for v in o.data.vertices:
        d = v.co - C; z2 = _pw(Z, v.co.z, 1.25, 2.0)
        ex, ey = d.x / rx, d.y / ry; q = math.hypot(ex, ey)
        lat = max(-0.97, min(0.97, d.z / rz)); rs = math.sqrt(1 - lat * lat)
        lt = max(-0.97, min(0.97, (z2 - TC.z) / R)); Rt = R * math.sqrt(1 - lt * lt)
        head = Rt * min(q / rs, 1) + max(0, q / rs - 1) * rs * rx * thick
        rr = q * rx
        hang = 0.30 + (rr - 0.07) * hangk if rr > 0.07 else rr * 0.30 / 0.07
        w = _smooth(chin[0], chin[1], v.co.z)
        r2 = head * (1 - w) + hang * w
        nx, ny = (ex / q, ey / q) if q > 1e-6 else (0, 0)
        v.co = Vector((TC.x + nx * r2, TC.y + ny * r2, z2))
    o.data.update()


# per source: which object, how to read its colours, the skull and the height map
HAIR_SRC = {
    "longsoft": dict(obj="Object_8.006", C=(0, -0.01, 1.46), Z=[(1.20, 0.62), (1.33, 0.98), (1.45, 1.37), (1.56, 1.60), (1.70, 1.80)], dec=0.2,
                     rule=lambda h, s, v: "hair"),
    "twintails": dict(obj="Object_6.004", C=(0, -0.008, 1.462), Z=[(1.20, 0.62), (1.33, 0.98), (1.45, 1.37), (1.555, 1.60), (1.70, 1.80)], dec=0.17),
}


def _plain(name, color=(0.8, 0.8, 0.8)):
    """fresh untextured material (a reused one by name may carry another import's textures into the part file); the
    avatar build swaps it for the real one by base name (sk_load)"""
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"); b.inputs["Base Color"].default_value = (*color, 1)
    return m


def sk_extract_hair(k):
    """run in scene sk_src with the source imported (import_asset sketchfab)"""
    S = HAIR_SRC[k]; src = bpy.data.objects[S["obj"]]
    def rule(h, s, v):
        if 0.5 < h < 0.72 and s > 0.2: return "hair"
        if s < 0.18 and v > 0.6: return "clip"
        return "hair" if v > 0.3 else "x"
    hm = _plain("Hair", (0.3, 0.3, 0.3)); cm = _plain("HairClip", (0.97, 0.96, 0.98))
    o = sk_take(src, sk_classify(src, S.get("rule", rule)), {"hair", "clip"}, "Hair", {"hair": hm, "clip": cm})
    sk_decimate(o, S["dec"]); sk_map_hair(o, Vector(S["C"]), S["Z"]); sk_push_out(o)
    return o


def sk_push_out(o, c=TOY_HEAD_C, r=TOY_HEAD_R + 0.012, sy=1.0):
    """no hair inside the toy head sphere"""
    for v in o.data.vertices:
        d = v.co - c; d.y /= sy
        if d.length < r: d = d.normalized() * r; d.y *= sy; v.co = c + d
    o.data.update()


def sk_save(objs, slot, k):
    """export the finished pieces (named <Piece>, toy space) as blender/sk_parts/<slot>_<k>.glb (from a temp scene: selection-only
    export picks up selected objects of every scene)"""
    os.makedirs(SK_DIR, exist_ok=True)
    win = bpy.context.window; old = win.scene
    tmp = bpy.data.scenes.new("sk_save"); win.scene = tmp
    for o in objs: tmp.collection.objects.link(o)
    path = f"{SK_DIR}/{slot}_{k}.glb"
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_active_scene=True, export_yup=True, export_apply=True,
                              export_texcoords=False, export_materials="EXPORT", export_meshopt_compression_enable=False)
    win.scene = old
    for o in objs: tmp.collection.objects.unlink(o)
    bpy.data.scenes.remove(tmp)
    print("saved", path, os.path.getsize(path))


# ---------------------------------------------------------------- garments: source body -> toy body
def sk_profile(objs, zs, xlim=0.24):
    """source torso per height: (z, half width, half depth, centre y) from every vertex with |x| < xlim (arms out in T-pose)"""
    vs = []
    for o in objs: vs += [o.matrix_world @ v.co for v in o.data.vertices]
    out = []
    for z in zs:
        b = [v for v in vs if abs(v.z - z) < 0.012 and abs(v.x) < xlim]
        if not b: continue
        ys = [v.y for v in b]
        out.append((z, max(abs(v.x) for v in b), (max(ys) - min(ys)) / 2, (max(ys) + min(ys)) / 2))
    return out


def _prof_at(P, z):
    if z <= P[0][0]: return P[0][1:]
    for a, b in zip(P, P[1:]):
        if z <= b[0]:
            t = (z - a[0]) / (b[0] - a[0]); return tuple(x + (y - x) * t for x, y in zip(a[1:], b[1:]))
    return P[-1][1:]


TOY_SHOULDER = Vector((0.19, 0.004, 0.91)); TOY_ARM_DIR = Vector((0.025, 0.002, -0.15)).normalized()


def sk_map_garment(o, Z, prof, crotch, leg_src, leg_toy=0.096, legk=1.12, pad=1.03, arm=None):
    """Z = [(src z, toy z)] landmarks (knee, crotch, hips, waist, bust, armpit, shoulder, neck). Torso: per height, scale x/y by the
    toy profile (TOY_TORSO, avatar_toy) over the source profile `prof` (sk_profile). Legs (below `crotch` = (z0, z1) blend band):
    keep each point's offset from its leg axis (source x ±leg_src -> toy ±leg_toy) × legk"""
    for v in o.data.vertices:
        p = v.co; z2 = _pw(Z, p.z, 0.55, 1.0)
        rx, ry, cy = _prof_at(prof, p.z)
        at, bt = _prof(TOY_TORSO, z2)
        tx, ty = p.x * at / rx * pad, (p.y - cy) * bt / ry * pad
        s = 1 if p.x >= 0 else -1
        lx, ly = s * (leg_toy + (abs(p.x) - leg_src) * legk), (p.y - cy) * legk
        w = _smooth(crotch[1], crotch[0], p.z)          # 1 = leg
        q = Vector((tx * (1 - w) + lx * w, ty * (1 - w) + ly * w, z2))
        if arm and (p.z > arm["pit"] or abs(p.x) > arm["sx"] + 0.03):
            # sleeves: source arms stick out sideways (T-pose); toy arms hang down. Distance along the arm × k, the sleeve's
            # cross-section × kr; the source arm's "up" becomes "outward" once the arm hangs
            a = abs(p.x) - arm["sx"]; wa = _smooth(-0.015, 0.03, a)
            if wa > 0:
                d = TOY_ARM_DIR.copy(); d.x *= s
                A = Vector((s * TOY_SHOULDER.x, TOY_SHOULDER.y, TOY_SHOULDER.z)) + d * max(0.0, a) * arm["k"]                     + Vector((s * (p.z - arm["cz"]) * arm["kr"], (p.y - arm["cy"]) * arm["kr"], 0))
                q = q.lerp(A, wa)
        v.co = q
    o.data.update()


OUTFIT_SRC = {
    # Cute Anime Girl (blue twin tails): black crop tank with a paw print + dolphin shorts with white trim
    "croptank": dict(
        Z=[(0.44, 0.26), (0.72, 0.375), (0.80, 0.47), (1.02, 0.62), (1.14, 0.76), (1.18, 0.82), (1.27, 0.92), (1.31, 0.98)],
        crotch=(0.70, 0.78), leg_src=0.075, prof_extra=["Object_8.005"],
        pieces=[  # (piece name, source object, keep(label, world pos) -> bool, {label: material name})
            ("Shirt", "Object_4.004", lambda l, c: l in ("dark", "other", "white") and 0.98 < c.z < 1.285 and abs(c.x) < 0.2, {"dark": "Outfit1", "other": "Team", "white": "Outfit2"}),
            ("Shorts", "Object_10.006", lambda l, c: l in ("dark", "other", "white") and c.z > 0.715, {"dark": "Outfit1", "other": "Outfit1", "white": "Outfit2"}),
        ]),
    # Anime Girl Casual Outfit (long brown hair): white off-shoulder crop tee + black dolphin shorts with a white drawstring
    "offtee": dict(
        Z=[(0.44, 0.26), (0.72, 0.375), (0.80, 0.47), (1.02, 0.62), (1.14, 0.76), (1.18, 0.82), (1.27, 0.92), (1.31, 0.98)],
        crotch=(0.70, 0.78), leg_src=0.075, prof_extra=["Object_10.007"], xlim=0.155, dec=0.22,
        arm=dict(sx=0.15, cz=1.225, cy=0.05, k=0.62, kr=1.8, pit=1.15),
        pieces=[
            ("Shirt", "Object_4.005", lambda l, c: True, {"dark": "Outfit2", "skin": "Outfit1", "white": "Outfit1", "other": "Outfit1"}),
            ("Shorts", "Object_6.005", lambda l, c: True, {"dark": "Outfit2", "skin": "Outfit2", "white": "Outfit1", "other": "Outfit2"}),
        ]),
}


def _garment_rule(h, s, v):
    if v < 0.38 and s < 0.35: return "dark"
    if (h < 0.1 or h > 0.92) and 0.12 < s < 0.65 and v > 0.45: return "skin"
    if s < 0.15 and v > 0.7: return "white"
    return "other"


def sk_extract_outfit(k, dec=0.45):
    S = OUTFIT_SRC[k]; out = []
    srcs = {n for _, n, _, _ in S["pieces"]}
    prof = sk_profile([bpy.data.objects[n] for n in srcs | set(S.get("prof_extra", ()))], [x / 100 for x in range(40, 136, 2)], S.get("xlim", 0.24))
    for piece, n, keep, mats in S["pieces"]:
        src = bpy.data.objects[n]; labs = sk_smooth_labels(src, sk_classify(src, _garment_rule)); mw = src.matrix_world
        labs = [l if keep(l, mw @ p.center) else "x" for l, p in zip(labs, src.data.polygons)]
        M = {l: _plain(m) for l, m in mats.items()}
        o = sk_take(src, labs, set(mats), piece, M)
        sk_drop_islands(o, S.get("min_island", 40)); sk_decimate(o, S.get("dec", dec))
        sk_map_garment(o, S["Z"], prof, S["crotch"], S["leg_src"], arm=S.get("arm"))
        out.append(o)
    return out


# ---------------------------------------------------------------- 2. game build: sk parts as normal options
for _k in SK_HAIR:
    if _k not in HAIR_STYLES: HAIR_STYLES.append(_k)
for _k in SK_OUTFIT:
    if _k not in OUTFITS: OUTFITS.append(_k)


def sk_load(M, slot, k):
    """import blender/sk_parts/<slot>_<k>.glb; swap its materials for the avatar's (same names) so recolors work"""
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=f"{SK_DIR}/{slot}_{k}.glb")
    by_name = {m.name.split(".")[0]: m for m in M.values()}
    for extra in ("Undershirt", "HairClip"):
        m = bpy.data.materials.get(extra)
        if extra == "HairClip" and m is None:
            m = mat("HairClip", (0.97, 0.96, 0.98), rough=0.6)
        if m and extra not in by_name: by_name[extra] = m
    new = [o for o in bpy.context.scene.objects if o not in before]
    for o in new:
        if o.type != "MESH": continue
        o["sk"] = 1
        for i, m in enumerate(o.data.materials):
            base = m.name.split(".")[0]
            if base in by_name: o.data.materials[i] = by_name[base]
    for o in [o for o in new if o.type == "EMPTY"]:
        for c in o.children: c.parent = None
        bpy.data.objects.remove(o, do_unlink=True)
    return [o for o in new if o.name in bpy.context.scene.objects and o.type == "MESH"]


_sk_build_hair, _sk_build_outfit, _sk_warp = build_hair, build_outfit, warp


def build_hair(M, style):
    return sk_load(M, "hair", style) if style in SK_HAIR else _sk_build_hair(M, style)


def build_outfit(M, k):
    return sk_load(M, "outfit", k) if k in SK_OUTFIT else _sk_build_outfit(M, k)


def warp(ob, kind):
    if ob.get("sk"):                           # already in toy space
        bpy.context.view_layer.update()
        me = ob.data; me.transform(ob.matrix_world); ob.matrix_world = ob.matrix_world.__class__.Identity(4)
        return ob
    return _sk_warp(ob, kind)
