"""Modular L kitchen with champagne hardware, a coffee bar and a ribbed island."""
import math

import bpy
import numpy as np

from interior_details import project
from living_room import turned
from loft_kitchen import lathe, metal
from room_finishes import rgb, texture_material

BLACK = '242427'
GLASS = '17191C'
CHALK = 'D9E1DB'
FRONT = (math.pi/2, 0, 0)


def enamel(h, color='50575D'):
    return h['material']('Powder coat', color, roughness=.49)


def bronze(h):
    return h['material']('Brushed copper', 'CC947A', roughness=.32, metallic=.52)


def marble():
    # A fine, fractured vein over mottled limestone, baked for native rendering.
    y, x = np.mgrid[0:128,0:320]
    field = x*.055 - y*.094 + .56*np.sin(.15*y+.062*x) + .21*np.sin(.31*x-.37*y)
    rng = np.random.default_rng(16)
    field += rng.normal(0,.045,x.shape)
    grain = -.14*np.exp(-56*np.sin(field)**2) + .027*np.cos(field) + rng.normal(0,.014,x.shape)
    return texture_material('Carrara',rgb('EBEAE6')+grain[:,:,None],grain*.18,.36)


def slab(h, material, x, y, w, d, name='Thick stone worktop'):
    project(h['box'](name, (x,y,1.19), (w,d,.08), material, .008))


def knob(h,x,z):
    h['cylinder']('Cabinet handle',(x,-.568,z),.031,.057,bronze(h),rotation=FRONT)


def pull(h,x,z,w):
    for side in (-1,1):
        h['box']('Pull',(x+side*w/2,-.581,z),(.023,.082,.026),bronze(h),.006)
    h['box']('Pull',(x,-.62,z),(w+.022,.024,.026),bronze(h),.006)


def shell(h,w,paint,height=1.15):
    box = h['box']
    box('Plinth',(0,.05,.067),(w-.035,.94,.134),BLACK,.008)
    box('Lower rail',(0,.045,.147),(w-.025,1,.04),BLACK,.005)
    box('Cabinet back',(0,.521,(height+.13)/2),(w-.018,.076,height-.13),paint,.006)
    for side in (-1,1):
        box('Gable',(side*(w/2-.022),.045,(height+.13)/2),(.044,1.026,height-.13),paint,.008)
    if height > 1.15:
        box('Top cap',(0,.009,height-.012),(w,1.10,.024),paint,.005)
    else:
        box('Top rail',(0,.045,height-.024),(w,1.032,.048),paint,.006)


def doors(h,w,bottom,top,paint,handles,moving=False):
    for side in (-1,1):
        h['box']('Cabinet door' if moving else 'Flush panel',
                 (side*w/4,-.511,(bottom+top)/2),(w/2-.014,.06,top-bottom-.014),paint,.01)
        knob(h,side*.074,handles)


def oven(h):
    box, cyl, steel = h['box'],h['cylinder'],metal(h)
    paint = enamel(h)
    shell(h,1.30,paint,3.10)
    doors(h,1.30,.127,1.014,paint,.902)
    doors(h,1.30,2.095,3.075,paint,2.198)
    box('Oven surround',(0,-.415,1.55),(1.296,.108,1.075),steel,.009)
    box('Enamel lining',(0,-.474,1.484),(1.162,.018,.712),GLASS,.007)
    for z in (1.3,1.59):
        box('Rack edge',(0,-.485,z),(1.09,.016,.02),'736D66',.004)
    box('Oven front',(0,-.51,1.471),(1.27,.05,.901),steel,.011)
    box('Oven black glass face',(0,-.541,1.514),(1.235,.018,.704),GLASS,.007)
    box('Oven window',(0,-.552,1.463),(1.011,.008,.435),'252729',.003)
    for side in (-1,1):
        box('Oven handle mount',(side*.509,-.587,1.797),(.036,.103,.038),steel,.005)
    box('Slim oven handle',(0,-.642,1.797),(1.188,.044,.049),steel,.009)
    box('Oven control strip',(0,-.509,2.012),(1.271,.06,.17),steel,.009)
    box('Oven clock display',(0,-.545,2.012),(.415,.022,.116),GLASS,.005)
    for x in (-.312,.312):
        cyl('Selector',(x,-.572,2.012),.065,.077,BLACK,rotation=FRONT)
        cyl('Dial',(x,-.613,2.012),.052,.014,steel,rotation=FRONT)
        box('Index',(x,-.623,2.047),(.008,.005,.028),BLACK,.002)


def pantry(h):
    paint = enamel(h,CHALK)
    shell(h,1.30,paint,3.10)
    doors(h,1.30,.127,2.075,paint,1.963,True)
    doors(h,1.30,2.075,3.075,paint,2.19)
    for z in (.611,1.098,1.585,2.058):
        h['box']('Pantry shelf',(0,.015,z),(1.22,.943,.037),paint,.006)
    for i in range(3):
        h['cylinder']('Tin',(-.34+.31*i,-.168,1.225),.116,.213,('F2EADC','B8A99D','D1C4B6')[i])
        h['cylinder']('Tin lid',(-.34+.31*i,-.168,1.353),.121,.045,bronze(h))


def sink(h):
    box, cyl, steel = h['box'],h['cylinder'],metal(h)
    stone, paint = marble(), enamel(h)
    shell(h,2.55,paint)
    box('Drawer bank',(-.916,-.45,.64),(.702,.063,1.018),BLACK,.01)
    for i in range(4):
        z=.257+.254*i
        box('Steel drawer',(-.914,-.51,z),(.703,.06,.241),steel,.008)
        pull(h,-.914,z,.361)
    for x in (-.094,.813):
        box('Handleless sink cabinet door',(x,-.51,.64),(.892,.06,1.001),paint,.01)
    for x in (.287,.432):
        knob(h,x,1.056)
    box('Divider',(-.555,.012,.65),(.021,.989,.998),paint,.003)
    # Leave an actual hole in the marble over the inset basin.
    slab(h,stone,-.8715,0,.807,1.13)
    slab(h,stone,.8835,0,.783,1.13,'Draining board')
    for y,depth in ((-.4725,.185),(.4275,.275)):
        slab(h,stone,.012,y,.96,depth,'Basin surround')
    for side in (-1,1):
        box('Basin side',(.012+side*.466,-.045,1.088),(.032,.671,.307),steel,.005)
        box('Sink rim',(.012+side*.47,-.045,1.235),(.061,.712,.02),bronze(h),.005)
        box('Basin wall',(.012,-.045+side*.321,1.088),(.94,.032,.307),steel,.005)
        box('Sink rim',(.012,-.045+side*.331,1.235),(.94,.053,.02),bronze(h),.005)
    box('Basin',(.012,-.045,.944),(.94,.667,.038),steel,.015)
    cyl('Drain',(.105,.075,.968),.058,.01,BLACK)
    box('Waste chute',(.75,-.035,1.233),(.32,.435,.012),GLASS,.005)
    for i in range(6):
        box('Strainer',(.75,-.198+.065*i,1.243),(.3,.013,.012),steel,.004)
    cyl('Tap base',(-.251,.406,1.267),.063,.084,steel)
    h['curve']('Mixer',[(-.251,.406,1.288),(-.251,.406,1.591),(-.211,.361,1.704),
                       (-.073,.206,1.736),(.067,.041,1.695),(.111,.008,1.56)],.027,steel)
    cyl('Aerator',(.111,.008,1.538),.035,.059,steel)
    cyl('Handle',(-.141,.406,1.335),.017,.201,bronze(h))
    box('Tap lever',(-.192,.406,1.278),(.085,.028,.023),steel,.006)


def counter(h):
    paint = enamel(h)
    shell(h,3.79,paint)
    # The left end meets a perpendicular base. Keep the drawer rails clear.
    h['box']('Blind corner',(-1.297,-.509,.64),(1.182,.058,1.001),paint,.009)
    for x in (-.058,.058):
        knob(h,x,1.055)
    for x in (-.343,.332):
        h['box']('Flush panel',(x,-.509,.64),(.664,.058,1.001),paint,.009)
    for z,height in ((.451,.634),(.861,.157),(1.051,.193)):
        h['box']('Handleless kitchen drawer',(1.282,-.51,z),(1.205,.06,height),paint,.008)
        pull(h,1.282,z,.463)
    slab(h,marble(),0,0,3.79,1.13)


def island(h):
    box = h['box']
    paint,stone = enamel(h),marble()
    box('Toe kick',(0,0,.059),(2.58,.91,.118),BLACK,.011)
    box('Island carcass',(0,0,.616),(2.71,1.033,1.067),paint,.018)
    box('Reed shadow',(0,-.522,.617),(2.656,.02,1.033),BLACK,.004)
    # Use one mesh for the entire fluted fascia to keep draw calls low.
    verts,faces=[],[]
    for i in range(43):
        start = len(verts)
        for dx,y in [(-.031,-.526),(-.021,-.557),(.021,-.557),(.031,-.526)]:
            x=(i-21)*.062+dx
            verts.extend([(x,y,.098),(x,y,1.139)])
        for k in range(start,start+6,2):
            faces.append((k,k+2,k+3,k+1))
    mesh=bpy.data.meshes.new('Flutes')
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    obj=bpy.data.objects.new('Flutes',mesh)
    bpy.context.collection.objects.link(obj)
    h['finish'](obj,'Fluted fascia',paint)
    # Only the two dry wings register as supports. The hob stays off limits.
    for side in (-1,1):
        slab(h,stone,side*.968,0,.984,1.27)
    slab(h,stone,0,0,.952,1.27,'Inset')
    box('Cooktop',(0,0,1.239),(.943,.823,.019),'776561',.008)
    for x,y,r in ((-.222,.105,.175),(.217,.084,.184)):
        h['torus']('Etched induction zone',(x,y,1.251),r,.008,'D8B9A5')
    for x in (-.13,-.065,0,.065,.13):
        box('Induction touch control',(x,-.292,1.251),(.036,.023,.005),CHALK,.002)


def stool(h):
    pipe = bronze(h)
    h['box']('Seat',(0,0,.768),(.591,.501,.068),enamel(h,'E1D2C2'),.029)
    for side in (-1,1):
        for end in (-1,1):
            turned(h,'Leg',(side*.33,end*.281,.012),(side*.249,end*.21,.737),.013,.014,pipe)
        for z,dx,dy in ((.013,.33,.281),(.273,.301,.256),(.732,.249,.21)):
            turned(h,'Sled rail',(side*dx,-dy,z),(side*dx,dy,z),.013,.013,pipe)
        turned(h,'Footrest',(-.301,side*.256,.273),(.301,side*.256,.273),.013,.013,pipe)


def hood(h):
    steel=metal(h)
    h['box']('Extraction lip',(0,0,.043),(1.295,.862,.07),steel,.014)
    h['box']('Extractor grille',(0,0,.012),(1.186,.766,.018),BLACK,.006)
    for y in (-.18,-.09,0,.09,.18):
        h['box']('Vent',(0,y,.003),(.924,.018,.006),steel,.002)
    h['box']('Hood diffuser',(0,-.311,.005),(.981,.052,.01),'FFF3D6',.004)
    verts=[(x*w,y*d,z) for w,d,z in ((.64,.424,.075),(.158,.159,.315))
           for x,y in ((-1,-1),(1,-1),(1,1),(-1,1))]
    mesh=bpy.data.meshes.new('Canopy')
    mesh.from_pydata(verts,[],[(i,(i+1)%4,(i+1)%4+4,i+4) for i in range(4)]+[(4,5,6,7)])
    mesh.update()
    obj=bpy.data.objects.new('Canopy',mesh)
    bpy.context.collection.objects.link(obj)
    h['finish'](obj,'Canopy',bronze(h))
    h['cylinder']('Flue',(0,0,.647),.172,.768,steel)
    h['cylinder']('Flue collar',(0,0,.773),.175,.017,steel)
    h['cylinder']('Cap',(0,0,1.045),.174,.033,bronze(h))


def cup(h,x,y,z,paint):
    lathe(h,'Demitasse',(x,y,z),paint,[(0,.068),(.014,.079),(.15,.102),
          (.162,.101),(.162,.091),(.15,.09),(.027,.059)])
    h['torus']('Cup handle',(x+.106,y,z+.092),.051,.012,paint,rotation=FRONT)
    h['cylinder']('Crema',(x,y,z+.129),.087,.004,'835030')


def espresso(h):
    box,steel=h['box'],metal(h)
    paint=enamel(h,'B68773')
    box('Device',(0,.112,.376),(.438,.357,.744),paint,.047)
    box('Inset panel',(0,-.071,.383),(.392,.027,.584),BLACK,.012)
    box('Drip tray',(0,-.077,.046),(.443,.695,.092),GLASS,.022)
    box('Drip plate',(0,-.24,.099),(.399,.319,.018),steel,.008)
    for i in range(-3,4):
        box('Drip slot',(i*.05,-.249,.108),(.012,.205,.007),BLACK,.003)
    box('Espresso head',(0,-.183,.618),(.444,.377,.264),paint,.038)
    box('Controls',(0,-.381,.607),(.387,.041,.201),BLACK,.017)
    for x in (-.123,0,.123):
        h['cylinder']('Control',(x,-.403,.617),.038,.017,steel,rotation=FRONT)
    h['cylinder']('Brew group',(0,-.268,.459),.099,.078,steel)
    h['cylinder']('Spout',(0,-.268,.407),.033,.059,GLASS)
    cup(h,0,-.258,.114,CHALK)


def tray(h):
    h['box']('Serving tray',(0,0,.025),(1.034,.414,.05),bronze(h),.023)
    h['box']('Tray liner',(0,0,.052),(.974,.363,.009),'815849',.004)
    paint=enamel(h,CHALK)
    for x in (-.35,-.031,.288):
        cup(h,x,0,.058,paint)


def canisters(h):
    for x,height in ((-.143,.264),(.143,.339)):
        h['cylinder']('Copper tin',(x,0,height/2),.118,height,bronze(h))
        h['cylinder']('Seal',(x,0,height),.116,.016,BLACK)
        h['cylinder']('Tin lid',(x,0,height+.027),.123,.041,bronze(h))


def basket(h):
    pipe=bronze(h)
    h['cylinder']('Basket base',(0,0,.022),.222,.044,pipe)
    for z in (.047,.198,.421,.596):
        h['torus']('Wire rim',(0,0,z),.211+.185*z,.009 if z<.5 else .015,pipe)
    for i in range(20):
        x,y=math.cos(i*math.tau/20),math.sin(i*math.tau/20)
        turned(h,'Wire',(.215*x,.215*y,.027),(.321*x,.321*y,.595),.007,.008,pipe)


def thermos(h):
    lathe(h,'Copper saucer',(0,0,0),bronze(h),[(0,.206),(.039,.25),(.087,.281),
          (.098,.273),(.085,.259),(.04,.211)])
    h['cylinder']('Insulated flask',(0,0,.341),.156,.583,enamel(h))
    h['cylinder']('Grip',(0,0,.442),.16,.128,bronze(h))
    h['cylinder']('Cap',(0,0,.633),.159,.062,BLACK)
    h['torus']('Copper rim',(0,0,.666),.148,.008,bronze(h))


GRAPHITE_MODELS = {
    'kitchenGraphiteOven': oven, 'kitchenGraphiteSink': sink,
    'kitchenGraphitePantry': pantry, 'kitchenGraphiteCounter': counter,
    'kitchenGraphiteIsland': island, 'kitchenGraphiteHood': hood,
    'kitchenBarStoolWire': stool, 'kitchenEspresso': espresso, 'kitchenCupTray': tray,
    'kitchenCanisters': canisters, 'kitchenWireBasket': basket, 'kitchenThermos': thermos,
}
