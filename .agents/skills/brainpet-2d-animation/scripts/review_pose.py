"""Render selected BrainPet 2D poses in a separate Blender process. No scene save."""
import argparse
import sys
from math import radians
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

CAST = {"K": "Kaķis", "D": "Maple", "A": "Alekss", "M": "Mija"}
ANGLES = {"front": 0, "quarter": 40, "side": 90, "reverse": -90}


def options():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--frames", type=int, nargs="+", required=True, help="Global scene frames")
    p.add_argument("--actor", choices=CAST)
    p.add_argument("--views", nargs="+", choices=["shot", *ANGLES], default=["shot"])
    p.add_argument("--body", action="store_true", help="Full-body framing for the cat jump")
    p.add_argument("--planted", nargs="+", choices=["A", "M"],
                   help="Check both shoes of each named actor on the ground over the requested frame range")
    p.add_argument("--width", type=int, default=704)
    args = p.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    if set(args.views) - {"shot"} and not args.actor:
        p.error("Supply --actor when requesting isolated views")
    if args.width < 160:
        p.error("Preview width should be at least 160 pixels")
    return args


def check_feet(scene, actors, first, last):
    """Verify flat planted poses in the full-body rig. Floor z=0. Allow half an output pixel."""
    shoes = {}
    for actor in actors:
        for side in (-1, 1):
            name = f"{actor} · Foot{side}"
            foot = bpy.data.objects[name]
            sole, = (obj for obj in foot.children_recursive if obj.name.startswith("Outsole"))
            shoes[name] = sole
    anchors = {}
    for frame in range(first, last + 1):
        scene.frame_set(frame)
        tolerance = 0.5 * scene.camera.data.ortho_scale / scene.render.resolution_x
        for name, shoe in shoes.items():
            transform = shoe.matrix_world
            z = min((transform @ vertex.co).z for vertex in shoe.data.vertices)
            center = transform.translation
            anchor = anchors.setdefault(name, center)
            if abs(z) > tolerance or (center - anchor).length > tolerance:
                raise ValueError(f"{name}, frame {frame}: bottom {z:.2f}, drift {(center - anchor).length:.2f}")
    print(f"Checked {len(shoes)} planted shoes over frames {first}–{last}")


def review(args):
    scene = bpy.context.scene
    if min(args.frames) < scene.frame_start or max(args.frames) > scene.frame_end:
        raise ValueError("Requested frames outside this timeline")
    cast = dict(CAST, A="Alex", M="Mia") if scene.get("cafe_cast") else CAST
    if args.planted:
        check_feet(scene, args.planted, min(args.frames), max(args.frames))
    camera = scene.camera
    objects = bpy.data.objects
    output = args.out.resolve()
    output.mkdir(exist_ok=True, parents=True)
    # A separate, unkeyed camera keeps the authored shot and animation intact.
    check = camera.copy()
    check.data = camera.data.copy()
    check.animation_data_clear()
    check.data.animation_data_clear()
    scene.collection.objects.link(check)
    scene.render.image_settings.media_type = "IMAGE"
    scene.render.image_settings.file_format = "PNG"
    scene.render.resolution_percentage = 100
    height_ratio = scene.render.resolution_y / scene.render.resolution_x
    scene.render.resolution_x = args.width
    scene.render.resolution_y = round(args.width * height_ratio)
    scene.eevee.taa_render_samples = scene.cycles.samples = 8
    for view in dict.fromkeys(args.views):
        hidden = []
        wall = objects.get("Fons · siena")
        home = wall.matrix_world.copy() if wall else None
        if view != "shot":
            for identifier, label in cast.items():
                collection = bpy.data.collections.get(label)
                if identifier != args.actor and collection and not collection.hide_render:
                    collection.hide_render = True
                    hidden.append(collection)
        for frame in args.frames:
            scene.frame_set(frame)
            scene.camera = camera
            if view != "shot":
                root = objects[args.actor + " · pozīcija"]
                head = objects[args.actor + " · galva"]
                if abs(root.matrix_world.translation.x) > 1000:
                    raise ValueError(f"{args.actor} is offstage at {frame}")
                if args.body:
                    center = Vector((root.matrix_world.translation.x, 0, -6))
                    axes = root.matrix_world.to_quaternion().to_matrix().to_4x4()
                    width = 392
                else:
                    center = head.matrix_world.translation.copy()
                    center.z += 11 if args.actor == "K" else 0
                    axes = head.matrix_world.to_quaternion().to_matrix().to_4x4()
                    width = 225 if args.actor in ("D", "K") else 282
                rot = axes @ Matrix.Rotation(radians(-ANGLES[view]), 4, "Z")
                check.data.ortho_scale = width
                # Match the slight downward pitch of the jump shot to show
                # the contact shadow instead of the front rim of the floor.
                pitch = 86.9 if args.body else 90
                check.matrix_world = (Matrix.Translation(center) @ rot @
                                      Matrix.Rotation(radians(pitch), 4, "X") @
                                      Matrix.Translation((0, 0, 640)))
                if wall:
                    wall.matrix_world = Matrix.Translation(center) @ rot @ home
                scene.camera = check
            dest = output / f"{args.actor or 'all'}-{view}-{frame:04}.png"
            if dest.exists():
                raise FileExistsError(dest)
            scene.render.filepath = str(dest)
            bpy.ops.render.render(write_still=True)
        for collection in hidden:
            collection.hide_render = False
        if wall:
            wall.matrix_world = home


if __name__ == "__main__":
    review(options())
