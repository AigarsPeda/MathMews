"""Authored walk, trot and run footfalls for the exported cat rig.

The native clips and room playback share constants/cat-gaits.json.
"""
from pathlib import Path
import json
import math

ROOT = Path(__file__).resolve().parents[2]
GAITS = json.loads((ROOT/'constants/cat-gaits.json').read_text())


def paw_swing(swing, stride, stance, height, front, separation=.02):
    blend = swing**3*(10-15*swing+6*swing*swing)
    travel = stride*stance/2+stride*(1-stance)*swing-stride*blend
    travel += (-separation if front else separation)*64*swing**3*(1-swing)**3
    # Roll onto the toes as the heel leaves the ground. Fit the rotation
    # inside a single arcing lift: adding a second lift just for the heel
    # made the rear pad drop and pop back up before passing the other foot.
    peel = (.17 if front else .145)*math.sin(math.pi*min(1, swing/.39))**2
    recovery = (.42 if front else .32)*math.sin(math.pi*max(0, (swing-.18)/.82))**2
    pitch = peel-recovery
    lift = height*16*swing*swing*(1-swing)**2
    clearance = .23*math.sin(max(0, pitch))+.10*(math.cos(max(0, pitch))-1)
    lift = max(lift, clearance)
    return travel, lift, pitch


def pose_gait(driver, state, t):
    """Four-beat walk, diagonal trot and paired running footfalls, with linear planted travel.

    Horizontal swing matches backward stance velocity and acceleration.
    Ankle lift and heel-to-toe roll clear the full mitten footprint.
    """
    spec = GAITS[state]
    stride, stance = spec['stride'], spec['stance']
    phase = t*math.tau
    heights = {'walk': (.135, .084), 'trot': (.159, .143), 'run': (.235, .201)}[state]
    # Diagonal contacts compress the trot; passing between them releases it.
    bounce = -.014*math.cos(phase*2) if state == 'trot' else .041*math.cos(phase*2+.4)
    if state != 'walk':
        driver['body'].location.z = .59+bounce
    paws = [*driver['feet'], *driver['back_feet']]
    for i, paw in enumerate(paws):
        gait = (t-spec['offsets'][i]) % 1
        if gait < stance:
            travel, lift, pitch = stride*(gait-stance/2), 0, 0
        else:
            swing = (gait-stance)/(1-stance)
            # Clear the matching hind mitten as the forepaw comes through.
            travel, lift, pitch = paw_swing(swing, stride, stance, heights[i // 2], i < 2, .045)
        # Diagonal pairs pass one another while both pads are low.
        travel += spec.get('spread', 0) * (-1 if i < 2 else 1)
        paw.location.y = (-.38 if i<2 else .44)+travel
        height = .12 if i<2 else .105
        paw.location.z = height+lift
        paw.rotation_euler = (pitch, 0, 0)
    if state != 'walk':
        driver['tail'].rotation_euler = ((.07 if state=='trot' else -.43)+.04*math.sin(phase), .04*math.sin(phase), .04*math.sin(phase))
