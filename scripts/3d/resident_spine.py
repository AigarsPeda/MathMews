"""Secondary skin joints for the mobile residents, in glTF coordinates.

Keep the original end effectors and clip channels. The runtime fits the
intermediate vertebrae after contact IK and turns each eye in its own socket. Extra joints share the
rest frame of both outfits.
"""
import struct


def bind_posture(doc, binary, mia, eye_height):
    nodes = doc['nodes']
    by_name = {n['name']: i for i, n in enumerate(nodes)}
    suffix = '.001' if mia else ''

    def add(rows, kind, fmt='f'):
        blob = b''.join(struct.pack('<' + str(len(row)) + fmt, *row) for row in rows)
        views, attrs = doc['bufferViews'], doc['accessors']
        views.append(dict(buffer=0, byteOffset=len(binary), byteLength=len(blob)))
        binary.extend(blob)
        attrs.append(dict(bufferView=len(views)-1, componentType=5126 if fmt == 'f' else 5121,
                          count=len(rows), type=kind))
        return len(attrs)-1

    def bone(name, parent, offset):
        index = len(nodes)
        nodes[parent].setdefault('children', []).append(index)
        nodes.append(dict(name=name + suffix, translation=offset))
        return index

    def skin(root, joints, meshes, influence):
        # The mesh and the controls are expressed in the same root frame.
        inverse = [(1,0,0,0, 0,1,0,0, 0,0,1,0, -x,-y,-z,1) for _, (x,y,z) in joints]
        doc['skins'].append(dict(skeleton=root, joints=[i for i,_ in joints],
                                 inverseBindMatrices=add(inverse, 'MAT4')))
        slots = tuple(range(min(4, len(joints)))) + (0,) * (4-len(joints))
        for name in meshes:
            node = nodes[by_name[name]]
            node['skin'] = len(doc['skins'])-1
            for part in doc['meshes'][node['mesh']]['primitives']:
                attrs = part['attributes']
                pos = doc['accessors'][attrs['POSITION']]
                view = doc['bufferViews'][pos['bufferView']]
                start = view.get('byteOffset', 0) + pos.get('byteOffset', 0)
                material = doc['materials'][part['material']]['name'].split()[-1].split('.')[0]
                weights, indices = [], []
                for i in range(pos['count']):
                    x,y,z = struct.unpack_from('<3f', binary, start + i * view.get('byteStride',12))
                    row = influence(x, y, z, material)
                    if len(row) <= 4:
                        indices.append(slots)
                        weights.append(row)
                    else:
                        # Filament supports four joint weights per vertex.
                        used = [(j, w) for j, w in enumerate(row) if w > 0]
                        assert len(used) <= 4
                        used.extend([(0, 0)] * (4-len(used)))
                        indices.append([j for j, _ in used])
                        weights.append([w for _, w in used])
                attrs['JOINTS_0'] = add(indices, 'VEC4', 'B')
                attrs['WEIGHTS_0'] = add(weights, 'VEC4')

    def ramp(x):
        t = min(1, max(0, x))
        return t*t*(3-2*t)

    origin = (0,0,0)
    head = by_name['Head'+suffix]
    chest = by_name['Chest'+suffix]
    shirt = 'Pullover' if mia else 'Blazer'
    trunk = by_name[shirt]
    # The lower chain takes its direction from the pelvis, the upper
    # edge returns to the authored shoulder frame before the sleeve seam.
    lumbar = bone('Lumbar', trunk, (0,-110,0))
    thorax = bone('Thoracic', lumbar, (0,62,0))

    upper = bone('UpperRibs', trunk, (0,0,0))
    lower = bone('LowerRibs', thorax, (0,0,0))

    # In the shirt frame the clavicle starts at the sternum. Its child
    # rotates about the acromion. Scale both from the actual sleeve sockets.
    cage_joints = [(trunk,origin), (lumbar,(0,-110,0)), (thorax,(0,-48,0)),
                   (upper,origin), (lower,(0,-48,0))]
    sockets = {}
    for side in (-1, 1):
        sleeve = nodes[by_name['Sleeve'+str(side)+suffix]]['translation']
        x,y,z = [a-b for a,b in zip(sleeve, nodes[trunk]['translation'])]
        scale = abs(x)/46
        # Fit the rotation centres under the thinner of the two shoulder
        # seams. The authored sleeve socket is at the top of the sleeve.
        seam = 4 if mia else 7
        sc = (x - side*39*scale, y + 4*scale - seam, z + 8*scale)
        link = (side*35*scale, 5*scale, -11*scale)
        ac = tuple(a+b for a,b in zip(sc,link))
        clavicle = bone('Clavicle'+str(side), trunk, sc)
        blade = bone('Scapula'+str(side), clavicle, link)
        sockets[side] = (y,scale)
        cage_joints.extend([(clavicle,sc), (blade,ac)])

    def torso_weights(x, y, z, material):
        middle = ramp((y + 122) / 66)
        top = ramp((y + 56) / 53)
        cage = ramp((y + 112) / 42) * ramp((-y + 5) / 34) * ramp((61-abs(x)) / 18)
        row = [top*(1-cage), 1-middle, (middle-top)*(1-cage), top*cage, (middle-top)*cage, 0,0,0,0]
        side = -1 if x < 0 else 1
        height, scale = sockets[side]
        # Fade out before the midline, lapel, collar and lower ribs. Toward
        # the back, allow cloth to slide over the medial edge of the blade.
        outer = ramp((abs(x)/scale-15)/25)
        crest = ramp(((y-height)/scale + 44)/38)
        back = z < 0
        amount = outer * (0.32*crest + 0.11*ramp((y+54)/32)*(1-crest) if back else 0.44*crest)
        if amount > 0:
            # At the sleeve seam use a single breathing control so that
            # the spine, respiration and shoulder all fit in four slots.
            if row[3] and row[4]:
                keep, merge = (3,4) if top > 0.5 else (4,3)
                row[keep] += row[merge]
                row[merge] = 0
            row = [w*(1-amount) for w in row]
            row[(5 if side<0 else 7) + int(back)] = amount
        return row

    skin(trunk, cage_joints, [shirt+' surface', 'Night '+shirt+' surface'], torso_weights)

    base = 136 if mia else 174
    apex = nodes[head]['translation'][1]
    span = apex - base
    lower = bone('Cervical', chest, (0,base,0))
    upper = bone('Atlas', lower, (0,span*0.72,0))

    def neck_weights(x, y, z, material):
        h = (y-base)/span
        lo, hi, skull = ramp((h+0.12)/0.38), ramp((h-0.18)/0.57), ramp((h-0.68)/0.52)
        return (1-lo, lo-hi, hi-skull, skull)

    skin(chest, [(chest,origin), (lower,(0,base,0)), (upper,(0,base+span*0.72,0)), (head,(0,apex,0))],
         ['Chest'+suffix+' surface', 'Night Chest surface'+suffix], neck_weights)

    # Portrait.socket in cafe_heads.py. Eyelashes follow the lids, not the iris.
    eyes = [(head,origin)]
    for sign in (-1, 1):
        centre = (sign*12.1*eye_height/18, eye_height, (19.4 if mia else 19)*eye_height/18)
        eyes.append((bone('Eye'+str(sign), head, centre), centre))

    def eye_weights(x, y, z, material):
        if material not in ('eye', 'glint'):
            return (1,0,0,0)
        return (0,1,0,0) if x < 0 else (0,0,1,0)

    skin(head, eyes, ['Night Eyes surface'+suffix], eye_weights)

    jaw = (0, 12, 0)

    def jaw_weights(x, y, z, material):
        # The upper lip and teeth stay on the skull. The chin follows the
        # lower lip, fading out before the ears and the back of the neck.
        lip = -4.54 if mia else -11.15
        w = ramp((lip+1-y)/6) * ramp((z+4)/26) if material == 'skin' else 0
        return (1-w, w, 0, 0)

    skin(head, [(head,origin), (bone('Mandible',head,jaw),jaw)],
         ['Head'+suffix+' surface', 'Night Head surface'+suffix], jaw_weights)

    for side in (-1, 1):
        name = 'Foot'+str(side)
        ankle = by_name[name+suffix]
        joints = [(ankle, origin)]
        for label, pivot in [('Arch',(0,-18,14)), ('Hallux',(0,-18,31)), ('Toes',(0,-18,28))]:
            joints.append((bone(label+str(side), ankle, pivot), pivot))

        def sole_weights(x, y, z, material):
            front = ramp((z-16)/21)
            medial = ramp((6-side*x)/12)
            arch = (1-front)*ramp((z+3)/18)
            return (1-front-arch, arch, front*medial, front*(1-medial))

        skin(ankle, joints, [name+suffix+' surface', 'Night '+name+' surface'+suffix], sole_weights)
