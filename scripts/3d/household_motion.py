"""Film the household's actions into a single Filament timeline per character."""
import math
import json
from math import cos, sin, tau, pi
from pathlib import Path

import bpy
from mathutils import Quaternion, Vector

from native_gltf import compact_buffer_views
from resident_spine import bind_posture
from resident_hair import bind_hair
from resident_sleeves import bind_sleeves
from resident_fingers import bind_fingers, bind_wrist_seams

# Frames inclusive at 60 fps. Locomotion is sampled by distance, not time.
CLIPS = json.loads(Path('constants/household-clips.json').read_text())
GAITS = json.loads(Path('constants/household-gaits.json').read_text())
UNIT = GAITS['unit']
HEAD = GAITS['head']
EYE_HEIGHT = HEAD['pivotBelowEyes']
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
    contact=Vector((hip['pivot'][0]+shift,travel,lift))+facing @ Vector((0,edge,0))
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


def pelvis(rig,side,advance,rise):
    # Rotate the line between the two hip sockets without tipping Body.
    # The foot targets, chest pivot and prop coordinates stay in room space.
    hip=rig['Thigh'+str(side)]
    radius=abs(hip.location.x)
    hip.location.x=side*math.sqrt(radius*radius-advance*advance-rise*rise)
    hip.location.y-=side*advance
    hip.location.z+=side*rise
    if side==1:
        rig['Waist'].rotation_euler=Vector((1,0,0)).rotation_difference(
            Vector((hip.location.x,-advance,rise))).to_euler()


def walk_roll(g,phase,flight):
    # Keep rolling over the ball of the foot as the sole leaves the floor.
    # Peak heel lift belongs to early swing, after the hip has extended.
    t=max(0,min(1,(phase-g['push'])/(g['peak']-g['push'])))
    push=t**3*(4-3*t)
    heel=1-smooth(phase/.10)+smooth((flight-.65)/.31)
    return g['toe']*push*(1-smooth((flight-.16)/.56))-g['heel']*heel


# Follow the measured order of extension, heel recovery, knee drive and
# retraction (CMU 35_17). Sagittal thigh, knee and shoe pitches in degrees.
# The same angles give different ankle paths for the two leg lengths.
RECOVERY = (
    (.18, 12, 45, 5), (.24, -2, 39, 18), (.32, -14, 30, 39), (.38, -18, 30, 51),
    (.46, -14, 48, 59), (.55, 2, 77, 58), (.65, 26, 95, 44),
    (.74, 38, 82, 23), (.84, 36, 46, 3), (.92, 30, 26, -8),
    (1., 25, 30, -7), (1.07, 24, 43, 0)
)


def running_step(rig,s,phase,g,stride):
    # The foot lands just ahead of the pelvis. Continue the contact
    # velocity into flight, then retract the shin before the next strike.
    end=g['stance']
    start=phase<.6
    contact=phase if start else phase-1
    travel=stride*(contact-.078)
    # Roll onto the toe before the planted leg runs out of reach.
    roll=.62*smooth((contact-.123)/(.182 if 'Pullover' in rig else .167))-.12*(1-smooth(contact/.09))
    if phase<=end:
        plant(rig,s,travel,0,roll)
        return
    i=next(i for i,row in enumerate(RECOVERY) if row[0]>phase)
    a,b,c,d=RECOVERY[i-2:i+2]
    dt=c[0]-b[0]
    u=(phase-b[0])/dt
    def pitch(j):
        m0=(c[j]-a[j])*dt/(c[0]-a[0])
        m1=(d[j]-b[j])*dt/(d[0]-b[0])
        return math.radians(b[j]+(c[j]-b[j])*smooth(u)+u*(1-u)*((1-u)*m0-u*m1))
    thigh,bend,shoe=map(pitch,(1,2,3))
    blend=smooth((phase-end)/.052)*smooth((1-phase)/.054)
    roll+=(shoe-roll)*blend
    hip=rig['Body'].location+rig['Thigh'+str(s)].location
    upper,lower=-rig['Shin'+str(s)].location.z,-rig['Foot'+str(s)].location.z
    back=hip.y-upper*sin(thigh)+lower*sin(bend-thigh)
    height=hip.z-upper*cos(thigh)-lower*cos(bend-thigh)
    edge=47.55 if roll>0 else -13.9
    back+=edge*(1-cos(roll))+18*sin(roll)
    lift=height-18*cos(roll)-edge*sin(roll)
    plant(rig,s,travel+(back-travel)*blend,max(0,lift)*blend,roll)


def walking_arm(rig,s,theta,small):
    # Fit both arms in the travel frame (CMU 35_01). Angles are in
    # radians from vertical, positive towards the direction of travel.
    # Undo each parent rotation once, including the moving chest.
    arm,elbow=rig['Sleeve'+str(s)],rig['Forearm'+str(s)]
    hand=rig['Cup' if s>0 else 'Palm-1']
    cycle=theta-(.025 if small else 0)
    swing=s*cos(cycle-(.14-.10*s))
    lag=s*cos(cycle-.52)
    # A small left/right difference, with flexion continuing past the
    # upper-arm reversal. Bias the longer forearm back to clear the hip.
    # Moving the shoulder over the hip also moves the wrist. Keep the
    # hand passing behind the seam of the trousers on the backswing.
    reach=(.142 if small else .137)+(.011-.008*s)*max(0,swing)**2
    upper=-.046-.042*s-reach-(.112+.015*s)*swing+.007*sin(2*cycle)
    lower=(.426-.010*s-reach-(.208-.006*s)*s*cos(cycle-(.27+.11*s))
           +(.028-.011*s)*cos(2*cycle)-.026*sin(2*cycle))
    # Let the elbow pass closer to the flank on the backswing. The
    # final wrist clearance depends on the dressed hip in the player.
    def aim(joint,child,parent,angle,spread):
        target=Vector((s*sin(spread),-sin(angle)*cos(spread),-cos(angle)*cos(spread)))
        local=child.location.rotation_difference(parent.inverted() @ target)
        joint.rotation_euler=local.to_euler()
        return parent @ local
    chest=rig['Chest'].rotation_euler.to_quaternion()
    rotation=aim(arm,elbow,chest,upper,.212-.021*s-.046*swing)
    aim(elbow,hand,rotation,lower,.082+.035*s-.041*lag)
    hand.rotation_euler.x=-.088*s*cos(cycle-1.10)
    hand.rotation_euler.z=.045*s*sin(cycle-1.32)


def gait(rig,t,running=False,carrying=False):
    g=GAITS['run' if running else 'walk']
    body,chest,head=rig['Body'],rig['Chest'],rig['Head']
    small='Pullover' in rig
    stance,stride=g['stance'],g['miaStride' if small else 'stride']/UNIT
    beat=tau*(t-g['low'])
    theta=tau*t
    body.location.x+=g['sway']*sin(theta-(.28 if running else 0))/UNIT
    body.location.z+=(g['rise']*(1-cos(2*beat))*.5-g['dip'])/UNIT
    # Fit the lines between paired hip and shoulder sockets separately.
    # In 35_17 the hips turn back at contact and the shoulders lead them.
    if running:
        advance=-(2.8 if small else 3)*cos(theta)
        tilt=(1.7 if small else 2)*sin(theta-.43)
        bank=cos(theta-.45)
        counter=cos(theta+.33)
        pitch=(.020 if small else .023)-.018*cos(2*theta)+.022*sin(2*theta)
        chest.rotation_euler=(pitch,.018*bank,.14*counter)
        # Keep the gaze steady. Let the skull move on the short lever
        # above the shoulder line instead of following the whole trunk.
        neck=.009+.010*cos(2*theta)+.009*sin(2*theta)
        head.location.y+=(pitch-neck)*(head.location.z-rig['Sleeve1'].location.z)-1.5
        head.rotation_euler=(-pitch+.024+.004*cos(2*theta-.4),-.8*chest.rotation_euler.y,-.82*chest.rotation_euler.z)
    else:
        # Match the carried object's origin in household-props::grip.
        fit=g['mia' if small else 'alex']
        mid=.5-.5*cos(2*beat)
        body.location.y-=fit['forward']
        body.location.z-=fit['mid']*mid+fit['load']*(1-mid)
        advance=(1.9 if small else 2.4)*cos(theta-.12)
        tilt=(2.75 if small else 2.4)*sin(theta-1.07)
        if carrying:
            bank=sin(theta-(.74 if small else .63))
            counter=cos(theta-(.46 if small else .40))
            chest.rotation_euler.y=.015*bank
            chest.rotation_euler.z=.032*counter
            head.rotation_euler=(.18+.014*sin(2*beat),-.012*bank,-.027*counter)
        else:
            # Keep the shoulder sockets slightly ahead of the hip
            # midpoint throughout stance, with a separate neck angle.
            counter=cos(theta-.04)
            bank=cos(theta+.61)
            pitch=.073+.022*cos(2*theta+.24)-.010*sin(theta)
            chest.rotation_euler=(pitch,.027*bank,.115*counter)
            shoulder_back=2.2 if small else 2.8
            neck=.066+.008*sin(2*theta)
            head.location.y+=shoulder_back+(pitch-neck)*(head.location.z-rig['Sleeve1'].location.z)
            head.rotation_euler=(.145+.012*sin(2*theta)-pitch,-.7*chest.rotation_euler.y,-.85*chest.rotation_euler.z)
    for s in (-1,1):
        phase=(t+(.5 if s<0 else 0))%1
        pelvis(rig,s,advance,tilt)
        if running:
            running_step(rig,s,phase,g,stride)
        else:
            flight=max(0,(phase-stance)/(1-stance))
            arc=sin(pi*flight)
            # Delay forward travel as the heel folds up. Match the planted
            # velocity at toe-off and at heel contact, including the loop.
            # Keep the horizontal mark one twentieth of a cycle either
            # side of contact for players that interpolate at 20 Hz.
            travel=(flight-.125)/.75
            swing=smooth(travel)-.035*sin(pi*max(0,min(1,(flight-.4)/.475)))**2
            y=stride*(phase-stance/2-swing)
            roll=walk_roll(g,phase,flight)
            settle=smooth((flight-.68)/.17)*(1-smooth((flight-.875)/.125))
            height=fit['lift']*(1-.84*smooth((flight-.46)/.44))
            lift=(height*arc+3.3*smooth(arc*1.35))*arc+(3.8 if small else 4.5)*settle
            plant(rig,s,y,lift,roll)
        shoulder=rig['Sleeve'+str(s)]
        if not running and not carrying:
            # Counter the chest at the collarbone. The shoulder line
            # turns less than the jacket, and dips once on each side.
            width=abs(shoulder.location.x)
            shoulder.location.y=shoulder_back-.033*width*s*counter
            shoulder.location.z+=.65*sin(2*beat-.38)-s*width*(.009*cos(theta)+.019*sin(theta))
            walking_arm(rig,s,theta,small)
            continue
        freedom=.4 if carrying else 1
        shoulder.location.z+=freedom*(1.15*sin(2*beat-.38)+(-.43 if running else -.7)*s*bank)
        shoulder.location.y+=freedom*2.35*s*counter
        if carrying:
            continue
        shoulder.location.y+=2.5
        elbow=rig['Forearm'+str(s)]
        wrist=rig['Cup' if s>0 else 'Palm-1']
        swing=s*cos(theta+.83)
        shoulder.rotation_euler.x=.456+.311*swing+.024*cos(2*theta)-.018*sin(2*theta)-pitch
        shoulder.rotation_euler.y=-s*(.035+.016*cos(2*beat-.37))
        lag=theta-(.78 if small else .64)
        elbow.rotation_euler.x=-1.681-.10*s*sin(theta)+.079*sin(2*theta)
        elbow.rotation_euler.y=-s*.028*sin(lag-.24)
        wrist.rotation_euler.x=-.072*s*cos(lag-.43)
        wrist.rotation_euler.z=.048*s*sin(lag-.59)


def jump(rig,t):
    # Small two-foot hop. Match the launch and landing speeds to the
    # parabola, absorb the impact through bent knees before standing up.
    sec=t*1.6
    flight=min(1,max(0,(sec-.55)/.4))
    air=4*flight*(1-flight)
    apex=.5*9.81*.2**2/UNIT
    velocity=2*apex/.2
    launch=min(1,max(0,1-(.55-sec)*velocity/(2*62)))**2
    absorb=min(1,max(0,1-(sec-.95)*velocity/(2*52)))**2
    push=launch*absorb
    load=smooth((sec-.05)/.34)*(1-launch)
    land=(1-absorb)*smooth((1.54-sec)/.45)
    bend=load+land
    body,chest,head=rig['Body'],rig['Chest'],rig['Head']
    body.location.y+=35*bend
    body.location.z+=7*push+apex*air-55*load-45*land
    # The legs take the impact first. Let the shoulders follow through
    # instead of applying the foot's impact velocity to the wrists.
    fold=load+smooth((sec-.91)/.20)*smooth((1.54-sec)/.41)
    chest.rotation_euler.x=.45*fold+.05*air
    head.rotation_euler.x=-.34*fold-.14*push+.1*land
    # Start the arm drive during loading. The hands pass the hips
    # before the legs extend and finish their arc near the apex.
    back=smooth((sec-.02)/.26)*smooth((.53-sec)/.31)
    # Lead the jump a little earlier to spread the hand acceleration
    # over more frames now that the shoulder-to-hand lever is longer.
    up=smooth((sec-.17)/.60)*smooth((1.39-sec)/.62)
    for s in (-1,1):
        plant(rig,s,21*air**2,apex*air+17*air**2,.39*push+.08*air)
        shoulder=rig['Sleeve'+str(s)]
        shoulder.location.z+=5*up
        shoulder.rotation_euler=(.56*back-1.38*up+.12*fold,-s*(.22*up+.1*bend),0)
        rig['Forearm'+str(s)].rotation_euler.x=-.37*up-.20*bend
        rig['Cup' if s>0 else 'Palm-1'].rotation_euler.x=.19*(back-up)


def gesture(rig,t,wave):
    # Lead with the eyes, then lift the shoulder. The wrist follows the
    # elbow on both the greeting and the slower overhead side stretch.
    side=-1 if 'Pullover' in rig else 1
    reach=smooth((t-.05)/.24)*smooth((.98-t)/.26)
    # The higher shoulder gives the wrist a longer arc. Start the
    # greeting sooner and let the elbow follow through more gradually.
    arm=smooth((t-.04)/.32)*smooth((.98-t)/.34) if wave else smooth((t-.06)/.26)*smooth((.96-t)/.31)
    hand=smooth((t-.06)/.31)*smooth((.985-t)/.32) if wave else smooth((t-.075)/.25)*smooth((.975-t)/.29)
    glance=smooth(t/.2)*smooth((1-t)/.19)
    sway=side*reach
    body,chest,head=rig['Body'],rig['Chest'],rig['Head']
    body.location.x+=sway*(6 if wave else 9)
    body.location.z-=reach*(2 if wave else 2.8)
    for s in (-1,1):
        pelvis(rig,s,1.4*sway,(.8 if wave else 1.55)*sway)
        plant(rig,s)
    # The side bend continues after the hand reaches the top. Unwind
    # the ribs first, then release the extended arm.
    stretch=smooth((t-.18)/.26)*(1-smooth((t-.61)/.23))
    chest.rotation_euler.y=-(.042*sway if wave else side*(.11*reach+.16*stretch))
    chest.rotation_euler.z=-.09*sway
    head.rotation_euler=(glance*(.06*sin(2*tau*t) if wave else -.16),-.04*sway,.14*side*glance)
    shoulder,elbow=rig['Sleeve'+str(side)],rig['Forearm'+str(side)]
    wrist=rig['Cup' if side>0 else 'Palm-1']
    shrug=smooth((t-.03)/.31)*smooth((.98-t)/.33)
    shoulder.location.z+=(7 if wave else 12)*shrug
    shoulder.location.y-=4*shrug
    shoulder.location.x-=side*(1 if wave else 3)*shrug
    rig['Sleeve'+str(-side)].location.z-=2*shrug
    pulse=tau*2.0*smooth((t-.21)/.52)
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


EFFECTS = {'Drops','Steam','Suds'}
PROPS = {'Bowl','Paper','Spoon','Mug','Laptop','Broom','BroomHandle','Can','Book','Phone','Sketchpad','Pencil',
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
    transfer=sin(tau*t)
    for side in (-1,1):
        pelvis(rig,side,-2.8*sin(pi*t)**2,-1.45*transfer)
        u=max(0,min(1,(t-(0 if side>0 else .5))*2))
        yaw=pi*.5*smooth(u)-angle
        x=rig['Thigh'+str(side)]['pivot'][0]
        plant(rig,side,x*sin(yaw),15*sin(pi*u)**2,shift=x*(cos(yaw)-1),yaw=yaw)
    if not carrying:
        # Shift the shoulders over the planted shoe. The runtime
        # adds a directional gaze lead for the actual turn, either way.
        rig['Chest'].rotation_euler.y=-.033*transfer
        rig['Chest'].rotation_euler.z=.052*sin(pi*t)**2
        rig['Head'].rotation_euler.z=-.046*sin(pi*t)**2
        for side in (-1,1):
            # Let the free elbow trail the shoulder through a change of heading.
            ease=sin(pi*t)**2
            swing=side*sin(tau*t)
            rig['Sleeve'+str(side)].rotation_euler.x=.055+.086*swing+.055*ease
            rig['Forearm'+str(side)].rotation_euler.x=-(.13+.095*ease)+.065*side*sin(tau*t-.48)*ease
            rig['Cup' if side==1 else 'Palm-1'].rotation_euler.x=-.06*side*sin(tau*t-.91)*ease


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
    # Before standing, shift the trunk over the feet while the hips
    # are still supported. During descent, brake earlier and settle.
    if t>.5:
        transfer=smooth((u-.80)/.66)*(1-smooth((u-1.47)/.49))
    else:
        transfer=smooth((u-.66)/.55)*(1-smooth((u-1.21)/.57))
    rig['Chest'].rotation_euler.x=.55*transfer+.075*down
    for side in (-1,1):
        transfer=sin(tau*min(1,u/.86))
        pelvis(rig,side,-2.4*sin(pi*back),-1.25*transfer)
        step=smooth((u-(0 if side>0 else .43))/.43)
        plant(rig,side,(seat['step']*step-travel)/UNIT,drop/UNIT+13*sin(pi*step))
    return down


def seated_ankle(rig,s,small,leaving,mix):
    # Match the pendulum and heel roll of highSeatPose at u=2.
    joints=[rig[k+str(s)] for k in ('Thigh','Shin','Foot')]
    prior=[j.rotation_euler.copy() for j in joints]
    lead=.042 if (s==1)==leaving else 0
    swing=sin((2-1.58-lead)*11)*math.exp(-4.6*(2-1.58))
    reach=(.341 if small else .382)+.047*swing
    plant(rig,s,-reach/UNIT,(.344 if small else .389)/UNIT,
          .16+.045*swing,s*(24 if small else 29)-joints[0].location.x)
    for j,old in zip(joints,prior):
        j.rotation_euler=old.to_quaternion().slerp(j.rotation_euler.to_quaternion(),mix).to_euler()


def relax_leg(rig,side,amount):
    """Draw up a knee a little under the quilt without lifting the heel."""
    thigh=rig['Thigh'+str(side)]
    shin=rig['Shin'+str(side)]
    foot=rig['Foot'+str(side)]
    a,b=-shin.location.z,-foot.location.z
    tilt=thigh.rotation_euler.x
    lower=tilt+shin.rotation_euler.x
    target=tilt-.103*amount
    angle=-math.acos(max(-1,min(1,cos(lower)+a*(cos(tilt)-cos(target))/b)))
    thigh.rotation_euler.x=target
    shin.rotation_euler.x=angle-target
    foot.rotation_euler.x+=lower-angle


def resting_hand(side, outer, small):
    # The outer elbow has to settle inside the binding. Carry the
    # longer arm down beside the pelvis on the wider model.
    if outer and not small:
        return Vector((side*45,-17,-10))
    return Vector((side*56,-17,27) if outer else (side*65,-14,-13))*(.84 if small else 1)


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
            low=action=='lower'
            grab=smooth((t-.36)/.42)
            hold=smooth(t/.36)
            # Hinge first, flex the knees, then bring the load close
            # before extending the hips. Keep both soles planted.
            reach=smooth((t-.035)/.325)*(1-smooth((t-.41)/.39))
            hinge=smooth(t/.31)*(1-smooth((t-.445)/.39))
            if low:
                # OpenCap squat, scaled to the leg lengths. Control flexion
                # directly so the shorter rig follows the same knee curve.
                back=(54 if f else 61)*hinge
                load=.14*smooth(t/.085)+1.285*smooth(t/.384)
                bend=load*(1-smooth((t-.391)/.418))
                a,b=-rig['Shin1'].location.z,-rig['Foot1'].location.z
                drop=a+b-math.sqrt(a*a+b*b+2*a*b*cos(bend)-back*back)
            else:
                back=12*(.76*reach+.24*hinge)
                drop=9*reach
            body.location.y+=back
            body.location.z-=drop
            chest.rotation_euler.x=(.71 if low else .245)*hinge
            head.rotation_euler.x=.27*hold-(.36 if low else .12)*hinge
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
        # Alex explains with one broad beat and acknowledges the reply
        # slowly. Mia tips her head to listen, then answers in two beats.
        # All cues are in source seconds, including the greeting variant.
        def beat(start, peak, end):
            return smooth((8*t-start)/(peak-start))*smooth((end-8*t)/(end-peak))
        if f:
            listen=beat(.78,1.67,3.54)
            nod=.126*beat(2.94,3.16,3.49)+.047*beat(3.43,3.58,3.82)
            accent=beat(4.48,4.91,5.48)+.72*beat(6.11,6.49,7.22)
            head.rotation_euler.x=weight*(-.14+nod-.069*accent)
            head.rotation_euler.z=weight*(.062*listen-.115*beat(4.12,4.66,5.43)+.052*accent)
            head.rotation_euler.y=weight*(.115*listen-.058*accent)
            chest.rotation_euler.x=weight*(.058*listen-.025*accent)
            hand(-1,(-67-21*accent,-87-14*accent,51+32*accent),voice)
            hand(1,(51,-61,32),voice*(.42+.42*accent))
        else:
            listen=beat(4.04,5.31,7.7)
            nod=.142*beat(5.72,6.06,6.54)
            accent=beat(.47,1.48,2.95)
            head.rotation_euler.x=weight*(.16+nod-.052*accent+.042*beat(3.13,3.41,3.79))
            head.rotation_euler.z=weight*(.108*beat(.24,.91,2.2)-.078*listen)
            head.rotation_euler.y=weight*(-.072*listen+.046*accent)
            chest.rotation_euler.x=weight*(.046*listen+.032*accent)
            hand(1,(75+19*accent,-91-15*accent,56+25*accent),voice)
            hand(-1,(-55,-48,19),voice*.52)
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
            face=HEAD['mia' if f else 'alex']
            lip=Vector((0,-HEAD['lipForward'],EYE_HEIGHT-face['lipBelowEyes']))
            lips=head.location+head.rotation_euler.to_quaternion() @ lip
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
        body.location.y+=27*catch
        body.location.z-=37*catch
        chest.rotation_euler.x=.53*catch
        chest.rotation_euler.z=.12*(1-2*release)*reach
        chest.rotation_euler.y=.066*catch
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
            pickup=Vector((36,-157,200-height+37))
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
        phone=HEAD['phone']
        p=Vector((phone['side'],-phone['forward'],head.location.z+EYE_HEIGHT-phone['belowEyes'])
                 if call else (9,-125,162*r+6*sin(phase*2)))
        hand(1,p+Vector((7,0,-9)))
        if call:
            hands_at(rig,-1,grip+Vector((-32,4,2)),1-weight)
        else:
            hand(-1,p+Vector((-16,0,-11)))
        head.rotation_euler.x=.27+weight*(-.15+.11*sin(phase*4))
        head.rotation_euler.y=-.12*weight if call else 0
    elif action=='lie':
        # Start seated on the rim, swing the legs in one at a time,
        # then lower the back and finally settle the head on the pillow.
        u=t*10
        side=1 if f else -1
        swivel=smooth((u-.8)/1.13)*(1-smooth((u-2.29)/.87))
        load=sum(sin(pi*smooth((u-start)/span)) for start,span in ((.65,.73),(1.54,.72),(2.65,.76)))
        recline=smooth((u-3.38)/2.37)
        breath=sin(tau*max(0,u-6)/4)
        chest.rotation_euler.x=.075+.152*load-.09*swivel-1.525*recline+.012*breath
        chest.rotation_euler.z=-side*.17*swivel
        chest.rotation_euler.y=side*(.06*load-.062*sin(pi*recline))
        chest.location.y-=1.4*breath
        # As the trunk reclines local +Y points into the pillow. The
        # smaller occiput and hair need another 8 rig units of reach.
        head.location.y+=8*recline
        head.rotation_euler.x=.44-.17*smooth(u/.86)+.16*sin(pi*recline)-.03*recline
        head.rotation_euler.y=.25*(1-smooth(u/.85))
        head.rotation_euler.z=-side*.32*swivel+(-.23 if f else .16)*smooth((u-5.22)/.78)
        for s in (-1,1):
            outer=s==side
            raise_leg=smooth((u-(.35 if outer else .08))/1.12)
            extend=smooth((u-(3.5 if outer else 3.14))/1.3)
            tuck=raise_leg*(1-extend)
            arc=sin(pi*raise_leg)
            bend=(.61 if outer else .54)*tuck+.105*swivel
            rig['Thigh'+str(s)].rotation_euler=(
                -1.5-.085*raise_leg-bend-.135*tuck-.21*arc,
                -s*.055*extend,side*(.12 if outer else -.14)*swivel)
            rig['Shin'+str(s)].rotation_euler.x=1.48*(1-raise_leg)+.13*raise_leg+1.88*bend+.11*arc
            rig['Foot'+str(s)].rotation_euler.x=-.11*raise_leg-.38*tuck-.09*arc
            # Let the calf settle after the last swing. Keep the end of
            # the breathing loop identical to the first wake-up sample.
            if outer:
                relax_leg(rig,s,smooth((u-4.88)/.95))
            if u<.48:
                seated_ankle(rig,s,f,False,smooth(1-u/.48))
            # The inside arm remains behind the hip as the outside
            # hand catches the edge of the blanket.
            palm=Vector((s*72,9,-7))*r
            tuck_hand=resting_hand(s,outer,f)
            hand(s,palm.lerp(tuck_hand,smooth((u-(3.55 if outer else 4.1))/1.55)),1)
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
            if outer:
                relax_leg(rig,s,1-smooth((u-.23)/1.28))
            # Match both ankles to the first high-seat descent sample.
            # The heel roll and width here are the exported rig's values.
            if u>5.47:
                seated_ankle(rig,s,f,True,smooth((u-5.47)/.53))
            tucked=resting_hand(s,outer,f)
            support=Vector((s*73,6,-6))*r
            palm=tucked.lerp(support,smooth((u-(1.68 if outer else .9))/.83))
            palm.z+=13*swivel
            hand(s,palm.lerp(Vector((s*34,-94,32)),settle),1)
    elif action in ('book','rest'):
        seated=sit(rig,t,f)
        if action=='rest':
            # Lead with the left shoulder on Mia's way up and ease
            # through a shallower lean. Keep the pelvis and foot IK intact.
            if f:
                hinge=chest.rotation_euler.x-.075*seated
                chest.rotation_euler.x-=.16*hinge
                chest.rotation_euler.z+=(-.17 if t>.5 else .10)*hinge
            breath=seated*(sin(phase*1.63+.73) if f else sin(phase*2))
            chest.rotation_euler.x-=.023*breath
            chest.location.z+=1.55*breath
            # Keep looking ahead through the transfer. Let the hands
            # clear the thighs before easing them back onto the lap.
            hinge=chest.rotation_euler.x-.075*seated+.023*breath
            head.rotation_euler.x=.36*seated+.014*breath-.87*hinge
            head.rotation_euler.y=.25*seated
            for s in (-1,1):
                palm=Vector((s*(34+25*hinge),-94-60*hinge,32+25*hinge))
                if f:
                    palm.x+=s*hinge*(15 if s<0 else 6)
                    palm.y-=hinge*(23 if s<0 else 5)
                hand(s,chest.rotation_euler.to_quaternion().inverted() @ palm,seated)
                rig['Sleeve'+str(s)].rotation_euler.x-=hinge*(1-seated)*.80
            return
        reading=weight
        # The book must stay clear of both elbows during the forward
        # transfer. Carry it ahead of the chest until the seat is loaded.
        hinge=chest.rotation_euler.x-.075*seated
        centre=Vector((0,-117-48*hinge,88+3*sin(phase*4)-26*hinge))*r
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


# Fast rotations between two 20 Hz keys can displace an ankle by several
# millimetres. Retain every frame only for the contact-sensitive actions.
DENSE={'walk','carry','run','jump','turn','turnCarry','lower','take'}


def standing_load(rig,action,t):
    # Shift towards the working hand. Keep each shoe on the floor,
    # including the ends used for blending into a walk or a grip.
    load=smooth(t/.19)*smooth((1-t)/.19)
    if action=='sweep':
        side=sin(tau*3*t-.36)
    elif action=='water':
        side=.65*sin(pi*t)
    elif action in ('talk','talkWave'):
        # Independent centres of pressure. Mia goes back to her other
        # foot as she takes the floor. Alex settles on the right to listen.
        if rig['Sleeve1'].location.x<40:
            side=.45-.95*smooth((t-.18)/.21)+.82*smooth((t-.60)/.17)
        else:
            side=-.46+1.24*smooth((t-.34)/.31)
    elif action in ('work','sketch'):
        side=.63*sin(tau*2*t-.38)
    else:
        side=.42*sin(tau*t)+(.48 if action in ('coffee','cook','serve','shelf') else -.24)
    shift=side*load
    body=rig['Body']
    body.location.x+=shift*(8 if action=='sweep' else 5)
    body.location.z-=load*load*(1.9 if action=='sweep' else 1.15)
    for s in (-1,1):
        pelvis(rig,s,1.35*shift,.62*shift*load)
        plant(rig,s)
        shrug=.61*side if action in ('talk','talkWave') else .75*sin(tau*2*t-.38)
        rig['Sleeve'+str(s)].location.z+=load*(shrug-.57*s*side)


def animate(rig,dog):
    rest={key:o.location.copy() for key,o in rig.items()}
    for action,(start,end) in actions(dog).items():
        for frame in range(start,end+1,1 if not dog and action in DENSE else 3):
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
                if not dog:
                    # Small, periodic rib-cage motion. The planted legs
                    # stay in world space while the shoulders rise.
                    breath=sin(tau*t-.31)
                    rig['Chest'].rotation_euler.x=.014*breath
                    for side in (-1,1):
                        rig['Sleeve'+str(side)].location.z+=1.25*breath
                        rig['Forearm'+str(side)].rotation_euler.x=-.094+.025*sin(tau*t-.63*side)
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
                rig['Sleeve-1'].location.y-=7*pose
                rig['Sleeve-1'].location.z+=4*pose
                rig['Sleeve-1'].rotation_euler.x=-1.26*pose
                rig['Forearm-1'].rotation_euler.x=(-.8+.26*sin(tau*t*2))*pose
                head.rotation_euler.z=-.32*pose
                head.rotation_euler.x=-.16*pose
            if not dog:
                if action in ('phone','photo','shelf','sweep','water','read','work','coffee','serve',
                              'cook','sketch','talk','talkWave'):
                    if action!='talkWave' or t>=.3:
                        standing_load(rig,action,(t-.3)/.7 if action=='talkWave' else t)
                # The same correction runs again after native foot and hand IK.
                for side in ('-1','1'):
                    knee=rig['Shin'+side].rotation_euler.to_quaternion()
                    rig['Fold Shin'+side].rotation_euler=Quaternion().slerp(knee,.5).to_euler()
                    lower=rig['Cup' if side=='1' else 'Palm-1'].location
                    elbow=rig['Forearm'+side].rotation_euler.to_quaternion()
                    swing=lower.rotation_difference(elbow @ lower)
                    rig['Fold Forearm'+side].rotation_euler=Quaternion().slerp(swing,.5).to_euler()
                    rig['Cuff'+side].rotation_euler=swing.to_euler()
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
    dense={i for name in DENSE for i in range(CLIPS[name][0],CLIPS[name][1]+1)}
    frames=[i for i in range(max(b for _,b in actions(False).values())+1) if i%3==0 or i in dense]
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
            indices=frames if n==frames[-1]+1 else range(n)
            keep=[0]+[j for i,j,k in zip(indices,indices[1:],indices[2:])
                      if not values[i]==values[j]==values[k]]+[n-1]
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
    if dest.stem in ('alex','mia'):
        bind_limbs(doc,binary,dest.stem=='mia')
        bind_sleeves(doc,binary)
        bind_posture(doc,binary,dest.stem=='mia',EYE_HEIGHT)
        bind_fingers(doc,binary,dest.stem=='mia')
        bind_wrist_seams(doc,binary,dest.stem=='mia')
        bind_hair(doc,binary,dest.stem=='mia')
    doc['buffers'][0]['byteLength']=len(binary)
    header=json.dumps(doc,separators=(',',':')).encode()
    header+=b' '*(-len(header)%4)
    dest.write_bytes(struct.pack('<4sIIII',b'glTF',2,28+len(header)+len(binary),len(header),0x4e4f534a)+header+
                     struct.pack('<II',len(binary),0x004e4942)+binary)
    compact_buffer_views(dest)


def finger_poses(piece,side,parts,skin=None):
    # Work in wrist space. Bend progressively from knuckles to fingertips.
    # A thin handle needs an opposing thumb and a less curled index finger.
    basis=piece.shape_key_add(name='Basis')
    for pinch in (False,True):
        shape=piece.shape_key_add(name='Pinch' if pinch else 'Grip',from_mix=False)
        for start,end,digit in parts:
            for i in range(start,end):
                z=basis.data[i].co.z
                if digit<0:
                    reach=smooth((10-z)/16)
                    shape.data[i].co+=Vector((-side*(6 if pinch else 4),4 if pinch else 1,3))*reach
                    continue
                depth=max(0,-z-2)
                bend=.91 if pinch and digit==0 else 1.64+.12*digit
                angle=bend*min(1,depth/13)
                # Rotate the distal pad around the tangent of an arc;
                # keep its thickness even when the last phalanx curls up.
                radius=13/bend
                over=max(0,depth-13)
                curl=radius*(1-cos(angle))+over*sin(angle)
                shape.data[i].co+=Vector((-side*curl,(1.5-digit)*depth*.065,
                                          depth-radius*sin(angle)-over*cos(angle)))
        # A one-piece hand stores its digit and the share of the thumb per vertex.
        for i,(digit,thumb) in enumerate(skin or ()):
            z=basis.data[i].co.z
            depth=max(0,-z-2)
            index=max(0,1-digit)
            bend=1.64+.12*digit
            if pinch:
                bend+=(.91-bend)*index
            angle=bend*min(1,depth/13)
            radius,over=13/bend,max(0,depth-13)
            curl=radius*(1-cos(angle))+over*sin(angle)
            finger=Vector((-side*curl,(1.5-digit)*depth*.065,depth-radius*sin(angle)-over*cos(angle)))
            oppose=Vector((-side*(6 if pinch else 4),4 if pinch else 1,3))*smooth((10-z)/16)
            shape.data[i].co+=finger.lerp(oppose,thumb)


def garment_folds(piece,knit,night):
    """Keep the collar fixed as the shoulders reach and hips turn below it."""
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
            roll=lower*(.12+.88*front)
            walk.data[i].co+=Vector((side*3,-14 if knit else -12,14 if knit else 10))*roll
            # Spread the seated fold up the torso. Concentrating it in a
            # narrow strip crushes the lower petals and the jacket front.
            gather=share*max(0,(123-h)/161)*(.18+.82*front)
            # A broad ridge and valley above the lap, continuous at the
            # centre so a button or the piping never separates from the fold.
            ridge=math.exp(-((h-23)/17)**2)-.62*math.exp(-((h-45)/14)**2)
            lap.data[i].co+=Vector((side*3,-6,65 if knit else 61))*gather
            lap.data[i].co.y-=(3 if knit else 2)*ridge*share*front

    # The rear hem stays over the waistband when bending. Counter some
    # of the chest rotation only below the ribs. The collar is fixed.
    back=piece.shape_key_add(name='Back drape',from_mix=False)
    for i,v in enumerate(basis.data):
        x,y,z=v.co
        h=z+132
        roll=smooth((y+14)/46)*(1-smooth((h+18)/93))
        # A long back panel would stick out behind the waist if it were
        # merely lengthened in the inclined chest frame. Wrap it under.
        inset=4+(27 if night else 30)*smooth((17-h)/50)
        back.data[i].co+=Vector((x*.092,-inset,-24))*roll

    # Tailoring follows the same field on piping, appliqués and shell.
    # A bent side shortens between the ribs and the waistband. Give
    # excess fabric somewhere to go without stretching the neckline.
    scale=.84 if knit else 1
    for side,label in ((-1,'Left'),(1,'Right')):
        lift=piece.shape_key_add(name=label+' reach',from_mix=False)
        for i,v in enumerate(basis.data):
            x,y,z=v.co
            h=z+132
            # Move the armhole with the collarbone. Draw a diagonal
            # fold from the armpit, tapering to zero before the neck.
            across=smooth((side*x-21*scale)/(26*scale))
            top=200*scale-35
            cap=across*smooth((h-top+72)/63)
            crease=math.exp(-((h-top+45+(43*scale-side*x)*.68)/14)**2)
            lift.data[i].co+=Vector((-side*1.6,-4.8,8.5))*cap
            lift.data[i].co.x-=side*3.3*crease*across
            # Stretch between the raised armhole and the back waist.
            # The fold is wider at the rib cage than at the shoulder.
            tension=across*smooth((y+3)/22)*(1-cap)
            lift.data[i].co.y+=(2.8*crease-1.6*math.exp(-((h-top+67)/16)**2))*tension
            lift.data[i].co.z+=3.8*across*smooth((h+40)/97)*(1-cap)
    for side,label in ((-1,'Left'),(1,'Right')):
        turn=piece.shape_key_add(name=label+' hip',from_mix=False)
        for i,v in enumerate(basis.data):
            x,y,z=v.co
            h=z+132
            # Follow the advancing hip below the waist. The upper ribs
            # keep the chest heading, even when both hands hold a tray.
            blend=1-smooth((h+20)/109)
            angle=-side*(.138 if knit else .117)*blend
            # The back panel is pulled diagonally between the leading
            # hip and the opposite shoulder. The small ridge reverses
            # direction with the stride and dies out before the collar.
            diagonal=h+.42*side*x
            ridge=math.exp(-((diagonal-37)/15)**2)-.76*math.exp(-((diagonal-58)/16)**2)
            pull=smooth((y-2)/24)*smooth((h+12)/45)*(1-smooth((h-73)/40))
            fullness=(2.6 if night else 2.9 if knit else 1.8)*pull*ridge
            turn.data[i].co+=Vector((x*(cos(angle)-1)-y*sin(angle),
                                     y*(cos(angle)-1)+x*sin(angle)+fullness,0))

    for side,label in ((-1,'Left'),(1,'Right')):
        pleat=piece.shape_key_add(name=label+' gather',from_mix=False)
        for i,v in enumerate(basis.data):
            x,y,z=v.co
            h=z+132
            seam=smooth((side*x+12)/52)
            waist=smooth((126-h)/65)
            # The crease curls up round the side seam. Softer fabrics
            # compress into narrower, deeper rolls than the wool coat.
            t=h+.35*y-.20*side*x
            ridge=math.exp(-((t-16)/12)**2)-.76*math.exp(-((t-33)/10)**2)
            ridge+=.59*math.exp(-((t-49)/13)**2)
            amount=seam*waist*(1 if night else 1.14 if knit else .74)
            pleat.data[i].co+=Vector((x*.092*ridge,y*.105*ridge,
                (5.6+1.6*ridge)*smooth((h+46)/37)))*amount


    # Four moving sections of the hem, in the same cyclic order as the
    # springs in the player. Square the outward normal components so the
    # influences add to one. Carry every button and stitch with the shell.
    rim=[piece.shape_key_add(name=label+' hem',from_mix=False)
         for label in ('Front','Right','Back','Left')]
    for i,v in enumerate(basis.data):
        x,y,z=v.co
        h=z+132
        free=1-smooth((h+22)/116)
        if not free:
            continue
        length=math.hypot(x/55,y/38) or 1
        nx,ny=x/(55*length),y/(38*length)
        # One unit of weight represents 35 mm of outward motion. Bunch
        # the material above the moving edge, keeping the ribs fixed.
        crease=math.exp(-((h-23)/16)**2)-.76*math.exp(-((h-47)/17)**2)
        out=(.035/UNIT)*free*(1+.51*crease)
        rise=free*(5+2.6*crease)
        for key,d in zip(rim,(-ny,nx,ny,-nx)):
            if d>0:
                key.data[i].co+=Vector((nx*out,ny*out,rise))*(d*d)

    # When reclining the back meets the mattress before the shoulders.
    # Flatten the panel towards the spine and let excess cloth spread
    # either side of the waist. The placket and collar are unaffected.
    pressed=piece.shape_key_add(name='Back pressure',from_mix=False)
    for i,v in enumerate(basis.data):
        x,y,z=v.co
        h=z+132
        contact=smooth((y-3)/26)*(1-smooth((h-58)/70))
        pressed.data[i].co+=Vector((x*.082,-9,2.4*smooth((39-h)/38)))*contact


def joint_span(knee,mia):
    return 35 if knee else 27 if mia else 31


def joint_fold(piece,pivot,knee,mia):
    # Shape offsets are in the straight garment. Skinning carries the
    # wrinkles around the elbow and knee, including the stretched side.
    basis=piece.shape_key_add(name='Basis')
    fold=piece.shape_key_add(name='Bend',from_mix=False)
    gather=piece.shape_key_add(name='Gather',from_mix=False)
    compression=piece.shape_key_add(name='Compression',from_mix=False)
    if mia and not knee:
        from sleeve_fit import knit_fit
        knit = knit_fit(piece.name.startswith('Night '))
    for i,v in enumerate(basis.data):
        x,y,z=v.co-pivot
        if abs(z)>=46:
            continue
        inside=smooth(.52+(y if knee else -y)/39)
        d=-z+.14*x
        ridge=math.exp(-((d-13)/6)**2)+.55*math.exp(-((d-30)/7)**2)
        valley=math.exp(-((d-21)/5.5)**2)
        outer=math.exp(-(z/16)**2)*(1-inside)
        amount=(ridge-.82*valley)*(.29+.71*inside)+outer*.58
        fold.data[i].co+=Vector((x*.092,y*.096,1.3))*amount
        # A second, slanted crease gathers on the approaching upper panel.
        q=z-.21*x
        r=(math.exp(-((q-15)/7)**2)-.82*math.exp(-((q-24)/6)**2))
        gather.data[i].co+=Vector((x*.102,y*.115,-1.7))*r*(.46+.54*inside)
        if mia and not knee:
            # Gather trails Bend. An opposing pair of offsets lets a
            # softer fold travel towards the cuff as elbow tension eases.
            flank = smooth(.5 + math.copysign(1, pivot.x) * x / 34)
            line = z - knit.bias * y
            roll = math.exp(-((line + 11)/6)**2) - math.exp(-((line + 2)/6)**2)
            offset = Vector((x, y, 0)).normalized() * (knit.travel * flank * roll)
            gather.data[i].co += offset
            fold.data[i].co -= .5 * offset
        # On a deep bend pull the crowded inside edge towards the
        # pivot, moving the fullness to either side of the joint.
        squeeze=math.exp(-(z/19)**2)
        compression.data[i].co+=Vector((.12*x,-.39*y*inside,.15*z*inside))*squeeze
        # Broaden the transition into the two panels, leaving the central
        # crease in place. The outer fabric stretches over the joint while
        # the inside gathers. Keep the end rings at their tailored width.
        relief=math.exp(-((abs(z)-22.5)/6)**2)
        if knee:
            compression.data[i].co+=Vector((x,y,0))*.033*relief
        else:
            # Linear skinning narrows the sleeve between the arm and
            # half-angle joint. Restore fullness where both influence
            # the same ring, without moving the cuff or centre crease.
            weight=smooth(abs(z)/joint_span(knee,mia))
            fullness=((.061 if z<0 else .048)*4*weight*(1-weight)
                      +.035*relief-.014*math.exp(-((z+13)/5)**2))
            compression.data[i].co+=Vector((x,y,0))*fullness


def bind_limbs(doc,binary,mia):
    """Bind the continuous Blender lofts to the existing game pivots.
    A half-angle joint carries the central ring without pinching it flat.
    Each outfit shares the same skeleton, down to the cuff direction.
    """
    import struct
    nodes=doc['nodes']
    by_name={n['name']:i for i,n in enumerate(nodes)}
    suffix='.001' if mia else ''
    def add(rows,kind,fmt='f'):
        blob=b''.join(struct.pack('<'+str(len(row))+fmt,*row) for row in rows)
        views=doc['bufferViews']
        attrs=doc['accessors']
        views.append(dict(buffer=0,byteOffset=len(binary),byteLength=len(blob)))
        binary.extend(blob)
        attrs.append(dict(bufferView=len(views)-1,componentType=5126 if fmt=='f' else 5121,
                          count=len(rows),type=kind))
        return len(attrs)-1
    doc['skins']=[]
    for side in ('-1','1'):
        for link,joint in [('Thigh','Shin'),('Sleeve','Forearm')]:
            upper=by_name[link+side+suffix]
            centre=by_name['Fold '+joint+side+suffix]
            lower=by_name[('Cuff' if link=='Sleeve' else joint)+side+suffix]
            x,y,z=nodes[centre]['translation']
            flat=(1,0,0,0, 0,1,0,0, 0,0,1,0)
            inverse=flat+(-x,-y,-z,1)
            matrices=add([flat+(0,0,0,1),inverse,inverse],'MAT4')
            doc['skins'].append(dict(skeleton=upper,joints=[upper,centre,lower],inverseBindMatrices=matrices))
            for key in [link+side+suffix+' surface','Night '+link+side+' surface'+suffix]:
                node=nodes[by_name[key]]
                node['skin']=len(doc['skins'])-1
                span=joint_span(link=='Thigh',mia)
                # The facing and lining are primitives of their own finish.
                for part in doc['meshes'][node['mesh']]['primitives']:
                    attrs=part['attributes']
                    pos=doc['accessors'][attrs['POSITION']]
                    view=doc['bufferViews'][pos['bufferView']]
                    start=view.get('byteOffset',0)+pos.get('byteOffset',0)
                    weights=[]
                    for i in range(pos['count']):
                        h=struct.unpack_from('<f',binary,start+i*view.get('byteStride',12)+4)[0]-y
                        w=smooth(abs(h)/span)
                        weights.append((w if h>0 else 0,1-w,w if h<0 else 0,0))
                    attrs['JOINTS_0']=add([(0,1,2,0)]*len(weights),'VEC4','B')
                    attrs['WEIGHTS_0']=add(weights,'VEC4')


def duvet_support(mia,ankle):
    """Relax a padded sheet over a sleeping body on a mattress.

    Map the body to duvet coordinates. Heights are metres above the bed,
    independent of bed scale. The two samples bracket the ankle stations
    in the furnished rooms. Only vertex displacements ship to the player.
    """
    stride=9*UNIT
    hip=ankle-(.64 if mia else .73)
    knee=ankle-(.30 if mia else .34)
    grid=[]
    for j in range(45):
        row=[]
        z=(j-22)*stride
        for i in range(29):
            x=(i-14)*stride
            inner=x*(-1 if mia else 1)
            across=abs(x)
            leg=across-(.071 if mia else .086)
            # Round out the air layer above the ribs, arms, hips and feet.
            chest=.358-.039*smooth((z+.55)/.36)-.054*(x/.20)**2
            chest*=1-smooth((z-hip-.112)/.123)
            arm=(.291 if mia else .314)-.078*((across-.18)/.165)**2
            arm*=1-smooth((z-hip-.105)/.138)
            thigh=.267-.024*(leg/.091)**2-.055*smooth((z-knee)/.267)
            thigh*=smooth((z-hip+.105)/.11)*(1-smooth((z-ankle)/.145))
            # The last part of the toe points upward, spreading the load
            # over the lining instead of making a pair of sharp spikes.
            sock=(.312+.016*smooth((ankle-.25)/.09) if mia else .315+.006*smooth((ankle-.42)/.045))-.029*(leg/.10)**2-.031*((z-ankle-.019)/.088)**2
            # Keep enough room under the binding for the outside elbow.
            elbow=(.234 if mia else .25)-.093*((inner+.279)/.151)**2
            elbow*=1-smooth((z+.53)/.22)
            row.append(max(.024,chest,arm,elbow,thigh,sock))
        grid.append(row)
    # A tensioned membrane under gravity, constrained from below by the
    # body. Solve offline and interpolate the two results in the player.
    surface=[row[:] for row in grid]
    for _ in range(48):
        for j in range(44):
            for i in range(1,28):
                h=(surface[j][i-1]+surface[j][i+1]+surface[max(j-1,0)][i]+surface[j+1][i])*.25
                surface[j][i]=max(grid[j][i],h-.00165)
    def height(x,y):
        i=round(x/stride)+14
        r=min(43,max(0,22-y/stride))
        j=int(r)
        top=surface[j][i]+(r-j)*(surface[j+1][i]-surface[j][i])
        # Tension lines radiate from the foot and diagonal folds taper
        # off before the mattress seam. Keep them out of the grip.
        angle=abs(x)-.073
        ripple=.006*sin(35*angle+14*y)*math.exp(-((y+ankle)/.185)**2)
        ripple+=.009*cos(30*y+11*x+2*sin(13*x))*smooth((abs(x)-.07)/.14)
        ripple-=.007*math.exp(-(x/.05)**2)*smooth((.21-y)/.31)
        return max(.026,top+ripple)/1.07
    return height


def duvet_folds(piece, mia):
    """Gather the width into pleats, lift the near corner, then draw the foot across."""
    basis=piece.shape_key_add(name='Basis')
    folded=piece.shape_key_add(name='Folded',from_mix=False)
    raised=piece.shape_key_add(name='Raised edge',from_mix=False)
    draw=piece.shape_key_add(name='Corner pull',from_mix=False)
    trailing=piece.shape_key_add(name='Trailing cloth',from_mix=False)
    sweep=piece.shape_key_add(name='Over feet',from_mix=False)
    breath=piece.shape_key_add(name='Breathing',from_mix=False)
    tuck=piece.shape_key_add(name='Arm tuck',from_mix=False)
    near=piece.shape_key_add(name='Near drape',from_mix=False)
    far=piece.shape_key_add(name='Far drape',from_mix=False)
    knees=[piece.shape_key_add(name=s+' knee',from_mix=False) for s in ('Left','Right')]
    # A mobile patch of padding on each side of the centre. Store a
    # smooth displacement field for a 70 mm lift at each spring node.
    panels=[piece.shape_key_add(name=label+' loft',from_mix=False)
            for label in ('Chest','Right','Foot','Left','Centre')]
    profiles=[duvet_support(mia,a) for a in ((.25,.34) if mia else (.42,.465))]
    side=-1 if mia else 1
    half=126*UNIT
    for i,vertex in enumerate(basis.data):
        x,y,z=vertex.co
        across=(1+side*x/half)*.5
        edge=smooth(across/.54)
        hem=1-smooth((-.46-y)/.156)
        top=smooth((y+.22)/.68)
        # Keep the handed binding above y=.52 on the exact palm path.
        tail=smooth((.455-y)/.72)
        wave=4*pi*across+.42*sin(9*y)
        # Keep the spacing positive through the pleats. A larger lateral
        # wave doubles the top back through the lining during the lift.
        folded.data[i].co=(
            side*(-half+.17*across+.0105*sin(wave)*edge),
            y-.21*top*across,
            .19*z+.005+(.031*across+.011*(1-cos(wave)))*edge)
        # The corner leads, then the middle and finally the toes.
        # Overlap the two lifts at the knees. Lift less of the padded
        # centre than the free edge so it doesn't inflate like a tent.
        trailing.data[i].co+=(folded.data[i].co-vertex.co)*tail
        arch=sin(pi*across)
        breath.data[i].co.z+=.009*arch**2*smooth((y-.12)/.40)
        # Each cross-section runs along the top and back along the lining.
        # Apply the same offset to both surfaces, including the trim.
        row,column=divmod(i,58)
        top_z=basis.data[row*58+min(column,57-column)].co.z
        contact=smooth((half-abs(x))/.066)*smooth((y+.634)/.042)
        binding=1-smooth((.546-y)/.079)
        for key,height in zip((near,far),profiles):
            key.data[i].co.z+=(height(x,y)-top_z)*contact*(1-.86*binding)
            key.data[i].co.z+=binding*contact*(.017 if not mia else .006)
        for sign,key in zip((-1,1),knees):
            dx=(x-sign*(.07 if mia else .085))/.137
            dz=(y+(.0 if mia else .09))/.228
            key.data[i].co.z+=.059*math.exp(-dx*dx-dz*dz)*contact
        # Share the displacement across the two faces and trim. Fix the
        # held binding, mattress seam and the foot seam to the base pose.
        free=smooth((half-abs(x))/.145)*smooth((.512-y)/.154)*smooth((y+.61)/.175)
        radii=[(x/.193)**2+((y-.32)/.202)**2,
               ((x-.245)/.154)**2+((y-.045)/.285)**2,
               (x/.203)**2+((y+.315)/.20)**2,
               ((x+.245)/.154)**2+((y+.045)/.285)**2,
               (x/.17)**2+(y/.208)**2]
        influence=[math.exp(-r) for r in radii]
        normalizer=.070*free/(1.07*sum(influence))
        for key,w in zip(panels,influence):
            key.data[i].co.z+=w*normalizer
        # On release the wrist travels back over the neck edge. Roll
        # the edge away from the fingers and tent it locally above the
        # forearm, leaving the mattress seam and the far side still.
        outer=-side*x
        roll=smooth((outer+.077)/.205)*smooth((half-outer)/.049)
        rim=smooth((y-.365)/.252)
        # The elbow also pushes the binding sideways as it goes under.
        # Keep the outermost seam on the mattress.
        tuck.data[i].co.x-=side*.031*roll*rim*smooth((outer-.18)/.12)
        tuck.data[i].co.y-=.088*roll*rim
        tuck.data[i].co.z+=(.061+.063*smooth((outer-.26)/.095))*roll*rim
        corner=.35-.158*top+.014*cos(11*y)
        corner+=(.292-.54*z-corner)*smooth((.48-y)/.38)
        raised.data[i].co.z+=corner*edge*(1-tail)
        sweep.data[i].co.z+=(.318-.56*z+.009*sin(13*y+3*across))*edge*tail*hem
        draw.data[i].co.x+=side*(.065*top-.022*(1-top))*across
        draw.data[i].co.z+=.044*arch*hem*sin(8*y+3*across)*(1-.68*tail)


# Roughness, metal and glow per finish. Everything else uses the palette.
SURFACES={
    'skin':(.64,0,0),'hair':(.88,0,0),'gloss':(.22,0,0),'eye':(.07,0,0),
    'glint':(.4,0,.9),'metal':(.28,.8,0),'lens':(.1,0,0),'shade':(.34,0,0),'cloth':(.86,0,0),'knit':(.9,0,0),
}


def export(name,root,index,col,rig,output=Path('assets/3d/household'),bake=True):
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
    # Heads mix skin, hair, eyes and glass. Every finish is one shared slot, so
    # a joint adds at most one primitive per finish it really uses.
    slots={}
    def slot(finish):
        if finish not in slots:
            if finish not in SURFACES:
                return material
            tone=material.copy()
            tone.name=name+' '+finish
            bsdf=tone.node_tree.nodes.get('Principled BSDF')
            rough,metal,glow=SURFACES[finish]
            bsdf.inputs['Roughness'].default_value=rough
            bsdf.inputs['Metallic'].default_value=metal
            if glow:
                bsdf.inputs['Emission Color'].default_value=(1,1,1,1)
                bsdf.inputs['Emission Strength'].default_value=glow
            if finish=='skin':
                # Warm lift in the shadows stands in for light passing through skin.
                bsdf.inputs['Emission Color'].default_value=(1,.42,.27,1)
                bsdf.inputs['Emission Strength'].default_value=.1
            if finish in ('hair','cloth','knit'):
                from cafe_heads import dress
                dress(tone,{'cloth':'wool'}.get(finish,finish),.6 if finish=='cloth' else 1,tint=False)
                bsdf.inputs['Specular IOR Level'].default_value=.25
            if finish=='lens':
                tone.surface_render_method='BLENDED'
                bsdf.inputs['Alpha'].default_value=.99
            slots[finish]=tone
        return slots[finish]
    for key,joint in rig.items():
        finishes=[]
        verts,faces,colors,corners=[],[],[],[]
        digits,skin=[],None
        # Shape keys are local to the source meshes. Missing channels (hair,
        # studs, corneas) keep the base coordinates in the merged primitive.
        shapes={}
        if key in ('Head','Night Head'):
            shapes={name:[] for name in ('Smile','CheekLift','BrowLift','PartLips','Blink','Bare')}
        elif key=='Night Eyes':
            shapes={'Blink':[],'CheekLift':[]}
        for piece in list(joint.children):
            if piece.type!='MESH':
                continue
            data=piece.data
            begin=len(verts)
            color=tuple(data.materials[0].diffuse_color)
            if joint==rig.get('Steam'):
                color=(*color[:3],(.91,.67,.40,.22,.07)[begin//len(data.vertices)])
            paint = data.color_attributes.get('Tint')
            if paint:
                colors.extend(tuple(v.color) for v in paint.data)
            else:
                colors.extend([color]*len(data.vertices))
            for channel,points in shapes.items():
                target=data.shape_keys and data.shape_keys.key_blocks.get(channel)
                coords=target.data if target else data.vertices
                points.extend(piece.matrix_local@v.co for v in coords)
            verts.extend([piece.matrix_local@v.co for v in data.vertices])
            faces.extend([tuple(begin+i for i in p.vertices) for p in data.polygons])
            layer=data.uv_layers.active
            corners.extend([c for v in layer.data for c in v.uv] if layer else [0.]*(2*len(data.loops)))
            finishes.extend([slot(piece.get('finish'))]*len(data.polygons))
            if 'digit' in piece or piece.name.startswith('Thumb'):
                digits.append((begin,len(verts),piece.get('digit',-1)))
            if 'Digit' in data.attributes:
                skin=list(zip(*([v.value for v in data.attributes[k].data] for k in ('Digit','Opposed'))))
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
            # Skin comes first: contact checks read the leading primitive.
            used=sorted(set(finishes),key=lambda m:(not m.name.endswith(' skin'),m.name.endswith(' lens'),m.name))
            for tone in used:
                data.materials.append(tone)
            data.polygons.foreach_set('material_index',[used.index(m) for m in finishes])
        data.polygons.foreach_set('use_smooth',[True]*len(faces))
        tint=data.color_attributes.new(name='Tint',type='BYTE_COLOR',domain='POINT')
        tint.data.foreach_set('color',[v for c in colors for v in c])
        data.color_attributes.active_color=tint
        if any(corners):
            data.uv_layers.new(name='UVMap').data.foreach_set('uv',corners)
        piece=bpy.data.objects.new(joint.name+' surface',data)
        col.objects.link(piece)
        garment=key.removeprefix('Night ')
        if garment in ('Pullover','Blazer'):
            garment_folds(piece,garment=='Pullover',key.startswith('Night '))
        elif garment.startswith(('Thigh','Sleeve')) and 'Chest' in rig:
            knee=garment.startswith('Thigh')
            child=garment.replace('Thigh','Shin').replace('Sleeve','Forearm')
            joint_fold(piece,rig[child].location,knee,name=='Mia')
        elif key in ('Cup','Palm-1'):
            finger_poses(piece,1 if key=='Cup' else -1,digits,skin)
        elif shapes:
            piece.shape_key_add(name='Basis')
            for channel,points in shapes.items():
                shape=piece.shape_key_add(name=channel,from_mix=False)
                shape.data.foreach_set('co',[value for point in points for value in point])
        if data.shape_keys:
            # Blender 5.3 initializes new shape keys at full influence.
            # The first visible frame must be neutral even without a driver.
            for shape in data.shape_keys.key_blocks:
                shape.value=0
        if key.startswith('Night '):
            # Layer meshes are siblings, never ancestors of day joints.
            piece.parent=joint.parent
            # Keep the existing entity name so saved outfits still resolve it.
            if key!='Night Eyes':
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
    if not bake:
        # The other resident still needs the names this one has taken.
        return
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
    dest=output/(name.lower()+'.glb')
    dest.parent.mkdir(exist_ok=True,parents=True)
    # Filament on iOS reads the shape weights but ignores sparse deltas.
    bpy.ops.export_scene.gltf(filepath=str(dest.resolve()),use_selection=True,
        export_format='GLB',export_animation_mode='SCENE',export_anim_scene_split_object=False,export_frame_range=True,
        export_frame_step=3 if index==2 else 1,export_try_sparse_sk=False,export_morph_animation=False,export_vertex_color='ACTIVE',export_force_sampling=True)
    trim_holds(dest)
