"""Render the four-room navigation illustration. Labels and the cat are live UI."""
from pathlib import Path
import math
import sys

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import render_assets as art
from interior_details import project
from room_finishes import texture_material, timber

box = art.box


def furnish(model, x, y, scale=1, angle=0, z=0):
    _, root = art.build_item({'id': model})
    root.location = (x, y, z)
    root.scale = (scale,) * 3
    root.rotation_euler.z = math.radians(angle)


def wall(x, y, width, depth, height=.63):
    box('Painted wall', (x, y, height / 2), (width, depth, height), 'D7AF8B', .038)
    box('Painted wall cap', (x, y, height), (width + .018, depth + .018, .096), 'FFF3DA', .03)


def apartment():
    box('Base', (0, 0, -.19), (10.29, 10.29, .32), 'AC734B', .1)
    y, x = np.indices((1024, 1024))
    pixels, height = timber(x, y, 40, np.random.default_rng(42), 'EFD0A8', 'CC9269')
    floor = box('Shared oak', (0, 0, -.05), (10.17, 10.17, .1),
                texture_material('Oak', pixels, height, .68), .02)
    project(floor)
    # The bathroom changes to glazed tiles at its two thresholds.
    for i in range(8):
        for j in range(8):
            box('Tile', ((i + .5) * .625, (j + .5) * .625, .005), (.623, .623, .02),
                '9BCAC5' if (i + j) % 2 else 'D0E6D8', .008)
    for x in (-5, 5):
        wall(x, 0, .24, 10.24)
    wall(0, 5, 9.77, .24)
    wall(0, -5, 9.77, .24, .33)
    # Four doorways around the centre pier let the same floor continue through.
    for side in (-1, 1):
        wall(side * 3.42, 0, 2.95, .20)
        wall(0, side * 3.42, .20, 2.95)
        for t in (.73, 1.94):
            wall(t * side, 0, .10, .25, .65)
            wall(0, t * side, .25, .10, .65)
    wall(0, 0, .20, 1.46)
    for side in (-1, 1):
        wall(side * .41, 0, .63, .20)

    furnish('bedroomRug', -2.76, 2.82, 1.75)
    furnish('bedroomBedRose', -2.75, 3.13, 1.41, z=.065)
    furnish('bedroomNightstand', -4.38, 4.40)
    furnish('bedroomFloorLamp', -1.02, 4.15)
    furnish('plantPotted', -4.35, 1.00, .82)
    furnish('bedroomSlippers', -1.00, 2.57, .90, -15)

    furnish('bathroomBathClawfootCream', 2.22, 3.78, 1.42, z=.015)
    furnish('bathroomDuck', 2.80, 3.65, .71, -50, .91)
    furnish('bathroomDoubleVanity', 4.21, 2.02, 1.17, -90, .015)
    furnish('bathroomBathCarpet', 2.07, 2.05, 1.05, z=.015)
    furnish('plantPotted', 4.35, 4.31, .88)
    furnish('bathroomLaundryHamper', .72, .72, 1.06, z=.015)

    furnish('carpetRound', -2.47, -2.36, 1.90)
    furnish('sofaA', -3.38, -.91, 1.14)
    furnish('plantPotted', -4.18, -3.96, 1.07)
    furnish('lampFloorTripod', -4.36, -2.10, .89)
    furnish('livingTable', -2.51, -2.64, .72, -8, .14)
    furnish('booksPile', -2.74, -2.66, .41, -21, .91)
    furnish('chairRockingOak', -.87, -3.07, 1.03, 144)

    furnish('kitchenModernSinkSage', 2.69, -.77, .78)
    furnish('kitchenRange', 4.15, -.75, 1.07)
    furnish('kitchenFridge', 4.26, -2.04, 1.04, -90)
    furnish('kitchenDiningTable', 2.00, -2.81, 1.05)
    furnish('kitchenChairMint', .80, -2.84, 1.05, 90)
    furnish('kitchenChairMint', 3.22, -2.85, 1.05, -90)
    furnish('plantPotted', 4.30, -4.24, .95)


scene = art.setup(1152)
scene.render.engine = 'CYCLES'
scene.cycles.samples = 12
scene.cycles.use_denoising = True
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.view_settings.exposure = .18
scene.world.node_tree.nodes['Background'].inputs[1].default_value = .46
for lamp in (o for o in scene.objects if o.type == 'LIGHT'):
    lamp.data.energy = 320
key = bpy.data.objects['Warm key']
key.location = (-4, 3, 10)
key.data.energy = 1350
key.data.color = (1, .83, .67)
art.aim(key, (0, 0, 0))
scene.camera.location = (0, -5.3, 19)
scene.camera.data.ortho_scale = 10.73
art.aim(scene.camera, (0, 0, .1))
apartment()
art.render(art.OUT / 'home-plan.png')
