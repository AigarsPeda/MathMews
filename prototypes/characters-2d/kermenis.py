"""What a human body can do, as numbers. Plain Python: no Blender, no packages.

`python3 kermenis.py` tests the rules on poses whose answer is known. Every frame of a
scene goes through the same rules before anything is rendered:

    node prototypes/characters-2d/parbaudi-kustibas.cjs namins kalns

A joint is judged together with its neighbours, because they share bones and tendons.
The sources of the numbers are in `references/kermenis.md`.

Axes of the chest and of the pelvis: x to the left of the person, y backwards, z up.
"""

import math
from collections import namedtuple

Arm = namedtuple('Arm', 'side shoulder elbow wrist thumb palm grip')  # grip 0 open, 1 fist
Leg = namedtuple('Leg', 'side hip knee ankle toes')  # toes: direction of the foot
Head = namedtuple('Head', 'face crown')  # directions, in the axes of the chest
Trunk = namedtuple('Trunk', 'front up')  # directions of the chest, in the axes of the pelvis
Fingers = namedtuple('Fingers', 'curl')  # all joints of a finger together, + into the palm
Inside = namedtuple('Inside', 'what depth')  # how deep a hand is in something, in % of its size
Grip = namedtuple('Grip', 'gap')  # from the closed fingers to the nearest thing
Stance = namedtuple('Stance', 'feet weight up')  # both soles (x, y, z), the middle of the weight, leg length
Fault = namedtuple('Fault', 'rule amount limit')


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def plus(a, b, k=1.0):
    return tuple(x + k * y for x, y in zip(a, b))


def unit(a):
    size = math.sqrt(dot(a, a)) or 1.0
    return tuple(x / size for x in a)


def flat(a, axis):
    """The part of a direction that is square to an axis."""
    return plus(a, axis, -dot(a, axis))


def angle(a, b):
    return math.degrees(math.acos(max(-1.0, min(1.0, dot(unit(a), unit(b))))))


def sine(x):
    return math.degrees(math.asin(max(-1.0, min(1.0, x))))


def mix(a, b, k):
    return a + (b - a) * max(0.0, min(1.0, k))


# ------------------------------------------------------------------ largest angles
# Mean of healthy adults (CDC, 20-44 years, the larger of the two sexes; the rest from
# the table of Luttgens and Hamilton), and what daily life asks for.
ELBOW = 150
PALM_DOWN, PALM_UP = 82, 91
WRIST_MOST = (80, 70, 38, 20)  # to the palm, to the back, to the little finger, to the thumb
WRIST_EASY = (54, 60, 35, 17)
FINGERS, FINGERS_BACK = 90 + 104 + 80, 26  # the three joints of a finger together
NECK_MOST = (60, 75, 80, 45)  # nod, look up, turn, tilt
TRUNK_MOST = (50, 25, 30, 25)  # bend, arch, turn, lean: the spine alone
HIP = dict(ahead=134, back=30, out=40, across=20)
KNEE, KNEE_BACK = 142, 5
ANKLE_UP, ANKLE_DOWN = 30, 62


# ------------------------------------------------------------------ arm and hand
def arm_angles(arm):
    """raised   upper arm away from hanging: 0 hangs, 90 level, 180 straight up
    forward  heading of a raised arm: 0 out to the side, 90 ahead, 180 across, -90 behind
    turned   upper arm about its own axis: + inwards, - outwards, 0 when the arm hangs with
             the elbow bent and the forearm straight ahead
    bent     elbow: 0 straight
    rolled   forearm: 0 thumb up, + palm down, - palm up
    folded   wrist: + towards the palm, - towards the back of the hand
    aside    wrist: + towards the little finger, - towards the thumb"""
    s = arm.side
    upper, fore = unit(plus(arm.elbow, arm.shoulder, -1)), unit(plus(arm.wrist, arm.elbow, -1))
    raised = angle(upper, (0, 0, -1))
    forward = math.degrees(math.atan2(-upper[1], s * upper[0]))
    # "Straight ahead" carried along with the upper arm from hanging to where it is.
    c, k = -upper[2], cross((0, 0, -1), upper)
    front = (0, -1, 0)
    ahead = plus(plus(front, cross(k, front)), cross(k, cross(k, front)), 1 / max(0.05, 1 + c))
    turned = math.degrees(math.atan2(dot(cross(ahead, fore), upper) * s, dot(ahead, flat(fore, upper))))
    # Ahead of the body the same turn of the shoulder shows up to a quarter turn later.
    turned -= math.sin(math.radians(min(raised, 90))) * max(0.0, min(110.0, forward))
    turned = (turned + 180) % 360 - 180
    thumb, palm = unit(arm.thumb), unit(arm.palm)
    fingers = cross(palm, thumb) if s < 0 else cross(thumb, palm)
    middle, held = plus((0, 0, 0), flat(upper, fore), -1), flat(thumb, fore)
    return dict(
        raised=raised,
        forward=forward,
        turned=turned,
        bent=angle(upper, fore),
        rolled=math.degrees(math.atan2(dot(cross(middle, held), fore) * s, dot(middle, held))),
        folded=-math.degrees(math.atan2(dot(fore, palm), dot(fore, fingers))),
        aside=sine(dot(fore, thumb)),
    )


def wrist_use(folded, aside, most, grip=0.0):
    """Share of the reach of a wrist: 1 is the edge. Folding uses up the sideways reach and
    the other way round. A closed fist folds less to the palm and to the little finger."""
    palm, back, little, thumb = most
    palm, little = palm * mix(1, 0.7, grip), little * mix(1, 0.85, grip)
    return math.hypot(folded / (palm if folded > 0 else back), aside / (little if aside > 0 else thumb))


def arm_faults(arm):
    a = arm_angles(arm)
    bent, raised = a['bent'], a['raised']
    yield 'elbow folds too far', bent, ELBOW
    if bent > 15:  # a straight arm has no direction of its bend
        # Across the belly or out to the side, never behind the back. Overhead the shoulder
        # blade joins in, and the turn cannot be told apart from the lift.
        level = math.sin(math.radians(min(raised, 90)))
        if raised < 130:
            yield 'elbow bends backwards', a['turned'], mix(110, 90, level)
            yield 'elbow bends backwards', -a['turned'], mix(80, 105, level)
        # The more the elbow is bent, the less the palm turns down and the more it turns up.
        # In a nearly straight arm the shoulder turns the hand as well.
        loose = 15 + mix(60, 0, (bent - 15) / 40)
        yield 'palm turned down too far', a['rolled'], mix(PALM_DOWN + 4, PALM_DOWN - 6, bent / 140) + loose
        yield 'palm turned up too far', -a['rolled'], mix(PALM_UP - 8, PALM_UP + 3, bent / 140) + loose
    if 35 < raised < 110 and a['forward'] < -35:
        yield 'arm behind the back', raised, 57
    worst = 100 * wrist_use(a['folded'], a['aside'], WRIST_MOST, arm.grip)
    yield 'wrist breaks', worst, 100
    if worst <= 100:
        yield 'wrist strained', 100 * wrist_use(a['folded'], a['aside'], WRIST_EASY, arm.grip), 104


# ------------------------------------------------------------------ head and spine
def head_angles(head):
    """nod + down - up, turn + to the left, tilt + to the left shoulder, against the chest."""
    face, crown = unit(head.face), unit(head.crown)
    turn = math.degrees(math.atan2(face[0], -face[1]))
    side = unit((math.cos(math.radians(turn)), math.sin(math.radians(turn)), 0))
    return dict(nod=-sine(face[2]), turn=turn, tilt=sine(dot(crown, side)))


def share(value, plus_, minus):
    return value / (plus_ if value > 0 else minus)


def head_faults(head):
    a = head_angles(head)
    down, up, turn, tilt = NECK_MOST
    yield 'neck past its reach', 100 * math.hypot(share(a['nod'], down, up), a['turn'] / turn, a['tilt'] / tilt), 100


def trunk_faults(trunk):
    front, top = unit(trunk.front), unit(trunk.up)
    bend, lean = math.degrees(math.atan2(-top[1], top[2])), sine(top[0])
    turn = math.degrees(math.atan2(front[0], -front[1]))
    # The hips fold as well when somebody leans forward on straight legs, up to a right angle.
    down, back, around, aside = TRUNK_MOST
    yield 'spine past its reach', 100 * math.hypot(share(bend, down + 85, back), turn / around, lean / aside), 100


# ------------------------------------------------------------------ legs
def leg_angles(leg):
    """hip: + ahead, - back. out: + away from the other leg. knee: 0 straight, + heel to the
    seat, - the wrong way. ankle: + toes up, - toes down, 0 when the foot is square to the shin."""
    s = leg.side
    thigh, shin = unit(plus(leg.knee, leg.hip, -1)), unit(plus(leg.ankle, leg.knee, -1))
    hip = math.degrees(math.atan2(-thigh[1], -thigh[2]))
    bent = angle(thigh, shin)
    # A knee is a hinge. Its axis runs across the leg like the axis of the ankle.
    axis, fold = unit(cross(leg.toes, shin)), cross(thigh, shin)
    knee = bent if dot(fold, axis) >= 0 else -bent
    off = angle(fold, axis) if bent > 15 else 0
    return dict(hip=hip, out=sine(s * thigh[0]), knee=knee, sideways=min(off, 180 - off), ankle=angle(shin, leg.toes) - 90)


def leg_faults(leg):
    a = leg_angles(leg)
    yield 'leg swings too far ahead', a['hip'], HIP['ahead']
    yield 'leg swings too far back', -a['hip'], HIP['back']
    # A raised thigh turns out more easily than a standing one.
    yield 'legs apart too far', a['out'], HIP['out'] + 0.3 * max(0, a['hip'])
    yield 'leg crosses too far', -a['out'], HIP['across']
    yield 'knee folds too far', a['knee'], KNEE
    yield 'knee bends the wrong way', -a['knee'], KNEE_BACK
    yield 'knee bends sideways', a['sideways'], 35  # a bent shin turns by about 30 degrees
    # The hamstrings: a thigh at a right angle keeps the knee bent by about 20 degrees.
    if a['hip'] > 80:
        yield 'straight leg too high', 2 * (a['hip'] - 80) - a['knee'], 5
    yield 'toes too high', a['ankle'], ANKLE_UP + 5
    yield 'toes too low', -a['ankle'], ANKLE_DOWN + 5


# ------------------------------------------------------------------ hands, contact and balance
def finger_faults(fingers):
    yield 'fingers fold too far', fingers.curl, FINGERS
    yield 'fingers bend backwards', -fingers.curl, FINGERS_BACK


def inside_faults(near):
    yield 'inside the ' + near.what, near.depth, 14  # cloth and hair give way a little


def grip_faults(grip):
    yield 'closed hand holds nothing', grip.gap, 5


def stance_faults(stance):
    """The weight of somebody who stands is above the feet. On the way from one foot to the
    other it is somewhere between them."""
    low = min(p[2] for p in stance.feet)
    down = [p for p in stance.feet if p[2] < low + 0.03 * stance.up]
    for rule, feet in (('falls over', stance.feet), ('one leg does not carry the weight', down)):
        for i in (0, 1):
            values = [p[i] for p in feet]
            reach = (10, 20)[i]  # half a shoe across, its length ahead, in % of a leg
            beyond = max(min(values) - stance.weight[i], stance.weight[i] - max(values))
            yield rule, 100 * beyond / stance.up, reach


SLACK = 1.06  # people differ, and nobody sees two degrees
KINDS = {
    Arm: arm_faults, Leg: leg_faults, Head: head_faults, Trunk: trunk_faults,
    Fingers: finger_faults, Inside: inside_faults, Grip: grip_faults,
    Stance: stance_faults,
}  # fmt: skip


def faults(part):
    """Everything in one frame that a real body could not do."""
    return [Fault(*row) for row in KINDS[type(part)](part) if row[1] > SLACK * row[2]]


# ------------------------------------------------------------------ whole clips
# A pose at the edge of comfort, or a step, may pass in this many frames.
QUICK = {'wrist strained': 5, 'falls over': 3, 'one leg does not carry the weight': 14, 'foot slides': 3}
SPEED = {'elbow jumps': 26, 'wrist snaps': 40, 'head jumps': 22, 'knee jumps': 40, 'foot slides': 1.4}  # degrees, or % of a leg, in one frame


def steps(a, b):
    """What changes between two frames, in degrees."""
    if isinstance(a, Arm):
        yield 'elbow jumps', angle(plus(a.elbow, a.shoulder, -1), plus(b.elbow, b.shoulder, -1))
        p, q = arm_angles(a), arm_angles(b)
        yield 'wrist snaps', math.hypot(p['folded'] - q['folded'], p['aside'] - q['aside'])
    elif isinstance(a, Head):
        yield 'head jumps', max(angle(a.face, b.face), angle(a.crown, b.crown))
    elif isinstance(a, Leg):
        yield 'knee jumps', abs(leg_angles(a)['knee'] - leg_angles(b)['knee'])
    elif isinstance(a, Stance):
        # The foot that carries the weight stays where it is.
        moved = []
        low = min(p[2] for p in b.feet)
        for p, q in zip(a.feet, b.feet):
            if q[2] < low + 0.01 * b.up and abs(p[2] - q[2]) < 0.003 * b.up:
                moved.append(100 * math.hypot(p[0] - q[0], p[1] - q[1]) / b.up)
        yield 'foot slides', min(moved, default=0)


def runs(rows):
    """[(frame, ...)] -> stretches of frames without a gap."""
    out = []
    for row in rows:
        if out and row[0] == out[-1][-1][0] + 1:
            out[-1].append(row)
        else:
            out.append([row])
    return out


def tell(part):
    """The angles of a pose in a few words."""
    names = {Arm: arm_angles, Leg: leg_angles, Head: head_angles}.get(type(part))
    return ' '.join(f'{name} {value:.0f}' for name, value in names(part).items()) if names else ''


def judge(track):
    """track: [(frame, part)]. Gives (rule, first, last, worst frame, amount, limit)."""
    rows, last = {}, None
    for f, part in track:
        for x in faults(part):
            rows.setdefault(x.rule, []).append((f, x.amount, x.limit))
        if last and f == last[0] + 1:
            for name, size in steps(last[1], part):
                if size > SPEED[name]:
                    rows.setdefault(name, []).append((f, size, SPEED[name]))
        last = (f, part)
    out = []
    for name, row in rows.items():
        for run in runs(row):
            if len(run) > QUICK.get(name, 0):
                f, amount, limit = max(run, key=lambda r: r[1] - r[2])
                out.append((name, run[0][0], run[-1][0], f, amount, limit))
    return sorted(out, key=lambda r: r[1])


# ------------------------------------------------------------------ poses with a known answer
OUT, IN, AHEAD, BEHIND, UP, DOWN = (1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)


def seen(side, v):
    """A direction as the person sees it (outwards, ahead, up) in the axes of the body."""
    return (side * v[0], -v[1], v[2])


def an_arm(side, upper, fore, thumb, palm, grip=0.0):
    u, w = unit(seen(side, upper)), unit(seen(side, fore))
    elbow = tuple(0.52 * x for x in u)
    return Arm(side, (0, 0, 0), elbow, plus(elbow, w, 0.48), unit(seen(side, thumb)), unit(seen(side, palm)), grip)


def a_leg(side, thigh, shin, toes):
    knee = unit(seen(side, thigh))
    return Leg(side, (0, 0, 0), knee, plus(knee, unit(seen(side, shin))), unit(seen(side, toes)))


def a_head(turn=0, nod=0, tilt=0):
    t, n, k = (math.radians(v) for v in (turn, nod, tilt))
    face = (math.sin(t) * math.cos(n), -math.cos(t) * math.cos(n), -math.sin(n))
    side = (math.cos(t), math.sin(t), 0)
    crown = plus(tuple(math.cos(k) * x for x in cross(side, tuple(-x for x in face))), side, math.sin(k))
    return Head(face, crown)


STAND = (0.05, 0, -1)
POSES = [
    # name, part, words of the expected fault or None
    ('arm hangs', an_arm, ((0.1, 0.05, -1), (0.05, 0.2, -1), AHEAD, IN), None),
    ('handshake', an_arm, ((0.1, 0, -1), AHEAD, UP, IN), None),
    ('typing', an_arm, ((0.15, 0.1, -1), AHEAD, IN, DOWN), None),
    ('holds a tray', an_arm, ((0.15, 0.1, -1), AHEAD, OUT, UP), None),
    ('hand on the belly', an_arm, ((0.2, 0, -1), IN, UP, BEHIND), None),
    ('waves with a level arm', an_arm, ((1, 0.1, 0), UP, IN, AHEAD), None),
    ('waves beside the head', an_arm, ((0.7, 0.3, -0.6), (0.1, 0.1, 1), IN, AHEAD), None),
    ('drinks', an_arm, ((0.3, 0.8, -0.6), (-0.4, -0.2, 1), BEHIND, IN, 1), None),
    ('reaches ahead', an_arm, ((0.1, 1, -0.1), (0, 1, 0.1), UP, IN), None),
    ('puts a card down from above', an_arm, ((0.6, 0.8, 0), (-0.5, 0.8, -0.2), (-0.8, -0.5, 0), DOWN, 1), None),
    ('arm out to the side', an_arm, (OUT, OUT, UP, AHEAD), None),
    ('hammer over the shoulder', an_arm, ((0.7, 0.6, 0.3), (0, -0.3, 1), BEHIND, IN, 1), None),
    ('elbow the wrong way', an_arm, ((0.1, 0, -1), BEHIND, UP, IN), 'backwards'),
    ('level arm, elbow the wrong way', an_arm, (OUT, BEHIND, UP, OUT), 'backwards'),
    ('fist hangs from a folded wrist', an_arm, ((0.3, 0.6, -0.7), (-0.2, 0.9, 0.4), IN, (0, -1, -0.1), 1), 'wrist'),
    ('palm bent right back', an_arm, ((0.1, 0, -1), AHEAD, IN, AHEAD), 'wrist'),
    ('hand turned past palm down', an_arm, ((0.1, 0, -1), AHEAD, DOWN, OUT), 'palm turned'),
    ('arm behind the back', an_arm, ((0.1, -1, -0.2), (0, 0.2, -1), AHEAD, IN), 'behind'),
    ('fist inside its own shoulder', an_arm, ((0.1, 0.2, -1), (0.1, 0.1, 1), OUT, BEHIND), 'elbow folds'),
    ('stands', a_leg, (STAND, STAND, AHEAD), None),
    ('sits on a chair', a_leg, ((0.1, 1, 0), DOWN, AHEAD), None),
    ('deep squat', a_leg, ((0.4, 1, 0.3), (0, -0.62, -1), (0.3, 1, 0)), None),
    ('running, swing leg', a_leg, ((0.05, 0.8, -0.6), (0, -0.7, -0.7), (0, 0.8, -0.6)), None),
    ('running, push off', a_leg, ((0, -0.35, -1), (0, -0.5, -1), (0, 0.6, -1)), None),
    ('climbs a high step', a_leg, ((0.1, 0.9, -0.2), (0, -0.15, -1), AHEAD), None),
    ('knee bends to the front', a_leg, ((0, -0.3, -1), (0, 0.4, -1), AHEAD), 'wrong way'),
    ('knee bends sideways', a_leg, ((0.4, 0, -1), (-0.4, 0, -1), AHEAD), 'sideways'),
    ('straight leg at the ear', a_leg, ((0, 1, 0.5), (0, 1, 0.5), UP), 'straight leg'),
    ('leg far behind', a_leg, ((0, -1, -0.8), (0, -1, -0.8), (0, -0.7, -1)), 'too far back'),
    ('toes against the shin', a_leg, (STAND, STAND, (0, 0.3, 1)), 'toes too high'),
    ('looks ahead', lambda s: a_head(), (), None),
    ('looks over the shoulder', lambda s: a_head(turn=70 * s), (), None),
    ('looks at the floor', lambda s: a_head(nod=50), (), None),
    ('listens', lambda s: a_head(turn=20, nod=10, tilt=25 * s), (), None),
    ('owl', lambda s: a_head(turn=110 * s), (), 'neck'),
    ('head turned, folded and tilted', lambda s: a_head(turn=60 * s, nod=45, tilt=30), (), 'neck'),
    ('bows', lambda s: Trunk((0, -0.5, -0.9), (0, -0.9, 0.5)), (), None),
    ('leans aside', lambda s: Trunk(BEHIND, (s * 0.3, 0, 1)), (), None),
    ('fist', lambda s: Fingers(230), (), None),
    ('flat hand', lambda s: Fingers(-10), (), None),
    ('fingers rolled up', lambda s: Fingers(330), (), 'fold too far'),
    ('fingers broken back', lambda s: Fingers(-60), (), 'backwards'),
    ('hand on the cheek', lambda s: Inside('head', 5), (), None),
    ('hand in the head', lambda s: Inside('head', 40), (), 'inside the head'),
    ('handle in the hand', lambda s: Grip(0.5), (), None),
    ('hand beside the handle', lambda s: Grip(12), (), 'holds nothing'),
    ('stands on both feet', lambda s: Stance(((-20, 0, 0), (20, 0, 0)), (s * 5, 4), 240), (), None),
    ('stands on one foot', lambda s: Stance(((-20 * s, 0, 0), (20 * s, 0, 30)), (-20 * s, 0), 240), (), None),
    ('leans past the feet', lambda s: Stance(((-20, 0, 0), (20, 0, 0)), (s * 90, 0), 240), (), 'falls over'),
    ('chest turned right round', lambda s: Trunk((s, -0.6, 0), UP), (), 'spine'),
    ('bends far back', lambda s: Trunk((0, -0.7, 0.7), (0, 0.7, 0.7)), (), 'spine'),
]


def test():
    wrong = 0
    for name, make, pose, expected in POSES:
        for side in (-1, 1):
            part = make(side, *pose)
            got = [f'{f.rule} {f.amount:.0f}/{f.limit:.0f}' for f in faults(part)]
            if got if expected is None else not any(expected in g for g in got):
                wrong += 1
                print('WRONG', name, side, got, tell(part))
    # A mirrored pose gives mirrored angles, and a still clip has no faults of speed.
    left, right = (arm_angles(an_arm(s, *POSES[9][2])) for s in (1, -1))
    assert all(abs(left[k] - right[k]) < 1e-6 for k in left), 'the two sides differ'
    still, turned = an_arm(1, *POSES[1][2]), an_arm(1, *POSES[5][2])
    assert not judge([(f, still) for f in range(9)])
    assert 'elbow jumps' in [r[0] for r in judge([(1, still), (2, turned)])]
    tired = an_arm(1, (0.1, 0, -1), AHEAD, IN, (0, 0.93, -0.38))
    assert not [r for r in judge([(f, tired) for f in range(4)]) if r[0] == 'wrist strained']
    assert [r for r in judge([(f, tired) for f in range(9)]) if r[0] == 'wrist strained']
    glide = [(f, Stance(((4 * f, 0, 0), (4 * f + 40, 0, 0)), (4 * f + 20, 0), 240)) for f in range(9)]
    walk = [(f, Stance(((0, 0, 0), (9 * f, 0, 12)), (5 * f, 0), 240)) for f in range(9)]
    assert [r[0] for r in judge(glide)] == ['foot slides'] and not judge(walk)
    print(f'{len(POSES)} poses on both sides: ' + (f'{wrong} wrong' if wrong else 'all as expected'))
    return wrong


if __name__ == '__main__':
    raise SystemExit(bool(test()))
