"""
Builds the KAGE Night Temple — the whole walk-mode environment as a live
Blender scene, in a new scene called "KAGE Night Temple" (the reader's own
default Scene with Cube/Light/Camera is left alone).

Run headless:
  blender -b -P scripts/blender/build-night-scene.py

Or in a live session (e.g. through the Blender MCP execute code tool):
  exec(compile(open("scripts/blender/build-night-scene.py").read(),
               "build-night-scene.py", "exec"))

Layout matches the game's coordinates: Blender X = game x, Blender Y = game z,
Blender Z = game y-up. The court is +Y, the stairs climb toward -Y (from -11 to
-33), and the hall sits at Y = -44 on the 7 m podium. Saves the scene to
scripts/blender/kage-night.blend and writes a tally to stdout.
"""
import math
import os
import random

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BLEND_OUT = os.path.join(ROOT, "scripts/blender/kage-night.blend")
SENTINEL_GLB = os.path.join(ROOT, "public/landing-pages/watch/sentinel.glb")
TORO_GLB = os.path.join(ROOT, "public/landing-pages/watch/toro.glb")
NIGHT_GLB = os.path.join(ROOT, "public/landing-pages/walk-env/night-temple.glb")
SCENE_NAME = "KAGE Night Temple"

random.seed(19)

# ------------------------------------------------------------------ scratch scene
sc = bpy.data.scenes.get(SCENE_NAME)
if sc is not None:
    for ob in list(sc.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for col in list(sc.collection.children):
        bpy.data.collections.remove(col)
else:
    sc = bpy.data.scenes.new(SCENE_NAME)
if bpy.context.window:
    bpy.context.window.scene = sc
sc.frame_start = 1
sc.frame_end = 240
sc.render.fps = 24

# drop any orphaned data from a previous build
try:
    bpy.data.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)
except Exception:
    pass


def collection(name):
    col = bpy.data.collections.new(name)
    sc.collection.children.link(col)
    return col


COL_GROUND = collection("01 · Court & Path")
COL_TORII = collection("02 · Torii Gate")
COL_STAIRS = collection("03 · Stairs")
COL_LANTERNS = collection("04 · Lanterns")
COL_TEMPLE = collection("05 · Temple Hall")
COL_TREES = collection("06 · Maples")
COL_FLORA = collection("07 · Rocks & Flora")
COL_SENTINEL = collection("08 · Sentinel")
COL_LIGHT = collection("09 · Lights")
COL_CAMERA = collection("10 · Camera")

# -------------------------------------------------------------------- palette
def srgb(c):
    c = c / 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def rgba(hex_color, a=1.0):
    h = hex_color.lstrip("#")
    return (srgb(int(h[0:2], 16)), srgb(int(h[2:4], 16)), srgb(int(h[4:6], 16)), a)


# name: (hex, roughness, metallic, emission hex or None, emission strength)
PALETTE = {
    "ground":       ("#1c2a22", 0.96, 0.00, None, 0),
    "moss":         ("#33603a", 0.95, 0.00, None, 0),
    "moss_dark":    ("#1f3726", 0.95, 0.00, None, 0),
    "stone":        ("#6d7983", 0.82, 0.02, None, 0),
    "stone_light":  ("#828e96", 0.80, 0.02, None, 0),
    "stone_dark":   ("#4c565d", 0.86, 0.02, None, 0),
    "stone_warm":   ("#71695f", 0.84, 0.02, None, 0),
    "vermillion":   ("#b53024", 0.46, 0.06, None, 0),
    "vermilion_dk": ("#5a1a16", 0.55, 0.05, None, 0),
    "charcoal":     ("#1c2126", 0.62, 0.10, None, 0),
    "timber":       ("#3a2c24", 0.86, 0.02, None, 0),
    "timber_warm":  ("#5a4334", 0.82, 0.02, None, 0),
    "brass":        ("#b58a3e", 0.30, 0.85, None, 0),
    "copper":       ("#547a70", 0.46, 0.62, None, 0),
    "iron":         ("#15191d", 0.52, 0.60, None, 0),
    "paper":        ("#ffc27a", 0.55, 0.00, "#ff9a44", 4.2),
    "paper_soft":   ("#ffb86e", 0.55, 0.00, "#ff8f3c", 2.4),
    "bark":         ("#2a201c", 0.92, 0.00, None, 0),
    "bark_light":   ("#45352a", 0.90, 0.00, None, 0),
    "blossom_dark": ("#6b2235", 0.82, 0.00, None, 0),
    "blossom_deep": ("#8c2c40", 0.78, 0.00, None, 0),
    "blossom_rose": ("#c95c72", 0.74, 0.00, None, 0),
    "blossom_pale": ("#dd94a2", 0.72, 0.00, None, 0),
    "leaf":         ("#2d5a43", 0.86, 0.00, None, 0),
    "leaf_bright":  ("#3e7a58", 0.84, 0.00, None, 0),
    "lily":         ("#d81f36", 0.58, 0.00, "#c2101f", 0.55),
    "lily_core":    ("#f7d36a", 0.50, 0.00, "#ffc24d", 1.2),
    "moon":         ("#f08a90", 0.80, 0.00, "#ff6d74", 2.6),
    "firefly":      ("#d8ffb4", 0.50, 0.00, "#bfffa0", 6.0),
}

MATS = {}


def mat(name):
    if name in MATS:
        return MATS[name]
    hexcol, rough, metal, emit, estr = PALETTE[name]
    m = bpy.data.materials.new("KAGE_" + name)
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = rgba(hexcol)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if emit:
        bsdf.inputs["Emission Color"].default_value = rgba(emit)
        bsdf.inputs["Emission Strength"].default_value = estr
    m.diffuse_color = rgba(hexcol)
    MATS[name] = m
    return m


# ------------------------------------------------------------------ mesh builder
class Part:
    """One bmesh with named material slots; faces keep per-face smooth flags."""

    def __init__(self, name, mat_names):
        self.name = name
        self.mat_names = list(mat_names)
        self.bm = bmesh.new()
        self.slot = 0
        self.smooth = True

    def use(self, name):
        self.slot = self.mat_names.index(name)
        return self

    def flat(self):
        self.smooth = False
        return self

    def soft(self):
        self.smooth = True
        return self

    def _tag(self, n0):
        self.bm.faces.ensure_lookup_table()
        for f in self.bm.faces[n0:]:
            f.material_index = self.slot
            f.smooth = self.smooth

    # ---- primitives -------------------------------------------------------
    def box(self, size, loc=(0, 0, 0), rot=(0, 0, 0)):
        n0 = len(self.bm.faces)
        m = (Matrix.Translation(loc) @ Euler(rot, "XYZ").to_matrix().to_4x4()
             @ Matrix.Diagonal((size[0], size[1], size[2], 1.0)))
        bmesh.ops.create_cube(self.bm, size=1.0, matrix=m)
        self._tag(n0)

    def stone_block(self, size, loc=(0, 0, 0), bevel=0.035, rot_z=0.0):
        """A box with a chamfered top rim, so moon/lantern light catches an edge."""
        n0 = len(self.bm.faces)
        w, d, h = size
        bx, by, bz = w * 0.5, d * 0.5, h * 0.5
        ibx, iby = max(0.01, bx - bevel), max(0.01, by - bevel)
        mz = bz - bevel
        coords = [
            (-bx, -by, -bz), (bx, -by, -bz), (bx, by, -bz), (-bx, by, -bz),
            (-bx, -by, mz), (bx, -by, mz), (bx, by, mz), (-bx, by, mz),
            (-ibx, -iby, bz), (ibx, -iby, bz), (ibx, iby, bz), (-ibx, iby, bz),
        ]
        ca, sa = math.cos(rot_z), math.sin(rot_z)
        vs = []
        for (x, y, z) in coords:
            vs.append(self.bm.verts.new((loc[0] + x * ca - y * sa,
                                         loc[1] + x * sa + y * ca,
                                         loc[2] + z)))
        b, m, t = vs[0:4], vs[4:8], vs[8:12]
        self.bm.faces.new((b[3], b[2], b[1], b[0]))
        for k in range(4):
            j = (k + 1) % 4
            self.bm.faces.new((b[k], b[j], m[j], m[k]))
            self.bm.faces.new((m[k], m[j], t[j], t[k]))
        self.bm.faces.new(t)
        self._tag(n0)

    def cyl(self, r_bot, r_top, h, loc=(0, 0, 0), rot=(0, 0, 0), seg=16):
        n0 = len(self.bm.faces)
        m = Matrix.Translation(loc) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.create_cone(self.bm, cap_ends=True, cap_tris=False, segments=seg,
                              radius1=r_bot, radius2=r_top, depth=h, matrix=m)
        self._tag(n0)

    def sphere(self, r, loc=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0), seg=14, rings=9):
        n0 = len(self.bm.faces)
        m = (Matrix.Translation(loc) @ Euler(rot, "XYZ").to_matrix().to_4x4()
             @ Matrix.Diagonal((scale[0], scale[1], scale[2], 1.0)))
        bmesh.ops.create_uvsphere(self.bm, u_segments=seg, v_segments=rings, radius=r, matrix=m)
        self._tag(n0)

    def tube(self, a, b, r0, r1, seg=10):
        a, b = Vector(a), Vector(b)
        d = b - a
        if d.length < 1e-6:
            return
        n0 = len(self.bm.faces)
        q = d.to_track_quat("Z", "Y")
        m = Matrix.Translation((a + b) * 0.5) @ q.to_matrix().to_4x4()
        bmesh.ops.create_cone(self.bm, cap_ends=True, cap_tris=False, segments=seg,
                              radius1=r0, radius2=r1, depth=d.length, matrix=m)
        self._tag(n0)

    def lathe(self, profile, seg=24, loc=(0, 0, 0), rot=(0, 0, 0), cap_bottom=True, cap_top=True):
        nv0 = len(self.bm.verts)
        nf0 = len(self.bm.faces)
        rings = []
        for r, z in profile:
            ring = []
            for i in range(seg):
                a = math.tau * i / seg
                ring.append(self.bm.verts.new((math.cos(a) * r, math.sin(a) * r, z)))
            rings.append(ring)
        for a, b in zip(rings, rings[1:]):
            for i in range(seg):
                j = (i + 1) % seg
                # explicit uv winding: handle profile going up or down
                self.bm.faces.new((a[i], a[j], b[j], b[i]))
        if cap_bottom:
            self.bm.faces.new(list(reversed(rings[0])))
        if cap_top:
            self.bm.faces.new(rings[-1])
        self.bm.verts.ensure_lookup_table()
        m = Matrix.Translation(loc) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.transform(self.bm, matrix=m, verts=self.bm.verts[nv0:])
        self._tag(nf0)

    def curved_beam(self, x0, x1, yc, zc, half_h, half_d, lift, power=2.4, segs=36):
        n0 = len(self.bm.faces)
        hx = max(abs(x0), abs(x1))
        rows = []
        for i in range(segs + 1):
            x = x0 + (x1 - x0) * i / segs
            z = zc + lift * (abs(x) / hx) ** power
            rows.append([
                self.bm.verts.new((x, yc - half_d, z - half_h)),
                self.bm.verts.new((x, yc + half_d, z - half_h)),
                self.bm.verts.new((x, yc + half_d, z + half_h)),
                self.bm.verts.new((x, yc - half_d, z + half_h)),
            ])
        for i in range(segs):
            for k in range(4):
                self.bm.faces.new((rows[i][k], rows[i][(k + 1) % 4],
                                   rows[i + 1][(k + 1) % 4], rows[i + 1][k]))
        self.bm.faces.new(list(reversed(rows[0])))
        self.bm.faces.new(rows[-1])
        self._tag(n0)

    # ---- output -----------------------------------------------------------
    def mesh(self):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me)
        self.bm.free()
        for name in self.mat_names:
            me.materials.append(mat(name))
        return me

    def finish(self, col, loc=(0, 0, 0), rot_z=0.0, scale=1.0):
        me = self.mesh()
        ob = bpy.data.objects.new(self.name, me)
        ob.location = loc
        ob.rotation_euler = (0, 0, rot_z)
        ob.scale = (scale, scale, scale) if isinstance(scale, (int, float)) else scale
        col.objects.link(ob)
        return ob


def inst(mesh, name, col, loc, rot_z=0.0, scale=1.0, tilt=(0.0, 0.0)):
    ob = bpy.data.objects.new(name, mesh)
    ob.location = loc
    ob.rotation_euler = (tilt[0], tilt[1], rot_z)
    ob.scale = (scale, scale, scale) if isinstance(scale, (int, float)) else scale
    col.objects.link(ob)
    return ob


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3.0 - 2.0 * t)


# ------------------------------------------------------------------ terrain
def ground_z(x, y):
    ax = abs(x)
    if y > -10.8:
        z = 0.0
        if ax > 8.0:
            k = smooth(min(1.0, (ax - 8.0) / 10.0))
            z += k * (0.85 + 0.30 * math.sin(x * 0.35 + 1.0) * math.cos(y * 0.28))
            z += smooth(min(1.0, max(0.0, ax - 16.0) / 10.0)) * 1.5
        return z
    if y > -33.0:
        t = (-10.8 - y) / 22.2
        rise = 7.0 * smooth(t)
        if ax <= 5.4:
            return 0.0
        z = rise * smooth(min(1.0, (ax - 5.4) / 3.6))
    else:
        z = 7.0 * (1.0 - smooth(max(0.0, ax - 9.5) / 6.0))
    if ax > 10.0 and y > -34.0:
        k = smooth(min(1.0, (ax - 10.0) / 12.0))
        z += k * (0.55 + 0.25 * math.sin(x * 0.32) * math.cos(y * 0.26))
    return z


def build_ground():
    P = Part("CourtTerrain", ["ground"])
    bm = P.bm
    X0, X1, Y0, Y1, STEP = -44.0, 44.0, -72.0, 44.0, 0.8
    nx = int((X1 - X0) / STEP) + 1
    ny = int((Y1 - Y0) / STEP) + 1
    grid = []
    for iy in range(ny):
        y = Y0 + iy * STEP
        row = []
        for ix in range(nx):
            x = X0 + ix * STEP
            row.append(bm.verts.new((x, y, ground_z(x, y))))
        grid.append(row)
    for iy in range(ny - 1):
        for ix in range(nx - 1):
            bm.faces.new((grid[iy][ix], grid[iy][ix + 1],
                          grid[iy + 1][ix + 1], grid[iy + 1][ix]))
    P.soft().use("ground").finish(COL_GROUND)


# ------------------------------------------------------------------ stone path
def build_path():
    P = Part("SteppingSlabs", ["stone", "stone_dark", "stone_warm"])
    rnd = random.Random(41)
    cols = (-1.62, -0.54, 0.54, 1.62)
    y = 12.9
    row = 0
    while y > -9.8:
        for cx in cols:
            w = 1.02 + (rnd.random() - 0.5) * 0.06
            d = 0.92 + rnd.uniform(-0.05, 0.05)
            px = cx + rnd.uniform(-0.025, 0.025) + (0.05 if row % 2 else 0.0) * 0
            py = y + rnd.uniform(-0.03, 0.03)
            top = 0.052 + rnd.uniform(-0.006, 0.006)
            P.flat().use(rnd.choice(("stone", "stone", "stone_dark", "stone_warm")))
            P.box((w, d, 0.10), (px, py, top - 0.05), rot=(0, 0, rnd.uniform(-0.02, 0.02)))
        # curbs lining the avenue
        for s in (-1, 1):
            P.flat().use(rnd.choice(("stone_dark", "stone_warm", "stone")))
            P.box((0.36 + rnd.random() * 0.08, 0.98 + rnd.random() * 0.10, 0.20),
                  (s * 2.46 + rnd.uniform(-0.03, 0.03), y + rnd.uniform(-0.04, 0.04), 0.085),
                  rot=(0, 0, rnd.uniform(-0.02, 0.02)))
        y -= 1.06
        row += 1
    P.finish(COL_GROUND)

    # paved apron on the top landing, where the sentinel keeps his post
    A = Part("LandingPavers", ["stone", "stone_dark", "stone_warm"])
    rnd2 = random.Random(77)
    for iy in range(7):
        py = -33.25 - iy * 0.95
        for ix in range(7):
            px = -4.2 + ix * 1.4 + (0.35 if iy % 2 else 0.0) - 0.1
            if abs(px) > 4.8:
                continue
            A.flat().use(rnd2.choice(("stone", "stone_dark", "stone_warm")))
            A.box((1.34, 0.88, 0.09), (px, py, 7.008), rot=(0, 0, rnd2.uniform(-0.015, 0.015)))
    A.finish(COL_GROUND)


# ------------------------------------------------------------------ torii
def build_torii():
    Y = -8.6
    P = Part("ToriiGate", ["vermillion", "charcoal", "brass", "stone_dark", "vermilion_dk"])
    for sx in (-1, 1):
        x = sx * 2.62
        P.soft().use("stone_dark")
        P.cyl(0.44, 0.38, 0.20, (x, Y, 0.10), seg=18)
        P.use("vermillion")
        P.cyl(0.30, 0.24, 6.2, (x, Y, 3.1), seg=20)
        P.use("charcoal")
        P.cyl(0.345, 0.345, 0.10, (x, Y, 0.24), seg=20)
        P.cyl(0.335, 0.335, 0.10, (x, Y, 0.50), seg=20)
        P.use("brass")
        P.cyl(0.315, 0.315, 0.09, (x, Y, 4.98), seg=20)
        P.cyl(0.315, 0.315, 0.07, (x, Y, 5.70), seg=20)
    # tie beam
    P.flat().use("vermillion")
    P.box((7.6, 0.30, 0.38), (0, Y, 5.0))
    P.flat().use("vermilion_dk")
    for sx in (-1, 1):
        P.box((0.10, 0.34, 0.42), (sx * 3.82, Y, 5.0))
    # centre strut + hanging plaque facing the approaching walker (+Y)
    P.flat().use("vermillion")
    P.box((0.34, 0.28, 1.0), (0, Y, 5.66))
    P.use("brass")
    P.box((0.74, 0.10, 0.88), (0, Y + 0.20, 5.66))
    P.use("charcoal")
    P.box((0.52, 0.12, 0.62), (0, Y + 0.23, 5.66))
    # curved shimaki + kasagi + dark roof cap, ends sweeping upward
    P.soft().use("vermillion")
    P.curved_beam(-4.45, 4.45, Y, 6.22, 0.17, 0.25, 0.30, power=2.4)
    P.use("vermillion")
    P.curved_beam(-5.0, 5.0, Y, 6.58, 0.22, 0.34, 0.42, power=2.5)
    P.use("charcoal")
    P.curved_beam(-5.15, 5.15, Y, 6.84, 0.075, 0.44, 0.46, power=2.5)
    for sx in (-1, 1):
        P.use("vermilion_dk")
        P.box((0.16, 0.72, 0.30), (sx * 5.12, Y, 7.32))
    P.finish(COL_TORII)


# ------------------------------------------------------------------ stairs
STAIR_Z0 = -11.0
STAIR_RUN = 0.55
STAIR_STEPS = 40
STAIR_H = 7.0 / STAIR_STEPS


def stair_w(i):
    return 8.4 + (STAIR_STEPS - i) * 0.052


def step_at(y):
    return max(0.0, (STAIR_Z0 - y) / STAIR_RUN - 0.5)


def cheek_top(y):
    return (step_at(y) + 1.0) * STAIR_H + 0.45


def cheek_x(y):
    i = step_at(y)
    return (8.4 + (STAIR_STEPS - i) * 0.052) / 2.0 + 0.42


def build_giboshi(P, x, y, z, sca=1.0):
    P.soft().use("brass")
    prof = [(0.001, 0.0), (0.145, 0.0), (0.15, 0.03), (0.09, 0.06), (0.085, 0.10),
            (0.145, 0.16), (0.155, 0.22), (0.12, 0.29), (0.06, 0.35), (0.018, 0.41), (0.002, 0.45)]
    P.lathe([(r * sca, z + h * sca) for r, h in prof], seg=16, loc=(x, y, z))


def build_stairs():
    rnd = random.Random(9137)
    TONES = ("stone", "stone", "stone_light", "stone_warm", "stone_dark")
    # ---- treads: chamfered ashlar blocks, recessed risers, moss in the joints
    T = Part("StairTreads", ["stone", "stone_light", "stone_dark", "stone_warm", "moss"])
    for i in range(STAIR_STEPS):
        y_front = STAIR_Z0 - i * STAIR_RUN
        z_top = (i + 1) * STAIR_H
        w = stair_w(i)
        blocks = 5 if i % 2 == 0 else 6
        bw = (w - 0.10) / blocks
        for b in range(blocks):
            bx = -w * 0.5 + 0.05 + (b + 0.5) * bw
            jx = rnd.uniform(-0.012, 0.012)
            T.flat().use(rnd.choice(TONES))
            T.stone_block((bw - 0.024, STAIR_RUN + 0.02, STAIR_H - 0.006),
                          (bx + jx, y_front - STAIR_RUN * 0.5, z_top - STAIR_H * 0.5 - 0.004),
                          bevel=0.032, rot_z=rnd.uniform(-0.004, 0.004))
            # recessed riser face sets the nose back in shadow
            T.flat().use("stone_dark" if (b + i) % 3 else "stone_warm")
            T.box((bw - 0.032, 0.035, STAIR_H - 0.055),
                  (bx + jx, y_front - 0.018, z_top - STAIR_H * 0.5 - 0.030))
            if rnd.random() < 0.16:
                T.soft().use("moss")
                T.sphere(0.075, (bx + rnd.uniform(-0.25, 0.25) * bw, y_front + 0.014, z_top - 0.004),
                         scale=(rnd.uniform(1.1, 1.8), 0.9, 0.35), seg=8, rings=5)
        # raised kerb stones down both sides
        for s in (-1, 1):
            T.flat().use("stone_dark" if i % 2 else "stone_warm")
            T.stone_block((0.30, STAIR_RUN + 0.03, 0.11),
                          (s * (w * 0.5 - 0.15), y_front - STAIR_RUN * 0.5, z_top + 0.050),
                          bevel=0.022)
    T.finish(COL_STAIRS)

    # ---- stepped cheek walls: ashlar courses with chamfered overhanging copings
    C = Part("StairCheeks", ["stone_dark", "stone", "stone_warm", "stone_light", "moss"])
    for i in range(STAIR_STEPS):
        y_front = STAIR_Z0 - i * STAIR_RUN
        y_mid = y_front - STAIR_RUN * 0.5
        w = stair_w(i)
        top = (i + 1) * STAIR_H + 0.40
        bot = -0.26
        h = top - bot
        for s in (-1, 1):
            cx = s * (w * 0.5 + 0.42)
            body_tone = ("stone_dark", "stone", "stone_dark", "stone_warm")[(i + (1 if s > 0 else 0)) % 4]
            C.flat().use(body_tone)
            C.box((0.78, STAIR_RUN + 0.02, h), (cx, y_mid, bot + h * 0.5))
            # a header block breaks up the long wall face
            C.flat().use("stone" if body_tone == "stone_dark" else "stone_dark")
            C.box((0.80, STAIR_RUN * 0.46, h * 0.44),
                  (cx, y_front - STAIR_RUN * 0.27 + (0.01 if i % 2 else -0.01), bot + h * 0.34))
            C.flat().use(("stone", "stone_light", "stone_warm")[(i + (0 if s > 0 else 1)) % 3])
            C.stone_block((0.96, STAIR_RUN + 0.05, 0.12),
                          (cx, y_mid, top + 0.060), bevel=0.030)
            if rnd.random() < 0.42:
                C.soft().use("moss")
                C.sphere(rnd.uniform(0.14, 0.22),
                         (cx + rnd.uniform(-0.32, 0.32), y_front - rnd.uniform(0.05, 0.4), top + 0.12),
                         scale=(rnd.uniform(1.0, 1.5), rnd.uniform(0.6, 0.95), 0.26), seg=8, rings=5)
    C.finish(COL_STAIRS)

    # ---- newels: plinth, framed ashlar pier, vermilion post, brass collars, giboshi
    N = Part("StairNewels", ["stone", "stone_dark", "stone_light", "vermillion", "brass", "vermilion_dk"])
    for nz in (-11.0, -22.0, -33.0):
        n_top = 7.0 + 0.45 if nz == -33.0 else cheek_top(nz)
        n_x = cheek_x(nz)
        for s in (-1, 1):
            x = s * n_x
            N.flat().use("stone_dark")
            N.stone_block((1.08, 1.08, 0.20), (x, nz, -0.06), bevel=0.035)
            N.flat().use("stone")
            N.box((0.84, 0.84, n_top), (x, nz, n_top * 0.5))
            for side in (-1, 1):
                N.use("stone_dark")
                N.box((0.06, 0.86, n_top * 0.92), (x + side * 0.42, nz, n_top * 0.5))
                N.box((0.86, 0.06, n_top * 0.92), (x, nz + side * 0.42, n_top * 0.5))
            N.flat().use("stone_light")
            N.stone_block((1.02, 1.02, 0.14), (x, nz, n_top + 0.07), bevel=0.032)
            N.soft().use("vermilion_dk")
            N.cyl(0.20, 0.17, 0.12, (x, nz, n_top + 0.20), seg=18)
            N.use("vermillion")
            N.cyl(0.145, 0.118, 0.86, (x, nz, n_top + 0.69), seg=18)
            N.use("brass")
            N.cyl(0.165, 0.165, 0.055, (x, nz, n_top + 0.28), seg=18)
            N.cyl(0.148, 0.148, 0.045, (x, nz, n_top + 1.02), seg=18)
            N.use("vermilion_dk")
            for k in range(4):
                a = math.tau * k / 4.0 + math.pi / 4.0
                N.box((0.10, 0.06, 0.16),
                      (x + math.cos(a) * 0.20, nz + math.sin(a) * 0.20, n_top + 1.14),
                      rot=(0, 0, a))
            build_giboshi(N, x, nz, n_top + 1.20, 1.08)
    N.finish(COL_STAIRS)


# ------------------------------------------------------------------ toro lantern
def toro_mesh():
    P = Part("ToroLantern", ["stone", "stone_dark", "charcoal", "paper", "timber", "brass"])
    P.soft().use("stone_dark")
    P.cyl(0.54, 0.44, 0.14, (0, 0, 0.07), seg=6)
    P.use("stone")
    P.cyl(0.42, 0.27, 0.13, (0, 0, 0.205), seg=6)
    P.use("stone")
    P.cyl(0.185, 0.155, 0.70, (0, 0, 0.62), seg=16)
    P.cyl(0.215, 0.215, 0.055, (0, 0, 0.60), seg=16)
    P.cyl(0.205, 0.19, 0.065, (0, 0, 1.005), seg=16)
    # lotus platform
    P.cyl(0.22, 0.42, 0.11, (0, 0, 1.085), seg=6)
    P.cyl(0.45, 0.42, 0.055, (0, 0, 1.17), seg=6)
    # firebox: dark hex frames, luminous core, six corner posts
    P.flat().soft().use("stone_dark")
    P.cyl(0.31, 0.30, 0.055, (0, 0, 1.225), seg=6)
    P.cyl(0.30, 0.32, 0.055, (0, 0, 1.685), seg=6)
    P.soft().use("paper")
    P.cyl(0.255, 0.255, 0.41, (0, 0, 1.45), seg=6)
    P.flat().use("timber")
    for k in range(6):
        a = math.tau * k / 6.0
        P.box((0.062, 0.062, 0.45), (math.cos(a) * 0.295, math.sin(a) * 0.295, 1.45),
              rot=(0, 0, a))
    # thin lattice bands across the panes
    P.use("charcoal")
    for k in range(6):
        a = math.tau * k / 6.0
        P.box((0.022, 0.022, 0.41), (math.cos(a + math.pi / 6) * 0.262,
                                      math.sin(a + math.pi / 6) * 0.262, 1.45),
              rot=(0, 0, a + math.pi / 6))
    # swooping hex roof + upturned corner tips
    P.soft().use("charcoal")
    P.lathe([(0.70, 1.695), (0.65, 1.725), (0.50, 1.80), (0.34, 1.885),
             (0.19, 1.965), (0.10, 2.01), (0.075, 2.03)], seg=6)
    for k in range(6):
        a = math.tau * k / 6.0
        P.tube((math.cos(a) * 0.56, math.sin(a) * 0.56, 1.71),
               (math.cos(a) * 0.80, math.sin(a) * 0.80, 1.82), 0.042, 0.016, seg=6)
    P.soft().use("stone_dark")
    P.lathe([(0.085, 2.02), (0.12, 2.06), (0.10, 2.11), (0.058, 2.18),
             (0.03, 2.25), (0.008, 2.33)], seg=12)
    return P.mesh()


# ------------------------------------------------------------------ street lamp
def lamp_mesh():
    P = Part("StreetLamp", ["stone", "stone_dark", "timber", "copper", "brass", "paper", "charcoal", "iron"])
    P.flat().use("stone_dark")
    P.box((0.60, 0.60, 0.26), (0, 0, 0.13))
    P.use("stone")
    P.box((0.48, 0.48, 0.12), (0, 0, 0.32))
    P.use("timber")
    P.box((0.17, 0.17, 1.98), (0, 0, 1.35))
    P.use("brass")
    P.box((0.21, 0.21, 0.07), (0, 0, 1.02))
    P.box((0.21, 0.21, 0.07), (0, 0, 2.04))
    # firebox
    P.flat().use("charcoal")
    P.box((0.50, 0.50, 0.06), (0, 0, 2.13))
    P.soft().use("paper")
    P.box((0.30, 0.30, 0.38), (0, 0, 2.36))
    P.flat().use("timber")
    for sx in (-1, 1):
        for sy in (-1, 1):
            P.box((0.045, 0.045, 0.42), (sx * 0.17, sy * 0.17, 2.36))
    P.use("charcoal")
    for sy in (-1, 1):
        P.box((0.34, 0.014, 0.016), (0, sy * 0.156, 2.36))
        P.box((0.014, 0.34, 0.016), (sy * 0.156, 0, 2.36))
    P.box((0.50, 0.50, 0.06), (0, 0, 2.58))
    # copper roof with upturned corners
    P.soft().use("copper")
    P.lathe([(0.74, 2.60), (0.67, 2.64), (0.47, 2.75), (0.29, 2.87),
             (0.14, 2.97), (0.06, 3.03)], seg=4, rot=(0, 0, math.pi / 4))
    for sx in (-1, 1):
        for sy in (-1, 1):
            P.tube((sx * 0.44, sy * 0.44, 2.63), (sx * 0.60, sy * 0.60, 2.79), 0.045, 0.018, seg=6)
            # small hanging brass bell under each eave corner
            P.use("brass")
            P.cyl(0.045, 0.028, 0.075, (sx * 0.46, sy * 0.46, 2.53), seg=8)
            P.sphere(0.018, (sx * 0.46, sy * 0.46, 2.485), seg=8, rings=5)
            P.use("copper")
    P.soft().use("brass")
    P.lathe([(0.05, 3.015), (0.09, 3.05), (0.07, 3.11), (0.035, 3.17), (0.008, 3.25)], seg=10)
    return P.mesh()


TORO_MESH = None


def animate_lantern_lights():
    rnd = random.Random(551)
    lights = [o for o in COL_LIGHT.objects if o.type == "LIGHT"
              and (o.name.startswith("ToroLight") or o.name.startswith("LampLight"))]
    for li, ob in enumerate(lights):
        base = ob.data.energy
        p1 = rnd.choice((24, 30, 40))
        p2 = rnd.choice((16, 20))
        ph = rnd.uniform(0.0, math.tau)
        for f in range(1, 242, 5):
            a = math.tau * (f - 1) / p1
            b = math.tau * (f - 1) / p2
            ob.data.energy = base * (1.0 + 0.07 * math.sin(a + ph) + 0.035 * math.sin(b + ph * 1.7))
            ob.data.keyframe_insert(data_path="energy", frame=f)


def build_lanterns():
    global TORO_MESH
    toro = TORO_MESH = toro_mesh()
    # lanterns in world coordinates, scale, and where their light sits
    toro_spots = [
        (7.4, -7.0, 1.10, 0.35),
        (-7.6, -5.2, 1.00, -0.30),
        (cheek_x(-14.4), -14.4, 0.86, 0.0),
        (-cheek_x(-14.4), -14.4, 0.86, 0.0),
        (cheek_x(-23.5), -23.5, 0.90, 0.0),
        (-cheek_x(-23.5), -23.5, 0.90, 0.0),
    ]
    for idx, (x, y, s, rz) in enumerate(toro_spots):
        if abs(y + 14.4) < 0.01 or abs(y + 23.5) < 0.01:
            z = cheek_top(y) + 0.02
        else:
            z = ground_z(x, y)
        inst(toro, "Toro_%02d" % (idx + 1), COL_LANTERNS, (x, y, z), rot_z=rz, scale=s)
        add_point("ToroLight_%02d" % (idx + 1), (x, y, z + 1.46 * s), 55.0, (1.0, 0.50, 0.20), 0.22)

    lamp = lamp_mesh()
    lamp_spots = [(-2.95, 10.2), (2.95, 10.2), (-2.95, 3.2), (2.95, 3.2),
                  (-2.95, -3.8), (2.95, -3.8)]
    for idx, (x, y) in enumerate(lamp_spots):
        z = ground_z(x, y)
        inst(lamp, "StreetLamp_%02d" % (idx + 1), COL_LANTERNS, (x, y, z),
             rot_z=0.0 if x < 0 else math.pi, scale=1.0)
        add_point("LampLight_%02d" % (idx + 1), (x, y, z + 2.36), 46.0, (1.0, 0.56, 0.24), 0.24)
    animate_lantern_lights()


# ------------------------------------------------------------------ temple hall
def roof_mesh(name, cx, cy, z0, a, b, h, upturn, thick=0.17, nx=30, ny=12):
    P = Part(name, ["charcoal"])
    bm = P.bm
    r = max(0.0, a - b)

    def surf(u, v, off):
        x = cx + u * a
        y = cy + v * b
        t = max(abs(v), max(0.0, abs(u) * a - r) / b)
        t = min(1.0, t)
        z = z0 + h * (1.0 - t) ** 0.72 + upturn * (t ** 4) * ((abs(u) * abs(v)) ** 1.6)
        return Vector((x, y, z + off))

    top = [[bm.verts.new(surf(-1 + 2 * ix / nx, -1 + 2 * iy / ny, 0.0))
            for ix in range(nx + 1)] for iy in range(ny + 1)]
    bot = [[bm.verts.new(surf(-1 + 2 * ix / nx, -1 + 2 * iy / ny, -thick))
            for ix in range(nx + 1)] for iy in range(ny + 1)]
    for iy in range(ny):
        for ix in range(nx):
            bm.faces.new((top[iy][ix], top[iy][ix + 1], top[iy + 1][ix + 1], top[iy + 1][ix]))
            bm.faces.new((bot[iy][ix], bot[iy + 1][ix], bot[iy + 1][ix + 1], bot[iy][ix + 1]))
    for ix in range(nx):
        bm.faces.new((top[0][ix], bot[0][ix], bot[0][ix + 1], top[0][ix + 1]))
        bm.faces.new((top[ny][ix], top[ny][ix + 1], bot[ny][ix + 1], bot[ny][ix]))
    for iy in range(ny):
        bm.faces.new((top[iy][0], top[iy + 1][0], bot[iy + 1][0], bot[iy][0]))
        bm.faces.new((top[iy][nx], bot[iy][nx], bot[iy + 1][nx], top[iy + 1][nx]))
    return P.finish(COL_TEMPLE), r


def build_temple():
    TY = -44.0
    F = 7.0

    # ---- platform, sill and walls
    A = Part("TemplePlatform", ["stone_dark", "stone", "moss"])
    A.flat().use("stone_dark")
    A.box((17.0, 11.0, 0.78), (0, TY, 6.62))
    A.use("stone")
    A.box((17.4, 11.4, 0.14), (0, TY, 7.01))
    for sx in (-1, 1):
        for sy in (-1, 1):
            A.soft().use("moss")
            A.sphere(0.34, (sx * 8.4, TY + sy * 5.2, 6.98), scale=(1.2, 1.2, 0.3), seg=10, rings=6)
    A.finish(COL_TEMPLE)

    H = Part("TempleHall", ["timber", "timber_warm", "vermilion_dk", "vermillion", "charcoal", "stone_warm"])
    # stone sill + main body
    H.flat().use("timber_warm")
    H.box((14.8, 9.2, 0.36), (0, TY, F + 0.18))
    H.use("timber")
    H.box((13.6, 8.2, 4.9), (0, TY, F + 2.45))
    # front colonnade
    H.soft().use("vermilion_dk")
    for i in range(6):
        cx = -7.0 + i * 2.8
        H.cyl(0.30, 0.26, 5.0, (cx, TY + 4.18, F + 2.5), seg=18)
        H.use("stone_warm")
        H.cyl(0.38, 0.36, 0.22, (cx, TY + 4.18, F + 0.24), seg=18)
        H.use("vermilion_dk")
    H.flat().use("timber")
    H.box((14.4, 0.34, 0.42), (0, TY + 4.2, F + 4.85))
    H.box((14.2, 0.28, 0.22), (0, TY + 4.2, F + 0.62))
    # side corner posts
    for sx in (-1, 1):
        for dy in (-4.2, 4.2):
            H.soft().use("vermilion_dk")
            H.cyl(0.27, 0.24, 4.9, (sx * 6.85, TY + dy, F + 2.45), seg=16)

    # upper storey + balcony
    H.flat().use("timber")
    H.box((10.2, 5.6, 3.25), (0, TY, F + 9.3))
    H.use("timber_warm")
    H.box((12.5, 7.5, 0.22), (0, TY, F + 7.75))
    # balcony railing
    H.use("timber")
    for sx in (-1, 0, 1):
        for k in range(-4, 5):
            if sx != 0:
                continue
            H.box((0.09, 0.09, 0.92), (k * 1.5, TY + 3.72, F + 8.3))
    for sx in (-1, 1):
        for k in range(-2, 3):
            H.box((0.09, 0.09, 0.92), (sx * 6.18, TY + k * 1.6, F + 8.3))
    H.box((12.5, 0.10, 0.10), (0, TY + 3.72, F + 8.76))
    H.box((12.5, 0.08, 0.08), (0, TY + 3.72, F + 8.36))
    for sx in (-1, 1):
        H.box((0.10, 7.4, 0.10), (sx * 6.18, TY, F + 8.76))
        H.box((0.08, 7.4, 0.08), (sx * 6.18, TY, F + 8.36))
    # upper corner posts
    H.soft().use("vermilion_dk")
    for sx in (-1, 1):
        for sy in (-1, 1):
            H.cyl(0.20, 0.18, 3.2, (sx * 5.05, TY + sy * 2.75, F + 9.3), seg=14)

    # flanking wing corridors
    for sx in (-1, 1):
        H.flat().use("timber")
        H.box((4.2, 5.8, 3.1), (sx * 10.9, TY + 1.2, F + 1.55))
        H.use("timber_warm")
        H.box((4.7, 6.3, 0.24), (sx * 10.9, TY + 1.2, F + 3.16))
        H.use("vermilion_dk")
        for dy in (-1.8, 1.2, 4.0):
            H.soft().cyl(0.20, 0.17, 3.1, (sx * 10.9 + sx * 2.1, TY + dy, F + 1.55), seg=12)
    H.finish(COL_TEMPLE)

    # ---- glowing shoji bays + dark lattice
    S = Part("TempleShoji", ["paper", "paper_soft", "timber", "charcoal", "brass"])
    def bay(x, y, z, w, h, facing="front", bright=True, gl=0.04):
        S.flat().use("paper" if bright else "paper_soft")
        if facing == "front":
            S.box((w, 0.035, h), (x, y, z))
            S.use("charcoal")
            for k in range(4):
                S.box((0.032, gl, h), (x + (k - 1.5) * w * 0.215, y + 0.024, z))
            for k in range(5):
                S.box((w, gl, 0.032), (x, y + 0.024, z + (k - 2) * h * 0.21))
        else:
            S.box((0.035, w, h), (x, y, z))
            S.use("charcoal")
            for k in range(4):
                S.box((gl, 0.032, h), (x + (0.024 if x > 0 else -0.024), y + (k - 1.5) * w * 0.215, z))
            for k in range(5):
                S.box((gl, w, 0.032), (x + (0.024 if x > 0 else -0.024), y, z + (k - 2) * h * 0.21))

    # lower front: five tall bays between columns
    for i in range(5):
        x = -5.6 + i * 2.8
        bay(x, TY + 4.14, F + 2.55, 1.62, 2.62, "front", True, 0.05)
    # side bays
    for sx in (-1, 1):
        for k, yy in enumerate((-46.4, -44.0, -41.6)):
            bay(sx * 6.83, yy, F + 2.55, 1.45, 2.35, "side", True, 0.05)
    # upper front windows
    for i in range(5):
        x = -4.0 + i * 2.0
        bay(x, TY + 2.84, F + 9.35, 1.14, 1.42, "front", True, 0.04)
    for sx in (-1, 1):
        for yy in (-45.4, -42.6):
            bay(sx * 5.13, yy, F + 9.35, 1.05, 1.42, "side", False, 0.04)
    # wing bays
    for sx in (-1, 1):
        bay(sx * 10.9, TY + 4.14, F + 1.6, 1.35, 1.95, "front", False, 0.045)
    # plaque on the upper storey
    S.flat().use("brass")
    S.box((1.72, 0.12, 1.18), (0, TY + 2.86, F + 9.45))
    S.use("charcoal")
    S.box((1.42, 0.14, 0.9), (0, TY + 2.89, F + 9.45))
    S.finish(COL_TEMPLE)

    # ---- lower + upper curved roofs, ridge and end ornaments
    lower, r1 = roof_mesh("TempleRoofLower", 0, TY, 12.55, 9.9, 6.45, 3.35, 0.72)
    upper, r2 = roof_mesh("TempleRoofUpper", 0, TY, 17.6, 11.1, 7.35, 3.95, 0.95, nx=34, ny=14, thick=0.20)
    for sx in (-1, 1):
        roof_mesh("TempleWingRoof_%s" % ("L" if sx > 0 else "R"), sx * 10.9, TY + 1.2,
                  10.15, 3.0, 3.75, 1.45, 0.28, nx=18, ny=10, thick=0.14)

    R = Part("TempleRidge", ["charcoal", "brass"])
    R.flat().use("charcoal")
    R.box((2 * r1 + 0.5, 0.62, 0.55), (0, TY, 12.55 + 3.35 + 0.16))
    for sx in (-1, 1):
        R.box((0.34, 0.80, 0.72), (sx * (r1 + 0.1), TY, 12.55 + 3.35 + 0.55),
              rot=(0, sx * 0.25, 0))
    R.box((2 * r2 + 0.6, 0.72, 0.66), (0, TY, 17.6 + 3.95 + 0.18))
    for sx in (-1, 1):
        R.box((0.42, 0.95, 1.05), (sx * (r2 + 0.06), TY, 17.6 + 3.95 + 0.68),
              rot=(0, sx * 0.38, 0))
        R.soft().use("brass")
        R.sphere(0.17, (sx * (r2 + 0.06), TY, 17.6 + 3.95 + 1.24), seg=10, rings=6)
    R.finish(COL_TEMPLE)


# ------------------------------------------------------------------ trees
def _leaf(bm, mat_index, pos, d, side, length, width, fold):
    """One folded leaf card: two slightly ridged halves, four triangles."""
    d = d.normalized()
    side = side.normalized()
    nrm = d.cross(side).normalized()
    base = Vector(pos)
    tip = base + d * length
    mid = base + d * (length * 0.45)
    l = mid - side * (width * 0.5)
    r = mid + side * (width * 0.5)
    c = mid + nrm * fold
    vs = [bm.verts.new(p) for p in (base, l, c, r, tip)]
    for i0, i1, i2 in ((0, 1, 2), (0, 2, 3), (1, 4, 2), (2, 4, 3)):
        f = bm.faces.new((vs[i0], vs[i1], vs[i2]))
        f.material_index = mat_index
        f.smooth = False


def maple_mesh(name, seed):
    rnd = random.Random(seed)
    mats = ["bark", "bark_light", "blossom_dark", "blossom_deep", "blossom_rose",
            "blossom_pale", "leaf", "leaf_bright"]
    P = Part(name, mats)
    mi = {m: i for i, m in enumerate(mats)}
    leaf_mats = ("blossom_dark", "blossom_deep", "blossom_rose", "blossom_pale", "leaf", "leaf_bright")
    leaf_w = (1.2, 2.5, 4.6, 2.0, 0.38, 0.16)

    # trunk with flaring root buttresses
    P.soft().use("bark")
    pts = [(0.0, 0.0, -0.08), (0.16, 0.06, 1.15), (-0.12, 0.15, 2.35),
           (0.18, -0.05, 3.55), (0.04, 0.02, 4.70)]
    radii = [0.46, 0.37, 0.31, 0.26, 0.20]
    for a, b, ra, rb in zip(pts, pts[1:], radii, radii[1:]):
        P.tube(a, b, ra, rb, seg=12)
        P.sphere(rb * 1.01, b, seg=10, rings=6)
    for k in range(6):
        a = math.tau * k / 6.0 + 0.28
        P.use("bark" if k % 2 else "bark_light")
        P.tube((0.10 * math.cos(a), 0.10 * math.sin(a), 0.62),
               (0.86 * math.cos(a), 0.86 * math.sin(a), -0.02), 0.17, 0.075, seg=8)

    # main boughs and twigs: leaf clusters hang off the tips
    tips = []
    for k in range(6):
        a = math.tau * k / 6.0 + rnd.uniform(-0.25, 0.25)
        z0 = rnd.uniform(3.25, 4.55)
        reach = rnd.uniform(1.85, 2.55)
        lift = rnd.uniform(0.95, 1.85)
        start = Vector((rnd.uniform(-0.08, 0.08), rnd.uniform(-0.08, 0.08), z0))
        out = Vector((math.cos(a), math.sin(a), 0.0))
        end = start + out * reach + Vector((0, 0, lift))
        mid1 = start.lerp(end, 0.42) + out * 0.25 + Vector((0, 0, 0.18))
        mid2 = start.lerp(end, 0.76) + out * 0.10 + Vector((0, 0, 0.10))
        P.soft().use("bark")
        P.tube(start, mid1, 0.21, 0.13, seg=9)
        P.sphere(0.135, mid1, seg=8, rings=5)
        P.tube(mid1, mid2, 0.13, 0.075, seg=8)
        P.sphere(0.08, mid2, seg=8, rings=5)
        P.tube(mid2, end, 0.075, 0.038, seg=8)
        tips.append(end)
        for t in range(3):
            tt = rnd.uniform(0.54, 1.0)
            base = mid1.lerp(end, max(0.0, (tt - 0.42) / 0.58))
            aa = a + rnd.uniform(-0.75, 0.75)
            tw = Vector((math.cos(aa), math.sin(aa), 0.0)) * rnd.uniform(0.55, 1.05) \
                 + Vector((0, 0, rnd.uniform(0.25, 0.80)))
            tend = base + tw
            P.use("bark")
            P.tube(base, tend, 0.050, 0.016, seg=6)
            tips.append(tend)

    crown = Vector((0.08, 0.04, 5.55))
    crown_r = Vector((2.72, 2.52, 1.55))
    leaf_start = 0

    # shaded inner lumps fill gaps behind the outer leaf cards, so the crown
    # reads full from a distance without showing bare branch through it
    for _ in range(64):
        u = rnd.uniform(-0.9, 0.95)
        th = rnd.uniform(0, math.tau)
        rx = math.sqrt(max(0.0, 1 - u * u))
        rad = rnd.uniform(0.12, 0.56)
        r = rnd.uniform(0.26, 0.44)
        P.soft().use(rnd.choices(("blossom_dark", "blossom_deep", "blossom_rose"), weights=(4.2, 2.2, 0.6))[0])
        P.sphere(r, (crown.x + math.cos(th) * rx * rad * crown_r.x,
                     crown.y + math.sin(th) * rx * rad * crown_r.y,
                     crown.z + u * rad * crown_r.z + 0.12),
                 scale=(1.14, 1.08, rnd.uniform(0.80, 0.94)),
                 rot=(rnd.uniform(-0.25, 0.25), rnd.uniform(-0.25, 0.25), rnd.uniform(0, 3.1)),
                 seg=8, rings=5)
    leaf_start = len(P.bm.verts)

    def leaf_at(px, py, pz, scale):
        outward = Vector((px - crown.x, py - crown.y, (pz - crown.z) * 1.4))
        if outward.length < 1e-4:
            outward = Vector((0, 0, 1))
        outward.normalize()
        u = rnd.uniform(-1, 1)
        th = rnd.uniform(0, math.tau)
        rz = math.sqrt(max(0.0, 1 - u * u))
        rnd_dir = Vector((math.cos(th) * rz, math.sin(th) * rz, u))
        nrm = (outward * 0.55 + rnd_dir * 0.45 + Vector((0, 0, 0.25))).normalized()
        d = nrm.cross(Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))))
        if d.length < 1e-3:
            d = Vector((1, 0, 0))
        d = (d.normalized() + Vector((0, 0, -0.28))).normalized()
        side = d.cross(nrm)
        if side.length < 1e-3:
            side = Vector((0, 1, 0))
        ln = rnd.uniform(0.30, 0.50) * scale
        mat = rnd.choices(leaf_mats, weights=leaf_w)[0]
        _leaf(P.bm, mi[mat], (px, py, pz), d, side, ln, ln * rnd.uniform(0.46, 0.66),
              rnd.uniform(0.030, 0.065))

    for tip in tips:
        for _ in range(rnd.randint(11, 17)):
            p = tip + Vector((rnd.gauss(0, 0.34), rnd.gauss(0, 0.34), rnd.gauss(0, 0.26)))
            leaf_at(p.x, p.y, p.z, rnd.uniform(0.85, 1.10))
    # outer shell fills the crown into a full, rounded maple silhouette
    for _ in range(560):
        u = rnd.uniform(-1.0, 1.0)
        th = rnd.uniform(0, math.tau)
        rx = math.sqrt(max(0.0, 1 - u * u))
        rad = rnd.uniform(0.54, 1.0)
        leaf_at(crown.x + math.cos(th) * rx * rad * crown_r.x,
                crown.y + math.sin(th) * rx * rad * crown_r.y,
                crown.z + u * rad * crown_r.z + 0.15,
                rnd.uniform(0.85, 1.15))
    return P.mesh(), leaf_start


def shrub_mesh(name, seed, pink=True):
    rnd = random.Random(seed)
    mats = ["bark", "blossom_deep", "blossom_rose", "blossom_pale", "leaf", "leaf_bright"]
    P = Part(name, mats)
    mi = {m: i for i, m in enumerate(mats)}
    P.soft().use("bark")
    for k in range(6):
        a = math.tau * k / 6.0 + rnd.uniform(-0.3, 0.3)
        top = Vector((math.cos(a) * rnd.uniform(0.18, 0.38),
                      math.sin(a) * rnd.uniform(0.18, 0.38), rnd.uniform(0.35, 0.62)))
        P.tube((0, 0, 0.0), top, 0.035, 0.012, seg=6)
    if pink:
        lm = ("blossom_deep", "blossom_rose", "blossom_pale", "leaf", "leaf_bright")
        lw = (2.2, 4.6, 2.0, 0.5, 0.3)
    else:
        lm = ("blossom_deep", "blossom_rose", "blossom_pale", "leaf_bright", "leaf")
        lw = (0.8, 1.6, 0.6, 4.2, 2.2)
    for k in range(105):
        u = rnd.uniform(-0.25, 1.0)
        th = rnd.uniform(0, math.tau)
        rx = math.sqrt(max(0.0, 1 - u * u))
        rad = rnd.uniform(0.45, 0.95)
        px = math.cos(th) * rx * rad * 0.64
        py = math.sin(th) * rx * rad * 0.64
        pz = 0.36 + u * rad * 0.44
        out = Vector((px, py, (pz - 0.30) * 1.2))
        if out.length < 1e-4:
            out = Vector((0, 0, 1))
        out.normalize()
        nrm = (out * 0.6 + Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-0.2, 1))) * 0.4).normalized()
        d = nrm.cross(Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))))
        if d.length < 1e-3:
            d = Vector((1, 0, 0))
        d = (d.normalized() + Vector((0, 0, -0.25))).normalized()
        side = d.cross(nrm)
        if side.length < 1e-3:
            side = Vector((0, 1, 0))
        ln = rnd.uniform(0.20, 0.34)
        mat = rnd.choices(lm, weights=lw)[0]
        _leaf(P.bm, mi[mat], (px, py, pz), d, side, ln, ln * rnd.uniform(0.55, 0.75), 0.03)
    return P.mesh()


def falling_leaf_mesh(name, material):
    P = Part(name, [material])
    _leaf(P.bm, 0, Vector((-0.17, 0.0, 0.0)), Vector((1.0, 0.0, 0.04)),
          Vector((0.0, 1.0, 0.0)), 0.34, 0.21, 0.028)
    return P.mesh()


def build_falling_leaves(trees):
    rnd = random.Random(8181)
    mat_weights = [("blossom_rose", 4), ("blossom_pale", 3), ("blossom_deep", 2),
                   ("blossom_dark", 1), ("leaf", 1), ("leaf_bright", 1)]
    names = [n for n, _ in mat_weights]
    weights = [w for _, w in mat_weights]
    templates = {n: falling_leaf_mesh("FallingLeaf_" + n, n) for n in names}

    def ease(t):
        t = max(0.0, min(1.0, t))
        return t * t * (3.0 - 2.0 * t)

    for i in range(40):
        tx, ty, sca, rz = rnd.choice(trees[:6])
        gz = ground_z(tx, ty) - 0.05
        ox, oy = rnd.uniform(-2.2, 2.2) * sca, rnd.uniform(-2.0, 2.0) * sca
        ca, sa = math.cos(rz), math.sin(rz)
        wx, wy = tx + ox * ca - oy * sa, ty + ox * sa + oy * ca
        wz = gz + rnd.uniform(4.6, 7.0) * sca
        period = rnd.choices((60, 80, 120), weights=(2, 4, 3))[0]
        phase = rnd.uniform(0.0, 1.0)
        windx, windy = rnd.uniform(0.5, 1.4), rnd.uniform(0.15, 0.8)
        lx, ly = wx + windx, wy + windy
        lz = ground_z(lx, ly) + 0.05
        ax, ay = rnd.uniform(0.12, 0.30), rnd.uniform(0.10, 0.24)
        swirls = rnd.uniform(1.3, 2.4)
        ph = rnd.uniform(0.0, math.tau)
        r0 = [rnd.uniform(0.0, math.tau) for _ in range(3)]
        spins = [rnd.choice((-1, 1)) * rnd.uniform(a, b) for a, b in ((1.0, 2.2), (0.6, 1.5), (0.7, 1.8))]
        base_scale = rnd.uniform(0.72, 1.12)
        ob = bpy.data.objects.new("FallingLeaf_%02d" % (i + 1),
                                  templates[rnd.choices(names, weights=weights)[0]])
        COL_TREES.objects.link(ob)
        for f in range(1, 242, 6):
            t = ((f - 1) / period + phase) % 1.0
            env = math.sin(math.pi * t)
            x = wx + (lx - wx) * t + ax * math.sin(math.tau * swirls * t + ph) * env
            y = wy + (ly - wy) * t + ay * math.cos(math.tau * swirls * 1.25 * t + ph * 0.7) * env
            z = wz + (lz - wz) * (t ** 1.08)
            if t < 0.06 or t > 0.94:
                k = 0.0001
            elif t < 0.14:
                k = ease((t - 0.06) / 0.08)
            elif t > 0.86:
                k = ease((0.94 - t) / 0.08)
            else:
                k = 1.0
            k *= base_scale
            ob.location = (x, y, z)
            ob.rotation_euler = (r0[0] + math.tau * spins[0] * t,
                                 r0[1] + math.tau * spins[1] * t,
                                 r0[2] + math.tau * spins[2] * t)
            ob.scale = (k, k, k)
            ob.keyframe_insert(data_path="location", frame=f)
            ob.keyframe_insert(data_path="rotation_euler", frame=f)
            ob.keyframe_insert(data_path="scale", frame=f)


def build_trees():
    trees = [(-8.4, 3.6, 1.16, 0.3), (8.6, 1.2, 1.10, 1.9), (-9.6, -4.4, 1.22, 2.7),
             (9.4, -7.2, 1.14, 0.9), (-15.2, -14.5, 1.30, 4.0), (15.0, -16.5, 1.26, 5.1),
             (-13.8, 9.4, 1.20, 1.2), (14.4, 6.6, 1.18, 3.3), (-19.8, -4.0, 1.30, 2.2),
             (19.2, -5.2, 1.30, 0.7)]
    for ti, (tx, ty, sca, rz) in enumerate(trees):
        gz = ground_z(tx, ty) - 0.05
        tree_mesh, leaf_start = maple_mesh("MapleTree_%02d" % (ti + 1), 900 + ti * 37)
        ob = inst(tree_mesh, "MapleTree_%02d" % (ti + 1), COL_TREES,
                  (tx, ty, gz), rot_z=rz, scale=sca)

        # wind shape key: every leaf card flutters while the trunk stays put
        ob.shape_key_add(name="Basis", from_mix=False)
        wind = ob.shape_key_add(name="Wind", from_mix=False)
        for vi, v in enumerate(tree_mesh.vertices):
            if vi < leaf_start:
                continue
            co = v.co
            dx = 0.16 * (0.62 + 0.38 * math.sin(co.x * 1.6 + co.y * 1.2 + ti * 0.9))
            dy = 0.10 * (0.58 + 0.42 * math.cos(co.x * 1.1 - co.y * 1.8 + ti * 0.7))
            dz = 0.07 * math.sin(co.x * 2.0 + co.y * 1.5 + ti * 1.3)
            wind.data[vi].co = co + Vector((dx, dy, dz))

        # gentle sway of the whole tree from its rooted base, plus leaf flutter
        period = (60, 80, 120, 240)[ti % 4]
        wind_period = (80, 60, 120, 240)[ti % 4]
        phase = ti * 1.37 + 0.4
        amp = 0.013 + (ti % 3) * 0.003
        for f in range(1, 242, 8):
            th = math.tau * (f - 1) / period
            ob.rotation_euler = (
                amp * math.sin(th + phase) + 0.38 * amp * math.sin(2 * th + phase * 1.4),
                amp * 0.85 * math.cos(th + phase * 0.6) + 0.28 * amp * math.sin(3 * th + phase),
                rz,
            )
            ob.keyframe_insert(data_path="rotation_euler", frame=f)
        for f in range(1, 242, 6):
            tw = math.tau * (f - 1) / wind_period
            wind.value = 0.5 + 0.5 * math.sin(tw + phase * 2.1)
            wind.keyframe_insert(data_path="value", frame=f)

    # animated leaves and petals drifting down from the canopies
    build_falling_leaves(trees)

    # low blossom-laden shrubs under the maples
    rnd = random.Random(303)
    shrub_pink = shrub_mesh("MapleShrubPink", 611, True)
    shrub_green = shrub_mesh("MapleShrubGreen", 733, False)
    for ti, (tx, ty, sca, rz) in enumerate(trees):
        placed, tries = 0, 0
        while placed < 4 and tries < 40:
            tries += 1
            wx = tx + rnd.uniform(-2.6, 2.6)
            wy = ty + rnd.uniform(-2.4, 2.4)
            if abs(wx) < 3.0 and wy > -10.6:
                continue
            if -33.0 < wy < -10.8 and abs(wx) < stair_w(max(0, min(39, int((-11.0 - wy) / STAIR_RUN)))) * 0.5 + 1.6:
                continue
            mesh = shrub_pink if rnd.random() < 0.72 else shrub_green
            inst(mesh, "MapleShrub_%02d_%d" % (ti + 1, placed + 1), COL_TREES,
                 (wx, wy, ground_z(wx, wy)), rot_z=rnd.uniform(0, math.tau),
                 scale=rnd.uniform(0.7, 1.15))
            placed += 1

    # fallen petals drift under the maples
    PM = Part("MaplePetals", ["blossom_deep", "blossom_rose", "blossom_pale"])
    prnd = random.Random(4141)
    for (tx, ty, sca, rz) in trees:
        for k in range(70):
            a = prnd.uniform(0, math.tau)
            r = prnd.uniform(0.5, 4.6) * sca
            px, py = tx + math.cos(a) * r, ty + math.sin(a) * r
            pz = ground_z(px, py) + 0.018
            if -33.0 < py < -10.8 and abs(px) < stair_w(max(0, min(39, int((-11.0 - py) / STAIR_RUN)))) * 0.5 + 0.9:
                continue
            ln = prnd.uniform(0.07, 0.14)
            wd = ln * prnd.uniform(0.55, 0.8)
            ang = prnd.uniform(0, math.tau)
            d = Vector((math.cos(ang), math.sin(ang), 0))
            s = Vector((-math.sin(ang), math.cos(ang), 0))
            c = Vector((px, py, pz))
            vs = [PM.bm.verts.new(p) for p in (c - d * ln * 0.5, c - s * wd * 0.5,
                                                c + d * ln * 0.5, c + s * wd * 0.5)]
            f = PM.bm.faces.new(vs)
            f.material_index = prnd.choices((0, 1, 2), weights=(2.0, 4.6, 2.4))[0]
            f.smooth = False
    PM.finish(COL_TREES)


# ------------------------------------------------------------------ rocks & jizo
def build_rocks():
    rnd = random.Random(517)
    R = Part("Boulders", ["stone", "stone_dark", "stone_warm", "moss", "moss_dark"])
    spots = [(-5.6, 1.2, 0.95), (6.4, 5.2, 0.8), (-7.2, -1.6, 1.05), (5.4, -1.4, 0.75),
             (7.4, -4.6, 0.9), (-8.4, 7.4, 1.1), (9.4, 8.2, 1.0), (-6.8, -8.8, 0.85),
             (11.4, 2.8, 1.15), (-12.2, 3.4, 1.2), (12.6, -5.2, 1.05), (-3.4, -6.4, 0.55)]
    for (x, y, s) in spots:
        gz = ground_z(x, y)
        yaw = rnd.uniform(0, math.tau)
        tone = rnd.choice(("stone", "stone_dark", "stone_warm"))
        R.soft().use(tone)
        R.sphere(s, (x, y, gz + s * 0.28), scale=(rnd.uniform(1.0, 1.35), rnd.uniform(0.85, 1.15), rnd.uniform(0.55, 0.75)),
                 rot=(rnd.uniform(-0.2, 0.2), rnd.uniform(-0.2, 0.2), yaw), seg=14, rings=9)
        for b in range(2):
            R.use(rnd.choice(("stone", "stone_dark")))
            R.sphere(s * rnd.uniform(0.35, 0.55),
                     (x + rnd.uniform(-0.7, 0.7) * s, y + rnd.uniform(-0.6, 0.6) * s, gz + s * 0.16),
                     scale=(1.15, 1.0, 0.7), seg=10, rings=6)
        # moss cap
        R.use("moss" if rnd.random() < 0.6 else "moss_dark")
        R.sphere(s * 0.80, (x + rnd.uniform(-0.15, 0.15), y + rnd.uniform(-0.15, 0.15), gz + s * 0.62),
                 scale=(1.05, 0.95, 0.26), seg=12, rings=6)
    R.finish(COL_FLORA)

    # stacked Jizo stone cairns beside the lanterns
    J = Part("JizoCairns", ["stone", "stone_dark", "stone_warm", "moss"])
    cairns = [(-5.7, -3.4, 1.0), (5.9, 2.9, 0.94), (-4.9, 5.6, 0.86), (5.2, -7.9, 0.88)]
    for (cx, cy, cs) in cairns:
        gz = ground_z(cx, cy)
        J.flat().use("stone_dark")
        J.box((1.0 * cs, 0.86 * cs, 0.26 * cs), (cx, cy, gz + 0.13 * cs))
        z = gz + 0.26 * cs
        tiers = 6
        for t in range(tiers):
            frac = t / (tiers - 1)
            r = (0.34 - frac * 0.19) * cs
            h = (0.20 - frac * 0.05) * cs
            J.soft().use("stone" if t % 2 == 0 else "stone_warm")
            J.sphere(r, (cx + rnd.uniform(-0.04, 0.04) * cs, cy + rnd.uniform(-0.04, 0.04) * cs, z + h * 0.55),
                     scale=(1.08, 0.95, 0.62), rot=(0, 0, rnd.uniform(0, 3.1)), seg=12, rings=7)
            if t < tiers - 1 and rnd.random() < 0.7:
                J.use("moss")
                J.sphere(r * 0.7, (cx, cy, z + h * 1.08), scale=(1.0, 0.9, 0.24), seg=10, rings=5)
            z += h * 1.02
    J.finish(COL_FLORA)


def build_flora():
    rnd = random.Random(733)

    # ---- grass tuft template: 8 tapered blades
    G = Part("GrassTuft", ["leaf", "leaf_bright"])
    for b in range(9):
        a = math.tau * b / 9.0 + rnd.uniform(-0.3, 0.3)
        lean = rnd.uniform(0.16, 0.42)
        h = rnd.uniform(0.52, 1.0)
        w0 = rnd.uniform(0.042, 0.065)
        G.soft().use("leaf" if b % 3 else "leaf_bright")
        dx, dy = math.cos(a), math.sin(a)
        px, py = -dy, dx
        segs = 3
        prev = None
        for k in range(segs + 1):
            t = k / segs
            cx = dx * lean * t * t
            cy = dy * lean * t * t
            cz = h * t
            w = w0 * (1.0 - t * 0.86)
            l = G.bm.verts.new((cx - px * w, cy - py * w, cz))
            r = G.bm.verts.new((cx + px * w, cy + py * w, cz))
            if prev:
                f = G.bm.faces.new((prev[0], prev[1], r, l))
                f.material_index = G.slot
                f.smooth = True
            prev = (l, r)
    grass_mesh = G.mesh()

    # ---- spider lily cluster template (3 stems)
    L = Part("SpiderLily", ["leaf", "lily", "lily_core"])
    for s in range(3):
        bx = rnd.uniform(-0.12, 0.12)
        by = rnd.uniform(-0.12, 0.12)
        h = rnd.uniform(0.38, 0.56)
        lean_x = rnd.uniform(-0.1, 0.1)
        lean_y = rnd.uniform(-0.1, 0.1)
        top = Vector((bx + lean_x, by + lean_y, h))
        L.soft().use("leaf")
        L.tube((bx, by, 0.0), top, 0.013, 0.010, seg=6)
        L.use("lily")
        for p in range(7):
            a = math.tau * p / 7.0 + s * 0.7
            out = Vector((math.cos(a), math.sin(a), 0.0))
            side = Vector((-math.sin(a), math.cos(a), 0.0))
            p0 = top
            p1 = top + out * 0.15 + Vector((0, 0, 0.08))
            p2 = top + out * 0.30 + Vector((0, 0, -0.02))
            L.tube(p0, p1, 0.012, 0.018, seg=5)
            L.tube(p1, p2, 0.018, 0.004, seg=5)
        L.use("lily_core")
        L.sphere(0.035, top + Vector((0, 0, 0.05)), seg=8, rings=5)
    lily_mesh = L.mesh()

    # scatter grass on the side banks, keeping the path, stairs and pavers clear
    count = 0
    for i in range(340):
        x = rnd.choice((-1, 1)) * (3.25 + rnd.random() ** 0.8 * 13.5)
        y = -33.5 + rnd.uniform(0, 47.0)
        if abs(x) < 3.0 and y > -10.2:
            continue
        if -33.5 < y < -10.2 and abs(x) < stair_w(max(0, min(39, int((-11.0 - y) / STAIR_RUN)))) * 0.5 + 1.35:
            continue
        if y <= -32.6 and abs(x) < 6.4:
            continue
        if abs(y + 44) < 6.5 and abs(x) < 9.0:
            continue
        z = ground_z(x, y)
        inst(grass_mesh, "Grass_%03d" % count, COL_FLORA, (x, y, z),
             rot_z=rnd.uniform(0, math.tau), scale=rnd.uniform(0.62, 1.22),
             tilt=(rnd.uniform(-0.12, 0.12), rnd.uniform(-0.12, 0.12)))
        count += 1

    # spider-lily drifts along the path edges and under the maples
    lily_spots = [(-3.4, 9.4), (3.5, 8.2), (-3.8, 6.0), (3.9, 4.6), (-3.3, 3.0), (3.6, 1.4),
                  (-4.1, 0.4), (3.7, -1.6), (-3.6, -3.2), (4.2, -3.8), (-4.4, -6.4), (3.5, -6.0),
                  (-5.4, -7.8), (5.6, -7.0), (7.8, -1.6), (-8.2, 1.2), (8.6, -4.2),
                  (-7.0, 2.9), (6.6, -0.4), (7.3, 4.6), (-6.2, -6.2), (4.8, 6.2)]
    for li, (x, y) in enumerate(lily_spots):
        z = ground_z(x, y)
        inst(lily_mesh, "LilyDrift_%02d" % (li + 1), COL_FLORA, (x, y, z),
             rot_z=rnd.uniform(0, math.tau), scale=rnd.uniform(0.82, 1.18))


# ------------------------------------------------------------------ sentinel
def build_sentinel():
    if not os.path.exists(SENTINEL_GLB):
        print("sentinel glb missing:", SENTINEL_GLB)
        return
    before = set(bpy.data.objects)
    try:
        bpy.ops.import_scene.gltf(filepath=SENTINEL_GLB)
    except Exception as exc:  # pragma: no cover - live context issue
        print("sentinel import failed:", exc)
        return
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        for c in list(o.users_collection):
            c.objects.unlink(o)
        COL_SENTINEL.objects.link(o)
    root = bpy.data.objects.new("SentinelPost", None)
    root.empty_display_size = 0.6
    COL_SENTINEL.objects.link(root)
    root.location = (0.0, -35.6, 7.03)
    root.rotation_euler = (0.0, 0.0, math.pi)
    for o in new:
        if o.parent is None:
            o.parent = root

    # a thin vermilion gate ring behind him, echoing the game's climax ring
    R = Part("GateRing", ["charcoal"])
    R.soft().use("charcoal")
    seg = 48
    rad = 1.62
    cy, cz = -36.4, 9.05
    prev = None
    for i in range(seg + 1):
        a = math.tau * i / seg
        p = Vector((math.cos(a) * rad, cy, cz + math.sin(a) * rad))
        if prev is not None:
            R.tube(prev, p, 0.055, 0.055, seg=8)
        prev = p
    R.finish(COL_SENTINEL)


# ------------------------------------------------------------------ lights / world
def add_point(name, loc, energy, color, radius=0.2, shadow=False):
    data = bpy.data.lights.new(name, type="POINT")
    data.energy = energy
    data.color = color
    data.shadow_soft_size = radius
    data.use_shadow = shadow
    ob = bpy.data.objects.new(name, data)
    ob.location = loc
    COL_LIGHT.objects.link(ob)
    return ob


def add_area(name, loc, energy, color, size, target, shadow=False):
    data = bpy.data.lights.new(name, type="AREA")
    data.energy = energy
    data.color = color
    data.size = size
    data.use_shadow = shadow
    ob = bpy.data.objects.new(name, data)
    ob.location = loc
    d = Vector(target) - Vector(loc)
    ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    COL_LIGHT.objects.link(ob)
    return ob


def add_sun(name, direction, energy, color, angle=0.12, shadow=True):
    data = bpy.data.lights.new(name, type="SUN")
    data.energy = energy
    data.color = color
    data.angle = angle
    data.use_shadow = shadow
    ob = bpy.data.objects.new(name, data)
    ob.rotation_euler = Vector(direction).normalized().to_track_quat("-Z", "Y").to_euler()
    COL_LIGHT.objects.link(ob)
    return ob


def build_world_and_lights():
    world = bpy.data.worlds.new("KAGE Night")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (0.010, 0.016, 0.038, 1.0)
    bg.inputs[1].default_value = 0.6
    sc.world = world

    # cool moon key from the court side: lights the gate, stairs and lanterns
    add_sun("MoonKey", (-0.42, -0.70, -0.62), 2.1, (0.62, 0.74, 1.0), angle=0.14)
    # dim red rim coming over the hall from the moon behind
    add_sun("VermilionRim", (0.18, 0.80, -0.50), 0.72, (1.0, 0.26, 0.20), angle=0.2, shadow=False)
    # soft blue fill from high above so the dark side reads
    add_area("CourtFill", (7.0, 15.0, 12.0), 650.0, (0.50, 0.64, 0.98), 15.0, (0, -8, 2), shadow=False)
    add_area("MeadowFill", (-12.0, 6.0, 10.0), 300.0, (0.42, 0.62, 0.72), 10.0, (-7, -2, 1), shadow=False)
    # warm spill from the shoji onto the landing and the guard
    add_area("HallSpill", (0.0, -38.8, 10.4), 480.0, (1.0, 0.60, 0.30), 9.0, (0, -33.5, 7.0), shadow=False)
    add_area("LandingWarm", (0.0, -31.8, 10.8), 260.0, (1.0, 0.62, 0.34), 6.0, (0, -35.2, 8.0), shadow=False)
    # ember-like amber pool in the middle of the court
    add_point("CourtEmber", (0.0, 1.5, 1.3), 38.0, (1.0, 0.52, 0.22), 0.3)
    add_point("StairEmber", (0.0, -17.5, 4.6), 32.0, (1.0, 0.55, 0.26), 0.3)


# ------------------------------------------------------------------ fireflies
def build_fireflies():
    parts = [Part("Fireflies_%s" % c, ["firefly"]) for c in "ABCD"]
    rnd = random.Random(991)
    placed = 0
    while placed < 70:
        x = rnd.choice((-1, 1)) * (3.0 + rnd.random() * 13.0)
        y = -32.0 + rnd.uniform(0.0, 45.0)
        if -33.0 < y < -10.8:
            i = max(0, min(39, int((-11.0 - y) / STAIR_RUN)))
            if abs(x) < stair_w(i) * 0.5 + 1.5:
                continue
        if y <= -32.6 and abs(x) < 6.2:
            continue
        z = ground_z(x, y) + 0.32 + rnd.random() * 1.35
        gi = (1 if x > 0 else 0) + (2 if y > -8.0 else 0)
        parts[gi].soft().use("firefly")
        parts[gi].sphere(rnd.uniform(0.022, 0.042), (x, y, z), seg=6, rings=4)
        placed += 1
    objs = [P.finish(COL_FLORA) for P in parts]
    # each quadrant drifts on its own slow loop so the lights never sit still
    for gi, ob in enumerate(objs):
        base = Vector(ob.location)
        period = (120, 80, 240, 60)[gi % 4]
        ph = gi * 1.9
        ax, ay, az = 0.42 + gi * 0.06, 0.30, 0.15 + gi * 0.03
        for f in range(1, 242, 6):
            th = math.tau * (f - 1) / period
            ob.location = (
                base.x + ax * math.sin(th + ph) + 0.12 * math.sin(2 * th + ph),
                base.y + ay * math.cos(th + ph * 0.7) + 0.08 * math.cos(3 * th + ph),
                base.z + az * math.sin(2 * th + ph * 1.3),
            )
            ob.keyframe_insert(data_path="location", frame=f)


# ------------------------------------------------------------------ moon
def build_moon():
    M = Part("Moon", ["moon"])
    M.soft().use("moon")
    M.sphere(7.2, (-20.5, -77.0, 25.0), scale=(1.0, 0.3, 1.0), seg=40, rings=20)
    M.finish(COL_GROUND)


# ------------------------------------------------------------------ camera / render
def build_camera():
    cam_data = bpy.data.cameras.new("NightWalkCam")
    cam_data.lens = 21.0
    cam_data.sensor_width = 36.0
    cam = bpy.data.objects.new("NightWalkCam", cam_data)
    cam.location = (6.0, 20.0, 9.5)
    target = Vector((0.0, -30.0, 10.5))
    cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
    COL_CAMERA.objects.link(cam)
    sc.camera = cam


def configure_render():
    sc.render.engine = "BLENDER_EEVEE"
    sc.render.resolution_x = 1280
    sc.render.resolution_y = 800
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = False
    sc.render.image_settings.file_format = "PNG"
    try:
        sc.eevee.taa_render_samples = 48
    except Exception:
        pass
    try:
        sc.eevee.use_raytracing = True
        sc.eevee.use_shadows = True
    except Exception:
        pass
    try:
        sc.view_settings.view_transform = "AgX"
        sc.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    sc.view_settings.exposure = 0.8


# ------------------------------------------------------------------ build all
build_ground()
build_path()
build_torii()
build_stairs()
build_lanterns()
build_temple()
build_trees()
build_rocks()
build_flora()
build_sentinel()
build_world_and_lights()
build_fireflies()
build_moon()
build_camera()
configure_render()

# tally
meshes = [o for o in sc.objects if o.type == "MESH"]
tris = sum(len(o.data.loop_triangles) if o.data.loop_triangles else
           sum(max(0, len(p.vertices) - 2) for p in o.data.polygons) for o in meshes)
print("KAGE Night Temple: %d objects (%d meshes, %d lights), ~%d tris"
      % (len(sc.objects), len(meshes), len([o for o in sc.objects if o.type == "LIGHT"]), tris))

# ------------------------------------------------------------------ save
sc.frame_set(1)
os.makedirs(os.path.dirname(BLEND_OUT), exist_ok=True)
try:
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT, copy=True)
    print("saved", BLEND_OUT)
except Exception as exc:
    print("save failed:", exc)


# ---------------------------------------------- export the toro for watch mode
if TORO_MESH is not None:
    exp = bpy.data.scenes.new("__toro_export")
    ob = bpy.data.objects.new("Toro", TORO_MESH)
    exp.collection.objects.link(ob)
    if bpy.context.window:
        bpy.context.window.scene = exp
    try:
        bpy.ops.export_scene.gltf(
            filepath=TORO_GLB,
            export_format="GLB",
            use_selection=False,
            use_active_scene=True,
            export_apply=True,
            export_animations=False,
            export_yup=True,
            export_normals=True,
            export_texcoords=False,
            export_materials="EXPORT",
        )
        print("exported", TORO_GLB)
    except Exception as exc:
        print("toro export failed:", exc)
    finally:
        bpy.data.objects.remove(ob, do_unlink=True)
        bpy.data.scenes.remove(exp)
        if bpy.context.window:
            bpy.context.window.scene = sc


# ---------------------------------------- export the walk environment for the game
# Meshes only: the walk page keeps its own light rig, moon, sentinel and embers.
# Object transforms, the maples' wind shape keys and the falling leaves ride
# along as glTF animations; the page plays every clip on one mixer.
if bpy.context.window:
    bpy.context.window.scene = sc
bpy.context.view_layer.update()
for ob in list(bpy.context.view_layer.objects):
    ob.select_set(False)
for ob in sc.objects:
    if ob.type != "MESH" or ob.name == "Moon" or ob.name.startswith("Sentinel"):
        continue
    cols = [c.name for c in ob.users_collection]
    if any(c[:2] in ("08", "09", "10") for c in cols):
        continue
    ob.select_set(True)
try:
    bpy.ops.export_scene.gltf(
        filepath=NIGHT_GLB,
        export_format="GLB",
        use_selection=True,
        use_active_scene=True,
        export_apply=False,
        export_animations=True,
        export_animation_mode="SCENE",
        export_frame_range=True,
        export_anim_slide_to_zero=True,
        export_force_sampling=True,
        export_frame_step=2,
        export_optimize_animation_size=True,
        export_morph=True,
        export_morph_animation=True,
        export_lights=False,
        export_cameras=False,
        export_yup=True,
        export_normals=True,
        export_texcoords=False,
        export_materials="EXPORT",
    )
    print("exported", NIGHT_GLB, round(os.path.getsize(NIGHT_GLB) / 1048576.0, 1), "MB")
except Exception as exc:
    print("night export failed:", exc)
finally:
    for ob in list(bpy.context.view_layer.objects):
        ob.select_set(False)
