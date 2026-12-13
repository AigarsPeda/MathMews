from pathlib import Path
import bpy, sys, json
base=Path.cwd()/'scripts/3d'
sys.path.insert(0,str(base))
import render_assets as art
d = Path.cwd() / 'assets/3d/packs'
d.mkdir(exist_ok=True)
name = sys.argv[-1]
data = json.loads(Path(sys.argv[-2]).read_text())[name]
scene = art.room({'id': data['wallId'], 'floorId': data['floorId'], 'preview': True})
# Offset the coincident top faces by a fraction of a millimetre for Cycles.
bpy.data.objects["Left wall"].location.z += .0004
objs=data['objects']
def lit(name,loc,watts,size):
    bpy.ops.object.light_add(type='POINT',location=loc)
    obj=bpy.context.object
    obj.name=name
    obj.data.energy=watts
    obj.data.color=(1,.72,.44)
    obj.data.shadow_soft_size=size
def glow(obj):
    m=obj.data.materials[0].copy()
    obj.data.materials[0]=m
    node=m.node_tree.nodes.get('Principled BSDF')
    node.inputs['Emission Color'].default_value=(1,.83,.62,1)
    node.inputs['Emission Strength'].default_value=2.3
for o in objs:
    model=o['modelId']
    parts,root=art.build_item({'id':model})
    x,z,y=o['position']
    root.location=(x,-y,z)
    root.rotation_euler.z=o['heading']
    root.scale=(o['scale'],)*3
    for part in parts:
        if part.name.startswith(('Frosted globe diffuser','Indirect strip diffuser','Window glass')):
            glow(part)
    if model.startswith('window'):lit('Window',(-1,-y,1.66) if x < -2 else (x,.99,1.66),53,.85)
    if model=='winterTree':lit('Christmas',(x+.44,-y-.44,z+1.5),12,.51)
    if model.startswith('wallSpot'):lit('Reading light',(x+.247,-y-.19,z-.36),4,.37)
    if model=='lampTableCeramic':lit('Lantern',(x,-y,z+.273),3,.25)
    if model=='bathroomLightGlobe':lit('Mirror globe',(x,-y-.42,z+.39),6,.22)
    if model=='bathroomLightStrip':lit('Indirect', (x+.27,-y,z-.11),7,.54)
    if model=='bathroomBathWindow':lit('Transom', (x+.31,-y,z+.4),15,.50)
    for part in parts:part.name=model+" "+part.name
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.262))
art.finish(bpy.context.object,'Ground',{'suiteOffice':'B4C7AC','suiteKids':'C9E0EF','suiteBedroom':'BED4B3','suiteBath':'DDC9DF','suiteChristmas':'9BAEA1','suiteKitchen':'E9CEA5'}.get(name,'F5D6A9'))
for source,color,power,loc,size in [('Warm key',(1,.90,.76),540,(2,-4,7),5),
                                  ('Fill',(1,.95,.89),245,(4,1,6),4),
                                  ('Rim',(1,.83,.59),410,(-3,4,8),5)]:
    obj=bpy.data.objects[source]
    obj.data.energy=power
    obj.data.size=size
    obj.location=loc
    obj.data.color=color
    art.aim(obj,(0,0,.4))
scene.world.node_tree.nodes['Background'].inputs[1].default_value=.43
scene.render.film_transparent=False
scene.render.engine='CYCLES'
scene.cycles.samples=8
scene.render.threads_mode='FIXED'
scene.render.threads=5
scene.cycles.use_denoising=True
scene.cycles.max_bounces=6
scene.render.resolution_x=720
scene.render.resolution_y=662
scene.view_settings.view_transform='Khronos PBR Neutral'
scene.view_settings.exposure=-.765
scene.camera.location=(8,-8,6.78)
art.aim(scene.camera,(0,0,1.255))
scene.camera.data.ortho_scale=7.66
scene.render.image_settings.file_format='WEBP'
scene.render.image_settings.quality=93
art.render(d/(name+'.webp'))
