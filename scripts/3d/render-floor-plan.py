"""Orthographic pieces for the live floor plan. Run after exporting native models."""
import json
import math
from pathlib import Path
import re
import sys

import bpy

sys.path.insert(0, str(Path(__file__).parent))
import render_assets as art

OUT = art.OUT / 'plan'
OUT.mkdir(exist_ok=True)
catalog = json.loads((art.OUT / 'native/catalog.json').read_text())
# Floor-standing pieces only. Tiny accessories, table props, wall fixtures and
# loose toys stay in the full room. Keep the actual variants (e.g. sofaB).
furniture = re.compile(
    r'kidsCrib|kidsToyChest|kidsChangingTable|kidsWickerBasket|kidsCottageBed|winterTree|bed-|toy-scratchPost|shelf|table|lampFloor|rug|carpet|chair|desk|catTree|plant|'
    r'sofa(?!Pillow)|living(?:Fireplace|SmallTable|Table|LowTable|Duo|Pouf)|'
    r'japanese(?:Seat|Table|Plant|Closet$|ClothesCase|ToriGate)|'
    r'office(?:DrawingTable|KitchenTable|LongRack|Rack|GlassWall|Partition|'
    r'CopyMachine|MetallicCloset|WoodCloset|WaterDispenser)|'
    r'kitchen(?:Graphite(?:Oven|Sink|Counter|Pantry|Island)|Loft(?:Pantry|Range|Sink|Island)|Chair|BarStool|Island|Fridge|Range|SinkCabinet|DiningTable|'
    r'Modern(?:FloorShelf|Sink|Counter|Induction|Fridge|Island))|'
    r'bedroom(?!Slippers|LoftPanel)|bathroom(?:Bath(?!Window)|Jacuzzi|DoubleVanity|SpaVanity|ShowerSpa|'
    r'Shower(?:Cabin|Floor|Tray|Bin)|LaundryHamper|TowelStand|Wc(?:Ani|Furniture))'
)


def setup(size, span):
    scene = art.setup(size)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 12
    scene.cycles.use_denoising = True
    scene.render.image_settings.file_format = 'WEBP'
    scene.render.image_settings.quality = 90
    scene.view_settings.view_transform = 'Khronos PBR Neutral'
    scene.view_settings.look = 'None'
    scene.view_settings.exposure = -.88
    scene.world.node_tree.nodes['Background'].inputs[1].default_value = .46
    key = bpy.data.objects['Warm key']
    key.location = (-2, 2, 9)
    key.data.energy = 850
    key.data.color = (1, .87, .73)
    art.aim(key, (0, 0, 0))
    scene.camera.location = (0, 0, 19)
    scene.camera.rotation_euler = (0, 0, 0)
    scene.camera.data.ortho_scale = span
    return scene


def contact_shadow(scene):
    # A long cast shadow baked into a rotated cabinet would darken its neighbours.
    # Keep one short, soft contact shadow within the transparent sprite margin.
    tree = bpy.data.node_groups.new('Plan contact', 'CompositorNodeTree')
    tree.interface.new_socket(name='Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    scene.compositor_effects.new('Plan contact').node_group = tree
    layers = tree.nodes.new('CompositorNodeRLayers')
    blur = tree.nodes.new('CompositorNodeBlur')
    blur.inputs['Size'].default_value = (19, 19)
    tree.links.new(layers.outputs['Alpha'], blur.inputs['Image'])
    offset = tree.nodes.new('CompositorNodeTranslate')
    offset.inputs['Y'].default_value = -5
    tree.links.new(blur.outputs[0], offset.inputs['Image'])
    shadow = tree.nodes.new('CompositorNodeSetAlpha')
    shadow.inputs['Image'].default_value = (.025, .012, .006, .48)
    tree.links.new(offset.outputs[0], shadow.inputs['Alpha'])
    over = tree.nodes.new('CompositorNodeAlphaOver')
    tree.links.new(shadow.outputs[0], over.inputs['Background'])
    tree.links.new(layers.outputs['Image'], over.inputs['Foreground'])
    tree.links.new(over.outputs[0], tree.nodes.new('NodeGroupOutput').inputs[0])


def wall(x, y, width, depth):
    art.box('Painted wall', (x, y, .21), (width, depth, .42), 'BD8860', .038)
    art.box('Painted wall cap', (x, y + .035, .42), (width - .016, depth - .016, .12), 'FFF3DA', .035)


def frame():
    # Two five-unit rooms either side of a 1.2-unit hallway, plus .25 trim.
    scene = setup(1170, 11.7)
    scene.render.resolution_x = 1050
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.view_settings.exposure = .14
    bpy.ops.mesh.primitive_plane_add(size=11.7, location=(0, 0, -.025))
    bpy.context.object.is_shadow_catcher = True
    bpy.context.object.data.materials.append(art.mat('cream'))
    # Full-width clear passage. Room entrances and the two long walls are
    # positioned at runtime, after checking the actual furniture.
    oak = ['DBAA79', 'E3BA8C', 'EBC594', 'DFAF7E', 'E6B787']
    for row in range(6):
        x = -5.05
        for i in range(6):
            end = min(5.05, x + (1.05 if i == 0 and row % 2 else 2.12))
            art.box('Oak hall floor', ((x + end) / 2, -.5 + row * .2, .002),
                    (end - x, .2, .046), oak[(row * 2 + i * 3) % 5], .008)
            x = end
            if x == 5.05:
                break
    wall(5.11, 0, .26, 11.62)
    for side in (-1, 1):
        wall(-5.11, side * 3.15, .26, 5.32)
        wall(0, side * 5.69, 9.99, .24)
        wall(0, side * 3.1, .2, 5)
    art.box('Entry threshold', (-5.11, 0, 0), (.28, 1, .08), 'A1754E', .01)
    art.box('Entrance door', (-5.11, 0, .19), (.128, 1, .30), '31716E', .03)
    art.sphere('Entrance knob', (-5, -.31, .26), (.065, .065, .065), 'gold')
    art.box('Woven mat', (-4.55, 0, .04), (.60, .85, .042), '4E8980', .02)
    for x in (-4.78, -4.32):
        art.box('Mat stripe', (x, 0, .065), (.029, .78, .008), 'EDD8AE', .003)
    art.render(OUT / 'walls.webp')


def entrance():
    # 1.6-square sprite. The one-unit gap is centred .4 from the near edge.
    scene = setup(192, 1.6)
    scene.camera.location.y = .4
    art.box('Sill', (0, 0, .035), (1.02, .21, .07), 'D0A16B', .015)
    for side in (-1, 1):
        wall(.535 * side, 0, .112, .27)
    art.box('Open door', (-.45, .53, .23), (.075, .92, .42), 'BD8756', .018)
    art.sphere('Brass handle', (-.385, .87, .30), (.052, .052, .055), 'gold')
    # A thin quarter arc indicates the clear swing into the room.
    arc = [(-.45 + .92 * math.cos(i * math.pi / 32), .07 + .92 * math.sin(i * math.pi / 32), .02)
           for i in range(17)]
    art.curve('Swing', arc, .009, '997C58')
    art.render(OUT / 'entry.webp')


def item(model, span):
    scene = setup(256, span)
    # Keep rugs flat. A shallow view of the fronts distinguishes wardrobes,
    # counters and appliances whose top surfaces would be plain rectangles.
    if not re.search('rug|carpet', model, re.I):
        aim_height = catalog[model]['max'][1] * .65
        scene.camera.location = (0, -4, 19 + aim_height)
        art.aim(scene.camera, (0, 0, aim_height))
    art.build_item({'id': model})
    art.render(OUT / (model + '.webp'))


selected = next((models for flag, models in (('--living', art.LIVING_IDS), ('--bedroom', art.BEDROOM_IDS),
                                              ('--packs', art.PACK_MODELS), ('--furnishings', art.FURNISHING_IDS),
                                              ('--bath-suite', art.BATH_SUITE_IDS),
                                              ('--sage-kitchen', art.SAGE_KITCHEN_IDS), ('--soft', art.SOFT_IDS)) if flag in art.ARGS), None)
selected = {arg.split('=', 1)[1] for arg in art.ARGS if arg.startswith('--id=')} or selected
if selected is None:
    frame()
    contact_shadow(bpy.context.scene)
    entrance()
if '--frame-only' in art.ARGS:
    sys.exit(0)
sources = []
for model, meta in catalog.items():
    if not furniture.match(model):
        continue
    # Keep the native pivot at the exact centre, including asymmetric models.
    radius = max(abs(meta[key][axis]) for key in ('min', 'max') for axis in (0, 2))
    span = round(2 * radius * 1.32 + .38 * meta['max'][1], 5)
    if selected is None or model in selected:
        item(model, span)
    sources.append(f'  "{model}": {{ source: require("@/assets/3d/plan/{model}.webp"), span: {span} }},')
(art.ROOT / 'constants/floor-plan-models.ts').write_text(
    '// Generated by scripts/3d/render-floor-plan.py\n'
    'export const FLOOR_PLAN_MODELS: Record<string, { source: number; span: number }> = {\n'
    + '\n'.join(sources) + '\n};\n')
