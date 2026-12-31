"""Daytime kitten performances. All motion is relative to the stationary room anchor."""
import math
from mathutils import Matrix, Vector
from cat_acting import accent, beat, hold, tail_pose
from sleep_poses import ease, sleep_pose, rest_tail


def butterfly_position(t):
    # Two passes, a low near miss, then a quick climb out of paw reach.
    path = [(0, -.92, 1.65), (.18, -.56, 1.23), (.36, .69, 1.40),
            (.51, .42, .62), (.59, .70, .83), (.72, -.39, .46),
            (.81, -.72, .79), (1, -.94, 1.94)]
    x, z = (beat(t, [(p[0], p[i]) for p in path]) for i in (1, 2))
    return x, -1.02+.1*math.sin(4*math.pi*t), z+.044*math.sin(10*math.pi*t)


def build_butterfly(scope):
    root = scope['empty']('Meadow butterfly')
    sphere = scope['sphere']
    sphere('Butterfly body', (0, 0, 0), (.035, .04, .095), 'ink', root)
    wings = []
    for sign in (-1, 1):
        wing = scope['empty']('Wing hinge', parent=root)
        wings.append(wing)
        sphere('Butterfly upper wing', (sign*.122, 0, .068), (.125, .033, .096), '28D6CF', wing)
        sphere('Butterfly lower wing', (sign*.086, 0, -.061), (.084, .032, .072), '3799D4', wing)
        sphere('Butterfly spot', (sign*.158, -.031, .079), (.037, .008, .034), 'FFF3AE', wing)
    return root, wings


def pose_butterfly(parts, t):
    root, wings = parts
    root.location = butterfly_position(t)
    root.rotation_euler = (-.24, .38*math.sin(5*math.pi*t), 0)
    root.scale = (hold(t, .005, .09, .90, .995),)*3
    for sign, wing in zip((-1, 1), wings):
        wing.rotation_euler.z = sign*(.56+.51*math.sin(18*math.tau*t))


def chase_insect(t):
    x, _, z = butterfly_position(min(1, t+.025))
    look = hold(t, .01, .12, .87, 1)
    right = accent(t, .39, .51, .62)
    left = accent(t, .62, .72, .84)
    coil = accent(t, .52, .66, .78)
    return dict(plant=True, chest=.17*coil, lift=-.12*coil,
                roll=.10*(right-left), side=.07*(left-right),
                paws=((-.16*left, -.36*left, .32*left),
                      (.18*right, -.34*right, .47*right), (0,)*3, (0,)*3),
                wrists=(.36*left,.43*right,0,0),
                head=(.07*x*look,-.055*look,.045*look),
                look=((1.1-z)*.53*look,-.16*x*look,.72*x*look),
                ears=((.25*look,.12*x*look),(.17*look,.14*x*look)),
                tail=tail_pose(look,(-.54,-.22,.27,.39),-.22*x*look))


def spin_phase(t):
    return ease(t, .17, .85)


def chase_tail(t):
    glance = hold(t, .02, .17, .81, .98)
    load = math.sin(8*math.pi*spin_phase(t))**2
    flick = math.sin(6*math.pi*t)*glance
    return dict(plant=True, lift=-.13*glance+.045*load,
                roll=-.12*glance, chest=.13*glance, hips=-.07*glance,
                head=(.14*glance, .04*glance, -.04*glance),
                look=(.14*glance,-.17*glance,1.08*glance),
                ears=((.06*glance,-.15*glance),(.28*glance,.15*flick)),
                tail=tail_pose(glance,(-.53,-.42,.03,.35),.88*glance,.38*flick))


def spin_paw(toe, t, alternate):
    # Twelve alternating diagonal steps. Keep the loaded pair at fixed
    # world angles while the other pair comes around to the next foothold.
    step = spin_phase(t)*12
    start = math.floor((step-int(alternate))/2)*2+int(alternate)
    progress = min(1, step-start)
    a, b = max(0, start-1), min(12, start+1)
    angle = (a+(b-a)*ease(progress)-step)*math.tau/12
    target = Matrix.Rotation(angle, 3, 'Z') @ toe
    target.z += .14*math.sin(progress*math.pi)**2
    return target


def sideways(t):
    # Bound sideways and spring back, with both landings on the same plane.
    out = ease(t,.18,.39)-ease(t,.59,.79)
    def arc(start, end):
        u = max(0,min(1,(t-start)/(end-start)))
        return 4*u*(1-u)
    up = arc(.18,.39)+.82*arc(.59,.79)
    coil = accent(t,.01,.14,.24)+accent(t,.34,.45,.60)+accent(t,.74,.83,.97)
    glance = hold(t, .02,.13,.43,.58)-hold(t,.47,.56,.81,.97)
    return dict(plant=True, hop=.26*up, lift=-.14*coil, roll=.12*glance,
                chest=.19*coil, hips=-.10*coil, side=.48*out,
                paws=tuple((.48*out, (-.1 if i<2 else .06)*up,
                            (.14 if i<2 else .10)*up) for i in range(4)),
                wrists=(.32*up,.32*up,.15*up,.15*up),
                look=(-.15*up,-.12*glance,.37*glance),
                ears=((.23*glance,0),(-.17*glance,0)),
                tail=tail_pose(hold(t),(-.63,-.25,.25,.35),-.29*glance))


def roll_pose(arm, t, standing, joint_matrix, limb_pose, tumble):
    """Fold into a supported flank pose, roll over the spine and pedal the paws."""
    down = hold(t, .01, .27, .70, .98) if tumble else hold(t,.01,.28,.74,.99)
    back = hold(t, .23,.42,.49,.73) if tumble else hold(t,.26,.42,.61,.77)
    blink = accent(t,.14,.21,.31) if tumble else accent(t,.31,.34,.38)
    pose = sleep_pose(arm, 'restSideEnter', down, standing, joint_matrix, limb_pose, blink=blink)
    bones = arm.data.bones
    if tumble and t < .17:
        # One paw catches under the chest while the other reaches to brace.
        slip = accent(t,.005,.084,.17)
        for side, reach in (('L', (0,.12,.105)), ('R', (.04,-.16,.025))):
            names = (f'{side}.forelegjoint0', f'{side}.forelegjoint1', f'{side}.front.paw')
            toe = pose[names[2]].translation + Vector(reach)*slip
            pose.update(limb_pose(bones, names, pose[names[0]].translation, toe, .90))
    if back:
        wave = math.sin(t*math.tau*(4 if tumble else 6))
        angle = -(1.56+.15*wave)*back
        # The large head rolls less than the ribcage. Lift the cheek and
        # fold the ears so the ears never become supporting feet.
        def around(pivot, angle, lift=0):
            return Matrix.Translation(Vector(pivot)+Vector((0,0,lift))) @ Matrix.Rotation(angle,4,'Y') @ Matrix.Translation(-Vector(pivot))
        body = around((0,0,.37),angle,-.028*back)
        head = around(pose['head'].translation,angle*.50,(.196+.030*wave)*back)
        neck = around(pose['neck'].translation,angle*.75,.076*back)
        for name in ('spine','belly','chest','pelvis'):
            pose[name] = body @ pose[name]
        for name in pose:
            if name == 'head' or bones[name].parent == bones['head']:
                pose[name] = head @ pose[name]
        pose['neck'] = neck @ pose['neck']
        for sign, side in ((-1,'L'),(1,'R')):
            for rear, label, foot in ((False,'foreleg','front'),(True,'hindleg','rear')):
                names = (f'{side}.{label}joint0', f'{side}.{label}joint1', f'{side}.{foot}.paw')
                shoulder = body @ pose[names[0]].translation
                kick = sign*(math.sin(t*math.tau*5+.9) if rear else wave)
                turn = around(shoulder, .12*sign*back)
                swing = Matrix.Rotation(.37*kick*back,4,'X')
                turn = turn @ Matrix.Translation(shoulder) @ swing @ Matrix.Translation(-shoulder) @ body
                for name in (*names, side+('.hock' if rear else '.carpus')):
                    pose[name] = turn @ pose[name]
                wrist = pose[names[2]].translation
                pose[names[2]] = (Matrix.Translation(wrist) @ Matrix.Rotation(.46*kick*back,4,'X')
                                  @ Matrix.Translation(-wrist) @ pose[names[2]])
        pelvis = pose['pelvis'] @ bones['pelvis'].matrix_local.inverted()
        rest_tail(bones, pose, standing, pelvis, 1, joint_matrix, side=True)
    return pose
