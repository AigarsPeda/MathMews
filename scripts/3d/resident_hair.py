"""One secondary control for the loose ends of the mobile haircut."""
import struct


def bind_hair(doc, binary, mia):
    suffix = '.001' if mia else ''
    nodes = doc['nodes']
    by_name = {n['name']: i for i, n in enumerate(nodes)}
    if 'HairTips' + suffix in by_name:
        return

    def replace(index, blob, count):
        # The compacted export can share storage across materials. Detach
        # only this view, without changing unrelated vertex data.
        a = doc['accessors'][index]
        view = doc['bufferViews'][a['bufferView']]
        assert not a.get('byteOffset') and not view.get('byteStride')
        view.update(byteOffset=len(binary), byteLength=len(blob))
        a['count'] = count
        binary.extend(blob)

    def smooth(x):
        t = max(0, min(1, x))
        return t*t*(3-2*t)

    head = by_name['Head' + suffix]
    meshes = [nodes[by_name[key]] for key in ('Head' + suffix + ' surface', 'Night Head surface' + suffix)]
    assert meshes[0]['skin'] == meshes[1]['skin']
    skin = doc['skins'][meshes[0]['skin']]
    assert skin['joints'] == [head, by_name['Mandible' + suffix]]
    nodes[head]['children'].append(len(nodes))
    skin['joints'].append(len(nodes))
    nodes.append(dict(name='HairTips' + suffix, translation=[0, 15, -9]))
    index = skin['inverseBindMatrices']
    view = doc['bufferViews'][doc['accessors'][index]['bufferView']]
    start = view.get('byteOffset', 0)
    assert view['byteLength'] == 128
    matrix = struct.pack('<16f', 1,0,0,0, 0,1,0,0, 0,0,1,0, 0,-15,9,1)
    replace(index, binary[start:start+128] + matrix, 3)

    for node in meshes:
        for part in doc['meshes'][node['mesh']]['primitives']:
            if not doc['materials'][part['material']]['name'].split('.')[0].endswith(' hair'):
                continue
            attrs = part['attributes']
            a = doc['accessors'][attrs['POSITION']]
            view = doc['bufferViews'][a['bufferView']]
            offset = view.get('byteOffset', 0) + a.get('byteOffset', 0)
            joints, weights = bytearray(), bytearray()
            for i in range(a['count']):
                x, y, z = struct.unpack_from('<3f', binary, offset + i*view.get('byteStride',12))
                # Pin the scalp, the eyebrows and the hair beneath the hat.
                # His close crop has much less free length than her bob.
                loose = smooth((17-y)/28) * smooth((-z-2)/13) if mia else .24*smooth((11-y)/15)*smooth((-z-10)/14)
                joints.extend((0, 2, 0, 0))
                weights.extend(struct.pack('<4f', 1-loose, loose, 0, 0))
            replace(attrs['JOINTS_0'], joints, a['count'])
            replace(attrs['WEIGHTS_0'], weights, a['count'])
