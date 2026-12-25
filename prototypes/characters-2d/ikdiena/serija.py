"""Create one editable, self-contained result scene from pilna-auguma.blend.
Run in Blender background mode. The two arguments after -- are the scene ID
and output directory. Coordinates are Blender units, angles are in degrees,
and the frame numbers in the timing curves are local (30 fps, starting at 1).
"""

import math
import sys
from math import acos, atan2, cos, degrees, hypot, pi, radians, sin
from pathlib import Path

import bpy
from mathutils import Matrix
from mathutils import Vector as V

scene_id, output = sys.argv[sys.argv.index("--") + 1 :]
D = Path(output).resolve()
D.mkdir(exist_ok=True, parents=True)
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
    morph(c, "Vaigi", d["smile"])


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
        morph(c, "Smaids", smile)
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
    cut = cube(stage, "Mala aiz galda", cutmat, 0, -106, -45, w + 36, 1, 80, 0.11)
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
# The trouser fabric follows two rigid leg segments through a rounded bend.
trouser = {}


def pants(c):
    for s in (-1, 1):
        thigh = rig(c, "Thigh" + str(s))
        old = next(o for o in thigh.children if o.type == "MESH" and o.name.startswith(("Trouser", "Denim")))
        mat = old.data.materials[0]
        remove(old)
        h = -rig(c, "Shin" + str(s)).location.z
        end = h - rig(c, "Foot" + str(s)).location.z - (38 if c == "A" else 35)
        w = 27 if c == "A" else 24.7

        def profile(k, h=h, end=end, w=w):
            bend = radians(k)

            def ring(y, z, a, r):
                return [
                    (cos(j * pi / 18) * r, y + sin(j * pi / 18) * r * cos(a), z + sin(j * pi / 18) * r * sin(a))
                    for j in range(36)
                ]

            vs = []
            for r, z in [(0.005, 13), (0.67, 11), (0.95, 1), (1.05, -18), (1.04, -64), (1, -h + 39)]:
                vs += ring(0, z, 0, r * w)
            for i in range(1, 11):
                u = i / 10
                a = u * bend
                rad = 39 / math.tan(bend / 2) if k else 0
                vs += ring(
                    rad * (1 - cos(a)) if k else 0,
                    -h + 39 - (rad * sin(a) if k else 78 * u),
                    a,
                    w * (1 - 0.025 * u),
                )
            for r, l in [(0.962, end - h - 6), (0.958, end - h - 1), (0.90, end - h), (0.01, end - h)]:
                vs += ring(l * sin(bend), -h - l * cos(bend), bend, r * w)
            return vs

        vs = profile(0)
        fs = [
            (36 * i + j, 36 * (i + 1) + j, 36 * (i + 1) + (j + 1) % 36, 36 * i + (j + 1) % 36)
            for i in range(len(vs) // 36 - 1)
            for j in range(36)
        ]
        item = newmesh(c + " · Staras locījums", thigh, vs, fs, [mat])
        item.shape_key_add(name="Taisni")
        arr = []
        for a in range(10, 131, 10):
            shape = item.shape_key_add(name=str(a) + "°")
            for p, v in zip(shape.data, profile(a)):
                p.co = v
            arr.append(shape)
        trouser[c, s] = arr


def leg(c, s, a, b, f=0):
    b = max(0, min(b, 130))
    turn(rig(c, "Thigh" + str(s)), a)
    turn(rig(c, "Shin" + str(s)), b)
    turn(rig(c, "Foot" + str(s)), f - a - b, 0, 3 * s)
    for j, shape in enumerate(trouser[c, s]):
        put(shape, "value", max(0, 1 - abs((j + 1) - b / 10)))


def foot(c, s, h, dist, lift=0, angle=0):
    l = -rig(c, "Shin" + str(s)).location.z
    m = -rig(c, "Foot" + str(s)).location.z
    dz = h - 18 - lift
    d = math.hypot(dz, dist)
    b = acos(min(1, max(-1, (d * d - l * l - m * m) / (2 * l * m))))
    a = atan2(-dist, dz) - atan2(m * sin(b), l + m * cos(b))
    leg(c, s, degrees(a), degrees(b), angle)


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


def build_treneris():
    pants("A")
    gym = root("Trenažieris")
    cube(gym, "Trenažieris", teal, 0, 0, 33, 535, 136, 51, 24)
    cube(gym, "Slīdlente", tyre, 0, 0, 48, 502, 144, 36, 17)
    cube(gym, "Slieksnis", aqua, 0, -72, 23, 522, 9, 23, 4)
    for x in [-195, 195]:
        cube(gym, "Balsts", coal, x, 0, 8, 66, 119, 16, 7)
    rails = []
    for i in range(10):
        rails.append(cube(gym, "Gumijas svītra", milk, 0, -73, 49, 14, 3, 7, 3))
    for y in [-53, 53]:
        tube(gym, "Balsts", teal, [(212, y, 44), (238, y, 90), (215, y, 337), (188, y, 390)], 12)
        tube(gym, "Rokturis", coal, [(227, y, 318), (205, y, 342), (118, y, 348)], 11)
    cube(gym, "Pults", teal, 189, 0, 398, 150, 126, 37, 14)
    cube(gym, "Polsteris", berry, 189, 0, 422, 161, 122, 16, 7)
    for i in range(3):
        oval(gym, "Poga", [red, foam, yellow][i], 148 + i * 18, -64, 399, 5, 2, 5)

    def running(t):
        setScene("AK", 900, 301, gym)
        speed = at(t, 1, 0, 4, 0.02, 23, 1, 69, 1, 95, 0)
        phase = sum(at(j, 1, 0.021, 23, 0.046, 68, 0.046, 97, 0.016) for j in range(1, t + 1))
        hip = 251 - 16 * speed + (6 + 6 * speed) * cos(4 * pi * phase + 1.86)
        hip = min(hip, 244)
        humanbody(
            "A",
            t,
            -63,
            84,
            0,
            66 + hip - 272,
            forward=6 + 6 * speed,
            yaw=q(1, -6, 32, 1, 54, -7, 68, -3, 83, -11, 94, -36, 101, -30, 112, -31),
            down=q(1, 12, 23, 7, 41, 12, 53, 14, 68, 6, 78, 10, 87, 17, 101, 5, 112, 8),
            smile=q(1, 0.4, 39, 0.63, 62, 0.36, 78, -0.31, 90, -0.16, 101, 0.72, 112, 0.82),
            tilt=-3,
        )
        for s in [-1, 1]:
            u = (phase + (0.5 if s == 1 else 0)) % 1
            dist = (1 + 0.2 * speed) * at(u, 0, 68, 0.38, -61, 0.54, -97, 0.72, -19, 0.89, 74, 1, 68)
            h = at(u, 0, 0, 0.32, 0, 0.39, 10, 0.55, 66, 0.66, 51, 0.84, 21, 1, 0) * (1 + 0.44 * speed)
            foot("A", s, hip, dist, h, at(u, 0, 0, 0.34, 0, 0.54, 48, 0.67, 38, 0.85, -8, 1, 0))
            arm("A", s, 3, reach=15 + 36 * cos(2 * pi * u), elbow=-72 + 10 * cos(2 * pi * u))
        for i, rail in enumerate(rails):
            put(rail, "location", ((i * 46 - 338 * phase) % 460 - 230, -73, 49))
        animal(
            "K",
            t,
            196,
            429,
            4,
            -42,
            yaw=at(t, 1, 4, 29, -9, 41, 4, 53, 16, 67, 10, 72, -2, 89, -6, 99, 15, 113, 8),
            tilt=at(t, 1, 4, 24, -3, 37, 8, 58, 14, 87, -8, 110, -4),
            down=at(t, 1, 8, 23, 1, 40, 9, 51, 4, 61, 25, 70, 21, 83, 27, 91, 24, 101, 10, 114, 21),
            blink=max(blink(t, 20, 39), at(t, 51, 0, 60, 1, 91, 1, 97, 0, 110, 1)),
            ear=0.15 * sin(t * 0.2) - 0.5 * sm((t - 50) / 16),
            hz=at(t, 48, 0, 63, -7, 84, -8, 97, 1, 112, -6),
            tail=-12,
            curl=0.35 * sin(t * 0.15),
        )
        shade("A", 0, 353, 20, 1.06, 2)
        shade("K", 193, 57, 6, 1, 430)

    mark("Treneris", 114, running, (19, "Ātrāk"), (61, "Treneris aizmieg"), (93, "Alekss pamana"))


def build_aukla():
    pants("M")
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

    def skip(t):
        setScene("MD", 934, 299, playground)
        # Revolve about the wrists, centred below both feet at the apex of each jump.
        freq = (t - 20) / 25
        a = 2 * pi * freq - 0.71 * sin(2 * pi * freq) + 0.045 * (1 - cos(2 * pi * freq))
        u = abs((freq + 0.5) % 1 - 0.5)
        jump = max(0, 1 - (u / 0.284) ** 2)
        dip = at(u, 0, 0, 0.24, 0, 0.35, 1, 0.5, 0.5)
        zz = 64 * jump - 32 * dip
        humanbody(
            "M",
            t,
            -115,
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
            arm("M", s, 14, fold=17, reach=10 * sin(a), elbow=-19 + 8 * cos(a))
            bpy.context.view_layer.update()
            p = gpos("M", "Palma" + str(s), (0, 0, -13))
            place(hand, p, 18 * s, 63, -14 + sin(a) * 8)
            ends.append(p + V((6 * s, 0, -13)))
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
        shade("M", -115, 105 + 28 * jump, 14, 1.3 - 0.63 * jump, 0)
        petjump = max(0, 1 - (abs(((t - 24) / 25 + 0.5) % 1 - 0.5) / 0.275) ** 2)
        animal(
            "D",
            t,
            292,
            24,
            12,
            -26,
            yaw=-17 + 12 * sm((t - 77) / 14),
            down=-16 - 7 * petjump,
            tilt=7 * sin(t * 0.17),
            blink=blink(t, 20, 47, 70, 94),
            ear=2 + petjump * (14 + 27 * sm((t - 32) / 42)),
            rise=petjump * 4,
            other=2 * sin(0.25 * t),
            happy=at(t, 1, 0.02, 20, 0.17, 36, 0.52, 70, 0.97, 86, 0.88, 111, 1),
            tail=-60 + 15 * sin(0.4 * t),
        )
        scaled("D", 1.21)
        shade("D", 292, 85, 11, 1.08, 0)

    mark("Arī ar ausīm", 108, skip, (20, "Pirmais lēciens"), (49, "Maple atkārto"), (95, "Kopā"))


def build_taksometrs():
    pants("M")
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
    cube(handle, "Rokturis", coal, 0, 0, -0.5, 10, 10, 1, 0.28)
    knob = oval(cart, "Koka bumba", red, 0, 0, 0, 14, 15, 12)
    for side in [-1, 1]:
        cube(carrier, "Rumba", teal, side * 97, 27, 42, 19, 41, 17, 5)

    def walk(t):
        setScene("MKD", 819, 240, cart)
        phase = (t + 3) / 33
        x = 44 + t * 1.95
        stride = 249
        hip = 224 - 8 * cos(4 * pi * phase - 0.2)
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
                h = at(u, 0.56, 0, 0.64, 26, 0.76, 36, 0.9, 18, 1, 0)
                f = at(u, 0.56, 0, 0.66, 28, 0.76, 12, 0.9, -8, 1, 0)
            foot("M", s, hip, v, h, f)
            arm(
                "M",
                s,
                2,
                reach=(12 + 23 * cos((u - 0.04) * 2 * pi) if s == -1 else 29 + 2 * sin(2 * pi * u)),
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
        k = at(
            t,
            1,
            63,
            13,
            64,
            22,
            110,
            27,
            105,
            34,
            110,
            39,
            83,
            46,
            99,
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
    cut = cube(win, "Kausa iekšpuse", mat, -81, -75, 34, 155, 1, 210, 0.05)
    cut.visible_shadow = False


def build_grozs():
    basket = root("Precīzs metiens")
    target = jointAt(basket, "Grozs", 48, 21, 0)
    cube(target, "Balsts", teal, 0, 22, 93, 13, 15, 181, 4)
    cube(target, "Pamatne", teal, 0, 22, 6, 86, 52, 12, 4)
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
        [aqua, teal],
        lambda i: int(i in [1, 6, 7]),
    )
    stamp(bowl, 0, -43, 11, 0.86, milk)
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
            z = arc(t, 42, 60, 167, 29, 60)
        elif t <= 74:
            x = 48
            z = arc(t, 60, 74, 29, 29, 154)
        else:
            x = 48
            z = arc(t, 74, 82, 29, 29, 28)
        place(shotBall, (x, -19, z), min(t, 79) * 12, 35)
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
    pants("A")
    pants("M")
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
            tail=5,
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
        cube(art, "Molberts", wood, -66 + side * 35, 12, 75, 10, 14, 150, 3).rotation_euler.y = radians(-side * 10)
    cube(art, "Balsts", wood, -66, 15, 114, 12, 12, 169, 4)
    cube(art, "Plaukts", woodtop, -66, 0, 41, 132, 44, 8, 2)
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
    cube(brush, "Kāts", woodtop, -9, 0, 0, 104, 4, 4, 1.9)
    cube(brush, "Metāls", chrome, -59, 0, 0, 15, 7, 7, 2.5)
    oval(brush, "Sari", ink, -72, 0, 0, 11, 4, 4)
    oval(brush, "Krāsa", ocher, -80, 0, 0, 5, 3.8, 3.5)

    def paint(t):
        setScene("D", 331, 104, art)
        animal(
            "D",
            t,
            65,
            0,
            -16,
            -15,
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
            gpos("D", "purniņš") + V((0, -5, 0)),
            at(t, 1, 8, 10, 26, 20, 17, 30, 28, 40, 9, 48, 3, 65, 7, 78, 2, 91, 16, 103, 10),
            at(t, 1, -19, 33, -16, 45, 3, 61, 6, 79, 1, 93, 13),
        )
        turn(frame, 0, 0, at(t, 1, 180, 35, 181, 41, 174, 55, 49, 65, -9, 72, 4, 83, -1, 96, 0))
        shade("B", -66, 97, 11, 1.25)

    mark("Portrets", 102, paint, (42, "Pagrieziens"), (66, "Šedevrs"), (88, "Autors"))


def build_dvini():
    news = root("Avīze")
    table(news, 293)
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

    def read(t):
        setScene("AD", 329, 93, news)
        actorhead(
            "A",
            t,
            -72,
            126,
            17,
            13,
            at(t, 1, 4, 13, 14, 24, 21, 36, 22, 44, 10, 57, 15, 67, 13, 78, 3, 91, -18, 100, -13),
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
            (66, -91, 1),
            0,
            0,
            at(t, 1, 4, 10, 9, 20, 3, 25, 11, 34, 72, 37, 85, 41, 79, 47, 85, 51, 84, 55, 85),
        )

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
    fly.scale = (0.53,) * 3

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
        lock = gpos("K", "galva", (0, -38, 5.4))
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
        x = at(
            t,
            1,
            104,
            8,
            100,
            21,
            44,
            31,
            3,
            35,
            0,
            40,
            4,
            50,
            59,
            61,
            105,
            66,
            104,
            74,
            103,
            87,
            27,
            93,
            27,
            103,
            58,
        )
        place(windup, (x, -98, 0), 3 * sin(0.65 * t), 0)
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

    mark("Kurš kuru?", 106, chase, (31, "Stop"), (58, "Bēg"), (87, "Atpakaļ"))


def build_soma():
    pants("M")
    store = root("Iepirkumi")
    bags = []
    kraft = material("Papīrs", (0.658, 0.318, 0.098))
    for s in [-1, 1]:
        bag = jointAt(store, "Soma", 0, 0, 0)
        bags.append(bag)
        col = kraft if s == -1 else aqua
        for x in [-78, 78]:
            cube(bag, "Sāns", col, x, 0, -111, 5, 121, 139, 2.1)
        for y in [-65, 65]:
            cube(bag, "Papīrs", col, 0, y, -111, 160, 6, 139, 2)
            if s < 0:
                path = [
                    (-67, y, -47),
                    (-69, y * 0.63, -29),
                    (-59, 58, -20),
                    (-22, 65, -10),
                    (23, 63, -3),
                    (51, 36, 1),
                    (57, 0, 1),
                    (67, y * 0.5, -16),
                    (66, y, -47),
                ]
            else:
                path = [
                    (-54, y, -47),
                    (-49, y * 0.86, -20),
                    (-40, y * 0.3, -4),
                    (-34, 0, 1),
                    (-19, y * 0.26, -2),
                    (37, y * 0.8, -22),
                    (49, y, -47),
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
                at(t, 1, 38, 26, 36, 35, 43, 42, 38, 55, 51, 60, 48, 82, 50, 104, 44) if s < 0 else 31 + h,
                elbow=-19,
                reach=-7,
            )
            bpy.context.view_layer.update()
            anchor = gpos("M", "Palma" + str(s), (0, 0, -18))
            swing = 2.1 * cos(t * 0.142) + 1.4 * s
            if s < 0:
                swing += at(t, 1, 1, 29, -1, 42, 2, 51, -5, 57, 3, 68, -2, 83, 0.4, 100, 0)
            pivot = Matrix.Rotation(radians(swing), 3, "Y")
            pos = anchor - pivot @ V((57 if s < 0 else -34, 0, 1))
            place(bags[i], pos, swing)
            if s < 0:
                p = pos + V(
                    (
                        -14,
                        17,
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
                            10,
                            57,
                            13,
                            64,
                            3,
                            73,
                            9,
                            91,
                            4,
                            106,
                            8,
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
                scaled("K", 0.88)
                shade("K", 2400, 1, 1, 0)
        shade("M", 0, 133, 16, 1.53)

    mark("Vēl viens pirkums", 112, surprise, (29, "Ausis"), (56, "Te es esmu"), (78, "Saskatās"))


def build_futbols():
    pants("A")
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
        hip = at(t, 1, 259, 16, 244, 28, 253, 37, 258, 54, 257, 64, 259, 70, 249, 84, 260)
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
            smile=q(1, 0.7, 36, 0.86, 53, -0.34, 76, -0.22, 98, 0.86),
        )
        foot("A", 1, hip, -13)
        foot(
            "A",
            -1,
            hip,
            at(t, 1, 20, 19, -130, 23, -101, 29, 47, 36, 133, 41, 134, 54, 25),
            at(t, 1, 0, 19, 97, 23, 69, 28, 2, 30, 14, 36, 77, 41, 64, 55, 0),
            at(t, 1, 0, 18, 61, 24, 39, 28, -1, 36, -28, 53, 0),
        )
        for s in (-1, 1):
            arm("A", s, 6 + abs(wind) * 18, reach=wind * s * 33, elbow=-20 - 12 * wind)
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
            # Settle on the swept hair. At the first bounce the head is
            # still ducking, then Alex turns and balances the ball.
            z -= at(t, 55, 0, 70, 4.35, 78, 0, 85, 1.86, 87, 1.04, 90, .22, 98, .12, 105, .29, 114, .31)
        place(soccer, (x, -33, z), max(0, min(16, t - 29)) * 16 - min(40, max(0, t - 45)) * 9, 27)
        shade("A", -148, 150, 13, 1.31, 0)
        shade("B", 215, 96, 10, 1.41, 0)

    mark("Piespēle", 114, kick, (29, "Sitiens"), (45, "Desmitnieks"), (70, "Uz matiem"), (95, "Līdzsvars"))


def build_tornis():
    blocks = root("Kluči")
    cube(blocks, "Pamats", teal, 72, 0, 15, 85, 54, 30, 4)
    house = jointAt(blocks, "Tornis", 72, 0, 30)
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
        beta = at(t, 1, 1, 7, -4, 20, 13, 35, -14, 50, 11, 62, -7, 71, 4, 79, -2, 85, 0.5, 90, 0)
        place(
            house,
            (72 + math.copysign(24.5 * (1 - cos(radians(beta))), beta), 0, 29.5 + 23 * abs(sin(radians(beta)))),
            beta,
        )
        put(roof, "location", (at(t, 3, -2, 20, 3, 36, -4, 52, 2, 69, -1, 88, 0), 0, 96))
        animal(
            "K",
            t,
            -44,
            0,
            0,
            23,
            yaw=at(t, 1, 5, 18, 14, 34, 2, 49, 12, 68, 6, 74, 7, 85, -26, 92, -21),
            down=at(t, 1, 6, 13, -8, 24, -3, 40, -9, 58, -4, 68, -7, 80, -1, 89, 4, 97, 0),
            tilt=at(t, 1, 0, 10, -3, 23, 14, 38, -17, 53, 14, 66, -10, 76, 6, 85, -3, 92, 2),
            lean=at(t, 1, 0, 22, 4, 38, -3, 51, 3, 66, -2, 79, 0),
            blink=blink(t, 28, 66, 84),
            ear=0.24 * sin(t * 0.24),
            gaze=at(t, 1, 0.6, 36, 1, 72, 0.72, 85, 0.05),
            brow=at(t, 1, 0.45, 35, 0.98, 78, 0.31),
            happy=at(t, 1, 0.3, 25, 0, 67, 0.25, 92, 0.94),
            tail=-7 + 8 * sin(0.145 * t),
        )
        shade("B", 72, 62, 7, 1.31)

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
        x = -145 + 7.82 * (min(t, 23) - 1)
        if t > 23:
            x = at(t, 23, 27.04, 28, 23, 58, 10, 81, 9)
        place(ball, (x, -78, 19), x * 3.015, 21)
        a = at(
            t, 1, 0, 23, 0, 35, 17, 45, 11, 56, 19, 62, 16, 70, 23, 76, 37, 82, 93, 86, 81, 90, 92, 94, 88, 98, 92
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
        shade("B", x, 27, 5, 1.34)
        shade("K", 62 + 27 * sin(radians(a)), 28 + 28 * sin(radians(a)), 5, 1.24)

    mark("Vēl mirkli", 102, strike, (23, "Pieskāriens"), (62, "Vēl stāv"), (82, "Nokrīt"))


def build_glezna():
    gallery = root("Galerija")
    table(gallery, 327)
    cube(gallery, "Kājiņa", teal, 66, -81, 54, 10, 9, 108, 3)
    cube(gallery, "Balsts", teal, 66, -95, 5, 92, 42, 10, 5)
    picture = jointAt(gallery, "Grozāms rāmis", 66, -107, 102)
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
        setScene("M", 356, 96, gallery)
        actorhead(
            "M",
            t,
            -80,
            124,
            3,
            23,
            at(t, 1, -17, 13, 16, 30, 18, 44, 14, 59, 25, 72, 17, 85, -28, 95, -21),
            at(t, 1, 1, 12, 9, 23, 6, 40, 4, 52, -6, 63, 8, 73, 3, 82, 0, 89, 6, 96, 0),
            at(t, 1, 1, 16, 4, 30, 23, 38, 19, 45, 24, 57, -13, 70, 2, 82, -4, 94, 6),
            smile=at(t, 1, 0.62, 20, -0.26, 43, -0.14, 64, 0.28, 82, 1),
        )
        turn(picture, 0, at(t, 1, -180, 18, -180, 28, -174, 41, -186, 49, -162, 61, 6, 67, -5, 73, 1, 79, 0))

    mark("Glezna", 99, spin, (29, "Kur ir augša?"), (50, "Pagrieziens"), (80, "Sapratu"))


def build_vilciens():
    track = root("Vilciens")
    table(track, 386)

    def hill(x):
        return 4 + 49 * (0.5 + 0.5 * cos((x - 47) * pi / 108)) if abs(x - 47) < 108 else 4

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

    def train(t):
        setScene("A", 426, 113, track)
        actorhead(
            "A",
            t,
            -18,
            156,
            15,
            6,
            at(t, 1, -34, 19, -9, 26, -8, 43, -41, 52, -38, 74, 14, 94, 38, 101, 32, 110, -6),
            at(t, 1, 13, 24, 15, 46, 22, 57, 20, 76, 6, 93, 15, 102, 12, 112, 4),
            at(t, 1, -6, 21, 6, 41, -12, 56, -8, 78, 7, 94, 13, 107, -3),
            smile=at(t, 1, 0.4, 29, -0.15, 45, -0.12, 68, 0.49, 88, 1),
        )
        x = at(
            t,
            1,
            -118,
            20,
            4,
            26,
            10,
            34,
            -23,
            48,
            -139,
            55,
            -143,
            64,
            -93,
            74,
            17,
            82,
            68,
            94,
            132,
            100,
            141,
            108,
            139,
        )
        center, angle = axles(x)
        place(engine, (center.x + 11 * sin(angle), -124, center.z - 11 * cos(angle)), -degrees(angle))
        for w in wheels:
            turn(w, 0, degrees(x / 11))

    mark("Ar ieskrējienu", 112, train, (26, "Neizdevās"), (52, "Atkāpjas"), (79, "Pāri tiltam"))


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
            turn(o, 0, (2 * i - 1) * at(t, 1, 10, 27, 16, 36, 10, 54, 8, 78, 17, 92, 12) + 3 * sin(0.17 * t))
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
    pants("M")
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
            at(t, 1, -22, 27, -24, 52, -21, 69, -41, 90, -40, 108, -35),
        )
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
    table(tray, 330)
    cup = jointAt(tray, "Krūze", 61, -124, 0)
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

    def cocoa(t):
        setScene("A", 363, 94, tray)
        actorhead(
            "A",
            t,
            -66,
            129,
            10,
            17,
            at(t, 1, -18, 18, 14, 34, 19, 48, 9, 62, 18, 74, 16, 88, -22, 101, -14),
            at(t, 1, 4, 16, 24, 28, 21, 39, 25, 49, 4, 58, 13, 70, 10, 89, 1, 98, 6, 106, 3),
            at(t, 1, 3, 15, 7, 29, 17, 40, 11, 52, -9, 70, 9, 83, 3, 99, -4),
            smile=at(t, 1, 0.6, 25, 0.03, 44, -0.15, 59, 0.28, 80, 0.97, 102, 0.84),
        )
        z = at(t, 1, 35, 16, 41, 27, 53, 35, 46, 43, 59, 54, 96, 64, 83, 73, 92, 84, 87, 96, 91, 106, 89)
        place(
            bear,
            (61, -124, z),
            at(t, 1, 0, 24, 8, 38, -8, 57, -11, 75, 9, 93, 2, 106, -3),
            at(t, 1, -6, 42, -8, 56, -17, 80, 0, 106, 3),
        )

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

    def gather(t):
        setScene("K", 344, 94, knitting)
        xs = [
            at(t, 1, 16, 19, 24, 28, 21, 49, 22, 65, 21),
            at(t, 1, 140, 26, 77, 32, 81, 52, 77),
            at(t, 1, 135, 26, 135, 39, 110, 51, 82, 66, 53, 79, 49),
        ]
        z = at(t, 1, 146, 10, 180, 26, 28, 39, 149, 51, 83, 59, 103, 67, 75, 73, 83, 80, 74, 85, 76, 89, 75)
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

    mark("Trīs kamoli", 109, gather, (26, "Vēl viens"), (39, "Augšā"), (80, "Piramīda"), (97, "Skatiens"))


def build_pankukas():
    kitchen = root("Pankūkas")
    table(kitchen, 332)
    plate = jointAt(kitchen, "Šķīvis", 63, -105, 0)
    lathe(
        "Šķīvis",
        plate,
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
    berries = jointAt(plate, "Mellenes", 0, 0, 0)
    for j, (x, z) in enumerate([(-18, 6), (-6, 7), (-11, 18), (7, 6), (21, 6)]):
        oval(berries, "Mellene", blue, x, -9, z, 7, 7, 7)
        oval(berries, "Punkts", coal, x, -15, z + 2, 2, 1.4, 1.8)
    tube(berries, "Lapiņa", grass, [(0, 0, 5), (6, 0, 15, 2), (20, 0, 18, 0.1)], 2.3)

    def breakfast(t):
        setScene("D", 365, 99, kitchen)
        for i, flap in enumerate(flaps):
            k = t - 12 * i
            lift = 0 if i == 0 else at(k, -23, 268, -7, 122, 0, 0, 4, 9, 8, 0, 10, 2, 12, 0)
            place(
                flap,
                ((-1) ** i * (2.5 + min(11, lift * 0.083)), 0, 7 + i * 15 + lift),
                0 if not i else (-1) ** i * at(k, -21, -44, -8, 13, 0, 2, 4, -3, 10, 0.5, 14, 0),
            )
        place(
            berries,
            (0, 0, 82 + at(t, 34, 214, 51, 121, 59, 0, 65, 21, 73, 0, 77, 5, 81, 0)),
            at(t, 34, -39, 45, -8, 59, 0, 67, 12, 74, 0, 84, 2),
        )
        animal(
            "D",
            t,
            -71,
            0,
            -12,
            22,
            yaw=at(t, 1, 1, 15, 15, 40, 11, 54, 10, 63, 5, 78, 11, 89, -28, 103, -18),
            down=at(
                t,
                1,
                -18,
                12,
                18,
                18,
                -15,
                24,
                13,
                30,
                -21,
                36,
                9,
                42,
                -19,
                48,
                3,
                54,
                -15,
                60,
                -2,
                67,
                -12,
                76,
                6,
                93,
                -4,
                100,
                6,
                109,
                0,
            ),
            tilt=at(t, 1, 6, 18, -8, 38, 10, 53, -7, 67, 2, 78, 12, 96, -10, 111, -6),
            blink=blink(t, 24, 61, 87),
            happy=at(t, 1, 0.28, 32, 0.51, 55, 0.03, 66, 0.31, 82, 0.91, 105, 0.84),
            ear=3 + 6 * sin(0.23 * t),
            tail=69 + 10 * sin(t * 0.38),
        )

    mark("Pankūkas", 112, breakfast, (12, "Otrā"), (48, "Piektā"), (59, "Mellenes"), (90, "Vai dalīsim?"))


def build_margrietinas():
    garden = root("Septiņas margrietiņas")
    table(garden, 334)
    pot = jointAt(garden, "Pods", 66, -93, 0)
    lathe(
        "Glazūra",
        pot,
        [(0.1, 0), (29, 0), (33, 3), (39, 47), (43, 47), (44, 56), (42, 59), (36, 59), (34, 48), (0.1, 48)],
        [aqua, teal, milk, ink],
        lambda i: 3 if i > 6 else 2 if i == 3 else 1 if i in (0, 1, 4, 5, 6) else 0,
    )
    sprigs = []
    for j, (x, z) in enumerate([(-53, 100), (52, 93), (-39, 147), (43, 139), (-11, 119), (17, 104), (1, 183)]):
        y = -6 if j in (4, 5) else j * 2
        twig = jointAt(pot, "Kāts", 0.22 * x, y, 42)
        tube(twig, "Stublājs", grass, [(0, 0, 0), (x * 0.18 - 4, 0, (z - 42) * 0.55), (0.78 * x, 0, z - 42)], 2)
        side = 1 if x > 0 else -1
        oval(twig, "Lapa", grass, 0.16 * x + side * 7, 0, (z - 42) * 0.51, 5, 3, 14, 55 * side)
        bloom = jointAt(twig, "Zieds", 0.78 * x, 0, z - 42)
        for i in range(8):
            a = i * pi / 4
            oval(bloom, "Ziedlapiņa", foam, 11 * sin(a), 0, 11 * cos(a), 4.5, 4, 8, degrees(a))
        oval(bloom, "Viducis", yellow, 0, -3, 0, 8, 6, 8)
        sprigs.append((twig, bloom))

    def grow(t):
        setScene("M", 362, 99, garden)
        actorhead(
            "M",
            t,
            -80,
            124,
            3,
            26,
            at(t, 1, 3, 14, 17, 34, 11, 45, 19, 55, 2, 68, 16, 84, 21, 99, -29, 112, -23),
            at(t, 1, 12, 16, 3, 31, -6, 44, 5, 57, 23, 63, 18, 76, -21, 87, -9, 96, -12, 105, 4, 115, 0),
            at(t, 1, 1, 17, 10, 31, -4, 45, 9, 55, 13, 72, -12, 89, 6, 102, -8, 116, -3),
            smile=at(t, 1, 0.26, 31, 0.74, 59, 0.05, 79, 0.62, 98, 1),
        )
        for j, (twig, bloom) in enumerate(sprigs):
            k = t - [1, 7, 13, 20, 26, 33, 60][j]
            h = at(k, 0, 0.002, 14, 1.05, 19, 0.98, 24, 1)
            size = at(k, 7, 0.001, 15, 1.11, 21, 0.98, 25, 1) * (1.23 if j == 6 else 0.91)
            put(twig, "scale", (1, 1, h))
            turn(twig, 0, (-1) ** j * at(k, 0, -4, 13, 2, 21, -2, 32, 1, 44, 0) + 0.65 * sin(0.15 * t + j))
            put(bloom, "scale", (size,) * 3)
            turn(
                bloom,
                at(k, 7, 64, 16, -14, 23, 3, 29, 0),
                at(k, 8, -35, 19, 5, 28, 0),
                at(k, 7, 32, 21, -3, 29, 0, 34, -27, 44, -13) if j == 6 else 0,
            )

    mark("Margrietiņas", 119, grow, (15, "Zied!"), (56, "Uz džempera"), (75, "Septītā"), (99, "Pagrieziens"))


def build_cipari():
    counter = root("Divi cipari")
    table(counter, 345)
    cube(counter, "Paliktnis", wood, 0, -107, 5, 157, 49, 10, 5)
    for s in (-1, 1):
        cube(counter, "Sāns", woodtop, s * 72, -108, 28, 8, 18, 53, 4)
        oval(counter, "Gals", brass, s * 71, -118, 49, 6, 3, 6)
    cube(counter, "Ass", brass, 0, -108, 49, 144, 6, 6, 3)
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
            -72,
            147,
            8,
            14,
            at(t, 1, -17, 13, 22, 25, 26, 34, 7, 48, -10, 57, -15, 73, 3, 87, 27, 105, 19),
            at(t, 1, 1, 14, 11, 26, 9, 38, 26, 52, 21, 66, 9, 79, 21, 91, 5, 104, 10),
            at(t, 1, 1, 17, 7, 30, 4, 43, -5, 57, -16, 69, 2, 81, 6, 103, -6),
            smile=at(t, 1, 0.48, 30, 0.76, 51, -0.14, 74, 0.81, 88, 1),
        )
        actorhead(
            "M",
            t,
            75,
            129,
            -1,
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
            turn(card, at(k, 0, -90, 7, 12, 12, -4, 18, 0) if j % 2 else at(k, -12, 0, -8, -6, 0, 90))

    mark("Divi cipari", 112, count, (16, "Gatavs?"), (39, "Nulle?"), (66, "Viens"), (91, "Desmit!"))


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
    for r, z in [(70, 8), (47, 53)]:
        for j, m in enumerate([woodtop, berry, foam, woodtop, foam]):
            pancake(tray, "Kārta", m, 0, 0, z + j * 9, r + (2 if j == 4 else 0), 9.2)
        for j in range(24):
            a = j * pi / 12
            oval(tray, "Krēms", foam, r * cos(a), r * sin(a), z + 43, 9, 9, 8 if j % 2 else 13)
    for j in range(12):
        a = j * pi / 6
        oval(tray, "Zemene", red, 58 * cos(a), 58 * sin(a), 59, 7, 7, 8)
    oval(tray, "Krēma roze", foam, 0, 0, 96, 23, 23, 14)
    cherry = jointAt(party, "Ķirsis", 0, -122, 0)
    oval(cherry, "Ķirsis", red, 0, 0, 0, 15, 14, 15)
    tube(cherry, "Kātiņš", ink, [(0, 0, 10), (4, 0, 26), (14, 0, 35)], 1.9)
    oval(cherry, "Lapiņa", grass, 13, 0, 24, 11, 4, 5, 21)

    def celebrate(t):
        setScene("AMKD", 490, 132, party)
        for s, c in [(-1, "A"), (1, "M")]:
            k = t if c == "M" else t - 4
            actorhead(
                c,
                t,
                s * 79,
                185 if s < 0 else 163,
                25,
                -s * 14,
                yaw=-s * at(k, 1, 6, 13, 21, 28, 12, 41, 7) + at(k, 37, 0, 55, 26, 75, 31, 86, 28, 106, 0, 122, 4),
                down=at(k, 1, 18, 14, -4, 25, -13, 36, 19, 51, -11, 69, 11, 84, 15, 92, 9, 109, -3, 123, 4),
                tilt=-s * at(k, 1, 1, 17, 6, 30, -6, 39, 7, 56, -8, 68, 2)
                + at(k, 60, 0, 72, 12, 85, 6, 108, -6, 121, 1),
                smile=at(k, 1, 0.6, 28, 0.32, 43, 0.74, 59, 0.02, 82, 0.31, 96, 1),
            )
        animal(
            "K",
            t,
            -149,
            -21,
            -44,
            27,
            yaw=at(t, 1, -17, 12, 18, 31, 19, 50, 24, 67, 26, 83, 20, 110, -21),
            down=at(t, 1, 4, 19, -20, 36, -4, 54, -22, 69, -4, 91, -8, 110, 3),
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
            148,
            -23,
            -43,
            -20,
            yaw=at(t, 1, -6, 16, -14, 31, -16, 48, -12, 62, 10, 72, 19, 91, 16, 106, 21, 121, 14),
            down=at(t, 1, 8, 20, -16, 36, 2, 52, -21, 66, 7, 73, 3, 83, -4, 99, -13, 111, 1, 122, 2),
            tilt=at(t, 1, -6, 20, 3, 39, -7, 57, 4, 68, 0, 82, -4, 98, 8, 116, -6, 128, -3),
            happy=at(t, 1, 0.59, 31, 0.17, 60, 0.12, 70, 0.02, 90, 0.16, 115, 0.99),
            blink=blink(t, 38, 67, 74, 105),
            ear=4 + 3 * sin(0.27 * t),
            tail=-62 + 6 * sin(0.27 * t),
        )
        scaled("D", 0.797)
        bpy.context.view_layer.update()
        pt = gpos("D", "galva", (0, 0, 52))
        k = sm((t - 38) / 29)
        x = at(t, 1, -2, 14, -4, 23, -6, 38, -6) if t <= 38 else -6 + 154 * max(0, min(1, (t - 38) / 29)) ** 1.05
        z = at(t, 1, 127, 13, 170, 22, 222, 67, 146, 73, 157, 80, 146, 84, 149, 88, 146)
        if 22 < t <= 38:
            z = 222 - 100 * ((t - 22) / 16) ** 2
        elif 38 < t <= 67:
            u = (t - 38) / 29
            z = 122 + 24 * u + 558 * u * (1 - u)
        place(
            cherry,
            (x + (pt.x - 148) * k, -122, z + (pt.z - 146) * k),
            at(t, 1, -21, 23, 11, 38, -26, 52, 174, 67, 360, 77, 373, 88, 353, 98, 363, 112, 357, 123, 361),
        )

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
    cut = cube(stage100, "Aiz skatuves", mask, 0, -105, -155, 581, 1, 306, 0.1)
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
            z = rod - 5 - v * (318 + 3.1 * pleat + 2.7 * sin(u * pi * 2))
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
    stand = jointAt(stage100, "Skaitlis 100", 0, -119, 0)
    cube(stand, "Pjedestāls", teal, 0, 0, 18, 376, 54, 22, 10)
    cube(stand, "Josla", amber, 0, -26, 19, 369, 3, 4, 1.3)
    lamps = []

    def lamp(x, z, start):
        oval(stand, "Patrona", brass, x, -15, z, 5.25, 4, 5.25)
        light = jointAt(stand, "Spuldzīte", x, -17, z)
        oval(light, "Gaisma", lit, 0, 0, 0, 4.7, 4.5, 4.7)
        lamps.append((light, start))

    back = material("Tumšais samts", (0.017, 0.095, 0.102))
    for j, x in enumerate([-39, 114]):
        oval(stand, "Ietvars", back, x, 133, 110, 66, 8, 80)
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
        for bulb, start in lamps:
            put(bulb, "scale", (at(t - start, 0, 0.001, 4, 1.09, 8, 1),) * 3)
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
                84 * s,
                261 if s < 0 else 254,
                91,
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


def loading_stage():
    for n in ("kažoks", "vienlaidus ķermenis"):
        m = rig("K", n).modifiers.new("Aste ārpus kadra", "MASK")
        m.vertex_group = "Astes pamatne"
        m.invert_vertex_group = True
        m.threshold = .03


def build_ielade():
    loading_stage()

    def action(t):
        setScene("KDMA", 355, 93, None)
        # Ears prick, eyes lead the turn. Make room for Maple on the last beat.
        animal("K", t, at(t, 20,0, 29,5, 33,6, 43,0, 48,0, 59,-9.6, 64,-9, 73,-5.7, 77,-5, 86,0),
            at(t, 1,-188, 2,-178, 3,-159, 4,-149, 5,-147, 6,-137, 7,-119, 8,-91, 9,-61, 10,-34, 11,-13, 12,-4, 13,-3, 14,-5, 15,-8, 18,-12, 24,-9, 36,-15, 44,-12, 52,-19, 62,-8, 71,-13,
                  78,-11, 87,-29, 94,-37, 101,-30, 106,-33, 116,-39, 124,-28, 132,-32, 144,-31),
            -115,
            yaw=at(t, 1,0, 15,0, 21,3, 32,-32, 39,-27, 46,-28, 50,-24, 57,8, 65,29, 72,23, 78,23,
                86,-4, 95,0, 106,2, 119,-3, 131,0),
            down=at(t, 1,-5, 12,1, 16,4, 22,2, 29,7, 37,-9, 43,-6, 52,8, 60,3, 67,-10, 74,-7,
                83,2, 91,-14, 99,-16, 104,-12, 115,10, 121,6, 127,-4, 135,0, 144,0),
            tilt=at(t,1,-7, 12,3, 17,0, 23,8, 33,-9, 41,-4, 49,-6, 60,4, 67,9, 76,4, 84,-8, 92,1,
                100,6, 108,3, 116,-6, 127,-2, 134,2, 144,0),
            gaze=at(t,1,.1, 16,0, 20,-1, 39,-.9, 45,-1, 50,.96, 68,.9, 75,1, 79,-.08, 94,.12, 108,0),
            up=at(t,1,.1, 12,-.2, 22,-.6, 30,-.3, 35,.86, 45,.46, 53,-.7, 62,.68, 73,.56, 79,1, 102,1, 109,-.4, 125,0),
            ear=at(t,1,-.28, 10,.4, 17,0, 20,.82, 24,-.28, 30,.07, 47,0, 50,.69, 54,-.22, 65,.23, 80,.14,
                84,-.45, 93,.12, 101,.48, 113,-.38, 124,.49, 135,.1),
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

        for c,sg,delay in [("A",1,22),("M",-1,50)]:
            k = t-delay
            x = -sg*at(k,1,132, 8,128, 12,125, 19,118, 25,119, 38,116, 52,119, 68,115, 93,117)
            level = (114 if c=="A" else 109)
            z = level+at(k,1,-238, 6,-116, 12,-4, 16,8, 23,-2, 29,0) + at(t-(4 if c=="M" else 0), 83,0, 93,4, 99,0, 110,1, 118,-5, 126,2, 135,0)
            actorhead(c,t,x,z,110,head=sg*6,
                yaw=sg*(at(k,1,-2, 9,6, 17,19, 26,15, 38,16, 47,21)+at(t,100,0, 110,-8, 119,-13, 130,-6, 139,-16)),
                tilt=sg*(at(k,1,-9, 13,12, 20,7, 28,10, 40,7)+at(t,79,0, 95,-11, 104,-5, 114,6, 124,1, 139,-1)),
                down=at(k,1,-11, 12,6, 18,14, 26,9, 36,12)+at(t-(2 if c=="A" else 0),77,0, 89,-17, 99,-16, 106,-8, 116,6, 126,-7, 135,-10),
                lean=sg*at(k,1,-2, 15,4, 21,2.4, 32,4), smile=at(k,1,.43, 13,.84, 23,.64, 45,.88, 70,1),
                bell=sg*at(k,2,-9, 14,12, 22,-6, 33,1, 42,0))
            scaled(c,.87 if c=="A" else .91)
        # Maple peeks between the cat's ears, with a delayed ear flop.
        animal("D", t, at(t, 77,0, 94,-3, 103,3, 120,0, 135,1),
            at(t,1,-207, 72,-207, 81,-93, 88,18, 95,48, 102,39, 109,44, 117,39, 127,47, 135,43, 144,44),
            18, head=0, yaw=at(t,77,0, 88,-14, 94,-7, 104,12, 111,7, 119,0, 136,-3),
            down=at(t,77,1, 88,-9, 98,11, 103,6, 112,13, 118,15, 128,-4, 137,0),
            tilt=at(t,74,0, 85,-6, 96,5, 104,-12, 111,-8, 119,4, 129,11, 140,7),
            ear=at(t,76,-2, 88,-10, 96,13, 102,-7, 108,5, 117,-3, 126,6, 137,0),
            other=at(t,77,0, 88,-3, 94,6, 103,-6, 115,3, 124,-1, 135,0),
            happy=at(t,79,.14, 95,.54, 102,.23, 109,.61, 120,.92, 130,.73, 144,.82),
            tail=0,curl=0,blink=blink(t,99,122))
        scaled("D",.89)
        shade("D",1800,1,1,0)
    mark("Paslēpes",144,action,(12,"Sveiks!"),(21,"Kas tur ir?"),(38,"Alekss"),(66,"Mija"),
        (82,"Aiz muguras"),(95,"Maple"),(113,"Murr!"),(132,"Varam spēlēt!"))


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

        animal("K", t, 0, -31, -115, tail=0,
            rise=1.04*wave(2,-.12), hz=.31*wave(2,-.45),
            yaw=curve(0,0,19,0,35,3.8,53,3.2,75,-.7,99,0,124,-4.2,139,-3.3,164,0),
            down=curve(0,0,21,-1.2,47,.6,64,2.1,74,.4,99,-.67,121,1,145,-1,180,0),
            tilt=curve(0,0,20,.25,40,4.7,52,4.2,75,-.8,102,.4,123,-3.3,144,-2.5,173,0),
            gaze=curve(0,0,15,0,23,.54,46,.45,58,-.18,78,0,105,0,112,-.61,138,-.42,150,0),
            up=curve(0,0,20,.1,37,.38,60,-.18,82,0,116,.27,132,.15,148,0),
            ear=.1+.09*wave(2), other=curve(0,0,18,0,22,.39,27,-.11,36,0,107,0,112,-.48,119,.19,131,0),
            lean=.36*wave(1), bell=-1.24*wave(1,-.28)+.53*wave(3),
            blink=max(blink(s,65), curve(0,0,145,0,149,1,152,1,157,0)),
            lift=1.02+.025*wave(2),brow=.4+.08*wave(1))
        scaled("K",1.415)
        shade("K",1800,1,1,0)

        for c,sg in [("A",1),("M",-1)]:
            man=c=="A"
            nod=curve(0,0,52,0,77,1,89,.85,117,0) if man else curve(0,0,4,0,27,1,47,.75,69,0)
            actorhead(c,t,-sg*117,114 if man else 109,110,head=sg*6,
                yaw=sg*(5+4.4*nod+.7*wave(1,.32*sg)),
                tilt=sg*(6+1.6*nod+1.37*wave(1,1.1*sg)),
                down=2+3.1*nod+.8*wave(2,sg*.7),
                lean=sg*(4+.34*wave(1,.84*sg)), smile=1, bell=.9*wave(2,.17),
                rise=1.6*sin(.1*t)+.96*wave(2,sg*1.7)+.3*wave(1,sg))
            scaled(c,.87 if man else .91)
        animal("D", t, 1,44,18, yaw=-3+2.6*wave(1,-.2),
            down=curve(0,0,46,-1.6,72,2.4,86,1.9,114,-.7,147,1,180,0),
            tilt=curve(0,7,22,6,56,-3.6,75,-4.6,107,2.6,125,1.3,161,7.4,180,7),
            ear=1.5*wave(3,-.24),other=1.2*wave(1),rise=.92*wave(3,.8),
            happy=.82+.06*wave(3),tail=0,curl=0,blink=blink(s,35,121))
        scaled("D",.89)
        shade("D",1800,1,1,0)
    mark("Elpa",180,breathe,(23,"Kaķis ieklausās"),(35,"Maple"),(65,"Mirkšķis"),(78,"Alekss"),(112,"Auss"),(151,"Lēns mirkšķis"))


builders = {
    "ielade": build_ielade,
    "elpa": build_elpa,
    "sacikstes": build_sacikstes,
    "simts": build_simts,
    "kamoli": build_kamoli,
    "pankukas": build_pankukas,
    "margrietinas": build_margrietinas,
    "cipari": build_cipari,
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
bpy.ops.outliner.orphans_purge(do_recursive=True)
bpy.ops.file.pack_all()
bpy.ops.file.report_missing_files()
bpy.ops.wm.save_as_mainfile(filepath=str(D / (scene_id + ".blend")), compress=True)
