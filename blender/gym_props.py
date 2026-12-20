# Gym Challenge hero props (original designs, chunky toy style, vertex colours, no textures). Run HEADLESS in its own Blender:
#   blender -b --factory-startup -P blender/gym_props.py -- public/models/gym_props.glb [art-src/gym-challenge/gym_props.blend]
# One object per prop, named like src/gym/arenas.js asks for it (Blender metres, front towards -Y = three.js +Z, origin = ground
# centre). A part that should glow goes in a second object "<Name>Glow" (drawn unlit in game). Globals are prefixed gyp_ / GYP_.
# Ink outlines are added in game (props.js). After an export: bump GYM_PROPS_V in src/gym/props.js.
import bpy, bmesh, math, random, sys
from mathutils import Matrix, Vector, Euler

def gyp_lin(h):
    h = h.lstrip("#"); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]

class GYP:   # collects coloured parts into one mesh; colour runs from `color` at the bottom of a part to `top` at its top
    def __init__(s): s.bm = bmesh.new(); s.col = s.bm.loops.layers.float_color.new("Color")
    def add(s, make, color, at=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), top=None, bevel=0.0, noise=0.0, seed=1):
        b = bmesh.new(); make(b)
        if bevel: bmesh.ops.bevel(b, geom=[e for e in b.edges if e.calc_face_angle(0) > 0.6], offset=bevel, segments=1, affect="EDGES")
        if noise:
            r = random.Random(seed)
            for v in b.verts: v.co += Vector((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-1, 1))) * noise
        zs = [v.co.z for v in b.verts]; z0, z1 = min(zs), max(zs); a, t = gyp_lin(color), gyp_lin(top or color)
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
        me.color_attributes.active_color_index = 0; me.materials.append(gyp_mat())
        o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o

def gyp_mat():
    m = bpy.data.materials.get("gym_vc")
    if not m:
        m = bpy.data.materials.new("gym_vc"); m.use_nodes = True; nt = m.node_tree; a = nt.nodes.new("ShaderNodeVertexColor"); a.layer_name = "Color"
        b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"); nt.links.new(a.outputs["Color"], b.inputs["Base Color"])
    return m

box = lambda x, y, z: (lambda b: (bmesh.ops.create_cube(b, size=1), bmesh.ops.scale(b, vec=(x, y, z), verts=b.verts)))
cyl = lambda r0, r1, h, n=10: (lambda b: bmesh.ops.create_cone(b, cap_ends=True, segments=n, radius1=r0, radius2=r1, depth=h))
ball = lambda r, u=12, v=8: (lambda b: bmesh.ops.create_uvsphere(b, u_segments=u, v_segments=v, radius=r))
ico = lambda r, sub=1: (lambda b: bmesh.ops.create_icosphere(b, subdivisions=sub, radius=r))
def torus(R, r, n=16, m=6):
    def f(b):
        rings = []
        for i in range(n):
            a = i / n * math.tau; ring = []
            for j in range(m):
                c = j / m * math.tau; ring.append(b.verts.new(((R + r * math.cos(c)) * math.cos(a), (R + r * math.cos(c)) * math.sin(a), r * math.sin(c))))
            rings.append(ring)
        for i in range(n):
            for j in range(m): b.faces.new((rings[i][j], rings[(i + 1) % n][j], rings[(i + 1) % n][(j + 1) % m], rings[i][(j + 1) % m]))
    return f
def prism(pts, d):   # outline in x-z, depth along y
    def f(b):
        a = [b.verts.new((x, -d / 2, z)) for x, z in pts]; c = [b.verts.new((x, d / 2, z)) for x, z in pts]; b.faces.new(a); b.faces.new(c[::-1]); n = len(pts)
        for i in range(n): b.faces.new((a[i], c[i], c[(i + 1) % n], a[(i + 1) % n]))
    return f
def rock(r, sub=1, seed=1, flat=0.8):   # a faceted rock: icosphere pushed around, flattened bottom
    def f(b):
        bmesh.ops.create_icosphere(b, subdivisions=sub, radius=r); rr = random.Random(seed)
        for v in b.verts: v.co *= 1 + rr.uniform(-0.22, 0.22); v.co.z *= flat
        for v in b.verts:
            if v.co.z < -r * 0.3: v.co.z = -r * 0.3
    return f

# ---------------- 1 Water
def gyp_fountain():   # tiered pool fountain, water in a Glow part
    s, g = GYP(), GYP(); stone, trim = "#e8f0f6", "#3a8ad8"
    s.add(cyl(3.2, 3.4, 0.7, 24), stone, (0, 0, 0.35), top="#ffffff", bevel=0.05); s.add(cyl(3.3, 3.3, 0.15, 24), trim, (0, 0, 0.72))
    s.add(cyl(0.6, 0.8, 2.2, 12), stone, (0, 0, 1.8)); s.add(cyl(1.8, 1.2, 0.4, 20), stone, (0, 0, 2.9), top="#ffffff"); s.add(cyl(1.85, 1.85, 0.1, 20), trim, (0, 0, 3.12))
    s.add(cyl(0.3, 0.4, 1.4, 10), stone, (0, 0, 3.8)); s.add(cyl(0.9, 0.6, 0.3, 16), stone, (0, 0, 4.5)); s.add(ball(0.45, 12, 8), "#ffd23d", (0, 0, 5.0))
    for i in range(6):   # fish spouts
        a = i / 6 * math.tau; s.add(cyl(0.18, 0.1, 0.5, 8), trim, (math.cos(a) * 2.7, math.sin(a) * 2.7, 1.05), (0.6 * math.sin(a), -0.6 * math.cos(a), 0))
    g.add(cyl(2.95, 2.95, 0.12, 24), "#7ad0ff", (0, 0, 0.62)); g.add(cyl(1.6, 1.6, 0.1, 20), "#bff0ff", (0, 0, 3.02))
    for i in range(10): a = i / 10 * math.tau; g.add(cyl(0.12, 0.05, 1.6, 6), "#bff0ff", (math.cos(a) * 1.75, math.sin(a) * 1.75, 2.15), (0.15 * math.sin(a), -0.15 * math.cos(a), 0))
    s.done("GymFountain"); g.done("GymFountainGlow")
def gyp_diving():
    s = GYP(); s.add(box(1.2, 1.2, 2.6), "#e8f0f6", (0, 1.2, 1.3), bevel=0.05); s.add(box(0.9, 4.2, 0.15), "#3aa8ff", (0, -0.6, 2.65), top="#7ad0ff", bevel=0.03)
    for x in (-0.55, 0.55): s.add(cyl(0.05, 0.05, 1.4, 6), "#c8d0d8", (x, 1.8, 3.3))
    s.add(box(0.6, 0.6, 1.0), "#e8f0f6", (0, 1.6, 0.5)); s.done("GymDivingBoard")
def gyp_buoy():
    s = GYP()
    for i in range(4): s.add(cyl(0.5, 0.5, 0.25, 14), "#e8303a" if i % 2 else "#ffffff", (0, 0, 0.12 + i * 0.25))
    s.add(cyl(0.08, 0.08, 0.8, 6), "#4a4a5a", (0, 0, 1.4)); s.add(ball(0.14, 8, 6), "#ffd23d", (0, 0, 1.85)); s.done("GymBuoy")

# ---------------- 2 Electric
def gyp_pylon():   # Tesla coil tower: lattice legs, insulator stack, glowing coil + crown ball
    s, g = GYP(), GYP(); steel, dark = "#5a5e6a", "#2a2c34"
    s.add(box(2.4, 2.4, 0.5), dark, (0, 0, 0.25), bevel=0.06)
    for x in (-0.9, 0.9):
        for y in (-0.9, 0.9): s.add(box(0.18, 0.18, 6.2), steel, (x * 0.6, y * 0.6, 3.4), (y * 0.07, -x * 0.07, 0))
    for z in (1.5, 3, 4.5): s.add(box(1.5, 1.5, 0.12), steel, (0, 0, z))
    for i in range(6): s.add(cyl(0.5 - i * 0.04, 0.5 - i * 0.04, 0.16, 12), "#c8a070" if i % 2 else "#e8e0d0", (0, 0, 6.6 + i * 0.22))
    s.add(box(2.8, 0.25, 0.25), "#ffd23d", (0, 0, 0.55)); s.add(box(0.25, 2.8, 0.25), "#ffd23d", (0, 0, 0.56))
    g.add(torus(0.9, 0.12, 20, 6), "#fff36b", (0, 0, 8.2)); g.add(torus(0.6, 0.1, 18, 6), "#ffd23d", (0, 0, 8.6)); g.add(ball(0.55, 14, 10), "#fffbd0", (0, 0, 9.2))
    s.done("GymPylon"); g.done("GymPylonGlow")
def gyp_generator():
    s, g = GYP(), GYP(); body = "#3a4a5a"
    s.add(box(3.6, 2.4, 2.2), body, (0, 0, 1.1), top="#4a5a6a", bevel=0.1); s.add(cyl(1.0, 1.0, 3.8, 16), "#5a6a7a", (0, 0, 2.6), (0, math.pi / 2, 0))
    for x in (-1.2, 0, 1.2): s.add(torus(1.05, 0.08, 16, 5), "#ffd23d", (x, 0, 2.6), (0, math.pi / 2, 0))
    s.add(box(0.8, 0.3, 0.8), "#1f1b24", (1.2, -1.25, 1.2))
    for i in range(3): s.add(box(0.5, 0.5, 1.2), "#2a2c34", (-1.4 + i * 0.5, 0.9, 2.6 + 0.2 * i))
    g.add(box(0.5, 0.1, 0.5), "#7affd0", (1.2, -1.42, 1.2)); g.add(box(3.0, 0.08, 0.1), "#fff36b", (0, -1.22, 2.0))
    s.done("GymGenerator"); g.done("GymGeneratorGlow")

# ---------------- 3 Psychic
def gyp_mirror():   # a tall mirror pane in a dark gilded frame
    s, g = GYP(), GYP(); frame = "#3a2050"
    s.add(box(2.2, 0.3, 0.3), frame, (0, 0, 0.15), bevel=0.04); s.add(box(0.25, 0.3, 5.6), frame, (-1.05, 0, 3)); s.add(box(0.25, 0.3, 5.6), frame, (1.05, 0, 3))
    s.add(prism([(-1.2, 5.6), (1.2, 5.6), (0, 6.6)], 0.32), frame, (0, 0, 0)); s.add(ball(0.22, 10, 8), "#ffd23d", (0, 0, 6.3))
    g.add(box(1.85, 0.08, 5.3), "#e0c8ff", (0, 0, 2.95), top="#ffffff")
    s.done("GymMirror"); g.done("GymMirrorGlow")
def gyp_warppad():
    s, g = GYP(), GYP(); s.add(cyl(1.4, 1.5, 0.3, 20), "#2a1a3a", (0, 0, 0.15), bevel=0.04); s.add(torus(1.25, 0.08, 20, 5), "#ffd23d", (0, 0, 0.32))
    g.add(cyl(1.05, 1.05, 0.06, 20), "#ff9af0", (0, 0, 0.32)); g.add(cyl(0.6, 0.6, 0.07, 6), "#ffffff", (0, 0, 0.34))
    s.done("GymWarpPad"); g.done("GymWarpPadGlow")
def gyp_obelisk():   # a crystal obelisk with an eye
    s, g = GYP(), GYP(); s.add(box(2.4, 2.4, 0.6), "#2a1a3a", (0, 0, 0.3), bevel=0.06); s.add(box(1.8, 1.8, 0.4), "#3a2450", (0, 0, 0.8))
    s.add(cyl(0.9, 0.5, 7, 4), "#4a2a6a", (0, 0, 4.5), (0, 0, math.pi / 4), top="#8a4ad0"); s.add(cyl(0.5, 0.01, 1.4, 4), "#d86aff", (0, 0, 8.7), (0, 0, math.pi / 4))
    g.add(ball(0.5, 14, 10), "#ffd0f8", (0, -0.62, 5.2), scale=(1.3, 0.3, 0.7)); g.add(ball(0.2, 10, 8), "#ff4aaf", (0, -0.78, 5.2), scale=(1, 0.3, 1))
    s.done("GymPsyObelisk"); g.done("GymPsyObeliskGlow")

# ---------------- 4 Rock
def gyp_boulder():   # also the falling hazard: ~0.75 m radius, ~1.5 m tall
    s = GYP(); s.add(rock(0.85, 1, 4, 0.95), "#7a6a54", (0, 0, 0.27), top="#a8927a", noise=0.04, seed=4); s.add(rock(0.35, 1, 9), "#8a7a64", (0.5, -0.3, 0.1), top="#a8927a")
    s.done("GymBoulder")
def gyp_arch():
    s = GYP(); c, c2 = "#6a5640", "#9a8268"
    for x in (-3, 3):
        for i in range(4): s.add(rock(1.1, 1, 10 + i + int(x)), c, (x, 0, 0.36 + i * 1.5), top=c2, noise=0.05, seed=i)
    for i in range(5): s.add(rock(1.0, 1, 30 + i), c, (-2.4 + i * 1.2, 0, 6.1 + math.sin(i / 4 * math.pi) * 0.6), top=c2)
    s.done("GymRockArch")
def gyp_statue():   # an original stone guardian on a pedestal (a horned rock beast, sitting)
    s = GYP(); st, st2 = "#8a8478", "#b8b0a2"
    s.add(box(2.6, 2.6, 1.2), "#5a5248", (0, 0, 0.6), top="#6a6258", bevel=0.08)
    s.add(rock(1.0, 1, 3, 1.1), st, (0, 0.2, 2.1), top=st2); s.add(rock(0.75, 1, 6), st, (0, -0.35, 3.3), top=st2)
    for x in (-0.45, 0.45): s.add(cyl(0.18, 0.02, 0.8, 6), st2, (x, -0.35, 4.1), (0, x * 0.8, 0)); s.add(ball(0.12, 8, 6), "#2a2620", (x * 0.6, -0.95, 3.45))
    for x in (-0.7, 0.7): s.add(rock(0.38, 1, 12, 1.2), st, (x, -0.7, 1.45), top=st2)
    s.done("GymRockStatue")

# ---------------- 5 Ghost
def gyp_candelabra():
    s, g = GYP(), GYP(); iron = "#2a2430"
    s.add(cyl(0.45, 0.55, 0.2, 10), iron, (0, 0, 0.1)); s.add(cyl(0.06, 0.08, 2.2, 8), iron, (0, 0, 1.2))
    s.add(torus(0.5, 0.05, 14, 5), iron, (0, 0, 2.2))
    for i in range(5):
        a = i / 5 * math.tau; x, y = math.cos(a) * 0.5, math.sin(a) * 0.5
        s.add(cyl(0.07, 0.07, 0.4, 8), "#efe6d6", (x, y, 2.42)); g.add(ball(0.09, 8, 6), "#b89aff", (x, y, 2.72), scale=(1, 1, 1.8))
    s.add(cyl(0.08, 0.08, 0.5, 8), "#efe6d6", (0, 0, 2.55)); g.add(ball(0.11, 8, 6), "#d8c8ff", (0, 0, 2.95), scale=(1, 1, 1.8))
    s.done("GymCandelabra"); g.done("GymCandelabraGlow")
def gyp_lantern():   # a paper lantern on a post
    s, g = GYP(), GYP(); wood = "#4a2a20"
    s.add(box(0.3, 0.3, 2.6), wood, (0, 0, 1.3)); s.add(box(0.9, 0.2, 0.15), wood, (0, -0.3, 2.55))
    s.add(cyl(0.32, 0.32, 0.08, 10), "#2a1a14", (0, -0.6, 2.35)); s.add(cyl(0.32, 0.32, 0.08, 10), "#2a1a14", (0, -0.6, 1.55))
    g.add(cyl(0.36, 0.36, 0.72, 12), "#c89aff", (0, -0.6, 1.95), top="#f0e0ff")
    s.done("GymLantern"); g.done("GymLanternGlow")
def gyp_gate():   # a shrine gate (two posts, two beams), dark lacquer with a purple / jade trim set in game by the gym
    s = GYP(); lac, trim = "#3a1a24", "#6a4a8a"
    for x in (-2.6, 2.6): s.add(cyl(0.32, 0.38, 6.2, 10), lac, (x, 0, 3.1)); s.add(cyl(0.5, 0.5, 0.4, 10), "#1f1b24", (x, 0, 0.2))
    s.add(box(7.6, 0.6, 0.5), lac, (0, 0, 5.4)); s.add(box(8.6, 0.8, 0.45), "#1f1b24", (0, 0, 6.4), top=lac); s.add(box(9.2, 0.9, 0.15), trim, (0, 0, 6.7))
    s.add(box(1.4, 0.3, 1.0), trim, (0, -0.32, 5.9))
    s.done("GymShrineGate")

# ---------------- 6 Ice
def gyp_icespire():
    s, g = GYP(), GYP(); r = random.Random(5)
    for i in range(5):
        a, d = i / 5 * math.tau + r.uniform(-0.3, 0.3), r.uniform(0.2, 0.7); h = r.uniform(1.6, 3.6)
        s.add(cyl(r.uniform(0.25, 0.45), 0.02, h, 6), "#7ac8f0", (math.cos(a) * d, math.sin(a) * d, h / 2), (r.uniform(-0.25, 0.25), r.uniform(-0.25, 0.25), 0), top="#eafaff")
    g.add(cyl(0.5, 0.02, 4.4, 6), "#bfefff", (0, 0, 2.2), top="#ffffff")
    s.add(ico(0.7, 1), "#f4fbff", (0, 0, 0.1), scale=(1.4, 1.4, 0.35))
    s.done("GymIceSpire"); g.done("GymIceSpireGlow")
def gyp_iceblock():
    s = GYP(); s.add(box(1.4, 1.2, 1.1), "#8ad0f0", (0, 0, 0.55), top="#eafaff", bevel=0.08, noise=0.03, seed=2); s.add(box(0.9, 0.8, 0.7), "#a8e0f8", (0.4, 0.3, 1.4), (0, 0, 0.4), top="#ffffff", bevel=0.06)
    s.add(ico(0.6, 1), "#f4fbff", (0, 0, 0.05), scale=(1.6, 1.4, 0.3)); s.done("GymIceBlock")

# ---------------- 7 Fire
def gyp_brazier():
    s, g = GYP(), GYP(); iron = "#2a2220"
    s.add(cyl(0.5, 0.65, 0.3, 10), iron, (0, 0, 0.15)); s.add(cyl(0.12, 0.18, 1.4, 8), iron, (0, 0, 1.0))
    s.add(cyl(0.45, 0.8, 0.55, 12), iron, (0, 0, 1.95), top="#4a3028"); s.add(torus(0.8, 0.06, 16, 5), "#c87a2a", (0, 0, 2.22))
    g.add(cyl(0.65, 0.05, 1.3, 10), "#ff6a2a", (0, 0, 2.8), top="#ffd27a"); g.add(cyl(0.35, 0.02, 1.0, 8), "#ffe8a0", (0.15, 0.1, 2.9))
    s.done("GymBrazier"); g.done("GymBrazierGlow")
def gyp_lavarock():
    s, g = GYP(), GYP(); s.add(rock(0.9, 1, 21, 0.7), "#2a2020", (0, 0, 0.4), top="#4a3a38", noise=0.05, seed=3)
    for i, (x, y) in enumerate(((0.3, -0.5), (-0.4, -0.45), (0.1, 0.55))): g.add(box(0.5, 0.06, 0.08), "#ff6a2a", (x, y * 1.1, 0.55 + i * 0.1), (0, 0, i * 1.1))
    s.done("GymLavaRock"); g.done("GymLavaRockGlow")

# ---------------- 8 Dragon
def gyp_dragon():   # an original coiled stone dragon on a plinth: tapering coil, wedge head, horns, glowing eyes
    s, g = GYP(), GYP(); st, st2, jade = "#5a6a68", "#8aa0a0", "#3a8a6a"
    s.add(box(3.2, 3.2, 1.0), "#4a4a44", (0, 0, 0.5), top="#5a5a52", bevel=0.08); s.add(box(3.4, 3.4, 0.15), jade, (0, 0, 1.05))
    n = 16
    for i in range(n):   # coil spiralling up
        t = i / (n - 1); a = t * math.tau * 1.3; R = 1.05 - 0.35 * t; r = 0.55 - 0.25 * t
        s.add(ball(r, 10, 8), st, (math.cos(a) * R, math.sin(a) * R, 1.5 + t * 3.2), top=st2)
        if i % 3 == 0: s.add(cyl(0.12, 0.01, 0.5, 5), jade, (math.cos(a) * R, math.sin(a) * R, 1.5 + t * 3.2 + r), (0.4, 0, a))
    hx, hy, hz = 0.2, -0.5, 5.2
    s.add(box(0.8, 1.4, 0.7), st, (hx, hy, hz), (0.2, 0, 0), top=st2, bevel=0.1); s.add(box(0.6, 0.6, 0.25), st, (hx, hy - 0.75, hz - 0.3))
    for x in (-0.3, 0.3): s.add(cyl(0.1, 0.01, 1.2, 6), "#e8e0c8", (hx + x, hy + 0.5, hz + 0.6), (-0.8, x, 0)); g.add(ball(0.1, 8, 6), "#7affd0", (hx + x * 0.8, hy - 0.55, hz + 0.15))
    for x in (-1, 1): s.add(prism([(0, 0), (1.6, 0.6), (1.4, -0.3), (2.0, -0.9), (0.4, -0.6)], 0.12), jade, (x * 0.4, 0.2, 3.6), (0, 0, 0 if x > 0 else math.pi))
    s.done("GymDragonStatue"); g.done("GymDragonStatueGlow")

def gyp_build(out, blend=None):
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    for f in (gyp_fountain, gyp_diving, gyp_buoy, gyp_pylon, gyp_generator, gyp_mirror, gyp_warppad, gyp_obelisk, gyp_boulder, gyp_arch, gyp_statue,
              gyp_candelabra, gyp_lantern, gyp_gate, gyp_icespire, gyp_iceblock, gyp_brazier, gyp_lavarock, gyp_dragon): f()
    bpy.context.view_layer.update()
    tot = 0
    for o in bpy.context.scene.objects: tot += len(o.data.polygons)
    print("GYM objects", len(bpy.context.scene.objects), "faces", tot)
    if blend: bpy.ops.wm.save_as_mainfile(filepath=blend)
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_active_scene=True, export_vertex_color="ACTIVE", export_all_vertex_colors=False,
        export_materials="EXPORT", export_texcoords=False, export_animations=False, export_yup=True, export_meshopt_compression_enable=True)

if __name__ == "__main__":
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    gyp_build(a[0] if a else "public/models/gym_props.glb", a[1] if len(a) > 1 else None)
