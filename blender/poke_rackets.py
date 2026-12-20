# Pokémon Rally Pass rackets (owner 2026-12-20: "design the pokemon and stuff to put them into the game").
# 28 ornate rackets, one per POKE_RACKETS id (src/poke/data.js), exported together as public/models/racket_poke.glb:
# one root empty per racket, named by its id, holding a few joined meshes (one per material).
# Same mount convention as blender/rackets.py: butt at the origin, handle up +Z, string bed in the XZ plane, head centre at PKR_Z.
# Material names: "<id>.<role>"; role Accent = the glow the game pulses (assets.makeRacket finds it by the ".Accent" suffix).
# Standalone, own namespace (all globals pkr_ / PKR_):
#   ns = {}; exec(open(r"C:/games/racket-game/blender/poke_rackets.py").read(), ns); ns["pkr_build_all"](); ns["pkr_export"](r"<repo>/public/models")
#   ns["pkr_preview"](["pk_pikachu", ...]) builds just those, side by side, in scene "pkr_preview".
import bpy, bmesh, math, os
from mathutils import Vector, Matrix

PKR_Z = 0.56
PKR_SCN = "pkr_preview"
PKR_GAP = 0.55

# ------------------------------------------------------------------ scene / materials
def pkr_scene():
    s = bpy.data.scenes.get(PKR_SCN) or bpy.data.scenes.new(PKR_SCN)
    bpy.context.window.scene = s
    return s

def pkr_hex(h):
    h = h.lstrip("#"); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]

PKR_MATS = {}
def pkr_mat(rid, role, hexc, emit=0.0, metal=0.0, rough=0.45):
    name = f"{rid}.{role}"
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    c = pkr_hex(hexc)
    b.inputs["Base Color"].default_value = (*c, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    if emit:
        b.inputs["Emission Color"].default_value = (*c, 1)
        b.inputs["Emission Strength"].default_value = emit
    else:
        b.inputs["Emission Strength"].default_value = 0.0
    m.diffuse_color = (*c, 1)
    return m

class PkrKit:
    """everything one racket is built from: collects objects, offsets by x (preview row)"""
    def __init__(self, rid, pal, ox=0.0):
        self.rid, self.pal, self.ox, self.obs = rid, pal, ox, []
        self.M = {}
        for role, spec in pal.items():
            if isinstance(spec, str): spec = (spec,)
            hexc = spec[0]; kw = spec[1] if len(spec) > 1 else {}
            self.M[role] = pkr_mat(rid, role, hexc, **kw)

    def m(self, role): return self.M.get(role) or self.M["Frame"]

    def obj(self, name, bm, role, sub=0, smooth=True, bevel=0.0):
        me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
        ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
        me.materials.append(self.m(role))
        if smooth: me.shade_smooth()
        if bevel:
            b = ob.modifiers.new("bev", "BEVEL"); b.width = bevel; b.segments = 2; b.limit_method = "ANGLE"
        if sub:
            s = ob.modifiers.new("sub", "SUBSURF"); s.levels = sub; s.render_levels = sub
        ob.location.x += self.ox
        self.obs.append(ob)
        return ob

    # ---------------- primitives (coordinates are racket space: x right, z up, y thickness; head centre at z = PKR_Z)
    def loft(self, name, rings, role, segs=14, shape=None, cap0=True, cap1=True, sub=0):
        """rings: [(z, rx, ry)] around the Z axis; shape(a) -> radius factor"""
        bm = bmesh.new(); vs = []
        for z, rx, ry in rings:
            ring = []
            for i in range(segs):
                a = i / segs * math.tau; k = shape(a) if shape else 1.0
                ring.append(bm.verts.new((math.cos(a) * rx * k, math.sin(a) * ry * k, z)))
            vs.append(ring)
        for a, b in zip(vs, vs[1:]):
            for j in range(segs): bm.faces.new((a[j], a[(j + 1) % segs], b[(j + 1) % segs], b[j]))
        if cap0: bm.faces.new(list(reversed(vs[0])))
        if cap1: bm.faces.new(vs[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return self.obj(name, bm, role, sub=sub)

    def sweep(self, name, f, role, w=0.011, d=0.015, n=96, closed=True, t0=0.0, t1=1.0, width=None, off=0.0, yoff=0.0, sub=0, cz=PKR_Z):
        sec = [(1, 0.6), (0.6, 1), (-0.6, 1), (-1, 0.6), (-1, -0.6), (-0.6, -1), (0.6, -1), (1, -0.6)]
        bm = bmesh.new(); rings = []
        cnt = n if closed else n + 1
        for i in range(cnt):
            t = t0 + (t1 - t0) * i / n
            x, z = f(t); x2, z2 = f(t + 1e-3)
            tan = Vector((x2 - x, z2 - z)).normalized(); nrm = Vector((tan.y, -tan.x))
            k = width(i / n) if width else 1.0
            base = Vector((x, z)) + nrm * off
            ring = []
            for cx, cy in sec:
                p = base + nrm * (cx * w * k)
                ring.append(bm.verts.new((p.x, yoff + cy * d * max(0.35, k), cz + p.y)))
            rings.append(ring)
        segs = len(sec)
        for i in range(len(rings) - (0 if closed else 1)):
            a, b = rings[i], rings[(i + 1) % len(rings)]
            for j in range(segs): bm.faces.new((a[j], a[(j + 1) % segs], b[(j + 1) % segs], b[j]))
        if not closed:
            bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return self.obj(name, bm, role, sub=sub)

    def plate(self, name, pts, role, th=0.008, y=0.0, rot=0.0, sub=0, bevel=0.0018, tilt=0.0):
        """flat extruded polygon: pts [(x, z)] in racket space (z absolute); rot = turn about the local vertical (0 = in the string plane)"""
        bm = bmesh.new()
        cx = sum(p[0] for p in pts) / len(pts)
        top = [bm.verts.new((x, y + th / 2, z)) for x, z in pts]
        bot = [bm.verts.new((x, y - th / 2, z)) for x, z in pts]
        bm.faces.new(top); bm.faces.new(list(reversed(bot)))
        n = len(pts)
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((top[i], bot[i], bot[j], top[j]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if rot or tilt:
            piv = Vector((cx, y, sum(p[1] for p in pts) / len(pts)))
            R = Matrix.Rotation(rot, 4, "Z") @ Matrix.Rotation(tilt, 4, "X")
            bmesh.ops.rotate(bm, verts=bm.verts, cent=piv, matrix=R)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
        return self.obj(name, bm, role, sub=sub, smooth=False, bevel=bevel)

    def tube(self, name, pts, role, r=0.006, radii=None, res=1, caps=True, ures=4):
        cu = bpy.data.curves.new(name, "CURVE"); cu.dimensions = "3D"
        sp = cu.splines.new("NURBS" if len(pts) > 3 else "POLY"); sp.points.add(len(pts) - 1)
        for i, (p, q) in enumerate(zip(sp.points, pts)):
            p.co = (q[0], q[1], q[2], 1); p.radius = radii[i] if radii else 1.0
        if sp.type == "NURBS": sp.use_endpoint_u = True; sp.order_u = 3
        cu.bevel_depth = r; cu.bevel_resolution = res; cu.use_fill_caps = caps; cu.resolution_u = ures
        ob = bpy.data.objects.new(name, cu); bpy.context.scene.collection.objects.link(ob)
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); bpy.data.objects.remove(ob); bpy.data.curves.remove(cu)
        bm = bmesh.new(); bm.from_mesh(me); bpy.data.meshes.remove(me)
        return self.obj(name, bm, role)

    def sphere(self, name, c, r, role, scale=(1, 1, 1), seg=12, ring=7):
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=ring, radius=1)
        for v in bm.verts: v.co = Vector((v.co.x * r * scale[0] + c[0], v.co.y * r * scale[1] + c[1], v.co.z * r * scale[2] + c[2]))
        return self.obj(name, bm, role)

    def gem(self, name, c, r, role, setting="Trim", depth=0.6, facing=1):
        """cut gem (faceted, flat shaded) in a gold bezel, set on the string-plane face (facing = +1 front / -1 back / 0 both)"""
        out = []
        for sg in ((1, -1) if facing == 0 else (facing,)):
            bm = bmesh.new()
            bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1)
            for v in bm.verts: v.co = Vector((v.co.x * r + c[0], c[1] + sg * (0.004 + v.co.y * r * depth), v.co.z * r + c[2]))
            out.append(self.obj(name, bm, role, smooth=False))
            out.append(self.ring(name + "Bezel", (c[0], c[1] + sg * 0.002, c[2]), r * 1.12, r * 0.18, setting, axis="Y", n=16, m=4))
        return out

    def ring(self, name, c, R, r, role, axis="Y", n=24, m=6, scale=(1, 1)):
        bm = bmesh.new(); rings = []
        for i in range(n):
            a = i / n * math.tau; ring = []
            for j in range(m):
                b = j / m * math.tau; rr = R + math.cos(b) * r
                p = Vector((math.cos(a) * rr * scale[0], math.sin(b) * r, math.sin(a) * rr * scale[1]))
                if axis == "Z": p = Vector((p.x, p.z, p.y))
                elif axis == "X": p = Vector((p.y, p.x, p.z))
                ring.append(bm.verts.new(p + Vector(c)))
            rings.append(ring)
        for i in range(n):
            a, b = rings[i], rings[(i + 1) % n]
            for j in range(m): bm.faces.new((a[j], a[(j + 1) % m], b[(j + 1) % m], b[j]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return self.obj(name, bm, role)

    def cone(self, name, base, tip, r, role, segs=10, r2=0.0):
        bm = bmesh.new()
        d = (Vector(tip) - Vector(base)); L = d.length; q = d.normalized().to_track_quat("Z", "Y")
        bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r, radius2=r2, depth=L)
        for v in bm.verts: v.co = q @ (v.co + Vector((0, 0, L / 2))) + Vector(base)
        return self.obj(name, bm, role)

    # ---------------- ornaments
    def curl(self, name, c, s, role, flip=1, turns=1.4, r=0.0026, ang=0.0, y=0.017):
        """filigree scroll on the frame face (both faces)"""
        for sg in (1, -1):
            pts = []
            for i in range(22):
                t = i / 21; a = ang + flip * t * turns * math.tau; rr = s * (1 - 0.8 * t)
                pts.append((c[0] + math.cos(a) * rr * flip, sg * y, c[1] + math.sin(a) * rr))
            self.tube(name, pts, role, r=r, res=0)

    def leaf(self, c, ln, wd, ang, n=14, bend=0.0):
        """leaf / petal / flame outline points around a spine at angle ang (radians, 0 = +x)"""
        pts = []
        dx, dz = math.cos(ang), math.sin(ang); nx, nz = -dz, dx
        for i in range(n + 1):
            t = i / n; w = math.sin(math.pi * t) ** 0.8 * wd; b = bend * math.sin(math.pi * t) * ln
            pts.append((c[0] + dx * t * ln + nx * (w + b), c[1] + dz * t * ln + nz * (w + b)))
        for i in range(n - 1, 0, -1):
            t = i / n; w = math.sin(math.pi * t) ** 0.8 * wd; b = bend * math.sin(math.pi * t) * ln
            pts.append((c[0] + dx * t * ln - nx * (w - b), c[1] + dz * t * ln - nz * (w - b)))
        return pts

def pkr_superellipse(rx, rz, n, top_wide=0.0, pinch=0.0):
    def f(t):
        a = t * math.tau; c, s = math.cos(a), math.sin(a)
        x = math.copysign(abs(c) ** (2 / n), c) * rx; z = math.copysign(abs(s) ** (2 / n), s) * rz
        x *= 1 + top_wide * (z / rz) - pinch * max(0, -z / rz) ** 2
        return x, z
    return f

def pkr_inside(f, x, z, n=160):
    pts = [f(i / n) for i in range(n)]; c = False
    for i in range(n):
        (x1, z1), (x2, z2) = pts[i], pts[i - 1]
        if (z1 > z) != (z2 > z) and x < (x2 - x1) * (z - z1) / (z2 - z1 + 1e-12) + x1: c = not c
    return c

def pkr_box(bm, size, loc):
    r = bmesh.ops.create_cube(bm, size=1)
    for v in r["verts"]: v.co = Vector((v.co.x * size[0] + loc[0], v.co.y * size[1] + loc[1], v.co.z * size[2] + loc[2]))

# ------------------------------------------------------------------ the shared racket body
def pkr_body(K, f, hb, grip_k=1.0, shaft_rings=0):
    """grip + overwrap + ornate butt + throat + shaft + T-joint + frame + double glow grooves + strings + filigree"""
    oct_ = lambda a: 1 + 0.06 * math.cos(a * 8)
    K.loft("Grip", [(0.02, 0.0175, 0.0175), (0.235, 0.0172, 0.0172)], "Grip", shape=oct_, sub=0)
    tape = [(math.cos(k / 10 * math.tau) * 0.0192, math.sin(k / 10 * math.tau) * 0.0192, 0.03 + k * 0.0026) for k in range(76)]
    K.tube("GripTape", tape, "Tape", r=0.0032, res=0, ures=2)
    K.loft("ButtCap", [(-0.012, 0.012, 0.012), (0.0, 0.021, 0.021), (0.012, 0.026, 0.026), (0.024, 0.022, 0.022), (0.03, 0.0185, 0.0185)], "Trim")
    K.ring("ButtRing", (0, 0, 0.012), 0.0255, 0.0028, "Accent", axis="Z")
    K.loft("Throat", [(0.232, 0.0195, 0.0195), (0.25, 0.017, 0.017), (0.275, 0.0085, 0.0085)], "Trim")
    K.ring("ThroatRing", (0, 0, 0.236), 0.0205, 0.0026, "Accent", axis="Z")
    top = PKR_Z + hb
    K.loft("Shaft", [(0.27, 0.0078, 0.0078), (top - 0.03, 0.0068, 0.0068)], "Frame", segs=10, sub=0)
    for i in range(max(1, shaft_rings)):
        z = 0.31 + i * (top - 0.36) / max(1, shaft_rings)
        K.ring("ShaftRing", (0, 0, z), 0.0092, 0.0022, "Trim", axis="Z", n=16, m=6)
    K.loft("TJoint", [(top - 0.035, 0.008, 0.008), (top - 0.005, 0.024, 0.012), (top + 0.014, 0.034, 0.014)], "Frame", segs=12)
    K.sweep("FrameHead", f, "Frame", w=0.012, d=0.016, n=128)
    K.sweep("FrameTrim", f, "Trim", w=0.0042, d=0.0175, off=0.0105, sub=0, n=80)
    for sg in (-1, 1): K.sweep("Groove", f, "Accent", w=0.0032, d=0.0022, yoff=sg * 0.0165, sub=0, n=72)
    # strings
    g = lambda t: tuple(v * 0.9 for v in f(t))
    xs = [g(i / 200)[0] for i in range(200)]; zs = [g(i / 200)[1] for i in range(200)]
    xmin, xmax, zmin, zmax = min(xs), max(xs), min(zs), max(zs)
    bm = bmesh.new()
    for i in range(12):
        x = xmin + (i + 1) * (xmax - xmin) / 13
        zin = [z for z in [zmin + k * (zmax - zmin) / 120 for k in range(121)] if pkr_inside(g, x, z)]
        if zin: pkr_box(bm, (0.0026, 0.0026, max(zin) - min(zin)), (x, 0, PKR_Z + (max(zin) + min(zin)) / 2))
    for i in range(14):
        z = zmin + (i + 1) * (zmax - zmin) / 15
        xin = [x for x in [xmin + k * (xmax - xmin) / 120 for k in range(121)] if pkr_inside(g, x, z)]
        if xin: pkr_box(bm, ((max(xin) - min(xin)), 0.0026, 0.0026), ((max(xin) + min(xin)) / 2, 0, PKR_Z + z))
    K.obj("Strings", bm, "Strings", smooth=False)
    # filigree scrolls on the lower shoulders + throat gem (every racket)
    for sg in (-1, 1):
        x, z = f(0.75 + sg * 0.09)
        K.curl("Filigree", (x * 0.82, PKR_Z + z * 0.82), 0.022, "Trim", flip=sg, ang=math.pi / 2)
    K.gem("ThroatGem", (0, 0, top + 0.002), 0.0085, "Gem", facing=0)
    K.gem("ButtGem", (0, 0, 0.012), 0.006, "Gem", facing=0)
    return top

def pkr_at(f, t, k=1.0): x, z = f(t); return (x * k, PKR_Z + z * k)

# ------------------------------------------------------------------ the 28 designs
def zig(pts_xz): return pts_xz

def d_pikachu(K):
    f = pkr_superellipse(0.12, 0.148, 2.3); top = pkr_body(K, f, -0.148, shaft_rings=2)
    for sg in (-1, 1):   # long pointed ears, black tips
        base = pkr_at(f, 0.25 - sg * 0.07)
        a = math.pi / 2 - sg * 0.42
        ear = K.leaf((base[0] - math.cos(a) * 0.01, base[1] - 0.01), 0.17, 0.034, a, bend=0.0)
        K.plate("Ear", ear, "Frame", th=0.012)
        tip = K.leaf((base[0] + math.cos(a) * 0.105, base[1] + math.sin(a) * 0.105), 0.068, 0.02, a)
        K.plate("EarTip", tip, "Dark", th=0.014)
        K.gem("Cheek", (sg * 0.122, 0, PKR_Z - 0.035), 0.022, "Cheek", facing=0)
    # lightning-bolt tail off the right shoulder
    bolt = [(0.10, PKR_Z - 0.13), (0.17, PKR_Z - 0.06), (0.15, PKR_Z - 0.045), (0.25, PKR_Z + 0.03), (0.215, PKR_Z + 0.045), (0.30, PKR_Z + 0.16),
            (0.195, PKR_Z + 0.075), (0.225, PKR_Z + 0.06), (0.14, PKR_Z - 0.02), (0.165, PKR_Z - 0.03), (0.085, PKR_Z - 0.11)]
    K.plate("Tail", bolt, "Frame", th=0.012)
    K.plate("TailBase", [(0.085, PKR_Z - 0.11), (0.10, PKR_Z - 0.13), (0.125, PKR_Z - 0.098), (0.108, PKR_Z - 0.085)], "Brown", th=0.014)
    for z in (0.33, 0.37):   # brown back stripes on the shaft
        K.ring("Stripe", (0, 0, z), 0.0085, 0.0025, "Brown", axis="Z", n=16, m=6)
    for sg in (-1, 1):   # small bolt sparks on the frame face
        K.plate("Spark", [(sg * 0.03, PKR_Z + 0.16), (sg * 0.055, PKR_Z + 0.2), (sg * 0.045, PKR_Z + 0.2), (sg * 0.07, PKR_Z + 0.235),
                          (sg * 0.04, PKR_Z + 0.195), (sg * 0.05, PKR_Z + 0.195)], "Accent", th=0.004)

def d_mewtwo(K):
    f = pkr_superellipse(0.118, 0.15, 2.1, top_wide=0.12); top = pkr_body(K, f, -0.15, shaft_rings=3)
    for sg in (-1, 1):   # skull horns
        b = pkr_at(f, 0.25 - sg * 0.11)
        K.cone("Horn", (b[0], 0, b[1]), (b[0] + sg * 0.045, 0, b[1] + 0.06), 0.016, "Frame", segs=12)
    # the neck tube: from the back of the head to the shaft
    K.tube("NeckTube", [(0.06, -0.02, PKR_Z + 0.12), (0.17, -0.05, PKR_Z + 0.05), (0.15, -0.04, PKR_Z - 0.12), (0.02, -0.012, top - 0.01)], "Purple", r=0.0075)
    # purple tail coiling around the shaft
    pts = [(math.cos(t * 0.9) * 0.022, math.sin(t * 0.9) * 0.022, 0.28 + t * 0.02) for t in range(0, 12)]
    K.tube("Tail", pts, "Purple", r=0.0065, radii=[1.4 - i * 0.07 for i in range(12)])
    K.sphere("TailBulb", pts[0], 0.012, "Purple")
    # floating Shadow Ball above the head + orbit ring
    K.sphere("PsyOrb", (0, 0, PKR_Z + 0.215), 0.034, "Accent")
    K.ring("PsyRing", (0, 0, PKR_Z + 0.215), 0.052, 0.003, "Trim", axis="X", scale=(1, 0.45))
    K.ring("PsyRing2", (0, 0, PKR_Z + 0.215), 0.047, 0.0025, "Accent", axis="Y", scale=(1, 0.5))
    for sg in (-1, 1):   # 3-finger claws gripping the frame sides
        for i in range(3):
            K.sphere("Claw", (sg * 0.128, 0, PKR_Z - 0.03 + i * 0.03), 0.011, "Frame", scale=(1, 1, 1.4))

def d_shinycharizard(K):
    f = pkr_superellipse(0.12, 0.15, 2.3); top = pkr_body(K, f, -0.15, shaft_rings=2)
    for sg in (-1, 1):   # bat wings: black arms, red membranes between ribs
        o = (sg * 0.12, PKR_Z + 0.06)
        tips = [(sg * 0.33, PKR_Z + 0.26), (sg * 0.36, PKR_Z + 0.12), (sg * 0.31, PKR_Z + 0.0), (sg * 0.22, PKR_Z - 0.09)]
        mem = [o, tips[0]]
        for a, b in zip(tips, tips[1:]):   # scalloped edge: pull the middle between two rib tips in toward the shoulder
            m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
            mem += [(m[0] + (o[0] - m[0]) * 0.28, m[1] + (o[1] - m[1]) * 0.28), b]
        mem += [(sg * 0.125, PKR_Z - 0.04)]
        K.plate("Membrane", mem, "Wing", th=0.005, y=-0.004)
        K.tube("WingArm", [(o[0], 0, o[1]), (sg * 0.22, 0, PKR_Z + 0.2), (tips[0][0], 0, tips[0][1])], "Frame", r=0.007)
        for t in tips[1:]:
            K.tube("WingRib", [(sg * 0.24, 0, PKR_Z + 0.21), ((sg * 0.24 + t[0]) / 2, 0.003, (PKR_Z + 0.21 + t[1]) / 2 + 0.01), (t[0], 0, t[1])], "Frame", r=0.0038)
        K.cone("Claw", (tips[0][0], 0, tips[0][1]), (tips[0][0] + sg * 0.02, 0, tips[0][1] + 0.03), 0.006, "Horn")
        b = pkr_at(f, 0.25 - sg * 0.06)
        K.cone("Horn", (b[0], 0, b[1]), (b[0] + sg * 0.03, 0, b[1] + 0.065), 0.011, "Frame")
    # blue tail flame crowning the head
    for i, (ln, wd, a) in enumerate(((0.12, 0.04, math.pi / 2), (0.08, 0.026, math.pi / 2 + 0.5), (0.08, 0.026, math.pi / 2 - 0.5))):
        K.plate("Flame", K.leaf((0, PKR_Z + 0.14), ln, wd, a, bend=0.12 * (1 if i % 2 else -1)), "Accent", th=0.01)
    K.plate("FlameCore", K.leaf((0, PKR_Z + 0.145), 0.07, 0.018, math.pi / 2), "Flame2", th=0.014)

def d_totodile(K):
    f = pkr_superellipse(0.12, 0.15, 2.2); top = pkr_body(K, f, -0.15, shaft_rings=2)
    for i in range(5):   # red back crest along the top
        t = 0.25 + (i - 2) * 0.055; b = pkr_at(f, t)
        a = math.atan2(b[1] - PKR_Z, b[0])
        K.plate("Crest", K.leaf(b, 0.07 - abs(i - 2) * 0.012, 0.018, a, bend=-0.1), "Red", th=0.01)
    for i in range(9):   # jaw teeth round the bottom inside of the frame
        t = 0.63 + i * 0.03; x, z = pkr_at(f, t, 0.86)
        K.cone("Tooth", (x, 0, z), (x * 0.9, 0, PKR_Z + (z - PKR_Z) * 0.78), 0.008, "Tooth", segs=6)
    K.plate("Chevron", [(-0.04, top - 0.04), (0, top - 0.06), (0.04, top - 0.04), (0.04, top - 0.025), (0, top - 0.045), (-0.04, top - 0.025)], "Yellow", th=0.022)
    for sg in (-1, 1):
        K.sphere("Eye", (sg * 0.06, 0.012, PKR_Z + 0.1), 0.012, "Red")

def d_lugia(K):
    f = pkr_superellipse(0.118, 0.152, 2.0); top = pkr_body(K, f, -0.152, shaft_rings=3)
    for sg in (-1, 1):   # hand-like wings: five long feathers
        for i in range(5):
            a = math.pi / 2 - sg * (0.25 + i * 0.3)
            K.plate("Feather", K.leaf((sg * 0.11, PKR_Z + 0.03 - i * 0.02), 0.2 - i * 0.025, 0.022, a), "Frame" if i % 2 == 0 else "Wing", th=0.007)
            K.plate("FeatherTip", K.leaf((sg * 0.11 + math.cos(a) * (0.13 - i * 0.02), PKR_Z + 0.03 - i * 0.02 + math.sin(a) * (0.13 - i * 0.02)), 0.07 - i * 0.008, 0.014, a), "Blue", th=0.009)
    for i in range(4):   # blue back spines
        t = 0.25 + (i - 1.5) * 0.045; b = pkr_at(f, t)
        K.plate("Spine", K.leaf(b, 0.06, 0.012, math.atan2(b[1] - PKR_Z, b[0])), "Blue", th=0.009)
    K.gem("Belly", (0, 0, PKR_Z - 0.1), 0.014, "Blue", facing=0)
    for sg in (-1, 1): K.curl("Wave", (sg * 0.06, PKR_Z + 0.1), 0.02, "Accent", flip=sg, r=0.0022)

def d_shinygyarados(K):
    f = pkr_superellipse(0.12, 0.155, 2.0, top_wide=0.08); top = pkr_body(K, f, -0.155, shaft_rings=0)
    # three-prong yellow crest
    for a in (math.pi / 2, math.pi / 2 + 0.55, math.pi / 2 - 0.55):
        K.plate("Crest", K.leaf((0, PKR_Z + 0.14), 0.1 if a == math.pi / 2 else 0.075, 0.022, a), "Yellow", th=0.01)
    for sg in (-1, 1):   # long white whiskers
        K.tube("Whisker", [(sg * 0.1, 0, PKR_Z + 0.06), (sg * 0.2, 0.01, PKR_Z + 0.09), (sg * 0.26, 0.0, PKR_Z + 0.02), (sg * 0.24, -0.01, PKR_Z - 0.06)], "White", r=0.0045,
               radii=[1.2, 1.0, 0.7, 0.3])
        for i in range(3):   # side fins
            b = pkr_at(f, (0.5 if sg < 0 else 0.0) + (-0.05 + i * 0.05) * sg)
            K.plate("Fin", K.leaf(b, 0.06, 0.02, (math.pi if sg < 0 else 0) + (i - 1) * 0.3 * sg), "White", th=0.006)
        K.cone("Fang", (sg * 0.05, 0, PKR_Z - 0.09), (sg * 0.04, 0, PKR_Z - 0.04), 0.009, "White", segs=6)
    # serpent coil round the shaft: red body + cream belly band
    pts = [(math.cos(t * 0.8) * 0.024, math.sin(t * 0.8) * 0.024, 0.28 + t * 0.018) for t in range(16)]
    K.tube("Coil", pts, "Frame", r=0.007)
    K.tube("CoilBelly", [(x * 1.06, y * 1.06, z + 0.004) for x, y, z in pts], "White", r=0.0035)

def d_mudkip(K):
    f = pkr_superellipse(0.122, 0.146, 2.4); top = pkr_body(K, f, -0.146, shaft_rings=2)
    fan = [(0, PKR_Z + 0.13)] + [(math.cos(a) * 0.12, PKR_Z + 0.13 + math.sin(a) * 0.12) for a in [math.pi * (0.5 + 0.38 * (i / 10 - 0.5) * 2) for i in range(11)]]
    K.plate("HeadFin", fan, "Fin", th=0.008)
    for i in range(5): K.tube("FinRay", [(0, 0, PKR_Z + 0.135), (math.cos(math.pi * (0.25 + i * 0.125)) * 0.11, 0, PKR_Z + 0.13 + math.sin(math.pi * (0.25 + i * 0.125)) * 0.11)], "Dark", r=0.0022)
    for sg in (-1, 1):   # orange cheek gills
        for a in (-0.5, 0, 0.5):
            K.plate("Gill", K.leaf((sg * 0.125, PKR_Z - 0.02), 0.06, 0.012, (math.pi if sg < 0 else 0) + a), "Orange", th=0.01)
    K.plate("TailFin", [(0, 0.0), (-0.07, -0.05), (-0.03, -0.012), (0, -0.03), (0.03, -0.012), (0.07, -0.05)], "Dark", th=0.008, rot=0)

def d_rayquaza(K):
    f = pkr_superellipse(0.118, 0.16, 2.0); top = pkr_body(K, f, -0.16, shaft_rings=0)
    # serpent coiling around the head frame and down the shaft, yellow bands
    pts = []
    for i in range(46):
        t = i / 45
        if t < 0.7:
            u = 0.25 + t / 0.7 * 1.1; x, z = f(u % 1); s = 1.13 + 0.05 * math.sin(t * 22)
            pts.append((x * s, math.sin(t * 30) * 0.02, PKR_Z + z * s))
        else:
            u = (t - 0.7) / 0.3; pts.append((math.cos(u * 9) * 0.024, math.sin(u * 9) * 0.024, top - 0.02 - u * 0.24))
    K.tube("Serpent", pts, "Frame", r=0.012, radii=[1.3 - 0.9 * i / 45 for i in range(46)])
    for i in range(3, 44, 4): K.ring("Band", pts[i], 0.012 * (1.35 - 0.9 * i / 45), 0.003, "Yellow", axis="Z", n=14, m=6)
    hx, hz = pts[0][0], pts[0][2]
    K.sphere("Head", (hx, 0, hz + 0.02), 0.026, "Frame", scale=(1, 0.7, 1.3))
    for sg in (-1, 1):
        K.plate("HeadFin", K.leaf((hx + sg * 0.015, hz + 0.03), 0.09, 0.014, math.pi / 2 - sg * 0.5), "Frame", th=0.006)
        K.plate("FinTip", K.leaf((hx + sg * 0.05, hz + 0.09), 0.03, 0.008, math.pi / 2 - sg * 0.5), "Red", th=0.007)
        K.sphere("Eye", (hx + sg * 0.012, 0.016, hz + 0.024), 0.0055, "Yellow")
    for sg in (-1, 1):   # wing fins on the sides
        b = pkr_at(f, 0.0 if sg > 0 else 0.5, 1.13)
        K.plate("Wing", K.leaf(b, 0.11, 0.02, (0 if sg > 0 else math.pi) + 0.4 * sg), "Frame", th=0.006)
        K.plate("WingTip", K.leaf((b[0] + sg * 0.07, b[1] + 0.03), 0.04, 0.012, (0 if sg > 0 else math.pi) + 0.4 * sg), "Red", th=0.007)

def d_shinymetagross(K):
    f = pkr_superellipse(0.13, 0.145, 3.0); top = pkr_body(K, f, -0.145, shaft_rings=2)
    for sg in (1, -1):   # the gold X across the strings (both faces)
        for a in (0.72, -0.72):
            L = 0.16
            K.plate("X", [(math.cos(a) * L + w * math.sin(a), PKR_Z + math.sin(a) * L - w * math.cos(a)) for w in (0.01,)] +
                    [(math.cos(a) * L - 0.01 * math.sin(a), PKR_Z + math.sin(a) * L + 0.01 * math.cos(a)),
                     (-math.cos(a) * L - 0.01 * math.sin(a), PKR_Z - math.sin(a) * L + 0.01 * math.cos(a)),
                     (-math.cos(a) * L + 0.01 * math.sin(a), PKR_Z - math.sin(a) * L - 0.01 * math.cos(a))], "Gold", th=0.004, y=sg * 0.006)
    K.gem("Core", (0, 0, PKR_Z), 0.02, "Gem", facing=0)
    for sg in (-1, 1):   # four arms with three-claw feet
        for zz in (0.08, -0.08):
            b = (sg * 0.135, PKR_Z + zz)
            e = (sg * 0.22, PKR_Z + zz * 1.7)
            K.tube("Arm", [(b[0], 0, b[1]), ((b[0] + e[0]) / 2, 0, (b[1] + e[1]) / 2 + 0.02), (e[0], 0, e[1])], "Frame", r=0.011)
            K.sphere("Joint", (b[0], 0, b[1]), 0.014, "Gold")
            for a in (-0.6, 0, 0.6):
                K.cone("Claw", (e[0], 0, e[1]), (e[0] + sg * 0.03 * math.cos(a), 0, e[1] + 0.03 * math.sin(a) - 0.01), 0.007, "Gold", segs=6)
        K.sphere("Eye", (sg * 0.03, 0.018, PKR_Z + 0.1), 0.009, "Eye")

def d_piplup(K):
    f = pkr_superellipse(0.12, 0.148, 2.3); top = pkr_body(K, f, -0.148, shaft_rings=2)
    for a in (math.pi / 2, math.pi / 2 + 0.6, math.pi / 2 - 0.6):   # yellow beak-crown
        K.plate("Crown", K.leaf((0, PKR_Z + 0.142), 0.07 if a == math.pi / 2 else 0.055, 0.016, a), "Yellow", th=0.012)
    K.ring("Cape", (0, 0, PKR_Z + 0.138), 0.03, 0.004, "Dark", axis="Y")
    for sg in (-1, 1):
        K.plate("Flipper", K.leaf((sg * 0.12, PKR_Z - 0.03), 0.1, 0.026, (0 if sg > 0 else math.pi) - sg * 0.6), "Dark", th=0.009)
        K.sphere("Cheek", (sg * 0.07, 0.016, PKR_Z + 0.05), 0.011, "White")
    for i in range(6):   # icy bubbles rising along the shaft
        K.sphere("Bubble", (0.03 * math.sin(i * 2), 0.02, 0.3 + i * 0.03), 0.006 + 0.002 * (i % 2), "Accent")

def d_dialga(K):
    f = pkr_superellipse(0.12, 0.155, 2.6); top = pkr_body(K, f, -0.155, shaft_rings=3)
    # time-clock ring with 12 marks behind the head
    K.ring("Clock", (0, -0.006, PKR_Z), 0.19, 0.005, "Trim", axis="Y")
    for i in range(12):
        a = i / 12 * math.tau
        K.plate("Mark", [(math.cos(a) * 0.18 + math.cos(a + 1.57) * 0.004, PKR_Z + math.sin(a) * 0.18 + math.sin(a + 1.57) * 0.004),
                         (math.cos(a) * 0.205 + math.cos(a + 1.57) * 0.004, PKR_Z + math.sin(a) * 0.205 + math.sin(a + 1.57) * 0.004),
                         (math.cos(a) * 0.205 - math.cos(a + 1.57) * 0.004, PKR_Z + math.sin(a) * 0.205 - math.sin(a + 1.57) * 0.004),
                         (math.cos(a) * 0.18 - math.cos(a + 1.57) * 0.004, PKR_Z + math.sin(a) * 0.18 - math.sin(a + 1.57) * 0.004)], "Accent" if i % 3 == 0 else "Silver", th=0.006, y=-0.006)
    K.gem("Diamond", (0, 0, PKR_Z + 0.175), 0.03, "Gem", facing=0, depth=0.9)
    for sg in (-1, 1):   # crown fins + back fins
        K.plate("Fin", K.leaf((sg * 0.04, PKR_Z + 0.15), 0.12, 0.022, math.pi / 2 - sg * 0.55), "Silver", th=0.009)
        K.plate("BackFin", K.leaf((sg * 0.12, PKR_Z - 0.02), 0.13, 0.03, (0 if sg > 0 else math.pi) + sg * 0.5), "Frame", th=0.008)
        K.tube("Line", [(sg * 0.12, 0.01, PKR_Z - 0.02), (sg * 0.2, 0.012, PKR_Z + 0.04)], "Accent", r=0.0025)

def d_shinygarchomp(K):
    f = pkr_superellipse(0.115, 0.16, 2.2, top_wide=-0.1); top = pkr_body(K, f, -0.16, shaft_rings=2)
    K.plate("Dorsal", K.leaf((0, PKR_Z + 0.15), 0.12, 0.04, math.pi / 2 + 0.25, bend=-0.15), "Frame", th=0.01)
    for sg in (-1, 1):
        K.plate("JetFin", K.leaf((sg * 0.06, PKR_Z + 0.14), 0.1, 0.03, math.pi / 2 - sg * 0.7), "Frame", th=0.009)
        K.plate("ArmBlade", [(sg * 0.12, PKR_Z + 0.04), (sg * 0.27, PKR_Z + 0.02), (sg * 0.3, PKR_Z - 0.03), (sg * 0.12, PKR_Z - 0.06)], "Frame", th=0.008)
        K.plate("BladeEdge", [(sg * 0.2, PKR_Z + 0.025), (sg * 0.29, PKR_Z + 0.015), (sg * 0.3, PKR_Z - 0.028), (sg * 0.2, PKR_Z - 0.02)], "Red", th=0.01)
        K.cone("Claw", (sg * 0.12, 0, PKR_Z - 0.06), (sg * 0.15, 0, PKR_Z - 0.11), 0.008, "White", segs=6)
        K.plate("Star", [(sg * 0.07, PKR_Z + 0.08), (sg * 0.075, PKR_Z + 0.09), (sg * 0.085, PKR_Z + 0.093), (sg * 0.075, PKR_Z + 0.097), (sg * 0.07, PKR_Z + 0.108), (sg * 0.065, PKR_Z + 0.097), (sg * 0.055, PKR_Z + 0.093), (sg * 0.065, PKR_Z + 0.09)], "Red", th=0.035)
    K.plate("Belly", [(-0.04, top + 0.02), (0.04, top + 0.02), (0.02, top - 0.04), (-0.02, top - 0.04)], "Red", th=0.022)

def d_snivy(K):
    f = pkr_superellipse(0.115, 0.152, 2.1); top = pkr_body(K, f, -0.152, shaft_rings=2)
    K.plate("TailLeaf", K.leaf((0, PKR_Z + 0.145), 0.16, 0.06, math.pi / 2, bend=0.0), "Leaf", th=0.008)
    K.tube("LeafVein", [(0, 0, PKR_Z + 0.15), (0, 0.004, PKR_Z + 0.22), (0, 0, PKR_Z + 0.29)], "Yellow", r=0.0025)
    for sg in (-1, 1):   # yellow collar leaves + small arm leaves
        K.plate("Collar", K.leaf((sg * 0.02, top + 0.02), 0.1, 0.022, (0 if sg > 0 else math.pi) + sg * 0.55, bend=0.1 * sg), "Yellow", th=0.01)
        K.plate("SideLeaf", K.leaf((sg * 0.12, PKR_Z + 0.02), 0.08, 0.022, (0 if sg > 0 else math.pi) + sg * 0.25), "Leaf", th=0.008)
        K.curl("Vine", (sg * 0.05, PKR_Z - 0.1), 0.02, "Leaf", flip=sg)
    K.plate("Mask", [(-0.06, PKR_Z + 0.1), (0.06, PKR_Z + 0.1), (0.03, PKR_Z + 0.12), (-0.03, PKR_Z + 0.12)], "Yellow", th=0.036)

def d_zekrom(K):
    f = pkr_superellipse(0.12, 0.152, 2.3); top = pkr_body(K, f, -0.152, shaft_rings=0)
    # the tail generator on the shaft
    K.loft("Turbine", [(0.29, 0.016, 0.016), (0.3, 0.03, 0.03), (0.36, 0.034, 0.034), (0.38, 0.026, 0.026), (0.39, 0.012, 0.012)], "Frame", segs=20)
    for z in (0.315, 0.345): K.ring("TurbineGlow", (0, 0, z), 0.033, 0.0035, "Accent", axis="Z", n=24)
    for sg in (-1, 1):   # clawed wings
        K.plate("Wing", [(sg * 0.12, PKR_Z + 0.06), (sg * 0.24, PKR_Z + 0.22), (sg * 0.23, PKR_Z + 0.12), (sg * 0.3, PKR_Z + 0.1), (sg * 0.25, PKR_Z + 0.04),
                         (sg * 0.29, PKR_Z - 0.02), (sg * 0.22, PKR_Z - 0.0), (sg * 0.12, PKR_Z - 0.04)], "Frame", th=0.009)
        K.tube("WingGlow", [(sg * 0.13, 0.006, PKR_Z + 0.04), (sg * 0.2, 0.006, PKR_Z + 0.1), (sg * 0.25, 0.006, PKR_Z + 0.08)], "Accent", r=0.0028)
        K.cone("Horn", (sg * 0.04, 0, PKR_Z + 0.145), (sg * 0.09, 0, PKR_Z + 0.24), 0.014, "Frame")
        K.sphere("Eye", (sg * 0.035, 0.016, PKR_Z + 0.11), 0.008, "Red")
    for i in range(4):
        z = PKR_Z - 0.12 + i * 0.07
        K.plate("Bolt", [(-0.03, z), (0.0, z + 0.02), (-0.01, z + 0.02), (0.03, z + 0.05), (0.0, z + 0.03), (0.01, z + 0.03)], "Accent", th=0.034)

def d_shinyhaxorus(K):
    f = pkr_superellipse(0.12, 0.15, 2.3); top = pkr_body(K, f, -0.15, shaft_rings=2)
    for sg in (-1, 1):   # the axe tusks
        K.plate("Tusk", [(sg * 0.1, PKR_Z + 0.08), (sg * 0.2, PKR_Z + 0.22), (sg * 0.29, PKR_Z + 0.26), (sg * 0.3, PKR_Z + 0.08), (sg * 0.24, PKR_Z + 0.1), (sg * 0.13, PKR_Z + 0.02)], "Red", th=0.012)
        K.plate("TuskEdge", [(sg * 0.29, PKR_Z + 0.26), (sg * 0.31, PKR_Z + 0.26), (sg * 0.32, PKR_Z + 0.08), (sg * 0.3, PKR_Z + 0.08)], "Silver", th=0.008)
        K.plate("Jaw", [(sg * 0.12, PKR_Z - 0.03), (sg * 0.17, PKR_Z - 0.07), (sg * 0.13, PKR_Z - 0.1)], "Red", th=0.01)
        K.sphere("Eye", (sg * 0.04, 0.016, PKR_Z + 0.1), 0.008, "Red")
    for i in range(5):
        z = 0.3 + i * 0.03; K.ring("Scale", (0, 0, z), 0.0095, 0.0024, "Red", axis="Z", n=16, m=6)

def d_froakie(K):
    f = pkr_superellipse(0.122, 0.148, 2.2); top = pkr_body(K, f, -0.148, shaft_rings=2)
    import random; rnd = random.Random(7)
    for i in range(26):   # frubbles round the lower half + throat
        t = 0.55 + i / 25 * 0.4; x, z = pkr_at(f, t, 1.12)
        K.sphere("Frubble", (x + rnd.uniform(-0.01, 0.01), rnd.uniform(-0.012, 0.012), z + rnd.uniform(-0.01, 0.01)), rnd.uniform(0.012, 0.02), "Frubble", seg=10, ring=7)
    for sg in (-1, 1):
        K.sphere("Eye", (sg * 0.07, 0, PKR_Z + 0.15), 0.028, "Yellow", scale=(1, 0.8, 1))
        K.sphere("Pupil", (sg * 0.07, 0.022, PKR_Z + 0.15), 0.011, "Dark")
        K.sphere("BackEye", (sg * 0.07, -0.022, PKR_Z + 0.15), 0.011, "Dark")
    for i in range(5): K.sphere("Bubble", (0.025 * math.sin(i * 1.7), 0.02, 0.29 + i * 0.035), 0.008, "Frubble", seg=10, ring=7)

def d_xerneas(K):
    f = pkr_superellipse(0.115, 0.152, 2.1); top = pkr_body(K, f, -0.152, shaft_rings=3)
    cols = ["Gem", "Accent", "Pink", "Yellow", "Blue"]
    for sg in (-1, 1):   # branching antlers, glowing tips
        b = (sg * 0.05, PKR_Z + 0.145)
        main = [(b[0], 0, b[1]), (sg * 0.1, 0, PKR_Z + 0.22), (sg * 0.17, 0, PKR_Z + 0.27), (sg * 0.26, 0, PKR_Z + 0.3)]
        K.tube("Antler", main, "Antler", r=0.007, radii=[1.4, 1.1, 0.8, 0.5])
        for i, (p, d) in enumerate(((main[1], (sg * 0.02, 0.08)), (main[2], (sg * 0.05, 0.07)), (main[2], (sg * 0.09, -0.01)), (main[1], (sg * 0.08, 0.0)))):
            e = (p[0] + d[0], 0, p[2] + d[1])
            K.tube("Tine", [p, ((p[0] + e[0]) / 2, 0, (p[2] + e[2]) / 2 + 0.01), e], "Antler", r=0.0045, radii=[1, 0.8, 0.5])
            K.sphere("TipGlow", e, 0.009, cols[i % 5], seg=10, ring=6)
        K.sphere("TipGlow", main[-1], 0.01, cols[4], seg=10, ring=6)
    K.gem("Heart", (0, 0, PKR_Z - 0.06), 0.016, "Pink", facing=0)
    for sg in (-1, 1): K.curl("Filigree2", (sg * 0.07, PKR_Z + 0.05), 0.025, "Antler", flip=sg)

def d_shinysylveon(K):
    f = pkr_superellipse(0.12, 0.148, 2.0); top = pkr_body(K, f, -0.148, shaft_rings=2)
    for sg in (-1, 1):   # ears
        b = pkr_at(f, 0.25 - sg * 0.08)
        K.plate("Ear", K.leaf(b, 0.13, 0.04, math.pi / 2 - sg * 0.45), "Frame", th=0.01)
        K.plate("EarIn", K.leaf((b[0] + sg * 0.005, b[1] + 0.01), 0.09, 0.022, math.pi / 2 - sg * 0.45), "Blue", th=0.012)
    # bow on the head + two flowing feeler ribbons
    for sg in (-1, 1):
        K.plate("Bow", K.leaf((sg * 0.0, PKR_Z + 0.14), 0.06, 0.03, (0 if sg > 0 else math.pi) + 0.35 * sg), "Blue", th=0.012)
        pts = [(sg * 0.02, 0, PKR_Z + 0.13), (sg * 0.16, 0.02, PKR_Z + 0.12), (sg * 0.22, -0.02, PKR_Z - 0.02), (sg * 0.17, 0.02, PKR_Z - 0.16), (sg * 0.22, 0, PKR_Z - 0.25)]
        K.tube("Ribbon", pts, "White", r=0.007, radii=[1, 1, 1, 1, 0.9])
        K.tube("RibbonTip", [pts[-2], pts[-1], (sg * 0.24, 0, PKR_Z - 0.29)], "Blue", r=0.0075, radii=[0.6, 1, 0.4])
    K.sphere("BowKnot", (0, 0, PKR_Z + 0.14), 0.014, "Pink")

def d_rowlet(K):
    f = pkr_superellipse(0.13, 0.14, 2.0); top = pkr_body(K, f, -0.14, shaft_rings=2)
    for sg in (-1, 1):   # the leaf bowtie at the throat
        K.plate("BowLeaf", K.leaf((0, top + 0.01), 0.08, 0.03, (0 if sg > 0 else math.pi) + 0.3 * sg), "Leaf", th=0.01)
        K.tube("BowVein", [(0, 0.006, top + 0.01), (sg * 0.07, 0.006, top + 0.01 + 0.02)], "Dark", r=0.0018)
        for i in range(3):   # folded wing feathers
            K.plate("Wing", K.leaf((sg * 0.13, PKR_Z + 0.02 - i * 0.03), 0.08 - i * 0.012, 0.018, (0 if sg > 0 else math.pi) - sg * (0.3 + i * 0.3)), "White" if i == 0 else "Frame", th=0.008)
        K.sphere("Eye", (sg * 0.05, 0.016, PKR_Z + 0.07), 0.013, "Dark")
    K.sphere("BowKnot", (0, 0, top + 0.01), 0.012, "Leaf")
    K.plate("Tuft", K.leaf((0, PKR_Z + 0.138), 0.05, 0.014, math.pi / 2 + 0.3), "Leaf", th=0.008)

def d_necrozma(K):
    f = pkr_superellipse(0.12, 0.155, 2.4); top = pkr_body(K, f, -0.155, shaft_rings=2)
    import random; rnd = random.Random(3)
    for i in range(14):   # prism shards bursting off the frame
        t = i / 14; x, z = pkr_at(f, t, 1.05)
        a = math.atan2(z - PKR_Z, x); L = rnd.uniform(0.05, 0.11)
        K.cone("Prism", (x, 0, z), (x + math.cos(a) * L, rnd.uniform(-0.01, 0.01), z + math.sin(a) * L), rnd.uniform(0.008, 0.014), "Prism" if i % 2 else "Gold", segs=5)
    K.gem("LightCore", (0, 0, PKR_Z + 0.17), 0.028, "Accent", facing=0, depth=1.0)
    for sg in (-1, 1): K.tube("Ray", [(0, 0.004 * sg, PKR_Z + 0.17), (sg * 0.06, 0.004 * sg, PKR_Z + 0.2), (sg * 0.13, 0.004 * sg, PKR_Z + 0.2)], "Accent", r=0.0022)

def d_shinymimikyu(K):
    f = pkr_superellipse(0.122, 0.15, 1.8, pinch=0.2); top = pkr_body(K, f, -0.15, shaft_rings=0)
    b = pkr_at(f, 0.25)
    K.plate("Ear", [(b[0] - 0.05, b[1] - 0.01), (b[0] + 0.02, b[1] + 0.09), (b[0] + 0.1, b[1] + 0.12), (b[0] + 0.06, b[1] + 0.07), (b[0] + 0.06, b[1] - 0.0)], "Frame", th=0.01)
    K.plate("EarTip", [(b[0] + 0.07, b[1] + 0.09), (b[0] + 0.1, b[1] + 0.12), (b[0] + 0.064, b[1] + 0.085)], "Dark", th=0.012)
    for sg in (-1, 1):   # drawn face on the cloth: scribbled eyes + cheeks
        K.sphere("Eye", (sg * 0.04, 0.016, PKR_Z + 0.07), 0.009, "Dark", scale=(1, 0.3, 1.2))
        K.gem("Cheek", (sg * 0.075, 0, PKR_Z + 0.04), 0.012, "Cheek", facing=1)
    K.tube("Smile", [(-0.04, 0.018, PKR_Z + 0.04), (-0.02, 0.018, PKR_Z + 0.03), (0, 0.018, PKR_Z + 0.04), (0.02, 0.018, PKR_Z + 0.03), (0.04, 0.018, PKR_Z + 0.04)], "Dark", r=0.0018)
    # the cloth hem over the throat + stick tail
    for sg in (-1, 1):   # the cloth drapes down both sides in ragged folds (behind the frame)
        hem = [(sg * 0.1, PKR_Z + 0.1), (sg * 0.145, PKR_Z + 0.02)] + [(sg * (0.15 - i * 0.012), PKR_Z - 0.04 - 0.03 * i - 0.025 * (i % 2)) for i in range(6)] + [(sg * 0.06, PKR_Z - 0.16), (sg * 0.11, PKR_Z - 0.02)]
        K.plate("Cloth", hem, "Cloth", th=0.006, y=-0.022)
    K.plate("Tail", [(0.12, PKR_Z - 0.04), (0.18, PKR_Z + 0.03), (0.16, PKR_Z + 0.04), (0.22, PKR_Z + 0.12), (0.2, PKR_Z + 0.13), (0.14, PKR_Z + 0.05), (0.16, PKR_Z + 0.04), (0.11, PKR_Z - 0.02)], "Stick", th=0.008)

def d_scorbunny(K):
    f = pkr_superellipse(0.118, 0.15, 2.2); top = pkr_body(K, f, -0.15, shaft_rings=2)
    for sg in (-1, 1):   # long ears with orange tips
        b = pkr_at(f, 0.25 - sg * 0.07)
        K.plate("Ear", K.leaf(b, 0.17, 0.028, math.pi / 2 - sg * 0.18, bend=0.05 * sg), "Frame", th=0.01)
        K.plate("EarTip", K.leaf((b[0] - sg * 0.015 + math.cos(math.pi / 2 - sg * 0.18) * 0.11, b[1] + 0.11), 0.06, 0.02, math.pi / 2 - sg * 0.18), "Orange", th=0.012)
        K.plate("Flame", K.leaf((sg * 0.12, PKR_Z - 0.08), 0.07, 0.022, (0 if sg > 0 else math.pi) - sg * 0.5), "Accent", th=0.009)
    K.ring("Headband", (0, 0, PKR_Z + 0.1), 0.115, 0.0045, "Orange", axis="Y", scale=(1, 0.25))
    K.sphere("Nose", (0, 0.016, PKR_Z + 0.05), 0.01, "Red")
    K.plate("Bandaid", [(0.03, PKR_Z + 0.08), (0.07, PKR_Z + 0.09), (0.068, PKR_Z + 0.1), (0.028, PKR_Z + 0.09)], "Yellow", th=0.036)

def d_zacian(K):
    f = pkr_superellipse(0.118, 0.152, 2.4); top = pkr_body(K, f, -0.152, shaft_rings=3)
    # Rusted Sword crowning the head: gold crossguard, long blade
    K.plate("Blade", [(-0.022, PKR_Z + 0.14), (0.022, PKR_Z + 0.14), (0.026, PKR_Z + 0.34), (0, PKR_Z + 0.39), (-0.026, PKR_Z + 0.34)], "Blade", th=0.008)
    K.plate("Fuller", [(-0.006, PKR_Z + 0.15), (0.006, PKR_Z + 0.15), (0.006, PKR_Z + 0.33), (-0.006, PKR_Z + 0.33)], "Accent", th=0.011)
    K.plate("Guard", [(-0.07, PKR_Z + 0.14), (-0.05, PKR_Z + 0.16), (0.05, PKR_Z + 0.16), (0.07, PKR_Z + 0.14), (0.05, PKR_Z + 0.13), (-0.05, PKR_Z + 0.13)], "Gold", th=0.016)
    for sg in (-1, 1):   # crown wings
        for i in range(3):
            K.plate("CrownWing", K.leaf((sg * 0.12, PKR_Z + 0.05 - i * 0.04), 0.12 - i * 0.02, 0.02, (0 if sg > 0 else math.pi) + sg * (0.5 - i * 0.25)), "Gold" if i == 0 else "Red", th=0.008)
        K.plate("Ear", K.leaf(pkr_at(f, 0.25 - sg * 0.1), 0.07, 0.02, math.pi / 2 - sg * 0.6), "Frame", th=0.01)
    K.gem("CrownGem", (0, 0, PKR_Z + 0.145), 0.012, "Gem", facing=0)

def d_shinydragapult(K):
    f = pkr_superellipse(0.115, 0.15, 2.2, pinch=0.15); top = pkr_body(K, f, -0.15, shaft_rings=2)
    for sg in (-1, 1):   # the twin launcher horn, a Dreepy in each
        tube = [(sg * 0.04, 0, PKR_Z + 0.14), (sg * 0.11, 0, PKR_Z + 0.22), (sg * 0.24, 0, PKR_Z + 0.26)]
        K.tube("Horn", tube, "Frame", r=0.013, radii=[1, 1, 0.9])
        K.tube("HornGlow", [(x, y + 0.012, z) for x, y, z in tube], "Accent", r=0.0028)
        d = (sg * 0.2, 0.0, PKR_Z + 0.25)
        K.sphere("Dreepy", d, 0.017, "Pink", scale=(1.4, 1, 1))
        K.cone("DreepyTail", (d[0] - sg * 0.02, 0, d[2]), (d[0] - sg * 0.07, 0, d[2] - 0.01), 0.012, "Pink", segs=8)
        K.sphere("DreepyEye", (d[0] + sg * 0.008, 0.013, d[2] + 0.004), 0.0045, "Yellow")
        K.sphere("Eye", (sg * 0.04, 0.016, PKR_Z + 0.09), 0.008, "Yellow")
        K.plate("Fin", K.leaf((sg * 0.12, PKR_Z - 0.04), 0.09, 0.02, (0 if sg > 0 else math.pi) - sg * 0.6), "Pink", th=0.008)
    K.cone("Tail", (0, 0, 0.0), (0, 0, -0.06), 0.014, "Pink", segs=8)

def d_sprigatito(K):
    f = pkr_superellipse(0.12, 0.148, 2.1); top = pkr_body(K, f, -0.148, shaft_rings=2)
    for sg in (-1, 1):   # cat ears + leaf mask stripes + whiskers
        b = pkr_at(f, 0.25 - sg * 0.09)
        K.plate("Ear", [(b[0] - sg * 0.035, b[1] - 0.01), (b[0] + sg * 0.03, b[1] + 0.08), (b[0] + sg * 0.04, b[1] - 0.02)], "Frame", th=0.012)
        K.plate("EarIn", [(b[0] - sg * 0.015, b[1] + 0.0), (b[0] + sg * 0.026, b[1] + 0.06), (b[0] + sg * 0.03, b[1] - 0.005)], "Pink", th=0.014)
        K.plate("Mask", K.leaf((sg * 0.02, PKR_Z + 0.08), 0.08, 0.015, (0 if sg > 0 else math.pi) + sg * 0.2), "Leaf", th=0.036)
        for a in (-0.15, 0.1): K.tube("Whisker", [(sg * 0.12, 0, PKR_Z + 0.02), (sg * 0.2, 0, PKR_Z + 0.02 + a * 0.2)], "White", r=0.002)
    for i, a in enumerate((0, 1.25, 2.5, 3.75, 5.0)):   # pink flower bud at the throat
        K.plate("Petal", K.leaf((0, top + 0.015), 0.04, 0.016, a + math.pi / 2), "Pink", th=0.012)
    K.sphere("FlowerCore", (0, 0, top + 0.015), 0.01, "Yellow")
    K.plate("Tail", K.leaf((0.0, 0.0), 0.08, 0.016, -math.pi / 2 - 0.3, bend=0.2), "Frame", th=0.01)

def d_koraidon(K):
    f = pkr_superellipse(0.12, 0.152, 2.2); top = pkr_body(K, f, -0.152, shaft_rings=2)
    for sg in (-1, 1):   # the feather-scarf fronds: red / yellow / blue tips
        for i in range(4):
            a = (0 if sg > 0 else math.pi) - sg * (-0.6 + i * 0.4)
            b = (sg * 0.11, PKR_Z + 0.08 - i * 0.04)
            K.plate("Frond", K.leaf(b, 0.13 - i * 0.012, 0.022, a, bend=0.12 * sg), "Frame", th=0.008)
            K.plate("FrondTip", K.leaf((b[0] + math.cos(a) * 0.08, b[1] + math.sin(a) * 0.08), 0.05, 0.016, a), ["Yellow", "Blue", "Yellow", "Blue"][i], th=0.009)
    K.ring("Wheel", (0, 0, PKR_Z + 0.17), 0.04, 0.007, "Yellow", axis="Y")
    for i in range(6):
        a = i / 6 * math.tau
        K.tube("Spoke", [(0, 0, PKR_Z + 0.17), (math.cos(a) * 0.04, 0, PKR_Z + 0.17 + math.sin(a) * 0.04)], "Frame", r=0.003)
    K.sphere("Hub", (0, 0, PKR_Z + 0.17), 0.01, "Accent")

def d_shinytinkaton(K):
    f = pkr_superellipse(0.11, 0.135, 2.2); top = pkr_body(K, f, -0.135, shaft_rings=2)
    # the giant hammer head on top of the racket (bigger than the head itself)
    hz = PKR_Z + 0.21
    hh = K.loft("HammerHead", [(-0.17, 0.065, 0.065), (-0.16, 0.075, 0.075), (0.16, 0.075, 0.075), (0.17, 0.065, 0.065)], "Hammer", segs=20)
    for v in hh.data.vertices: v.co = Vector((v.co.z, v.co.y, v.co.x + hz))
    for sg in (-1, 1):
        K.ring("HammerBand", (sg * 0.13, 0, hz), 0.078, 0.006, "Gold", axis="X")
        K.sphere("Face", (sg * 0.172, 0, hz), 0.06, "Silver", scale=(0.25, 1, 1))
        K.cone("Pigtail", (sg * 0.11, 0, PKR_Z + 0.11), (sg * 0.2, 0, PKR_Z + 0.05), 0.02, "Pink", segs=10)
    K.tube("Handle", [(0, 0, PKR_Z + 0.13), (0, 0, hz - 0.07)], "Gold", r=0.012)
    K.gem("HammerGem", (0, 0.07, hz), 0.016, "Gem", facing=1)

def d_arceus(K):
    f = pkr_superellipse(0.12, 0.155, 2.0); top = pkr_body(K, f, -0.155, shaft_rings=4)
    # the golden cross-wheel around the head with the 16 type plates as gems
    K.ring("Wheel", (0, -0.008, PKR_Z), 0.2, 0.009, "Gold", axis="Y")
    K.ring("WheelInner", (0, -0.008, PKR_Z), 0.18, 0.004, "Gold", axis="Y")
    types = ["#ff6a3a", "#3a8aff", "#4ac85a", "#ffd23d", "#b85ad8", "#8ae8ff", "#c8a050", "#a8b8c8", "#5a3a8a", "#ff9ad8", "#7a5a3a", "#d0303a", "#9ac83a", "#6a6a6a", "#4a4ad8", "#f0f0f0"]
    for i, c in enumerate(types):
        a = i / 16 * math.tau + math.pi / 2
        m = pkr_mat(K.rid, f"Plate{i}", c, emit=1.2)
        K.M[f"Plate{i}"] = m
        K.gem("TypeGem", (math.cos(a) * 0.19, -0.008, PKR_Z + math.sin(a) * 0.19), 0.0105, f"Plate{i}", facing=0)
    for a in (0.25, 0.75, 0.0, 0.5):   # four wheel spokes
        x, z = math.cos(a * math.tau), math.sin(a * math.tau)
        K.tube("Spoke", [(x * 0.13, -0.008, PKR_Z + z * 0.13), (x * 0.18, -0.008, PKR_Z + z * 0.18)], "Gold", r=0.006)
    for sg in (-1, 1):   # mane + crown
        K.plate("Mane", K.leaf((sg * 0.03, PKR_Z + 0.15), 0.14, 0.03, math.pi / 2 - sg * 0.7, bend=-0.1 * sg), "Frame", th=0.01)
        K.plate("Hoof", K.leaf((sg * 0.06, top + 0.02), 0.06, 0.014, -math.pi / 2 - sg * 0.6), "Gold", th=0.01)
    K.gem("Crown", (0, 0, PKR_Z + 0.16), 0.02, "Accent", facing=0, depth=1.0)

# id -> (design, palette). Palette roles: Frame, Trim (gold / silver trim), Accent (glow), Grip, Tape, Strings, Gem + design roles.
G = ("#f6c04d", {"metal": 0.8, "rough": 0.25})
S = ("#d8dce6", {"metal": 0.8, "rough": 0.25})
def glow(c, e=2.2): return (c, {"emit": e})
PKR = {
    "pk_pikachu": (d_pikachu, {"Frame": "#ffd23d", "Trim": G, "Accent": glow("#fff27a"), "Grip": "#3a2a1a", "Tape": "#e8402a", "Strings": "#fff6c8", "Gem": glow("#ff4a3a", 1.0),
                               "Dark": "#1a1a1a", "Cheek": glow("#ff3a2a", 0.8), "Brown": "#7a4a2a"}),
    "pk_mewtwo": (d_mewtwo, {"Frame": "#d8c8e8", "Trim": S, "Accent": glow("#c86aff", 2.6), "Grip": "#2a1a3a", "Tape": "#8a3ab8", "Strings": "#efe0ff", "Gem": glow("#c86aff", 1.2),
                             "Purple": "#8a3ab8"}),
    "pk_shinycharizard": (d_shinycharizard, {"Frame": "#2e2e36", "Trim": G, "Accent": glow("#5ab8ff", 3.0), "Grip": "#141418", "Tape": "#e8402a", "Strings": "#ffd8c8", "Gem": glow("#ff5a2a", 1.0),
                                             "Wing": "#c8302a", "Horn": "#f0e8d8", "Flame2": glow("#e8f6ff", 3.0)}),
    "pk_totodile": (d_totodile, {"Frame": "#4a9aff", "Trim": G, "Accent": glow("#8ad8ff"), "Grip": "#1a2a4a", "Tape": "#f0e0a0", "Strings": "#e8f4ff", "Gem": glow("#e83a3a", 1.0),
                                 "Red": "#e8302a", "Tooth": "#fff8f0", "Yellow": "#f0d060"}),
    "pk_lugia": (d_lugia, {"Frame": "#f4f6fc", "Trim": S, "Accent": glow("#8ac8ff"), "Grip": "#2a3a6a", "Tape": "#3a5aa8", "Strings": "#ffffff", "Gem": glow("#5a8aff", 1.0),
                           "Wing": "#dde4f2", "Blue": "#3a5aa8"}),
    "pk_shinygyarados": (d_shinygyarados, {"Frame": "#e0302a", "Trim": G, "Accent": glow("#ffd85a"), "Grip": "#3a0a0a", "Tape": "#f8e8a0", "Strings": "#fff0d8", "Gem": glow("#ffd23d", 1.0),
                                           "Yellow": "#ffd23d", "White": "#fff8f0"}),
    "pk_mudkip": (d_mudkip, {"Frame": "#5ab0ff", "Trim": G, "Accent": glow("#8ae0ff"), "Grip": "#1a3a5a", "Tape": "#ff9a3a", "Strings": "#e8f6ff", "Gem": glow("#ff9a3a", 1.0),
                             "Fin": "#2a4a7a", "Dark": "#1a2a4a", "Orange": "#ff8a2a"}),
    "pk_rayquaza": (d_rayquaza, {"Frame": "#2a9a5a", "Trim": G, "Accent": glow("#6affb0", 2.6), "Grip": "#0a2a1a", "Tape": "#ffd23d", "Strings": "#e0fff0", "Gem": glow("#ffd23d", 1.2),
                                 "Yellow": glow("#ffd23d", 0.6), "Red": "#e8302a"}),
    "pk_shinymetagross": (d_shinymetagross, {"Frame": "#c8ccd8", "Trim": G, "Accent": glow("#ff4a4a", 2.0), "Grip": "#2a2a34", "Tape": "#ffd23d", "Strings": "#f0f2f8",
                                             "Gem": glow("#ff3a3a", 1.4), "Gold": G, "Eye": glow("#ff3a3a", 2.0)}),
    "pk_piplup": (d_piplup, {"Frame": "#5aa8e8", "Trim": G, "Accent": glow("#bff0ff"), "Grip": "#1a2a4a", "Tape": "#ffd23d", "Strings": "#eaf6ff", "Gem": glow("#ffd23d", 1.0),
                             "Yellow": "#ffd23d", "Dark": "#2a4a7a", "White": "#ffffff"}),
    "pk_dialga": (d_dialga, {"Frame": "#4a6ac8", "Trim": S, "Accent": glow("#6ad8ff", 2.6), "Grip": "#1a2240", "Tape": "#c8d8f8", "Strings": "#e8eeff", "Gem": glow("#9ae8ff", 2.0),
                             "Silver": S}),
    "pk_shinygarchomp": (d_shinygarchomp, {"Frame": "#d09a3a", "Trim": S, "Accent": glow("#ffb04a"), "Grip": "#3a2410", "Tape": "#e83a3a", "Strings": "#fff0d8", "Gem": glow("#e83a3a", 1.0),
                                           "Red": "#d8302a", "White": "#ffffff"}),
    "pk_snivy": (d_snivy, {"Frame": "#4ab85a", "Trim": G, "Accent": glow("#b8ff8a"), "Grip": "#1a3a1a", "Tape": "#ffd23d", "Strings": "#f0ffe8", "Gem": glow("#ffd23d", 1.0),
                           "Leaf": "#3a9a4a", "Yellow": "#ffd23d"}),
    "pk_zekrom": (d_zekrom, {"Frame": "#26262e", "Trim": S, "Accent": glow("#4ab8ff", 3.0), "Grip": "#101014", "Tape": "#4ab8ff", "Strings": "#d8eeff", "Gem": glow("#4ab8ff", 2.0),
                             "Red": glow("#ff3a3a", 1.5)}),
    "pk_shinyhaxorus": (d_shinyhaxorus, {"Frame": "#34343e", "Trim": G, "Accent": glow("#ff4a3a", 2.2), "Grip": "#141418", "Tape": "#e83a3a", "Strings": "#ffe0d8", "Gem": glow("#ff3a3a", 1.2),
                                         "Red": "#d8302a", "Silver": S}),
    "pk_froakie": (d_froakie, {"Frame": "#5ab8e8", "Trim": S, "Accent": glow("#bff0ff"), "Grip": "#1a3a5a", "Tape": "#f8f8f8", "Strings": "#eef8ff", "Gem": glow("#5ab8ff", 1.0),
                               "Frubble": ("#ffffff", {"rough": 0.15}), "Yellow": "#ffd23d", "Dark": "#1a1a1a"}),
    "pk_xerneas": (d_xerneas, {"Frame": "#2a5aa8", "Trim": G, "Accent": glow("#6ae0ff", 2.6), "Grip": "#101a34", "Tape": "#ff9ad8", "Strings": "#e8f4ff", "Gem": glow("#ff6a6a", 2.4),
                               "Antler": "#1a1a24", "Pink": glow("#ff9ad8", 2.4), "Yellow": glow("#ffd23d", 2.4), "Blue": glow("#6ad8ff", 2.4)}),
    "pk_shinysylveon": (d_shinysylveon, {"Frame": "#f8f0f8", "Trim": S, "Accent": glow("#8ad8ff"), "Grip": "#2a3a5a", "Tape": "#5ab8ff", "Strings": "#ffffff", "Gem": glow("#5ab8ff", 1.0),
                                         "Blue": "#5ab8ff", "White": "#ffffff", "Pink": "#ff9ad0"}),
    "pk_rowlet": (d_rowlet, {"Frame": "#c8a878", "Trim": G, "Accent": glow("#b8ff8a"), "Grip": "#3a2a1a", "Tape": "#5aa85a", "Strings": "#fff4e0", "Gem": glow("#5aa85a", 1.0),
                             "Leaf": "#4a9a4a", "White": "#fff8f0", "Dark": "#2a1a10"}),
    "pk_necrozma": (d_necrozma, {"Frame": "#24242e", "Trim": G, "Accent": glow("#fff27a", 3.2), "Grip": "#0e0e14", "Tape": "#fff27a", "Strings": "#fffbe0", "Gem": glow("#fff27a", 2.0),
                                 "Prism": glow("#c8e8ff", 1.2), "Gold": G}),
    "pk_shinymimikyu": (d_shinymimikyu, {"Frame": "#cfcca8", "Trim": S, "Accent": glow("#ff6a6a", 1.6), "Grip": "#1a1a1a", "Tape": "#3a3a3a", "Strings": "#f4f2e0", "Gem": glow("#ff6a6a", 1.0),
                                         "Dark": "#1a1a1a", "Cheek": "#e86a5a", "Cloth": "#bcb890", "Stick": "#6a4a2a"}),
    "pk_scorbunny": (d_scorbunny, {"Frame": "#f8f8f8", "Trim": G, "Accent": glow("#ff7a2a", 2.4), "Grip": "#3a1a10", "Tape": "#ff5a3a", "Strings": "#fff4ea", "Gem": glow("#ff5a3a", 1.0),
                                   "Orange": "#ff6a2a", "Red": "#e83a3a", "Yellow": "#ffd23d"}),
    "pk_zacian": (d_zacian, {"Frame": "#4a8ae8", "Trim": G, "Accent": glow("#8ae0ff", 2.8), "Grip": "#101e40", "Tape": "#ffd23d", "Strings": "#eaf2ff", "Gem": glow("#ffd23d", 1.4),
                             "Blade": ("#e8eef8", {"metal": 0.9, "rough": 0.18}), "Gold": G, "Red": "#c8302a"}),
    "pk_shinydragapult": (d_shinydragapult, {"Frame": "#3a6a5a", "Trim": S, "Accent": glow("#ff6aa0", 2.4), "Grip": "#142a24", "Tape": "#ff5a8a", "Strings": "#e8fff4", "Gem": glow("#ff5a8a", 1.0),
                                             "Pink": "#ff6a9a", "Yellow": glow("#ffd23d", 1.2)}),
    "pk_sprigatito": (d_sprigatito, {"Frame": "#7ad06a", "Trim": G, "Accent": glow("#d0ff9a"), "Grip": "#1e3a1a", "Tape": "#ff9ad0", "Strings": "#f4fff0", "Gem": glow("#ff9ad0", 1.0),
                                     "Pink": "#ff8ac8", "Leaf": "#3a8a3a", "White": "#ffffff", "Yellow": "#ffd23d"}),
    "pk_koraidon": (d_koraidon, {"Frame": "#e0302a", "Trim": G, "Accent": glow("#ffb03a", 2.4), "Grip": "#2a0a0a", "Tape": "#ffd23d", "Strings": "#fff0e0", "Gem": glow("#5ab8ff", 1.2),
                                 "Yellow": "#ffd23d", "Blue": "#3a8aff"}),
    "pk_shinytinkaton": (d_shinytinkaton, {"Frame": "#5ab8e8", "Trim": G, "Accent": glow("#ff9ad0"), "Grip": "#1a2a3a", "Tape": "#ff9ad0", "Strings": "#eef8ff", "Gem": glow("#ff9ad0", 1.4),
                                           "Hammer": "#4a4a58", "Gold": G, "Silver": S, "Pink": "#ff9ad0"}),
    "pk_arceus": (d_arceus, {"Frame": "#f8f4e8", "Trim": G, "Accent": glow("#ffe8a0", 3.0), "Grip": "#2a2a2a", "Tape": "#ffd23d", "Strings": "#fffbea", "Gem": glow("#7affb0", 2.0),
                             "Gold": G}),
}

# ------------------------------------------------------------------ build / join / export
def pkr_build(rid, ox=0.0):
    design, pal = PKR[rid]
    K = PkrKit(rid, pal, ox)
    design(K)
    # apply modifiers, join per material under one root empty named by the id
    dg = bpy.context.evaluated_depsgraph_get()
    root = bpy.data.objects.new(rid, None); bpy.context.scene.collection.objects.link(root); root.location.x = ox
    groups = {}
    for ob in K.obs:
        if ob.name not in bpy.data.objects: continue
        groups.setdefault(ob.data.materials[0].name, []).append(ob)
    dg = bpy.context.evaluated_depsgraph_get()
    for mname, obs in groups.items():
        bm = bmesh.new()
        for ob in obs:
            me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
            me.transform(Matrix.Translation((ob.location.x - ox, 0, 0)))
            bm.from_mesh(me); bpy.data.meshes.remove(me)
        me = bpy.data.meshes.new(mname); bm.to_mesh(me); bm.free()
        me.materials.append(bpy.data.materials[mname])
        flat = mname.split(".")[1] in ("Strings", "Gem") or mname.split(".")[1].startswith("Plate")
        if not flat: me.shade_smooth()
        o = bpy.data.objects.new(mname.replace(".", "_"), me); bpy.context.scene.collection.objects.link(o); o.parent = root
        for ob in obs: bpy.data.objects.remove(ob)
    return root

def pkr_clear():
    s = pkr_scene()
    for o in list(s.objects): bpy.data.objects.remove(o)
    for blk in (bpy.data.meshes, bpy.data.curves):
        for d in list(blk):
            if d.users == 0: blk.remove(d)

def pkr_preview(ids=None, gap=PKR_GAP):
    pkr_clear()
    ids = ids or list(PKR)
    for i, rid in enumerate(ids): pkr_build(rid, (i - (len(ids) - 1) / 2) * gap)

def pkr_build_all(): pkr_preview(list(PKR))

def pkr_export(folder):
    s = pkr_scene()
    roots = [o for o in s.objects if o.type == "EMPTY" and o.name in PKR]
    for r in roots: r.location.x = 0.0
    for o in s.objects: o.select_set(o in roots or (o.parent in roots))
    path = os.path.join(folder, "racket_poke.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, use_active_scene=True, export_apply=True, export_yup=True,
                              export_meshopt_compression_enable=True)
    print("exported", path, os.path.getsize(path), "bytes")
    return path
