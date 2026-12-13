"""Original Math Mews 3D assets. Run with Blender --background --python this_file -- --only preview."""
import bpy, bmesh, math, json, os, sys, random
from mathutils import Vector
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/3d'))
from store_furniture import STORE_FURNITURE_IDS, MODERN_KITCHEN_IDS, build_store_furniture
from bedroom_additions import BEDROOM_IDS as BEDROOM_FURNITURE, build_bedroom_addition
from cat_acting import ball_toss, feather_location, BITE_CONTACTS, meal_motion
from cat_feeders import CAT_FEEDER_IDS, build_cat_feeder
from bathroom_suite import BATH_SUITE_IDS
from bathroom_additions import build_bathroom_addition, add_bathroom_controls
from cat_model import create_cat, pose_cat, configure_cat_camera, animated_parts, key_cat_geometry, smoothstep, smooth_window, pulse, care_action_time
from room_finishes import wall_material, floor_material, map_surface
from room_pack_furniture import PACK_MODELS, build_pack_model
import living_room
from interior_details import BEDS, CASEWORK, DESKS, DETAIL_IDS, SOFT_IDS, TABLES, SHELVES, BOOKS, PRINTS, finish_interior
LIVING_IDS=living_room.LIVING_IDS
BEDROOM_IDS=BEDROOM_FURNITURE | {'curtainBlueDrape'}
SAGE_KITCHEN_IDS={model for model in MODERN_KITCHEN_IDS if model.endswith('Sage')} | {'kitchenBarStoolOak','kitchenWallCabinetSage'}
FURNISHING_IDS=set(BEDS) | CASEWORK | DESKS | (MODERN_KITCHEN_IDS - SAGE_KITCHEN_IDS) | {
 'bedroomVanity','bedroomBench','bedroomQuiltChest','japaneseTable','officeKitchenTable',
 'officeProjectorStand','officeRack','officeLongRack','officeGlassWall','officePartition',
 'officeTrashSquare','officeTrashFull','officeTrashEmpty','officeWhiteboardEraser','bathroomToiletPaper',
 'rugGeometricTeal','rugStripedRunner','rugFlowerPink','kitchenBarStoolVelvet','kitchenBarStoolMetal',
 'chairOfficeMain','chairOfficeA','chairOfficeB','chairGamingA','chairGamingB','chairGamingC','chairGamingD',
 'japaneseTea','japaneseBaseCup','japaneseCandle','japaneseLamp','japaneseCartonBox','officeCartonBox',
 'officeWhiteBox','officeTelephone','officeCalculator','officeDocumentShredderAni','officeCopyMachineDarkAni',
 'officeCopyMachineWhiteAni','officePrinterAni','officeWaterDispenserAni',
}
DETAIL_IDS=PACK_MODELS | DETAIL_IDS | LIVING_IDS | BEDROOM_IDS | SAGE_KITCHEN_IDS | BATH_SUITE_IDS | FURNISHING_IDS
OUT=ROOT/'assets/3d'
OUT.mkdir(parents=True,exist_ok=True)
BLENDER_OUT=Path(os.environ.get('BRAINPET_BLENDER_ASSET_DIR',str(ROOT.parent/'BrainPet-blender-assest'))).expanduser().resolve()
BLENDER_OUT.mkdir(parents=True,exist_ok=True)
ARGS=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
ONLY=ARGS[ARGS.index('--only')+1] if '--only' in ARGS else None
SIZE=256
ROOM_VIEW_DIRECTION=(8,-8,6.1)
ROTATION_GROUPS=[['chairOfficeA','chairOfficeB'],['chairClassicA','chairClassicB','chairClassicC','chairClassicD'],['chairGamingA','chairGamingB','chairGamingC','chairGamingD'],['deskWoodA','deskWoodB'],['sofaA','sofaB'],['computerNewImacA','computerNewImacB'],['computerOldImacA','computerOldImacB'],['computerOldPcA','computerOldPcB'],['computerRotationScreenA','computerRotationScreenB','computerRotationScreenC']]
ROTATION_BASE={id:group[0] for group in ROTATION_GROUPS for id in group}

PALETTE={'cream':'FEFBEC','white':'FFF9F0','coral':'FF827E','teal':'72C6BF','gold':'EBC16B','sage':'B9CCAD','rose':'C2ABA9','blue':'A9D5F0','lilac':'C2B6D7','wood':'C9996D','dark':'454852','ink':'30323C','grey':'919AA6','orange':'EFA45E','pink':'EFAAA8','green':'83AE88','red':'D87973','purple':'AF9CC6','brown':'A58872','black':'494B54','silver':'BCC7CF','paper':'F7EBD6'}
MATS={}
def material(name,hexcolor=None,roughness=.72,metallic=0):
 key=(name,hexcolor,roughness,metallic)
 if key in MATS:return MATS[key]
 h=hexcolor or PALETTE.get(name,name)
 rgb=[int(h[i:i+2],16)/255 for i in (0,2,4)]
 linear=[c/12.92 if c<.04045 else ((c+.055)/1.055)**2.4 for c in rgb]
 m=bpy.data.materials.new(name);m.diffuse_color=(*linear,1);m.use_nodes=True
 bsdf=m.node_tree.nodes.get('Principled BSDF');bsdf.inputs['Base Color'].default_value=(*linear,1);bsdf.inputs['Roughness'].default_value=roughness;bsdf.inputs['Metallic'].default_value=metallic
 MATS[key]=m;return m

def mat(value):return value if isinstance(value,bpy.types.Material) else material(value)
def finish(obj,name,color,parent=None):
 obj.name=name;obj.data.materials.append(mat(color))
 if parent:obj.parent=parent
 return obj

def box(name,loc,scale,color,bevel=.08,parent=None):
 bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.scale=scale;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 if bevel:
  mod=o.modifiers.new('Rounded edges','BEVEL');mod.width=min(bevel,min(scale)*.45);mod.segments=3
  mod=o.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
 return finish(o,name,color,parent)

def sphere(name,loc,scale,color,parent=None):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=12,radius=1,location=loc);o=bpy.context.object;o.scale=scale
 for p in o.data.polygons:p.use_smooth=True
 return finish(o,name,color,parent)

def cylinder(name,loc,radius,depth,color,parent=None,rotation=None):
 bpy.ops.mesh.primitive_cylinder_add(vertices=32,radius=radius,depth=depth,location=loc);o=bpy.context.object
 bevel=o.modifiers.new('Soft rim','BEVEL');bevel.width=min(radius*.14,.045);bevel.segments=3
 o.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
 if rotation:o.rotation_euler=rotation
 return finish(o,name,color,parent)

def torus(name,loc,major,minor,color,parent=None,rotation=None):
 bpy.ops.mesh.primitive_torus_add(major_radius=major,minor_radius=minor,major_segments=32,minor_segments=10,location=loc);o=bpy.context.object
 for p in o.data.polygons:p.use_smooth=True
 if rotation:o.rotation_euler=rotation
 return finish(o,name,color,parent)

def curve(name,points,radius,color,parent=None):
 c=bpy.data.curves.new(name,'CURVE');c.dimensions='3D';c.bevel_depth=radius;c.bevel_resolution=3;c.use_fill_caps=True
 s=c.splines.new('BEZIER');s.bezier_points.add(len(points)-1)
 for p,co in zip(s.bezier_points,points):p.co=co;p.handle_left_type='AUTO';p.handle_right_type='AUTO'
 o=bpy.data.objects.new(name,c);bpy.context.collection.objects.link(o);o.data.materials.append(mat(color))
 if parent:o.parent=parent
 return o

def empty(name,loc=(0,0,0),parent=None):
 o=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(o);o.location=loc
 if parent:o.parent=parent
 return o

def setup(size=SIZE,room=False):
 bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
 scene=bpy.context.scene;scene.render.engine='CYCLES' if '--cycles' in ARGS else 'BLENDER_EEVEE'
 if hasattr(scene,'eevee'):scene.eevee.taa_render_samples=24
 scene.render.resolution_x=size;scene.render.resolution_y=size;scene.render.resolution_percentage=100
 scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGBA';scene.render.film_transparent=True
 scene.render.image_settings.color_depth='8';scene.render.fps=24
 scene.view_settings.view_transform='Standard';scene.view_settings.look='Medium High Contrast' if 'Medium High Contrast' in [i.identifier for i in scene.view_settings.bl_rna.properties['look'].enum_items] else 'None'
 scene.view_settings.exposure=0;scene.view_settings.gamma=1
 scene.world.color=(.3,.3,.3);scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.65,.69,.74,1);scene.world.node_tree.nodes['Background'].inputs[1].default_value=.7
 bpy.ops.object.camera_add(location=(6,-9,7));camera=bpy.context.object;camera.name='Fixed isometric camera';camera.data.type='ORTHO';scene.camera=camera;aim(camera,(0,0,1));camera.data.ortho_scale=4.1
 for name,loc,energy,size in [('Warm key',(-3,-4,7),500,5),('Fill',(4,-1,4),180,4),('Rim',(1,4,6),300,4)]:
  bpy.ops.object.light_add(type='AREA',location=loc);light=bpy.context.object;light.name=name;light.data.energy=energy;light.data.shape='DISK';light.data.size=size;aim(light,(0,0,1))
 return scene

def aim(o,target):o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
def render(path):
 bpy.context.scene.render.filepath=str(path);bpy.ops.render.render(write_still=True)
def frame_camera(objects,margin=1.17):
 camera=bpy.context.scene.camera;deps=bpy.context.evaluated_depsgraph_get();coords=[]
 has_leaves=any(o.name.startswith('Leaf attachment ') for o in objects)
 for o in objects:
  if o.type not in ('MESH','CURVE') or o.hide_render:continue
  # Thin cords and plant detail curves have inflated evaluated bounds.
  if o.name=='Hanging toy string' or o.name.startswith(('Leaf midrib','Leaf vein','Soil grain','Olive bough','Ivy stem')):continue
  if o.type=='CURVE' and (has_leaves or o.parent and o.parent.get('asset_id') in ('kidsCrib','lampCloud','kidsWickerBasket')):continue
  e=o.evaluated_get(deps);coords.extend(e.matrix_world@Vector(v) for v in e.bound_box)
 if not coords:return
 center=sum(coords,Vector())/len(coords);camera.location=center+Vector(ROOM_VIEW_DIRECTION);aim(camera,center)
 bpy.context.view_layer.update();inv=camera.matrix_world.inverted();points=[inv@v for v in coords];w=max(v.x for v in points)-min(v.x for v in points);h=max(v.y for v in points)-min(v.y for v in points)
 camera.data.ortho_scale=max(w,h)*margin
 if any(o.get('store_furniture') or o.parent and o.parent.get('asset_id') in (FURNISHING_IDS | PACK_MODELS) for o in objects):
  # Detail-heavy lamps need the visual bounds centered, rather than the
  # average of each individual part, which overweights their lampshades.
  offset=camera.matrix_world.to_quaternion()@Vector(((min(v.x for v in points)+max(v.x for v in points))/2,(min(v.y for v in points)+max(v.y for v in points))/2,0))
  camera.location+=offset;center+=offset
 return center

def cat(skin='orange',boxed=False):
 return create_cat(skin,boxed=boxed)

def cat_pose(rig,state,t):
 pose_cat(rig,state,t)

def bowl(color='teal',loc=(0,-.85,.08)):
 cylinder('Bowl base',loc,.36,.13,color);torus('Bowl rim',(loc[0],loc[1],loc[2]+.08),.30,.065,color);cylinder('Food',(loc[0],loc[1],loc[2]+.085),.27,.035,'brown')

def bowl_kibble(center_y, height):
 pieces=[]
 for i in range(14):
  angle=i*2.4;radius=.055+.012*i
  piece=sphere('Bowl kibble',(radius*math.cos(angle),center_y+radius*math.sin(angle),height),
               (.037,.032,.026),'brown' if i%2 else 'gold')
  piece['kibble_index']=i
  pieces.append(piece)
 return pieces

def eating_food():
 bowl_kibble(-.85,.193)
 return [sphere(f'Spilled kibble {i+1}',(0,-.85,.19),(.04,.033,.028),
                'brown' if i%2 else 'gold') for i in range(8)]

def pose_bowl(parts,center_y,t,refill=0):
 bite,chew,eaten=meal_motion(t)
 # Rock around the bottom edge. Kibble jostles, then sinks in mouthfuls.
 angle=.065*bite-.027*chew
 c,s=math.cos(angle),math.sin(angle)
 for obj in parts:
  if 'meal_rest' not in obj:obj['meal_rest']=list(obj.location)
  x,y,z=obj['meal_rest']
  if obj.name.startswith('Food'):
   portion=1-.30*eaten*(1-refill)
   obj.scale=(portion,portion,1)
   z-=.023*eaten*(1-refill)
  if 'kibble_index' in obj:
   i=obj['kibble_index']
   portion=1-smoothstep(3*eaten-i%3)*(1-refill)
   obj.scale=(.037*portion,.032*portion,.026*portion)
   x+=.025*chew*math.cos(i*2.4)
   z+=.038*chew*(.65+.35*math.sin(i))
  y-=center_y
  obj.location=(x+.023*bite,center_y+y*c-z*s-.028*bite,y*s+z*c+.36*abs(s))
  obj.rotation_euler.x=angle

def pose_eating_food(pieces,t,center_y=-.85):
 for i,piece in enumerate(pieces):
  group=i//3
  born=BITE_CONTACTS[group]+.006*(i%3)
  flight=max(0,min(1,(t-born)/.145))
  angle=(-2.7,-.4,-1.6,-2.3,-.8,-2.9,-1.2,-.15)[i]
  reach=.28+.037*(i%3)
  bounce=max(0,min(1,(t-born-.145)/.090))
  radius=.18+reach*flight+.05*bounce
  z=.193*(1-flight)+.035*flight+(.28+.025*(i%3))*4*flight*(1-flight)
  z+=.052*math.sin(math.pi*bounce)
  piece.location=(radius*math.cos(angle),center_y+radius*math.sin(angle),z)
  appear=smoothstep((t-born)/.014)
  piece.scale=(.04*appear,.033*appear,.028*appear)
  piece.rotation_euler=(2.4*flight+.7*bounce,3.1*flight,angle)

def care_props(state):
 # Keep the moving prop separate from the cat and the spilled floor pieces.
 before=set(bpy.context.scene.objects)
 food=[]
 if state=='eating':
  bowl();food=eating_food()
 else:cat_play_box()
 moving=[obj for obj in bpy.context.scene.objects if obj not in before and obj not in food]
 slide=bpy.data.objects.new('Care prop slide',None);bpy.context.collection.objects.link(slide)
 for obj in moving:obj.parent=slide
 return slide,food

def pose_care_props(slide,food,state,t):
 enter=smoothstep(t/.125) if state=='eating' else smoothstep(t/.25) if state=='box1' else 1
 leave=smoothstep((t-.875)/.125) if state=='eating' else smoothstep((t-.75)/.25) if state=='box3' else 0
 # Camera-right lies in the floor plane, so this is a horizontal screen slide.
 right=bpy.context.scene.camera.rotation_euler.to_matrix()@Vector((1,0,0))
 slide.location=right*(-2.4*(1-enter+leave))
 if food:
  contact=care_action_time(state,t)
  pose_bowl(slide.children,-.85,contact)
  pose_eating_food(food,contact)
  for piece in food:piece.scale*=1-leave

PLAY_CLIPS=('ballToss','yarnRoll','featherChase')

def play_props(state):
 root=empty('Play toy motion')
 if state=='ballToss':
  sphere('Coral play ball',(0,0,0),(.14,.14,.14),'coral',root)
  torus('Ball cream stripe',(0,0,0),.138,.009,'cream',root,rotation=(math.pi/2,0,0))
 elif state=='yarnRoll':
  sphere('Mint yarn ball',(0,0,0),(.18,.16,.17),'teal',root)
  for i in range(7):
   ring=torus('Wound yarn',(0,0,0),.165,.012,'sage',root,rotation=(math.pi/2+i*.23,i*.32,0))
   ring.scale=(1,1,.88)
  curve('Loose yarn',[(0,0,0),(-.22,-.04,-.13),(-.34,-.09,-.14),(-.47,-.04,-.14)],.014,'teal',root)
 else:
  # A short ribbon and three soft feathers; the toy stays inside the camera.
  curve('Feather ribbon',[(0,0,0),(-.10,.02,.17),(-.28,.04,.28)],.018,'gold',root)
  for i,color in enumerate(('coral','teal','gold')):
   feather=sphere('Chase feather',((i-1)*.075,0,-.09),(.065,.027,.18),color,root)
   feather.rotation_euler.y=(i-1)*.32
 return root

def play_toy_location(state,t):
 # Enter/leave across the left edge. The visible play stays close to the paws.
 enter=smoothstep(t/.15);leave=smoothstep((t-.85)/.15)
 right=bpy.context.scene.camera.rotation_euler.to_matrix()@Vector((1,0,0))
 if state=='ballToss':
  _,ball=ball_toss(t)
  location=Vector(ball)
 elif state=='yarnRoll':
  cuddle=smooth_window(t,.25,.77,.12)
  location=Vector((-.36*(1-cuddle)+.055*math.sin(t*math.tau*5)*cuddle,-.73,.18))
 else:
  location=Vector(feather_location(t))
 return location+right*(-(3.7 if state=='ballToss' else 2.6)*(1-enter+leave))

def pose_play_props(toy,state,t):
 toy.location=play_toy_location(state,t)
 toy.rotation_euler=((0,t*math.tau*3,0) if state=='ballToss' else
                     (0,0,.18*math.sin(t*math.tau*5)) if state=='yarnRoll' else
                     (0,-1.9*(feather_location(t)[0]-feather_location(max(0,t-.035))[0]),
                      .15*math.sin(t*math.tau*3)))

def sample():
 branding()



def color_for(id):
 id=ROTATION_BASE.get(id,id)
 lower=id.lower()
 for key in ['purple','lilac','orange','pink','green','blue','red','white','dark','brown','tan','yellow']:
  if key in lower:return {'tan':'wood','yellow':'gold'}.get(key,key)
 return 'sage' if sum(map(ord,id))%3==0 else 'blue' if sum(map(ord,id))%3==1 else 'rose'

def legs(w=1.7,d=.9,h=.9,color='wood'):
 for x in [-w/2,w/2]:
  for y in [-d/2,d/2]:box('Leg',(x,y,h/2),(.11,.11,h),color,.04)

def table(id,desk=False):
 if id in TABLES:return living_room.table(globals(),id)
 if id in ('japaneseTable','officeKitchenTable','officeProjectorStand'):
  low=id=='japaneseTable'
  z=.54 if low else 1.0
  box('Rounded tabletop',(0,0,z),(1.70,1.15,.13),'wood',.056)
  box('Recessed apron',(0,0,z-.109),(1.46,.92,.11),'wood',.032)
  for x in (-.624,.624):
   for y in (-.36,.36):
    living_room.turned(globals(),'Tapered leg',(x*1.11,y*1.1,0),(x,y,z-.1),.061,.093,'A16B48' if low else 'BD8757')
  if id=='officeProjectorStand':
   box('Equipment shelf',(0,0,.24),(1.36,.84,.065),'C69468',.027)
  return
 color={'deskOffice':'65827E','officeDrawingTable':'C48B62'}.get(id,'C9905C')
 w=2.1 if desk else 1.7
 box('Rounded tabletop',(0,0,1.0),(w,1.15,.13),'wood',.08)
 if id=='officeDrawingTable':
  for x in (-.77,.77):
   for y in (-.43,.43):
    living_room.turned(globals(),'Trestle leg',(x,y,0),(x,.23*y,.957),.05,.068,color)
   box('Trestle brace',(x,0,.33),(.086,.68,.079),color,.021)
  box('Brass pencil rail',(0,-.52,1.069),(1.39,.036,.027),'D3A054',.013)
  return
 legs(w*.82,.83,.93,color)
 if desk:
  box('Drawer unit',(.68,.03,.60),(.57,.84,.65),color,.06)
  for z in (.43,.68):
   box('Drawer face',(.68,-.411,z),(.48,.035,.20),'cream',.025)
   box('Drawer handle',(.68,-.445,z),(.156,.055,.035),'D59C59',.015)
  if id=='deskOffice':
   box('Modesty panel',(0,.413,.691),(1.76,.051,.435),color,.02)


def sofa(id):
 color='sage';w=2.4
 for x in (-.95,.95):
  for y in (-.34,.34):living_room.turned(globals(),'Oak bun foot',(x,y,0),(x,y,.26),.052,.084,'AB7148')
 box('Sofa base',(0,0,.32),(w,1.03,.36),color,.16)
 box('Upholstered back',(0,.44,.84),(w,.18,.79),color,.16)
 for x in [-1.075,1.075]:box('Rounded arm',(x,-.01,.65),(.35,1.06,.69),color,.13)
 for x in (-.46,.46):
  box('Seat cushion',(x,-.09,.56),(.91,.84,.28),color,.12)
  back=box('Back cushion',(x,.319,1.0),(.93,.30,.60),color,.12)
  back.rotation_euler.x=-.09
 # Tuck the pillow beside the arm to keep the launch path to a nearby seat open.
 living_room.scatter(globals(),(.745,.08,.898),.382,'F2AD68',.145,-.07)

def chair(id):
 gaming='gaming' in id.lower();office='office' in id.lower();color=color_for(id)
 if gaming:color='577486'
 if office:color='99AE97' if id=='chairOfficeMain' else 'D49D7C'
 if id.startswith('chairClassic'):
  color='A5C0AD'
  box('Oak seat rail',(0,0,.554),(.732,.67,.085),'D4A06A',.04)
  # The rear frame runs behind the tapered cushion, clear of the upholstery.
  for x in (-.285,.285):
   box('Oak upright',(x,.365,.997),(.071,.077,.854),'AD734B',.022)
  box('Oak back rail',(0,.369,1.386),(.643,.086,.129),'AD734B',.026)
 box('Seat',(0,0,.67),(.83,.76,.25),color,.12)
 box('Backrest',(0,.29,1.16),(.84,.17,.87),color,.13)
 if office or gaming:
  cylinder('Chair stem',(0,0,.36),.065,.56,'silver')
  for angle in range(5):
   a=angle*math.tau/5;curve('Caster spoke',[(0,0,.12),(.40*math.cos(a),.40*math.sin(a),.07)],.045,'dark');sphere('Wheel',(.4*math.cos(a),.4*math.sin(a),.07),(.075,.06,.075),'dark')
  for x in (-.46,.46):
   box('Arm support',(x*.929,.092,.777),(.064,.112,.324),'594A41',.027)
   box('Arm rest',(x,0,.94),(.12,.57,.09),'D2A16E' if office else '35485A',.04)
 else:
  for x in (-.28,.28):
   for y in (-.23,.23):
    cylinder('Oak leg',(x,y,.30),.052,.61,'wood',rotation=(y*.55,-x*.48,0))
 if gaming:
  box('Head rest',(0,.22,1.65),(.47,.23,.22),'F4CF9F',.08)
  # Keep the entire cushion clear for the cat's landing.
  for x in (-.279,.279):
   box('Accent stripe',(x,.197,1.263),(.035,.025,.486),'F1B368',.012)
 elif id=='chairOfficeMain':
  for x in (-.164,.164):
   for z in (1.121,1.348):sphere('Tuft',(x,.181,z),(.022,.017,.022),'688374')

def shelf(id):
 if id in living_room.WALL_SHELVES:return living_room.wall_shelf(globals(),id)
 low=id.lower();wall=any(s in low for s in ['longshelf','smallshelf','shelving','japaneseshelf'])
 if wall:
  box('Wall shelf',(0,0,.25),(2.0,.42,.14),'wood',.045)
  for x in [-.65,.65]:box('Shelf bracket',(x,.16,.15),(.08,.12,.34),'cream',.02)
 else:
  color='wood' if id=='shelfWood' else color_for(id);h=2.1
  if id in SHELVES:
   living_room.shelf_frame(globals(),id,color)
   for i,height in enumerate((.38,.46,.43,.32,.45,.37,.40)):
    x=-.515+i*.155
    box('Clothbound volume',(x,-.045,.775+height/2),(.142,.38,height),
        ('B36950','D69953','F5DDAE','8AA9A4','527778','D79675','B48661')[i],.014)
    box('Gilt title',(x,-.236,.775+height*.74),(.10,.008,.035),'cream',.004)
   box('Linen storage box',(-.31,-.02,1.52),(.49,.46,.29),'D1B592',.026)
   box('Linen lid',(-.31,-.02,1.67),(.51,.48,.06),'paper',.015)
   box('Pull tab',(-.31,-.254,1.55),(.12,.023,.048),'976348',.012)
  else:
   width=2.19 if id=='officeLongRack' else 1.48
   for x in (-(width-.12)/2,(width-.12)/2):
    box('Shelf side',(x,0,h/2),(.12,.65,h),'668C86',.047)
   box('Shelf back',(0,.31,h/2),(width-.055,.06,h),'A9C0AA',.029)
   for z in (.12,.72,1.32,2.03):box('Shelf',(0,0,z),(width-.02,.70,.11),'wood',.045)
   for index,shade in enumerate(('B66C58','688994','DBA257','8F9D72')):
    x=-width/2+.24+index*.17
    box('Cloth binder',(x,-.035,1.01),(.154,.42,.465),shade,.021)
    box('Spine label',(x,-.249,1.09),(.092,.012,.12),'FFF4D8',.005)
    sphere('Brass eyelet',(x,-.25,.871),(.022,.009,.022),'gold')
  vase((.28,0,1.48),'cream',.45)

def closet(id):
 low=id.lower();color='wood' if 'wood' in low or 'japanese' in low else 'silver'
 if 'drawer' in low:
  box('Drawer',(0,-.3 if 'open' in low else 0,.21),(1.20,.71,.38),'wood',.04);box('Drawer front',(0,-.68 if 'open' in low else -.38,.21),(1.30,.09,.43),'cream',.04);box('Pull',(0,-.75 if 'open' in low else -.45,.21),(.21,.07,.045),'gold',.02);return
 if 'door1' in low or 'door2' in low:
  hinge=empty('Cabinet hinge',(-.38,0,0));box('Cabinet panel',(.38,0,.94),(.75,.09,1.86),'cream',.035,hinge);box('Pull',(.66,-.08,.94),(.05,.065,.24),'gold',.02,hinge);hinge.rotation_euler.z=.65 if 'open' in low else 0;return
 h=1.25 if 'clothescase' in low else 2.0
 box('Cabinet',(0,0,h/2),(1.5,.75,h),color,.06)
 if 'base' in low:
  box('Open interior',(0,-.391,h/2),(1.25,.025,h-.25),'brown',.03)
  for z in [.25,.9,1.55]:box('Inner shelf',(0,-.08,z),(1.3,.65,.06),'wood',.018)
 else:
  for x in [-.38,.38]:
   box('Cabinet door',(x,-.395,h/2),(.70,.05,h-.17),'cream' if color=='wood' else color,.03)
   box('Door handle',(x+(.21 if x<0 else -.21),-.45,h/2),(.045,.08,.23),'gold' if color=='wood' else 'dark',.015)

def plant_leaf(index,loc,angle,sword=False):
 # A folded, tapered blade with a darker underside and a fine central vein.
 parent=empty(f'Leaf attachment {index}',loc);parent.rotation_euler.z=angle
 length=.49;width=.145;rows=12;cols=4;vertices=[];faces=[]
 def surface(u,v):
  if sword:
   # Cupped, pointed leaves rise from the same wind and paw pivots.
   arc=.138+.128*(index%3)
   span=math.sin(math.pi*u)**.67
   return (.04+arc*u**1.65+.043*abs(v)*span,.129*v*span, (.735+.122*(index%6))*u)
  return (length*u,width*math.sin(math.pi*u)**.72*v,.027*math.sin(math.pi*u)-.055*u*u+.018*abs(v)*math.sin(math.pi*u))
 for side in [1,-1]:
  for row in range(rows+1):
   for col in range(cols+1):
    u=row/rows;v=col/cols*2-1;x,y,z=surface(u,v);vertices.append((x,y,z+side*.004))
 layer=(rows+1)*(cols+1)
 for row in range(rows):
  for col in range(cols):
   a=row*(cols+1)+col;b=a+1;c=b+cols+1;d=a+cols+1
   faces.append((a,b,c,d));faces.append((d+layer,c+layer,b+layer,a+layer))
 border=[*range(cols+1),*[r*(cols+1)+cols for r in range(1,rows+1)],*[rows*(cols+1)+c for c in range(cols-1,-1,-1)],*[r*(cols+1) for r in range(rows-1,0,-1)]]
 for a,b in zip(border,border[1:]+border[:1]):faces.append((a,a+layer,b+layer,b))
 mesh=bpy.data.meshes.new(f'Leaf blade {index}');mesh.from_pydata(vertices,[],faces);mesh.update()
 leaf=bpy.data.objects.new(f'Leaf blade {index}',mesh);bpy.context.collection.objects.link(leaf);leaf.parent=parent
 if sword:
  mesh.materials.append(material('Olive blade',('697C26','92A038','556B23')[index%3],roughness=.48))
  mesh.materials.append(material('Olive underside','6D8329',roughness=.65))
 else:
  mesh.materials.append(material('Deep leaf green',['315D3B','396847','2D5737'][index%3],roughness=.48))
  mesh.materials.append(material('Leaf underside','426C47',roughness=.65))
 for polygon in mesh.polygons:polygon.use_smooth=True;polygon.material_index=1 if polygon.index<rows*cols*2 and polygon.index%2 else 0
 vein=material('Leaf veins','A8BA51' if sword else '51784C',roughness=.65)
 curve(f'Leaf midrib {index}',[tuple(v+.006 if k==2 else v for k,v in enumerate(surface(u,0))) for u in [0,.25,.5,.75,.95]],.0028,vein,parent)
 for row in [1,2,3]:
  u=row*.2
  for side in [-1,1]:curve(f'Leaf vein {index}-{row}-{side}',[surface(u,0),surface(u+.12,side*.70)],.0013,vein,parent)
 empty(f'Leaf contact {index}',surface(.48,0),parent)
 return parent

def plant(id):
 low=id.lower();color=color_for(id);cactus='cactus' in low;bonsai='bonsai' in low;sunflower='sunflower' in low
 pot=material('Terracotta planter','B86C4B',roughness=.78) if id in ('plantSmall','plantA','plantB','plantE','plantPotted') else color
 if id in living_room.TALL_PLANTS:
  living_room.planter(globals(),id)
 else:
  planter=cylinder('Ceramic planter',(0,0,.24),.33,.44,pot)
  # Open the pot's top so the soil is visible below its rounded rim.
  mesh=bmesh.new();mesh.from_mesh(planter.data)
  bmesh.ops.delete(mesh,geom=[face for face in mesh.faces if face.normal.z>.5],context='FACES_ONLY')
  mesh.to_mesh(planter.data);mesh.free()
  wall=planter.modifiers.new('Planter wall','SOLIDIFY');wall.thickness=.025
  torus('Pot rim',(0,0,.43),.31,.03,pot)
 cylinder('Soil',(0,0,.445),.285,.02,material('Dark potting soil','45362A',roughness=1))
 for n in range(18):
  angle=n*2.4;r=.25*math.sqrt((n+.5)/18)
  sphere('Soil grain',(r*math.cos(angle),r*math.sin(angle),.457),(.012,.009,.006),material('Soil grains','685342',roughness=1))
 if id in living_room.TALL_PLANTS:
  for i in range(9):
   angle=i*2.4
   radius=.09+.04*((i+1)%3)
   plant_leaf(i+1,(radius*math.cos(angle),radius*math.sin(angle),.434),angle,True)
 elif cactus:
  cylinder('Cactus',(0,0,.87),.15,.85,'green');sphere('Cactus top',(0,0,1.29),(.15,.15,.16),'green')
  for side in [-1,1]:curve('Cactus arm',[(0,0,.83),(side*.32,0,.86),(side*.32,0,1.12)],.085,'green')
 elif bonsai:
  curve('Bonsai trunk',[(0,0,.44),(.13,.03,.88),(-.04,.04,1.10)],.06,'wood')
  for loc,sc in [((-.20,0,1.12),(.37,.24,.19)),((.26,.02,.96),(.29,.20,.15)),((.04,.02,1.33),(.26,.20,.15))]:sphere('Bonsai canopy',loc,sc,'green')
 elif sunflower:
  cylinder('Stem',(0,0,.88),.028,.86,'green')
  for n in range(10):
   a=n*math.tau/10;sphere('Petal',(.18*math.cos(a),-.03,1.34+.18*math.sin(a)),(.09,.04,.13),'gold')
  sphere('Flower centre',(0,-.09,1.34),(.14,.07,.14),'brown')
 else:
  for n in range(5+(sum(map(ord,id))%5)):
   angle=n*2.4;z=.72+n*(.15 if 'tall' in low else .10);x=.20*math.cos(angle);y=.20*math.sin(angle)
   x*=.65;y*=.65
   curve('Stem',[(0,0,.44),(x*.5,y*.5,z-.12),(x,y,z)],.018,material('Plant stems','456B42'))
   plant_leaf(n+1,(x,y,z),angle)

def vase(loc=(0,0,.35),color='cream',scale=1):
 x,y,z=loc;sphere('Vase belly',(x,y,z+.22*scale),(.25*scale,.25*scale,.31*scale),color);cylinder('Vase neck',(x,y,z+.50*scale),.10*scale,.23*scale,color);torus('Vase lip',(x,y,z+.61*scale),.10*scale,.02*scale,color)

def bed(id):
 color=color_for(id)
 if 'house' in id:
  build_bedroom_addition(id,globals())
 else:
  cushion=sphere('Pet bed cushion',(0,0,.15),(.77,.63,.17),'cream')
  rim=torus('Soft bed rim',(0,0,.26),.64,.17,color);rim.scale=(1.20,1,1)
  sphere('Little pillow',(.34,.14,.30),(.26,.21,.10),'white')

def monitor(id,t=0):
 low=id.lower();laptop='macbook' in low;keyboard='keyboard' in low;tablet='wacom' in low;tower='tower' in low
 if keyboard:
  box('Keyboard',(0,0,.08),(1.5,.52,.12),'cream',.06)
  for y in range(3):
   for x in range(9):box('Key',(-.59+x*.15,-.16+y*.14,.152),(.105,.095,.025),'silver',.012)
 elif tablet:box('Drawing tablet',(0,0,.08),(1.5,1.0,.12),'dark',.06);box('Drawing surface',(.12,0,.148),(1.1,.76,.015),'grey',.01);curve('Stylus',[(.6,.35,.18),(.8,.50,.18)],.022,'dark')
 elif tower:
  box('PC tower',(0,0,.76),(.61,.74,1.5),'silver',.06);box('Front panel',(0,-.389,.76),(.47,.025,1.28),'dark',.03)
  for z in [.39,.75,1.11]:torus('Cooling fan',(0,-.418,z),.12,.017,'teal',rotation=(math.pi/2,0,0))
 else:
  w=1.5;h=.88
  if laptop:
   box('Laptop base',(0,-.13,.08),(1.55,1.0,.09),'silver',.035);box('Trackpad',(0,-.40,.129),(.43,.24,.006),'grey',.025)
   if 'closed' in low:box('Laptop lid',(0,-.13,.15),(1.55,1.0,.09),'silver',.045);return
   y=.34;z=.58
  else:
   cylinder('Monitor stand',(0,0,.35),.06,.58,'silver');box('Stand foot',(0,-.05,.08),(.65,.43,.10),'silver',.05);y=0;z=1.10
  if 'vertical' in low:w,h=.88,1.5
  box('Monitor',(0,y,z),(w,.11,h),'cream' if 'imac' in low else 'dark',.06)
  box('Screen',(0,y-.061,z),(w-.13,.016,h-.12),'blue',.02)
  for j in range(3):box('Screen content',(-w*.24+j*w*.22,y-.073,z-.05+.04*math.sin(t*math.tau+j)),(w*.16,.008,.11+j*.055),['cream','teal','rose'][j],.02)

def window(id):
 low=id.lower();w=1.45;h=1.7
 if id=='windowPlain':
  # A flush wall window has a real opening and shallow trim. Its frame must
  # not reserve a solid slab in front of countertop taps.
  for x in [-w/2+.045,w/2-.045]:box('Window frame',(x,0,h/2),(.09,.02,h),'cream',.008)
  for z in [.045,h-.045]:box('Window frame',(0,0,z),(w-.18,.02,.09),'cream',.008)
  box('Window glass',(0,-.013,h/2),(w-.18,.006,h-.18),'blue',.002)
  box('Window muntin',(0,-.018,h/2),(.055,.01,h-.15),'cream',.003)
  box('Window crossbar',(0,-.018,h*.55),(w-.12,.01,.055),'cream',.003)
  return
 box('Window frame',(0,0,h/2),(w,.15,h),'wood' if 'japanese' in low else 'cream',.04)
 box('Window glass',(0,-.09,h/2),(w-.18,.025,h-.18),'blue',.025)
 for x in ([-.35,.35] if '11' in low else [0]):box('Window muntin',(x,-.125,h/2),(.055,.055,h-.15),'cream',.01)
 box('Window crossbar',(0,-.13,h*.55),(w-.12,.055,.055),'cream',.01)
 if id!='windowPlain':box('Sill',(0,-.12,.03),(w+.16,.35,.10),'cream',.045)
 if 'blinds' in low:
  for z in range(9):box('Blind slat',(0,-.18,.35+z*.15),(w-.08,.08,.10),'paper',.025)
 elif any(v in low for v in ['7','8','11']):
  style=ord(id[-1])-ord('A') if id[-1] in 'ABC' else 0
  curtain_color=['sage','pink','lilac'][style]
  for side in [-1,1]:
   for j in range(2+style):cylinder('Curtain fold',(side*(.69-j*.055),-.18,.90),.06,1.73,curtain_color)
  if '8' in low:box('Curtain pelmet',(0,-.18,1.65),(w+.10,.17,.20),curtain_color,.055)
 elif 'japanese' in low:
  for z in [.35,.68,1.01,1.34]:box('Shoji lattice',(0,-.13,z),(w-.12,.055,.035),'wood',.009)
  box('Sliding panel',( .34 if id.endswith('R') else -.34,-.15,h/2),(.57,.045,h-.14),'paper',.018)


def book(id):
 low=id.lower();pile='pile' in low;notebooks='notebook' in low;ring='binder' in low
 count=4 if pile else 3 if notebooks else 1
 for i in range(count):
  color=['rose','sage','blue','gold'][i] if count>1 else color_for(id)
  if id in ('livingBook','booksPile'):color=('BA7F99','86A6C0','F2BC7B','8DB49A')[i]
  if id in BOOKS:
   # Rotate the pages, spine and boards as a single bound volume.
   binding=empty('Binding',(0,0,.12+i*.17))
   binding.rotation_euler.z=.08*i
   for name,z in [('Book cover',.074),('Lower board',-.074)]:
    box(name,(0,0,z),(1,.68,.022),color,.008,binding)
   box('Pages',(0,0,0),(.93,.64,.13),'paper',.01,binding)
   box('Spine',(-.465,0,0),(.07,.68,.18),color,.025,binding)
   if id in ('livingBook','booksPile'):
    for x in (-.375,.375):box('Gilt foil rule',(x,0,.085),(.013,.635,.001),'F5DA87',0,binding)
    box('Stamped title',(0,.11,.085),(.42,.062,.001),'FFEBD1',0,binding)
    box('Subtitle',(0,.013,.085),(.27,.019,.001),'F8D593',0,binding)
    for y in (-.191,.191):box('Leather spine bands',(-.467,y,0),(.072,.043,.175),'E9C07A',.016,binding)
   box('Bookmark',(.19,-.311,0),(.062,.065,.012),'B85441',.004,binding)
   continue
  cover=box('Book cover',(0,0,.12+i*.17),(1.0,.68,.17),color,.025);cover.rotation_euler.z=.08*i
  box('Pages',(0,-.015,.12+i*.17),(.90,.66,.115),'paper',.009)
  box('Spine',(-.47,0,.12+i*.17),(.07,.69,.18),color,.02)
 if ring:
  for z in [.20,.50]:torus('Binder ring',(-.48,0,z),.06,.013,'gold',rotation=(math.pi/2,0,0))


def poster(id):
 low=id.lower();w=1.1;h=1.4
 if id in PRINTS:
  box('Frame',(0,0,h/2),(w,.10,h),'9B633D',.035)
  box('Paper',(0,-.074,h/2),(w-.12,.052,h-.12),'paper',.008)
  return
 box('Frame',(0,0,h/2),(w,.10,h),'wood',.035);box('Paper',(0,-.058,h/2),(w-.12,.025,h-.12),'paper',.015)
 if 'medical' in low or 'fire' in low:
  color='red' if 'fire' in low else 'teal';box('Symbol vertical',(0,-.08,h/2),(.16,.012,.60),color,.025);box('Symbol horizontal',(0,-.09,h/2),(.55,.012,.16),color,.025)
 elif 'map' in low or 'blueprint' in low:
  for j in range(4):curve('Map route',[(-.40,-.08,.30+j*.23),(-.15,-.08,.42+j*.2),(.1,-.08,.27+j*.2),(.38,-.08,.36+j*.2)],.013,'teal')
 elif 'portraitcat' in low:
  box('Portrait mount',(0,-.074,.70),(.88,.012,1.14),'88B7B0',.006)
  sphere('Cat portrait head',(0,-.085,.76),(.31,.035,.28),'orange')
  for x in [-.2,.2]:
   sphere('Portrait ear',(x,-.08,1.01),(.10,.032,.16),'orange')
   sphere('Ear lining',(x,-.11,1.01),(.063,.015,.11),'pink')
   sphere('Portrait eye',(x*.6,-.126,.78),(.045,.02,.055),'ink')
   sphere('Catchlight',(x*.6-.012,-.145,.797),(.014,.006,.014),'white')
   sphere('Rosy cheek',(x,-.116,.69),(.062,.012,.039),'pink')
   sphere('Portrait paw',(x,-.1,.36),(.114,.032,.087),'cream')
  sphere('Portrait muzzle',(0,-.127,.63),(.18,.025,.09),'cream')
  sphere('Portrait nose',(0,-.144,.69),(.042,.008,.024),'A45249')
 elif 'diploma' in low:
  for i in range(5):box('Certificate line',(0,-.085,.47+i*.14),(.70-i*.06,.01,.016),'wood',.003)
  cylinder('Gold seal',(.25,-.09,.29),.11,.014,'gold',rotation=(math.pi/2,0,0))
 else:
  variant=sum(ord(c) for c in id)
  for n in range(variant%4+1):sphere('Abstract motif',(-.30+n*.18,-.084,.35+(n%3)*.24),(.10,.013,.09),['teal','rose','lilac','gold'][n%4])
  sphere('Illustrated sun',(.20,-.081,.99),(.15,.012,.15),'gold');box('Landscape',(0,-.08,.38),(.84,.012,.28),'sage',.07);sphere('Landscape hill',(-.18,-.085,.55),(.27,.015,.18),color_for(id))


def carpet(id):
 if id=='carpetSmall':return living_room.cloud_rug(globals())
 roundrug='round' in id.lower();color=color_for(id)
 if roundrug:
  o=cylinder('Round rug',(0,0,.045),.85,.055,color);torus('Rug binding',(0,0,.075),.81,.019,'cream')
 else:
  box('Rug',(0,0,.04),(1.8,1.2,.055),color,.035)
  edge=.081 if id in ('carpetClassic','carpetRed') else .0755
  for y in [-.57,.57]:box('Rug binding',(0,y,edge-.009),(1.75,.026,.018),'cream',.006)

def toy(id,t=0):
 low=id.lower();color=color_for(id)
 if 'scratch' in low or 'cattree' in low:
  box('Cat tree base',(0,0,.08),(1.2,.90,.15),color,.07)
  cylinder('Sisal post',(-.15,.06,.75),.12,1.30,'paper')
  for z in range(18):torus('Rope ring',(-.15,.06,.16+z*.063),.121,.010,'wood')
  box('Upper perch',(-.15,.06,1.43),(1.0,.8,.16),color,.09)
  sphere('Cushion',(-.15,.06,1.55),(.44,.34,.10),'cream')
  pivot=empty('Hanging toy pivot');pivot.location=(.30,-.12,1.43)
  curve('Hanging toy string',[(0,0,0),(0,0,-.72)],.009,'cream',parent=pivot)
  sphere('Dangling toy',(0,0,-.80),(.10,.10,.10),'pink',parent=pivot)
 elif 'mouse' in low:
  sphere('Toy mouse',(0,0,.23),(.36,.22,.22),'grey')
  for x in [-.21,.21]:sphere('Mouse ear',(x,-.08,.40),(.11,.045,.11),'pink')
  sphere('Mouse nose',(0,-.25,.21),(.044,.035,.035),'pink');curve('Mouse tail',[(0,.18,.17),(.22,.49,.10),(.48,.55,.10)],.02,'pink')
 else:
  ball=sphere('Ball',(0,0,.36),(.36,.36,.36),color);ball.rotation_euler.x=t*math.tau
  for a in [0,math.pi/2]:torus('Ball seam',(0,0,.36),.36,.010,'cream',rotation=(a,math.pi/2,0))


def tv(id,t=0):
 box('TV body',(0,0,.79),(1.9,.15,1.2),'dark',.07);box('TV screen',(0,-.082,.79),(1.73,.018,1.02),'blue' if 'ani' in id.lower() else 'grey',.04)
 for x in [-.66,.66]:curve('TV foot',[(x,0,.26),(x-.1,-.16,.04),(x+.08,-.16,.04)],.04,'dark')
 if 'ani' in id.lower():
  sphere('TV sun',(.35*math.sin(t*math.tau),-.097,.94),(.19,.010,.19),'gold');box('TV landscape',(0,-.105,.5),(1.6,.01,.30),'sage',.08)


def robot(id,t=0):
 cylinder('Robot vacuum',(0,0,.16),.64,.27,'cream');cylinder('Lidar cap',(0,.07,.34),.16,.12,'silver');box('Button',(0,-.2,.31),(.15,.12,.03),'teal',.02)
 for angle in [0,2.1,4.2]:
  a=angle+t*math.tau;curve('Brush',[(.42*math.cos(a),.42*math.sin(a),.04),(.71*math.cos(a),.71*math.sin(a),.04)],.018,'dark')


def lava_lamp(t=0):
 # A transparent tapered bottle lets wax remain a volume inside the glass.
 metal=material('Lava lamp brushed metal','9EAAB8',.28,.55)
 glass=material('Lava lamp glass','8FC6D6',.18)
 shader=glass.node_tree.nodes.get('Principled BSDF')
 glass.diffuse_color=(*glass.diffuse_color[:3],.22)
 shader.inputs['Alpha'].default_value=.22
 glass.surface_render_method='DITHERED';glass.use_backface_culling=True
 wax=material('Lava lamp amber wax','FF894B',.32)
 def taper(name,z,bottom,top,height,color,open_ends=False):
  bpy.ops.mesh.primitive_cone_add(vertices=48,radius1=bottom,radius2=top,depth=height,
    end_fill_type='NOTHING' if open_ends else 'NGON',location=(0,0,z))
  obj=bpy.context.object
  for face in obj.data.polygons:face.use_smooth=True
  return finish(obj,name,color)
 cylinder('Lamp foot',(0,0,.035),.245,.06,metal)
 taper('Lamp base',.17,.235,.175,.23,metal)
 torus('Bottle bottom rim',(0,0,.285),.19,.014,metal)
 taper('Glass',.765,.195,.12,.95,glass,True)
 sphere('Lava pool',(0,0,.325),(.145,.145,.033),wax)
 for i in range(3):
  obj=sphere('Lava blob',(0,0,.7),(.07,.07,.10),wax)
  obj['lava_index']=i
  pose_lava_blob(obj,t)
 taper('Cap',1.305,.13,.085,.16,metal)
 torus('Cap rim',(0,0,1.23),.122,.012,metal)

def pose_lava_blob(obj,t):
 index=obj['lava_index'];phase=t*math.tau+index*math.tau/3
 radius=[.073,.06,.052][index]
 stretch=1+.22*math.sin(phase+.8)
 obj.location=(.024*math.sin(phase+.4),.022*math.cos(t*math.tau+index*2),.72+.29*math.sin(phase))
 # Keep volume stable as warm wax stretches, rises and settles.
 obj.scale=(radius/math.sqrt(stretch),radius/math.sqrt(stretch),radius*1.45*stretch)

def small_object(id,t=0):
 low=id.lower();color=color_for(id)
 if 'bowl' in low:bowl(color,(0,0,.07))
 elif 'yarn' in low:
  sphere('Yarn ball',(0,0,.30),(.32,.32,.32),color)
  for a in range(4):torus('Yarn strand',(0,0,.30),.321,.012,'cream',rotation=(a*.7,a*.5,.1))
  curve('Loose yarn',[(.1,-.25,.04),(.4,-.4,.04),(.57,-.27,.04),(.7,-.32,.04)],.013,color)
 elif 'lamp' in low or 'candle' in low:
  if 'lava' in low:
   lava_lamp(t)
  elif id=='japaneseCandle':
   cylinder('Ceramic foot',(0,0,.043),.296,.086,'8A9B79')
   cylinder('Stoneware',(0,0,.213),.256,.326,'C1885D')
   cylinder('Wax',(0,0,.398),.231,.059,'FFE1B7')
   cylinder('Wick',(0,0,.466),.016,.082,'593824')
   sphere('Flame',(0,0,.602),(.072,.072,.149),'FFBE58')
  elif 'japanese' in low:
   for z in (.314,.61,.906):
    box('Bamboo binding',(0,0,z),(.561,.561,.022),'B27949',.009)
   box('Lantern base',(0,0,.10),(.65,.65,.16),'wood',.04);box('Paper lantern',(0,0,.62),(.52,.52,.93),'paper',.05)
   for x in [-.27,.27]:
    for y in [-.27,.27]:box('Lantern frame',(x,y,.62),(.05,.05,.96),'wood',.012)
   box('Lantern lid',(0,0,1.14),(.68,.68,.10),'wood',.035)
  else:cylinder('Candle',(0,0,.40),.20,.75,'cream');sphere('Flame',(0,0,.84),(.065,.065,.13),'gold')
 elif 'carton' in low or 'box' in low:
  shade,lid={'japaneseCartonBox':('C9A17D','AA7853'),'officeCartonBox':('CAA574','A8805D'),
             'officeWhiteBox':('F2E9D4','96B3A7')}.get(id,('EDDBBE','AC936B'))
  box('Storage box',(0,0,.45),(1.1,.85,.83),shade,.055)
  box('Box lid',(0,0,.89),(1.16,.9,.10),lid,.05)
  box('Brass label frame',(0,-.433,.50),(.456,.026,.228),'B4874D',.012)
  box('Box label',(0,-.449,.5),(.382,.015,.151),'F9E6C6',.007)
  box('Handle slot',(0,-.431,.726),(.32,.021,.065),'604637',.01)
 elif id=='japaneseBaseCup':
  cylinder('Saucer',(0,0,.053),.32,.055,'91A17A')
  torus('Saucer rim',(0,0,.08),.30,.022,'EDCF92')
  cylinder('Recess',(0,0,.087),.16,.016,'718C60')
 elif id=='japaneseTea':
  cylinder('Round tea tray',(0,0,.041),.545,.075,'B77749')
  torus('Tray edge',(0,0,.087),.527,.024,'DEAB76')
  sphere('Celadon pot',(-.092,.083,.234),(.218,.218,.193),'87A884')
  cylinder('Tea lid',(-.092,.083,.408),.153,.046,'C2D3A3')
  sphere('Tea knob',(-.092,.083,.464),(.047,.047,.045),'AB7646')
  torus('Bamboo handle',(-.092,.083,.397),.211,.022,'815636',rotation=(math.pi/2,0,0))
  curve('Tea spout',[(.053,.083,.20),(.176,.079,.256),(.239,.074,.396)],.053,'95B08F')
  for x in (-.143,.136):
   cylinder('Teacup',(x,-.266,.147),.098,.137,'F3D9AF')
   cylinder('Green tea',(x,-.266,.218),.081,.012,'7C843A')
 elif id=='japaneseCup':living_room.teacup(globals())
 elif 'cup' in low or 'tea' in low:
  cylinder('Cup',(0,0,.29),.23,.48,color);torus('Cup rim',(0,0,.53),.20,.04,color);cylinder('Tea',(0,0,.523),.18,.01,'brown');torus('Handle',(.27,0,.30),.13,.036,color,rotation=(math.pi/2,0,0))
 elif 'dish' in low:cylinder('Plate',(0,0,.05),.48,.06,'cream');torus('Plate rim',(0,0,.08),.44,.035,'cream')
 elif 'vase' in low:vase((0,0,0),color)
 elif id=='sofaPillow':living_room.rosette(globals(),(0,0,.213),.411,'E98897')
 elif 'pillow' in low:box('Pillow',(0,0,.22),(.9,.7,.4),'pink',.17)
 elif 'duck' in low:
  sphere('Duck body',(0,0,.3),(.4,.3,.28),'gold');sphere('Duck head',(0,-.18,.64),(.23,.23,.23),'gold');box('Beak',(0,-.42,.60),(.19,.23,.07),'orange',.035)
  for x in [-.11,.11]:sphere('Duck eye',(x,-.35,.68),(.025,.02,.028),'ink')
 elif 'towel' in low:box('Folded towel',(0,0,.14),(1.0,.6,.23),color,.07);box('Towel fold',(0,-.307,.14),(.92,.01,.03),'cream',.006)
 elif 'soap' in low:box('Soap',(0,0,.13),(.73,.40,.23),color,.10);box('Soap stamp',(0,0,.251),(.25,.14,.004),'cream',.035)
 elif 'rolledpaper' in low:
  for i in range(3):cylinder('Rolled drawing',((i-1)*.16,0,.30),.075,.58,'paper');torus('Drawing band',((i-1)*.16,0,.30),.077,.010,'wood')
 elif 'eraser' in low:box('Whiteboard eraser',(0,0,.12),(.67,.27,.21),'blue',.04);box('Felt pad',(0,0,.025),(.66,.26,.045),'dark',.015)
 elif ('paper' in low and 'toiletpaper' not in low) or 'blueprint' in low or 'stickynote' in low:
  box('Paper',(0,0,.025),(.85,.63,.035),color if 'sticky' in low else 'paper',.015)
  for y in [-.12,.0,.12]:box('Printed line',(-.03,y,.045),(.52,.011,.003),'blue',.003)
 elif id in ('officeCalculator','officeTelephone'):
  phone=id=='officeTelephone'
  box('Device',(0,0,.15),(.72 if phone else .63,.9,.28),'8BAEA4' if phone else 'EDD1A6',.06)
  box('Display',(0,.257,.30),(.42,.188,.025),'435D59',.01)
  for x in (-.18,0,.18):
   for y in (-.278,-.126,.026):
    box('Button',(x,y,.30),(.124,.107,.04),'E49B64' if x>0 and y<-.22 else 'FFF0D7',.018)
  if phone:
   for y in (-.311,.311):
    box('Receiver cradle',(-.339,y,.311),(.212,.17,.121),'667E74',.053)
    box('Receiver end',(-.339,y,.409),(.241,.204,.174),'3F625B',.077)
   box('Receiver grip',(-.339,0,.443),(.137,.661,.121),'3F625B',.054)
 elif 'headset' in low:
  torus('Headset band',(0,0,.6),.39,.045,'dark',rotation=(math.pi/2,0,0))
  for x in [-.4,.4]:sphere('Ear cup',(x,0,.46),(.13,.12,.20),'blue')
 elif id=='livingSpeaker':living_room.speaker(globals())
 elif 'speaker' in low:
  box('Speaker',(0,0,.69),(.59,.45,1.30),'wood',.04)
  for z,r in [(.43,.17),(.93,.10)]:cylinder('Speaker cone',(0,-.24,z),r,.04,'dark',rotation=(math.pi/2,0,0))
 elif 'foodbag' in low:
  box('Food bag',(0,0,.51),(.69,.39,.98),'teal',.07);sphere('Paw label',(0,-.21,.57),(.16,.015,.17),'cream')
 elif 'fireext' in low:
  cylinder('Extinguisher',(0,0,.58),.23,1.10,'red');curve('Hose',[(0,0,1.2),(.24,0,1.25),(.32,0,.71)],.035,'dark')
 elif 'ruler' in low:
  box('Ruler',(0,0,.02),(1.4,.18,.035),'wood',.01)
  for x in range(12):box('Ruler mark',(-.6+x*.1,.04,.04),(.009,.07,.004),'dark',0)
 elif 'pencil' in low:
  cylinder('Pencil cup',(0,0,.30),.22,.56,'cream')
  for x in [-.12,0,.12]:cylinder('Pencil',(x,0,.68),.021,.59,color);sphere('Eraser',(x,0,.985),(.024,.024,.035),'pink')
 elif 'trash' in low or 'bin' in low:
  if id=='officeTrashSquare':
   box('Bin',(0,0,.43),(.74,.74,.80),'779893',.097)
   box('Bin rim',(0,0,.82),(.762,.762,.058),'F3E2CB',.026)
   box('Opening',(0,0,.85),(.664,.664,.016),'465954',.007)
  else:
   cylinder('Bin',(0,0,.43),.37,.80,'C8AC87')
   cylinder('Opening',(0,0,.834),.338,.02,'73553B')
   torus('Bin rim',(0,0,.84),.35,.029,'FEEBD1')
  if 'full' in low: sphere('Crumpled paper',(0,0,.82),(.29,.24,.23),'paper')
 elif 'clock' in low:
  living_room.clock(globals())
  curve('Hour hand',[(0,-.08,.60),(.12,-.08,.83)],.018,'dark');curve('Minute hand',[(0,-.085,.60),(-.32,-.085,.65+t*.15)],.012,'dark')
 elif 'tissues' in low or 'toiletpaper' in low:
  if 'toilet' in low:cylinder('Paper roll',(0,0,.28),.25,.50,'cream');cylinder('Roll core',(0,0,.537),.065,.018,'wood')
  else:box('Tissue box',(0,0,.17),(.85,.50,.30),'blue',.04);box('Tissue',(0,0,.46),(.28,.05,.39),'white',.02)
 elif id=='livingAirCon':living_room.air_conditioner(globals())
 elif 'ac' in low or 'aircon' in low:
  box('Air conditioner',(0,0,.40),(1.65,.37,.72),'cream',.08)
  for z in [.25,.31,.37]:box('Vent',(0,-.20,z),(1.33,.015,.025),'silver',.01)
 else:
  # Compact stationery and personal accessories retain their own silhouette.
  box('Accessory',(0,0,.19),(.75,.51,.34),color,.08);box('Detail',(0,-.27,.19),(.39,.03,.13),'cream',.025)

def console(id):
 low=id.lower();handheld=any(v in low for v in ['gameboy','psp','switch'])
 if handheld:
  vertical=low.endswith('gameboy');w,h=(1.05,1.45) if vertical else (1.65,.75)
  color='cream' if vertical or 'advance' in low else 'dark'
  box('Handheld console',(0,0,.12),(w,h,.22),color,.10);box('Game screen',(0,.12,.239),(w*.55,h*.55,.02),'sage' if vertical else 'blue',.035)
  for x in [-w*.35,w*.35]:cylinder('Control button',(x,-h*.12,.245),.065,.035,'coral' if x>0 else 'grey')
  if 'switch' in low:
   box('Left controller',(-.70,0,.16),(.26,.75,.24),'blue',.07);box('Right controller',(.70,0,.16),(.26,.75,.24),'coral',.07)
  if 'advance' in low:
   for x in [-.75,.75]:sphere('Rounded grip',(x,0,.10),(.22,.40,.11),'lilac')
  return
 cube='gamecube' in low;vertical=any(v in low for v in ['ps2','ps5','xboxx','xbox360','wii'])
 cream=any(v in low for v in ['dreamcast','ps1','snes','nes4','wii','xbox360','ps5'])
 color='purple' if cube else 'cream' if cream else 'dark'
 scale=(1.04,1.04,.90) if cube else (.49,.72,1.43) if vertical else (1.4,.94,.31)
 w,d,h=scale;box('Console housing',(0,0,h/2),scale,color,.10)
 if any(v in low for v in ['dreamcast','ps1','gamecube','sega','xbox']):
  cylinder('Disc cover',(0,0,h+.015),min(w,d)*.34,.018,'grey' if cream else 'black')
 if 'atari' in low:
  box('Wood front',(0,-d/2-.018,h/2),(w,.06,h*.7),'wood',.025)
  for i in range(8):box('Case ridge',(-.55+i*.16,0,h+.02),(.055,d*.8,.027),'grey',.008)
 if 'nes' in low and 'snes' not in low:box('Cartridge flap',(.22,-.04,h+.02),(.52,.61,.035),'grey',.018)
 if 'ps4' in low:
  box('Upper console slab',(.06,0,h+.14),(w,d,.20),'black',.03);box('Blue power line',(0,-d/2-.015,h+.04),(w*.9,.015,.018),'blue',.005)
 if 'ps5' in low:
  for x in [-.27,.27]:panel=box('White curved side',(x,0,h/2),(.09,d+.12,h+.18),'white',.07);panel.rotation_euler.y=x*.22
 if 'n64' in low:
  for x in [-.45,0,.45]:cylinder('Controller port',(x,-d/2-.03,.13),.075,.025,'grey',rotation=(math.pi/2,0,0))
 if 'xbox' in low:
  for sign in [-1,1]:mark=box('Cross logo',(0,0,h+.04),(.48,.055,.018),'green',.015);mark.rotation_euler.z=sign*math.pi/4
 if 'snes' in low:
  for x in [-.3,.3]:cylinder('Top button',(x,-.12,h+.035),.095,.025,'purple')
 box('Disc slot',(0,-d/2-.009,h*.60),(w*.55,.015,.019),'grey',.004);sphere('Power indicator',(w*.30,-d/2-.02,h*.30),(.025,.014,.025),'teal')
 if cube:curve('Cube handle',[(-.3,.48,.6),(-.3,.65,.6),(.3,.65,.6),(.3,.48,.6)],.055,'grey')
 sphere('Controller',(.64,-.66,.13),(.39,.23,.11),'dark')
 for x in [.46,.80]:cylinder('Controller stick',(x,-.69,.25),.055,.06,'grey')

def bathroom(id,t=0):
 low=id.lower();color=color_for(id)
 if 'bathani' in low:
  build_bathroom_addition(id,globals())
 elif 'wctap' in low:
  tap((0,0,.10));curve('Flowing water',[(0,-.30,.40),(0,-.30,.10)],.025,'blue')
 elif 'wc' in low:
  cylinder('Toilet pedestal',(0,-.17,.24),.29,.46,'cream');sphere('Toilet bowl',(0,-.22,.55),(.45,.59,.20),'cream');seat=torus('Toilet seat',(0,-.24,.72),.36,.061,'white');seat.scale.y=1.32
  box('Toilet tank',(0,.38,.83),(.76,.37,.82),'cream',.13);box('Tank lid',(0,.38,1.26),(.80,.41,.07),'white',.04);box('Flush button',(.21,.36,1.31),(.10,.08,.025),'silver',.015)
  cylinder('Paper roll',(-.175,.39,1.391),.12,.19,'FFF9ED')
  cylinder('Roll core',(-.175,.39,1.486),.046,.003,'AF8461')
  hinge=empty('Toilet lid hinge',(0,.16,.785))
  sphere('Toilet lid',(0,-.40,.0),(.40,.44,.035),'white',hinge)
  add_bathroom_controls('toilet',globals(),(0,-.24,.783))
 elif 'showerfloor' in low or 'showertray' in low:
  box('Shower tray',(0,0,.09),(1.65,1.65,.16),'cream',.09);cylinder('Drain',(0,0,.183),.12,.012,'silver')
  for x in [-.5,0,.5]:box('Tile seam',(x,0,.179),(.01,1.55,.007),'silver',0)
 elif 'tap' in low:
  tap((0,0,.15))
  if 'shower' in low:curve('Shower riser',[(0,0,.2),(0,.1,1.6),(0,-.3,1.7)],.035,'silver');cylinder('Shower head',(0,-.3,1.68),.19,.065,'silver')
 elif 'hanger' in low:
  curve('Hanger',[(-.6,0,.10),(0,0,.53),(.6,0,.10),(-.6,0,.10)],.033,'wood');curve('Hook',[(0,0,.53),(0,0,.80),(.12,0,.87),(.19,0,.77)],.025,'silver')
 else:small_object(id,t)

def tap(loc):
 x,y,z=loc;cylinder('Tap base',(x,y,z),.09,.13,'silver');curve('Curved tap',[(x,y,z),(x,y,z+.4),(x,y-.23,z+.45),(x,y-.30,z+.30)],.044,'silver');box('Tap lever',(x+.11,y,z+.24),(.25,.065,.055),'silver',.025)

def machine(id,t=0):
 low=id.lower();color='cream' if 'white' in low or 'wood' not in low else 'wood'
 if 'waterdispenser' in low:
  box('Water cooler',(0,0,.82),(.78,.72,1.6),'cream',.07);cylinder('Water bottle',(0,0,1.9),.26,.7,'blue');box('Dispenser recess',(0,-.37,1.05),(.50,.04,.40),'grey',.025)
  for z in (1.63,1.96,2.14):torus('Bottle ridge',(0,0,z),.255,.017,'9DC6D1')
  for x,c in [(-.14,'759CAC'),(.14,'C26E5D')]:
   box('Tap button',(x,-.4,1.15),(.10,.08,.10),c,.025)
   cylinder('Spout',(x,-.419,1.068),.031,.076,'52625F')
  box('Cup tray',(0,-.407,.853),(.539,.193,.054),'8AABA6',.021)
 elif 'projectorscreen' in low:
  cylinder('Stand',(0,0,.75),.035,1.4,'silver');box('Projection screen',(0,0,1.5),(2.0,.08,1.15),'cream',.025);box('Screen housing',(0,0,2.13),(2.12,.15,.12),'silver',.03)
  for a in [0,2.1,4.2]:curve('Tripod leg',[(0,0,.15),(.4*math.cos(a),.4*math.sin(a),.025)],.025,'silver')
 elif 'projector' in low:
  box('Projector',(0,0,.19),(1.0,.65,.34),'cream',.08);cylinder('Projector lens',(.26,-.35,.20),.115,.08,'blue',rotation=(math.pi/2,0,0))
 elif 'medical' in low:
  box('First aid kit',(0,0,.4),(1.02,.35,.75),'cream',.06);box('Medical cross v',(0,-.191,.40),(.12,.025,.38),'coral',.025);box('Medical cross h',(0,-.21,.40),(.37,.025,.12),'coral',.025);curve('Handle',[(-.20,0,.77),(-.20,0,.96),(.20,0,.96),(.20,0,.77)],.035,'wood')
 else:
  shredder='shredder' in low
  h=1.25 if 'copy' in low or shredder else .57
  shell='454F5A' if 'dark' in low else '8BA59C' if shredder else 'F5ECDD'
  lid='68727B' if 'dark' in low else 'D7C4AF'
  box('Office machine',(0,0,h/2),(1.0,.90,h),shell,.086)
  box('Lid',(0,0,h+.053),(1.02,.92,.10),lid,.044)
  box('Control panel',(.242,-.313,h+.12),(.362,.195,.057),'455961',.023)
  box('LCD',(.178,-.317,h+.152),(.168,.102,.016),'AAD5CC',.007)
  for x in (.31,.365):cylinder('Key',(x,-.319,h+.157),.018,.021,'E9B56F')
  if shredder:
   box('Paper slot',(0,.094,h+.11),(.733,.057,.032),'414E49',.014)
   box('Bin window',(0,-.452,.514),(.328,.021,.58),'445A54',.009)
   box('Drawer grip',(0,-.461,.97),(.335,.044,.061),'E4C89A',.019)
  else:
   box('Paper output',(0,-.37,h*.565),(.72,.27,.12),'394648',.032)
   box('Printed page',(0,-.51,h*.565),(.52,.5,.012),'paper',.005)
   for z in ((.17,.449) if h>1 else (.135,)):
    box('Paper drawer',(0,-.454,z),(.882,.027,.241 if h>1 else .185),lid,.012)
    box('Paper drawer pull',(0,-.471,z+.034),(.268,.024,.044),'635853',.01)


def door(id,t=0):
 sliding='sliding' in id.lower();w=1.65;h=2.1
 for x in [-w/2,w/2]:box('Door jamb',(x,0,h/2),(.10,.18,h),'wood',.025)
 box('Door header',(0,0,h),(w+.1,.18,.10),'wood',.025)
 leaf=empty('Door hinge',(-w/2+.08,0,0))
 box('Door leaf',(w/2-.10,0,h/2),(w-.20,.11,h-.12),'paper',.04,leaf)
 for z in [.60,1.18,1.76]:box('Door lattice',(w/2-.10,-.075,z),(w-.22,.05,.045),'wood',.009,leaf)
 for x in [.5,1.0]:box('Door lattice',(x,-.075,h/2),(.035,.045,h-.18),'wood',.009,leaf)
 box('Door handle',(w-.35,-.095,.93),(.05,.06,.21),'gold',.015,leaf)
 leaf.rotation_euler.z=.75*math.sin(t*math.pi) if not sliding else 0
 if sliding:leaf.location.x+=.60*math.sin(t*math.pi)


def board(id):
 if id in ('officeGlassWall','officePartition'):
  glass=id=='officeGlassWall'
  height=1.88 if glass else 1.42
  edge='98643B' if glass else 'D0A16C'
  for x in (-.833,.833):
   box('Oak upright',(x,0,height/2),(.084,.093,height),edge,.024)
   box('Stabilizer',(x,0,.035),(.138,.336,.07),edge,.031)
   box('Brass foot collar',(x,0,.096),(.094,.1,.047),'D6A450',.012)
  for z in (.174,height-.041):
   box('Rail',(0,0,z),(1.66,.08,.082),edge,.02)
  if glass:
   for x in (-.526,0,.526):
    for z in (.607,1.398):
     box('Frosted glass',(x,0,z),(.528,.027,.79),material('Opal glass','C4E1DE',.21),.012)
     for y in (-.015,.015):
      curve('Glint',[(x-.183,y,z-.186),(x+.078,y,z+.124)],.008,'ECF3EF')
   for x in (-.263,.263):box('Mullion',(x,0,1.005),(.038,.063,1.653),edge,.011)
   box('Crossbar',(0,0,1.003),(1.65,.063,.042),edge,.011)
  else:
   box('Felt panel',(0,0,.772),(1.6,.105,1.157),'89ABA2',.047)
   for x in (-.618,-.31,0,.31,.618):
    box('Quilted channel',(x,0,.773),(.297,.136,1.11),'99B8AC',.058)
  return
 low=id.lower();w=1.75;h=1.10
 box('Board frame',(0,0,.78),(w,.10,h),'wood',.04);box('Board surface',(0,-.058,.78),(w-.12,.025,h-.12),'wood' if 'cork' in low else 'cream',.018)
 if 'empty' not in low:
  for i in range(5):box('Note',(-.57+(i%3)*.52,-.085,.52+(i//3)*.44),(.36,.015,.29),['sage','pink','blue','gold','paper'][i],.015)


def tori():
 for x in [-.75,.75]:cylinder('Gate pillar',(x,0,.95),.12,1.90,'red')
 box('Gate crossbeam',(0,0,1.60),(2.1,.23,.13),'red',.045);box('Gate lintel',(0,0,2.04),(2.3,.35,.21),'wood',.07)

def family(id):
 if id in CAT_FEEDER_IDS:return 'cat_feeder'
 if id in STORE_FURNITURE_IDS:return "store_furniture"
 low=id.lower()
 if id.startswith('bed-'):return 'bed'
 if id.startswith('toy-') or low.startswith('cattree'):return 'toy'
 if low.startswith('room'):return 'room'
 if low.startswith('sofa') and 'pillow' not in low:return 'sofa'
 if low.startswith('chair'):return 'chair'
 if 'window' in low:return 'window'
 if low.startswith('poster') or any(s in low for s in ['canvas','diploma','pictureframe','portrait','photos']):return 'poster'
 if low.startswith('computer'):return 'monitor'
 if low.startswith('tv') or 'tvoff' in low:return 'tv'
 if low.startswith('console'):return 'console'
 if 'door' in low and 'closet' not in low:return 'door'
 if 'closet' in low or 'clothescase' in low:return 'closet'
 if 'shelf' in low or 'shelving' in low or 'rack' in low:return 'shelf'
 if 'table' in low or low.startswith('desk') or 'projectorstand' in low:return 'table'
 if 'carpet' in low:return 'carpet'
 if 'plant' in low or 'bonsai' in low:return 'plant'
 if low.startswith('books') or low=='livingbook':return 'book'
 if 'robot' in low or 'rumba' in low:return 'robot'
 if 'torigate' in low:return 'tori'
 if any(s in low for s in ['copy','printer','projector','shredder','medicalkit','waterdispenser']):return 'machine'
 if id=='officeWhiteboardEraser':return 'small'
 if 'board' in low or 'partition' in low or 'glasswall' in low:return 'board'
 if low.startswith('bathroom'):return 'bathroom'
 return 'small'

def build_item(entry,t=0):
 id=entry['id'];f=family(id);before=set(bpy.context.scene.objects)
 if id in PACK_MODELS:build_pack_model(id,globals())
 elif f=='store_furniture':build_store_furniture(id,globals())
 elif f=='cat_feeder':build_cat_feeder(id,globals())
 elif f=='bed':bed(id)
 elif f=='toy':toy(id,t)
 elif f=='sofa':sofa(id)
 elif f=='chair':chair(id)
 elif f=='window':window(id)
 elif f=='poster':poster(id)
 elif f=='monitor':monitor(id,t)
 elif f=='console':console(id)
 elif f=='tv':tv(id,t)
 elif f=='door':door(id,t)
 elif f=='closet':closet(id)
 elif f=='shelf':shelf(id)
 elif f=='table':table(id,'desk' in id.lower() or 'drawing' in id.lower())
 elif f=='carpet':carpet(id)
 elif f=='plant':plant(id)
 elif f=='book':book(id)
 elif f=='robot':robot(id,t)
 elif f=='tori':tori()
 elif f=='machine':machine(id,t)
 elif f=='board':board(id)
 elif f=='bathroom':bathroom(id,t)
 else:small_object(id,t)
 objects=list(set(bpy.context.scene.objects)-before);root=empty(id+' orientation')
 if id in DETAIL_IDS:finish_interior(id,objects,material)
 for o in objects:
  if o.parent is None:o.parent=root
 # Window look variants all remain in the same wall plane. Wall side is
 # mirrored separately by the app, never inferred from the style index.
 groups=ROTATION_GROUPS
 for group in groups:
  if id in group:root.rotation_euler.z=group.index(id)*math.pi/2
 # The fourth monitor variant changes the screen to portrait, facing forward.
 root['asset_id']=id;root['orientation_degrees']=round(math.degrees(root.rotation_euler.z))
 bpy.context.scene['projection_direction']=list(ROOM_VIEW_DIRECTION)
 bpy.context.view_layer.update();return objects,root


def room(entry):
 scene=setup(1024,True)
 scene.view_settings.exposure=-.68
 wall=wall_material(entry['id']);floor=floor_material(entry.get('floorId',entry['id']))
 trim=material('Ivory painted edges','F7EAD6',.55)
 box('Rounded room foundation',(0,0,-.13),(5.1,5.1,.26),trim,.08)
 box('Recessed oak edging',(0,0,-.022),(5.08,5.08,.068),'A77953',.022)
 map_surface(box('Cream floor',(0,0,.018),(5.0,5.0,.10),floor,.04),'floor')
 map_surface(box('Left wall',(-2.46,0,1.38),(.17,5.0,2.8),wall,.035),'left',trim)
 map_surface(box('Back wall',(0,2.46,1.38),(5.0,.17,2.8),wall,.035),'back',trim)
 box('Left skirting',(-2.35,0,.12),(.085,4.9,.18),trim,.018)
 box('Back skirting',(0,2.35,.12),(4.9,.085,.18),trim,.018)
 box('Left skirting bead',(-2.347,0,.20),(.065,4.90,.045),'DBB894',.017)
 box('Back skirting bead',(0,2.347,.20),(4.90,.065,.045),'DBB894',.017)
 objects=[o for o in scene.objects if o.type=='MESH'];scene.camera.location=(8,-8,7);aim(scene.camera,(0,0,.9));scene.camera.data.ortho_scale=7.85
 if entry.get('preview'):return scene
 render(OUT/'rooms'/f"{entry['id']}.png")
 library=BLENDER_OUT/'rooms';library.mkdir(parents=True,exist_ok=True);bpy.ops.wm.save_as_mainfile(filepath=str(library/(entry['id']+'.blend')),compress=True)


def animate_furniture(objects,t,water=False):
 for o in objects:
  name=o.name
  if name.startswith('Door hinge'):o.rotation_euler.z=.7*math.sin(t*math.pi)
  elif name.startswith('TV sun'):o.location.x=.35*math.sin(t*math.tau)
  elif 'lava_index' in o:pose_lava_blob(o,t)
  elif name.startswith('Printed page'):o.location.y=-.51+.10*math.sin(t*math.tau)
  elif name.startswith('Brush'):o.rotation_euler.z=t*math.tau
  elif name.startswith('Cooling fan'):o.rotation_euler.y=t*math.tau
  elif name.startswith('Screen content'):o.scale.z=1+.35*math.sin(t*math.tau+o.location.x*3)
  elif name.startswith('Cabinet door'):o.rotation_euler.z=.25*math.sin(t*math.tau)
  elif name.startswith('Control panel') or name.startswith('Tap button'):o.scale.z=1+.25*math.sin(t*math.tau)
  elif name.startswith('Projector lens'):o.scale=(1+.08*math.sin(t*math.tau),)*3
  elif name.startswith('Medical cross'):o.scale=(1+.06*math.sin(t*math.tau),)*3
  elif name.startswith('Projection screen'):o.scale.z=1-.12*(1-math.cos(t*math.tau))
  elif name=='Toilet lid hinge':o.rotation_euler.x=-.40*math.sin(t*math.pi)**2
  elif name.startswith('Flowing water'):o.scale.z=1+.2*math.sin(t*math.tau)
  elif name.startswith('Minute hand'):o.rotation_euler.y=.10*math.sin(t*math.tau)
  elif name.startswith('Water ripple'):o.scale=(1+.25*math.sin(t*math.tau),)*3
  elif water and name.startswith('Bath water glint'):
   phase=t*math.tau+int(name[-1])*1.7
   size=.94+.06*math.sin(phase);o.scale=(size,size,1)
   o.active_material.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value=.23+.10*math.sin(phase)


def render_furniture(entries):
 for entry in entries:
  if entry['kind']=='room':continue
  id=entry['id'];thumbnail=entry.get('thumbnailId',id);animated=(entry.get('animated',False) or id in ['toy-orangeBall','toy-blueBall','toy-pinkBall','toy-mouse']);count=8 if animated else 1
  dest=OUT/'frames'/id if animated else OUT/entry['kind']
  if '--refresh' not in ARGS and animated and ((OUT/'atlases'/(id+'.png')).exists() or all((dest/f'{i:03}.png').exists() for i in range(count))):continue
  if '--refresh' not in ARGS and not animated and (dest/f'{thumbnail}.png').exists():continue
  dest.mkdir(parents=True,exist_ok=True)
  scene=setup(192 if animated or 'thumbnailId' in entry else 256);objects,root=build_item(entry);frame_camera(objects,1.22)
  # Added detail must not shift a saved model or change its preview framing.
  if id in DETAIL_IDS:scene.view_settings.exposure=-.56
  contact=next((o for o in objects if o.name=='Bathroom contact'),None)
  catalog_path=OUT/'native/catalog.json'
  if (id in DETAIL_IDS or contact and contact.get('bathroom_kind')=='bath') and catalog_path.exists():
   meta=json.loads(catalog_path.read_text()).get(id)
   # Reframe reshaped fixtures in shop tiles while retaining native pivots.
   if meta and id != 'kitchenModernInductionSage' and id not in BATH_SUITE_IDS and id not in FURNISHING_IDS:
    center=Vector((meta['center'][0],-meta['center'][2],meta['center'][1]))
    scene.camera.location=center+Vector(ROOM_VIEW_DIRECTION);aim(scene.camera,center);scene.camera.data.ortho_scale=meta['renderScale']
  scene.render.fps=12;scene.frame_start=1;scene.frame_end=count
  for i in range(count):
   scene.frame_set(i+1)
   animate_furniture(objects,i/count,water=True)
   if id.startswith('toy-'):
    root.rotation_euler.z=.15*math.sin(i/count*math.tau);root.location.z=.03*max(0,math.sin(i/count*math.tau))
   if animated:
    for o in [root,*objects]:
     for prop in ['location','rotation_euler','scale']:o.keyframe_insert(data_path=prop,frame=i+1)
   render(dest/(f'{i:03}.png' if animated else f'{thumbnail}.png'))
  library=BLENDER_OUT/'items';library.mkdir(parents=True,exist_ok=True)
  bpy.ops.wm.save_as_mainfile(filepath=str(library/f'{id}.blend'),compress=True)
  print('ASSET_DONE',id,flush=True)

CAT_CLIPS=json.loads((ROOT/'scripts/3d/clips.json').read_text())

def cat_play_box():
 # Open cardboard box with a low front so the cat stays visible.
 box('Box bottom',(0,0,.08),(1.35,.92,.12),'wood',.05)
 for x in [-.65,.65]:box('Box side',(x,0,.28),(.08,.94,.43),'wood',.035)
 box('Box front',(0,-.43,.25),(1.31,.08,.36),'wood',.025)
 box('Box back',(0,.43,.30),(1.31,.08,.47),'wood',.025)


def branding():
 # Render startup from the shipped skin, not the construction rig.
 import runpy
 runpy.run_path(str(Path(__file__).with_name('render-native-branding.py')))

def main():
 entries=json.loads((ROOT/'scripts/3d/inventory.json').read_text())['entries']
 if ONLY in ('living','bedroom'):
  selected=LIVING_IDS if ONLY=='living' else BEDROOM_IDS
  render_furniture([e for e in entries if e['id'] in selected]);return
 if ONLY=='soft':
  render_furniture([e for e in entries if e['id'] in SOFT_IDS]);return
 if ONLY=='interiors':
  render_furniture([e for e in entries if e['id'] in DETAIL_IDS]);return
 if ONLY=='preview':sample();return
 if ONLY=='branding':branding();return
 if ONLY=='store-furniture':
  render_furniture([e for e in entries if e['id'] in STORE_FURNITURE_IDS]);return
 if ONLY=='packs':
  render_furniture([e for e in entries if e['id'] in PACK_MODELS]);return
 if ONLY=='furnishings':
  render_furniture([e for e in entries if e['id'] in FURNISHING_IDS]);return
 if ONLY=='bath-suite':
  render_furniture([e for e in entries if e['id'] in BATH_SUITE_IDS]);return
 if ONLY=='sage-kitchen':
  render_furniture([e for e in entries if e['id'] in SAGE_KITCHEN_IDS]);return
 if ONLY=='modern-kitchen':
  render_furniture([e for e in entries if e['id'] in MODERN_KITCHEN_IDS]);return
 if ONLY=='cat-feeders':
  render_furniture([e for e in entries if e['id'] in CAT_FEEDER_IDS]);return
 if ONLY=='samples':
  (OUT/'rooms').mkdir(exist_ok=True)
  room(next(e for e in entries if e['id']=='room1'));render_furniture([e for e in entries if e['id'] in ['sofaA','livingTable','plantSmall','chairClassicA','bed-brown']]);return
 if ONLY=='cat':raise ValueError('Use scripts/3d/export-native.py -- --cats to rebuild the native cat models')
 if ONLY=='rotations':render_furniture([e for e in entries if e['id'] in ROTATION_BASE]);return
 if ONLY and ONLY.startswith('room') and ONLY!='rooms':room(next(e for e in entries if e['id']==ONLY));return
 if ONLY and ONLY not in ['furniture','rooms']:
  render_furniture([e for e in entries if e['id']==ONLY]);return
 if ONLY in [None,'rooms']:
  (OUT/'rooms').mkdir(exist_ok=True)
  for entry in entries:
   if entry['kind']=='room' and ('--refresh' in ARGS or not (OUT/'rooms'/f"{entry['id']}.png").exists()):room(entry);print('ROOM_DONE',entry['id'],flush=True)
 if ONLY in [None,'furniture']:render_furniture(entries)

if __name__=='__main__':main()
