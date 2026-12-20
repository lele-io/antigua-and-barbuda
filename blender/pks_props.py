# Pokémon Season props (original designs, chunky toy style, vertex colours, no textures). Run HEADLESS in its own Blender:
#   blender -b --factory-startup -P blender/pks_props.py -- public/models/pks_props.glb
# One object per prop, named like src/events/pokemon-season/world.js asks for it (Blender metres, front towards -Y = three.js +Z,
# origin = ground centre). A part that should glow goes in a second object "<Name>Glow". Globals are prefixed pkp_ / PKP_.
import bpy, bmesh, math, random, sys
from mathutils import Matrix, Vector, Euler

def pkp_lin(h):
    h = h.lstrip("#"); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]

class PKP:   # collects coloured parts into one mesh; colour runs from `color` at the bottom of a part to `top` at its top
    def __init__(s): s.bm = bmesh.new(); s.col = s.bm.loops.layers.float_color.new("Color")
    def add(s, make, color, at=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), top=None, bevel=0.0, noise=0.0, seed=1):
        b = bmesh.new(); make(b)
        if bevel: bmesh.ops.bevel(b, geom=[e for e in b.edges if e.calc_face_angle(0) > 0.6], offset=bevel, segments=1, affect="EDGES")
        if noise:
            r = random.Random(seed)
            for v in b.verts: v.co += Vector((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-1, 1))) * noise
        zs = [v.co.z for v in b.verts]; z0, z1 = min(zs), max(zs); a, t = pkp_lin(color), pkp_lin(top or color)
        m = Matrix.LocRotScale(Vector(at), Euler(rot), Vector(scale)); vm = {}
        for v in b.verts: vm[v] = s.bm.verts.new(m @ v.co)
        for f in b.faces:
            try: n = s.bm.faces.new([vm[v] for v in f.verts])
            except ValueError: continue
            for l, o in zip(n.loops, f.loops):
                k = (o.vert.co.z - z0) / ((z1 - z0) or 1); l[s.col] = [a[i] + (t[i] - a[i]) * k for i in range(3)] + [1]
        b.free()
    def done(s, name):
        bmesh.ops.recalc_face_normals(s.bm, faces=s.bm.faces); me = bpy.data.meshes.new(name); s.bm.to_mesh(me); s.bm.free()
        me.color_attributes.active_color_index = 0; me.materials.append(pkp_mat())
        o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o

def pkp_mat():
    m = bpy.data.materials.get("pks_vc")
    if not m:
        m = bpy.data.materials.new("pks_vc"); m.use_nodes = True; nt = m.node_tree; a = nt.nodes.new("ShaderNodeVertexColor"); a.layer_name = "Color"
        b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"); nt.links.new(a.outputs["Color"], b.inputs["Base Color"])
    return m

box = lambda x, y, z: (lambda b: (bmesh.ops.create_cube(b, size=1), bmesh.ops.scale(b, vec=(x, y, z), verts=b.verts)))
cyl = lambda r0, r1, h, n=10: (lambda b: bmesh.ops.create_cone(b, cap_ends=True, segments=n, radius1=r0, radius2=r1, depth=h))
ball = lambda r, u=12, v=8: (lambda b: bmesh.ops.create_uvsphere(b, u_segments=u, v_segments=v, radius=r))
ico = lambda r, sub=1: (lambda b: bmesh.ops.create_icosphere(b, subdivisions=sub, radius=r))
def half(r, u=16, v=6, up=True):   # dome (upper or lower hemisphere), closed
    def f(b):
        bmesh.ops.create_uvsphere(b, u_segments=u, v_segments=v * 2, radius=r)
        bmesh.ops.delete(b, geom=[x for x in b.verts if (x.co.z < -1e-4 if up else x.co.z > 1e-4)], context="VERTS")
        bmesh.ops.holes_fill(b, edges=b.edges, sides=0)
    return f
def prism(pts, d):   # outline in x-z, depth along y
    def f(b):
        a = [b.verts.new((x, -d / 2, z)) for x, z in pts]; c = [b.verts.new((x, d / 2, z)) for x, z in pts]; b.faces.new(a); b.faces.new(c[::-1]); n = len(pts)
        for i in range(n): b.faces.new((a[i], c[i], c[(i + 1) % n], a[(i + 1) % n]))
    return f

# a Poké Ball badge (front facing -Y): red top, white bottom, dark band + button. r = radius, depth = thickness
def pkp_badge(s, at, r, depth=0.12, rot=(math.pi / 2, 0, 0)):
    s.add(half(r, 16, 4, True), "#e8303a", at, rot, (1, 1, depth / r)); s.add(half(r, 16, 4, False), "#f4f2ec", at, rot, (1, 1, depth / r))
    s.add(box(r * 2.02, depth * 1.05, r * 0.16), "#22232e", at)
    s.add(cyl(r * 0.3, r * 0.3, depth * 1.4, 14), "#22232e", at, rot); s.add(cyl(r * 0.19, r * 0.19, depth * 1.6, 14), "#ffffff", at, rot)

# ---------------- hub
def pkp_mart():
    s = PKP(); wall, trim, roof = "#f4ecd8", "#3a7ad8", "#2f62c0"
    s.add(box(7.2, 4.6, 0.4), "#c8c0b0", (0, 0.4, 0.2), bevel=0.06)                                  # plinth
    s.add(box(7, 4.2, 3.4), wall, (0, 0.6, 2.1), bevel=0.08, top="#fffaf0")                         # walls
    s.add(box(7.1, 4.3, 0.35), trim, (0, 0.6, 0.55))                                                 # skirting
    s.add(prism([(-4, 0), (4, 0), (0, 1.9)], 5.2), roof, (0, 0.6, 3.75), top="#4a86e8", bevel=0.05)  # gable roof
    s.add(box(8.2, 5.4, 0.25), "#25468a", (0, 0.6, 3.75))                                             # eave
    s.add(box(5.6, 0.2, 2.3), "#2a2c38", (0, -1.52, 1.9))                                             # open shop front
    for i in range(7):                                                                                # striped awning
        s.add(box(1.0, 1.6, 0.14), "#e8303a" if i % 2 else "#ffffff", (-3 + i, -2.2, 3.15), (-0.35, 0, 0))
    s.add(box(6.2, 1.1, 1.05), "#c99a5e", (0, -2.1, 0.52), bevel=0.06, top="#e0b47a")              # counter
    s.add(box(6.3, 1.2, 0.12), "#8a5a34", (0, -2.1, 1.08))
    for i in range(5):                                                                                # balls on the counter
        c = ["#e8303a", "#3a7ad8", "#f0c020", "#8a3ad8", "#e8303a"][i]
        s.add(half(0.28, 12, 4, True), c, (-2.2 + i * 1.1, -2.2, 1.42)); s.add(half(0.28, 12, 4, False), "#f4f2ec", (-2.2 + i * 1.1, -2.2, 1.42))
        s.add(cyl(0.29, 0.29, 0.06, 12), "#22232e", (-2.2 + i * 1.1, -2.2, 1.42))
    for x in (-2.5, -1.1, 1.1, 2.5):                                                                  # shelves inside
        for z in (1.3, 2.0, 2.6): s.add(box(1.1, 0.5, 0.08), "#b98a54", (x, -1.2, z))
    pkp_badge(s, (0, -1.7, 5.0), 0.95, 0.2)                                                           # big ball sign on the gable
    s.add(box(3.6, 0.2, 0.7), trim, (0, -1.5, 4.0), bevel=0.04)                                       # name board
    for e in (-1, 1): s.add(box(0.35, 0.35, 3.4), trim, (e * 3.4, -1.55, 2.1), bevel=0.05)           # corner posts
    for e in (-1, 1): s.add(cyl(0.5, 0.42, 0.8, 10), "#c98a4a", (e * 4.3, -2.4, 0.4), top="#e0a860"); s.add(ico(0.5, 1), "#4ab83a", (e * 4.3, -2.4, 1.05), top="#7ad85a")
    s.done("pkMart")

def pkp_dex():
    s = PKP(); red, dk = "#d8283a", "#8a1424"
    s.add(box(0.35, 0.35, 1.6), "#3a3a48", (-1.1, 0.3, 0.8)); s.add(box(0.35, 0.35, 1.6), "#3a3a48", (1.1, 0.3, 0.8))
    s.add(box(3.2, 1.2, 0.3), "#4a4a5a", (0, 0.3, 0.15), bevel=0.06)
    s.add(box(3.4, 0.6, 3.6), red, (0, 0.3, 3.2), bevel=0.18, top="#f04050")                        # body
    s.add(box(3.0, 0.1, 0.18), dk, (0, -0.02, 4.25))                                                  # top split line
    s.add(cyl(0.18, 0.18, 3.6, 10), dk, (1.75, 0.3, 3.2))                                             # hinge
    s.add(box(2.6, 0.12, 1.7), "#2a2c38", (0, -0.03, 2.65), bevel=0.06)                               # screen frame
    s.add(cyl(0.5, 0.5, 0.2, 20), "#ffffff", (-1.05, -0.05, 4.55), (math.pi / 2, 0, 0))              # big lens ring
    for x, c in ((0.0, "#e8303a"), (0.4, "#f0c020"), (0.8, "#3ad860")): s.add(cyl(0.13, 0.13, 0.16, 10), c, (x, -0.03, 4.7), (math.pi / 2, 0, 0))
    for i in range(4): s.add(box(0.5, 0.1, 0.22), "#22232e", (-1.0 + i * 0.66, -0.03, 1.55), bevel=0.04)   # buttons
    s.done("pkDex")
    g = PKP(); g.add(cyl(0.38, 0.38, 0.24, 20), "#4ac8ff", (-1.05, -0.08, 4.55), (math.pi / 2, 0, 0)); g.add(box(2.3, 0.08, 1.4), "#8ae8ff", (0, -0.1, 2.65)); g.done("pkDexGlow")

def pkp_chest():
    s = PKP(); s.add(box(1.6, 1.1, 0.9), "#b8642a", (0, 0, 0.45), bevel=0.05, top="#d8843a")
    for x in (-0.6, 0.6): s.add(box(0.16, 1.14, 0.94), "#f0c020", (x, 0, 0.47))
    s.add(box(0.36, 0.1, 0.4), "#f0c020", (0, -0.58, 0.72)); s.done("pkChest")
    s = PKP()   # lid: origin on the back hinge (y = +0.55, z = 0.9)
    s.add(prism([(-0.8, 0), (0.8, 0), (0.8, 0.25), (0.55, 0.45), (-0.55, 0.45), (-0.8, 0.25)], 1.12), "#e8303a", (0, -0.55, 0), (0, 0, 0), top="#ff5a60", bevel=0.03)
    for x in (-0.6, 0.6): s.add(box(0.16, 1.16, 0.5), "#f0c020", (x, -0.55, 0.22))
    s.done("pkChestLid")

def pkp_train():
    s = PKP(); s.add(cyl(2.2, 2.3, 0.3, 20), "#c8b89a", (0, 0, 0.15), top="#e8dcc0")                   # stand platform
    s.add(cyl(1.6, 1.6, 0.05, 20), "#ffffff", (0, 0, 0.32)); s.add(cyl(1.3, 1.3, 0.06, 20), "#e8303a", (0, 0, 0.33))
    for i in range(10):
        a = i / 10 * math.tau
        if abs(math.sin(a)) > 0.9 and math.sin(a) < 0: continue   # gap at the front... facing the target (−Y)
        s.add(box(0.12, 0.12, 0.9), "#8a5a34", (math.cos(a) * 2.1, math.sin(a) * 2.1, 0.75))
    s.done("pkStand")
    s = PKP(); s.add(box(0.35, 0.35, 1.9), "#8a5a34", (0, 0, 0.95), top="#a87a4a"); s.add(box(1.4, 0.8, 0.2), "#6a4426", (0, 0, 0.1))
    for e in (-1, 1): s.add(box(0.14, 0.14, 1.2), "#7a4e2c", (e * 0.5, 0.25, 0.5), (0.5, e * 0.5, 0))
    s.add(cyl(1.35, 1.35, 0.22, 28), "#f4f2ec", (0, 0, 2.4), (math.pi / 2, 0, 0))                     # white back disc
    s.add(cyl(1.42, 1.42, 0.16, 28), "#22232e", (0, 0.04, 2.4), (math.pi / 2, 0, 0))
    s.add(cyl(0.62, 0.62, 0.3, 24), "#f4f2ec", (0, -0.02, 2.4), (math.pi / 2, 0, 0))
    s.done("pkDummy")
    s = PKP(); s.add(cyl(1.05, 1.05, 0.26, 28), "#ffffff", (0, -0.01, 2.4), (math.pi / 2, 0, 0)); s.add(cyl(0.28, 0.28, 0.36, 18), "#ffffff", (0, -0.03, 2.4), (math.pi / 2, 0, 0))
    s.done("pkDummyTint")   # tinted with your best target's colour at runtime

def pkp_gate():
    s = PKP(); st, dk = "#8e8a98", "#6a6676"
    s.add(box(3.6, 3.6, 1.0), dk, (0, 0, 0.5), bevel=0.12)
    for k in range(7):
        w = 2.7 - (k % 2) * 0.18; s.add(box(w, w, 2.0), st if k % 2 else "#a29eac", (0, 0, 1.0 + k * 2.0 + 0.1), bevel=0.1, noise=0.04, seed=k, top="#b4b0bd")
    s.add(box(3.4, 3.4, 0.6), dk, (0, 0, 15.3), bevel=0.1)
    s.add(prism([(-1.7, 0), (1.7, 0), (0, 1.4)], 3.4), dk, (0, 0, 15.6))
    s.done("pkGate")
    g = PKP(); g.add(box(1.6, 1.6, 1.6), "#ffffff", (0, 0, 16.9), (0.6, 0.6, 0)); g.add(box(3.0, 0.2, 0.3), "#ffffff", (0, -1.75, 14.6)); g.done("pkGateGlow")   # tinted per area

def pkp_ranch():
    s = PKP(); red, wh = "#c8332b", "#fff4e4"
    s.add(box(6, 5, 3.6), red, (0, 0, 1.8), bevel=0.06, top="#d8443a")
    s.add(prism([(-3.4, 0), (3.4, 0), (2.4, 1.6), (0, 2.6), (-2.4, 1.6)], 5.6), "#5a3a30", (0, 0, 3.6), top="#7a4a3a")
    s.add(box(2.6, 0.15, 2.6), "#7a2a24", (0, -2.52, 1.3))
    for d in (1, -1): s.add(box(0.18, 0.16, 3.5), wh, (0, -2.6, 1.3), (0, d * 0.78, 0))
    s.add(box(2.8, 0.18, 0.18), wh, (0, -2.6, 2.65)); s.add(box(0.18, 0.18, 2.7), wh, (-1.35, -2.6, 1.3)); s.add(box(0.18, 0.18, 2.7), wh, (1.35, -2.6, 1.3))
    s.add(box(1.0, 0.15, 1.0), "#fff6c8", (0, -2.52, 4.6)); s.add(box(1.2, 0.18, 0.12), wh, (0, -2.6, 4.6)); s.add(box(0.12, 0.18, 1.2), wh, (0, -2.6, 4.6))
    for e in (-1, 1): s.add(box(0.2, 5.1, 3.6), wh, (e * 3.0, 0, 1.8))
    s.add(cyl(1.1, 1.1, 5.2, 14), "#b8b8c0", (4.5, 1.2, 2.6), top="#d8d8e0"); s.add(half(1.12, 14, 4, True), "#e8303a", (4.5, 1.2, 5.2))   # silo
    s.done("pkBarn")
    s = PKP()   # fence bay 2.5 m along X
    for x in (-1.25, 1.25): s.add(box(0.26, 0.26, 1.35), "#8a5a34", (x, 0, 0.67), top="#a87a4a"); s.add(cyl(0.18, 0.02, 0.2, 4), "#8a5a34", (x, 0, 1.45), (0, 0, math.pi / 4))
    for z in (0.5, 1.0): s.add(box(2.6, 0.12, 0.2), "#c89a5a", (0, -0.1, z), bevel=0.02)
    s.done("pkFence")
    s = PKP(); s.add(box(3, 1, 0.6), "#8a5a34", (0, 0, 0.3), bevel=0.04); s.add(box(2.7, 0.75, 0.1), "#4ab0ff", (0, 0, 0.56)); s.done("pkTrough")
    s = PKP()   # ranch sign: two posts + board with a ball
    for x in (-2.2, 2.2): s.add(box(0.26, 0.26, 2.8), "#8a5a34", (x, 0, 1.4))
    s.add(box(5, 0.22, 1.3), "#ffe0a0", (0, 0, 2.3), bevel=0.06, top="#fff0c0"); pkp_badge(s, (-1.7, -0.14, 2.3), 0.42, 0.1)
    s.done("pkSign")
    s = PKP(); s.add(box(0.2, 0.2, 3.2), "#2a2c38", (0, 0, 1.6)); s.add(box(0.6, 0.6, 0.15), "#2a2c38", (0, 0, 3.25)); s.add(box(0.7, 0.7, 0.12), "#2a2c38", (0, 0, 0.06)); s.done("pkLamp")
    g = PKP(); g.add(box(0.42, 0.42, 0.5), "#fff0b0", (0, 0, 2.95)); g.done("pkLampGlow")

# ---------------- biome kit (one object per kind; "<kind>Glow" = glowing part)
def pkp_tree(name, leaf, leaf2, trunk="#7a5030", h=1.0, seed=1):
    s = PKP(); r = random.Random(seed)
    s.add(cyl(0.32, 0.22, 2.2 * h, 7), trunk, (0, 0, 1.1 * h), top="#9a6a40")
    for e in (-1, 1): s.add(cyl(0.12, 0.07, 0.9, 5), trunk, (e * 0.4, 0, 1.7 * h), (0, e * 0.8, 0))
    for i, (x, y, z, rr) in enumerate(((0, 0, 2.9, 1.5), (0.8, 0.2, 2.5, 1.0), (-0.75, -0.2, 2.6, 1.05), (0.1, 0.5, 3.6, 1.0), (-0.2, -0.5, 3.4, 0.9))):
        s.add(ico(rr, 1), leaf, (x, y, z * h), noise=0.08, seed=seed + i, top=leaf2)
    s.done(name)
def pkp_pine(name, c, c2, snow=None, seed=1):
    s = PKP(); s.add(cyl(0.28, 0.2, 1.4, 6), "#6a4428", (0, 0, 0.7))
    for i, (z, r) in enumerate(((1.6, 1.9), (2.8, 1.45), (3.9, 1.0), (4.8, 0.55))):
        s.add(cyl(r, 0.05, 1.7, 7), c, (0, 0, z), top=c2, noise=0.04, seed=seed + i)
        if snow: s.add(cyl(r * 0.7, 0.04, 0.6, 7), snow, (0, 0, z + 0.55))
    s.done(name)
def pkp_kit():
    pkp_tree("kTree", "#4ab83a", "#8ae05a", seed=2); pkp_tree("kTreeDark", "#257a30", "#3fa04a", "#5e3e24", 1.25, seed=5)
    pkp_pine("kPine", "#2a7a3a", "#4aa85a", seed=3); pkp_pine("kPineSnow", "#3a7a5a", "#5a9a7a", "#f4f8ff", seed=4); pkp_pine("kPineGhost", "#2a2238", "#4a3a62", seed=6)
    s = PKP(); s.add(cyl(0.18, 0.12, 3.6, 6), "#a87a48", (0.3, 0, 1.8), (0, 0.12, 0), top="#c89a68")   # palm
    for i in range(7): a = i / 7 * math.tau; s.add(box(2.2, 0.55, 0.08), "#3ab84a", (0.55 + math.cos(a) * 1.0, math.sin(a) * 1.0, 3.6), (0, 0.35, a), top="#7ae07a")
    for i in range(3): s.add(ball(0.22, 8, 6), "#7a4a22", (0.5 + math.cos(i * 2.1) * 0.25, math.sin(i * 2.1) * 0.25, 3.45))
    s.done("kPalm")
    s = PKP(); s.add(cyl(0.22, 0.16, 3.0, 6), "#7a5030", (0, 0, 1.5))   # acacia
    for e in (-1, 1): s.add(cyl(0.12, 0.08, 1.6, 5), "#7a5030", (e * 0.6, 0, 2.9), (0, e * 0.7, 0))
    s.add(cyl(2.8, 2.4, 0.55, 9), "#7a9a3a", (0, 0, 3.6), top="#a8c04a", noise=0.1, seed=7); s.done("kAcacia")
    s = PKP(); [s.add(ico(r, 1), "#3aa83a", (x, y, r * 0.7), noise=0.06, seed=i, top="#7ad85a") for i, (x, y, r) in enumerate(((0, 0, 0.9), (0.7, 0.3, 0.6), (-0.6, -0.2, 0.65)))]; s.done("kBush")
    s = PKP(); [s.add(ico(r, 1), "#9ab04a", (x, y, r * 0.6), noise=0.06, seed=i + 9, top="#c8d86a") for i, (x, y, r) in enumerate(((0, 0, 0.8), (0.6, 0.3, 0.5)))]; s.done("kBushDry")
    s = PKP(); r = random.Random(11)   # flower clump
    for i in range(7):
        x, y = r.uniform(-0.6, 0.6), r.uniform(-0.6, 0.6); h = r.uniform(0.35, 0.65); c = ["#ff6a8a", "#ffd83a", "#ffffff", "#ff9ad0"][i % 4]
        s.add(box(0.05, 0.05, h), "#3a8a3a", (x, y, h / 2)); s.add(ico(0.13, 1), c, (x, y, h + 0.05), (0, 0, 0), (1, 1, 0.6)); s.add(ball(0.05, 6, 4), "#ffd23d", (x, y, h + 0.12))
    for i in range(5): s.add(cyl(0.12, 0.0, 0.4, 4), "#4ab83a", (r.uniform(-0.7, 0.7), r.uniform(-0.7, 0.7), 0.2))
    s.done("kFlowers")
    s = PKP(); s.add(ico(1, 1), "#a8a8b0", (0, 0, 0.45), scale=(1.1, 0.9, 0.7), noise=0.12, seed=3, top="#c8c8d0"); s.add(ico(0.5, 1), "#9a9aa4", (0.8, 0.3, 0.3), noise=0.08, seed=4); s.done("kRock")
    for nm, c, c2 in (("kBoulder", "#5a5468", "#7a7488"), ("kBoulderLava", "#2e2424", "#4a3430"), ("kBoulderSnow", "#c8d8e8", "#f4f8ff"), ("kBoulderVoid", "#2a2a3a", "#4a3a6a")):
        s = PKP(); s.add(box(1.8, 1.5, 1.4), c, (0, 0, 0.7), bevel=0.18, noise=0.1, seed=len(nm), top=c2); s.add(box(1.0, 0.9, 0.8), c, (0.5, 0.2, 1.6), (0.2, 0.1, 0.4), bevel=0.12, top=c2); s.done(nm)
    for nm, c, c2 in (("kCrystal", "#8a6aff", "#c8b0ff"), ("kCrystalPink", "#ff6ad5", "#ffc0f0")):
        s = PKP(); s.add(ico(0.6, 1), "#4a4458", (0, 0, 0.2), scale=(1.2, 1.2, 0.5), noise=0.06); s.done(nm)
        g = PKP()
        for i, (x, y, h, a) in enumerate(((0, 0, 2.2, 0), (0.5, 0.2, 1.3, 0.5), (-0.45, 0.1, 1.5, -0.45), (0.1, -0.45, 1.0, 0.3))):
            g.add(cyl(0.3, 0.0, h, 6), c, (x, y, h / 2 + 0.1), (a * 0.6, a, 0), top=c2)
        g.done(nm + "Glow")
    for nm, cap, dot in (("kMush", "#e8303a", "#ffffff"), ("kMushBlue", "#4ab0ff", "#e0f6ff")):
        s = PKP(); s.add(cyl(0.22, 0.28, 0.9, 8), "#f2e8d0", (0, 0, 0.45)); s.add(half(0.85, 12, 4, True), cap, (0, 0, 0.85), scale=(1, 1, 0.65))
        for i in range(5): a = i / 5 * math.tau; s.add(ball(0.12, 6, 4), dot, (math.cos(a) * 0.5, math.sin(a) * 0.5, 1.15))
        s.done(nm)
    s = PKP(); s.add(cyl(1.6, 0.6, 1.4, 8), "#3a2622", (0, 0, 0.7), noise=0.08, top="#5a3a2a"); s.done("kVent")
    g = PKP(); g.add(cyl(0.6, 0.62, 0.12, 8), "#ff6a1a", (0, 0, 1.42)); g.add(ico(0.35, 1), "#ffb03a", (0.2, 0, 1.7)); g.done("kVentGlow")
    s = PKP(); s.add(box(0.4, 0.4, 6), "#5a6070", (0, 0, 3)); s.add(box(2.8, 0.3, 0.3), "#5a6070", (0, 0, 5.6))   # power pylon
    for e in (-1, 1): s.add(box(0.14, 0.14, 2.4), "#4a5060", (e * 0.5, 0, 1.0), (0, e * 0.25, 0))
    s.done("kPylon"); g = PKP(); [g.add(cyl(0.16, 0.16, 0.4, 8), "#ffe86a", (x, 0, 5.85)) for x in (-1.2, 0, 1.2)]; g.done("kPylonGlow")
    s = PKP(); s.add(cyl(0.8, 0.8, 0.3, 10), "#4a5060", (0, 0, 0.15)); [s.add(cyl(0.6, 0.6, 0.18, 12), "#b87a3a" if i % 2 else "#8a90a0", (0, 0, 0.45 + i * 0.22)) for i in range(7)]; s.done("kCoil")
    g = PKP(); g.add(ico(0.45, 1), "#6ac8ff", (0, 0, 2.2)); g.done("kCoilGlow")
    s = PKP(); s.add(box(0.9, 0.3, 1.1), "#6a6078", (0, 0, 0.55), bevel=0.08, top="#8a80a0"); s.add(cyl(0.45, 0.45, 0.3, 12), "#8a80a0", (0, 0, 1.1), (math.pi / 2, 0, 0)); s.add(box(1.1, 0.5, 0.2), "#4a4258", (0, 0, 0.1)); s.done("kGrave")
    s = PKP(); s.add(box(0.15, 0.15, 2.4), "#2a2a3a", (0, 0, 1.2)); s.add(box(0.5, 0.15, 0.1), "#2a2a3a", (0.2, 0, 2.4)); s.done("kGhostLamp")
    g = PKP(); g.add(ico(0.25, 1), "#b88aff", (0.4, 0, 2.15)); g.done("kGhostLampGlow")
    s = PKP(); [s.add(cyl(r, 0.0, h, 5), "#a8e0ff", (x, y, h / 2), (a, 0, a), top="#f0faff") for x, y, r, h, a in ((0, 0, 0.6, 2.6, 0), (0.6, 0.2, 0.35, 1.5, 0.4), (-0.5, -0.1, 0.4, 1.7, -0.35))]; s.done("kIce")
    s = PKP(); s.add(cyl(0.85, 0.85, 4.8, 10), "#d8d0c0", (0, 0, 2.6), top="#efe8da")   # sky ruin column
    for z in (0.3, 5.1): s.add(box(2.1, 2.1, 0.5), "#c8c0b0", (0, 0, z), bevel=0.06)
    s.add(cyl(0.95, 0.95, 0.4, 10), "#a8d070", (0, 0, 5.45), noise=0.05); s.done("kPillar")
    s = PKP(); s.add(cyl(0.85, 0.85, 2.2, 10), "#c8c0b0", (0, 0, 1.1), top="#e0d8c8"); s.add(cyl(0.85, 0.85, 1.6, 10), "#c8c0b0", (1.6, 0.5, 0.55), (0, math.pi / 2, 0.4)); s.add(box(1.4, 1.4, 0.5), "#b8b0a0", (-1.3, -0.6, 0.25), (0, 0, 0.5)); s.done("kRuin")
    s = PKP(); s.add(box(0.6, 0.6, 0.3), "#2a2a3a", (0, 0, 0.15)); s.done("kShard")
    g = PKP(); g.add(cyl(0.9, 0.0, 3.2, 4), "#ff8a5a", (0, 0, 1.9), (0.2, 0.1, 0.4), top="#ffd0a0"); g.add(cyl(0.4, 0.0, 1.4, 4), "#a86ad8", (0.9, 0.3, 0.9), (0.4, 0, -0.5)); g.done("kShardGlow")
    s = PKP(); s.add(box(0.2, 0.2, 0.2), "#3a2a5a", (0, 0, 0.1)); s.done("kCube")
    g = PKP(); g.add(box(1, 1, 1), "#ffd83a", (0, 0, 2.4), (0.6, 0.6, 0)); g.add(box(0.45, 0.45, 0.45), "#ff6ad5", (0.9, 0.3, 3.1), (0.3, 0.8, 0)); g.done("kCubeGlow")
    s = PKP(); s.add(box(1.8, 1.4, 0.18), "#e8d8a8", (0, 0, 0.09), bevel=0.04); [s.add(box(0.3, 0.3, 0.06), "#c8b888", (x, y, 0.2)) for x, y in ((-0.5, 0.3), (0.4, -0.3))]; s.done("kShell")
    s = PKP(); r = random.Random(21)   # grass tuft: blades leaning out
    for i in range(9): a = i / 9 * math.tau + r.uniform(-0.3, 0.3); d = r.uniform(0.05, 0.3); h = r.uniform(0.45, 0.8); s.add(cyl(0.07, 0.0, h, 4), "#3a9a3a", (math.cos(a) * d, math.sin(a) * d, h / 2), (-math.sin(a) * 0.35, math.cos(a) * 0.35, 0), top="#8ae05a")
    s.done("kTuft")

def pkp_build(out):
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    pkp_mart(); pkp_dex(); pkp_chest(); pkp_train(); pkp_gate(); pkp_ranch(); pkp_kit()
    bpy.context.view_layer.update()
    tot = 0
    for o in bpy.context.scene.objects: tot += len(o.data.polygons)
    print("PKS objects", len(bpy.context.scene.objects), "faces", tot)
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_active_scene=True, export_vertex_color="ACTIVE", export_all_vertex_colors=False,
        export_materials="EXPORT", export_texcoords=False, export_animations=False, export_yup=True, export_meshopt_compression_enable=True)

if __name__ == "__main__":
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    pkp_build(a[0] if a else "public/models/pks_props.glb")
