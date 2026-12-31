"""Rebuild Mija's four mobile sleeves against her existing skeleton and clips.

blender -b --factory-startup --python-exit-code 1 -P scripts/3d/fit-sleeves.py -- /tmp/mia.glb
"""
import argparse
import copy
from dataclasses import replace
import json
from pathlib import Path
import struct
import sys
import tempfile

import bpy

sys.path.insert(0, str(Path(__file__).parent))
from cafe_models import Model, OUTPUT
from household_motion import bind_limbs, joint_fold
from native_gltf import compact_buffer_views
from resident_sleeves import bind_sleeves
import sleeve_fit


def read(path):
    data = path.read_bytes()
    end = 20 + struct.unpack_from('<I', data, 12)[0]
    return json.loads(data[20:end]), bytearray(data[end+8:])


def cut(path):
    # Avoid rebuilding hair, hands, props or the animation timeline.
    model = Model(True, lite=True)
    bpy.ops.object.select_all(action='DESELECT')
    for layer in ('', 'Night '):
        for side in (-1, 1):
            piece = model.sleeve(side, layer, model.top_color(bool(layer)))
            bpy.context.view_layer.update()
            piece.data.transform(piece.matrix_local)
            piece.parent = None
            piece.matrix_basis.identity()
            piece.name = (f'Night Sleeve{side} surface.001' if layer else f'Sleeve{side}.001 surface')
            joint_fold(piece, model.rig[f'Forearm{side}'].location, False, True)
            for shape in piece.data.shape_keys.key_blocks:
                shape.value = 0
            piece.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(path), use_selection=True, export_animations=False,
                              export_format='GLB', export_vertex_color='ACTIVE', export_try_sparse_sk=False,
                              export_materials='NONE', export_texcoords=True)
    return read(path)


def sleeve_meshes(doc):
    return {n['name']: doc['meshes'][n['mesh']] for n in doc['nodes']
            if 'mesh' in n and n['name'].startswith(('Sleeve', 'Night Sleeve'))}


def streams(part):
    if 'indices' in part:
        yield part['indices']
    yield from part['attributes'].values()
    for target in part.get('targets', []):
        yield from target.values()


def check_layout(doc, original):
    # Index data may be shared between sleeves. A view used by anything
    # else cannot safely be replaced, even if its accessor is different.
    sleeves = {id(mesh) for mesh in original.values()}
    replace, keep = set(), set()
    for mesh in doc['meshes']:
        for part in mesh['primitives']:
            (replace if id(mesh) in sleeves else keep).update(streams(part))
    for animation in doc['animations']:
        for sampler in animation['samplers']:
            keep.update((sampler['input'], sampler['output']))
    keep.update(s['inverseBindMatrices'] for s in doc['skins'] if 'inverseBindMatrices' in s)
    views = {doc['accessors'][i]['bufferView'] for i in replace}
    shared = any(a.get('bufferView') in views for i, a in enumerate(doc['accessors']) if i not in replace)
    if keep & replace or shared or any(im.get('bufferView') in views for im in doc.get('images', [])):
        raise ValueError('Sleeves share data with another asset part. Use the full mobile export.')


def fit(doc, binary, cut_doc, cut_binary):
    # Bind in scratch space. Only replace the sleeve streams in the
    # destination, keeping every other accessor and the animation intact.
    work = copy.deepcopy(doc)
    buf = binary.copy()
    delta = len(work['accessors'])
    for a in cut_doc['accessors']:
        work['accessors'].append(dict(a, bufferView=a['bufferView'] + len(work['bufferViews'])))
    for v in cut_doc['bufferViews']:
        work['bufferViews'].append(dict(v, byteOffset=v.get('byteOffset', 0) + len(buf)))
    buf.extend(cut_binary)
    pieces = sleeve_meshes(cut_doc)
    original = sleeve_meshes(doc)
    if len(pieces) != 4 or pieces.keys() != original.keys():
        raise ValueError(f'Expected the four mobile sleeves, got {list(pieces)}')
    check_layout(doc, original)
    for key, mesh in sleeve_meshes(work).items():
        fresh = pieces[key]
        mesh.update(fresh)
        part, = mesh['primitives']
        part['indices'] += delta
        for group in [part['attributes'], *part['targets']]:
            for attr in group:
                group[attr] += delta
    bind_limbs(work, buf, True)
    bind_sleeves(work, buf)
    changed = {}
    for key, mesh in sleeve_meshes(work).items():
        old, = original[key]['primitives']
        new, = mesh['primitives']
        if mesh['extras']['targetNames'] != original[key]['extras']['targetNames']:
            raise ValueError(f'{key} shape key order changed')
        pairs = [(old['indices'], new['indices'])]
        for a, b in zip([old['attributes'], *old['targets']], [new['attributes'], *new['targets']], strict=True):
            if a.keys() != b.keys():
                raise ValueError(f'{key} layout changed {a.keys()} vs {b.keys()}')
            pairs.extend((a[k], b[k]) for k in a)
        for i, j in pairs:
            a = doc['accessors'][i]
            b = work['accessors'][j]
            v = work['bufferViews'][b['bufferView']]
            start = v.get('byteOffset', 0)
            raw = buf[start:start + v['byteLength']]
            index = a['bufferView']
            doc['accessors'][i] = dict(b, bufferView=index)
            if index in changed:
                if raw != changed[index]:
                    raise ValueError(f'{key} shared geometry differs, use full mobile export')
                continue
            changed[index] = raw
            doc['bufferViews'][index] = dict(v, byteOffset=len(binary))
            binary.extend(raw)
            binary.extend(bytes(-len(binary) % 4))
    doc['buffers'][0]['byteLength'] = len(binary)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--profile', type=Path, help='JSON overrides for DAY and/or NIGHT in this preview')
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    target = args.output.resolve()
    source = (OUTPUT / 'mia.glb').resolve()
    if target.suffix != '.glb' or Path('assets').resolve() in target.parents:
        parser.error('Write a preview .glb outside the live asset directory')
    if args.profile:
        settings = json.loads(args.profile.read_text())
        if not isinstance(settings, dict) or not settings or settings.keys() - {'DAY', 'NIGHT'}:
            parser.error('Expected an object containing DAY and/or NIGHT')
        # Both the Blender loft and the glTF corrective read this module.
        # Changes are confined to the current background Blender process.
        try:
            sleeve_fit.DAY = replace(sleeve_fit.DAY, **settings.get('DAY', {}))
            sleeve_fit.NIGHT = replace(sleeve_fit.NIGHT, **settings.get('NIGHT', {}))
        except (TypeError, ValueError) as error:
            parser.error(str(error))
    target.parent.mkdir(exist_ok=True, parents=True)
    with tempfile.TemporaryDirectory(dir=target.parent) as tmp:
        path = Path(tmp) / 'sleeves.glb'
        doc, binary = read(source)
        fit(doc, binary, *cut(path))
        header = json.dumps(doc, separators=(',', ':')).encode()
        header += b' ' * (-len(header) % 4)
        path.write_bytes(struct.pack('<4sIIII', b'glTF', 2, 28+len(header)+len(binary), len(header), 0x4e4f534a)
                         + header + struct.pack('<II', len(binary), 0x004e4942) + binary)
        compact_buffer_views(path)
        path.replace(target)
    print(f'Preview written to {target}')


if __name__ == '__main__':
    main()
