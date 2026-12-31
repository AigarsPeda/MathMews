"""Check each coat at five poses per clip and through deep leg folds.

Run with Blender --background --python-exit-code 1 --python this-file.py.
The native-worklet recorders separately cover additive ear reactions/blends.
"""
from pathlib import Path
import json
import bpy
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
GAITS = json.loads((ROOT/'constants/cat-gaits.json').read_text())
for coat in ('orange', 'grey', 'white'):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    bpy.ops.import_scene.gltf(filepath=str(ROOT/'assets/3d/native'/f'cat-{coat}.glb'))
    arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
    body = next(o for o in bpy.context.scene.objects if o.name == 'Game cat skin')
    feet = ['L.front', 'R.front', 'L.rear', 'R.rear']
    sole_indices = []
    for foot in feet:
        groups = {g.index for g in body.vertex_groups
                  if g.name == foot+'.paw' or g.name.startswith(foot+'.D') and '.D1.' not in g.name}
        sole_indices.append([v.index for v in body.data.vertices
                             if sum(g.weight for g in v.groups if g.group in groups) > .5])
    support_heights = []
    head_group = body.vertex_groups['head'].index
    jaw = [v for v in body.data.vertices if v.co.y < -.78 and .98 <= v.co.z <= 1.18]
    assert jaw, 'Sample the lower face, where neck weights previously distorted the chin'
    assert all(sum(g.weight for g in v.groups if g.group == head_group) > .999 for v in jaw), (coat, 'chin must follow the skull')
    arm.animation_data.action = None
    for track in arm.animation_data.nla_tracks:
        for other in arm.animation_data.nla_tracks:
            other.mute = other != track
        strip = track.strips[0]
        resting = track.name.startswith(('restLoaf', 'restCrescent', 'restSide'))
        phases = [i/40 for i in range(41)] if resting and track.name.endswith(('Enter', 'Wake')) else (0, .25, .5, .75, 1)
        if track.name == 'featherChase':
            phases = sorted({*phases, .29, .48})
        if track.name.startswith(('jumpOn', 'jumpOff', 'hop')) or track.name in ('crawl', 'wash') or track.name in GAITS:
            phases = [i/60 for i in range(61)]
        for phase in phases:
            frame = strip.frame_start+(strip.frame_end-strip.frame_start)*phase
            bpy.context.scene.frame_set(int(frame), subframe=frame-int(frame))
            deps = bpy.context.evaluated_depsgraph_get()
            if track.name == 'featherChase' and phase in (.29, .48):
                swat, support = ('L', 'R') if phase == .29 else ('R', 'L')
                wrist = arm.matrix_world @ arm.pose.bones[swat+'.front.paw'].head
                planted = arm.matrix_world @ arm.pose.bones[support+'.front.paw'].head
                feathers = [o.evaluated_get(deps) for o in bpy.context.scene.objects if o.name.startswith('Chase feather')]
                gap = min((o.matrix_world @ v.co - wrist).length for o in feathers for v in o.data.vertices)
                assert wrist.z > .36 and planted.z < .14 and gap < .13, (coat, swat, 'mitten misses the feather', gap)
            evaluated = body.evaluated_get(deps)
            mesh = evaluated.to_mesh()
            points = np.empty(len(mesh.vertices)*3)
            mesh.vertices.foreach_get('co', points)
            points = points.reshape((-1, 3))
            if track.name in GAITS:
                gait = GAITS[track.name]
                for i, indices in enumerate(sole_indices):
                    contact = (phase-gait['offsets'][i]) % 1
                    if .03 < contact < gait['stance']-.03:
                        z = points[indices, 2].min()
                        support_heights.append(z)
                        assert -.01 < z < .015, (coat, track.name, phase, feet[i], 'loaded sole height', z)
            edges = np.empty(len(mesh.edges)*2, dtype=np.int32)
            mesh.edges.foreach_get('vertices', edges)
            edges = edges.reshape((-1, 2))
            assert np.isfinite(points).all(), (coat, track.name, phase, 'nonfinite skin')
            assert np.max(np.abs(points)) < 3.5, (coat, track.name, phase, 'exploded skin')
            longest = np.linalg.norm(points[edges[:, 0]]-points[edges[:, 1]], axis=1).max()
            assert longest < .35, (coat, track.name, phase, 'stretched seam', longest)
            if resting:
                assert points[:, 2].min() > -.01, (coat, track.name, phase, 'sleeping skin penetrates its support', points[:, 2].min())
            evaluated.to_mesh_clear()
    print('SKIN_CHECK', coat, len(arm.animation_data.nla_tracks), 'clips, 61 poses per jump/crawl/gait/wash, 41 per sleep entry/wake, skull-bound chin, sole height range', min(support_heights), max(support_heights), flush=True)
