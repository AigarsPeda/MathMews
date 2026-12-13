from pathlib import Path
import bpy, sys, json, math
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
    if name == 'Mirror wash':
        obj.visible_glossy = False
    obj.data.energy=watts
    obj.data.color=(1,.72,.44)
    obj.data.shadow_soft_size=size
def glow(obj, strength=2.3):
    m=obj.data.materials[0].copy()
    obj.data.materials[0]=m
    node=m.node_tree.nodes.get('Principled BSDF')
    node.inputs['Emission Color'].default_value=(1,.83,.62,1)
    node.inputs['Emission Strength'].default_value=strength
def paint_parts(parts, groups):
    # Mirror the per-instance material tint used by Filament. Never modify a
    # shared Blender material, even if a second copy uses the same base fabric.
    by_name = {part.name: part for part in parts}
    for group in groups:
        copies = {}
        for slot in group['slots']:
            key, index = (slot, 0) if isinstance(slot, str) else slot
            part = by_name.get(key)
            # The interactive sash is added only when exporting the opening animation.
            if not part and key.startswith("Opening sash "): continue
            if not part or index >= len(part.material_slots):
                raise ValueError(f'No paint slot for {key} {index}')
            source = part.material_slots[index].material
            if source not in copies:
                shade = source.copy()
                nodes = shade.node_tree
                base_color = nodes.nodes.get('Principled BSDF').inputs['Base Color']
                color = (*group['rgb'], 1)
                if base_color.is_linked:
                    mix = nodes.nodes.new('ShaderNodeMixRGB')
                    mix.blend_type = 'MULTIPLY'
                    mix.inputs[0].default_value = 1
                    mix.inputs[2].default_value = color
                    nodes.links.new(base_color.links[0].from_socket, mix.inputs[1])
                    nodes.links.new(mix.outputs[0], base_color)
                else:
                    base_color.default_value = color
                copies[source] = shade
            part.material_slots[index].material = copies[source]

for o in objs:
    model=o['modelId']
    parts,root=art.build_item({'id':model})
    paint_parts(parts, o.get('paint', []))
    x,z,y=o['position']
    root.location=(x,-y,z)
    root.rotation_euler.z=o['heading']
    root.scale=(o['scale'],)*3
    for part in parts:
        # Keep the crossing window bars from sharing a face in Cycles.
        if model == 'windowPlain' and part.name == 'Window muntin':
            part.location.y -= .0006
        if part.name.startswith(('Frosted globe diffuser','Indirect strip diffuser','Window glass','Reading diffuser','Cube diffuser','Mirror halo','Oak shelf diffuser','Votive flame','Pendant diffuser','Hood diffuser','Undercabinet light')) or (
                name in ('suiteModern','suiteModernKitchen','suiteGraphiteKitchen','suitePoppyKids','suiteNursery') and part.name.startswith(('Sky blue glass','Paper lantern shade'))):
            glow(part)
        if part.name.startswith('Cloud diffuser'):
            glow(part, .95)
        if name=='suiteLilacKids' and part.name.startswith(('Arc lamp shade','Warm shade interior','Warm bulb','Mushroom shade','Shade warm underside')):
            glow(part, .76 if model == 'lampFloorArc' else 1.15)
    if model.startswith('window'):
        lit('Window',(-1,-y,1.66) if x < -2 else (x,.99,1.66),25 if name=='suiteLilacKids' else 53,.85)
    if model=='winterTree':lit('Christmas',(x+.44,-y-.44,z+1.5),12,.51)
    if model.startswith('wallSpot'):
        if name == 'suiteModern':lit('Reading light',(x+.14,-y,z-.29),25,.17)
        else:lit('Reading light',(x+.247,-y-.19,z-.36),4,.37)
    if name=='suiteModern' and model=='lampFloorPaper':lit('Floor light',(x,-y,z+.93),14,.38)
    if model=='kitchenGraphiteHood':lit('Canopy light',(x,-y,z-.052),12,.36)
    if model=='lampPendantLoft':lit('Pendant',(x,-y,z-.05),13,.33)
    if model in ('kitchenLoftSink','kitchenLoftRange'):lit('Task light',(x+.1,-y,z+1.50),4,.34)
    if name=='suiteLilacKids' and model=='lampFloorArc':
        reach=.72*o['scale']
        lit('Arc light',(x+reach*math.cos(o['heading']),-y+reach*math.sin(o['heading']),z+1.36*o['scale']),19,.24)
    if name=='suiteLilacKids' and model=='lampTableMushroom':
        lit('Desk light',(x+.04,-y,z+.146),8,.12)
    if model=='lampCloud':lit('Cloud',(x,-y-.234,z+.23),3,.27)
    if model=='lampTableCube':lit('Bedside light',(x,-y,z+.37),6,.24)
    if model=='lampTableReading':lit('Reading light',(x-.22,-y-.09,z+.43),10,.18)
    if model=='lampTableCeramic':lit('Lantern',(x,-y,z+.273),3,.25)
    if model=='bathroomShowerSpa':lit('Niche',(x-.212,-y-.776,z+1.246),3,.23)
    if model=='bathroomMirrorSpa':
        for dx in (-.57,.57):
            lit('Mirror wash', (x+dx,-y-.083,z+.449),5,.27)
        lit('Mirror wash', (x,-y-.074,z+.868),5,.25)
    if model=='bathroomLightLedge':lit('Ledge', (x,-y-.21,z-.05),9,.46)
    if model=='bathroomBotanicalShelf':lit('Candles', (x+.26,-y-.27,z+.28),3,.25)
    if model=='bathroomLightGlobe':lit('Mirror globe',(x,-y-.42,z+.39),6,.22)
    if model=='bathroomLightStrip':lit('Indirect', (x+.27,-y,z-.11),7,.54)
    if model=='bathroomBathWindow':lit('Transom', (x+.31,-y,z+.4),15,.50)
    for part in parts:part.name=model+" "+part.name
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.262))
art.finish(bpy.context.object,'Ground',{'suiteNursery':'F2E0C1','suiteLilacKids':'E4D6E4','suitePoppyKids':'DBDFE8','suiteCitrusKids':'E5E5EA','suiteModernBath':'756F68','suiteGraphiteKitchen':'E0E2E1','suiteModernKitchen':'D5CFC9','suiteModernBedroom':'D8CBC1','suiteModern':'D5DEE4','suiteOffice':'B4C7AC','suiteKids':'C9E0EF','suiteBedroom':'BED4B3','suiteBath':'DDC9DF','suiteChristmas':'9BAEA1','suiteKitchen':'E9CEA5'}.get(name,'F5D6A9'))
daylight = name in ('suiteLilacKids','suiteGraphiteKitchen','suiteCitrusKids','suitePoppyKids')
neutral = name in ('suiteModernBath','suiteModernBedroom','suiteModernKitchen') or daylight
if name == 'suiteNursery':
    ground = bpy.context.object.data.materials[0].node_tree.nodes['Principled BSDF']
    ground.inputs['Emission Color'].default_value = (.86,.66,.42,1)
    ground.inputs['Emission Strength'].default_value = .51
if neutral and name != 'suiteModernBath':
    ground = bpy.context.object.data.materials[0].node_tree.nodes['Principled BSDF']
    ground.inputs['Emission Color'].default_value = (.77,.8,.82,1) if daylight else (.61,.53,.46,1)
    ground.inputs['Emission Strength'].default_value = .46
for source,color,power,loc,size in [('Warm key',(1,.90,.76),540,(2,-4,7),5),
                                  ('Fill',(1,.95,.89),245,(4,1,6),4),
                                  ('Rim',(1,.83,.59),410,(-3,4,8),5)]:
    obj=bpy.data.objects[source]
    obj.data.energy=power * (.69 if name == 'suiteModernBath' else .75 if name == 'suiteLilacKids' else 1)
    obj.data.size=size
    obj.location=loc
    if daylight:
        if name == 'suiteLilacKids':
            obj.data.color = (.69,.78,1) if source != 'Fill' else (1,.74,.91)
        else:
            obj.data.color=(.68,.82,1) if name=='suitePoppyKids' else (.90,.96,1)
    else:
        obj.data.color=tuple(.45+.55*c for c in color) if neutral else color
    art.aim(obj,(0,0,.4))
scene.world.node_tree.nodes['Background'].inputs[1].default_value=.43
scene.render.film_transparent=False
scene.render.engine='CYCLES'
scene.cycles.samples=20 if name in ('suiteLilacKids','suiteNursery') else 8
scene.render.threads_mode='FIXED'
scene.render.threads=5
scene.cycles.use_denoising=True
scene.cycles.max_bounces=6
scene.render.resolution_x=720
scene.render.resolution_y=662
scene.view_settings.view_transform='Khronos PBR Neutral'
scene.view_settings.exposure=-.53 if daylight else -.765
scene.camera.location=(8,-8,6.78)
art.aim(scene.camera,(0,0,1.255))
scene.camera.data.ortho_scale=7.66
scene.render.image_settings.file_format='WEBP'
scene.render.image_settings.quality=93
art.render(d/(name+'.webp'))
