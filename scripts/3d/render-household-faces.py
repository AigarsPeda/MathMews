"""Rebuild menu portraits from the editable household faces and in-game cat coats.

blender -b --factory-startup --python-exit-code 1 -P scripts/3d/render-household-faces.py
Append -- --humans-only to leave all three cat portraits untouched.
"""
from math import radians
from pathlib import Path
import runpy
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / 'assets/3d/household'

# Settled wave in facialPose. Blink is zero, so the eyelids follow the cheeks.
GREETING = {'Smile': .75, 'CheekLift': .6375, 'BrowLift': .46, 'PartLips': .54}


def studio(scene):
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 3
    scene.render.resolution_x = scene.render.resolution_y = 160
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.media_type = 'IMAGE'
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.view_settings.view_transform = 'Standard'
    scene.world = bpy.data.worlds.new('Portrait fill')
    scene.world.color = (.47, .47, .51)
    bpy.ops.object.camera_add()
    scene.camera = bpy.context.object
    scene.camera.data.type = 'ORTHO'
    scene.camera.data.clip_end = 1000

    # Broad daylight from the left, a soft fill, and a rim on the dark hair.
    for position, energy, color in (
        ((-4, -8, 4), 2.45, (1, .95, .88)),
        ((5, -6, 1), 1.03, (.89, .93, 1)),
        ((3, 5, 6), 3.65, (1, .87, .7)),
    ):
        bpy.ops.object.light_add(type='SUN')
        lamp = bpy.context.object
        lamp.data.angle = radians(48)
        lamp.data.energy = energy
        lamp.data.color = color
        lamp.rotation_euler = Vector(position).to_track_quat('Z', 'Y').to_euler()


def render_portrait(scene, name, yaw):
    # The neck is a fitting guide. The face already includes the whole chin.
    parts = {obj for obj in bpy.data.collections[name].all_objects
             if obj.type == 'MESH' and obj.name != name + ' Neck'}
    for obj in scene.objects:
        if obj.type == 'MESH':
            obj.hide_render = obj not in parts
    for obj in parts:
        if 'Tint' not in obj.data.color_attributes:
            raise ValueError(f'Missing portrait colours on {obj.name}')
        if obj.data.shape_keys:
            for key in obj.data.shape_keys.key_blocks[1:]:
                key.value = GREETING.get(key.name, 0)
    bpy.context.view_layer.update()

    # Fit the projected silhouette, including the swept hair and earrings.
    axes = Matrix.Rotation(radians(yaw), 4, 'Z') @ Matrix.Rotation(radians(88), 4, 'X')
    points = []
    depsgraph = bpy.context.evaluated_depsgraph_get()
    for obj in parts:
        mesh = obj.evaluated_get(depsgraph)
        transform = axes.inverted() @ mesh.matrix_world
        points.extend(transform @ v.co for v in mesh.data.vertices)
    left, right = min(p.x for p in points), max(p.x for p in points)
    bottom, top = min(p.y for p in points), max(p.y for p in points)
    scene.camera.matrix_world = axes @ Matrix.Translation(((left + right) / 2, (bottom + top) / 2, 400))
    scene.camera.data.ortho_scale = max(right - left, top - bottom) * 1.045
    scene.render.filepath = str(OUTPUT / f'{name.lower()}-face.png')
    bpy.ops.render.render(write_still=True)


def render_cats():
    # Use the same idle pose, coat materials and lighting as the shop previews.
    studio = runpy.run_path(str(Path(__file__).with_name('render-native-branding.py')))
    for skin in studio['SKINS']:
        scene = studio['load_idle'](skin)
        studio['setup_portrait'](scene)
        for obj in scene.objects:
            if obj.type != 'MESH':
                continue
            if 'Game prop' in obj.name or 'collar' in obj.name.lower():
                obj.hide_render = True
            if obj.name not in {'Short plush fur', 'Game cat skin'}:
                continue
            # The face and body share one skin. Keep head and ear weights.
            head = {g.index for g in obj.vertex_groups if g.name in ('head', 'ear.L', 'ear.R')}
            mesh = bmesh.new()
            mesh.from_mesh(obj.data)
            mesh.verts.ensure_lookup_table()
            body = [mesh.verts[v.index] for v in obj.data.vertices
                    if sum(g.weight for g in v.groups if g.group in head) < .5]
            bmesh.ops.delete(mesh, geom=body, context='VERTS')
            mesh.to_mesh(obj.data)
            mesh.free()
        camera = scene.camera
        camera.data.ortho_scale = 1.38
        target = Vector((0, -.55, 1.461))
        camera.location = target + Vector((0, -10, -.65))
        camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler()
        studio['render'](scene, OUTPUT / f'cat-{skin}-face.png', 160)


if not bpy.app.background:
    raise RuntimeError('Run in background mode. Loading portraits resets the current scene.')

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
if args not in ([], ['--humans-only']):
    raise ValueError('Expected no arguments or --humans-only')

bpy.ops.wm.open_mainfile(filepath=str(ROOT / 'prototypes/household/faces.blend'))
scene = bpy.context.scene
studio(scene)
render_portrait(scene, 'Alex', -6)
render_portrait(scene, 'Mia', 6)
if '--humans-only' not in args:
    render_cats()
