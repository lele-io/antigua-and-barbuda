# Elite Four hero props (original designs, chunky toy style, vertex colours, no textures). Run HEADLESS in its own Blender:
#   blender -b --factory-startup -P blender/elite_props.py -- public/models/elite_props.glb [art-src/elite-four/elite_props.blend]
# Same conventions as blender/gym_props.py: one object per prop, named like src/elite/arenas.js asks for it (Blender metres, front
# towards -Y = three.js +Z, origin = ground centre); "<Name>Glow" = the unlit part. Light-grey parts are TINTED in game (gymProp
# tint) so one League column / throne serves every room. Globals are prefixed e4p_ / E4P_. After an export: bump E4_PROPS_V
# in src/gym/props.js.
import bpy, bmesh, math, random, sys
from mathutils import Matrix, Vector, Euler

def e4p_lin(h):
    h = h.lstrip("#"); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]

class E4P:   # collects coloured parts into one mesh; colour runs from `color` at the bottom of a part to `top` at its top
    def __init__(s): s.bm = bmesh.new(); s.col = s.bm.loops.layers.float_color.new("Color")
    def add(s, make, color, at=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), top=None, bevel=0.0, noise=0.0, seed=1):
        b = bmesh.new(); make(b)
        if bevel: bmesh.ops.bevel(b, geom=[e for e in b.edges if e.calc_face_angle(0) > 0.6], offset=bevel, segments=1, affect="EDGES")
        if noise:
            r = random.Random(seed)
            for v in b.verts: v.co += Vector((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-1, 1))) * noise
        zs = [v.co.z for v in b.verts]; z0, z1 = min(zs), max(zs); a, t = e4p_lin(color), e4p_lin(top or color)
        m = Matrix.LocRotScale(Vector(at), Euler(rot), Vector(scale)); vm = {}
        for v in b.verts: vm[v] = s.bm.verts.new(m @ v.co)
        for f in b.faces:
            try: n = s.bm.faces.new([vm[v] for v in f.verts])
            except ValueError: continue
            for l, o in zip(n.loops, f.loops):
                k = (o.vert.co.z - z0) / ((z1 - z0) or 1); l[s.col] = [a[i] + (t[i] - a[i]) * k for i in range(3)] + [1]
        b.free()
    def done(s, name):
        bmesh.ops.remove_doubles(s.bm, verts=s.bm.verts, dist=1e-5)
        bmesh.ops.recalc_face_normals(s.bm, faces=s.bm.faces); me = bpy.data.meshes.new(name); s.bm.to_mesh(me); s.bm.free()
        me.color_attributes.active_color_index = 0; me.materials.append(e4p_mat())
        o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o

def e4p_mat():
    m = bpy.data.materials.get("e4_vc")
    if not m:
        m = bpy.data.materials.new("e4_vc"); m.use_nodes = True; nt = m.node_tree; a = nt.nodes.new("ShaderNodeVertexColor"); a.layer_name = "Color"
        b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"); nt.links.new(a.outputs["Color"], b.inputs["Base Color"])
    return m

e4p_box = lambda x, y, z: (lambda b: (bmesh.ops.create_cube(b, size=1), bmesh.ops.scale(b, vec=(x, y, z), verts=b.verts)))
e4p_cyl = lambda r0, r1, h, n=12: (lambda b: bmesh.ops.create_cone(b, cap_ends=True, segments=n, radius1=r0, radius2=r1, depth=h))
e4p_ball = lambda r, u=12, v=8: (lambda b: bmesh.ops.create_uvsphere(b, u_segments=u, v_segments=v, radius=r))
def e4p_prism(pts, d):   # outline in x-z, depth along y
    def f(b):
        a = [b.verts.new((x, -d / 2, z)) for x, z in pts]; c = [b.verts.new((x, d / 2, z)) for x, z in pts]; b.faces.new(a); b.faces.new(c[::-1]); n = len(pts)
        for i in range(n): b.faces.new((a[i], c[i], c[(i + 1) % n], a[(i + 1) % n]))
    return f
def e4p_torus(R, r, n=20, m=6, arc=1.0):
    def f(b):
        k = n if arc >= 1 else n + 1; rings = []
        for i in range(k):
            a = i / n * math.tau * arc; ring = []
            for j in range(m):
                c = j / m * math.tau; ring.append(b.verts.new(((R + r * math.cos(c)) * math.cos(a), (R + r * math.cos(c)) * math.sin(a), r * math.sin(c))))
            rings.append(ring)
        for i in range(n if arc >= 1 else n):
            i2 = (i + 1) % k
            if arc < 1 and i + 1 >= k: break
            for j in range(m): b.faces.new((rings[i][j], rings[i2][j], rings[i2][(j + 1) % m], rings[i][(j + 1) % m]))
    return f

LITE, LITE2, GOLD, GOLD2, INK = "#e8e8ee", "#ffffff", "#c89a3a", "#ffe08a", "#2a2230"

# ---------------- shared League hall pieces (tinted per room in game)
def e4p_column():   # a thick League column: stepped plinth, faceted crystal-cut shaft, gold-banded capital (~7 m)
    s = E4P()
    s.add(e4p_box(2.4, 2.4, 0.5), "#b8b8c4", (0, 0, 0.25), top=LITE, bevel=0.06); s.add(e4p_box(2.0, 2.0, 0.4), LITE, (0, 0, 0.7), bevel=0.05)
    s.add(e4p_box(2.1, 2.1, 0.08), GOLD, (0, 0, 0.94))
    s.add(e4p_cyl(0.82, 0.7, 5.2, 8), "#d0d0dc", (0, 0, 3.6), top=LITE2)
    for i in range(8):   # facet ridges
        a = i / 8 * math.tau + math.pi / 8; s.add(e4p_box(0.12, 0.12, 5.0), LITE2, (math.cos(a) * 0.74, math.sin(a) * 0.74, 3.6), (0, 0, a))
    s.add(e4p_box(2.0, 2.0, 0.1), GOLD, (0, 0, 6.25)); s.add(e4p_box(2.2, 2.2, 0.5), LITE, (0, 0, 6.55), top=LITE2, bevel=0.06); s.add(e4p_box(2.5, 2.5, 0.3), "#c8c8d4", (0, 0, 6.95), bevel=0.05)
    s.done("E4Column")

def e4p_throne():   # a high-backed throne on a stepped dais, the League star on the back (glow)
    s, g = E4P(), E4P()
    s.add(e4p_box(4.4, 3.4, 0.3), "#b8b8c4", (0, 0.4, 0.15), top=LITE, bevel=0.05); s.add(e4p_box(3.6, 2.6, 0.3), LITE, (0, 0.6, 0.45), bevel=0.05)
    s.add(e4p_box(4.5, 3.5, 0.06), GOLD, (0, 0.4, 0.31))
    s.add(e4p_box(1.8, 1.4, 0.6), LITE, (0, 0.7, 0.9), top=LITE2, bevel=0.08)                     # seat
    s.add(e4p_prism([(-1.0, 0), (1.0, 0), (1.1, 2.6), (0.6, 3.4), (0, 3.8), (-0.6, 3.4), (-1.1, 2.6)], 0.4), LITE, (0, 1.35, 1.2), top=LITE2)   # back
    s.add(e4p_prism([(-1.1, 2.55), (1.1, 2.55), (0.65, 3.42), (0, 3.85), (-0.65, 3.42)], 0.46), GOLD, (0, 1.35, 1.2), top=GOLD2)
    for x in (-1, 1):
        s.add(e4p_box(0.3, 1.5, 0.55), GOLD, (x * 1.0, 0.65, 1.35), bevel=0.05); s.add(e4p_ball(0.22, 10, 6), GOLD2, (x * 1.0, 0.0, 1.7))
    g.add(e4p_prism([(0, -0.55), (0.14, -0.14), (0.55, 0), (0.14, 0.14), (0, 0.55), (-0.14, 0.14), (-0.55, 0), (-0.14, -0.14)], 0.1), "#ffffff", (0, 1.1, 3.2))
    s.done("E4Throne"); g.done("E4ThroneGlow")

def e4p_brazier():   # a tall gilded League brazier, flame in the glow part (tinted per room)
    s, g = E4P(), E4P()
    s.add(e4p_cyl(0.55, 0.45, 0.3, 8), "#b8b8c4", (0, 0, 0.15), top=LITE); s.add(e4p_cyl(0.18, 0.14, 2.0, 8), LITE, (0, 0, 1.3), top=LITE2)
    s.add(e4p_cyl(0.3, 0.7, 0.5, 10), GOLD, (0, 0, 2.5), top=GOLD2); s.add(e4p_torus(0.68, 0.06, 16, 5), GOLD2, (0, 0, 2.75))
    g.add(e4p_cyl(0.55, 0.05, 1.1, 8), "#ffffff", (0, 0, 3.3)); g.add(e4p_cyl(0.3, 0.02, 0.7, 6), "#ffffff", (0.2, 0.1, 3.5), (0.2, 0.1, 0))
    s.done("E4Brazier"); g.done("E4BrazierGlow")

# ---------------- 1 Will: masks on pedestals
def e4p_mask():   # a big masquerade mask on a slim stand, glowing eye-slits
    s, g = E4P(), E4P()
    s.add(e4p_cyl(0.5, 0.4, 0.25, 8), "#3a2a4a", (0, 0, 0.125)); s.add(e4p_cyl(0.08, 0.08, 2.4, 6), "#2a2030", (0, 0, 1.4))
    s.add(e4p_prism([(-1.4, 0.2), (-1.0, 0.7), (-0.4, 0.75), (0, 0.45), (0.4, 0.75), (1.0, 0.7), (1.4, 0.2), (1.0, -0.35), (0.4, -0.25), (0, -0.05), (-0.4, -0.25), (-1.0, -0.35)], 0.22), "#1f1b24", (0, 0, 3.0), top="#3a2a4a")
    s.add(e4p_prism([(-1.2, 0.3), (-1.3, 0.85), (-1.9, 1.1), (-1.6, 0.3)], 0.12), "#c03a8a", (0, 0.02, 3.0), top="#ff8ad8")   # plume
    s.add(e4p_prism([(1.6, 0.3), (1.9, 1.1), (1.3, 0.85), (1.2, 0.3)], 0.12), "#c03a8a", (0, 0.02, 3.0), top="#ff8ad8")
    for x in (-0.7, 0.7): g.add(e4p_prism([(-0.35, 0), (0, 0.15), (0.35, 0), (0, -0.12)], 0.26), "#ffffff", (x, 0, 3.2))
    s.done("E4Mask"); g.done("E4MaskGlow")

# ---------------- 2 Koga: dojo screens + stone lanterns
def e4p_shoji():   # a sliding paper screen panel in a dark frame (4 m wide), glow = the lit paper
    s, g = E4P(), E4P(); fr = "#2a1e1a"
    for x in (-2.0, 0.0, 2.0): s.add(e4p_box(0.14, 0.16, 3.66), fr, (x, 0, 1.83))
    for z in (0.1, 3.52): s.add(e4p_box(4.2, 0.18, 0.16), fr, (0, 0, z))
    for z in (0.9, 1.8, 2.7):
        for x in (-1.0, 1.0): s.add(e4p_box(1.86, 0.1, 0.05), fr, (x, 0, z))
    for x in (-1.5, -0.5, 0.5, 1.5): s.add(e4p_box(0.05, 0.08, 3.4), fr, (x, 0, 1.8))
    g.add(e4p_box(3.84, 0.03, 3.2), "#ffffff", (0, 0.0, 1.8))
    s.done("E4Shoji"); g.done("E4ShojiGlow")
def e4p_stonelantern():   # a stone garden lantern (toro), glow window
    s, g = E4P(), E4P(); st, st2 = "#7a7a80", "#a8a8b0"
    s.add(e4p_cyl(0.6, 0.6, 0.25, 6), st, (0, 0, 0.125), top=st2); s.add(e4p_cyl(0.18, 0.2, 1.1, 6), st, (0, 0, 0.8), top=st2)
    s.add(e4p_cyl(0.55, 0.45, 0.2, 6), st, (0, 0, 1.45)); s.add(e4p_box(0.7, 0.7, 0.6), st2, (0, 0, 1.85))
    s.add(e4p_cyl(0.9, 0.1, 0.55, 6), st, (0, 0, 2.42), top=st2); s.add(e4p_ball(0.14, 8, 6), st2, (0, 0, 2.75))
    g.add(e4p_box(0.72, 0.4, 0.36), "#ffffff", (0, 0, 1.87))
    s.done("E4StoneLantern"); g.done("E4StoneLanternGlow")

# ---------------- 3 Bruno: training hall
def e4p_punchbag():   # a heavy bag hanging from a gallows post on a weighted base
    s = E4P(); wd = "#6a4a2a"
    s.add(e4p_box(1.4, 1.4, 0.3), "#3a3a40", (0, 0, 0.15), bevel=0.05); s.add(e4p_box(0.25, 0.25, 4.0), wd, (-0.5, 0, 2.1))
    s.add(e4p_box(1.6, 0.22, 0.22), wd, (0.2, 0, 4.0)); s.add(e4p_cyl(0.02, 0.02, 0.6, 4), "#2a2a2a", (0.7, 0, 3.6))
    s.add(e4p_cyl(0.42, 0.42, 1.6, 12), "#a8302a", (0.7, 0, 2.5), top="#d8483a"); s.add(e4p_cyl(0.44, 0.44, 0.12, 12), "#2a2a2a", (0.7, 0, 3.2)); s.add(e4p_cyl(0.44, 0.44, 0.12, 12), "#2a2a2a", (0.7, 0, 1.8))
    s.done("E4PunchBag")
def e4p_dummy():   # a wooden wing-chun style dummy: post with three arms and a leg
    s = E4P(); wd, wd2 = "#7a5030", "#a87048"
    s.add(e4p_cyl(0.5, 0.5, 0.2, 8), "#3a2a20", (0, 0, 0.1)); s.add(e4p_cyl(0.32, 0.3, 2.6, 10), wd, (0, 0, 1.5), top=wd2)
    for z, a in ((2.1, 0.5), (2.1, -0.5), (1.6, 0)): s.add(e4p_cyl(0.07, 0.06, 0.9, 6), wd2, (math.sin(a) * 0.4, -0.55, z), (math.pi / 2 - 0.1, 0, a))
    s.add(e4p_cyl(0.08, 0.07, 0.9, 6), wd2, (0, -0.45, 0.8), (math.pi / 2 + 0.5, 0, 0))
    s.done("E4Dummy")

# ---------------- 4 Karen: crescent moon pillars
def e4p_moonpillar():   # a black obelisk with a gold band; a crescent moon and stars float on top (glow)
    s, g = E4P(), E4P()
    s.add(e4p_box(1.6, 1.6, 0.4), "#2a2236", (0, 0, 0.2), bevel=0.05); s.add(e4p_cyl(0.6, 0.45, 4.8, 4), "#1f1a2a", (0, 0, 2.8), (0, 0, math.pi / 4), top="#3a3050")
    s.add(e4p_cyl(0.62, 0.62, 0.14, 4), GOLD, (0, 0, 1.4), (0, 0, math.pi / 4)); s.add(e4p_cyl(0.5, 0.5, 0.14, 4), GOLD, (0, 0, 4.6), (0, 0, math.pi / 4))
    pts = []
    for i in range(13): a = math.pi * 0.15 + i / 12 * math.pi * 1.7; pts.append((math.cos(a) * 1.0, math.sin(a) * 1.0))
    for i in range(12, -1, -1): a = math.pi * 0.3 + i / 12 * math.pi * 1.4; pts.append((math.cos(a) * 0.72 + 0.25, math.sin(a) * 0.72))
    g.add(e4p_prism(pts, 0.18), "#ffffff", (0, 0, 6.4))
    for x, z in ((0.9, 7.4), (-1.0, 5.7), (0.4, 7.9)): g.add(e4p_ball(0.1, 6, 4), "#ffffff", (x, 0, z))
    s.done("E4MoonPillar"); g.done("E4MoonPillarGlow")

# ---------------- 5 Lance: the Champion's chamber
def e4p_dragongold():   # a gold dragon statue on a stone pedestal (original: long neck, fin crest, curled tail)
    s, g = E4P(), E4P(); go, go2 = "#c8962a", "#ffd86a"
    s.add(e4p_box(1.8, 1.8, 1.4), "#d8c8a0", (0, 0, 0.7), top="#f0e4c0", bevel=0.06); s.add(e4p_box(2.0, 2.0, 0.12), go, (0, 0, 1.42))
    s.add(e4p_ball(0.6, 12, 8), go, (0, 0.2, 2.0), scale=(1, 1.3, 0.8), top=go2)
    n = 9
    for i in range(n):   # neck rising forward
        t = i / (n - 1); s.add(e4p_ball(0.34 - 0.12 * t, 10, 6), go, (0, -0.1 - t * 0.6, 2.3 + t * 2.0), top=go2)
    s.add(e4p_box(0.42, 0.9, 0.36), go, (0, -1.05, 4.4), (0.25, 0, 0), top=go2, bevel=0.08)
    for x in (-0.14, 0.14): s.add(e4p_cyl(0.06, 0.01, 0.6, 5), go2, (x, -0.55, 4.8), (-0.6, x, 0)); g.add(e4p_ball(0.06, 6, 4), "#ffffff", (x * 1.2, -1.32, 4.5))
    for i in range(6): s.add(e4p_prism([(0, 0), (0.3, 0.1), (0.05, 0.4)], 0.05), go2, (0, -0.1 - i * 0.12, 2.6 + i * 0.35))
    for i in range(7):   # tail curling round the pedestal top
        a = i / 6 * math.pi * 1.2; r = 0.26 - 0.025 * i; s.add(e4p_ball(r, 8, 6), go, (math.cos(a) * 0.7, 0.6 + math.sin(a) * 0.5, 1.48 + r * 0.6), top=go2)
    for x in (-1, 1): s.add(e4p_prism([(0, 0), (1.2, 0.8), (1.0, -0.1), (1.5, -0.6), (0.3, -0.5)], 0.08), go2, (x * 0.3, 0.3, 2.4), (0, 0, 0 if x > 0 else math.pi))
    s.done("E4DragonGold"); g.done("E4DragonGoldGlow")
def e4p_organ():   # the back wall: a gold frame with organ pipes and a dark doorway (glow = the door's light)
    s, g = E4P(), E4P()
    s.add(e4p_box(14, 1.0, 0.6), GOLD, (0, 0, 0.3), top=GOLD2); s.add(e4p_box(14, 0.78, 0.5), GOLD, (0, 0, 11.6), top=GOLD2)
    for x in (-6.5, -2.2, 2.2, 6.5): s.add(e4p_box(0.8, 0.9, 11.2), "#e0c070", (x, 0, 6.0), top=GOLD2, bevel=0.05)
    for i in range(14):
        x = -5.9 + i * 0.32 if i < 7 else 3.0 + (i - 7) * 0.32; h = 6 + 2.5 * math.sin(i / 6 * math.pi)
        s.add(e4p_cyl(0.13, 0.13, h, 8), "#f0d890", (x, 0.1, 0.55 + h / 2), top="#fff0c0")
    s.add(e4p_box(3.4, 0.62, 7.0), "#3a2a5a", (0, 0.12, 4.05)); g.add(e4p_box(3.0, 0.1, 6.4), "#ffffff", (0, -0.21, 4.0))
    s.done("E4Organ"); g.done("E4OrganGlow")

def e4p_build(out, blend=None):
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    for f in (e4p_column, e4p_throne, e4p_brazier, e4p_mask, e4p_shoji, e4p_stonelantern, e4p_punchbag, e4p_dummy, e4p_moonpillar, e4p_dragongold, e4p_organ): f()
    bpy.context.view_layer.update()
    tot = sum(len(o.data.polygons) for o in bpy.context.scene.objects)
    print("E4 objects", len(bpy.context.scene.objects), "faces", tot)
    if blend: bpy.ops.wm.save_as_mainfile(filepath=blend)
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_active_scene=True, export_vertex_color="ACTIVE", export_all_vertex_colors=False,
        export_materials="EXPORT", export_texcoords=False, export_animations=False, export_yup=True, export_meshopt_compression_enable=True)

if __name__ == "__main__":
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    e4p_build(a[0] if a else "public/models/elite_props.glb", a[1] if len(a) > 1 else None)
