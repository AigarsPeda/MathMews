"""Whole-body acting for the cat's short emotional clips.

game_cat.pose calls performance(state, t) outside the six puzzle reactions.
Return None to preserve an unrelated clip. Optional dict channels, in rig
units and radians:

  chest, hips   local chest / pelvis X pitch; negative opens the chest
  roll          chest Y roll, independent of the pelvis
  lift          body height offset; back is +Y, side is +X
  hop           height added to the body AND all four paws
  head          (x, y, z) offset, added after the body's translation
  look          (pitch, tilt, turn); positive pitch looks down
  ears          ((pitch, spread), (pitch, spread)), L then R
  tail          four (pitch, sway) pairs, base to tip, replacing tail carriage
  squint        eye-opening multiplier; 1 leaves the legacy eyelids alone
  brows         ((lift, slant), (lift, slant)), L then R
  paws          four (x, y, z) offsets: left fore, right fore, left hind, right hind
  plant         True drops the legacy paw offsets, so `paws` alone moves them
  wrists        four paw pitches: left fore, right fore, left hind, right hind

Signs verified with production-rig renders in astra-acting/signs:
  +Y is backward, -Y is toward the nose; +Z is up.
  Ear +pitch tips forward toward the muzzle; -pitch pins backward.
  Ear outward spread is NEGATIVE on L and POSITIVE on R. The reverse
  draws tips inward. Combine backward pitch and outward spread for anger.
  Brow +slant on L / -slant on R lowers the inner ends toward the nose
  (anger); -slant on L / +slant on R lifts the inner ends (concern).
  Tail -pitch trails backward and then down; +pitch curls toward the head.
  Tail +sway moves toward +X, -sway toward -X, in the unrotated rest frame.
  Tail rotations accumulate down the chain, not as four absolute angles.

Paws stay planted through body offsets; only hop lifts every support paw.
Keep planted lifts <= .02. Head drops include forward clearance for the chin.
Loops have identical channels at their seam. One-shot additions ease to zero
at both ends; neutral squint is 1. Existing seated/box poses and legacy facial
or paw motion remain the responsibility of game_cat and cat_model.
"""

import math
import json
from pathlib import Path


def beat(t, keys):
    """Interpolate keyed poses with stationary arrivals and explicit holds."""
    for (start, first), (end, last) in zip(keys, keys[1:]):
        if t <= end:
            fraction = max(0, min(1, (t-start)/(end-start)))
            return first + (last-first)*fraction*fraction*(3-2*fraction)
    return keys[-1][1]


def accent(t, start, peak, end):
    return beat(t, [(0, 0), (start, 0), (peak, 1), (end, 0), (1, 0)])


def hold(t, start=.04, arrive=.20, release=.70, end=.96):
    return beat(t, [(0, 0), (start, 0), (arrive, 1), (release, 1), (end, 0), (1, 0)])


def tail_pose(amount, pitches, sway=0, tip=0):
    # Match game_cat.TAIL_CARRIAGE at the neutral endpoints. Keeping these
    # four numbers here leaves this authoring module importable without bpy.
    carriage = (-.27, -.17, .20, .26)
    return tuple((rest+amount*(pitch-rest), sway*weight + (tip if index == 3 else 0))
                 for index, (rest, pitch, weight) in enumerate(zip(carriage, pitches, (1, .65, .40, .22))))


def ball_toss(t):
    """Right mitten offset and ball centre in the Z-up rig space."""
    release, ground, tap = .33, .58, .70
    scoop = hold(t, .17, release, .38, .56)
    bat = accent(t, .57, tap, .87)
    paw = (.21*scoop+.51*bat, -.22*scoop-.26*bat, .54*scoop+.48*bat)
    # Offset from the neutral wrist to a ball touching the outside toes.
    contact = (.355, -.62, .15)
    if t <= release:
        ball = tuple(a+b for a, b in zip(contact, paw))
    elif t <= ground:
        u = (t-release)/(ground-release)
        ball = (.565+.265*u, -.84-.025*u, .69-.54*u+4*1.08*u*(1-u))
    elif t <= tap:
        u = (t-ground)/(tap-ground)
        ball = (.83+.035*u, -.865-.015*u, .15+.48*u*(2-u))
    else:
        u = min(1, (t-tap)/.12)
        roll = min(1, max(0, (t-.82)/.16))
        ball = (.865-.48*u-.24*roll, -.88-.12*u, .63-.48*u*u+.065*4*roll*(1-roll))
    return paw, ball


# The care driver reserves the outer eighths for the bowl sliding in/out.
# The room and the exported rig use the same five muzzle contacts. Only
# the middle three scatter crumbs, matching the existing feeder effects.
_ROOT = Path(__file__).resolve().parents[2]
_MEAL_FRAMES = json.loads((_ROOT/'constants/cat-meal.json').read_text())['biteFrames']
_EATING_FRAMES = json.loads((_ROOT/'scripts/3d/clips.json').read_text())['eating'][0]
MOUTHFULS = tuple((frame/_EATING_FRAMES-.125)/.75 for frame in _MEAL_FRAMES)
BITE_CONTACTS = (.17, .405, .655)


def meal_motion(t):
    """Dip into the food, close the jaw, then chew while lifting the chin."""
    bite = chew = eaten = 0
    for i, peak in enumerate(MOUTHFULS):
        # The opening pair is a quick nibble, with more time to savour the rest.
        rise = .052 if i < 2 else .082
        fall = .045 if i in (0, len(MOUTHFULS)-1) else .069
        bite += accent(t, peak-rise, peak, peak+fall)
        chew += accent(t, peak+.006, peak+fall*.84, peak+fall*1.41)
        if 0 < i < len(MOUTHFULS)-1:
            chew += .58*accent(t, peak+.101, peak+.129, peak+.16)
        eaten += beat(t, [(peak, 0), (peak+fall, 1/len(MOUTHFULS))])
    return bite, chew, eaten


def feather_location(t):
    # The tuft crosses the first mitten, flicks away, then sweeps past the
    # other. Its last dive ends between the extended paws on the floor.
    x = beat(t, [(0,-.62),(.20,-.62),(.29,-.41),(.335,-.67),
                 (.48,.41),(.535,.70),(.63,.35),(.75,.04),(.83,.04),(.96,-.60)])
    z = beat(t, [(0,.92),(.19,.92),(.29,.56),(.35,.86),(.48,.62),
                 (.55,.99),(.66,.84),(.76,.29),(.83,.27),(.96,.79)])
    return x, -.74-.09*hold(t,.58,.71,.83,.97), z


def performance(state, t):
    t = max(0, min(1, t))
    if t == 1 and state in ('idle', 'idle2', 'blinkIdle', 'sit', 'blinkSit', 'waiting', 'sad', 'cry', 'angryCute'):
        t = 0
    if state in ('sniff', 'lookUp'):
        listen = hold(t, .01, .13, .62, .88)
        reach = hold(t, .09, .34, .64, .91)
        breaths = accent(t, .32, .39, .46) + .8*accent(t, .48, .55, .63)
        high = state == 'lookUp'
        return dict(plant=True, chest=(-.09 if high else .12)*reach,
                    back=-.045*reach, head=(0, -.08*reach-.04*breaths,
                    (.09 if high else -.16)*reach-.016*breaths),
                    look=((-.36 if high else .31)*reach+.04*breaths, .055*reach, 0),
                    ears=((.25*listen, 0), (.20*listen, 0)),
                    squint=1-.85*accent(t, .72, .81, .92),
                    tail=tail_pose(reach, (-.21, -.11, .26, .36), .08))
    if state == 'playReady':
        watch = hold(t,.02,.23,.62,.97)
        return dict(plant=True, lift=-.105*watch, chest=.19*watch, hips=-.07*watch,
                    head=(.065*watch,-.06*watch,.025*watch), look=(-.32*watch,.24*watch,0),
                    ears=((.28*watch,-.09*watch),(.16*watch,.12*watch)),
                    tail=tail_pose(watch,(-.63,-.31,.11,.44),.08*watch,.31*accent(t,.32,.61,.92)))
    if state == 'playInvite':
        # One ear turns, then a questioning tilt and two beckoning paw curls.
        listen = hold(t, .01, .16, .64, .90)
        lift = hold(t, .15, .34, .71, .91)
        curl = accent(t, .32, .42, .51) + .8*accent(t, .53, .62, .72)
        return dict(plant=True, side=-.075*lift, lift=-.038*lift, back=.03*lift,
                    chest=-.11*lift, roll=.09*lift,
                    paws=((0,0,0), (.055*lift, -.24*lift+.10*curl, .42*lift+.10*curl), (0,0,0), (0,0,0)),
                    wrists=(0, .28*lift+.63*curl, 0, 0),
                    head=(.10*listen, -.045*listen, .04*lift),
                    look=(-.32*listen, .38*listen-.12*curl, .13*curl),
                    ears=((.31*listen,-.14*curl),(-.19*listen+.18*curl,.28*listen)),
                    brows=((.034*listen,-.16*listen),(.012*listen,0)),
                    squint=1-.94*accent(t,.70,.76,.84), whiskers=-.15*listen,
                    tail=tail_pose(lift,(-.45, .05, .28, .32), .25*listen, -.25*curl))
    if state == 'playPounce':
        # Crouch and wiggle on four planted feet. A short spring ends in
        # a two-paw catch, with the haunches settling after the shoulders.
        coil = hold(t,.01,.16,.29,.41)
        rock = beat(t,[(0,0),(.07,0),(.14,1),(.22,-1),(.29,.72),(.37,0),(1,0)])
        u = max(0, min(1, (t-.36)/.26))
        flight = 4*u*(1-u)
        reach = hold(t,.32,.49,.73,.96)
        catch = hold(t,.52,.62,.72,.95)
        settle = accent(t,.58,.67,.87)
        release = accent(t,.72,.86,1)
        fore = .13*flight + .07*accent(t,.73,.83,.94)
        rear = .10*accent(t,.39,.53,.66)
        return dict(plant=True, hop=.31*flight, lift=-.16*coil-.14*catch-.04*settle,
                    chest=.20*coil-.10*flight+.21*catch, hips=-.12*coil+.13*flight-.14*settle,
                    side=.093*rock, back=.055*coil-.085*reach,
                    paws=((.075*reach,-.245*reach,fore),(-.075*reach,-.245*reach,fore),
                          (0,.055*flight,rear),(0,.055*flight,rear)),
                    wrists=(.36*flight,.36*flight,.18*flight,.18*flight),
                    head=(-.065*rock,-.10*reach,-.08*coil-.12*catch),
                    look=(.23*coil+.36*reach-.36*release,.21*release,0),
                    ears=((.25*coil-.32*flight,-.17*catch),(.25*coil-.32*flight,.17*catch)),
                    squint=1+.13*coil-.92*accent(t,.58,.64,.72),
                    whiskers=-.22*reach, brows=((.025*coil,0),(.025*coil,0)),
                    tail=tail_pose(hold(t,.02,.28,.62,.95),(-.90,-.23,.10,.26),.23*rock,.30*release))
    # The interactive strokes are seamless loops. The actor fades them
    # in at contact and out on release, even midway through a gesture.
    if state == 'petHead':
        rub = math.sin(math.tau*t)
        chin = .5+.5*math.cos(math.tau*t)
        flick = accent(t, .51, .62, .77)
        return dict(plant=True, side=.065+.018*rub, chest=-.12, roll=-.098*rub,
                    head=(.065+.055*rub, -.065, .075+.05*chin),
                    look=(-.30-.17*chin, -.23*rub, .71+.12*rub),
                    ears=((.14, -.20), (.13-.25*flick, .20)), squint=.065,
                    whiskers=-.22, tail=tail_pose(1,(-.17,-.04,.23,.42),.11*rub))
    if state == 'petBack':
        wave = math.sin(math.tau*t)
        stretch = .5+.5*wave
        sweep = math.sin(math.tau*t-.85)
        return dict(plant=True, arch=.116+.071*wave, lift=-.025*stretch,
                    chest=.16+.10*stretch, hips=-.13-.08*stretch, side=.04*sweep,
                    head=(.06, -.125, -.05-.12*stretch), look=(.05+.19*wave, .06*sweep, .42),
                    squint=1-.94*hold(t,.05,.22,.46,.70), whiskers=-.14,
                    ears=((.10,-.08),(.20,.15)),
                    tail=tail_pose(1,(-.06,.07,.29,.45),.23*sweep,.30*wave))
    if state == 'petBelly':
        # Tickle: a double curl of the near mitten and a glance at the hand.
        wiggle = math.sin(2*math.tau*t)
        pat = accent(t,.04,.22,.44)+.74*accent(t,.49,.63,.88)
        return dict(plant=True, side=-.075+.03*wiggle, lift=-.07+.024*wiggle,
                    chest=-.12, roll=-.18-.08*wiggle, hips=.09,
                    paws=((0,0,0),(.12+.08*pat,-.17-.16*pat,.22+.18*pat),(0,0,0),(0,0,0)),
                    wrists=(0,.52+.40*pat,0,0), head=(.11,-.085,.06+.045*wiggle),
                    look=(.04+.22*pat,.19+.10*wiggle,.92+.15*pat),
                    ears=((.25,-.16),(-.12+.32*pat,.22)), squint=1.08-.99*accent(t,.42,.55,.72),
                    whiskers=-.24*pat,tail=tail_pose(1,(-.47,-.15,.25,.35),.18*wiggle,.24*pat))
    if state == 'petLean':
        lean = hold(t, .02, .30, .63, .97)
        rub = accent(t,.32,.49,.71)
        blink = hold(t, .22, .43, .53, .78)
        return dict(plant=True, side=.07*lean, chest=-.09*lean, roll=-.09*lean,
                    head=(.12*lean-.09*rub, -.04*lean, .075*lean+.035*rub), look=(-.35*lean, -.28*lean+.23*rub, .12*lean),
                    whiskers=-.19*lean,
                    ears=((.12*lean, -.10*lean), (.09*lean, .14*lean)), squint=1-.92*blink,
                    tail=tail_pose(lean, (-.17, -.08, .31, .40), .09))
    if state == 'sad':
        # A quiet, sustained low line. Only the long exhale moves the shoulders.
        sigh = accent(t, .10, .43, .88)
        return dict(chest=.13+.025*sigh, hips=-.035, roll=-.025,
                    lift=-.075-.012*sigh, back=.025, side=-.018,
                    head=(-.025,-.12,-.075-.014*sigh), look=(.24,.015,-.06),
                    ears=((.22,-.53),(.27,.59)),
                    tail=tail_pose(1,(-1.80,-.24,-.12,.12),-.025),
                    squint=.92, brows=((.018,-.42),(.018,.42)))
    if state == 'cry':
        # Two unequal catches of breath, then the head hangs after the chest
        # releases. The asymmetry belongs to the shoulders, not a head shake.
        first = accent(t,.12,.19,.32)
        second = accent(t,.38,.44,.61)
        sob = first+.68*second
        hang = hold(t,.15,.28,.60,.87)
        return dict(chest=.29-.20*sob, hips=-.07, roll=.12*first-.085*second,
                    lift=-.16+.075*sob, back=.045, side=.025*first-.018*second,
                    head=(0,-.17,-.13-.055*hang),
                    look=(.35+.14*hang,-.035-.07*first+.045*second,-.025),
                    ears=((.30,-.66-.05*sob),(.35,.72+.04*sob)),
                    tail=tail_pose(1,(-1.65,-.32,-.16,.14),.025*accent(t,.47,.65,.88)),
                    squint=.10+.26*sob, brows=((.028,-.50),(.028,.50)))
    if state == 'angryCute':
        lash = beat(t, [(0,0),(.09,0),(.14,.24),(.20,-.26),(.28,.16),
                        (.38,0),(.57,0),(.63,-.25),(.70,.23),(.79,-.10),(.91,0),(1,0)])
        brace = accent(t, .08, .22, .46)
        return dict(chest=.24+.025*brace, hips=-.09, lift=-.15-.012*brace,
                    back=-.035, head=(0,-.10,-.015), look=(-.16,0,0),
                    ears=((-.85,-.80),(-.85,.80)), squint=.52,
                    brows=((-.055,.78),(-.055,-.78)),
                    tail=tail_pose(1,(-1.30,-.20,-.25,-.45),lash,.45*lash))
    if state == 'surprised':
        load = accent(t,.01,.06,.11)
        recoil = beat(t,[(0,0),(.055,0),(.15,1.18),(.23,1),(.56,1),(.73,.35),(.94,0),(1,0)])
        ears = hold(t,.025,.10,.57,.88)
        follow = hold(t,.07,.21,.61,.96)
        return dict(plant=True, paws=((0,.035*recoil,.17*recoil),(0,.035*recoil,.17*recoil),(0,0,0),(0,0,0)),
                    chest=-.13*recoil+.09*load, hips=.04*recoil,
                    lift=-.045*load-.015*recoil, back=.07*recoil,
                    head=(0,.025*recoil,.13*recoil), look=(-.28*recoil,0,0),
                    ears=((-.10*ears,.12*ears),(-.10*ears,-.12*ears)),
                    tail=tail_pose(follow,(-.12,-.05,-.07,-.08)),
                    squint=1+.22*recoil, brows=((.065*recoil,0),(.065*recoil,0)))
    if state == 'incorrect':
        recoil = accent(t,.025,.14,.29)
        concern = hold(t,.09,.25,.50,.79)
        shake = beat(t,[(0,0),(.26,0),(.34,.23),(.43,-.24),(.52,.12),(.62,0),(1,0)])
        recover = accent(t,.65,.79,.94)
        return dict(chest=.09*concern-.07*recoil, hips=-.035*concern,
                    lift=-.055*concern, back=.045*recoil,
                    head=(0,-.04*concern,-.04*concern+.04*recoil),
                    look=(.12*concern-.10*recover,.14*concern,shake),
                    ears=((.22*concern,-.52*concern),(-.14*recover,.12*concern)),
                    tail=tail_pose(concern,(-.72,-.16,0,.12),.10*recover),
                    brows=((.045*concern,-.22*concern),(-.01*concern,.24*concern)))
    if state == 'correct':
        gather = accent(t,.01,.09,.19)
        flight = beat(t,[(0,0),(.14,0),(.24,.25),(.30,.23),(.39,0),(1,0)])
        land = accent(t,.34,.42,.55)
        joy = hold(t,.08,.22,.71,.94)
        follow = hold(t,.14,.32,.74,.97)
        return dict(plant=True, chest=.14*gather+.12*land-.08*joy, hips=-.09*gather-.06*land,
                    lift=-.12*gather-.09*land, hop=flight,
                    head=(0,-.025*gather,.025*joy), look=(.10*gather-.14*joy,.035*joy,0),
                    ears=((-.22*joy+.14*land,-.06*gather),(-.22*joy+.14*land,.06*gather)),
                    tail=tail_pose(follow,(-.20,.12,.22,.22),.13*accent(t,.43,.65,.91)),
                    brows=((.025*joy,0),(.025*joy,0)))
    if state == 'dance':
        groove = hold(t,.025,.13,.79,.97)
        swing = beat(t,[(0,0),(.08,0),(.18,1),(.24,1),(.35,-1),(.41,-1),
                         (.52,1),(.58,1),(.69,-1),(.75,-1),(.86,.35),(.98,0),(1,0)])
        dip = sum(accent(t,start,peak,end) for start,peak,end in
                  ((.04,.11,.19),(.23,.29,.37),(.40,.46,.54),(.57,.63,.71),(.74,.81,.91)))
        tail_swing = beat(t,[(0,0),(.13,0),(.26,.32),(.43,-.32),(.60,.32),(.77,-.32),(.97,0),(1,0)])
        # Step on the beat: the forepaw on the unweighted side lifts as the
        # body swings away from it, instead of one paw held up throughout.
        step = lambda amount: (0, -.03*amount, .17*amount)
        return dict(plant=True, paws=(step(max(0, swing)*groove), step(max(0, -swing)*groove), (0, 0, 0), (0, 0, 0)),
                    chest=.16*swing, hips=-.20*swing, roll=.25*swing,
                    side=.10*swing, lift=-.065*groove-.09*dip,
                    head=(-.065*swing,-.025*groove,.025*dip),
                    look=(-.06*groove,-.23*swing,-.17*swing),
                    ears=((-.10*groove-.10*swing,-.12*groove),(-.10*groove+.10*swing,.12*groove)),
                    tail=tail_pose(groove,(-.65,.12,.24,.18),tail_swing))
    if state == 'excited':
        happy = hold(t,.02,.16,.77,.97)
        lean = beat(t,[(0,0),(.07,0),(.22,1),(.30,1),(.47,-.8),(.55,-.8),(.73,.7),(.97,0),(1,0)])
        wag = math.sin(t*math.tau*3)*happy
        u = max(0,min(1,(t-.19)/.19))
        spring = 4*u*(1-u)
        dips = accent(t,.04,.16,.24)+accent(t,.33,.41,.53)
        return dict(plant=True, hop=.23*spring, chest=.17*dips-.06*happy, hips=.08*lean, roll=.11*lean,
                    side=.04*lean, lift=-.035*happy-.115*dips,
                    head=(.075*lean,-.025*happy,.035*happy),
                    look=(-.10*happy,.19*lean,-.10*lean),
                    ears=((-.28*happy,-.16*happy),(-.22*happy,.20*happy)),
                    tail=tail_pose(happy,(-.25,.12,.18,.20),.23*wag))
    if state == 'waiting':
        # Rock onto the haunches to listen, hold eye contact, then release.
        breath = .5-.5*math.cos(t*math.tau*2)
        listen = hold(t,.08,.27,.62,.94)
        ear = hold(t,.03,.16,.55,.84)
        return dict(plant=True, chest=-.055*listen, hips=.075*listen, roll=-.035*listen,
                    lift=-.045*listen-.012*breath, back=.045*listen, side=-.025*listen,
                    head=(.035*listen,0,.04*listen), look=(-.06*listen,.16*listen,-.10*listen),
                    ears=((-.06*ear,-.04*ear),(.20*ear,.26*ear)),
                    brows=((.045*listen,-.10*listen),(-.008*listen,0)))
    if state in ('idle','idle2','blinkIdle','sit','blinkSit'):
        # Separate ear, gaze and weight events. The runtime also supplies
        # small looks and flicks; keep these held offsets sparse and gentle.
        # Drop the legacy paw fidget. Offset the height-only breath because
        # straight standing legs cannot follow it without losing pad contact.
        breath = .5-.5*math.cos(t*math.tau*2)
        seated = state in ('sit','blinkSit')
        alternative = state == 'idle2'
        direction = -1 if alternative or seated else 1
        orient = hold(t,.055,.13,.28,.43)
        glance = hold(t,.14,.27,.47,.66)
        weight = hold(t,.38,.57,.73,.96)
        return dict(plant=True, chest=-.018*weight, hips=(.015 if seated else .025)*weight,
                    roll=direction*(.008 if seated else .024)*weight,
                    side=direction*(.010 if seated else .018)*weight,
                    lift=-.010*breath if seated else -.010*weight-.012*breath,
                    head=(direction*.012*glance,-.008*weight,.008*weight),
                    look=(-.11*glance,direction*.085*glance,direction*(.23 if alternative else .16)*glance),
                    ears=((-.06*orient,-.035*orient),(.12*orient,.09*orient)),
                    squint=1-.88*accent(t,.69,.75,.86) if state in ('blinkIdle','blinkSit') else 1)
    if state == 'ballToss':
        paw, ball = ball_toss(t)
        gather = accent(t,.04,.15,.27)
        # Gaze follows the same arc as the ball, including the floor rebound.
        watch = hold(t,.10,.22,.83,.98)
        up = (ball[2]-.15)/1.35
        return dict(plant=True, paws=((0,0,0),paw,(0,0,0),(0,0,0)),
                    chest=.14*gather-.13*up, hips=.06*up, roll=.08*paw[2],
                    lift=-.085*gather, side=-.035*watch,
                    head=(.025*watch,0,.045*up), look=((.16-.59*up)*watch,-.06*up,.30*watch+.16*up),
                    ears=((-.12*up,.06*watch),(-.12*up,-.04*watch)),
                    tail=tail_pose(watch,(-.40,.05,.25,.32),-.10*up))
    if state == 'scratchPost':
        # Rise with the hind feet planted, rake one paw while the other braces,
        # then reach long once with both before easing back to all fours.
        brace = hold(t, .03, .22, .76, .97)
        strokes = hold(t, .20, .30, .69, .77)
        left = strokes * (.5 + .5*math.sin((t-.24)*math.tau*5))
        right = strokes - left
        return dict(plant=True, lift=.09*brace, back=.04*brace,
                    paws=((0, -.29*brace, .91*brace-.28*left),
                          (0, -.29*brace, .91*brace-.28*right), (0,0,0), (0,0,0)),
                    wrists=(.72*brace-.18*left, .72*brace-.18*right, 0, 0),
                    roll=.045*(left-right), look=(-.17*brace, 0, .04*(right-left)),
                    tail=tail_pose(brace, (-.85,-.15,.08,.22), .08*(right-left)))
    if state == 'knead':
        weight = hold(t, .02, .15, .84, .98)
        rock = math.sin(t*math.tau*3) * weight
        left, right = max(0, rock), max(0, -rock)
        return dict(plant=True, lift=-.065*weight, side=-.035*rock,
                    paws=((0,-.05*left,.16*left), (0,-.05*right,.16*right), (0,0,0), (0,0,0)),
                    wrists=(.26*left,.26*right,0,0), look=(.18*weight, .04*rock, 0),
                    squint=1-.3*weight, roll=-.04*rock)
    if state == 'batToy':
        # A low hunting crouch, rear wiggle, then ONE lateral cut away from the
        # chest. Freeze the far-side follow-through before replacing the paw.
        crouch = hold(t,.02,.17,.70,.96)
        wiggle = (accent(t,.15,.20,.25)-accent(t,.25,.30,.35))
        cock = hold(t,.28,.40,.44,.52)
        swat = hold(t,.44,.52,.66,.88)
        tail = hold(t,.09,.26,.75,.98)
        return dict(plant=True,
                    paws=((-.025*crouch,0,0),
                          (-.10*cock+.32*swat,-.17*cock-.23*swat,.17*cock+.14*swat),(0,0,0),(0,0,0)),
                    chest=.25*crouch, hips=-.12*crouch+.055*wiggle,
                    roll=.07*cock-.13*swat, side=-.045*crouch+.035*wiggle-.025*swat,
                    lift=-.19*crouch, back=-.035*swat,
                    head=(.065*swat,-.10*crouch,-.055*crouch),
                    look=(.14*crouch,-.08*swat,-.18*cock+.29*swat),
                    ears=((.18*crouch,-.12*crouch),(.22*crouch,.16*crouch)),
                    tail=tail_pose(tail,(-1.10,-.12,.16,.22),-.20*swat+.10*wiggle))
    if state == 'yarnRoll':
        # Both paws reach forward close to the floor. Slow alternating presses
        # travel into the shoulders; the low chin stays over the work.
        low = hold(t,.04,.23,.74,.97)
        reach = hold(t,.12,.29,.73,.94)
        rhythm = math.sin((t-.29)*math.tau*3)*hold(t,.24,.32,.70,.82)
        left, right = max(0,rhythm), max(0,-rhythm)
        return dict(plant=True,
                    paws=((.025*reach,-.24*reach+.035*left,.075*left),
                          (-.025*reach,-.24*reach+.035*right,.075*right),(0,0,0),(0,0,0)),
                    chest=.29*low, hips=-.10*low, roll=.05*rhythm,
                    lift=-.22*low, back=-.035*low, side=.018*rhythm,
                    head=(.018*rhythm,-.14*low,-.10*low), look=(.27*low,.035*rhythm,0),
                    ears=((.22*low,-.20*low),(.22*low,.20*low)),
                    tail=tail_pose(hold(t,.11,.30,.79,.99),(-1.32,-.12,.12,.28),.035*rhythm))
    if state == 'featherChase':
        # Look up first, coil, then a two-paw forward pounce. The forepaws
        # land before the hind paws and the head arrives after the shoulders.
        left = accent(t,.20,.29,.395)
        right = accent(t,.39,.48,.565)
        watch = hold(t,.03,.16,.51,.64)
        track = feather_location(t)[0] * .65 * hold(t,.03,.16,.83,.97)
        gather = accent(t,.49,.575,.65)
        flight = beat(t,[(0,0),(.58,0),(.67,1),(.71,.85),(.79,0),(1,0)])
        fore_flight = beat(t,[(0,0),(.58,0),(.67,1),(.70,.85),(.76,0),(1,0)])
        reach = hold(t,.57,.67,.82,.96)
        replace = accent(t,.82,.88,.96)
        land = accent(t,.70,.78,.94)
        tail = hold(t,.11,.30,.83,.98)
        return dict(plant=True,
                    paws=((-.17*left-.035*reach,-.21*left-.24*reach,.35*left+.24*(fore_flight-flight)+.07*replace),
                          (.17*right+.035*reach,-.21*right-.24*reach,.40*right+.24*(fore_flight-flight)+.07*replace),
                          (0,.035*flight,.035*flight),(0,.035*flight,.035*flight)),
                    wrists=(.40*left+.22*fore_flight,.45*right+.22*fore_flight,0,0),
                    side=.065*(left-right), roll=.11*(left-right),
                    chest=-.08*watch+.25*gather+.18*land-.08*flight, hips=-.14*gather-.06*land,
                    lift=-.18*gather-.18*land-.015*watch, hop=.24*flight,
                    back=.035*gather-.065*flight,
                    head=(0,-.06*land,.05*watch-.025*land),
                    look=(-.21*watch+.18*(left+right)+.28*land,.07*(left-right),track),
                    ears=((-.13*watch+.20*gather,.04*watch),(-.13*watch+.20*gather,-.04*watch)),
                    tail=tail_pose(tail,(-.90,-.06,.12,.18),-.25*track))
    if state == 'eating':
        meal = hold(t,.035,.16,.83,.97)
        bite, chew, _ = meal_motion(max(0, min(1, (t-.125)/.75)))
        # An ear hears something between mouthfuls. The eyes follow it,
        # then drift shut for the final swallow.
        listen = accent(t,.46,.52,.59)
        twitch = accent(t,.439,.475,.53)+.6*accent(t,.677,.710,.76)
        swallow = accent(t,.86,.919,.985)
        blink = accent(t,.346,.37,.396)+accent(t,.87,.914,.969)
        return dict(plant=True, hips=-.035*meal, roll=.022*meal,
                    head=(.045*listen, .025*listen, .14*listen+.035*swallow),
                    look=(-.26*listen-.12*swallow,.09*listen,.33*listen-.08*swallow),
                    ears=((.16*meal-.33*twitch,-.12*meal-.18*twitch),(.12*meal+.09*chew,.16*meal)),
                    squint=(1-.92*blink)*(1-.35*bite+.32*listen),
                    whiskers=-.22*bite+.12*chew,
                    brows=((.03*listen,-.12*listen),(.012*listen,0)),
                    tail=tail_pose(meal,(-.74,.07,.17,.20),.09*listen,.14*chew-.18*twitch))
    if state == 'wash':
        lick = accent(t, .12, .26, .42)
        stroke = hold(t, .35, .61, .65, .85)
        fold = hold(t, .51, .64, .69, .87)
        return dict(chest=.065*lick, roll=-.045*stroke,
                    head=(.055*stroke,-.035*lick,-.065*lick-.10*stroke),
                    look=(.16*lick,-.31*stroke,.09*lick),
                    ears=((.05*stroke,0),(.32*fold,.48*fold)), squint=1-.72*stroke)
    return None
