"""Rebuild menu portraits from the current household models and in-game cat coats.

blender -b --factory-startup --python-exit-code 1 -P scripts/3d/render-household-faces.py
Append -- --humans-only to leave all three cat portraits untouched.
"""
import runpy
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / 'assets/3d/household'


def render_people():
    # Keep the existing batch command and use the same export as the 3D cast.
    script = Path(__file__).with_name('render-cafe.py')
    original = sys.argv
    try:
        sys.argv = [str(script), '--', 'portraits']
        runpy.run_path(str(script))
    finally:
        sys.argv = original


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

render_people()
if '--humans-only' not in args:
    render_cats()
