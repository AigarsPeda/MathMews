"""Loft seating and side pieces. The shop, floor plan and GLBs share these meshes."""
import math
import numpy as np

from interior_details import rounded_form, weave, project
from living_room import loft, scatter, turned
from room_finishes import rgb, texture_material


def fabric(kind, color, ribs=0):
    y, x = np.mgrid[-1:1:128j, -1:1:128j]
    border = np.maximum(abs(x), abs(y))
    tone = 1.025 - .105 * border**6
    if ribs:
        tone += .044 * np.cos(math.pi * ribs * x)
    return weave('Loft ' + kind, rgb(color) * tone[:, :, None], np.random.default_rng(16))


def pad(h, name, center, size, cloth, radius=.28, upright=False):
    obj = h['box'](name, center, size, cloth, 0)
    # The last ring is flat to give the cat a stable landing surface.
    rounded_form(obj, obj.data.materials[0], radius, [(-1,.78),(-.91,.92),(-.63,.98),(-.22,1),
                 (.25,1),(.62,.982),(.86,.94),(.97,.84),(1,.67)], upright)
    return obj


def sofa(h):
    cloth = fabric('linen', 'E3DDD4', 36)
    pad(h,'Floating base',(0,0,.24),(2.77,1.12,.28),cloth,.22)
    pad(h,'Back panel',(0,.493,.666),(2.74,.166,.921),cloth,.22,True)
    for sign in (-1,1):
        for y in (-.41,.4):
            turned(h,'Recessed foot',(1.18*sign,y,0),(1.18*sign,y,.19),.041,.055,'43382F')
        # Loft the arms sideways for a thin, rounded leading edge.
        arm = pad(h,'Arm panel',(1.303*sign,0,.623),(1.127,.208,.899),cloth,.29,True)
        arm.rotation_euler.z = math.pi/2
        pad(h,'Seat cushion',(.601*sign,-.092,.523),(1.195,.954,.354),cloth,.25)
        back = pad(h,'Back cushion',(.596*sign,.293,.943),(1.19,.322,.568),cloth,.41,True)
        back.rotation_euler.x = -.105
    scatter(h,(-.934,.018,.947),.586,'EE982F',-.153,.31)
    scatter(h,(.974,-.01,.92),.546,'AF9282',.194,-.46)


def duo(h):
    cloth = fabric('corduroy', 'EA8636', 19)
    for sign in (-1,1):
        x = sign*.426
        pad(h,'Recessed plinth',(x,0,.06),(.723,.681,.12),'49352B',.26)
        pad(h,'Tufted bench cushion',(x,0,.318),(.848,.793,.558),cloth,.46)


def pouf(h):
    cloth = fabric('velvet', '68B6D0')
    for x in (-.233,.233):
        for y in (-.214,.214):
            turned(h,'Ebony leg',(x*1.21,y*1.21,0),(x,y,.246),.022,.034,'392F2B')
    pad(h,'Upholstered base',(0,0,.199),(.67,.62,.094),cloth,.59)
    # A continuous rounded square pulled in at the centre and along four seams.
    def quilt(angle, radius, z):
        x, y = math.cos(angle), math.sin(angle)
        k = radius / (abs(x)**4 + abs(y)**4)**.25
        seam = math.exp(-44*math.sin(2*angle)**2)
        return (.425*k*x, .404*k*y, z - seam*radius*.046)
    seat = loft(h,'Seat',(0,0,0),cloth,[(.64,.176),(.85,.193),(.97,.245),(1,.317),
                (.967,.385),(.86,.431),(.71,.457),(.50,.466),(.32,.454),(.17,.423),(.088,.383)],64,quilt)
    project(seat,(0,1))
    h['sphere']('Velvet button',(0,0,.387),(.055,.055,.022),cloth)


def sling(h):
    hide = fabric('hide', 'BF7D54')
    black = h['material']('Powder coated steel','39302D',.45,.44)
    for x in (-.31,.31):
        for sign in (-1,1):
            turned(h,'Sled upright',(x,sign*.339,.022),(x,sign*.225,.462),.014,.016,black)
        turned(h,'Sled runner',(x,-.341,.021),(x,.341,.021),.015,.015,black)
    pad(h,'Seat',(0,-.077,.468),(.825,.725,.169),hide,.49)
    shell = pad(h,'Backrest',(0,.301,.739),(.852,.126,.774),hide,.67,True)
    # Curl the sides forward into a single saddle-shaped shell.
    for vertex in shell.data.vertices:
        x, y, z = vertex.co
        vertex.co.y -= .122*(x/.426)**2
    shell.rotation_euler.x = -.382
    lumbar = scatter(h,(0,.132,.687),.443,'E2A574',.065)
    lumbar.scale = (1.38,.9,.72)
    lumbar.rotation_euler.x = -.435


def coffee(h):
    y, x = np.mgrid[-1:1:128j,-1:1:160j]
    flecks = np.random.default_rng(7).normal(0,.01,x.shape)
    grain = .021*np.sin(11*x+7*y+np.sin(9*y)) + flecks
    stone = texture_material('Loft stone',rgb('D8D6D1')+grain[:,:,None],flecks,.6)
    bronze = h['material']('Brushed bronze','826446',.42,.51)
    h['box']('Rounded tabletop',(0,0,.371),(1.59,1.003,.087),stone,.023)
    for x in (-.735,.735):
        for y in (-.449,.449):
            turned(h,'Bronze leg',(x,y,0),(x,y,.341),.013,.021,bronze)
        h['box']('Bronze rail',(x,0,.199),(.031,.906,.033),bronze,.01)


LOFT_MODELS = {'sofaLoft': sofa, 'chairSling': sling, 'livingDuo': duo,
               'livingPouf': pouf, 'livingLowTable': coffee}
