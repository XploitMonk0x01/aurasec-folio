"""
Builds the sentinel — the temple guard that stands at the top of the flight.

Two outputs from one source:
  public/landing-pages/watch/sentinel.glb      the interlude diorama's GLB
                                               (nodes Torso/Head, one clip each)
  public/landing-pages/watch/sentinel-geo.js   quantised geometry for the
                                               walk mode, which runs on the
                                               page's r149 global build and so
                                               cannot use the r187 GLTFLoader

Run headless:
  blender -b -P scripts/blender/build-sentinel.py

Figures are metres, Z up, facing -Y (which the glTF exporter turns into +Z).
"""
import base64
import json
import math
import os
import struct

import bpy
import bmesh
from mathutils import Euler, Vector

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
GLB_OUT = os.path.join(ROOT, "public/landing-pages/watch/sentinel.glb")
GEO_OUT = os.path.join(ROOT, "public/landing-pages/watch/sentinel-geo.js")

# A scratch scene, cleared on every run, so this can be executed in a live
# session as well as headless without touching whatever is open.
SCENE = bpy.data.scenes.get("SentinelBuild") or bpy.data.scenes.new("SentinelBuild")
if bpy.context.window:
    bpy.context.window.scene = SCENE
for _ob in list(SCENE.objects):
    bpy.data.objects.remove(_ob, do_unlink=True)
try:
    bpy.data.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)
except Exception:
    pass

CREATED = {}  # requested name → object (Blender may suffix the real name)
SEG = 28


# --------------------------------------------------------------------- palette
# Physically based: a 0.07-linear slate is almost black under one moonlit key,
# so these stay mid-valued and let the court's light do the darkening.
PALETTE = {
    "Ink": ("#66748a", 0.90, 0.0),      # robe cloth
    "InkDeep": ("#39424f", 0.88, 0.0),  # boots, hat, mantle
    "Bone": ("#e9efe7", 0.42, 0.04),    # porcelain mask
    "Vermilion": ("#e0231c", 0.66, 0.0),  # sash, cords, mask stripe
    "Wood": ("#4a3527", 0.82, 0.0),     # staff shaft
    "Iron": ("#1b2027", 0.62, 0.55),    # staff rings, fittings
}


def srgb_to_linear(c):
    c = c / 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def linear_rgba(hex_color):
    n = int(hex_color.lstrip("#"), 16)
    return [srgb_to_linear((n >> 16) & 255), srgb_to_linear((n >> 8) & 255), srgb_to_linear(n & 255), 1.0]


# ------------------------------------------------------------------ mesh build
MATERIALS = {}


def material(name):
    if name in MATERIALS:
        return MATERIALS[name]
    hex_color, rough, metal = PALETTE[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = linear_rgba(hex_color)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    MATERIALS[name] = m
    return m


def finish(name, bm, mat, smooth):
    """bmesh → object, one material, normals fixed outward."""
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    me.materials.append(material(mat))
    ob = bpy.data.objects.new(name, me)
    SCENE.collection.objects.link(ob)
    CREATED[name] = ob
    return ob


def ring(bm, z, rx, ry, cx=0.0, cy=0.0, pleats=0, amp=0.0, rot=0.0, seg=SEG, flat=0.0):
    """One closed ring of verts; pleats scallop the radius, flat squashes it."""
    vs = []
    for i in range(seg):
        a = math.tau * i / seg + rot
        k = 1.0 + amp * math.cos(pleats * a) if pleats else 1.0
        x = cx + math.cos(a) * rx * k
        y = cy + math.sin(a) * ry * k
        if flat:
            # pull the cross-section towards a rounded rectangle
            x = cx + max(-1.0, min(1.0, x / (rx * k) * 1.25)) * rx * k * (1.0 - 0.12 * flat)
            y = cy + max(-1.0, min(1.0, y / (ry * k) * 1.25)) * ry * k * (1.0 - 0.12 * flat)
        vs.append(bm.verts.new((x, y, z)))
    return vs


def loft(name, rings, mat, smooth=True, cap_bottom=True, cap_top=True, seg=SEG):
    """rings: list of kwargs dicts for ring(); each gets its own z/rx/ry."""
    bm = bmesh.new()
    layers = [ring(bm, seg=seg, **r) for r in rings]
    for a, b in zip(layers, layers[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            bm.faces.new((a[i], a[j], b[j], b[i]))
    if cap_bottom and len(layers[0]) > 2:
        bm.faces.new(list(reversed(layers[0])))
    if cap_top and len(layers[-1]) > 2:
        bm.faces.new(layers[-1])
    return finish(name, bm, mat, smooth)


def lathe(name, profile, mat, smooth=True, flutes=0, flute_amp=0.0, seg=48):
    """profile: [(radius, z)] bottom → top, revolved around Z."""
    bm = bmesh.new()
    layers = []
    for r, z in profile:
        vs = []
        for i in range(seg):
            a = math.tau * i / seg
            k = 1.0 + (flute_amp * math.cos(flutes * a) if flutes else 0.0)
            vs.append(bm.verts.new((math.cos(a) * r * k, math.sin(a) * r * k, z)))
        layers.append(vs)
    for a, b in zip(layers, layers[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(list(reversed(layers[0])))
    bm.faces.new(layers[-1])
    return finish(name, bm, mat, smooth)


def tube(name, a, b, r0, r1, mat, seg=16, smooth=True):
    """A capped cone between two world points."""
    a, b = Vector(a), Vector(b)
    axis = (b - a)
    length = axis.length
    q = axis.to_track_quat("Z", "Y")
    bm = bmesh.new()
    lo = [bm.verts.new(Vector((math.cos(math.tau * i / seg) * r0, math.sin(math.tau * i / seg) * r0, 0))) for i in range(seg)]
    hi = [bm.verts.new(Vector((math.cos(math.tau * i / seg) * r1, math.sin(math.tau * i / seg) * r1, length))) for i in range(seg)]
    for i in range(seg):
        j = (i + 1) % seg
        bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
    bm.faces.new(list(reversed(lo)))
    bm.faces.new(hi)
    bmesh.ops.transform(bm, matrix=q.to_matrix().to_4x4(), verts=bm.verts)
    bmesh.ops.translate(bm, vec=a, verts=bm.verts)
    return finish(name, bm, mat, smooth)


def plate(name, w, h, z0, bend, mat, seg_x=12, seg_z=8, cx=0.0, cy=0.0, y_front=0.0, smooth=True):
    """A curved shield: a grid bent around Z, bulging towards -Y (the face)."""
    bm = bmesh.new()
    grid = []
    for j in range(seg_z + 1):
        row = []
        z = z0 + h * j / seg_z
        for i in range(seg_x + 1):
            x = -w / 2 + w * i / seg_x
            y = y_front - bend * (x / (w / 2)) ** 2
            row.append(bm.verts.new((cx + x, cy + y, z)))
        grid.append(row)
    for j in range(seg_z):
        for i in range(seg_x):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    # give it thickness so it is never paper-thin in silhouette
    ob = finish(name, bm, mat, smooth)
    solid = ob.modifiers.new("solid", "SOLIDIFY")
    solid.thickness = 0.012
    solid.offset = 0.0
    return ob


def face_patch(name, mat, centre, radii, az, el, seg_a=10, seg_e=8, out=1.0, smooth=True):
    """A patch of an ellipsoid — the mask and everything printed on it."""
    cx, cy, cz = centre
    rx, ry, rz = radii
    a0, a1 = az
    e0, e1 = el
    bm = bmesh.new()
    grid = []
    for j in range(seg_e + 1):
        e = e0 + (e1 - e0) * j / seg_e
        row = []
        for i in range(seg_a + 1):
            a = a0 + (a1 - a0) * i / seg_a
            row.append(bm.verts.new((
                cx + rx * out * math.sin(a) * math.cos(e),
                cy - ry * out * math.cos(a) * math.cos(e),
                cz + rz * out * math.sin(e),
            )))
        grid.append(row)
    for j in range(seg_e):
        for i in range(seg_a):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    return finish(name, bm, mat, smooth)


def box(name, size, loc, mat, rot=(0, 0, 0), smooth=False):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if any(rot):
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Euler(rot).to_matrix(), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(loc), verts=bm.verts)
    return finish(name, bm, mat, smooth)


# ------------------------------------------------------------------- the figure
# Skeleton of pivots the animation drives. Everything is parented into these so
# the diorama's clip moves a real hierarchy, not a stand-in root.
def empty(name, z):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.1
    e.location = (0, 0, z)
    SCENE.collection.objects.link(e)
    CREATED[name] = e
    return e


ROOT = empty("Sentinel", 0.0)
TORSO = empty("Torso", 1.00)
HEAD = empty("Head", 1.44)

parts = []

# ---- boots: toe box plus a wrapped ankle, splayed slightly outwards
for side, sx in (("L", -1), ("R", 1)):
    parts.append(box(f"Boot{side}", (0.105, 0.235, 0.115), (sx * 0.115, -0.02, 0.058), "InkDeep"))
    parts.append(loft(f"Kyahan{side}", [
        dict(z=0.10, rx=0.078, ry=0.085, cx=sx * 0.115),
        dict(z=0.20, rx=0.072, ry=0.078, cx=sx * 0.115),
        dict(z=0.34, rx=0.066, ry=0.071, cx=sx * 0.115),
    ], "InkDeep"))

# ---- legs: a wrapped shin, only the part below the hakama is ever seen
for side, sx in (("L", -1), ("R", 1)):
    parts.append(loft(f"Shin{side}", [
        dict(z=0.30, rx=0.062, ry=0.066, cx=sx * 0.115),
        dict(z=0.50, rx=0.068, ry=0.072, cx=sx * 0.115),
        dict(z=0.70, rx=0.078, ry=0.082, cx=sx * 0.115),
    ], "Ink"))

# ---- hakama: wide pleated trousers, the mass that makes the silhouette
parts.append(loft("Hakama", [
    dict(z=0.36, rx=0.315, ry=0.265, pleats=11, amp=0.09),
    dict(z=0.58, rx=0.30, ry=0.258, pleats=11, amp=0.085),
    dict(z=0.80, rx=0.255, ry=0.222, pleats=9, amp=0.065),
    dict(z=0.96, rx=0.21, ry=0.18, pleats=7, amp=0.045),
    dict(z=1.04, rx=0.185, ry=0.16),
], "Ink"))

# ---- torso: kimono, narrowing to the waist and squaring at the shoulders
parts.append(loft("Torso", [
    dict(z=1.00, rx=0.185, ry=0.155),
    dict(z=1.14, rx=0.192, ry=0.152),
    dict(z=1.26, rx=0.212, ry=0.158),
    dict(z=1.36, rx=0.238, ry=0.162),
    dict(z=1.415, rx=0.215, ry=0.15),
], "Ink"))

# crossed lapels: two flat strips down the chest, the kimono's one readable line
for side, sx in (("L", -1), ("R", 1)):
    parts.append(box(f"Lapel{side}", (0.055, 0.012, 0.30), (sx * 0.062, -0.150, 1.245), "InkDeep",
                     rot=(0, sx * 0.20, 0)))

# ---- mantle: a short shoulder cape that breaks the shoulder line
parts.append(loft("Mantle", [
    dict(z=1.28, rx=0.245, ry=0.195, pleats=13, amp=0.035),
    dict(z=1.36, rx=0.268, ry=0.208, pleats=13, amp=0.04),
    dict(z=1.445, rx=0.20, ry=0.165),
], "InkDeep"))

# ---- obi: the vermilion band, with a knot and two tails down the back
parts.append(loft("Sash", [
    dict(z=1.045, rx=0.196, ry=0.168),
    dict(z=1.075, rx=0.202, ry=0.173),
    dict(z=1.115, rx=0.196, ry=0.168),
], "Vermilion"))
parts.append(box("ObiKnot", (0.10, 0.07, 0.075), (0.0, 0.175, 1.08), "Vermilion"))
for side, sx in (("L", -1), ("R", 1)):
    parts.append(box(f"ObiTail{side}", (0.055, 0.012, 0.26), (sx * 0.05, 0.196, 0.965), "Vermilion",
                     rot=(0.08, sx * 0.18, 0)))

# ---- arms: wide kimono sleeves hanging off the shoulders
for side, sx in (("L", -1), ("R", 1)):
    parts.append(loft(f"Sleeve{side}", [
        dict(z=1.38, rx=0.072, ry=0.088, cx=sx * 0.205),
        dict(z=1.26, rx=0.082, ry=0.10, cx=sx * 0.225),
        dict(z=1.09, rx=0.098, ry=0.112, cx=sx * 0.235, pleats=8, amp=0.055),
        dict(z=0.99, rx=0.074, ry=0.086, cx=sx * 0.235, pleats=8, amp=0.045),
    ], "Ink"))
    parts.append(loft(f"Hand{side}", [
        dict(z=0.90, rx=0.040, ry=0.046, cx=sx * 0.235),
        dict(z=0.945, rx=0.047, ry=0.052, cx=sx * 0.235),
        dict(z=0.99, rx=0.042, ry=0.046, cx=sx * 0.235),
    ], "InkDeep"))

# ---- collar: the stand that closes the robe at the throat
parts.append(loft("Collar", [
    dict(z=1.395, rx=0.088, ry=0.082),
    dict(z=1.44, rx=0.075, ry=0.07),
], "InkDeep"))

# ---- neck + skull
parts.append(loft("Neck", [
    dict(z=1.40, rx=0.055, ry=0.055),
    dict(z=1.47, rx=0.05, ry=0.05),
], "InkDeep"))
parts.append(loft("Skull", [
    dict(z=1.445, rx=0.088, ry=0.094),
    dict(z=1.50, rx=0.106, ry=0.112),
    dict(z=1.585, rx=0.11, ry=0.116),
    dict(z=1.655, rx=0.099, ry=0.103),
    dict(z=1.705, rx=0.062, ry=0.064),
], "InkDeep"))

# ---- the mask: bone porcelain laid over the face, so it wraps the skull
SKULL_C = (0.0, 0.0, 1.575)
SKULL_R = (0.113, 0.119, 0.142)
parts.append(face_patch("Mask", "Bone", SKULL_C, SKULL_R, (-0.62, 0.62), (-0.52, 0.46), out=1.055))
for side, sx in (("L", -1), ("R", 1)):
    parts.append(face_patch(f"EyeSlit{side}", "Iron", SKULL_C, SKULL_R,
                            (sx * 0.36 - 0.16, sx * 0.36 + 0.16), (0.03, 0.13), seg_a=3, seg_e=2, out=1.075))
parts.append(face_patch("MaskStripe", "Vermilion", SKULL_C, SKULL_R,
                        (-0.055, 0.055), (-0.42, 0.30), seg_a=2, seg_e=6, out=1.075))

# ---- kasa: straw hat with a turned-down brim, fluted like woven straw
parts.append(lathe("Kasa", [
    (0.012, 1.858), (0.05, 1.850), (0.10, 1.828), (0.16, 1.792),
    (0.215, 1.748), (0.252, 1.706), (0.268, 1.676), (0.262, 1.662),
], "InkDeep", flutes=24, flute_amp=0.014))
parts.append(lathe("KasaBand", [
    (0.072, 1.833), (0.086, 1.830), (0.086, 1.817), (0.072, 1.820),
], "Vermilion", seg=28))

# ---- the staff: shaft, iron cap, three rings, and the lantern it carries
STAFF_X, STAFF_Y = 0.355, -0.03
parts.append(tube("Staff", (STAFF_X, STAFF_Y, 0.0), (STAFF_X, STAFF_Y, 1.99), 0.017, 0.014, "Wood", seg=14))
parts.append(tube("StaffCap", (STAFF_X, STAFF_Y, 1.99), (STAFF_X, STAFF_Y, 2.07), 0.026, 0.012, "Iron", seg=14))
for i, z in enumerate((1.90, 1.955, 2.01)):
    r = 0.052 + i * 0.004
    parts.append(tube(f"StaffRing{i}", (STAFF_X, STAFF_Y, z), (STAFF_X, STAFF_Y, z + 0.010), r, r, "Iron", seg=18))

# ---- hierarchy: everything hangs off the pivots the clip animates
bpy.context.view_layer.update()
torso_children = ["Torso", "Mantle", "Sash", "ObiKnot", "LapelL", "LapelR",
                  "SleeveL", "SleeveR", "HandL", "HandR", "Neck", "Skull",
                  "Mask", "EyeSlitL", "EyeSlitR", "MaskStripe", "Kasa",
                  "KasaBand", "ObiTailL", "ObiTailR"]
head_children = ["Neck", "Skull", "Mask", "EyeSlitL", "EyeSlitR", "MaskStripe", "Kasa", "KasaBand"]

for name in head_children:
    ob = CREATED[name]
    ob.parent = HEAD
    ob.matrix_parent_inverse = HEAD.matrix_world.inverted()
for name in torso_children:
    ob = CREATED[name]
    if name in head_children:
        continue
    ob.parent = TORSO
    ob.matrix_parent_inverse = TORSO.matrix_world.inverted()

TORSO.parent = ROOT
HEAD.parent = TORSO
HEAD.matrix_parent_inverse = TORSO.matrix_world.inverted()

for ob in SCENE.objects:
    if ob.type == "MESH" and ob.parent is None:
        ob.parent = ROOT

# staff is carried in the right hand: parent it to the torso, not the head
staff = [CREATED[n] for n in ("Staff", "StaffCap") + tuple(f"StaffRing{i}" for i in range(3))]
for ob in staff:
    ob.parent = TORSO
    ob.matrix_parent_inverse = TORSO.matrix_world.inverted()

# ---- idle: a few degrees of sway over six seconds, head a beat behind.
# Blender exports one clip per animated node, so the diorama plays both.
for ob, axis, amp in ((TORSO, 2, 0.020), (HEAD, 0, 0.030)):
    ob.rotation_mode = "XYZ"
    act = bpy.data.actions.new(f"{ob.name}Idle")
    ob.animation_data_create()
    ob.animation_data.action = act
    for frame, k in ((1, 0.0), (37, 1.0), (73, 0.0), (109, -1.0), (145, 0.0)):
        ob.rotation_euler[axis] = amp * k
        ob.keyframe_insert(data_path="rotation_euler", index=axis, frame=frame)

# Blender 5 stores keys in action slots; the default curve interpolation is fine.

# ------------------------------------------------------------------- outputs
os.makedirs(os.path.dirname(GLB_OUT), exist_ok=True)

bpy.ops.object.select_all(action="DESELECT")
bpy.context.scene.frame_start = 1
bpy.context.scene.frame_end = 145
bpy.context.scene.render.fps = 24

bpy.ops.export_scene.gltf(
    filepath=GLB_OUT,
    export_format="GLB",
    # the whole active scene is the build; selecting would also export the
    # reader's own objects, whose select state is global
    use_selection=False,
    use_active_scene=True,  # or every scene in the file is exported
    export_apply=True,
    export_animations=True,
    export_animation_mode="SCENE",
    export_frame_range=True,
    export_yup=True,
    export_normals=True,
    export_texcoords=False,
    export_materials="EXPORT",
)

# quantised geometry for the r149 walk-mode scene
PARTS = []


def emit(ob):
    me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    me.calc_loop_triangles()
    mw = ob.matrix_world
    verts = [mw @ v.co for v in me.vertices]
    if not verts:
        return
    idx = []
    for tri in me.loop_triangles:
        idx.extend(tri.vertices)
    smooth = any(p.use_smooth for p in me.polygons)
    mat = me.materials[0].name if me.materials else "Ink"
    if mat not in PALETTE:
        mat = "Ink"
    PARTS.append((ob.name, mat, smooth, verts, idx))
    ob.to_mesh_clear()


for ob in SCENE.objects:
    if ob.type == "MESH":
        emit(ob)

# bake the whole thing into world space: the game rebuilds one static group
all_pts = [v for p in PARTS for v in p[3]]
mn = Vector((min(v.x for v in all_pts), min(v.y for v in all_pts), min(v.z for v in all_pts)))
mx = Vector((max(v.x for v in all_pts), max(v.y for v in all_pts), max(v.z for v in all_pts)))
height = mx.z - mn.z  # quantise to millimetres, origin stays at the feet

out_parts = []
for name, mat, smooth, verts, idx in PARTS:
    flat = []
    for v in verts:
        flat.extend((round(v.x * 1000), round(v.y * 1000), round((v.z - mn.z) * 1000)))
    out_parts.append({
        "n": name,
        "m": mat,
        "s": 1 if smooth else 0,
        # glTF is Y-up: Blender (x, y, z) → (x, z, -y)
        "p": base64.b64encode(struct.pack(f"<{len(flat)}h", *flat)).decode(),
        "i": base64.b64encode(struct.pack(f"<{len(idx)}H", *idx)).decode(),
    })

with open(GEO_OUT, "w") as f:
    f.write("/* generated by scripts/blender/build-sentinel.py — do not edit */\n")
    f.write("window.SENTINEL_GEO=")
    json.dump({
        "unit": 1000.0,
        "height": round(height * 1000),
        "parts": out_parts,
    }, f, separators=(",", ":"))
    f.write(";\n")

tris = sum(len(p[4]) // 3 for p in PARTS)
print(f"wrote {GLB_OUT}")
print(f"wrote {GEO_OUT} — {len(PARTS)} parts, {tris} triangles, {os.path.getsize(GEO_OUT)//1024} KB")

# leave the reader's file as it was found: the scratch scene goes with the run
if bpy.context.window:
    others = [sc for sc in bpy.data.scenes if sc != SCENE]
    bpy.context.window.scene = others[0] if others else SCENE
for _ob in list(SCENE.objects):
    bpy.data.objects.remove(_ob, do_unlink=True)
if SCENE.users == 0 or len(bpy.data.scenes) > 1:
    bpy.data.scenes.remove(SCENE)
