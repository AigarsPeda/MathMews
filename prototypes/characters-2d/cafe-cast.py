"""Retarget the marked 2D stage to the same day meshes as the apartment.
Run after scene choreography and before rendering. No portrait files are imported.
"""

import itertools
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Quaternion, Vector

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts/3d'))

from cafe_models import Model, smooth

scene = bpy.context.scene
objects = bpy.data.objects
cloth = []


def control(actor, name):
    return objects.get(actor + ' · ' + name)


def channels(motion, prop):
    if motion and motion.action:
        for layer in motion.action.layers:
            for strip in layer.strips:
                for bag in strip.channelbags:
                    yield from (curve for curve in bag.fcurves if curve.data_path == prop)


def performance(actor, stage):
    # Read only animation channels. Discard all human artwork before creating the new cast.
    head = control(actor, 'galva')
    if 'smile' in head:
        data = head.animation_data
        prop = '["smile"]'
    else:
        shapes = next(
            ob.data.shape_keys
            for ob in stage.objects
            if ob.type == 'MESH' and ob.data.shape_keys and 'Smaids' in ob.data.shape_keys.key_blocks
        )
        data = shapes.animation_data
        prop = 'key_blocks["Smaids"].value'
    track = next(channels(data, prop), None)
    return [track.evaluate(frame) if track else 0 for frame in range(scene.frame_start, scene.frame_end + 1)]


def expression(piece, values):
    keys = piece.data.shape_keys
    if not keys:
        return
    for key in keys.key_blocks[1:]:
        if key.name not in ('Smile', 'BrowLift', 'CheekLift', 'PartLips'):
            continue
        for frame, strength in enumerate(values, scene.frame_start):
            if scene.name == 'Pilnā augumā un ikdienas ainas' and 125 <= frame <= 190:
                strength = max(strength, smooth((frame - 145) / 9) * smooth((190 - frame) / 22))
            smile = 0.06 + 0.76 * max(0, strength)
            if scene.name in ('ielade', 'elpa'):
                smile *= 0.82
            key.value = {
                'Smile': smile,
                'CheekLift': smile * 0.84,
                'BrowLift': 0.12 + 0.55 * abs(strength),
                'PartLips': 0.37 * smooth((strength - 0.38) / 0.62),
            }[key.name]
            if scene.name == 'Ikdienas ainas' and 258 <= frame <= 294:
                lift = smooth(1 - abs(frame - 274) / 16)
                key.value += lift * {'BrowLift': 0.73, 'PartLips': 0.64}.get(key.name, 0)
            if scene.name in ('vilciens', 'kakao', 'glezna'):
                peak = {'vilciens': 47, 'kakao': 51, 'glezna': 44}[scene.name]
                pulse = smooth(1 - abs(frame - peak) / 13)
                key.value += pulse * {'BrowLift': 0.74, 'PartLips': 0.88}.get(key.name, 0)
            key.keyframe_insert('value', frame=frame)


def fold(piece, lower, leg, small, side):
    # Retarget the continuous sleeve or trouser leg at the timeline elbow/knee pivot.
    n = len(piece.data.vertices)
    v = np.empty((n, 3), dtype=np.float32)
    piece.data.vertices.foreach_get('co', v.ravel())
    if not leg:
        u = np.clip(v[:, 2] / (74 if small else 92), 0, 1)
        v[:, 0] -= side * (5 if small else 6) * u
        v[:, 2] *= np.where(v[:, 2] < 0, 69 / 85 if small else 76 / 97, 65.52 / 73.92 if small else 78 / 92)
        v[:, 1] += 2 * np.clip(-v[:, 2] / 75, 0, 1)
        v[:, 2] += u * (15 if small else 19)
        if small:
            v[:, 0] += 4 * side * np.clip(-v[:, 2] / 69, 0, 1)
    z = v[:, 2:3]
    blend = np.clip(np.abs(z) / (35 if leg else 27 if small else 31), 0, 1)
    curves = list(channels(lower.animation_data, 'rotation_euler'))
    cloth.append((piece, lower.rotation_euler.copy(), curves, v, z < 0, blend**2 * (3 - 2 * blend)))
    piece.location = lower.location


def update_cloth(scene, graph=None):
    for piece, euler, curves, base, down, t in cloth:
        for fc in curves:
            euler[fc.array_index] = fc.evaluate(scene.frame_current)
        q = euler.to_quaternion()
        half = Quaternion().slerp(q, 0.5)
        turned = base @ np.asarray(q.to_matrix(), dtype=np.float32).T
        mid = base @ np.asarray(half.to_matrix(), dtype=np.float32).T
        result = mid * (1 - t) + np.where(down, turned, base) * t
        piece.data.vertices.foreach_set('co', result.ravel())
        piece.data.update()


def accent(actor, part, poses, channel='delta_rotation_euler'):
    """Add a small action to a controller, returning to its base before the next cut."""
    obj = control(actor, part)
    zero = (0, 0, 0)
    keys = [(poses[0][0] - 1, zero), *poses, (poses[-1][0] + 1, zero)]
    for (lo, p), (hi, q) in itertools.pairwise(keys):
        for frame in range(lo, hi + 1):
            value = Vector(p).lerp(Vector(q), smooth((frame - lo) / (hi - lo)))
            setattr(obj, channel, value)
            obj.keyframe_insert(channel, frame=frame)


def closeups():
    zero = (0, 0, 0)
    if scene.name == 'Tēli un kustība':
        # The curved matte cuts the tail off from the dog in both close-ups.
        for part in control('D', 'aste').children_recursive:
            part.hide_render = True
        # A question and an answer. One last nod while the reply stays visible.
        accent(
            'A',
            'galva',
            [(157, zero), (169, (-0.085, 0.105, 0)), (182, zero), (217, zero), (225, (0.11, 0, 0)), (236, zero)],
        )
        accent(
            'M',
            'galva',
            [
                (193, zero),
                (201, (0.185, -0.07, 0)),
                (208, (-0.05, 0, 0)),
                (216, zero),
                (229, (0.055, 0.084, 0)),
                (236, zero),
            ],
        )
        # Mija leans in to acknowledge Maple. A short ear flick follows.
        accent(
            'M',
            'galva',
            [
                (273, zero),
                (284, (0.12, -0.07, 0.06)),
                (296, zero),
                (308, (-0.085, 0.085, 0)),
                (321, (0.095, 0.02, 0)),
                (331, zero),
            ],
        )
        accent(
            'D',
            'galva',
            [
                (279, zero),
                (290, (-0.12, 0.14, 0)),
                (302, (0.035, -0.052, 0)),
                (315, zero),
                (323, (-0.085, 0.09, 0)),
                (331, zero),
            ],
        )
        accent('D', 'auss1', [(309, zero), (317, (0, -0.23, 0)), (324, (0, 0.065, 0)), (331, zero)])
        # Offer the cheek to the cat instead of meeting its nose with the rim.
        accent('A', 'galva', [(361, zero), (381, (-0.08, 0.04, -0.20)), (390, (-0.05, 0.02, -0.15)), (407, zero)])
        accent('A', 'galva', [(360, zero), (381, (1, 0, 6)), (389, (1, 0, 5)), (408, zero)], 'delta_location')
        # The dog echoes Alex with a delay rather than turning in lockstep.
        for actor, lag in [('A', 0), ('D', 7)]:
            accent(
                actor,
                'galva',
                [
                    (465 + lag, zero),
                    (478 + lag, (0.045, 0.24, 0)),
                    (492 + lag, (-0.025, -0.18, 0)),
                    (505 + lag, (0.05, 0.08, 0)),
                    (519 + lag, zero),
                ],
            )
        # Let both ear tips peek up before the end hold.
        accent('K', 'pozīcija', [(616, zero), (625, (0, 0, 15)), (631, (0, 0, 11))], 'delta_location')
    elif scene.name == 'Ikdienas ainas':
        # Reserve space around both faces at the closest point of the selfie.
        accent(
            'K',
            'pozīcija',
            [(165, zero), (192, (-5, 0, -12)), (211, (-6, 0, -13)), (235, (-4, 0, -9))],
            'delta_location',
        )
        accent(
            'M', 'pozīcija', [(168, zero), (195, (5, 0, 0)), (216, (3, 0, 0)), (235, (2, 0, 0))], 'delta_location'
        )
        accent('A', 'galva', [(259, zero), (273, (-0.085, -0.06, 0)), (283, zero)])

    elif scene.name == 'Pilnā augumā un ikdienas ainas':
        for actor, lag in [('A', 0), ('M', 3)]:
            accent(
                actor,
                'galva',
                [(142 + lag, zero), (149 + lag, (-0.14, 0, 0)), (160 + lag, (0.11, 0, 0)), (173 + lag, zero)],
            )
        accent(
            'M',
            'Sleeve1',
            [
                (234, zero),
                (244, (0, 0.15, 0)),
                (253, (0, -0.17, 0)),
                (263, (0, 0.15, 0)),
                (272, (0, -0.16, 0)),
                (282, zero),
            ],
        )
        accent('A', 'galva', [(515, zero), (524, (0.17, 0.07, 0)), (532, (-0.055, 0, 0)), (541, zero)])
    elif scene.name == 'Vēl piecas minūtes':
        accent('M', 'galva', [(90, zero), (100, (0.19, 0.04, 0)), (109, (-0.06, 0, 0)), (118, zero)])
        accent('A', 'galva', [(186, zero), (200, (-0.15, 0.095, 0.07)), (211, (0.075, -0.025, 0.04)), (221, zero)])
    elif scene.name == 'Klusie joki':
        accent('M', 'galva', [(83, zero), (94, (0, 0, -0.23)), (101, (0, 0.035, -0.21)), (109, zero)])
        accent('D', 'galva', [(209, zero), (217, (-0.19, 0.08, 0)), (225, (0.04, -0.04, 0)), (234, zero)])
    elif scene.name == 'glezna':
        accent('M', 'galva', [(32, zero), (39, (-0.1, 0, 0)), (46, (0.2, -0.12, 0)), (54, zero)])
    elif scene.name == 'vilciens':
        accent('A', 'galva', [(36, zero), (47, (0.15, -0.08, 0)), (56, (-0.055, 0, 0)), (63, zero)])
    elif scene.name == 'kakao':
        accent('A', 'galva', [(43, zero), (51, (-0.175, 0.07, 0)), (63, zero)])


def solve_contacts(actor, side, beats):
    """Two-bone reach in stage coordinates with the original wrist roll."""
    arm, elbow, hand = [control(actor, name + str(side)) for name in ('Sleeve', 'Forearm', 'Palma')]
    poses = []
    for f in range(beats[0][0], beats[-1][0] + 1):
        scene.frame_set(f)
        a, b, c = [ob.matrix_world.translation.copy() for ob in (arm, elbow, hand)]
        old = [ob.matrix_world.to_quaternion() for ob in (arm, elbow, hand)]
        (lo, x), (hi, y) = next((u, v) for u, v in itertools.pairwise(beats) if u[0] <= f <= v[0])
        px, py, pz, spin = Vector(x).lerp(Vector(y), smooth((f - lo) / (hi - lo)))
        aim = c + Vector((px, py, pz))
        first, second = (b - a).length, (c - b).length
        axis = (aim - a).normalized()
        d = min(first + second - 0.04, (aim - a).length)
        along = (first**2 - second**2 + d * d) / (2 * d)
        pole = b - a - axis * (b - a).dot(axis)
        target = a + along * axis + pole.normalized() * max(0, first * first - along**2) ** 0.5
        upper = (b - a).rotation_difference(target - a) @ old[0]
        lower = (c - b).rotation_difference(a + axis * d - target) @ old[1]
        palm = Quaternion((0, 1, 0), spin) @ old[2]
        rotations = [
            arm.parent.matrix_world.to_quaternion().inverted() @ upper,
            upper.inverted() @ lower,
            lower.inverted() @ palm,
        ]
        poses.append(
            (f, [q.to_euler(o.rotation_mode, o.rotation_euler) for q, o in zip(rotations, (arm, elbow, hand))])
        )
    for f, values in poses:
        for obj, value in zip((arm, elbow, hand), values):
            obj.rotation_euler = value
            obj.keyframe_insert('rotation_euler', frame=f)


def retarget():
    start = scene.frame_current
    rest = (0, 0, 0, 0)
    for actor, side in [('A', 1), ('M', -1)]:
        hit = (3.45 * side, 0, 0, 0.224 * side)
        solve_contacts(actor, side, [(137, rest), (144, hit), (146, hit), (154, rest)])
    solve_contacts(
        'A',
        -1,
        [
            (463, rest),
            (480, (1, 0, 9, 0)),
            (486, (1, 0, 11, 0)),
            (493, (1, 0, 8, 0)),
            (502, (0, 0, 9, 0)),
            (515, rest),
        ],
    )
    solve_contacts(
        'M',
        1,
        [
            (556, rest),
            (570, (-6, 0, -16, -0.32)),
            (579, (-9, 0, -18, -0.42)),
            (587, (-8, 0, -18, -0.35)),
            (597, rest),
            (606, (-8, -2, 2, 0)),
            (616, (-15, -1, 7, 0)),
            (625, (-16, 0, 7, 0)),
            (640, (-14, 0, 7, 0)),
            (654, rest),
        ],
    )
    scene.frame_set(start)


def fabric(model):
    """Keep the textile grain legible at the resolution of each stage.

    A little diffuse fill tinted by the cloth preserves colour under the
    strong backlight, especially on the shadow side of a rolled sleeve.
    """
    if scene.name in ('Pilnā augumā un ikdienas ainas', 'treneris', 'aukla'):
        scale, contrast, fill = 0.46, 0.235, 0.18 if model.small else 0.275
    elif scene.name in (
        'Tēli un kustība',
        'Klusie joki',
        'Ikdienas ainas',
        'dvini',
        'torte',
        'margrietinas',
        'cipari',
    ):
        scale, contrast, fill = 0.72, 0.225, 0.045 if model.small else 0.065
    else:
        return
    tree = model.cloth.node_tree
    bsdf = tree.nodes.get('Principled BSDF')
    color = bsdf.inputs['Base Color'].links[0].from_socket
    color.node.inputs[0].default_value = contrast
    noise = next(n for n in tree.nodes if n.type == 'TEX_NOISE')
    noise.inputs['Scale'].default_value = scale
    tree.links.new(color, bsdf.inputs['Emission Color'])
    bsdf.inputs['Emission Strength'].default_value = fill


def cast(actor, values):
    small = actor == 'M'
    model = Model(small)
    model.face(False)
    model.eyes()
    model.body()
    fabric(model)
    root = control(actor, 'pozīcija')
    head = control(actor, 'galva')
    torso = control(actor, 'stāja')
    has_limbs = control(actor, 'Sleeve1') is not None
    flying = objects.get('Cepure · vadība') if not small else None
    hip = Vector((0, 0, -107 if small else -151))
    eye = Vector((0, 0, 18))
    rig = {obj: key for key, obj in model.rig.items()}
    discarded = []
    for part in list(model.collection.objects):
        if part.type != 'MESH':
            continue
        key = rig[part.parent]
        if key.startswith('Night ') and key != 'Night Eyes':
            discarded.append(part)
            continue
        name = part.name.split('.')[0]
        if name in ('Peach', 'Ear', 'Neck', 'Concha'):
            # Retain the warm complexion under cool stage lights.
            for sample in part.data.color_attributes['Tint'].data:
                r, g, b, a = sample.color
                sample.color = (min(1, r * 1.04), g * 0.86, b * 0.80, a)
        if key in ('Head', 'Night Eyes'):
            hat = name in ('Charcoal cap', 'Peak', 'Visor edge')
            part.parent = flying if flying and hat else head
            part.location = eye
            if name == 'Gold hoop':
                side = 1 if part.data.vertices[0].co.x > 0 else -1
                hoop = control(actor, 'auskars' + str(side))
                hoop.location = eye + Vector((side * 31, -16.4, -14.6))
                part.parent = hoop
                part.location = eye - hoop.location
            if (
                scene.name == 'dvini'
                and not small
                and (hat or name in ('Tea lenses', 'Champagne rims', 'Temple', 'Rivet', 'Bridge'))
            ):
                copy = part.copy()
                model.collection.objects.link(copy)
                copy.parent = control('D', 'galva')
                copy.scale = (1.03, 1.05, 1.03)
                copy.location = Vector((0, -1 if hat else -4, 14 if hat else 12))
            expression(part, values)
        elif key in ('Chest', model.top):
            part.parent = torso
            part.location = hip
        elif key == 'Waist':
            part.parent = root
            part.location = (0, 0, -200 if small else -243)
        elif not has_limbs:
            if key.startswith('Sleeve'):
                part.parent = torso
                part.location = hip + Vector(model.rig['Forearm' + key[6:]]['pivot']) - Vector((0, 0, model.hip))
            else:
                discarded.append(part)
        else:
            side = 1 if key.endswith('1') and not key.endswith('-1') or key == 'Cup' else -1
            suffix = str(side)
            if key in ('Palm-1', 'Cup'):
                part.parent = control(actor, 'Palma' + suffix)
            else:
                part.parent = control(actor, key)
            if key.startswith(('Sleeve', 'Thigh')):
                leg = key.startswith('Thigh')
                fold(part, control(actor, ('Shin' if leg else 'Forearm') + suffix), leg, small, side)
            elif key.startswith('Forearm'):
                part.location = control(actor, 'Palma' + suffix).location
    bpy.data.batch_remove(ids=discarded + list(model.rig.values()))
    if small and (foam := objects.get('Ūsas · M')):
        lip = eye + Vector((0, -34.5, -19.8))
        for f in range(359, 409):
            scene.frame_set(f)
            foam.location = foam.parent.matrix_world.inverted() @ head.matrix_world @ lip
            foam.keyframe_insert('location', frame=f)


if scene.get('cafe_cast'):
    raise ValueError('Start from an unmodified timeline')
# The wind machine scene has a separate reveal prop under the flying cap.
# Alex already has a complete haircut in the new model.
if reveal := objects.get('Zem cepures'):
    bpy.data.batch_remove(ids=list(reveal.children_recursive) + [reveal])
tracks = {}
for actor, label in [('A', 'Alekss'), ('M', 'Mija')]:
    stage = bpy.data.collections[label]
    tracks[actor] = performance(actor, stage)
    bpy.data.batch_remove(ids=[o for o in stage.objects if o.type == 'MESH'])
if scene.name == 'Pilnā augumā un ikdienas ainas':
    retarget()
closeups()
for actor, values in tracks.items():
    cast(actor, values)
if wall := objects.get('Fons · siena'):
    wall.hide_render = True
scene.render.film_transparent = True
scene.render.image_settings.color_mode = 'RGBA'
scene.eevee.shadow_ray_count = 4
scene.eevee.shadow_step_count = 4
scene['cafe_cast'] = True
bpy.app.handlers.frame_change_pre.append(update_cloth)
scene.frame_set(scene.frame_current)
