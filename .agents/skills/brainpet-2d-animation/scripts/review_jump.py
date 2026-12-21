"""Measure the four planted paws and the rig in a BrainPet 2D Blender jump.

Run as a Blender script after opening the desired .blend. Never saves the scene.
"""
import argparse
import sys

import bpy
import numpy as np


def arguments():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--frames", nargs=2, type=int, default=(81, 144), metavar=("FIRST", "LAST"))
    parser.add_argument("--trace", action="store_true", help="Print all four clearances each frame")
    parser.add_argument("--tolerance", type=float, default=0.1, help="World units, about 0.34 px in this shot")
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    return parser.parse_args(argv)


def coords(obj):
    raw = np.empty(3 * len(obj.data.vertices), dtype=np.float32)
    obj.data.vertices.foreach_get("co", raw)
    return raw.reshape(-1, 3)


def transform(points, matrix):
    m = np.asarray(matrix)
    return points @ m[:3, :3].T + m[:3, 3]


def intervals(stamps):
    spans = []
    for frame in stamps:
        if spans and frame == spans[-1][1] + 1:
            spans[-1][1] = frame
        else:
            spans.append([frame, frame])
    return ", ".join(f"{a}-{b}" for a, b in spans) or "none"


def review(args):
    first, last = args.frames
    scene = bpy.context.scene
    if not scene.frame_start <= first < last <= scene.frame_end:
        raise ValueError("Check --frames against the Blender timeline")
    objects = bpy.data.objects
    rig = objects["K · Lēciens"]
    skin = objects["K · Lēciena ķermenis"]
    floor = objects["Fons · grīda"]
    legs = ["L.front", "R.front", "L.rear", "R.rear"]
    pads = {}
    base = coords(skin)
    for name in legs:
        group = skin.vertex_groups[name + ".paw"].index
        indices = [v.index for v in skin.data.vertices
                   if any(g.group == group and g.weight > 0.9999 for g in v.groups)]
        if len(indices) < 10:
            raise ValueError(f"No rigid pad found for {name}")
        pads[name] = np.asarray(indices)
    max_bone = max_shape = max_slide = 0.0
    contacts = {name: [] for name in legs}
    heights = []
    planted = {}
    for frame in range(first, last + 1):
        scene.frame_set(frame)
        graph = bpy.context.evaluated_depsgraph_get()
        if skin.hide_render or floor.hide_render:
            raise ValueError(f"Frame {frame} is outside the visible jump shot")
        ground = max(transform(np.asarray(floor.bound_box), floor.matrix_world)[:, 2])
        obj = skin.evaluated_get(graph)
        arm = rig.evaluated_get(graph)
        pts = transform(coords(obj), obj.matrix_world)
        if len(pts) != len(base) or not np.isfinite(pts).all():
            raise ValueError("This check requires the jump mesh with unchanged topology")
        clearance = []
        for name in legs:
            for suffix in [".1", ".2", ".paw"]:
                bone = arm.pose.bones[name + suffix]
                length = (arm.matrix_world.to_3x3() @ (bone.tail - bone.head)).length
                max_bone = max(max_bone, abs(length - bone.bone.length))
            pad = pts[pads[name]]
            # Measure the actual toe vertices in the bone's rest frame. This catches
            # deformation from shape keys or object scaling even with fixed bone lengths.
            matrix = arm.matrix_world @ bone.matrix @ bone.bone.matrix_local.inverted()
            err = transform(pad, matrix.inverted()) - base[pads[name]]
            max_shape = max(max_shape, np.linalg.norm(err, axis=1).max())
            h = pad[:, 2].min() - ground
            clearance.append(h)
            if abs(h) <= args.tolerance:
                contacts[name].append(frame)
                center = pad.mean(axis=0)[:2]
                anchor = planted.setdefault(name, center)
                max_slide = max(max_slide, np.linalg.norm(center - anchor))
            else:
                planted.pop(name, None)
        heights.append(clearance)
        if args.trace:
            print(frame, " ".join(f"{v:6.2f}" for v in clearance))
    for name in legs:
        print(name, "ground contact", intervals(contacts[name]))
    heights = np.asarray(heights)
    print(f"Maximum change in length {max_bone:.6f}, toe error {max_shape:.6f}, "
          f"planted drift {max_slide:.6f}, minimum clearance {heights.min():.6f}")
    if max(max_bone, max_shape, max_slide, -heights.min()) > args.tolerance:
        raise ValueError("Inspect the failing joint or support interval")
    if heights.min(axis=1).max() < args.tolerance or any(
        first not in v or last not in v for v in contacts.values()
    ):
        raise ValueError("Expected complete ground-to-ground hop with a flight phase")


if __name__ == "__main__":
    review(arguments())
