"""Café pair. Build the editable cast, portraits and visual review from one source."""

import os
import sys
from math import cos, pi, radians, sin
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
from cafe_models import OUTPUT, Model

args = sys.argv[sys.argv.index('--') + 1 :] if '--' in sys.argv else []
folder = Path(os.environ.get('HOUSEHOLD_REVIEW', '/tmp/bp-cafe'))
if not {"mobile", "portraits"}.intersection(args):
    folder.mkdir(exist_ok=True, parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'NONE'
scene.render.fps = 60


def studio():
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = int(os.environ.get('CAFE_SAMPLES', '8'))
    scene.cycles.max_bounces = 4
    scene.cycles.use_denoising = True
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.view_settings.view_transform = 'Standard'
    scene.world = bpy.data.worlds.new('Almond')
    scene.world.color = (0.75, 0.61, 0.48)
    scene.world.node_tree.nodes.get('Background').inputs[0].default_value = (0.735, 0.59, 0.46, 1)
    bpy.ops.object.camera_add()
    scene.camera = bpy.context.object
    scene.camera.data.type = 'ORTHO'
    scene.camera.data.clip_end = 5000
    for pos, power, color in [
        ((6, -3, 5), 2.34, (0.93, 0.97, 1)),
        ((-5, -4, 2), 0.29, (0.95, 0.97, 1)),
        ((1, 4, 5), 1.68, (1, 0.91, 0.8)),
    ]:
        bpy.ops.object.light_add(type='SUN')
        lamp = bpy.context.object
        lamp.data.energy = power
        lamp.data.angle = radians(47)
        lamp.data.color = color
        lamp.rotation_euler = Vector(pos).to_track_quat('Z', 'Y').to_euler()


def shot(path, target, span, w, h, yaw=0, tilt=0, transparent=False):
    cam = scene.camera
    axis = Vector((sin(yaw) * cos(tilt), -cos(yaw) * cos(tilt), sin(tilt)))
    distance = 2250
    if 'seated' in args:
        cam.data.type = 'PERSP'
        cam.data.lens = 36 * distance / span
    cam.location = Vector(target) + axis * distance
    cam.rotation_euler = (-axis).to_track_quat('-Z', 'Y').to_euler()
    cam.data.ortho_scale = span
    scene.render.resolution_x = w
    scene.render.resolution_y = h
    scene.render.film_transparent = transparent
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


def visible(models, night=False, solo=None, heads=False):
    for model in models:
        for obj in model.collection.objects:
            if obj.type != 'MESH':
                continue
            key = obj.parent.name.split('.')[0]
            is_night = key.startswith('Night ')
            common = key in ('Night Eyes', 'Cup', 'Palm-1')
            obj.hide_render = (
                (not common and is_night != night)
                or (solo is not None and model != solo)
                or (heads and key not in ('Night Head', 'Head', 'Night Eyes'))
            )


def save_studio():
    """Make the two full outfits editable, starting in a full-length camera view."""
    for obj in scene.objects:
        if obj.type == 'MESH':
            obj.hide_set(obj.hide_render)
    bpy.ops.object.select_all(action='DESELECT')
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type != 'VIEW_3D':
                continue
            view = area.spaces.active
            view.clip_end = 5000
            view.region_3d.view_distance = 620
            view.region_3d.view_location = (0, 0, 292)
            view.region_3d.view_perspective = 'CAMERA'
            view.overlay.show_overlays = False
            view.shading.color_type = 'VERTEX'
    scene.render.filepath = '//standing.png'
    bpy.ops.wm.save_as_mainfile(filepath=str(folder / 'residents.blend'), compress=True)


def expression(model, values):
    for obj in model.collection.objects:
        if obj.type == 'MESH' and obj.data.shape_keys:
            for key in obj.data.shape_keys.key_blocks[1:]:
                key.value = values.get(key.name, 0)


def portraits(models):
    OUTPUT.mkdir(exist_ok=True, parents=True)
    for model in models:
        visible(models, solo=model, heads=True)
        expression(model, {'Smile': 0.72, 'CheekLift': 0.58, 'BrowLift': 0.48})
        shot(
            OUTPUT / (model.name.lower() + '-face.png'),
            (model.rig['Body'].location.x, 0, model.eye + 4),
            108,
            160,
            160,
            0.11 if model.small else -0.11,
            0.04,
            True,
        )


def turnarounds(models):
    """Keep the same camera scale and floor line across both character sheets."""
    visible(models)
    for model in models:
        model.rig['Body'].location.x = 0
        scene.collection.children.unlink(model.collection)
    for model in models:
        views = []
        for i, angle in enumerate((0, pi / 4, pi / 2, pi)):
            view = bpy.data.objects.new(model.name + ' view', None)
            view.instance_type = 'COLLECTION'
            view.instance_collection = model.collection
            view.location.x = (i - 1.5) * 195
            view.rotation_euler.z = angle
            scene.collection.objects.link(view)
            views.append(view)
        shot(folder / (model.name.lower() + '-views.png'), (0, 0, 292), 800, 1440, 1120)
        for view in views:
            bpy.data.objects.remove(view, do_unlink=True)


def place_bench():
    for location, size, tint in [
        ((0, 136, 56), (1250, 412, 114), (0.47, 0.367, 0.286, 1)),
        ((0, 0, -5), (2400, 2400, 10), (0.60, 0.525, 0.43, 1)),
    ]:
        bpy.ops.mesh.primitive_cube_add(size=1, location=location)
        block = bpy.context.object
        block.dimensions = size
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        edge = block.modifiers.new('Soft edge', 'BEVEL')
        edge.width, edge.segments = 2, 4
        mat = bpy.data.materials.new('Travertine')
        mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value = tint
        block.data.materials.append(mat)


def pose(model):
    """Studio seat and two-handed grip. Keep lengths and roll around the elbow and knee."""
    from cafe_models import smooth, xyz
    from mathutils import Matrix, Quaternion

    m, rig = model.small, model.rig
    height = 141 if m else 145
    root = rig['Body']
    root.location = ((69 if m else -65), 25 if m else 0, height + 3)
    # A paper cup belongs only to the comparison setup. In the room props attach at runtime.
    cup = (0, 104 if m else 105, 199 if m else 185)
    model.at('Body', (cup[0], cup[1], cup[2] - height + model.hip))
    model.loft(
        'Cup body',
        'e7dac7',
        [(-23, 12.4, 12.4), (-22, 12.9, 12.9), (19, 16.3, 16.3), (21, 16.4, 16.4), (21.5, 15, 15)],
        n=40,
    )
    model.loft('Lid', 'faf3e6', [(19, 16.4, 16.4), (20, 17.4, 17.4), (23, 17, 17), (24, 16, 16)], n=40)
    model.loft('Band', 'd4b895', [(-13, 13.8, 13.8), (-12, 14, 14), (3, 15.2, 15.2), (4, 15, 15)], n=40)
    for s in (-1, 1):
        t = str(s)
        # Bend the same continuous sleeve/trouser meshes as the room's three-joint skin.
        for leg in (False, True):
            upper = rig[('Thigh' if leg else 'Sleeve') + t]
            lower = rig[('Shin' if leg else 'Forearm') + t]
            end = rig['Foot' + t if leg else ('Cup' if s > 0 else 'Palm-1')]
            a, b = lower.location.copy(), end.location.copy()
            base = Vector(upper['pivot']) + Vector((0, 0, height - model.hip))
            if not leg:
                drop = Vector((s * 0.2, 0, 0 if m else -12))
                upper.location += drop
                base += drop
            if leg:
                foot = xyz(
                    (
                        (-3 if s < 0 else 62) if m else s * 45,
                        133 if m else 132,
                        34 if m and s > 0 else 20 if m else 18,
                    )
                )
                pole = xyz((s * (20 if m else 57), 119, 123 if m else 144))
                yaw = (0.08 if s < 0 else 0.98) if m else s * 1.06
                orient = Quaternion((0, 0, 1), yaw) @ Quaternion(
                    (1, 0, 0), 0.34 if m and s > 0 else 0.05 if m else 0
                )
            else:
                foot = xyz((s * 19.4, cup[1] + 6, cup[2] - 6 - s * 1.1))
                pole = xyz((s * (45 if m else 67), 47, 182 if m else 190))
                orient = Matrix(((0.6, 0, s * 0.8), (-s * 0.8, 0, 0.6), (0, -1, 0))).to_quaternion()
            axis = foot - base
            along = (axis.length**2 + a.length**2 - b.length**2) / (2 * axis.length)
            axis.normalize()
            orthogonal = (pole - base) - axis * (pole - base).dot(axis)
            elbow = base + axis * along + orthogonal.normalized() * max(0, a.length**2 - along**2) ** 0.5
            rotation = a.rotation_difference(elbow - base)
            fold = b.rotation_difference(rotation.inverted() @ (foot - elbow))
            upper.rotation_euler = rotation.to_euler()
            lower.rotation_euler = fold.to_euler()
            end.rotation_euler = ((rotation @ fold).inverted() @ orient).to_euler()
            for piece in upper.children:
                if piece.type != 'MESH':
                    continue
                for v in piece.data.vertices:
                    local = v.co + piece.location - a
                    weight = smooth(abs(local.z) / (35 if leg else 27 if m else 31))
                    offset = fold @ local if local.z < 0 else local
                    v.co = (Quaternion().slerp(fold, 0.5) @ local).lerp(offset, weight) + a - piece.location
            if not leg:
                for piece in end.children:
                    if piece.type == 'MESH' and 'digit' in piece:
                        for v in piece.data.vertices:
                            depth = max(0, -v.co.z - 2)
                            v.co.x -= s * (0.017 + piece['digit'] * 0.0026) * depth**2
    for piece in rig[model.top].children:
        if piece.type == 'MESH':
            for v in piece.data.vertices:
                v.co.z += (
                    (42 if m else 61) * max(0, (123 - v.co.z) / 161) * (0.18 + 0.82 * smooth((27 - v.co.y) / 52))
                )


models = []
for small in (False, True):
    model = Model(small)
    models.append(model)
    model.face(False)
    model.face(True)
    model.eyes()
    if 'heads' not in args and 'portraits' not in args:
        model.body()
    if 'mobile' in args:
        model.mobile()
    else:
        model.rig['Body'].location.x = (
            (66 if model.small else -66) if 'heads' in args else (97 if model.small else -97)
        )
if 'mobile' not in args:
    studio()
    if 'portraits' in args:
        portraits(models)
    elif 'turnarounds' in args:
        turnarounds(models)
    elif 'heads' in args:
        for model in models:
            model.rig['Body'].location.z -= model.eye
        visible(models)
        shot(folder / 'rear.png', (0, 0, 4), 252, 1008, 460, pi)
        for model in models:
            visible(models, solo=model)
            shot(
                folder / (model.name.lower() + '-side.png'),
                (model.rig['Body'].location.x, 0, 4),
                122,
                520,
                520,
                pi / 2,
            )
        for night in (False, True):
            visible(models, night)
            shot(folder / ('evening.png' if night else 'faces.png'), (0, 0, 4), 252, 1008, 460)
        for name, values in [
            ('half', {'Smile': 0.5, 'CheekLift': 0.425, 'BrowLift': 0.3}),
            ('smile', {'Smile': 0.75, 'CheekLift': 0.6375, 'BrowLift': 0.46, 'PartLips': 0.54}),
            ('full', {'Smile': 1, 'CheekLift': 0.85, 'BrowLift': 0.6, 'PartLips': 0.72}),
            ('blink', {'Blink': 1}),
        ]:
            for model in models:
                expression(model, values)
            shot(folder / (name + '.png'), (0, 0, 4), 252, 1008, 460)
    elif 'seated' in args:
        for model in models:
            pose(model)
        visible(models)
        place_bench()
        shot(folder / 'cafe.png', (0, 0, 229), 564, 800, 1128, tilt=-0.047)
    else:
        visible(models)
        shot(folder / 'standing.png', (0, 0, 292), 620, 832, 1240)
        if 'save' in args:
            save_studio()
