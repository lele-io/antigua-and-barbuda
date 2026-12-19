# Lobby island v2 (owner 2026-12-18: "make actual models, like you did with sbr"). Mood = C:/RobloxProject/docs/refs/LOBBY_26.jpg
# (warm stone plaza, shrine gate with a purple portal up the stairs, pink tree, lanterns, gold-trimmed edge wall, waterfalls,
# sea of clouds at sunset). Shared by the web lab page (public/models/island2.glb) and, later, the Roblox port.
# Run in Blender:  exec(open(r"C:/games/racket-game/blender/island2.py").read()); isl_build()
# Every global here starts with isl_ / ISL_ (blender scripts share one namespace, see CLAUDE.md).
# Colours live in vertex colours ("Col") + a few named materials, so the web toon shader and a Roblox bake both read them.
import bpy, bmesh, math, random
from mathutils import Vector, noise, Matrix

ISL_SCENE = "island2"
ISL_R = 17.0          # plaza / island top radius (m)
ISL_DEPTH = 15.0      # cliff depth before the spikes

def isl_scene():
    sc = bpy.data.scenes.get(ISL_SCENE) or bpy.data.scenes.new(ISL_SCENE)
    for o in list(sc.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for me in list(bpy.data.meshes):
        if me.users == 0: bpy.data.meshes.remove(me)
    bpy.context.window.scene = sc
    return sc

def isl_mat(name, rgb, emit=0.0, rough=0.85):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    vc = next((n for n in nt.nodes if n.type == "VERTEX_COLOR"), None) or nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Col"
    if not b.inputs["Base Color"].is_linked:
        nt.links.new(vc.outputs["Color"], b.inputs["Base Color"])
    m["isl_rgb"] = rgb
    b.inputs["Roughness"].default_value = rough
    if emit:
        b.inputs["Emission Color"].default_value = (*rgb, 1)
        b.inputs["Emission Strength"].default_value = emit
    return m

def isl_obj(name, bm, mat, sc):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me)
    sc.collection.objects.link(o)
    if mat: me.materials.append(mat)
    return o

def isl_paint(o, fn, smooth=False):
    """fn(world_co, normal) -> (r,g,b): per-corner vertex colour 'Col'. smooth = use vertex normals (no per-face facets)."""
    me = o.data
    ca = me.color_attributes.get("Col") or me.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    mw = o.matrix_world
    for poly in me.polygons:
        n = (mw.to_3x3() @ poly.normal).normalized()
        for li in poly.loop_indices:
            vv = me.vertices[me.loops[li].vertex_index]
            v = vv.co
            if smooth: n = (mw.to_3x3() @ vv.normal).normalized()
            r, g, b = fn(mw @ v, n)
            ca.data[li].color = (r, g, b, 1)

def isl_decimate(o, ratio):
    mod = o.modifiers.new("dec", "DECIMATE"); mod.ratio = ratio
    with bpy.context.temp_override(object=o, active_object=o, selected_objects=[o]):
        bpy.ops.object.modifier_apply(modifier=mod.name)

def isl_flat(o):
    for p in o.data.polygons: p.use_smooth = False

def isl_new(bm, n0):
    """verts added since len(bm.verts) was n0 (BMVert wrappers don't hash stably, so no set() of them)."""
    bm.verts.ensure_lookup_table()
    return [bm.verts[i] for i in range(n0, len(bm.verts))]

def isl_fbm(v, oct=4):
    return noise.fractal(v, 0.5, 2.0, oct)

# ------------------------------------------------------------------ island body
def isl_outline(th, seed=3):
    p = Vector((math.cos(th) * 1.3, math.sin(th) * 1.3, seed))
    return 1.0 + 0.05 * noise.noise(p) + 0.025 * noise.noise(p * 2.7)

def isl_profile(d):
    """radius factor at depth d (0 = top): layered strata that step inward, then taper hard."""
    t = d / ISL_DEPTH
    base = 1.0 - 0.55 * t ** 1.6
    band = math.floor(d / 1.7)
    step = 0.012 * band + 0.03 * (d / 1.7 - band) ** 2     # each band sits a little inside the one above, with a rounded lip
    return max(0.05, base - step)

def isl_body(sc):
    rnd = random.Random(7)
    bm = bmesh.new()
    NA, rings = 120, []
    depths = [0.0, 0.25, 0.6]
    d = 0.6
    while d < ISL_DEPTH:
        d += 0.55; depths.append(min(d, ISL_DEPTH))
    for k, d in enumerate(depths):
        ring = []
        for i in range(NA):
            th = i / NA * math.tau
            r = ISL_R * isl_outline(th) * isl_profile(d)
            if k == 0: r += 0.35                                  # grass lip overhangs the cliff
            elif k == 1: r += 0.2
            wob = isl_fbm(Vector((math.cos(th) * 3, math.sin(th) * 3, d * 0.35)))
            r *= 1 + 0.06 * wob * min(1, d / 2)
            z = -d + (0.15 * noise.noise(Vector((th * 4, d, 1))) if k > 1 else 0)
            if k == 1: z = -0.35
            ring.append(bm.verts.new((r * math.cos(th), r * math.sin(th), z)))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for i in range(NA):
            j = (i + 1) % NA
            bm.faces.new((a[i], a[j], b[j], b[i]))
    top = bm.faces.new(list(reversed(rings[0])))
    bot_c = bm.verts.new((0, 0, -ISL_DEPTH - 2.5))
    last = rings[-1]
    for i in range(NA):
        bm.faces.new((last[i], last[(i + 1) % NA], bot_c))
    bmesh.ops.triangulate(bm, faces=[top])
    o = isl_obj("IslandBody", bm, isl_mat("IslStone", (0.62, 0.58, 0.6)), sc)
    # break the clean rings into chunky rock: displace by noise along the normal, then planar-ish decimate
    me = o.data
    for v in me.vertices:
        if v.co.z < -0.5:
            n = Vector((v.co.x, v.co.y, 0)).normalized()
            k = isl_fbm(v.co * 0.22 + Vector((5, 1, 2)), 3)
            v.co += n * (0.9 * k)
    isl_decimate(o, 0.35)
    isl_flat(o)
    return o

def isl_spikes(sc):
    """hanging rock spikes under the island: tapered, kinked, faceted."""
    rnd = random.Random(11)
    bm = bmesh.new()
    spots = [(0, 0, 14)] + [(math.cos(a) * r, math.sin(a) * r, rnd.uniform(6, 12) * (1.25 - r * 0.5)) for a, r in ((rnd.uniform(0, math.tau), rnd.uniform(0.25, 1.0) ** 0.7) for _ in range(22))]
    for sx, sy, L in spots:
        x, y = sx * ISL_R * 0.62, sy * ISL_R * 0.62
        k = max(0.0, (0.9 - math.hypot(x, y) / ISL_R) / 0.12); top_z = -7.4 - 1.6 * min(k, 6) + 0.5
        w = 1.0 + L * 0.22
        segs, NA = 7, 7
        prev = None
        kx, ky = rnd.uniform(-0.12, 0.12), rnd.uniform(-0.12, 0.12)
        for s in range(segs + 1):
            t = s / segs
            r = w * (1 - t) ** 1.15 + 0.02
            cz = top_z + 1.5 - L * t
            cx, cy = x + kx * L * t * t, y + ky * L * t * t
            ring = []
            for i in range(NA):
                a = i / NA * math.tau + s * 0.4
                rr = r * (1 + 0.25 * rnd.uniform(-1, 1))
                ring.append(bm.verts.new((cx + rr * math.cos(a), cy + rr * math.sin(a), cz + rnd.uniform(-0.2, 0.2) * (1 - t))))
            if prev:
                for i in range(NA):
                    j = (i + 1) % NA
                    bm.faces.new((prev[i], prev[j], ring[j], ring[i]))
            prev = ring
        bm.faces.new(prev[::-1])
    o = isl_obj("IslandSpikes", bm, bpy.data.materials["IslStone"], sc)
    isl_flat(o)
    return o

def isl_rock_col(p, n):
    """warm grey strata, lavender in shadow underneath, moss on up-facing ledges."""
    d = -p.z
    band = math.floor(d / 1.7)
    h = (math.sin(band * 12.9898) * 43758.5453) % 1
    base = Vector((0.66, 0.6, 0.58)).lerp(Vector((0.55, 0.52, 0.56)), h)
    under = min(1, max(0, (d - 4) / 12))
    base = base.lerp(Vector((0.42, 0.38, 0.5)), under * 0.8)
    if d < 0.45:                                    # soil + grass lip
        return (0.36, 0.55, 0.24) if n.z > 0.2 or d < 0.2 else (0.38, 0.3, 0.24)
    if n.z > 0.55 and d < 9:                         # moss on ledges
        return (0.42, 0.56, 0.28)
    k = 0.9 + 0.2 * isl_fbm(p * 0.6, 2)
    return tuple(c * k for c in base)

def isl_chunk(bm, c, size, yaw, rnd, tilt=0.0, bev=0.14, jit=0.1):
    """one chiseled stone block: bevelled box, corners pushed around so no two match."""
    n0 = len(bm.verts)
    res = bmesh.ops.create_cube(bm, size=1.0)
    vs = res["verts"]
    S = Matrix.Diagonal((size[0], size[1], size[2], 1))
    R = Matrix.Rotation(yaw, 4, "Z") @ Matrix.Rotation(tilt, 4, "X")
    bmesh.ops.transform(bm, matrix=Matrix.Translation(c) @ R @ S, verts=vs)
    edges = list({e for v in vs for e in v.link_edges})
    bmesh.ops.bevel(bm, geom=vs + edges, offset=bev * min(size), segments=1, affect="EDGES", profile=0.5)
    allv = isl_new(bm, n0)
    m = min(size)
    for v in allv:
        v.co += Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))) * jit * m

def isl_cliff(sc):
    """vertical cliff wall: 3 strata of chiseled blocks around the rim, then bigger boulders curling under."""
    rnd = random.Random(21)
    bm = bmesh.new()
    layers = [  # (top z, height, depth into rock, inset)
        (-0.35, 2.1, 2.0, 0.0), (-2.4, 2.4, 2.3, 0.45), (-4.7, 2.6, 2.6, 1.2),
    ]
    for li, (zt, hgt, dep, inset) in enumerate(layers):
        th = rnd.uniform(0, 1)
        while th < math.tau:
            w = rnd.uniform(2.2, 4.4)
            R = ISL_R * isl_outline(th) - inset - rnd.uniform(0, 0.35)
            a = th + (w / 2) / R
            h = hgt * rnd.uniform(0.75, 1.15)
            c = Vector((math.cos(a) * (R - dep / 2), math.sin(a) * (R - dep / 2), zt - h / 2 + rnd.uniform(-0.12, 0.12)))
            isl_chunk(bm, c, (dep, w * 1.02, h), a + rnd.uniform(-0.06, 0.06), rnd, tilt=rnd.uniform(-0.08, 0.08), bev=0.18, jit=0.09)
            th += (w * rnd.uniform(0.92, 1.0)) / R
    # underside: boulders on a shrinking cone so the cliff curls in before the spikes
    for ring in range(6):
        z = -7.4 - ring * 1.6
        R = ISL_R * (0.9 - ring * 0.12)
        n = max(6, int(R * math.tau / 3.2))
        for i in range(n):
            a = (i + rnd.uniform(0, 0.6)) / n * math.tau
            s = rnd.uniform(2.4, 3.6) * (1 - ring * 0.08)
            c = Vector((math.cos(a) * (R - s * 0.4), math.sin(a) * (R - s * 0.4), z + rnd.uniform(-0.5, 0.5)))
            isl_chunk(bm, c, (s, s * rnd.uniform(0.9, 1.4), s * rnd.uniform(0.9, 1.3)), a + rnd.uniform(-0.3, 0.3), rnd, tilt=rnd.uniform(-0.3, 0.3), bev=0.2, jit=0.14)
    o = isl_obj("IslandCliff", bm, bpy.data.materials["IslStone"], sc)
    isl_flat(o)
    return o

def isl_core(sc):
    """hidden filler behind the blocks (no see-through gaps): smooth noisy cone."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=40, radius1=2.0, radius2=ISL_R - 0.8, depth=ISL_DEPTH + 1,
                          matrix=Matrix.Translation((0, 0, -(ISL_DEPTH + 1) / 2 - 0.3)))
    for v in bm.verts:
        if v.co.z < -1:
            k = isl_fbm(v.co * 0.25, 3)
            v.co.x *= 1 + 0.08 * k; v.co.y *= 1 + 0.08 * k
    o = isl_obj("IslandCore", bm, bpy.data.materials["IslStone"], sc)
    isl_flat(o)
    return o

def isl_top(sc):
    """grass / soil cap with a soft rounded lip that overhangs the cliff a little."""
    bm = bmesh.new()
    NA = 128
    rings = []
    for k, (rf, z) in enumerate([(0.0, 0.0), (0.97, 0.0), (1.0, -0.12), (1.012, -0.38), (0.995, -0.62)]):
        ring = []
        for i in range(NA):
            th = i / NA * math.tau
            R = ISL_R * isl_outline(th) + 0.4
            r = R * rf + (0.18 * noise.noise(Vector((th * 6, k, 2))) if k > 1 else 0)
            ring.append(bm.verts.new((r * math.cos(th), r * math.sin(th), z + (0.08 * noise.noise(Vector((th * 9, 3, k)))) if k > 1 else z)))
        rings.append(ring)
    centre = rings[0][0]
    for v in rings[0][1:]: bm.verts.remove(v)
    r1 = rings[1]
    for i in range(NA): bm.faces.new((centre, r1[i], r1[(i + 1) % NA]))
    for a, b in zip(rings[1:], rings[2:]):
        for i in range(NA):
            j = (i + 1) % NA
            bm.faces.new((a[i], b[i], b[j], a[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = isl_obj("IslandTop", bm, bpy.data.materials["IslStone"], sc)
    for p in o.data.polygons: p.use_smooth = True
    return o

def isl_rock_col2(p, n):
    d = -p.z
    if d < 0.7:
        return (0.40, 0.58, 0.26) if (n.z > 0.35 or d < 0.15) else (0.40, 0.31, 0.24)
    band = math.floor((d + 0.35) / 1.75)
    h = (math.sin(band * 12.9898 + 3.1) * 43758.5453) % 1
    base = Vector((0.70, 0.64, 0.6)).lerp(Vector((0.6, 0.56, 0.6)), h)
    under = min(1, max(0, (d - 5.5) / 9))
    base = base.lerp(Vector((0.46, 0.42, 0.56)), under)
    if n.z > 0.75 and d < 6.5:
        return (0.44, 0.58, 0.3)
    out = Vector((p.x, p.y, 0)).normalized()
    facing = max(0.0, n.dot(out)) if d < 7 else 1.0
    base = base * (0.62 + 0.38 * facing ** 0.7)
    if n.z < -0.4:
        base = base * 0.8
    k = 0.92 + 0.16 * isl_fbm(p * 0.9, 2)
    return tuple(c * k for c in base)

def isl_build_body():
    sc = isl_scene()
    isl_mat("IslStone", (0.62, 0.58, 0.6))
    parts = [isl_core(sc), isl_cliff(sc), isl_spikes(sc), isl_top(sc)]
    for o in parts:
        isl_paint(o, isl_rock_col2)
    return sc

# ------------------------------------------------------------------ plaza + edge wall
ISL_PLAZA_R = ISL_R - 0.55    # slabs stop under the wall

def isl_slab_col(p, n, seed):
    h = (math.sin(seed * 78.233) * 43758.5453) % 1
    h2 = (math.sin(seed * 12.9898) * 15731.743) % 1
    base = Vector((0.86, 0.78, 0.74)).lerp(Vector((0.78, 0.7, 0.72)), h)       # warm sand .. rose grey
    if h2 > 0.9: base = base.lerp(Vector((0.7, 0.68, 0.7)), 0.6)                # odd grey slab
    k = 0.94 + 0.1 * isl_fbm(p * 0.8, 2)
    if n.z < 0.6: k *= 0.7                                                         # slab sides dark
    return tuple(c * k for c in base)

def isl_plaza(sc):
    rnd = random.Random(31)
    bm = bmesh.new()
    lay = bm.verts.layers.int.new("seed")
    row_w, gap = 1.35, 0.06
    y = -ISL_PLAZA_R
    seed = 0
    while y < ISL_PLAZA_R:
        rw = row_w * rnd.uniform(0.8, 1.3)
        x = -ISL_PLAZA_R - rnd.uniform(0, 1.2)
        while x < ISL_PLAZA_R:
            L = rnd.uniform(1.3, 2.6)
            cx, cy = x + L / 2, y + rw / 2
            if math.hypot(cx, cy) < ISL_PLAZA_R - 0.4 and not isl_keepout(cx, cy):
                seed += 1
                n0 = len(bm.verts)
                th = 0.16
                res = bmesh.ops.create_cube(bm, size=1.0)
                vs = res["verts"]
                bmesh.ops.transform(bm, matrix=Matrix.Translation((cx, cy, 0.06 - th / 2 + rnd.uniform(-0.012, 0.012)))
                                    @ Matrix.Rotation(rnd.uniform(-0.012, 0.012), 4, "Z") @ Matrix.Diagonal((L - gap, rw - gap, th, 1)), verts=vs)
                edges = [e for e in bm.edges if e.verts[0] in vs and e.verts[1] in vs]
                bmesh.ops.bevel(bm, geom=vs + edges, offset=0.03, segments=1, affect="EDGES", profile=0.5)
                for v in isl_new(bm, n0):
                        v[lay] = seed
                        if v.co.z > 0.03: v.co.z += rnd.uniform(-0.006, 0.006)
            x += L
        y += rw
    o = isl_obj("Plaza", bm, isl_mat("IslPlaza", (0.85, 0.78, 0.74)), sc)
    me = o.data
    ca = me.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    # colour per slab: find seed of the face's first vertex
    sd = me.attributes["seed"].data
    for poly in me.polygons:
        s = sd[poly.vertices[0]].value
        n = poly.normal
        for li in poly.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co
            ca.data[li].color = (*isl_slab_col(v, n, s), 1)
    isl_flat(o)
    return o

ISL_KEEP = [(0, 11.0, 10.0, 5.3, 0.0)]   # (cx, cy, half w, half h, yaw deg) rectangles kept free of slabs: shrine platform (+ court, added in isl_build)

def isl_keepout(x, y):
    for kx, ky, kw, kh, yaw in ISL_KEEP:
        a = math.radians(-yaw); dx, dy = x - kx, y - ky
        lx, ly = dx * math.cos(a) - dy * math.sin(a), dx * math.sin(a) + dy * math.cos(a)
        if abs(lx) < kw and abs(ly) < kh: return True
    return False

def isl_wall(sc):
    """low rim wall: big blocks with a carved gold band, some broken / missing, gaps where paths leave the island."""
    rnd = random.Random(41)
    bm, gold = bmesh.new(), bmesh.new()
    R = ISL_R - 0.2
    gaps = [math.radians(a) for a in (-90, 180 + 25, -10)]       # spawn path (south), bridges west / east (later)
    th = 0.0
    while th < math.tau:
        w = rnd.uniform(1.6, 2.2)
        a = th + w / 2 / R
        th += (w + 0.06) / R
        if any(abs(math.atan2(math.sin(a - g), math.cos(a - g))) < 0.09 for g in gaps):
            continue
        roll = rnd.random()
        hgt = 0.75 if roll > 0.12 else rnd.uniform(0.35, 0.55)       # some blocks broken down
        tilt = 0 if roll > 0.12 else rnd.uniform(-0.08, 0.08)
        Ra = ISL_R * isl_outline(a) - 0.2
        c = Vector((math.cos(a) * Ra, math.sin(a) * Ra, 0.06 + hgt / 2))
        isl_chunk(bm, c, (0.95, w, hgt), a, rnd, tilt=tilt, bev=0.12, jit=0.025)
        # capstone lip
        if roll > 0.12:
            isl_chunk(bm, c + Vector((0, 0, hgt / 2 + 0.07)), (1.12, w + 0.04, 0.16), a, rnd, bev=0.2, jit=0.01)
            # gold band: a thin frame plate on the outer face
            o = Vector((math.cos(a), math.sin(a), 0))
            fc = c + o * (0.95 / 2 + 0.012) + Vector((0, 0, -0.02))
            for (dz, hh, ww) in ((0.17, 0.035, w * 0.8), (-0.17, 0.035, w * 0.8)):
                res = bmesh.ops.create_cube(gold, size=1.0)
                bmesh.ops.transform(gold, matrix=Matrix.Translation(fc + Vector((0, 0, dz))) @ Matrix.Rotation(a, 4, "Z") @ Matrix.Diagonal((0.03, ww, hh, 1)), verts=res["verts"])
            # diamond motif in the middle of the band
            res = bmesh.ops.create_cube(gold, size=1.0)
            bmesh.ops.transform(gold, matrix=Matrix.Translation(fc) @ Matrix.Rotation(a, 4, "Z") @ Matrix.Rotation(math.pi / 4, 4, "X") @ Matrix.Diagonal((0.03, 0.18, 0.18, 1)), verts=res["verts"])
            for side in (-1, 1):
                res = bmesh.ops.create_cube(gold, size=1.0)
                bmesh.ops.transform(gold, matrix=Matrix.Translation(fc + Vector((-o.y, o.x, 0)) * side * w * 0.22) @ Matrix.Rotation(a, 4, "Z") @ Matrix.Diagonal((0.03, w * 0.22, 0.03, 1)), verts=res["verts"])
    wo = isl_obj("RimWall", bm, isl_mat("IslWall", (0.78, 0.72, 0.7)), sc)
    isl_flat(wo)
    go = isl_obj("RimGold", gold, isl_mat("Gold", (0.85, 0.62, 0.25), rough=0.35), sc)
    isl_flat(go)
    return wo, go

def isl_wall_col(p, n):
    k = 0.92 + 0.14 * isl_fbm(p * 0.7, 2)
    base = Vector((0.8, 0.74, 0.7))
    if n.z > 0.7: base = Vector((0.86, 0.8, 0.75))
    elif n.z < -0.3: base = base * 0.7
    if n.z > 0.7 and isl_fbm(p * 0.5 + Vector((3, 3, 3)), 2) > 0.25: base = Vector((0.45, 0.58, 0.3))   # moss on tops
    return tuple(c * k for c in base)

def isl_build():
    del ISL_KEEP[1:]
    cx, cy, yaw, W, L = ISL_COURT
    ISL_KEEP.append((cx, cy, W / 2 + ISL_COURT_PAD[0] + 0.1, L / 2 + ISL_COURT_PAD[1] + 0.1, yaw))
    sc = isl_build_body()
    isl_plaza(sc)
    wo, go = isl_wall(sc)
    isl_paint(wo, isl_wall_col)
    isl_paint(go, lambda p, n: (0.88, 0.64, 0.26))
    sh = isl_shrine(sc)
    M = Matrix.Translation((0, ISL_SHRINE_PIVOT, 0)) @ Matrix.Scale(ISL_SHRINE_K, 4) @ Matrix.Translation((0, -ISL_SHRINE_PIVOT, 0))
    for o in sh.values(): o.data.transform(M)
    isl_paint(sh["ShrineStone"], isl_wall_col)
    for k, c in (("ShrineGold", (0.88, 0.64, 0.26)), ("LanternGlow", (1, 0.8, 0.45)), ("Banner", (0.42, 0.22, 0.52)), ("Crystal", (0.5, 0.85, 1)), ("Portal", (0.75, 0.4, 1))):
        isl_paint(sh[k], lambda p, n, c=c: c)
    isl_tree(sc, (-11.6, 5.6, 0.06), seed=5, height=2.2, name="Tree")
    isl_court(sc)
    isl_waterfalls(sc)
    isl_greenery(sc)
    isl_islets(sc)
    return sc


# ------------------------------------------------------------------ shrine (back of the plaza, +y)
ISL_SHRINE_Y = 11.6           # gate line
ISL_PLAT_H = 1.8              # platform height (9 steps of 0.2), before scaling
ISL_SHRINE_K = 1.5            # the whole shrine is built at 1/1.5 and scaled up about its back edge
ISL_SHRINE_PIVOT = ISL_SHRINE_Y + 4.25

def isl_box(bm, c, size, bev=0.06, yaw=0.0, jit=0.0, rnd=None, seg=1):
    n0 = len(bm.verts)
    res = bmesh.ops.create_cube(bm, size=1.0)
    vs = res["verts"]
    bmesh.ops.transform(bm, matrix=Matrix.Translation(c) @ Matrix.Rotation(yaw, 4, "Z") @ Matrix.Diagonal((*size, 1)), verts=vs)
    if bev:
        edges = list({e for v in vs for e in v.link_edges})
        bmesh.ops.bevel(bm, geom=vs + edges, offset=min(bev, min(size) * 0.45), segments=seg, affect="EDGES", profile=0.5)
    if jit and rnd:
        for v in isl_new(bm, n0): v.co += Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))) * jit
    return isl_new(bm, n0)

def isl_cyl(bm, c, r, h, n=12, r2=None, bev=0.0, flute=0.0):
    """cylinder (optionally tapered / fluted) standing on c."""
    n0 = len(bm.verts)
    res = bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=h,
                                matrix=Matrix.Translation(Vector(c) + Vector((0, 0, h / 2))))
    if flute:
        for v in res["verts"]:
            a = math.atan2(v.co.y - c[1], v.co.x - c[0])
            k = 1 - flute * (0.5 + 0.5 * math.cos(a * n / 2))
            v.co.x = c[0] + (v.co.x - c[0]) * k; v.co.y = c[1] + (v.co.y - c[1]) * k
    return isl_new(bm, n0)

def isl_arch_stones(bm, gold, cx, cz, y, r_in, r_out, depth, n=9):
    """semicircular arch of wedge stones (voussoirs) + a big keystone with a gold emblem."""
    for i in range(n):
        a0 = math.pi * i / n + 0.012
        a1 = math.pi * (i + 1) / n - 0.012
        key = i == n // 2
        ro = r_out + (0.35 if key else 0)
        vs = []
        for (a, rr) in ((a0, r_in), (a1, r_in), (a1, ro), (a0, ro)):
            for yy in (y - depth / 2 - (0.08 if key else 0), y + depth / 2 + (0.08 if key else 0)):
                vs.append(bm.verts.new((cx + math.cos(a) * rr, yy, cz + math.sin(a) * rr)))
        # faces: indices (front y-, back y+) per corner k: vs[2k], vs[2k+1]
        f = lambda k, b: vs[2 * k + b]
        bm.faces.new((f(0, 0), f(1, 0), f(2, 0), f(3, 0)))
        bm.faces.new((f(3, 1), f(2, 1), f(1, 1), f(0, 1)))
        for k in range(4):
            j = (k + 1) % 4
            bm.faces.new((f(k, 0), f(k, 1), f(j, 1), f(j, 0)))
    # emblem: gold diamond + rays on the keystone front
    ez = cz + (r_out + 0.15)
    for k, (w, hh, rot) in enumerate(((0.42, 0.42, math.pi / 4), (0.1, 0.8, 0), (0.8, 0.1, 0))):
        isl_box(gold, (cx, y - depth / 2 - 0.12, ez), (w, 0.06, hh), bev=0.0) if rot == 0 else None
        if rot:
            res = bmesh.ops.create_cube(gold, size=1.0)
            bmesh.ops.transform(gold, matrix=Matrix.Translation((cx, y - depth / 2 - 0.13, ez)) @ Matrix.Rotation(rot, 4, "Y") @ Matrix.Diagonal((w, 0.06, hh, 1)), verts=res["verts"])

def isl_lantern(bm, glow, gold, c):
    """pagoda lantern: plinth, post, glowing box, flared roof, finial."""
    x, y, z = c
    isl_box(bm, (x, y, z + 0.15), (0.62, 0.62, 0.3), bev=0.05)
    isl_box(bm, (x, y, z + 0.55), (0.32, 0.32, 0.55), bev=0.04)
    isl_box(bm, (x, y, z + 0.9), (0.6, 0.6, 0.12), bev=0.03)
    isl_box(glow, (x, y, z + 1.22), (0.46, 0.46, 0.52), bev=0.02)
    for sx in (-1, 1):
        for sy in (-1, 1):
            isl_box(gold, (x + sx * 0.24, y + sy * 0.24, z + 1.22), (0.06, 0.06, 0.56), bev=0.0)
    # roof: flared pyramid
    base = 1.5
    ring = []
    for i in range(8):
        a = i / 8 * math.tau + math.pi / 8
        rr = 0.5 if i % 2 == 0 else 0.42
        ring.append(bm.verts.new((x + math.cos(a) * rr * 1.1, y + math.sin(a) * rr * 1.1, z + base + (0.06 if i % 2 == 0 else 0))))
    top = bm.verts.new((x, y, z + base + 0.42))
    for i in range(8):
        bm.faces.new((ring[i], ring[(i + 1) % 8], top))
    bm.faces.new(ring[::-1])
    isl_box(gold, (x, y, z + base + 0.5), (0.1, 0.1, 0.18), bev=0.03)

def isl_banner(cloth, gold, c, w=0.95, h=3.0):
    """hanging banner with a swallowtail bottom, slight sag; rod above."""
    x, y, z = c
    bm = cloth
    cols, rows = 5, 10
    grid = []
    for r in range(rows + 1):
        t = r / rows
        row = []
        for k in range(cols + 1):
            u = k / cols - 0.5
            zz = z - t * h
            if r == rows:   # swallowtail: centre goes up
                zz += 0.45 * (1 - abs(u) * 2)
            yy = y - 0.03 * math.sin(t * 3 + u * 2)
            row.append(bm.verts.new((x + u * w, yy, zz)))
        grid.append(row)
    for r in range(rows):
        for k in range(cols):
            bm.faces.new((grid[r][k], grid[r][k + 1], grid[r + 1][k + 1], grid[r + 1][k]))
    isl_box(gold, (x, y - 0.02, z + 0.06), (w + 0.3, 0.08, 0.08), bev=0.02)
    # emblem: gold four-petal star
    ez = z - h * 0.38
    for rot in (0, math.pi / 4):
        res = bmesh.ops.create_cube(gold, size=1.0)
        bmesh.ops.transform(gold, matrix=Matrix.Translation((x, y - 0.06, ez)) @ Matrix.Rotation(rot + math.pi / 4, 4, "Y") @ Matrix.Diagonal((0.32, 0.02, 0.32, 1)), verts=res["verts"])
    isl_box(gold, (x, y - 0.05, z - h * 0.08), (w * 0.8, 0.02, 0.04), bev=0)
    isl_box(gold, (x, y - 0.05, z - h * 0.68), (w * 0.8, 0.02, 0.04), bev=0)

def isl_crystal(bm, c, r, h):
    x, y, z = c
    ring = [bm.verts.new((x + math.cos(i / 6 * math.tau) * r, y + math.sin(i / 6 * math.tau) * r * 0.8, z)) for i in range(6)]
    top = bm.verts.new((x, y, z + h * 0.62)); bot = bm.verts.new((x, y, z - h * 0.38))
    for i in range(6):
        j = (i + 1) % 6
        bm.faces.new((ring[i], ring[j], top)); bm.faces.new((ring[j], ring[i], bot))

def isl_shrine(sc):
    rnd = random.Random(51)
    st, gold, glow, cloth, crys, portal = (bmesh.new() for _ in range(6))
    Y, H = ISL_SHRINE_Y, ISL_PLAT_H
    # platform: stacked block courses so it reads as masonry, not one box
    front = Y - 2.4
    for course in range(3):
        zc = 0.06 + course * 0.6 + 0.3
        x = -6.6
        while x < 6.6:
            w = rnd.uniform(1.2, 2.0)
            w = min(w, 6.6 - x)
            if w > 0.25:
                isl_box(st, (x + w / 2, front + 3.2, zc), (w - 0.04, 6.4, 0.58), bev=0.07, jit=0.015, rnd=rnd)
            x += w
    isl_box(st, (0, front + 3.25, H + 0.06), (13.4, 6.6, 0.14), bev=0.04)          # cap course
    # stairs: 9 steps down to the plaza, worn edges
    steps, rise, run = 9, H / 9, 0.34
    for i in range(steps):
        zt = H - i * rise
        yc = front - (i + 0.5) * run
        isl_box(st, (rnd.uniform(-0.02, 0.02), yc, zt - rise / 2 + 0.06), (4.2 + rnd.uniform(-0.05, 0.05), run + 0.04, rise), bev=0.035, jit=0.01, rnd=rnd)
        # fill under step
        isl_box(st, (0, yc, (zt - rise) / 2 + 0.03), (4.1, run, max(0.05, zt - rise)), bev=0)
    # cheek walls stepping down + lanterns at their foot
    for sx in (-1, 1):
        for i in range(3):
            z0 = H + 0.4 - i * 0.62
            isl_box(st, (sx * 2.45, front - 0.5 - i * 0.95, z0 / 2 + 0.03), (0.7, 1.0, z0), bev=0.06, jit=0.012, rnd=rnd)
        isl_lantern(st, glow, gold, (sx * 2.45, front - 3.05, 0.06))
        isl_box(st, (sx * 2.45, front - 3.05, 0.03), (0.9, 0.9, 0.06), bev=0.02)
    # gate: two carved pillars + voussoir arch + portal
    gz = H + 0.13
    pin, pw, pd, ph = 1.65, 0.85, 1.0, 3.3
    for sx in (-1, 1):
        px = sx * (pin + pw / 2)
        isl_box(st, (px, Y, gz + 0.2), (pw + 0.3, pd + 0.3, 0.4), bev=0.06)              # base
        for k in range(4):                                                                  # shaft in drums
            isl_box(st, (px, Y, gz + 0.4 + k * ph / 4 + ph / 8), (pw, pd, ph / 4 - 0.03), bev=0.05, jit=0.01, rnd=rnd)
        isl_box(st, (px, Y, gz + 0.4 + ph + 0.12), (pw + 0.25, pd + 0.25, 0.24), bev=0.05)  # capital
        isl_box(gold, (px, Y - pd / 2 - 0.02, gz + 0.4 + ph / 2), (0.16, 0.04, ph * 0.8), bev=0)   # gold inlay
        isl_box(gold, (px, Y - pd / 2 - 0.02, gz + 0.4 + ph * 0.9), (0.42, 0.04, 0.06), bev=0)
        isl_box(gold, (px, Y - pd / 2 - 0.02, gz + 0.4 + ph * 0.1), (0.42, 0.04, 0.06), bev=0)
        # side crystal on a small spire
        isl_box(st, (px, Y, gz + 0.4 + ph + 0.62), (0.5, 0.5, 0.75), bev=0.05)
        isl_crystal(crys, (px, Y, gz + 0.4 + ph + 1.3), 0.17, 0.9)
    spring = gz + 0.4 + ph + 0.24
    isl_arch_stones(st, gold, 0, spring, Y, pin, pin + 0.85, pd, n=9)
    # spandrel blocks so the arch sits in a wall top
    for sx in (-1, 1):
        isl_box(st, (sx * 1.95, Y, spring + 1.15), (1.3, pd * 0.9, 1.3), bev=0.06, jit=0.01, rnd=rnd)
    # crown: stepped plinth, gold star, big crystal, halo (glow ring)
    cz = spring + pin + 1.25
    isl_box(st, (0, Y, cz), (1.3, 0.9, 0.35), bev=0.06)
    isl_box(st, (0, Y, cz + 0.3), (0.8, 0.7, 0.3), bev=0.05)
    for rot in (0, math.pi / 4):
        res = bmesh.ops.create_cube(gold, size=1.0)
        bmesh.ops.transform(gold, matrix=Matrix.Translation((0, Y - 0.38, cz + 0.85)) @ Matrix.Rotation(rot, 4, "Y") @ Matrix.Diagonal((0.7, 0.05, 0.7, 1)), verts=res["verts"])
    isl_crystal(crys, (0, Y, cz + 1.7), 0.42, 2.0)
    halo = bmesh.ops.create_cone(glow, cap_ends=False, segments=40, radius1=0.95, radius2=0.98, depth=0.04,
                                 matrix=Matrix.Translation((0, Y, cz + 1.55)) @ Matrix.Rotation(0.25, 4, "X"))
    # portal surface: arch-shaped, UV = (x,z) in metres from its centre (web shader swirls it)
    pz0, pz1 = gz + 0.4, spring
    outline = [(-pin, pz0), (pin, pz0)] + [(math.cos(a) * pin, spring + math.sin(a) * pin) for a in (i / 16 * math.pi for i in range(17))]
    vs = [portal.verts.new((x, Y + 0.05, z)) for x, z in outline[:2]]
    vs += [portal.verts.new((x, Y + 0.05, z)) for x, z in outline[2:]]
    c = portal.verts.new((0, Y + 0.05, (pz0 + spring + pin) / 2))
    ring = [vs[0], vs[1]] + vs[2:]
    for i in range(len(ring)):
        portal.faces.new((c, ring[(i + 1) % len(ring)], ring[i]))
    # flanking ruined columns (round, fluted) + banners hanging from them
    for sx, top_h in ((-1, 6.2), (1, 5.0)):
        cx = sx * 4.4
        isl_box(st, (cx, Y + 0.3, gz + 0.25), (1.3, 1.3, 0.5), bev=0.06)
        isl_cyl(st, (cx, Y + 0.3, gz + 0.5), 0.5, top_h, n=16, r2=0.46, flute=0.06)
        isl_box(st, (cx, Y + 0.3, gz + 0.5 + top_h + 0.15), (1.2, 1.2, 0.3), bev=0.06)
        isl_banner(cloth, gold, (cx - sx * 1.25, Y - 0.2, gz + 0.5 + top_h - 0.4), w=1.0, h=2.9)
        isl_box(gold, (cx - sx * 0.6, Y - 0.2, gz + 0.5 + top_h - 0.34), (1.6, 0.07, 0.07), bev=0)
    # ruined back wall pieces
    for x0, x1, hh in ((-6.4, -2.7, 3.2), (2.7, 6.4, 2.4)):
        x = x0
        for course in range(int(hh / 0.6)):
            x = x0 + (0.3 if course % 2 else 0)
            while x < x1 - 0.3:
                w = min(rnd.uniform(0.9, 1.5), x1 - x)
                if rnd.random() > 0.08 + course * 0.07:
                    isl_box(st, (x + w / 2, Y + 2.4, gz + course * 0.6 + 0.3), (w - 0.04, 0.8, 0.56), bev=0.06, jit=0.02, rnd=rnd)
                x += w
    for b in (st, gold, crys):
        bmesh.ops.recalc_face_normals(b, faces=b.faces)
    objs = {}
    for name, bm, mat in (("ShrineStone", st, isl_mat("IslWall", (0.8, 0.74, 0.7))), ("ShrineGold", gold, bpy.data.materials["Gold"]),
                          ("LanternGlow", glow, isl_mat("LanternGlow", (1.0, 0.78, 0.4), emit=4.0)),
                          ("Banner", cloth, isl_mat("Banner", (0.42, 0.22, 0.52))),
                          ("Crystal", crys, isl_mat("Crystal", (0.45, 0.8, 1.0), emit=3.0, rough=0.1)),
                          ("Portal", portal, isl_mat("Portal", (0.7, 0.35, 1.0), emit=4.0))):
        o = isl_obj(name, bm, mat, sc)
        if name != "Banner": isl_flat(o)
        objs[name] = o
    # portal UVs
    me = objs["Portal"].data
    uv = me.uv_layers.new(name="UV")
    for poly in me.polygons:
        for li in poly.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co
            uv.data[li].uv = ((v.x / pin) * 0.5 + 0.5, (v.z - (pz0 + spring) / 2) / (2 * pin) + 0.5)
    return objs


# ------------------------------------------------------------------ blossom tree
def isl_tree(sc, base, seed=5, height=1.0, name="Tree", sub=3):
    """twisted trunk (skin modifier over a branch skeleton) + clustered blossom clumps at the twigs."""
    rnd = random.Random(seed)
    me = bpy.data.meshes.new(name + "Trunk")
    verts, edges, radius, tips = [], [], [], []
    def add(p, r):
        verts.append(Vector(p)); radius.append(r); return len(verts) - 1
    def grow(i0, d, length, r, depth):
        i, p = i0, verts[i0]
        segs = 4 if depth == 0 else 3
        for k in range(segs):
            d = (d + Vector((rnd.uniform(-0.35, 0.35), rnd.uniform(-0.35, 0.35), rnd.uniform(-0.05, 0.25)))).normalized()
            p = p + d * (length / segs)
            rr = r * (1 - 0.45 * (k + 1) / segs)
            j = add(p, rr); edges.append((i, j)); i = j
        if depth >= 3:
            tips.append((p.copy(), d.copy())); return
        nb = 3 if depth < 2 else 2
        for b in range(nb):
            a = (b / nb) * math.tau + rnd.uniform(-0.5, 0.5) + depth
            nd = (d * 0.8 + Vector((math.cos(a), math.sin(a), 0.55))).normalized()
            grow(i, nd, length * rnd.uniform(0.5, 0.62), radius[i] * 0.85, depth + 1)
    b0 = add(base, 0.55 * height)
    lean = Vector((rnd.uniform(-0.3, 0.3), rnd.uniform(-0.3, 0.3), 1)).normalized()
    grow(b0, lean, 3.2 * height, 0.5 * height, 0)
    # roots
    for k in range(4):
        a = k / 4 * math.tau + rnd.uniform(-0.4, 0.4)
        j = add(Vector(base) + Vector((math.cos(a) * 1.1, math.sin(a) * 1.1, -0.15)), 0.22 * height)
        edges.append((b0, j))
    me.from_pydata([tuple(v) for v in verts], edges, [])
    o = bpy.data.objects.new(name + "Trunk", me); sc.collection.objects.link(o)
    sk = o.modifiers.new("skin", "SKIN")
    for i, sv in enumerate(me.skin_vertices[0].data):
        sv.radius = (radius[i], radius[i] * 0.9)
    me.skin_vertices[0].data[b0].use_root = True
    if sub >= 3: o.modifiers.new("sub", "SUBSURF").levels = 1
    with bpy.context.temp_override(object=o, active_object=o, selected_objects=[o]):
        for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    me.materials.append(isl_mat("Bark", (0.36, 0.24, 0.2)))
    for v in me.vertices:      # bark wobble
        v.co += Vector((isl_fbm(v.co * 2.0, 2), isl_fbm(v.co * 2.0 + Vector((9, 9, 9)), 2), 0)) * 0.06
    isl_paint(o, lambda p, n: tuple(c * (0.85 + 0.25 * max(0, n.z)) for c in (0.38, 0.25, 0.21)))
    # blossom clumps
    bm = bmesh.new()
    for p, d in tips:
        for k in range(rnd.randint(3, 4)):
            r = rnd.uniform(0.6, 0.95) * height
            c = p + Vector((rnd.uniform(-0.8, 0.8), rnd.uniform(-0.8, 0.8), rnd.uniform(-0.2, 0.5))) * height
            n0 = len(bm.verts)
            bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r, matrix=Matrix.Translation(c) @ Matrix.Diagonal((1, 1, 0.7, 1)))
            for v in isl_new(bm, n0):
                    q = v.co - c
                    v.co = c + q * (1 + 0.16 * isl_fbm(v.co * 1.1 + Vector((seed, 0, 0)), 2))
    fo = isl_obj(name + "Blossom", bm, isl_mat("Blossom", (0.98, 0.7, 0.82)), sc)
    for pl in fo.data.polygons: pl.use_smooth = True
    def bcol(p, n):
        lit = 0.5 + 0.5 * n.z
        a, b = Vector((0.86, 0.46, 0.64)), Vector((1.0, 0.82, 0.9))
        c = a.lerp(b, lit)
        k = 0.95 + 0.1 * isl_fbm(p * 2.2, 2)
        return tuple(x * k for x in c)
    isl_paint(fo, bcol, smooth=True)
    return o, fo


# ------------------------------------------------------------------ practice court (lines on the stone, real net)
ISL_COURT = (-7.9, -3.7, 115.0, 4.6, 9.4)     # centre x, y, yaw deg (local +y = long axis, points at the plaza centre), width, length
ISL_COURT_PAD = (1.3, 1.5)                     # apron around the lines (x, y)

def isl_court_m():
    cx, cy, yaw = ISL_COURT[:3]
    return Matrix.Translation((cx, cy, 0)) @ Matrix.Rotation(math.radians(yaw), 4, "Z")

def isl_court(sc):
    """practice court on its own low terrace: painted two-tone floor, white lines, curb with gold caps, net, benches, lamp posts."""
    _, _, _, W, L = ISL_COURT
    px, py = ISL_COURT_PAD
    rnd = random.Random(71)
    floor, lines, posts, gold, net, stone, wood, glow = (bmesh.new() for _ in range(8))
    hw, hl = W / 2, L / 2
    fz = 0.16                                            # terrace top
    # terrace body + floor panels (apron light, playing area darker)
    isl_box(stone, (0, 0, 0.06), (W + 2 * px + 0.5, L + 2 * py + 0.5, 0.2), bev=0.05)
    isl_box(floor, (0, 0, fz - 0.01), (W + 2 * px, L + 2 * py, 0.04), bev=0.0)
    isl_box(floor, (0, 0, fz + 0.005), (W, L, 0.02), bev=0.0)
    # curb: chunky stones all around, gold cap on each corner
    for side in range(4):
        horiz = side % 2 == 0
        length = (W + 2 * px + 0.5) if horiz else (L + 2 * py + 0.5)
        off = ((L + 2 * py + 0.5) / 2) if horiz else ((W + 2 * px + 0.5) / 2)
        sgn = 1 if side < 2 else -1
        x = -length / 2
        while x < length / 2 - 0.1:
            w = min(rnd.uniform(1.1, 1.7), length / 2 - x)
            c = (x + w / 2, sgn * off, 0.24) if horiz else (sgn * off, x + w / 2, 0.24)
            size = (w - 0.04, 0.42, 0.34) if horiz else (0.42, w - 0.04, 0.34)
            if not (horiz and sgn < 0 and abs(x + w / 2) < 1.0):          # gap in the curb on the plaza side = the way in
                isl_box(stone, c, size, bev=0.06, jit=0.01, rnd=rnd)
            x += w
    for sx in (-1, 1):
        for sy in (-1, 1):
            cx, cy = sx * ((W + 2 * px + 0.5) / 2), sy * ((L + 2 * py + 0.5) / 2)
            isl_box(stone, (cx, cy, 0.3), (0.6, 0.6, 0.5), bev=0.06)
            isl_box(gold, (cx, cy, 0.58), (0.36, 0.36, 0.08), bev=0.02)
    # lines
    z, t = fz + 0.02, 0.07
    def strip(x0, y0, x1, y1):
        isl_box(lines, ((x0 + x1) / 2, (y0 + y1) / 2, z), (max(t, abs(x1 - x0)), max(t, abs(y1 - y0)), 0.012), bev=0)
    for sx in (-1, 1):
        strip(sx * hw, -hl, sx * hw, hl); strip(sx * (hw - 0.42), -hl, sx * (hw - 0.42), hl)
    for sy in (-1, 1):
        strip(-hw, sy * hl, hw, sy * hl); strip(-hw, sy * (hl - 0.72), hw, sy * (hl - 0.72))
        strip(-hw, sy * 1.85, hw, sy * 1.85); strip(0, sy * 1.85, 0, sy * hl)
    # posts + net across x at y = 0
    H = 1.55 + fz
    for sx in (-1, 1):
        x = sx * (hw + 0.3)
        isl_box(posts, (x, 0, fz + 0.05), (0.34, 0.34, 0.1), bev=0.02)
        isl_cyl(posts, (x, 0, fz + 0.1), 0.06, H - fz - 0.1, n=10)
        for hz in (fz + 0.3, H - 0.05): isl_cyl(gold, (x, 0, hz), 0.075, 0.05, n=10)
        bmesh.ops.create_uvsphere(gold, u_segments=10, v_segments=6, radius=0.09, matrix=Matrix.Translation((x, 0, H + 0.12)))
    x0, x1, zb, zt = -hw - 0.25, hw + 0.25, H - 0.76, H - 0.02
    vs = [net.verts.new(p) for p in ((x0, 0, zb), (x1, 0, zb), (x1, 0, zt), (x0, 0, zt))]
    net.faces.new(vs)
    isl_box(lines, (0, 0, zt + 0.02), (x1 - x0, 0.03, 0.05), bev=0)
    # benches along the long sides (stone legs, wood seat) + a shuttle basket + two lamp posts at the net
    for sx in (-1, 1):
        bx = sx * ((W + 2 * px + 0.5) / 2 + 0.9)
        for by in (-2.6, 2.6):
            for k in (-0.7, 0.7): isl_box(stone, (bx, by + k, 0.25), (0.42, 0.22, 0.42), bev=0.04)
            isl_box(wood, (bx, by, 0.5), (0.55, 1.9, 0.09), bev=0.02)
        isl_lantern(stone, glow, gold, (sx * ((W + 2 * px + 0.5) / 2 + 0.4), 0, 0.06))
    isl_cyl(wood, (hw + 0.95, -hl - 0.6, fz), 0.28, 0.5, n=12, r2=0.32)
    for k in range(7):
        a = k / 7 * math.tau
        n0 = len(posts.verts)
        bmesh.ops.create_cone(posts, cap_ends=True, segments=8, radius1=0.035, radius2=0.075, depth=0.12,
                              matrix=Matrix.Translation((hw + 0.95 + math.cos(a) * 0.16, -hl - 0.6 + math.sin(a) * 0.16, fz + 0.56)))
    M = isl_court_m()
    out = {}
    for name, bm, mat, col in (("CourtFloor", floor, isl_mat("CourtFloor", (0.5, 0.42, 0.66)), None),
                               ("CourtLines", lines, isl_mat("CourtLine", (0.97, 0.96, 0.92)), (0.97, 0.96, 0.92)),
                               ("NetPosts", posts, isl_mat("NetPost", (0.4, 0.24, 0.55)), (0.42, 0.26, 0.58)),
                               ("NetGold", gold, bpy.data.materials["Gold"], (0.88, 0.64, 0.26)),
                               ("Net", net, isl_mat("Net", (0.95, 0.95, 0.95)), (0.95, 0.95, 0.95)),
                               ("CourtStone", stone, bpy.data.materials["IslWall"], None),
                               ("CourtWood", wood, isl_mat("Wood", (0.55, 0.36, 0.24)), (0.56, 0.37, 0.25)),
                               ("CourtGlow", glow, bpy.data.materials["LanternGlow"], (1, 0.8, 0.45))):
        bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        o = isl_obj(name, bm, mat, sc); out[name] = o
        if name != "Net": isl_flat(o)
        if col: isl_paint(o, lambda p, n, c=col: c)
    Mi = M.inverted()
    def fcol(p, n):
        q = Mi @ p
        inside = abs(q.x) < hw and abs(q.y) < hl
        return (0.42, 0.34, 0.6) if inside else (0.62, 0.56, 0.72)
    isl_paint(out["CourtFloor"], fcol)
    isl_paint(out["CourtStone"], isl_wall_col)
    me = out["Net"].data
    uv = me.uv_layers.new(name="UV")
    for poly in me.polygons:
        for li in poly.loop_indices:
            q = Mi @ me.vertices[me.loops[li].vertex_index].co
            uv.data[li].uv = ((q.x - x0) / 0.08, (q.z - zb) / 0.08)
    return out

# ------------------------------------------------------------------ waterfalls off the rim
ISL_FALLS = [(-122, 1.6), (-136, 2.3), (-150, 1.3)]     # (angle deg, width m)

def isl_waterfalls(sc):
    bm = bmesh.new()
    uvs = []
    for deg, w in ISL_FALLS:
        a = math.radians(deg)
        R = ISL_R * isl_outline(a) + 0.35
        o = Vector((math.cos(a), math.sin(a), 0)); t = Vector((-o.y, o.x, 0))
        rows, cols = 22, 3
        grid = []
        for r in range(rows + 1):
            f = r / rows
            drop = 24 * f ** 1.15
            out = 0.4 + 1.6 * math.sqrt(f) + 0.6 * f
            spread = 1 + 0.6 * f
            row = []
            for k in range(cols + 1):
                u = k / cols - 0.5
                p = o * (R - 0.9 + out) + t * (u * w * spread) + Vector((0, 0, 0.12 - drop))
                if r == 0: p = o * (R - 1.2) + t * (u * w) + Vector((0, 0, 0.1))
                row.append(bm.verts.new(p))
                uvs.append((k / cols, drop / 3.0))
            grid.append(row)
        for r in range(rows):
            for k in range(cols):
                bm.faces.new((grid[r][k], grid[r + 1][k], grid[r + 1][k + 1], grid[r][k + 1]))
    o = isl_obj("Waterfalls", bm, isl_mat("Water", (0.75, 0.9, 1.0), emit=0.6, rough=0.2), sc)
    me = o.data
    uv = me.uv_layers.new(name="UV")
    for poly in me.polygons:
        for li in poly.loop_indices:
            uv.data[li].uv = uvs[me.loops[li].vertex_index]
    for pl in me.polygons: pl.use_smooth = True
    def wcol(p, n):
        f = min(1, max(0, -p.z / 24))
        return tuple(Vector((0.85, 0.95, 1.0)).lerp(Vector((1.0, 0.92, 0.95)), f))   # whiter as it falls into the cloud glow
    isl_paint(o, wcol)
    return o


# ------------------------------------------------------------------ greenery: bushes, hanging ivy, flowers, petals
def isl_clump(bm, c, r, seed, squash=0.7, sub=2):
    n0 = len(bm.verts)
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r, matrix=Matrix.Translation(c) @ Matrix.Diagonal((1, 1, squash, 1)))
    for v in isl_new(bm, n0):
        q = v.co - Vector(c)
        v.co = Vector(c) + q * (1 + 0.22 * isl_fbm(v.co * (2.2 / max(r, 0.2)) + Vector((seed, 0, 0)), 2))

def isl_flower(bm, c, r, rnd):
    """5 petals around a centre, facing up-ish."""
    x, y, z = c
    ctr = bm.verts.new((x, y, z + 0.01))
    yaw = rnd.uniform(0, math.tau)
    for k in range(5):
        a = yaw + k / 5 * math.tau
        p1 = bm.verts.new((x + math.cos(a - 0.35) * r * 0.55, y + math.sin(a - 0.35) * r * 0.55, z))
        p2 = bm.verts.new((x + math.cos(a) * r, y + math.sin(a) * r, z - 0.01))
        p3 = bm.verts.new((x + math.cos(a + 0.35) * r * 0.55, y + math.sin(a + 0.35) * r * 0.55, z))
        bm.faces.new((ctr, p1, p2, p3))

def isl_leaf(bm, c, face, size, rnd):
    """one leaf card: a diamond facing `face`, tipped down a little, random spin."""
    f = Vector(face).normalized()
    side = f.cross(Vector((0, 0, 1)))
    if side.length < 1e-3: side = Vector((1, 0, 0))
    side.normalize(); up = side.cross(f).normalized()
    a = rnd.uniform(-1.2, 1.2)
    u = (side * math.cos(a) + up * math.sin(a)) * size
    v = (side * -math.sin(a) + up * math.cos(a)) * size * 0.6
    c = Vector(c) + f * rnd.uniform(0.0, 0.05)
    tip = c + u + f * size * 0.25
    vs = [bm.verts.new(c - u * 0.5), bm.verts.new(c + v), bm.verts.new(tip), bm.verts.new(c - v)]
    bm.faces.new(vs)

def isl_strand(leaf, flw, top, down, length, rnd, out=Vector((0, 0, 0))):
    """hanging ivy: leaf cards alternating down a wavy stem that hugs the surface, a flower now and then."""
    p = Vector(top)
    face = Vector(down) if Vector(down).length > 0 else Vector((0, -1, 0))
    n = max(3, int(length / 0.12))
    ph = rnd.uniform(0, 6)
    side = face.cross(Vector((0, 0, 1))).normalized()
    for i in range(n):
        p = p + Vector((0, 0, -0.12)) + side * 0.05 * math.sin(ph + i * 0.7)
        sz = (0.17 * (1 - 0.45 * i / n)) * rnd.uniform(0.8, 1.15)
        for k in (-1, 1):
            isl_leaf(leaf, p + side * k * sz * 0.5 + face * 0.04, face, sz, rnd)
        if rnd.random() < 0.12:
            isl_flower(flw, tuple(p + face * 0.12), 0.08, rnd)

def isl_greenery(sc):
    rnd = random.Random(61)
    leaf, flw, pet, bush = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    K, Y = ISL_SHRINE_K, ISL_SHRINE_Y
    front = ISL_SHRINE_PIVOT - (ISL_SHRINE_PIVOT - (Y - 2.4)) * K          # platform front after scaling
    # bushes along the platform front, both sides of the stairs, and around the tree / lanterns
    for sx in (-1, 1):
        x = sx * 3.9
        while abs(x) < 9.6:
            isl_clump(bush, (x, front - 0.5 + rnd.uniform(-0.2, 0.3), 0.35), rnd.uniform(0.55, 0.85), rnd.random() * 9)
            if rnd.random() < 0.6:
                for _ in range(3):
                    isl_flower(flw, (x + rnd.uniform(-0.5, 0.5), front - 0.9 + rnd.uniform(-0.3, 0.3), 0.75 + rnd.uniform(0, 0.2)), 0.1, rnd)
            x += sx * rnd.uniform(0.7, 1.1)
    for _ in range(9):
        a = rnd.uniform(0, math.tau); r = rnd.uniform(1.2, 2.6)
        isl_clump(bush, (-11.6 + math.cos(a) * r, 5.6 + math.sin(a) * r, 0.25), rnd.uniform(0.35, 0.6), rnd.random() * 9)
    # ivy over the rim wall + down the cliff face
    for i in range(70):
        a = rnd.uniform(0, math.tau)
        R = ISL_R * isl_outline(a) + 0.38
        o = Vector((math.cos(a), math.sin(a), 0))
        top = o * R + Vector((0, 0, 0.9 if rnd.random() < 0.55 else 0.1))
        isl_strand(leaf, flw, top, o, rnd.uniform(0.8, 3.6), rnd, out=o)
    # ivy hanging from the shrine: arch top, column tops, back wall
    piv = Vector((0, ISL_SHRINE_PIVOT, 0))
    def sh(p): return piv + (Vector(p) - piv) * K
    spring = ISL_PLAT_H + 0.13 + 0.4 + 3.3 + 0.24
    for x in (-2.1, -1.6, -0.9, 0.7, 1.4, 2.2):
        isl_strand(leaf, flw, sh((x, Y - 0.55, spring + 1.7 - abs(x) * 0.35)), Vector((0, -1, 0)), rnd.uniform(0.6, 1.8), rnd)
    for sx, hgt in ((-1, 6.2), (1, 5.0)):
        top = sh((sx * 4.4, Y + 0.3 - 0.6, ISL_PLAT_H + 0.13 + 0.5 + hgt + 0.3))
        for _ in range(3):
            isl_strand(leaf, flw, top + Vector((rnd.uniform(-0.5, 0.5), 0, 0)), Vector((0, -1, 0)), rnd.uniform(1.0, 3.2), rnd)
    # wild flowers in the slab gaps near the edges, petals under the tree
    for _ in range(160):
        a = rnd.uniform(0, math.tau); r = rnd.uniform(ISL_PLAZA_R - 2.2, ISL_PLAZA_R - 0.6)
        x, y = math.cos(a) * r, math.sin(a) * r
        if isl_keepout(x, y): continue
        isl_flower(flw, (x, y, 0.08), rnd.uniform(0.07, 0.12), rnd)
    for _ in range(260):
        a = rnd.uniform(0, math.tau); r = rnd.uniform(0, 7.5) ** 1.0
        x, y = -11.6 + math.cos(a) * r + 3, 5.6 + math.sin(a) * r - 3
        if math.hypot(x, y) > ISL_PLAZA_R - 0.8 or isl_keepout(x, y): continue
        yaw = rnd.uniform(0, math.tau)
        c = Vector((x, y, 0.085))
        d = Vector((math.cos(yaw), math.sin(yaw), 0)) * 0.07; e = Vector((-d.y, d.x, 0)) * 0.7
        vs = [pet.verts.new(c + d), pet.verts.new(c + e), pet.verts.new(c - d * 0.6), pet.verts.new(c - e)]
        pet.faces.new(vs)
    out = {}
    for name, bm, mat, col in (("Leaves", leaf, isl_mat("Leaf", (0.36, 0.55, 0.26)), None), ("Bushes", bush, isl_mat("Leaf", (0.36, 0.55, 0.26)), None),
                               ("Flowers", flw, isl_mat("Flower", (1, 1, 0.95)), None),
                               ("Petals", pet, bpy.data.materials["Blossom"], (1.0, 0.74, 0.85))):
        o = isl_obj(name, bm, mat, sc); out[name] = o
        if name == "Leaves":
            for pl in o.data.polygons: pl.use_smooth = False
        if name == "Bushes":
            for pl in o.data.polygons: pl.use_smooth = True
    def lcol(p, n):
        lit = 0.5 + 0.5 * n.z
        c = Vector((0.2, 0.36, 0.18)).lerp(Vector((0.5, 0.68, 0.3)), lit)
        return tuple(x * (0.9 + 0.2 * isl_fbm(p * 1.7, 2)) for x in c)
    isl_paint(out["Leaves"], lambda p, n: tuple(x * (0.75 + 0.5 * ((math.sin(p.x * 31.1 + p.y * 17.7 + p.z * 23.3) * 43758.5) % 1)) for x in (0.32, 0.52, 0.24)))
    isl_paint(out["Bushes"], lcol, smooth=True)
    fr = random.Random(3)
    def fcol(p, n):
        h = (math.sin(p.x * 91.7 + p.y * 37.3) * 43758.5) % 1
        return (1, 0.98, 0.92) if h < 0.6 else ((1, 0.86, 0.4) if h < 0.8 else (0.98, 0.7, 0.85))
    isl_paint(out["Flowers"], fcol)
    isl_paint(out["Petals"], lambda p, n: (1.0, 0.74, 0.85))
    return out


# ------------------------------------------------------------------ far islets + rock spires (backdrop)
ISL_ISLETS = [  # (x, y, z, R, seed, ruin)
    (55, 70, 6, 6.0, 1, "arch"), (95, 28, -4, 4.5, 2, "pillars"), (-70, 85, 10, 7.0, 3, "shrine"),
    (18, 140, 2, 5.0, 4, "arch"), (-122, 30, -8, 5.0, 5, "pillars"), (132, 118, 18, 4.0, 6, "none"),
    (-45, -112, -6, 5.5, 7, "shrine"), (-150, -60, 4, 4.0, 8, "arch"),
]
ISL_SPIRES = [(75, 165, 34), (95, 150, 22), (-150, 132, 40), (-168, 112, 26), (185, 42, 30), (-60, 190, 28)]   # x, y, height

def isl_islet_geo(st, top, R, rnd, ruin):
    """mini island at the origin: grass cap, two courses of blocks, boulders curling under, spikes, ruins."""
    NA = 40
    ring0 = [top.verts.new((math.cos(i / NA * math.tau) * R * (1 + 0.06 * math.sin(i * 1.7)), math.sin(i / NA * math.tau) * R * (1 + 0.06 * math.sin(i * 1.7)), 0)) for i in range(NA)]
    c = top.verts.new((0, 0, 0.05))
    for i in range(NA): top.faces.new((c, ring0[i], ring0[(i + 1) % NA]))
    for zt, hgt, inset in ((-0.1, 1.4, 0.0), (-1.5, 1.6, 0.4)):
        th = rnd.uniform(0, 1)
        while th < math.tau:
            w = rnd.uniform(1.5, 2.6); rr = R - inset
            a = th + w / 2 / rr
            isl_chunk(st, Vector((math.cos(a) * (rr - 0.8), math.sin(a) * (rr - 0.8), zt - hgt / 2)), (1.6, w, hgt * rnd.uniform(0.85, 1.1)), a, rnd, jit=0.06)
            th += w / rr
    for ring in range(4):
        z = -3.4 - ring * 1.3; rr = R * (0.85 - ring * 0.18)
        n = max(4, int(rr * math.tau / 2.2))
        for i in range(n):
            a = (i + rnd.uniform(0, 0.6)) / n * math.tau
            sz = rnd.uniform(1.6, 2.4) * (1 - ring * 0.12)
            isl_chunk(st, Vector((math.cos(a) * rr * 0.8, math.sin(a) * rr * 0.8, z)), (sz, sz, sz), a, rnd, tilt=rnd.uniform(-0.3, 0.3), bev=0.2, jit=0.12)
    for k in range(5):
        a = rnd.uniform(0, math.tau); r0 = rnd.uniform(0, R * 0.45); L = rnd.uniform(3, 8) * (1.2 - r0 / R)
        x, y = math.cos(a) * r0, math.sin(a) * r0
        prev = None
        for s_ in range(5):
            t = s_ / 4; w = (0.9 + L * 0.12) * (1 - t) + 0.05
            ringv = [st.verts.new((x + math.cos(i / 6 * math.tau) * w, y + math.sin(i / 6 * math.tau) * w, -7 + 0.5 - L * t)) for i in range(6)]
            if prev:
                for i in range(6): st.faces.new((prev[i], prev[(i + 1) % 6], ringv[(i + 1) % 6], ringv[i]))
            prev = ringv
    if ruin == "arch":
        for sx in (-1, 1):
            for k in range(3): isl_box(st, (sx * 1.3, 0, 0.45 + k * 0.85), (0.7, 0.7, 0.8), bev=0.05, jit=0.02, rnd=rnd)
        isl_box(st, (0, 0, 2.95), (3.4, 0.8, 0.5), bev=0.06)
        isl_box(st, (0.9, 0, 3.4), (1.2, 0.7, 0.4), bev=0.06)
    elif ruin == "pillars":
        for k in range(3):
            a = k / 3 * math.tau + 0.3
            isl_cyl(st, (math.cos(a) * R * 0.45, math.sin(a) * R * 0.45, 0), 0.38, rnd.uniform(1.2, 3.2), n=10, r2=0.34)
    elif ruin == "shrine":
        isl_box(st, (0, 0, 0.3), (3.2, 2.6, 0.6), bev=0.06)
        for sx in (-1, 1):
            for sy in (-1, 1): isl_cyl(st, (sx * 1.2, sy * 0.9, 0.6), 0.2, 1.8, n=8)
        n0 = len(st.verts)
        bmesh.ops.create_cone(st, cap_ends=True, segments=4, radius1=2.3, radius2=0.1, depth=1.2, matrix=Matrix.Translation((0, 0, 3.0)) @ Matrix.Rotation(math.pi / 4, 4, "Z"))

def isl_islets(sc):
    out = []
    for i, (x, y, z, R, seed, ruin) in enumerate(ISL_ISLETS):
        rnd = random.Random(100 + seed)
        st, top, wat = bmesh.new(), bmesh.new(), bmesh.new()
        isl_islet_geo(st, top, R, rnd, ruin)
        # waterfall off the side facing the main island
        a = math.atan2(-y, -x) + rnd.uniform(-0.6, 0.6)
        o = Vector((math.cos(a), math.sin(a), 0)); t = Vector((-o.y, o.x, 0)); w = R * 0.22
        rows = 10; grid = []
        for r_ in range(rows + 1):
            f = r_ / rows; drop = 16 * f ** 1.1; outd = 0.3 + 1.0 * math.sqrt(f)
            grid.append([wat.verts.new(o * (R - 0.5 + outd) + t * (u * w * (1 + 0.5 * f)) + Vector((0, 0, 0.05 - drop))) for u in (-0.5, 0, 0.5)])
        for r_ in range(rows):
            for k in range(2): wat.faces.new((grid[r_][k], grid[r_ + 1][k], grid[r_ + 1][k + 1], grid[r_][k + 1]))
        M = Matrix.Translation((x, y, z))
        for b in (st, top, wat): bmesh.ops.transform(b, matrix=M, verts=b.verts)
        so = isl_obj(f"Islet{i}Stone", st, bpy.data.materials["IslStone"], sc); isl_flat(so)
        to = isl_obj(f"Islet{i}Top", top, isl_mat("Grass", (0.42, 0.6, 0.3)), sc)
        wo = isl_obj(f"Islet{i}Water", wat, bpy.data.materials["Water"], sc)
        uv = wo.data.uv_layers.new(name="UV")
        for poly in wo.data.polygons:
            for li in poly.loop_indices:
                vi = wo.data.loops[li].vertex_index
                uv.data[li].uv = ((vi % 3) / 2, (z + 0.05 - wo.data.vertices[vi].co.z) / 2.0)
        isl_paint(so, lambda p, n, z0=z: isl_rock_col2(p - Vector((0, 0, z0)), n))
        isl_paint(to, lambda p, n: (0.42, 0.6, 0.3))
        isl_paint(wo, lambda p, n: (0.85, 0.95, 1))
        if ruin != "pillars":
            tr, bl = isl_tree(sc, (x + R * 0.4, y - R * 0.3, z + 0.05), seed=seed + 20, height=0.75, name=f"Islet{i}Tree", sub=1)
        out.append(so)
    # spires: tapering stacks of chiseled blocks rising from the clouds
    st = bmesh.new(); rnd = random.Random(77)
    for x, y, H in ISL_SPIRES:
        z = -45.0; w = H * 0.22
        while z < H - 40:
            h = rnd.uniform(2.5, 4.5)
            f = 1 - (z + 45) / (H + 5)
            ww = max(0.8, w * f ** 0.8)
            isl_chunk(st, Vector((x + rnd.uniform(-0.3, 0.3), y + rnd.uniform(-0.3, 0.3), z + h / 2)), (ww * rnd.uniform(0.9, 1.1), ww * rnd.uniform(0.9, 1.1), h), rnd.uniform(0, 3), rnd, tilt=rnd.uniform(-0.05, 0.05), bev=0.15, jit=0.08)
            z += h * 0.92
    so = isl_obj("Spires", st, bpy.data.materials["IslStone"], sc); isl_flat(so)
    isl_paint(so, lambda p, n: tuple(c * (0.75 + 0.25 * max(0, n.dot(Vector((0.6, 0.6, 0.3)).normalized()))) for c in (0.7, 0.62, 0.68)))
    return out

# ------------------------------------------------------------------ preview (Blender only: sun, sky colour, cameras)
ISL_CAMS = {
    "ref": ((9, -24, 6.5), (-2, 4, 0.5), 22),     # same framing as LOBBY_26
    "spawn": ((0, -14, 1.7), (0, 6, 2.0), 20),
    "top": ((0, -6, 48), (0, 0, 0), 24),
    "under": ((26, -26, -12), (0, 0, -6), 24),
}

def isl_preview(cam="ref"):
    sc = bpy.context.scene
    w = bpy.data.worlds.get("isl_w") or bpy.data.worlds.new("isl_w")
    sc.world = w; w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs[0].default_value = (0.85, 0.66, 0.72, 1); bg.inputs[1].default_value = 0.3
    L = bpy.data.lights.get("isl_sun") or bpy.data.lights.new("isl_sun", "SUN")
    L.energy, L.color, L.angle = 5.0, (1, 0.86, 0.72), 0.05
    so = bpy.data.objects.get("isl_sun") or bpy.data.objects.new("isl_sun", L)
    if so.name not in sc.collection.objects: sc.collection.objects.link(so)
    so.rotation_euler = (math.radians(62), 0, math.radians(-35))
    loc, tgt, lens = ISL_CAMS[cam]
    cd = bpy.data.cameras.get("isl_cam") or bpy.data.cameras.new("isl_cam")
    cd.lens, cd.clip_end = lens, 3000
    co = bpy.data.objects.get("isl_cam") or bpy.data.objects.new("isl_cam", cd)
    if co.name not in sc.collection.objects: sc.collection.objects.link(co)
    co.location = loc
    co.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    sc.camera = co
    sc.render.resolution_x, sc.render.resolution_y = 1280, 720
    try: sc.render.engine = "BLENDER_EEVEE"
    except TypeError: pass


ISL_GLB = r"C:/games/racket-game/public/models/island2.glb"

def isl_export(path=ISL_GLB):
    """every mesh of the island2 scene -> one meshopt GLB (object names = what the web page looks up)."""
    sc = bpy.data.scenes[ISL_SCENE]
    bpy.context.window.scene = sc
    for o in sc.objects: o.select_set(o.type == "MESH")
    names = {p.identifier for p in bpy.ops.export_scene.gltf.get_rna_type().properties}
    kw = dict(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True)
    for k, v in (("export_vertex_color", "ACTIVE"), ("export_all_vertex_colors", False), ("export_meshopt_compression_enable", True),
                 ("export_cameras", False), ("export_lights", False), ("export_extras", False)):
        if k in names: kw[k] = v
    bpy.ops.export_scene.gltf(**kw)
