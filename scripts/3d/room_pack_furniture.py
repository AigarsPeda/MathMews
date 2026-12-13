"""Original furniture for the themed room packs."""
import math
import bpy
from bedroom_additions import add_bed_quilt
from living_room import loft, scatter
from modern_living import LOFT_MODELS
from modern_bedroom import BEDROOM_MODELS
from loft_kitchen import KITCHEN_MODELS
from graphite_kitchen import GRAPHITE_MODELS
from modern_bathroom import SPA_MODELS
from citrus_kids import CITRUS_MODELS
from poppy_kids import POPPY_MODELS
from nursery import NURSERY_MODELS
from lilac_kids import LILAC_MODELS

PACK_MODELS = set(NURSERY_MODELS) | set(LILAC_MODELS) | set(POPPY_MODELS) | set(CITRUS_MODELS) | set(SPA_MODELS) | set(GRAPHITE_MODELS) | set(KITCHEN_MODELS) | set(BEDROOM_MODELS) | set(LOFT_MODELS) | {'kidsCottageBed', 'kidsMoonPoster', 'kidsTrain', 'winterTree', 'winterGarland'}


def light(h, color):
    material = h['material']('Fairy light ' + color, color, .4)
    shader = material.node_tree.nodes['Principled BSDF']
    shader.inputs['Emission Color'].default_value = material.diffuse_color
    shader.inputs['Emission Strength'].default_value = 1.4
    return material


def star(h, point, size, color):
    # A softly bevelled five-point wooden ornament, seen from the front.
    x, y, z = point
    vertices = []
    for side in (-1, 1):
        for i in range(10):
            a = math.tau*i/10
            r = size if i%2 == 0 else size*.53
            vertices.append((r*math.sin(a), side*size*.14, r*math.cos(a)))
    faces = [(i,(i+1)%10,(i+1)%10+10,i+10) for i in range(10)]
    faces.extend((tuple(reversed(range(10))),tuple(range(10,20))))
    mesh = bpy.data.meshes.new('Star')
    mesh.from_pydata(vertices,[],faces)
    mesh.update()
    obj = bpy.data.objects.new('Star',mesh)
    bpy.context.collection.objects.link(obj)
    obj.location=(x,y,z)
    bevel=obj.modifiers.new('Rounded points','BEVEL')
    bevel.width=size*.104
    bevel.segments=3
    return h['finish'](obj,'Star',color)


def cottage(h):
    box = h['box']
    oak = 'D8A574'
    for x in (-.88,.88):
        for y in (-1.06,1.06):
            box('Corner post',(x,y,.734),(.085,.085,1.468),oak,.023)
        box('Roof rail',(x,0,1.438),(.085,2.2,.085),oak,.019)
    for y in (-1.06,1.06):
        for side in (-1,1):
            beam=box('Rafter',(.44*side,y,1.728),(1.105,.085,.085),oak,.018)
            beam.rotation_euler.y=side*.58
    box('Ridge',(0,0,2.018),(.081,2.208,.081),oak,.019)
    box('Oak bed frame',(0,0,.225),(1.80,2.21,.31),'FAE8CF',.063)
    for x in (-.43,.43):
        box('Trundle drawer',(x,-1.119,.221),(.815,.055,.209),'E5D3B7',.018)
        box('Oak pull',(x,-1.16,.22),(.19,.035,.049),oak,.014)
    box('Upholstered headboard',(0,1.01,.721),(1.74,.139,.864),'8EA7BD',.062)
    box('Mattress',(0,0,.393),(1.68,2.073,.228),'F7EBDD',.10)
    for x,shade in ((-.398,'FAE6CA'),(.398,'9BC5D8')):
        scatter(h,(x,.713,.755),.643,shade,x*.165)
    scatter(h,(0,.519,.699),.395,'F5BF63',-.105)
    add_bed_quilt(h,'BFD3DC')
    for x in (-.88,.88):
        for z in (.698,.892):
            box('Bed rail',(x,.516,z),(.066,1.07,.078),oak,.027)
        box('Short post',(x,-.018,.603),(.081,.081,.695),oak,.025)
    h['curve']('Star string',[(0,-1.06,2),(0,-1.06,1.782)],.008,'BC8957')
    star(h,(0,-1.06,1.689),.13,'F6C769')


def moon(h):
    sphere=h['sphere']
    sphere('Moon',(0,0,.55),(.39,.075,.39),'FFF0C4')
    for sign in (-1,1):
        x=.144*sign
        h['curve']('Sleeping eye',[(x-.065,-.076,.55),(x,-.08,.519),(x+.065,-.076,.55)],.009,'795449')
        sphere('Cheek',(x*1.38,-.068,.469),(.055,.014,.026),'EFA891')
    h['curve']('Smile',[(-.04,-.079,.46),(0,-.08,.439),(.04,-.079,.46)],.007,'8F6646')
    for x,z,s in ((-.6,.86,.084),(.566,.268,.092),(.51,.845,.049),(.827,.63,.079),(-.782,.55,.047)):
        star(h,(x,0,z),s,'EDBE69')
    for x,z in ((-.58,.274),(.73,.989)):
        for dx,r in ((-.123,.088),(0,.14),(.108,.105)):
            sphere('Cloud',(x+dx,0,z+r*.56),(r*1.26,.039,r),'FFFAE8')


def train(h):
    for i,x in enumerate((-.385,0,.385)):
        h['box']('Wagon',(x,0,.125),(.361,.225,.083),'CC9454',.024)
        for dx in (-.107,.107):
            for y in (-.117,.117):
                h['cylinder']('Wheel',(x+dx,y,.066),.064,.045,'77503C',rotation=(math.pi/2,0,0))
                h['sphere']('Hub',(x+dx,y*1.20,.066),(.023,.011,.023),'FBD8A2')
        if i:
            h['box']('Block',(x-.07,0,.241),(.148,.167,.156),'D98B69' if i==1 else '85AAAA',.023)
            h['cylinder']('Peg',(x+.088,0,.267),.067,.194,'F4BE66')
        else:
            h['box']('Engine',(x,0,.227),(.341,.18,.134),'79A69F',.029)
            h['box']('Cab',(x+.078,0,.33),(.163,.19,.198),'EBA85A',.02)
            h['box']('Roof',(x+.078,0,.432),(.22,.23,.04),'B96E51',.016)
            h['cylinder']('Chimney',(x-.095,0,.328),.043,.12,'A7543D')


def bulb(h,point,shade,radius):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=radius,location=point)
    obj=bpy.context.object
    for face in obj.data.polygons: face.use_smooth=True
    h['finish'](obj,'Fairy bulb',shade)


def evergreen(h):
    h['cylinder']('Trunk',(0,0,.291),.138,.57,'96582E')
    h['cylinder']('Basket',(0,0,.138),.32,.259,'C78F4E')
    warm=light(h,'FFE5A1')
    for i,(z,r,color) in enumerate(((.372,.774,'406D51'),(.725,.67,'527E56'),(1.05,.55,'608C56'),(1.345,.406,'80A05F'))):
        def branch(a, factor, level):
            radius=r*factor*(1+.042*math.sin(9*a))
            return (radius*math.cos(a),radius*math.sin(a),level+.053*math.sin(9*a)*factor)
        loft(h,'Fir bough',(0,0,z),color,[(.06,.02),(.88,.02),(1,.076),(.99,.158),(.82,.336),(.53,.509),(.17,.648),(.036,.655)],72,branch)
        for j in range(24-3*i):
            a=math.tau*j/(24-3*i)
            x,y,dz=branch(a,1,.087)
            bulb(h,(x,y,z+dz),warm,.022)
        for j in range(8):
            a=math.tau*(j+.45*i)/8
            x,y,dz=branch(a,.91,.261)
            bulb(h,(x,y,z+dz),h['material']('BD5142' if j%2 else 'E4B351',roughness=.32,metallic=.29),.052)
    star(h,(0,0,2.067),.199,light(h,'FFC04B'))
    for i,(x,y,side,color) in enumerate(((-.388,-.402,.305,'B34D3D'),(.013,-.536,.271,'E2AC63'),(.396,-.365,.355,'EDD2AE'))):
        box=h['box']
        ribbon='FFE4A9' if i==0 else 'A84A41'
        box('Wrapped gift',(x,y,side*.39),(side,side,.78*side),color,.04)
        for size in ((side+.008,.047,.795*side),(.047,side+.008,.795*side)):
            box('Ribbon',(x,y,side*.39),size,ribbon,.009)
        for sign in (-1,1):
            h['torus']('Bow',(x+sign*.044,y,side*.78+.036),.047,.012,ribbon,rotation=(math.pi/2,sign*.67,0))


def garland(h):
    colors=[light(h,c) for c in ('FF9A82','FFE0A4','9FD8AD','FFDBA9')]
    def point(i):
        return ((i-8)*.173,0,.403-.257*math.sin(i*math.pi/16))
    h['curve']('Cord',[point(i) for i in range(17)],.009,'614C40')
    for i in range(17):
        x,y,z=point(i)
        h['cylinder']('Socket',(x,y,z-.022),.021,.049,'BE8544')
        bulb(h,(x,-.01,z-.082),colors[i%4],.044)


def build_pack_model(model,h):
    {**NURSERY_MODELS, **LILAC_MODELS, **POPPY_MODELS, **CITRUS_MODELS, **SPA_MODELS, **GRAPHITE_MODELS, **KITCHEN_MODELS, **LOFT_MODELS, **BEDROOM_MODELS, 'kidsCottageBed':cottage,'kidsMoonPoster':moon,'kidsTrain':train,
     'winterTree':evergreen,'winterGarland':garland}[model](h)
