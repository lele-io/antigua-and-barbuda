# Pokémon pass awakening domains (owner 2026-12-20): one centrepiece per Pokémon technique, built here and exported together as
# public/models/domain_poke.glb (one root empty per technique, named "pkd_<technique id>"). The game (domainprops.js sets "pkd_*",
# installed by poke/index.js) places it behind the domain owner (x = side * 34), facing the court, over the theme's sky / floor / scatter.
# Blender: Z up, the front faces -Y (= game +Z after the Y-up export, which face() turns toward the court). Metres, base at z = 0.
# Materials "<id>.<role>", flat toon colors; emissive ones glow (bloom). Standalone, own namespace (globals pkd_ / PKD_):
#   ns = {}; exec(open(r"C:/games/racket-game/blender/poke_domains.py").read(), ns); ns["pkd_build_all"](); ns["pkd_export"](r"<repo>/public/models")
import bpy, bmesh, math, os, random
from mathutils import Vector, Matrix

PKD_SCN = "pkd_preview"

def pkd_hex(h):
    h = h.lstrip("#"); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]

def pkd_mat(name, hexc, emit=0.0, metal=0.0, rough=0.6):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    c = pkd_hex(hexc)
    b.inputs["Base Color"].default_value = (*c, 1); b.inputs["Metallic"].default_value = metal; b.inputs["Roughness"].default_value = rough
    b.inputs["Emission Color"].default_value = (*c, 1); b.inputs["Emission Strength"].default_value = emit
    m.diffuse_color = (*c, 1)
    return m

class PkdKit:
    def __init__(self, did, pal, ox=0.0):
        self.id, self.ox, self.obs, self.M = did, ox, [], {}
        for role, spec in pal.items():
            if isinstance(spec, str): spec = (spec,)
            self.M[role] = pkd_mat(f"{did}.{role}", spec[0], **(spec[1] if len(spec) > 1 else {}))
        self.rnd = random.Random(sum(map(ord, did)))

    def rr(self, a, b): return self.rnd.uniform(a, b)

    def obj(self, name, bm, role, smooth=False):
        me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
        ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
        me.materials.append(self.M[role])
        if smooth: me.shade_smooth()
        self.obs.append(ob); return ob

    def _xf(self, bm, loc, rot=(0, 0, 0), scale=(1, 1, 1)):
        S = Matrix.Diagonal((*scale, 1)); R = (Matrix.Rotation(rot[2], 4, "Z") @ Matrix.Rotation(rot[1], 4, "Y") @ Matrix.Rotation(rot[0], 4, "X"))
        bmesh.ops.transform(bm, matrix=Matrix.Translation(Vector(loc) + Vector((self.ox, 0, 0))) @ R @ S, verts=bm.verts)

    def box(self, role, size, loc, rot=(0, 0, 0), name="box"):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); self._xf(bm, loc, rot, size); return self.obj(name, bm, role)

    def cyl(self, role, r1, r2, h, loc, rot=(0, 0, 0), n=16, name="cyl", smooth=True):
        """from loc upward (local +Z) h metres"""
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r1, radius2=r2, depth=h)
        bmesh.ops.translate(bm, vec=(0, 0, h / 2), verts=bm.verts); self._xf(bm, loc, rot)
        return self.obj(name, bm, role, smooth)

    def ball(self, role, r, loc, scale=(1, 1, 1), seg=20, ring=12, name="ball", rot=(0, 0, 0)):
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=ring, radius=r); self._xf(bm, loc, rot, scale)
        return self.obj(name, bm, role, True)

    def rock(self, role, r, loc, scale=(1, 1, 1), sub=1, name="rock"):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
        for v in bm.verts: v.co *= self.rr(0.75, 1.2)
        self._xf(bm, loc, (self.rr(0, 3), self.rr(0, 3), self.rr(0, 3)), scale); return self.obj(name, bm, role)

    def torus(self, role, R, r, loc, rot=(0, 0, 0), n=48, m=10, name="torus", arc=1.0, scale=(1, 1, 1)):
        bm = bmesh.new(); rings = []
        N = n if arc >= 1 else n + 1
        for i in range(N):
            a = i / n * math.tau * arc; ring = []
            for j in range(m):
                b = j / m * math.tau; rr = R + math.cos(b) * r
                ring.append(bm.verts.new((math.cos(a) * rr, math.sin(a) * rr, math.sin(b) * r)))
            rings.append(ring)
        for i in range(n if arc >= 1 else n):
            a, b = rings[i], rings[(i + 1) % len(rings)]
            for j in range(m): bm.faces.new((a[j], a[(j + 1) % m], b[(j + 1) % m], b[j]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); self._xf(bm, loc, rot, scale)
        return self.obj(name, bm, role, True)

    def plate(self, role, pts, th, loc=(0, 0, 0), rot=(0, 0, 0), name="plate"):
        """extruded outline: pts [(x, z)] in the XZ plane (front = -Y), th thick, then placed at loc / rot"""
        bm = bmesh.new()
        f = [bm.verts.new((x, -th / 2, z)) for x, z in pts]; b = [bm.verts.new((x, th / 2, z)) for x, z in pts]
        bm.faces.new(list(reversed(f))); bm.faces.new(b)
        for i in range(len(pts)):
            j = (i + 1) % len(pts); bm.faces.new((f[i], f[j], b[j], b[i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bmesh.ops.triangulate(bm, faces=[x for x in bm.faces if len(x.verts) > 4])
        self._xf(bm, loc, rot); return self.obj(name, bm, role)

    def tube(self, role, pts, r, radii=None, name="tube"):
        cu = bpy.data.curves.new(name, "CURVE"); cu.dimensions = "3D"
        sp = cu.splines.new("NURBS"); sp.points.add(len(pts) - 1)
        for i, (p, q) in enumerate(zip(sp.points, pts)): p.co = (q[0] + self.ox, q[1], q[2], 1); p.radius = radii[i] if radii else 1
        sp.use_endpoint_u = True; sp.order_u = min(4, len(pts))
        cu.bevel_depth = r; cu.bevel_resolution = 2; cu.use_fill_caps = True; cu.resolution_u = 6
        ob = bpy.data.objects.new(name, cu); bpy.context.scene.collection.objects.link(ob)
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bpy.data.objects.remove(ob); bpy.data.curves.remove(cu)
        bm = bmesh.new(); bm.from_mesh(me); bpy.data.meshes.remove(me); return self.obj(name, bm, role, True)

    def prism(self, role, r, h, loc, rot=(0, 0, 0), sides=6, tip=0.35, name="crystal"):
        """crystal: hex column with a pointed top"""
        bm = bmesh.new()
        lo = [bm.verts.new((math.cos(i / sides * math.tau) * r, math.sin(i / sides * math.tau) * r, 0)) for i in range(sides)]
        hi = [bm.verts.new((v.co.x, v.co.y, h * (1 - tip))) for v in lo]
        t = bm.verts.new((0, 0, h))
        bm.faces.new(list(reversed(lo)))
        for i in range(sides):
            j = (i + 1) % sides; bm.faces.new((lo[i], lo[j], hi[j], hi[i])); bm.faces.new((hi[i], hi[j], t))
        self._xf(bm, loc, rot); return self.obj(name, bm, role)

    def star(self, pts_n, r0, r1, rot0=0.0):
        return [((r1 if i % 2 == 0 else r0) * math.cos(rot0 + i / (pts_n * 2) * math.tau), (r1 if i % 2 == 0 else r0) * math.sin(rot0 + i / (pts_n * 2) * math.tau)) for i in range(pts_n * 2)]

    def leaf(self, ln, wd, n=12, bend=0.0):
        pts = []
        for i in range(n + 1):
            t = i / n; w = math.sin(math.pi * t) ** 0.8 * wd; b = bend * math.sin(math.pi * t) * ln
            pts.append((w + b, t * ln))
        for i in range(n - 1, 0, -1):
            t = i / n; w = math.sin(math.pi * t) ** 0.8 * wd; b = bend * math.sin(math.pi * t) * ln
            pts.append((-w + b, t * ln))
        return pts

    def scatter_rocks(self, role, n, r0, r1, s0, s1):
        for i in range(n):
            a = self.rr(0, math.tau); d = self.rr(r0, r1); s = self.rr(s0, s1)
            self.rock(role, s, (math.cos(a) * d, math.sin(a) * d * 0.7 + 2, s * 0.3), scale=(1, 1, self.rr(0.6, 1.3)))

# ------------------------------------------------------------------ the 18 centrepieces
def c_thunderbolt(K):   # Power Plant: a giant lightning-bolt monolith on a stone plinth, a floating Poké Ball
    K.cyl("Stone", 9, 10, 3, (0, 0, 0), n=8, smooth=False)
    bolt = [(-2, 0), (4, 0), (1, 10), (6.5, 10), (-1, 30), (1.5, 15), (-4, 15)]
    K.plate("Yellow", bolt, 3.2, (0, 0, 3))
    K.plate("Glow", [(x * 0.62 + 0.4, z * 0.9 + 1.2) for x, z in bolt], 3.6, (0, 0, 3))
    K.ball("Red", 5, (-11, 0, 22), scale=(1, 1, 1))
    K.ball("White", 5.05, (-11, 0, 22), scale=(1, 1, 0.5))
    K.torus("Ink", 5.05, 0.45, (-11, 0, 22), rot=(0, 0, 0), m=8)
    K.cyl("White", 1.5, 1.5, 0.8, (-11, -5.1, 22), rot=(math.pi / 2, 0, 0), n=20)
    K.torus("Ink", 1.5, 0.3, (-11, -5.4, 22), rot=(math.pi / 2, 0, 0), m=6)
    for i in range(6):   # pylons with glowing tops round the plinth
        a = i / 6 * math.tau; x, y = math.cos(a) * 14, math.sin(a) * 8 + 4
        h = K.rr(8, 14); K.cyl("Stone", 0.9, 0.6, h, (x, y, 0), n=6, smooth=False)
        K.ball("Glow", 1.1, (x, y, h), seg=10, ring=6)
    K.scatter_rocks("Rock", 10, 10, 20, 1.5, 3.5)

def c_psystrike(K):   # Cerulean Cave: purple crystal spires round a floating Shadow Ball with orbit rings
    for i in range(16):
        a = K.rr(0, math.tau); d = K.rr(3, 13); h = K.rr(8, 28) * (1.2 - d / 16)
        K.prism("Crystal" if i % 3 else "Glow", K.rr(1.2, 2.6), h, (math.cos(a) * d, math.sin(a) * d * 0.6 + 3, 0), rot=(K.rr(-0.3, 0.3), K.rr(-0.3, 0.3), K.rr(0, 3)))
    K.ball("Orb", 6, (0, 0, 26))
    K.torus("Ring", 9, 0.4, (0, 0, 26), rot=(1.1, 0.2, 0), m=6)
    K.torus("Ring", 10.5, 0.3, (0, 0, 26), rot=(-0.9, 0.5, 0), m=6)
    K.rock("Rock", 9, (0, 6, 0), scale=(1.6, 1, 0.5))

def c_eruption(K):   # a volcano with a glowing crater and lava streams
    K.cyl("Rock", 26, 6, 26, (0, 8, 0), n=24, smooth=False)
    K.cyl("Lava", 6.2, 4.5, 0.6, (0, 8, 25.6), n=24)
    for i in range(5):
        a = -math.pi / 2 + (i - 2) * 0.35
        K.tube("Lava", [(math.cos(a) * 6, 8 + math.sin(a) * 6, 25), (math.cos(a) * 13, 8 + math.sin(a) * 13, 17), (math.cos(a) * 21, 8 + math.sin(a) * 21, 6), (math.cos(a) * 26, 8 + math.sin(a) * 26, 0.5)], 1.0, radii=[1.3, 1.1, 0.9, 1.4])
    for i in range(10): K.ball("Smoke", K.rr(3, 5), (K.rr(-4, 4), 8 + K.rr(-3, 3), 30 + i * 2.5), seg=10, ring=6)
    K.scatter_rocks("Dark", 14, 14, 28, 1.5, 4)

def c_aeroblast(K):   # Whirl Islands: a rock sea-arch over a whirlpool, a giant silver feather
    K.torus("Rock", 14, 3.2, (0, 4, 0), rot=(math.pi / 2, 0, 0), arc=0.5, m=8, n=24)
    for i in range(5): K.torus("Water", 4 + i * 3.2, 0.7, (0, 4, 0.3 + i * 0.15), m=6)
    K.plate("Feather", K.leaf(30, 4.5, bend=0.05), 1.2, (8, 10, 0), rot=(0, -0.35, 0))
    K.tube("Shaft", [(8, 10, 0), (9, 10, 10), (12, 10, 25)], 0.45)
    K.plate("Blue", K.leaf(9, 3.2), 1.4, (-13, 8, 2), rot=(0, 0.4, 0))
    K.scatter_rocks("Rock", 10, 16, 26, 2, 5)

def c_blazekick(K):   # fire dojo gate: two pillars, crossbeams, flame crowns and braziers
    for sx in (-1, 1):
        K.cyl("Red", 1.6, 1.3, 22, (sx * 9, 0, 0), n=12)
        K.cyl("Stone", 2.4, 2.4, 1.6, (sx * 9, 0, 0), n=12)
        for k in range(3): K.plate("Flame" if k else "Glow", K.leaf(10 - k * 2.5, 2.4 - k * 0.5), 1, (sx * 9, -0.4 - k * 0.2, 22), rot=(0, (k - 1) * 0.35, 0))
        K.cyl("Stone", 2.6, 1.6, 2.5, (sx * 17, -2, 0), n=10); K.ball("Glow", 2.2, (sx * 17, -2, 3), seg=10, ring=6)
    K.box("Dark", (26, 2.6, 2), (0, 0, 20))
    K.box("Red", (22, 2, 1.4), (0, 0, 16))
    K.box("Gold", (5, 0.6, 3.5), (0, -1.4, 18))
    K.scatter_rocks("Stone", 8, 18, 26, 1.5, 3)

def c_dragonascent(K):   # Sky Pillar: a ruined tower, a green ring of dragon coils, floating meteor rocks
    for i in range(6):
        r = 6.5 - i * 0.6; h = 6
        K.cyl("Stone" if i % 2 == 0 else "Dark", r, r - 0.3, h, (0, 6, i * h), n=10, smooth=False)
        for k in range(10):
            a = k / 10 * math.tau
            if (k + i) % 3 == 0: K.box("Glow", (0.6, 0.6, 2.2), (math.cos(a) * (r - 0.1), 6 + math.sin(a) * (r - 0.1), i * h + 3), rot=(0, 0, a))
    pts = [(math.cos(t * 0.5) * (10 - t * 0.1), 6 + math.sin(t * 0.5) * (10 - t * 0.1), 4 + t * 1.6) for t in range(22)]
    K.tube("Green", pts, 1.5, radii=[0.6 + 0.4 * math.sin(i / 21 * math.pi) for i in range(22)])
    for p in pts[2::3]: K.torus("Yellow", 1.6, 0.35, p, rot=(math.pi / 2, 0, math.atan2(p[1] - 6, p[0])), m=6, n=16)
    for i in range(8): K.rock("Dark", K.rr(1.5, 3.5), (K.rr(-22, 22), K.rr(0, 15), K.rr(18, 40)))

def c_aurasphere(K):   # Tower of Mastery: a stepped tower crowned by a blue aura sphere
    for i in range(5):
        w = 12 - i * 2.1; K.box("Stone" if i % 2 == 0 else "Blue", (w, w, 4.5), (0, 6, 2.25 + i * 4.5))
        K.box("Gold", (w + 0.6, w + 0.6, 0.5), (0, 6, 4.5 + i * 4.5))
    K.cyl("Stone", 1.4, 1, 6, (0, 6, 22.5), n=8)
    K.ball("Aura", 4.5, (0, 6, 33))
    for a in (0.0, 1.2, 2.4): K.torus("Glow", 6.5, 0.25, (0, 6, 33), rot=(1.2, a, 0), m=6)
    for sx in (-1, 1):   # jackal-eared guardian stones
        K.box("Stone", (3, 3, 10), (sx * 14, 2, 5))
        K.plate("Dark", [(-1.5, 0), (1.5, 0), (0.6, 5)], 1.2, (sx * 14 - 0.8, 2, 10)); K.plate("Dark", [(-1.5, 0), (1.5, 0), (0.6, 5)], 1.2, (sx * 14 + 0.8, 2, 10))
        K.ball("Aura", 0.9, (sx * 14, 0.4, 8), seg=10, ring=6)

def c_roaroftime(K):   # Spear Pillar: a ring of broken columns, a floating diamond and a clock ring
    for i in range(10):
        a = i / 10 * math.tau; x, y = math.cos(a) * 15, math.sin(a) * 9 + 6; h = K.rr(6, 20)
        K.cyl("Marble", 1.4, 1.3, h, (x, y, 0), n=12)
        K.box("Marble", (3.4, 3.4, 1), (x, y, 0.5)); K.box("Marble", (3.2, 3.2, 0.8), (x, y, h))
        if i % 3 == 0: K.rock("Marble", 1.4, (x + 2, y - 1, 0.6))
    K.cyl("Marble", 13, 13, 0.8, (0, 6, 0), n=32)
    bm_d = bmesh.new(); bmesh.ops.create_cone(bm_d, cap_ends=True, segments=4, radius1=5, radius2=0, depth=8)
    bmesh.ops.translate(bm_d, vec=(0, 0, 4), verts=bm_d.verts)
    bm_d2 = bmesh.new(); bmesh.ops.create_cone(bm_d2, cap_ends=True, segments=4, radius1=5, radius2=0, depth=5); bmesh.ops.translate(bm_d2, vec=(0, 0, -2.5), verts=bm_d2.verts)
    for b in (bm_d, bm_d2): K._xf(b, (0, 6, 24)); K.obj("diamond", b, "Glow")
    K.torus("Steel", 13, 0.7, (0, 10, 24), rot=(math.pi / 2, 0, 0), m=8)
    for i in range(12):
        a = i / 12 * math.tau; K.box("Glow" if i % 3 == 0 else "Steel", (0.8, 0.8, 2.6), (math.cos(a) * 13, 10, 24 + math.sin(a) * 13), rot=(0, -a + math.pi / 2, 0))
    K.box("Steel", (0.5, 0.5, 9), (0, 9.5, 24 + 4.5)); K.box("Steel", (0.5, 0.5, 6), (2.5, 9.5, 24 + 1.5), rot=(0, -1.0, 0))

def c_drillrun(K):   # a giant drill bit bursting out of the ground, rails and rubble
    K.cyl("Steel", 7, 0.3, 28, (0, 6, 0), rot=(0.25, 0, 0.1), n=20)
    pts = [(math.cos(t * 0.7) * (7 - t * 0.24), 6 + math.sin(t * 0.7) * (7 - t * 0.24), t) for t in range(28)]
    K.tube("Dark", pts, 0.6)
    K.cyl("Red", 8, 8, 2, (0, 6, -0.5), n=20)
    for sx in (-1, 1): K.box("Dark", (0.5, 24, 0.6), (sx * 11 + sx * 2, 0, 0.3)), K.box("Dark", (0.5, 24, 0.6), (sx * 11 + sx * 4, 0, 0.3))
    for i in range(10): K.box("Brown", (5, 0.8, 0.4), (-13, -10 + i * 2.4, 0.2)); K.box("Brown", (5, 0.8, 0.4), (13, -10 + i * 2.4, 0.2))
    K.box("Brown", (4, 6, 3), (-13, 4, 2)); K.box("Brown", (4, 6, 3), (13, -4, 2))
    K.scatter_rocks("Rock", 20, 7, 22, 1.5, 4)

def c_boltstrike(K):   # Dragonspiral Tower: a dark spiral tower with a giant blue turbine
    for i in range(7):
        r = 7 - i * 0.55; K.cyl("Dark", r, r - 0.4, 4.5, (0, 6, i * 4.5), n=8, smooth=False)
        K.torus("Glow", r - 0.1, 0.22, (0, 6, i * 4.5 + 4.4), m=4, n=16)
    pts = [(math.cos(t * 0.45) * 8, 6 + math.sin(t * 0.45) * 8, t * 1.3) for t in range(24)]
    K.tube("Stone", pts, 0.9)
    K.cyl("Dark", 5, 5, 3.5, (0, 6, 34), rot=(math.pi / 2, 0, 0), n=24)
    K.torus("Glow", 5, 0.7, (0, 4.5, 35.7), rot=(math.pi / 2, 0, 0), m=8)
    K.torus("Glow", 2.6, 0.4, (0, 4.4, 35.7), rot=(math.pi / 2, 0, 0), m=6)
    for sx in (-1, 1): K.plate("Dark", [(0, 0), (12, 8), (10, 3), (14, 2), (9, -2), (11, -6), (0, -3)], 1.2, (sx * 4, 6, 28), rot=(0, 0, 0 if sx > 0 else math.pi))

def c_shuriken(K):   # a ninja pond: a giant spinning water shuriken over a pagoda
    for i in range(4):
        w = 12 - i * 2.4; z = i * 5
        K.box("Wood", (w * 0.6, w * 0.6, 4), (0, 8, z + 2))
        K.cyl("Roof", w * 0.75, w * 0.3, 1.8, (0, 8, z + 4), n=4, rot=(0, 0, math.pi / 4))
    K.cyl("Gold", 0.3, 0.05, 5, (0, 8, 21.8))
    K.plate("Water", K.star(4, 2.2, 10, math.pi / 4), 1.0, (0, 0, 32), rot=(0, 0.3, 0))
    K.plate("Glow", K.star(4, 1.0, 6.5, math.pi / 4), 1.4, (0, -0.1, 32), rot=(0, 0.3, 0))
    K.cyl("Water", 16, 16, 0.4, (0, 4, 0), n=32)
    for i in range(7): K.cyl("Lily", K.rr(1, 2), K.rr(1, 2), 0.5, (K.rr(-13, 13), K.rr(-6, 10), 0.3), n=10)

def c_geomancy(K):   # the tree of life: a wide trunk with branches carrying rainbow crystal leaves
    K.cyl("Bark", 4, 2.2, 16, (0, 8, 0), n=12)
    cols = ["L1", "L2", "L3", "L4", "L5"]
    for i in range(7):
        a = i / 7 * math.tau; L = K.rr(10, 15)
        end = (math.cos(a) * L, 8 + math.sin(a) * L * 0.5, 16 + K.rr(4, 12))
        K.tube("Bark", [(0, 8, 13), (end[0] * 0.5, 8 + (end[1] - 8) * 0.5, end[2] - 2), end], 1.1, radii=[1.4, 0.9, 0.5])
        for k in range(6): K.prism(cols[(i + k) % 5], K.rr(0.8, 1.6), K.rr(2.5, 5), (end[0] + K.rr(-3, 3), end[1] + K.rr(-2, 2), end[2] + K.rr(-2, 3)), rot=(K.rr(-0.6, 0.6), K.rr(-0.6, 0.6), 0))
    for i in range(6):
        a = i / 6 * math.tau; K.tube("Bark", [(0, 8, 1), (math.cos(a) * 5, 8 + math.sin(a) * 4, 0.5), (math.cos(a) * 9, 8 + math.sin(a) * 7, 0.2)], 0.9)
    K.cyl("Grass", 14, 14, 0.4, (0, 8, 0), n=24)

def c_shackle(K):   # an arrow shrine: giant arrows pinned in the ground round a shadow ring and a carved totem
    K.torus("Shadow", 11, 1.2, (0, 4, 0.1), m=6, scale=(1, 1, 0.2))
    for i in range(6):
        a = i / 6 * math.tau + 0.3; x, y = math.cos(a) * 11, 4 + math.sin(a) * 7
        tilt = (K.rr(-0.4, 0.4), K.rr(-0.4, 0.4), 0)
        K.cyl("Wood", 0.5, 0.5, 18, (x, y, -1), rot=tilt, n=8)
        top = Vector((x, y, -1)) + Matrix.Rotation(tilt[1], 3, "Y") @ Matrix.Rotation(tilt[0], 3, "X") @ Vector((0, 0, 18))
        for k in range(3): K.plate("Leaf", K.leaf(5, 1.3), 0.3, tuple(top - Vector((0, 0, 3.5))), rot=(tilt[0], tilt[1], k / 3 * math.tau))
    for i in range(4):   # totem
        K.cyl("Wood" if i % 2 else "Green", 3 - i * 0.3, 2.8 - i * 0.3, 5, (0, 8, i * 5), n=10)
        K.ball("Glow", 0.6, (-1.2, 8 - 2.8 + i * 0.3, i * 5 + 3), seg=8, ring=5); K.ball("Glow", 0.6, (1.2, 8 - 2.8 + i * 0.3, i * 5 + 3), seg=8, ring=5)
    for sx in (-1, 1): K.plate("Green", K.leaf(10, 3, bend=0.1 * sx), 0.6, (sx * 2.5, 8, 18), rot=(0, sx * 0.9, 0))

def c_prismlaser(K):   # Altar of the Sunne: a golden prism pyramid, an inverted one floating above, beams of light
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=4, radius1=14, radius2=0, depth=18); bmesh.ops.translate(bm, vec=(0, 0, 9), verts=bm.verts)
    K._xf(bm, (0, 8, 0), (0, 0, math.pi / 4)); K.obj("pyr", bm, "Gold")
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=4, radius1=7, radius2=0, depth=9); bmesh.ops.translate(bm, vec=(0, 0, -4.5), verts=bm.verts)
    K._xf(bm, (0, 8, 34), (0, 0, 0)); K.obj("pyr2", bm, "Prism")
    for i in range(8):
        a = i / 8 * math.tau; K.cyl("Beam", 0.35, 0.35, 30, (0, 8, 30), rot=(math.cos(a) * 1.1, math.sin(a) * 1.1, 0), n=6)
    for i in range(8): K.prism("Prism", K.rr(1, 2), K.rr(4, 9), (K.rr(-20, 20), K.rr(-4, 14), 0), rot=(K.rr(-0.3, 0.3), K.rr(-0.3, 0.3), 0), sides=4)

def c_pyroball(K):   # a stadium bowl with a giant flaming ball
    for i in range(4): K.torus("Stand" if i % 2 else "Red", 16 + i * 2.2, 1.4, (0, 10, 1.4 + i * 2.6), m=6, scale=(1, 0.75, 1))
    K.cyl("Grass", 15, 15, 0.4, (0, 10, 0), n=32)
    K.ball("White", 5, (0, 10, 18))
    for i in range(12):
        a = i / 12 * math.tau; K.ball("Dark", 1.4, (math.cos(a) * 4.4, 10 + math.sin(a) * 4.4, 18 + K.rr(-2, 2)), scale=(1, 1, 0.5), seg=8, ring=5)
    for k in range(5): K.plate("Flame" if k % 2 else "Glow", K.leaf(10, 3, bend=0.12 * (k - 2)), 1.2, (0, 10, 20), rot=(0, (k - 2) * 0.35, 0))
    for sx in (-1, 1): K.cyl("Steel", 0.5, 0.5, 26, (sx * 22, 14, 0), n=6), K.box("Glow", (5, 1, 3), (sx * 22, 14, 26))

def c_behemoth(K):   # the Crowned Sword: a giant blade in a stone pedestal, the crown floating above
    K.cyl("Stone", 9, 10, 4, (0, 6, 0), n=8, smooth=False)
    K.plate("Blade", [(-2.4, 0), (2.4, 0), (2.8, 24), (0, 29), (-2.8, 24)], 1.0, (0, 6, 1))
    K.plate("Glow", [(-0.5, 1), (0.5, 1), (0.5, 22), (-0.5, 22)], 1.3, (0, 6, 1))
    K.plate("Gold", [(-8, 0), (-5, 2), (5, 2), (8, 0), (5, -1.5), (-5, -1.5)], 2, (0, 6, 30))
    K.cyl("Red", 1, 1, 7, (0, 6, 31), n=8); K.ball("Gold", 1.6, (0, 6, 38.5))
    K.torus("Gold", 3.5, 0.5, (0, 6, 44), m=6)
    for i in range(8): a = i / 8 * math.tau; K.cyl("Gold", 0.4, 0.05, 3, (math.cos(a) * 3.5, 6 + math.sin(a) * 3.5, 44), n=6)
    for sx in (-1, 1):
        for k in range(3): K.plate("Gold" if k == 0 else "Red", K.leaf(12 - k * 2, 1.6), 0.6, (sx * 5, 6, 26 - k * 3), rot=(0, sx * (1.2 + k * 0.25), 0))

def c_makeitrain(K):   # Gholdengo's vault: coin piles, a giant standing coin, a chest
    for i in range(14):
        x, y = K.rr(-18, 18), K.rr(-4, 14)
        for k in range(int(K.rr(3, 12))): K.cyl("Gold", 1.6, 1.6, 0.45, (x + K.rr(-0.2, 0.2), y + K.rr(-0.2, 0.2), k * 0.45), n=16)
    K.cyl("Gold", 11, 11, 2, (0, 8, 13), rot=(math.pi / 2, 0, 0), n=40)
    K.torus("Glow", 10, 0.6, (0, 6.9, 13), rot=(math.pi / 2, 0, 0), m=6)
    K.plate("Glow", K.star(5, 2.6, 6, math.pi / 2), 2.6, (0, 7, 13))
    K.box("Wood", (8, 5, 4), (-15, 0, 2)); K.box("Gold", (8.4, 5.4, 0.8), (-15, 0, 4))
    K.cyl("Wood", 2.5, 2.5, 8, (-19, 0, 4), rot=(0, math.pi / 2, 0), n=16)
    for i in range(30): K.cyl("Gold", 1.2, 1.2, 0.3, (K.rr(-20, 20), K.rr(-6, 12), K.rr(4, 30)), rot=(K.rr(0, 3), K.rr(0, 3), 0), n=12)

def c_collision(K):   # Area Zero: a red rock crater rim with a huge terastal crystal and a wheel-like ring
    for i in range(18):
        a = i / 18 * math.tau; d = 15 + K.rr(-1, 2)
        K.prism("Rock", K.rr(1.8, 3.2), K.rr(5, 14), (math.cos(a) * d, 6 + math.sin(a) * d * 0.7, 0), rot=(math.sin(a) * 0.4, -math.cos(a) * 0.4, 0), sides=5, tip=0.5)
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=7); K._xf(bm, (0, 6, 16), scale=(1, 1, 1.6)); K.obj("tera", bm, "Tera")
    K.torus("Gold", 11, 0.9, (0, 6, 16), rot=(math.pi / 2, 0, 0), m=8)
    for i in range(6): a = i / 6 * math.tau; K.cyl("Red", 0.5, 0.5, 10.5, (0, 6, 16), rot=(0, a, 0), n=6)
    K.cyl("Lava", 13, 13, 0.3, (0, 6, 0), n=32)

W = ("#ffffff",); GOLD = ("#f2c14a", {"metal": 0.7, "rough": 0.3})
def g(c, e=2.0): return (c, {"emit": e})
PKD = {
    "pk_thunderbolt": (c_thunderbolt, {"Stone": "#6a6458", "Yellow": "#ffd23d", "Glow": g("#fff27a", 3), "Red": "#e8302a", "White": "#f8f8f8", "Ink": "#1a1a1a", "Rock": "#4a4438"}),
    "pk_psystrike": (c_psystrike, {"Crystal": "#8a5ac8", "Glow": g("#c86aff", 2.5), "Orb": g("#5a1a8a", 1.4), "Ring": g("#ff9aff", 2.5), "Rock": "#3a2a4a"}),
    "pk_eruption": (c_eruption, {"Rock": "#3a2620", "Lava": g("#ff5a1a", 3), "Smoke": "#4a3a34", "Dark": "#24160f"}),
    "pk_aeroblast": (c_aeroblast, {"Rock": "#5a6a7a", "Water": g("#5ad8ff", 1.2), "Feather": "#eef2fa", "Shaft": "#c8d0e0", "Blue": "#3a5aa8"}),
    "pk_blazekick": (c_blazekick, {"Red": "#c8302a", "Stone": "#5a4a40", "Flame": g("#ff7a2a", 2.5), "Glow": g("#ffd23d", 3), "Dark": "#2a1a14", "Gold": GOLD}),
    "pk_dragonascent": (c_dragonascent, {"Stone": "#6a7a6a", "Dark": "#2a3430", "Glow": g("#6affb0", 2.5), "Green": "#2a9a5a", "Yellow": g("#ffd23d", 1.5)}),
    "pk_aurasphere": (c_aurasphere, {"Stone": "#6a6a78", "Blue": "#3a5aa8", "Gold": GOLD, "Aura": g("#5a9aff", 3), "Glow": g("#bfe0ff", 2.5), "Dark": "#1a2240"}),
    "pk_roaroftime": (c_roaroftime, {"Marble": "#d8dce6", "Glow": g("#6ad8ff", 3), "Steel": "#4a6ac8"}),
    "pk_drillrun": (c_drillrun, {"Steel": ("#b8b0a8", {"metal": 0.8, "rough": 0.3}), "Dark": "#3a3434", "Red": "#c8302a", "Brown": "#6a4a2a", "Rock": "#7a6a5a"}),
    "pk_boltstrike": (c_boltstrike, {"Dark": "#22222a", "Glow": g("#4ab8ff", 3), "Stone": "#4a4a54"}),
    "pk_shuriken": (c_shuriken, {"Wood": "#6a3a2a", "Roof": "#2a3a5a", "Gold": GOLD, "Water": ("#3ab8ff", {"emit": 0.6}), "Glow": g("#bff0ff", 3), "Lily": "#3a8a4a"}),
    "pk_geomancy": (c_geomancy, {"Bark": "#2a2a3a", "L1": g("#ff6a6a", 2), "L2": g("#ffd23d", 2), "L3": g("#6aff8a", 2), "L4": g("#6ad8ff", 2), "L5": g("#d08aff", 2), "Grass": "#2a5a3a"}),
    "pk_shackle": (c_shackle, {"Shadow": g("#2a0a3a", 0.6), "Wood": "#6a4a2a", "Leaf": "#7ad06a", "Green": "#3a6a3a", "Glow": g("#ff6a3a", 2.5)}),
    "pk_prismlaser": (c_prismlaser, {"Gold": GOLD, "Prism": g("#fff6c8", 1.4), "Beam": g("#fff27a", 3)}),
    "pk_pyroball": (c_pyroball, {"Stand": "#4a4a58", "Red": "#c8302a", "Grass": "#3a8a3a", "White": "#f8f8f8", "Dark": "#1a1a1a", "Flame": g("#ff5a1a", 2.5), "Glow": g("#ffd23d", 3), "Steel": "#6a6a74"}),
    "pk_behemoth": (c_behemoth, {"Stone": "#5a5a64", "Blade": ("#dfe6f2", {"metal": 0.9, "rough": 0.2}), "Glow": g("#6ac8ff", 3), "Gold": GOLD, "Red": "#b8302a"}),
    "pk_makeitrain": (c_makeitrain, {"Gold": GOLD, "Glow": g("#ffe27a", 2.5), "Wood": "#5a3a1a"}),
    "pk_collision": (c_collision, {"Rock": "#8a3a2a", "Tera": g("#a0f0ff", 1.6), "Gold": GOLD, "Red": "#e0302a", "Lava": g("#ff6a2a", 1.2)}),
}

def pkd_scene():
    s = bpy.data.scenes.get(PKD_SCN) or bpy.data.scenes.new(PKD_SCN); bpy.context.window.scene = s; return s

def pkd_clear():
    s = pkd_scene()
    for o in list(s.objects): bpy.data.objects.remove(o)
    for blk in (bpy.data.meshes, bpy.data.curves):
        for d in list(blk):
            if d.users == 0: blk.remove(d)

def pkd_build(did, ox=0.0):
    fn, pal = PKD[did]; K = PkdKit(did, pal, ox); fn(K)
    root = bpy.data.objects.new("pkd_" + did[3:], None); bpy.context.scene.collection.objects.link(root); root.location.x = ox
    groups = {}
    for ob in K.obs: groups.setdefault(ob.data.materials[0].name, []).append(ob)
    for mname, obs in groups.items():
        bm = bmesh.new()
        for ob in obs:
            me = ob.data.copy(); me.transform(Matrix.Translation((-ox, 0, 0))); bm.from_mesh(me); bpy.data.meshes.remove(me)
        me = bpy.data.meshes.new(mname); bm.to_mesh(me); bm.free(); me.materials.append(bpy.data.materials[mname])
        o = bpy.data.objects.new(mname.replace(".", "_"), me); bpy.context.scene.collection.objects.link(o); o.parent = root
        for ob in obs: bpy.data.objects.remove(ob)
    return root

def pkd_preview(ids=None, gap=70):
    pkd_clear(); ids = ids or list(PKD)
    for i, d in enumerate(ids): pkd_build(d, (i - (len(ids) - 1) / 2) * gap)

def pkd_build_all(): pkd_preview(list(PKD))

def pkd_export(folder):
    s = pkd_scene()
    roots = [o for o in s.objects if o.type == "EMPTY" and o.name.startswith("pkd_")]
    for r in roots: r.location.x = 0.0
    for o in s.objects: o.select_set(o in roots or o.parent in roots)
    path = os.path.join(folder, "domain_poke.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, use_active_scene=True, export_apply=True, export_yup=True, export_meshopt_compression_enable=True)
    print("exported", path, os.path.getsize(path), "bytes"); return path
