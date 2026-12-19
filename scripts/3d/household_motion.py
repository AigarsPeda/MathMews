"""Film the household's actions into a single Filament timeline per character."""
import math
import json
from math import cos, sin, tau, pi
from pathlib import Path

import bpy
from mathutils import Quaternion, Vector

from native_gltf import compact_buffer_views

# Frames inclusive at 60 fps. Locomotion is sampled by distance, not time.
CLIPS = json.loads(Path('constants/household-clips.json').read_text())
GAITS = json.loads(Path('constants/household-gaits.json').read_text())
UNIT = GAITS['unit']
DOG = {'look','walk','sniff','greet','nap','bow'}
def actions(dog):
    return {k:v for k,v in CLIPS.items() if k in DOG} if dog else {
        k:v for k,v in CLIPS.items() if k not in DOG-{'look','walk'}}


def smooth(t):
    x = min(1,max(0,t))
    return x*x*(3-2*x)


def step(t, stride, lift):
    stance = .56
    if t<stance:
        return (t-stance/2)*stride,0
    swing=(t-stance)/(1-stance)
    return (0.5-smooth(swing))*stance*stride, lift*sin(pi*swing)**2


def dog_walk(rig,t):
    body = rig['Body']
    bob = (1-cos(tau*2*t))*.5
    body.location.z -= 2*(1-bob)+1
    body.location.x += 1.3*sin(tau*t)
    rig['Head'].rotation_euler.x = .035*sin(2*tau*t)
    for s in (-1,1):
        phase = (t+(.5 if s<0 else 0))%1
        for back in (False,True):
            leg = ('Rear' if back else 'Front')+str(s)
            paw = rig['Paw'+leg]
            dy,h = step((phase+(.54 if back else 0))%1,62,7.5)
            angle=math.atan2(dy,33-h)
            rig[leg].rotation_euler.x=angle
            paw.rotation_euler.x=-angle
            # Allow the upper leg to slide inside the rounded shoulder.
            rig[leg].location.z+=1+2*(1-bob)+h-33*(1-cos(angle))
            rig[leg].location.y+=dy-33*sin(angle)
        rig['Ear'+str(s)].rotation_euler.x = .14*sin(2*tau*t-.6)


def plant(rig,side,travel=0,lift=0,roll=0,shift=0,yaw=0):
    """Solve hip, knee and ankle to a floor contact in the travel frame."""
    hip,knee,shoe=[rig[key+str(side)] for key in ('Thigh','Shin','Foot')]
    # Rock around the heel or toe of the actual sole. A positive angle
    # lifts the heel. The contact stays fixed even during weight transfer.
    body=rig['Body']
    local=body.rotation_euler.to_quaternion().inverted()
    facing=Quaternion((0,0,1),yaw)
    ankle=facing @ Quaternion((1,0,0),roll)
    edge=-47.55 if roll>0 else 13.9
    contact=Vector((hip.location.x+shift,travel,lift))+facing @ Vector((0,edge,0))
    target=contact-ankle @ Vector((0,edge,-18))
    delta=local @ (target-body.location)-hip.location
    a,b=-knee.location.z,-shoe.location.z
    bend=math.acos(min(1,max(-1,(delta.length_squared-a*a-b*b)/(2*a*b))))
    down=math.hypot(delta.x,delta.z)
    angle=math.atan2(delta.y,down)-math.atan2(b*sin(bend),a+b*cos(bend))
    hip.rotation_euler=(angle,math.atan2(-delta.x,-delta.z),0)
    knee.rotation_euler.x=bend
    lower=hip.rotation_euler.to_quaternion() @ knee.rotation_euler.to_quaternion()
    shoe.rotation_euler=(lower.inverted() @ local @ ankle).to_euler()


def gait(rig,t,running=False,carrying=False):
    g=GAITS['run' if running else 'walk']
    stance,stride=g['stance'],g['stride']/UNIT
    body,chest,head=rig['Body'],rig['Chest'],rig['Head']
    small='Pullover' in rig
    beat=tau*(t-g['low'])
    body.location.x+=g['sway']*sin(tau*t)/UNIT
    body.location.z+=(g['rise']*(1-cos(2*beat))*.5-g['dip'])/UNIT
    if small and not running:
        # Leave room for the shorter leg to straighten before heel strike.
        body.location.z-=4.2*(.5+.5*cos(2*tau*(t-.015)))
    twist=cos(tau*t-.19)
    if not carrying:
        chest.rotation_euler=((.148 if running else .032)+.014*cos(2*beat-.5),
                              -.021*sin(beat),(.117 if running else .056)*twist)
        head.rotation_euler=(-.74*chest.rotation_euler.x+.014*sin(2*beat-.7),
                             -.6*chest.rotation_euler.y,-.82*chest.rotation_euler.z)
    else:
        head.rotation_euler.x=.18+.014*sin(2*beat)
    for s in (-1,1):
        phase=(t+(.5 if s<0 else 0))%1
        rig['Thigh'+str(s)].location.y-=s*(4 if running else 2.5)*twist
        # The stance moves exactly opposite the actor. Match that velocity
        # at both ends of flight, with the heel folding first in recovery.
        airborne=max(0,(phase-stance)/(1-stance))
        # Finish horizontal travel one baked key before the heel lands.
        swing=smooth(airborne) if running else smooth((airborne-.125)/.75)
        y=stride*(phase-stance/2-swing)
        arc=sin(pi*airborne)**2
        lift=(45 if running else 19)*arc
        heel,toe=(.085,.55) if running else (.18,.33)
        roll=toe*smooth((phase-stance+.15)/.15)-heel*(1-smooth(phase/.10))
        if airborne:
            roll=toe-(toe+heel)*smooth((airborne-.15)/.7)
            if running:
                # Fold the trailing leg before driving the knee forward.
                y+=17*arc
                roll+=.38*arc*(1-airborne)
                lift+=14*arc*sin(tau*airborne)
            else:
                # Clear the floor through the roll from toe to heel.
                lift+=4*sin(pi*airborne)
        plant(rig,s,y,lift,roll)
        if carrying:
            continue
        shoulder,elbow=rig['Sleeve'+str(s)],rig['Forearm'+str(s)]
        wrist=rig['Cup' if s>0 else 'Palm-1']
        swing=s*cos(tau*t-(.26 if small else .18))
        shoulder.location.z+=1.2*sin(2*beat-.38)
        shoulder.rotation_euler.x=(.33+.53*swing if running else .10+(.205 if small else .228)*swing)
        elbow.rotation_euler.x=(-1.26 if running else -.15)+(.13 if running else .10)*s*cos(tau*t-.65)
        wrist.rotation_euler.x=-.085*s*cos(tau*t-.96)


def jump(rig,t):
    # Small two-foot hop. Match the launch and landing speeds to the
    # parabola, absorb the impact through bent knees before standing up.
    sec=t*1.6
    flight=min(1,max(0,(sec-.55)/.4))
    air=4*flight*(1-flight)
    apex=.5*9.81*.2**2/UNIT
    velocity=2*apex/.2
    launch=min(1,max(0,1-(.55-sec)*velocity/(2*47)))**2
    absorb=min(1,max(0,1-(sec-.95)*velocity/(2*41)))**2
    push=launch*absorb
    load=smooth((sec-.05)/.34)*(1-launch)
    land=(1-absorb)*smooth((1.54-sec)/.45)
    bend=load+land
    body,chest,head=rig['Body'],rig['Chest'],rig['Head']
    body.location.y+=27*bend
    body.location.z+=7*push+apex*air-40*load-34*land
    chest.rotation_euler.x=.32*bend+.05*air
    head.rotation_euler.x=-.22*bend-.14*push+.1*land
    back=smooth((sec-.03)/.32)*smooth((.55-sec)/.20)
    up=smooth((sec-.36)/.3)*smooth((1.14-sec)/.38)
    for s in (-1,1):
        plant(rig,s,21*air**2,apex*air+17*air**2,.39*push+.08*air)
        shoulder=rig['Sleeve'+str(s)]
        shoulder.location.z+=5*up
        shoulder.rotation_euler=(.57*back-1.42*up+.32*land,-s*(.22*up+.1*bend),0)
        rig['Forearm'+str(s)].rotation_euler.x=-.37*up-.20*bend
        rig['Cup' if s>0 else 'Palm-1'].rotation_euler.x=.19*(back-up)


def gesture(rig,t,wave):
    # Lead with the eyes, then lift the shoulder. The wrist follows the
    # elbow on both the greeting and the slower overhead side stretch.
    side=-1 if 'Pullover' in rig else 1
    reach=smooth((t-.05)/.24)*smooth((.98-t)/.26)
    arm=smooth((t-.08)/.24)*smooth((.94-t)/.24)
    hand=smooth((t-.075)/.22)*smooth((.95-t)/.19)
    glance=smooth(t/.2)*smooth((1-t)/.19)
    sway=side*reach
    body,chest,head=rig['Body'],rig['Chest'],rig['Head']
    body.location.x+=sway*6
    body.location.z-=reach*2
    for s in (-1,1):
        plant(rig,s)
    chest.rotation_euler.y=-(.037 if wave else .17)*sway
    chest.rotation_euler.z=-.09*sway
    head.rotation_euler=(glance*(.06*sin(2*tau*t) if wave else -.16),-.04*sway,.14*side*glance)
    shoulder,elbow=rig['Sleeve'+str(side)],rig['Forearm'+str(side)]
    wrist=rig['Cup' if side>0 else 'Palm-1']
    shoulder.location.z+=(7 if wave else 11)*reach
    shoulder.location.y-=4*reach
    pulse=tau*2.2*smooth((t-.23)/.56)
    if wave:
        shoulder.rotation_euler=(-.32*arm,-side*(1.15+.04*sin(pulse+.4))*arm,0)
        elbow.rotation_euler.y=-side*(1.9+.43*sin(pulse))*hand
        wrist.rotation_euler.y=-side*.36*hand*sin(pulse-.67)
        wrist.rotation_euler.z=side*1.17*hand
    else:
        shoulder.rotation_euler=(-.24*arm,-side*2.30*arm,0)
        elbow.rotation_euler.y=-side*(.68+.12*sin(tau*t))*hand
        wrist.rotation_euler.y=-side*.2*hand
    rig['Forearm'+str(-side)].rotation_euler.x=-.22*reach


def sip(rig, pose, t):
    # Solve the shoulder and elbow to the near rim of the cup. Keep the
    # paper cup upright until it reaches the mouth, then tilt at the wrist.
    shoulder, elbow, wrist = rig['Sleeve1'], rig['Forearm1'], rig['Cup']
    head = rig['Head']
    head.rotation_euler = (.14*pose, 0, .19*pose)
    lips = Vector((0, -33.5, 10.5 if shoulder.location.x < 40 else 8.5))
    mouth = head.location + head.rotation_euler.to_quaternion() @ lips
    tilt = Quaternion((1,0,0), -pose*(.17+.28*sin(pi*t)**6))
    goal = mouth - tilt @ Vector((-16, 1, 28)) - shoulder.location
    # The elbow lies on the intersection of two spheres around the wrist
    # and shoulder. Choose the outward, lowered side of that circle.
    a,b = elbow.location.length, wrist.location.length
    axis = goal.normalized()
    pole = Vector((.59, -.75, -.85))
    offset = (a*a - b*b + goal.length_squared) / (2 * goal.length)
    joint = axis * offset + (pole - axis * pole.dot(axis)).normalized() * math.sqrt(max(0,a*a - offset*offset))
    arm = elbow.location.rotation_difference(joint)
    fore = wrist.location.rotation_difference(goal - joint)
    # Blend in joint space to arc the hand out clear of the jacket.
    upper = Quaternion().slerp(arm, pose)
    lower = Quaternion().slerp(arm.inverted() @ fore, pose)
    shoulder.rotation_euler = upper.to_euler()
    elbow.rotation_euler = lower.to_euler()
    wrist.rotation_euler = ((upper @ lower).inverted() @ tilt).to_euler()


EFFECTS = {'Drops','Steam','Suds'}
PROPS = {'Bowl','Paper','Spoon','Mug','Laptop','Broom','Can','Book','Phone','Sketchpad','Pencil',
         'PlateA','PlateB','FoodA','SpoonA','SpoonB','Rack','LinenShelf','BrushCup',
         'BrushAlex','BrushMia','FoldAlex','FoldMia','DayAlex','DayMia','DuvetAlex','DuvetMia'}


def hands_at(rig, side, goal, weight):
    """Two-bone IK in torso space. Bias elbows outward to clear the torso."""
    shoulder, elbow = rig['Sleeve'+str(side)], rig['Forearm'+str(side)]
    wrist = rig['Cup' if side>0 else 'Palm-1'].location
    delta=Vector(goal)-shoulder.location
    axis=delta.normalized()
    pole=Vector((side*.8,.18,-1))
    a,b=elbow.location.length,wrist.length
    offset=(a*a-b*b+delta.length_squared)/(2*delta.length)
    joint=axis*offset+(pole-axis*pole.dot(axis)).normalized()*math.sqrt(max(0,a*a-offset*offset))
    arm=elbow.location.rotation_difference(joint)
    fore=wrist.rotation_difference(delta-joint)
    shoulder.rotation_euler=Quaternion().slerp(arm,weight).to_euler()
    elbow.rotation_euler=Quaternion().slerp(arm.inverted() @ fore,weight).to_euler()
    rig['Cup' if side>0 else 'Palm-1'].rotation_euler=Quaternion().slerp(fore.inverted(),weight).to_euler()


def turn(rig,t,carrying):
    # A quarter turn in the moving root frame. Filament retargets these
    # two contacts to the actual angle and direction of the corner.
    body=rig['Body']
    angle=pi*.5*smooth(t)
    body.location.z-=5*sin(pi*t)**2
    body.location.x-=5*sin(tau*t)
    for side in (-1,1):
        u=max(0,min(1,(t-(0 if side>0 else .5))*2))
        yaw=pi*.5*smooth(u)-angle
        x=rig['Thigh'+str(side)].location.x
        plant(rig,side,x*sin(yaw),15*sin(pi*u)**2,shift=x*(cos(yaw)-1),yaw=yaw)
    if not carrying:
        # Shift the shoulders over the planted shoe. The runtime
        # adds a directional gaze lead for the actual turn, either way.
        rig['Chest'].rotation_euler.y=.028*sin(tau*t)
        for side in (-1,1):
            rig['Sleeve'+str(side)].rotation_euler.x=.055+side*.075*sin(tau*t)


def sit(rig,t,small):
    # The root follows the seat arc in residentPoint. Author against the
    # middle cushion height, then solve the actual height in the player.
    seat=GAITS['seat']
    distance=seat['mia' if small else 'alex']
    u=min(t,1-t)*8
    back=smooth(u/.86)
    down=smooth((u-.86)/.84)
    lean=sin(pi*down)
    travel=seat['step']*back+(distance-seat['step'])*down
    drop=(rig['Body'].location.z*UNIT-.622-seat['hip'])*down+.024*lean+.018*sin(pi*back)
    rig['Chest'].rotation_euler.x=.31*lean+.075*down
    for side in (-1,1):
        step=smooth((u-(0 if side>0 else .43))/.43)
        plant(rig,side,(seat['step']*step-travel)/UNIT,drop/UNIT+13*sin(pi*step))
    return down


def daily(rig,action,t):
    body, chest, head=rig['Body'], rig['Chest'], rig['Head']
    f=rig['Sleeve1'].location.x<40
    r=.84 if f else 1
    height=245 if f else 275
    weight=smooth(t*6)*smooth((1-t)*6)
    phase=tau*t
    def prop(name,p,angle=(0,0,0),amount=1):
        ob=rig[name]
        ob.location=p
        ob.rotation_euler=angle
        ob.scale=(max(.0001,amount*r),)*3
    grip=Vector((0,-103,321-height))
    holding=action in ('phone','photo','read','sketch','sweep','water','book','coffee','serve','throw')
    def hand(side,p,w=weight):
        if holding:
            # Match both wrists exactly at the take/carry/use/put seams.
            p=(grip+Vector((32*side,4,2))).lerp(Vector(p),w)
            p=chest.rotation_euler.to_quaternion().inverted() @ p
            w=1
        hands_at(rig,side,p,w)
    head.rotation_euler.x=.27 if holding else .27*weight

    if action=='turn':
        turn(rig,t,False)
        return
    if action in ('take','lower','carry','turnCarry'):
        if action in ('carry','turnCarry'):
            if action=='carry':
                gait(rig,t,carrying=True)
            else:
                turn(rig,t,True)
                head.rotation_euler.x=.27
            hold=1
        else:
            grab=smooth((t-.36)/.42)
            hold=smooth(t/.36)
            reach=hold*(1-grab)
            low=action=='lower'
            back=(33 if low else 12)*reach
            drop=(72 if low else 9)*reach
            body.location.y+=back
            body.location.z-=drop
            chest.rotation_euler.x=(.59 if low else .22)*reach
            head.rotation_euler.x=.27*hold
            for side in (-1,1):
                plant(rig,side)
            target=Vector((0,-146-back,(169 if low else 294)-height+drop))
            grip=chest.rotation_euler.to_quaternion().inverted() @ target.lerp(grip,grab)
        for side in (-1,1):
            hand(side,grip+Vector((32*side,4,2)),hold)
        return
    if action=='talkWave' and t<.3:
        gesture(rig,t/.3,True)
        return
    if action in ('talk','talkWave'):
        # One speaks while the other listens. Match the two lines of dialogue.
        local=(t-(.5 if f else 0))*2
        # The greeting is the first gesture of the line. Resume the
        # normal eight-second score at 2.4 s, with the same listener cue.
        if action=='talkWave':
            weight*=smooth((t-.3)/.1)
        voice=smooth(local*5)*smooth((1-local)*5)*weight
        nod=sin(phase*5)*(.04+.09*(1-voice))
        head.rotation_euler.x=weight*((-.14 if f else .16)+nod)
        head.rotation_euler.z=weight*.11*sin(phase*2)
        side=-1 if f else 1
        hand(side,(side*(79+12*sin(phase*4)),-93,65+18*sin(phase*5)),voice)
        hand(-side,(-side*56,-50,21),voice*.62)
        return
    if action=='hug':
        # Step forwards, reach around the opposite shoulder and settle.
        # The taller partner reaches above the other's arms.
        close=smooth((t-.05)/.29)*smooth((.95-t)/.29)
        step=smooth((t-.055)/.225)*smooth((.945-t)/.225)
        body.location.y-=.34*close/UNIT
        body.location.x-=(.039*close+.026*sin(pi*close))/UNIT
        body.location.z-=(.09*close**2+.023*sin(pi*close))/UNIT
        chest.rotation_euler.x=(.045 if f else .105)*close
        chest.rotation_euler.y=-.095*close
        plant(rig,-1)
        plant(rig,1,-.46*step/UNIT,17*sin(pi*step))
        head.rotation_euler.y=-.21*close
        head.rotation_euler.z=.33*close
        head.rotation_euler.x=(.06 if f else .24)*close
        for side in (-1,1):
            wide=side*(102-76*close)
            high=(65 if f else 124)+side*11+4*sin(phase*3)
            hand(side,(wide,-105-19*close,high),weight)
        return
    if action=='coffee':
        lift=smooth(4*t)*smooth(4*(1-t))
        p=Vector((31,-45,(160 if f else 200)+18+76*(1-lift)))
        hand(1,p,lift)
        hand(-1,grip+Vector((-30,0,9)),lift)
        head.rotation_euler.x=.27-.11*lift
        return
    if action in ('cook','eat','serve'):
        eating=action=='eat'
        serving=action=='serve'
        centre=Vector((0,-151,(335 if eating else 294)-height))
        if serving:
            hand(-1,grip+Vector((-37,0,-2)))
        else:
            hand(-1,centre+Vector((-35,12,4)))
        lift=smooth((t-.18)*4)*smooth((.82-t)*4) if eating else 0
        spoon=centre+Vector((31+12*cos(phase*4),10*sin(phase*4),24+4*sin(phase*8)))
        if serving:
            spoon=spoon.lerp(grip+Vector((18,0,33)),smooth((t-.3)*3)*smooth((.9-t)*4))
        head.rotation_euler.x=weight*(.38-.2*lift)+(.27*(1-weight) if serving else 0)
        if eating:
            lips=head.location+head.rotation_euler.to_quaternion() @ Vector((0,-34,10.5 if f else 8))
            bite=GAITS['bite']
            x=math.sqrt(bite['tip']**2-bite['forward']**2-bite['below']**2)
            palm=lips+Vector((x,-bite['forward'],-bite['below']))/UNIT
            spoon=spoon.lerp(palm,lift)
        hand(1,spoon)
    elif action=='work':
        centre=Vector((0,-128,318-height))
        hand(-1,centre+Vector((-47,8,-9))*r)
        hand(1,centre+Vector((25+18*sin(phase*3),14,15+6*sin(phase*17)))*r)
        head.rotation_euler.x=(.21+.08*sin(phase*3))*weight
        head.rotation_euler.z=.12*sin(phase*2)*weight
    elif action=='read':
        centre=Vector((0,-114,98+7*sin(phase*2)))*r
        for s in (-1,1):
            hand(s,centre+Vector((s*63,8,-15))*r)
        head.rotation_euler.z=weight*(.26*sin(phase*3))
    elif action=='sketch':
        centre=Vector((-19,-115,92))*r
        hand(-1,centre+Vector((-40,18,-22))*r)
        nib=centre+Vector((26+19*cos(phase*6),23-9*sin(phase*6),10+13*sin(phase*6)))*r
        hand(1,nib)
        head.rotation_euler.y=weight*.16*sin(phase*2)
    elif action=='sweep':
        # The bristle tips stay at floor height as the handle rocks.
        x=77*sin(phase*3)*r
        a=-x*.00095
        for s in (-1,1):
            h=(height+71+s*28)*r
            hand(s,(x+h*sin(a)+7*s,-113*r-.057*h,h*cos(a)-height))
        head.rotation_euler.z=.26*sin(phase*3)*weight
    elif action=='water':
        pour=smooth((t-.2)*6)*smooth((.8-t)*6)
        tilt=.96*pour
        centre=Vector((6,-117,74+27*pour))*r
        for s in (-1,1):
            hand(s,centre+Vector((s*32,7,-4))*r)
        nozzle=centre+Vector((0,-90*cos(tilt)-26*sin(tilt),-90*sin(tilt)+26*cos(tilt)))*r
        prop('Drops',nozzle-Vector((0,0,9+10*sin(phase*9))),amount=pow(pour,5))
    elif action=='throw':
        # Ball leaves Mia's hand at 1.20 s. She reaches down for the return.
        release=smooth((6*t-.70)/.50)
        reach=smooth(6*t/.45)*smooth((1.85-6*t)/.65)
        catch=smooth((6*t-4.1)/.7)*smooth((6-6*t)/.6)
        body.location.y+=16*catch
        body.location.z-=24*catch
        chest.rotation_euler.x=.47*catch
        for side in (-1,1):
            plant(rig,side)
        toss=Vector((53,-45-105*release,46+97*release))
        # Let both arms relax after release. Recover the grip on the way up.
        wind=smooth(6*t/.42)
        recovered=smooth((6*t-5.4)/.6)
        if 6*t<1.2:
            hand(1,toss,wind)
        elif 6*t<4.1:
            hands_at(rig,1,toss,reach)
        else:
            pickup=Vector((36,-146,200-height+24))
            goal=pickup.lerp(grip+Vector((32,4,2)),recovered)
            hands_at(rig,1,chest.rotation_euler.to_quaternion().inverted() @ goal,catch+recovered)
        hands_at(rig,-1,grip+Vector((-32,4,2)),1-wind+recovered)
        head.rotation_euler.x=.27-.34*reach+.18*catch
    elif action=='bath':
        # A soft, dense steam mask closes before sitting and opens after rising.
        cover=smooth(t*10)*smooth((1-t)*10)
        down=smooth((t-.11)*6)*smooth((.89-t)*6)
        body.location.z-=down*161
        prop('Steam',(0,0,23+24*down),(0,0,phase),cover*1.35)
        prop('Suds',(0,0,25+14*sin(phase*4)),(0,0,phase*.24),down*1.2)
        head.rotation_euler.x=-.3*down
    elif action in ('phone','photo'):
        call=action=='phone'
        p=Vector((53,-14,head.location.z+10) if call else (9,-125,162*r+6*sin(phase*2)))
        hand(1,p+Vector((7,0,-9)))
        if call:
            hands_at(rig,-1,grip+Vector((-32,4,2)),1-weight)
        else:
            hand(-1,p+Vector((-16,0,-11)))
        head.rotation_euler.x=.27+weight*(-.15+.11*sin(phase*4))
        head.rotation_euler.y=-.12*weight if call else 0
    elif action=='lie':
        # Push back on the mattress, bring each heel up separately and
        # settle on the pillow. The last four seconds form a breathing loop.
        u=t*8
        recline=smooth((u-1.42)/2.36)
        breath=sin(tau*max(0,u-4)/4)
        chest.rotation_euler.x=.075+.24*sin(pi*smooth(u/1.36))-1.525*recline+.012*breath
        chest.location.y-=1.4*breath
        head.rotation_euler.x=.32-.08*recline+.12*(1-smooth(u/.6))
        head.rotation_euler.y=.25*(1-smooth(u/.6))
        head.rotation_euler.z=(-.23 if f else .16)*recline
        for s in (-1,1):
            lift=smooth((u-(.12 if (s>0)==f else .49))/1.51)
            extend=smooth((u-1.34)/1.93)
            curl=sin(pi*lift)*.49+(lift-extend)*.62
            rig['Thigh'+str(s)].rotation_euler=(-1.5-.085*extend-curl,-s*.055*extend,0)
            rig['Shin'+str(s)].rotation_euler.x=1.48*(1-lift)+.13*extend+1.14*curl
            rig['Foot'+str(s)].rotation_euler.x=-.11*extend-.18*curl
            palm=Vector((s*34,-94,32)).lerp(Vector((s*71,12,-9))*r,smooth(u/.62))
            # Release the inside of the fold and rest the palm alongside
            # the ribs. A wrist on top of the stomach breaks the quilt.
            tuck=Vector((s*56,-17,27))*r if (s>0)==f else Vector((s*65,-14,-13))*r
            hand(s,palm.lerp(tuck,smooth((u-1.38)/1.97)),1)
    elif action=='wake':
        # First free the shoulders and sit up. The pelvis stays on the
        # pillow mark until the player has cleared the duvet and braced.
        u=6*t
        side=1 if f else -1
        rise=smooth((u-1.08)/1.69)
        look=smooth((u-.24)/.78)
        swivel=smooth((u-2.33)/.88)*(1-smooth((u-3.34)/1.01))
        load=sum(sin(pi*smooth((u-start)/span)) for start,span in ((2.64,.8),(3.68,.84),(4.59,.78)))
        settle=smooth((u-5.31)/.69)
        chest.rotation_euler.x=-1.45+1.525*rise+.16*sin(pi*rise)+.127*load
        chest.rotation_euler.z=side*.16*swivel
        chest.rotation_euler.y=side*.075*(sin(pi*rise)-.5*load)
        head.rotation_euler.x=.24+.245*look-.225*rise+.18*settle
        head.rotation_euler.z=(-.23 if f else .16)*(1-look)+side*(.21*look*(1-settle)+.23*swivel)
        head.rotation_euler.y=.25*settle
        for s in (-1,1):
            outer=s==side
            # Fold one knee before the other, swing both heels clear
            # of the folded quilt, then lower the outside leg first.
            draw=smooth((u-(1.96 if outer else 2.29))/1.12)
            lower=smooth((u-(4.53 if outer else 4.86))/.95)
            # Let the heels swing at different times during the turn.
            sweep=sin(pi*smooth((u-(2.95 if outer else 3.26))/1.62))
            bend=(.55+(.14 if outer else .055)*sweep)*draw
            lift=(.084+.10*sweep)*draw*(1-lower)
            rig['Thigh'+str(s)].rotation_euler=(
                (-1.585-bend-lift)*(1-lower)-1.5*lower,
                -s*.055*(1-draw), side*(.15 if outer else -.105)*swivel)
            rig['Shin'+str(s)].rotation_euler.x=(.13+1.88*bend)*(1-lower)+1.48*lower
            rig['Foot'+str(s)].rotation_euler.x=(-.11-.34*draw)*(1-lower)+.11*sin(pi*lower)
            # Match both ankles to the first high-seat descent sample.
            # The heel roll and width here are the exported rig's values.
            if u>5.47:
                joints=[rig[k+str(s)] for k in ('Thigh','Shin','Foot')]
                prior=[j.rotation_euler.copy() for j in joints]
                lead=.042 if s==1 else 0
                ease=sin((2-1.58-lead)*11)*math.exp(-4.6*(2-1.58))
                reach=(.341 if f else .382)+.047*ease
                plant(rig,s,-reach/UNIT,(.344 if f else .389)/UNIT,
                      .16+.045*ease,s*(24 if f else 29)-joints[0].location.x)
                mix=smooth((u-5.47)/.53)
                for j,old in zip(joints,prior):
                    j.rotation_euler=old.to_quaternion().slerp(j.rotation_euler.to_quaternion(),mix).to_euler()
            tucked=Vector((s*56,-17,27) if outer else (s*65,-14,-13))*r
            support=Vector((s*73,6,-6))*r
            palm=tucked.lerp(support,smooth((u-(1.68 if outer else .9))/.83))
            palm.z+=13*swivel
            hand(s,palm.lerp(Vector((s*34,-94,32)),settle),1)
    elif action in ('book','rest'):
        seated=sit(rig,t,f)
        if action=='rest':
            breath=seated*sin(phase*2)
            chest.rotation_euler.x-=.023*breath
            chest.location.z+=1.55*breath
            head.rotation_euler.x=.44*seated+.014*breath
            head.rotation_euler.y=.25*seated
            for s in (-1,1):
                hand(s,(s*34,-94,32),seated)
            return
        reading=weight
        centre=Vector((0,-117,88+3*sin(phase*4)))*r
        opened=smooth((reading-.3)/.7)
        hand(1,centre+Vector((28+8*opened,9*(1-opened),-7-3*opened))*r)
        hand(-1,centre+Vector((-43,4,-12))*r)
        head.rotation_euler.x=.27+reading*.09
        head.rotation_euler.z=.15*sin(phase*5)*reading


def dog_pose(rig,action,t,pose):
    head=rig['Head']
    if action=='nap':
        rig['Body'].location.z-=pose*(19+1.6*sin(tau*t*3))
        head.location.z-=pose*21
        head.rotation_euler.x=pose*.61
        head.rotation_euler.y=.22*pose
        for s in (-1,1):
            for leg in ('Front','Rear'):
                joint=rig[leg+str(s)]
                joint.location.z+=3*pose
                joint.scale.z=1-.48*pose
    elif action=='bow':
        rig['Body'].rotation_euler.x=.43*pose
        head.rotation_euler.x=-.42*pose
        for s in (-1,1):
            rig['Ear'+str(s)].rotation_euler.y=s*.27*sin(tau*t*4)*pose
            rig['Front'+str(s)].location.z+=14*pose
            rig['Rear'+str(s)].location.z-=10*pose


def animate(rig,dog):
    rest={key:o.location.copy() for key,o in rig.items()}
    for action,(start,end) in actions(dog).items():
        for frame in range(start,end+1,3):
            t=(frame-start)/(end-start)
            for key,ob in rig.items():
                ob.rotation_euler=(0,0,0)
                ob.location=rest[key]
                ob.scale=(.0001 if key in EFFECTS else 1,)*3
            head=rig['Head']
            pose=smooth(4*t)*smooth(4*(1-t))
            if dog:
                rig['Tail'].rotation_euler.y=sin(tau*t*(2 if action=='walk' else 5))*(.08 if action=='nap' else .78)
            if dog and action=='walk':
                dog_walk(rig,t)
            elif action in ('walk','run'):
                gait(rig,t,running=action=='run')
            elif action=='jump':
                jump(rig,t)
            elif action in ('wave','stretch'):
                gesture(rig,t,action=='wave')
            elif action=='look':
                head.rotation_euler.z=.22*sin(tau*t)
                head.location.z+=sin(tau*t)*(.9 if dog else 1.6)
            elif dog:
                if action in ('nap','bow'):
                    dog_pose(rig,action,t,pose)
                elif action=='sniff':
                    # Lower the chest, nose forward, ears lag behind.
                    rig['Body'].rotation_euler.x=.25*pose
                    head.rotation_euler.x=pose*(.68+.12*cos(tau*4*t))
                    head.rotation_euler.z=.34*pose*sin(tau*t)
                    head.location.y-=pose*11
                    head.location.z-=pose*15
                    for s in (-1,1):
                        rig['Ear'+str(s)].rotation_euler.x=-.64*pose
                        for rear in (False,True):
                            leg=rig[('Rear' if rear else 'Front')+str(s)]
                            leg.rotation_euler.x=-.25*pose
                            leg.location.z+=math.tan(.25*pose)*(-leg.location.y)
                else:
                    head.rotation_euler.y=pose*(.40 if t<.49 else .40-.68*smooth((t-.49)*6))
                    head.rotation_euler.x=pose*-.28
                    for s in (-1,1):
                        rig['Ear'+str(s)].rotation_euler.y=-head.rotation_euler.y*.65
            elif action!='shelf':
                daily(rig,action,t)
            else:
                # Reach for a shelf, then look back.
                rig['Sleeve-1'].rotation_euler.x=-1.26*pose
                rig['Forearm-1'].rotation_euler.x=(-.8+.26*sin(tau*t*2))*pose
                head.rotation_euler.z=-.32*pose
                head.rotation_euler.x=-.16*pose
            for obj in rig.values():
                for key in ('location','rotation_euler','scale'):
                    obj.keyframe_insert(data_path=key,frame=frame)


def trim_holds(dest):
    """Keep the first and last key of each hold. In particular a hidden
    book or phone doesn't need thousands of identical transform samples."""
    import struct
    data=dest.read_bytes()
    size=struct.unpack_from('<I',data,12)[0]
    doc=json.loads(data[20:20+size])
    binary=bytearray(data[28+size:])
    accessors,views=doc['accessors'],doc['bufferViews']
    clocks={}
    # Blender shares output accessors between sibling clothing layers.
    # A trimmed output needs the same reduced clock at every use.
    trimmed={}
    animation=doc['animations'][0]
    if dest.stem in ('alex','mia'):
        # Scene sampling records inverse-parent roundoff on rigid mesh
        # children. Filament must leave their runtime outfit scales alone.
        # Only the pivots are keyed. Keep the bath effects separate.
        def driven(channel):
            target=channel['target']
            node=doc['nodes'][target['node']]
            if 'mesh' not in node or node['name'].startswith(('Steam','Suds','Drops')):
                return True
            assert ' surface' in node['name'] and target['path']=='translation'
            output=accessors[animation['samplers'][channel['sampler']]['output']]
            view=views[output['bufferView']]
            offset=view.get('byteOffset',0)+output.get('byteOffset',0)
            samples=struct.unpack_from('<%df'%(3*output['count']),binary,offset)
            assert max(map(abs,samples))<.001, node['name']
            return False
        animation['channels']=[c for c in animation['channels'] if driven(c)]
    used=sorted({c['sampler'] for c in animation['channels']})
    retained={animation['samplers'][i]['output'] for i in used}
    for sampler in animation['samplers']:
        assert sampler['interpolation']=='LINEAR'
        track=sampler['output']
        if track in trimmed:
            sampler['input']=trimmed[track]
            continue
        output=accessors[track]
        view=views[output['bufferView']]
        n=output['count']
        stride=view['byteLength']//n
        src=view['byteOffset']
        if track in retained:
            values=[binary[src+i*stride:src+(i+1)*stride] for i in range(n)]
            keep=[i for i in range(n) if i in (0,n-1) or not values[i-1]==values[i]==values[i+1]]
        else:
            # Keep indices stable for the mesh accessors. The unused
            # outputs share a single tiny buffer after compaction.
            values=[bytes(stride)]*n
            keep=[0,n-1]
        if len(keep)==n:
            continue
        chunk=b''.join(values[i] for i in keep)
        view['byteOffset']=len(binary)
        view['byteLength']=len(chunk)
        binary.extend(chunk)
        output['count']=len(keep)
        key=(sampler['input'],tuple(keep))
        if key not in clocks:
            times=accessors[sampler['input']]
            offset=views[times['bufferView']]['byteOffset']
            clocks[key]=len(accessors)
            accessors.append(dict(times,bufferView=len(views),count=len(keep)))
            views.append(dict(buffer=0,byteOffset=len(binary),byteLength=4*len(keep)))
            binary.extend(b''.join(binary[offset+4*i:offset+4*i+4] for i in keep))
        trimmed[track]=sampler['input']=clocks[key]
    indices={old:new for new,old in enumerate(used)}
    animation['samplers']=[animation['samplers'][i] for i in used]
    for c in animation['channels']:
        c['sampler']=indices[c['sampler']]
    doc['buffers'][0]['byteLength']=len(binary)
    header=json.dumps(doc,separators=(',',':')).encode()
    header+=b' '*(-len(header)%4)
    dest.write_bytes(struct.pack('<4sIIII',b'glTF',2,28+len(header)+len(binary),len(header),0x4e4f534a)+header+
                     struct.pack('<II',len(binary),0x004e4942)+binary)
    compact_buffer_views(dest)


def garment_folds(piece,knit):
    """Two independent sides of a continuous hem, driven by the final thighs."""
    basis=piece.shape_key_add(name='Basis')
    # Both garment pivots are 132 units above the pelvis. Work on the
    # joined surface so seams, petals and buttons follow the same field.
    for side,label in ((-1,'Left'),(1,'Right')):
        walk=piece.shape_key_add(name=label+' stride',from_mix=False)
        lap=piece.shape_key_add(name=label+' lap',from_mix=False)
        for i,v in enumerate(basis.data):
            x,y,z=v.co
            h=z+132
            front=smooth((27-y)/52)
            share=smooth(.5+side*x/52)
            lower=share*(1-smooth((h+22)/113))
            # The front of the knit rides over a knee. A tailored jacket
            # opens slightly at its sides and has a firmer, straighter hem.
            roll=lower*(.16+.84*front)
            walk.data[i].co+=(Vector((side*3.5,-15 if knit else -12,15 if knit else 10))*roll)
            # Spread the seated fold up the torso. Concentrating it in a
            # narrow strip crushes the lower petals and the jacket front.
            gather=share*max(0,(123-h)/161)*(.26+.74*front)
            lap.data[i].co+=Vector((side*4,-6,67 if knit else 62))*gather

    # The rear hem stays over the waistband when bending. Counter some
    # of the chest rotation only below the ribs. The collar is fixed.
    back=piece.shape_key_add(name='Back drape',from_mix=False)
    for i,v in enumerate(basis.data):
        x,y,z=v.co
        h=z+132
        roll=smooth((y+20)/45)*(1-smooth((h+12)/92))
        # Leave room for the trousers in a deep squat. Turn only the
        # bottom edge inwards so the back still covers the seat.
        inset=4+10*smooth((-h-8)/28)
        back.data[i].co+=Vector((math.copysign(7,x),-inset,-37))*roll


def duvet_folds(piece, mia):
    """Keep the outer seam on the mattress while pulling the inner seam over the feet."""
    basis=piece.shape_key_add(name='Basis')
    folded=piece.shape_key_add(name='Folded',from_mix=False)
    raised=piece.shape_key_add(name='Raised edge',from_mix=False)
    for i,vertex in enumerate(basis.data):
        x,y,z=vertex.co
        across=(-1 if mia else 1)*x/(126*UNIT)
        edge=smooth((across+1)/1.01)
        foot=smooth((-.535-y)/.088)
        folded.data[i].co.z=.23*z+.006
        # A soft ridge moves with the hand. Both the outside seam and
        # the very end stay down instead of translating the whole duvet.
        top=smooth((y+.22)/.68)
        height=(.31+.075*top+.019*cos(11*y))*(1-foot)*edge
        raised.data[i].co.z=.16*z+height


def export(name,root,index,col,rig):
    # A single vertex-coloured primitive per moving joint keeps draw calls
    # independent of the number of buttons, curls, laces and other details.
    bpy.context.view_layer.update()
    material=bpy.data.materials.new(name+' palette')
    material.diffuse_color=(1,1,1,1)
    surface=material.node_tree.nodes.get('Principled BSDF')
    surface.inputs['Base Color'].default_value=(1,1,1,1)
    surface.inputs['Roughness'].default_value=.69
    material.roughness=.69
    material.use_backface_culling=False
    kit=[]
    for key,joint in rig.items():
        verts,faces,colors=[],[],[]
        for piece in list(joint.children):
            if piece.type!='MESH':
                continue
            data=piece.data
            begin=len(verts)
            color=tuple(data.materials[0].diffuse_color)
            if joint==rig.get('Steam'):
                color=(*color[:3],(.91,.67,.40,.22,.07)[begin//len(data.vertices)])
            colors.extend([color]*len(data.vertices))
            verts.extend([piece.matrix_local@v.co for v in data.vertices])
            faces.extend([tuple(begin+i for i in p.vertices) for p in data.polygons])
            bpy.data.objects.remove(piece,do_unlink=True)
        if not verts:
            continue
        data=bpy.data.meshes.new(joint.name)
        data.from_pydata(verts,[],faces)
        if joint==rig.get('Steam'):
            mist=material.copy()
            mist.name='Privacy mist'
            mist.surface_render_method='BLENDED'
            mist.node_tree.nodes.get('Principled BSDF').inputs['Alpha'].default_value=.99
            data.materials.append(mist)
        else:
            data.materials.append(material)
        data.polygons.foreach_set('use_smooth',[True]*len(faces))
        tint=data.color_attributes.new(name='Tint',type='BYTE_COLOR',domain='POINT')
        tint.data.foreach_set('color',[v for c in colors for v in c])
        data.color_attributes.active_color=tint
        piece=bpy.data.objects.new(joint.name+' surface',data)
        col.objects.link(piece)
        garment=key.removeprefix('Night ')
        if garment in ('Pullover','Blazer'):
            garment_folds(piece,garment=='Pullover')
        if key.startswith('Night '):
            # Layer meshes are siblings, never ancestors of day joints.
            piece.parent=joint.parent
            piece.scale=(.0001,)*3
        elif key not in PROPS:
            piece.parent=joint
        else:
            from mathutils import Matrix
            data.transform(Matrix.Scale(.00335,4))
            piece.name='Prop '+key
            if key in ('DuvetAlex','DuvetMia'):
                duvet_folds(piece,key=='DuvetMia')
            kit.append(piece)
            if key=='FoodA':
                other=piece.copy()
                other.name='Prop FoodB'
                col.objects.link(other)
                kit.append(other)
    for key in list(rig):
        if key.startswith('Night '):
            bpy.data.objects.remove(rig.pop(key),do_unlink=True)
    if kit:
        bpy.ops.object.select_all(action='DESELECT')
        for item in kit:
            item.select_set(True)
        dest=Path('assets/3d/household/props.glb')
        dest.parent.mkdir(exist_ok=True,parents=True)
        bpy.ops.export_scene.gltf(filepath=str(dest.resolve()),use_selection=True,
            export_format='GLB',export_animations=False,export_try_sparse_sk=False,export_vertex_color='ACTIVE')
        for item in kit:
            bpy.data.objects.remove(item,do_unlink=True)
        for key in list(rig):
            if key in PROPS:
                bpy.data.objects.remove(rig.pop(key),do_unlink=True)
    scene=bpy.context.scene
    scene.frame_start,scene.frame_end=0,max(end for _,end in actions(index==2).values())
    scale=bpy.data.objects.new(name,None)
    col.objects.link(scale)
    root.parent=scale
    scale.scale=(.0049 if index==2 else UNIT,)*3
    animate(rig,index==2)
    scene.frame_set(0)
    bpy.ops.object.select_all(action='DESELECT')
    for o in col.objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active=root
    dest=Path('assets/3d/household')/(name.lower()+'.glb')
    dest.parent.mkdir(exist_ok=True,parents=True)
    # Filament on iOS reads the shape weights but ignores sparse deltas.
    bpy.ops.export_scene.gltf(filepath=str(dest.resolve()),use_selection=True,
        export_format='GLB',export_animation_mode='SCENE',export_anim_scene_split_object=False,export_frame_range=True,
        export_frame_step=3,export_try_sparse_sk=False,export_morph_animation=False,export_vertex_color='ACTIVE',export_force_sampling=True)
    trim_holds(dest)


def portrait_motion(rig, index):
    """Six-second loop for the full-detail standing Blender scene."""
    scene = bpy.context.scene
    scene.render.fps = 24
    scene.frame_start, scene.frame_end = 1, 144
    head = rig['Head']
    for frame in range(1, 146, 2):
        t = (frame - 1) / 144
        if index == 2:
            nod = smooth(t*6) * smooth((1-t)*6)
            head.rotation_euler = (-.24*nod, .35*sin(t*tau)*nod, -.39*nod)
            rig['Tail'].rotation_euler.y = .65*sin(10*tau*t)
            for s in (-1, 1):
                rig['Ear'+str(s)].rotation_euler.y = -.22*sin(t*tau-.4)*nod
            moving = ['Head', 'Tail', 'Ear1', 'Ear-1']
        else:
            local = (6*t - (.32 if index else 1.94)) / 3.65
            pose = smooth(3*local)*smooth(3*(1-local))
            sip(rig, pose, local)
            head.rotation_euler.z += (1-pose)*.25*sin(tau*t)
            moving = ['Head', 'Sleeve1', 'Forearm1', 'Cup']
        for key in moving:
            rig[key].keyframe_insert(data_path='rotation_euler', frame=frame)
    scene.frame_set(1)
