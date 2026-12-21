"""Batch rigid siblings in Blender's GLB export. Keep the original part
ranges for the offline collision and placement builders. Requires Blender's numpy.
"""
from collections import defaultdict
import json
from pathlib import Path
import re
import struct
import numpy as np


# Only these models have been checked for named parts used by native animation.
MODELS = re.compile(
    r'kitchenModern(?:Island|Counter|Sink|Fridge|WallCabinet)(?:Navy|White|Sage|Charcoal)'
    r'|plant(?:Small|A|B|E|Potted|Sunflower|Tall(?:Green|Pink|Blue|Purple))'
    r'|bedroomRug|livingShelving[AB]|shelfWood|kidsCottageBed|computerNewKeyboard'
    r'|winterTree|booksPile'
)


def group_name(name):
    # Keep movable handles, named supports, lighting and fridge contents addressable.
    # Quilt stitches share large geometry buffers; baking them duplicates ~0.5 MB.
    if name.startswith(('Quilt stitching', 'Fridge interior', 'Fridge door handle', 'Fridge food', 'Fridge juice',
                        'Wall backplate', 'Storage inner floor', 'Thick stone worktop',
                        'Interaction ', 'Leaf blade', 'Shelf.', 'Stored folded linen')):
        return None
    if name == 'Shelf':
        return None
    for prefix in ('Drawer tray', 'Storage interior', 'Fridge door', 'Fridge bottle',
                   'Leaf vein', 'Leaf midrib', 'Soil grain', 'Cotton fringe',
                   'Gilt title', 'Dowel cap', 'Brass handle', 'Cabinet handle'):
        if name.startswith(prefix):
            return prefix
    return 'fixed'


def batch_furniture(path, model_id):
    if not MODELS.fullmatch(model_id):
        return
    data = path.read_bytes()
    end = 20 + struct.unpack_from('<I', data, 12)[0]
    doc = json.loads(data[20:end])
    if doc.get('animations') or doc.get('skins') or doc.get('extras', {}).get('partRanges'):
        return
    nodes = doc['nodes']
    groups = defaultdict(list)
    order = {}

    def visit(i, parent):
        node = nodes[i]
        for child in node.get('children', []):
            visit(child, i)
        if 'mesh' not in node:
            return
        order[i] = len(order)
        primitives = doc['meshes'][node['mesh']]['primitives']
        kind = group_name(node['name'])
        if kind is None or 'children' in node or len(primitives) != 1 or 'matrix' in node:
            return
        p = primitives[0]
        attrs = tuple(sorted(p['attributes']))
        if (p.get('mode', 4) != 4 or 'indices' not in p or 'targets' in p
                or attrs not in [('NORMAL', 'POSITION'), ('NORMAL', 'POSITION', 'TEXCOORD_0')]
                or doc['materials'][p['material']].get('alphaMode', 'OPAQUE') != 'OPAQUE'):
            return
        groups[parent, kind, p['material'], attrs].append(i)

    for i in doc['scenes'][doc['scene']]['nodes']:
        visit(i, None)
    batches = [g for g in groups.values() if len(g) > 1]
    if not batches:
        return

    # Decode only indexed Blender triangle lists. Leave all unrelated streams untouched.
    accessors, views = doc['accessors'], doc['bufferViews']
    source = data[end + 8:]
    buffers = [source[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']] for v in views]

    def read(index):
        a = accessors[index]
        dtype = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}[a['componentType']]
        size = {'VEC3': 3, 'VEC2': 2, 'SCALAR': 1}[a['type']]
        assert 'sparse' not in a and 'byteStride' not in views[a['bufferView']]
        return np.frombuffer(buffers[a['bufferView']], dtype, a['count'] * size,
                             a.get('byteOffset', 0)).reshape(-1, size)

    def store(values, key):
        indices = key == 'indices'
        component = (5123 if values.max() <= 65535 else 5125) if indices else 5126
        stream = values.astype({5123: '<u2', 5125: '<u4', 5126: '<f4'}[component])
        assert np.isfinite(stream).all()
        a = dict(bufferView=len(views), componentType=component, count=len(values),
                 type={1: 'SCALAR', 2: 'VEC2', 3: 'VEC3'}[values.shape[1]])
        if key == 'POSITION':
            a.update(min=stream.min(axis=0).tolist(), max=stream.max(axis=0).tolist())
        buffers.append(stream.tobytes())
        views.append(dict(buffer=0, byteLength=stream.nbytes, target=34963 if indices else 34962))
        accessors.append(a)
        return len(accessors) - 1

    removed = set()
    ranges = {}
    for batch in batches:
        streams = defaultdict(list)
        count = 0
        parts = []
        for i in batch:
            node = nodes[i]
            p = doc['meshes'][node['mesh']]['primitives'][0]
            x, y, z, w = node.get('rotation', [0, 0, 0, 1])
            rotation = np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)],
                                 [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)],
                                 [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]])
            scale = np.array(node.get('scale', [1, 1, 1]))
            assert (scale > 0).all()
            pos = read(p['attributes']['POSITION'])
            streams['POSITION'].append((pos * scale) @ rotation.T + node.get('translation', [0, 0, 0]))
            normals = (read(p['attributes']['NORMAL']) / scale) @ rotation.T
            streams['NORMAL'].append(normals / np.maximum(1e-12, np.linalg.norm(normals, axis=1, keepdims=True)))
            if 'TEXCOORD_0' in p['attributes']:
                streams['TEXCOORD_0'].append(read(p['attributes']['TEXCOORD_0']))
            indices = read(p['indices']).astype(np.int64)
            assert len(indices) % 3 == 0 and indices.max() < len(pos)
            streams['indices'].append(indices + count)
            parts.append([order[i], node['name'], len(pos), len(indices) // 3])
            count += len(pos)
        first = nodes[batch[0]]
        ranges[first['name']] = parts
        attrs = {key: store(np.concatenate(values), key) for key, values in streams.items()}
        first['mesh'] = len(doc['meshes'])
        doc['meshes'].append(dict(name=first['name'], primitives=[
            dict(material=p['material'], indices=attrs.pop('indices'), attributes=attrs)]))
        for key in ('translation', 'rotation', 'scale'):
            first.pop(key, None)
        removed.update(batch[1:])

    # Remove dead references and their binary storage. A repeat export is idempotent.
    doc.setdefault('extras', {})['partRanges'] = ranges
    remap = {i: k for k, i in enumerate(i for i in range(len(nodes)) if i not in removed)}
    doc['nodes'] = [nodes[i] for i in remap]
    for node in doc['nodes']:
        if 'children' in node:
            node['children'] = [remap[i] for i in node['children'] if i in remap]
    for scene in doc['scenes']:
        scene['nodes'] = [remap[i] for i in scene['nodes'] if i in remap]

    def compact(key, refs):
        ids = {}
        for ref, field in refs:
            old = ref[field]
            ref[field] = ids.setdefault(old, len(ids))
        doc[key] = [doc[key][i] for i in ids]
        return ids

    compact('meshes', [(node, 'mesh') for node in doc['nodes'] if 'mesh' in node])
    refs = []
    for mesh in doc['meshes']:
        for p in mesh['primitives']:
            refs.extend((p['attributes'], key) for key in p['attributes'])
            refs.append((p, 'indices'))
    compact('accessors', refs)
    ids = compact('bufferViews', [(a, 'bufferView') for a in doc['accessors'] + doc.get('images', [])])
    binary = bytearray()
    for i in ids:
        views[i]['byteOffset'] = len(binary)
        binary.extend(buffers[i])
        binary.extend(b'\0' * (-len(binary) % 4))
    doc['buffers'][0]['byteLength'] = len(binary)
    encoded = json.dumps(doc, separators=(',', ':')).encode()
    encoded += b' ' * (-len(encoded) % 4)
    path.write_bytes(struct.pack('<4sIII4s', b'glTF', 2, 28 + len(encoded) + len(binary),
                                 len(encoded), b'JSON') + encoded +
                     struct.pack('<I4s', len(binary), b'BIN\0') + binary)
    return len(removed)


if __name__ == '__main__':
    from native_gltf import compact_buffer_views
    for path in sorted(Path('assets/3d/native').glob('*.glb')):
        saved = batch_furniture(path, path.stem)
        if saved:
            compact_buffer_views(path)
            print(path.stem, saved)
