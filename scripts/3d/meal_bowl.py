"""Close-up food for the four placed bowls. All distances are bowl-local."""
import json
import math
from pathlib import Path

import bpy
from mathutils import Euler, Vector

from cat_acting import MOUTHFULS, meal_motion

LEVELS = json.loads((Path(__file__).resolve().parents[2]/'constants/cat-meal.json').read_text())['bowlLevels']
TOAST = ('CE7239', '9D4D2B', 'EF9B4D', 'B85B36', 'DC8641', '89432A')
FISH = [(1, 0), (.83, .32), (.49, .52), (.1, .56), (-.28, .44), (-.57, .19),
        (-.92, .47), (-1, .4), (-.9, 0), (-1, -.4), (-.92, -.47), (-.57, -.19),
        (-.28, -.44), (.1, -.56), (.49, -.52), (.83, -.32)]


def glaze_material(art):
    mat = art['material']('Baked biscuit colours', 'FFFFFF', .84)
    if not mat.node_tree.nodes.get('Biscuit tint'):
        tint = mat.node_tree.nodes.new('ShaderNodeVertexColor')
        tint.name = 'Biscuit tint'
        tint.layer_name = 'Tint'
        mat.node_tree.links.new(tint.outputs['Color'], mat.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    return mat


class Batch:
    """One draw per moving group, with toasted edges baked into vertex colours."""
    def __init__(self):
        self.vertices, self.faces, self.colours = [], [], []

    def biscuit(self, center, size, rotation, kind, color):
        turns = Euler(rotation).to_matrix()
        rgb = [int(color[j:j+2], 16)/255 for j in (0, 2, 4)]
        outline = []
        for j in range(12):
            a = math.tau*j/12
            r = 1+.14*math.cos(3*a) if kind == 'triangle' else 1
            outline.append((r*math.cos(a), r*math.sin(a)))
        if kind == 'fish':
            outline = FISH
        # The inner bevel turns down into the hole of a little biscuit ring.
        profile = [(.72,-1,.49), (.98,-.52,.62), (1,.45,.87), (.79,.93,1.04)]
        if kind == 'ring':
            profile += [(.52,.96,1.08), (.36,.53,.74), (.36,-.65,.43), (.52,-1,.44)]
        else:
            profile += [(.49,1,1.09)]
        count, start = len(outline), len(self.vertices)
        for radius, z, tint in profile:
            for j, (x, y) in enumerate(outline):
                local = Vector((x*size[0]*radius, y*size[1]*radius, z*size[2]))
                self.vertices.append(turns @ local + Vector(center))
                tone = tint*(1+.045*math.sin(5.3*j+rotation[2]))
                self.colours.append([min(1, v*tone) for v in rgb]+[1])
        last = start + (len(profile)-1)*count
        for row in range(len(profile) if kind == 'ring' else len(profile)-1):
            lower = start+row*count
            upper = start+(row+1)%len(profile)*count
            for i in range(count):
                j = (i+1)%count
                self.faces.append((lower+i, lower+j, upper+j, upper+i))
        if kind != 'ring':
            self.faces.extend([tuple(reversed(range(start, start+count))), tuple(range(last, last+count))])

    def mesh(self, name, material):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.vertices, [], self.faces)
        mesh.materials.append(material)
        tint = mesh.color_attributes.new(name='Tint', type='BYTE_COLOR', domain='POINT')
        for sample, color in zip(tint.data, self.colours):
            sample.color_srgb = color
        for face in mesh.polygons:
            face.use_smooth = True
        mesh.update()
        return mesh


def fill_bowl(objects, root, art):
    material = glaze_material(art)
    food = next(o for o in objects if o.name == 'Food')
    # A cream ceramic well with a paw print revealed by the last bite.
    well = Batch()
    well.biscuit((0,0,0), (.254,.254,.005), (0,0,0), 'disc', 'FFEDD4')
    for x, y, radius in [(0,-.028,.051), (-.06,.009,.019), (-.025,.046,.021),
                         (.025,.046,.021), (.06,.009,.019)]:
        well.biscuit((x,y,.005), (radius,.83*radius,.001), (0,0,math.pi/4), 'disc', 'CD8961')
    lining = bpy.data.objects.new('Bowl lining', well.mesh('Paw print glaze', material))
    bpy.context.collection.objects.link(lining)
    lining.parent, lining.location.z = root, .138
    objects.append(lining)
    # The lowest layer is visible between bites. Each ring is split into
    # staggered mouthfuls so the biscuits above it always have support.
    layers = [
        (4, 0, 1, 0, .046), (4, .094, 6, 0, .045),
        (3, .187, 13, .16, .043), (2, .15, 11, .33, .045),
        (1, .078, 5, .61, .045), (0, 0, 1, 0, .060),
        (0, .104, 6, .18, .042),
    ]
    groups = {}
    for bite, radius, count, offset, size in layers:
        for i in range(count):
            angle = offset + math.tau*i/count
            seed = i+count*3+bite
            kind = 'fish' if count == 1 or seed % 9 == 0 else 'triangle' if seed % 3 else 'ring'
            width = size*(1.14 if kind == 'fish' else .94+.07*math.sin(seed))
            color = 'FFBE62' if kind == 'fish' else TOAST[seed % len(TOAST)]
            height = .021 if bite > 2 else .024
            # Keep the outer ring below the crest of the mound.
            z = LEVELS[bite]-height-.006*(1+math.sin(2.4*seed))
            if bite == 0 and radius:
                z -= .006
            batch = groups.setdefault((bite, i%3), Batch())
            batch.biscuit((radius*math.cos(angle), radius*math.sin(angle), z-.14),
                          (width, size*.93, height), (.18*math.cos(seed), .19*math.sin(seed),
                           angle+1.4*math.sin(3.2*seed)), kind, color)

    for (bite, delay), batch in groups.items():
        mesh = batch.mesh('Toasted kibble', material)
        if (bite, delay) == (4, 0):
            piece = food
            piece.modifiers.clear()
            piece.data = mesh
        else:
            piece = bpy.data.objects.new('Bowl kibble', mesh)
            bpy.context.collection.objects.link(piece)
            piece.parent = root
            objects.append(piece)
        piece.location.z = .14
        piece['mouthful'] = bite
        piece['delay'] = delay


def pose_portion(parts, t, refill, smooth):
    bite, chew, eaten = meal_motion(t)
    # The bowl settles under its own weight. Only the loose biscuits tumble.
    angle = .021*bite-.007*chew
    for part in parts:
        if 'rest_height' not in part:
            part['rest_height'] = part.location.z
        z = part['rest_height']
        roll = 0
        if 'mouthful' in part:
            index, delay = part['mouthful'], part['delay']
            phase = len(LEVELS)*eaten - index
            taken = smooth((phase-.12*delay)/.76)*(1-refill)
            portion = 1-taken
            part.scale = (portion, portion, portion)
            loose = (index < 3)*chew*portion
            z += .009*loose
            roll = .052*math.cos(index+delay*2)*loose
        part.rotation_euler = (angle, 0, roll)
        part.location = (.021*bite, -z*math.sin(angle), z*math.cos(angle)+.35*abs(math.sin(angle)))


def spilled_biscuits(art):
    material = glaze_material(art)
    pieces = []
    for i in range(8):
        batch = Batch()
        batch.biscuit((0,0,0), (1,1,1), (0,0,0), 'ring' if i in (0,4) else 'triangle', TOAST[i%len(TOAST)])
        piece = bpy.data.objects.new(f'Spilled kibble {i+1}', batch.mesh('Loose biscuit', material))
        bpy.context.collection.objects.link(piece)
        pieces.append(piece)
    return pieces


def pose_spill(pieces, t, smooth):
    # One biscuit and a few much smaller crumbs at each of the middle bites.
    # Different speeds and landing distances break up the ring around the dish.
    for i, piece in enumerate(pieces):
        delay = i % 3
        age = t - MOUTHFULS[1+i//3] - .007*delay
        duration = .084+.009*math.sin(5*i)
        flight = max(0, min(1, age/duration))
        bounce = max(0, min(1, (age-duration)/.044))
        angle = (-1.84, -2.13, -.88, -.36, -.58, -1.72, -2.65, -2.4)[i]
        radius = .16+(.32+.066*math.sin(i*3.7))*flight+.045*bounce
        size = (.032, .015, .011)[delay]
        height = size*.67
        z = .21*(1-flight)+height*flight+(.254+.015*math.cos(i))*4*flight*(1-flight)
        piece.location = (radius*math.cos(angle), radius*math.sin(angle), z+.037*math.sin(math.pi*bounce))
        amount = smooth(age/.009)
        if delay:
            amount *= 1-smooth((age-.15)/.067)
        piece.scale = (size*amount, size*.89*amount, height*amount)
        piece.rotation_euler = (math.pi*(flight+bounce), math.pi*flight, angle+2*flight+.5*bounce)
