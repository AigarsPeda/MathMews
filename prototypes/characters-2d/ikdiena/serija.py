"""Build a scene timeline on pilna-auguma.blend in Blender background mode.

Pass the scene ID after --. An optional output directory saves the reusable
timeline, props and animals. Run cafe-cast.py before rendering people.
Frame numbers are local (30 fps, starting at 1). Angles are in degrees.
"""

import math
import random
import sys
from math import acos, atan2, cos, degrees, hypot, pi, radians, sin
from pathlib import Path

import bpy
from mathutils import Matrix, Quaternion
from mathutils import Vector as V

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from hands import ELBOWS, between, direction, fist, paw_control, paw_place, two_bones

args = sys.argv[sys.argv.index("--") + 1 :]
if len(args) not in (1, 2):
    raise ValueError("Expected a scene ID and an optional timeline directory")
scene_id = args[0]
if Path(bpy.data.filepath).name != "pilna-auguma.blend":
    raise ValueError("Open pilna-auguma.blend as the source stage")

sc = bpy.context.scene
O = bpy.data.objects
co = {"M": "Mija", "A": "Alekss", "K": "Kaķis", "D": "Maple"}


def rig(c, n):
    return O[c + " · " + n]


def remove(o):
    bpy.data.objects.remove(o, do_unlink=True)


sc.frame_set(1)
# The shared model supplies the geometry. Keep only the stage controls.
bpy.data.batch_remove(ids=[o for c in "AM" for o in bpy.data.collections[co[c]].objects if o.type == "MESH"])
for c in "AM":
    rig(c, "galva")["smile"] = 0.0
sc.timeline_markers.clear()
for o in list(sc.objects):
    if o.name.startswith(("Fons", "Sola kāja", "Sēdeklis", "Līste")):
        remove(o)
        continue
    if o.name == "Portrait":
        o.data.animation_data_clear()
    o.animation_data_clear()
    if o.type == "MESH" and o.data.shape_keys:
        o.data.shape_keys.animation_data_clear()
for a in list(bpy.data.actions):
    if a.users == 0:
        bpy.data.actions.remove(a)
sc.camera.rotation_euler = (pi / 2, 0, 0)
sc.render.fps = 30
sc.render.fps_base = 1
sc.render.resolution_x = 640
sc.render.resolution_y = 480
sc.render.resolution_percentage = 100
sc.render.film_transparent = True
sc.render.image_settings.file_format = "PNG"
sc.render.image_settings.color_mode = "RGBA"
sc.eevee.taa_render_samples = 10
sc.render.use_persistent_data = True
bake = False


def cap(x):
    return max(0.0, min(1.0, x))


def sm(x):
    x = cap(x)
    return x * x * (3 - 2 * x)


def ease(x, knots):
    # Shape-preserving Hermite interpolation for each channel.
    if not isinstance(knots, (tuple, list)):
        return knots
    if x <= knots[0][0]:
        return knots[0][1]
    if x >= knots[-1][0]:
        return knots[-1][1]
    i = next(i for i in range(len(knots) - 1) if knots[i + 1][0] >= x)

    def slope(a):
        u, v = knots[a : a + 2]
        return (v[1] - u[1]) / (v[0] - u[0])

    def tangent(a):
        if a == 0 or a == len(knots) - 1:
            return 0
        l, r = slope(a - 1), slope(a)
        return 2 * l * r / (l + r) if l * r > 0 else 0

    x0, y0 = knots[i]
    x1, y1 = knots[i + 1]
    d = x1 - x0
    u = (x - x0) / d
    return y0 + (y1 - y0) * sm(u) + d * u * (1 - u) * ((1 - u) * tangent(i) - u * tangent(i + 1))


def rows(*a):
    assert len(a) % 2 == 0
    return list(zip(a[::2], a[1::2]))


def human(c, d):
    man = c == "A"
    # Rotation about the base of the skull, with extension shared by the spine.
    yaw = d["yaw"] - d["turn"]
    down = d["down"]
    tilt = d["tilt"] - d["lean"]
    supp = V((0, -1.7, 11 if man else 10))
    R = (
        Matrix.Rotation(radians(yaw), 3, "Z")
        @ Matrix.Rotation(radians(tilt), 3, "Y")
        @ Matrix.Rotation(radians(down), 3, "X")
    )
    delta = R @ supp - supp
    dx = delta.x * 0.68
    dy = delta.y * 0.62
    dh = delta.z * 0.72
    drop = (4.4 if man else 2.4) - sm((down - 11) / 14) * 1.5
    joint(c, "stāja", z=d["rise"] + drop * 0.86, ry=d["lean"], rz=d["turn"], loc=True, rot=True)
    joint(
        c,
        "galva",
        x=d["hx"] * 0.79 + dx,
        y=dy,
        z=dh + d["hz"] * 0.74 - drop,
        rx=down,
        ry=tilt,
        rz=yaw,
        rot=True,
        loc=True,
    )
    pitch = 0.074 * down
    roll = d["lagbody"] + tilt * 0.085
    shrug = d["breath"] - 0.05 * down
    joint(c, "pleci", rx=pitch, ry=roll, rz=d["lagturn"], z=shrug, loc=True, rot=True)
    joint(
        c,
        "apkakles centrs",
        x=roll * 0.38,
        y=-pitch * 0.32,
        z=shrug,
        rx=pitch,
        ry=roll,
        rz=yaw * 0.94,
        loc=True,
        rot=True,
    )
    head = rig(c, "galva")
    head["smile"] = d["smile"]
    if bake:
        head.keyframe_insert(data_path='["smile"]', frame=F)


def dogface(s, st, blink, slit, lift, gaze, up, yaw, brow):
    sm((abs(yaw) - 11) / 20)
    far = sm((yaw * s - 12) / 23)
    joint(
        "D",
        "acs" + st,
        x=0.16 * gaze - s * 0.74,
        y=1.39 + 0.32 * far,
        z=-0.29 * blink + 0.22,
        sx=0.838 * slit,
        sy=0.759 * slit,
        sz=max(0.002, (1 - blink) * lift * 0.83),
        scale=True,
        loc=True,
    )
    joint(
        "D",
        "skatiens" + st,
        x=gaze * 0.19 + s * (-0.49 + 0.08 * far),
        y=-0.12 + gaze * s * 0.045,
        z=up * 0.14,
        rx=-up * 10.4,
        rz=gaze * 11.7 - s * 4.6,
        rot=True,
        loc=True,
    )
    joint(
        "D",
        "piere" + st,
        z=brow * 1.72 + 0.21 * up - 0.27,
        y=-0.46 + 0.33 * far,
        x=-0.32 * s * brow,
        ry=s * brow * 16.5,
        rot=True,
        loc=True,
    )


def dogbody(d):
    yaw = d["yaw"]
    tilt = d["tilt"] - d["lean"]
    down = d["down"]
    w = d["breath"]
    turn = 0.186 * yaw + 0.55 * d["lagturn"]
    joint("D", "stāja", z=d["rise"] + w, ry=d["lean"], rz=turn, loc=True, rot=True)
    joint(
        "D",
        "galva",
        x=d["hx"] + 0.071 * tilt,
        y=-0.116 * down,
        z=d["hz"] * 0.79 - 0.22 * w - 1.6,
        rx=down,
        ry=tilt,
        rz=yaw - turn,
        rot=True,
        loc=True,
    )
    joint(
        "D",
        "siksniņa",
        x=d["hx"] * 0.16,
        y=-0.5,
        z=-0.31 * w + 0.14 * d["hz"],
        ry=0.21 * tilt,
        rx=0.116 * down,
        rz=yaw * 0.034,
        loc=True,
        rot=True,
    )
    joint("D", "žetons", ry=0.85 * d["bell"] - 0.19 * tilt, rx=d["drop"] * 0.45, rot=True)


def kitten(d):
    yaw = d["yaw"]
    tilt = d["tilt"] - d["lean"]
    down = d["down"]
    bool(d["jump"])
    lift = d["rise"] + d["hz"] * 0.48
    breath = d["breath"]
    # Preserve the screen position of the eyes as the weight shifts.
    joint("K", "stāja", z=lift + breath, ry=d["lean"], rz=0.13 * yaw, loc=True, rot=True)
    joint(
        "K",
        "galva",
        x=0.70 * d["hx"] + 0.028 * yaw,
        y=0.12 * down,
        z=d["hz"] * 0.50 - 0.83,
        rx=down,
        ry=tilt,
        rz=0.87 * yaw,
        loc=True,
        rot=True,
    )
    joint(
        "K",
        "siksniņa",
        x=d["hx"] * 0.13,
        y=-1.24 + 0.015 * down,
        z=-0.14 * breath + 0.05 * d["hz"],
        rx=down * 0.08,
        ry=tilt * 0.23,
        rz=yaw * 0.062,
        loc=True,
        rot=True,
    )
    joint("K", "zvaniņš", ry=d["bell"] * 0.87, rx=d["drop"] * 0.46, rot=True)
    morph("K", "Mugura", d["arch"])
    morph("K", "Atspēriens", d["bend"])


def haunch(back):
    for name in ["Sphere", "Sphere.001"]:
        ob = O[name]
        put(ob, "location", V(ob["home"]) + V((0, -2.5 * back, 4.96 * back)))
        x, y, z = ob["initialsize"]
        put(ob, "scale", (x, y, z * (1 - 0.2 * back)))


keys = {}
for c, label in co.items():
    keys[c] = {}
    for ob in bpy.data.collections[label].objects:
        k = getattr(ob.data, "shape_keys", None)
        if not k:
            continue
        for b in k.key_blocks[1:]:
            keys[c].setdefault(b.name, []).append(b)


def put(o, n, v):
    setattr(o, n, v)
    if bake:
        o.keyframe_insert(data_path=n, frame=F)


def morph(c, n, v):
    for k in keys[c][n]:
        put(k, "value", v)


def joint(c, n, x=0, y=0, z=0, rx=0, ry=0, rz=0, sx=1, sy=1, sz=1, rot=False, loc=False, scale=False):
    o = rig(c, n)
    if loc:
        put(o, "location", V(o["home"]) + V((x, y, z)))
    if rot:
        put(o, "rotation_euler", tuple(radians(v) for v in (rx, ry, rz)))
    if scale:
        put(o, "scale", (sx, sy, sz))


def face(c, s, blink, gaze, up, yaw, lift, brow):
    d = c == "D"
    st = str(s)
    blink = sm(cap(blink * 1.14))
    slit = 0.003 + (1 - sm((blink - 0.65) / 0.31)) * 0.997
    lid = 0.002 + 0.998 * sm((blink - 0.52) / 0.36)
    if d:
        dogface(s, st, blink, slit, lift, gaze, up, yaw, brow)
    else:
        joint(
            c,
            "acs" + st,
            x=gaze * 1.34 - 0.18 * yaw / 42 - s * 1.45,
            y=-0.27 + gaze * s * 0.34 - 0.17 * abs(yaw / 42),
            z=up - 0.36 * blink + 0.24,
            sx=0.877 * slit,
            sy=0.935 * slit,
            sz=max(0.002, (1 - blink) * lift * 0.943),
            scale=True,
            loc=True,
        )
        joint(
            c,
            "piere" + st,
            x=-s * 1.39,
            z=brow * 1.27 + 0.7,
            y=-1.56 - 0.57 * abs(yaw / 42),
            ry=s * brow * 8,
            rot=True,
            loc=True,
        )
    far = sm((yaw * s - 14) / 20) if d else 0
    joint(
        c,
        "mirkšķis" + st,
        x=-s * (far * 1.25 if d else 1.45),
        y=1.36 * far,
        sx=lid * (1 - 0.18 * far if d else 0.94),
        sy=lid,
        sz=lid,
        scale=True,
        loc=True,
    )


def actor(
    c,
    x,
    z,
    depth=0,
    yaw=0,
    down=0,
    tilt=0,
    lean=0,
    turn=0,
    rise=0,
    hx=0,
    hz=0,
    smile=0,
    blink=0,
    gaze=0,
    up=0,
    lift=1,
    brow=0,
    ask=0,
    ear=0,
    other=0,
    tail=0,
    curl=0,
    bell=0,
    fold=0,
    foldR=None,
    jaw=0,
    tongue=0,
    drop=0,
    cup=0,
    sway=0,
    ys=1,
    rootroll=0,
    heading=0,
    spring=0,
    air=0,
    reach=0,
    breath=0,
    lagbody=0,
    lagturn=0,
    jump=0,
    arch=0,
    bend=0,
    back=0,
):
    root = rig(c, "pozīcija")
    # Pitch around the trunk in flight. Compensate at the base of the skull.
    rot = Matrix.Rotation(radians(heading), 3, "Z")
    span = V((0, -10, -40))
    off = rot @ (span - Matrix.Rotation(radians(spring), 3, "X") @ span)
    put(root, "location", V((x, depth, z + air + 97 * (ys - 1))) + off)
    down -= 0.69 * spring
    put(root, "rotation_euler", (radians(spring), radians(rootroll), radians(heading)))
    put(root, "scale", (1, 1, ys))
    joint(c, "stāja", z=rise, ry=lean, rz=turn, loc=True, rot=True)
    joint(c, "galva", x=hx, z=hz, rx=down, ry=tilt - lean, rz=yaw - turn, rot=True, loc=True)
    if c in "AM":
        human(c, locals())
        joint(c, "krūze", z=cup, ry=-lean * 0.5, rx=-cup * 0.22, loc=True, rot=True)
        if c == "M":
            for s in (-1, 1):
                joint(c, "auskars" + str(s), ry=-tilt * 0.73 + bell, rx=-down * 0.47, rz=s * bell * 0.46, rot=True)
        return
    for s in (-1, 1):
        face(c, s, blink, gaze, up, yaw, lift, brow + ask * s)
    if c == "D":
        for s in (-1, 1):
            joint(
                c,
                "auss" + str(s),
                ry=-s * (ear + s * other) - 0.52 * tilt,
                rx=-0.53 * down + drop,
                rz=-s * (ear * 0.22) + sway,
                rot=True,
            )
        morph(c, "Smaids", max(0, smile))
        morph(c, "Šaubas", max(0, -smile))
        morph(c, "Žoklis", jaw)
        dogbody(locals())
        joint(
            c,
            "purniņš",
            sx=sm(jaw / 0.25) * 0.998 + 0.002,
            sy=sm(jaw / 0.22) * 0.997 + 0.003,
            sz=max(0.003, jaw),
            scale=True,
        )
        joint(
            c,
            "mēle",
            z=sway * 0.08,
            ry=sway * 0.75,
            sx=0.002 + 0.998 * sm(tongue / 0.44),
            sy=0.003 + 0.997 * sm(tongue / 0.26),
            sz=max(0.004, tongue),
            loc=True,
            rot=True,
            scale=True,
        )
        joint(c, "aste", rz=tail, rx=curl, ry=bell * 0.27, rot=True)
    else:
        for s in (-1, 1):
            morph(c, "Auss " + str(s), ear + other * s)
            joint(c, "ūsas" + str(s), ry=-s * drop, rz=s * sway * (0.09 if reach else 1), rot=True)
        joint(c, "zvaniņš", ry=bell, rx=drop, rot=True)
        joint(c, "aste", ry=tail, rz=sway, rot=True)
        morph(c, "Astes gals", curl)
        kitten(locals())
        haunch(back)
        for side, p in [("L", fold), ("R", fold if foldR is None else foldR)]:
            morph(c, "Ķepa " + side + "0", 4 * p * (1 - p) * 0.88)
            morph(c, "Ķepa " + side + "1", p * (2 * p - 1))


def pose(c, data, t):
    d = {k: ease(t, a) for k, a in data.items()}
    for k in ("yaw", "down", "tilt", "rise", "lean", "hx", "hz", "bell", "turn", "sway", "drop", "ear", "other"):
        d.setdefault(k, 0)

    def lag(k, dt=2):
        return d[k] - ease(t - dt, data.get(k, 0))

    def delayed(k):
        return lag(k) - 0.5 * lag(k, 5) + 0.2 * lag(k, 8)

    # Secondary action is a response to the acceleration of its parent.
    d["bell"] += 0.63 * delayed("yaw") - 0.84 * delayed("tilt") + 0.4 * lag("lean")
    if c == "D":
        d["other"] += 0.49 * lag("tilt", 3) - 0.14 * delayed("yaw")
        d["ear"] += 0.62 * lag("rise") + 0.40 * lag("hz") + 0.22 * delayed("down")
        d["sway"] += -0.48 * lag("yaw") + 0.34 * lag("tilt")
        d["drop"] += 0.4 * lag("down")
        d["breath"] = 0.60 * sin(0.096 * t + 0.47) + 0.1 * lag("rise", 4)
        d["lagturn"] = -0.24 * lag("yaw", 6)
        d["other"] += 0.5 * sin(t * 0.126)
        d["ear"] += 1.16 * sin(t * 0.116 - 0.32)
    if c == "K":
        d["drop"] += 0.82 * delayed("hz") - 0.5 * delayed("down")
        d["sway"] += -0.26 * lag("yaw")
    if c == "K":
        d["breath"] = 0.48 * sin((t - 13) * 0.076)
    if c in "AM":
        d["breath"] = 0.81 * sin(pi * (t + (17 if c == "A" else 0)) / 38) - 0.25 * lag("rise", 4)
        d["lagbody"] = -0.34 * lag("lean", 5) + 0.095 * lag("tilt", 6)
        d["lagturn"] = 0.11 * ease(t - 6, data.get("yaw", 0)) - 0.05 * d["yaw"]
    actor(c, **d)


q = rows


def camera(w, z):
    put(sc.camera, "location", (0, -1250, z))
    put(sc.camera.data, "ortho_scale", w)


layer = bpy.data.collections["Skatuve"]
shadows = {c: O["Ēna · " + c] for c in ("A", "M", "K", "D", "B", "A1", "A-1", "M1", "M-1")}


def shade(c, x, width, h, power=1, z=1):
    sh = shadows[c]
    put(sh, "location", (x, 191 + list(shadows.keys()).index(c), z))
    put(sh, "scale", (width, 1, h))
    put(sh, "color", (1, 1, 1, power))


def material(name, color):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bs = nt.nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value = (*color, 1)
    bs.inputs["Roughness"].default_value = 0.71
    bs.inputs["Sheen Weight"].default_value = 0.18
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 128
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.25
    bump.inputs["Distance"].default_value = 0.21
    nt.links.new(noise.outputs[0], bump.inputs["Height"])
    nt.links.new(bump.outputs[0], bs.inputs["Normal"])
    return m


def plank(name, mat, x, y, z, w, dep, h, rad):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z))
    b = bpy.context.object
    b.name = name
    b.scale = (w, dep, h)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    b.data.materials.append(mat)
    for g in list(b.users_collection):
        g.objects.unlink(b)
    layer.objects.link(b)
    bev = b.modifiers.new("Noapaļojums", "BEVEL")
    bev.width = rad
    bev.segments = 7
    b.modifiers.new("Mala", "WEIGHTED_NORMAL")
    return b


def group(name):
    ob = bpy.data.objects.new(name, None)
    layer.objects.link(ob)
    return ob


def attach(o, par):
    o.parent = par
    return o


def cube(par, name, m, x, y, z, w, d, h, b):
    return attach(plank(name, m, x, y, z, w, d, h, b), par)


def oval(par, name, m, x, y, z, w, d, h, theta=0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=36, ring_count=20, location=(x, y, z))
    o = bpy.context.object
    o.scale = (w, d, h)
    o.rotation_euler.y = radians(theta)
    o.name = name
    o.data.materials.append(m)
    for f in o.data.polygons:
        f.use_smooth = True
    for g in list(o.users_collection):
        g.objects.unlink(o)
    layer.objects.link(o)
    return attach(o, par)


def plain(n, col, rough=0.52):
    m = bpy.data.materials.new(n)
    m.use_nodes = True
    bs = m.node_tree.nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value = (*col, 1)
    bs.inputs["Roughness"].default_value = rough
    return m


def setScene(chars, w, z, prop):
    camera(w, z)
    put(sc.camera, "rotation_euler", (pi / 2, 0, 0))
    for k in "KDMA":
        if k not in chars:
            put(rig(k, "pozīcija"), "location", (2700, 0, 0))
    for key in shadows:
        shade(key, 1800, 1, 1, 0)
    for g in props:
        put(g, "location", origins[g] if prop == g else (3200, 0, 0))


props = []
origins = {}


def root(n, x=0, y=0, z=0):
    o = group(n)
    props.append(o)
    origins[o] = (x, y, z)
    return o


ink = plain("Tumša tinte", (0.105, 0.056, 0.03))
milk = plain("Vaniļas emalja", (0.97, 0.84, 0.64))


def stamp(par, x, y, z, s, m):
    oval(par, "Nospiedums", m, x, y, z, 5 * s, 0.22, 4 * s)
    for a in range(4):
        oval(
            par,
            "Pirkstiņš",
            m,
            x + (a - 1.5) * 4.3 * s,
            y,
            z + (8 if a in (1, 2) else 4.5) * s,
            1.76 * s,
            0.24,
            2.4 * s,
            19 * (a - 1.5),
        )


def at(t, *args):
    return ease(t, q(*args))


def newmesh(n, par, v, f, mats):
    data = bpy.data.meshes.new(n)
    data.from_pydata(v, [], f)
    for m in mats:
        data.materials.append(m)
    for poly in data.polygons:
        poly.use_smooth = True
    o = bpy.data.objects.new(n, data)
    layer.objects.link(o)
    o.parent = par
    return o


def lathe(n, parent, profile, mats, types):
    count = 88
    v = [(r * cos(2 * pi * i / count), r * sin(2 * pi * i / count), z) for r, z in profile for i in range(count)]
    f = [
        (k * count + i, k * count + (i + 1) % count, (k + 1) * count + (i + 1) % count, (k + 1) * count + i)
        for k in range(len(profile) - 1)
        for i in range(count)
    ]
    o = newmesh(n, parent, v, f, mats)
    for i, face in enumerate(o.data.polygons):
        face.material_index = types(i // count)
    return o


wood = material("Ozolkoks", (0.57, 0.25, 0.106))
woodtop = material("Gaišs koks", (0.76, 0.44, 0.236))


def tube(parent, n, m, points, r, loop=False):
    shape = bpy.data.curves.new(n, "CURVE")
    shape.dimensions = "3D"
    shape.bevel_depth = r
    shape.bevel_resolution = 4
    shape.resolution_u = 10
    shape.use_fill_caps = True
    curve = shape.splines.new("BEZIER")
    curve.bezier_points.add(len(points) - 1)
    for b, p in zip(curve.bezier_points, points):
        b.co = p[:3]
        b.handle_left_type = "AUTO"
        b.handle_right_type = "AUTO"
        if len(p) == 4:
            b.radius = p[3]
    curve.use_cyclic_u = loop
    shape.materials.append(m)
    obj = bpy.data.objects.new(n, shape)
    layer.objects.link(obj)
    return attach(obj, parent)


def jointAt(par, name, x, y, z):
    g = attach(group(name), par)
    g.location = (x, y, z)
    return g


brass = plain("Misiņš", (0.86, 0.442, 0.105), 0.31)
brass.node_tree.nodes.get("Principled BSDF").inputs["Metallic"].default_value = 0.67
chrome = plain("Tērauds", (0.49, 0.53, 0.52), 0.29)
chrome.node_tree.nodes.get("Principled BSDF").inputs["Metallic"].default_value = 0.5
coal = plain("Antracīts", (0.043, 0.047, 0.049), 0.43)
teal = plain("Tumša emalja", (0.013, 0.174, 0.165), 0.4)
leather = material("Āda", (0.32, 0.095, 0.028))
takes = []
notes = []


def table(stage, w):
    dark = material("Tumšais riekstkoks", (0.247, 0.081, 0.028))
    cube(stage, "Naktsgaldiņš", dark, 0, -169, -9, w - 12, 31, 10, 4.7)
    cube(stage, "Gaišā mala", woodtop, 0, -125, -4.5, w, 130, 9, 4.45)
    cutmat = bpy.data.materials.new("Aiz galda")
    cutmat.use_nodes = True
    tree = cutmat.node_tree
    tree.links.new(tree.nodes.new("ShaderNodeHoldout").outputs[0], tree.nodes.get("Material Output").inputs[0])
    cut = cube(stage, "Mala aiz galda", cutmat, 0, -188, -85, w + 36, 1, 160, 0.11)
    cut.visible_shadow = False


def scaled(c, f):
    put(rig(c, "pozīcija"), "scale", (f,) * 3)


def place(o, xyz, tilt=0, turn=0, pitch=0):
    put(o, "location", xyz)
    put(o, "rotation_euler", tuple(map(radians, (pitch, tilt, turn))))


def gpos(c, n, p=(0, 0, 0)):
    return rig(c, n).matrix_world @ V(p)


def body(c, t, x, heading=0, forward=0, depth=0, **kw):
    pose(c, dict(x=x, z=515 if c == "A" else 442, depth=depth, heading=heading, **kw), t)
    torso = rig(c, "stāja")
    ang = tuple(torso.rotation_euler)
    put(torso, "rotation_euler", (radians(forward), ang[1], ang[2]))
    point = V((0, 0, -141 if c == "A" else -102))
    put(
        torso,
        "location",
        torso.location
        + point
        - torso.rotation_euler.to_matrix() @ point
        + V((0, -54 * sin(radians(forward)) if c == "A" else -14 * sin(radians(forward)), 0)),
    )
    shade(c, x, 120 if c == "A" else 110, 14, 0.62)
    for s in (-1, 1):
        shade(c + str(s), x + (29 if c == "A" else 24) * s, 39, 7, 0.98)
        for part in ("Sleeve", "Forearm", "Palma"):
            joint(c, part + str(s), rot=True)


def arm(c, s, lift, fold=0, bend=0, reach=0, elbow=0, twist=0):
    joint(c, "Sleeve" + str(s), rx=reach, ry=-lift * s, rot=True)
    joint(c, "Forearm" + str(s), rx=elbow, ry=-fold * s, rot=True)
    joint(c, "Palma" + str(s), ry=-bend * s, rz=twist, rot=True)


# Move props from the source stage out of the shot.
for o in ("Bumba", "Vāze", "Galda mala", "Ēna · vāze", "Ēna · zieds"):
    O[o].location.x = 2700


def turn(o, theta=0, beta=0, gamma=0):
    put(o, "rotation_euler", tuple(radians(v) for v in (theta, beta, gamma)))


def hoop(obj, tag, mat, r, w, z=0, dy=0):
    tube(obj, tag, mat, [(r * cos(a * pi / 12), dy, z + r * sin(a * pi / 12)) for a in range(24)], w, True)


def pancake(parent, tag, m, x, y, z, r, h):
    o = jointAt(parent, tag, x, y, z)
    lathe(
        tag, o, [(0.01, 0), (0.93 * r, 0), (r, 0.19 * h), (r, h * 0.8), (0.93 * r, h), (0.01, h)], [m], lambda j: 0
    )
    return o


def blink(t, *peaks):
    return max([0] + [sm(1 - abs(t - p) / 3.3) for p in peaks])


def animal(c, t, x, z=0, y=0, head=0, yaw=0, down=0, tilt=0, blink=0, happy=0.3, ear=0, tail=None, **kw):
    dog = c == "D"
    more = {
        "reach": 1,
        "gaze": max(-1, min(1, yaw / 29)),
        "up": -down / 22,
        "other": sin(t * 0.19) * (0.85 if dog else 0.13),
        "brow": 0.3 + 0.3 * happy,
        "smile": happy,
        "jaw": max(0, happy * 0.85),
        "tongue": max(0, happy * 0.91),
        "curl": -19 + 8 * sin(0.27 * t) if dog else 0.39 * sin(0.13 * t),
    }
    more.update(kw)
    pose(
        c,
        dict(
            x=x,
            z=(113.5 if dog else 96.6) + z,
            depth=y,
            heading=head,
            yaw=yaw,
            down=down,
            tilt=tilt,
            blink=blink,
            ear=ear,
            tail=(-80 + 14 * sin(0.31 * t) if dog else -12 + 7 * sin(0.125 * t)) if tail is None else tail,
            **more,
        ),
        t,
    )
    shade(c, x, 72, 10, 1.26, z)


def actorhead(c, t, x, z, y, head=0, yaw=0, down=0, tilt=0, **kw):
    opt = {"turn": 0, "smile": 0.65, "rise": 1.6 * sin(0.1 * t), "lean": 0.16 * tilt}
    opt.update(kw)
    pose(c, dict(x=x, z=z, depth=y, heading=head, yaw=yaw, down=down, tilt=tilt, **opt), t)
    for j in [-1, 1]:
        arm(c, j, 0, reach=2, elbow=-9)


red = plain("Ķieģeļu sarkans", (0.73, 0.071, 0.038))
foam = plain("Porcelāns", (0.92, 0.887, 0.767))
aqua = plain("Piparmētra", (0.041, 0.47, 0.425))
yellow = plain("Dzeltens", (0.988, 0.49, 0.032))
berry = material("Avene", (0.78, 0.087, 0.19))
blue = plain("Melleņu zils", (0.063, 0.197, 0.43))
grass = plain("Lapa", (0.096, 0.358, 0.098))
tyre = plain("Riepa", (0.016, 0.022, 0.032))


def leg(c, s, a, b, f=0):
    b = max(0, min(b, 130))
    turn(rig(c, "Thigh" + str(s)), a)
    turn(rig(c, "Shin" + str(s)), b)
    turn(rig(c, "Foot" + str(s)), f - a - b, 0, 3 * s)


def foot(c, s, h, dist, lift=0, angle=0):
    l = -rig(c, "Shin" + str(s)).location.z
    m = -rig(c, "Foot" + str(s)).location.z
    dz = h - 18 - lift
    d = math.hypot(dz, dist)
    b = acos(min(1, max(-1, (d * d - l * l - m * m) / (2 * l * m))))
    a = atan2(-dist, dz) - atan2(m * sin(b), l + m * cos(b))
    # An ankle lifts the toes by about 30 degrees and no more.
    leg(c, s, degrees(a), degrees(b), max(angle, degrees(a + b) - 33))


def humanbody(c, t, x, heading=0, y=0, z=0, **args):
    body(c, t, x, heading=heading, depth=y, **args)
    obj = rig(c, "pozīcija")
    put(obj, "location", obj.location + V((0, 0, z)))
    for s in [-1, 1]:
        shade(c + str(s), 2300, 1, 1, 0)
    shade(c, x, 165, 14, 1.07, max(0, z))


def wheel(parent, x, y, z, r):
    g = jointAt(parent, "Ritenis", x, y, z)
    for m, r0, d, dy in [
        (tyre, r, 14, 0),
        (milk, r * 0.72, 15, -0.5),
        (teal, r * 0.58, 16, -1),
        (brass, r * 0.21, 19, -2),
    ]:
        axis = pancake(g, "Ritenis", m, 0, dy + d / 2, 0, r0, d)
        axis.rotation_euler.x = pi / 2
    oval(g, "Skrūve", milk, 0, -10, r * 0.37, 2, 1, 2)
    return g


def mark(name, cnt, fn, *beats):
    base = sum(p[1] for p in takes)
    takes.append((fn, cnt))
    for i, title in [(1, name), *beats]:
        notes.append((base + i, title))


def hold(c, s, wrist, handle, face, pole):
    """Two-bone reach. The handle leaves the fist on the thumb side towards
    `handle` and the palm looks along `face`. Returns the distance left over."""
    bpy.context.view_layer.update()
    limbs = [rig(c, n + str(s)) for n in ("Sleeve", "Forearm", "Palma")]
    upper, fore, hand = limbs
    base = upper.parent.matrix_world.to_quaternion()
    turns, gap = two_bones(base, upper.matrix_world.translation, fore.location, hand.location, wrist, s, handle, face, pole)
    for o, q in zip(limbs, turns):
        put(o, "rotation_euler", q.to_euler("XYZ", o.rotation_euler))
    if gap > 1 and bake:
        print("REACH", c, s, F, round(gap, 1))
    return gap


def grab(c, s, point, thumb, palm, pole=(0, 0, -1), depth=8.7):
    """Close the hand around a point. With depth=4 the palm rests on it."""
    return hold(c, s, V(point) - fist(s, thumb, palm, depth), V(thumb), V(palm), V(pole))


def low(c, s):
    """The hand hangs beside the body, below the edge of a table."""
    bpy.context.view_layer.update()
    drop = -138 if c == "A" else -124
    return gpos(c, "Sleeve" + str(s)) + V((14 * s, -20, drop)), (0, -1, 0), (-s, 0, 0)


def gesture(c, s, t, beats, pole=(0, 0, -1), depth=8.7):
    """A hand that eases through beats: (frame, point, thumb, palm), or (frame, None) at rest."""
    bpy.context.view_layer.update()
    beats = [(b[0], *low(c, s)) if b[1] is None else b for b in beats]
    if t <= beats[0][0]:
        point, thumb, palm = beats[0][1:]
    elif t >= beats[-1][0]:
        point, thumb, palm = beats[-1][1:]
    else:
        a, b = next((a, b) for a, b in zip(beats, beats[1:]) if a[0] <= t <= b[0])
        point, thumb, palm = between(a[1:], b[1:], (t - a[0]) / (b[0] - a[0]))
    return grab(c, s, point, thumb, palm, pole, depth)


def rest_hand(c, s, t, *keys, pole=None, z=5):
    """A free hand never dangles behind a table. It lies on it, shifts and pats: (frame, x, y, lift).
    The fingers point where the body faces."""
    h = rig(c, "pozīcija").rotation_euler.z
    flat = (-s * cos(h), -s * sin(h), 0), (0, 0, -1)
    return gesture(c, s, t, [(f, V((x, y, z + up)), *flat) for f, x, y, up in keys], pole or (0.5 * s, 0.6, -0.5), 4)


def paw(c, s, point, k=1.0, into=None):
    """Reach with a front paw. k goes from 0, standing on it, to 1, touching the point.
    The sole of the cat faces the direction `into`."""
    bpy.context.view_layer.update()
    if c == "K":
        aim = paw_control(s)
        put(aim, "location", paw_place(point))
        put(aim, "delta_location", direction(into) if into else (0, 0, 0))
        put(aim, "scale", (k,) * 3)
        return
    o = rig(c, "Priekšķepa" + str(s))
    aim = o.parent.matrix_world.to_quaternion().inverted() @ (V(point) - o.matrix_world.translation)
    q = Quaternion().slerp(V((0, 0, -1)).rotation_difference(aim), k)
    put(o, "rotation_euler", q.to_euler("XYZ", o.rotation_euler))

def straight_paw(s, toward, angle, k=1.0):
    """Swing a front leg of the cat as one piece, only in the shoulder, towards a point on the
    stage. The angle is measured from the vertical. Gives the place of the foot."""
    bpy.context.view_layer.update()
    body = bpy.data.objects["K · vienlaidus ķermenis"].matrix_world
    shoulder = body @ V((15.5 * s / 79, -32 / 74, 52 / 74))
    foot = body @ V((11 * s / 79, -33 / 74, 3 / 74))
    ahead = V(toward) - shoulder
    ahead.z = 0
    ahead.normalize()
    a, size = radians(angle), (foot - shoulder).length
    spot = shoulder + size * (sin(a) * ahead - cos(a) * V((0, 0, 1)))
    aim = paw_control(s)
    aim["stiff"] = True
    put(aim, "location", paw_place(spot))
    put(aim, "scale", (k,) * 3)
    return foot.lerp(spot, k)


def racket(c, s, frame):
    """A racket that lives in the fist: its handle fills the curled fingers."""
    g = jointAt(rig(c, "Palma" + str(s)), "Rakete", -s * 8.7, 0, -3.3)
    # Local -y is the thumb side of the hand.
    tube(g, "Rokturis", coal, [(0, 19, 0), (0, 0, 0), (0, -23, 0)], 4.7)
    tube(g, "Rokturis", foam, [(0, -23, 0), (0, -25, 0)], 5.1)
    tube(g, "Kāts", frame, [(0, -23, 0), (0, -RACKET + 31, 0)], 1.9)
    head = [(0, -RACKET + 32 * cos(i * pi / 12), 23 * sin(i * pi / 12)) for i in range(24)]
    tube(g, "Rāmis", frame, head, 2.4, True)
    strings = []
    for i in range(-5, 6):
        r = 22 * (1 - (i * 5.6 / 32) ** 2) ** 0.5
        strings.append([(0, -RACKET + i * 5.6, -r), (0, -RACKET + i * 5.6, r)])
    for i in range(-3, 4):
        r = 31 * (1 - (i * 5.6 / 23) ** 2) ** 0.5
        strings.append([(0, -RACKET - r, i * 5.6), (0, -RACKET + r, i * 5.6)])
    for line in strings:
        tube(g, "Stīga", foam, line, 0.5)
    return g


RACKET = 88  # from the fist to the middle of the strings


def build_teniss():
    court = root("Badmintons")
    # The umpire's chair.
    chair = jointAt(court, "Tiesneša krēsls", 0, 96, 0)
    for x in (-1, 1):
        for y in (-1, 1):
            tube(chair, "Kāja", teal, [(66 * x, 44 * y, 5), (46 * x, 30 * y, 262)], 6)
    for z in (70, 130, 190):
        k = 66 - 20 * z / 260
        tube(chair, "Pakāpiens", teal, [(-k, -44 + 14 * z / 260, z), (k, -44 + 14 * z / 260, z)], 4.6)
    cube(chair, "Sēdeklis", woodtop, 0, 0, 268, 142, 96, 13, 6)
    for z in (292, 318):
        cube(chair, "Atzveltne", wood, 0, 47, z, 138, 8, 17, 4)
    for x in (-62, 62):
        tube(chair, "Atzveltne", teal, [(x, 46, 268), (x, 52, 334)], 5)

    # The shuttle: a cork nose at the origin and a skirt of feathers behind it.
    ball = jointAt(court, "Volāns", 0, 0, 0)
    oval(ball, "Korķis", foam, 0, 0, 0, 8, 8, 8)
    tube(ball, "Lente", red, [(7.6 * cos(i * pi / 8), 7.6 * sin(i * pi / 8), 3) for i in range(16)], 1.3, True)
    for i in range(12):
        a = i * pi / 6
        ray = V((cos(a), sin(a), 0))
        tube(ball, "Kātiņš", foam, [tuple(ray * 6 + V((0, 0, 4))), tuple(ray * 17 + V((0, 0, 35)))], 0.8)
        across = V((-sin(a), cos(a), 0))
        leaf = [ray * 10.5 + V((0, 0, 17)), ray * 14 + across * 4.6 + V((0, 0, 26)), ray * 17.5 + across * 4.4 + V((0, 0, 36)), ray * 18.4 + V((0, 0, 39)), ray * 17.5 - across * 4.4 + V((0, 0, 36)), ray * 14 - across * 4.6 + V((0, 0, 26))]
        o = newmesh("Spalva", ball, [tuple(q) for q in leaf], [tuple(range(6))], [foam])
        o.modifiers.new("Biezums", "SOLIDIFY").thickness = 0.8
    tube(ball, "Diegs", foam, [(10.2 * cos(i * pi / 8), 10.2 * sin(i * pi / 8), 16) for i in range(16)], 0.6, True)
    racket("A", -1, red)
    racket("M", 1, blue)

    # x, y, z of the wrist, direction of the handle, direction of the strings.
    # Mirrored for Mija. Everything is measured from the player's own spot.
    ready = (82, -90, -30), (0.3, -0.3, 0.9), (0.78, 0.6, 0)
    back = (-62, -98, -42), (-0.62, -0.3, 0.62), (0.75, -0.2, 0.25)
    hit = (88, -84, -20), (0.05, -0.18, 0.98), (0.73, 0.67, 0.08)
    low = (80, -86, -46), (0.26, -0.42, 0.86), (0.7, 0.7, 0.12)
    after = (86, -70, 40), (0.1, 0.42, 0.86), (0.72, 0.62, -0.2)
    # Low past the body, so the head of the racket stays below the chin.
    under = (8, -106, -70), (-0.1, -0.7, 0.42), (0.75, -0.1, 0.35)
    down = (62, -66, -44), (0.25, -0.12, 0.96), (0.68, 0.73, -0.08)
    rest = (46, -72, -62), (0.22, -0.25, 0.94), (0.76, 0.64, 0)
    # Mija is shorter: her racket stays beside the hat, never in front of the face.
    aside = (92, -66, 26), (0.16, 0.3, 0.94), (0.45, 0.83, -0.32)
    spot = {"A": -296, "M": 296}
    level = {"A": 392, "M": 340}
    strokes = {
        "A": [(1, back), (8, under), (14, hit), (20, after), (34, ready), (41, under), (47, back), (53, under), (58, low), (65, after), (80, ready), (112, rest), (138, rest)],
        "M": [(1, aside), (11, ready), (18, under), (25, back), (31, under), (36, hit), (43, aside), (54, ready), (60, under), (66, back), (73, under), (80, low), (87, aside), (97, down), (106, rest), (138, rest)],
    }

    def swing(c, t):
        sign = 1 if c == "A" else -1
        out = []
        for i in range(3):
            v = V([at(t, *[n for k, pose3 in strokes[c] for n in (k, pose3[i][j])]) for j in range(3)])
            v.x *= sign
            out.append(v)
        wrist, handle, face = out
        return wrist + V((spot[c], 0, level[c])), handle, face

    def strings(c, t):
        """Where the shuttle meets the strings."""
        wrist, u, n = swing(c, t)
        u = u.normalized()
        n = (n - u * n.dot(u)).normalized()
        fingers = n.cross(u) * (1 if c == "A" else -1)
        return wrist + n * 8.7 + fingers * 3.3 + u * RACKET + n * 9

    def maple(t):
        jump = max(0, 1 - ((t - 95) / 12) ** 2)
        crouch = at(t, 78, 0, 82, 1, 84, 0, 106, 0, 110, 0.8, 116, 0)
        animal(
            "D",
            t,
            at(t, 82, -46, 108, -14),
            max(0, 112 * jump - 5 * crouch),
            -92,
            at(t, 1, -4, 74, 6, 84, 30, 100, 24, 112, 4),
            yaw=at(t, 80, watch("D", t), 88, 26, 98, 20, 108, -4, 122, 9, 138, 3),
            down=at(t, 70, -8, 80, 9, 88, -30, 97, -14, 107, 12, 116, -3, 138, -5),
            tilt=at(t, 100, 0, 114, 6, 126, -7, 138, -4) + 2 * sin(0.17 * t),
            blink=max(blink(t, 28, 66, 121), at(t, 107, 0, 110, 1, 113, 0)),
            ear=2 + 34 * at(t, 82, 0, 92, 1, 100, 0.7, 108, -0.1, 114, 0),
            happy=at(t, 1, 0.35, 84, 0.5, 90, 1, 95, 0.95, 98, 0.25, 138, 0.3),
            spring=at(t, 80, 0, 84, 7, 90, -21, 97, -15, 106, 5, 112, 0),
            tail=-70 + (12 + 14 * sm((t - 104) / 10)) * sin((0.35 + 0.3 * sm((t - 104) / 10)) * t),
        )
        scaled("D", 1.2)
        shade("D", at(t, 82, -46, 108, -14), 92, 11, 1.2 - 0.6 * jump, 0)

    def mouth():
        bpy.context.view_layer.update()
        return gpos("D", "galva", (0, -49, -11))

    path = [(-8, strings("M", 1)), (14, strings("A", 14)), (36, strings("M", 36)), (58, strings("A", 58)), (80, strings("M", 80))]
    rise = [86, 132, 108, 142]

    def flight(t):
        """The shuttle between two contacts. It leaves fast, slows down in the air and
        drops steeply. After the catch the eyes go on to where it was heading."""
        if t >= 80:
            u = (t - 80) / 15
            return path[-1][1].lerp(caught, u) if u <= 1 else V((-60 - 21 * (t - 95), -60, 250 - 3 * (t - 95)))
        i = next(i for i in range(4) if path[i + 1][0] >= t)
        (lo, p), (hi, r) = path[i], path[i + 1]
        u = (t - lo) / (hi - lo)
        far = 1 - (1 - u) ** 1.5
        return V((*p.lerp(r, far).xy, p.z + (r.z - p.z) * u + 4 * rise[i] * u * (1 - u)))

    def nose(t):
        """The cork leads. After a stroke the shuttle flips over within a few frames."""
        hits = [k for k, _ in path if k <= t]
        since = t - hits[-1]
        ahead = V((0, 0, -1)).rotation_difference(flight(min(94.9, t + 0.3)) - flight(min(94.6, t)))
        if since >= 4 or t < 14:
            return ahead
        before = V((0, 0, -1)).rotation_difference(flight(hits[-1] - 0.05) - flight(hits[-1] - 0.35))
        return before.slerp(ahead, sm(since / 4))

    eyes = {"A": (-296, 0, 505), "M": (296, 0, 440), "K": (0, 60, 385), "D": (-40, -92, 150)}
    front = {"A": 41, "M": -38, "K": 0, "D": 0}

    def look(c, t):
        # The eyes lead a little into the flight and never jerk at a contact.
        total = V((0, 0, 0))
        for k in range(-4, 5):
            total += flight(max(1, t + k + 1.5)) / 9
        p = total - V(eyes[c])
        a = degrees(atan2(p.x, max(90, -p.y + 120))) - front[c]
        return a, -degrees(atan2(p.z, hypot(p.x, 260)))

    def watch(c, t):
        wide = 46 if c in "KD" else 27
        return max(-wide, min(wide, look(c, t)[0] * (0.9 if c in "KD" else 0.75)))

    # The place of the catch comes from the dog's own jump.
    caught = V((0, 0, 200))
    maple(95)
    caught = mouth()

    def rally(t):
        setScene("AMKD", 936, 311, court)
        gone = sm((t - 111) / 10)  # everyone finds out who has the shuttle
        for c, sign in (("A", 1), ("M", -1)):
            tall = c == "A"
            stand = 272 if tall else 242
            beat = (14, 58) if tall else (36, 80)
            load = sum(sm(1 - abs(t - b + 10) / 10) for b in beat)
            drive = sum(sm(1 - abs(t - b - 1) / 9) for b in beat)
            hop = sum(sm(1 - abs(t - b) / 5) for b in ((36, 80) if tall else (14, 58)))
            hip = stand - 13 - 12 * load + 4 * drive - 5 * hop + 5 * gone
            shift = sign * (-9 * load + 13 * drive)
            coil = sign * (-24 * load + 17 * drive)
            yaw = at(t, 100, watch(c, t), 118 if tall else 122, sign * 26)
            down = at(t, 100, 0.62 * look(c, t)[1], 116, 19)
            if tall:
                # He still searches for the shuttle behind his back.
                yaw = at(t, 94, watch(c, t), 105, -62, 112, -55, 124, 24)
                down = at(t, 94, 0.62 * look(c, t)[1], 105, 9, 124, 21)
            humanbody(
                c,
                t,
                spot[c] + shift,
                front[c],
                0,
                hip - stand,
                forward=4 + 5 * load + 3 * drive - 4 * gone,
                turn=coil,
                lean=sign * (2 * load - 3 * drive),
                yaw=yaw,
                down=down,
                tilt=sign * at(t, 1, 0, 104, -2, 118, 6, 130, 4),
                smile=at(t, 1, 0.5, 14, 0.8, 58, 0.62, 80, 0.9, 99, 0.35, 112, 0.12, 126, 1),
            )
            along = shift * sign * 0.8
            foot(c, sign, hip, 40 - along, 0, 0)
            foot(c, -sign, hip, -44 - along, 0, 10 * drive)
            free = sign  # the other arm balances
            arm(
                c,
                free,
                20 + 9 * drive - 13 * gone,
                fold=14,
                reach=-24 - 20 * load + 22 * drive + 18 * gone,
                elbow=-58 + 16 * drive + 44 * gone,
            )
            wrist, handle, face = swing(c, t)
            miss = hold(c, -sign, wrist, handle, face, V((-0.35 * sign, -0.25, -1)))
            if miss > 0.6:
                print("REACH", c, t, round(miss, 1))
        animal(
            "K",
            t,
            0,
            275,
            88,
            0,
            yaw=at(t, 108, watch("K", t), 122, -4),
            down=at(t, 100, 0.55 * look("K", t)[1], 120, 34),
            tilt=at(t, 1, 0, 60, 3, 100, -3, 114, -9, 128, 5),
            blink=blink(t, 25, 70, 113),
            happy=at(t, 1, 0.3, 112, 0.1, 130, 0.9),
            ear=0.2 * sin(t * 0.2),
        )
        shade("K", 2300, 1, 1, 0)
        maple(t)
        if t < 95:
            put(ball, "location", flight(t))
            put(ball, "rotation_euler", nose(t).to_euler())
        else:
            # Held across the mouth, the feathers stick out on one side.
            along = V((0.93, -0.3, -0.2)).normalized()
            put(ball, "location", mouth() + along * 13)
            put(ball, "rotation_euler", V((0, 0, -1)).rotation_difference(along).to_euler())

    mark("Badmintons", 138, rally, (14, "Alekss"), (36, "Mija"), (58, "Zemais sitiens"), (80, "Atsitiens"), (95, "Noķerta"), (120, "Kur tā palika?"))


def spot_on(c, p):
    """A point in the frame of a resident's root, for example in front of the chest."""
    o = rig(c, "pozīcija")
    return o.location + Matrix.Rotation(o.rotation_euler.z, 3, "Z") @ V(p)


def plant(c, s, hip, x, y, lift=0, angle=0):
    """Keep a foot on one spot of the floor while the body moves above it."""
    o = rig(c, "pozīcija")
    thigh = rig(c, "Thigh" + str(s))
    p = Matrix.Rotation(-o.rotation_euler.z, 3, "Z") @ V((x - o.location.x, y - o.location.y, 0))
    side = p.x - thigh.location.x
    dz = hip - 18 - lift
    foot(c, s, 18 + lift + hypot(dz, side), -p.y, lift, angle)
    lean = -degrees(atan2(side, dz))
    turn(thigh, degrees(thigh.rotation_euler.x), lean)
    sole = rig(c, "Foot" + str(s))
    turn(sole, degrees(sole.rotation_euler.x), -lean, 3 * s)


def stool(parent, x, y, h, r=58, seat=woodtop):
    g = jointAt(parent, "Ķeblis", x, y, 0)
    for i in range(4):
        a = pi / 4 + i * pi / 2
        tube(g, "Kāja", teal, [(r * cos(a), r * 0.7 * sin(a), 4), (r * 0.66 * cos(a), r * 0.46 * sin(a), h - 8)], 5)
    pancake(g, "Sēdeklis", seat, 0, 0, h - 13, r + 6, 13)
    k = 1 - 0.34 * 0.42
    tube(g, "Riņķis", teal, [(r * k * cos(a * pi / 8), r * 0.62 * sin(a * pi / 8), h * 0.42) for a in range(16)], 3.6, True)
    return g


def span(o, a, b, length=100):
    """Stretch a prop modelled along +z between two points."""
    d = b - a
    put(o, "location", a)
    put(o, "rotation_euler", V((0, 0, 1)).rotation_difference(d).to_euler())
    put(o, "scale", (1, 1, d.length / length))


def build_deja():
    floor = root("Deja")
    stand = stool(floor, 0, 62, 118, 74)
    box = jointAt(stand, "Radio", 0, 0, 118)
    cube(box, "Korpuss", red, 0, 0, 42, 186, 62, 80, 13)
    cube(box, "Panelis", milk, 0, -31, 42, 166, 4, 62, 6)
    cones = []
    for x in (-52, 52):
        cone = jointAt(box, "Skaļrunis", x, -33, 40)
        for r, m, d in ((26, coal, 3), (20, teal, 5), (8, brass, 8)):
            pancake(cone, "Skaļrunis", m, 0, 0, 0, r, d).rotation_euler.x = pi / 2
        cones.append(cone)
    cube(box, "Skala", yellow, 0, -34, 52, 34, 3, 20, 3)
    for x in (-10, 0, 10):
        oval(box, "Poga", coal, x, -35, 28, 3.4, 2, 3.4)
    tube(box, "Rokturis", coal, [(-70, 0, 80), (-62, 0, 98), (62, 0, 98), (70, 0, 80)], 4.5)
    notes = []
    for i, m in enumerate((aqua, yellow, berry, teal)):
        n = jointAt(floor, "Nots", 0, 0, 0)
        oval(n, "Nots", m, 0, 0, 0, 10, 5, 7.5, -18)
        tube(n, "Kāts", m, [(8, 0, 2), (8, 0, 36)], 1.9)
        tube(n, "Karogs", m, [(8, 0, 36), (17, 0, 29), (20, 0, 18)], 2.4)
        notes.append((n, i))
    home = {"A": (-226, 0), "M": (222, 0)}

    def steps(t):
        """Step and touch. Returns the place and lift of both feet."""
        beat = (t - 4) / 13
        out = {}
        for s in (-1, 1):
            # Beat 0: right foot out. 1: left foot follows. 2: left out. 3: right follows.
            order = (0, 3) if s < 0 else (1, 2)
            x, lift = 0.0, 0.0
            for k in range(0, 5):
                j = k % 4
                if j in order:
                    u = cap(beat - k)
                    x += sm(u) * (1 if j in (2, 3) else -1) * 34
                    lift += 15 * sin(pi * u)
            out[s] = x, lift
        return out

    def dance(t):
        setScene("AMKD", 908, 306, floor)
        beat = (t - 4) / 13
        pulse = 0.5 - 0.5 * cos(2 * pi * beat)
        party = 1 - sm((t - 58) / 8)
        # Alekss keeps it small and cool: step, touch, low loose arms.
        feet = steps(t)
        mid = (feet[-1][0] + feet[1][0]) / 2 * party
        final = sm((t - 84) / 9)
        hip = 272 - 9 - 8 * pulse
        clap = sm((t - 60) / 5) * (1 - sm((t - 84) / 5))
        x0, y0 = home["A"]
        humanbody(
            "A",
            t,
            x0 + mid,
            14 + 14 * clap,
            y0,
            hip - 272,
            forward=2 + 3 * pulse,
            lean=4 * sin(pi * beat) * party - 6 * final,
            turn=8 * cos(pi * beat) * party,
            yaw=at(t, 1, 8, 20, -8, 44, 14, 58, 4, 64, 22, 84, 22, 94, -4, 108, 12, 118, 4),
            down=at(t, 1, 5, 84, 6, 88, 10, 95, -9, 118, -3) + 7 * pulse * party,
            tilt=5 * sin(pi * beat + 0.4) * party + at(t, 88, 0, 97, 6),
            smile=at(t, 1, 0.55, 60, 0.8, 94, 1),
        )
        for s in (-1, 1):
            step, lift = feet[s]
            plant("A", s, hip, x0 + s * 33 + step * party, y0 + 8 * s * final, lift * party)
        bpy.context.view_layer.update()
        # One quick fist goes up and pumps twice more. The other stays in front of the chest.
        punch = at(t, 82, 0, 87, -0.1, 95, 1, 99, 0.84, 103, 1, 108, 0.88, 112, 1)
        for s in (-1, 1):
            sway = sin(pi * beat + (0 if s > 0 else pi))
            loose = V((s * 62, -50 - 16 * sway, -152 + 20 * sway))
            close = V((s * (18 + 11 * abs(sin(pi * (t - 60) / 6.5))), -68, -114))
            pose_ = loose * party + close * (1 - party)
            thumb, palm = V((0, -0.25, 1)), V((-s, 0.05, 0))
            if s < 0:
                pose_ = pose_.lerp(V((-76, -40, -96)), sm((t - 82) / 6))
                pose_ += (V((-100, -40, 54)) - V((-76, -40, -96))) * punch * sm((t - 82) / 6)
                # Past the shoulder the fist swings out, so the elbow leads it smoothly.
                pose_ += V((-46, -52, 0)) * 4 * max(0, punch) * (1 - min(1, punch))
                thumb = thumb.lerp(V((0.9, -0.2, 0.3)), max(0, punch))
                palm = palm.lerp(V((0.1, -1, 0.1)), max(0, punch))
            else:
                pose_ = pose_.lerp(V((40, -66, -122 + 9 * max(0, punch))), final)
            turned = Matrix.Rotation(rig("A", "pozīcija").rotation_euler.z, 3, "Z")
            hold("A", s, spot_on("A", pose_), turned @ thumb, turned @ palm, turned @ V((s * 0.9, 0.35, -0.75)))

        # Mija dances with her whole body: kicks, arms in the air, a disco roll and a spin.
        kick = (t + 3) / 13
        bob = 0.5 - 0.5 * cos(4 * pi * kick)
        spin = 360 * at(t, 62, 0, 86, 1)
        whirl = sin(pi * cap((t - 62) / 24))
        hop = max(0, 1 - ((t - 101) / 5.5) ** 2)
        dip = at(t, 88, 0, 94, 1, 97, 0) + at(t, 105, 0, 108, 0.7, 113, 0)
        x0, y0 = home["M"]
        hip = 242 - 8 - 7 * bob * party + 6 * whirl - 13 * dip + 22 * hop
        side = sin(pi * kick)
        humanbody(
            "M",
            t,
            x0 + 9 * side * party,
            -12 + spin,
            y0,
            hip - 242,
            forward=-1 - 2 * bob * party + 5 * dip,
            lean=-8 * side * party + 4 * sin(0.3 * (t - 100)) * sm((t - 103) / 5),
            turn=13 * sin(pi * kick + 0.9) * party,
            yaw=at(t, 1, -14, 16, 10, 34, -16, 50, 6, 60, 0, 88, 0, 97, 9, 118, 2),
            down=at(t, 1, -9, 28, -8, 36, 6, 56, 4, 90, 6, 100, -10, 118, -5),
            tilt=-9 * side * party + at(t, 88, 0, 101, -8),
            smile=at(t, 1, 0.85, 60, 1),
        )
        rot = Matrix.Rotation(radians(spin), 3, "Z")
        for s in (-1, 1):
            # Each foot kicks forward on its own beat.
            u = (kick + (0 if s > 0 else 1)) % 2
            up = sin(pi * cap(u)) ** 1.4 * party
            p = V((x0, y0, 0)) + rot @ V((s * (27 + 11 * sm((t - 95) / 5)) + s * 8 * up, -46 * up, 0))
            lift = 34 * up + 7 * whirl * (0.5 + 0.5 * cos(2 * pi * (t / 7 + 0.5 * (s > 0)))) + 22 * hop
            plant("M", s, hip, p.x, p.y, lift, 12 * whirl - 16 * up + 14 * hop)
        bpy.context.view_layer.update()
        rolls = at(t, 24, 0, 35, 1)
        wide, cheer = sm((t - 84) / 7), at(t, 95, 0, 102, 1)
        for s in (-1, 1):
            a = 2 * pi * (t - 28) / 15 + (0 if s > 0 else pi)
            air = V((s * 93 + 14 * side, -36, 25 - 8 * bob))
            roll = V((s * 9, -76 - 15 * cos(a), -100 + 15 * sin(a)))
            tight = V((s * 30, -46, -96))
            open_ = V((s * 106, -52, -78))
            glad = V((s * (90 + 5 * sin(0.45 * (t - 102))), -32, 34))
            pose_ = air.lerp(roll, rolls).lerp(tight, 1 - party).lerp(open_, wide).lerp(glad, cheer)
            pose_ += V((s * 40, -44, 0)) * 4 * (rolls * (1 - rolls) + 0.4 * cheer * (1 - cheer))
            out = V((-s, 0, 0.15)), V((0, -1, 0))  # an open palm towards the player
            flat = V((0, -0.2, 1)), V((0, 1, 0))
            # "Ta-da": the fingers point outwards and the palm looks up.
            show, face_ = V((s * 0.8, -0.5, 0.3)), V((-s * 0.3, -0.35, 1))
            offer = (face_.cross(show) if s > 0 else show.cross(face_)).normalized(), face_
            thumb, palm = [
                q.lerp(w, rolls).lerp(e, 1 - party).lerp(r, wide).lerp(q, cheer)
                for q, w, e, r in zip(out, flat, (V((0, -0.15, 1)), V((-s, 0.05, 0))), offer)
            ]
            # From the player to her own face the palm turns past the inside.
            palm += V((-s, 0, 0)) * 4 * rolls * (1 - rolls)
            turned = Matrix.Rotation(rig("M", "pozīcija").rotation_euler.z, 3, "Z")
            hold("M", s, spot_on("M", pose_), turned @ thumb, turned @ palm, turned @ V((s * 0.9, 0.35, -0.75 + 0.6 * rolls * party)))
        for cone in cones:
            put(cone, "scale", (1 + 0.09 * pulse, 1 + 0.3 * pulse, 1 + 0.09 * pulse))
        put(box, "scale", (1 + 0.012 * pulse, 1, 1 - 0.022 * pulse))
        animal(
            "K",
            t,
            0,
            198 - 1.8 * pulse,
            60,
            0,
            yaw=17 * sin(pi * beat * 0.5) * party + at(t, 60, 0, 70, 26, 86, 22, 97, 0),
            down=8 * pulse - 3,
            tilt=13 * sin(pi * beat) * party + at(t, 86, 0, 97, -9),
            blink=max(blink(t, 33, 72), at(t, 96, 0, 101, 1)),
            happy=0.85,
            ear=0.25 * sin(pi * beat),
            tail=-12 + 16 * sin(pi * beat),
        )
        jump = max(0, 1 - ((t - 95) / 7) ** 2)
        animal(
            "D",
            t,
            -4,
            30 * jump,
            -96,
            at(t, 1, 0, 28, 0, 52, 360),
            yaw=14 * sin(pi * beat * 0.5) * party,
            down=-6 + 5 * pulse,
            tilt=-10 * sin(pi * beat) * party,
            blink=blink(t, 17, 62),
            ear=4 + 12 * pulse * party + 30 * jump,
            happy=0.95,
            tail=-75 + 24 * sin(0.62 * t),
        )
        scaled("D", 1.12)
        shade("K", 2300, 1, 1, 0)
        shade("D", -4, 88, 11, 1.2 - 0.4 * jump, 0)
        shade("B", 0, 110, 12, 0.8, 0)
        for n, i in notes:
            u = ((t + 9 * i) % 36) / 36
            side = -1 if i % 2 else 1
            place(n, (side * (66 + 46 * u + 9 * sin(5 * u + i)), 20, 205 + 175 * u), 12 * sin(6 * u + i))
            k = sm(u / 0.2) * (1 - sm((u - 0.72) / 0.26)) * (1 - sm((t - 104) / 8))
            put(n, "scale", (max(0.001, k),) * 3)

    mark("Uzvaras deja", 118, dance, (30, "Maple griežas"), (62, "Mija griežas"), (94, "Dūre gaisā"), (102, "Mija palecas"))


def orange(parent):
    g = jointAt(parent, "Mandarīns", 0, 0, 0)
    peel = material("Mandarīna miza", (0.9, 0.2, 0.012))
    oval(g, "Mandarīns", peel, 0, 0, 0, 21, 21, 18.5)
    oval(g, "Kātiņš", grass, 0, 0, 18, 4.5, 4.5, 2.2)
    leaf = oval(g, "Lapa", grass, 9, 0, 20, 10, 5, 1.5, -14)
    leaf.rotation_euler.z = 0.4
    return g


def build_zonglieris():
    ring = root("Žonglieris")
    stool(ring, 232, 20, 214, 60)
    fruit = [orange(ring) for _ in range(3)]
    # Throw n leaves hand (-1) ** n at first + beat * n and is in the air for `air` frames.
    # The other half of the time the fruit lies in a palm, so every throw has a wind-up.
    first, beat, air = 17, 13, 25
    last = 4  # the fifth throw goes to the cat
    # One round of a hand: frame, x, its speed, height, its speed. It lets go moving up,
    # follows through, waits outside, gives way under the fruit and scoops back inwards.
    ROUND = [(0, 33, -1, 26, 14), (3.5, 36, 2.5, 48, 0), (12, 67, 0, 8, -9), (17, 60, -3, -30, 0), (26, 33, -1, 26, 14)]

    def crown(t):
        bpy.context.view_layer.update()
        return gpos("K", "galva", (0, -4, 60))

    def palm(s, t):
        """Where a wrist is, and how far the hand flicks its fingers up."""
        since = (t - first - (0 if s > 0 else beat)) % (2 * beat)
        k = next(k for k in range(4) if since <= ROUND[k + 1][0])
        (t0, *p0), (t1, *p1) = ROUND[k], ROUND[k + 1]
        u, span = (since - t0) / (t1 - t0), t1 - t0
        x, z = [
            (2 * u**3 - 3 * u * u + 1) * p0[c]
            + (u**3 - 2 * u * u + u) * span * p0[c + 1]
            + (3 * u * u - 2 * u**3) * p1[c]
            + (u**3 - u * u) * span * p1[c + 1]
            for c in (0, 2)
        ]
        flick = at(since, 0, 26, 3, 38, 11, 0, 17, -20, 21, -14, 26, 26)
        # After its last catch a hand comes to rest.
        calm = sm((t - (85 if s > 0 else 72)) / 9)
        ready = 1 - calm
        return V((s * (x * ready + 51 * calm), -84, -172 + z * ready - 6 * calm)), radians(flick * ready)

    def hands(t):
        out = {}
        for s in (-1, 1):
            wrist, f = palm(s, t)
            out[s] = spot_on("A", wrist + 14 * V((0, -cos(f), sin(f))) + 27 * V((0, sin(f), cos(f))))
        return out

    def body_(t):
        up = at(t, 56, 0, 66, 1, 84, 0.9, 98, 0)
        watch = 7 * sin(pi * (t - first) / beat) * (1 - sm((t - 58) / 8))
        bounce = 5 * cos(2 * pi * (t - first - 1) / beat) * (1 - sm((t - 66) / 10))
        hip = 262 + bounce - 5 * at(t, 60, 0, 70, 1, 90, 0)
        humanbody(
            "A",
            t,
            -96,
            9,
            0,
            hip - 272,
            forward=3,
            turn=5 * sin(pi * (t - first + 6) / beat) * (1 - sm((t - 62) / 8)) + at(t, 60, 0, 72, 9, 90, 9, 104, 0),
            yaw=watch * 0.6 + at(t, 58, 0, 70, 22, 84, 38, 92, 30, 99, -24, 108, 22, 116, 41),
            down=at(t, 1, -7, 56, -8, 68, -24, 80, -12, 90, 8, 97, 24, 109, 25, 118, 3),
            tilt=at(t, 90, 0, 100, -5, 112, 8),
            smile=at(t, 1, 0.55, 40, 0.8, 72, 0.5, 86, 0.05, 100, -0.2, 112, 0.2, 120, 1),
        )
        for s in (-1, 1):
            plant("A", s, hip, -96 + s * 34, -5 - 7 * s)

    def juggle(t):
        setScene("AKD", 884, 312, ring)
        # Read the ends of every arc from the hands themselves.
        n_now = [k for k in range(-3, last + 1)]
        where = {}
        seen = {}
        want = {t}
        for n in n_now:
            want |= {first + beat * n, first + beat * n + air}
        for u in sorted(want):
            if 1 <= u <= 140 or u == t:
                body_(u)
                seen[u] = hands(u)
        body_(max(-20, t))
        for i in range(3):
            throws = [n for n in n_now if n % 3 == i and first + beat * n <= t]
            n = throws[-1] if throws else i - 3
            t0 = first + beat * n
            s0 = 1 if n % 2 == 0 else -1
            if n == last:
                u = cap((t - t0) / 30)
                a, b = seen[t0][s0], top
                p = a.lerp(b, u) + V((0, 0, 4 * 188 * u * (1 - u)))
                where[i] = p if t - t0 < 30 else None
            elif throws and t - t0 < air and t0 >= 1:
                u = (t - t0) / air
                # The arc bows towards the catching hand, so two fruits pass each other with a gap.
                where[i] = seen[t0][s0].lerp(seen[t0 + air][-s0], u) + V((-s0 * 15 * sin(pi * u), 0, 4 * 205 * u * (1 - u)))
            else:
                where[i] = hands(t)[-s0]
                if not throws:
                    where[i] = hands(t)[s0]
            # At the start two of them wait side by side in one hand.
            if i:
                where[i] = where[i] + V((19 if i == 2 else -19, 0, 0)) * (1 - sm((t - 4) / 8)) if where[i] else None
        for s in (-1, 1):
            wrist, f = palm(s, t)
            hold("A", s, spot_on("A", wrist), V((s, -0.25, 0.1)), V((-s * 0.12, sin(f), cos(f))), V((s * 0.6, 0.5, -1)))
        settle = at(t, 98, 0, 101, 1, 107, -0.4, 113, 0)
        cat(t, settle)
        for i, g in enumerate(fruit):
            p = where[i]
            if p is None:
                p = crown(t)
                place(g, p, -5 * sin(0.4 * t) * (1 - sm((t - 100) / 16)))
            else:
                place(g, p, t * (7 if i % 2 else -6) * (1 - sm((t - 70) / 10)))
        animal(
            "D",
            t,
            -322,
            0,
            -40,
            26,
            yaw=12 + 13 * sin(pi * (t - 8) / beat) * (1 - sm((t - 60) / 8)) + at(t, 58, 0, 74, 18),
            down=at(t, 1, -20, 60, -22, 74, -28, 96, -8, 118, -14),
            tilt=at(t, 1, 0, 88, 0, 104, 13),
            blink=blink(t, 34, 90),
            happy=0.8,
            ear=3 + 3 * sin(0.4 * t),
        )
        scaled("D", 1.15)
        shade("D", -322, 90, 11, 1.2, 0)
        shade("B", 232, 84, 10, 0.9, 0)

    def cat(t, settle=0.0):
        animal(
            "K",
            t,
            232,
            214 - 4 * settle,
            16,
            -20,
            yaw=at(t, 1, -28, 20, -18, 44, -32, 62, -24, 78, -14, 92, 6, 104, 2, 120, 8),
            down=at(t, 1, -8, 62, -10, 78, -24, 92, -13, 99, 7, 108, 0),
            tilt=at(t, 1, 0, 40, -5, 90, 0, 120, 0),
            blink=max(blink(t, 28, 60), at(t, 97, 0, 100, 1, 104, 0), at(t, 112, 0, 117, 1)),
            happy=at(t, 1, 0.3, 90, 0.3, 112, 0.95),
            ear=0.2 * settle,
        )
        shade("K", 2300, 1, 1, 0)

    cat(99)
    top = crown(99)
    mark("Žonglieris", 122, juggle, (72, "Augstu!"), (99, "Uz galvas"), (112, "Kur trešais?"))


def build_burbuli():
    bench = root("Burbuļi")
    table(bench, 452)
    jar = jointAt(bench, "Pudelīte", 8, -118, 0)
    lathe("Pudelīte", jar, [(0.01, 0), (23, 0), (25, 3), (25, 40), (19, 50), (15, 52), (15, 60), (12, 60), (0.01, 50)], [aqua, foam], lambda k: 1 if 2 < k < 3 else 0)
    for z in (12, 32):
        lathe("Josla", jar, [(25.4, z), (25.8, z + 1), (25.8, z + 3), (25.4, z + 4)], [foam], lambda k: 0)
    wand = jointAt(rig("M", "Palma1"), "Kociņš", -8.2, 0, -3.3)
    tube(wand, "Kociņš", berry, [(0, 18, 0), (0, 0, 0), (0, -47, 0)], 2.3)
    loop = [(0, -61 + 14 * cos(i * pi / 10), 14 * sin(i * pi / 10)) for i in range(20)]
    tube(wand, "Gredzens", berry, loop, 2.2, True)

    film_ = bpy.data.materials.new("Ziepju plēve")
    film_.use_nodes = True
    tree = film_.node_tree
    tree.nodes.clear()
    out = tree.nodes.new("ShaderNodeOutputMaterial")
    mix = tree.nodes.new("ShaderNodeMixShader")
    clear = tree.nodes.new("ShaderNodeBsdfTransparent")
    glow = tree.nodes.new("ShaderNodeEmission")
    edge = tree.nodes.new("ShaderNodeLayerWeight")
    edge.inputs["Blend"].default_value = 0.34
    ramp = tree.nodes.new("ShaderNodeValToRGB")
    tones = [(0.0, (0.5, 0.84, 0.96)), (0.4, (0.96, 0.44, 0.7)), (0.62, (0.98, 0.76, 0.32)), (1.0, (0.14, 0.52, 0.84))]
    ramp.color_ramp.elements[0].color = (*tones[0][1], 1)
    ramp.color_ramp.elements[1].color = (*tones[-1][1], 1)
    for pos, tone in tones[1:-1]:
        ramp.color_ramp.elements.new(pos).color = (*tone, 1)
    dens = tree.nodes.new("ShaderNodeMath")
    dens.operation = "MULTIPLY_ADD"
    dens.inputs[1].default_value = 1.35
    dens.inputs[2].default_value = 0.2
    for a, b in (
        (edge.outputs["Facing"], ramp.inputs[0]),
        (edge.outputs["Facing"], dens.inputs[0]),
        (dens.outputs[0], mix.inputs[0]),
        (ramp.outputs[0], glow.inputs[0]),
        (clear.outputs[0], mix.inputs[1]),
        (glow.outputs[0], mix.inputs[2]),
        (mix.outputs[0], out.inputs[0]),
    ):
        tree.links.new(a, b)
    shine = bpy.data.materials.new("Atspīdums")
    shine.use_nodes = True
    shine.node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value = (1, 1, 1, 1)
    shine.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 0.9

    def bubble(name):
        g = jointAt(bench, name, 0, 0, 0)
        for o in (
            oval(g, "Burbulis", film_, 0, 0, 0, 1, 1, 1),
            oval(g, "Atspīdums", shine, -0.42, -0.8, 0.42, 0.13, 0.04, 0.19, -40),
            oval(g, "Atspīdums", shine, 0.4, -0.83, -0.38, 0.06, 0.03, 0.09, -40),
        ):
            o.visible_shadow = False
        return g

    # start, size, rise, drift, pop frame
    plan = [(20, 13, 118, -118, 74), (27, 9, 70, -60, 62), (33, 16, 92, -196, 90), (52, 11, 134, -66, 101), (60, 14, 84, -150, 115), (66, 8, 122, -178, 109)]
    bubbles = [(bubble("Burbulis"), *row) for row in plan]
    big = bubble("Lielais burbulis")
    drops = []
    for i in range(12):
        d = jointAt(bench, "Lāsīte", 0, 0, 0)
        oval(d, "Lāsīte", film_, 0, 0, 0, *(3 * [4.6 if i % 3 else 6.2]))
        oval(d, "Atspīdums", shine, -1, -2.6, 1.2, 1, 0.5, 1)
        drops.append((d, 2 * pi * i / 12))
    pop = 92

    def ringpos():
        bpy.context.view_layer.update()
        return gpos("M", "Palma1", (-8.2, -61, -3.3))

    def mia(t):
        blow = at(t, 12, 0, 19, 1, 36, 1, 42, 0, 47, 0, 53, 1, 72, 1, 80, 0)
        actorhead(
            "M",
            t,
            104,
            186,
            10,
            -36,
            yaw=at(t, 1, -4, 14, -10, 40, -8, 62, -12, 80, -20, 98, -16, 112, -8),
            down=at(t, 1, 9, 14, 4, 24, 0, 42, 7, 54, 2, 74, -2, 86, 10, 100, 6),
            tilt=at(t, 1, 2, 30, -3, 60, 3, 90, -5, 106, 5),
            smile=at(t, 1, 0.6, 13, -0.35, 38, -0.3, 45, 0.45, 53, -0.35, 72, -0.3, 82, 0.4, 94, 0.2, 102, 1),
            turn=4 * blow,
        )
        body = rig("M", "stāja")
        put(body, "rotation_euler", (radians(3 + 3 * blow),) + tuple(body.rotation_euler)[1:])
        bpy.context.view_layer.update()
        lips = gpos("M", "galva", (0, -46, -9))
        ahead = (gpos("M", "galva", (0, -100, -9)) - lips).normalized()
        near = at(t, 1, 0, 11, 1, 78, 1, 92, 0)
        loop_ = lips + ahead * (32 + 15 * (1 - near)) + V((-14, -20, -34)) * (1 - near)
        up = V((-0.42, 0.1, 0.9)).normalized()
        flat = (V((-0.62, 0.78, 0)) - up * V((-0.62, 0.78, 0)).dot(up)).normalized()
        fingers = -flat.cross(up)
        hold("M", 1, loop_ - up * 61 - flat * 8.2 - fingers * 3.3, up, flat, V((0.5, -0.5, -1)))
        # The other hand stays on the table beside the bottle.
        rest_hand("M", -1, t, (1, 54, -54, 0), (16, 48, -58, 0), (44, 52, -56, 0), (60, 48, -60, 0), (72, 50, -58, 0), (76, 50, -58, 9), (80, 49, -58, 0), (104, 52, -56, 0), (118, 54, -54, 0))
        return blow

    def blowing(t):
        setScene("MK", 486, 148, bench)
        nose = None
        animal(
            "K",
            t,
            -122,
            0,
            -8,
            24,
            yaw=at(t, 1, 12, 20, 16, 40, 8, 60, 14, 76, 6, 92, 0, 100, -4, 116, 6),
            down=at(t, 1, 0, 22, -4, 40, -16, 58, -8, 76, -18, 91, -4, 95, 9, 106, 2),
            tilt=at(t, 1, -3, 40, 6, 66, -6, 90, 0, 100, 8, 116, -5),
            blink=max(blink(t, 30), at(t, pop - 1, 0, pop + 2, 1, pop + 9, 1, pop + 14, 0)),
            happy=at(t, 1, 0.2, 88, 0.3, 96, 0, 110, 1),
            ear=at(t, pop - 1, 0, pop + 3, -0.6, pop + 14, 0),
            hz=at(t, pop - 1, 0, pop + 2, -5, pop + 10, 0),
        )
        bpy.context.view_layer.update()
        nose = gpos("K", "galva", (0, -46, 6))
        mia(t)
        source = ringpos()
        ahead = V((-0.86, -0.4, 0))
        for g, start, size, rise, drift, end in bubbles:
            u = cap((t - start) / (end - start))
            grow = sm((t - start) / 11)
            free = max(0, t - start - 9) / (end - start - 9)
            p = source + ahead * (3 + size * grow)
            if free > 0:
                key = anchor.setdefault(start, p.copy())
                p = key + V((drift * (free ** 0.8), -26 * free, rise * free + 5 * sin(0.2 * t + size)))
            else:
                anchor[start] = p.copy()
            wob = 0.05 * sin(0.55 * t + size)
            k = size * max(0.001, grow) if start <= t < end else 0.001
            place(g, p, 0)
            put(g, "scale", (k * (1 + wob), k, k * (1 - wob)))
        # The big one takes its time and settles on the nose.
        start, size = 53, 25
        grow = sm((t - start) / 17)
        p = source + ahead * (3 + size * grow)
        if t <= start + 17:
            anchor["big"] = p.copy()
        else:
            u = sm((t - start - 17) / (pop - start - 19))
            touch = nose + V((9, -size * 0.75, 4))
            p = anchor["big"].lerp(touch, u) + V((0, -18, 58)) * (4 * u * (1 - u)) * 0.55
        wob = 0.06 * sin(0.45 * t)
        k = size * max(0.001, grow) if start <= t < pop else 0.001
        place(big, p, 0)
        put(big, "scale", (k * (1 + wob), k, k * (1 - wob)))
        if t < pop:
            anchor["pop"] = p.copy()
        v = max(0, t - pop) / 13
        for d, a in drops:
            r = size + 36 * (1 - (1 - min(1, v)) ** 2)
            place(d, anchor["pop"] + V((r * cos(a), -8, r * sin(a) - 26 * v * v)), 0)
            put(d, "scale", (max(0.001, (1 - v) if 0 < v < 1 else 0),) * 3)

    anchor = {}
    mark("Burbuļi", 120, blowing, (20, "Pirmie"), (53, "Lielais"), (pop, "Paukš!"))


def build_pukis():
    sky = root("Pūķis")
    kite = jointAt(sky, "Pūķis", 0, 0, 0)
    points = [(0, 100), (-74, 22), (0, -96), (74, 22)]
    for i, m in enumerate((red, yellow, aqua, berry)):
        a, b = points[i], points[(i + 1) % 4]
        o = newmesh("Audums", kite, [(0, 0, 22), (a[0], 0, a[1]), (b[0], 0, b[1])], [(0, 1, 2)], [m])
        o.modifiers.new("Biezums", "SOLIDIFY").thickness = 3
    tube(kite, "Līste", wood, [(0, 3, 103), (0, 4, 0), (0, 3, -99)], 3)
    tube(kite, "Līste", wood, [(-77, 3, 22), (0, 6, 24), (77, 3, 22)], 3)
    for (x0, z0), (x1, z1) in zip(points, points[1:] + points[:1]):
        tube(kite, "Mala", foam, [(x0, 0, z0), (x1, 0, z1)], 1.9)
    tube(kite, "Šūpoles", wood, [(-44, -34, -30), (44, -34, -30)], 6)
    for x in (-40, 40):
        tube(kite, "Striķis", foam, [(x, -34, -30), (x * 0.94, -14, 22)], 1.6)
    links = []
    for i in range(7):
        g = jointAt(sky, "Aste", 0, 0, 0)
        tube(g, "Lente", foam, [(0, 0, 0), (0, 0, 24)], 1.5)
        if i:
            for x in (-1, 1):
                oval(g, "Banti", (yellow, aqua, red)[i % 3], x * 8, 0, 0, 8, 2.6, 5.4, x * 20)
        links.append(g)
    line = jointAt(sky, "Aukla", 0, 0, 0)
    tube(line, "Aukla", foam, [(0, 0, 0), (0, 0, 100)], 1.3)
    spool = jointAt(rig("M", "Palma1"), "Spole", -8.6, 0, -3.3)
    tube(spool, "Rokturis", wood, [(0, 21, 0), (0, -22, 0)], 4.6)
    tube(spool, "Spole", red, [(0, -24, 0), (0, -44, 0)], 11)
    for y in (-23, -46):
        tube(spool, "Mala", wood, [(0, y, 0), (0, y - 3, 0)], 15)
    drift = []
    for i in range(3):
        g = jointAt(sky, "Lapa", 0, 0, 0)
        oval(g, "Lapa", (yellow, grass, berry)[i], 0, 0, 0, 13, 4, 8, 20)
        drift.append(g)

    def air(t):
        """Position and roll of the kite. The gust arrives at 58."""
        gust = at(t, 52, 0, 64, 1, 84, 0.85, 104, 0.12)
        x = -168 + 34 * sin(0.075 * t + 0.4) - 46 * gust
        z = 452 + 17 * sin(0.115 * t) + 58 * gust
        roll = 8 * sin(0.075 * t + 1.9) - 12 * gust * cos(0.32 * t)
        return V((x, 30, z)), roll, gust

    def fly(t):
        setScene("MKD", 902, 318, sky)
        p, roll, gust = air(t)
        place(kite, p, roll)
        # The tail follows the kite with a delay.
        prev = None
        for i, g in enumerate(links):
            q0, r0, g0 = air(t - 3 * i)
            q1, r1, g1 = air(t - 3 * (i + 1))
            a = q0 + Matrix.Rotation(radians(r0), 3, "Y") @ V((0, 0, -98)) + V((9 * sin(0.3 * t - 0.8 * i) * min(1, i), 0, -23 * i))
            j = i + 1
            b = q1 + Matrix.Rotation(radians(r1), 3, "Y") @ V((0, 0, -98)) + V((9 * sin(0.3 * t - 0.8 * j), 0, -23 * j))
            span(g, a, b, 24)
            put(g, "scale", (1, 1, max(0.6, (b - a).length / 24)))
        swing = Matrix.Rotation(radians(roll), 3, "Y")
        seat = p + swing @ V((0, -34, -26))
        animal(
            "K",
            t,
            seat.x,
            seat.z - 2,
            seat.y - 2,
            10,
            yaw=at(t, 1, 24, 24, 6, 44, 28, 60, 4, 82, -14, 100, 22, 116, 14),
            down=at(t, 1, 12, 24, 4, 44, 16, 62, -8, 84, -5, 102, 14),
            tilt=-0.45 * roll + 4 * sin(0.1 * t),
            blink=max(blink(t, 18, 48), at(t, 60, 0, 64, 1, 80, 1, 85, 0)),
            happy=at(t, 1, 0.4, 58, 0.5, 66, 1, 110, 0.9),
            ear=-0.6 * gust + 0.12 * sin(0.8 * t) * gust,
            tail=-12 + 16 * sin(0.2 * t),
            rootroll=roll,
        )
        scaled("K", 0.86)
        shade("K", 2300, 1, 1, 0)
        pull = at(t, 52, 0, 63, 1, 82, 0.8, 100, 0)
        slide = at(t, 56, 0, 84, -46, 104, -46)
        hip = 233 - 17 * pull + 2 * sin(0.2 * t)
        x0 = 236 + slide
        humanbody(
            "M",
            t,
            x0 + 15 * pull,
            -46,
            0,
            hip - 242,
            forward=3 - 11 * pull,
            lean=5 * pull,
            yaw=at(t, 1, 8, 24, 14, 50, 6, 66, 0, 90, 8, 104, 22),
            down=at(t, 1, -13, 40, -10, 62, -4, 84, -9, 104, -5),
            tilt=at(t, 1, 0, 58, 0, 66, -6, 92, 0, 108, 8),
            smile=at(t, 1, 0.8, 52, 0.9, 63, -0.25, 82, 0.1, 98, 1),
        )
        # Toes up and heels dug in while the wind pulls.
        plant("M", 1, hip, x0 - 40 - 14 * pull, -34, 0, -13 * pull)
        plant("M", -1, hip, x0 + 26 + 10 * pull, 16, 0, -4 * pull)
        bpy.context.view_layer.update()
        jerk = 4 * sin(0.9 * t) * pull
        fist = spot_on("M", (14, -88 - 26 * pull, -92 + 42 * pull + jerk))
        aim = (p + swing @ V((0, 0, 14)) - fist).normalized()
        up = V((-0.55, -0.1, 0.8))
        hold("M", 1, fist, up, V((-0.45, 0.85, 0)), V((0.5, -0.5, -1)))
        other = spot_on("M", (0, -85 - 24 * pull, -106 + 40 * pull + jerk))
        hold("M", -1, other, V((-0.4, -0.1, 0.9)), V((-0.1, -1, 0)), V((-0.6, 0.2, -1)))
        bpy.context.view_layer.update()
        reel = gpos("M", "Palma1", (-8.6, -36, -3.3))
        end = p + swing @ V((0, -2, 22))
        span(line, reel, end)
        hop = sum(max(0, 1 - ((t - k) / 6) ** 2) for k in (30, 44, 74, 88))
        animal(
            "D",
            t,
            at(t, 1, -262, 50, -250, 86, -296),
            34 * hop,
            -62,
            14,
            yaw=at(t, 1, 8, 40, 14, 66, 2, 90, -4, 108, 24),
            down=at(t, 1, -24, 60, -28, 96, -27, 110, -14),
            tilt=6 * sin(0.16 * t),
            blink=blink(t, 22, 96),
            ear=3 + 26 * hop + 16 * gust,
            happy=0.95,
            tail=-72 + 22 * sin(0.55 * t),
        )
        scaled("D", 1.14)
        shade("D", at(t, 1, -262, 50, -250, 86, -296), 90, 11, 1.2 - 0.4 * hop, 0)
        shade("M", x0, 150, 14, 1.1, 0)
        for i, g in enumerate(drift):
            u = cap((t - 50 - 9 * i) / 40)
            place(g, (430 - 860 * u, -60 + 30 * i, 230 + 90 * i + 50 * sin(5 * u + i)), 420 * u, 30 * i)
            put(g, "scale", (max(0.001, sm(u / 0.12) * (1 - sm((u - 0.86) / 0.12))),) * 3)

    mark("Pūķis ar pilotu", 118, fly, (30, "Maple lec"), (60, "Brāzma"), (100, "Pilots"))


def build_salto():
    kitchen = root("Salto")
    table(kitchen, 536)
    for i in range(3):
        cake = pancake(kitchen, "Pankūka", woodtop, 92, -120, 9 + i * 9, 45 - i % 2 * 3, 9)
        cake.location.x += (0, 4, -3)[i]
    pancake(kitchen, "Šķīvis", teal, 92, -120, 0, 62, 7)
    cube(kitchen, "Sviests", yellow, 94, -122, 40, 17, 15, 8, 3)
    pan = jointAt(rig("A", "Palma-1"), "Panna", 8.8, 0, -3.3)
    # The forearm points ahead and the pan lies across, so he holds it from above like a bar.
    # `over` is the turn from palm up to that grip.
    over = radians(196)
    pan.rotation_euler = (0, -over, 0)
    tube(pan, "Rokturis", coal, [(0, 22, 0), (0, -26, 0), (0, -44, 0)], 5.2)
    # The dish opens along the local +x axis, on the palm side.
    dish = jointAt(pan, "Panna", 0, -98, 0)
    dish.rotation_euler = (0, pi / 2, 0)
    lathe("Panna", dish, [(0.01, -6), (48, -6), (52, -4), (60, 10), (57, 11), (50, 0), (0.01, 0)], [coal, tyre], lambda k: 1 if k > 3 else 0)
    flying = jointAt(kitchen, "Pankūka", 0, 0, 0)
    golden = material("Zeltaina mala", (0.72, 0.33, 0.075))
    soft = material("Mīkla", (0.94, 0.68, 0.33))
    rings, count = 14, 64
    verts, faces = [], []
    for side in (1, -1):
        for i in range(rings + 1):
            r = 50 * i / rings
            h = side * 4.2 * (1 - (i / rings) ** 5) ** 0.5
            verts += [(r * cos(2 * pi * k / count), r * sin(2 * pi * k / count), h) for k in range(count)]
    for half in (0, 1):
        base = half * (rings + 1) * count
        for i in range(rings):
            for k in range(count):
                a, b = base + i * count + k, base + i * count + (k + 1) % count
                quad = (a, b, b + count, a + count)
                faces.append(quad if half else quad[::-1])
    cake = newmesh("Pankūka", flying, verts, faces, [soft, golden])
    for face in cake.data.polygons:
        mid = sum((V(verts[v]) for v in face.vertices), V()) / 4
        r = mid.xy.length + 1.6 * sin(5 * atan2(mid.y, mid.x)) + 1.2 * sin(9 * atan2(mid.y, mid.x) + 1)
        face.material_index = 1 if r < 40 else 0
    cake.shape_key_add(name="Basis")
    droop = cake.shape_key_add(name="Nokāries")
    wave = cake.shape_key_add(name="Vilnis")
    for i, v in enumerate(verts):
        r, a = hypot(v[0], v[1]), atan2(v[1], v[0])
        # Draped over the round crown of the cap, with a wavy edge.
        k, dome = r / 50, 56
        out = (dome + v[2]) * sin(r / dome) / max(r, 0.01)
        fall = dome * (1 - cos(r / dome)) + 3.4 * k**3 * (1 + cos(5 * a + 0.6))
        droop.data[i].co = (v[0] * out, v[1] * out, v[2] - fall)
        wave.data[i].co = (v[0] * 0.97, v[1], v[2] + 9 * (v[0] / 50) ** 2 - 4)
    first, second = (16, 40), (58, 92)

    def grip(t):
        """The place and tilt of the pan where he holds it."""
        dip = sum(sm(1 - abs(t - k + 6) / 6) for k in (16, 58))
        toss = sum(sm(1 - abs(t - k - 1) / 7) for k in (16, 58))
        catch = sm(1 - abs(t - 42) / 6)
        z = 92 - 15 * dip + 25 * toss - 9 * catch + 3 * sin(0.12 * t)
        z += at(t, 92, 0, 104, -14)
        reach = at(t, 60, 0, 80, 1, 92, 1, 104, 0)
        middle = V((-112 + 6 * reach, -122, z - 14))
        away = V((0.98, -0.2, 0.05 + 0.13 * toss - 0.05 * dip)).normalized()
        return middle, away

    def dishpos(t):
        middle, away = grip(t)
        up = V((0, 0, 1))
        up = (up - away * up.dot(away)).normalized()
        return middle + away * 98 + up * 5, up

    def crown():
        bpy.context.view_layer.update()
        return gpos("A", "galva", (0, 4, 86))

    ELBOWS["A", -1] = (-1, 0.2, -0.1)

    def cook(t):
        actorhead(
            "A",
            t,
            -112,
            212,
            6,
            20,
            yaw=at(t, 1, 14, 16, 16, 30, 12, 42, 16, 58, 15, 72, 8, 84, -4, 92, 0, 104, -4, 114, 12),
            down=at(t, 1, 16, 14, 17, 24, -10, 32, -8, 42, 17, 57, 16, 68, -22, 80, -25, 90, -12, 94, 9, 102, 2),
            tilt=at(t, 1, 3, 40, -3, 76, 4, 92, 0, 100, -4, 114, 6),
            smile=at(t, 1, 0.6, 24, 0.4, 44, 1, 62, 0.8, 80, 0.2, 91, -0.1, 97, -0.35, 106, 0.1, 116, 0.95),
            rise=at(t, 90, 0, 94, -6, 101, 0),
        )
        bpy.context.view_layer.update()
        middle, away = grip(t)
        up = dishpos(t)[1]
        palm = up * cos(over) + away.cross(up) * -sin(over)
        grab("A", -1, middle, away, palm, V((-1, 0.2, -0.1)))
        # The other hand leans on the table, and lifts in surprise when the pancake flies too far.
        rest_hand("A", 1, t, (1, -48, -58, 0), (10, -44, -62, 0), (36, -48, -58, 0), (46, -44, -62, 0), (66, -46, -60, 0), (78, -50, -64, 24), (88, -48, -62, 20), (97, -48, -60, 0), (114, -46, -60, 0))

    def flip(t):
        setScene("AK", 566, 186, kitchen)
        cook(t)
        rest, up = dishpos(t)
        tilt = 0.0
        flop, ripple = 0.0, 0.0
        if first[0] <= t < first[1]:
            u = (t - first[0]) / (first[1] - first[0])
            a, b = dishpos(first[0])[0], dishpos(first[1])[0]
            # A little outwards, clear of his nose.
            p = a.lerp(b, u) + V((10 * sin(pi * u), 0, 4 * 78 * u * (1 - u)))
            tilt = 180 * sm(u)
            ripple = sin(pi * u)
        elif t >= second[0]:
            u = cap((t - second[0]) / (second[1] - second[0]))
            a = dishpos(second[0])[0]
            p = a.lerp(landing, u) + V((46 * sin(pi * u), 0, 4 * 122 * u * (1 - u)))
            tilt = 180 + 540 * u
            ripple = sin(pi * u)
            if t >= second[1]:
                p = crown()
                tilt = degrees(rig("A", "galva").rotation_euler.y) + 720
                flop = at(t, second[1], 0.25, second[1] + 4, 1.12, second[1] + 9, 0.93, second[1] + 14, 1)
                ripple = 0
        else:
            p = rest
            tilt = 180 * (t >= first[1])
            ripple = 0.6 * sm(1 - abs(t - first[1] - 2) / 5)
        # Show the round face to the viewer in the air.
        place(flying, p, tilt, 0, 34 * ripple if t < second[1] else degrees(rig("A", "galva").rotation_euler.x))
        for key, value in ((droop, flop), (wave, ripple)):
            key.value = value
            if bake:
                key.keyframe_insert("value", frame=F)
        animal(
            "K",
            t,
            204,
            0,
            -40,
            -22,
            yaw=at(t, 1, -24, 18, -28, 42, -26, 60, -24, 76, -30, 92, -34, 104, -8, 116, 14),
            down=at(t, 1, -4, 16, -2, 28, -24, 42, -3, 58, -5, 74, -34, 86, -30, 95, -20, 106, 0),
            tilt=at(t, 1, 0, 92, 0, 102, -10, 116, -4),
            blink=max(blink(t, 48), at(t, 91, 0, 94, 1, 98, 0), at(t, 108, 0, 113, 1)),
            happy=at(t, 1, 0.3, 92, 0.2, 108, 1),
            ear=at(t, 90, 0, 94, -0.5, 104, 0),
        )
        shade("K", 204, 76, 9, 1.1, 1)

    cook(second[1])
    landing = crown()
    mark("Pankūkas salto", 120, flip, (16, "Pirmais salto"), (58, "Augstāk"), (92, "Uz cepures"))


def build_lietus():
    street = root("Lietus")
    brolly = jointAt(street, "Lietussargs", 0, 0, 0)
    n, rings = 8, 9
    R, H = 228, 74
    dark = plain("Lietussarga josla", (0.66, 0.055, 0.03))
    verts, faces, kinds = [(0, 0, H)], [], []
    fine = 12
    for i in range(1, rings + 1):
        u = i / rings
        for k in range(n * fine):
            a = 2 * pi * k / (n * fine)
            v = (k % fine) / fine
            hang = 4 * v * (1 - v)
            r = R * sin(u * pi / 2 * 0.94) / sin(pi / 2 * 0.94) * (1 - 0.055 * hang * u)
            z = H * cos(u * pi / 2 * 0.94) ** 0.86 + 9 * hang * u**3 - 2
            verts.append((r * cos(a), r * sin(a) * 0.72, z))
    total = n * fine
    for k in range(total):
        faces.append((0, 1 + k, 1 + (k + 1) % total))
        kinds.append(k // fine % 2)
    for i in range(rings - 1):
        for k in range(total):
            a, b = 1 + i * total + k, 1 + i * total + (k + 1) % total
            faces.append((a, a + total, b + total, b))
            kinds.append(k // fine % 2)
    canopy = newmesh("Jumts", brolly, verts, faces, [red, foam])
    for face, kind in zip(canopy.data.polygons, kinds):
        face.material_index = kind
    canopy.modifiers.new("Biezums", "SOLIDIFY").thickness = 2.4
    for k in range(n):
        a = 2 * pi * k / n
        rib = [(R * 0.985 * sin(u * pi / 2 * 0.94) * cos(a), R * 0.985 * 0.72 * sin(u * pi / 2 * 0.94) * sin(a), H * cos(u * pi / 2 * 0.94) ** 0.86 - 4.5) for u in (0.05, 0.3, 0.55, 0.8, 1)]
        tube(brolly, "Stieple", coal, rib, 1.7)
        oval(brolly, "Gals", brass, R * cos(a), R * 0.72 * sin(a), 3, 4, 4, 4)
    tube(brolly, "Kāts", wood, [(0, 0, H + 12), (0, 0, 0), (0, 0, -184)], 4.2)
    tube(brolly, "Rokturis", wood, [(0, 0, -180), (0, 0, -222), (12, 0, -240), (27, 0, -226)], 6.4)
    water = plain("Lāse", (0.42, 0.67, 0.86), 0.2)
    water.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.72
    rain, dice = [], random.Random(5)
    for i in range(46):
        g = jointAt(street, "Lāse", 0, 0, 0)
        lathe("Lāse", g, [(0.01, -13), (1.9, -10), (2.5, -5), (1.7, 5), (0.01, 17)], [water], lambda k: 0).visible_shadow = False
        rain.append((g, (i + dice.random()) / 46 * 900 - 450, dice.random(), -70 + 45 * (i % 5)))
    splashes = []
    for i in range(10):
        g = jointAt(street, "Šļaksts", 0, 0, 0)
        for x in (-1, 0, 1):
            oval(g, "Lāsīte", water, 7 * x, 0, 7 - 3 * abs(x), 2, 2, 2.6)
        splashes.append((g, i))

    def shelter(t):
        """The middle of the canopy. It leans towards Maple while she runs in."""
        return V((at(t, 1, 34, 38, 34, 52, 24, 74, 32), -26, 590 + 2.5 * sin(0.1 * t))), at(t, 1, 1, 38, 1, 52, -8, 74, -2, 118, -1)

    def evening(t):
        setScene("AMKD", 948, 336, street)
        share = at(t, 42, 0, 62, 1)
        over, roll = shelter(t)
        place(brolly, over, roll)
        ease_ = 1 - sm((t - 92) / 14)  # the rain thins out
        for c, sign, x in (("A", 1, -50), ("M", -1, 112)):
            tall = c == "A"
            stand_ = 272 if tall else 242
            hip = stand_ - 6 + 1.6 * sin(0.09 * t + sign)
            humanbody(
                c,
                t,
                x,
                30 if tall else -13,
                0,
                hip - stand_,
                forward=3,
                lean=at(t, 44, 0, 64, 2.5 if tall else 3),
                yaw=(
                    at(t, 1, 24, 18, 14, 34, -34, 60, -38, 80, -10, 96, 12, 118, 8) - 14
                    if tall
                    else at(t, 1, -26, 24, -14, 46, -22, 66, -34, 88, -8, 102, 10, 118, -10)
                ),
                down=(
                    at(t, 1, 2, 20, 6, 36, 27, 62, 25, 82, -6, 96, -17, 110, -8)
                    if tall
                    else at(t, 1, -6, 24, 3, 46, 5, 66, 22, 88, -10, 104, -14, 118, -2)
                ),
                tilt=at(t, 1, 2, 40, -5, 66, -7, 90, 3, 118, 5) * sign,
                smile=at(t, 1, 0.35, 34, 0.1 if tall else 0.3, 62, 0.8, 100, 0.95),
            )
            for s in (-1, 1):
                plant(c, s, hip, x + s * (31 if tall else 26), -6 * s * sign)
            bpy.context.view_layer.update()
            if tall:
                axis = Matrix.Rotation(radians(roll), 3, "Y") @ V((0, 0, 1))
                grip = over - axis * 219
                up = axis
                flat = V((0.5, 0.85, 0))
                flat = (flat - up * flat.dot(up)).normalized()
                # The outer hand carries it in front of the chest, clear of Mija's face.
                hold("A", -1, grip - flat * 8.6 - flat.cross(up) * 3.3, up, flat, V((-0.5, -0.2, -1)))
                # His free hand calls Maple in with two short waves from the elbow.
                call = at(t, 24, 0, 31, 1, 36, 0.45, 41, 1, 47, 0.5, 52, 0.75, 66, 0)
                arm("A", 1, 5 + 4 * call, reach=4 + 3 * sin(0.09 * t) + 14 * call, elbow=-12 - 62 * call)
            else:
                # Mija checks the rain with an open palm after it stops.
                out = at(t, 84, 0, 98, 1)
                # Her free hand goes to her heart when Maple arrives, and swings before and after.
                arm("M", -1, 5, reach=3 - 5 * sin(0.11 * t), elbow=-15)
                heart = spot_on("M", (-4, -46, -94 + 2 * sin(0.3 * t))), V((0.15, 0.1, 1)), V((0.25, 1, 0))
                gesture("M", -1, t, [(49, None), (61, *heart), (78, *heart), (91, None)], (-0.6, 0.3, -1), 14)
                low = spot_on("M", (62, -10, -205))
                high = spot_on("M", (96, -62, -104))
                p = low.lerp(high, out) + V((0, -26, 0)) * 4 * out * (1 - out)
                thumb = V((0, -1, 0.1)).lerp(V((0.5, 0.8, 0.1)), out)
                palm = V((-1, 0, 0)).lerp(V((0.1, 0, 1)), out)
                hold("M", 1, p, thumb, palm, V((0.5, 0.5, -1)))
        wet = at(t, 1, 1, 44, 1, 62, 0)
        # Two quick hops bring her in out of the rain.
        run = sm((t - 45) / 9) * 0.5 + sm((t - 55) / 9) * 0.5
        dog = -262 + 176 * run
        hop = max(0, 1 - ((t - 49.5) / 4.6) ** 2) + max(0, 1 - ((t - 59.5) / 4.6) ** 2)
        animal(
            "D",
            t,
            dog,
            40 * hop,
            -52 - 58 * run,
            at(t, 1, 12, 42, 12, 47, 48, 64, 40, 74, 4),
            yaw=at(t, 1, 6, 20, 20, 44, 16, 64, 24, 88, 6, 104, -6) + 10 * wet * sin(0.9 * t) * sm((t - 16) / 3) * (1 - sm((t - 28) / 4)),
            down=at(t, 1, 13, 16, 15, 34, -12, 60, -18, 90, -22, 112, -8),
            tilt=at(t, 1, -5, 30, 8, 60, 4, 90, -5, 118, 5),
            blink=max(at(t, 1, 0.5, 14, 0.8, 30, 0.4, 36, 0), blink(t, 56, 82)),
            ear=at(t, 1, -5, 40, -5, 66, 4) + 24 * hop,
            happy=at(t, 1, -0.0, 44, 0.1, 66, 0.95),
            tail=-80 + (5 + 18 * share) * sin((0.2 + 0.3 * share) * t),
        )
        scaled("D", 1.12)
        shade("D", dog, 88, 11, 1.2, 0)
        animal(
            "K",
            t,
            74,
            0,
            -92,
            -10,
            yaw=at(t, 1, 10, 28, -26, 60, -30, 84, 8, 102, -4),
            down=at(t, 1, -4, 28, 2, 60, 2, 88, -16, 108, -4),
            tilt=at(t, 1, 3, 60, -6, 100, 6),
            blink=max(blink(t, 24, 70), at(t, 104, 0, 110, 1)),
            happy=at(t, 1, 0.2, 70, 0.5, 104, 1),
        )
        scaled("K", 1.05)
        shade("K", 74, 80, 10, 1.1, 0)
        shade("B", 26, 210, 17, 0.45, 0)
        spin = Matrix.Rotation(radians(-roll), 3, "Y")
        for i, (g, x, phase, y) in enumerate(rain):
            cycle = 26
            u = (t / cycle + phase) % 1
            z = 700 - 716 * u
            born = t - u * cycle  # a drop keeps its state for one fall
            thin = born > 84 + 12 * ((i * 0.27) % 1)
            q = spin @ (V((x, y, z)) - over)
            inside = (q.x / R) ** 2 + (q.y / (0.72 * R)) ** 2
            roof = H * max(0, 1 - inside) ** 0.43 if inside < 1 else -1e9
            hidden = thin or q.z < roof + 12 or (abs(x - dog) < 56 and z < 160)
            place(g, (x, y, z), 0)
            put(g, "scale", ((0.001 if hidden else 1),) * 3)
        for g, i in splashes:
            u = (t / 13 + i * 0.37) % 1
            x = ((i * 0.618034 + int(t / 13 + i * 0.37) * 0.23) % 1) * 860 - 430
            on = abs(x - over.x) > R and ease_ > 0.3
            place(g, (x, -60 + 12 * (i % 6), 1), 0)
            k = (sin(pi * u) if on else 0) * ease_
            put(g, "scale", (max(0.001, 0.6 + u) if k > 0.05 else 0.001, 1, max(0.001, k)))

    mark("Zem viena jumta", 118, evening, (16, "Maple nopurinās"), (47, "Vieta visiem"), (98, "Pāries"))


def dumbbell(c, s, color):
    """A dumbbell that lives in the fist. Local -y is the thumb side of the hand."""
    g = jointAt(rig(c, "Palma" + str(s)), "Hantele", -s * 8.7, 0, -3.3)
    tube(g, "Rokturis", coal, [(0, -20, 0), (0, 20, 0)], 3.4)
    for k in (-1, 1):
        disc = lathe("Svars", g, [(0.1, -10), (16, -10), (20, -7), (21.5, 0), (20, 7), (16, 10), (0.1, 10)], [color, foam], lambda i: 1 if i in (0, 5) else 0)
        disc.location, disc.rotation_euler = (0, 26 * k, 0), (pi / 2, 0, 0)
        cap_ = lathe("Gals", g, [(0.1, -2), (6, -2), (7, 0), (6, 2), (0.1, 2)], [coal], lambda i: 0)
        cap_.location, cap_.rotation_euler = (0, 37 * k, 0), (pi / 2, 0, 0)
    return g


def build_treneris():
    gym = root("Treniņš")
    mat = material("Paklājiņš", (0.05, 0.3, 0.29))
    pancake(gym, "Paklājiņš", mat, -84, -6, 2, 160, 7)
    seat = 236
    stool(gym, 168, -6, seat, 62, berry)
    for s in (-1, 1):
        dumbbell("A", s, red)
    x0, heading = -88, 38
    hip = 262

    # How far each forearm is raised: brisk, slower, and at last a trembling half.
    lifts = {
        -1: (1, 0.1, 5, 0, 14, 1, 17, 1, 26, 0.02, 41, 0, 53, 0.9, 58, 1, 61, 1, 72, 0.04, 114, 0),
        1: (1, 0.55, 6, 0.06, 19, 0, 29, 1, 32, 1, 43, 0.02, 60, 0, 72, 0.56, 80, 0.62, 86, 0.6, 97, 0.03, 114, 0),
    }

    def lift(s, t):
        shiver = 0.02 * sin(2.1 * t) * (sm((t - 47) / 5) * (1 - sm((t - 59) / 3)) if s < 0 else sm((t - 66) / 5) * (1 - sm((t - 86) / 4)))
        return at(t, *lifts[s]) + shiver

    def train(t):
        setScene("AK", 836, 300, gym)
        right, left = lift(-1, t), lift(1, t)
        effort = at(t, 1, 0.15, 14, 0.2, 40, 0.3, 54, 0.9, 62, 0.5, 74, 1, 84, 0.7, 98, 0)
        notice = at(t, 73, 0, 81, 1)  # his look goes to the coach
        # The knees give a little under every lift, and more the heavier it gets.
        dip = sum(h * sin(pi * cap((t - a) / n)) for a, n, h in ((2, 14, 5), (17, 14, 6), (38, 16, 9), (57, 17, 11), (90, 14, 5)))
        humanbody(
            "A",
            t,
            x0 + 8 * (left - right),
            heading,
            0,
            hip - dip - 272,
            forward=2 - 7 * max(right, left) * (0.3 + effort) + 4 * at(t, 60, 0, 67, 1, 76, 0.2, 90, 0.8, 100, 0),
            lean=(2.5 + 3 * effort) * (right - left),
            turn=4 * (right - left),
            yaw=at(t, 1, 14, 12, 4, 22, 16, 34, 10, 46, -6, 58, 2, 68, -8, 74, -4, 81, 22, 114, 20),
            down=at(t, 1, 4, 10, 10, 20, 2, 30, 9, 40, 4, 50, 15, 60, 6, 70, 17, 75, 14, 82, -2, 96, 3, 106, 7, 114, 5),
            tilt=at(t, 1, -3, 16, 3, 30, -4, 44, 2, 58, 6, 70, -6, 82, 2, 94, -7, 114, -4),
            smile=at(t, 1, 0.7, 20, 0.75, 40, 0.45, 54, -0.15, 63, 0.15, 73, -0.35, 82, 0.05, 92, 0.75, 114, 0.9),
            blink=max(blink(t, 24, 64, 87, 106), 0.6 * at(t, 48, 0, 52, 1, 58, 1, 62, 0), 0.6 * at(t, 67, 0, 71, 1, 75, 1, 78, 0)),
        )
        plant("A", -1, hip - dip, x0 - 40, -30)
        plant("A", 1, hip - dip, x0 + 32, 20)
        bpy.context.view_layer.update()
        way = Matrix.Rotation(radians(heading), 3, "Z")
        for s in (-1, 1):
            # A curl: the elbow stays at the side, the forearm swings up in front of it.
            k = lift(s, t)
            a, b = radians(9 - 24 * sm(k)), radians(14 + 128 * k)
            shoulder = gpos("A", "Sleeve" + str(s))
            upper = V((0.24 * s, sin(a), -cos(a))).normalized()
            fore = V((0.11 * s, -sin(b), -cos(b))).normalized()
            thumb = V((0, -cos(b), sin(b)))
            wrist = shoulder + way @ (upper * 81 + fore * 77)
            hold("A", s, wrist, way @ thumb, way @ V((-s, 0, 0)), way @ V((0.35 * s, 1, -0.3)))
        # The coach counts with his head, then nods off.
        count_ = 5 * (max(right, left) - 0.5) * at(t, 1, 1, 34, 1, 50, 0)
        doze = at(t, 38, 0, 48, 0.55, 51, 0.3, 61, 0.9, 64, 0.7, 72, 1)
        breath = sin(0.2 * t) * doze
        animal(
            "K",
            t,
            168,
            seat,
            -10,
            -34,
            yaw=at(t, 1, -14, 16, -8, 34, -14, 48, -4, 72, 2, 114, 2),
            down=6 - count_ + 27 * doze + 2.2 * breath,
            tilt=at(t, 1, 3, 14, -4, 29, 4, 44, -2, 58, 9, 72, 14, 114, 13),
            blink=max(blink(t, 9, 27), at(t, 38, 0, 46, 0.75, 51, 0.35, 59, 1, 114, 1)),
            happy=at(t, 1, 0.5, 34, 0.35, 60, 0.25, 90, 0.5),
            ear=-0.4 * doze + 0.1 * sin(0.25 * t),
            hz=-9 * doze,
            tail=20 + 12 * sin(0.16 * t) * (1 - 0.7 * doze),
        )
        scaled("K", 1.3)
        shade("A", x0, 190, 15, 1.06, 2)
        shade("K", 168, 84, 8, 1, 2)

    turned = Matrix.Rotation(radians(heading), 3, "Z")
    ELBOWS["A", -1] = turned @ V((-0.5, 1, -0.3))
    ELBOWS["A", 1] = turned @ V((0.5, 1, -0.3))
    mark("Treneris", 114, train, (14, "Viens"), (29, "Divi"), (58, "Trīs"), (78, "Treneris guļ"))


def build_aukla():
    playground = root("Lecamaukla")
    handles = []
    for sgn in [-1, 1]:
        hand = jointAt(playground, "Rokturis", 0, 0, 0)
        oval(hand, "Gumijas rok­turis", teal, 0, 0, 0, 9, 10, 24)
        oval(hand, "Gals", aqua, 0, 0, -18, 11, 11, 10)
        handles.append(hand)
    rope = jointAt(playground, "Lecamaukla", 0, 0, 0)

    def ropearc():
        return [
            (-i * 125 * (1 + 0.19 * (1 - i**2)), 0, -315 * (1 - i**2) ** 0.53)
            for i in [k / 18 for k in range(-18, 19)]
        ]

    tube(rope, "Aukla", red, ropearc(), 4.1)
    line = rope.children[0]
    bpy.context.view_layer.update()
    cord = bpy.data.objects.new("Aukla", bpy.data.meshes.new_from_object(line.evaluated_get(bpy.context.evaluated_depsgraph_get())))
    bpy.data.objects.remove(line)
    layer.objects.link(cord)
    cord.parent = rope
    cord.shape_key_add(name="Basis")
    floor = 257
    for name in ("Atpaliek", "Nokarājas"):
        shape = cord.shape_key_add(name=name, from_mix=False)
        for point in shape.data:
            deep = max(0, -point.co.z)
            if name == "Atpaliek":  # the middle trails the handles
                a = -0.5 * (deep / 315) ** 1.6
                point.co.y, point.co.z = point.co.y * cos(a) - point.co.z * sin(a), point.co.y * sin(a) + point.co.z * cos(a)
            elif deep > floor - 30:  # at rest it lies down on the floor behind her heels
                a = min(pi / 2, (deep - floor + 30) / 48)
                ring = 30 - point.co.y
                point.co.y = 30 - ring * cos(a) + max(0, deep - floor + 30 - 24 * pi)
                point.co.z = 30 - floor - ring * sin(a)

    def skip(t):
        setScene("MD", 934, 299, playground)
        # Revolve about the wrists, centred below both feet at the apex of each jump.
        freq = (t - 20) / 25
        # The last jump: the rope swings through, slows down behind her heels and hangs there.
        beat = freq
        if t > 95:
            freq = 3 + at(t, 95, 0, 98, 0.17, 102, 0.25, 104, 0.2, 108, 0.03)
        a = 2 * pi * freq - 0.71 * sin(2 * pi * freq) + 0.045 * (1 - cos(2 * pi * freq))
        u = abs((beat + 0.5) % 1 - 0.5)
        jump = max(0, 1 - (u / 0.284) ** 2)
        dip = at(u, 0, 0, 0.24, 0, 0.35, 1, 0.5, 0.5) * at(t, 103, 1, 108, 0.25)
        zz = 64 * jump - 32 * dip
        humanbody(
            "M",
            t,
            -138,
            63,
            0,
            zz,
            forward=3 * dip,
            down=at(t, 1, 7, 30, 3, 57, 9, 72, 5, 96, 12, 105, 6),
            yaw=at(t, 1, -36, 53, -27, 67, -14, 76, 0, 93, 3, 105, -25),
            tilt=-3 * cos(a),
            smile=0.76 + 0.21 * cos(a),
        )
        bpy.context.view_layer.update()
        ends = []
        for s, hand in zip([-1, 1], handles):
            # Stationary feet during ground contact
            foot("M", s, 242 + min(0, zz), 0, 0)
            arm("M", s, 14, fold=17, reach=19 * sin(a), elbow=-24 + 17 * cos(a))
            bpy.context.view_layer.update()
            p = gpos("M", "Palma" + str(s), (0, 0, -13))
            place(hand, p, 18 * s, 63, -14 + sin(a) * 28)
            # The cord starts in the middle of the knob.
            ends.append(hand.matrix_basis @ V((0, 0, -22)))
        delta = ends[1] - ends[0]
        mid = (ends[0] + ends[1]) / 2
        place(
            rope,
            mid,
            -degrees(atan2(delta.z, hypot(delta.x, delta.y))),
            degrees(atan2(delta.y, delta.x)),
            degrees(a),
        )
        put(rope, "scale", (delta.length / 250, 1, (335 - 74 * max(0, cos(a)) ** 4) / 315))
        still = sm((t - 98) / 6)
        put(cord.data.shape_keys.key_blocks["Atpaliek"], "value", (1 - still) * (1 - 0.71 * cos(a)) / 1.71)
        put(cord.data.shape_keys.key_blocks["Nokarājas"], "value", still)
        shade("M", -138, 105 + 28 * jump, 14, 1.3 - 0.63 * jump, 0)
        petjump = max(0, 1 - (abs(((t - 24) / 25 + 0.5) % 1 - 0.5) / 0.275) ** 2)
        animal(
            "D",
            t,
            322,
            24,
            12,
            -26,
            yaw=-17 + 12 * sm((t - 77) / 14),
            down=-16 - 7 * petjump,
            tilt=7 * sin(t * 0.17),
            blink=blink(t, 20, 47, 70, 94),
            ear=2 + petjump * (27 + 41 * sm((t - 32) / 42)),
            rise=petjump * 4,
            other=2 * sin(0.25 * t),
            happy=at(t, 1, 0.02, 20, 0.17, 36, 0.52, 70, 0.97, 86, 0.88, 111, 1),
            tail=-60 + 15 * sin(0.4 * t),
        )
        scaled("D", 1.21)
        shade("D", 322, 85, 11, 1.08, 0)

    mark("Arī ar ausīm", 108, skip, (20, "Pirmais lēciens"), (49, "Maple atkārto"), (95, "Kopā"))


def build_taksometrs():
    cart = root("Taksometrs")
    carrier = jointAt(cart, "Ratiņi", 0, 0, 0)
    cube(carrier, "Kaste", red, 0, 0, 76, 293, 119, 70, 18)
    cube(carrier, "Apmale", berry, 0, 0, 105, 300, 123, 15, 7)
    cube(carrier, "Atzveltne", red, 0, 61, 126, 287, 8, 90, 4)
    for x in [-90, 90]:
        cube(carrier, "Ass", tyre, x, 0, 41, 20, 127, 14, 5)
        cube(carrier, "Līste", brass, x, -61, 81, 18, 3, 44, 1.4)
    wheels = [wheel(carrier, x, -67, 32, 32) for x in [-94, 94]]
    stamp(carrier, 0, -61, 66, 2.4, milk)
    handle = jointAt(cart, "Rokturis", 0, 0, 0)
    cube(handle, "Rokturis", teal, 0, 0, -0.5, 10, 10, 1, 0.28)
    knob = oval(cart, "Koka bumba", red, 0, 0, 0, 14, 15, 12)
    for side in [-1, 1]:
        cube(carrier, "Rumba", teal, side * 97, 27, 42, 19, 41, 17, 5)

    def walk(t):
        setScene("MKD", 819, 240, cart)
        phase = (t + 3) / 33
        x = 44 + t * 1.95
        stride = 249
        hip = 230 - 5 * cos(4 * pi * phase - 0.2)
        humanbody(
            "M",
            t,
            x,
            85,
            0,
            hip - 242,
            forward=6,
            turn=at(t, 1, 1, 43, 0, 66, -18, 88, -18, 106, 0),
            down=at(t, 1, 1, 39, 7, 48, 3, 68, 19, 79, 22, 89, 18, 105, 1, 114, 4),
            tilt=-3 - 2 * sin(0.19 * t),
            yaw=at(t, 1, -7, 42, -5, 65, -94, 73, -89, 89, -92, 104, -4, 115, -8),
            smile=0.85,
        )
        for s in [-1, 1]:
            u = (phase + (0 if s == 1 else 0.5)) % 1
            if u < 0.56:
                v = (0.28 - u) * stride
                h = 0
                f = 0
            else:
                v = at(u, 0.56, -69.72, 0.62, -78, 0.76, -5, 0.93, 76, 1, 69.72)
                h = at(u, 0.56, 0, 0.64, 19, 0.76, 24, 0.9, 14, 1, 0)
                f = at(u, 0.56, 0, 0.66, 28, 0.76, 12, 0.9, -8, 1, 0)
            foot("M", s, hip, v, h, f)
            arm(
                "M",
                s,
                2,
                reach=(12 + 23 * cos((u - 0.04) * 2 * pi) if s == -1 else 36 + 2 * sin(2 * pi * u)),
                elbow=-20 if s == -1 else -6,
            )
        bpy.context.view_layer.update()
        hand = gpos("M", "Palma1", (0, 0, -17))
        boxx = x - 265
        put(carrier, "location", (boxx, 32, 0))
        for w in wheels:
            turn(w, 0, degrees((phase * stride) / 32))
        base = V((boxx + 127, -11, 80))
        rv = hand - base
        put(handle, "location", base)
        put(handle, "rotation_euler", rv.to_track_quat("-Z", "Y").to_euler())
        put(handle, "scale", (1, 1, rv.length))
        put(knob, "location", hand)
        animal(
            "D",
            t,
            boxx + 65,
            77,
            32,
            30,
            yaw=at(t, 1, 5, 21, 19, 43, 5, 56, -61, 71, -54, 92, 17, 112, 8),
            tilt=9 * sin(0.12 * t),
            down=-16 + 6 * sin(phase * 4 * pi - 0.6),
            happy=at(t, 1, 0.73, 48, 0.85, 57, 0.16, 69, 0.04, 86, 0.93),
            ear=6 + 6 * cos(4 * pi * phase),
            blink=blink(t, 28, 54, 94),
            tail=0,
        )
        animal(
            "K",
            t,
            boxx - 67,
            77,
            36,
            23,
            yaw=at(t, 1, 22, 17, 7, 28, -19, 42, -18, 62, 18, 75, 15, 93, 0, 112, 6),
            tilt=6 * cos(0.11 * t),
            down=at(t, 1, -6, 26, 10, 42, 18, 60, -2, 77, -14, 98, 11, 114, 14),
            blink=max(blink(t, 14, 63, 79), at(t, 19, 0, 31, 1, 47, 1, 56, 0, 90, 0, 99, 1)),
            tail=-19,
        )
        shade("D", boxx, 205, 20, 1.38, 1)
        shade("K", x, 122, 10, 1.46, 0)
        shade("M", x, 90, 8, 0.67, 0)

    mark("Taksometrs", 116, walk, (24, "Pasažieris aizmieg"), (67, "Atskatās"), (98, "Vēl vienu apli"))


def build_kauss():
    win = root("Kauss")
    oak = material("Sarkankoks", (0.226, 0.055, 0.022))
    gold = plain("Zelts", (0.94, 0.48, 0.044), 0.283)
    gold.node_tree.nodes.get("Principled BSDF").inputs["Metallic"].default_value = 0.53
    stand = jointAt(win, "Balva", -68, -144, 0)
    cube(stand, "Pamatne", oak, 0, 0, 11, 101, 103, 22, 6)
    cube(stand, "Plāksne", brass, 0, -52, 11, 53, 3, 14, 1.3)
    for j in [-1, 1]:
        oval(stand, "Kniede", milk, j * 20, -54, 11, 1.6, 0.5, 1.6)
        tube(
            stand,
            "Rokturis",
            gold,
            [(j * 48, 0, 120), (j * 68, 0, 130), (j * 79, 0, 119), (j * 72, 0, 98), (j * 34, 0, 74)],
            5,
        )
    lathe(
        "Kauss",
        stand,
        [
            (0, 22),
            (39, 22),
            (41, 26),
            (39, 29),
            (25, 33),
            (12, 42),
            (11, 50),
            (20, 57),
            (34, 65),
            (48, 81),
            (54, 109),
            (55, 135),
            (57, 138),
            (57, 143),
            (55, 145),
            (50, 145),
            (48, 115),
            (43, 91),
            (0.01, 63),
        ],
        [gold, brass],
        lambda i: int(i in [2, 3, 7, 11, 12]),
    )
    stamp(stand, 0, -55, 90, 2.1, milk)

    def award(t):
        setScene("KD", 372, 121, win)
        # The cup is hollow. The cat peeks over the far rim.
        k = at(  # never below the floor: the paws would show under the stand
            t, 1, 102, 13, 102, 22, 113, 27, 107, 34, 112, 39, 102, 46, 103,
            54,
            184,
            59,
            190,
            66,
            182,
            77,
            187,
            94,
            179,
            105,
            182,
        )
        animal(
            "K",
            t,
            -68,
            k - 96.6,
            32,
            1,
            yaw=at(t, 32, 0, 49, -6, 57, 4, 70, 30, 82, 27, 96, -4, 105, 1),
            down=at(t, 24, 16, 52, 5, 61, 2, 71, 13, 84, 9, 92, -7, 104, 3),
            tilt=at(t, 15, 0, 26, 6, 40, -2, 56, -8, 69, 4, 81, 1, 96, -8, 106, -3),
            blink=max(blink(t, 66), at(t, 1, 1, 49, 1, 55, 0, 88, 0, 95, 1, 107, 1)),
            ear=0.41 * sin(t * 0.27),
            tail=0,
        )
        animal(
            "D",
            t,
            75,
            0,
            12,
            -21,
            yaw=at(t, 1, 11, 17, 4, 28, -19, 38, -15, 47, 3, 56, -9, 65, -5, 75, -12, 87, -6, 99, 25, 106, 20),
            tilt=at(t, 1, 1, 23, -14, 31, -12, 44, 4, 54, 12, 64, 5, 78, -7, 95, 12, 106, 6),
            down=at(t, 1, 2, 21, -4, 29, -10, 44, 1, 56, -22, 69, -14, 82, -17, 95, 2, 105, 0),
            ear=3 + at(t, 1, 0, 22, 10, 37, -3, 56, 19, 64, 4, 79, 6, 95, 1),
            happy=at(t, 1, 0.6, 20, 0.02, 34, -0.16, 56, 0.31, 73, 0.1, 81, 0.16, 99, 1),
            blink=blink(t, 17, 49, 92),
            rise=at(t, 48, 0, 56, 6, 64, 0),
            tail=-64 + 17 * sin(0.32 * t),
        )
        shade("K", -68, 99, 13, 1.38)

    mark("Kauss", 108, award, (22, "Ausu pāris"), (58, "Uzvarētājs"), (96, "Reakcija"))
    mat = bpy.data.materials.new("Aiz kausa")
    mat.use_nodes = True
    mt = mat.node_tree
    mt.links.new(mt.nodes.new("ShaderNodeHoldout").outputs[0], mt.nodes.get("Material Output").inputs[0])
    # It hides the cat inside the cup. By the floor it is no wider than the stand, so the shadows stay whole.
    for x, z, width, height in ((-81, 80.5, 155, 117), (-68, 11, 99, 22)):
        cut = cube(win, "Kausa iekšpuse", mat, x, -75, z, width, 1, height, 0.05)
        cut.visible_shadow = False


def build_grozs():
    basket = root("Precīzs metiens")
    target = jointAt(basket, "Grozs", 48, 21, 0)
    cube(target, "Balsts", teal, 0, 22, 93, 13, 15, 181, 4)
    cube(target, "Pamatne", teal, 0, 22, 6, 128, 58, 12, 4)
    cube(target, "Vairogs", red, 0, 16, 178, 132, 11, 85, 11)
    cube(target, "Vairoga mala", milk, 0, 12, 178, 124, 11, 76, 9)
    cube(target, "Kvadrāts", red, 0, 6, 167, 60, 2, 46, 0.97)
    cube(target, "Laukums", foam, 0, 5, 167, 53, 2, 39, 0.91)
    cube(target, "Stiprinājums", coal, 0, 0, 147, 19, 24, 10, 3.8)
    tube(
        target,
        "Stīpa",
        red,
        [(34 * cos(i * pi / 12), -40 + 34 * sin(i * pi / 12), 151) for i in range(24)],
        3.32,
        True,
    )
    for i in range(12):
        for twist in [-1, 1]:
            tube(
                target,
                "Tīkls",
                foam,
                [
                    (
                        (33 - 2 * k) * cos((i + twist * k * 0.46) * pi / 6),
                        -40 + (33 - 2 * k) * sin((i + twist * k * 0.46) * pi / 6),
                        151 - k * 8,
                    )
                    for k in range(6)
                ],
                0.83,
            )
    bowl = jointAt(target, "Maple bļoda", 0, -43, 0)
    lathe(
        "Barības bļoda",
        bowl,
        [(0.1, 0), (46, 0), (47, 5), (39, 27), (37, 29), (34, 30), (32, 28), (30, 14), (0.1, 10)],
        [yellow, red],
        lambda i: int(i in [1, 6, 7]),
    )
    stamp(bowl, 0, -43, 11, 0.86, red)
    shotBall = jointAt(basket, "Bumba", 0, 0, 0)
    oval(shotBall, "Bumba", material("Oranžā āda", (0.92, 0.186, 0.018)), 0, 0, 0, 18, 18, 18)
    for beta in [0, 90]:
        ar = jointAt(shotBall, "Šuve", 0, 0, 0)
        ar.rotation_euler.z = radians(beta)
        hoop(ar, "Loks", ink, 18, 0.84)
    for d1 in [-1, 1]:
        tube(
            shotBall,
            "Ieloks",
            ink,
            [(15 * sin(a * pi / 12), 10 * d1, 15 * cos(a * pi / 12)) for a in range(24)],
            0.82,
            True,
        )

    def goal(t):
        setScene("D", 367, 120, basket)

        def arc(t, start, end, z1, z2, v):
            u = cap((t - start) / (end - start))
            return z1 * (1 - u) + z2 * u + u * (1 - u) * v

        if t <= 26:
            x = -161 + (t - 1) * 6.92
            z = arc(t, 1, 26, 63, 171, 364)
        elif t <= 42:
            x = 12 + 2.25 * (t - 26)
            z = arc(t, 26, 42, 171, 167, 201)
        elif t <= 60:
            x = 48
            z = arc(t, 42, 60, 167, 37, 60)
        elif t <= 74:
            x = 48
            z = arc(t, 60, 74, 37, 37, 154)
        else:
            x = 48
            z = arc(t, 74, 82, 37, 37, 28)
        place(shotBall, (x, -19, z), min(t, 79) * 12, 35)
        # In the air its shadow would lie far away on the board and look like a stain.
        for part in shotBall.children_recursive:
            put(part, "visible_shadow", t > 52)
        animal(
            "D",
            t,
            -71,
            0,
            0,
            18,
            yaw=at(t, 1, -48, 10, -29, 26, 11, 41, 20, 58, 18, 74, 20, 83, 11, 91, -18, 100, -13),
            down=at(
                t, 1, 7, 13, -18, 23, -15, 29, -9, 34, -17, 44, -12, 59, 25, 66, 16, 77, 21, 82, 17, 94, -3, 102, 0
            ),
            tilt=at(t, 1, -7, 20, 5, 26, 12, 35, 3, 47, -6, 60, 11, 74, 7, 85, 13, 98, -10, 106, -6),
            ear=4 + 6 * sin(0.18 * t),
            blink=blink(t, 28, 60, 89),
            happy=at(t, 1, 0.1, 28, 0.46, 40, 0.75, 57, 0.27, 74, -0.45, 86, -0.38, 98, 0.32),
            brow=at(t, 1, 0.24, 30, 0.8, 52, 0.51, 70, -0.21, 86, 0.74, 105, 0.8),
            ask=0.28,
            tail=67 + 11 * sin(0.3 * t),
        )
        shade("B", 48, 91, 11, 1.5)

    mark("Tieši grozā", 106, goal, (26, "Stīpa"), (45, "Grozā"), (60, "Piezemējas bļodā"), (91, "Vakariņas?"))


def seated_feet(c, hip):
    # Stagger the shoes in depth. Solve both knees from the seat height so the soles stay on the ground.
    reach, stagger = (135, 10) if c == "A" else (121, -10)
    for s in (-1, 1):
        foot(c, s, hip, reach + s * stagger)
    bpy.context.view_layer.update()
    for s in (-1, 1):
        shade(c + str(s), gpos(c, "Foot" + str(s)).x, 35, 5, 0.8, 0)


def build_snauda():
    park = root("Soliņš")
    seat = 110
    for s in [-1, 1]:
        cube(park, "Kāja", teal, 212 * s, -10, 47, 21, 115, 94, 8)
        cube(park, "Rāmis", teal, 212 * s, 64, 162, 19, 22, 155, 8)
    for z in [142, 185, 228]:
        cube(park, "Atzveltne", teal, 0, 50, z, 576, 24, 33, 7)
        for s in [-1, 1]:
            oval(park, "Skrūve", brass, 212 * s, 36, z, 3.5, 2, 3.5)
    cube(park, "Sēdeklis", woodtop, 0, -13, seat - 8, 590, 147, 16, 7)
    cube(park, "Apmale", wood, 0, -76, seat - 21, 574, 24, 13, 6)

    def nap(t):
        setScene("AMKD", 788, 218, park)
        for c, sg in [("A", 1), ("M", -1)]:
            hip = seat + (26 if c == "A" else 24)
            h = t if c == "M" else t - 24
            lean = sg * at(h, 1, -1, 12, 2, 27, 6, 36, 5, 45, 10.1, 65, 9.5, 90, 10.2, 117, 9.6)
            humanbody(
                c,
                t,
                -sg * 81,
                sg * 6,
                -22,
                hip - (272 if c == "A" else 242),
                forward=at(h, 1, 4, 35, 7, 53, 6, 118, 7),
                yaw=sg * at(h, 1, 23, 16, 28, 26, 13, 44, 2, 63, -3, 115, 3),
                down=at(h, 1, 1, 15, 12, 20, 6, 32, 14, 47, 19, 68, 16, 83, 20, 119, 17),
                tilt=sg * at(h, 1, -2, 14, 9, 21, 4, 35, 12, 48, 21, 55, 18, 80, 22, 103, 19),
                lean=lean,
                smile=at(h, 1, 0.75, 24, 0.23, 53, 0.54, 118, 0.37),
            )
            seated_feet(c, hip)
            for s in [-1, 1]:
                arm(c, s, -3, fold=-11, reach=-18 if c == "A" else -11, elbow=-35 if c == "A" else -39, bend=-4)
            shade(c, -sg * 81, 87, 10, 0.5, 2)
        animal(
            "D",
            t,
            -208,
            seat - 0.75,
            -21,
            20,
            yaw=at(t, 1, -16, 29, 6, 44, 15, 66, 2, 87, -21, 118, -19),
            down=at(t, 1, -5, 33, -16, 56, -19, 72, 1, 84, 17, 89, 13, 105, 19, 122, 16),
            tilt=at(t, 1, -4, 33, 12, 43, 7, 61, 15, 76, 6, 89, 19, 113, 16),
            ear=at(t, 1, 2, 38, 10, 57, 7, 78, -3, 113, 0),
            blink=max(blink(t, 18, 45), at(t, 67, 0, 74, 0.44, 79, 0.14, 86, 1)),
            happy=at(t, 1, 0.79, 39, 0.32, 64, 0.77, 80, 0.11),
            tail=67 + 7 * sin(0.25 * t),
        )
        animal(
            "K",
            t,
            208,
            seat,
            -20,
            -22,
            yaw=at(t, 1, 11, 23, -19, 39, -6, 57, -12, 73, -15, 87, -21, 96, -18, 108, 27, 116, 22),
            down=at(t, 1, 4, 24, -15, 33, -9, 55, -14, 74, -4, 88, 5, 102, 2, 108, -7, 119, 0),
            blink=blink(t, 29, 61, 95),
            tilt=at(t, 1, 2, 27, -11, 52, -2, 73, 4, 85, 11, 96, 6, 110, -12, 119, -7),
            ear=at(t, 1, 0.1, 61, -0.3, 96, -0.27, 103, 0.6, 120, 0.32),
            lift=at(t, 73, 0.93, 90, 0.81, 102, 1.15, 121, 1.08),
            tail=at(t, 90, 5, 102, -32, 111, 6, 119, -25),
            foldR=at(t, 95, 0, 104, 0.91, 112, 0.74, 118, 0.96, 122, 0.82),
            other=0.15,
            brow=at(t, 1, 0.2, 88, 0.03, 109, 0.9),
        )
        shade("B", 0, 326, 16, 1.04, 0)

    mark("Snauda", 122, nap, (30, "Mija"), (58, "Alekss"), (83, "Maple"), (108, "Un kaķis?"))


def build_cepums():
    trick = root("Kārums")
    cookie = jointAt(trick, "Cepums", 0, 0, 0)
    bisc = material("Auzu pārslas", (0.72, 0.295, 0.052))
    cube(cookie, "Kauliņš", bisc, 0, 0, 0, 32, 8, 9, 3)
    for sx in [-1, 1]:
        for sz in [-1, 1]:
            oval(cookie, "Kauliņš", bisc, sx * 14, 0, sz * 3.4, 5.6, 4.5, 5.53)
    for i in [-1, 0, 1]:
        oval(cookie, "Caurumiņš", leather, i * 5.6, -4, 0, 0.98, 0.69, 0.97)
    cookie.scale = (0.81, 0.89, 0.86)

    def balance(t):
        setScene("D", 281, 95, trick)
        animal(
            "D",
            t,
            -6,
            0,
            0,
            0,
            yaw=at(
                t, 1, -61, 15, -55, 26, -56, 33, -53, 39, -50, 49, -54, 57, -56, 62, -47, 74, 12, 84, 5, 96, -3
            ),
            down=at(
                t,
                1,
                -8,
                19,
                -13,
                28,
                -10,
                34,
                -2,
                40,
                -23,
                48,
                -17,
                52,
                -19,
                59,
                -12,
                64,
                5,
                70,
                2,
                81,
                -5,
                96,
                -3,
            ),
            tilt=at(t, 1, -3, 14, 4, 26, -3, 36, 0, 56, 0, 67, 5, 77, 11, 90, -7, 96, -4),
            ear=at(t, 1, 1, 17, 5, 33, 6, 40, -6, 45, 11, 54, 8, 62, 16, 68, 6, 82, 3, 95, 8),
            blink=blink(t, 19, 36, 60, 61, 83),
            happy=at(t, 1, 0, 41, 0, 54, 0.96, 57, 1, 62, 0.36, 73, 0.59, 86, 0.88),
            jaw=at(t, 1, 0, 46, 0, 54, 1, 58, 1, 63, 0.33, 74, 0.45, 90, 0.52),
            tongue=0,
            brow=at(t, 1, 0.62, 21, 0.29, 41, 0.81, 64, 0.38),
            up=at(t, 1, 0.8, 49, 1, 61, 0.03),
            rise=at(t, 1, 0, 33, -3, 41, 3, 50, 1, 58, 5, 65, -2, 74, 0),
            tail=-65 + sin(0.33 * t) * 18,
        )
        bpy.context.view_layer.update()
        cr = rig("D", "galva").matrix_world
        pt = cr @ V((0, -42.3, 12.1))
        mouth = gpos("D", "purniņš") + cr.to_3x3() @ V((0, -10, -2.6))
        if t <= 39:
            put(cookie, "location", pt)
            put(cookie, "rotation_euler", cr.to_euler())
        elif t < 59:
            u = (t - 39) / 20
            pos = V((-38 - 19 * u, -47, 138 - 27 * u + 214 * u * (1 - u))).lerp(mouth, sm((t - 57) / 2))
            place(cookie, pos, 360 * u, -50 - 6 * u, -22 + 22 * u)
        else:
            put(cookie, "location", mouth)
            put(cookie, "rotation_euler", cr.to_euler())

    mark("Cepuma triks", 94, balance, (39, "Uz augšu"), (59, "Noķerts"))


def build_portrets():
    art = root("Darbnīca")
    frame = jointAt(art, "Glezna", -66, 0, 104)
    for side in [-1, 1]:
        cube(art, "Molberts", wood, -66 + side * 35, 66, 75, 10, 14, 150, 3).rotation_euler.y = radians(-side * 10)
    cube(art, "Balsts", wood, -66, 66, 114, 12, 12, 169, 4)
    cube(art, "Plaukts", woodtop, -66, 22, 39, 132, 88, 6, 2)
    cube(frame, "Rāmis", wood, 0, 0, 2, 112, 10, 124, 4)
    cube(frame, "Audekls", milk, 0, -6, 2, 101, 4, 113, 1.3)
    pic = jointAt(frame, "Portrets", 0, -10, 4)
    pic.rotation_euler.y = radians(-29)
    ocher = material("Eļļa", (0.71, 0.271, 0.063))
    cube(pic, "Kauls", ocher, 0, 0, 0, 61, 3, 19, 1.48)
    for side in [-1, 1]:
        for j in [-1, 1]:
            oval(pic, "Krāsa", ocher, side * 28, 0, j * 7, 11, 2, 11)
    for dx in [-1, 0, 1]:
        oval(pic, "Caurumiņš", leather, dx * 11, -2, 0, 2.1, 0.7, 2)
    stamp(frame, 32, -9, -38, 1.1, teal)
    beret = jointAt(art, "Berete", 0, 0, 0)
    oval(beret, "Berete", berry, 0, 0, 0, 33, 29, 12)
    oval(beret, "Pušķis", red, 0, 0, 12, 4, 4, 5)
    brush = jointAt(art, "Ota", 0, 0, 0)
    cube(brush, "Kāts", woodtop, -29, 0, 0, 64, 4, 4, 1.9)
    cube(brush, "Metāls", chrome, -59, 0, 0, 15, 7, 7, 2.5)
    oval(brush, "Sari", ink, -72, 0, 0, 11, 4, 4)
    oval(brush, "Krāsa", ocher, -80, 0, 0, 5, 3.8, 3.5)

    def paint(t):
        setScene("D", 331, 104, art)
        animal(
            "D",
            t,
            44,
            0,
            -16,
            -24,
            yaw=at(t, 1, -17, 10, -22, 27, -11, 35, -20, 47, 9, 52, 15, 61, -16, 75, -12, 89, 20, 99, 15),
            down=at(t, 1, 5, 12, -4, 21, 6, 29, -5, 36, 3, 48, -5, 63, 3, 71, 6, 81, 1, 92, -8, 102, -4),
            tilt=at(t, 1, 2, 13, -8, 25, 5, 38, -8, 49, 10, 57, 7, 70, -11, 85, 3, 96, 7),
            blink=blink(t, 19, 42, 72, 93),
            ear=3 + sin(0.23 * t) * 4,
            happy=0.38,
            jaw=0.29,
            tongue=0,
            tail=-67 + 18 * sin(t * 0.27),
        )
        bpy.context.view_layer.update()
        put(beret, "location", gpos("D", "galva", (4, 1, 41)))
        turn(beret, 0, 13 + 7 * cos(0.14 * t), 3)
        place(
            brush,
            gpos("D", "purniņš") + V((-4, -5, -6)),
            at(t, 1, 8, 10, 26, 20, 17, 30, 28, 40, 9, 48, 3, 65, 7, 78, 2, 91, 16, 103, 10),
            at(t, 1, -19, 33, -16, 45, 3, 61, 6, 79, 1, 93, 13),
        )
        turn(frame, 0, 0, at(t, 1, 180, 35, 181, 41, 174, 55, 49, 65, -9, 72, 4, 83, -1, 96, 0))
        # She swings the canvas round with a paw.
        paw("D", -1, V((at(t, 28, 0, 36, -10, 46, -34, 56, -8), at(t, 28, -20, 46, -52), 66)), at(t, 26, 0, 34, 1, 46, 1, 56, 0))
        shade("B", -66, 97, 11, 1.25)

    mark("Portrets", 102, paint, (42, "Pagrieziens"), (66, "Šedevrs"), (88, "Autors"))


def build_dvini():
    news = root("Avīze")
    table(news, 316)
    paper = jointAt(news, "Lasāmviela", 65, -127, 42)
    linen = material("Papīrs", (0.87, 0.774, 0.555))
    for s in [-1, 1]:
        leaf = jointAt(paper, "Atvērums", 0, 0, 73)
        leaf.rotation_euler.z = radians(-s * 9)
        cube(leaf, "Lappuse", linen, s * 33, 0, 0, 66, 3, 146, 1.3)
        cube(leaf, "Virsraksts", ink, s * 33, -1.7, 46, 53, 1, 7, 0.42)
        cube(leaf, "Josla", teal, s * 33, -1.7, 35, 54, 1, 3, 0.44)
        if s > 0:
            cube(leaf, "Attēls", woodtop, s * 33, -1.7, 9, 47, 1, 39, 0.33)
            stamp(leaf, 33, -2.55, 3, 1.7, ink)
        for j in range(12):
            if s > 0 and j < 7:
                continue
            cube(leaf, "Sleja", leather, s * 30, -1.7, 25 - j * 6.6, 48 - (j * 41 % 15), 1, 1.78, 0.41)

    # Before and after, the elbows stay below the edge of the table, inside the picture.
    ELBOWS["A", -1] = lambda f: (-0.1, 0.6, -0.9) if f < 9 or f > 47 else (-0.5, 0.6, -0.9) if f < 30 else None
    ELBOWS["A", 1] = lambda f: (0.6, 0.6, -0.9)
    lies = (0.95, 0.3, 0), (0, 0, -1)

    def read(t):
        setScene("AD", 344, 93, news)
        aim = at(t, 1, 20, 15, 42, 34, 42, 50, 18, 104, 13)
        actorhead(
            "A",
            t,
            -72,
            126,
            -32,
            aim,
            at(t, 1, 4, 13, 14, 24, 21, 36, 22, 44, 10, 57, 15, 67, 13, 78, 3, 91, -18, 100, -13) - 0.8 * (aim - 13),
            at(t, 1, 1, 15, 8, 36, 2, 48, 5, 62, -2, 89, 6, 101, 2),
            at(t, 1, 3, 16, 6, 26, 2, 38, -11, 52, 13, 68, -13, 82, 9, 96, 0),
            smile=at(t, 1, 0.65, 23, 0.4, 36, -0.19, 64, -0.26, 90, 1),
        )
        animal(
            "D",
            t,
            66,
            at(t, 1, -12, 21, -12, 34, -2),
            -18,
            -10,
            yaw=at(t, 1, 3, 24, 2, 38, -13, 48, -10, 66, -7, 79, 6, 96, 14),
            down=at(t, 1, 12, 26, 8, 39, 2, 59, 3, 87, 0, 99, -4),
            tilt=at(t, 1, -1, 26, 1, 34, 2, 44, -12, 59, 14, 75, -12, 88, 10, 100, 2),
            happy=at(t, 1, 0.05, 47, 0.07, 69, 0.19, 88, 0.93),
            tail=0,
            ear=2 + sin(t * 0.19) * 4,
        )
        place(
            paper,
            # Far enough from the peak of her cap while the paper stands.
            (66, at(t, 1, -116, 24, -116, 37, -91), 1),
            0,
            0,
            at(t, 1, 4, 18, 4, 22, 9, 27, 26, 34, 72, 37, 85, 41, 79, 47, 85, 51, 84, 55, 85),
        )
        # He is curious who is reading and pulls the newspaper down, fingers round its edge.
        corner = paper.matrix_basis @ V((-61, -9, 50))  # the leaf stands a little open
        lean = paper.matrix_basis.to_3x3()
        gesture(
            "A",
            -1,
            t,
            [
                (3, V((-104, -122, 6)), *lies),
                (10, V((-88, -138, 30)), (0, -0.3, 1), (0.6, 0.8, 0)),
                (17, corner, lean @ V((0, 0, 1)), lean @ V((0.6, 0.8, 0))),
                (31, corner, lean @ V((0, 0, 1)), lean @ V((0.6, 0.8, 0))),
                (39, V((-44, -132, 46)), (0, -0.4, 1), (0.5, 0.85, 0.3)),
                (47, V((-72, -130, 24)), (0.5, -0.1, 0.8), (0.4, 0.75, -0.5)),
                (54, V((-98, -122, 6)), *lies),
                (84, V((-100, -122, 6)), *lies),
                (89, V((-98, -124, 20)), *lies),
                (94, V((-97, -124, 6)), *lies),
                (104, V((-97, -124, 6)), *lies),
            ],
            (-0.4, 0.2, -1),
        )
        # The other hand waits on the table and drums while he compares the two of them.
        rest_hand("A", 1, t, (1, -34, -118, 0), (13, -20, -100, 0), (38, -18, -94, 0), (52, -34, -118, 0), (60, -33, -119, 9), (64, -33, -119, 0), (68, -33, -119, 7), (72, -33, -119, 0), (104, -36, -117, 0), z=6)

    mark("Dvīņi", 104, read, (27, "Kas lasa?"), (50, "Pa labi"), (68, "Pa kreisi"), (94, "Vienādi"))


def build_marite():
    yard = root("Dārzā")
    fly = jointAt(yard, "Mārīte", 0, 0, 0)
    oval(fly, "Vēders", coal, 0, 0, 0, 8, 6, 5)
    oval(fly, "Galva", coal, -7, 0, 1, 4.7, 5.8, 4.72)
    wings = []
    for i in [-1, 1]:
        wing = jointAt(fly, "Spārns", -4, 2 * i, 0)
        wings.append(wing)
        oval(wing, "Sarkans", red, 5, i * 0.48, 2, 8, 4, 5.9)
        for j, k in [(2, 4.2), (7, 5.3), (10, 2.1), (5, 1.3)]:
            oval(wing, "Punkts", tyre, j, i * 3.6, k, 1.38, 1.4, 1.3)
        tube(fly, "Tausts", coal, [(-9, i * 2, 3), (-11, i * 4, 7), (-14, i * 4, 8)], 0.57)
    fly.scale = (0.8,) * 3

    def hitch(t):
        setScene("K", 269, 86, yard)
        animal(
            "K",
            t,
            -11,
            0,
            0,
            18,
            yaw=at(
                t,
                1,
                -13,
                11,
                8,
                20,
                19,
                32,
                -6,
                39,
                -10,
                46,
                -12,
                61,
                -15,
                69,
                -12,
                75,
                10,
                82,
                16,
                91,
                19,
                100,
                15,
            ),
            down=at(t, 1, 1, 15, -9, 24, -19, 38, -16, 48, -8, 59, -14, 66, -20, 72, 16, 78, 7, 92, -19, 98, -16),
            tilt=at(t, 1, 1, 16, 8, 26, -8, 41, 3, 61, 2, 72, -6, 88, 6, 99, 10),
            gaze=at(t, 1, 0, 8, 0.95, 23, 0.86, 37, 0.3, 51, -0.66, 69, 0.11, 81, 0.94, 99, 1),
            ear=0.44 * cos(0.15 * t),
            tail=5 * sin(0.19 * t),
            blink=max(blink(t, 29, 60), at(t, 65, 0, 69, 1, 76, 1, 81, 0)),
            rise=at(t, 1, 1, 42, 1, 62, -1, 66, 2, 72, -4, 80, 0),
            up=at(t, 1, 0.2, 20, 1, 38, 0.68, 48, -1, 65, -0.88, 79, 0.62, 91, 0.99),
        )
        bpy.context.view_layer.update()
        lock = gpos("K", "galva", (0, -40, 7))
        pt = V(
            (
                at(t, 1, 96, 12, 78, 21, 38, 28, 19, 36, 7, 45, 6, 65, 9, 74, 47, 85, 81, 91, 97, 102, 93),
                -87,
                at(t, 1, 115, 13, 135, 22, 165, 33, 145, 42, 121, 50, 109, 66, 113, 80, 166, 91, 142, 101, 165),
            )
        )
        m = at(t, 33, 0, 46, 1, 67, 1, 77, 0)
        put(fly, "location", pt.lerp(lock, m))
        turn(
            fly,
            0,
            at(t, 1, 9, 22, -7, 39, 5, 60, 2, 69, 10, 76, 8, 93, -10),
            at(t, 63, 0, 70, 25, 79, 175, 89, 205, 101, 179),
        )
        for i, w in enumerate(wings):
            turn(w, (2 * i - 1) * (1 - m) * (44 + 33 * sin(t * 2.28)), -(1 - m) * (19 + 27 * sin(2.28 * t)), 0)

    mark("Kutina", 102, hitch, (44, "Uz deguna"), (71, "Apčī"), (91, "Prom"))


def build_pele():
    toy = root("Pele")
    windup = jointAt(toy, "Mehāniskā pele", 0, 0, 0)
    grey = material("Filcs", (0.24, 0.27, 0.39))
    oval(windup, "Pele", grey, 0, 0, 19, 31, 17, 16)
    oval(windup, "Deguns", berry, -30, 0, 17, 5, 6, 4)
    for s in [-1, 1]:
        oval(windup, "Auss", grey, -6, s * 12, 32, 8, 5, 10)
        oval(windup, "Austiņa", berry, -6, s * 16, 32, 5, 2, 6)
        oval(windup, "Actiņa", tyre, -18, s * 14, 22, 3, 2, 3)
        oval(windup, "Spožums", foam, -18.5, s * 16, 23, 0.9, 0.4, 0.9)
    tube(windup, "Aste", berry, [(24, 0, 13), (37, 1, 7), (47, 5, 15), (50, 3, 25)], 2.14)
    key = jointAt(windup, "Atslēga", 9, 0, 31)
    cube(key, "Kātiņš", brass, 0, 0, 10, 3, 3, 21, 1)
    for s in [-1, 1]:
        k = jointAt(key, "Atslēga", s * 6, 0, 21)
        hoop(k, "Loks", brass, 6, 1.85)
    rims = [wheel(windup, i, -9, 6.6, 6.6) for i in [-14, 14]]

    def chase(t):
        setScene("K", 323, 87, toy)
        x = at(t, 1, 104, 8, 100, 21, 50, 31, 14, 34, 18, 40, 27, 50, 62, 61, 105, 66, 104, 74, 103, 86, 17, 91, 23, 97, 42, 105, 64)
        place(windup, (x, -56, 0), 3 * sin(0.65 * t), 0)
        turn(key, 0, 0, 3 * x)
        shade("B", x, 64, 7, 1.2)
        for w in rims:
            turn(w, 0, 8 * x)
        animal(
            "K",
            t,
            -56,
            1,
            0,
            19,
            yaw=at(t, 1, 13, 16, 22, 34, 4, 41, 8, 57, 22, 74, 20, 86, 4, 95, 9, 106, 28),
            down=at(t, 1, 8, 17, 18, 31, 26, 37, 14, 45, 19, 56, 11, 71, 16, 81, 26, 87, 1, 96, 10, 104, 9),
            tilt=at(t, 1, 2, 14, 12, 28, 8, 35, -8, 51, 11, 65, 6, 77, 14, 86, -16, 97, -10, 106, -12),
            lean=at(t, 1, 1, 26, 7, 36, -4, 54, 4, 77, 8, 88, -9, 94, -5, 105, 3),
            ear=at(t, 1, 0.18, 25, 0.31, 33, -0.55, 45, 0.28, 75, 0.09, 84, -0.59, 97, 0.31),
            blink=blink(t, 10, 34, 71, 84, 86),
            gaze=at(t, 1, 0.9, 28, 0.3, 51, 1, 78, 0.57, 94, 0.68),
            up=-0.8,
            tail=-8 + 9 * sin(t * 0.23),
        )
        # A paw on its nose sends the mouse back.
        k = at(t, 20, 0, 24, 1, 48, 1, 51, 0) + at(t, 76, 0, 80, 1, 100, 1, 103, 0)
        angle = at(t, 20, 0, 26, -9, 31, 30, 34, 38, 38, 36, 48, 0, 76, 0, 82, -8, 87, 24, 91, 30, 100, 0)
        straight_paw(1, (x - 33, -56, 22), angle, k)

    mark("Kurš kuru?", 106, chase, (31, "Stop"), (58, "Bēg"), (87, "Atpakaļ"))


def build_soma():
    store = root("Iepirkumi")
    bags = []
    kraft = material("Papīrs", (0.658, 0.318, 0.098))
    for s in [-1, 1]:
        bag = jointAt(store, "Soma", 0, 0, 0)
        bags.append(bag)
        col = kraft if s == -1 else aqua
        for x in [-60, 60]:
            cube(bag, "Sāns", col, x, 0, -111, 5, 121, 139, 2.1)
        for y in [-65, 65]:
            cube(bag, "Papīrs", col, 0, y, -111, 124, 6, 139, 2)
            if s < 0:
                path = [
                    (-38, y, -47),
                    (-38, y * 0.88, -8),
                    (-31, y * 0.5, 24),
                    (-15, y * 0.12, 37),
                    (0, 0, 38),
                    (15, y * 0.12, 37),
                    (31, y * 0.5, 24),
                    (38, y * 0.88, -8),
                    (38, y, -47),
                ]
            else:
                path = [
                    (-42, y, -47),
                    (-40, y * 0.86, -20),
                    (-24, y * 0.36, 2),
                    (0, 0, 8),
                    (24, y * 0.36, 2),
                    (40, y * 0.86, -20),
                    (42, y, -47),
                ]
            tube(bag, "Rokturis", ink, path, 3.41)
        stamp(bag, 0, -69, -116, 4.4, milk)
        if s == 1:
            oval(bag, "Maize", woodtop, 31, -13, -23, 14, 18, 72, 16)
            for j in range(4):
                oval(bag, "Šķēle", wood, 34 + 4 * j, -31, -18 + j * 16, 9, 1, 2.7, -9)
            for j in range(3):
                oval(bag, "Salāti", grass, -33 + 17 * j, 1, -37 + j % 2 * 13, 18, 30, 39, -22 + 21 * j)
    for n in ("kažoks", "vienlaidus ķermenis"):
        ob = rig("K", n)
        m = ob.modifiers.new("Aste somā", "MASK")
        m.vertex_group = "Astes pamatne"
        m.invert_vertex_group = True
        m.threshold = 0.03

    def surprise(t):
        setScene("MK", 805, 251, store)
        h = at(t, 1, 0, 18, 1, 32, -1, 48, 3, 66, -2, 86, 1, 106, 0)
        humanbody(
            "M",
            t,
            0,
            12,
            0,
            -3,
            forward=at(t, 1, 1, 26, 2, 47, 5, 60, 8, 90, 4),
            yaw=at(t, 1, 17, 14, 21, 24, 7, 33, -40, 48, -46, 56, -48, 66, -56, 88, -48, 98, -15, 111, -11),
            down=at(t, 1, 16, 19, 23, 30, 18, 43, 26, 58, 14, 68, 22, 82, 16, 100, 6, 109, 3),
            tilt=at(t, 1, 5, 18, 7, 32, -9, 48, -15, 58, 5, 72, -12, 93, -9, 104, 4),
            lean=h,
            smile=at(t, 1, 0.62, 28, 0.15, 43, -0.29, 70, 0.15, 83, 0.95, 108, 0.84),
        )
        for i, s in enumerate([-1, 1]):
            foot("M", s, 239, 0)
            arm(
                "M",
                s,
                at(t, 1, 38, 26, 36, 35, 43, 42, 38, 53, 51, 61, 43, 69, 49, 82, 47, 104, 44) if s < 0 else 38 + h,
                elbow=-19,
                reach=-7,
            )
            bpy.context.view_layer.update()
            anchor = gpos("M", "Palma" + str(s), (0, 0, -18))
            swing = 2.1 * cos(t * 0.142) + 1.4 * s
            if s < 0:
                swing += at(t, 1, 1, 29, -1, 42, 2, 51, -6, 58, 7, 68, -4, 83, 0.4, 100, 0)
            pivot = Matrix.Rotation(radians(swing), 3, "Y")
            pos = anchor - pivot @ V((0, 0, 38 if s < 0 else 8))
            place(bags[i], pos, swing)
            if s < 0:
                p = pos + V(
                    (
                        0,
                        8,
                        at(
                            t,
                            1,
                            -94,
                            22,
                            -93,
                            29,
                            -76,
                            37,
                            -92,
                            45,
                            -96,
                            54,
                            -6,
                            57,
                            -2,
                            64,
                            -13,
                            73,
                            -5,
                            91,
                            -11,
                            106,
                            -7,
                        ),
                    )
                )
                animal(
                    "K",
                    t,
                    p.x,
                    p.z - 96.6,
                    p.y,
                    12,
                    yaw=at(t, 31, 0, 55, 7, 72, 25, 83, 22, 95, -16, 109, -10),
                    down=at(t, 41, 12, 54, 1, 64, -6, 74, -12, 91, 3, 107, -1),
                    blink=max(blink(t, 51, 82), sm((t - 92) / 5)),
                    tilt=7 * sin(0.144 * t),
                    tail=0,
                )
                scaled("K", 0.76)
                shade("K", 2400, 1, 1, 0)
        shade("M", 0, 133, 16, 1.53)

    mark("Vēl viens pirkums", 112, surprise, (29, "Ausis"), (56, "Te es esmu"), (78, "Saskatās"))


def build_futbols():
    field = root("Futbols")
    cube(field, "Statīvs", teal, 213, 0, 9, 131, 109, 18, 8)
    cube(field, "Kāts", teal, 213, 0, 165, 22, 32, 317, 10)
    target = jointAt(field, "Mērķis", 213, 0, 323)
    for i, (r, m) in enumerate([(107, teal), (99, red), (76, foam), (54, red), (31, foam), (17, red)]):
        disc = pancake(target, "Aplis", m, 0, -12 - i * 1.6, 0, r, 18 if not i else 2)
        disc.rotation_euler.x = -pi / 2
    soccer = jointAt(field, "Bumba", 0, 0, 0)
    oval(soccer, "Bumba", foam, 0, 0, 0, 36, 36, 36)
    for z in [0, 90, 180, 270]:
        ar = jointAt(soccer, "Ādas ielaidums", 0, 0, 0)
        ar.rotation_euler.z = radians(z)
        for angle in [0, 60, -60]:
            g = jointAt(ar, "Vīle", 0, 0, 0)
            g.rotation_euler.x = radians(angle)
            oval(g, "Ielaidums", tyre, 0, -34.2, 0, 11, 2.4, 11)

    def kick(t):
        setScene("A", 968, 323, field)
        wind = at(t, 1, 0, 18, 1, 29, 0, 36, -1, 50, 0)
        # He stands tall, dips to meet the ball and pushes it up from the knees.
        hip = at(t, 1, 268, 16, 246, 28, 255, 37, 262, 50, 268, 62, 254, 68, 270, 73, 258, 84, 269, 100, 266, 114, 269)
        humanbody(
            "A",
            t,
            -159,
            73,
            0,
            hip - 272,
            forward=wind * 7,
            yaw=q(1, -11, 19, 4, 36, 2, 56, -4, 75, -18, 91, -64, 108, -61),
            down=q(1, 8, 18, 23, 27, 19, 42, 6, 56, -19, 65, -23, 72, 8, 80, 0, 98, 0),
            tilt=q(1, 0, 28, 5, 50, 0, 68, 0, 76, 2, 96, 0),
            smile=q(1, 0.7, 36, 0.86, 53, -0.34, 76, -0.22, 94, 1, 114, 0.96),
        )
        foot("A", 1, hip, at(t, 1, -4, 16, -13, 40, -13, 54, -2))
        foot(
            "A",
            -1,
            hip,
            at(t, 1, 20, 19, -130, 23, -101, 29, 47, 36, 133, 41, 134, 54, 14),
            at(t, 1, 0, 19, 97, 23, 69, 28, 2, 30, 14, 36, 77, 41, 64, 55, 0),
            at(t, 1, 0, 18, 61, 24, 39, 28, -1, 36, -28, 53, 0),
        )
        for s in (-1, 1):
            # The arms go out to the sides and correct the balance under the ball.
            steady = at(t, 54, 0, 66, 1) * (24 + 7 * s * sin(0.31 * t))
            arm("A", s, 6 + abs(wind) * 18 + steady, reach=wind * s * 33, elbow=-20 - 12 * wind - 0.3 * steady)
        turn(target, 0, at(t, 1, 0, 45, 0, 49, 11, 54, -4, 59, 1, 64, 0), -53)
        if t <= 45:
            u = cap((t - 29) / 16)
            x = -59 + 221 * u + 132 * u * (1 - u)
            z = 36 + 287 * u + 96 * u * (1 - u)
        else:
            u = cap((t - 45) / 25)
            x = 162 - 322 * u
            z = 323 + 253 * u + 493 * u * (1 - u)
            u = cap((t - 70) / 15)
            z += 201 * u * (1 - u) + 11 * u
        depth = -33
        if t >= 60:
            # Bounce once, then balance at the crown as the head turns.
            bpy.context.view_layer.update()
            crown = gpos("A", "galva", (0, 0, 69))
            blend = sm((t - 60) / 10)
            depth += blend * (crown.y - depth)
            x += blend * (crown.x + 160)
            z += blend * (crown.z + 35.5 - (576 + 11 * u))
        place(soccer, (x, depth, z), max(0, min(16, t - 29)) * 16 - min(40, max(0, t - 45)) * 9, 27)
        shade("A", -148, 150, 13, 1.31, 0)
        shade("B", 215, 96, 10, 1.41, 0)

    mark("Piespēle", 114, kick, (29, "Sitiens"), (45, "Desmitnieks"), (70, "Uz cepures"), (95, "Līdzsvars"))


def build_tornis():
    blocks = root("Kluči")
    cube(blocks, "Pamats", teal, 64, 0, 15, 85, 54, 30, 4)
    house = jointAt(blocks, "Tornis", 64, 0, 30)
    for j, (width, m) in enumerate([(49, woodtop), (63, aqua), (54, yellow)]):
        cube(house, "Klucītis", m, 0, 0, 16 + j * 32, width, 50, 32, 3.8)
        if j == 0:
            cube(house, "Durtiņas", leather, 0, -25, 12, 17, 2, 24, 1)
            oval(house, "Rokturis", brass, 5, -27, 13, 1.9, 1, 1.9)
        else:
            for i in [-1, 1]:
                cube(house, "Lodziņš", foam, i * 12, -25, 16 + j * 32, 13, 2, 14, 0.9)
    roof = jointAt(house, "Jumts", 0, 0, 96)
    gable = newmesh(
        "Zelminis",
        roof,
        [(-30, d, -2) for d in (-24, 24)] + [(30, d, -2) for d in (-24, 24)] + [(0, d, 22) for d in (-24, 24)],
        [(0, 2, 4), (1, 5, 3), (0, 1, 3, 2), (2, 3, 5, 4), (0, 4, 5, 1)],
        [woodtop],
    )
    for f in gable.data.polygons:
        f.use_smooth = False
    for j in [-1, 1]:
        r = cube(roof, "Dakstiņi", red, 16 * j, 0, 14, 48, 55, 10, 3)
        r.rotation_euler.y = radians(35 * j)
    oval(roof, "Kore", red, 0, 0, 25, 5, 26, 5)

    def balance(t):
        setScene("K", 308, 89, blocks)
        beta = at(t, 1, 0, 11, 0, 21, 12, 35, -7, 50, 8, 62, -5, 71, 3, 79, -2, 85, 0.5, 90, 0)
        place(
            house,
            (64 + math.copysign(24.5 * (1 - cos(radians(beta))), beta), 0, 29.5 + 23 * abs(sin(radians(beta)))),
            beta,
        )
        put(roof, "location", (at(t, 3, -2, 20, 3, 36, -4, 52, 2, 69, -1, 88, 0), 0, 96))
        animal(
            "K",
            t,
            -37,
            0,
            0,
            30,
            yaw=at(t, 1, 5, 18, 14, 34, 2, 49, 12, 68, 6, 74, 7, 85, -26, 92, -21),
            down=at(t, 1, 6, 13, -8, 24, -3, 40, -9, 58, -4, 68, -7, 80, -1, 89, 4, 97, 0),
            tilt=at(t, 1, 0, 10, -3, 23, 14, 38, -17, 53, 14, 66, -10, 76, 6, 85, -3, 92, 2),
            # A nudge with the cheek sets the tower swaying. It ends up leaning on it again.
            lean=at(t, 1, 0, 6, -2, 12, 7, 17, 9, 27, 0, 36, -7, 51, 0, 64, -3, 78, 2, 98, 3),
            hx=at(t, 1, 0, 6, -2, 12, 10, 17, 14, 27, 0, 36, -5, 51, 0, 64, -2, 80, 3, 98, 4),
            blink=blink(t, 28, 66, 84),
            ear=0.24 * sin(t * 0.24),
            gaze=at(t, 1, 0.6, 36, 1, 72, 0.72, 85, 0.05),
            brow=at(t, 1, 0.45, 35, 0.98, 78, 0.31),
            happy=at(t, 1, 0.3, 25, 0, 67, 0.25, 92, 0.94),
            tail=-7 + 8 * sin(0.145 * t),
        )
        shade("B", 64, 62, 7, 1.31)

    mark("Tornis", 98, balance, (20, "Pa labi"), (35, "Pa kreisi"), (84, "Līdzsvars"))


def build_keglis():
    alley = root("Boulings")
    skittle = jointAt(alley, "Ķeglis", 0, 0, 0)
    lathe(
        "Ķeglis",
        skittle,
        [
            (0.01, 0),
            (11, 0),
            (13, 3),
            (16, 14),
            (16, 22),
            (14, 30),
            (8, 41),
            (7, 48),
            (7, 52),
            (7.7, 56),
            (8.3, 60),
            (11, 65),
            (11, 70),
            (9, 75),
            (5, 78),
            (0.01, 79),
        ],
        [foam, red],
        lambda n: int(n in [7, 9]),
    )
    ball = jointAt(alley, "Bumba", 0, 0, 0)
    oval(ball, "Emalja", blue, 0, 0, 0, 19, 19, 19)
    for xx, zz in [(-4, 6), (4, 6), (0, -2)]:
        oval(ball, "Urbums", tyre, xx, -math.sqrt(360 - xx * xx - zz * zz), zz, 2, 1.2, 2)

    def strike(t):
        setScene("D", 345, 96, alley)
        x = at(t, 1, -16, 5, -20, 9, -20, 14, 0, 23, 27.04)
        if t > 23:
            x = at(t, 23, 27.04, 28, 23, 58, 10, 81, 9)
        place(ball, (x, -66, 19), x * 3.015, 21)
        a = at(
            t, 1, 0, 23, 0, 29, 24, 37, 3, 45, 20, 52, 7, 59, 19, 65, 15, 71, 24, 77, 40, 82, 93, 86, 81, 90, 92, 94, 88, 98, 92
        )
        place(
            skittle,
            (
                62 + 11 * (1 - cos(radians(a))),
                -75,
                max(
                    11 * sin(radians(a)),
                    16 * sin(radians(a)) - 14 * cos(radians(a)),
                    16 * sin(radians(a)) - 22 * cos(radians(a)),
                    11 * sin(radians(a)) - 70 * cos(radians(a)),
                ),
            ),
            a,
        )
        animal(
            "D",
            t,
            -55,
            0,
            20,
            14,
            yaw=at(t, 1, -29, 12, -16, 26, 16, 41, 20, 53, 12, 63, -23, 76, -16, 85, 22, 93, 15, 100, -13),
            down=at(t, 1, 16, 19, 21, 34, 10, 55, 13, 65, 2, 75, 1, 86, 22, 101, 4),
            tilt=at(t, 1, -4, 12, 7, 25, -2, 39, 15, 48, 9, 59, 15, 71, -9, 85, 8, 98, -4),
            ear=at(t, 1, 4, 17, 1, 25, 14, 38, 7, 61, -4, 74, 0, 84, 21, 91, 5, 100, 6),
            happy=at(t, 1, 0.23, 28, 0.32, 46, 0.04, 66, -0.16, 85, 0.5, 98, 1),
            brow=at(t, 1, 0.32, 39, 0.63, 64, 0.1, 85, 0.95),
            blink=blink(t, 23, 60, 82),
            tail=66 + 13 * sin(0.24 * t),
        )
        # Maple rolls the ball with her paw.
        paw("D", 1, V((x - 15, -62, 34)), at(t, 1, 0.75, 6, 1, 14, 1, 24, 0))
        shade("B", x, 27, 5, 1.34)
        shade("K", 62 + 27 * sin(radians(a)), 28 + 28 * sin(radians(a)), 5, 1.24)

    mark("Vēl mirkli", 102, strike, (23, "Pieskāriens"), (62, "Vēl stāv"), (82, "Nokrīt"))


def build_glezna():
    gallery = root("Galerija")
    table(gallery, 312)
    cube(gallery, "Kājiņa", teal, 54, -78, 36, 10, 9, 72, 3)
    cube(gallery, "Balsts", teal, 54, -86, 4, 72, 42, 8, 4)
    picture = jointAt(gallery, "Grozāms rāmis", 54, -92, 78)
    put(picture, "scale", (0.7,) * 3)
    sky = plain("Debesis", (0.46, 0.79, 0.92))
    cube(picture, "Rāmis", wood, 0, 0, 0, 118, 15, 122, 6)
    cube(picture, "Paspartū", milk, 0, -8, 0, 108, 3, 111, 1)
    cube(picture, "Debesis", sky, 0, -10, 0, 96, 3, 98, 1)
    oval(picture, "Saule", yellow, -28, -14, 31, 11, 2, 11)
    cube(picture, "Jūra", aqua, 0, -13, -33, 96, 3, 32, 1)
    for i in [-1, 0, 1]:
        cube(picture, "Vilnītis", foam, i * 29, -15, -35 + (3 if i == 0 else 0), 19, 3, 3, 1.3)
    cube(picture, "Masts", leather, 2, -16, 10, 3, 3, 58, 1)
    for n, m, points in [
        ("Bura", foam, [(5, -7), (5, 30), (31, -7)]),
        ("Bura", red, [(-26, -7), (-1, 37), (-1, -7)]),
        ("Laiva", teal, [(-33, -11), (35, -11), (21, -24), (-17, -24)]),
    ]:
        o = newmesh(n, picture, [(x, -18, z) for x, z in points], [tuple(range(len(points)))], [m])
        o.modifiers.new("Biezums", "SOLIDIFY").thickness = 1.6
        bevel = o.modifiers.new("Mala", "BEVEL")
        bevel.width = 0.72
        bevel.segments = 3

    def spin(t):
        setScene("M", 336, 96, gallery)
        actorhead(
            "M",
            t,
            -56,
            126,
            -28,
            14,
            at(t, 1, -17, 9, 24, 22, 31, 28, 29, 35, 12, 47, 20, 62, 25, 76, 18, 85, -22, 95, -17),
            at(t, 1, 1, 13, -7, 27, -4, 34, 9, 45, 1, 60, -5, 73, 3, 84, -2, 96, 2),
            at(t, 1, 1, 14, 7, 27, 11, 34, -10, 46, -5, 58, 12, 72, 3, 84, -6, 95, 4),
            smile=at(t, 1, 0.62, 16, 0.05, 27, -0.22, 37, 0.45, 60, 0.3, 82, 1),
            lean=at(t, 1, 0, 9, -2, 21, 9, 27, 10, 34, -5, 46, 0),
        )
        # Her arm goes round the back, the fingers close over the far edge, and one quick
        # pull starts the frame. It spins on by itself, slower and slower, while her hand
        # drops to her side.
        beta = at(t, 1, 180, 23, 180, 28, 185, 31, 164, 35, 112, 39, 74, 44, 43, 50, 18, 57, 1, 64, -7, 72, 3, 79, -1.2, 86, 0)
        turn(picture, 0, beta)

        a = radians(180 - min(185, max(106, beta)))
        roll = Matrix.Rotation(-0.8 * a, 3, "Y")

        def edge(out, back):
            """On the far edge, or `out` beyond it and `back` behind it."""
            x, z = 38 + out, 12
            return V((54 + x * cos(a) - z * sin(a), -92 + back, 78 + x * sin(a) + z * cos(a)))

        thumb, palm = roll @ V((-0.25, 0, 1)), roll @ V((-0.25, -1, 0))
        gesture(
            "M",
            1,
            t,
            [
                (2, None),
                (10, V((36, -42, 74)), (-0.3, -0.2, 1), (-0.25, -1, 0)),
                (17, edge(15, 12), thumb, palm),
                (22, edge(9, -1), thumb, palm),
                (25, edge(0, 0), thumb, palm),
                (33, edge(0, 0), thumb, palm),
                (39, V((44, -52, 88)), (-0.1, -0.5, 0.9), (-0.5, -0.8, 0)),
                (52, None),
            ],
            (-0.3, 0.6, -1),
        )
        arm("M", -1, 6, fold=10, reach=-10, elbow=-30)

    mark("Glezna", 99, spin, (14, "Kur ir augša?"), (31, "Pagrieziens"), (82, "Sapratu"))


def build_vilciens():
    track = root("Vilciens")
    table(track, 386)

    def hill(x):
        return 4 + 43 * (0.5 + 0.5 * cos((x - 26) * pi / 92)) if abs(x - 26) < 92 else 4

    for x in range(-153, 175, 19):
        h = hill(x)
        if h > 8:
            cube(track, "Balsts", wood, x, -123, h * 0.5, 12, 7, h, 2)
    tube(track, "Tilts", woodtop, [(x, -125, hill(x)) for x in range(-188, 189, 4)], 4)
    engine = jointAt(track, "Lokomotīve", 0, 0, 0)
    cube(engine, "Rāmis", red, 0, 0, 14, 81, 33, 12, 4)
    cube(engine, "Kabīne", teal, -20, 0, 35, 32, 30, 37, 5)
    cube(engine, "Lodziņš", milk, -20, -16, 37, 18, 4, 16, 2)
    cube(engine, "Jumtiņš", red, -20, 0, 55, 42, 37, 8, 4)
    cube(engine, "Katls", aqua, 16, 0, 27, 42, 24, 24, 9)
    cube(engine, "Skurstenis", coal, 24, 0, 43, 9, 11, 15, 2)
    cube(engine, "Mala", coal, 24, 0, 52, 16, 15, 7, 3)
    oval(engine, "Lukturis", yellow, 36, 0, 26, 4, 6, 6)
    wheels = [wheel(engine, x, -19, 11, 11) for x in [-22, 22]]

    def axles(x):
        # Sample the path of a wheel centre 15 units above the track along its normal.
        def centre(u):
            slope = (hill(u + 0.02) - hill(u - 0.02)) / 0.04
            return V((u - 15 * slope / hypot(1, slope), 0, hill(u) + 15 / hypot(1, slope)))

        lo, hi = 12, 34
        for j in range(15):
            dx = (lo + hi) * 0.5
            l, r = centre(x - dx), centre(x + dx)
            if (r - l).length < 44:
                lo = dx
            else:
                hi = dx
        return (l + r) * 0.5, atan2(r.z - l.z, r.x - l.x)

    def ride(x):
        center, angle = axles(x)
        place(engine, (center.x + 11 * sin(angle), -124, center.z - 11 * cos(angle)), -degrees(angle))
        return angle

    def on_roof(x, lift=0):
        """The palm on the roof. The fingers point on from the elbow, so the wrist stays straight."""
        angle = ride(x)
        point = engine.matrix_basis @ V((-20, 0, 62 + lift))
        ahead = V((point.x + 140, -110, 0)).normalized()
        slope = V((cos(angle), 0, sin(angle)))
        fingers = (ahead + V((0, 0, slope.z * ahead.x / max(0.5, slope.x)))).normalized()
        down = V((sin(angle), 0, -cos(angle)))
        down = (down - fingers * down.dot(fingers)).normalized()
        return point, fingers.cross(down), down

    def train(t):
        setScene("A", 426, 113, track)
        x = at(t, 1, -116, 5, -118, 17, -54, 25, -39, 30, -41, 43, -130, 49, -139, 56, -139, 60, -128, 68, -43, 73, -7, 79, 15, 85, 24, 90, 29, 96, 54, 102, 112, 107, 138, 112, 145)
        actorhead(
            "A",
            t,
            -18,
            164,
            -34,
            6,
            at(t, 1, -34, 19, -14, 28, -11, 43, -39, 55, -38, 70, -4, 86, 22, 92, 24, 103, 40, 112, 20),
            at(t, 1, 13, 24, 17, 46, 22, 57, 20, 72, 12, 86, 9, 103, 17, 112, 9),
            at(t, 1, -6, 21, 6, 41, -12, 56, -8, 78, 7, 94, 11, 107, -3),
            smile=at(t, 1, 0.4, 29, -0.15, 45, -0.12, 68, 0.3, 86, 0.12, 97, 1),
        )
        # One hand does it all: the first push is too weak, he draws the engine back himself
        # and lets go after a real run-up. The engine almost stops on the top.
        free, away = on_roof(-43, 13), 68
        held = on_roof(x)
        ride(x)
        for w in wheels:
            turn(w, 0, degrees(x / 11))
        ahead, palm = V((0.42, -0.84, -0.34)), V((0.15, -0.31, -0.94))
        falling = V((-100, -84, 46)), ahead.cross(palm), palm
        gesture("A", -1, t, [(1, *held), (away, *held), (away + 6, *free), (away + 14, *falling), (away + 24, None)], (-0.8, 0, -0.6), 5)

    mark("Ar ieskrējienu", 112, train, (26, "Neizdevās"), (52, "Atkāpjas"), (86, "Pašā augšā"))


def build_supoles():
    porch = root("Šūpuļkrēsls")
    for s in (-1, 1):
        cube(porch, "Pēda", teal, 136 * s, 0, 7, 53, 78, 13, 5)
        tube(
            porch,
            "Statīvs",
            wood,
            [
                (136 * s, 0, 9),
                (136 * s, 0, 153),
                (123 * s, 0, 201),
                (95 * s, 0, 229),
                (49 * s, 0, 241),
                (0, 0, 242),
            ],
            6,
        )
    for s in (-1, 1):
        oval(porch, "Skrūve", brass, 136 * s, -5, 18, 3, 2, 3)
    cube(porch, "Stiprinājums", teal, 0, 0, 242, 40, 17, 17, 7)
    swing = jointAt(porch, "Šūpoles", 0, 0, 234)
    seat = jointAt(swing, "Groziņš", 0, 0, -194)
    for s in (-1, 1):
        tube(seat, "Aukla", leather, [(s * 82, 7, 28), (s * 45, 55, 102), (s * 6, 0, 193)], 2.3)
        oval(seat, "Mezgls", brass, 82 * s, 7, 27, 5, 5, 6)
    lathe(
        "Pinums",
        seat,
        [
            (0.1, -13),
            (43, -13),
            (57, -9),
            (72, 1),
            (82, 17),
            (84, 24),
            (84, 27),
            (83, 30),
            (76, 30),
            (68, 11),
            (0.1, 8),
        ],
        [aqua, teal, milk],
        lambda j: 1 if j in (5, 6, 7) else 2 if j in (2, 4) else 0,
    )
    oval(seat, "Spilvens", yellow, 0, 0, 29, 76, 71, 13)

    def rock(t):
        setScene("K", 396, 122, porch)
        a = 12.8 * cos((t - 5) * pi / 30) * math.exp(-t / 105)
        turn(swing, 0, a)
        base = V((0, 0, 234)) + swing.rotation_euler.to_matrix() @ V((0, 0, -194 + 132))
        animal(
            "K",
            t,
            base.x,
            base.z - 96.6,
            0,
            -7,
            yaw=at(t, 1, 25, 15, 12, 31, -13, 50, 5, 72, 3, 88, 10, 109, 6),
            tilt=-a * 0.37 + at(t, 1, -1, 24, 7, 34, 2, 52, -8, 68, 9, 83, 12, 104, 10),
            down=at(t, 1, 0, 14, 9, 23, 1, 43, 13, 52, 5, 68, 19, 80, 16, 101, 20),
            blink=at(t, 1, 0, 14, 0.91, 20, 0.02, 36, 0.12, 44, 1, 55, 0.34, 65, 1, 109, 1),
            ear=0.24 * cos(0.18 * t) - 0.19,
            tail=-4,
            other=0.02,
            lean=a * 0.16,
        )
        cat = rig("K", "pozīcija")
        put(cat, "rotation_euler", (0, radians(a), radians(-7)))
        shade("K", -120 * sin(radians(a)), 101, 11, 0.88, 0)
        for s in (-1, 1):
            shade("A" if s < 0 else "M", s * 136, 47, 6, 1)

    mark("Šūpoles", 109, rock, (14, "Acis veras ciet"), (23, "Vēl neguļu"), (65, "Iemieg"))


def build_draugs():
    den = root("Draugi")
    linen = material("Auzu piens", (0.83, 0.665, 0.474))
    velvet = material("Samts", (0.79, 0.266, 0.165))
    oval(den, "Guļvieta", teal, 0, 8, 14, 132, 78, 16)
    oval(den, "Spilvens", aqua, 0, 0, 22, 131, 76, 14)
    oval(den, "Matracis", milk, 0, 0, 29, 117, 67, 10)
    bunny = jointAt(den, "Zaķis", -53, -36, 35)
    oval(bunny, "Vēders", linen, 0, 0, 26, 28, 21, 32)
    for s in (-1, 1):
        oval(bunny, "Kāja", linen, 19 * s, -13, 9, 13, 16, 11, 15 * s)
        oval(bunny, "Ķepa", linen, 25 * s, -1, 29, 9, 11, 17, 26 * s)
    head = jointAt(bunny, "Galva", 0, -2, 49)
    oval(head, "Galva", linen, 0, 0, 20, 36, 31, 31)
    ears = []
    for s in (-1, 1):
        ear = jointAt(head, "Auss", s * 15, 0, 43)
        oval(ear, "Auss", linen, 0, 0, 21, 10, 8, 27)
        oval(ear, "Vidus", velvet, 0, -6, 21, 6, 2.7, 21)
        ears.append(ear)
        tube(head, "Aizvērtas acis", ink, [(s * 18, -26, 20), (s * 13, -29, 18), (s * 8, -30, 20)], 1.32)
    oval(head, "Deguns", leather, 0, -31, 15, 3.8, 2, 2)
    tube(head, "Mute", ink, [(0, -30, 14), (0, -29, 11)], 0.9)

    def cuddle(t):
        setScene("D", 336, 110, den)
        angle = at(t, 1, -4, 19, 1, 34, 7, 51, 0, 64, -2, 81, 12, 92, 10, 110, 12)
        turn(head, 0, angle)
        for i, o in enumerate(ears):
            turn(o, 0, (2 * i - 1) * at(t, 1, 10, 27, 16, 36, 10, 54, 8, 78, 17, 92, 12) + 3 * sin(0.17 * t) - i * 30 * sm((t - 54) / 22))
        animal(
            "D",
            t,
            40,
            29,
            12,
            -9,
            yaw=at(t, 1, 4, 19, -24, 36, -26, 47, -2, 59, 13, 74, -8, 86, -7, 109, -3),
            down=at(t, 1, 3, 21, 21, 33, 16, 49, 6, 58, -4, 70, 6, 80, 19, 88, 14, 105, 19),
            tilt=at(t, 1, -2, 20, -11, 32, -14, 50, 2, 57, 6, 79, -22, 91, -19, 109, -22),
            lean=at(t, 1, 0, 19, -5, 44, -2, 59, 2, 79, -9, 109, -8),
            hx=at(t, 1, 0, 46, -1, 63, 0, 80, -10, 109, -9),
            hz=at(t, 1, 0, 62, 1, 80, -8),
            blink=max(blink(t, 14, 36), at(t, 44, 0, 55, 0.91, 60, 0.23, 74, 1)),
            happy=at(t, 1, 0.65, 26, 0.1, 44, 0.03, 57, 0.83, 73, 0.06),
            jaw=at(t, 1, 0.36, 24, 0, 46, 0, 56, 1, 70, 0),
            tongue=0,
            tail=-68 + 14 * sin(0.24 * t) * (1 - sm((t - 49) / 27)),
            ear=at(t, 1, 4, 26, 9, 50, -2, 58, 6, 75, -3),
        )
        shade("D", 0, 154, 10, 1.3, 1)

    mark("Draugi", 110, cuddle, (21, "Draugs guļ"), (56, "Žāva"), (80, "Plecu pie pleca"))


def build_gramata():
    library = root("Lasītava")
    cloth = material("Mīksts samts", (0.018, 0.285, 0.27))
    velour = material("Velūrs", (0.043, 0.393, 0.352))
    seat = 108
    hip = seat + 24
    arm_top = seat + 76
    arm_x = 114
    for s in [-1, 1]:
        cube(library, "Kāja", wood, 103 * s, 0, 24, 24, 125, 48, 7)
        cube(library, "Roku balsts", cloth, arm_x * s, 0, arm_top - 70, 68, 202, 140, 13)
    cube(library, "Atzveltne", cloth, 0, 75, 171, 246, 78, 224, 36)
    cube(library, "Spilvens", velour, 0, -13, seat - 24, 187, 200, 48, 22)
    cube(library, "Apmale", cloth, 0, -17, 57, 245, 180, 30, 14)
    book = jointAt(library, "Grāmata", 0, 0, 0)
    cover = material("Sarkans lins", (0.52, 0.045, 0.036))
    for s in (-1, 1):
        leaf = jointAt(book, "Sējums", 0, 0, 0)
        leaf.rotation_euler.z = radians(s * 18)
        cube(leaf, "Vāks", cover, s * 34, 0, 0, 69, 6, 104, 2.4)
        cube(leaf, "Lappuses", milk, s * 34, 9, 0, 64, 15, 99, 4)
        if s > 0:
            stamp(leaf, 33, -4, -7, 2.6, woodtop)
            cube(leaf, "Svītriņa", brass, 33, -4, 30, 48, 1, 3, 0.43)
    cube(book, "Muguriņa", cover, 0, 3, 0, 13, 16, 104, 6)
    for z in [37, -37]:
        cube(book, "Lente", brass, 0, -4, z, 12, 2, 4, 1)

    def story(t):
        setScene("MK", 703, 191, library)
        down = at(t, 1, 22, 17, 24, 32, 21, 47, 24, 57, 14, 65, 6, 77, 14, 90, 8, 103, 17, 112, 11)
        humanbody(
            "M",
            t,
            -7,
            0,
            -28,
            hip - 242,
            forward=at(t, 1, 6, 21, 5, 49, 9, 72, 5, 91, 7, 111, 6),
            yaw=at(t, 1, -9, 20, 7, 26, -8, 39, 9, 42, 5, 60, 55, 72, 58, 87, 42, 102, -8, 112, -4),
            down=down,
            tilt=at(t, 1, 4, 24, -3, 44, 1, 64, 12, 82, 9, 105, -4),
            smile=at(t, 1, 0.42, 38, 0.51, 57, 0.07, 73, 0.89, 111, 0.95),
        )
        seated_feet("M", hip)
        for s in (-1, 1):
            arm(
                "M",
                s,
                3,
                fold=-4,
                reach=-16,
                elbow=at(t, 1, -85, 24, -87, 45, -82, 68, -68, 92, -69, 109, -72),
                bend=0,
            )
        bpy.context.view_layer.update()
        a, b = [gpos("M", "Palma" + str(s), (0, 0, -15)) for s in [-1, 1]]
        place(
            book,
            (a + b) * 0.5 + V((0, -15, 17)),
            0,
            0,
            at(t, 1, -22, 27, -24, 52, -21, 69, -26, 90, -26, 108, -25),
        )
        bpy.context.view_layer.update()
        held = book.matrix_basis.to_3x3()
        for s in (-1, 1):
            # Four fingers go round the edge on to the cover, the thumb stays with the pages.
            grab("M", s, book.matrix_basis @ V((61 * s, 26, -26)), held @ V((0, at(t, 50, -0.4, 68, -0.62), 0.9)), held @ V((-s, 0.2, 0)), (0.9 * s, 0.3, -1))
        animal(
            "K",
            t,
            arm_x,
            arm_top,
            -42,
            -21,
            yaw=at(t, 1, -9, 17, 2, 24, -13, 43, -4, 58, -1, 88, 9, 111, 5),
            down=at(t, 1, 16, 19, 21, 27, 13, 41, 26, 48, 19, 61, 27, 80, 23, 106, 26),
            tilt=at(t, 1, 2, 23, -7, 44, -13, 70, -17, 111, -14),
            blink=at(t, 1, 0, 16, 0.91, 23, 0.06, 40, 1, 48, 0.67, 55, 1),
            ear=0.23 * sin(t * 0.17),
            tail=-7,
        )
        shade("K", arm_x, 34, 5, 0.62, arm_top)
        shade("B", 0, 164, 12, 1.05, 1)
        shade("M", -7, 75, 8, 0.67, 1)

    mark("Pasaka", 112, story, (27, "Otrā rinda"), (53, "Miegs"), (71, "Jau guļ"))


def build_kakao():
    tray = root("Kakao")
    table(tray, 344)
    cup = jointAt(tray, "Krūze", 58, -124, 0)
    pancake(cup, "Apakštase", teal, 0, 0, 0, 69, 6)
    lathe(
        "Krūze",
        cup,
        [(0.01, 6), (26, 6), (32, 8), (44, 22), (49, 47), (50, 66), (49, 70), (44, 70), (42, 49), (0.01, 45)],
        [aqua, teal, milk],
        lambda k: 1 if k == 1 else 2 if k in [5, 6] else 0,
    )
    tube(cup, "Osa", aqua, [(44, 0, 57), (67, 0, 58), (72, 0, 42), (57, 0, 28), (42, 0, 26)], 6)
    stamp(cup, 0, -49, 36, 1.72, milk)
    bear = jointAt(tray, "Zefīrs", 0, 0, 0)
    biscuit = material("Šokolāde", (0.16, 0.049, 0.016))
    for s in (-1, 1):
        oval(bear, "Austiņa", foam, 23 * s, 1, 21, 10, 9, 10)
        oval(bear, "Vidus", woodtop, 23 * s, -7, 21, 6, 3, 6)
        oval(bear, "Acis", ink, 13 * s, -23, 6, 3, 2, 3)
        oval(bear, "Ķepiņa", foam, 22 * s, -24, -19, 10, 9, 10)
    oval(bear, "Galva", milk, 0, 0, 0, 31, 25, 30)
    oval(bear, "Purniņš", foam, 0, -24, -4, 13, 5, 9)
    oval(bear, "Deguns", biscuit, 0, -29, -1, 5, 2, 3.8)
    tube(bear, "Smaids", ink, [(-6, -29, -5), (0, -30, -7), (6, -29, -5)], 0.9)

    # A spoon that he holds in his right fist and lets go of. Its middle lies in the hand,
    # and local -y is the end of the handle.
    spoon = jointAt(tray, "Karote", 0, 0, 0)
    tube(spoon, "Kāts", chrome, [(0, -16, 0, 1.2), (0, 0, 0), (0, 30, 0, 0.8), (0, 40, 0, 1.3)], 2.6)
    oval(spoon, "Karote", chrome, 0, 48, 0, 2.6, 12, 8)

    ELBOWS["A", -1] = lambda f: (0.4, 0.9, -0.2) if f > 60 else None  # it rests behind the table

    def cocoa(t):
        setScene("A", 363, 94, tray)
        aim = at(t, 1, 44, 34, 42, 58, 24, 104, 12)  # turned to the cup, the outer hand stirs
        actorhead(
            "A",
            t,
            -84,
            129,
            -26,
            aim,
            at(t, 1, -18, 18, 14, 34, 19, 48, 9, 62, 18, 74, 16, 88, -22, 101, -14) - 0.8 * (aim - 12),
            at(t, 1, 4, 16, 24, 28, 21, 39, 25, 49, 4, 58, 13, 70, 10, 89, 1, 98, 6, 106, 3),
            at(t, 1, 3, 15, 7, 29, 17, 40, 11, 52, -9, 70, 9, 83, 3, 99, -4),
            smile=at(t, 1, 0.6, 25, 0.03, 44, -0.15, 59, 0.28, 80, 0.97, 102, 0.84),
        )
        z = at(t, 1, 35, 14, 43, 24, 62, 33, 54, 41, 65, 52, 96, 64, 83, 73, 92, 84, 87, 96, 91, 106, 89)
        place(
            bear,
            (58, -124, z),
            at(t, 1, 0, 24, 8, 38, -8, 57, -11, 75, 9, 93, 2, 106, -3),
            at(t, 1, -6, 42, -8, 56, -17, 80, 0, 106, 3),
        )
        # Curled up at the narrow bottom of the cup.
        put(bear, "scale", (at(t, 1, 0.74, 12, 0.8, 24, 1),) * 3)
        # He stirs, bumps into something and lets go. The spoon stays in the cup, and the
        # bear pushes it aside against the rim.
        a = 2 * pi * min(t, 21) / 10.5
        stir = V((8 + 6 * cos(a), -118 - 6 * sin(a), 104))
        lean = V((-0.42 + 0.1 * cos(a), -0.05 * sin(a), 1))
        side = (0.5, 0.85, 0.1)
        slope = lean + V((at(t, 24, 0, 33, -0.42, 40, -0.3, 52, -0.46, 60, -0.42), 0, 0))
        rim = stir - lean * 34
        put(spoon, "location", rim + slope.normalized() * 34 * lean.length)
        put(spoon, "rotation_euler", V((0, -1, 0)).rotation_difference(slope).to_euler())
        # The open hand draws back with the palm down, the fingers in line with the forearm.
        ahead, palm = V((0.6, -0.75, at(t, 28, 0.35, 40, 0.05))), V((0.25, -0.2, -0.9))
        loose = ahead.cross(palm), palm
        gesture(
            "A",
            -1,
            t,
            [
                (1, stir, lean, side),
                (24, stir, lean, side),
                (30, V((-14, -140, 78)), *loose),
                (38, V((-42, -138, 42)), *loose),
                (50, None),
            ],
            (-0.4, 0.2, -1),
        )
        arm("A", 1, 6, fold=10, reach=-8, elbow=-20)

    mark("Kakao", 106, cocoa, (25, "Austiņas"), (54, "Zefīrs"), (88, "Piedāvājums"))


def build_kamoli():
    knitting = root("Trīs kamoli")
    wool = [
        material("Tirkīzs", (0.035, 0.36, 0.33)),
        material("Ķirsis", (0.68, 0.07, 0.111)),
        material("Saulīte", (0.985, 0.49, 0.032)),
    ]
    glint = [aqua, berry, yellow]
    balls = []
    for j in range(3):
        ball = jointAt(knitting, "Kamols", 0, 0, 0)
        balls.append(ball)
        oval(ball, "Dzija", wool[j], 0, 0, 0, 26, 26, 26)
        for k, ang in enumerate([(-40, 10), (28, 50), (-8, -43)]):
            wrap = jointAt(ball, "Tinis", 0, 0, 0)
            wrap.rotation_euler = (radians(ang[0]), radians(ang[1] + 35 * j), radians(38 * k))
            for r in [-13, -9, -5, -1, 3, 7, 11]:
                rad = math.sqrt((26.2 + 0.22 * k) ** 2 - r * r)
                tube(
                    wrap,
                    "Pavediens",
                    glint[j] if r in [-9, 7] else wool[j],
                    [(r, rad * cos(a * pi / 12), rad * sin(a * pi / 12)) for a in range(24)],
                    1.26,
                    True,
                )

    strands = []
    for j in (1, 2):
        strand = jointAt(knitting, "Pavediens", 0, 0, 0)
        # Slack yarn hangs in a bow; the scale across pulls it straight.
        tube(strand, "Pavediens", wool[j], [(0, -72 * u * (1 - u), 100 * u) for u in (k / 12 for k in range(13))], 1.3)
        strands.append(strand)

    def gather(t):
        setScene("K", 354, 94, knitting)
        xs = [
            at(t, 1, 16, 19, 24, 28, 21, 49, 22, 65, 21),
            at(t, 1, 97, 8, 97, 17, 78, 32, 81, 52, 77),
            at(t, 1, 146, 8, 146, 17, 133, 28, 133, 39, 110, 51, 82, 66, 53, 79, 49),
        ]
        z = at(t, 1, 28, 27, 28, 39, 149, 51, 83, 59, 103, 67, 75, 73, 83, 80, 74, 85, 76, 89, 75)
        for j, (ball, x) in enumerate(zip(balls, xs)):
            place(ball, (x, -73 if j != 2 else -76, 28 if j != 2 else z), x * 2.045 + 25 * j, 13)
            shade(["A", "B", "M"][j], x, 39, 6, 1.3 if j != 2 else 0.22, 1)
        animal(
            "K",
            t,
            -59,
            0,
            10,
            19,
            yaw=at(t, 1, -1, 17, 17, 26, 6, 35, 20, 46, 16, 57, 9, 66, 8, 82, 6, 96, -22, 105, -17),
            down=at(t, 1, 12, 23, 19, 29, 6, 38, -21, 50, 5, 58, -6, 68, 9, 77, 5, 88, 9, 98, 1, 105, 4),
            tilt=at(t, 1, 3, 22, 12, 35, -11, 53, 6, 65, -5, 83, 9, 96, -6, 108, -1),
            blink=blink(t, 28, 68, 94),
            ear=at(t, 1, 0.21, 27, -0.28, 41, 0.39, 66, -0.42, 87, 0.43, 99, 0.17),
            happy=at(t, 1, 0.2, 35, 0.12, 80, 0.48, 99, 1),
            lean=at(t, 1, 0, 22, 4, 36, -4, 69, 4, 100, 0),
            tail=-12 + 9 * sin(t * 0.154),
        )
        # The cat hauls the other two in by their yarn.
        angle = at(t, 1, 32, 7, 38, 16, -2, 20, 14, 25, 38, 31, -4, 38, 0)
        tug = straight_paw(1, balls[0].location, angle) + V((7, -7, 0))
        for j, strand in zip((1, 2), strands):
            along = balls[j].location - tug
            put(strand, "location", tug)
            put(strand, "rotation_euler", along.to_track_quat("Z", "Y").to_euler())
            put(strand, "scale", (1, at(t, 1, 0.5, 14, 0.35, 30, 0.35, 40, 0.8, 58, 1), along.length / 100))

    mark("Trīs kamoli", 109, gather, (26, "Vēl viens"), (39, "Augšā"), (80, "Piramīda"), (97, "Skatiens"))


def build_pankukas():
    kitchen = root("Pankūkas")
    table(kitchen, 332)
    plate = jointAt(kitchen, "Šķīvis", 6, -105, 0)
    spare = jointAt(kitchen, "Šķīvis", 114, -105, 0)
    spare.scale = (0.72, 0.72, 1)  # a side plate, so that both stand on the table
    for dish in (plate, spare):
        lathe(
            "Šķīvis",
            dish,
            [(0.01, 0), (46, 0), (61, 6), (62, 10), (55, 10), (47, 7), (0.01, 7)],
            [teal, aqua],
            lambda j: 1 if j > 1 else 0,
        )
    crust = material("Garozas maliņa", (0.78, 0.294, 0.063))
    crumb = material("Mīkla", (0.98, 0.606, 0.235))
    flaps = []
    for j in range(5):
        pan = jointAt(plate, "Pankūka", 0, 0, 0)
        flaps.append(pan)
        lathe(
            "Pankūka",
            pan,
            [(0.01, 0), (39, 0), (43, 2), (45, 5), (45, 11), (42, 15), (35, 16), (0.01, 16)],
            [crust, crumb],
            lambda i: int(i in (2, 3)),
        )
    for dish in (plate, spare):
        for piece in dish.children:
            piece.visible_diffuse = False  # no teal light on her sleeve
    berries = jointAt(plate, "Mellenes", 0, 0, 0)
    for j, (x, z) in enumerate([(-18, 6), (-6, 7), (-11, 18), (7, 6), (21, 6)]):
        oval(berries, "Mellene", blue, x, -9, z, 7, 7, 7)
        oval(berries, "Punkts", coal, x, -15, z + 2, 2, 1.4, 1.8)
    # One sprig: the twig joins the berries and is what she holds.
    twig = material("Zariņš", (0.2, 0.09, 0.035))
    tube(berries, "Zariņš", twig, [(-19, -5, 9), (-8, -4, 14), (6, -4, 14), (20, -5, 13), (28, -5, 19)], 1.5)
    tube(berries, "Zariņš", twig, [(-8, -4, 14), (-11, -7, 18)], 1.3)
    tube(berries, "Lapiņa", grass, [(4, -5, 13), (9, -5, 21, 2), (22, -6, 25, 0.1)], 2.3)

    def breakfast(t):
        setScene("DM", 404, 114, kitchen)
        aim = at(t, 62, 0, 74, -26, 88, -24, 102, 0)  # she turns into the throw
        actorhead(
            "M",
            t,
            62,
            168,
            -14,
            aim,
            at(t, 1, 26, 9, 24, 20, -20, 27, -16, 37, 24, 49, -20, 57, -12, 64, 20, 77, -16, 84, -10, 95, -38, 112, -34) - 0.8 * aim,
            at(t, 1, 14, 24, 20, 48, 14, 64, 20, 78, 10, 90, 6, 112, 6),
            at(t, 1, 3, 20, -6, 37, 5, 49, -5, 64, 6, 80, -4, 97, 7, 112, 5),
            smile=at(t, 1, 0.5, 72, 0.6, 90, 1),
        )
        # Mija carries the last two pancakes across between her palms, one after the other.
        moves = {1: [], -1: []}
        for i, flap in enumerate(flaps):
            f = {3: 8, 4: 37}.get(i)
            u = 1 if f is None else sm((t - f) / 13) ** 0.85
            start = V((108 + (-1) ** i * 2, 0, 7 + (4 - i) * 16))
            end = V(((-1) ** i * 2.5, 0, 7 + i * 15))
            put(flap, "location", start.lerp(end, u) + V((0, 0, 40 * sin(pi * u))))
            turn(flap, 0, 8 * sin(2 * pi * u))
            if f is None:
                continue
            for s in (1, -1):
                rim = V((6 + 46 * s, -106, 9)) + flap.location
                wide = V((6 + 66 * s, -102, 16)) + flap.location
                hold_ = (0, -0.35, 1), (-s, 0, 0)
                if i == 4:
                    moves[s].append((f - 6, wide, *hold_))
                moves[s] += [(max(1, f - 3), rim, *hold_), (f + 14, rim, *hold_), (f + 16, wide, *hold_)]
        ELBOWS["M", 1] = lambda f: (1, 0.2, -0.3) if 66 < f < 76 else None
        # A handful of berries: she picks it up, swings and tosses it onto the pancakes.
        # Her arm stays on its own side and never crosses the chest.
        rest, throw, high = V((106, -47, 1)), 82, V((0, 0, 82))
        down_ = (-0.6, -0.7, 0.35), (-0.45, 0, -0.9)
        swung = (-0.2, 0.65, 0.66), (-0.9, 0.1, -0.35)
        dish = V((6, -105, 0))
        above, beside = V((14, -5, 20)), V((26, -5, 17))
        swing_ = [(66, dish + above + rest, *down_), (72, V((130, -132, 54)), *down_), (82, V((60, -134, 116)), *swung), (88, V((80, -134, 106)), *swung)]
        moves[1] += [*swing_, (102, None)]

        def held(t):
            """The berries hang under her palm, then lie against it."""
            if t <= 66:
                return rest
            a, b = swing_[:2] if t <= 72 else swing_[1:3]
            point = between(a[1:], b[1:], (t - a[0]) / (b[0] - a[0]))[0]
            return point - dish - above.lerp(beside, sm((t - 72) / 6))

        u = cap((t - throw) / 8)
        hop = at(t, throw + 8, 0, throw + 11, 5, throw + 14, 0) if t > throw + 8 else 0
        put(berries, "location", held(min(t, throw)).lerp(high, u) + V((0, 0, 4 * 9 * u * (1 - u) + hop)))
        turn(berries, 0, 14 * sin(pi * u))
        moves[-1] += [(70, None)]
        for s in (1, -1):
            gesture("M", s, t, moves[s], (0.8 * s, 0.4, -1), 4 if t < 57 else 7)
        animal(
            "D",
            max(1, t - 10),
            -116,
            0,
            -12,
            22,
            yaw=at(t, 1, 1, 15, 15, 40, 11, 54, 10, 63, 5, 78, 11, 89, -28, 103, -18),
            down=at(t, 1, 4, 8, 6, 15, -18, 22, 8, 36, 6, 43, -20, 51, -2, 66, 6, 75, -20, 84, -8, 97, 5, 109, 0),
            tilt=at(t, 1, 6, 18, -8, 38, 10, 53, -7, 67, 2, 78, 12, 96, -10, 111, -6),
            blink=blink(t, 24, 61, 87),
            happy=at(t, 1, 0.28, 32, 0.51, 55, 0.03, 66, 0.31, 82, 0.91, 105, 0.84),
            ear=3 + 6 * sin(0.23 * t),
            tail=69 + 10 * sin(t * 0.38),
        )

    mark("Pankūkas", 112, breakfast, (12, "Ceturtā"), (42, "Piektā"), (67, "Mellenes"), (82, "Lidojums"), (94, "Vai dalīsim?"))


def build_margrietinas():
    garden = root("Septiņas margrietiņas")
    table(garden, 284)
    pot = jointAt(garden, "Pods", -58, -96, 0)
    lathe(
        "Glazūra",
        pot,
        [(0.1, 0), (32, 0), (36, 3), (41, 29), (45, 29), (46, 37), (44, 40), (38, 40), (36, 30), (0.1, 30)],
        [aqua, teal, milk, ink],
        lambda i: 3 if i > 6 else 2 if i == 3 else 1 if i in (0, 1, 4, 5, 6) else 0,
    )
    sprigs, source = [], {}
    for j, (x, z) in enumerate([(-55, 100), (-22, 82), (-42, 146), (26, 145), (-16, 123), (18, 106), (-6, 186)]):
        y = {1: -16, 4: -6, 5: -6}.get(j, j * 2)
        twig = jointAt(pot, "Kāts", 0.22 * x, y, 24)
        tube(twig, "Stublājs", grass, [(0, 0, 0), (x * 0.18 - 4, 0, (z - 42) * 0.55), (0.78 * x, 0, z - 42)], 2)
        side = 1 if x > 0 else -1
        oval(twig, "Lapa", grass, 0.16 * x + side * 7, 0, (z - 42) * 0.51, 5, 3, 14, 55 * side)
        bloom = jointAt(twig, "Zieds", 0.78 * x, 0, z - 42)
        for i in range(8):
            a = i * pi / 4
            oval(bloom, "Ziedlapiņa", foam, 11 * sin(a), 0, 11 * cos(a), 4.5, 4, 8, degrees(a))
        oval(bloom, "Viducis", yellow, 0, -3, 0, 8, 6, 8)
        sprigs.append((twig, bloom))

    can = jointAt(garden, "Lejkanna", 0, 0, 0)
    lathe("Kanna", can, [(0.1, 0), (21, 0), (23, 3), (20, 34), (17, 36), (16, 33), (0.1, 31)], [red, foam], lambda i: 1 if i in (3, 4) else 0)
    tube(can, "Snīpis", red, [(16, 0, 9, 1.25), (34, 0, 17), (51, 0, 35, 0.8)], 4)
    rose = lathe("Sietiņš", can, [(0.1, 0), (3, 0), (8.5, 7), (0.1, 8)], [foam], lambda i: 0)
    rose.location, rose.rotation_euler = (50, 0, 34), (0, radians(42), 0)
    tube(can, "Rokturis", red, [(-16, 0, 32), (-34, 0, 34), (-37, 0, 18), (-20, 0, 6)], 3.4)
    drops = [jointAt(garden, "Ūdens", 0, 0, 0) for _ in range(28)]
    water = plain("Ūdens", (0.33, 0.71, 0.93), 0.2)
    for d in drops:
        oval(d, "Lāse", water, 0, 0, 0, 1.7, 1.7, 3.4)

    ELBOWS["M", 1] = lambda f: (0.6, 0.35, -0.9)  # the elbow hangs beside the body

    def grow(t):
        setScene("M", 306, 92, garden)
        # She stands behind the flowers. The can waits on her left, beside the pot.
        actorhead(
            "M",
            t,
            26,
            133,
            -26,
            -8,
            at(t, 1, 24, 6, 20, 14, -16, 32, -22, 41, -2, 50, 2, 57, -16, 70, -26, 79, 12, 86, 8, 97, -16, 107, 6, 115, 4),
            at(t, 1, 15, 7, 6, 15, 9, 31, 10, 43, 4, 52, 12, 63, 12, 72, -12, 80, 14, 88, 8, 97, -8, 106, 3, 115, 0),
            at(t, 1, 1, 17, -9, 31, 4, 45, 9, 55, -5, 70, 12, 88, -6, 101, 8, 115, 3),
            smile=at(t, 1, 0.3, 31, 0.74, 45, 0.3, 59, 0.15, 74, 0.8, 98, 1),
        )
        for j, (twig, bloom) in enumerate(sprigs):
            k = t - [32, 22, 28, 17, 24, 13, 62][j]
            h = at(k, 0, 0.002, 14, 1.05, 19, 0.98, 24, 1)
            size = at(k, 7, 0.001, 15, 1.11, 21, 0.98, 25, 1) * (1.23 if j == 6 else 0.91)
            put(twig, "scale", (min(1, h**0.6), 1, h))  # stay inside the pot until above its rim
            turn(twig, 0, (-1) ** j * at(k, 0, -4, 13, 2, 21, -2, 32, 1, 44, 0) + 0.65 * sin(0.15 * t + j))
            put(bloom, "scale", (size,) * 3)
            turn(
                bloom,
                at(k, 7, 64, 16, -14, 23, 3, 29, 0),
                at(k, 8, -35, 19, 5, 28, 0),
                at(k, 7, 32, 21, -3, 29, 0, 34, -27, 44, -13) if j == 6 else 0,
            )
        # She lifts the can, waters the pot and puts the can down again. Her elbow
        # stays at her side and the forearm runs on into the hand.
        tilt = at(t, 1, 0, 6, 2, 12, 23, 16, 20, 30, 22, 37, 0, 41, -4, 47, 0, 52, 22, 57, 25, 66, 22, 73, 0, 82, 0)
        spot = V(
            (
                at(t, 1, 68, 5, 68, 12, 30, 27, 28, 33, 70, 50, 74, 57, 34, 65, 33, 71, 74, 82, 68),
                -104,
                at(t, 1, 0, 6, 26, 12, 34, 17, 32, 28, 33, 35, 26, 42, 23, 48, 27, 55, 36, 65, 33, 72, 21, 82, 0),
            )
        )
        place(can, spot, tilt, 180)
        bpy.context.view_layer.update()
        spin = can.matrix_basis.to_3x3()
        grip = can.matrix_basis @ V((-37, 0, 20))
        inwards = (-0.8, 0.5, 0)
        beats = [
            (84, grip, spin @ V((0, 0, 1)), inwards),
            (90, V((116, -94, 42)), (-0.2, -0.3, 1), inwards),
            (102, None),
        ]
        gesture("M", 1, t, beats, (0.5, 0.5, -1))
        # The other hand keeps the pot steady by its far rim, and lets go to greet the last flower.
        slide = at(t, 1, 0, 14, 1, 40, 0.2, 56, 1, 76, 0)
        on_rim = V((-92 + 5 * slide, -68 - 6 * slide, 43)), V((0.6, -0.8, 0)), V((0, -0.1, -1))
        wow = on_rim[0] + V((-10, -8, 26)), on_rim[1], V((0.25, -0.6, -0.8))
        gesture("M", -1, t, [(1, *on_rim), (72, *on_rim), (80, *wow), (88, *wow), (97, *on_rim), (119, *on_rim)], (-0.9, 0.3, -0.5), 4)
        for i, d in enumerate(drops):
            born = 11 + i * 0.95 if i < 18 else 55 + (i - 18) * 0.9
            age = t - born
            out = 0 <= age <= 12 and tilt > 13
            if 0 <= age < 1:
                source[i] = can.matrix_basis @ V((56, (i * 7 % 5 - 2) * 2.2, 38 + (i * 3 % 5 - 2)))
            if out and i in source:
                place(d, source[i] + V((-1.5 * age, 0, -0.55 * age - 0.42 * age * age)), 0)
            put(d, "scale", (1.0 if out and i in source else 0.001,) * 3)

    mark("Margrietiņas", 119, grow, (15, "Zied!"), (56, "Saskaiti ziedus"), (75, "Septītā"), (99, "Pagrieziens"))


def build_cipari():
    counter = root("Divi cipari")
    table(counter, 345)
    cube(counter, "Paliktnis", wood, 0, -107, 5, 157, 49, 10, 5)
    for s in (-1, 1):
        cube(counter, "Sāns", woodtop, s * 72, -108, 28, 8, 18, 53, 4)
    cube(counter, "Ass", brass, 0, -108, 49, 168, 6, 6, 3)
    cranks = []
    for s in (-1, 1):
        crank = jointAt(counter, "Kloķis", s * 83, -108, 49)
        cube(crank, "Plecs", brass, 0, 0, 8, 6, 9, 27, 3)
        cube(crank, "Rokturis", red, s * 15, 0, 17, 29, 8, 8, 4)
        cranks.append(crank)
    cards = []
    for j, (x, n) in enumerate([(-34, None), (-34, 1), (34, 9), (34, 0)]):
        card = jointAt(counter, "Plāksne", x, -109, 49)
        cards.append(card)
        cube(card, "Skaitītājs", teal if j % 2 == 0 else aqua, 0, 0, 0, 63, 8, 74, 4)
        if n == 0:
            tube(
                card,
                "Nulle",
                foam,
                [(15 * cos(k * pi / 16), -5, 23 * sin(k * pi / 16)) for k in range(32)],
                4.8,
                True,
            )
        elif n == 1:
            tube(card, "Viens", foam, [(-10, -5, 13), (2, -5, 23), (3, -5, 22), (3, -5, -22)], 5)
            cube(card, "Pēdiņa", foam, 2, -5, -22, 31, 9, 9, 4)
        elif n == 9:
            hoop(card, "Deviņi", foam, 14, 4.7, 9, -5)
            tube(card, "Kājiņa", foam, [(14, -5, 9), (13, -5, 0), (7, -5, -14), (-6, -5, -24)], 4.7)

    def count(t):
        setScene("AM", 380, 105, counter)
        actorhead(
            "A",
            t,
            -74,
            147,
            2,
            14,
            at(t, 1, -17, 13, 22, 25, 26, 34, 7, 48, -10, 57, -15, 73, 3, 87, 27, 105, 19),
            at(t, 1, 1, 14, 11, 26, 9, 38, 26, 52, 21, 66, 9, 79, 21, 91, 5, 104, 10),
            at(t, 1, 1, 17, 7, 30, 4, 43, -5, 57, -16, 69, 2, 81, 6, 103, -6),
            smile=at(t, 1, 0.48, 30, 0.76, 51, -0.14, 74, 0.81, 88, 1),
        )
        actorhead(
            "M",
            t,
            77,
            129,
            -14,
            -13,
            at(t, 1, 3, 16, -25, 26, -18, 36, 13, 48, 18, 62, -17, 75, -6, 86, -23, 106, 11),
            at(t, 1, 17, 17, -6, 25, -2, 38, 22, 53, 17, 60, -11, 75, 20, 90, -7, 106, 1),
            at(t, 1, -3, 20, -7, 34, 4, 47, 18, 60, -13, 69, 4, 82, 8, 95, -5, 110, 2),
            smile=at(t, 1, 0.52, 29, 0.92, 48, -0.17, 64, 0.28, 80, 1),
        )
        for j, card in enumerate(cards):
            k = t - (66 if j < 2 else 39)
            active = (k >= 0) == bool(j % 2)
            put(card, "scale", (1 if active else 0.0001,) * 3)
            turn(card, at(k, 0, -90, 7, 12, 12, -4, 18, 0) if j % 2 else at(k, -10, 0, 0, 90))
        # Each of them turns the crank on their own side, away from the numbers.
        for c, s, crank, k in (("A", -1, cranks[0], t - 66), ("M", 1, cranks[1], t - 39)):
            a = radians(at(k, -16, 0, -8, 70, 2, 270, 10, 360))
            put(crank, "rotation_euler", (a, 0, 0))
            bar = V((98 * s, -108 - 17 * sin(a), 49 + 17 * cos(a)))
            # From behind and below: the fingers go on from the forearm and close over the bar.
            across, grip = (-s, 0, 0), (0, -0.62, -0.78)
            # The hand comes up and goes down in front of a low elbow, with the thumb on top.
            lift = gpos(c, "Sleeve" + str(s)) + V((0, -96, -26)), (0, 0.35, 0.94), (-s, 0, 0)
            gesture(
                c,
                s,
                k,
                [
                    *([(-46, None), (-37, *lift), (-28, V((100 * s, -86, 52)), across, grip)] if c == "A" else []),
                    (-20, bar, across, grip),
                    (13, bar, across, grip),
                    (20, V((101 * s, -82, 50)), across, grip),
                    (27, *lift),
                    (37, None),
                ],
                (0.2 * s, 0.6, -0.8),
            )
            arm(c, -s, 6, fold=10, reach=-8, elbow=-20)

    mark("Divi cipari", 112, count, (16, "Gatavs?"), (39, "Nulle?"), (66, "Viens"), (91, "Desmit!"))


def build_spogulis():
    desk = root("Divi kaķi")
    table(desk, 330)
    mirror = jointAt(desk, "Spogulis", 14, -132, 0)
    lathe("Pamatne", mirror, [(0.01, 0), (30, 0), (32, 2), (32, 5), (28, 8), (11, 10), (8, 15), (0.01, 15)], [woodtop], lambda j: 0)
    high, size = 70, 51
    ring = [(size * cos(k * pi / 24), 0, high + size * sin(k * pi / 24)) for k in range(48)]
    tube(mirror, "Rāmis", woodtop, ring, 5, True)
    back = pancake(mirror, "Mugura", wood, 0, 6, high, size, 4)
    back.rotation_euler.x = pi / 2
    silver = bpy.data.materials.new("Spoguļa stikls")
    silver.use_nodes = True
    shine = silver.node_tree.nodes.get("Principled BSDF")
    for name, value in (("Base Color", (0.93, 0.96, 0.97, 1)), ("Metallic", 1), ("Roughness", 0.02)):
        shine.inputs[name].default_value = value
    newmesh("Stikls", mirror, [(x * 0.97, -1, high + (z - high) * 0.97) for x, _, z in ring], [tuple(range(48))], [silver])
    # What the glass shows behind the cat. Only the mirror sees it.
    wall = bpy.data.materials.new("Istaba spogulī")
    wall.use_nodes = True
    tree = wall.node_tree
    glow = tree.nodes.new("ShaderNodeEmission")
    glow.inputs[0].default_value = (0.36, 0.68, 0.66, 1)
    tree.links.new(glow.outputs[0], tree.nodes.get("Material Output").inputs[0])
    far = [(-520, 700), (-520, -1400), (1200, -1400)]
    room = newmesh("Istaba", desk, [(x, y, z) for x, y in far for z in (-500, 900)], [(0, 1, 3, 2), (2, 3, 5, 4)], [wall])
    room.visible_camera = room.visible_diffuse = room.visible_shadow = False

    def meet(t):
        setScene("MK", 344, 92, desk)
        actorhead(
            "M",
            t,
            at(t, 1, 108, 22, 104, 60, 104, 74, 107, 118, 105),
            136,
            -34,
            at(t, 1, -16, 24, -24, 60, -26, 80, -18, 118, -20),
            yaw=at(t, 1, -14, 12, -10, 22, -30, 40, -34, 58, -30, 70, -36, 84, -24, 100, -32, 118, -26),
            down=at(t, 1, 14, 16, 18, 30, 10, 48, 13, 58, 16, 66, 4, 78, 9, 94, 12, 108, 7, 118, 8),
            tilt=at(t, 1, 2, 20, -4, 36, 5, 54, 8, 66, -6, 78, -3, 92, -9, 108, -4, 118, -7),
            smile=at(t, 1, 0.6, 26, 0.4, 50, 0.3, 58, 0.45, 66, 1, 84, 0.75, 100, 1),
            blink=blink(t, 21, 47, 76, 104),
        )
        # Her hand turns the mirror towards the cat and keeps it steady.
        put(mirror, "rotation_euler", (0, 0, radians(at(t, 1, 4, 5, 2, 20, -56, 25, -52, 60, -53, 63, -56, 68, -53))))
        tilt = at(t, 1, 0, 14, 4, 20, 3, 27, -13, 33, -14, 41, 13, 47, 13, 56, 3, 62, 3, 65, -8, 74, -3, 86, 9, 96, 13, 107, 9, 118, 12)
        animal(
            "K",
            t,
            at(t, 1, -66, 46, -67, 57, -63, 62, -63, 65, -77, 72, -74, 84, -74, 94, -71, 118, -71),
            -15,
            -114,
            at(t, 1, 26, 18, 30, 28, 54, 118, 54),
            yaw=at(t, 1, -10, 12, 4, 22, 12, 30, 4, 44, 4, 57, 0, 62, 0, 66, -2, 73, -4, 77, -26, 84, -24, 92, -4, 118, -8),
            down=at(t, 1, 2, 14, -4, 24, 1, 34, -3, 46, 4, 57, 8, 61, 8, 65, -9, 72, 2, 78, -8, 86, -4, 95, 3, 118, 4),
            tilt=tilt,
            lean=at(t, 1, 0, 24, 2, 44, 2, 57, 8, 61, 8, 65, -9, 74, 0, 86, 0, 96, 6, 106, 4, 118, 6),
            hx=at(t, 1, 0, 44, 0, 57, 5, 61, 5, 65, -4, 73, 0, 86, 0, 96, 3, 118, 3),
            happy=at(t, 1, 0.3, 22, 0, 60, 0.1, 74, 0.1, 82, 0.7, 98, 1),
            blink=max(blink(t, 16, 36, 66, 80), at(t, 94, 0, 99, 1, 113, 1, 118, 0.2)),
            ear=at(t, 1, 0, 22, 0.5, 44, 0.3, 57, -0.1, 61, 0, 65, -0.9, 74, 0.3, 118, 0),
            up=at(t, 1, 0.4, 24, 0.1, 57, 0, 78, 0.9, 88, 0.6, 118, 0.1),
            brow=at(t, 1, 0.3, 26, 0.9, 58, 0.7, 66, 1, 82, 0.4),
        )
        scaled("K", 0.84)
        bpy.context.view_layer.update()
        edge = mirror.matrix_world @ V((size * cos(0.15), 0, high - size * sin(0.15)))
        # The fingers close round the frame from behind and follow it as it turns.
        inward = mirror.matrix_world.to_3x3() @ V((-1, 0, 0))
        gesture("M", 1, 1, [(1, edge, (0, 0, 1), inward)], (0.8, 0.4, -1))

    mark("Divi kaķi", 118, meet, (22, "Kas tas?"), (57, "Purns pie purna"), (64, "Jūs esat divi"), (95, "Draugi"))


def build_domino():
    game = root("Divdesmit kauliņi")
    table(game, 462)
    count, first, step, tall, thick = 20, -166, 14.6, 42, 7
    paints = [red, yellow, aqua, foam, blue]
    tiles = []
    for i in range(count):
        # The pivot is the lower edge on the side it falls towards.
        tile = jointAt(game, "Kauliņš", first + step * i + thick / 2, -146, 0)
        cube(tile, "Kauliņš", brass if i == count - 1 else paints[i % 5], -thick / 2, 0, tall / 2, thick, 23, tall, 1.6)
        tiles.append(tile)

    def leaning(lead):
        """How far a tile falls before it meets the next one, which has fallen by `lead`."""
        a, b = 0.0, pi / 2
        for _ in range(22):
            m = (a + b) / 2
            tip = V((tall * sin(m) - step, 0, tall * cos(m)))
            along, over = tip.x * sin(lead) + tip.z * cos(lead), tip.x * cos(lead) - tip.z * sin(lead)
            inside = over > -thick and 0 < along < tall
            top = V((step + tall * sin(lead) - thick * cos(lead), 0, tall * cos(lead) + thick * sin(lead)))
            under = top.x * cos(m) - top.z * sin(m) < 0 and 0 < top.x * sin(m) + top.z * cos(m) < tall
            a, b = (a, m) if inside or under else (m, b)
        return a

    touch = leaning(0)

    def topple(t):
        setScene("AMK", 502, 121, game)
        # The wave starts slowly, races along and nearly stops at the end.
        wave = at(t, 15, 0, 19, 0.7, 26, 3, 34, 7.5, 43, 13, 50, 16, 57, 17.4, 63, 18.2, 68, 18.96)
        last = radians(at(t, 66, 0, 69, 5.5, 72, -2.5, 75, 1.8, 78, 0, 92, 0, 95, 10, 101, 84, 103, 90, 106, 86, 109, 90))
        angles = [0.0] * count
        angles[-1] = last
        lead = min(int(wave), count - 2)
        if t < 92:
            angles[lead] = min(touch, (wave - lead) * touch / 0.96)
        else:
            lead, angles[lead] = count - 2, leaning(max(0, last))
        for i in range(lead - 1, -1, -1):
            angles[i] = leaning(max(0, angles[i + 1]))
        for tile, a in zip(tiles, angles):
            put(tile, "rotation_euler", (0, a, 0))
        eye = at(t, 1, -25, 14, -26, 22, -22, 34, -6, 44, 10, 54, 20, 68, 25, 118, 25)
        actorhead(
            "A",
            t,
            -112,
            182,
            -34,
            at(t, 1, 2, 30, 6, 60, 14, 118, 12),
            yaw=at(t, 1, -16, 12, -18, 24, -12, 36, 6, 48, 20, 66, 30, 86, 28, 104, 24, 118, 14, 130, 6),
            down=at(t, 1, 20, 14, 23, 28, 21, 50, 14, 66, 15, 73, 8, 86, 13, 103, 10, 110, -5, 130, 3),
            tilt=at(t, 1, -4, 14, -7, 34, 2, 56, 7, 74, -6, 88, 4, 106, 0, 118, 8, 130, 4),
            smile=at(t, 1, 0.35, 16, 0.15, 36, 0.8, 58, 0.5, 76, -0.1, 92, 0.05, 104, 1),
            blink=blink(t, 9, 74, 88, 116),
        )
        actorhead(
            "M",
            t,
            40,
            160,
            -34,
            at(t, 1, -14, 40, -6, 70, 8, 130, 4),
            yaw=at(t, 1, -28, 20, -30, 34, -20, 46, 2, 58, 18, 70, 24, 80, 4, 90, 24, 104, 22, 116, -12, 130, -6),
            down=at(t, 1, 12, 20, 16, 40, 20, 60, 18, 70, 20, 80, 6, 90, 17, 103, 15, 109, -8, 130, 0),
            tilt=at(t, 1, 5, 20, 2, 40, -4, 62, -8, 80, 9, 92, -3, 108, 4, 120, -8, 130, -5),
            smile=at(t, 1, 0.6, 18, 0.4, 44, 0.9, 64, 0.35, 78, 0, 92, 0.1, 103, 1),
            blink=blink(t, 16, 72, 95),
        )
        animal(
            "K",
            t,
            170,
            -21,
            -124,
            -18,
            yaw=at(t, 1, -16, 24, -26, 44, -24, 62, -22, 78, -2, 86, -20, 96, -26, 110, -12, 130, -4),
            down=at(t, 1, 0, 24, 2, 44, 6, 62, 14, 72, 15, 79, -4, 88, 15, 98, 17, 108, 2, 130, -4),
            tilt=at(t, 1, 4, 30, -4, 56, 5, 74, -6, 90, 5, 104, 0, 118, -9, 130, -4),
            lean=at(t, 1, 0, 60, 0, 80, 2, 94, -7, 102, -4, 112, 0),
            happy=at(t, 1, 0.3, 56, 0.1, 78, 0.1, 100, 0.5, 112, 1),
            blink=blink(t, 30, 79, 114),
            ear=at(t, 1, 0, 40, 0.4, 66, -0.4, 84, 0.2, 130, 0),
            gaze=at(t, 1, -0.9, 76, -0.8, 80, 0, 86, -0.9, 110, -0.2),
        )
        scaled("K", 0.8)
        bpy.context.view_layer.update()
        # The cat hooks a paw over the last tile and pulls it towards itself.
        over = tiles[-1].matrix_world @ V((-thick * 0.6, -8, tall - 6))
        ready = V((first + step * (count - 1) + 16, -154, tall + 20))
        swing = ready.lerp(over, at(t, 83, 0, 91, 1))
        paw("K", -1, swing, at(t, 77, 0, 84, 1, 99, 1, 107, 0), (-0.3, 0.35, -1))
        # The forearm lies low and points forward, and the side of the index finger pushes.
        flick, side_on = V((first - thick / 2 - 5, -134, 34)), ((0, -0.25, 1), (1, 0, 0))
        elbow = gpos("A", "Sleeve-1") + V((-20, -30, -50))
        # At the end the fist goes up twice around an elbow that stays beside the body.
        up_ = ((0.35, 0.55, 0.6), (0.9, -0.45, 0))
        gesture(
            "A",
            -1,
            t,
            [
                (1, flick + V((-24, 6, 10)), *side_on),
                (9, flick + V((-20, 4, 7)), *side_on),
                (15, flick, *side_on),
                (20, flick + V((10, 0, -2)), *side_on),
                (28, flick + V((-14, 12, 4)), *side_on),
                (42, None),
                (92, None),
                (100, elbow + V((4, -58, 26)), (0, 0.35, 0.94), (1, 0, 0)),
                (105, elbow + V((-6, -20, 69)), *up_),
                (109, elbow + V((-3, -42, 50)), *up_),
                (113, elbow + V((-8, -18, 70)), *up_),
                (118, elbow + V((-6, -28, 65)), *up_),
                (130, elbow + V((-6, -32, 61)), *up_),
            ],
            (-0.3, 0.1, -1),
        )
        gesture(
            "M",
            1,
            t,
            [
                (58, None),
                (73, V((100, -104, 80)), (-0.4, 0.3, 1), (-1, 0.2, 0)),
                (98, V((100, -104, 78)), (-0.4, 0.3, 1), (-1, 0.2, 0)),
                (107, V((114, -86, 206)), (-1, 0, 0.3), (0, -1, 0)),
                (113, V((106, -86, 200)), (-1, 0, 0.6), (0, -1, 0)),
                (120, V((120, -86, 204)), (-1, 0, 0.1), (0, -1, 0)),
                (130, V((112, -86, 202)), (-1, 0, 0.3), (0, -1, 0)),
            ],
            (0.8, 0.2, -1),
        )
        arm("A", 1, 6, fold=10, reach=-8, elbow=-20)
        arm("M", -1, 6, fold=10, reach=-8, elbow=-20)

    mark("Divdesmit kauliņi", 130, topple, (15, "Pirmais"), (68, "Un pēdējais?"), (93, "Ķepa"), (103, "Divdesmit!"))


def build_mozaika():
    wall = root("Pieci reiz pieci")
    table(wall, 470)
    board = jointAt(wall, "Dēlis", 0, -114, 0)
    size, gap = 25, 1.6
    pitch = size + gap
    span_ = 5 * pitch + 12
    cube(board, "Pamatne", wood, 0, 4, 4, span_ + 18, 34, 8, 3)
    cube(board, "Rāmis", woodtop, 0, 5, 8 + span_ / 2, span_, 8, span_, 4)
    cube(board, "Fons", ink, 0, 1.4, 8 + span_ / 2, span_ - 10, 4, span_ - 10, 2)
    heart = [".X.X.", "XXXXX", "XXXXX", ".XXX.", "..X.."]

    def spot_(col, row):
        return V(((col - 2) * pitch, -116, 8 + span_ / 2 + (2 - row) * pitch))

    tiles = {}
    for row in range(5):
        for col in range(5):
            tile = jointAt(wall, "Flīze", 0, 0, 0)
            color = (red if (row + col) % 2 else berry) if heart[row][col] == "X" else (aqua if (row + col) % 2 else teal)
            cube(tile, "Flīze", color, 0, 0, 0, size, 6, size, 3)
            put(tile, "location", spot_(col, row))
            tile.location = spot_(col, row)
            tiles[col, row] = tile
    left, right, final = tiles[0, 2], tiles[4, 1], tiles[3, 1]

    # Both work with the outer arm, so they turn towards the board and no sleeve hides a face.
    def lay(t):
        setScene("AMK", 516, 126, wall)
        ta = at(t, 1, 44, 24, 42, 40, 26, 76, 24, 92, 12, 126, 16)
        tm = at(t, 1, -40, 26, -42, 40, -22, 54, 24, 61, 22, 77, -44, 86, -42, 104, 2, 126, -4)
        actorhead(
            "A",
            t,
            -122,
            184,
            -56,
            ta,
            yaw=at(t, 1, 20, 14, 22, 24, 26, 34, -20, 46, -24, 56, 4, 66, 28, 84, 26, 98, 30, 126, 16) - 0.8 * (ta - 14),
            down=at(t, 1, 14, 14, 18, 24, 14, 36, 22, 48, 20, 58, 6, 70, 12, 82, 14, 94, -4, 126, 2),
            tilt=at(t, 1, 3, 16, -4, 30, 5, 46, -8, 60, 4, 76, 8, 94, -5, 110, 6, 126, 3),
            smile=at(t, 1, 0.6, 24, 0.5, 38, -0.1, 58, 0, 72, 0.6, 84, 1),
            blink=blink(t, 20, 40, 63, 88, 112),
        )
        actorhead(
            "M",
            t,
            120,
            162,
            -62,
            tm,
            yaw=at(t, 1, -10, 12, -22, 26, -24, 36, 18, 42, 20, 50, 36, 61, 34, 72, -26, 90, -28, 101, 34, 112, 30, 126, 12) - 0.8 * (tm + 14),
            down=at(t, 1, 4, 12, 12, 26, 13, 36, 2, 44, 0, 50, 18, 62, 16, 74, 14, 88, 8, 101, 17, 113, 14, 126, 4),
            tilt=at(t, 1, -5, 16, 4, 28, -3, 40, 9, 52, -6, 66, -4, 82, -7, 98, 6, 114, -6, 126, -3),
            smile=at(t, 1, 0.7, 24, 0.5, 38, 0, 48, 0.1, 55, 0.95, 74, 0.6, 86, 1),
            blink=blink(t, 32, 48, 80, 106),
        )
        animal(
            "K",
            t,
            196,
            -36,
            -132,
            -16,
            yaw=at(t, 1, -8, 20, -14, 34, 4, 46, 0, 56, 0, 66, -12, 86, -24, 104, -18, 126, 0),
            down=at(t, 1, 0, 30, 1, 48, -2, 58, -4, 66, -14, 80, -8, 96, -12, 126, -2),
            tilt=at(t, 1, 0, 14, 3, 28, -3, 44, 2, 56, 0, 66, -8, 76, 9, 90, -4, 112, 6, 126, 3),
            happy=at(t, 1, 0.1, 50, 0, 62, 0.4, 88, 1),
            blink=blink(t, 16, 38, 41, 67, 100),
            up=at(t, 1, 0.9, 20, 0.2, 34, 1, 56, 1, 70, 0.6, 90, 0.4),
            gaze=at(t, 1, 0, 14, -0.7, 26, 0.7, 40, 0, 60, 0, 76, -0.8, 126, 0),
            ear=0,
        )
        scaled("K", 0.66)
        bpy.context.view_layer.update()
        crown = rig("K", "galva").matrix_world
        # The last tile has been on the cat's head all along.
        perch = crown @ V((0, -20, 62))
        lean_ = Quaternion((1, 0, 0), radians(-14))
        hole = spot_(3, 1)
        # A tile leans on the palm. She turns with it, so the hand comes round from
        # behind the tile to the front of the board without letting go.
        hold = {
            "A": (V((-19, 0, -6)), V((-0.35, -0.1, 0.93)), V((0.1, 1, 0.1))),
            "M": (V((19, 0, -6)), V((0.35, -0.1, 0.93)), V((-0.1, 1, 0.1))),
        }

        def held(c, tile, off=(0, 0, 0), turn=Quaternion()):
            point, thumb, palm = hold[c]
            return V(tile) + turn @ point + V(off), turn @ thumb, turn @ palm

        carry = Quaternion((0, 0, 1), radians(at(t, 61, 158, 78, 0)))
        # On the way the fingers point up along the forearm, and the tile tips with them.
        carry = carry @ Quaternion((0, 1, 0), radians(at(t, 61, 0, 69, 44, 74, 42, 83, 0)))
        rest_ = crown.to_quaternion() @ lean_
        if t < 59:
            put(final, "location", perch)
            put(final, "rotation_euler", rest_.to_euler())
        else:
            k = at(t, 59, 0, 77, 1)
            path = perch.lerp(hole + V((0, -16, 0)), k) + V((0, -34, 6)) * 4 * k * (1 - k) * 0.7
            put(final, "location", path.lerp(hole, at(t, 78, 0, 83, 1)))
            # Both faces of a tile are alike: half a turn brings it back to where it started.
            side = carry @ Quaternion((0, 0, 1), pi) if t < 70 else carry
            side = rest_.slerp(side, at(t, 59, 0, 65, 1)) if t < 70 else side
            put(final, "rotation_euler", side.to_euler())
        if t <= 14:
            put(left, "location", spot_(0, 2) + V((at(t, 1, -26, 11, 0), at(t, 9, -15, 14, 0), at(t, 1, 24, 11, 0))))
        else:
            put(left, "location", spot_(0, 2))
        if t <= 25:
            put(right, "location", spot_(4, 1) + V((at(t, 1, 34, 21, 0), at(t, 20, -15, 25, 0), at(t, 1, -34, 10, 14, 21, 0))))
        else:
            put(right, "location", spot_(4, 1))
        # The upper arm hangs and only the forearm swings, so the elbow is the pivot of the wave.
        pivot = gpos("A", "Sleeve-1") + V((-24, -30, -50))

        def hello(turn, k=1.0):
            a = radians(turn)
            up = V((sin(a), -0.22, cos(a)))
            thumb = V((cos(a), 0, -sin(a)))
            return pivot + up * 72 * k, thumb, up.cross(thumb) * -1

        gesture(
            "A",
            -1,
            t,
            [
                (1, *held("A", left.location if t <= 17 else spot_(0, 2))),
                (17, *held("A", left.location if t <= 17 else spot_(0, 2))),
                (24, *held("A", spot_(0, 2), (-26, -26, -8))),
                (39, None),
                (70, None),
                (79, pivot + V((6, -62, 22)), (0, 0.35, 0.94), (1, 0, 0)),
                (87, *hello(-20)),
                (91, *hello(8)),
                (95, *hello(-22)),
                (100, *hello(9)),
                (106, *hello(-17)),
                (112, *hello(-4)),
                (119, pivot + V((6, -58, 14)), (0, 0.35, 0.94), (1, 0, 0)),
                (126, None),
            ],
            (-0.3, 0.1, -1),
        )
        # The cat sits on her outer side. She turns to it, takes the tile and turns back.
        taken = held("M", final.location if t >= 48 else perch, turn=carry)
        gesture(
            "M",
            1,
            t,
            [
                (1, *held("M", right.location if t <= 28 else spot_(4, 1))),
                (27, *held("M", right.location if t <= 28 else spot_(4, 1))),
                (33, *held("M", spot_(4, 1), (24, -24, -10))),
                (43, None),
                (46, None),
                (57, *taken),
                (85, *taken),
                (91, *held("M", spot_(3, 1), (30, -26, -4))),
                (104, None),
            ],
            (0.3, 0.1, -1),
        )
        arm("A", 1, 6, fold=10, reach=-8, elbow=-20)
        arm("M", -1, 6, fold=10, reach=-8, elbow=-20)

    mark("Pieci reiz pieci", 126, lay, (25, "Kur pēdējā?"), (50, "Kaķim uz galvas"), (84, "Divdesmit pieci"), (100, "Urā"))


def build_lade():
    cave = root("Dārgumu lāde")
    table(cave, 470)
    chest = jointAt(cave, "Lāde", 0, -138, 0)
    wide, deep, high = 146, 58, 54
    cube(chest, "Priekša", wood, 0, -deep / 2, high / 2, wide, 9, high, 3)
    cube(chest, "Aizmugure", wood, 0, deep / 2, high / 2, wide, 9, high, 3)
    for s in (-1, 1):
        cube(chest, "Sāns", wood, s * (wide / 2 - 4), 0, high / 2, 9, deep, high, 3)
        cube(chest, "Stūris", brass, s * (wide / 2 - 8), -deep / 2 - 2, high / 2, 17, 9, high + 3, 3)
    cube(chest, "Josla", brass, 0, -deep / 2 - 2, 7, wide + 3, 8, 11, 3)
    cube(chest, "Slēdzene", brass, 0, -deep / 2 - 4, high - 15, 27, 6, 25, 5)
    oval(chest, "Atslēgas caurums", ink, 0, -deep / 2 - 7.4, high - 13, 3.6, 1.4, 3.6)
    cube(chest, "Atslēgas caurums", ink, 0, -deep / 2 - 7.4, high - 19, 3.4, 1.8, 9, 1)
    rng = random.Random(40)
    for i in range(46):
        x, y = rng.uniform(-57, 57), rng.uniform(-19, 17)
        o = jointAt(chest, "Monēta", x, y, high - 13 + 9 * (1 - (x / 62) ** 2) + rng.uniform(-3, 3))
        o.rotation_euler = (rng.uniform(-0.9, 0.9), rng.uniform(-0.7, 0.7), 0)
        lathe("Monēta", o, [(0.01, 0), (8.6, 0), (9.4, 1), (9.4, 2.4), (8.6, 3.2), (7, 2.6), (0.01, 2.6)], [yellow if i % 3 else brass], lambda j: 0)
    lid = jointAt(chest, "Vāks", 0, deep / 2, high)
    arch = [(-deep / 2 + (deep / 2 + 3) * cos(k * pi / 14), 20 * sin(k * pi / 14)) for k in range(15)]
    inner = [(-deep / 2 + (deep / 2 - 5) * cos(k * pi / 14), 14 * sin(k * pi / 14)) for k in range(15)]

    def shell(name, x0, x1, grow, m):
        ring = [(y - (-deep / 2)) * grow + (-deep / 2) for y, _ in arch]
        outer = list(zip(ring, [z * grow for _, z in arch]))
        section = outer + inner[::-1]
        n = len(section)
        verts = [(x, y, z) for x in (x0, x1) for y, z in section]
        faces = [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)]
        faces += [(k, n - 1 - k, n - 2 - k, k + 1) for k in range(14)]
        faces += [(n + k + 1, 2 * n - 2 - k, 2 * n - 1 - k, n + k) for k in range(14)]
        o = newmesh(name, lid, verts, faces, [m])
        for f in o.data.polygons:
            f.use_smooth = False
        return o

    shell("Vāks", -wide / 2, wide / 2, 1, wood)
    for x in (-wide / 2 + 8, wide / 2 - 8, 0):
        shell("Josla", x - 8, x + 8, 1.06, brass)
    for s in (-1, 1):
        cap_ = [(s * (wide / 2 - 5), y, z) for y, z in inner]
        newmesh("Gals", lid, cap_, [tuple(range(15))], [wood])
        # A handle for each of them on the end of the lid. The bar runs across the forearm that comes
        # from the side, so the fingers close around it and the wrist stays straight.
        side = s * wide / 2
        tube(lid, "Rokturis", brass, [(side, -51, 6), (side + s * 17, -51, 6), (side + s * 17, -17, 6), (side, -17, 6)], 2.7)
        for y in (-51, -17):
            oval(lid, "Rozete", brass, side, y, 6, 2.4, 6, 6)
    crown = jointAt(cave, "Kronis", 0, 0, 0)
    hoop_ = [(24 * cos(k * pi / 16), 24 * sin(k * pi / 16), 0) for k in range(32)]
    tube(crown, "Loks", yellow, hoop_, 4, True)
    for k in range(8):
        a = k * pi / 4 + pi / 8
        px, py = 24 * cos(a), 24 * sin(a)
        tube(crown, "Zars", yellow, [(px, py, 0), (px * 1.1, py * 1.1, 17)], 3)
        oval(crown, "Akmens", red if k % 2 else aqua, px * 1.12, py * 1.12, 21, 4.6, 4.6, 4.6)

    # Each lifts with the outer arm and turns towards the chest. Mija leans on the lid first,
    # and that is why Alekss cannot open it.
    def heave(t):
        setScene("AMD", 516, 126, cave)
        ta = at(t, 1, 38, 36, 40, 46, 24, 57, 38, 80, 34, 118, 32)
        tm = at(t, 1, -22, 38, -20, 54, -38, 80, -34, 96, -26, 118, -24)
        # Alekss tugs alone, twice. The lid opens only when they lift together.
        tug = at(t, 17, 0, 21, 3, 24, 0) + at(t, 26, 0, 31, 5, 34, 2, 37, 0)
        swing = tug + at(t, 60, 0, 65, 5, 70, 9, 77, 70, 81, 87, 85, 82, 89, 84)
        turn(lid, -swing)
        rock = at(t, 17, 0, 21, -1, 24, 0) + at(t, 26, 0, 31, -2, 35, 0.4, 38, 0)
        place(chest, (-wide / 2 * (1 - cos(radians(rock))), -138, (wide / 2) * sin(radians(abs(rock)))), -rock)
        effort = at(t, 16, 0, 21, 1, 24, 0.2) + at(t, 25, 0, 31, 1, 38, -0.2) + at(t, 59, 0, 65, 0.8, 71, 1, 80, 0)
        back = at(t, 1, -64, 70, -64, 79, -44, 118, -44)
        both = at(t, 59, 0, 65, 0.7, 71, 1, 80, 0)
        actorhead(
            "A",
            t,
            -136,
            186 + 5 * effort,
            back + at(t, 70, 0, 79, 26),
            ta,
            yaw=at(t, 1, 14, 14, 10, 20, 16, 27, 4, 36, 14, 44, 30, 54, 28, 62, 12, 76, 14, 92, 22, 118, 18) - 0.8 * (ta - 13),
            down=at(t, 1, 16, 14, 8, 20, 18, 27, -4, 36, 16, 44, 2, 54, 6, 62, 16, 70, 2, 80, 10, 92, 14, 118, 6),
            tilt=at(t, 1, 2, 14, -6, 20, 3, 27, -10, 38, 6, 50, 2, 62, 4, 72, -7, 88, 5, 104, -4, 118, 3),
            smile=at(t, 1, 0.6, 14, -0.1, 20, 0.2, 27, -0.35, 38, 0, 50, 0.7, 62, -0.1, 74, 0.2, 86, 1),
            blink=blink(t, 14, 27, 40, 66, 82, 108) if t < 26 or t > 29 else 1,
        )
        actorhead(
            "M",
            t,
            136,
            164 + 4 * both,
            back,
            tm,
            yaw=at(t, 1, -14, 16, -20, 28, -26, 38, -30, 48, -30, 56, -14, 66, -10, 78, -16, 92, -20, 118, -14) - 0.8 * (tm + 13),
            down=at(t, 1, 12, 16, 9, 28, 2, 38, 8, 50, 15, 60, 18, 70, 2, 80, 4, 90, 15, 104, 9, 118, 6),
            tilt=at(t, 1, -3, 18, 6, 30, 10, 42, 4, 56, -5, 68, 7, 80, -9, 96, -4, 118, -7),
            smile=at(t, 1, 0.5, 26, 0.85, 40, 0.5, 46, 1, 58, 0.3, 70, -0.05, 82, 0.4, 90, 1),
            blink=blink(t, 22, 48, 67, 100),
        )
        up = at(t, 74, -96, 84, 27, 89, 11, 94, 16, 98, 15)
        animal(
            "D",
            t,
            0,
            -13 + up,
            -129,
            0,
            yaw=at(t, 80, 0, 90, -20, 98, -22, 106, 18, 118, 16),
            down=at(t, 80, -10, 90, 2, 100, -3, 118, -1),
            tilt=at(t, 80, 0, 90, 8, 100, -5, 110, 7, 118, 3),
            happy=at(t, 78, 0.2, 90, 0.9, 104, 1),
            blink=blink(t, 84, 103),
            ear=at(t, 78, -8, 86, 16, 94, 2, 118, 6),
        )
        scaled("D", 0.77)
        bpy.context.view_layer.update()
        head = rig("D", "galva").matrix_world
        put(crown, "location", head @ V((0, -2, 44)))
        put(crown, "rotation_euler", (head.to_quaternion() @ Quaternion((0, 1, 0), radians(at(t, 80, 0, 92, 12, 110, 9)))).to_euler())
        crowned = 0.86 if t > 72 else 0.0001
        put(crown, "scale", (crowned,) * 3)
        put(rig("D", "pozīcija"), "location", rig("D", "pozīcija").location + (V((0, 0, 0)) if t > 72 else V((2600, 0, 0))))
        # From the side the fingers point at the chest. The palm rests on the wood, then the forearm
        # rolls over, the fingers close around the bar from below, and the hand turns with the lid.
        half = ((0, 0.1, 1), (0, 1, 0))
        opened = lid.matrix_world.to_quaternion()
        for c, s in (("A", -1), ("M", 1)):
            flat = ((0, 1, 0), (s * 0.24, 0, -1))
            on_lid = (lid.matrix_world @ V((s * 52, -33, 18)), *flat)
            bar = (lid.matrix_world @ V((s * (wide / 2 + 17), -34, 6)), opened @ V((0, -1, 0)), opened @ V((0, 0, 1)))
            beside = (V((s * 112, -146, 60)), *half)
            rim = (V((s * 76, -146, 52)), *flat)
            away = (V((s * 116, -142, 92)), *half)
            if c == "A":
                beats = [(1, *on_lid), (7, *on_lid), (11, *beside), (15, *bar), (38, *bar), (42, *beside), (47, *on_lid), (51, *on_lid),
                         (54, *beside), (58, *bar), (82, *bar), (87, *away), (94, *rim), (118, *rim)]
            else:
                beats = [(1, *on_lid), (45, *on_lid), (51, *beside), (58, *bar), (82, *bar), (88, *away), (96, *rim), (118, *rim)]
            gesture(c, s, t, beats, (s * 0.8, 0.2, -0.7))
            arm(c, -s, 6, fold=10, reach=-8, elbow=-20)

    mark("Dārgumu lāde", 118, heave, (31, "Neveras"), (46, "Ak, mana roka"), (58, "Kopā"), (77, "Vaļā"), (90, "Maple!"))


def build_lidzsvars():
    park = root("Līdzsvars")
    cube(park, "Pamatne", teal, 0, 0, 6, 103, 112, 12, 5)
    for s in (-1, 1):
        tube(park, "Balsts", teal, [(s * 33, 0, 10), (0, 0, 51)], 10)
    plankseat = jointAt(park, "Dēlis", 0, -27, 51)
    cube(plankseat, "Dēlis", woodtop, 0, 0, 0, 366, 125, 13, 6)
    for s in (-1, 1):
        cube(plankseat, "Sēdeklis", aqua if s < 0 else yellow, 99 * s, -1, 9, 142, 118, 10, 5)
        oval(plankseat, "Kniede", wood, s * 162, -63, 0, 3, 2, 3)
    oval(park, "Ass", teal, 0, -94, 51, 14, 7, 14)
    oval(park, "Skrūve", brass, 0, -101, 51, 7, 3, 7)

    def balance(t):
        setScene("KD", 452, 124, park)
        a = at(t, 1, 1, 13, -12, 16, -11, 19, -12, 37, 12, 40, 11, 43, 12, 60, -8, 76, 5, 89, -2, 99, 0.9, 108, 0)
        turn(plankseat, 0, a)
        for s, c, h in [(-1, "K", 96.6), (1, "D", 113.5)]:
            p = V((0, -26, 51)) + plankseat.rotation_euler.to_matrix() @ V((s * 97, 0, h + 14))
            if s < 0:
                animal(
                    c,
                    t,
                    p.x,
                    p.z - h,
                    p.y,
                    25,
                    yaw=at(t, 1, 4, 13, 21, 29, 17, 45, 9, 62, 18, 79, 22, 93, 15, 104, -21),
                    tilt=-a * 0.54 + at(t, 1, 1, 23, 7, 48, -8, 73, 4, 93, 9, 105, -4),
                    down=-a * 1.7 + at(t, 1, 3, 24, 7, 38, 5, 54, -7, 77, 5, 99, -2),
                    blink=blink(t, 17, 62, 101),
                    ear=0.24 * cos(0.2 * t),
                    happy=at(t, 1, 0.2, 21, 0.56, 45, 0.13, 66, 0.66, 99, 0.99),
                    tail=-12 + 9 * sin(t * 0.19),
                )
            else:
                animal(
                    c,
                    t,
                    p.x,
                    p.z - h,
                    p.y,
                    -25,
                    yaw=at(t, 1, -10, 11, -4, 27, -16, 48, -21, 68, -19, 84, -13, 94, 20, 107, 25),
                    tilt=-a * 0.62 + at(t, 1, 1, 20, -7, 42, 6, 65, -4, 89, -8, 112, 9),
                    down=a * 1.68 + at(t, 1, 3, 17, 4, 28, -6, 57, 6, 72, -4, 100, 2),
                    blink=blink(t, 36, 82),
                    happy=at(t, 1, 0.6, 13, 0.1, 37, 0.9, 57, 0.22, 82, 0.74, 102, 1),
                    ear=4 + 6 * sin(0.27 * t),
                    tail=-63 + 7 * sin(0.31 * t),
                )
            put(rig(c, "pozīcija"), "rotation_euler", (0, radians(a), radians(-25 * s)))
            shade(c, 97 * s, 90, 8, 0.35 + a * s * 0.017, 1)
        shade("B", 0, 81, 8, 0.96, 1)

    mark(
        "Līdzsvars",
        116,
        balance,
        (13, "Pirmais atspēriens"),
        (37, "Samaināmies"),
        (76, "Lēnāk"),
        (108, "Līdzsvars"),
    )


def build_lidojums():
    airfield = root("Lidojums")
    plane = jointAt(airfield, "Lidmašīna", 0, 0, 0)
    oval(plane, "Fizelāža", red, -6, -66, 0, 152, 45, 43)
    oval(plane, "Aste", red, -135, -62, 26, 21, 16, 42, -21)
    oval(plane, "Astes spārns", yellow, -135, -93, 13, 35, 59, 6)
    oval(plane, "Svītra", milk, -3, -94, 4, 125, 18, 6)
    oval(plane, "Dzinējs", yellow, 123, -68, 2, 25, 38, 33)
    oval(plane, "Spārns", yellow, 32, -116, -9, 58, 102, 10)
    for x, z, r in [(-116, -45, 10), (58, -37, 18)]:
        tube(plane, "Šasija", coal, [(x, -71, z), (x + 18, -71, -12)], 4)
        oval(plane, "Riepa", tyre, x, -73, z, r, 7, r)
        oval(plane, "Rumba", brass, x, -80, z, r * 0.5, 2, r * 0.5)
    # Padded edges of the two seats, where the travellers look out of the hull.
    for x in (-48, 47):
        edge = []
        for k in range(-8, 9):
            u = x + 4.6 * k
            top = 43 * (1 - ((u + 6) / 152) ** 2) ** 0.5
            edge.append((u, -40 - 16 * cos(k * pi / 16), top - 4 - 7 * abs(k / 8) ** 4, 1 - 0.45 * abs(k / 8) ** 4))
        tube(plane, "Sēdekļa mala", leather, edge, 6)
    propeller = jointAt(plane, "Propellers", 150, -77, 2)
    oval(propeller, "Lāpstiņas", teal, 0, 0, 0, 5, 8, 54)
    oval(propeller, "Ass", woodtop, 1, 0, 0, 14, 12, 12)

    def fly(t):
        setScene("KD", 452, 130, airfield)
        a = at(t, 1, 0, 12, 0, 24, -13, 34, -8, 48, 4, 61, -6, 77, -2, 89, 6, 104, -4, 117, -2)
        lift = at(t, 1, 0, 12, 0, 29, 39, 42, 71, 55, 53, 74, 80, 94, 58, 109, 69, 117, 65)
        dx = at(t, 1, -29, 14, -27, 34, 11, 45, 27, 64, 3, 80, -13, 99, 15, 117, 21)
        place(plane, (dx, 0, 55 + lift), a)
        turn(propeller, t * 36 - 320 * (1 - math.exp(-t / 10)), 0, 18)
        for c, x, h, f in [("K", -48, 96.6, 0.68), ("D", 47, 113.5, 0.70)]:
            p = plane.location + plane.rotation_euler.to_matrix() @ V((x, 4, f * h + (18 if c == "K" else 6)))
            if c == "K":
                animal(
                    c,
                    t,
                    p.x,
                    p.z - h,
                    p.y,
                    25,
                    yaw=at(t, 1, -16, 13, 21, 33, 23, 48, -16, 72, 17, 93, 13, 110, -22),
                    down=at(t, 1, 12, 17, -8, 38, 7, 48, 19, 64, -14, 81, 1, 97, 9, 112, 0),
                    tilt=at(t, 1, -2, 21, -9, 42, 4, 61, -7, 84, 8, 106, -3),
                    happy=at(t, 1, 0.4, 20, 0.14, 48, 0.51, 78, 0.89, 109, 0.96),
                    blink=blink(t, 28, 66, 103),
                    ear=-0.11 + 0.18 * sin(t * 0.4),
                    tail=-83,
                )
            else:
                animal(
                    c,
                    t,
                    p.x,
                    p.z - h,
                    p.y,
                    34,
                    yaw=at(t, 1, 7, 17, 22, 44, 12, 61, -16, 74, -32, 90, 16, 111, 3),
                    down=at(t, 1, 14, 14, -6, 30, -12, 49, 9, 66, -16, 78, 6, 93, 18, 108, -2),
                    tilt=at(t, 1, 3, 21, -7, 51, 5, 74, -11, 94, 3, 115, -5),
                    happy=at(t, 1, 0.17, 28, 0.62, 49, 0.92, 77, 0.61, 110, 0.97),
                    blink=blink(t, 18, 51, 92),
                    ear=6 + 6 * sin(t * 0.4),
                    tail=65,
                    curl=-74,
                )
            scaled(c, f)
            put(rig(c, "pozīcija"), "rotation_euler", (0, radians(a), radians(25 if c == "K" else 34)))
            shade(c, p.x, 76, 6, 0)
        shade("B", dx, 160, 11, 1 - lift * 0.009, 0)

    mark("Lidojums", 117, fly, (12, "Ieskrējiens"), (29, "Gaisā"), (48, "Skats lejup"), (74, "Virsotne"))


def build_torte():
    party = root("Svētku torte")
    table(party, 456)
    tray = jointAt(party, "Torte", 0, -124, 0)
    pancake(tray, "Paplāte", teal, 0, 0, 0, 84, 8)
    for r, z in [(70, 8), (47, 37)]:
        for j, m in enumerate([woodtop, berry, foam]):
            pancake(tray, "Kārta", m, 0, 0, z + j * 9, r + (2 if j == 2 else 0), 9.2)
        for j in range(24):
            a = j * pi / 12
            oval(tray, "Krēms", foam, r * cos(a), r * sin(a), z + 26, 9, 9, 8 if j % 2 else 13)
    for j in range(12):
        a = j * pi / 6
        oval(tray, "Zemene", red, 58 * cos(a), 58 * sin(a), 42, 7, 7, 8)
    oval(tray, "Krēma roze", foam, 0, 0, 63, 23, 23, 14)
    cherry = jointAt(party, "Ķirsis", 0, -122, 0)
    oval(cherry, "Ķirsis", red, 0, 0, 0, 15, 14, 15)
    tube(cherry, "Kātiņš", ink, [(0, 0, 10), (4, 0, 26), (14, 0, 35)], 1.9)
    oval(cherry, "Lapiņa", grass, 13, 0, 24, 11, 4, 5, 21)

    # While they hold the cherry the elbows stay down, in front of the cat and the dog.
    ELBOWS["A", -1] = lambda f: (0.3, -0.5, -0.9) if f < 28 else None
    ELBOWS["M", 1] = lambda f: (-0.3, -0.5, -0.9) if 31 < f < 60 else (0.9, 0.3, -0.4) if 66 <= f < 84 else None

    def celebrate(t):
        setScene("AMKD", 490, 132, party)
        for s, c in [(-1, "A"), (1, "M")]:
            k = t if c == "M" else t - 4
            # Each turns to the cake while the outer hand is at work.
            aim = at(t, 1, 36, 30, 34, 48, 14, 132, 14) if c == "A" else at(t, 30, 14, 44, 38, 60, 34, 88, 14)
            actorhead(
                c,
                t,
                s * 79,
                185 if s < 0 else 163,
                -34,
                -s * aim,
                yaw=-s * at(k, 1, 6, 13, 21, 28, 12, 41, 7) + at(k, 37, 0, 55, 26, 75, 31, 86, 28, 106, 0, 122, 4) + 0.8 * s * (aim - 14),
                down=at(k, 1, 6, 14, 8, 25, 14, 36, 17, 51, 9, 60, -11, 69, 11, 84, 15, 92, 9, 109, -3, 123, 4),
                tilt=-s * at(k, 1, 1, 17, 6, 30, -6, 39, 7, 56, -8, 68, 2)
                + at(k, 60, 0, 72, 12, 85, 6, 108, -6, 121, 1),
                smile=at(k, 1, 0.6, 28, 0.32, 43, 0.74, 59, 0.02, 82, 0.31, 96, 1),
            )
        animal(
            "K",
            t,
            -164,
            -21,
            -44,
            27,
            yaw=at(t, 1, -17, 12, 18, 31, 19, 50, 24, 67, 26, 83, 20, 110, -21),
            down=at(t, 1, -6, 19, -10, 36, -4, 58, -22, 73, -4, 91, -8, 110, 3),
            tilt=at(t, 1, 8, 19, -8, 36, 6, 54, -7, 68, 14, 78, 8, 99, 4, 113, -6),
            happy=at(t, 1, 0.47, 28, 0.15, 60, 0.19, 80, 0.92, 101, 1),
            blink=blink(t, 39, 75, 104),
            ear=0.19 * sin(0.23 * t),
            tail=-7,
        )
        scaled("K", 0.78)
        animal(
            "D",
            t,
            162,
            -23,
            -43,
            -20,
            yaw=at(t, 1, -6, 16, -14, 31, -16, 48, -12, 62, 10, 72, 19, 91, 16, 106, 21, 121, 14),
            down=at(t, 1, -4, 20, -8, 36, 2, 57, -21, 71, 7, 77, 3, 83, -4, 99, -13, 111, 1, 122, 2),
            tilt=at(t, 1, -6, 20, 3, 39, -7, 57, 4, 68, 0, 82, -4, 98, 8, 116, -6, 128, -3),
            happy=at(t, 1, 0.59, 31, 0.17, 60, 0.12, 70, 0.02, 90, 0.16, 115, 0.99),
            blink=blink(t, 38, 67, 74, 105),
            ear=4 + 3 * sin(0.27 * t),
            tail=-62 + 6 * sin(0.27 * t),
        )
        scaled("D", 0.797)
        bpy.context.view_layer.update()
        pt = gpos("D", "galva", (0, 0, 52))
        # Alekss puts the cherry on top. Mija wants to taste it, and it slips away.
        cream = V((-2, -122, 91))
        carry = V((at(t, 1, -18, 12, -12, 24, -2), -122, at(t, 1, 100, 12, 107, 24, 91)))
        lift = V((at(t, 50, 0, 57, 4), -122, 91 + at(t, 50, 0, 57, 44)))
        if t <= 24:
            p = carry
        elif t <= 50:
            p = cream
        elif t <= 57:
            p = cream + (lift - V((0, -122, 91)))
        elif t <= 72:
            u = (t - 57) / 15
            p = (cream + V((4, 0, 44))).lerp(pt, u) + V((0, 0, 560 * u * (1 - u)))
        else:
            p = pt + V((0, 0, at(t, 72, 0, 78, 11, 85, 0, 89, 3, 93, 0)))
        place(cherry, (p.x, -122, p.z), at(t, 1, -21, 24, 0, 50, 0, 57, 26, 72, 360, 82, 373, 93, 353, 103, 363, 117, 357, 128, 361))
        # The cherry lies in the hand: palm at its side, fingers round the front.
        hold_a = (p + V((-5, -3, 1)), (0.3, 0.1, 1), (0.75, 0.65, -0.2))
        hold_m = (V((5, -3, 1)), (-0.3, 0.1, 1), (-0.75, 0.65, -0.2))
        gesture(
            "A",
            -1,
            t,
            [
                (1, *hold_a),
                (26, *hold_a),
                (37, V((-112, -138, 44)), (0.8, -0.1, 0.5), (0.3, -0.85, -0.3)),
                (48, None),
            ],
            (-0.5, 0.2, -1),
        )
        gesture(
            "M",
            1,
            t,
            [
                (32, None),
                (39, V((78, -142, 46)), (-0.2, -0.3, 1), (-1, 0, 0)),
                (46, cream + hold_m[0], *hold_m[1:]),
                (50, (p if t <= 57 else cream) + hold_m[0], *hold_m[1:]),
                (57, (p if t <= 57 else cream + V((4, 0, 44))) + hold_m[0], *hold_m[1:]),
                (61, V((66, -146, 84)), (-0.6, -0.1, 0.8), (-0.6, -0.7, -0.3)),
                (68, V((108, -140, 82)), (-0.8, -0.1, 0.5), (-0.3, -0.85, -0.3)),
                (82, V((108, -140, 78)), (-0.8, -0.1, 0.5), (-0.3, -0.85, -0.3)),
                (98, None),
            ],
            (0.5, 0.2, -1),
        )
        for c, s in (("A", 1), ("M", -1)):
            arm(c, s, 6, fold=10, reach=-8, elbow=-20)

    mark("Torte", 132, celebrate, (22, "Ķirsis"), (38, "Uz tortes"), (67, "Uz galvas"), (105, "Kurš dalīs?"))


def build_sacikstes():
    track = root("Piecdesmitais numurs")
    frame = jointAt(track, "Šasija", 0, 0, 0)
    bodywork = jointAt(frame, "Virsbūve", 0, 0, 69)
    paint = plain("Tumšais tirkīzs", (0.006, 0.273, 0.245), 0.29)
    chromeGold = plain("Dzintars", (0.975, 0.53, 0.085), 0.32)
    cube(bodywork, "Slieksnis", teal, 0, -13, -26, 260, 86, 20, 9)
    oval(bodywork, "Virsbūve", paint, -5, -26, 1, 145, 54, 49)
    oval(bodywork, "Dzinēja pārsegs", paint, 75, -23, 10, 72, 48, 38)
    oval(bodywork, "Sēdeklis", leather, -86, -19, 47, 19, 32, 35, -27)
    oval(bodywork, "Misiņa reste", brass, 136, -14, 5, 14, 39, 33)
    for i in range(-2, 3):
        oval(bodywork, "Reste", teal, 140, -24, 5 + 9 * i, 9, 24, 2.1)
    cube(bodywork, "Priekšējais buferis", chrome, 139, -27, -20, 38, 86, 11, 5)
    cube(bodywork, "Aizmugures buferis", chrome, -131, -27, -19, 40, 86, 10, 4)
    oval(bodywork, "Lukturis", brass, 123, -57, 22, 17, 13, 16)
    oval(bodywork, "Lukturis", milk, 132, -62, 22, 12, 12, 13)
    oval(bodywork, "Atstarotājs", red, -136, -44, 7, 10, 11, 11)
    for x in [57, 69, 81]:
        oval(bodywork, "Ventilācija", teal, x, -74, 14, 3, 3, 14, 14)
    tube(
        bodywork, "Maliņa", milk, [(-137, -43, 12), (-91, -69, 14), (-64, -77, 14), (0, -79, 14), (42, -77, 14)], 3
    )
    oval(bodywork, "Numura ietvars", chromeGold, -6, -81, -1, 48, 6, 36)
    oval(bodywork, "Emalja", foam, -6, -84, -1, 45, 5, 33)
    tube(
        bodywork,
        "Nulle",
        teal,
        [(11 + 12 * cos(i * pi / 12), -89, -1 + 20 * sin(i * pi / 12)) for i in range(24)],
        4.6,
        True,
    )
    tube(
        bodywork,
        "Pieci",
        teal,
        [
            (-35, -89, -15),
            (-27, -89, -21),
            (-15, -89, -19),
            (-12, -89, -9),
            (-18, -89, -2),
            (-33, -89, -1),
            (-32, -89, 16),
            (-31, -89, 19),
            (-13, -89, 19),
        ],
        4.5,
    )
    for x, z in [(-35, -15), (-13, 19)]:
        oval(bodywork, "Stūris", teal, x, -89, z, 4.55, 4.55, 4.55)
    tube(bodywork, "Stūre", coal, [(22, -45, 34), (9, -45, 57)], 4)
    oval(bodywork, "Stūre", leather, 8, -45, 59, 5, 24, 20, 36)
    wheels = [wheel(frame, x, -82, 35, 35) for x in [-94, 94]]
    for w in wheels:
        for j in range(5):
            a = j * 2 * pi / 5
            oval(w, "Spieķis", chromeGold, 13 * sin(a), -10, 13 * cos(a), 2.6, 2.2, 6, degrees(a))
    flag = jointAt(track, "Finišs", 0, 100, 0)
    cube(flag, "Pamatne", teal, 0, 0, 5, 37, 35, 10, 5)
    tube(flag, "Kāts", wood, [(0, 0, 8), (0, 0, 225)], 3.3)
    oval(flag, "Uzgalis", brass, 0, 0, 228, 7, 7, 7)
    for i in range(6):
        for j in range(4):
            cube(
                flag,
                "Karogs",
                tyre if (i + j) % 2 == 0 else foam,
                5 + 11 * i,
                -1,
                215 - 11 * j,
                11.02,
                3,
                11.02,
                0.45,
            )
    board = jointAt(track, "Skrituļdēlis", 0, -144, 0)
    tube(board, "Dēlis", red, [(-45, 0, 19), (-32, 0, 14), (33, 0, 14), (44, 0, 19)], 3)
    rollers = [wheel(board, x, -5, 7, 7) for x in [-25, 25]]
    racer = jointAt(board, "Gliemezis", 0, 0, 17)
    oval(racer, "Pēda", yellow, -2, 0, 6, 37, 9, 7)
    oval(racer, "Kakls", yellow, 24, 0, 19, 10, 8, 18, 14)
    oval(racer, "Galva", yellow, 29, 0, 32, 14, 12, 12)
    for x in (24, 35):
        tube(racer, "Radziņš", ink, [(x, 0, 38), (x + (x - 28) * 0.75, 0, 53)], 1.5)
        oval(racer, "Acs", tyre, x + (x - 28) * 0.75, 0, 53, 4.6, 4, 4.6)
        oval(racer, "Atspīdums", foam, x + (x - 28) * 0.75 + 1, -3.6, 55, 1.3, 1, 1.3)
    tube(racer, "Smaids", ink, [(31, -10, 31), (35, -10, 28), (39, -9, 30)], 1.35)
    oval(racer, "Čaula", red, -9, 0, 25, 25, 19, 24)
    tube(
        racer,
        "Spirāle",
        milk,
        [
            (-9 + (2 + i * 0.45) * cos(i * 0.266), -18 + 0.15 * i, 25 + (2 + i * 0.45) * sin(i * 0.266))
            for i in range(39)
        ],
        2.3,
    )

    def race(t):
        setScene("D", 466, 126, track)
        dx = at(t, 1, -51, 24, 13, 43, 32, 67, -46, 79, -41, 91, -43)
        travel = at(t, 1, 0, 24, 280, 42, 494, 51, 552, 65, 568, 73, 566)
        brake = at(t, 1, 0, 32, 0, 44, 2, 52, 5, 62, -2.5, 74, 1, 84, 0)
        bounce = at(t, 1, 2, 37, 1.8, 53, 0.34, 65, 0) * sin(t * 0.465)
        place(frame, (dx, 0, 0))
        place(bodywork, (0, 0, 69 + bounce), brake)
        for w in wheels:
            turn(w, 0, degrees(travel / 35))
        place(flag, (363 - travel, 100, 0))
        drift = at(t, 1, 1, 24, 3, 40, 6, 54, 12, 63, -7, 79, 0, 88, 0)
        animal(
            "D",
            t,
            dx - 37 + drift,
            68 + bounce,
            29,
            30,
            yaw=at(
                t, 1, 12, 25, 18, 43, 21, 56, 1, 69, -32, 78, -60, 93, -10, 108, 27, 121, 16, 136, -34, 144, -28
            ),
            down=at(
                t, 1, -3, 27, 9, 41, -10, 53, 21, 65, -13, 74, -4, 82, 17, 96, 26, 113, 18, 125, 14, 138, 1, 144, 6
            ),
            tilt=at(t, 1, 4, 28, -5, 44, -7, 56, 13, 69, -5, 83, -12, 96, 2, 116, 8, 129, 4, 139, -10),
            lean=brake * 1.1,
            blink=blink(t, 28, 54, 76, 108, 134),
            happy=at(
                t, 1, 0.48, 34, 0.86, 49, 0.52, 69, 0.96, 80, 0.11, 107, 0.02, 118, 0.13, 135, 0.81, 144, 0.98
            ),
            ear=at(t, 1, 15, 40, 19, 54, -7, 62, 12, 77, 2, 84, 13, 104, 4, 126, 8, 140, 4) + 3 * sin(0.37 * t),
            drop=at(t, 1, 28, 43, 26, 57, -19, 66, 8, 79, 0),
            tail=68,
            curl=-83,
        )
        sx = at(t, 1, -293, 69, -284, 89, -84, 104, 101, 120, 162, 132, 159)
        place(board, (sx, -148, 0))
        turn(racer, 0, at(t, 1, 0, 77, -6, 96, -4, 111, 12, 119, -8, 126, 3, 134, 0))
        for w in rollers:
            turn(w, 0, degrees(sx / 7))
        shade("D", dx, 160, 10, 1.31, 0)
        shade("B", sx, 55, 6, 0.93, 0)
        shade("K", 363 - travel, 28, 4, 0.72, 0)

    mark(
        "Sacīkstes",
        144,
        race,
        (36, "Finiša karogs"),
        (53, "Bremzes"),
        (80, "Kas tur ir?"),
        (110, "Garām!"),
        (134, "Nu gan…"),
    )


def build_simts():
    stage100 = root("Simt dienu izrāde")
    velvet = material("Samts", (0.008, 0.142, 0.144))
    amber = plain("Zeltīta mala", (0.88, 0.422, 0.034), 0.29)
    enamel = plain("Medus emalja", (0.87, 0.285, 0.017), 0.38)
    lit = plain("Silta gaisma", (1, 0.88, 0.44))
    bulbShader = lit.node_tree.nodes.get("Principled BSDF")
    bulbShader.inputs["Emission Color"].default_value = (1, 0.76, 0.35, 1)
    bulbShader.inputs["Emission Strength"].default_value = 1.35
    # A low proscenium masks the rising actors without a painted background.
    cube(stage100, "Skatuve", wood, 0, -169, -4, 524, 109, 17, 8)
    cube(stage100, "Grīda", woodtop, 0, -173, 4, 534, 107, 13, 6)
    cube(stage100, "Līste", brass, 0, -221, -5, 513, 10, 5, 2)
    mask = bpy.data.materials.new("Aiz skatuves")
    mask.use_nodes = True
    mt = mask.node_tree
    mt.links.new(mt.nodes.new("ShaderNodeHoldout").outputs[0], mt.nodes.get("Material Output").inputs[0])
    cut = cube(stage100, "Aiz skatuves", mask, 0, -150, -155, 581, 1, 306, 0.1)
    cut.visible_shadow = False
    rod = 340
    tube(stage100, "Stanga", brass, [(-260, -182, rod), (260, -182, rod)], 5)
    drapes = []
    for side in [-1, 1]:
        oval(stage100, "Uzgalis", amber, side * 259, -182, rod, 10, 10, 10)
        # Two cloth shapes share the same hems and fluted folds.
        cols, rows = 106, 32

        def drapePoint(i, j, opened, side=side, cols=cols, rows=rows):
            u = i / cols
            v = j / rows
            pleat = cos(u * pi * 10)
            tie = sin(v * pi) ** 2
            breadth = (63 - 30 * tie + 4 * sin(2 * pi * v)) if opened else 250
            x = side * (249 - u * breadth)
            y = -180 + pleat * (8 if opened else 13) * (1 - 0.24 * tie) - 5 * v
            z = rod - 5 - v * (323 + 1.2 * pleat + sin(u * pi * 2))
            return (x, y, z)

        verts = [drapePoint(i, j, False) for j in range(rows + 1) for i in range(cols + 1)]
        faces = []
        for j in range(rows):
            for i in range(cols):
                k = j * (cols + 1) + i
                quad = (k, k + 1, k + cols + 2, k + cols + 1)
                faces.append(quad if side > 0 else tuple(reversed(quad)))
        textile = newmesh("Priekškars", stage100, verts, faces, [velvet, brass])
        for n, poly in enumerate(textile.data.polygons):
            if n // cols == rows - 2 or n % cols >= cols - 2:
                poly.material_index = 1
        textile.shape_key_add(name="Aizvērts")
        opened = textile.shape_key_add(name="Aizvilkts sānis")
        opened.slider_max = 1.1
        for j in range(rows + 1):
            for i in range(cols + 1):
                opened.data[j * (cols + 1) + i].co = drapePoint(i, j, True)
        drapes.append(opened)
    cords = []
    for side in (-1, 1):
        cord = jointAt(stage100, "Aukla", side * 166, 10, rod - 2)
        tube(cord, "Aukla", amber, [(0, 0, 0), (0, 0, -1)], 2.6)
        tassel = jointAt(stage100, "Pušķis", side * 166, 10, 0)
        oval(tassel, "Pušķis", amber, 0, 0, -4, 7, 7, 8)
        oval(tassel, "Bārkstis", berry, 0, 0, -15, 6, 6, 12)
        cords.append((cord, tassel))
    stand = jointAt(stage100, "Skaitlis 100", 0, -119, 0)
    cube(stand, "Pjedestāls", teal, 0, 0, 18, 376, 54, 22, 10)
    cube(stand, "Josla", amber, 0, -26, 19, 369, 3, 4, 1.3)
    lamps = []

    def lamp(x, z, start):
        oval(stand, "Patrona", brass, x, -15, z, 5.25, 4, 5.25)
        light = jointAt(stand, "Spuldzīte", x, -17, z)
        oval(light, "Gaisma", lit, 0, 0, 0, 4.7, 4.5, 4.7)
        lamps.append((light, start))

    for j, x in enumerate([-39, 114]):
        for mat, off, r in [(amber, 0, 15), (enamel, -5, 12)]:
            tube(
                stand,
                "Nulle",
                mat,
                [(x + 62 * sin(i * pi / 20), off, 110 + 74 * cos(i * pi / 20)) for i in range(40)],
                r,
                True,
            )
        for i in range(20):
            a = i * pi / 10
            lamp(x + 62 * sin(a), 110 + 74 * cos(a), 43 + 20 * j + min(i, 20 - i) * 1.6)
    for mat, off, r in [(amber, 0, 30), (enamel, -6, 23)]:
        cube(stand, "Vieninieks", mat, -141, off, 111, r, r, 174, r * 0.44)
        cube(stand, "Pamatne", mat, -141, off, 37, 85, r, r, r * 0.44)
        oval(stand, "Slīpne", mat, -161, off, 165, r * 0.53, r * 0.49, 35, 48)
    for n in range(8):
        lamp(-141, 39 + 20 * n, 20 + n * 2)
    for n in [-1, 1]:
        for j in range(2):
            lamp(-141 + n * (j + 1) * 16, 38, 19 - j)
    for n in range(1, 4):
        lamp(-141 - n * 12, 181 - n * 10, 33 + n * 2)

    def showtime(t):
        setScene("AMKD", 559, 166, stage100)
        for i, drape in enumerate(drapes):
            put(drape, "value", at(t - i, 1, 0, 4, 0.003, 31, 1.052, 42, 0.982, 56, 1.007, 71, 1))
        # The hundred rises from below once the hosts have opened the curtains.
        put(stand, "location", (0, -119, at(t, 43, -215, 56, 5, 60, -2, 65, 0)))
        for bulb, start in lamps:
            start = 51 + (start - 18) * 0.7
            run = sm(1 - abs(t - 145 - 0.16 * (start - 51)) / 3)
            put(bulb, "scale", (max(0.001, at(t - start, 0, 0.001, 4, 1.09, 8, 1) * (1 - run)),) * 3)
        # The two hosts exchange a glance, cue the entrances and bow in canon.
        for s, c in [(-1, "A"), (1, "M")]:
            k = t if c == "M" else t - 4
            bow = at(k, 89, 0, 97, -0.07, 113, 1, 118, 0.96, 131, -0.07, 140, 0)
            gaze = at(
                k,
                1,
                1,
                22,
                27,
                34,
                32,
                49,
                6,
                66,
                -16,
                75,
                -8,
                86,
                25,
                98,
                -12,
                128,
                -12,
                141,
                7,
                155,
                -14,
                165,
                -12,
            )
            nod = at(
                k,
                1,
                2,
                22,
                -3,
                31,
                1,
                49,
                23,
                61,
                17,
                71,
                24,
                80,
                10,
                90,
                1,
                99,
                3,
                131,
                -2,
                143,
                12,
                153,
                -2,
                164,
                1,
            )
            actorhead(
                c,
                t,
                s * at(t, 1, 44, 28, 84),
                261 if s < 0 else 254,
                at(t, 1, -42, 25, -42, 38, 91),
                -13 * s,
                -s * gaze,
                nod + 24 * bow,
                s * at(k, 1, 0, 28, -7, 44, 5, 55, -4, 78, 7, 91, -8, 103, 0, 127, -2, 141, 6, 156, -4),
                smile=at(k, 1, 0.46, 28, 0.92, 47, 0.49, 62, 0.91, 72, 0.25, 82, 0.87, 100, 1),
                rise=2 * sin(k * 0.13) - 8 * bow,
                lean=-s * (2 + 3 * sin(0.11 * k)),
            )
            torso = rig(c, "stāja")
            rot = torso.rotation_euler.copy()
            rot.x += radians(17 * bow)
            put(torso, "rotation_euler", rot)
            for hand in (-1, 1):
                arm(c, hand, 6, fold=8, reach=0, elbow=-8)

            # The outer hand pulls the curtain by its edge, then the cord, and waves at the end.
            def spot(x, y, z, s=s):
                return V((x * s, y, z))

            height, pull = 150, drapes[0 if s < 0 else 1].value
            v = (rod - 5 - height) / 323
            narrow = 63 - 30 * sin(v * pi) ** 2 + 4 * sin(2 * pi * v)
            edge = spot(249 - (250 + (narrow - 250) * pull), at(k, 1, -138, 7, -138, 13, -152, 18, -136), height)
            grip = spot(0, 0, 1), spot(-0.6, -0.8, 0)
            # Hand on the cord, one long pull that brings the hundred up. The hand stays there: it
            # holds the hundred, and a second tug makes the bulbs run.
            low_ = at(k, 1, 280, 40, 284, 53, 208, 57, 208, 68, 236, 133, 238, 141, 212, 144, 212, 154, 238)
            haul = spot(166, 10, low_)
            cord, tassel = cords[0 if s < 0 else 1]
            put(cord, "scale", (1, 1, rod - 2 - (low_ - 22)))
            put(tassel, "location", (166 * s, 10, low_ - 22))
            lead = spot(0.35, -0.3, -1)
            cling = on_cord(c, s, haul, lead) if k >= 38 else (haul, spot(-0.25, 0.7, 0.58), spot(-0.94, -0.33, 0))
            gesture(
                c,
                s,
                k,
                [
                    (1, edge, *grip),
                    (18, edge, *grip),
                    (26, spot(140, -112, 170), spot(-0.1, 0, 1), spot(-1, 0, 0)),
                    (38, *cling),
                    (170, *cling),
                ],
                lead,
            )
        for c, x, h, f, delay in [("K", -39, 96.6, 0.93, 0), ("D", 114, 113.5, 0.98, 17)]:
            u = t - delay
            hgt = at(
                u,
                1,
                -95,
                30,
                -94,
                42,
                -5,
                48,
                -18,
                57,
                102,
                63,
                91,
                69,
                94,
                83,
                92,
                97,
                96,
                113,
                83,
                118,
                86,
                130,
                99,
                139,
                94,
                155,
                95,
            )
            if c == "K":
                animal(
                    c,
                    t,
                    x,
                    hgt + 20 - h,
                    -32,
                    0,
                    yaw=at(t, 40, -9, 58, 0, 65, 21, 79, 27, 93, 24, 104, -4, 115, 0, 127, 3, 139, 24, 151, 1),
                    down=at(t, 40, 9, 58, -6, 66, 8, 74, 19, 82, -4, 95, 2, 115, 22, 129, -6, 142, 8, 153, 3),
                    tilt=at(t, 40, -7, 57, 8, 67, 0, 75, 14, 86, -6, 99, 4, 115, 1, 132, -7, 140, 6, 153, -8),
                    blink=max(blink(t, 59, 80, 146), at(t, 104, 0, 110, 1, 118, 1, 127, 0, 153, 0, 159, 1)),
                    ear=0.21 * sin(0.28 * t),
                    happy=at(t, 39, 0.2, 56, 0.85, 72, 0.12, 93, 0.83, 135, 0.91, 157, 1),
                    tail=-81,
                )
            else:
                animal(
                    c,
                    t,
                    x,
                    hgt + 20 - h,
                    -32,
                    0,
                    yaw=at(
                        t, 47, 0, 74, -9, 82, -23, 91, -19, 101, 2, 112, -23, 122, -17, 130, 1, 149, 3, 160, -3
                    ),
                    down=at(
                        t,
                        47,
                        -14,
                        74,
                        -8,
                        83,
                        5,
                        92,
                        -4,
                        106,
                        2,
                        114,
                        11,
                        122,
                        -4,
                        133,
                        26,
                        146,
                        -7,
                        154,
                        5,
                        164,
                        1,
                    ),
                    tilt=at(t, 49, 1, 74, -11, 86, 4, 97, -5, 111, -11, 122, 7, 135, 1, 149, 9, 165, 5),
                    blink=max(blink(t, 77, 114, 153), at(t, 125, 0, 130, 1, 137, 1, 143, 0)),
                    happy=at(
                        t, 51, 0.1, 74, 0.86, 91, 0.99, 107, 0.42, 115, 0.04, 128, 0.34, 146, 0.92, 163, 0.98
                    ),
                    ear=at(t, 55, 0, 75, 12, 83, -2, 91, 6, 115, 13, 125, 0, 134, 6, 143, 1, 158, 4),
                    tail=25,
                    curl=-79,
                )
            scaled(c, f)
            shade(c, x, 52, 4, 0)

    ELBOWS["A", -1] = lambda f: (-0.8, -0.2, -0.6) if f < 22 else None  # low while he draws the curtain
    mark(
        "Simt dienu izrāde",
        165,
        showtime,
        (21, "Priekškars"),
        (39, "Vieninieks"),
        (57, "Kaķis"),
        (74, "Maple"),
        (113, "Pakloniens"),
        (133, "Maple vēlāk"),
        (151, "Kopā"),
    )


def through(t, points):
    """A smooth path through (frame, x, y, z). Unlike `at` it keeps its speed at every point."""
    if t <= points[0][0]:
        return V(points[0][1:])
    if t >= points[-1][0]:
        return V(points[-1][1:])
    i = next(i for i in range(len(points) - 1) if points[i + 1][0] >= t)

    def slope(k):
        a, b = points[max(0, k - 1)], points[min(len(points) - 1, k + 1)]
        return (V(b[1:]) - V(a[1:])) / (b[0] - a[0])

    d = points[i + 1][0] - points[i][0]
    u = (t - points[i][0]) / d
    p, q = V(points[i][1:]), V(points[i + 1][1:])
    a, b = slope(i) * d, slope(i + 1) * d
    return p * (2 * u**3 - 3 * u**2 + 1) + a * (u**3 - 2 * u**2 + u) + q * (3 * u**2 - 2 * u**3) + b * (u**3 - u**2)


def sight(eye, target, heading, wide=45, high=26):
    """Yaw and pitch of a head that looks from one point of the stage at another."""
    d = V(target) - V(eye)
    yaw = degrees(atan2(d.x, max(40, 90 - d.y))) - heading
    down = -degrees(atan2(d.z, hypot(d.x, 90))) * 0.8
    return max(-wide, min(wide, yaw)), max(-high, min(high, down))


def in_line(c, s, point, face, pole, depth):
    """A beat for `gesture` with a straight wrist: the hand goes on in the direction of the
    forearm, and the palm looks as far towards `face` as the turn of the forearm allows."""
    bpy.context.view_layer.update()
    point, face = V(point), V(face)
    f = (point - gpos(c, "Sleeve" + str(s))).normalized()
    for _ in range(3):
        n = (face - f * face.dot(f)).normalized()
        thumb = f.cross(n) if s < 0 else n.cross(f)
        grab(c, s, point, thumb, n, pole, depth)
        bpy.context.view_layer.update()
        f = (gpos(c, "Palma" + str(s)) - gpos(c, "Forearm" + str(s))).normalized()
    return point, thumb, n


def on_cord(c, s, point, pole):
    """A beat for `gesture`: a fist on a cord that hangs from above. A fist cannot stand square
    to a cord that runs along the forearm, so the cord leaves it aslant and the wrist stays easy."""
    point = V(point)
    f = (point - gpos(c, "Sleeve" + str(s))).normalized()
    for _ in range(4):
        up = (V((0, 0, 1)) - f * f.z).normalized()
        thumb = f * 0.42 + up * 0.9
        palm = f.cross(up) if s > 0 else up.cross(f)
        grab(c, s, point, thumb, palm, pole)
        bpy.context.view_layer.update()
        f = (gpos(c, "Palma" + str(s)) - gpos(c, "Forearm" + str(s))).normalized()
    return point, thumb, palm


def leap_legs(t, *hops):
    """Maple in the air: the front legs stretch ahead and come down for the landing."""
    k = 0
    for a, b in hops:
        if a < t < b:
            u = (t - a) / (b - a)
            k = sm(u / 0.35) * (1 - sm((u - 0.6) / 0.4))
    for s in (-1, 1):
        put(rig("D", "Priekšķepa" + str(s)), "rotation_euler", (radians(-(58 + 7 * s) * k), 0, 0))


def ground(stage, w, mat):
    """A soft mound in place of a table. Everything below its edge stays hidden."""
    table(stage, w)
    for o in list(stage.children):
        if o.name.startswith(("Naktsgaldiņš", "Gaišā mala")):
            remove(o)
    cube(stage, "Zeme", mat, 0, -125, -5, w, 130, 16, 7.8)


def build_zakitis():
    room = root("Saules zaķītis")
    table(room, 452)
    slate = plain("Tāfele", (0.018, 0.128, 0.105), 0.85)
    board = jointAt(room, "Tāfele", 16, 14, 0)
    for z in (17, 199):
        cube(board, "Rāmis", woodtop, 0, 1, z, 146, 12, 13, 4)
    for x in (-69, 69):
        cube(board, "Rāmis", woodtop, x, 0, 108, 14, 15, 197, 4)
        cube(board, "Kāja", wood, x * 0.8, 0, 6, 26, 40, 11, 4)
    cube(board, "Tāfele", slate, 0, 0, 108, 132, 7, 176, 1)

    glow = bpy.data.materials.new("Saules zaķītis")
    glow.use_nodes = True
    tree = glow.node_tree
    tree.nodes.clear()
    out = tree.nodes.new("ShaderNodeOutputMaterial")
    mix = tree.nodes.new("ShaderNodeMixShader")
    clear = tree.nodes.new("ShaderNodeBsdfTransparent")
    light = tree.nodes.new("ShaderNodeEmission")
    light.inputs["Color"].default_value = (1, 0.86, 0.42, 1)
    light.inputs["Strength"].default_value = 1.25
    uv = tree.nodes.new("ShaderNodeTexCoord")
    ramp = tree.nodes.new("ShaderNodeMapRange")
    ramp.inputs["From Min"].default_value = 1
    ramp.inputs["From Max"].default_value = 0.62
    ramp.inputs["To Max"].default_value = 0.93
    size = tree.nodes.new("ShaderNodeVectorMath")
    size.operation = "LENGTH"
    for a, b in (
        (uv.outputs["Object"], size.inputs[0]),
        (size.outputs["Value"], ramp.inputs[0]),
        (ramp.outputs[0], mix.inputs[0]),
        (clear.outputs[0], mix.inputs[1]),
        (light.outputs[0], mix.inputs[2]),
        (mix.outputs[0], out.inputs[0]),
    ):
        tree.links.new(a, b)
    ring = [(cos(i * pi / 24), 0, sin(i * pi / 24)) for i in range(48)]
    spot = newmesh("Saules zaķītis", room, [(0, 0, 0), *ring], [(0, (i + 1) % 48 + 1, i + 1) for i in range(48)], [glow])
    spot.visible_shadow = False

    # A wrist watch: the strap lies around the wrist, the dial on the back of the hand.
    watch = jointAt(rig("A", "Palma-1"), "Pulkstenis", 0, 0, 3)
    band = []
    for i in range(24):
        a = i * pi / 12
        band.append((8.3 * cos(a), 11 * sin(a), 0))
    tube(watch, "Siksniņa", leather, band, 2.6, True)
    for m, r, x, d in ((brass, 10.5, -7.4, 4.5), (foam, 8.6, -8.2, 4.5)):
        o = pancake(watch, "Ciparnīca", m, x, 0, 0, r, d)
        o.rotation_euler.y = -pi / 2
    tube(watch, "Rādītājs", ink, [(-13, 0, 0), (-13, 0, 6)], 0.7)
    tube(watch, "Rādītājs", ink, [(-13, 0, 0), (-13, -4, -2)], 0.7)

    # The glass flashes when the light sets off and when it turns to him.
    flash = plain("Atspulgs", (1, 0.93, 0.7))
    flash.node_tree.nodes.get("Principled BSDF").inputs["Emission Color"].default_value = (1, 0.9, 0.6, 1)
    flash.node_tree.nodes.get("Principled BSDF").inputs["Emission Strength"].default_value = 1.2
    star = [(cos(i * pi / 4) * (1 if i % 2 == 0 else 0.2), 0, sin(i * pi / 4) * (1 if i % 2 == 0 else 0.2)) for i in range(8)]
    glint = newmesh("Atspulgs", room, [(0, 0, 0), *star], [(0, (i + 1) % 8 + 1, i + 1) for i in range(8)], [flash])
    glint.visible_shadow = False

    # x and z of the patch of light on the slate. It dodges the paw and teases from above.
    route = [
        (13, -30, 0, 60), (22, -26, 0, 156), (30, 26, 0, 168), (37, 46, 0, 112), (43, 42, 0, 52), (55, 42, 0, 48),
        (59, 36, 0, 128), (64, -14, 0, 160), (71, -34, 0, 118), (77, 6, 0, 84), (83, 40, 0, 122), (90, 0, 0, 160), (95, -50, 0, 176),
    ]

    def patch(t):
        p = through(t, route)
        return V((16 + p.x, 9, p.z))

    def watch_(t):
        # Its face stays towards the viewer, the eyes go the rest of the way.
        yaw, down = sight((134, -40, 85), patch(min(t, 96)), -26, 20, 24)
        return yaw, down

    def play(t):
        setScene("AK", 474, 134, room)
        s = patch(min(t, 96))
        tease = at(t, 94, 0, 102, 1)
        animal(
            "K",
            t,
            142,
            0,
            2,
            -26,
            yaw=at(t, 1, 30, 10, 28, 17, watch_(17)[0], 18, 0) if t < 18 else watch_(t + 1)[0],
            down=at(t, 1, 4, 12, 2, 18, watch_(18)[1]) if t < 18 else watch_(t + 1)[1] - 6 * tease,
            tilt=at(t, 1, 3, 22, -5, 36, 6, 50, 9, 58, -6, 74, 7, 90, -4, 104, -11, 116, -13),
            lean=at(t, 40, 0, 47, -5, 56, -5, 61, 2, 72, 0, 104, -4),
            gaze=-0.7,
            blink=max(blink(t, 8, 58), at(t, 109, 0, 112, 1, 114, 1, 117, 0)),
            happy=at(t, 1, 0.3, 14, 0.1, 60, 0.15, 98, 0.2, 110, 0.9),
            ear=at(t, 14, 0, 18, 0.3, 57, 0.2, 60, -0.4, 68, 0.2),
            tail=-10 + (6 + 10 * sm((t - 20) / 20)) * sin(0.3 * t),
        )
        # It bats at the light. The leg stays straight, only the shoulder turns.
        k = at(t, 42, 0, 47, 1, 62, 1, 68, 0)
        straight_paw(-1, (60, -20, 40), at(t, 42, 0, 47, -9, 54, 47, 58, 45, 68, 0), k)

        nose = None
        yaw, down = sight((-122, -30, 175), patch(min(t + 2, 90)), 32, 30, 18)
        actorhead(
            "A",
            t,
            -128,
            188,
            0,
            32,
            yaw=at(t, 1, -14, 12, -12, 18, yaw) if t < 18 else at(t, 88, yaw, 98, -8, 116, -14),
            down=at(t, 1, 20, 12, 18, 18, down) if t < 18 else at(t, 88, down, 97, 8, 106, 4, 116, 3),
            tilt=at(t, 1, 2, 18, -4, 44, 5, 60, -6, 84, 3, 98, -3, 110, 7),
            smile=at(t, 1, 0.5, 20, 0.7, 54, 0.6, 60, 1, 90, 0.9, 97, -0.2, 103, -0.1, 112, 1),
            gaze=at(t, 95, 0, 99, 1.6, 105, 1.4, 110, 0),
            blink=max(blink(t, 28, 70), at(t, 94, 0, 97, 1, 100, 0), at(t, 104, 0, 108, 0.3, 114, 0.2)),
        )
        # He turns the wrist: that is what moves the light.
        p = through(min(t, 96), route)
        side, high = p.x / 46, (p.z - 110) / 60
        spin = at(t, 14, 0, 20, 1, 94, 1, 101, 0)
        # The forearm stands up and turns about its length. The wrist stays straight.
        back = V((0.72 + 0.22 * side * spin, -0.62 + 0.33 * side * spin, 0.2 * high * spin))
        play_ = V((-80 + 4 * side, -110, 97 + 5 * high))
        pole = (-0.4, 0.3, -1)
        read_ = in_line("A", -1, (-84, -106, 88), (0.1, 0.72, -0.7), pole, 6)
        light_ = in_line("A", -1, play_, -back, pole, 6)
        home = in_line("A", -1, (-84, -108, 90), (-0.5, 0.8, -0.3), pole, 6)
        beats = [(1, *read_), (9, *read_), (17, *light_), (96, *light_), (104, *home)]
        gesture("A", -1, t, beats, pole, 6)
        # The other hand lies on the table and pats it when the cat misses the spot.
        rest_hand("A", 1, t, (1, -70, -58, 0), (22, -70, -58, 0), (32, -64, -62, 0), (52, -64, -62, 0), (56, -66, -62, 12), (60, -65, -62, 0), (64, -65, -62, 9), (68, -65, -62, 0), (92, -65, -62, 0), (104, -72, -56, 0), (118, -72, -56, 0))
        bpy.context.view_layer.update()
        nose = gpos("A", "galva", (-1, -60, 0))
        # The last turn of the wrist sends the light to the tip of his own nose: it leaves the
        # slate at the edge and is on his face at once, never in the air between them.
        u = 1 if t >= 96 else 0
        slide = 1 - at(t, 96, 0, 99, 1)
        r = 15 * at(t, 12, 0, 16, 1.25, 20, 1) * at(t, 91, 1, 95.9, 0.35, 96, 0.4, 99, 0.7) * (1 + 0.05 * sin(1.1 * t))
        place(spot, nose + V((9, 2, 3)) * slide if u else s, 9 * sin(0.2 * t))
        put(spot, "scale", (max(0.001, r * (1 + 0.2 * abs(s.x - 16) / 46 * (1 - u))), 1, max(0.001, r)))

        dial = gpos("A", "Palma-1", (-14, 0, 3))
        put(glint, "location", dial + V((0, -7, 0)))
        shine = max(sm(1 - abs(t - 14) / 4), sm(1 - abs(t - 57) / 3) * 0.7, sm(1 - abs(t - 95) / 4))
        put(glint, "scale", (max(0.001, 21 * shine),) * 3)
        put(glint, "rotation_euler", (0, 0.05 * t, 0))

    mark("Saules zaķītis", 118, play, (13, "Gaisma"), (54, "Ķepa"), (98, "Uz deguna"))


def build_lidmasina():
    room = root("Papīra lidmašīna")
    table(room, 470)
    paper = plain("Rūtiņu lapa", (0.9, 0.88, 0.8), 0.8)
    line = plain("Rūtiņas", (0.33, 0.55, 0.68), 0.8)
    plane = jointAt(room, "Lidmašīna", 0, 0, 0)
    plane.scale = (1.2, 1.2, 1.2)
    skin = [
        ("Ķermenis", [(34, 0, 0), (-28, 0, 1), (-28, 0, -13)]),
        ("Spārns", [(34, 0, 0), (-28, 3, 3), (-30, 29, 8)]),
        ("Spārns", [(34, 0, 0), (-28, -3, 3), (-30, -29, 8)]),
        ("Ķermenis", [(34, 0, 0), (-28, 3, 3), (-28, 0, -13)]),
        ("Ķermenis", [(34, 0, 0), (-28, -3, 3), (-28, 0, -13)]),
    ]
    for n, corners in skin:
        o = newmesh(n, plane, corners, [(0, 1, 2)], [paper])
        for f in o.data.polygons:
            f.use_smooth = False
        o.modifiers.new("Biezums", "SOLIDIFY").thickness = 1.1
    # The squares of an exercise book: thin lines along and across both wings.
    for s in (-1, 1):
        tip, root_, end = V((34, 0, 0)), V((-28, 3 * s, 3)), V((-30, 29 * s, 8))
        for k in (0.25, 0.5, 0.75):
            a, b = tip.lerp(root_, 0.18).lerp(tip.lerp(end, 0.18), k), root_.lerp(end, k)
            tube(plane, "Rūtiņa", line, [tuple(a + V((0, 0, 0.8))), tuple(b + V((0, 0, 0.8)))], 0.42)
        for k in (0.4, 0.6, 0.8):
            a, b = tip.lerp(root_, k), tip.lerp(end, k)
            tube(plane, "Rūtiņa", line, [tuple(a + V((0, 0, 0.8))), tuple(b + V((0, 0, 0.8)))], 0.42)

    throw = 27
    front = V((-76, -146, 112))
    course = [
        (throw, *front), (32, 0, -124, 190), (38, 62, -102, 276), (44, 92, -92, 274), (48, 78, -92, 226), (52, 32, -94, 222),
        (57, 6, -96, 262), (63, 48, -92, 303), (71, 122, -84, 290), (79, 186, -70, 252), (86, 170, -56, 208), (94, 130, -36, 178),
    ]

    ELBOWS["A", -1] = lambda f: (-0.35, 0.35, -0.9)  # low and beside the body
    away = [V((0, 0, 0))]

    def top():
        bpy.context.view_layer.update()
        return gpos("D", "galva", (0, -4, 50))

    def fly(t):
        setScene("AD", 500, 155, room)
        eye = through(max(throw, min(94, t + 2)), course)
        yaw, down = sight((-120, -40, 180), eye, 24, 34, 24)
        calm = sm((t - 94) / 6)
        wind = at(t, 11, 0, 20, 1, 23, 1, throw, -0.9, throw + 5, -1, throw + 16, 0)
        actorhead(
            "A",
            t,
            -128,
            190,
            0,
            24,
            yaw=at(t, 1, -10, 12, -4, 20, 4, throw, yaw) if t < throw else yaw * (1 - calm) + at(t, 94, yaw, 104, 14, 118, 10) * calm,
            down=at(t, 1, 17, 12, 8, 20, -6, throw, down) if t < throw else at(t, 94, down, 103, 5, 118, 2),
            tilt=at(t, 1, 4, 12, -2, 20, -6, throw, 3, 44, -4, 60, 4, 80, -5, 94, 2, 108, 8, 118, 7),
            smile=at(t, 1, 0.5, 20, 0.2, throw, 0.7, 60, 0.6, 88, 0.1, 94, 0.1, 102, 1),
            turn=-15 * wind,
            lean=-4 * wind,
            blink=blink(t, 10, 50, 97),
        )
        # Like a dart: thumb on top, the keel between the thumb and the first finger, the elbow low.
        side_ = (0.4, 0.85, 0.05)
        pole = (-0.5, 0.2, -1)
        aim_ = [(1, (-160, -122, 70)), (9, (-160, -124, 73)), (20, (-190, -92, 94)), (23, (-192, -90, 96)), (25, (-138, -128, 84)), (throw, tuple(front)), (throw + 4, (-66, -146, 122))]
        beats = [(f, *in_line("A", -1, p, side_, pole, 6)) for f, p in aim_]
        beats += [(throw + 14, *in_line("A", -1, (-140, -118, 62), (0.7, 0.4, -0.6), pole, 6)), (throw + 25, V((-158, -62, 5)), (0.9, 0.4, 0), (0, 0, -1))]
        gesture("A", -1, t, beats, pole, 6)
        bpy.context.view_layer.update()
        q_ = rig("A", "Palma-1").matrix_world.to_quaternion()
        ahead_, over = q_ @ V((0, 0, -1)), q_ @ V((0, -1, 0))
        nose = (ahead_ + over * 0.12 + V((0.5, 0, 0.1))).normalized()
        p = gpos("A", "Palma-1", (7, -17, -20))
        # The other hand holds on to the table while he throws, and drums on it during the flight.
        rest_hand("A", 1, t, (1, -72, -58, 0), (16, -72, -58, 0), (26, -62, -62, 0), (44, -64, -60, 0), (58, -64, -60, 0), (62, -65, -60, 9), (66, -64, -60, 0), (70, -65, -60, 7), (74, -64, -60, 0), (92, -64, -60, 0), (99, -66, -62, 16), (106, -72, -58, 0), (118, -72, -58, 0))
        s = through(max(throw, min(94, t + 1)), course)
        yaw, down = sight((132, -45, 100), s, -14, 40, 30)
        animal(
            "D",
            t,
            138,
            0,
            -10,
            -14,
            yaw=at(t, 1, -24, 20, -28, throw, yaw) if t < throw else at(t, 88, yaw, 95, 4, 108, 2, 118, -10),
            down=at(t, 1, 2, 20, -4, throw, down) if t < throw else at(t, 86, down, 94, -7, 97, 3, 102, -5, 118, -2),
            tilt=at(t, 1, 3, 24, -5, 46, 6, 66, -6, 84, 3, 94, 0, 97, 3, 104, -3, 118, 2),
            ear=at(t, 1, 3, 28, 12, 60, 4, 92, 2, 95, 15, 104, 3) + 2 * sin(0.2 * t),
            up=at(t, 88, 0.6, 94, 1, 106, 1, 114, 0),
            blink=max(blink(t, 34, 74), at(t, 93, 0, 95, 1, 97, 1, 101, 0), blink(t, 110)),
            happy=at(t, 1, 0.4, 40, 0.5, 90, 0.1, 100, 0.05, 110, 1),
            hz=at(t, 93, 0, 96, -4, 102, 0),
            tail=66 + (10 + 8 * sm((t - 104) / 8)) * sin((0.3 + 0.35 * sm((t - 104) / 8)) * t),
        )
        # In the fist, then through the air, then on the head of Maple, moving with it.
        if t <= throw:
            point, ahead = p + nose * 9, nose
            roll = 12
            away[0] = point - V(course[0][1:])
        elif t < 94:
            point = through(t, course) + away[0] * (1 - sm((t - throw) / 7))
            ahead = (through(min(94, t + 0.4), course) - through(t - 0.4, course)).normalized()
            roll = at(t, throw, 12, 40, -20, 50, 16, 62, 22, 78, -26, 88, 12, 94, -26)
            if t > 88:
                ahead = ahead.lerp(V((-0.86, -0.42, 0.06)), sm((t - 88) / 6)).normalized()
            if t > 90:
                point = point.lerp(top() + V((0, 0, 3)), sm((t - 90) / 4))
        else:
            point = top() + V((0, 0, 2 + at(t, 94, 0, 97, 5, 100, 0)))
            tip = rig("D", "galva").matrix_world.to_quaternion()
            ahead = tip @ V((-0.8, -0.58, 0.05 + 0.1 * at(t, 94, 0, 97, 1, 101, -0.6, 105, 0)))
            roll = -26
        ahead = ahead.normalized()
        across = V((0, 0, 1)).cross(ahead).normalized()
        q_ = Matrix((ahead, across, ahead.cross(across))).transposed().to_quaternion() @ Quaternion((1, 0, 0), radians(roll))
        put(plane, "location", point)
        put(plane, "rotation_euler", q_.to_euler())
        shade("D", 138, 78, 10, 1.1, 0)

    mark("Papīra lidmašīna", 118, fly, (20, "Atvēziens"), (throw, "Metiens"), (52, "Cilpa"), (94, "Nosēšanās"))


def fluff():
    """The mesh of one dandelion seed: a thin stalk along +z with a crown of hairs on top."""
    v, f = [], []

    def rod(a, b, r):
        a, b = V(a), V(b)
        w = (b - a).normalized()
        u = w.orthogonal().normalized()
        n = w.cross(u)
        k = len(v)
        for p in (a, b):
            for i in range(3):
                v.append(tuple(p + r * (cos(i * 2.094) * u + sin(i * 2.094) * n)))
        f.extend((k + i, k + (i + 1) % 3, k + 3 + (i + 1) % 3, k + 3 + i) for i in range(3))

    rod((0, 0, -1), (0, 0, 15), 0.5)
    rod((0, 0, -4), (0, 0, 1), 1.3)
    for i in range(11):
        a = i * 2 * pi / 11
        rod((0, 0, 15), (8.4 * cos(a), 8.4 * sin(a), 19 + 1.6 * (i % 2)), 0.52)
    return v, f


def build_pienene():
    meadow = root("Pienene")
    lawn = material("Zāle", (0.17, 0.4, 0.1))
    ground(meadow, 452, lawn)
    dice = random.Random(5)
    for i in range(58):
        x = -215 + i * 7.6 + dice.uniform(-3, 3)
        h = dice.uniform(9, 21)
        bend = dice.uniform(-8, 8)
        tube(meadow, "Zāles stiebrs", grass if i % 3 else lawn, [(x, -168, -2, 1.3), (x + bend * 0.3, -170, h * 0.6, 1), (x + bend, -172, h, 0.1)], 1.7)
    gold = material("Pieneņu dzeltens", (0.98, 0.6, 0.03))
    for x, z, r in ((-28, 21, 9), (196, 16, 8), (-196, 14, 7)):
        tube(meadow, "Kāts", grass, [(x, -176, -4), (x + 1, -176, z)], 1.5)
        oval(meadow, "Zieds", gold, x + 1, -177, z + 2, r, r * 0.9, r * 0.6)
    hair = plain("Pūkas", (0.6, 0.52, 0.4), 0.9)
    pip = plain("Sēkla", (0.2, 0.1, 0.04), 0.8)
    stem = jointAt(rig("M", "Palma1"), "Pienene", -7, 0, -3.3)
    # Local -y is the thumb side of the hand.
    tube(stem, "Kāts", grass, [(0, 44, 5), (0, 18, 1), (0, 0, 0), (0, -44, 0)], 2.1)
    heart = V((0, -47, 0))
    oval(stem, "Galviņa", lawn, *heart, 4.4, 4.4, 4.4)
    verts, faces = fluff()
    shape = newmesh("Pūka", meadow, verts, faces, [hair, pip]).data
    for i, face_ in enumerate(shape.polygons):
        face_.material_index = 1 if 3 <= i < 6 else 0
    layer.objects.unlink(bpy.data.objects["Pūka"])
    seeds = []
    count = 54
    for i in range(count):
        z = 1 - 2 * (i + 0.5) / count
        a = i * 2.39996
        r = (1 - z * z) ** 0.5
        o = bpy.data.objects.new("Pūka", shape)
        layer.objects.link(o)
        o.parent = meadow
        seeds.append((o, V((r * cos(a), z, r * sin(a)))))
    dice.shuffle(seeds)
    blown = 28  # these play with the cat
    spare = 12  # these leave upwards at once, so that half of the flower is bare
    sneeze = 83
    # In the air: a place around the cat at the sneeze, then where it lands or leaves.
    plan = []
    for i in range(blown):
        first = 24 + 22 * (i / blown) ** 1.25
        around_ = V((dice.uniform(-205, -28), -95 + dice.uniform(-20, 25), dice.uniform(50, 225)))
        plan.append((first, around_, V((dice.uniform(110, 205), dice.uniform(-150, -80), dice.uniform(70, 300))), dice.uniform(0, 6.28)))
    for i in range(spare):
        aloft = V((dice.uniform(-230, 20), -95 + dice.uniform(-20, 25), dice.uniform(270, 300)))
        plan.append((25 + 1.7 * i, aloft, aloft, dice.uniform(0, 6.28)))
    # One lands on the nose. After the sneeze four come down on the hat and the sweater of Mija.
    on_nose = 5
    landed = {3: (8, -44, 66), 9: (-15, -41, 62), 14: (34, -26, 70), 20: (6, -14, 79)}

    def mia(t):
        blow = at(t, 14, 0, 22, 1, 45, 1, 51, 0)
        wind = at(t, sneeze, 0, sneeze + 4, 1, sneeze + 12, 0)
        actorhead(
            "M",
            t,
            104,
            184,
            8,
            -36,
            yaw=at(t, 1, -2, 12, -10, 46, -8, 62, -14, 82, -12, sneeze + 5, -4, 102, 4, 118, 2),
            down=at(t, 1, 14, 12, 0, 17, -4, 24, 5, 46, 4, 58, -4, 74, 6, sneeze + 5, -6, 103, 4, 118, 2),
            tilt=at(t, 1, 5, 17, -3, 40, 2, 62, 6, 82, 1, 90, -6, 108, 7, 118, 6),
            smile=at(t, 1, 0.6, 13, -0.3, 45, -0.3, 53, 0.8, 80, 0.7, 87, 0.1, 100, 1),
            blink=max(blink(t, 8, 66), at(t, sneeze + 1, 0, sneeze + 4, 1, sneeze + 11, 1, sneeze + 16, 0)),
            turn=4 * blow,
        )
        b = rig("M", "stāja")
        put(b, "rotation_euler", (radians(3 + 4 * blow - 5 * wind),) + tuple(b.rotation_euler)[1:])
        bpy.context.view_layer.update()
        lips = gpos("M", "galva", (0, -46, -9))
        ahead = (gpos("M", "galva", (0, -100, -9)) - lips).normalized()
        near = at(t, 1, 0, 14, 1, 48, 1, 62, 0)
        ball = lips + ahead * (50 + 8 * (1 - near)) + V((-10, -18, -30)) * (1 - near) + V((0, 0, -4))
        up = V((-0.36, -0.05, 0.93)).normalized()
        flat = (V((-0.62, 0.78, 0)) - up * V((-0.62, 0.78, 0)).dot(up)).normalized()
        fingers = -flat.cross(up)
        hold("M", 1, ball - up * 47 - flat * 7 - fingers * 3.3, up, flat, V((0.5, -0.5, -1)))
        # She props herself on the other hand, in the grass. It jumps when she sneezes.
        rest_hand("M", -1, t, (1, 62, -50, 0), (14, 62, -50, 0), (24, 56, -56, 0), (48, 58, -54, 0), (sneeze - 8, 60, -52, 0), (sneeze, 62, -54, 16), (sneeze + 6, 60, -54, 0), (106, 60, -54, 0), (118, 62, -50, 0))

    def crown():
        bpy.context.view_layer.update()
        q_ = rig("M", "Palma1").matrix_world
        return q_ @ V((-7, -47, -3.3)), q_.to_quaternion()

    anchors = {}

    def wish(t):
        setScene("MK", 486, 150, meadow)
        build = at(t, 66, 0, 74, 0.7, sneeze - 3, 1, sneeze, 0)  # it breathes in
        out = at(t, sneeze - 1.5, 0, sneeze + 1, 1, sneeze + 4, 0.7, sneeze + 12, 0)
        animal(
            "K",
            t,
            -122,
            0,
            -8,
            26,
            yaw=at(t, 1, 14, 20, 12, 36, -4, 50, 14, 62, 2, 74, 0, sneeze, 4, 100, 10, 118, 14),
            down=at(t, 1, 2, 20, -6, 36, -20, 50, -12, 62, 0, 70, -4) - 22 * build + 31 * out,
            tilt=at(t, 1, -3, 26, 6, 44, -6, 60, 3, 72, -2, sneeze, 0, 100, 8, 118, 9),
            gaze=at(t, 1, 0.5, 40, -0.5, 56, 0, 118, 0.5),
            up=at(t, 1, 0, 40, 0.8, 58, -0.7, 74, 0.3, 100, 0.2),
            blink=max(blink(t, 30, 52), at(t, 70, 0, 78, 0.6, sneeze - 1, 1, sneeze + 7, 1, sneeze + 13, 0)),
            happy=at(t, 1, 0.3, 40, 0.5, 60, 0.1, 100, 0.2, 114, 0.9),
            ear=at(t, 58, 0, 70, -0.3, sneeze, -0.7, sneeze + 10, 0),
            hz=4 * build - 9 * out,
            jaw=0.55 * build + out,
            lean=5 * out,
            tail=-12 + 8 * sin(0.2 * t),
        )
        bpy.context.view_layer.update()
        head_ = rig("K", "galva").matrix_world.copy()
        nose = head_ @ V((0, -37, 9))
        mia(t)
        core, q_ = crown()
        hat = rig("M", "galva").matrix_world.copy()
        face_k = gpos("K", "galva", (0, 0, 6))
        face_m = gpos("M", "galva", (0, 0, -14))

        def beside(p, middle, r, k):
            """Bends a path round a face, so that nothing flies through it or hides it."""
            x_, z_ = p.x - middle.x, p.z - middle.z
            d_ = max(1, hypot(x_, z_))
            wide_ = (d_**4 + (r * k) ** 4) ** 0.25 / d_
            return V((middle.x + x_ * wide_, p.y, middle.z + z_ * wide_))

        for i, (o, d) in enumerate(seeds):
            place_ = core + q_ @ (d * 5)
            turned = V((0, 0, 1)).rotation_difference(q_ @ d)
            if i >= blown + spare or t < plan[i][0]:
                # The last ones tremble in the breath.
                put(o, "location", place_)
                put(o, "rotation_euler", turned.to_euler())
                put(o, "scale", (1, 1, 1))
                anchors[i] = place_.copy(), turned.copy()
                continue
            first, spot_, gone, phase = plan[i]
            size_ = 1
            a, qa = anchors.setdefault(i, (place_.copy(), turned.copy()))
            u = cap((t - first) / (sneeze - first))
            sway = V((7 * sin(0.13 * t + phase), 0, 5 * sin(0.17 * t + 2 * phase)))
            target = nose + V((0, -2, 2)) if i == on_nose else spot_
            if i == on_nose:
                u = cap((t - first) / (62 - first))
            fast = 1 - (1 - u) ** 2.6
            p = a.lerp(target, fast) + sway * min(1, 4 * u) * (0 if i == on_nose and u >= 1 else 1 - (u if i == on_nose else 0))
            upright = Quaternion((0, 1, 0), 0.35 * sin(0.11 * t + phase)) @ Quaternion((1, 0, 0), 0.5 * sin(0.09 * t + phase))
            q2 = qa.slerp(upright, sm(3 * u))
            if i == on_nose and u >= 1:
                p, q2 = target, head_.to_quaternion() @ Quaternion((1, 0, 0), 1.05)
            if t > sneeze:
                w = cap((t - sneeze) / 15)
                w = 1 - (1 - w) ** 2.2
                goal = hat @ V(landed[i]) if i in landed else gone
                p = p.lerp(goal, w) + V((0, 0, (190 if i in landed else 60) * w * (1 - w)))
                if i in landed and w >= 1:
                    q2 = hat.to_quaternion() @ Quaternion((0, 1, 0), 0.012 * landed[i][0]) @ Quaternion((1, 0, 0), 0.5)
                elif i not in landed:
                    p += V((14, 0, 8)) * max(0, (t - sneeze - 15) / 20)
                    size_ = 1 - sm((t - sneeze - 9 - 2 * phase) / 12)  # carried away
                    q2 = Quaternion((0, 1, 0), 0.9 * w) @ q2
                if i not in landed:
                    p = beside(p, face_m, 74, sm(3 * w))
            if i != on_nose:
                p = beside(p, face_k, 76 + 15 * sin(5 * phase), sm(4 * u) * (1 - sm((t - sneeze - 4) / 8)))
            if i >= blown:
                size_ = 1 - sm((u - 0.55) / 0.3)
            size_ *= 1 + (0.5 if i == on_nose else 0.35) * sm(2 * u)
            put(o, "location", p)
            put(o, "rotation_euler", q2.to_euler())
            put(o, "scale", (max(0.001, size_),) * 3)

    mark("Pienene", 118, wish, (24, "Pūš"), (62, "Uz deguna"), (sneeze, "Apčī!"), (100, "Uz cepures"))


def stitches():
    """One knitted row as a mesh: a line of stitches shaped like a V. x along the scarf, y across it."""
    v, f = [], []
    for k in range(6):
        for side in (-1, 1):
            y0 = (k - 2.5) * 5.6 + side * 1.45
            lean = side * 0.5
            base = len(v)
            rings, count = 5, 8
            for i in range(rings + 1):
                a = pi * i / rings
                for j in range(count):
                    b = 2 * pi * j / count
                    x, y, z = -6.4 * cos(a), 2.05 * sin(a) * cos(b), 2.7 * sin(a) * sin(b)
                    v.append((x * cos(lean) - y * sin(lean), y0 + x * sin(lean) * 0.55 + y * cos(lean), z))
            for i in range(rings):
                for j in range(count):
                    a, b = base + i * count + j, base + i * count + (j + 1) % count
                    f.append((a, b, b + count, a + count))
    # A dark core closes the gaps between the stitches.
    n = len(v)
    v += [(x, y, z) for z in (-0.9, 0.9) for x, y in ((-4.8, -16), (4.8, -16), (4.8, 16), (-4.8, 16))]
    f += [(n, n + 3, n + 2, n + 1), (n + 4, n + 5, n + 6, n + 7), (n, n + 1, n + 5, n + 4), (n + 2, n + 3, n + 7, n + 6), (n + 1, n + 2, n + 6, n + 5), (n + 3, n, n + 4, n + 7)]
    return v, f


def yarn_(name, color):
    m = material(name, color)
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Roughness"].default_value = 0.95
    b.inputs["Sheen Weight"].default_value = 0.5
    b.inputs["Specular IOR Level"].default_value = 0.12
    return m


def knitting(stage, tones):
    """Gives a function that adds one knitted row in the chosen tone."""
    meshes, knitted = [], stitches()
    for m in tones:
        o = newmesh("Valdziņi", stage, *knitted, [m])
        meshes.append(o.data)
        remove(o)

    def row(par, tone, at_=(0, 0, 0)):
        o = bpy.data.objects.new("Valdziņi", meshes[tone % len(meshes)])
        layer.objects.link(o)
        o.parent = par
        o.location = at_
        return o

    return row


def build_salle():
    room = root("Garā šalle")
    table(room, 452)
    tones = [
        yarn_("Dzija sarkana", (0.62, 0.075, 0.045)),
        yarn_("Dzija krēma", (0.84, 0.68, 0.45)),
        yarn_("Dzija zaļzila", (0.02, 0.23, 0.21)),
        yarn_("Dzija dzeltena", (0.86, 0.42, 0.045)),
    ]
    row = knitting(room, tones)
    # Two needles, each in its own fist.
    for s in (-1, 1):
        g = jointAt(rig("M", "Palma" + str(s)), "Adata", -s * 7.4, 0, -3.3)
        tube(g, "Adata", brass, [(0, 15, 0), (0, 0, 0), (0, -48, 0, 0.9), (0, -54, 0, 0.25)], 1.9)
        oval(g, "Adatas gals", berry, 0, 17, 0, 4.4, 4.4, 4.4)
    # The knitted ribbon: rows of stitches from the needles to Maple.
    ribs = [row(room, i // 5) for i in range(58)]
    # The coils around Maple, one spiral. They follow her body.
    wrap = jointAt(room, "Šalles vijumi", 0, 0, 0)
    turns_, each = 3.6, 38
    total = int(turns_ * each)
    start_ = -0.35
    for i in range(total):
        u = i / total
        a = start_ - 2 * pi * u * turns_
        r = 47 + 3.5 * sin(pi * u) - 4 * u
        o = row(wrap, i // 5 + 1, (r * cos(a), 0.88 * r * sin(a), 19 + 54 * u + 2.2 * sin(a + 5 * u)))
        along_ = V((sin(a), -0.88 * cos(a), 0.05)).normalized()
        outward = V((cos(a), sin(a), 0.1 * cos(2 * a))).normalized()
        across_ = outward.cross(along_).normalized()
        o.rotation_euler = Matrix((along_, across_, along_.cross(across_))).transposed().to_euler()
        o.scale = (0.94, 0.49, 1.7)
    loose = jointAt(wrap, "Šalles gals", -14, -52, 74)
    for i in range(7):
        o = row(loose, i // 3 + 2, (0.5 * i, -1, -4 - 8.2 * i))
        o.rotation_euler = Matrix((V((0, 0, -1)), V((1, 0, 0)), V((0, -1, 0)))).transposed().to_euler()
        o.scale = (1, 0.92, 1.2)
    for i in range(6):
        tube(loose, "Bārkstis", tones[1], [(-10 + 5.2 * i, -1, -54), (-11 + 5.5 * i, -3, -61), (-12 + 5.6 * i, -2, -69)], 1.7)

    up_ = 55  # Maple appears

    def rise_(t):
        return at(t, 1, -190, up_ - 1, -190, up_ + 10, 9, up_ + 15, -4, up_ + 19, 0)

    def pull(t):
        """Mija tugs, the ribbon gets tight."""
        return at(t, 34, 0, 39, 1, 43, 0.2, 48, 1, 52, 0.3, up_, 0)

    def knit(t):
        setScene("MD", 486, 150, room)
        busy = at(t, 1, 1, 30, 1, 35, 0, 84, 0, 92, 1)
        beat = 0.62 * t
        tug = pull(t)
        actorhead(
            "M",
            t,
            98,
            186,
            8,
            -20,
            yaw=at(t, 1, 4, 14, -2, 26, 5, 34, -24, 44, -28, up_, -34, 74, -36, 86, -30, 96, 6, 106, 12, 118, 14),
            down=at(t, 1, 20, 14, 17, 26, 21, 34, 14, 44, 16, up_, 12, up_ + 6, -2, 76, 4, 92, 10, 104, 20, 118, 17),
            tilt=at(t, 1, 3, 16, -4, 30, 4, 40, -6, 50, 5, up_ + 4, -3, 74, 8, 90, 3, 106, -4, 118, 3),
            smile=at(t, 1, 0.6, 32, 0.5, 38, -0.1, 52, 0, up_, 0.1, up_ + 6, -0.3, 76, 1),
            lean=5 * tug - 4 * at(t, up_, 0, up_ + 4, 1, up_ + 14, 0),
            blink=max(blink(t, 20, 46, 88), at(t, up_, 0, up_ + 2, 1, up_ + 5, 0)),
        )
        bpy.context.view_layer.update()
        hub = V((75 + 6 * tug, -105, 99 + 6 * tug + at(t, up_, 0, up_ + 5, 7, up_ + 16, 0)))
        for s in (1, -1):
            wave = beat + (0 if s > 0 else 2.2)
            to = V((-0.75 * s, 0.05, (0.74 if s > 0 else 0.56) + 0.17 * busy * sin(wave))).normalized()
            fist_ = hub - to * 40 + V((2.4 * busy * cos(wave), 5 * s, 3.2 * busy * sin(wave)))
            palm = V((-s * (0.6 if s > 0 else 0.35), 0.25, -1))
            palm = (palm - to * palm.dot(to)).normalized()
            ELBOWS["M", s] = (0.6 * s, 0.4, -0.9)  # knitting elbows stand away from the body
            gesture("M", s, t, [(1, fist_, to, palm), (200, fist_, to, palm)], (s, 0.2, 0.05), 7.4)
        z = rise_(t)
        animal(
            "D",
            t,
            -112,
            z,
            -40,
            14,
            yaw=at(t, up_, 0, up_ + 14, 16, 84, 8, 96, -14, 118, -8),
            down=at(t, up_, -14, up_ + 6, 9, up_ + 12, 0, 84, 5, 98, -3, 118, 0),
            tilt=at(t, up_, 0, up_ + 8, -7, up_ + 16, 6, 88, -4, 104, 9, 118, 7),
            ear=at(t, up_, 30, up_ + 6, 26, up_ + 10, -4, up_ + 16, 4) + 2 * sin(0.2 * t),
            blink=max(at(t, up_ + 4, 1, up_ + 10, 0), blink(t, 82, 86, 108)),
            happy=at(t, up_, 0, 78, 0.2, 92, 1),
            jaw=at(t, 78, 0, 92, 0.6),
            tongue=0,
            tail=66 + 14 * sin(0.5 * t),
        )
        shade("D", -112, 78, 10, 1.1 * sm((t - up_) / 6), 0)
        bpy.context.view_layer.update()
        o = rig("D", "pozīcija")
        put(wrap, "location", o.location - V((0, 0, 113.5)))
        put(wrap, "rotation_euler", tuple(o.rotation_euler))
        turn(loose, 7 * sin(0.2 * t), at(t, up_, 24, up_ + 7, -12, up_ + 13, 6, up_ + 20, 0) + 2 * sin(0.17 * t))
        # From the needles down to the table, along it, and up into the coils.
        tip = hub + V((0, 4, -3))
        # Its end always hangs on the lowest coil. While she is under the table it goes over the edge.
        shown = sm((t - up_) / 9)
        o = rig("D", "pozīcija")
        around_ = Matrix.Rotation(o.rotation_euler.z, 3, "Z")
        middle = V((-112, -40, max(-62, z)))

        def coil(a, r, h):
            return middle + around_ @ V((r * cos(a), 0.88 * r * sin(a), h))

        join, inside = coil(start_ + 0.12, 50, 19), coil(start_ - 0.32, 45, 19)
        edge = coil(start_ + 0.5, 62, 0)
        edge.z = max(4, 0.6 * join.z)
        tight = max(tug, at(t, up_ - 1, 0, up_ + 8, 0.6, up_ + 18, 0.12))
        hidden = [V((-48, -98, 5)), V((-102, -66, 3)), V((-118, -46, -10)), V((-126, -42, -46))]
        path = [tip, V((58 + 12 * tug, -122, 58 + 26 * tight)), V((28, -124, 8 + 34 * tight)), V((-14, -114, 4 + 18 * tight)), *(a.lerp(b, shown) for a, b in zip(hidden, (edge.lerp(V((-14, -114, 4)), 0.35), edge, join, inside)))]
        rows_ = [(i, *p) for i, p in enumerate(path)]
        span_ = len(path) - 1
        line_ = [through(span_ * i / 200, rows_) for i in range(201)]
        gone_ = [0]
        for a, b in zip(line_, line_[1:]):
            gone_.append(gone_[-1] + (b - a).length)
        step = gone_[-1] / len(ribs)
        k = 0
        for i, rib in enumerate(ribs):
            goal = (i + 0.5) * step
            while gone_[k + 1] < goal and k < 199:
                k += 1
            p = line_[k].lerp(line_[k + 1], (goal - gone_[k]) / max(1e-6, gone_[k + 1] - gone_[k]))
            d = (line_[min(200, k + 4)] - line_[max(0, k - 3)]).normalized()
            d = d.lerp(V((-1, 0, max(-0.25, d.z))), sm((i - 30) / 9) * (1 - shown)).normalized()
            # The ribbon hangs flat to the viewer below the needles and lies down on the table.
            stand = 0.42 + 0.58 * sm(1 - i / 16) + 0.58 * sm((i - 42) / 9) * shown
            wide = V((0, 1, 0)) * max(0, 1 - stand) + V((d.z, 0, -d.x)) * stand
            wide = (wide - d * wide.dot(d)).normalized()
            q_ = Matrix((d, wide, d.cross(wide))).transposed().to_quaternion()
            put(rib, "location", p)
            put(rib, "rotation_euler", q_.to_euler())
            put(rib, "scale", (step / 8.0, (0.4 + 0.6 * sm(i / 6)) * (1 - 0.48 * sm((i - 42) / 9) * shown), 1.15 + 0.5 * sm((i - 42) / 9) * shown))
        # Everything of the coils that is still below the table is hidden by its edge.

    mark("Garā šalle", 118, knit, (36, "Iestrēga"), (up_, "Ietīta"), (92, "Vēl rindiņa"))


def slipper(parent, name, x, y):
    """A big felt slipper. The toe points along -x, the heel is open."""
    g = jointAt(parent, name, x, y, 0)
    felt = material("Čības filcs", (0.03, 0.3, 0.28))
    wool = material("Čības vilna", (0.93, 0.8, 0.58))
    profile = []
    count, along = 40, 26
    # Cross-sections from the toe to the heel: x, half width, height.
    cuts = [(-60, 0.4, 5), (-58.5, 9, 11), (-55, 18, 17), (-50, 25, 24), (-38, 31, 33), (-20, 33, 42), (0, 33, 47), (18, 33, 40), (36, 32, 33), (50, 27, 30), (58, 18, 28), (61, 5, 26)]
    v, f = [], []
    for xx, half, h in cuts:
        for i in range(count + 1):
            a = pi * i / count
            side = -cos(a)
            up = sin(a) ** 0.62
            v.append((xx, 1.16 * half * (abs(side) ** 0.8) * (1 if side > 0 else -1), 4 + (h - 4) * up))
    n = count + 1
    for j in range(len(cuts) - 1):
        for i in range(count):
            mid = -cos(pi * (i + 0.5) / count)
            if 6 <= j <= 9 and abs(mid) < 0.8:
                continue  # the opening for the foot
            f.append((j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i))
    f.append(tuple((len(cuts) - 1) * n + i for i in range(n)))  # the back of the heel
    o = newmesh("Virsa", g, v, f, [felt])
    o.modifiers.new("Biezums", "SOLIDIFY").thickness = 4
    sub = o.modifiers.new("Gludums", "SUBSURF")
    sub.levels = sub.render_levels = 1
    outline = [(-60, 0), (-55, 20), (-40, 32), (-10, 35), (30, 34), (52, 28), (62, 0), (52, -28), (30, -34), (-10, -35), (-40, -32), (-55, -20)]
    base = [(1.03 * a, 1.18 * b, z) for z in (0, 7) for a, b in outline]
    m = len(outline)
    quads = [(i, (i + 1) % m, m + (i + 1) % m, m + i) for i in range(m)] + [tuple(range(m))[::-1], tuple(range(m, 2 * m))]
    s = newmesh("Zole", g, base, quads, [wood])
    bev = s.modifiers.new("Mala", "BEVEL")
    bev.width, bev.segments = 2.4, 3
    # A fleece roll around the opening.
    rim = [(0, 0, 49), (2, -23, 45), (16, -34, 36), (38, -34, 33), (55, -21, 31), (61, 0, 30), (55, 21, 31), (38, 34, 33), (16, 34, 36), (2, 23, 45)]
    fleece = tube(g, "Vilna", wool, rim, 6.2, True)
    data = bpy.data.meshes.new_from_object(fleece.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    remove(fleece)
    fleece = bpy.data.objects.new("Vilna", data)
    layer.objects.link(fleece)
    fleece.parent = g
    return g


def build_cibas():
    room = root("Čības")
    cloth = material("Krēsla audums", (0.62, 0.2, 0.1))
    chair = jointAt(room, "Krēsls", -166, -8, 0)
    cube(chair, "Sēdeklis", cloth, 0, 0, 62, 164, 124, 48, 18)
    cube(chair, "Atzveltne", cloth, 0, 62, 158, 166, 42, 220, 20)
    for s in (-1, 1):
        cube(chair, "Rokturis", cloth, 92 * s, -4, 88, 34, 132, 106, 16)
        for y in (-44, 48):
            tube(chair, "Kāja", wood, [(74 * s, y, 42), (80 * s, y, 5)], 6)
    pouf = jointAt(room, "Pufs", 26, -92, 0)
    velvet = material("Pufa audums", (0.9, 0.72, 0.46))
    lathe("Pufs", pouf, [(0.01, 0), (46, 0), (52, 7), (53, 30), (52, 48), (46, 56), (0.01, 58)], [velvet], lambda k: 0)
    tube(pouf, "Vīle", cloth, [(52.5 * cos(i * pi / 10), 52.5 * sin(i * pi / 10), 49) for i in range(20)], 2, True)
    carried_ = slipper(room, "Čība", 0, 0)
    other = slipper(room, "Otra čība", 208, -20)
    # Hide what is below the floor inside the second slipper.
    cutmat = bpy.data.materials.new("Zem grīdas")
    cutmat.use_nodes = True
    tree = cutmat.node_tree
    tree.links.new(tree.nodes.new("ShaderNodeHoldout").outputs[0], tree.nodes.get("Material Output").inputs[0])
    cube(room, "Zem grīdas", cutmat, 232, -70, -68, 70, 1, 112, 0.1).visible_shadow = False

    hips = 88 + 26
    ax = -160
    take = 52

    def dog(t):
        # She already stands in the picture and hops on the spot: nothing may be cut by its edge.
        hop = 0
        for a, b, h in ((3, 11, 24), (14, 24, 44), (29, 39, 36)):
            if a < t < b:
                u = (t - a) / (b - a)
                hop = h * 4 * u * (1 - u)
        base = 57 * sm((t - 29) / 7)
        x = at(t, 1, 130, 3, 130, 11, 124, 14, 124, 24, 126, 29, 126, 39, 28)
        squash = sum(sm(1 - abs(t - k) / 3) for k in (12, 26, 40))
        animal(
            "D",
            t,
            x,
            base + hop - 5 * squash,
            -96,
            at(t, 1, -52, 38, -48, 60, -40, 78, 10, 96, 24, 124, 12),
            yaw=at(t, 1, -8, 38, -4, 60, -6, 72, 14, 84, 26, 100, 22, 114, -14, 124, -16),
            down=at(t, 1, 0, 38, -2, 46, -16, take, -14, 60, -8, 80, 8, 100, 10, 124, 0),
            tilt=at(t, 1, 0, 40, -4, 60, 6, 78, -5, 94, 9, 112, -4, 124, 5) + 4 * sin(pi * min(hop, 44) / 88),
            ear=0.55 * hop + at(t, 40, 0, 44, 10, 52, 3) + 2 * sin(0.2 * t),
            happy=at(t, 1, 0.55, take, 0.55, 58, 1, 76, 0.4, 92, 0.3, 104, 0.9, 124, 0.8),
            tongue=at(t, take, 0, 60, 0.9, 76, 0),
            blink=blink(t, 20, 48, 66, 98),
            spring=at(t, 3, 0, 5, -9, 10, 6, 12, 0) + at(t, 14, 0, 17, -11, 22, 7, 25, 0) + at(t, 29, 0, 32, -14, 37, 7, 40, 0) + at(t, take + 2, 0, take + 7, -7, 72, 0),
            tail=66 + 16 * sin(0.55 * t),
        )
        leap_legs(t, (3, 12), (14, 25), (29, 40))
        scaled("D", 1.06)
        shade("D", x if t < 35 else 2300, 84, 10, max(0.4, 1.15 - hop / 90) * (1 - sm((t - 29) / 5)), 0)
        bpy.context.view_layer.update()

    def mouthful():
        """The slipper hangs by its heel from the mouth."""
        q_ = rig("D", "galva").matrix_world
        m = gpos("D", "purniņš") + q_.to_3x3() @ V((0, -9, -6))
        face_ = q_.to_quaternion() @ V((0, -1, 0))
        return m, face_

    anchor = [V((0, 0, 0))]

    def seat(t):
        setScene("AKD", 664, 214, room)
        reach_ = at(t, 38, 0, take, 1, 60, 1, 74, 0.35, 90, 0.2, 124, 0.1)
        find = at(t, 78, 0, 90, 1)
        dog(t)
        m, face_ = mouthful()
        yaw, down = sight((-150, -60, 370), m if t < 60 else V((-80, -140, 280)), 30, 34, 26)
        humanbody(
            "A",
            t,
            ax,
            30,
            -36,
            hips - 272,
            forward=3 + 17 * reach_,
            yaw=at(t, 1, 14, 24, 18, 38, yaw + 6) if t < 38 else at(t, 60, yaw, 70, -12, 80, -8, 90, 22, 108, 24, 118, 4, 124, 2),
            down=at(t, 1, 8, 24, 12, 38, down) if t < 38 else at(t, 60, down, 70, 20, 80, 14, 90, 18, 110, 16, 124, 5),
            tilt=at(t, 1, 0, 38, 5, 60, -3, 74, 7, 90, -7, 106, -4, 124, 8),
            turn=-5 * reach_,
            smile=at(t, 1, 0.6, 60, 0.95, 78, 0.5, 90, 0, 104, 0.2, 114, 1),
            blink=blink(t, 14, 50, 84, 92, 112),
        )
        seated_feet("A", hips)
        # At rest the hands lie on the thighs.
        bpy.context.view_layer.update()

        def lap(s, k=0.72, lift=0.0, thick=21):
            knee, hip_ = gpos("A", "Shin" + str(s)), gpos("A", "Thigh" + str(s))
            along = (knee - hip_).normalized()
            return hip_.lerp(knee, k) + V((0, 0, thick + lift)), V((-s * 0.8, -0.2, 0)) + along * 0.3, V((0, 0, -1))

        # The hand that is nearer to Maple takes the slipper by the far edge of its opening:
        # the fingers go inside, the palm lies on the fleece. It stays in that grip and hangs from it.
        held = sm((t - take - 3) / 14)
        sway = (10 * sin(0.5 * t) * (1 - sm((t - 40) / 8))) + 5 * sin(0.42 * t) * held * (1 - sm((t - 84) / 14))
        pitch = -28 + 14 * held + 0.5 * sway
        q_ = Quaternion((0, 0, 1), radians(30 + 14 * held)) @ Quaternion((0, 1, 0), radians(pitch)) @ Quaternion((1, 0, 0), radians(34 * held))
        edge = V((25, 34, 34))
        if t <= take + 3:
            anchor[0] = m + V((-1, 1, -3)) - q_ @ V((57, 0, 31)) + q_ @ edge
            point = anchor[0]
        else:
            point = through(t, [(take + 3, *anchor[0]), (60, *(anchor[0] + V((-12, -30, 24)))), (71, -64, -122, 230), (82, -66, -122, 228), (97, -78, -112, 204), (124, -78, -112, 202)])
        thumb, palm = q_ @ V((-1, 0, 0)), q_ @ V((0, -0.35, -0.94))
        grip_ = point, thumb, palm
        over_ = point + V((-14, 16, 22)), thumb, palm
        gesture("A", 1, t, [(1, *lap(1)), (30, *lap(1)), (44, *over_), (take - 2, *grip_), (200, *grip_)], (0.6, 0.5, -1), 6)
        put(carried_, "rotation_euler", q_.to_euler())
        put(carried_, "location", point - q_ @ edge)
        # His free hand lives along: pats on the thigh call Maple, then it props him on the knee
        # while he leans out. It holds the toe of the slipper while he looks inside, and asks
        # whose slipper the other one is now.
        pat = sum(25 * sin(pi * cap((t - a) / 9)) ** 1.5 for a in (3, 15)) + 14 * sin(pi * cap((t - 26) / 8))
        own = lap(-1, at(t, 1, 0.7, 28, 0.7, 44, 0.95, 124, 0.95), pat, at(t, 28, 21, 44, 15))
        own = own[0], V((0.9, 0.25, 0)), own[2]  # the fingers follow the forearm
        about = Matrix.Rotation(rig("A", "pozīcija").rotation_euler.z, 3, "Z")
        toe = (point - q_ @ edge + q_ @ V((-52, 6, 6)), V((-0.55, -0.29, 0.64)), V((0.75, -0.1, 0.6)))
        show, up_ = V((-0.8, -0.5, 0.3)), V((0.3, -0.35, 1))
        ask = (gpos("A", "Sleeve-1") + about @ V((-60, -88, -56 + 6 * sin(0.7 * (t - 98)))), about @ show.cross(up_).normalized(), about @ up_)
        gesture("A", -1, t, [(1, *own), (57, *own), (69, *toe), (88, *toe), (97, *ask), (109, *ask), (118, *toe), (124, *toe)], (-0.7, 0.6, -0.6), 5)
        # The cat sleeps in the other one, until somebody asks.
        wake = at(t, 88, 0, 96, 1.12, 101, 1)
        breath = 0.02 * sin(0.14 * t)
        animal(
            "K",
            t,
            232,
            0,
            -20,
            -20,
            yaw=at(t, 1, 6, 88, 6, 98, -16, 112, -12, 124, 4),
            down=at(t, 1, 24, 88, 24, 96, -8, 104, -4, 113, 3, 124, 12),
            tilt=at(t, 1, 12, 88, 12, 97, -8, 110, 5, 124, 13),
            blink=at(t, 1, 1, 92, 1, 99, 0.1, 110, 0.25, 116, 1),
            happy=at(t, 1, 0.3, 90, 0.2, 100, 0.1, 118, 0.7),
            ear=at(t, 86, -0.2, 92, 0.5, 100, 0.1) + 0.1 * sin(0.2 * t),
            tail=30,
        )
        low_ = 0.56 + breath + 0.24 * wake
        put(rig("K", "pozīcija"), "scale", (0.74, 0.74, low_))
        put(rig("K", "pozīcija"), "location", (236, -12, 96.6 * low_ + 5))
        shade("K", 212, 92, 9, 1.1, 0)
        shade("B", -92, 232, 14, 1.05, 0)  # one shadow for the chair, him and the pouf
        shade("A", 2300, 1, 1, 0)
        for s in (-1, 1):
            shade("A" + str(s), 2300, 1, 1, 0)
        turn(other, 0, 0, 0)

    # The elbow stands away from the body, so that the palm can lie on the slipper.
    ELBOWS["A", 1] = lambda f: (1, 0.2, 0.15) if f > 36 else None
    ELBOWS["A", -1] = lambda f: (-1, 0.2, -0.1) if f < 56 else (-0.8, 0.35, -0.7)
    mark("Čības", 124, seat, (14, "Lēciens"), (take, "Paņem"), (74, "Apskata"), (96, "Aizņemta"))


def build_sniegavirs():
    yard = root("Sniegavīrs")
    snow = material("Sniegs", (0.6, 0.68, 0.78))
    ground(yard, 452, snow)
    for x, w, h in ((-190, 60, 15), (-60, 84, 11), (96, 70, 9), (190, 52, 17)):
        oval(yard, "Kupena", snow, x, -128, 0, w * 0.62, 40, h)
    step_ = oval(yard, "Kupena", snow, -10, -116, 0, 88, 34, 25)
    man = jointAt(yard, "Sniegavīrs", 4, -26, 0)
    oval(man, "Vēders", snow, 0, 0, 34, 66, 56, 58)
    head = jointAt(man, "Galva", 0, -2, 122)
    oval(head, "Galva", snow, 0, 0, 0, 46, 42, 42)
    row = knitting(yard, [yarn_("Sniegavīra šalle", (0.62, 0.075, 0.045)), yarn_("Šalles svītra", (0.84, 0.68, 0.45))])
    for i in range(30):
        a = i * pi / 15
        o = row(man, 0, (40 * cos(a), 35 * sin(a), 84 + 1.5 * sin(2 * a)))
        along_, outward = V((-sin(a), 0.88 * cos(a), 0)).normalized(), V((cos(a), sin(a), 0.25)).normalized()
        across_ = outward.cross(along_).normalized()
        o.rotation_euler = Matrix((along_, across_, along_.cross(across_))).transposed().to_euler()
        o.scale = (0.98, 0.56, 2.1)
    for i in range(7):
        o = row(man, 1 if i in (4, 5) else 0, (-24 - 1.1 * i, -40 - 3.4 * i + 0.17 * i * i, 80 - 7.9 * i))
        o.rotation_euler = Matrix((V((-0.12, -0.2, -1)).normalized(), V((1, 0, -0.12)).normalized(), V((0, -1, 0.2)).normalized())).transposed().to_euler()
        o.scale = (1, 0.62, 1.5)
    out = V((0.52, -0.85, 0)).normalized()  # he looks at Mija and at the viewer
    right_ = V((0.85, 0.52, 0))

    def stick(a, up, r=0):
        """A place on his face: degrees to the side and up."""
        d = (out * cos(radians(a)) + right_ * sin(radians(a))) * cos(radians(up)) + V((0, 0, 1)) * sin(radians(up))
        return V((d.x * (46 + r), d.y * (42 + r), d.z * (42 + r)))

    oval(head, "Bedrīte", material("Sniega ēna", (0.05, 0.07, 0.1)), *stick(0, -1, -6.4), 7.5, 7.5, 7.5)
    for a in (-27, 27):
        oval(head, "Acs", coal, *stick(a, 21), 5.4, 5.4, 6)
    for i in range(6):
        a = -30 + 12 * i
        oval(head, "Smaids", coal, *stick(a, -25 - 9 * (1 - (a / 32) ** 2)), 2.8, 2.8, 2.8)
    for z in (28, 52):
        oval(man, "Poga", coal, 38, -45 + abs(z - 34) * 0.1, z, 5, 5, 5)
    bucket = jointAt(head, "Spainis", 3, 0, 32)
    turn(bucket, 0, 8, 0)
    lathe("Spainis", bucket, [(0.01, 46), (24, 46), (26, 44), (32, 3), (35, 2), (35, -2), (32, -3)], [teal, aqua], lambda k: 1 if k in (3, 4) else 0)
    for a, b, c in (((-52, 4, 62), (-92, -8, 96), (-112, -10, 104)), ((-88, -7, 93), (-94, -10, 112), (-96, -12, 120))):
        tube(man, "Zars", wood, [a, b, c], 3.4)

    orange_ = material("Burkāns", (0.93, 0.3, 0.03))
    carrot = jointAt(yard, "Burkāns", 0, 0, 0)
    # The thick end is at the origin, the tip along +x.
    turned = lathe("Burkāns", jointAt(carrot, "Burkāns", 0, 0, 0), [(0.01, -4), (7, -3), (9, 1), (8.4, 12), (6.4, 32), (3.4, 50), (0.01, 60)], [orange_], lambda k: 0)
    turned.parent.rotation_euler.y = pi / 2
    for i, x in enumerate((7, 15, 24, 33)):
        r = 9 - 0.16 * x
        tube(carrot, "Rieva", wood, [(x, -r * cos(b), r * sin(b)) for b in (-0.7 + 0.3 * i, -0.1 + 0.3 * i, 0.4 + 0.3 * i)], 0.55)
    socket = V((4, -26 - 2, 122)) + stick(0, -1, -5)
    ELBOWS["M", 1] = lambda f: (1, 0.35, 0.1) if f < 33 else (1, 0.35, -0.2) if 62 < f < 96 else None
    ready = 30  # the nose is in
    snatch = 66

    def dog(t):
        x = at(t, 1, -150, 46, -150, 58, -24, snatch, -4, snatch + 3, -6, 82, -146, 92, -142)
        y = at(t, 46, -14, 58, -96, snatch, -104, 76, -96, 88, -30)
        z = at(t, 1, 0, 46, 0, 58, 20, snatch, 23, snatch + 4, 20, 78, 2, 86, 0)
        z += 30 * sin(pi * cap((t - 46) / 11)) + 26 * sin(pi * cap((t - 70) / 12))
        animal(
            "D",
            t,
            x,
            z,
            y,
            at(t, 1, 18, 44, 22, 58, 40, snatch, 44, 74, 10, 86, 12, 118, 10),
            yaw=at(t, 1, 14, 20, 22, 40, 20, 58, 24, snatch, 26, 78, -14, 90, 0, 100, 16, 112, -20, 118, -22),
            down=at(t, 1, -4, 22, -10, 40, -4, 58, -2, snatch, 0, snatch + 3, -9, 80, 2, 92, -4, 104, 2, 118, -4),
            tilt=at(t, 1, 3, 24, -8, 42, 6, 58, -5, snatch, 0, 78, 6, 92, -5, 106, 8, 118, 4),
            ear=at(t, 1, 3, 54, 8, 64, 2, 72, 18, 82, 14, 88, -4, 94, 4) + 2 * sin(0.2 * t),
            happy=at(t, 1, 0.4, 30, 0.7, 50, 0.1, 118, 0.12),
            jaw=at(t, 30, 0.3, 46, 0, 59, 0, 63, 0.7, snatch, 0.12, 118, 0.12),
            tongue=0,
            spring=at(t, 46, 0, 50, -14, 56, 8, 59, 0) + at(t, 70, 0, 74, -10, 81, 8, 85, 0),
            gaze=at(t, 40, 0.5, 58, 0.8, 80, -0.3, 94, 0.9, 108, -0.9),
            up=at(t, 90, 0, 104, 0.4, 112, 0.9),
            blink=blink(t, 18, 44, 90, 102, 105),
            tail=66 + 12 * sin(0.3 * t) * (1 - 0.8 * sm((t - 88) / 6)),
        )
        leap_legs(t, (46, 58), (70, 83))
        shade("D", x, 78, 9, 1.0, 0)
        bpy.context.view_layer.update()
        q_ = rig("D", "galva").matrix_world
        return gpos("D", "purniņš") + q_.to_3x3() @ V((0, -3, -5)), q_.to_quaternion()

    def steal(t):
        setScene("MD", 486, 150, yard)
        press = at(t, 24, 0, ready, 1)
        mouth_, q_ = dog(t)
        proud = at(t, 40, 0, 50, 1, 78, 1, 90, 0)
        actorhead(
            "M",
            t,
            130,
            186,
            4,
            -36,
            yaw=at(t, 1, -14, 26, -16, 38, -12, 50, 42, 62, 46, 78, 42, 88, -14, 98, -18, 106, -34, 118, -32),
            down=at(t, 1, 8, 24, 11, 38, 6, 50, -6, 66, -9, 78, -4, 88, 9, 98, 7, 108, 12, 118, 9),
            tilt=at(t, 1, 3, 26, -5, 38, 6, 52, 8, 66, 4, 78, 7, 89, -3, 96, -8, 108, 7, 118, 9),
            smile=at(t, 1, 0.6, 38, 1, 78, 1, 87, 0.2, 93, -0.3, 104, -0.1, 114, 0.7),
            blink=max(blink(t, 12, 92, 95), at(t, 49, 0, 54, 1, 74, 1, 79, 0)),
            lean=at(t, 86, 0, 94, -4, 104, -2),
        )
        # She pushes the carrot in with the outer hand and rests.
        free = socket + out * at(t, 1, 42, 12, 30, 20, 22, 26, 4, ready, 0) + V((at(t, 1, 14, 18, 2, 24, 0), 0, at(t, 1, -34, 12, -10, 20, 0)))
        # The palm comes from above, the thumb points at the snowman, the tip leaves the fist behind.
        thumb, palm = -out + V((0, 0, 0.1)), V((0.12, 0, -1))
        back_ = V((0.85, 0.52, 0))
        pole = (0.7, 0.2, -1)
        near_ = in_line("M", 1, (190, -76, 66), (-0.7, 0.2, -0.6), pole, 5)
        beats = [(1, free + out * 50, thumb, palm), (ready + 3, socket + out * 50, thumb, palm), (ready + 5, socket + out * 50 + back_ * 13, thumb, palm), (ready + 11, *in_line("M", 1, (104, -104, 100), (-0.3, 0.1, -1), pole, 5)), (ready + 19, *near_), (ready + 28, None)]
        # "Where is it?": the open hand turns up beside her, the elbow stays low.
        f_, n_ = V((0.72, -0.5, 0.35)).normalized(), V((-0.2, -0.45, 0.85))
        n_ = (n_ - f_ * n_.dot(f_)).normalized()
        shrug = V((206, -88, 88)), n_.cross(f_), n_
        beats += [(88, None), (100, *shrug), (114, *shrug), (126, shrug[0] - V((2, 0, 5)), *shrug[1:])]
        gesture("M", 1, t, beats, (0.7, 0.2, -1), 5)
        arm("M", -1, 6, fold=12, reach=-14, elbow=-40)
        # Held, planted in the snow, then carried off across the mouth.
        if t <= snatch:
            put(carrot, "location", free)
            q2 = V((1, 0, 0)).rotation_difference(out)
        else:
            u = sm((t - snatch) / 5)
            along = q_ @ V((-0.97, -0.24, 0.05))
            q2 = V((1, 0, 0)).rotation_difference(out).slerp(V((1, 0, 0)).rotation_difference(along), u)
            put(carrot, "location", (mouth_ - q2 @ V((40 - 18 * u, 0, 0))))
        put(carrot, "rotation_euler", q2.to_euler())
        turn(head, 0, at(t, ready - 3, 0, ready, -4, ready + 6, 1, ready + 10, 0) + at(t, snatch, 0, snatch + 3, 5, snatch + 9, -2, snatch + 14, 0))

    mark("Sniegavīrs", 126, steal, (ready, "Deguns"), (snatch, "Cap!"), (92, "Kur palika?"))


def build_gabalins():
    room = root("Pēdējais gabaliņš")
    table(room, 506)
    size, deep, front = 84, 40, -92
    cream = plain("Klucis", (0.9, 0.78, 0.56), 0.7)
    paints = [
        plain("Loks sarkans", (0.74, 0.09, 0.045), 0.7),
        plain("Loks dzeltens", (0.95, 0.5, 0.05), 0.7),
        plain("Loks zaļš", (0.03, 0.42, 0.3), 0.7),
        plain("Loks zils", (0.05, 0.2, 0.46), 0.7),
    ]

    def block(name, middle):
        """A wooden cube with a quarter of a rainbow. `middle` is the side of its centre."""
        g = jointAt(room, name, 0, front, 0)
        cube(g, name, cream, 0, 0, 0, size, deep, size, 4)
        for k, m in enumerate(paints):
            outer, inner = 77 - 14 * k, 77 - 14 * k - 14.4
            v, f = [], []
            for i in range(19):
                a = pi / 2 * i / 18
                for r in (inner, outer):
                    v.append((middle * (size / 2 - r * cos(a)), -deep / 2 - 0.5 - 0.1 * k, -size / 2 + r * sin(a)))
            for i in range(18):
                q4 = (2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2)
                f.append(q4 if middle > 0 else q4[::-1])
            o = newmesh("Loks", g, v, f, [m])
            for p in o.data.polygons:
                p.use_smooth = False
            o.modifiers.new("Biezums", "SOLIDIFY").thickness = 1.4
        return g

    first, last = block("Klucis A", 1), block("Klucis B", -1)
    ends, far = 20, 104  # the place of the second block: beside the first, and one block away
    meet, back, tip_ = 21, 50, 55

    def spin_of(t):
        """The block is pushed slowly over its edge, then its own weight takes it down."""
        if t <= tip_:
            return 0
        if t <= 64:
            return 48 * sm((t - tip_) / 9) ** 1.2
        return at(t, 64, 48, 65, 53, 66, 61, 67, 72, 68, 90, 70, 85.5, 72, 90, 73.5, 88.5, 75, 90)

    ELBOWS["M", 1] = lambda f: (0.9, 0.55, at(f, 22, -0.9, 33, 0.25, 49, 0.25, 55, -0.6, 72, -0.8))

    def solve(t):
        setScene("KM", 552, 158, room)
        # The block hesitates on its corner before it falls.
        t = through(t, [(1, 1, 0, 0), (55, 55, 0, 0), (64, 63, 0, 0), (68, 65, 0, 0), (72, 68, 0, 0), (80, 77, 0, 0), (118, 118, 0, 0)]).x
        x = at(t, 9, far, meet, ends, 36, ends, back, far)
        knock = at(t, meet - 1, 0, meet + 1, -3, meet + 5, -2) + at(t, 67, 0, 68, -2.5, 71, -1.5)
        put(first, "location", (ends - size + knock, front, size / 2))
        angle = spin_of(t)
        a, half = radians(angle), size / 2
        if angle:
            x = far - half + (-half) * 0 + (cos(a) * half - sin(a) * half)
            z = sin(a) * half + cos(a) * half
        else:
            z = half
        middle = V((x + (knock if meet <= t < 36 or t > 67 else 0) * 0, front, z))
        put(last, "location", middle)
        # Before the turn the rainbow lies on its side.
        put(last, "rotation_euler", (0, pi / 2 - a, 0))
        doubt = at(t, meet + 1, 0, meet + 7, 1, 58, 1, 68, 0)
        joy = sm((t - 69) / 7)
        eye = V((x - 20, front, 60))
        yaw, down = sight((106, -40, 178), eye, -16, 40, 24)
        actorhead(
            "M",
            t,
            106,
            186,
            6,
            -16,
            yaw=yaw * (1 - joy) + at(t, 69, yaw, 80, -30, 92, -22, 102, 8, 118, 12) * joy,
            down=down * (1 - joy) + at(t, 69, down, 76, -3, 90, 9, 102, 1, 118, 3) * joy,
            tilt=at(t, 1, 3, 12, -4, meet + 2, 2, 30, -10, 40, -6, 50, 6, 64, 3, 70, -4, 84, 7, 102, -5, 118, 5),
            smile=at(t, 1, 0.7, meet, 0.7, meet + 6, -0.35, 42, -0.2, 50, 0.3, 66, 0.3, 74, 1),
            lean=-3 * at(t, 10, 0, meet, 1, 40, 0.6, back, 0) - 3 * at(t, tip_, 0, 64, 1, 74, 0),
            turn=-7 * at(t, 10, 0, meet, 1, 38, 1, back, 0) - 5 * at(t, tip_, 0, 64, 1, 76, 0),
            blink=max(blink(t, 28, 47, 88), at(t, 67, 0, 69, 0.8, 72, 0)),
        )
        # The other hand waits on the table, behind the blocks, and jumps with the thud.
        rest_hand("M", -1, t, (1, 46, -44, 0), (12, 46, -44, 0), (24, 56, -40, 0), (56, 54, -42, 0), (67, 52, -44, 0), (72, 50, -48, 22), (78, 48, -46, 0), (83, 48, -46, 10), (88, 47, -46, 0), (118, 46, -44, 0))
        # One open palm does everything: it pushes from the side, drags from above and tips over.
        side, top = (-1, 0.06, 0), (0, 0.05, -1)
        up, along = (0, 0.75, 0.66), (-0.8, 0.5, 0)
        beside = V((x + half + 4, front + 5, 52))
        above = V((x + 14, front + 4, size))
        turning = Matrix.Rotation(-a, 3, "Y")
        corner = middle + turning @ V((half, 2, 26))
        reach_ = min(a, radians(58))
        press = Matrix.Rotation(-reach_, 3, "Y")
        lead = V((far - half, front, 0)) + press @ V((size, 2, half + 26))
        beats = [
            (1, V((178, -66, 58)), up, side),
            (9, beside, up, side),
            (meet, beside, up, side),
            (meet + 5, beside + V((8, 0, 4)), up, side),
            (34, V((ends + 14, front + 4, size)), along, top),
            (back, V((far + 14, front + 4, size)), along, top),
            (tip_, corner if t <= tip_ else V((far + half, front + 2, half + 26)), up, side),
        ]
        if tip_ < t <= 67:
            beats = [(tip_, lead, press @ V(up), press @ V(side)), (200, lead, press @ V(up), press @ V(side))]
        elif t > 67:
            beats = [(67, lead, press @ V(up), press @ V(side)), (75, *in_line("M", 1, V((112, -84, 116)), (-1, -0.2, -0.3), (0.8, 0.3, -1), 8)), (90, V((146, -58, 5)), (-0.96, 0.28, 0), (0, 0, -1)), (108, V((146, -58, 5)), (-0.96, 0.28, 0), (0, 0, -1)), (118, V((142, -62, 5)), (-0.96, 0.28, 0), (0, 0, -1))]
        elif back >= t > 34:
            beats = [(34, above, along, top), (200, above, along, top)]
        elif 9 < t <= meet:
            beats = [(9, beside, up, side), (200, beside, up, side)]
        gesture("M", 1, t, beats, (0.8, 0.3, -1), 4)
        yaw, down = sight((-177, -40, 90), middle, 26, 34, 24)
        animal(
            "K",
            t,
            -173,
            0,
            -20,
            26,
            yaw=yaw * (1 - 0.8 * sm((t - 84) / 10)) - 6 * sm((t - 84) / 10),
            down=down - 5 * joy,
            # Its head goes along with the rainbow: on its side, then upright again.
            tilt=at(t, 1, 0, meet + 3, 0, 33, 23, tip_, 21) * (1 - sm((t - tip_) / 13)) + at(t, 70, 0, 73, -4, 78, 2, 96, 0, 112, -7),
            lean=4 * doubt,
            blink=max(blink(t, 14, 44), at(t, 68, 0, 69, 1, 73, 0), at(t, 100, 0, 105, 1, 118, 1)),
            happy=at(t, 1, 0.3, 24, 0.05, 66, 0.1, 80, 1),
            ear=at(t, meet, 0, meet + 4, 0.3, 66, 0, 68, -0.5, 76, 0.1),
            tail=-12 + (6 + 8 * joy) * sin((0.2 + 0.1 * joy) * t),
        )

    mark("Pēdējais gabaliņš", 118, solve, (meet, "Neder"), (tip_, "Pagriež"), (68, "Der!"))


SLAP = -62  # the tail of Maple lies on the table


def build_namins():
    room = root("Kāršu namiņš")
    table(room, 470)
    wide, tall, lean_ = 40, 52, radians(19)
    back_ = plain("Kāršu mugura", (0.8, 0.1, 0.06), 0.75)
    blue_ = plain("Kāršu zilā", (0.05, 0.33, 0.5), 0.75)
    face_ = plain("Kāršu papīrs", (0.93, 0.88, 0.76), 0.8)
    house = jointAt(room, "Namiņš", 18, -88, 0)
    twist = -30
    turn(house, 0, 0, twist)

    def card(parent, number, tone):
        """The pivot is the middle of the lower edge. The back looks along +x, the number along -x."""
        g = jointAt(parent, "Kārts", 0, 0, 0)
        cube(g, "Kārts", face_, 0, 0, tall / 2, 1.8, wide, tall, 0.8)
        cube(g, "Kāršu raksts", tone, 1.05, 0, tall / 2, 0.5, wide - 8, tall - 8, 0.2)
        cube(g, "Kāršu raksts", face_, 1.4, 0, tall / 2, 0.4, 13, 13, 0.1).rotation_euler.x = pi / 4
        spots = {2: [(0, -13), (0, 13)], 3: [(0, -14), (0, 0), (0, 14)], 4: [(-9, -13), (9, -13), (-9, 13), (9, 13)], 5: [(-9, -13), (9, -13), (0, 0), (-9, 13), (9, 13)]}
        for y, z in spots[number]:
            oval(g, "Kāršu acs", tone, -1.1, y, tall / 2 + z, 0.5, 4.2, 4.2)
        return g

    top_z = tall * cos(lean_)
    foot_ = tall * sin(lean_)
    for k, x in enumerate((-19, 19)):
        for s in (-1, 1):
            c = card(house, (2, 5, 4, 3)[2 * k + (s > 0)], back_ if k else blue_)
            c.location = (x + s * foot_, 0, 0)
            turn(c, 0, -s * degrees(lean_), 0 if s > 0 else 0)
    deck = cube(house, "Kārts", face_, 0, 0, top_z + 1.6, 2 * foot_ + 46, wide, 1.8, 0.8)
    cube(house, "Kāršu raksts", back_, 0, 0, top_z + 2.6, 2 * foot_ + 38, wide - 8, 0.5, 0.2)
    pair = [card(room, 3, blue_), card(room, 4, back_)]
    level = top_z + 2.8
    yard = Matrix.Rotation(radians(twist), 3, "Z")
    peak = V((18, -88, level + top_z))  # the ridge of the upper pair when it stands

    # On the table the upper edges lie together, towards his hand.
    ground_ = [(V((-11, -138, 1.2)), -9, 0), (V((-15, -131, 3.4)), -20, 0)]
    slide, land = 28, 41
    grasp, lift, set_ = 56, 62, 80

    def standing(top, s, sag=0.0):
        """Place and turn of one card of a pair whose ridge is at `top`."""
        a = lean_ * (1 - sag)
        q_ = yard.to_quaternion() @ Quaternion((0, 1, 0), -s * a)
        return V(top) - q_ @ V((0, 0, tall)), q_

    def lying(i):
        p, z, _ = ground_[i]
        # Flat on the table with the back up.
        return p, Quaternion((0, 0, 1), radians(z)) @ Quaternion((0, 1, 0), radians(-89))

    # Over the house the elbow comes up, so that the hand goes on straight from the forearm.
    over = V((-0.5, -0.55, -0.2))
    ELBOWS["A", -1] = lambda f: V((-0.6, 0.35, -0.6)).lerp(over, at(f, 24, 1, 36, 0, 55, 0, 64, 1, 90, 1, 100, 0))
    slaps = [25, 29, 33]

    def play(t):
        setScene("AD", 484, 150, room)
        real = t
        # The finished house stands for a moment while the tail has its say.
        t = through(t, [(1, 1, 0, 0), (21, 21, 0, 0), (34, 28.5, 0, 0), (46, 41, 0, 0), (62, 58.5, 0, 0), (90, 88, 0, 0), (118, 118, 0, 0)]).x
        thump = at(real, 22, 0, 24, 1, 35, 1, 39, 0)
        wag = sin(0.95 * t)
        shake = 0
        for k, h in enumerate(slaps):
            if real >= h:
                shake += (1.2, 1.9, 2.8)[k] * math.exp(-(real - h) / 3.5) * cos(1.7 * (real - h))
        put(house, "location", (18 + 0.5 * shake, -88, 0))
        turn(house, 0, 0.8 * shake, twist)
        hush = sm((t - 42) / 6)
        guilt = at(t, 40, 0, 46, 1, 62, 0.8, 90, 0.5, 104, 0)
        # ---- the hand: it lowers the pair, comes back for it and sets it down very slowly
        hold_ = peak + V((0, 0, 1))
        first_ = through(t, [(1, -12, -100, 124), (6, -6, -97, 122), (16, *hold_), (20, *hold_)])
        pick = V((-62, -129, 6))
        carry = through(t, [(grasp, *pick), (lift, -56, -126, 52), (70, -26, -108, 114), (set_, *hold_), (118, *hold_)])

        look = V((6, -86, 90)) if t < 30 else V((-40, -120, 10))
        yaw, down = sight((-90, -40, 180), look, 22, 34, 24)
        actorhead(
            "A",
            t,
            -90,
            188,
            -4,
            22,
            yaw=at(t, 1, 14, 18, 16, 28, 14, 36, 2, 43, 30, 50, 28, 57, -4, 66, 10, 80, 16, 96, 16, 104, 26, 118, 10),
            down=at(t, 1, 8, 16, 14, 28, 12, 36, 26, 43, 4, 50, 5, 57, 26, 66, 6, 80, 12, 96, 9, 104, 4, 118, 3),
            tilt=at(t, 1, 3, 16, -3, 30, 4, 38, -5, 45, 7, 52, 6, 60, -2, 72, 3, 84, -4, 98, 2, 110, 7, 118, 6),
            smile=at(t, 1, 0.55, 18, 0.7, 27, 0.6, 32, -0.4, 44, -0.25, 54, 0.1, 72, 0.1, 90, 0.2, 100, 1),
            gaze=0.4 * hush,
            turn=9 * at(t, 1, 1, 22, 1, 34, 0, 60, 0, 70, 1, 88, 1, 100, 0),
            blink=max(blink(t, 10, 47, 62, 94), at(t, 38, 0, 40, 1, 43, 0)),
        )
        # The other hand guards the house from the near side and starts back when it falls.
        rest_hand("A", 1, t, (1, -58, -56, 0), (20, -52, -60, 0), (30, -52, -60, 0), (36, -54, -64, 26), (43, -54, -64, 0), (56, -50, -68, 0), (63, -50, -68, 0), (72, -54, -60, 0), (98, -54, -60, 0), (103, -57, -60, 10), (108, -56, -58, 0), (118, -60, -56, 0))

        def pinch(p):
            """The hand in line with the forearm. The edge of the cards lies in the fingertips."""
            p, thumb, palm = in_line("A", -1, p, (0.1, -0.05, -1), over, 6)
            return p - 6 * palm.cross(thumb), thumb, palm

        rest_ = (0.2, 0.6, 0.8), (0.7, 0.2, -0.5)
        if t <= 21:
            one = pinch(first_)
            beats = [(1, *one), (200, *one)]
        elif t <= 38:
            beats = [(21, *pinch(hold_)), (27, *pinch(hold_ + V((-26, -8, 14)))), (38, V((-92, -96, 66)), *rest_)]
        elif t <= grasp:
            beats = [(38, V((-92, -96, 66)), *rest_), (47, V((-90, -98, 62)), *rest_), (grasp, *pinch(pick))]
        elif t <= set_ + 5:
            one = pinch(carry)
            beats = [(1, *one), (200, *one)]
        else:
            calm_ = (0.1, 0.5, 0.9), (0.8, 0.2, -0.3)
            beats = [
                (set_ + 5, *pinch(hold_)),
                (set_ + 12, *pinch(hold_ + V((-24, -6, 15)))),
                (set_ + 22, V((-96, -92, 84)), *calm_),
                (set_ + 32, V((-98, -90, 72)), *calm_),
            ]
        gesture("A", -1, t, beats, (-0.6, 0.35, -0.6), 5)
        # ---- the two cards
        for i, s in enumerate((-1, 1)):
            if t < slide:
                jit = 0.7 * shake
                p, q_ = standing((first_ if t <= 16 else peak) + V((jit, 0, 0)), s)
            elif t < land + 4:
                p0, q0 = standing(peak, s)
                p1, q1 = lying(i)
                u = cap((t - slide - 2 * i) / (land - slide))
                # It slips off the roof, then flutters down.
                p = p0.lerp(p1, sm(u) * 0.5 + 0.5 * u) + V((0, -16 * sin(pi * u), 20 * sin(pi * u) * (1 - u)))
                q_ = q0.slerp(q1, sm(cap(1.25 * u))) @ Quaternion((1, 0, 0), 0.5 * sin(2 * pi * u) * (1 - u))
                p.z = max(p.z, 1.2 + 2 * i)
            elif t <= grasp + 1:
                p, q_ = lying(i)
            elif t <= 70:
                # He lifts the upper edges. The lower ones drag on the table until the pair hangs.
                p0, q0 = lying(i)
                p1, q1 = standing(carry, s, 0.6)
                up_ = V((0, 0, tall))
                u = sm((t - grasp - 1) / 5)
                top = (p0 + q0 @ up_).lerp(p1 + q1 @ up_, u)
                q_ = q0.slerp(q1, sm(cap((top.z - 3) / 50) ** 0.8))
                p = top - q_ @ up_
                p.z = max(p.z, 1.2 + 2 * i * (1 - u))
            else:
                p, q_ = standing(carry if t <= set_ else peak, s, 0.6 * (1 - sm((t - 70) / (set_ - 71))))
            put(pair[i], "location", p)
            put(pair[i], "rotation_euler", q_.to_euler())
        # Her tail beats on the table. Afterwards she does not dare to move.
        tail = 66 + 14 * wag * (1 - hush) * (1 - thump) + 5 * sin(0.7 * t) * sm((t - 104) / 6)
        beat = struck(real, slaps) if real <= slaps[-1] + 9 else 1
        slap = at(real, 17, 0, 21, 1, slaps[-1] + 3, 1, slaps[-1] + 9, 0)
        yaw, down = sight((146, -45, 100), V((6, -86, 100)) if t < 30 or t > 58 else V((-40, -120, 5)), -18, 34, 22)
        yaw = yaw * (1 - guilt) + at(t, 40, yaw, 47, -36, 54, 14, 62, 12, 72, yaw) * guilt
        animal(
            "D",
            t,
            158,
            0,
            -14,
            -18,
            yaw=yaw,
            down=down + 7 * guilt,
            tilt=at(t, 1, 3, 14, -6, 28, 4, 42, 0, 54, 8, 66, 2, 92, 0, 106, -7, 118, -6) + 2 * thump * wag,
            ear=at(t, 1, 5, 26, 12, 34, 16, 44, -5, 90, -3, 104, 5),
            happy=at(t, 1, 0.8, 26, 0.9, 33, 0.1, 100, 0.05, 110, 0.8),
            blink=max(blink(t, 12, 52, 55, 96), 0.25 * guilt),
            curl=(-19 + 8 * sin(0.27 * t)) * (1 - slap) + (SLAP * (1 - beat) + 14 * beat) * slap,
            gaze=at(t, 40, -0.8, 50, 0.9, 60, 0.8, 68, -0.8),
            tail=tail,
        )
        shade("D", 158, 78, 10, 1.1, 0)

    mark("Kāršu namiņš", 118, play, (23, "Aste"), (slide, "Sabrūk"), (grasp, "Vēlreiz"), (set_ + 5, "Stāv"))


def wand(c, s, tip, flick, pole, turn=0.0):
    """A beat for a stick in the hand whose end is at `tip`. The palm looks down and the hand
    goes on straight from the forearm. `flick` lifts it at the wrist, in degrees, and `turn`
    swings the stick outwards. The stick crosses the palm on a slant, as drummers hold it."""
    tip = V(tip)
    f = V((-0.4 * s, -0.9, 0))
    for _ in range(6):
        flat_ = V((f.x, f.y, 0)).normalized()
        out = V((-flat_.y, flat_.x, 0)) * s  # to the outer side of the hand
        g = Matrix.Rotation(-s * radians(flick), 3, out * s) @ f
        n = (V((0, 0, -1)) - g * -g.z).normalized()
        thumb = g.cross(n) if s < 0 else n.cross(g)
        aim = Matrix.Rotation(s * radians(turn), 3, "Z") @ (0.5 * thumb + 0.866 * g)
        fist_ = tip - aim * WAND
        grab(c, s, fist_, thumb, n, pole, 8)
        bpy.context.view_layer.update()
        f = f.lerp((gpos(c, "Palma" + str(s)) - gpos(c, "Forearm" + str(s))).normalized(), 0.7).normalized()
    return fist_, thumb, n


WAND = 46  # from the fist to the tip


def drumstick(c, s, r, mat, bulb, bead):
    """The stick of `wand` as a part of the hand."""
    g = jointAt(rig(c, "Palma" + str(s)), "Vālīte", -s * (r + 5.4), 0, -3.3)
    d = V((0, -0.5, -0.866))
    tube(g, "Vālīte", mat, [tuple(-14 * d), tuple(12 * d), tuple((WAND - 2) * d)], r)
    oval(g, "Vālīte", bead, *(WAND * d), bulb, bulb, bulb)
    return g


def struck(t, hits, rest=0.4):
    """How high a stick is above what it hits: 0 at every hit, a quick fall and a quicker rebound."""
    k = 1.0
    for h in hits:
        d = t - h
        k = min(k, sm(-d / 4.5) if d < 0 else 0.75 * sm(d / 3) + 0.25 * sm((d - 3) / 6))
    calm = min([abs(t - h) for h in hits] or [99])
    return k * (1 - (1 - rest) * sm((calm - 9) / 8))


def build_orkestris():
    hall = root("Mazais orķestris")
    table(hall, 498)
    skin_ = plain("Bungu āda", (0.93, 0.86, 0.7), 0.75)
    rim_ = plain("Bungu stīpa", (0.95, 0.6, 0.12), 0.55)
    shell = plain("Bungas", (0.72, 0.09, 0.05), 0.55)
    drum = jointAt(hall, "Bungas", -150, -106, 0)
    lathe("Bungas", drum, [(0.01, 3), (37, 3), (38, 6), (38, 41), (36, 44), (0.01, 44.5)], [shell, skin_], lambda k: 1 if k > 3 else 0)
    for z in (6, 41):
        tube(drum, "Bungu stīpa", rim_, [(39 * cos(i * pi / 12), 39 * sin(i * pi / 12), z) for i in range(24)], 2.7, True)
    zig = []
    for i in range(24):
        a = i * pi / 12
        zig.append((39.6 * cos(a), 39.6 * sin(a), 10 if i % 2 else 37))
    for a, b in zip(zig, zig[1:] + zig[:1]):
        tube(drum, "Bungu aukla", milk, [a, b], 0.9)
    for s in (-1, 1):
        drumstick("A", s, 2.6, woodtop, 4.6, woodtop)
    drumstick("M", 1, 1.9, chrome, 2.6, chrome)
    # The triangle hangs on a cord from her other hand.
    bell = jointAt(hall, "Trijstūris", 0, 0, 0)
    side_ = 62
    high = side_ * 0.866
    corners = [(0, 0, -20), (side_ / 2, 0, -20 - high), (-side_ / 2, 0, -20 - high)]
    pts = []
    for i, (a, b) in enumerate(zip(corners, corners[1:] + corners[:1])):
        a, b = V(a), V(b)
        pts += [tuple(a.lerp(b, k)) for k in (0.05, 0.09, 0.5, 0.91, 0.95)]
    tube(bell, "Trijstūris", chrome, pts[10:] + pts[:10], 2.6)
    tube(bell, "Aukla", berry, [(-2.5, 0, 0), (-3, 0, -12), (0, 0, -25), (3, 0, -12), (2.5, 0, 0)], 0.9)
    box = jointAt(hall, "Kastīte", -34, -20, 0)
    cube(box, "Kastīte", teal, 0, 0, 13, 84, 74, 26, 5)
    cube(box, "Kastītes mala", brass, 0, -37.4, 13, 66, 1.2, 5, 0.5)
    # The mouth of the singer.
    mouth = jointAt(rig("K", "galva"), "Mute", 0, -36.5, -1.5)
    oval(mouth, "Mute", plain("Mute", (0.16, 0.022, 0.02), 0.7), 0, 0, 0, 6.2, 2.6, 7)
    oval(mouth, "Mēle", plain("Mēle", (0.8, 0.24, 0.24), 0.6), 0, -1.6, -3, 3.9, 1.8, 3.2)

    ELBOWS["M", 1] = lambda f: (0.5, 0.45, -0.85)  # the elbow hangs
    for s in (-1, 1):
        ELBOWS["A", s] = lambda f, s=s: (0.9 * s, 0.35, -0.6)
    end = 94
    right_ = [16, 30, 44, 51, 65, 72, 80, 84, 88, end]
    left_ = [23, 37, 47.5, 58, 68.5, 76, 82, 86, 90, end]
    ting = [30, 58, 80, end]

    def swell(t, *spans):
        k = 0
        for a, b, h in spans:
            if a < t < b:
                k = max(k, h * sm((t - a) / 4) * (1 - sm((t - b + 4) / 4)))
        return k

    def band(t):
        setScene("AMKD", 556, 160, hall)
        pulse = 0.5 - 0.5 * cos(2 * pi * (t - 16) / 14)
        over_ = sm((t - end - 1) / 6)
        song = swell(t, (34, 46, 0.7), (48, 57, 0.45), (62, 78, 0.85), (80, 113, 1))
        solo = at(t, end + 3, 0, end + 9, 1, 112, 1, 117, 0)
        # ---- Alekss plays, and then he hears that one of them has not finished.
        actorhead(
            "A",
            t,
            -146,
            190,
            14,
            14,
            yaw=at(t, 1, 2, 16, -6, 34, 8, 48, 16, 60, 2, 76, 10, 90, 0, end + 4, 6, end + 10, 34, 114, 34, 124, 20),
            down=at(t, 1, 12, 14, 15, 40, 9, 60, 14, 80, 15, 92, 17, end + 4, 4, end + 10, 3, 124, 1) + 5 * pulse * (1 - over_) * sm((t - 10) / 6),
            tilt=at(t, 1, 2, 20, -5, 38, 6, 54, -6, 70, 5, 86, -4, end + 4, 0, 108, 7, 124, 5),
            smile=at(t, 1, 0.6, 40, 0.8, 80, 1, end + 5, 0.75, 108, 0.7, 118, 1),
            lean=2.5 * sin(pi * (t - 16) / 14) * (1 - over_),
            blink=max(blink(t, 12, 56, 102), at(t, 82, 0, 86, 0.8, 91, 0)),
        )
        for s, hits in ((-1, right_), (1, left_)):
            k = struck(t, hits)
            finish = at(t, end + 1, 0, end + 8, 1)
            tip = V((-150 + 13 * s, -106 - 5 * s, 49.5)) + V((3 * s, 4, 1)) * 13 * k * 0.6 + V((0, 0, 34 * k))
            # The last hit bounces the sticks up. Then they stay there and wait.
            tip = tip.lerp(V((-150 + 24 * s, -112, 92)), finish)
            one = wand("A", s, tip, -20 + 50 * max(k, 0.8 * finish), (0.9 * s, 0.35, -0.6))
            gesture("A", s, t, [(1, *one), (200, *one)], (0.9 * s, 0.35, -0.6), 8)

        # ---- Mija strikes the triangle on every second bar.
        yaw_m = at(t, 1, -10, 18, -14, 30, -6, 46, -18, 58, -4, 72, -14, 82, -4, end + 3, -8, end + 9, -44, 114, -44, 124, -30)
        actorhead(
            "M",
            t,
            158,
            186,
            10,
            -14,
            yaw=yaw_m,
            down=at(t, 1, 6, 26, 14, 34, 4, 54, 13, 62, 3, 78, 12, 86, 4, end, 10, end + 9, 6, 124, 3),
            tilt=at(t, 1, -4, 23, 6, 37, -7, 51, 6, 65, -7, 79, 6, end, -3, 108, -9, 124, -6),
            smile=at(t, 1, 0.7, 60, 0.9, 90, 1, end + 6, 0.5, 110, 0.6, 118, 1),
            lean=-3 * sin(pi * (t - 9) / 14) * (1 - over_),
            blink=blink(t, 20, 49, 70, 106),
        )
        grip_ = V((128 + 1.5 * sin(0.2 * t), -98, 116 + 2 * pulse * (1 - over_)))
        pole = (-0.9, 0.3, -0.5)
        keep = in_line("M", -1, grip_, (0.3, 0.25, -1), pole, 5)
        gesture("M", -1, t, [(1, *keep), (200, *keep)], pole, 5)
        swing, ring_ = 0, 0
        for h in ting:
            if t >= h:
                u = t - h
                swing = -13 * math.exp(-u / 11) * sin(0.5 * u)
                ring_ = 34 * math.exp(-u / 13) * sin(0.33 * u)
        place(bell, grip_ + V((0, 0, -5)), swing, ring_)
        k = struck(t, ting, 0.8)
        target = grip_ + V((26, -4, -5 - 20 - high * 0.72))
        tip = target + V((2.6 + 30 * k, -3, 9 * k))
        away_ = at(t, end + 2, 0, end + 12, 1)
        tip = tip.lerp(target + V((26, -8, -4)), away_)
        one = wand("M", 1, tip, 4 + 16 * k, (0.8, 0.4, -1))
        gesture("M", 1, t, [(1, *one), (200, *one)], (0.8, 0.4, -1), 8)

        # ---- The cat sings with its eyes shut and does not notice the end.
        animal(
            "K",
            t,
            -34,
            16.5,
            -20,
            2,
            yaw=at(t, 1, -14, 18, -20, 30, 8, 46, -6, 62, 8, 80, -6, end, 0, 112, 0, 117, -24, 124, 10),
            down=at(t, 1, 3, 24, 2, 34, -4) - 15 * song + at(t, 113, 0, 117, 7, 124, 4),
            tilt=9 * sin(pi * (t - 34) / 14) * sm((t - 30) / 8) * (1 - 0.7 * sm((t - 84) / 8)),
            blink=max(at(t, 32, 0, 37, 1, 112, 1, 116, 0), blink(t, 14)),
            happy=at(t, 1, 0.4, 34, 0.8, 112, 0.8, 116, 0, 124, 0.5),
            ear=at(t, 1, 0, 34, -0.2, 111, -0.3, 115, 0.6, 122, 0.1),
            lean=3 * sin(pi * (t - 34) / 28) * sm((t - 30) / 8),
            hz=3.5 * song,
            tail=-12 + 10 * sin(pi * (t - 16) / 14),
        )
        scaled("K", 0.9)
        o_ = song * (1 + 0.1 * sin(0.9 * t) * sm((t - 84) / 6))
        put(mouth, "scale", (max(0.001, 0.35 + 0.65 * o_) if song > 0.02 else 0.001, 1 if song > 0.02 else 0.001, max(0.001, o_)))
        # ---- Maple keeps time with her ears and joins the last note.
        howl = at(t, 77, 0, 83, 1, end + 1, 1, end + 6, 0)
        animal(
            "D",
            t,
            56,
            0,
            -34,
            -4,
            yaw=at(t, 1, -10, 20, -16, 34, 10, 50, -12, 66, 8, 76, 0, 83, -34, end + 1, -34, end + 9, -36, 113, -36, 124, -10),
            down=5 * pulse * (1 - howl) * (1 - over_) - 40 * howl + at(t, end + 4, 0, end + 9, -6, 124, 0),
            tilt=7 * sin(pi * (t - 16) / 14) * (1 - howl) * (1 - over_) + at(t, end + 4, 0, 106, 9, 124, 3),
            jaw=max(0.15, howl),
            tongue=0,
            happy=at(t, 1, 0.5, 80, 0.7, end + 6, 0.1, 114, 0.2, 121, 1),
            ear=2 + 9 * pulse * (1 - over_) - 6 * howl,
            blink=max(at(t, 78, 0, 82, 1, end + 1, 1, end + 5, 0), blink(t, 26, 63, 107)),
            tail=66 + 16 * sin(pi * (t - 16) / 7) * (1 - 0.7 * solo),
        )
        shade("K", -34, 70, 9, 1.0, 0)
        shade("D", 56, 74, 10, 1.1, 0)

    mark("Mazais orķestris", 124, band, (16, "Bungas"), (30, "Trijstūris"), (36, "Dziesma"), (end, "Beigas"), (106, "Solists"))


def build_kalns():
    peak_ = root("Kalna virsotne")
    stone = material("Klints", (0.33, 0.29, 0.26))
    dark = material("Klints tumšā", (0.24, 0.215, 0.2))
    moss = material("Kalna zāle", (0.2, 0.4, 0.13))
    mist = material("Mākoņi", (0.86, 0.87, 0.88))
    first, second, third = 40, 82, 124
    dice = random.Random(3)

    def cliff(a, b, top, foot_, y, d):
        """A rough rock with a flat top. Its sides lean outwards and are full of lumps."""
        cols, rows_, half, deep = 46, 5, (b - a) / 2, d / 2
        v, f = [], []
        for j in range(rows_ + 1):
            u = j / rows_
            for i in range(cols):
                t_ = 2 * pi * i / cols
                c_, s_ = cos(t_), sin(t_)
                # A rounded rectangle.
                px = half * (1 if c_ > 0 else -1) * abs(c_) ** 0.35
                py = deep * (1 if s_ > 0 else -1) * abs(s_) ** 0.35
                grow = 1 + 0.1 * u
                bump = dice.uniform(-9, 9) if 0 < j else dice.uniform(-2, 2)
                v.append(((a + b) / 2 + px * grow + bump * c_, y + py * (1 + 0.16 * u) + bump * s_ * 1.2, top - 9 - (top - 9 - foot_) * u + (dice.uniform(-5, 5) if 0 < j < rows_ else 0)))
        for j in range(rows_):
            for i in range(cols):
                k = (i + 1) % cols
                f.append((j * cols + i, (j + 1) * cols + i, (j + 1) * cols + k, j * cols + k))
        f.append(tuple(range(cols)))
        o = newmesh("Klints", peak_, v, f, [stone, dark])
        for p in o.data.polygons:
            p.use_smooth = False
            p.material_index = int(dice.random() < 0.3)
        # Grass that hangs over the edge here and there.
        ring_, low_ = [], []
        for i in range(120):
            t_ = 2 * pi * i / 120
            c_, s_ = cos(t_), sin(t_)
            px = (half + 5) * (1 if c_ > 0 else -1) * abs(c_) ** 0.3
            py = (deep + 5) * (1 if s_ > 0 else -1) * abs(s_) ** 0.3
            ring_.append(((a + b) / 2 + px, y + py))
            low_.append(top - 12 - 5 * sin(5.3 * t_) * sin(13 * t_) - dice.uniform(0, 4))
        n = len(ring_)
        g = [((x - (a + b) / 2) * 0.985 + (a + b) / 2, (yy - y) * 0.985 + y, top) for x, yy in ring_]
        g += [(x, yy, top - 4) for x, yy in ring_] + [(x, yy, z) for (x, yy), z in zip(ring_, low_)]
        q4 = [tuple(range(n))]
        for j in range(2):
            q4 += [(j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n) for i in range(n)]
        o = newmesh("Zāle", peak_, g, q4, [moss])
        o.data.polygons[0].use_smooth = False
        return o

    for a, b, top, foot_, y, d in ((-372, 372, first, -16, -10, 230), (-262, 268, second, 22, 10, 200), (-156, 118, third, 66, 24, 176)):
        cliff(a, b, top, foot_, y, d)
    # Other peaks far away, pale and with snow.
    far_ = material("Tālie kalni", (0.42, 0.52, 0.62))
    snow = material("Kalna sniegs", (0.86, 0.9, 0.93))
    for x, w, h in ((-292, 186, 372), (-128, 150, 236), (306, 178, 412), (176, 140, 262)):
        # Ridges run down from the top in a zigzag. The light falls on every second face.
        cols, levels = 13, 9
        v = [(x, 182, h)]
        slip = [0.0] * cols
        for j in range(1, levels + 1):
            u = j / levels
            for i in range(cols):
                e = 2 * i / (cols - 1) - 1
                slip[i] += dice.uniform(-0.035, 0.035)
                reach = u**0.9 * (1 + (0.12 * sin(5 * u + x) if abs(e) == 1 else 0))
                edge_ = abs(e) == 1
                v.append((x + w * reach * (e + (0 if edge_ else slip[i])), 183 - (0 if edge_ else 9 + 15 * (i % 2)) * u, h * (1 - u) + (0 if j == levels else dice.uniform(-9, 9))))
        f = [(0, i + 1, i + 2) for i in range(cols - 1)]
        mats_ = [1] * (cols - 1)
        for j in range(levels - 1):
            for i in range(cols - 1):
                k = 1 + cols * j + i
                f += [(k, k + cols, k + cols + 1), (k, k + cols + 1, k + 1)]
                white = j < 2 or (j == 2 and i % 3 != 0) or (j == 3 and i % 4 == 1)
                mats_ += [int(white), int(white and not (j == 2 and i % 2))]
        o = newmesh("Tāls kalns", peak_, v, f, [far_, snow])
        for p, m in zip(o.data.polygons, mats_):
            p.use_smooth = False
            p.material_index = m
        o.visible_shadow = False
    for x, y, top in ((-340, -112, first), (332, -112, first), (242, -80, second), (-240, -78, second), (96, -52, third)):
        for i in range(4):
            tube(peak_, "Zāles stiebrs", moss, [(x + 5 * i, y, top - 3, 1.2), (x + 5 * i + 2 * (i - 1.5), y - 1, top + 9, 0.9), (x + 5 * i + 5 * (i - 1.5), y - 2, top + 17, 0.15)], 1.7)
    puffs = []
    for x, s_ in ((-352, 1.25), (-228, 1.0), (-96, 1.2), (52, 0.95), (196, 1.15), (340, 1.25)):
        g = jointAt(peak_, "Mākonis", x, -178, 0)
        for dx, dz, r in ((-62, -8, 21), (-34, -1, 31), (4, 7, 41), (42, 0, 32), (70, -8, 20)):
            oval(g, "Mākonis", mist, dx * s_, 0, dz - 4, r * s_, 22, r * 0.72)
        puffs.append((g, x))

    # The flag: a grid with a paw in the middle. Two shapes in turn give a running wave.
    GRIP = 322  # from the foot of the pole to its origin
    pole = jointAt(peak_, "Karogs", 0, 0, 0)
    tube(pole, "Kāts", woodtop, [(0, 0, -GRIP), (0, 0, -60), (0, 0, 128)], 3.6)
    oval(pole, "Kāta gals", brass, 0, 0, 131, 6.5, 6.5, 6.5)
    cloth_ = plain("Karoga audums", (0.86, 0.12, 0.05), 0.85)
    mark_ = plain("Karoga ķepa", (0.96, 0.84, 0.62), 0.85)
    nx, nz, long_, tall = 66, 44, 104, 68
    v = [(-long_ * i / nx, 0, 122 - tall * j / nz) for j in range(nz + 1) for i in range(nx + 1)]
    f = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(nz) for i in range(nx)]
    cloth = newmesh("Karogs", pole, v, f, [cloth_, mark_])
    pads = [(0, -7, 14.5, 11.5), (-19, 6, 5.4, 7), (-7, 15, 5.4, 7.4), (7, 15, 5.4, 7.4), (19, 6, 5.4, 7)]
    for p in cloth.data.polygons:
        c_ = p.center
        x, z = c_.x + long_ / 2, c_.z - 122 + tall / 2
        p.material_index = int(any(((x - a) / r) ** 2 + ((z - b) / h) ** 2 < 1 for a, b, r, h in pads))
    cloth.shape_key_add(name="Basis")
    waves = []
    for n, fn in (("Vilnis S", sin), ("Vilnis C", cos)):
        key = cloth.shape_key_add(name=n)
        key.slider_min = -1
        for i, p in enumerate(v):
            u = -p[0] / long_
            key.data[i].co = (p[0] * (1 - 0.05 * u), 13 * u**0.7 * fn(7.5 * u), p[2] - 5 * u * u)
        waves.append(key)
    # Rolled up round the pole while he carries it.
    furl = cloth.shape_key_add(name="Satīts")
    for i, p in enumerate(v):
        u = -p[0] / long_
        r = 4.6 + 4.2 * u
        furl.data[i].co = (-r * cos(16 * u), -r * sin(16 * u), p[2] - 30 * u)
    cloth.modifiers.new("Biezums", "SOLIDIFY").thickness = 1.2

    ELBOWS["M", 1] = lambda f: (1, 0.3, -0.35) if f > 84 else None
    # The elbow stays under the raised fist, so that the fist goes on in the line of the forearm.
    ELBOWS["A", 1] = lambda f: (0.9, 0.35, -0.8) if f > 78 else None
    ELBOWS["A", -1] = lambda f: (-0.5, 0.2, -1)  # below the hand that holds the pole
    set_ = 66  # the pole hits the rock

    def stride(t, start, *moves):
        """The place and lift of a foot that steps from ledge to ledge: (from, to, x, height)."""
        x, z = start
        for a, b, x1, z1 in moves:
            if t >= b:
                x, z = x1, z1
            elif t > a:
                u = (t - a) / (b - a)
                k = sm(u)
                return x + (x1 - x) * sm(1.15 * u - 0.15), z + (z1 - z) * sm(1.5 * u) + 20 * sin(pi * k), 14 * sin(pi * u)
        return x, z, 0

    def walker(c, t, feet, y, heading, height, bob, **kw):
        """A body above two feet. The hip follows the lower foot and comes up with the push."""
        at_ = [stride(t, *feet[s]) for s in (-1, 1)]
        low_ = min(at_[0][1], at_[1][1])
        rise = 0.42 * abs(at_[0][1] - at_[1][1])
        x = 0.5 * (at_[0][0] + at_[1][0])
        # The weight stays above the foot that stands while the other one travels.
        x += sum(0.6 * at_[i][2] / 14 * (at_[1 - i][0] - x) for i in (0, 1))
        hip = height + low_ + rise - bob
        base = 272 if c == "A" else 242
        humanbody(c, t, x, heading, y, hip - base, **kw)
        for s, (fx, fz, a) in zip((-1, 1), at_):
            plant(c, s, hip, fx, y - 4 + 5 * s, fz, a)
        bpy.context.view_layer.update()
        return x, hip

    def climb(t):
        setScene("AMKD", 1016, 354, peak_)
        for g, x in puffs:
            put(g, "location", (x + 6 * sin(0.03 * t + x), -178, 2 * sin(0.05 * t + x)))
        # ---- Alekss: two steps up to the top, then the flag.
        crouch = at(t, 1, 5, 12, 16, 24, 5, 52, 6, 60, 0, set_ - 5, 0, set_, 24, set_ + 9, 5, 84, 8, 91, 3, 98, 7, 118, 5)
        feet = {
            1: ((-196, second), (8, 20, -112, third), (32, 43, -46, third)),
            -1: ((-232, second), (19, 32, -122, third), (42, 52, -108, third)),
        }
        walk = 1 - sm((t - 46) / 8)
        heading = 34 * walk + 4 * (1 - walk)
        x, hip = walker(
            "A",
            t,
            feet,
            16,
            heading,
            266,
            crouch,
            forward=at(t, 1, 7, 12, 12, 30, 6, 46, 2, 60, -5, set_, 13, set_ + 9, 0, 84, -3, 118, 0),
            lean=at(t, 1, 0, 14, 5, 26, -3, 38, 3, 50, 0, 80, 0, 88, -3, 98, 2, 110, -1),
            turn=at(t, 52, 0, 60, -9, set_, 5, set_ + 10, 0, 90, -6, 106, 3, 118, 0),
            yaw=at(t, 1, 6, 30, 4, 48, -8, 60, -24, set_, -20, 76, -14, 88, 12, 102, 4, 118, 8),
            down=at(t, 1, -4, 12, 10, 26, 2, 48, 3, 60, 6, set_, 17, 74, -12, 88, -4, 118, -3),
            tilt=at(t, 1, 2, 20, -4, 36, 4, 52, -3, 70, 0, 84, 6, 104, -4, 118, 3),
            smile=at(t, 1, 0.4, 40, 0.5, 60, 0.2, set_ + 2, 0.4, 78, 1),
        )
        carry = spot_on("A", (-88, -52, -130))
        flag = V((-150, -46, third))  # where the pole stands
        # At the top he stands the pole on the grass, lifts it and drives it in.
        foot_ = V((flag.x, flag.y, third))
        grip = at(t, 56, 345, 62, 322, 64, 322, 69, 340)  # bent over the pole, he holds it lower
        lift_ = at(t, 54, 0, 61, 46) * (1 - sm(cap((t - 62) / 4)) ** 1.6) if t < set_ else 0
        tilt_ = at(t, 1, -5, 16, -9, 30, -5, 42, -7, 49, -4, 60, -4, set_, 0)
        shiver = 2.6 * math.exp(-max(0, t - set_) / 5) * sin(1.7 * (t - set_)) if t > set_ else 0
        lean_ = Matrix.Rotation(radians(tilt_ + shiver), 3, "Y")
        ahead = lean_ @ V((0, 0, 1))
        stand_ = foot_ + V((0, 0, lift_ - 14 * sm((t - 62) / 4))) + ahead * grip
        held = carry.lerp(stand_, sm((t - 42) / 6))
        put(pole, "location", held + ahead * (GRIP - grip))
        put(pole, "rotation_euler", (0, radians(tilt_ + shiver), 0))
        up = lean_ @ V((0, 0, 1))
        face_ = Matrix.Rotation(radians(heading), 3, "Z") @ V((1, 0.1, 0))
        beats = [(1, held, up, face_), (200, held, up, face_)]  # he keeps his hand on it
        gesture("A", -1, t, beats, (-0.9, 0.4, -0.7), 8)
        if t < 53:  # while he carries it, the pole is where his hand is
            bpy.context.view_layer.update()
            held = gpos("A", "Palma-1", (8, 0, -3.3)).lerp(stand_, sm((t - 47) / 6))
            put(pole, "location", held + ahead * (GRIP - grip))
        swing = sin(pi * (t - 8) / 23) * walk
        turned = Matrix.Rotation(rig("A", "pozīcija").rotation_euler.z, 3, "Z")
        bpy.context.view_layer.update()
        loose = gpos("A", "Sleeve1") + turned @ V((12, -18 - 40 * swing, -152 + 12 * abs(swing)))
        pump = 16 * sin(pi * (t - 92) / 7) * (92 < t < 106)
        cheer = gpos("A", "Sleeve1") + V((40, -46, 98 + pump))
        ahead_ = gpos("A", "Sleeve1") + V((42, -92, -30))
        up_, half_ = [in_line("A", 1, p, face, (0.9, 0.35, -0.8), 8) for p, face in ((cheer, (-0.6, -0.8, 0)), (ahead_, (-1, 0.1, -0.2)))]
        loose, *flat = in_line("A", 1, loose, turned @ V((-1, 0.05, 0)), (0.9, 0.35, -0.8), 8)
        gesture("A", 1, t, [(1, loose, *flat), (set_ + 14, loose, *flat), (set_ + 19, *half_), (set_ + 25, *up_), (106, *up_), (111, *half_), (118, loose, *flat)], (0.9, 0.35, -0.8), 8)
        # The wind takes the flag as soon as it stands.
        closed = 1 - at(t, set_ + 1, 0, set_ + 8, 0.55, set_ + 14, 1)
        gust = 1 - closed
        put(furl, "value", closed)
        put(waves[0], "value", gust * cos(0.42 * t) * (0.75 + 0.25 * sin(0.1 * t)))
        put(waves[1], "value", -gust * sin(0.42 * t) * (0.75 + 0.25 * sin(0.1 * t)))

        # ---- Mija comes up the other side, a little later and with quicker steps.
        feet = {
            -1: ((286, first), (16, 26, 222, second), (36, 45, 176, second)),
            1: ((322, first), (26, 36, 236, second), (45, 53, 216, second)),
        }
        walk = 1 - sm((t - 46) / 9)
        hop = max(0, 1 - ((t - 77) / 6) ** 2) + 0.7 * max(0, 1 - ((t - 91) / 5) ** 2)
        joy = sm((t - set_ - 2) / 7)
        x, hip = walker(
            "M",
            t,
            feet,
            -8,
            -36 * walk - 8 * (1 - walk),
            236 + 24 * hop,
            at(t, 1, 4, 18, 13, 30, 4, 60, 4, 70, 15, 73, 6, 82, 4, 85, 13, 88, 5, 97, 10, 102, 4),
            forward=at(t, 1, 6, 18, 11, 34, 5, 50, 1, 70, 5, 77, -4, 118, -1),
            lean=at(t, 1, 0, 20, -5, 32, 4, 44, -3, 54, 0),
            yaw=at(t, 1, -4, 40, -6, 56, -22, 70, -26, 84, -8, 100, 4, 118, -6),
            down=at(t, 1, 8, 24, 10, 44, 0, 60, -4, set_, -2, 78, -12, 96, -3, 118, -4),
            tilt=at(t, 1, -3, 26, 5, 42, -4, 60, 4, 78, -5, 96, 8, 118, 3),
            smile=at(t, 1, 0.5, 56, 0.6, 72, 1),
        )
        if hop:
            for s in (-1, 1):
                fx, fz, a = stride(t, *feet[s])
                plant("M", s, hip, fx, -12 + 5 * s, fz + 24 * hop, 14 * hop)
            bpy.context.view_layer.update()
        turned = Matrix.Rotation(rig("M", "pozīcija").rotation_euler.z, 3, "Z")
        for s in (-1, 1):
            swing = sin(pi * (t - 14 + (10 if s > 0 else 0)) / 10) * walk
            loose = gpos("M", "Sleeve" + str(s)) + turned @ V((12 * s, -18 - 36 * swing, -138 + 12 * abs(swing)))
            swing_pole = (0.9 * s, 0.35, -0.8)
            a = in_line("M", s, loose, turned @ V((-s, 0.05, 0)), swing_pole, 8)
            wave = 0.5 * sin(0.55 * (t - 80))
            if s > 0:  # the outer arm goes up and waves
                b = spot_on("M", (90 + 14 * wave, -34, 44)), turned @ V((-0.75, 0.1, 0.35)), turned @ V((0.1, -1, 0.1))
            else:  # the other one swings out a little when she jumps
                b = in_line("M", s, loose + V((-16 * hop, 0, 14 * hop)), turned @ V((-s, 0.05, 0)), swing_pole, 8)
            rows = [(1, *a), (set_ + 2 + 3 * (s < 0), *a), (set_ + 14, *b), (200, *b)]
            if s > 0:  # on its way up the hand passes in front of the shoulder
                rows.insert(2, (set_ + 8, *in_line("M", 1, gpos("M", "Sleeve1") + V((40, -82, -28)), (-1, 0.1, -0.2), (0.9, 0.35, -0.8), 8)))
            gesture("M", s, t, rows, (0.9 * s, 0.35, -0.8), 8)

        # ---- Maple jumps first, the cat later and higher.
        def bound(t, a, b, x0, z0, x1, z1, h):
            u = cap((t - a) / (b - a))
            return x0 + (x1 - x0) * u, z0 + (z1 - z0) * sm(u) + 4 * h * u * (1 - u)

        dx, dz = bound(t, 30, 43, -350, first, -238, second, 40)
        glad = 13 * max(0, sin(pi * (t - 72) / 9)) * (72 < t < 99)
        animal(
            "D",
            t,
            dx,
            dz + glad - 4 * sm(1 - abs(t - 45) / 3) - 4 * sm(1 - abs(t - 29) / 3),
            -52,
            at(t, 1, 34, 44, 30, 60, 18, 118, 10),
            yaw=at(t, 1, 6, 28, 10, 46, 14, 60, 22, 78, 16, 96, -6, 118, 0),
            down=at(t, 1, -8, 28, -4, 44, 4, 58, -16, 74, -22, 96, -4, 118, -3),
            tilt=at(t, 1, 3, 26, -4, 48, 6, 70, -5, 92, 7, 118, -4),
            spring=at(t, 28, 0, 34, -20, 41, 12, 45, 0),
            ear=at(t, 1, 3, 30, 4, 37, 20, 44, 5) + 0.8 * glad,
            happy=at(t, 1, 0.5, 60, 0.6, 76, 1),
            blink=blink(t, 20, 58, 102),
            tail=66 + 18 * sin((0.35 + 0.25 * joy) * t),
        )
        leap_legs(t, (28, 45))
        kx, kz = bound(t, 40, 52, 128, second, 54, third, 46)
        animal(
            "K",
            t,
            kx,
            kz - 4 * sm(1 - abs(t - 39) / 3) - 4 * sm(1 - abs(t - 54) / 3),
            -44,
            at(t, 1, -24, 52, -20, 66, -8, 118, 4),
            yaw=at(t, 1, -10, 36, -14, 54, -6, 62, -24, 80, -20, 96, 8, 118, -2),
            down=at(t, 1, -10, 38, -12, 54, 6, 64, -4, 78, -16, 98, 0, 118, 2),
            tilt=at(t, 1, -3, 34, 4, 56, -5, 78, 6, 100, -7, 118, 5),
            spring=at(t, 37, 0, 44, -28, 50, 13, 54, 0),
            happy=at(t, 1, 0.3, 60, 0.3, 78, 1),
            blink=max(blink(t, 16, 60), at(t, 98, 0, 103, 1, 118, 1)),
            tail=-12 + 9 * sin(0.22 * t),
        )
        # Its front legs reach for the next ledge as straight as they are.
        reach_ = sm((t - 38) / 4) * (1 - sm((t - 49) / 4))
        for s in (-1, 1):
            straight_paw(s, (kx - 120, -80, kz), 62 - 5 * s, reach_)
        for c in "AMKDB":
            shade(c, 2300, 1, 1, 0)
        shade("B", 0, 420, 15, 0.8, 0)

    mark("Kalna virsotne", 118, climb, (8, "Kāpiens"), (set_, "Karogs"), (80, "Visi augšā"))


def loading_stage():
    for n in ("kažoks", "vienlaidus ķermenis"):
        m = rig("K", n).modifiers.new("Aste ārpus kadra", "MASK")
        m.vertex_group = "Astes pamatne"
        m.invert_vertex_group = True
        m.threshold = .03


# Compose from the eye line of the current café cast. Keep the same anchors
# across the reveal, the breathing loop and the reduced-motion portrait.
def loading_resident(c):
    return (1, 109, 136, .94) if c == "A" else (-1, 110, 131, .97)


def build_ielade():
    loading_stage()

    def action(t):
        setScene("KDMA", 355, 93, None)
        # Ears prick, eyes lead the turn. Make room for Maple on the last beat.
        animal("K", t, at(t, 20,0, 29,5, 33,6, 43,0, 48,0, 59,-9.6, 64,-9, 73,-5.7, 77,-5, 86,0),
            at(t, 1,-188, 2,-178, 3,-159, 4,-149, 5,-147, 6,-137, 7,-119, 8,-91, 9,-61, 10,-34, 11,-13, 12,-4, 13,-3, 14,-5, 15,-8, 18,-12, 24,-9, 36,-15, 44,-12, 52,-19, 62,-8, 71,-13,
                  74,-16, 80,-20, 85,-14, 94,-45, 101,-30, 106,-33, 116,-39, 124,-28, 132,-32, 144,-31),
            -115,
            yaw=at(t, 1,0, 15,0, 21,3, 32,-32, 39,-27, 46,-28, 50,-24, 57,8, 65,29, 72,23, 78,23,
                86,-4, 95,0, 106,2, 119,-3, 131,0),
            down=at(t, 1,-5, 12,1, 16,4, 22,2, 29,7, 37,-9, 43,-6, 52,8, 60,3, 67,-10, 73,-7,
                80,-12, 86,2, 94,-18, 99,-16, 104,-12, 115,10, 121,6, 127,-4, 135,0, 144,0),
            tilt=at(t,1,-7, 12,3, 17,0, 23,8, 33,-9, 41,-4, 49,-6, 60,4, 67,9, 76,4, 84,-8, 92,1,
                100,6, 108,3, 116,-6, 127,-2, 134,2, 144,0),
            gaze=at(t,1,.1, 16,0, 20,-1, 39,-.9, 45,-1, 50,.96, 68,.9, 70,1, 75,-.08, 94,.12, 108,0),
            up=at(t,1,.1, 12,-.2, 22,-.6, 30,-.3, 35,.86, 45,.46, 53,-.7, 62,.68, 70,.56, 74,1, 81,1, 85,.1, 90,1, 102,1, 109,-.4, 125,0),
            ear=at(t,1,-.28, 10,.4, 17,0, 20,.82, 24,-.28, 30,.07, 47,0, 50,.69, 54,-.22, 65,.23, 75,.65,
                82,-.25, 87,.6, 94,-.44, 99,.12, 101,.48, 113,-.38, 124,.49, 135,.1),
            other=at(t,1,0, 18,.07, 21,.6, 29,0, 49,-.48, 55,0, 75,.02, 83,.34, 89,-.21, 95,0),
            lean=at(t,1,0, 18,0, 28,-2, 43,-1, 62,1, 74,.6, 88,0, 105,1.3, 116,-1, 131,0),
            blink=max(blink(t,15,53,82),at(t,108,0,113,1,123,1,128,0)),
            lift=at(t,1,.9, 11,1, 20,1.08, 44,.96, 64,1.06, 74,1, 93,1.13, 104,1, 132,1.02),
            brow=at(t,1,.3, 23,.8, 43,.3, 59,.76, 72,.35, 90,.85, 111,.19, 131,.4),
            bell=at(t,1,-6, 11,8, 19,-2, 29,13, 38,-9, 45,3, 62,-15, 73,7, 84,-8, 94,4, 102,0,
               113,6, 122,-7, 130,3, 137,-1, 144,0),
            tail=0)
        scaled("K",1.415)
        shade("K",1800,1,1,0)

        for c, delay in [("A", 22), ("M", 48)]:
            sg, center, level, scale = loading_resident(c)
            k = t - delay + 2
            # Alex peers in from the left. Mia leans in faster, then both
            # follow the little false start between the kitten's ears.
            x = -sg*(center + at(k, 1,42, 8,24, 15,0, 20,-3, 29,3, 38,0)
                     + at(t, 69,0, 83,-4, 94,3, 106,0))
            look = t - (3 if c == "M" else 0)
            z = level+at(k,1,-238, 5,-120, 9,-7, 14,8, 22,-2, 29,0) + at(look, 70,0, 78,3, 86,-6, 96,6, 103,0, 117,-5, 126,2, 135,0)
            actorhead(c,t,x,z,110,head=sg*6,
                yaw=sg*(at(k,1,-2, 9,6, 17,19, 26,15, 38,16, 47,21)+at(t,100,0, 110,-8, 119,-13, 130,-6, 139,-16)),
                tilt=sg*(at(k,1,-9, 13,12, 20,7, 28,10, 40,7)+at(look,70,0, 81,5, 87,2, 96,-14, 104,-8, 116,6, 124,1, 138,-1)),
                down=at(k,1,-11, 12,6, 18,14, 26,9, 36,12)+at(look,69,0, 77,-9, 85,4, 95,-19, 100,-16, 108,-7, 116,6, 126,-7, 135,-10),
                lean=sg*at(k,1,-2, 15,4, 21,2.4, 32,4), smile=at(k,1,.43, 13,.84, 23,.64, 45,.88, 70,1),
                bell=sg*at(k,2,-9, 14,12, 22,-6, 33,1, 42,0))
            scaled(c, scale)
        # Maple peeks between the cat's ears, with a delayed ear flop.
        animal("D", t, at(t, 62,-8, 76,-3, 84,3, 94,0, 103,3, 120,0, 135,1),
            at(t,1,-207, 59,-207, 68,-54, 76,17, 79,16, 85,-21, 94,54, 101,37, 109,44, 117,39, 127,47, 135,43, 144,44),
            18, head=0, yaw=at(t,68,-9, 78,-6, 85,8, 94,-7, 104,12, 111,7, 119,0, 136,-3),
            down=at(t,68,-6, 77,-10, 85,7, 93,-9, 98,11, 103,6, 112,13, 118,15, 128,-4, 137,0),
            tilt=at(t,69,-4, 77,-12, 85,1, 96,9, 104,-12, 111,-8, 119,4, 129,11, 140,7),
            ear=at(t,69,-6, 77,7, 86,1, 91,-12, 97,15, 103,-7, 108,5, 117,-3, 126,6, 137,0),
            other=at(t,77,0, 88,-3, 94,6, 103,-6, 115,3, 124,-1, 135,0),
            happy=at(t,79,.14, 95,.54, 102,.23, 109,.61, 120,.92, 130,.73, 144,.82),
            tail=0,curl=0,blink=blink(t,99,122))
        scaled("D",.89)
        shade("D",1800,1,1,0)
    mark("Paslēpes",144,action,(12,"Sveiks!"),(21,"Kas tur ir?"),(38,"Alekss"),(66,"Mija"),
        (76,"Kas tur slēpjas?"),(85,"Pazuda!"),(94,"Maple!"),(113,"Murr!"),(132,"Varam spēlēt!"))


def build_elpa():
    loading_stage()

    # Keep the original breathing controllers at their exact phase on frame 144.
    # All extra offsets are periodic. Frame 181 is identical to frame 1.
    def breathe(frame):
        setScene("KDMA", 355, 93, None)
        t = 144
        s = frame-1
        a = 2*pi*s/180
        def wave(count,phase=0):
            return sin(count*a+phase)-sin(phase)
        def curve(*args):
            return at(s,*args)

        # A tilt travels from the kitten to Maple, Mia and Alex, then
        # reverses. Each beat ends before the loop wraps.
        def echo(delay):
            return at(s-delay, 8,0, 26,1, 37,1, 54,0, 79,0, 96,-1, 110,-1, 130,0)

        animal("K", t, 0, -31, -115, tail=0,
            rise=1.04*wave(2,-.12), hz=.31*wave(2,-.45),
            yaw=curve(0,0,19,0,35,3.8,53,3.2,75,-.7,99,0,124,-4.2,139,-3.3,164,0),
            down=curve(0,0,21,-1.2,47,.6,64,2.1,74,.4,99,-.67,121,1,145,-1,180,0),
            tilt=12*echo(0),
            gaze=curve(0,0,15,0,23,.54,46,.45,58,-.18,78,0,105,0,112,-.61,138,-.42,150,0),
            up=curve(0,0,20,.1,37,.38,60,-.18,82,0,116,.27,132,.15,148,0),
            ear=.1+.09*wave(2), other=curve(0,0,18,0,22,.39,27,-.11,36,0,107,0,112,-.48,119,.19,131,0),
            lean=.36*wave(1), bell=-1.24*wave(1,-.28)+.53*wave(3),
            blink=max(blink(s,65), curve(0,0,145,0,149,1,152,1,157,0)),
            lift=1.02+.025*wave(2),brow=.4+.08*wave(1))
        scaled("K",1.415)
        shade("K",1800,1,1,0)

        for c in "AM":
            sg, center, level, scale = loading_resident(c)
            man=c=="A"
            nod=curve(0,0,52,0,77,1,89,.85,117,0) if man else curve(0,0,4,0,27,1,47,.75,69,0)
            actorhead(c,t,-sg*center,level,110,head=sg*6,
                yaw=sg*(5+13*nod+.7*wave(1,.32*sg)),
                tilt=sg*(6+2*nod+1.37*wave(1,1.1*sg)) + 11*echo(24 if man else 15),
                down=2+8.8*nod+.8*wave(2,sg*.7),
                lean=sg*(4+.34*wave(1,.84*sg)+1.4*nod), smile=1-.28*nod, bell=.9*wave(2,.17),
                rise=1.6*sin(.1*t)+.96*wave(2,sg*1.7)+.3*wave(1,sg))
            scaled(c, scale)
        animal("D", t, 1,44,18, yaw=-3+2.6*wave(1,-.2),
            down=curve(0,0,46,-1.6,72,2.4,86,1.9,114,-.7,147,1,180,0),
            tilt=7 + 12*echo(8),
            ear=1.5*wave(3,-.24),other=1.2*wave(1)+4*(echo(12)-echo(8)),rise=.92*wave(3,.8),
            happy=.82+.06*wave(3),tail=0,curl=0,blink=blink(s,35,121))
        scaled("D",.89)
        shade("D",1800,1,1,0)
    mark("Elpa",180,breathe,(26,"Kaķis sasver galvu"),(34,"Maple"),(41,"Mija"),(50,"Alekss"),(96,"Uz otru pusi"),(151,"Lēns mirkšķis"))


builders = {
    "ielade": build_ielade,
    "elpa": build_elpa,
    "sacikstes": build_sacikstes,
    "simts": build_simts,
    "kamoli": build_kamoli,
    "pankukas": build_pankukas,
    "margrietinas": build_margrietinas,
    "cipari": build_cipari,
    "spogulis": build_spogulis,
    "domino": build_domino,
    "mozaika": build_mozaika,
    "lade": build_lade,
    "lidzsvars": build_lidzsvars,
    "lidojums": build_lidojums,
    "torte": build_torte,
    "tornis": build_tornis,
    "keglis": build_keglis,
    "glezna": build_glezna,
    "vilciens": build_vilciens,
    "supoles": build_supoles,
    "draugs": build_draugs,
    "gramata": build_gramata,
    "kakao": build_kakao,
    "teniss": build_teniss,
    "deja": build_deja,
    "zonglieris": build_zonglieris,
    "burbuli": build_burbuli,
    "pukis": build_pukis,
    "salto": build_salto,
    "lietus": build_lietus,
    "treneris": build_treneris,
    "aukla": build_aukla,
    "taksometrs": build_taksometrs,
    "kauss": build_kauss,
    "grozs": build_grozs,
    "snauda": build_snauda,
    "cepums": build_cepums,
    "portrets": build_portrets,
    "dvini": build_dvini,
    "marite": build_marite,
    "pele": build_pele,
    "soma": build_soma,
    "futbols": build_futbols,
    "zakitis": build_zakitis,
    "lidmasina": build_lidmasina,
    "pienene": build_pienene,
    "salle": build_salle,
    "cibas": build_cibas,
    "sniegavirs": build_sniegavirs,
    "gabalins": build_gabalins,
    "namins": build_namins,
    "kalns": build_kalns,
    "orkestris": build_orkestris,
}
if scene_id not in builders:
    raise ValueError(f"Unknown scene {scene_id!r}. Choose from {', '.join(sorted(builders))}")
builders[scene_id]()
sc.name = scene_id
sc.eevee.taa_render_samples = 26
sc.render.image_settings.compression = 11
sc.render.filepath = "//kadri/"
if scene_id in ("ielade", "elpa"):
    sc.render.resolution_x = 720
    sc.render.resolution_y = 600
    sc.frame_step = 2 if scene_id == "elpa" else 1
sc.frame_start = 1
sc.frame_end = sum(length for fun, length in takes)
for i, title in notes:
    sc.timeline_markers.new(title, frame=i)
bake = True
F = 0
cuts = []
for fn, count in takes:
    for t in range(1, count + 1):
        F += 1
        fn(t)
    cuts.append(F)
for a in bpy.data.actions:
    for l in a.layers:
        for strip in l.strips:
            for b in strip.channelbags:
                for c in b.fcurves:
                    for pt in c.keyframe_points:
                        pt.interpolation = "CONSTANT" if pt.co[0] in cuts or "hide" in c.data_path else "LINEAR"
                    c.update()
sc.frame_set(1)
bpy.context.view_layer.update()
for ob in O:
    ob.select_set(False)
for area in bpy.context.screen.areas:
    if area.type == "VIEW_3D":
        sp = area.spaces.active
        sp.clip_end = 5000
        sp.overlay.show_overlays = False
        sp.show_gizmo = False
        sp.camera = sc.camera
        sp.region_3d.view_perspective = "CAMERA"
        sp.region_3d.view_camera_zoom = 6
if len(args) == 2:
    output = Path(args[1]).resolve()
    output.mkdir(exist_ok=True, parents=True)
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    bpy.ops.file.pack_all()
    bpy.ops.file.report_missing_files()
    bpy.ops.wm.save_as_mainfile(filepath=str(output / (scene_id + ".blend")), compress=True)
