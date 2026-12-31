"""Secondary skeleton and muscle envelopes for the native cat.

Lengths are in the same rest space as original_cat. The limb solver owns
contact. These bones are descendants of its controls, so digit articulation
and muscle volume cannot displace an IK target.
"""
import math
from mathutils import Quaternion, Vector
from cat_gaits import GAITS

SIDES = (('L', -1), ('R', 1))
TOES = (-.105, -.035, .035, .105)
# A central control drives two fixed-length chains out to the shoulders and
# the sacrum. The cervical chain follows the independently stabilized neck.
SECTIONS = (
    ('T', range(13, 0, -1), 'spine', (0, .08, .96), (0, -.40, .939)),
    ('L', range(1, 8), 'spine', (0, .08, .96), (0, .412, .91)),
    ('C', range(7, 0, -1), 'neck', (0, -.40, .939), (0, -.53, 1.14)),
)
# One envelope per muscle and side. Local Y follows the muscle's long axis.
MUSCLES = (
    ('triceps', 'forelegjoint0', -.30, .68, -.245, .53),
    ('biceps', 'forelegjoint0', -.424, .76, -.349, .54),
    ('quadriceps', 'hindlegjoint0', .326, .815, .244, .54),
    ('hamstrings', 'hindlegjoint0', .488, .79, .37, .49),
    ('gastrocnemius', 'hindlegjoint1', .416, .49, .511, .281),
    ('longissimus', 'spine', .075, .938, -.186, .94),
    ('abdominal', 'spine', .075, .653, -.186, .66),
)


def ramp(a, b, x):
    u = min(1., max(0., (x-a)/(b-a)))
    return u*u*(3-2*u)


def window(t, a, b, c, d):
    return ramp(a, b, t)*(1-ramp(c, d, t))


def make_detail_bones(bone):
    for region, indices, parent, start, end in SECTIONS:
        a, b = Vector(start), Vector(end)
        point = a
        for i, index in enumerate(indices):
            u = (i+1)/len(indices)
            following = a.lerp(b, u)
            if region != 'C':
                following.z += .011*math.sin(math.pi*u)
            name = region+str(index)
            bone(name, point, following, parent)
            point, parent = following, name
    bone('sacrum', (0,.412,.91), (0,.57,.895), 'L7')
    for side, sign in SIDES:
        x = sign*.215
        for foot, y in (('front', -.40), ('rear', .43)):
            for digit, offset in enumerate(TOES, 2):
                parent = f'{side}.{foot}.paw'
                point = (x+sign*offset*.68, y-.073, .095)
                # Digits II and V are shorter. Digit I sits above the pad.
                reach = .027 if digit in (2,5) else 0
                for j, (length, z) in enumerate(((.134,.075),(.186,.064),(.242,.056)), 1):
                    end = (x+sign*offset*(.75+j/12), y-length+reach*j/3, z)
                    name = f'{side}.{foot}.D{digit}.{j}'
                    bone(name, point, end, parent)
                    point, parent = end, name
        bone(side+'.front.D1.1', (x-sign*.07,-.397,.23), (x-sign*.108,-.445,.20), side+'.carpus')
        bone(side+'.front.D1.2', (x-sign*.108,-.445,.20), (x-sign*.128,-.487,.18), side+'.front.D1.1')
        for muscle, parent, y, z, ey, ez in MUSCLES:
            anchor = parent if parent=='spine' else side+'.'+parent
            mx = sign*.137 if parent=='spine' else x
            bone(side+'.'+muscle, (mx,y,z), (mx,ey,ez), anchor)


def detail_weights(p, weights, side, paw):
    """Redistribute existing skin mass before the mobile four-weight limit."""
    sign = -1 if side == 'L' else 1
    x, y, z = abs(p.x), p.y, p.z
    def move(source, target, share):
        part = weights.get(source, 0)*share
        if part > 0:
            weights[source] -= part
            weights[target] = weights.get(target, 0)+part

    if z < .29:
        rear = y > 0
        along = (.43 if rear else -.40)-y
        fraction = ramp(.060,.155,along)*(1-ramp(.135,.202,z))
        if fraction and weights[paw] > 0:
            # Blend adjacent rays in the web, with a firm core on each tip.
            spread = max(.70, min(1, .53+2.6*along))
            nearest = max(0., min(3., ((sign*p.x-.215)/spread+.105)/.07))
            left = min(2, int(nearest))
            mix = ramp(.12,.88,nearest-left)
            portion = weights[paw]*fraction
            weights[paw] -= portion
            for index, ratio in ((left,1-mix), (left+1,mix)):
                local = along*(1.13 if index in (0,3) else 1)
                middle, tip = ramp(.103,.158,local), ramp(.164,.204,local)
                prefix = paw[:-3]+'D'+str(index+2)+'.'
                for j, v in enumerate((1-middle, middle-tip, tip), 1):
                    weights[prefix+str(j)] = portion*ratio*v
        if not rear:
            dew = (1-ramp(.097,.154,x))*ramp(.138,.186,z)*(1-ramp(.215,.262,z))*ramp(.003,.051,along)
            for source in (side+'.carpus', paw):
                move(source, side+'.front.D1.2', dew*ramp(.043,.081,along))
                move(source, side+'.front.D1.1', dew*.93)
        return

    if y < 0:
        front = side+'.forelegjoint0'
        bulk = ramp(.46,.60,z)*(1-ramp(.73,.88,z))
        move(front, side+'.triceps', .84*bulk*ramp(-.42,-.295,y))
        move(front, side+'.biceps', .76*bulk*(1-ramp(-.424,-.295,y)))
    else:
        thigh = side+'.hindlegjoint0'
        bulk = ramp(.435,.605,z)*(1-ramp(.735,.88,z))
        move(thigh, side+'.quadriceps', .83*bulk*(1-ramp(.303,.452,y)))
        move(thigh, side+'.hamstrings', .85*bulk*ramp(.31,.468,y))
        move(side+'.hindlegjoint1', side+'.gastrocnemius',
             .79*ramp(.239,.368,z)*(1-ramp(.44,.55,z))*ramp(.325,.46,y))
    if z < .5:
        return
    band = ramp(.051,.21,x)*(1-ramp(.14,.37,abs(y-.04)))
    move('spine', side+'.longissimus', .64*band*ramp(.79,.966,z))
    move('spine', side+'.abdominal', .67*band*(1-ramp(.602,.792,z)))
    if y < -.32 and z > .89:
        u = min(6, max(0, (z-.936)/.029))
        move('neck', 'C'+str(7-round(u)), .72*ramp(.90,.975,z))
    if -.51 < y < .58:
        # Keep the ventral surface with its original supports in a side nap.
        ratio = ramp(.63,.99,z)
        if y >= .412:
            zone = 'sacrum'
        elif y >= .08:
            zone = 'L'+str(min(7,1+int((y-.08)*7/.332)))
        else:
            zone = 'T'+str(max(1,13-int((.08-y)*13/.48)))
        move('spine', zone, .80*ratio)
        move('chest' if y<.08 else 'pelvis', zone, .36*ratio)


def muscle_scale(excitation, shortening):
    """Bounded active shortening plus passive strain at constant volume."""
    # The length-tension envelope attenuates contraction at extreme length.
    active = excitation*math.exp(-((shortening-.04)/.32)**2)
    length = max(.81, min(1.065, 1-.133*active-.39*shortening))
    radial = 1/math.sqrt(length)
    return radial, length, radial


class CatAnatomy:
    """Bake secondary motion in local space, with no additional runtime clock."""
    def __init__(self, arm):
        self.axes = {}
        self.rotations = {}
        self.scales = {}
        for bone in arm.data.bones:
            name = bone.name
            if (name[0] in 'TLC' and name[1:].isdigit()) or '.D' in name:
                q = bone.matrix_local.to_quaternion().inverted()
                self.axes[name] = tuple(q @ Vector(v) for v in ((1,0,0),(0,1,0),(0,0,1)))
                self.rotations[name] = arm.pose.bones[name]
            if name.split('.')[-1] in {m[0] for m in MUSCLES}:
                self.scales[name] = arm.pose.bones[name]
        for b in self.rotations.values():
            b.rotation_mode = 'QUATERNION'

    def rotate(self, name, pitch, roll=0., yaw=0.):
        x,y,z = self.axes[name]
        q = Quaternion(x, pitch)
        if roll:
            q = Quaternion(y, roll) @ q
        if yaw:
            q = Quaternion(z, yaw) @ q
        self.rotations[name].rotation_quaternion = q

    def pose(self, bones, clip, t):
        gait = 'walk' if clip.startswith('walk') or clip in ('rubLeft','rubRight') else clip
        jump = clip.startswith(('jumpOn','jumpOff','hop'))
        beat = math.tau*t
        stride = gait in GAITS
        run = gait == 'run'
        arch = math.cos(beat-.65*math.tau) if run else 0
        twist = math.sin(beat-.94) if stride else 0
        load = window(t,0,.115,.119,.20) if jump else 0
        gather = window(t,.24,.43,.45,.67) if jump else 0
        if clip.endswith('Light'):
            load *= .58
            gather *= .58
        bow = window(t,.02,.37,.60,.92) if clip=='wakeStretch' else 0
        # The ribcage accepts more axial twist. The lumbar series contributes
        # most of the flexion in the collected phase of a running bound.
        bend = .29*arch+.20*gather+.095*load-.09*bow
        if stride and not run:
            bend = .027*math.sin(2*beat)
        for region, indices, *_ in SECTIONS:
            count = len(indices)
            for i, index in enumerate(indices):
                u = (i+.5)/count
                weight = (.6+.63*math.sin(math.pi*u))/count
                if region == 'T':
                    self.rotate('T'+str(index), bend*.73*weight, .091*twist*weight, -.072*twist*weight)
                elif region == 'L':
                    self.rotate('L'+str(index), -bend*1.35*weight, -.031*twist*weight, -.065*twist*weight)
                else:
                    self.rotate('C'+str(index), (-.34*bend+.11*bow)*weight, -.055*twist*weight,
                                .036*twist*weight)

        back = math.cos(beat*(1 if run else 2)-.35) if stride else 0
        for i, (side, sign) in enumerate(SIDES):
            active = {}
            for rear, foot in enumerate(('front','rear')):
                name = f'{side}.{foot}'
                paw = bones[name+'.paw'].translation
                airborne = ramp(.114,.205,paw.z)
                pressure, curl, spread, extend = 0., 0., 0., 0.
                if stride:
                    spec = GAITS[gait]
                    phase = (t-spec['offsets'][i+2*rear])%1
                    stance = spec['stance']
                    pressure = math.sin(math.pi*min(1,phase/stance))**2
                    swing = max(0,(phase-stance)/(1-stance))
                    curl = airborne*window(swing,.04,.32,.49,.87)
                    extend = window(swing,.04,.14,.19,.34)+.5*window(swing,.57,.74,.85,1)
                elif jump:
                    impact = .82 if rear else .70
                    pressure = (1 if rear else .45)*load+window(t,impact-.04,impact+.047,impact+.063,1)
                    curl = airborne*gather
                    extend = window(t,.48,.62,impact-.05,impact)
                elif clip == 'knead' and not rear:
                    pulse = -sign*math.sin(3*beat)
                    pressure = max(0,-pulse)*window(t,.02,.15,.84,.98)
                    curl = airborne*max(0,pulse)
                elif clip in ('batToy','scratchPost','featherChase','yarnRoll') and not rear:
                    if clip in ('batToy','featherChase'):
                        hit = (.34,.61)[i] if clip=='batToy' else (.29,.48)[i]
                        # Pre-shape in sequence: extend, fan, then close.
                        extend = window(t,hit-.17,hit-.09,hit-.05,hit+.015)
                        spread = window(t,hit-.115,hit-.045,hit,hit+.085)
                        curl = airborne*window(t,hit-.01,hit+.054,hit+.09,hit+.18)
                    else:
                        rake = .5-.5*sign*math.sin((t-.24)*math.tau*(5 if clip=='scratchPost' else 3))
                        curl = airborne*rake*window(t,.15,.26,.70,.8)
                        spread = (1-rake)*window(t,.14,.26,.66,.82)
                else:
                    curl = .46*airborne*ramp(.2,.48,paw.z)
                for digit, offset in enumerate(TOES,2):
                    ray = f'{name}.D{digit}.'
                    outer = abs(offset)/.105
                    fan = sign*offset/.105*(.037*pressure+.165*spread-.055*curl)
                    self.rotate(ray+'1', (.134*curl-.121*extend)*(1+.18*outer), yaw=fan)
                    self.rotate(ray+'2', .27*curl-.061*extend)
                    self.rotate(ray+'3', .16*curl-.036*extend)
                if not rear:
                    self.rotate(name+'.D1.1', .18*curl, yaw=sign*(.16*curl-.105*spread))
                    self.rotate(name+'.D1.2', .22*curl)

                joint = side+('.hindlegjoint' if rear else '.forelegjoint')
                proximal, hinge = (bones[joint+k].translation for k in ('0','1'))
                distal = bones[side+('.hock' if rear else '.carpus')].translation
                angle = (proximal-hinge).angle(distal-hinge, 2.)
                # Moment-arm approximation, normalized to resting fibre length.
                strain = max(-.18,min(.20,(angle-(2.13 if rear else 2.27))*.121))
                push = window(t,.10,.165,.20,.27) if jump else 0
                demand = min(1.,.88*pressure+.89*push*rear)
                if rear:
                    ankle = (hinge-distal).angle(paw-distal, 2.)
                    active.update(quadriceps=(demand,strain), hamstrings=(.73*curl+.16*demand,-strain),
                                  gastrocnemius=(demand,.07*(ankle-2.21)-.4*strain))
                else:
                    active.update(triceps=(demand,strain), biceps=(.83*curl+.1*demand,-strain))
            active.update(longissimus=(.46*max(0.,back)+.36*load,-.16*bend),
                          abdominal=(.46*max(0.,-back)+.55*gather,.16*bend))
            for muscle, values in active.items():
                self.scales[side+'.'+muscle].scale = muscle_scale(*values)
