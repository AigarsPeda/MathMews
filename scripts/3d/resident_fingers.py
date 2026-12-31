"""Bind a wrist-local 15-joint hand. Retain the authored contact shapes as soft-tissue correctives."""
import json
import math
from pathlib import Path
import numpy as np

DIGITS = json.loads((Path(__file__).resolve().parents[2] / 'constants/household-fingers.json').read_text())


def chains(side):
    # Same centre lines as CafePerson.hand, mapped to glTF. The first
    # hinge sits in the knuckle, distal to the web between adjacent digits.
    paths = []
    for i, length in enumerate((13.6, 15.8, 14.4, 10.8)):
        d, fan, curl = 7.5 - 5.05*i, (1.1, .3, -.4, -1.3)[i], (.55, .8, 1, 1.2)[i]
        paths.append([[.9, -5.8, d], [1.7-.9*curl, -6-length*.42, d+fan*.6],
                      [.9-2.6*curl, -5.6-length*.8, d+fan], [.2-4*curl, -4.9-length, d+fan]])
    paths.append([[-1, 7, 4.6], [-3, 2.5, 8.8], [-5, -3, 11.6], [-6.4, -8.6, 11.9]])
    return np.array(paths)*[1.1*side, 1.1, 1.1]


def influences(vertices, paths):
    # Blend adjacent chains across the web, and adjacent phalanges
    # around a hinge. Keep the four strongest weights supported by glTF.
    scores, weights = [], []
    for d, path in enumerate(paths):
        v = vertices[:, None, :] - path[:-1]
        delta = np.diff(path, axis=0)
        t = np.sum(v*delta, axis=2)/np.sum(delta**2, axis=1)
        nearest = v - np.clip(t, 0, 1)[:, :, None]*delta
        dist = np.min(np.sum(nearest**2, axis=2), axis=1)
        scores.append(-dist/3.5)
        u = np.clip(.5 + t*np.linalg.norm(delta, axis=1)/5, 0, 1)
        if d == 4:
            # Release the thenar pad gradually from the palm.
            u[:, 0] *= np.clip((-vertices[:, 0]*np.sign(-path[0, 0])+1)/4, 0, 1)
        u = np.minimum.accumulate(u*u*(3-2*u), axis=1)
        weights.append(np.column_stack([1-u[:,0], u[:,0]-u[:,1], u[:,1]-u[:,2], u[:,2]]))
    scores = np.stack(scores, axis=1)
    share = np.exp(scores - scores.max(axis=1, keepdims=True))
    w = np.stack(weights, axis=1)*share[:, :, None]
    w = np.column_stack([w[:,:,0].sum(axis=1), w[:,:,1:].reshape(len(vertices), -1)])
    slots = np.argsort(-w, axis=1)[:, :4]
    values = np.take_along_axis(w, slots, axis=1)
    return slots, values / values.sum(axis=1, keepdims=True)


def pose(paths, side, key):
    # Affine skin transforms about the wrist-space pivots, after inverse bind.
    transforms = [np.eye(4)]
    for digit, path in zip(DIGITS, paths):
        parent = np.eye(4)
        for degrees, pivot in zip(digit[key], path):
            a = math.radians(-side*degrees)
            c, s = math.cos(a), math.sin(a)
            m = np.eye(4)
            if digit['digit'] == 'Thumb':
                # The thumb sweeps across the palm, about a different
                # axis from the other digits. Mirror rotation at the wrist.
                m[1:,1:] = [[c, side*s, 0], [-side*s, c, 0], [0,0,1]]
            else:
                m[:2,:2] = [[c, -s], [s, c]]
            m[:3,3] = pivot - m[:3,:3] @ pivot
            parent = parent @ m
            transforms.append(parent)
    return np.array(transforms)


def bind_fingers(doc, binary, mia):
    nodes = doc['nodes']
    by_name = {n['name']: i for i,n in enumerate(nodes)}
    suffix = '.001' if mia else ''

    def add(data, kind, byte=False):
        blob = np.asarray(data, dtype='u1' if byte else '<f4').tobytes()
        doc['bufferViews'].append(dict(buffer=0, byteOffset=len(binary), byteLength=len(blob)))
        binary.extend(blob)
        doc['accessors'].append(dict(bufferView=len(doc['bufferViews'])-1, componentType=5121 if byte else 5126,
                                     count=len(data), type=kind))
        return len(doc['accessors'])-1

    def vectors(index):
        a = doc['accessors'][index]
        view = doc['bufferViews'][a['bufferView']]
        assert a['componentType'] == 5126 and a['type'] == 'VEC3' and 'sparse' not in a
        return np.ndarray((a['count'], 3), '<f4', binary, view.get('byteOffset', 0) + a.get('byteOffset', 0),
                          strides=(view.get('byteStride', 12), 4))

    for side, wrist in [(-1, 'Palm-1'), (1, 'Cup')]:
        root = by_name[wrist+suffix]
        surface = nodes[by_name[wrist+suffix+' surface']]
        assert 'skin' not in surface
        paths = chains(side)
        joints = [root]
        inverse = [np.eye(4)]
        for digit, path in zip(DIGITS, paths):
            parent, origin = root, np.zeros(3)
            for name, pivot in zip(digit['joints'], path):
                index = len(nodes)
                nodes.append(dict(name=digit['digit']+name+str(side)+suffix, translation=(pivot-origin).tolist()))
                nodes[parent].setdefault('children', []).append(index)
                joints.append(index)
                m = np.eye(4)
                m[3, :3] = -pivot
                inverse.append(m)
                origin, parent = pivot, index
        surface['skin'] = len(doc['skins'])
        doc['skins'].append(dict(skeleton=root, joints=joints, inverseBindMatrices=add(inverse,'MAT4')))
        mesh = doc['meshes'][surface['mesh']]
        assert mesh['extras']['targetNames'] == ['Grip', 'Pinch']
        for part in mesh['primitives']:
            attrs = part['attributes']
            slots, weights = influences(vectors(attrs['POSITION']).copy(), paths)
            attrs['JOINTS_0'] = add(slots, 'VEC4', True)
            attrs['WEIGHTS_0'] = add(weights, 'VEC4')
            # The original arc collapsed the pad to a flat strip. Retain
            # the authored opposition of the thumb and sideways gathering
            # of the other digits, but let bones carry fingertip thickness.
            thumb = np.sum(weights * (slots >= 13), axis=1)[:,None]
            for target, key in zip(part['targets'], ('grip', 'pinch')):
                matrix = (pose(paths, side, key)[slots]*weights[:,:,None,None]).sum(axis=1)
                for attr in ('POSITION', 'NORMAL'):
                    base = vectors(attrs[attr])
                    delta = vectors(target[attr])
                    desired = base + delta
                    rhs = desired - matrix[:,:3,3] if attr == 'POSITION' else desired
                    rigid = np.einsum('ijk,ik->ij',matrix[:,:3,:3],base)
                    blend = (.18 + .78*thumb) if attr == 'POSITION' else (.10+.80*thumb)
                    correction = blend*(rhs-rigid)
                    if attr == 'POSITION':
                        correction[:,2] = (rhs-rigid)[:,2]
                    delta[:] = np.linalg.solve(matrix[:,:3,:3], correction[:,:,None])[:,:,0]
                    if attr == 'POSITION':
                        doc['accessors'][target[attr]].update(min=delta.min(axis=0).tolist(), max=delta.max(axis=0).tolist())
                    del base, delta


def bind_wrist_seams(doc, binary, mia):
    """Keep the proximal end of a waving hand inside its stationary cuff."""
    nodes = doc['nodes']
    by_name = {n['name']: i for i, n in enumerate(nodes)}
    suffix = '.001' if mia else ''

    def rows(index, width, dtype='<f4'):
        a = doc['accessors'][index]
        view = doc['bufferViews'][a['bufferView']]
        size = np.dtype(dtype).itemsize
        offset = view.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.ndarray((a['count'], width), dtype, binary, offset,
                          strides=(view.get('byteStride', width * size), size))

    for side, wrist in [(-1, 'Palm-1'), (1, 'Cup')]:
        root = nodes[by_name[wrist + suffix]]
        surface = nodes[by_name[wrist + suffix + ' surface']]
        skin = doc['skins'][surface['skin']]
        forearm = by_name['Forearm' + str(side) + suffix]
        if forearm in skin['joints']:
            continue
        if mia:
            # The mobile wrist has a longer web at the base of the palm.
            # Seat her bangle around the narrow section just above the cuff.
            forearm_mesh = nodes[by_name['Forearm' + str(side) + suffix + ' surface']]
            for part in doc['meshes'][forearm_mesh['mesh']]['primitives']:
                if not doc['materials'][part['material']]['name'].endswith(' metal'):
                    continue
                attr = part['attributes']['POSITION']
                ring = rows(attr, 3)
                centre = np.asarray(root['translation'])
                scale = np.array([1.093, 1, 1.158])
                ring[:] = centre + (ring-centre)*scale + [0, 1.76, 1.22]
                doc['accessors'][attr].update(min=ring.min(0).tolist(), max=ring.max(0).tolist())
                normal = rows(part['attributes']['NORMAL'], 3)
                normal /= scale
                normal /= np.linalg.norm(normal, axis=1, keepdims=True)
                del normal
                del ring
        slot = len(skin['joints'])
        skin['joints'].append(forearm)
        skin['skeleton'] = forearm
        # The mesh is expressed at the wrist. Its rest translation takes
        # points into forearm space when bending the hand independently.
        inv = doc['accessors'][skin['inverseBindMatrices']]
        anchor = np.eye(4, dtype='<f4')
        anchor[3, :3] = root['translation']
        data = rows(skin['inverseBindMatrices'], 16).tobytes() + anchor.tobytes()
        doc['bufferViews'][inv['bufferView']] = dict(buffer=0, byteOffset=len(binary), byteLength=len(data))
        inv.update(count=slot + 1, byteOffset=0)
        binary.extend(data)
        for part in doc['meshes'][surface['mesh']]['primitives']:
            a = part['attributes']
            height = rows(a['POSITION'], 3)[:, 1]
            if mia:
                # The palm flares out past the bracelet. Taper only the
                # transition into the wrist, leaving fingertips and grip
                # surfaces below the crease at their authored positions.
                points = rows(a['POSITION'], 3)
                base = np.clip(height / 7, 0, 1)
                end = np.clip((16-height) / 7, 0, 1)
                start = base*base*(3-2*base)
                finish = end*end*(3-2*end)
                taper = 1 - .156*start*finish
                slope = -.156*6/7 * (base*(1-base)*finish - start*end*(1-end))
                normal = rows(a['NORMAL'], 3)
                normal[:, 2] /= taper
                normal[:, 1] -= normal[:, 2] * points[:, 2] * slope
                points[:, 2] *= taper
                normal /= np.linalg.norm(normal, axis=1, keepdims=True)
                doc['accessors'][a['POSITION']].update(min=points.min(0).tolist(), max=points.max(0).tolist())
                del points, normal
            t = np.clip((height - 1) / 7 if mia else (height - 4) / 8, 0, 1)
            t = t*t*(3-2*t)
            slots = rows(a['JOINTS_0'], 4, 'u1')
            weights = rows(a['WEIGHTS_0'], 4)
            affected = t > 0
            weights[affected, :3] *= (1 - t[affected, None])
            slots[affected, 3] = slot
            weights[affected, 3] = t[affected]
            weights[affected] /= weights[affected].sum(axis=1, keepdims=True)
            del slots, weights, height
