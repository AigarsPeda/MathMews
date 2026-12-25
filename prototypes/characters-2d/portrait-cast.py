"""Fit the current apartment portraits to a *generated* reaction or a timeline.

Run in background mode after the builder (if applicable), before rendering.
The default operation is in memory only. Never save over a source timeline.

blender -b prototypes/characters-2d/locitavas/locitavas.blend --python-exit-code 1 \
    -P prototypes/characters-2d/portrait-cast.py -o /tmp/review/#### -f 166

Set PORTRAIT_SOURCE for another faces.blend. To keep an editable shot set
PORTRAIT_OUTPUT to a fresh .blend path. Rebuild from the original shot each time.
"""

import os
from itertools import groupby
from math import sin, tau
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

scene = bpy.context.scene
source = Path(os.environ.get('PORTRAIT_SOURCE', Path(__file__).resolve().parents[1] / 'household/faces.blend'))
if not bpy.app.background:
    raise RuntimeError('Work on a copy in background mode.')
if scene.get('portrait_cast'):
    raise RuntimeError('Open the original shot before fitting the cast.')
if not source.is_file():
    raise FileNotFoundError(source)


def smooth(t):
    t = max(0, min(1, t))
    return t * t * (3 - 2 * t)


def lids(actor, frame):
    # Old sunglasses had no moving lids. Stagger turns and blinks, and
    # settle into the same open expression at both ends of the idle loop.
    if scene.name == 'snauda':
        t = frame - (24 if actor == 'A' else 0)
        return max(smooth((t - 31) / 9), smooth(1 - abs(t - 16) / 4))
    peaks = (49, 151) if actor == 'A' else (91, 178)
    if scene.frame_step == 2:
        peaks = (85,) if actor == 'A' else (29, 145)
    # Additional blinks on shared timelines. Avoid high-five and greeting poses.
    if scene.frame_end > 200:
        peaks = (54, 127, 210, 301, 408, 507, 616) if actor == 'A' else (37, 97, 185, 279, 390, 481, 578)
    return max(smooth(1 - abs(frame - t) / (3 if frame <= t else 4)) for t in peaks)


def expression(head, actor):
    # Sample the original smile curve directly. Moving the playhead for
    # every frame would also evaluate the whole stage for each shape key.
    smiles = next(o.data.shape_keys for o in head.children_recursive
                  if o.type == 'MESH' and o.data.shape_keys and 'Smaids' in o.data.shape_keys.key_blocks)
    data = smiles.animation_data
    track = None
    if data and data.action:
        track = next((fc for layer in data.action.layers for strip in layer.strips
                      for bag in strip.channelbags for fc in bag.fcurves
                      if fc.data_path == 'key_blocks["Smaids"].value'), None)
    poses = []
    for frame in range(scene.frame_start, scene.frame_end + 1):
        amount = track.evaluate(frame) if track else smiles.key_blocks['Smaids'].value
        strength = min(1.15, max(0, amount))
        smile = .2 + .55 * strength
        blink = lids(actor, frame)
        poses.append((frame, {'Smile': smile, 'CheekLift': .85 * smile, 'Blink': blink,
                              'BrowLift': .1 + .36 * strength, 'PartLips': .54 * smooth((strength-.46)/.54)}))
    return poses


def animate(obj, poses):
    shapes = obj.data.shape_keys
    if not shapes:
        return
    eyelid = obj.get('surface') == 'eyes'
    for key in shapes.key_blocks[1:]:
        previous = None
        for frame, values in poses:
            value = values[key.name]
            if key.name == 'CheekLift' and eyelid:
                value *= 1 - values['Blink']
            if value != previous:
                if previous is not None and frame > last + 1:
                    key.keyframe_insert('value', frame=frame-1)
                key.value = value
                key.keyframe_insert('value', frame=frame)
                previous, last = value, frame


def fit_neck(new, collar, actor):
    # The portrait guide has a very short under-jaw fold. The reaction rig
    # yaws the skull and neck separately, so soften this fold into a continuous
    # throat. Keep the profile at the collar and the original vertex colours.
    new.parent = collar
    new.location = (0, 1, 52 if actor == 'A' else 47)
    new.scale.x *= 1.055
    new.scale.y *= .91
    for z, ring in groupby(new.data.vertices, key=lambda vertex: vertex.co.z):
        vertices = list(ring)
        factor = smooth((z + 52) / 9)
        front = (12.6 if actor == 'A' else 11) + 2.4 * smooth((z + 43) / 20)
        back = (14 if actor == 'A' else 12.6) + 3.8 * smooth((z + 43) / 23)
        for i, vertex in enumerate(vertices):
            latitude = sin(tau * i / len(vertices))
            y = .5 * (back - front + (front + back) * latitude)
            vertex.co.y += (y - vertex.co.y) * factor
    new.data.update()


def earring(new, part, scale, offset):
    # The pendulum has its original swing but now pivots at the new stud.
    side = 1 if part.data.vertices[0].co.x > 0 else -1
    stud = Vector((side * 31.45, .13, -15.86))
    pivot = bpy.data.objects['M · auskars' + str(side)]
    pivot.location = offset + scale * stud
    new.parent = pivot
    new.location = -scale * stud


def milk_foam(head, offset, scale):
    # The foam lifts off the drink on frame 359. Keep the shot's growth
    # curve and rotation but track the new upper lip in the bar's space.
    foam = bpy.data.objects.get('Ūsas · M')
    if not foam:
        return
    frame = scene.frame_current
    lip = offset + scale * Vector((0, -34.3, -18.12))
    for t in range(359, 409):
        scene.frame_set(t)
        foam.location = foam.parent.matrix_world.inverted() @ head.matrix_world @ lip
        foam.keyframe_insert('location', frame=t)
        foam.scale.x = .86 * foam.scale.y
        foam.scale.z = .74 * foam.scale.y
        foam.keyframe_insert('scale', frame=t)
    scene.frame_set(frame)


def mirror_quiff():
    # The newspaper gag needs a visual rhyme even without the old glasses.
    # Share only the swept top locks, keeping the dog's ears and face free.
    head = bpy.data.objects['A · galva']
    dog = bpy.data.objects['D · galva']
    bpy.context.view_layer.update()
    for piece in head.children:
        if not piece.name.startswith('Alex Lock'):
            continue
        if min((piece.matrix_local @ v.co).z for v in piece.data.vertices) <= 26:
            continue
        lock = piece.copy()
        dog.users_collection[0].objects.link(lock)
        lock.parent = dog
        lock.scale = piece.scale * .81
        lock.location = piece.location * .81 + Vector((0, -4, 4))


def tuck_hair(new, scale):
    for frame, compressed in ((138, False), (139, True), (180, True), (189, False)):
        new.scale = (.78, .65, .60) if compressed else (scale,) * 3
        new.keyframe_insert('scale', frame=frame)


def cast(actor, name):
    head = bpy.data.objects[actor + ' · galva']
    stage = head.users_collection[0]
    poses = expression(head, actor)
    cap = bpy.data.objects.get('Cepure · vadība') if actor == 'A' else None
    original = bpy.data.collections.new('Original • ' + name)
    scene.collection.children.link(original)
    original.hide_render = original.hide_viewport = True
    for part in list(head.children_recursive):
        if part.type != 'MESH':
            continue
        if cap and part in cap.children_recursive:
            # The travelling hat is the central prop of this single gag.
            for frame, hidden in ((138, True), (139, False), (272, False), (273, True)):
                part.hide_render = part.hide_viewport = hidden
                part.keyframe_insert('hide_render', frame=frame)
                part.keyframe_insert('hide_viewport', frame=frame)
        else:
            # Several old hair pieces have animated visibility.
            original.objects.link(part)
            for layer in list(part.users_collection):
                if layer != original:
                    layer.objects.unlink(part)

    with bpy.data.libraries.load(str(source), link=False) as (_, library):
        library.collections = [name]
    collection = library.collections[0]
    geometry = list(collection.all_objects)
    # Fit the upright chin to the collar before applying the existing
    # nod and tilt. Leave about 10 percent of head height visible below it.
    scale = .95
    offset = Vector((0, 0, 6.2 if actor == 'A' else 4.9))
    if actor == 'M':
        milk_foam(head, offset, scale)
    collar = bpy.data.objects[actor + ' · apkakles centrs']
    for part in geometry:
        if part.type != 'MESH':
            continue
        new = part.copy()
        stage.objects.link(new)
        new.parent = head
        new.matrix_parent_inverse = Matrix.Identity(4)
        new.location = offset + scale * part.location
        new.scale = part.scale * scale
        if part.get('surface') == 'sample':
            fit_neck(new, collar, actor)
        if new.name.startswith('Mia Hoop'):
            earring(new, part, scale, offset)
        if cap and new.name.startswith(('Alex Hair', 'Alex Lock')):
            # Tuck the hair under the prop until it lifts from his head.
            tuck_hair(new, scale)
        animate(new, poses)
    for part in geometry:
        bpy.data.objects.remove(part, do_unlink=True)
    bpy.data.collections.remove(collection)


for code, label in (('A', 'Alex'), ('M', 'Mia')):
    cast(code, label)
if scene.name == 'dvini':
    mirror_quiff()
# The original paired close-ups include a studio wall for review.
# Keep the tabletop and props in the foreground on the transparent sheet.
if 'Fons · siena' in scene.objects:
    scene.objects['Fons · siena'].hide_render = True
scene.render.film_transparent = True
scene.render.image_settings.color_mode = 'RGBA'
scene['portrait_cast'] = source.name
scene.frame_set(scene.frame_current)
if os.environ.get('PORTRAIT_OUTPUT'):
    target = Path(os.environ['PORTRAIT_OUTPUT']).resolve()
    if target.exists() or target.suffix != '.blend':
        raise ValueError(f'Provide a fresh .blend path: {target}')
    bpy.ops.wm.save_as_mainfile(filepath=str(target), compress=True, copy=True)
