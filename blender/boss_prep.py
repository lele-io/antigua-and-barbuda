# Boss model prep (exec in Blender, own namespace prefix bm_): rebuild a downloaded character onto the game skeleton.
# bm_scene(name) -> import -> bm_rig(sc, meshes, arm, {game bone: source bone}) for rigged sources (weights merged by
# ancestry, joints from weight boundaries; reset=True when the rest pose is the clean one), or bm_rig(sc, meshes, None, None,
# joints) + bm_prox_weights(rig, meshes, head_z) for unrigged ones; bm_finish(sc, id) exports local-bosses/<id>.glb.
# Ripped models stay in local-bosses/ (gitignored) and go to the relay via dev.html -> Boss models.
# Blender helpers for boss model prep (exec'd in Blender). Each model lives in its own scene "bm_<name>".
import bpy, os
from mathutils import Vector, Matrix
def bm_scene(name):
    prev = bpy.context.window.scene
    sc = bpy.data.scenes.get("bm_" + name) or bpy.data.scenes.new("bm_" + name)
    # the MCP add-on's library switches (Sketchfab / Poly Haven) are per-scene: carry them over, or they read as off
    for k in ("blendermcp_use_sketchfab", "blendermcp_use_polyhaven", "blendermcp_sketchfab_api_key"):
        if hasattr(prev, k): setattr(sc, k, getattr(prev, k))
    bpy.context.window.scene = sc
    for o in list(sc.objects): bpy.data.objects.remove(o, do_unlink=True)
    return sc
def bm_bbox(sc, types=('MESH',)):
    mn = Vector((1e9,)*3); mx = Vector((-1e9,)*3)
    dg = bpy.context.evaluated_depsgraph_get()
    for o in sc.objects:
        if o.type in types and o.visible_get():
            for c in o.bound_box:
                w = o.matrix_world @ Vector(c); mn = Vector(map(min, mn, w)); mx = Vector(map(max, mx, w))
    return mn, mx
def bm_info(sc):
    mn, mx = bm_bbox(sc)
    print("bbox", [round(v, 3) for v in mn], [round(v, 3) for v in mx])
    for o in sc.objects:
        if o.type == 'MESH': print(" mesh", o.name, len(o.data.vertices), [s.material.name for s in o.material_slots if s.material], "mods", [m.type for m in o.modifiers], "parent", o.parent.name if o.parent else None)
        elif o.type == 'ARMATURE': print(" arm", o.name, len(o.data.bones))
def bm_export(sc, out, sel=None):
    bpy.context.window.scene = sc
    bpy.ops.object.select_all(action='DESELECT')
    for o in sc.objects:
        if sel is None or o.name in sel: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=out, use_selection=True, export_format='GLB', use_active_scene=True, export_skins=True, export_animations=False,
        export_image_format='JPEG', export_jpeg_quality=85, export_meshopt_compression_enable=True, export_apply=True)
    print("exported", out, os.path.getsize(out))
def bm_shrink_images(maxs=1024):
    for im in bpy.data.images:
        if im.size[0] > maxs or im.size[1] > maxs:
            k = maxs / max(im.size[:]); im.scale(int(im.size[0]*k), int(im.size[1]*k))

GAME_PARENT = {"Hips": None, "Spine": "Hips", "Chest": "Spine", "Neck": "Chest", "Head": "Neck",
  "ArmL": "Chest", "ForearmL": "ArmL", "HandL": "ForearmL", "ArmR": "Chest", "ForearmR": "ArmR", "HandR": "ForearmR",
  "LegL": "Hips", "ShinL": "LegL", "FootL": "ShinL", "LegR": "Hips", "ShinR": "LegR", "FootR": "ShinR"}

def bm_rig(sc, meshes, arm=None, mp=None, joints=None, height=1.62, rig_name="Rig", reset=False, ref=None):
    """Rebuild `meshes` onto a fresh game-named armature. arm+mp: merge the source skin weights by bone ancestry
    (mp = game bone -> source bone); joints come from weight boundaries unless given in `joints` (normalized coords).
    No arm: joints must be given and weights are automatic. Result: feet at z=0, `height` tall, facing -Y."""
    import bmesh
    bpy.context.window.scene = sc
    joints = dict(joints or {})
    if arm and reset:
        for pb in arm.pose.bones: pb.matrix_basis.identity()
        bpy.context.view_layer.update()
    # bake meshes to world space
    for o in meshes:
        o.data = o.data.copy()
        if o.data.shape_keys: o.shape_key_clear()
        bpy.context.view_layer.objects.active = o
        for md in list(o.modifiers):
            if md.type == 'ARMATURE':
                with bpy.context.temp_override(object=o, active_object=o): bpy.ops.object.modifier_apply(modifier=md.name)
        M = o.matrix_world.copy()
        o.parent = None; o.data.transform(M); o.matrix_world = Matrix.Identity(4)
    # ref: the meshes that define the body's height (wings / floating props must not shrink the character)
    mn = Vector((1e9,)*3); mx = Vector((-1e9,)*3)
    for o in (ref or meshes):
        for v in o.data.vertices: mn = Vector(map(min, mn, v.co)); mx = Vector(map(max, mx, v.co))
    k = height / (mx.z - mn.z); off = Vector(((mn.x+mx.x)/2, (mn.y+mx.y)/2, mn.z))
    N = Matrix.Scale(k, 4) @ Matrix.Translation(-off)
    for o in meshes: o.data.transform(N)
    if arm:
        inv = {s: g for g, s in mp.items()}
        def target(bn):
            b = arm.data.bones.get(bn)
            while b:
                if b.name in inv: return inv[b.name]
                b = b.parent
            return "Hips"
        for o in meshes:
            W = {}
            for v in o.data.vertices:
                acc = {}
                for ge in v.groups:
                    if ge.group < len(o.vertex_groups) and ge.weight > 0:
                        t = target(o.vertex_groups[ge.group].name); acc[t] = acc.get(t, 0) + ge.weight
                if acc: W[v.index] = acc
            o.vertex_groups.clear()
            gs = {g: o.vertex_groups.new(name=g) for g in GAME_PARENT}
            for i, acc in W.items():
                s = sum(acc.values())
                for g, w in acc.items(): gs[g].add([i], w / s, 'REPLACE')
        # joints from weight boundaries (child vs parent region)
        for g, p in GAME_PARENT.items():
            if g in joints or not p: continue
            tot = Vector((0, 0, 0)); ws = 0
            for o in meshes:
                gi, pi = o.vertex_groups[g].index, o.vertex_groups[p].index
                for v in o.data.vertices:
                    wg = wp = 0
                    for ge in v.groups:
                        if ge.group == gi: wg = ge.weight
                        elif ge.group == pi: wp = ge.weight
                    w = min(wg, wp)
                    if w > 0.05: tot += v.co * w; ws += w
            if ws > 0: joints[g] = tot / ws
            else: print("no boundary for", g)
        if "Hips" not in joints: joints["Hips"] = (Vector(joints["LegL"]) + Vector(joints["LegR"])) / 2 + Vector((0, 0, 0.03 * height))
        bpy.data.objects.remove(arm, do_unlink=True)
    J = {g: Vector(v) for g, v in joints.items()}
    # a side with no weights (Shanks' missing arm): mirror the other side's joint across x
    for g in GAME_PARENT:
        if g not in J and g[-1] in "LR":
            m = g[:-1] + ("R" if g[-1] == "L" else "L")
            if m in J: cx = J["Hips"].x if "Hips" in J else 0; J[g] = Vector((2 * cx - J[m].x, J[m].y, J[m].z)); print("mirrored", g)
    # armature
    ad = bpy.data.armatures.new(rig_name); ao = bpy.data.objects.new(rig_name, ad); sc.collection.objects.link(ao)
    bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='EDIT')
    kids = {g: [c for c, p in GAME_PARENT.items() if p == g] for g in GAME_PARENT}
    eb = {}
    for g in GAME_PARENT:
        b = ad.edit_bones.new(g); b.head = J[g]
        c = kids[g][0] if g in ("Hips", "Chest") else (kids[g][0] if kids[g] else None)
        if g == "Hips": b.tail = J["Spine"]
        elif g == "Chest": b.tail = J["Neck"]
        elif c: b.tail = J[c]
        elif g == "Head": b.tail = J[g] + Vector((0, 0, 0.18 * height / 1.62))
        elif g.startswith("Hand"): b.tail = J[g] + (J[g] - J["Forearm" + g[-1]]).normalized() * 0.08
        else: b.tail = J[g] + Vector((0, -0.12, -0.02))
        if (b.tail - b.head).length < 0.01: b.tail = b.head + Vector((0, 0, 0.05))
        eb[g] = b
    for g, p in GAME_PARENT.items():
        if p: eb[g].parent = eb[p]; eb[g].use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    for o in meshes: o.parent = ao
    if arm:
        for o in meshes: md = o.modifiers.new("Armature", 'ARMATURE'); md.object = ao
    else:
        bpy.ops.object.select_all(action='DESELECT')
        for o in meshes: o.select_set(True)
        ao.select_set(True); bpy.context.view_layer.objects.active = ao
        bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    for o in list(sc.objects):
        if o != ao and o not in meshes: bpy.data.objects.remove(o, do_unlink=True)
    return ao, {g: tuple(round(x, 3) for x in v) for g, v in J.items()}

def bm_scene_images(sc):
    ims = set()
    for o in sc.objects:
        for s in getattr(o, "material_slots", []):
            m = s.material
            if m and m.node_tree:
                for n in m.node_tree.nodes:
                    if n.type == 'TEX_IMAGE' and n.image: ims.add(n.image)
    return ims
def bm_finish(sc, name, maxs=1024):
    r = [o for o in sc.objects if o.type == 'ARMATURE']
    for a in r:
        for pb in a.pose.bones: pb.matrix_basis.identity()
    for im in bm_scene_images(sc):
        if max(im.size[:]) > maxs: k = maxs / max(im.size[:]); im.scale(int(im.size[0]*k), int(im.size[1]*k))
    bm_export(sc, r"C:/games/racket-game/local-bosses/" + name + ".glb")

def bm_prox_weights(ao, meshes, head_z=None, power=6):
    """Skin by distance to bone segments (2 nearest, inverse-power falloff). Verts above head_z go rigid to Head."""
    from mathutils.geometry import intersect_point_line
    segs = []
    for b in ao.data.bones:
        h = ao.matrix_world @ b.head_local; t = ao.matrix_world @ b.tail_local
        segs.append((b.name, h, t))
    for o in meshes:
        for md in list(o.modifiers):
            if md.type == 'ARMATURE': o.modifiers.remove(md)
        o.vertex_groups.clear()
        gs = {n: o.vertex_groups.new(name=n) for n, _, _ in segs}
        M = o.matrix_world
        for v in o.data.vertices:
            p = M @ v.co
            if head_z is not None and p.z > head_z: gs["Head"].add([v.index], 1.0, 'REPLACE'); continue
            ds = []
            for n, h, t in segs:
                q, f = intersect_point_line(p, h, t); f = min(1, max(0, f)); q = h.lerp(t, f)
                ds.append(((p - q).length + 1e-4, n))
            ds.sort(); (d0, n0), (d1, n1) = ds[0], ds[1]
            w0, w1 = d0 ** -power, d1 ** -power
            if d1 > d0 * 1.6: w1 = 0
            s = w0 + w1
            gs[n0].add([v.index], w0 / s, 'REPLACE')
            if w1: gs[n1].add([v.index], w1 / s, 'REPLACE')
        o.parent = ao; o.matrix_parent_inverse = ao.matrix_world.inverted()
        md = o.modifiers.new("Armature", 'ARMATURE'); md.object = ao

def bm_fill_unweighted(ao, meshes):
    """Vertices the source left unskinned (hair props parented to a bone, etc.): Head above the neck, else Chest / Hips."""
    nz = (ao.matrix_world @ ao.data.bones["Neck"].head_local).z; hz = (ao.matrix_world @ ao.data.bones["Spine"].head_local).z
    n = 0
    for o in meshes:
        gs = {g.name: g for g in o.vertex_groups}
        for g in ("Head", "Chest", "Hips"):
            if g not in gs: gs[g] = o.vertex_groups.new(name=g)
        M = o.matrix_world
        for v in o.data.vertices:
            if any(ge.weight > 0 for ge in v.groups): continue
            z = (M @ v.co).z
            gs["Head" if z > nz else "Chest" if z > hz else "Hips"].add([v.index], 1.0, 'REPLACE'); n += 1
    print("filled", n)

def bm_prenorm(meshes, ref=None, rot_z=0.0, height=1.62):
    """Bake meshes to world space (no armature), optionally turn about Z, scale/offset so ref spans z 0..height centred on x/y."""
    import math
    for o in meshes:
        o.data = o.data.copy()
        if o.data.shape_keys: o.shape_key_clear()
        M = o.matrix_world.copy(); o.parent = None; o.data.transform(M); o.matrix_world = Matrix.Identity(4)
        for md in list(o.modifiers): o.modifiers.remove(md)
    if rot_z:
        R = Matrix.Rotation(math.radians(rot_z), 4, 'Z')
        for o in meshes: o.data.transform(R)
    mn = Vector((1e9,)*3); mx = Vector((-1e9,)*3)
    for o in (ref or meshes):
        for v in o.data.vertices: mn = Vector(map(min, mn, v.co)); mx = Vector(map(max, mx, v.co))
    k = height / (mx.z - mn.z); off = Vector(((mn.x+mx.x)/2, (mn.y+mx.y)/2, mn.z))
    N = Matrix.Scale(k, 4) @ Matrix.Translation(-off)
    for o in meshes: o.data.transform(N)

def bm_est_joints(ref, H=1.62, sh=0.81, head=0.865, hip=0.53, knee=0.28, legx=0.055, shx=0.11):
    """Rough humanoid joints (A / T pose) from proportions; hands = the furthest-out vertices at arm height in `ref`."""
    J = {}
    ys = [v.co.y for o in ref for v in o.data.vertices]; cy = (min(ys) + max(ys)) / 2
    def far(sign):
        best = None
        for o in ref:
            for v in o.data.vertices:
                c = v.co
                if c.z < H * 0.45 or c.z > H * 0.9: continue
                if best is None or c.x * sign > best.x * sign: best = c.copy()
        return best
    for s, sign in (("L", 1), ("R", -1)):
        tip = far(sign); shp = Vector((sign * shx * H, cy, sh * H))
        hand = shp.lerp(tip, 0.88); elb = shp.lerp(tip, 0.47); elb.z -= 0.02 * H
        J["Arm" + s] = shp; J["Forearm" + s] = elb; J["Hand" + s] = hand
        J["Leg" + s] = Vector((sign * legx * H, cy, (hip - 0.03) * H)); J["Shin" + s] = Vector((sign * legx * 1.05 * H, cy, knee * H))
        J["Foot" + s] = Vector((sign * legx * 1.1 * H, cy, 0.045 * H))
    J["Hips"] = Vector((0, cy, hip * H)); J["Spine"] = Vector((0, cy, (hip + 0.08) * H)); J["Chest"] = Vector((0, cy, (sh - 0.1) * H))
    J["Neck"] = Vector((0, cy, (sh + 0.02) * H)); J["Head"] = Vector((0, cy, head * H))
    return J

def bm_weapon(sc, meshes, pommel, tip, length, name, axis_pts=None):
    """Signature weapon for an awakening form: pommel at the origin, blade up +Z (glTF +Y), `length` metres pommel->tip.
    pommel / tip: world points on the weapon's axis (source units). Exported to local-bosses/<name>.glb (aww_<technique>)."""
    import math
    for o in list(sc.objects):
        if o.type == 'MESH' and o not in meshes: bpy.data.objects.remove(o, do_unlink=True)
    for o in list(sc.objects):
        if o.type != 'MESH': bpy.data.objects.remove(o, do_unlink=True)
    for o in meshes:
        o.data = o.data.copy()
        M = o.matrix_world.copy(); o.parent = None; o.data.transform(M); o.matrix_world = Matrix.Identity(4)
        for md in list(o.modifiers): o.modifiers.remove(md)
        for g in list(o.vertex_groups): o.vertex_groups.remove(g)
    p0, p1 = Vector(pommel), Vector(tip)
    d = (p1 - p0); k = length / d.length
    R = d.normalized().rotation_difference(Vector((0, 0, 1))).to_matrix().to_4x4()
    T = Matrix.Scale(k, 4) @ R @ Matrix.Translation(-p0)
    for o in meshes: o.data.transform(T)
    bm_finish(sc, name)
