"""Build the Blender walk study from check-household-poses.mjs --anatomy=FILE.

The joint tracks are measured. Rib outlines, the scapulae, muscle bellies
and the split of the neck into segments are illustrative. No guide meshes
or constraints are included in the mobile GLBs.
"""
import json
import sys
from math import cos, exp, sin, tau
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

source = Path(sys.argv[sys.argv.index('--') + 1])
tracks = json.loads(source.read_text())
fit = json.loads(Path('constants/household-gaits.json').read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 60
scene.frame_end = len(tracks['alex'])
scene.unit_settings.system = 'METRIC'
scene.render.engine = 'BLENDER_WORKBENCH'
scene.display.shading.light = 'STUDIO'
scene.display.shading.color_type = 'MATERIAL'
scene.display.shading.show_cavity = True
scene.display.shading.cavity_type = 'WORLD'
scene.display.shading.show_specular_highlight = False
scene.world = bpy.data.worlds.new('Studija')
scene.world.color = (.04, .065, .08)
scene.render.resolution_x = 1280
scene.render.resolution_y = 1080
scene.render.resolution_percentage = 100


def material(name, col):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*col, 1)
    return mat


bone = material('Kauls', (.92, .78, .54))
joint = material('Locītavas centrs', (.04, .53, .58))
disc = material('Starpskriemeļu disks', (.45, .55, .51))
flesh = material('Muskuļa apjoms', (.63, .125, .085))
deep = material('Mugurējā grupa', (.34, .05, .035))
tendon = material('Piestiprinājums', (.93, .64, .48))
U = fit['unit']


def group(name, parent):
    collection = bpy.data.collections.new(name)
    parent.children.link(collection)
    return collection


def make(name, data, collection):
    ob = bpy.data.objects.new(name, data)
    collection.objects.link(ob)
    return ob


def target(ob, a, b, length):
    follow = ob.constraints.new('COPY_LOCATION')
    follow.target = a
    stretch = ob.constraints.new('STRETCH_TO')
    stretch.target = b
    stretch.rest_length = length
    stretch.volume = 'NO_VOLUME'


def profile(name, collection, mat, length, radius, rings):
    # Local +Y runs between the attachment points.
    verts, faces = [], []
    n = 20
    for i, (t, r) in enumerate(rings):
        for j in range(n):
            angle = tau*j/n
            verts.append((radius*r*cos(angle), t*length, -radius*r*sin(angle)))
            if i:
                a = (i-1)*n+j
                b = (i-1)*n+(j+1)%n
                faces.append((a, b, b+n, a+n))
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.materials.append(mat)
    if mat in (deep, flesh):
        data.materials.append(tendon)
        for p in data.polygons:
            p.material_index = int(p.index < n or p.index >= len(faces)-n)
    data.polygons.foreach_set('use_smooth', [True]*len(faces))
    return make(name, data, collection)


def skull(base, bones, points, mia):
    """Closed sections in the head frame. +Y points to the back of the head."""
    def surface(name, rows, sockets=False):
        verts, faces = [], []
        n = 64
        for i, (z, width, front, rear) in enumerate(rows):
            for j in range(n):
                a = tau*j/n
                x = width*cos(a)
                y = .5*(rear-front+(front+rear)*sin(a))
                if sockets and sin(a) < 0:
                    # Indent the orbits inside the brow and zygomatic arches.
                    d = ((abs(x)-12)/8.4)**2 + ((z-18)/7.6)**2
                    y += 8*exp(-d*d)
                verts.append((U*x, U*y, U*z))
                if i:
                    v = (i-1)*n+j
                    w = (i-1)*n+(j+1)%n
                    faces.append((v, w, w+n, v+n))
        faces += [tuple(reversed(range(n))), tuple(range(len(verts)-n, len(verts)))]
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(verts, [], faces)
        mesh.materials.append(bone)
        mesh.polygons.foreach_set('use_smooth', [True]*len(faces))
        make(name, mesh, bones).parent = base

    def arch(name, path, thickness, mat=bone):
        data = bpy.data.curves.new(name, 'CURVE')
        data.dimensions = '3D'
        data.bevel_depth = U*thickness
        data.bevel_resolution = 3
        data.use_fill_caps = True
        curve = data.splines.new('BEZIER')
        curve.bezier_points.add(len(path)-1)
        for p, (x, y, z, w) in zip(curve.bezier_points, path):
            p.co, p.radius = (U*x, U*y, U*z), w
            p.handle_left_type = p.handle_right_type = 'AUTO'
        data.materials.append(mat)
        make(name, data, points if mat == joint else bones).parent = base

    # The condyles touch the underside of the occiput. Taper the jaw
    # forwards under the cheekbones, leaving a gap for the upper neck.
    surface('Galvaskausa velve un pamatne', [
        (1, 10, 8, 11), (3, 18, 15, 18), (6, 22, 21, 22), (10, 25, 24, 26),
        (13, 26, 26, 28), (16, 27, 27, 29), (19, 27, 28, 29), (22, 27, 29, 29),
        (25, 27, 30, 29), (28, 28, 30, 28), (32, 28, 29, 27), (38, 27, 28, 25),
        (44, 24, 25, 23), (49, 20, 21, 19), (53, 14, 15, 13), (56, 6, 7, 5),
        (56.5, 2, 3, 1)], True)
    surface('Augšžoklis', [(-8, 11, 25, -13), (-5, 13, 26, -11), (2, 16, 26, -8),
                            (8, 20, 25, -4), (12, 18, 23, -5)])
    surface('Deguna kauli', [(8, 4, 30, -23), (12, 4, 31, -22), (21, 2, 28, -22)])
    w = 17 if mia else 19
    arch('Apakšžoklis', [(-22, -9, 6, .75), (-w, -8, -9, 1), (-11, -18, -14, .95),
                         (0, -22, -16, 1.15), (11, -18, -14, .95), (w, -8, -9, 1),
                         (22, -9, 6, .75)], 4.5)
    for s in (-1, 1):
        arch('Vaiga loks', [(s*24, -4, 11, .65), (s*24, -13, 9, .8),
                            (s*19, -20, 10, 1), (s*12, -23, 9, .65)], 3.2)
        arch('Acs dobuma mala', [(s*4, -26, 19, .8), (s*11, -26, 25, 1),
                                 (s*19, -20, 23, .95), (s*21, -17, 15, .95),
                                 (s*18, -20, 10, .8)], 1.8)
        ear_y = -fit['head']['earForward']
        ear_z = fit['head']['pivotBelowEyes'] - fit['head']['earBelowEyes']
        arch('Auss centra atzīme', [(s*26, ear_y, ear_z, 1), (s*32, ear_y, ear_z, 1)], 1.4, joint)


def build(actor, frames, offset):
    mia = actor == 'mia'
    label = 'Mija' if mia else 'Alekss'
    r = .84 if mia else 1
    root = group(label, scene.collection)
    bones = group(label+' • 1 Kauli', root)
    muscles = group(label+' • 2 Muskuļu apjomi', root)
    points = group(label+' • 3 Locītavas', root)
    controls = group(label+' • 4 Kustību dati', root)
    # Convert the game's Y-up matrices to Blender Z-up once per frame.
    basis = Matrix(((1, 0, 0, offset), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
    poses = [{k: basis @ Matrix([v[i:i+4] for i in range(0, 16, 4)]).transposed()
              for k, v in frame.items()} for frame in frames]
    lines = []
    rest = {}

    def mark(name, positions):
        obj = make(name, None, controls)
        obj.empty_display_size = .008
        rest[obj] = positions[0]
        for j, p in enumerate(positions):
            obj.location = p
            obj.keyframe_insert(data_path='location', frame=j+1)
        obj.hide_set(True)
        return obj

    def anchor(name, part, x=0, up=0, front=0, orient=False):
        local = Vector((x, up, front))
        obj = mark(name, [frame[part] @ local for frame in poses])
        if orient:
            to_blender = basis.to_3x3().transposed()
            obj.rotation_mode = 'QUATERNION'
            for j, frame in enumerate(poses):
                obj.rotation_quaternion = (frame[part].to_3x3() @ to_blender).to_quaternion()
                obj.keyframe_insert(data_path='rotation_quaternion', frame=j+1)
        return obj

    def link(name, a, b, size, mat=bone, parent=None):
        length = (rest[a]-rest[b]).length
        if mat == bone:
            shape = [(0, 0), (.02, 1.18), (.085, 1), (.23, .62), (.6, .57),
                     (.84, .72), (.95, 1.13), (.99, 1), (1, 0)]
            lines.append((name, a, b, parent))
        else:
            shape = [(0, .04), (.1, .32), (.25, .75), (.43, 1), (.59, .93),
                     (.76, .68), (.92, .25), (1, .04)]
        ob = profile(name, bones if mat == bone else muscles, mat, length, size*r*U, shape)
        target(ob, a, b, length)

    def form(name, center, radii, mat=bone):
        shape = [(.5-.5*cos(tau*j/32), sin(tau*j/32)) for j in range(17)]
        x, y, z = radii
        obj = profile(name, points if mat == joint else bones, mat, 2*y*U, x*U, shape)
        obj.data.transform(Matrix.Translation((0, -y*U, 0)) @ Matrix.Diagonal((1, 1, z/x, 1)))
        obj.parent = center
        return obj

    def dot(center, radius=4.4):
        form(center.name+' • centrs', center, (radius,)*3, joint)

    pelvis = anchor('Iegurnis', 'Body')
    lower = anchor('Jostas daļa', 'Chest', 0, 58*r, -12*r)
    shoulders = 200*r-35
    neck = anchor('Kakla pamatne', 'Chest', 0, shoulders+7*r, -8*r)
    head = anchor('Galvas balsts', 'Head', orient=True)
    top = anchor('Galvvidus', 'Head', 0, 56, -3)
    sternum = anchor('Krūšu kauls', 'Chest', 0, shoulders-2*r, 20*r)
    link('Jostas daļa', pelvis, lower, 8)
    link('Krūšu daļa', lower, neck, 7, parent='Jostas daļa')
    link('Kakla daļa', neck, head, 6, parent='Krūšu daļa')
    link('Galvas ass', head, top, 4, parent='Kakla daļa')
    dot(head, 3.4)
    # Show the projection of the pivot in profile even with the bone
    # layer enabled. The transverse line is a marker, not a second pivot.
    form('Galvas balsta ass', head, (12, 1.25, 1.25), joint)
    for sign in (-1, 1):
        condyle = anchor('Pakauša kaula paugurs', 'Head', sign*5, 0, 0, True)
        form('Pakauša balsts', condyle, (2.8, 3.8, 2.8))
    # Intermediate vertebrae interpolate the two measured endpoints.
    previous = neck
    for i in range(1, 8):
        t = i/7.6
        center = mark('C'+str(8-i), [
            (f['Chest'] @ Vector((0, shoulders+7*r, -8*r))).lerp(f['Head'].translation, t)
            + Vector((0, -.009*sin(tau*t/2), 0)) for f in poses])
        form('Kakla skriemelis C'+str(8-i), center, (8*r, 7*r, 4*r))
        if i < 7:
            gap = (rest[center]-rest[previous]).length
            pad = profile('Disks', bones, disc, gap, 5*r*U,
                          [(.15, 0), (.24, .93), (.5, 1), (.76, .93), (.85, 0)])
            target(pad, previous, center, gap)
        previous = center
    dot(neck)
    # The base sits between the paired condyles, behind the ear line.
    skull(head, bones, points, mia)
    # Rib cage cross sections follow the orientation of the thorax.
    rib_root = anchor('Krūškurvis', 'Chest', 0, shoulders-77*r, 0, True)
    form('Krūšu kauls', anchor('Krūšu kaula vidus', 'Chest', 0, shoulders-32*r, 24*r, True),
         (5*r, 3*r, 34*r))
    for i in range(8):
        ring = bpy.data.curves.new('Ribu loks', 'CURVE')
        ring.dimensions = '3D'
        ring.bevel_depth = .005*r
        ring.bevel_resolution = 2
        path = ring.splines.new('POLY')
        path.points.add(39)
        for j, pt in enumerate(path.points):
            a = tau*j/40
            pt.co = (U*r*(42-.72*(i-3)**2)*cos(a), U*r*24*sin(a),
                     U*r*(i*9+5*sin(a)), 1)
        path.use_cyclic_u = True
        ring.materials.append(bone)
        ob = make('Ribu loks', ring, bones)
        ob.parent = rib_root
    for sign, side in ((1, '.L'), (-1, '.R')):
        s = str(sign)
        arm, fore, thigh, shin = [name+s for name in ('Sleeve', 'Forearm', 'Thigh', 'Shin')]
        palm = 'Cup' if sign > 0 else 'Palm-1'
        shoulder = anchor('Plecs'+side, arm)
        elbow = anchor('Elkonis'+side, fore)
        grip = anchor('Plauksta'+side, palm)
        # Interpolate along the actual forearm, independent of hand twist.
        wrist = mark('Plaukstas locītava'+side, [
            f[palm].translation + (f[fore].translation-f[palm].translation).normalized()*U*(13.2 if mia else 15)
            for f in poses])
        hip = anchor('Gūža'+side, thigh)
        knee = anchor('Celis'+side, shin)
        ankle = anchor('Potīte'+side, 'Foot'+s)
        toe = anchor('Pēda'+side, 'Foot'+s, 0, -10, 39)
        blade = anchor('Lāpstiņa'+side, 'Chest', sign*26*r, shoulders-40*r, -21*r)
        link('Atslēgkauls'+side, sternum, shoulder, 4.5, parent='Krūšu daļa')
        link('Lāpstiņa'+side, shoulder, blade, 6, parent='Krūšu daļa')
        form('Lāpstiņas ķermenis'+side,
             anchor('Lāpstiņas vidus'+side, 'Chest', sign*26*r, shoulders-21*r, -20*r, True),
             (14*r, 3*r, 22*r))
        link('Augšdelma kauls'+side, shoulder, elbow, 7, parent='Atslēgkauls'+side)
        link('Elkoņa kauls'+side, elbow, wrist, 4, parent='Augšdelma kauls'+side)
        radius = mark('Spieķkaula gals'+side, [
            f[palm].translation + (f[fore].translation-f[palm].translation).normalized()*U*(13.2 if mia else 15)
            + f[fore].to_3x3() @ Vector((0, 0, 6*r)) for f in poses])
        link('Spieķkauls'+side, anchor('Spieķkaula galva'+side, fore, 0, -2, 5*r),
             radius, 3.2, parent='Augšdelma kauls'+side)
        link('Plaukstas ass'+side, wrist, grip, 6, parent='Elkoņa kauls'+side)
        link('Iegurņa puse'+side, pelvis, hip, 16, parent='Jostas daļa')
        link('Augšstilbs'+side, hip, knee, 9, parent='Iegurņa puse'+side)
        link('Apakšstilbs'+side, knee, ankle, 7, parent='Augšstilbs'+side)
        link('Pēdas ass'+side, ankle, toe, 8, parent='Apakšstilbs'+side)
        for q in (shoulder, elbow, wrist, hip, knee, ankle):
            dot(q, 6 if q == shoulder else 4.6)
        mastoid = anchor('Aizauss'+side, 'Head', sign*20, 6, -1)
        link('Galvas grozītājmuskulis'+side, mastoid, sternum, 4.5, flesh)
        link('Trapecmuskulis'+side, anchor('Pakausis'+side, 'Head', sign*9, 6, -18), shoulder, 10, deep)
        link('Deltveida muskulis'+side, anchor('Pleca jumts'+side, arm, sign*6, 12),
             anchor('Deltveida paugurs'+side, arm, sign*18*r, -43*r), 14, flesh)
        link('Lielais krūšu muskulis'+side, anchor('Krūškurvja priekšpuse'+side, 'Chest', sign*6, shoulders-29*r, 22*r),
             anchor('Augšdelma priekšpuse'+side, arm, sign*5, -12, 10), 12, flesh)
        link('Bicepss'+side, anchor('Bicepsa sākums'+side, arm, 0, 0, 8),
             anchor('Spieķkaula paugurs'+side, fore, 0, -10, 8), 10, flesh)
        link('Tricepss'+side, anchor('Tricepsa sākums'+side, arm, 0, -5, -10),
             anchor('Elkoņa paugurs'+side, fore, 0, 0, -9), 10, deep)
        link('Apakšdelma muskuļi'+side, elbow, wrist, 13, flesh)
        link('Sēžas muskulis'+side, anchor('Krustu kauls'+side, 'Body', sign*9, 21, -19),
             anchor('Augšstilba ārpuse'+side, thigh, sign*6, -23, -10), 18, deep)
        link('Četrgalvu muskulis'+side, anchor('Augšstilba priekšpuse'+side, thigh, 0, -6, 10),
             anchor('Ceļa skriemelis'+side, shin, 0, 0, 12), 17, flesh)
        link('Augšstilba mugurējā grupa'+side, anchor('Sēžas paugurs'+side, thigh, 0, -5, -12),
             anchor('Ceļa mugurpuse'+side, shin, 0, -5, -10), 15, deep)
        link('Ikru muskuļi'+side, anchor('Ikru augšdaļa'+side, shin, 0, 4, -11),
             anchor('Papēdis'+side, 'Foot'+s, 0, -7, -9), 13, deep)

    rig = make(label+' • Skelets', bpy.data.armatures.new(label), controls)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for name, a, b, parent in lines:
        child = rig.data.edit_bones.new(name)
        child.head, child.tail = rest[a], rest[b]
        if parent:
            child.parent = rig.data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='POSE')
    for name, a, b, _ in lines:
        target(rig.pose.bones[name], a, b, (rest[a]-rest[b]).length)
    bpy.ops.object.mode_set(mode='OBJECT')
    rig.select_set(False)
    rig.hide_set(True)


for name, offset in [('alex', -.43), ('mia', .43)]:
    build(name, tracks[name], offset)

cam = make('Kopskats', bpy.data.cameras.new('Ortho'), scene.collection)
cam.location = (-1.6, -4.8, 1.12)
cam.rotation_euler = (Vector((0, 0, .97))-cam.location).to_track_quat('-Z', 'Y').to_euler()
cam.data.type = 'ORTHO'
cam.data.ortho_scale = 2.55
scene.camera = cam
for label, x, height in [('Alekss', -.43, 1.574), ('Mija', .43, 1.365)]:
    # Look across just one resident. Clip away the other resident.
    side = make(label+' • Galvas un kakla sānskats', bpy.data.cameras.new(label), scene.collection)
    side.location = (x-.45, -.06, height)
    side.rotation_euler = Vector((1, 0, 0)).to_track_quat('-Z', 'Y').to_euler()
    side.data.type = 'ORTHO'
    side.data.ortho_scale = .73
    side.data.clip_start = .01
    side.data.clip_end = .85
    side.data.display_size = .08
scene.frame_set(21)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.region_3d.view_perspective = 'CAMERA'
            view.overlay.show_overlays = False
            view.shading.color_type = 'MATERIAL'
            view.shading.show_cavity = True
dest = Path('prototypes/household/anatomy.blend').resolve()
dest.parent.mkdir(exist_ok=True, parents=True)
bpy.ops.wm.save_as_mainfile(filepath=str(dest), compress=True)
