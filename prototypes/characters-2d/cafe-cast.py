"""Retarget the marked 2D stage to the same day meshes as the apartment.
Run after scene choreography and before rendering. No portrait files are imported.
"""

import itertools
import math
import os
import re
import sys
from math import radians
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'scripts/3d'))

sys.path.insert(1, str(Path(__file__).resolve().parent))

import hands
from cafe_models import Model, smooth
from household_motion import HEAD

scene = bpy.context.scene
HAND = 1.16  # reads better at the small size of the clips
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
    keys = piece.type == 'MESH' and piece.data.shape_keys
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
    top = Pose(lower.parent), tuple(-lower.location), leg
    cloth.append((piece, Pose(lower), v, 44 if leg else 33 if small else 37, top))
    piece.location = lower.location


def bent(base, q, span):
    """Bend a straight tube of cloth along one arc through the joint.

    The middle follows a circle tangent to both bones, every ring stays round
    and upright to it, and the inside of the elbow is never pushed through itself.
    """
    turn = np.asarray(q.to_matrix(), dtype=np.float32)
    down = np.array([0, 0, -1], dtype=np.float32)
    aim = turn @ down
    angle = float(np.arccos(np.clip(aim @ down, -1, 1)))
    if angle < 0.02:
        return np.where(base[:, 2:3] < 0, base @ turn.T, base)
    inward = aim - down * (aim @ down)
    inward /= np.linalg.norm(inward)
    axis = np.cross(down, inward)
    share = np.clip((span - base[:, 2]) / (2 * span), 0, 1)
    # Any roll of the lower bone is spread evenly along the bend.
    swing = Quaternion(axis.tolist(), angle)
    twist = swing.inverted() @ q
    roll = 2 * np.arctan2(twist.z, twist.w)
    roll = (roll + np.pi) % (2 * np.pi) - np.pi
    c, s = np.cos(roll * share), np.sin(roll * share)
    x, y = base[:, 0] * c - base[:, 1] * s, base[:, 0] * s + base[:, 1] * c
    along, across = x * inward[0] + y * inward[1], x * axis[0] + y * axis[1]
    radius = span / np.tan(angle / 2)
    middle = np.sin(np.pi * share) ** 2
    room = 0.78 * radius
    tight = np.where(along > 0, room * np.tanh(along / room), along * (1 + 0.1 * np.sin(angle / 2)))
    along = along + (tight - along) * middle
    phi = angle * share
    over = np.maximum(base[:, 2] - span, 0)[:, None]
    under = np.maximum(-base[:, 2] - span, 0)[:, None]
    cos_, sin_ = np.cos(phi)[:, None], np.sin(phi)[:, None]
    centre = -down * span + radius * (sin_ * down + (1 - cos_) * inward)
    return centre - over * down + under * aim + along[:, None] * (cos_ * inward - sin_ * down) + across[:, None] * axis


class Pose:
    """The keyed transform of a stage control, read before the frame is evaluated."""

    def __init__(self, obj):
        self.euler, self.place = obj.rotation_euler.copy(), obj.location.copy()
        self.turns = list(channels(obj.animation_data, 'rotation_euler'))
        self.moves = list(channels(obj.animation_data, 'location'))

    def read(self, frame):
        for curve in self.turns:
            self.euler[curve.array_index] = curve.evaluate(frame)
        for curve in self.moves:
            self.place[curve.array_index] = curve.evaluate(frame)
        return self.euler.to_quaternion(), np.array(self.place, dtype=np.float32)


def swing(points, q, share):
    """Rotate every point about the origin by its own share of one rotation."""
    axis, angle = q.to_axis_angle()
    if angle > np.pi:
        axis, angle = -axis, 2 * np.pi - angle
    axis = np.array(axis, dtype=np.float32)
    c, s = np.cos(angle * share)[:, None], np.sin(angle * share)[:, None]
    return points * c + np.cross(axis, points) * s + axis * (points @ axis)[:, None] * (1 - c)


def ramp(v):
    v = np.clip(v, 0, 1)
    return v * v * (3 - 2 * v)


class Hips:
    """Trousers and hem as one body: the seat follows both thighs and the trunk,
    and the hem of the coat or sweater rests on the raised leg."""

    def __init__(self, actor, small):
        self.torso = Pose(control(actor, 'stāja'))
        self.legs = [(side, Pose(control(actor, 'Thigh' + str(side)))) for side in (-1, 1)]
        self.drop = np.array((0, 0, -107 if small else -151), dtype=np.float32)
        self.hip = np.array((0, 0, -200 if small else -243), dtype=np.float32)
        self.small, self.reach = small, 29.5 if small else 32
        self.seat, self.hems = None, []

    def add(self, part, seat):
        v = np.empty((len(part.data.vertices), 3), dtype=np.float32)
        part.data.vertices.foreach_get('co', v.ravel())
        if seat:
            self.seat = part, v
        elif (low := v[:, 2] < 22).any():
            # The knit stays under the coat, flaps and buttons on top of it.
            layer = {'Merino': -6, 'Open coat': 0}.get(part.name.split('.')[0], 0 if self.small else 0.8)
            self.hems.append((part, v, low, self.reach + layer))

    def bend(self, p, height, amount, span, top):
        """Let the pelvis roll with the thighs. The two sides meet at the centre seam."""
        moved = np.zeros_like(p)
        for side, q, joint in self.now:
            part = ramp((side * p[:, 0] + 15) / 30)[:, None]
            moved += part * (swing(p - joint, q, amount * ramp((top - height) / span)) + joint)
        return moved

    def update(self, frame):
        spin, place = self.torso.read(frame)
        spin = np.asarray(spin.to_matrix(), dtype=np.float32)
        self.now = [(side, *leg.read(frame)) for side, leg in self.legs]
        part, v = self.seat
        # The waistband belongs to the trunk, the bottom to the pelvis.
        trunk = (v + self.drop) @ spin.T + place
        rest = v + self.hip
        share = ramp((v[:, 2] + 26) / 44)[:, None]
        p = self.bend(rest + (trunk - rest) * share, v[:, 2], 0.92, 46, 10)
        part.data.vertices.foreach_set('co', (p - self.hip).astype(np.float32).ravel())
        part.data.update()
        for part, v, low, reach in self.hems:
            z = v[low, 2]
            p = (v[low] + self.drop) @ spin.T + place
            before = p
            p = self.bend(p, z, 0.4, 56, 20)
            for _, q, joint in self.now:
                bone = np.array(q @ Vector((0, 0, -1)), dtype=np.float32)
                along = (p - joint) @ bone
                out = p - joint - along[:, None] * bone
                far = np.linalg.norm(out, axis=1)
                lack = reach - far
                push = 3 * np.logaddexp(0, lack / 3) * ramp((along + 16) / 26)
                p = p + out / np.maximum(far, 6)[:, None] * push[:, None]
            p = before + (p - before) * ramp((22 - z) / 26)[:, None]
            new = v.copy()
            new[low] = (p - place) @ spin - self.drop
            part.data.vertices.foreach_set('co', new.astype(np.float32).ravel())
            part.data.update()


hips, paws = [], []


def update_cloth(scene, graph=None):
    for piece, lower, base, span, top in cloth:
        q = lower.read(scene.frame_current)[0]
        v = bent(base, q, span)
        # The top of a limb turns only part of the way with it, so a thigh stays
        # inside the seat and a raised arm does not push the shoulder out.
        pose, joint, leg = top
        turn = pose.read(scene.frame_current)[0].inverted()
        joint = np.array(joint, dtype=np.float32)
        near = base[:, 2] - joint[2]
        if leg:
            share = 0.5 * ramp((near + 40) / 55)
        else:
            share = 0.55 * ramp((turn.angle - 0.6) / 0.8) * ramp((near + 26) / 40)
        v = swing(v - joint, turn, share) + joint
        piece.data.vertices.foreach_set('co', v.astype(np.float32).ravel())
        piece.data.update()
    for pair in hips + paws:
        pair.update(scene.frame_current)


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


TILT = 0.34  # how far the cat tips its head into her palm


APART = 23


def stroke_cat():
    """The cat offers its head and Mija strokes it, palm down.

    The head tips towards her until its crown lies square to her forearm, so the
    hand rests on it with a straight wrist. The palm is keyed in the frame of the
    head and stays in contact while the head pushes into it.
    """
    # Where the middle of the palm is on the head: across it, along it, above it.
    palm_at = [
        (543, (70, -10, -52)),
        (549, (52, 0, 4)),
        (555, (28, 4, 14)),
        (562, (19, 4, 0)),
        (569, (9, -4, 0)),
        (577, (21, 5, 0)),
        (585, (9, -4, 0)),
        (593, (21, 5, 0)),
        (600, (24, 5, 3)),
        (607, (22, 4, 3)),
        (614, (17, 2, 0)),
        (621, (9, -4, 0)),
        (629, (21, 5, 0)),
        (637, (10, -3, 0)),
        (644, (22, 4, 3)),
        (651, (46, 0, 4)),
        (660, (70, -10, -52)),
    ]
    # How far the hand lies on the head, and how far the head leans into it.
    rest = [(543, 0), (550, 0.15), (560, 1), (596, 1), (603, 0.9), (612, 1), (641, 1), (650, 0.2), (660, 0)]
    lean = [(543, 0), (548, 0), (562, 1), (593, 1), (603, 0.75), (614, 1), (641, 1), (655, 0), (660, 0)]
    arm, elbow, hand = [control('M', name + '1') for name in ('Sleeve', 'Forearm', 'Palma')]
    first, second = elbow.location.copy(), hand.location.copy()
    head = control('K', 'galva')

    def track(keys, f):
        (lo, x), (hi, y) = next((u, v) for u, v in itertools.pairwise(keys) if u[0] <= f <= v[0])
        u = smooth((f - lo) / (hi - lo))
        return Vector(x).lerp(Vector(y), u) if isinstance(x, tuple) else x + (y - x) * u

    for f in range(543, 661):
        k = track(lean, f)
        push = 0.03 * k * math.sin((f - 562) / 16 * math.tau)
        head.delta_rotation_euler = (0, TILT * k + push, 0)
        head.keyframe_insert('delta_rotation_euler', frame=f)

    # An arm's length away from the cat, so the elbow stays open and low.
    root = control('M', 'pozīcija')
    for f, x in [(542, 0), (543, APART), (660, APART), (661, 0)]:
        root.delta_location.x = x
        root.keyframe_insert('delta_location', frame=f)

    poses = []
    for f in range(543, 661):
        scene.frame_set(f)
        turn = head.matrix_world.to_quaternion()
        across, along_head, above = track(palm_at, f)
        contact = track(rest, f)
        slope = 0.017 * across * contact
        fingers = Vector((-0.95, -0.3, 0.95 * slope - 0.1)).normalized()
        spot = Vector((across, along_head, 49 + above - 0.0085 * across * across * contact)) - fingers * 9
        aim = head.matrix_world @ spot
        fingers = Vector((-0.72, -0.5, 0.35)).lerp(turn @ fingers, contact).normalized()
        up = Vector((0, 0, 1)).lerp(turn @ Vector((slope, 0, 1)), contact)
        up = (up - fingers * up.dot(fingers)).normalized()
        thumb = up.cross(-fingers)
        turns, _ = hands.two_bones(
            arm.parent.matrix_world.to_quaternion(),
            arm.matrix_world.translation.copy(),
            first,
            second,
            aim,
            1,
            thumb,
            -up,
            Vector((0.2, -0.6, -0.9)),
        )
        poses.append((f, turns))
    for f, turns in poses:
        for obj, q in zip((arm, elbow, hand), turns):
            obj.rotation_euler = q.to_euler(obj.rotation_mode, obj.rotation_euler)
            obj.keyframe_insert('rotation_euler', frame=f)
    # The ear on her side lies down under the hand instead of poking through it.
    ear = hands.ear_control(1)
    for f in range(543, 661):
        ear.scale = (track(rest, f),) * 3
        ear.keyframe_insert('scale', frame=f)
    keys = objects['K · vienlaidus ķermenis'].data.shape_keys
    for name in ('Auss 1', 'Pieres glāsts'):
        for curve in channels(keys.animation_data, f'key_blocks["{name}"].value'):
            for point in curve.keyframe_points:
                if 543 <= point.co.x <= 660:
                    point.co.y *= 1 - track(rest, point.co.x)


def retarget():
    start = scene.frame_current
    rest = (0, 0, 0, 0)
    for actor, side in [('A', 1), ('M', -1)]:
        hit = (-0.4 * side, 0, 0, 0.11 * side)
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
    stroke_cat()
    scene.frame_set(start)


def fabric(model):
    """A little diffuse fill tinted by the cloth preserves colour under the
    strong backlight, especially on the shadow side of a sleeve."""
    if scene.name in ('Pilnā augumā un ikdienas ainas', 'treneris', 'aukla', 'teniss', 'deja', 'zonglieris', 'pukis', 'lietus'):
        fill = 0.12 if model.small else 0.24
    else:
        fill = 0.03 if model.small else 0.065
    for cloth in {model.cloth, model.knit, model.weave}:
        tree = cloth.node_tree
        bsdf = tree.nodes.get('Principled BSDF')
        tree.links.new(bsdf.inputs['Base Color'].links[0].from_socket, bsdf.inputs['Emission Color'])
        bsdf.inputs['Emission Strength'].default_value = fill


def film():
    """The light and the renderer of the approved studio portraits."""
    scene.render.engine = 'CYCLES'
    cycles = scene.cycles
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'
    prefs.metalrt = 'ON'  # builds millions of hairs on the GPU
    prefs.get_devices()
    cycles.device = 'GPU'
    cycles.samples = 24
    cycles.max_bounces, cycles.transparent_max_bounces = 4, 12
    cycles.use_denoising = True
    scene.render.use_persistent_data = True
    bpy.data.batch_remove(ids=[o for o in scene.objects if o.type == 'LIGHT'])
    for place, power, spread, color in [
        # A warm key, a bounce from the other side and two rims from behind.
        ((-6, -5.5, 5.5), 4.0, 25, (1, 0.92, 0.82)),
        ((6, -5, 1), 0.8, 60, (1, 0.86, 0.78)),
        ((6, 4, 5), 1.6, 34, (1, 0.86, 0.7)),
        ((-7, 5, 4), 2.2, 24, (0.88, 0.92, 1)),
    ]:
        lamp = bpy.data.lights.new('Film', 'SUN')
        lamp.energy, lamp.color, lamp.angle = power, color, radians(spread)
        ob = bpy.data.objects.new('Film', lamp)
        ob.rotation_euler = Vector(place).to_track_quat('Z', 'Y').to_euler()
        scene.collection.objects.link(ob)
    sky = scene.world.node_tree.nodes.get('Background')
    for link in list(sky.inputs[0].links):
        scene.world.node_tree.links.remove(link)
    sky.inputs[0].default_value = (0.86, 0.76, 0.72, 1)
    sky.inputs[1].default_value = 0.42
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.look = 'None'
    scene.view_settings.exposure = 0


def smoothed(points, edges, weight, strength):
    """Fair a surface: keep the low waves, drop the dents. Weight 0 stays put."""
    count = np.zeros(len(points))
    np.add.at(count, edges.ravel(), 1)
    a, b = edges.T

    def bend(x):
        y = np.empty_like(x)
        for k in range(3):
            y[:, k] = np.bincount(a, x[b, k], len(x)) + np.bincount(b, x[a, k], len(x))
        return x - y / count[:, None]

    def flip(x):  # the transpose of bend
        y = np.empty_like(x)
        x_ = x / count[:, None]
        for k in range(3):
            y[:, k] = np.bincount(a, x_[b, k], len(x)) + np.bincount(b, x_[a, k], len(x))
        return x - y
    pull = (strength * weight)[:, None]
    system = lambda x: x + flip(pull * bend(x))
    x = points.copy()
    r = points - system(x)
    p, old = r.copy(), (r * r).sum()
    for _ in range(400):
        q = system(p)
        step = old / (p * q).sum()
        x += step * p
        r -= step * q
        new = (r * r).sum()
        if new < 1e-9 * len(points):
            break
        p, old = r + new / old * p, new
    return x


def glowing(mat, colour, pale, glow):
    """A little own light, mostly on the pale parts, keeps white fur from going grey."""
    tree = mat.node_tree
    bsdf = tree.nodes.get('Principled BSDF')
    power = tree.nodes.new('ShaderNodeMath')
    power.operation = 'MULTIPLY_ADD'
    power.inputs[1].default_value, power.inputs[2].default_value = 0.75 * glow, 0.4 * glow
    tree.links.new(pale, power.inputs[0])
    tree.links.new(power.outputs[0], bsdf.inputs['Emission Strength'])
    tree.links.new(colour, bsdf.inputs['Emission Color'])


def fur(name, tint=None, color=None, glow=0.0, vary=0.12):
    """Matte hair in the colour below it: a picture, one dye or the vertex colour."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes, wires = mat.node_tree.nodes, mat.node_tree.links
    bsdf = nodes.get('Principled BSDF')
    bsdf.inputs['Roughness'].default_value = 0.75
    bsdf.inputs['Specular IOR Level'].default_value = 0.12
    if tint:
        paint = nodes.new('ShaderNodeTexImage')
        paint.image = tint
        source = paint.outputs['Color']
    elif color is None:
        paint = nodes.new('ShaderNodeVertexColor')
        paint.layer_name = 'Tint'
        source = paint.outputs['Color']
    else:
        plain = nodes.new('ShaderNodeRGB')
        plain.outputs[0].default_value = color
        source = plain.outputs[0]
    # Every hair is a little lighter or darker, and darker at its root.
    info, shift, tone = nodes.new('ShaderNodeHairInfo'), nodes.new('ShaderNodeMath'), nodes.new('ShaderNodeHueSaturation')
    shift.operation = 'MULTIPLY_ADD'
    shift.inputs[1].default_value, shift.inputs[2].default_value = vary, 1.03 - vary / 2
    wires.new(info.outputs['Random'], shift.inputs[0])
    root = nodes.new('ShaderNodeMath')
    root.operation = 'MULTIPLY_ADD'
    root.inputs[1].default_value = 0.08
    wires.new(info.outputs['Intercept'], root.inputs[0])
    wires.new(shift.outputs[0], root.inputs[2])
    wires.new(root.outputs[0], tone.inputs['Value'])
    tone.inputs['Saturation'].default_value = 1.08 if tint else 0.94
    if tint:
        # The orange is dyed a little deeper. Only the pale parts glow.
        split, pale, deep = nodes.new('ShaderNodeSeparateColor'), nodes.new('ShaderNodeMapRange'), nodes.new('ShaderNodeMixRGB')
        wires.new(source, split.inputs[0])
        wires.new(split.outputs['Blue'], pale.inputs['Value'])
        pale.inputs['From Min'].default_value, pale.inputs['From Max'].default_value = 0.12, 0.55
        deep.inputs[1].default_value, deep.inputs[2].default_value = (0.96, 0.9, 0.82, 1), (0.95, 0.94, 0.92, 1)
        wires.new(pale.outputs[0], deep.inputs[0])
        dyed = nodes.new('ShaderNodeMixRGB')
        dyed.blend_type = 'MULTIPLY'
        dyed.inputs[0].default_value = 1
        wires.new(source, dyed.inputs[1])
        wires.new(deep.outputs[0], dyed.inputs[2])
        source = dyed.outputs[0]
        glowing(mat, source, pale.outputs[0], glow)
    wires.new(source, tone.inputs['Color'])
    wires.new(tone.outputs[0], bsdf.inputs['Base Color'])
    # A little own light keeps the gaps between the hairs clean instead of grey.
    wires.new(tone.outputs[0], bsdf.inputs['Emission Color'])
    bsdf.inputs['Emission Strength'].default_value = glow
    return mat


def world(shape):
    data = shape.to_mesh()
    spots = np.empty(len(data.vertices) * 3)
    data.vertices.foreach_get('co', spots)
    shape.to_mesh_clear()
    place = np.array(shape.matrix_world)
    return spots.reshape(-1, 3) @ place[:3, :3].T + place[:3, 3]


def bare(live, parts, view, soft=1.2):
    """Zero within reach of the eyes, the nose, the mouth and the brows."""
    free = np.ones(len(live))
    for part, reach in parts:
        for ob in scene.objects:
            if ob.name.startswith(part) and ob.type in ('MESH', 'CURVE') and 'glint' not in ob.name:
                spots = world(ob.evaluated_get(view))
                if not len(spots):
                    continue
                reachable = max(26, np.linalg.norm(spots - spots.mean(0), axis=1).max() + reach + soft)
                near = np.flatnonzero(np.linalg.norm(live - spots.mean(0), axis=1) < reachable)
                gap = np.sqrt(((live[near, None] - spots[None, ::4]) ** 2).sum(2)).min(1) if len(near) else 0
                free[near] = np.minimum(free[near], np.clip((gap - reach) / soft, 0, 1))
    return free


def grow(body, mat, count, children, values):
    """Short hair on the final, animated surface. Returns its settings."""
    names = []
    for label, field in values.items():
        names.append(label)
        group, level = body.vertex_groups.new(name=label), np.round(field, 2)
        for value in np.unique(level):
            if value > 0:
                group.add(np.flatnonzero(level == value).tolist(), float(value), 'REPLACE')
    coat = body.modifiers.new('Fur', 'PARTICLE_SYSTEM').particle_system
    body.data.materials.append(mat)
    rule = coat.settings
    rule.type = 'HAIR'
    rule.count, rule.hair_step = count, 3
    rule.emit_from, rule.use_even_distribution = 'FACE', True
    coat.vertex_group_density = 'Fur'
    if 'Fur length' in names:
        coat.vertex_group_length = 'Fur length'
    rule.child_type, rule.rendered_child_count = 'INTERPOLATED', children
    rule.child_length, rule.child_length_threshold = 1, 0
    rule.material = len(body.data.materials)
    return rule


def grain(mat, size, low, soft, power, relief):
    """Break up a smooth colour with flecks that are still seen in a small clip."""
    tree = mat.node_tree
    bsdf = tree.nodes.get('Principled BSDF')
    if not (bsdf and bsdf.inputs['Base Color'].links):
        return
    place = tree.nodes.new('ShaderNodeTexCoord').outputs['UV' if soft else 'Object']
    pixel = scene.camera.data.ortho_scale / max(scene.render.resolution_x, 640)
    colour = bsdf.inputs['Base Color'].links[0].from_socket
    for width, share in ((1.6, 1.0), (5.0, 0.7)):
        noise, level, layer = (tree.nodes.new('ShaderNode' + kind) for kind in ('TexNoise', 'MapRange', 'MixRGB'))
        noise.inputs['Scale'].default_value = size / (width * pixel)
        noise.inputs['Detail'].default_value = 2
        tree.links.new(place, noise.inputs['Vector'])
        level.inputs['From Min'].default_value, level.inputs['From Max'].default_value = 0.4, 0.64
        level.inputs['To Max'].default_value = power * share
        tree.links.new(noise.outputs[0], level.inputs['Value'])
        layer.blend_type = 'MULTIPLY'
        layer.inputs[2].default_value = low
        tree.links.new(level.outputs[0], layer.inputs[0])
        tree.links.new(colour, layer.inputs[1])
        colour = layer.outputs[0]
        if width < 2 and relief:
            bump = tree.nodes.new('ShaderNodeBump')
            bump.inputs['Strength'].default_value, bump.inputs['Distance'].default_value = relief, pixel
            tree.links.new(noise.outputs[0], bump.inputs['Height'])
            if bsdf.inputs['Normal'].links:
                tree.links.new(bsdf.inputs['Normal'].links[0].from_socket, bump.inputs['Normal'])
            tree.links.new(bump.outputs[0], bsdf.inputs['Normal'])
    tree.links.new(colour, bsdf.inputs['Base Color'])


def calm(face, small):
    """The clip light adds red. Ease the blush on the nose more than on the cheeks."""
    n = len(face.data.vertices)
    spots, tint = np.empty(n * 3), np.empty(n * 4)
    face.data.vertices.foreach_get('co', spots)
    spots = spots.reshape(-1, 3)
    layer = face.data.attributes['Tint'].data
    layer.foreach_get('color', tint)
    tint = tint.reshape(-1, 4)
    base = np.median(tint[(spots[:, 2] > 6) & (spots[:, 1] < -20), :3], 0)
    above = np.clip((spots[:, 2] - (-28.5 if small else -36.5) - 5) / 4, 0, 1)  # not the lips
    nose = np.exp(-(spots[:, 0] / (9 if small else 7)) ** 2)
    share = above * ((0.66 if small else 0.34) * nose + (0.38 if small else 0.36) * (1 - nose))
    share *= tint[:, 1] / np.maximum(tint[:, 0], 1e-4) < 0.97 * base[1] / base[0]
    light = tint[:, :3].mean(1, keepdims=True) / base.mean()
    tint[:, :3] += share[:, None] * (base * light - tint[:, :3])
    layer.foreach_set('color', tint.ravel())


def people():
    """Nap on the felt and the yarn, and living skin, so nobody looks like plastic."""
    seen = set()
    # Paper, wood and vegetables of the set get a faint grain as well.
    for piece in scene.objects:
        if piece.type == 'MESH' and 'Tint' not in piece.data.attributes and not any(c.name in ('Kaķis', 'Maple') for c in piece.users_collection):
            for mat in piece.data.materials:
                bsdf = mat and mat.node_tree and mat.node_tree.nodes.get('Principled BSDF')
                if not bsdf or mat.name in seen or bsdf.inputs['Metallic'].default_value > 0.4 or bsdf.inputs['Alpha'].default_value < 1 or bsdf.inputs['Emission Strength'].default_value > 0.5:
                    continue
                seen.add(mat.name)
                if not bsdf.inputs['Base Color'].links:
                    plain = mat.node_tree.nodes.new('ShaderNodeRGB')
                    plain.outputs[0].default_value = bsdf.inputs['Base Color'].default_value
                    mat.node_tree.links.new(plain.outputs[0], bsdf.inputs['Base Color'])
                grain(mat, 1, (0.78, 0.74, 0.7, 1), False, 0.13, 0.1)
    for piece in [o for o in scene.objects if o.type == 'MESH' and 'Tint' in o.data.attributes]:
        if piece.name.startswith('Peach'):
            calm(piece, 'Mia' in piece.data.materials[0].name)
        name = piece.name.split('.')[0]
        cloth_like = name in ('Charcoal cap', 'Peak', 'Cashmere', 'Turn-up', 'Jersey', 'Merino', 'Roll collar', 'Open coat', 'Notched lapel', 'Dolman', 'Seat', 'Wide leg', 'Cuff')
        for mat in piece.data.materials:
            if mat and mat.name not in seen and (cloth_like or mat.name.startswith('Skin')):
                seen.add(mat.name)
                if cloth_like:
                    grain(mat, 22, (0.7, 0.66, 0.63, 1), True, 0.5, 0.6)
                else:
                    grain(mat, 1, (0.94, 0.8, 0.72, 1), False, 0.22 if 'Mia' in mat.name else 0.26, 0.26)
        if piece.name.startswith('Dolman') and piece.data.materials[0].name.startswith('Porcelain Alex'):
            continue
        # Yarn and felt are downy. The wool cloth of Alekss is woven flat.
        if name in ('Cashmere', 'Turn-up', 'Jersey', 'Merino', 'Roll collar', 'Dolman'):
            dye = tuple(np.mean([piece.data.attributes['Tint'].data[k].color[:] for k in range(0, len(piece.data.vertices), 37)], 0))
            nap = fur('Nap', None, dye)
            felt = name in ('Cashmere', 'Turn-up')
            size = sum(face.area for face in piece.data.polygons)
            rule = grow(piece, nap, max(60, int(size / 24)), 12, {'Fur': np.ones(len(piece.data.vertices))})
            rule.hair_length = 0.15 if felt else 0.36
            rule.normal_factor, rule.factor_random = 0.25, 0.4
            rule.render_step = rule.display_step = 3
            rule.roughness_endpoint, rule.roughness_2, rule.roughness_2_size = 0.5, 0.3, 1
            rule.root_radius, rule.tip_radius, rule.radius_scale = 1, 0.4, 0.03 if felt else 0.04


def puppy():
    """Fine curly wool over the modelled curls of Maple, so they stop looking like clay."""
    view = bpy.context.evaluated_depsgraph_get()
    wool = {}
    for body in [o for o in scene.objects if o.type == 'MESH' and ('curls' in o.name or o.name.startswith('Tail.'))]:
        base = body.data.materials[0]
        if base.name not in wool:
            mix = next(node for node in base.node_tree.nodes if node.type == 'MIX_RGB')
            r, g, b, _ = mix.inputs[1].default_value
            # Wool shades itself, so it is dyed lighter than the skin below it.
            r = min(0.92, 1.55 * r)
            dye = (r, min(2.0 * g, 0.53 * r), min(1.9 * b, 0.25 * r), 1)
            mix.inputs[1].default_value = [0.8 * v for v in dye[:3]] + [1]
            wool[base.name] = fur('Wool', None, dye, glow=0.1, vary=0.06)
        live = world(body.evaluated_get(view))
        face = [('D · acs ābols', 1.2), ('D · plaksts', 0.8), ('Nose.', 0.8), ('D · smaids', 1.2), ('D · rieviņa', 1.2), ('D · uzacs', 0.3), ('D · mute', 0.8)]
        cover = bare(live, face, view)
        # Short curls around the eyes and the muzzle, locks of mixed size elsewhere.
        mixed = 0.84 + 0.16 * np.sin(0.42 * live[:, 0] + 2 * np.sin(0.31 * live[:, 2])) * np.sin(0.38 * live[:, 2] + 2 * np.sin(0.27 * live[:, 0]))
        length = mixed * (0.72 + 0.28 * bare(live, face, view, 6))
        size = sum(face.area for face in body.data.polygons)
        rule = grow(body, wool[base.name], max(200, int(size / 17)), 18, {'Fur': cover, 'Fur length': length})
        rule.hair_length = 3.0
        rule.normal_factor, rule.factor_random = 0.6, 0.2
        rule.render_step = rule.display_step = 4
        rule.kink, rule.kink_amplitude, rule.kink_frequency = 'CURL', 1.0, 2.1
        rule.clump_factor, rule.clump_shape = 0.7, 0.2
        rule.root_radius, rule.tip_radius, rule.radius_scale = 1, 0.6, 0.15


def kitten():
    """Fair the dented jaw of the cat and grow short fur over all of it."""
    scene.frame_set(scene.frame_start)
    bodies = [o for o in scene.objects if o.type == 'MESH' and o.name.startswith('K · ') and 'ķermenis' in o.name]
    for piece in [o for o in scene.objects if o.type == 'MESH' and o.name.startswith('K · ') and 'kažoks' in o.name.lower()]:
        bpy.data.objects.remove(piece)
    bodies.sort(key=lambda o: 'vienlaidus' not in o.name)
    free = move = coat = None
    for body in bodies:
        data = body.data
        n = len(data.vertices)
        points = np.empty(n * 3)
        data.vertices.foreach_get('co', points)
        points = points.reshape(-1, 3)
        # Both bodies share one topology, in metres or already in stage units.
        unit = np.array([79.0, 74.0, 74.0]) if np.ptp(points[:, 2]) < 10 else np.ones(3)
        rise = 97.0 if unit[0] > 1 else 0.0
        rest = points * unit - [0, 0, rise]
        zone = np.empty(n, int)
        data.attributes['zone'].data.foreach_get('value', zone)
        edges = np.empty(len(data.edges) * 2, int)
        data.edges.foreach_get('vertices', edges)
        ramp = lambda t: np.clip(t, 0, 1)
        jaw = (zone == 1) * ramp((4 - rest[:, 2]) / 14)
        if move is None:
            move = smoothed(rest, edges.reshape(-1, 2), jaw, 3000) - rest
        delta = move / unit
        for key in data.shape_keys.key_blocks if data.shape_keys else []:
            spots = np.empty(n * 3)
            key.data.foreach_get('co', spots)
            key.data.foreach_set('co', (spots.reshape(-1, 3) + delta).ravel())
        data.vertices.foreach_set('co', (points + delta).ravel())
        data.update()
        # The colour under every vertex tells the inner ear from the coat.
        mat = data.materials[0]
        image = next(node.image for node in mat.node_tree.nodes if node.type == 'TEX_IMAGE')
        w, h = image.size
        pixels = np.empty(w * h * 4, np.float32)
        image.pixels.foreach_get(pixels)
        pixels = pixels.reshape(h, w, 4)
        if coat is None:
            if any(o.name.startswith('K · Ķepas mērķis') for o in objects):
                hands.sleeves(body, pixels)
            # Cream hair over the pink of the inner ear.
            coat = image.copy()
            pale = pixels.copy()
            ear = np.clip((pale[..., 2] - 0.98 * pale[..., 1]) * 12, 0, 1)[..., None] * 0.3
            pale[..., :3] += ear * (np.array([1.0, 0.86, 0.78]) - pale[..., :3])
            coat.pixels.foreach_set(pale.ravel())
            coat.update()
            # The skin below matches the hair, so that thin spots do not show.
            tree = mat.node_tree
            paint = next(node for node in tree.nodes if node.type == 'TEX_IMAGE')
            paint.image = coat
            split, pale = tree.nodes.new('ShaderNodeSeparateColor'), tree.nodes.new('ShaderNodeMapRange')
            pale.inputs['From Min'].default_value, pale.inputs['From Max'].default_value = 0.12, 0.55
            tree.links.new(paint.outputs[0], split.inputs[0])
            tree.links.new(split.outputs['Blue'], pale.inputs['Value'])
            glowing(mat, paint.outputs[0], pale.outputs[0], 0.17)
        uv = np.empty(len(data.loops) * 2)
        data.uv_layers[0].data.foreach_get('uv', uv)
        uv = uv.reshape(-1, 2) % 1
        corner = np.empty(len(data.loops), int)
        data.loops.foreach_get('vertex_index', corner)
        tint = np.zeros((n, 3))
        tint[corner] = pixels[(uv[:, 1] * (h - 1)).astype(int), (uv[:, 0] * (w - 1)).astype(int), :3]
        pink = ramp((tint[:, 2] - 0.62 * tint[:, 1]) * 5) * (rest[:, 2] > 12) * (zone == 1)
        cover = 1 - 0.5 * pink
        if free is None:
            # Bare skin around the eyes, the nose, the mouth and the brows.
            masks = [m for m in body.modifiers if m.type == 'MASK' and m.show_viewport]
            for m in masks:
                m.show_viewport = False
            view = bpy.context.evaluated_depsgraph_get()
            shape = body.evaluated_get(view)
            live = world(shape)
            free = bare(live, [('eye.L', 1.5), ('eye.R', 1.5), ('Small cat nose', 1.0), ('Content cat smile', 1.1), ('Muzzle center', 1.1), ('Soft eyebrow', 0.6), ('Happy crescent', 0.6), ('K · sarkana āda', 0.5)], view)
            for m in masks:
                m.show_viewport = True
        cover *= free
        length = np.full(n, 1.0)
        length = np.where(zone == 1, 0.65, length)
        # The face is short, the cheeks and the chest are longer.
        front = ramp((-rest[:, 1] - 44) / 22) * (zone == 1)
        length *= 1 - 0.5 * front
        side = np.abs(rest[:, 0]) / np.abs(rest[zone == 1, 0]).max()
        length *= 1 + 0.9 * ramp((side - 0.62) / 0.3) * ramp((14 - rest[:, 2]) / 12) * (zone == 1)
        length = np.where(zone == 2, 1.5, length)
        length *= 1 - 0.4 * ramp((rest[:, 2] - 24) / 14) * (zone == 1)
        rule = grow(body, fur('Fur', coat, glow=0.17), 14000, 44, {'Fur': cover, 'Fur length': length / 1.5})
        rule.hair_length = 1.56
        rule.normal_factor, rule.factor_random = 0.28, 0.07
        rule.object_align_factor = (0, 0.6, -0.6)  # combed back and down
        rule.render_step = rule.display_step = 3
        rule.roughness_endpoint, rule.roughness_2, rule.roughness_2_size = 0.03, 0.03, 3
        rule.clump_factor, rule.clump_shape = 0.2, 0
        # The thickness of a hair is in the units of the body, so the leaping body needs more.
        rule.root_radius, rule.tip_radius, rule.radius_scale = 1, 0.2, 0.0075 * 74 / unit[1]




def comb():
    """Hair is slow to build. Key it off while its owner is hidden or out of the shot."""
    coats = [(o, m) for o in scene.objects for m in o.modifiers if m.type == 'PARTICLE_SYSTEM']
    for _, modifier in coats:
        modifier.show_viewport = False
    step = 6
    first, last = scene.frame_start, scene.frame_end
    if '-f' in sys.argv:
        # Only the frames of this clip matter, for example "-f 145..236".
        asked = [int(n) for n in re.findall(r'\d+', sys.argv[sys.argv.index('-f') + 1])]
        first, last = min(asked), max(asked)
    frames = list(range(first, last + step, step))
    seen = np.zeros((len(coats), len(frames)), bool)
    for j, frame in enumerate(frames):
        scene.frame_set(frame)
        graph = bpy.context.evaluated_depsgraph_get()
        camera = scene.camera.evaluated_get(graph)
        view, reach = camera.matrix_world.inverted(), camera.data.ortho_scale * 0.8
        for i, (piece, _) in enumerate(coats):
            live = piece.evaluated_get(graph)
            spot = view @ live.matrix_world @ (sum((Vector(c) for c in piece.bound_box), Vector()) / 8)
            seen[i, j] = not live.hide_render and max(abs(spot.x), abs(spot.y)) < reach
    for i, (_, modifier) in enumerate(coats):
        for j, frame in enumerate(frames):
            shown = bool(seen[i, max(0, j - 1):j + 2].any())
            if not j or shown != modifier.show_render:
                modifier.show_render = shown
                modifier.keyframe_insert('show_render', frame=frame)
    print('hair on', [(o.name, int(row.sum())) for (o, _), row in zip(coats, seen) if row.any()])


def plush():
    """Short, dense pile on the toy rabbit and fleece on the slippers, so they do not look like china."""
    piles = {}
    for part in [o for o in scene.objects if o.type == 'MESH' and o.data.materials and o.data.materials[0]]:
        name = part.data.materials[0].name
        length = 2.1 if name.startswith('Auzu piens') else {'Čības vilna': 3.4, 'Čības filcs': 1.3}.get(name.split('.')[0], 0)
        if not length:
            continue
        if name not in piles:
            colour = part.data.materials[0].node_tree.nodes.get('Principled BSDF').inputs['Base Color']
            piles[name] = fur('Plush', None, tuple(colour.default_value), glow=0.05, vary=0.08)
        part.data.transform(Matrix.Diagonal((*part.scale, 1)))
        part.scale = (1, 1, 1)
        size = sum(face.area for face in part.data.polygons)
        rule = grow(part, piles[name], max(200, int(size / 9)), 24, {'Fur': np.ones(len(part.data.vertices))})
        rule.hair_length = length
        rule.normal_factor, rule.factor_random = 0.5, 0.3
        rule.render_step = rule.display_step = 3
        rule.root_radius, rule.tip_radius, rule.radius_scale = 1, 0.5, 0.14


def pets():
    if any(o.name.startswith('K · ') for o in scene.objects):
        kitten()
    if any('curls' in o.name for o in scene.objects):
        puppy()
    scene.cycles_curves.shape = 'RIBBONS'


# Flat, open hands: scene -> [(actor, side, first, open from, open until, last)].
OPEN = {
    'Tēli un kustība': [('A', -1, 160, 170, 206, 218), ('M', 1, 173, 183, 206, 218)],
    'Pilnā augumā un ikdienas ainas': [('A', 1, 122, 136, 152, 168), ('M', -1, 122, 136, 152, 168), ('M', 1, 228, 240, 284, 294)],
    'mozaika': [('A', -1, 74, 86, 113, 122)],
    'kalns': [('M', 1, 68, 78, 130, 140)],
    'gabalins': [('M', 1, 2, 8, 80, 90)],
    'Ikdienas ainas': [('M', 1, 124, 132, 148, 156)],
}


# Curled fingers: scene -> {(actor, side): (radius of the held handle, curl in radians,
# and optionally the frames where the grip closes (1) and lets go (0))}.
HOLD = {
    'dod-pieci': {('M', 1): (1.6, 2.2, (148, 0), (154, 1), (173, 1), (180, 0))},
    'treneris': {('A', 1): (3.4, 3.1), ('A', -1): (3.4, 3.1)},
    'teniss': {('A', -1): (3.6, 3.3), ('M', 1): (3.6, 3.3)},
    'deja': {('M', -1): (1.6, 2.2), ('M', 1): (1.6, 2.2)},
    'burbuli': {('M', 1): (1.8, 3.1)},
    'pukis': {('M', 1): (3.6, 3.2), ('M', -1): (3.6, 2.4)},
    'salto': {('A', -1): (4.0, 3.2)},
    'lietus': {('A', -1): (3.4, 3.3)},
    'glezna': {('M', 1): (6.5, 2.2, (18, 0), (25, 1), (33, 1), (38, 0))},
    'vilciens': {('A', -1): (12, 0.9, (71, 1), (76, 0))},
    'cipari': {('A', -1): (4.6, 2.7, (43, 0), (47, 1), (79, 1), (82, 0)), ('M', 1): (4.6, 2.7, (52, 1), (55, 0))},
    'spogulis': {('M', 1): (5, 2.6)},
    'aukla': {('M', 1): (8, 2.4), ('M', -1): (8, 2.4)},
    'pankukas': {('M', 1): (7, 1.5, (64, 0), (69, 1), (82, 1), (85, 0))},
    'simts': {('M', 1): (2.6, 3.0, (34, 0), (39, 1)), ('A', -1): (2.6, 3.0, (38, 0), (43, 1))},
    'kakao': {('A', -1): (2.6, 3.2, (24, 1), (29, 0))},
    'gramata': {('M', 1): (5, 2.1), ('M', -1): (5, 2.1)},
    'margrietinas': {('M', 1): (3.4, 3.2, (84, 1), (89, 0))},
    'dvini': {('A', -1): (2.4, 2.6, (13, 0), (17, 1), (31, 1), (35, 0))},
    'torte': {('A', -1): (8, 1.5, (26, 1), (31, 0)), ('M', 1): (8, 1.5, (42, 0), (46, 1), (57, 1), (60, 0))},
    'lade': {
        ('A', -1): (2.7, 3.0, (12, 0), (16, 1), (37, 1), (41, 0), (55, 0), (59, 1), (81, 1), (86, 0)),
        ('M', 1): (2.7, 3.0, (52, 0), (57, 1), (81, 1), (87, 0)),
    },
    'domino': {('A', -1): (1.6, 2.5, (97, 0), (104, 1))},
    'zakitis': {('A', -1): (4.5, 2.6)},
    'lidmasina': {('A', -1): (2.4, 2.4, (26, 1), (29, 0))},
    'pienene': {('M', 1): (1.8, 3.1)},
    'salle': {('M', 1): (1.8, 3.0), ('M', -1): (1.8, 3.0)},
    'cibas': {('A', 1): (5, 2.4, (45, 0), (50, 1))},
    'sniegavirs': {('M', 1): (4.4, 2.5, (31, 1), (36, 0))},
    'namins': {('A', -1): (2.6, 1.9, (22, 1), (27, 0), (59, 0), (63, 1), (86, 1), (91, 0))},
    'orkestris': {('A', -1): (2.6, 2.9), ('A', 1): (2.6, 2.9), ('M', 1): (1.9, 3.0), ('M', -1): (1.8, 2.8)},
    'kalns': {('A', -1): (3.6, 2.9), ('A', 1): (1.6, 2.0), ('M', -1): (1.6, 2.2)},
    'Klusie joki': {('M', 1): (4.5, 2.7)},
}


def digits(data):
    """Vertices of a hand with the finger they belong to and their share in the thumb."""
    n = len(data.vertices)
    order, thumb = np.empty(n, dtype=np.float32), np.empty(n, dtype=np.float32)
    data.attributes['Digit'].data.foreach_get('value', order)
    data.attributes['Opposed'].data.foreach_get('value', thumb)
    co = np.empty(n * 3, dtype=np.float32)
    data.vertices.foreach_get('co', co)
    return co.reshape(-1, 3), order, thumb


def straighten(co, order, thumb, side):
    """The same knuckle path as Model.hand, undone in proportion to its depth."""
    curl = np.interp(order, range(4), (0.55, 0.8, 1.0, 1.2))
    reach = np.interp(order, range(4), (13.6, 15.8, 14.4, 10.8)) + 5
    depth = np.clip((-co[:, 2] / 1.1 - 4) / reach, 0, 1.15) * (1 - thumb)
    co[:, 0] += side * 1.1 * (0.6 + 4.3 * curl) * depth**1.6
    co[:, 2] -= 1.1 * 1.6 * curl * depth
    return depth


def holding(piece, actor, side):
    """Roll the fingers round a handle that lies across the palm."""
    grip = HOLD.get(scene.name, {}).get((actor, side))
    if not grip:
        return
    radius, limit, *beats = grip
    co, order, thumb = digits(piece.data)
    straighten(co, order, thumb, side)
    back, z = side * co[:, 0], co[:, 2]
    r = radius + 3.2  # middle of the finger
    start = -2.6
    along = np.clip(start - z, 0, None)
    angle = np.minimum(along / r, limit)
    rest = along - angle * r
    s, c = np.sin(angle), np.cos(angle)
    curled_x = -r + (r + back) * c - rest * s
    curled_z = start - (r + back) * s - rest * c
    bend = np.where(z < start, 1 - thumb, 0)
    # The thumb lies along the handle.
    aside = np.clip((7 - z) / 15, 0, 1) * thumb
    co[:, 0] = side * (back + (curled_x - back) * bend - 1.2 * aside)
    co[:, 1] -= 3 * aside
    co[:, 2] = z + (curled_z - z) * bend + 11 * aside
    if beats:
        piece.shape_key_add(name='Basis')
        key = piece.shape_key_add(name='Grip', from_mix=False)
        key.data.foreach_set('co', co.ravel())
        for frame, value in beats:
            key.value = value
            key.keyframe_insert('value', frame=frame)
        return
    piece.data.vertices.foreach_set('co', co.ravel())
    piece.data.update()


def opening(piece, actor, side):
    """The modelled hand hangs relaxed. Straighten its fingers for a clap or a wave."""
    beats = [row[2:] for row in OPEN.get(scene.name, ()) if row[:2] == (actor, side)]
    if not beats:
        return
    data = piece.data
    co, order, thumb = digits(data)
    depth = straighten(co, order, thumb, side)
    co[:, 1] += -1.1 * (1.5 - order) * 1.15 * depth  # fingers part a little
    # The thumb moves out of the way, beside the palm.
    aside = np.clip((8 - co[:, 2]) / 15, 0, 1) * thumb
    co[:, 0] += side * 7 * aside
    co[:, 1] -= 2.5 * aside
    piece.shape_key_add(name='Basis')
    key = piece.shape_key_add(name='Open', from_mix=False)
    key.data.foreach_set('co', co.ravel())
    for first, start, stop, last in beats:
        for frame, value in ((first, 0), (start, 1), (stop, 1), (last, 0)):
            key.value = value
            key.keyframe_insert('value', frame=frame)


def cast(actor, values):
    small = actor == 'M'
    model = Model(small, strands=0.3)
    model.face(False)
    flying = objects.get('Cepure · vadība') if not small else None
    if flying:
        model.face(True)
    model.eyes()
    model.body()
    fabric(model)
    root = control(actor, 'pozīcija')
    head = control(actor, 'galva')
    torso = control(actor, 'stāja')
    has_limbs = control(actor, 'Sleeve1') is not None
    has_legs = control(actor, 'Thigh1') is not None
    hip = Vector((0, 0, -107 if small else -151))
    # The head keeps its height above the collar of the apartment model.
    eye = Vector((0, 0, model.eye - (428.7 if small else 500.6)))
    rig = {obj: key for key, obj in model.rig.items()}
    discarded = []
    pelvis = Hips(actor, small) if has_legs else None
    for part in list(model.collection.objects):
        if part.type not in ('MESH', 'CURVES'):
            continue
        key = rig[part.parent]
        name = part.name.split('.')[0]
        if flying and name in ('Crop', 'Quiff', 'Quiff lining') and key in ('Head', 'Night Head'):
            # The wind takes the cap at frame 181 and his full hair appears.
            under = key == 'Head'
            for frame, hidden in ((180, not under), (181, under)):
                part.hide_render = hidden
                part.keyframe_insert('hide_render', frame=frame)
            key = 'Head'
        if key.startswith('Night ') and key != 'Night Eyes':
            discarded.append(part)
            continue
        if key in ('Head', 'Night Eyes'):
            hat = name in ('Charcoal cap', 'Peak', 'Visor edge')
            part.parent = flying if flying and hat else head
            part.location = eye
            if name == 'Gold hoop':
                side = 1 if part.data.vertices[0].co.x > 0 else -1
                hoop = control(actor, 'auskars' + str(side))
                hoop.location = eye + max((v.co for v in part.data.vertices), key=lambda co: co.z)
                part.parent = hoop
                part.location = eye - hoop.location
            if (
                scene.name == 'dvini'
                and not small
                and (hat or name in ('Clear lenses', 'Frame', 'Rivet'))
            ):
                copy = part.copy()
                model.collection.objects.link(copy)
                copy.parent = control('D', 'galva')
                copy.scale = (1.03, 1.05, 1.03)
                copy.location = Vector((0, -1 if hat else 0, 14 if hat else 12))
                if not hat:
                    # Her head is narrower: the side arms are short and end in the fur.
                    copy.data = part.data.copy()
                    copy.shape_key_clear()
                    copy.scale = (0.87, 1.05, 0.95)
                    points = copy.data.vertices
                    deep = [v.co.y for v in points]
                    first = min(deep)
                    if name == 'Frame' and max(deep) - first > 25:
                        hinge = [v.co.z for v in points if v.co.y < first + 6]
                        for v in points:
                            back = v.co.y - first
                            if back > 5:
                                v.co.y, v.co.z = first + 5, sum(hinge) / len(hinge)
                            v.co.x -= math.copysign(min(14, back * 1.3), v.co.x)
            expression(part, values)
        elif key in ('Chest', model.top):
            part.parent = torso
            part.location = hip
            if pelvis and part.type == 'MESH' and key != 'Chest':
                pelvis.add(part, False)
        elif key == 'Waist':
            part.parent = root
            part.location = (0, 0, -200 if small else -243)
            if pelvis:
                pelvis.add(part, True)
        elif not has_limbs or (not has_legs and key.startswith(('Thigh', 'Shin', 'Foot'))):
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
                if name == 'Palm':
                    opening(part, actor, side)
                    holding(part, actor, side)
                    part.scale = (HAND,) * 3
            else:
                part.parent = control(actor, key)
            if key.startswith(('Sleeve', 'Thigh')):
                leg = key.startswith('Thigh')
                fold(part, control(actor, ('Shin' if leg else 'Forearm') + suffix), leg, small, side)
            elif key.startswith('Forearm'):
                part.location = control(actor, 'Palma' + suffix).location
    if pelvis:
        hips.append(pelvis)
    bpy.data.batch_remove(ids=discarded + list(model.rig.values()))
    if small and (foam := objects.get('Ūsas · M')):
        lip = eye + Vector((0, -HEAD['lipForward'] - 0.2, 3.3 - HEAD['mia']['lipBelowEyes']))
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
# What hangs below a table stays hidden: the mask stands right behind its front edge.
for mask in scene.objects:
    if mask.name.split('.')[0] in ('Mala aiz galda', 'Kadra mala') and mask.parent:
        tops = [o for o in mask.parent.children if o != mask and o.type == 'MESH' and o.dimensions.x > 250 and o.location.z < 2]
        if tops:
            mask.location.y = min(o.location.y - o.dimensions.y / 2 for o in tops) + 3
            mask.scale.z *= 2
            mask.location.z -= mask.dimensions.z / 2


def leap_shadow(floor, frames):
    """The cat leaps on an open page, so a soft oval takes the place of the floor."""
    bpy.ops.mesh.primitive_plane_add(size=2)
    spot = bpy.context.object
    spot.name = 'Ēna · lēciens'
    tint = bpy.data.materials.new('Lēciena ēna')
    tint.use_nodes = True
    nodes, links = tint.node_tree.nodes, tint.node_tree.links
    nodes.clear()
    place, length, ramp = [nodes.new('ShaderNode' + n) for n in ('TexCoord', 'VectorMath', 'ValToRGB')]
    clear, dark, mix, out = [nodes.new('ShaderNode' + n) for n in ('BsdfTransparent', 'Emission', 'MixShader', 'OutputMaterial')]
    length.operation = 'LENGTH'
    ramp.color_ramp.interpolation = 'EASE'
    ramp.color_ramp.elements[0].color = (1, 1, 1, 1)
    ramp.color_ramp.elements[0].position = 0.1
    ramp.color_ramp.elements[1].color = (0, 0, 0, 1)
    dark.inputs['Color'].default_value = (0.16, 0.08, 0.04, 1)
    fade = nodes.new('ShaderNodeMath')
    fade.operation = 'MULTIPLY'
    links.new(place.outputs['Object'], length.inputs[0])
    links.new(length.outputs['Value'], ramp.inputs[0])
    links.new(ramp.outputs[0], fade.inputs[0])
    links.new(fade.outputs[0], mix.inputs[0])
    links.new(clear.outputs[0], mix.inputs[1])
    links.new(dark.outputs[0], mix.inputs[2])
    links.new(mix.outputs[0], out.inputs[0])
    spot.data.materials.append(tint)
    spot.visible_shadow = spot.visible_diffuse = spot.visible_glossy = False
    ground = floor.location.z + floor.dimensions.z / 2
    body = objects['K · Lēciena ķermenis']
    for show, frame in ((True, frames[0] - 1), (False, frames[0]), (True, frames[-1] + 1)):
        spot.hide_render = show
        spot.keyframe_insert('hide_render', frame=frame)
    for frame in frames:
        scene.frame_set(frame)
        solid = body.evaluated_get(bpy.context.evaluated_depsgraph_get())
        co = np.empty(len(solid.data.vertices) * 3, dtype=np.float32)
        solid.data.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3) @ np.array(solid.matrix_world.to_3x3()).T + np.array(solid.matrix_world.translation)
        feet = co[co[:, 2] < co[:, 2].min() + 12]
        height = max(0, feet[:, 2].min() - ground)
        left, right = feet[:, 0].min(), feet[:, 0].max()
        spot.location = ((left + right) / 2, feet[:, 1].mean(), ground + 0.3)
        spread = (right - left) / 2 + 26
        spot.scale = (spread * (1 + height / 160), 42 * (1 + height / 160), 1)
        fade.inputs[1].default_value = 0.5 / (1 + height / 26)
        spot.keyframe_insert('location', frame=frame)
        spot.keyframe_insert('scale', frame=frame)
        fade.inputs[1].keyframe_insert('default_value', frame=frame)


def fist(actor, side, frame):
    """How far the fingers are closed: 0 open, 1 round a handle."""
    grip = HOLD.get(scene.name, {}).get((actor, side))
    if not grip:
        return 0.0
    beats = grip[2:]
    return float(np.interp(frame, *zip(*beats))) if beats else 1.0


hands.act()
if control('A', 'Sleeve1') or control('M', 'Sleeve1'):
    hands.ease_arms(range(scene.frame_start, scene.frame_end + 1), fist)

# A scene that a real body could not perform is not rendered. BODY_CHECK gives the frames to
# judge as "first last", with "only" behind them when nothing should be rendered at all.
if order := os.environ.get('BODY_CHECK', '').split():
    grips = HOLD.get(scene.name, {})
    # A radius below 1.7 is a bare fist, everything else goes round a handle.
    handles = {key: grip[0] for key, grip in grips.items() if grip[0] > 1.7 and scene.name != 'lidmasina'}  # a paper dart is pinched, not held in the fist
    if scene.name == 'Klusie joki':  # the big mug gets its place only after this check
        handles = {}
    faults = hands.check(range(int(order[0]), min(int(order[1]), scene.frame_end) + 1), fist, [(key, grip[1]) for key, grip in grips.items()], handles)
    if faults or 'only' in order:
        sys.stdout.flush()
        os._exit(3 if faults else 0)
pets()
if scene.name in ('draugs', 'cibas'):
    plush()
if any(o.name.startswith(('K · Ķepas mērķis', 'K · Auss spiediens')) for o in objects):
    paws.append(hands.Paws(channels))
for actor, values in tracks.items():
    cast(actor, values)
people()
if wall := objects.get('Fons · siena'):
    wall.hide_render = True
if floor := objects.get('Fons · grīda'):
    # Its visibility is animated, so hiding it here would not last.
    leap_shadow(floor, range(81, 145))
    objects.remove(floor)
scene.render.film_transparent = True
scene.render.image_settings.color_mode = 'RGBA'
film()
# These heads are taller and wider than in the first cut. Keep them in the
# frame and the lower edge where it was, in these shots only.
SHOTS = {
    'Tēli un kustība': [(1.09, 1, 9999)],
    'Ikdienas ainas': [(1.06, 116, 235), (1.04, 236, 355)],
    'Vēl piecas minūtes': [(1.04, 129, 252)],
    'Klusie joki': [(1.06, 139, 272), (1.07, 273, 408)],
    'Pilnā augumā un ikdienas ainas': [(1.045, 1, 102), (1.05, 543, 660)],
}
lens = scene.camera.data
if scene.name in SHOTS:
    lens.keyframe_insert('shift_y', frame=0)
for grow, first, last in SHOTS.get(scene.name, []):
    for curve in channels(lens.animation_data, 'ortho_scale'):
        for point in curve.keyframe_points:
            if first <= point.co.x <= last:
                for spot in (point.co, point.handle_left, point.handle_right):
                    spot.y *= grow
    tall = scene.render.resolution_y / scene.render.resolution_x
    lens.shift_y = 0
    lens.keyframe_insert('shift_y', frame=last + 1)
    lens.shift_y = (grow - 1) / 2 * tall / grow
    lens.keyframe_insert('shift_y', frame=first)
if scene.name in SHOTS:
    for curve in channels(lens.animation_data, 'shift_y'):
        for point in curve.keyframe_points:
            point.interpolation = 'CONSTANT'
scene['cafe_cast'] = True
bpy.app.handlers.frame_change_pre.append(update_cloth)
comb()
scene.frame_set(scene.frame_current)
