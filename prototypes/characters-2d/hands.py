"""Hands and paws for the 2D stage, so that nothing in a scene moves by itself.

`serija.py` uses the solver for new scenes. `cafe-cast.py` calls `act()` to add
arms and gestures to the older timelines, which were staged as busts, and
`Paw` to let the cat reach with a front leg.
"""

import itertools
import math

import bpy
import numpy as np
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

import kermenis

O = bpy.data.objects
# Shoulder, elbow and wrist of the stage controls: parent, offset of the side 1.
ARMS = {
    'A': [('Sleeve', 'pleci', (40.8, 0, -15.2)), ('Forearm', 'Sleeve', (22, 4, -78)), ('Palma', 'Forearm', (0, -14, -76))],
    'M': [('Sleeve', 'pleci', (34.22, 0, -8.3)), ('Forearm', 'Sleeve', (18.76, 4, -65.52)), ('Palma', 'Forearm', (6, -14, -69))],
}


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def control(actor, name):
    return O.get(actor + ' · ' + name)


def frame_of(thumb, palm):
    """Unit thumb and palm directions at a right angle."""
    u = Vector(thumb).normalized()
    n = Vector(palm)
    return u, (n - u * n.dot(u)).normalized()


def fist(side, thumb, palm, depth=8.7):
    """From the wrist to the middle of whatever lies in the hand."""
    u, n = frame_of(thumb, palm)
    fingers = n.cross(u) if side < 0 else u.cross(n)
    return n * depth + fingers * 3.3


def flexion(base, upper, fore):
    """How an elbow bends: the bend, and the turn of the bend about the upper arm
    away from straight ahead. An arm that hangs folds forwards (0), across the
    belly or outwards (about a quarter turn either way), and never backwards."""
    h = upper.normalized()
    front = (base @ Vector((0, 0, -1))).rotation_difference(h) @ (base @ Vector((0, -1, 0)))
    side = fore - h * fore.dot(h)
    if side.length < 1e-4:
        return 0.0, 0.0
    return h.angle(fore), front.angle(side)


def between(a, b, x):
    """A hand on its way from one beat (point, thumb, palm) to the next. It eases
    in and out along a slight arc, and the wrist turns after the arm has started."""
    x = 1 - (1 - min(1, max(0, x))) ** 1.45  # quick to leave, careful to arrive
    u, late = smooth(x), smooth(x * 1.18 - 0.18)
    start, end = Vector(a[0]), Vector(b[0])
    arc = Vector((0, 0, max(0, (end - start).length - 20) * 0.08 * math.sin(math.pi * u)))
    turn = [Vector(a[k]).normalized().lerp(Vector(b[k]).normalized(), late) for k in (1, 2)]
    return start.lerp(end, u) + arc, *turn


def around(base, shoulder, wrist, side, span):
    """Lead a wrist round the shoulder in front of the body, never through it."""
    v, room = wrist - shoulder, 0.5 * span
    if v.length >= room:
        return wrist
    out = (base @ Vector((0.7 * side, -1, 0))).normalized()
    return shoulder + (v + out * 2 * (room - v.length)).normalized() * room


def two_bones(base, shoulder, first, second, wrist, side, thumb, palm, pole):
    """Local rotations of the shoulder, elbow and wrist, and the distance left over.
    `ease_arms` later moves the elbow from `pole` to where a person would hold it."""
    long, short = first.length, second.length
    reach = around(base, shoulder, wrist, side, long + short) - shoulder
    axis = reach.normalized()
    d = max(abs(long - short) + 1, min(long + short - 0.4, reach.length))
    along = (long**2 - short**2 + d * d) / (2 * d)
    out = (pole - axis * pole.dot(axis)).normalized()
    bend = shoulder + axis * along + out * max(0, long**2 - along**2) ** 0.5
    u, n = frame_of(thumb, palm)
    x, y = -side * n, -u
    hand = Matrix((x, y, x.cross(y))).transposed().to_quaternion()
    return limb(base, first, second, bend - shoulder, shoulder + axis * d - bend, hand), reach.length - d


def limb(base, first, second, upper, fore, hand):
    """Local rotations of an arm from its two bones and the hand in the world."""
    q1 = (base @ first).rotation_difference(upper) @ base
    q2 = (q1 @ second).rotation_difference(fore) @ q1
    return base.inverted() @ q1, q1.inverted() @ q2, q2.inverted() @ hand


SWINGS = np.linspace(-np.pi, np.pi, 72, endpoint=False)


def strain(side, base, axis, along, high, d, thumb, palm, fingers, now, zero=(0.0, 0.5, -1.0)):
    """Elbow directions round the line from shoulder to wrist, and their cost.

    Elbow: straight to about 145 degrees and never backwards. The hand is tied to
    the radius, so it turns about its long axis with the whole forearm, up to a
    quarter turn each way from a handshake. The wrist only folds: easily about 40
    degrees to the palm or the back, best a little backwards when it grips, and
    sideways 20 to the thumb and 35 to the little finger."""

    def unit(v):
        return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-6)

    e = base @ np.array(zero)  # the elbow direction that is called 0
    e = unit(e - axis * (e @ axis))
    out = np.cos(SWINGS)[:, None] * e + np.sin(SWINGS)[:, None] * np.cross(axis, e)
    upper = axis * along + out * high
    h, a = unit(upper), unit(axis * d - upper)
    # Straight ahead of the upper arm: the front of the body carried along with it.
    down, front = base @ np.array((0.0, 0, -1)), base @ np.array((0.0, -1, 0))
    c, k = h @ down, np.cross(down, h)
    ahead = front + np.cross(k, front) + np.cross(k, np.cross(k, front)) / np.maximum(1 + c, 0.05)[:, None]
    fold = unit(a - h * (a * h).sum(1)[:, None])
    weight = np.clip(high / 9, 0, 1)
    backwards = np.arccos(np.clip((ahead * fold).sum(1), -1, 1))
    # Overhead, front and back of the upper arm depend on the way it got there.
    cost = 60 * weight * np.clip((c + 0.8) / 0.5, 0, 1) * np.maximum(0, backwards - 1.4) ** 2
    lean = np.arcsin(np.clip(a @ thumb, -1, 1))
    back = np.arctan2(a @ palm, a @ fingers)
    cost += 14 * np.maximum(0, abs(back - 0.2) - 0.6) ** 2 + 30 * np.maximum(0, abs(lean - 0.1) - 0.3) ** 2
    middle = -(h - a * (a * h).sum(1)[:, None])
    size = np.linalg.norm(middle, axis=1)
    held = unit(thumb - a * (a @ thumb)[:, None])
    twist = np.arccos(np.clip((unit(middle) * held).sum(1), -1, 1))
    cost += np.clip(size * 1.5, 0, 1) * (2.4 * np.maximum(0, twist - 1.3) ** 2 + 45 * np.maximum(0, twist - 1.6) ** 2)
    # An elbow hangs or points outwards. It rises above the line only when it has
    # to, and it does not cross in front of or into the chest.
    inwards = base @ np.array((-side, 0.0, 0.0))
    cost += weight * (14 * np.maximum(0, out[:, 2] - 0.05) ** 2 + 5 * np.maximum(0, out @ inwards - 0.2) ** 2)
    cost += 5 * weight * np.maximum(0, out @ front - 0.15) ** 2
    cost += weight * (1 + out[:, 2])  # its own weight
    if now is not None:
        cost += 0.8 * weight * (1 - out @ now)
    return out, cost


# Where an elbow should point when something stands in the way:
# (actor, side) -> direction, or a function of the frame that returns one or None.
ELBOWS = {}


# How far a hand had to turn away from what the scene asked for: degrees, and the grip.
FORCED = {}


def natural_wrist(side, fore, hand, held=0.0):
    """Bring a hand back inside the reach of its wrist. An empty hand stays within what is
    comfortable, a hand that holds something may go to the edge. Gives the turn in degrees."""
    thumb, palm, fingers = Vector((0, -1, 0)), Vector((-side, 0, 0)), Vector((0, 0, -1))
    a = hand.inverted() @ fore.normalized()
    folded, aside = -math.atan2(a.dot(palm), a.dot(fingers)), math.asin(max(-1, min(1, a.dot(thumb))))
    most = kermenis.WRIST_MOST if held > 0.5 else kermenis.WRIST_EASY
    use = kermenis.wrist_use(math.degrees(folded), math.degrees(aside), most, held)
    if use <= 0.94:
        return hand, 0.0
    folded, aside = folded * 0.94 / use, aside * 0.94 / use
    wanted = fingers * math.cos(aside) * math.cos(folded) - palm * math.cos(aside) * math.sin(folded) + thumb * math.sin(aside)
    return (hand @ wanted).rotation_difference(fore) @ hand, math.degrees(a.angle(wanted))


ROLLS = [math.radians(v) for v in range(-120, 121, 10)]


def slide_round(actor, side, row, first, second, grip):
    """A fist can sit anywhere round its handle. Turn it there to where the wrist is straight.

    The handle runs across the palm to the thumb, so its own place does not change. A prop
    that hangs on the hand itself would swing along, so such a hand stays as it is."""
    held = [grip(actor, side, x[0]) for x in row]
    if max(held) < 0.5 or control(actor, 'Palma' + str(side)).children:
        return row
    total, plan = None, []
    turned = []
    for (f, base, a, b, c, hand, size), k in zip(row, held):
        costs, options = [], []
        long, short = first.length * size, second.length * size
        middle = Vector((-side * 8.7, 0, -3.3)) * size
        for roll in ROLLS:
            q = hand @ Quaternion((0, 1, 0), roll)
            wrist = c + hand @ middle - q @ middle
            reach = wrist - a
            d = max(abs(long - short) + 1, min(long + short - 0.01, reach.length))
            axis = reach.normalized()
            along = (long**2 - short**2 + d * d) / (2 * d)
            high = max(0, long**2 - along**2) ** 0.5
            thumb, palm, fingers = [np.array(q @ Vector(v)) for v in ((0, -1, 0), (-side, 0, 0), (0, 0, -1))]
            out, cost = strain(side, np.array(base.to_matrix()), np.array(axis), along, high, d, thumb, palm, fingers, None)
            aside = ELBOWS.get((actor, side))
            aside = aside(f) if callable(aside) else aside
            if aside:
                cost = cost + 14 * np.clip(high / 9, 0, 1) * (1 - out @ np.array(Vector(aside).normalized()))
            # What the wrist itself would have to do with the best of these elbows.
            best = int(cost.argmin())
            fore = axis * d - axis * along - Vector(out[best]) * high
            _, turn = natural_wrist(side, fore, q, k)
            folded = abs(math.degrees(math.atan2(fore.normalized() @ Vector(palm), fore.normalized() @ Vector(fingers))))
            costs.append(k * (cost[best] + (turn / 8) ** 2 + (folded / 40) ** 2) + (0.1 + 40 * (1 - k)) * roll * roll)
            options.append((q, wrist))
        costs = np.array(costs)
        if total is not None:
            step = total[None] + 6 * (np.array(ROLLS)[:, None] - np.array(ROLLS)[None]) ** 2
            back = step.argmin(1)
            total = costs + step.min(1)
        else:
            back, total = None, costs
        plan.append(back)
        turned.append(options)
    k = int(total.argmin())
    path = [k]
    for back in reversed(plan[1:]):
        path.append(int(back[path[-1]]))
    rolls = np.pad([ROLLS[k] for k in reversed(path)], 3, mode='edge')
    rolls = np.convolve(rolls, (0.05, 0.1, 0.2, 0.3, 0.2, 0.1, 0.05), 'valid')
    done = []
    for (f, base, a, b, c, hand, size), roll in zip(row, rolls):
        middle = Vector((-side * 8.7, 0, -3.3)) * size
        q = hand @ Quaternion((0, 1, 0), roll)
        done.append((f, base, a, b, c + hand @ middle - q @ middle, q, size))
    return done


def through_chest(actor, chest, shoulder, axis, along, out, high, wrist):
    """What it costs each elbow direction to lead the forearm through the body."""
    _, middle, half = SOLID[actor]['stāja']
    elbow = shoulder + np.array(axis) * along + out * high
    deepest = 0
    for u in (0, 0.2, 0.4, 0.6, 0.8):
        p = (elbow * (1 - u) + wrist * u) @ chest[:3, :3].T + chest[:3, 3] - np.array(middle)
        deepest = np.maximum(deepest, 1 - (np.abs(p / np.array(half)) ** 2.5).sum(1) ** 0.4)
    return 30 * np.maximum(0, deepest - 0.12)  # the sleeve may lean on the coat


def ease_arms(frames, grip=lambda actor, side, frame: 0.0):
    """Move the elbows of a finished clip to where a person would hold them.

    Hands stay where the scene put them. All frames are solved together, so an
    elbow travels smoothly and never flips over to the other side."""
    scene = bpy.context.scene
    rows, chests = {}, {}
    for f in frames:
        scene.frame_set(f)
        for actor in 'AM':
            for side in (-1, 1):
                rig = [control(actor, n + str(side)) for n in ('Sleeve', 'Forearm', 'Palma')]
                if not all(rig):
                    continue
                a, b, c = [o.matrix_world.translation.copy() for o in rig]
                if abs(a.x) > 1500:
                    continue
                size = rig[0].matrix_world.to_scale().x
                base, hand = rig[0].parent.matrix_world.to_quaternion(), rig[2].matrix_world.to_quaternion()
                rows.setdefault((actor, side), []).append((f, base, a, b, c, hand, size))
                chests[actor, f] = np.array(control(actor, 'stāja').matrix_world.inverted())
    for (actor, side), row in rows.items():
        rig = [control(actor, n + str(side)) for n in ('Sleeve', 'Forearm', 'Palma')]
        first, second = rig[1].location.copy(), rig[2].location.copy()
        row = slide_round(actor, side, row, first, second, grip)
        outs, costs, plan = [], [], []
        zero, before = (0.0, 0.5, -1.0), None
        for f, base, a, b, c, hand, size in row:
            long, short = first.length * size, second.length * size
            reach = c - a
            d = max(abs(long - short) + 1, min(long + short - 0.01, reach.length))
            axis = reach.normalized()
            along = (long**2 - short**2 + d * d) / (2 * d)
            high = max(0, long**2 - along**2) ** 0.5
            now = (b - a) - axis * (b - a).dot(axis)
            now = np.array(now.normalized()) if now.length > 1 else None
            thumb, palm, fingers = [np.array(hand @ Vector(v)) for v in ((0, -1, 0), (-side, 0, 0), (0, 0, -1))]
            # The zero travels along with the arm. A fixed one would turn round where the arm points at it.
            if before and (f != before[0] + 1 or (a - before[2]).length > 40):
                zero = (0.0, 0.5, -1.0)
            out, cost = strain(side, np.array(base.to_matrix()), np.array(axis), along, high, d, thumb, palm, fingers, now, zero)
            zero = tuple(out[36] @ np.array(base.to_matrix()))
            aside = ELBOWS.get((actor, side))
            aside = aside(f) if callable(aside) else aside
            if aside:
                cost = cost + 14 * np.clip(high / 9, 0, 1) * (1 - out @ np.array(Vector(aside).normalized()))
            cost = cost + through_chest(actor, chests[actor, f], np.array(a), axis, along, out, high, np.array(c))
            turned = out @ np.array(base.to_matrix())
            if costs:
                near = turned @ last.T
                step = 110 * (1 - near) * min(1, high / 9 + 0.1)
                if (a - before[2]).length > 40 or f != before[0] + 1:
                    step = step * 0
                total = costs[-1][0][None] + step
                best = total.argmin(1)
                cost = cost + total[np.arange(len(best)), best]
            else:
                best = None
            costs.append((cost, best))
            outs.append(out)
            plan.append((axis, along, high, d))
            last, before = turned, (f, base, a)
        path = [int(costs[-1][0].argmin())]
        for _, best in reversed(costs[1:]):
            path.append(int(best[path[-1]]))
        path.reverse()
        angles = np.unwrap([SWINGS[k] for k in path])
        wide = np.pad(angles, 2, mode='edge')
        angles = np.convolve(wide, (0.1, 0.2, 0.4, 0.2, 0.1), 'valid')
        moved = []
        for (f, base, a, b, c, hand, size), (axis, along, high, d), angle, out in zip(row, plan, angles, outs):
            e, g = Vector(out[36]), Vector(out[54])  # swings of 0 and a quarter turn
            upper = axis * along + (e * math.cos(angle) + g * math.sin(angle)) * high
            fore = axis * d - upper
            held = grip(actor, side, f)
            hand, fold = natural_wrist(side, fore, hand, held)
            FORCED[actor, side, f] = fold, held
            moved.append((f, limb(base, first, second, upper, fore, hand), (a + upper - b).length, fold))
        far, bent = max(m[2] for m in moved), max(m[3] for m in moved)
        if far < 2 and bent < 1 and max(grip(actor, side, x[0]) for x in row) < 0.5:
            continue
        for f, turns, *_ in moved:
            for ob, q in zip(rig, turns):
                ob.rotation_euler = q.to_euler('XYZ', ob.rotation_euler)
                ob.keyframe_insert('rotation_euler', frame=f)


# The solid parts of the café cast: middle and half size in the axes of their controls.
SOLID = {
    'A': {'galva': ('head', (0, -2, 18), (42, 46, 56)), 'stāja': ('chest', (0, -2, -78), (50, 36, 98))},
    'M': {'galva': ('head', (0, -2, 20), (43, 48, 50)), 'stāja': ('chest', (0, -3, -52), (47, 38, 88))},
}


def depth(point, control_, middle, half):
    """How deep a point is inside a rounded box, in % of its size. Below 0 it is outside."""
    p = control_.matrix_world.inverted() @ point - Vector(middle)
    return 100 * (1 - sum(abs(x / h) ** 2.5 for x, h in zip(p, half)) ** 0.4)


def between_arms(a, b, c, d):
    """The smallest distance between the forearms a-b and c-d."""
    return min((a.lerp(b, i / 8) - c.lerp(d, j / 8)).length for i in range(9) for j in range(9))


def in_sight(point):
    """Can the viewer see this place, or is it outside the picture or behind something?"""
    scene = bpy.context.scene
    camera = scene.camera
    x, y, _ = world_to_camera_view(scene, camera, point)
    if not (0 < x < 1 and 0 < y < 1):
        return False
    look = camera.matrix_world.to_quaternion() @ Vector((0, 0, -1))
    far = 1500.0
    hit, place, *_ = scene.ray_cast(bpy.context.evaluated_depsgraph_get(), point - look * far, look, distance=far)
    return not hit or (place - point).length < 24


# Where a visible hand was, and the head of the same person at that time.
LIVES = {}
# In which frames an arm that somebody sees, at least in part, hangs straight down.
HANGS = {}


def things():
    """Every prop of the scene: object, points, faces, search trees. The people do not count."""
    found, graph = [], bpy.context.evaluated_depsgraph_get()
    for ob in bpy.context.scene.objects:
        if ob.type not in ('MESH', 'CURVE') or ob.hide_render or abs(ob.matrix_world.translation.x) > 1500:
            continue
        up = ob
        while up and up.name[:4] not in ('A · ', 'M · '):
            up = up.parent
        # What hangs on a hand itself is a prop as well, but never the sleeve or the skin.
        if up and (up.name[4:9] != 'Palma' or any(k in ob.name for k in ('Palm', 'Dolman', 'Cuff'))):
            continue
        solid = ob.evaluated_get(graph)
        data = solid.to_mesh()
        if data and data.polygons:
            found.append((ob, [v.co.copy() for v in data.vertices], [tuple(p.vertices) for p in data.polygons], {}))
        solid.to_mesh_clear()
    return found


def gap_to(point, props):
    """How far the nearest prop is from here."""
    best = 99.0
    for ob, points, faces, trees in props:
        # A cord may be stretched, so the tree is built at the size the prop has now.
        place, turn, scale = ob.matrix_world.decompose()
        if min(map(abs, scale)) < 1e-4:
            continue
        size = tuple(round(v, 1) for v in scale)
        if size not in trees:
            trees[size] = BVHTree.FromPolygons([Vector(a * b for a, b in zip(p, scale)) for p in points], faces)
        near = trees[size].find_nearest(turn.inverted() @ (point - place))
        if near[0]:
            best = min(best, near[3])
    return best


def measure(frames, grip=lambda actor, side, frame: 0.0, handles={}):
    """The people of a scene as `kermenis` sees them: {(actor, part): [(frame, pose)]}."""
    scene, tracks = bpy.context.scene, {}
    props = things() if handles else []
    for f in frames:
        scene.frame_set(f)
        for actor in 'AM':
            root, torso, head = [control(actor, n) for n in ('pozīcija', 'stāja', 'galva')]
            if not root or abs(root.matrix_world.translation.x) > 1500:
                continue

            def put(part, pose):
                tracks.setdefault((actor, part), []).append((f, pose))

            pelvis = root.matrix_world.to_quaternion().inverted()
            chest = torso.matrix_world.to_quaternion()
            put('back', kermenis.Trunk(tuple(pelvis @ chest @ Vector((0, -1, 0))), tuple(pelvis @ chest @ Vector((0, 0, 1)))))
            skull = chest.inverted() @ head.matrix_world.to_quaternion()
            put('head', kermenis.Head(tuple(skull @ Vector((0, -1, 0))), tuple(skull @ Vector((0, 0, 1)))))
            fore, feet = {}, {}
            for side in (-1, 1):
                hand = 'left' if side > 0 else 'right'
                arm = [control(actor, n + str(side)) for n in ('Sleeve', 'Forearm', 'Palma')]
                # An arm that nobody sees may bend as it likes.
                a, b, c = [o.matrix_world.translation if o else None for o in arm]
                if all(arm) and any(in_sight(p) for p in (b, b.lerp(c, 0.5), c)):
                    straight = (c - a).length > 0.88 * ((b - a).length + (c - b).length) and (c - a).normalized().z < -0.85 and not in_sight(c)
                    straight |= (c - a).length > 0.94 * ((b - a).length + (c - b).length) and (c - a).normalized().z < -0.93
                    HANGS.setdefault((actor, side), []).append(straight and not grip(actor, side, f))
                    if in_sight(c):
                        lives = LIVES.setdefault((actor, side), ([], []))
                        lives[0].append((f, tuple(c)))
                        lives[1].append((f, tuple(head.matrix_world.translation)))
                    base = arm[0].parent.matrix_world.to_quaternion().inverted()
                    size = (b - a).length + (c - b).length
                    turn = base @ arm[2].matrix_world.to_quaternion()
                    points = [tuple(base @ (p - a) / size) for p in (a, b, c)]
                    size *= 1 / 100
                    tip = c + arm[2].matrix_world.to_quaternion() @ Vector((0, 0, -16)) * size * 0.64
                    fore[side] = b.lerp(c, 0.35), tip
                    if (actor, side) in handles and grip(actor, side, f) > 0.95:
                        turned = arm[2].matrix_world.to_quaternion()
                        middle = c + turned @ Vector((-side * 8.7, 0, -3.3)) * arm[0].matrix_world.to_scale().x
                        put(hand + ' grip', kermenis.Grip(gap_to(middle, props) - handles[actor, side]))
                    for name, (what, *box) in SOLID[actor].items():
                        # The sleeve lies against the coat, so near the chest only the hand counts.
                        skin = [b.lerp(c, u) for u in ((0.5, 0.75, 1) if what == 'head' else (1,))] + [c.lerp(tip, 0.6), tip]
                        put(f'{hand} hand and {what}', kermenis.Inside(what, max(depth(p, control(actor, name), *box) for p in skin)))
                        if what == 'chest':
                            # The bones themselves may never run through the body.
                            bone = [b.lerp(c, u / 5) for u in range(5)]
                            put(f'{hand} forearm and {what}', kermenis.Inside(what, max(depth(p, control(actor, name), *box) for p in bone)))
                    put(hand + ' arm', kermenis.Arm(side, *points, tuple(turn @ Vector((0, -1, 0))), tuple(turn @ Vector((-side, 0, 0))), grip(actor, side, f)))
                leg = [control(actor, n + str(side)) for n in ('Thigh', 'Shin', 'Foot')]
                # A bust behind a table has no legs, and a hidden one hangs far below the floor.
                if all(leg) and leg[2].matrix_world.translation.z > -60:
                    points = [tuple(pelvis @ o.matrix_world.translation) for o in leg]
                    put(hand + ' leg', kermenis.Leg(side, *points, tuple(pelvis @ leg[2].matrix_world.to_quaternion() @ Vector((0, -1, 0)))))
                    feet[side] = leg
            if len(fore) == 2:
                gap = between_arms(*fore[-1], *fore[1])
                put('both arms', kermenis.Inside('other arm', 100 * (1 - gap / 13)))
            # Whoever sits or leans on something does not carry the weight on the feet.
            if len(feet) == 2 and all(kermenis.leg_angles(tracks[actor, name + ' leg'][-1][1])['hip'] < 70 for name in ('left', 'right')):
                hips = sum((leg[0].matrix_world.translation for leg in feet.values()), Vector()) / 2
                soles = [tuple(leg[2].matrix_world @ Vector((0, -10, 0))) for leg in feet.values()]
                ground = Vector([sum(p[i] for p in soles) / 2 for i in range(3)])
                weight = 0.6 * torso.matrix_world @ Vector((0, 0, -60)) + 0.08 * head.matrix_world.translation + 0.32 * (hips + ground) / 2
                put('stance', kermenis.Stance(tuple(soles), tuple(weight), (hips - ground).length))
    return tracks


# The floor itself moves here: a road.
MOVING_FLOOR = ('taksometrs',)


def check(frames, grip, fingers=(), handles={}):
    """Print everything a real body could not do. Gives the number of faults. `fingers` gives
    how far the fingers close: ((actor, side), radians). `handles` gives the radius of what a
    hand holds: {(actor, side): radius}."""
    found, name = {}, bpy.context.scene.name
    who = {'A': 'Alekss', 'M': 'Mija'}
    tracks = measure(frames, grip, handles)
    for (actor, side), curl in fingers:
        tracks[actor, ('left' if side > 0 else 'right') + ' fingers'] = [(frames[0], kermenis.Fingers(math.degrees(curl)))]
    for (actor, part), track in tracks.items():
        if part == 'stance' and name in MOVING_FLOOR:
            continue
        for rule, *row in kermenis.judge(track):
            found.setdefault((actor, part, rule), []).append(row)
    # The wrist gave way, so the hand no longer lies the way the scene wants it.
    for actor, side in sorted({key[:2] for key in FORCED}):
        seen = {f for f, _ in tracks.get((actor, ('left' if side > 0 else 'right') + ' arm'), ())}
        row = [(f, turn, 28 if held > 0.5 else 35) for (c, s, f), (turn, held) in FORCED.items() if (c, s) == (actor, side) and f in seen]
        for run in kermenis.runs([x for x in row if x[1] > x[2]]):
            key = actor, ('left' if side > 0 else 'right') + ' arm', 'asked for a broken wrist'
            found.setdefault(key, []).append([run[0][0], run[-1][0], *max(run, key=lambda x: x[1])])
    # Not impossible, but it looks dead: one arm lies still while the rest of the body moves.
    for (actor, side), (hand, head) in LIVES.items():
        far = lambda track: (np.ptp(np.array([p for _, p in track]), axis=0) ** 2).sum() ** 0.5
        if len(hand) > 0.6 * len(frames) and not any(grip(actor, side, f) for f, _ in hand) and far(hand) < 14 and far(head) > 9:
            print(f'BODY {name}: note: {who[actor]}, the ' + ('left' if side > 0 else 'right') + f' hand never moves (only {far(hand):.0f}, the head {far(head):.0f})')
    for (actor, side), down in HANGS.items():
        if len(down) > 0.6 * len(frames) and sum(down) > 0.9 * len(down):
            print(f'BODY {name}: note: {who[actor]}, the ' + ('left' if side > 0 else 'right') + ' arm only hangs down')
    for (actor, part, rule), rows in found.items():
        spans = ', '.join(f'{a}-{b}' if a != b else str(a) for a, b, *_ in rows)
        _, _, f, amount, limit = max(rows, key=lambda r: r[3] / r[4])
        pose = kermenis.tell(dict(tracks[actor, part])[f])
        print(f'BODY {name}: {who[actor]}, {part}: {rule} in {spans}. Worst {f}: {amount:.0f}, limit {limit:.0f}. {pose}')
    print(f'BODY {name}: ' + (f'{len(found)} faults' if found else 'fine'))
    return len(found)


def add_arms(actor):
    """Give a bust the same arm controls as a standing figure."""
    if control(actor, 'Sleeve1'):
        return
    stage = control(actor, 'pleci').users_collection[0]
    for side in (-1, 1):
        for name, parent, (x, y, z) in ARMS[actor]:
            ob = bpy.data.objects.new(f'{actor} · {name}{side}', None)
            stage.objects.link(ob)
            ob.parent = control(actor, parent if parent == 'pleci' else parent + str(side))
            ob.location = (x * side, y, z)
            if name == 'Forearm':
                ob.rotation_euler.x = -0.15


def reach(actor, side, beats, pole=(0, 0, -1), touch=False):
    """Key one arm. A beat is (frame, point, thumb, palm) and a point is a place
    or a function of the frame. Between beats the hand eases along a straight line."""
    scene = bpy.context.scene
    arm, elbow, hand = [control(actor, name + str(side)) for name in ('Sleeve', 'Forearm', 'Palma')]
    first, second = elbow.location.copy(), hand.location.copy()
    poses = []
    for f in range(beats[0][0], beats[-1][0] + 1):
        scene.frame_set(f)
        a, b = next((p, q) for p, q in itertools.pairwise(beats) if p[0] <= f <= q[0])
        ends = [(p[1](f) if callable(p[1]) else p[1], p[2], p[3]) for p in (a, b)]
        point, thumb, palm = between(*ends, (f - a[0]) / (b[0] - a[0]))
        wrist = point - fist(side, thumb, palm, 4 if touch else 8.7)
        shoulder, base = arm.matrix_world.translation.copy(), arm.parent.matrix_world.to_quaternion()
        turns, gap = two_bones(base, shoulder, first, second, wrist, side, thumb, palm, Vector(pole))
        if gap > 1 and f in (a[0], b[0]):
            print('REACH', scene.name, actor, side, f, round(gap, 1))
        poses.append((f, turns))
    for f, turns in poses:
        for ob, q in zip((arm, elbow, hand), turns):
            ob.rotation_euler = q.to_euler('XYZ', ob.rotation_euler)
            ob.keyframe_insert('rotation_euler', frame=f)


def paw_control(side):
    """Where the cat puts a front paw, in the space of its body, and how firmly."""
    name = f'K · Ķepas mērķis{side}'
    ob = O.get(name)
    if not ob:
        ob = bpy.data.objects.new(name, None)
        bpy.context.scene.collection.objects.link(ob)
        ob.scale = (0, 0, 0)
    return ob


def paw_place(point):
    """A point of the stage in the units and the space of the cat's coat."""
    body = O['K · vienlaidus ķermenis']
    return Vector(point) if point is None else body.matrix_world.inverted() @ Vector(point)


def direction(point):
    """A direction on the stage in the space of the cat's coat."""
    body = O['K · vienlaidus ķermenis']
    return (body.matrix_world.inverted().to_3x3() @ Vector(point)).normalized()


def coat(data):
    """How much of every vertex of the cat belongs to each front leg, and the bib that stays
    on the chest. The coat of the model is painted white far down the inside of the legs."""
    unit = np.array([79.0, 74.0, 74.0])
    base = np.empty(len(data.vertices) * 3)
    data.shape_keys.key_blocks[0].data.foreach_get('co', base)
    x, y, z = (base.reshape(-1, 3) * unit).T
    ramp = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))
    # The white of the chest ends where the leg starts to turn towards the side.
    return ramp((14.5 - np.abs(x)) / 6) * ramp((z - 33) / 10) * ramp((-34 - y) / 6)


def sleeves(body, pixels):
    """Paint the inside of the front legs like the outside, so that a raised leg has one colour."""
    data = body.data
    n = len(data.vertices)
    groups = {g.index for g in body.vertex_groups if '.forelegjoint' in g.name or '.front.paw' in g.name}
    whole = np.array([min(1, sum(g.weight for g in v.groups if g.group in groups)) for v in data.vertices])
    base = np.empty(n * 3)
    data.shape_keys.key_blocks[0].data.foreach_get('co', base)
    z = base.reshape(-1, 3)[:, 2] * 74
    ramp = lambda t: np.clip(t, 0, 1)
    mask = ramp((whole * (1 - coat(data)) - 0.15) / 0.25) * ramp((z - 17) / 4)
    h, w = pixels.shape[:2]
    uv = np.empty(len(data.loops) * 2)
    data.uv_layers[0].data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2) * (w, h)
    corner = np.empty(len(data.loops), int)
    data.loops.foreach_get('vertex_index', corner)
    spots = np.zeros((n, 2), int)
    spots[corner] = uv
    tint = pixels[np.clip(spots[:, 1], 0, h - 1), np.clip(spots[:, 0], 0, w - 1), :3]
    ginger = (mask > 0.5) & (tint[:, 2] < 0.55)
    # The colour of the outside of the leg at the same height.
    bins = np.linspace(17, 62, 10)
    picks = [tint[ginger & (abs(z - b) < 5)] for b in bins]
    bins, bands = zip(*[(b, np.median(p, axis=0)) for b, p in zip(bins, picks) if len(p) > 5])
    bands = np.array(bands)
    want = np.column_stack([np.interp(z, bins, bands[:, k]) for k in range(3)])
    data.calc_loop_triangles()
    cover = np.zeros((h, w))
    paint = np.zeros((h, w, 3))
    for tri in data.loop_triangles:
        v = list(tri.vertices)
        if mask[v].max() < 0.02:
            continue
        a, b, c = uv[list(tri.loops)]
        area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(area) < 1e-9:
            continue
        low, high = np.floor(np.min([a, b, c], 0) - 2).astype(int), np.ceil(np.max([a, b, c], 0) + 2).astype(int)
        gx, gy = np.meshgrid(np.arange(max(0, low[0]), min(w, high[0])), np.arange(max(0, low[1]), min(h, high[1])))
        px, py = gx + 0.5, gy + 0.5
        k1 = ((px - a[0]) * (c[1] - a[1]) - (py - a[1]) * (c[0] - a[0])) / area
        k2 = ((b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0])) / area
        k = np.stack([1 - k1 - k2, k1, k2], -1)
        # A border of two pixels hides the seams of the map.
        size = np.sqrt(abs(area))
        inside = k.min(-1) > -2 / max(size, 1)
        k = np.clip(k, 0, 1)
        k /= k.sum(-1, keepdims=True)
        value = (k @ mask[v]) * inside
        better = value > cover[gy, gx]
        cover[gy[better], gx[better]] = value[better]
        paint[gy[better], gx[better]] = (k @ want[v])[better]
    pixels[..., :3] += cover[..., None] * (paint - pixels[..., :3])


class Paw:
    """A front leg of the cat. It bends in one smooth arc, like the leg of a soft toy,
    and the sole faces the thing that it touches."""

    unit = np.array([79.0, 74.0, 74.0])
    top, ankle, sole = 52.0, 13.0, 3.0

    def __init__(self, side, channels):
        ob = paw_control(side)
        self.side = side
        self.stiff = ob.get('stiff', False)
        self.moves = list(channels(ob.animation_data, 'location'))
        self.into = list(channels(ob.animation_data, 'delta_location'))
        self.power = [c for c in channels(ob.animation_data, 'scale') if c.array_index == 0]
        body = O['K · vienlaidus ķermenis']
        data, n = body.data, len(body.data.vertices)
        base = np.empty(n * 3)
        data.shape_keys.key_blocks[0].data.foreach_get('co', base)
        self.base = base.reshape(-1, 3)
        letter = 'R' if side > 0 else 'L'
        groups = {body.vertex_groups[letter + tail].index for tail in ('.forelegjoint0', '.forelegjoint1', '.front.paw')}
        whole = np.zeros(n)
        for v in data.vertices:
            whole[v.index] = sum(g.weight for g in v.groups if g.group in groups)
        whole = np.clip(whole, 0, 1) * (1 - coat(data))
        # Soft borders, so that the shoulder rolls and does not fold.
        self.on = whole > 0.004
        edges = np.empty(len(data.edges) * 2, int)
        data.edges.foreach_get('vertices', edges)
        edges = edges.reshape(-1, 2)
        near = np.zeros(n, bool)
        near[self.on] = True
        for _ in range(5):
            near[edges[near[edges].any(1)].ravel()] = True
        self.on = near
        index = np.full(n, -1)
        index[near] = np.arange(near.sum())
        self.edges = index[edges[near[edges].all(1)]]
        self.count = np.maximum(1, np.bincount(self.edges.ravel(), minlength=near.sum()))[:, None]
        self.rest = self.base[self.on] * self.unit
        share = whole[self.on][:, None]
        loose = np.clip((self.rest[:, 2:] - 24) / 8, 0, 1)
        for _ in range(14):
            share += (self.mean(share) - share) * 0.7 * loose
        self.share = share
        self.loose = loose * np.clip(4 * share * (1 - share) + 0.15, 0, 1)
        self.first, self.last = Vector((15.5 * side, -32.0, self.top)), Vector((11.0 * side, -33.0, self.ankle))
        self.line = (self.last - self.first).normalized()
        self.reach = (self.last - self.first).length
        # Where along the leg every vertex sits, and how far from its middle.
        self.along = (self.rest - np.array(self.first)) @ np.array(self.line)
        self.away = self.rest - np.array(self.first) - self.along[:, None] * np.array(self.line)
        self.key = data.shape_keys.key_blocks.get('Sniedziens') or body.shape_key_add(name='Sniedziens', from_mix=False)
        self.key.value = 1
        self.data = data

    def mean(self, values):
        a, b = self.edges.T
        total = np.zeros_like(values)
        for k in range(values.shape[1]):
            total[:, k] = np.bincount(a, values[b, k], len(values)) + np.bincount(b, values[a, k], len(values))
        return total / self.count

    def arc(self, start, end, out, into):
        """A curve from the shoulder to the ankle, as long as the leg. A leg that has to fold
        up close to the body gets a little shorter instead of bulging."""
        t = np.linspace(0, 1, 41)[:, None]

        def curve(k):
            p = [np.array(v) for v in (start, start + out * k, end - into * k, end)]
            line = (1 - t) ** 3 * p[0] + 3 * t * (1 - t) ** 2 * p[1] + 3 * t * t * (1 - t) * p[2] + t**3 * p[3]
            return line, np.linalg.norm(np.diff(line, axis=0), axis=1).sum()

        # The wrist needs some room to turn towards the thing that it touches.
        # A goal that is too far for that stays a little out of reach.
        least = 13.0
        while curve(least)[1] > 1.14 * self.reach:
            end = start + (end - start) * 0.97
        length = min(self.reach, max(0.76 * self.reach, 1.2 * (end - start).length))
        low, high = least, 34.0  # longer handles would fold a straight leg back on itself
        for _ in range(18):
            k = (low + high) / 2
            low, high = (k, high) if curve(k)[1] < length else (low, k)
        # Even steps, so that no part of the leg is squeezed or stretched.
        line, size = curve(low)
        gone = np.append(0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1)))
        return np.column_stack([np.interp(np.linspace(0, size, 41), gone, line[:, k]) for k in range(3)])

    def update(self, frame, delta):
        power = self.power[0].evaluate(frame) if self.power else 0
        if power < 0.002:
            return
        aim = Vector(np.array([c.evaluate(frame) for c in self.moves]) * self.unit)
        rest = self.last + self.line * (self.ankle - self.sole)
        goal = rest.lerp(aim, power)
        if self.stiff:
            # The leg turns in the shoulder as one piece, without any bend.
            turn = np.array(self.line.rotation_difference((goal - self.first).normalized()).to_matrix())
            change = ((self.rest - np.array(self.first)) @ turn.T + np.array(self.first) - self.rest) * self.share
            for _ in range(12):
                change += (self.mean(change) - change) * self.loose * 0.6
            delta[self.on] += change / self.unit
            return
        lift = smooth((goal - rest).length / 24)
        far = (goal - self.first).normalized()
        into = Vector([c.evaluate(frame) for c in self.into]) if self.into else Vector()
        # Without a surface to touch, the paw goes on along the leg with the toes a little lower.
        # The sole turns away from the viewer, so that the toes show.
        hang = (far * 0.3 + Vector((0, 0.6 * abs(far.x), -0.6))).normalized()
        into = hang.lerp(into.normalized(), smooth(power * 1.6 - 0.6)).normalized() if into.length > 0.1 else hang
        into = Quaternion().slerp(self.line.rotation_difference(into), lift) @ self.line
        end = goal - into * (self.ankle - self.sole)
        # The shoulder blade slides a little towards the goal.
        gap = end - self.first
        slide = gap.normalized() * min(8, max(0, gap.length - self.reach * 0.97)) * lift
        start = self.first + slide
        if (end - start).length > self.reach * 1.12:
            end = start + (end - start).normalized() * self.reach * 1.12
        out = Quaternion().slerp(self.line.rotation_difference((end - start).normalized()), 0.62) @ self.line
        points = self.arc(start, end, out, into)
        # Frames that slide along the curve without spinning.
        ways = [Vector(p).normalized() for p in np.gradient(points, axis=0)]
        q = self.line.rotation_difference(ways[0])
        turns = [q]
        for a, b in itertools.pairwise(ways):
            q = a.rotation_difference(b) @ q
            turns.append(q)
        # The toes go on in the direction of the reach, and forward when the sole is put down.
        flat = max(0.0, -into.z) ** 2
        up = (far + Vector((0, 0, 0.3))) * (1 - flat) + Vector((0.6 * far.x, -1, 0)) * flat
        up = (up - into * up.dot(into)).normalized()
        toes = turns[-1] @ Vector((0, -1, 0))
        toes = (toes - into * toes.dot(into)).normalized()
        twist = math.atan2(into.dot(toes.cross(up)), toes.dot(up))
        twist = max(-1.7, min(1.7, twist)) * lift
        frames = np.array([(Quaternion(way, twist * smooth(i / 34)) @ q).to_matrix() for i, (way, q) in enumerate(zip(ways, turns))])
        spot = np.clip(self.along / self.reach, 0, 1) * 40
        i = np.minimum(spot.astype(int), 39)
        f = (spot - i)[:, None]
        middle = points[i] * (1 - f) + points[i + 1] * f
        matrix = frames[i] * (1 - f[..., None]) + frames[i + 1] * f[..., None]
        over = self.along - np.clip(self.along, 0, self.reach)
        full = 1 + (0.34 + 1.2 * max(0, gap.length / self.reach - 1)) * lift * np.exp(-(((self.along - 11) / 13) ** 2))[:, None]
        soft = np.clip((self.along - 24) / 12, 0, 1)[:, None]
        full += 0.15 * lift * soft * soft * (3 - 2 * soft)
        offset = self.away * full + over[:, None] * full * np.array(self.line)
        moved = middle + np.einsum('nij,nj->ni', matrix, offset)
        change = (moved - self.rest) * self.share
        for _ in range(12):
            change += (self.mean(change) - change) * self.loose * 0.6
        delta[self.on] += change / self.unit


def ear_control(side):
    """How far a hand presses an ear of the cat down on its head, from 0 to 1."""
    name = f'K · Auss spiediens{side}'
    ob = O.get(name)
    if not ob:
        ob = bpy.data.objects.new(name, None)
        bpy.context.scene.collection.objects.link(ob)
        ob.scale = (0, 0, 0)
    return ob


class Ear:
    """An ear that folds sideways and back under a stroking hand."""

    def __init__(self, side, base, channels):
        ob = ear_control(side)
        self.power = [c for c in channels(ob.animation_data, 'scale') if c.array_index == 0]
        points = base * Paw.unit
        x, y, z = points[:, 0] * side, points[:, 1] + 42, points[:, 2]
        # The ear is what stands above the dome of the head, not the crown.
        above = z - (130.8 - 0.0085 * x * x - np.where(y < 0, 0.0135, 0.028) * y * y)
        self.on = (x > 11) & (z > 112) & (above > 0.5)
        self.points = points[self.on]
        rise = np.clip((above[self.on] - 0.5) / 8, 0, 1) * np.clip((x[self.on] - 11) / 6, 0, 1)
        self.share = (rise * rise * (3 - 2 * rise))[:, None]
        self.root = np.array((28.0 * side, -42.0, 123.0))
        self.axis = np.array((-0.55, 0.835 * side, 0.0))

    def update(self, frame, delta):
        power = self.power[0].evaluate(frame) if self.power else 0
        if power < 0.002:
            return
        angle = 1.5 * power * self.share
        r, c, z = self.points - self.root, np.cos(angle), np.sin(angle)
        turned = r * c + np.cross(self.axis, r) * z + self.axis * (r @ self.axis)[:, None] * (1 - c)
        delta[self.on] += (turned - r) / Paw.unit


class Paws:
    """Every part of the cat's coat that a contact moves, in one shape key."""

    def __init__(self, channels):
        self.legs = [Paw(s, channels) for s in (-1, 1)]
        self.legs += [Ear(s, self.legs[0].base, channels) for s in (-1, 1)]

    def update(self, frame):
        leg = self.legs[0]
        delta = np.zeros_like(leg.base)
        for one in self.legs:
            one.update(frame, delta)
        leg.key.data.foreach_set('co', (leg.base + delta).ravel())
        leg.data.update()


def carried(side):
    """How far the hooks of the older timelines already carry a front paw."""
    body = O['K · vienlaidus ķermenis']
    group = body.vertex_groups[('R' if side > 0 else 'L') + '.front.paw'].index
    picked = [v.index for v in body.data.vertices if any(g.group == group and g.weight > 0.9 for g in v.groups)]
    moved = body.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices
    return sum((moved[i].co - body.data.vertices[i].co for i in picked), Vector()) / len(picked)


def cat_reach(side, beats, hooked=False, stiff=False):
    """Key a paw of the cat: (frame, point on the stage or function, strength, where the sole faces)."""
    scene = bpy.context.scene
    ob = paw_control(side)
    ob['stiff'] = stiff
    for f in range(beats[0][0], beats[-1][0] + 1):
        scene.frame_set(f)
        a, b = next((p, q) for p, q in itertools.pairwise(beats) if p[0] <= f <= q[0])
        u = smooth((f - a[0]) / (b[0] - a[0]))
        spots = [paw_place(p[1](f) if callable(p[1]) else p[1]) for p in (a, b)]
        ob.location = spots[0].lerp(spots[1], u) - (carried(side) if hooked else Vector())
        ob.scale = (a[2] + (b[2] - a[2]) * u,) * 3
        ways = [direction(p[3]) if len(p) > 3 else Vector() for p in (a, b)]
        ob.delta_location = ways[0].lerp(ways[1], u)
        ob.keyframe_insert('delta_location', frame=f)
        ob.keyframe_insert('location', frame=f)
        ob.keyframe_insert('scale', frame=f)


def on(owner, *spot):
    """A place that travels with a control, as a function of the frame."""
    ob = O[owner] if owner in O else control(*owner.split(':'))
    return lambda f: ob.matrix_world @ Vector(spot)


def hanging(actor, side):
    """The arm at rest beside the body, below the edge of a bust."""
    top = control(actor, 'Sleeve' + str(side))
    drop = -138 if actor == 'A' else -126
    return lambda f: top.matrix_world.translation + Vector((16 * side, -22, drop))


def rest_pose(actor, side, frame):
    return (frame, hanging(actor, side), (0, -1, 0), (-side, 0, 0))


def pose_at(actor, side, frame):
    """The beat of the hand as the timeline already has it."""
    bpy.context.scene.frame_set(frame)
    world = control(actor, 'Palma' + str(side)).matrix_world
    turn = world.to_quaternion()
    thumb, palm = turn @ Vector((0, -1, 0)), turn @ Vector((-side, 0, 0))
    return frame, world.translation + fist(side, thumb, palm, 4), thumb, palm


def hello(up, swings, down, x=51):
    """Mija waves with her outer hand. The elbow hangs beside the body and only
    the forearm swings around it. Swings are (frame, degrees outwards)."""
    lift = on('M:pleci', x + 3, -84, -26), (0, 0.35, 0.94), (-1, 0, 0)
    beats = [(up, *lift)]
    for frame, turn in swings:
        a = math.radians(turn)
        spot = on('M:pleci', x + 78 * math.sin(a), -50, -52 + 76 * math.cos(a))
        beats.append((frame, spot, (-math.cos(a), 0, math.sin(a)), (0, -1, 0)))
    return [*beats, (down, *lift)]


def push(ob, axis, keys):
    """Replace one channel of a prop: (frame, value), eased."""
    scene = bpy.context.scene
    values = []
    for f in range(keys[0][0], keys[-1][0] + 1):
        a, b = next((p, q) for p, q in itertools.pairwise(keys) if p[0] <= f <= q[0])
        values.append((f, a[1] + (b[1] - a[1]) * smooth((f - a[0]) / (b[0] - a[0]))))
    for f, v in values:
        scene.frame_set(f)
        place = ob.location.copy()
        place[axis] = v
        ob.location = place
        ob.keyframe_insert('location', index=axis, frame=f)


def swivel(actor, keys, follow=0.75):
    """Turn a body towards something: (frame, degrees). The outer shoulder comes forward
    and the head keeps most of its own aim."""
    scene = bpy.context.scene
    root, head = control(actor, 'pozīcija'), control(actor, 'galva')
    for f in range(keys[0][0], keys[-1][0] + 1):
        a, b = next((p, q) for p, q in itertools.pairwise(keys) if p[0] <= f <= q[0])
        angle = math.radians(a[1] + (b[1] - a[1]) * smooth((f - a[0]) / (b[0] - a[0])))
        root.delta_rotation_euler.z, head.delta_rotation_euler.z = angle, -follow * angle
        root.keyframe_insert('delta_rotation_euler', frame=f)
        head.keyframe_insert('delta_rotation_euler', frame=f)
    scene.frame_set(scene.frame_start)


def shift(actor, axis, keys):
    """Move a whole figure a little along one axis: (frame, distance)."""
    root = control(actor, 'pozīcija')
    for f in range(keys[0][0], keys[-1][0] + 1):
        a, b = next((p, q) for p, q in itertools.pairwise(keys) if p[0] <= f <= q[0])
        root.delta_location[axis] = a[1] + (b[1] - a[1]) * smooth((f - a[0]) / (b[0] - a[0]))
        root.keyframe_insert('delta_location', index=axis, frame=f)


def busts():
    """Glances and close-ups. A hand answers every look."""
    toward, down = (0, -1, 0), (0, 0, -1)
    # On its way up from the lap a hand passes in front of the body with the thumb on top.
    raised = lambda actor, side, f: (f, on(actor + ':pleci', 58 * side, -72, -84), (0, -0.3, 1), (-side, 0, 0))
    # "Vēl vienu?" "Sarunāts!" They turn to each other and clap on it with their outer hands,
    # because the palm of an inner hand cannot look sideways, away from its own body.
    swivel('A', [(145, 0), (154, 0), (170, 26), (200, 26), (218, 0), (236, 0)], 1)
    swivel('M', [(145, 0), (164, 0), (181, -26), (202, -24), (222, 0), (235, 0)], 1)
    his, hers = ((0, 1, 0), (1, 0, 0)), ((0, 1, 0), (-1, 0, 0))
    reach('A', -1, [
        rest_pose('A', -1, 152), raised('A', -1, 161), (170, (-30, -84, -78), *his), (184, (-34, -84, -80), *his),
        (191, (-7, -84, -70), *his), (197, (-7, -84, -70), *his), (206, (-22, -78, -64), *his),
        rest_pose('A', -1, 226), rest_pose('A', -1, 236),
    ], (-0.7, 0.3, -1), touch=True)
    reach('M', 1, [
        rest_pose('M', 1, 165), raised('M', 1, 174), (183, (38, -84, -74), *hers), (191, (3, -84, -70), *hers),
        (197, (3, -84, -70), *hers), (206, (18, -78, -64), *hers), rest_pose('M', 1, 224), rest_pose('M', 1, 236),
    ], (0.7, 0.3, -1), touch=True)
    # Afterwards the arm hangs away from the body, or the shoulder of the sleeve shows at her neck.
    ELBOWS['M', -1] = lambda f: (-1, 0.4, -0.2) if 208 < f < 527 else None
    # Mija turns to Maple and strokes her cheek with the outer hand, so no sleeve hides a face.
    swivel('M', [(236, 0), (256, 0), (270, -38), (314, -36), (330, 0), (346, 0)], 1)
    swivel('D', [(236, 0), (262, 0), (274, -30), (308, -28), (320, 0), (346, 0)], 0)
    cheek = (0.31, 0.885, -0.255), (-0.9, 0.2, -0.4)
    ear = lambda z, away=0: on('D:galva', 36 + away, -6, z)
    reach('M', 1, [
        rest_pose('M', 1, 256), raised('M', 1, 262), (268, ear(-34, 20), *cheek), (277, ear(-6), *cheek), (287, ear(-26), *cheek),
        (293, ear(-12, 7), *cheek), (299, ear(-6), *cheek), (309, ear(-22), *cheek), (315, ear(-26, 18), *cheek),
        raised('M', 1, 322), rest_pose('M', 1, 330), rest_pose('M', 1, 331),
    ], (0.4, -0.2, -1), touch=True)
    # Alekss scratches the cat below the chin.
    scratch = [(372 + 5 * k, on('K:galva', -6 + 5 * (k % 2), -34, -33 + 2 * (k % 2)), (0.1, 1, -0.3), (-0.2, 0.35, 1)) for k in range(8)]
    reach('A', 1, [
        rest_pose('A', 1, 346), (364, on('K:galva', -20, -38, -52), (0.1, 1, -0.3), (-0.2, 0.3, 1)), *scratch,
        (416, on('K:galva', -26, -40, -56), (0.1, 1, -0.3), (-0.2, 0.3, 1)), rest_pose('A', 1, 427),
    ], (-0.3, -0.2, -1), touch=True)
    ELBOWS['A', 1] = lambda f: (0.5, 0.4, -0.8) if 346 < f < 427 else None
    # And strokes Maple, who tilts her head into it. He turns to her and uses the outer hand.
    shift('A', 0, [(427, 0), (428, -14), (526, -14), (527, 0)])
    swivel('A', [(427, 0), (462, 0), (478, 38), (526, 36)], 0.35)
    cheek = (-0.31, 0.885, -0.255), (0.9, 0.2, -0.4)
    near = lambda z, away=0: on('D:galva', -36 - away, -6, z)
    reach('A', -1, [
        rest_pose('A', -1, 462), raised('A', -1, 469), (477, near(-18, 16), *cheek), (487, near(12), *cheek), (497, near(-8), *cheek),
        (503, near(6, 7), *cheek), (509, near(10), *cheek), (519, near(-6), *cheek), (526, near(8), *cheek),
    ], (-0.4, -0.2, -1), touch=True)
    # The table: Mija pats it, two paws appear on the edge, one lands on her hand.
    top = -61
    aside, flat = (-0.4, 0.9, 0), (0, 0, -1)  # her outer hand lies along the edge, clear of her chin
    shift('M', 2, [(526, 0), (541, 0), (549, 11), (568, 11), (580, 0), (631, 0)])  # her chin stays above the hand
    swivel('M', [(526, 0), (527, -34), (612, -34), (631, -26)], 1)
    reach('M', 1, [
        (527, (16, -92, top + 4), aside, flat), (546, (-6, -86, top + 4), aside, flat),
        (550, (-8, -86, top + 10), aside, flat), (554, (-9, -86, top + 4), aside, flat),
        (558, (-9, -86, top + 10), aside, flat), (562, (-9, -86, top + 4), aside, flat),
        (608, (-9, -86, top + 4), aside, flat), (631, (14, -92, top + 4), aside, flat),
    ], (0.6, -0.1, -1), touch=True)
    for s, x in ((-1, -84), (1, -31)):
        low, edge = (x, -84, top - 1), (x, -86, top + 2)
        beats = [(527, low, 0), (546, low, 0), (556, low, 1)]
        if s > 0:
            beats += [(572, low, 1), (577, (-20, -80, top + 22), 1), (583, (-14, -82, top + 10), 1), (600, (-14, -82, top + 10), 1), (606, edge, 1)]
        else:
            beats += [(572, low, 1), (580, edge, 1)]
        cat_reach(s, [(*beat, down) for beat in [*beats, (608, edge, 1), (616, low, 0), (631, low, 0)]])


def daily():
    # A selfie: the near arm of Alekss holds the camera, Mija waves into it.
    reach('A', -1, [
        (116, (-134, -112, -96), (0, 0, 1), (0.3, -1, 0)), (170, (-136, -112, -92), (0, 0, 1), (0.3, -1, 0)),
        (235, (-138, -112, -96), (0, 0, 1), (0.3, -1, 0)),
    ], (-0.8, 0, -1), touch=True)
    reach('A', 1, [rest_pose('A', 1, 116), rest_pose('A', 1, 235)])
    # The hand is down again before she makes room for the cat.
    reach('M', 1, [
        rest_pose('M', 1, 116), *hello(126, [(133, 11), (137, -5), (142, 9), (147, -6)], 154), rest_pose('M', 1, 164), rest_pose('M', 1, 235),
    ], (0.3, 0.1, -1), touch=True)
    reach('A', -1, [rest_pose('A', -1, 236), rest_pose('A', -1, 355)])
    # Breakfast: he presses the lever down, and only then the toast flies.
    O['Brokastis'].delta_location.y = 46
    # Maple sits on the table, not in it.
    seat = control('D', 'pozīcija')
    for f, z in ((235, 0), (236, 12)):
        seat.delta_location.z = z
        seat.keyframe_insert('delta_location', frame=f)
    push(O['Svira'], 2, [(236, 45), (244, 45), (252, 13), (254, 12), (259, 12)])
    push(O['Grauzdiņa lidojums'], 2, [(236, 56), (244, 56), (252, 30), (254, 28), (259, 28)])
    knob = O['Svira.001']
    ELBOWS['A', 1] = lambda f: (0.6, 0.4, 0.8) if 235 < f < 260 else None
    # He stands over the toaster, puts his weight on the lever and jumps back from the toast.
    shift('A', 2, [(235, 0), (236, 6), (244, 6), (252, -4), (258, 0), (274, 0), (355, 0)])
    flat = (-0.85, -0.5, 0), (0, 0, -1)
    above = lambda f: knob.matrix_world.translation + Vector((1, 0, 5))
    reach('A', 1, [
        (236, lambda f: above(f) + Vector((3, 0, 9)), *flat), (244, above, *flat), (253, above, *flat),
        (257, above, *flat),
        (264, on('A:pleci', 82, -58, 34), (-1, 0, 0.1), (0, -1, 0)), (274, on('A:pleci', 82, -58, 30), (-1, 0, 0.1), (0, -1, 0)), rest_pose('A', 1, 288), rest_pose('A', 1, 355),
    ], (-0.3, 0, -1), touch=True)


def morning():
    """The cat presses the snooze button with a paw, not with its chin."""
    button = O['Snaudas poga']
    press = lambda f: button.matrix_world.translation + Vector((11, -8, 8))
    lift = lambda f: button.matrix_world.translation + Vector((34, -12, 34))
    # The head stays up and watches the paw. First of all, because paws aim from the body.
    root = control('K', 'pozīcija')
    for f, z in [(129, 0), (156, 0), (167, 19), (207, 19), (222, 0)]:
        root.delta_location.z = z
        root.keyframe_insert('delta_location', frame=f)
    down = (0.25, 0, -1)
    cat_reach(1, [
        (129, lift, 0, down), (160, lift, 0, down), (169, lift, 1, down), (175, press, 1, down), (181, press, 1, down), (188, lift, 1, down),
        (194, lift, 1, down), (199, press, 1, down), (207, press, 1, down), (218, press, 0, down), (252, lift, 0, down),
    ], hooked=True)


def jokes():
    # He switches on the fan himself.
    # The fingers point ahead and a little outwards, like the forearm behind them.
    switch, flat = (-133, -104, 14), ((0.9, -0.42, 0), (0, 0, -1))
    reach('A', -1, [
        rest_pose('A', -1, 139), (145, (-128, -100, 28), *flat), (148, switch, *flat),
        (152, switch, *flat), (162, (-116, -92, 34), *flat), rest_pose('A', -1, 178),
    ], (-0.6, 0, -1), touch=True)
    bald = lambda x, z: on('A:galva', x, -30, z + 5)
    # The hand goes up past the outside of the shoulder, on the side away from Maple.
    aside = on('A:pleci', -84, -50, 24), (0, 0.9, 0.4), (1, -0.1, 0)
    ELBOWS['A', -1] = lambda f: (-0.75, -0.7, -0.1) if f > 205 else (-0.6, 0.3, 0.8) if f < 180 else None
    scalp = (0, 1, 0.1), (0.8, 0.1, -0.6)
    reach('A', -1, [
        rest_pose('A', -1, 178), rest_pose('A', -1, 208), (220, *aside), (230, bald(-41, 58), *scalp), (235, bald(-33, 69), *scalp),
        (242, bald(-42, 56), *scalp), (249, bald(-32, 70), *scalp), (258, *aside), rest_pose('A', -1, 269), rest_pose('A', -1, 272),
    ], (-0.75, -0.7, -0.1), touch=True)
    reach('A', 1, [rest_pose('A', 1, 139), rest_pose('A', 1, 272)])
    # Both hands on the mug, and the mug goes up to the lips.
    mug = O['Zemeņu kokteilis.001']
    keys = [(273, 0), (340, 0), (352, 1), (364, 1), (374, 0), (408, 0)]
    root = control('M', 'pozīcija')
    for f in range(273, 409):
        a, b = next((p, q) for p, q in itertools.pairwise(keys) if p[0] <= f <= q[0])
        u = a[1] + (b[1] - a[1]) * smooth((f - a[0]) / (b[0] - a[0]))
        mug.location.z, mug.rotation_euler.x = 17 * u, 0.3 * u
        mug.keyframe_insert('location', frame=f)
        mug.keyframe_insert('rotation_euler', frame=f)
        root.delta_location.z = 20 * u
        root.keyframe_insert('delta_location', frame=f)
    # The elbow stays behind the table and does not stick out past its end.
    ELBOWS['M', 1] = lambda f: (-0.1, 0.55, -0.8) if f >= 273 else None
    ear = on('Zemeņu kokteilis.001', 34, -2, 28)
    wall = on('Zemeņu kokteilis.001', -20, -8, 26)
    reach('M', 1, [(273, ear, (0, 0, 1), (-1, 0, 0)), (408, ear, (0, 0, 1), (-1, 0, 0))], (1, 0.2, -0.8))
    reach('M', -1, [(273, wall, (0, 0.2, 1), (1, 0.1, 0)), (408, wall, (0, 0.2, 1), (1, 0.1, 0))], (-1, 0.2, -0.8), touch=True)


def playtime():
    """The cat pushes a ball over to Maple with a straight front leg, and Mija waves."""
    first, last = pose_at('M', 1, 226), pose_at('M', 1, 304)
    swings = [(245, 20), (250, -3), (256, 18), (263, 0), (271, 15), (281, 5)]
    reach('M', 1, [first, *hello(236, swings, 291, 58), last], (0.3, 0.1, -1), touch=True)
    # Give me five! He waits with the free hand on his hip. Her free arm swings back as she
    # reaches over, and then she pulls down a happy fist.
    hip = (0, -0.4, 0.92), (1, 0, 0)
    reach('A', -1, [
        pose_at('A', -1, 106), (118, on('A:pleci', -52, -10, -103), *hip), (147, on('A:pleci', -52, -10, -103), *hip),
        pose_at('A', -1, 160),
    ], (-1, 0.6, -0.2), touch=True)
    along, fist_ = ((0, -1, 0.1), (-1, 0, 0)), ((0, -0.3, 1), (-1, 0, 0))
    reach('M', 1, [
        pose_at('M', 1, 126), (142, on('M:pleci', 50, 26, -126), *along), (148, on('M:pleci', 52, 10, -124), *along),
        (155, on('M:pleci', 54, -70, -44), *fist_), (159, on('M:pleci', 52, -48, -76), *fist_), (163, on('M:pleci', 54, -60, -62), *fist_),
        (167, on('M:pleci', 52, -48, -76), *fist_), (172, on('M:pleci', 52, -48, -74), *fist_), pose_at('M', 1, 186),
    ], (0.4, 0.9, -0.5))
    # She waves to us with one hand and keeps the other on her hip.
    reach('M', -1, [
        pose_at('M', -1, 214), (229, on('M:pleci', -44, -10, -88), *hip), (283, on('M:pleci', -44, -10, -88), *hip),
        pose_at('M', -1, 298),
    ], (-1, 0.6, -0.2), touch=True)
    # He asks for a paw with one hand. The other lies on the table and pats it: come on!
    flat = (-0.9, -0.45, 0), (0, 0, -1)
    reach('A', 1, [
        (frame, (x, y, 352 + up), *flat) for frame, x, y, up in (
            (425, -6, -72, 0), (432, -6, -72, 0), (436, -6, -72, 12), (440, -4, -73, 0), (444, -4, -73, 7), (448, -3, -73, 0),
            (478, -15, -66, 0), (500, -15, -66, 0), (516, -5, -73, 0), (542, -6, -72, 0))
    ], (0.5, 0.5, -0.6), touch=True)
    # While one hand strokes the cat, the other lies on the table. It slides closer with the
    # stroke and pats the table once when she asks for more.
    flat = (0.9, -0.45, 0), (0, 0, -1)
    reach('M', -1, [
        (frame, (x, y, 264 + up), *flat) for frame, x, y, up in (
            (543, 24, -64, 0), (556, 24, -64, 0), (572, 14, -72, 0), (592, 16, -70, 0), (606, 25, -62, 0), (614, 25, -62, 0),
            (619, 23, -64, 13), (623, 22, -66, 0), (627, 22, -66, 9), (631, 22, -66, 0), (648, 18, -68, 0), (660, 20, -66, 0))
    ], (-0.5, 0.5, -0.6), touch=True)
    scene = bpy.context.scene
    ball, shadow = O['Bumba'], O['Ēna · B']
    # The cat sits turned towards Maple, so that the leg swings forward and not out to the side.
    root, head = control('K', 'pozīcija'), control('K', 'galva')
    for f, angle in ((1, 32), (102, 32), (103, 0)):
        root.delta_rotation_euler.z = math.radians(angle)
        root.keyframe_insert('delta_rotation_euler', index=2, frame=f)
    # The nose follows the ball down.
    for f, down, side in ((1, 0, -8), (12, 0, -14), (20, 9, -27), (40, 10, -29), (48, 5, -26), (60, 0, -24), (102, 0, -22)):
        head.delta_rotation_euler = (math.radians(down), 0, math.radians(side))
        head.keyframe_insert('delta_rotation_euler', frame=f)
    scene.frame_set(38)
    coat_at = O['K · vienlaidus ķermenis'].matrix_world
    shoulder = coat_at @ Vector((15.5 / 79, -32 / 74, Paw.top / 74))
    foot = coat_at @ Vector((11 / 79, -33 / 74, Paw.sole / 74))
    # Only the shoulder turns: the whole leg swings like a pendulum.
    ahead, length = Vector((0.86, -0.51, 0)), (foot - shoulder).length
    swing = lambda angle: shoulder + length * (math.sin(math.radians(angle)) * ahead - math.cos(math.radians(angle)) * Vector((0, 0, 1)))
    cat_reach(1, [
        (1, foot, 0), (29, foot, 0), (35, swing(-9), 1), (40, swing(17), 1), (43, swing(35), 1), (45, swing(37), 1), (54, foot, 1), (56, foot, 0), (102, foot, 0),
    ], stiff=True)
    start = shoulder + ahead * (length * math.sin(math.radians(17)) + 22)

    def path(f):
        """It drops beside the cat, hops twice, lies still, and rolls away with the push."""
        for a, b, x0, x1, high in ((1, 16, 22, 10, None), (16, 25, 10, 3, 30), (25, 31, 3, 0, 8)):
            if f <= b:
                u = (f - a) / (b - a)
                z = 14 + 156 * (1 - u * u) if high is None else 14 + 4 * high * u * (1 - u)
                return start.x + x0 + (x1 - x0) * u, z
        if f <= 40:
            return start.x, 14
        u = min(1, (f - 40) / 30)
        return start.x + (34 - start.x) * (1 - (1 - u) ** 2.4) - 2 * smooth((f - 70) / 10), 14

    last_x, angle = path(1)[0], 0.0
    for f in range(1, 103):
        x, z = path(f)
        angle += (x - last_x) / 14
        last_x = x
        y = max(-70, start.y - 0.59 * max(0, x - start.x)) if f > 40 else start.y
        ball.location, ball.rotation_euler = (x, y, z), (0.35, angle, 0)
        shadow.location.x = x
        for ob, name in ((ball, 'location'), (ball, 'rotation_euler'), (shadow, 'location')):
            ob.keyframe_insert(name, frame=f)



STAGES = {
    'Tēli un kustība': (busts, 'AM'),
    'Ikdienas ainas': (daily, 'AM'),
    'Vēl piecas minūtes': (morning, ''),
    'Klusie joki': (jokes, 'AM'),
    'Pilnā augumā un ikdienas ainas': (playtime, ''),
}


def act():
    """Arms and gestures for the timelines that were staged without them."""
    scene = bpy.context.scene
    if scene.name not in STAGES:
        return
    play, cast = STAGES[scene.name]
    for actor in cast:
        add_arms(actor)
    play()
