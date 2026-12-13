"""Deterministic, UV-mapped room finishes shared by PNG and native GLB exports.

Patterns and grain are baked into small packed images. No runtime shader,
additional wall geometry, or per-frame texture work is required on mobile.
"""
import math
import json
from pathlib import Path
import bpy
import numpy as np

# One definition supplies the Blender finishes, shop metadata and initial price.
FINISHES = {room['id']: room for room in json.loads((Path(__file__).resolve().parents[2] / 'data/room-catalog.json').read_text())}


def rgb(hexcolor):
    return np.array([int(hexcolor[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def packed_image(name, pixels, non_color=False):
    height, width = pixels.shape[:2]
    image = bpy.data.images.new(name, width=width, height=height, alpha=False)
    if non_color:
        image.colorspace_settings.name = 'Non-Color'
    rgba = np.ones((height, width, 4), dtype=np.float32)
    rgba[:, :, :3] = np.clip(pixels, 0, 1)
    image.pixels.foreach_set(rgba.ravel())
    image.pack()
    return image


def texture_material(name, pixels, relief, roughness=.88):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    shader = nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value = roughness
    color = nodes.new('ShaderNodeTexImage')
    color.image = packed_image(name + ' color', pixels)
    links.new(color.outputs['Color'], shader.inputs['Base Color'])
    # A tangent-space normal texture survives glTF export, unlike Noise/Bump nodes.
    dy, dx = np.gradient(relief)
    normals = np.stack((-dx, -dy, np.ones_like(dx)), axis=-1)
    normals /= np.linalg.norm(normals, axis=-1, keepdims=True)
    normal = nodes.new('ShaderNodeTexImage')
    normal.image = packed_image(name + ' normal', normals * .5 + .5, True)
    mapping = nodes.new('ShaderNodeNormalMap')
    links.new(normal.outputs['Color'], mapping.inputs['Color'])
    links.new(mapping.outputs['Normal'], shader.inputs['Normal'])
    return material


def travertine(u, v, rows, rng):
    """Honed stone with cut bands, tiny mineral pores and bevelled grout lines."""
    x, y = 6 * u, rows * v
    phase = rng.uniform(0, math.tau, (rows, 6))[y.astype(int), x.astype(int)]
    band = 22 * y + phase + 1.6 * np.sin(2 * x + phase) + .21 * np.cos(14 * x - y)
    pores = rng.random(u.shape) < .02 + .02 * np.cos(band)
    stone = (.12 + .055 * np.cos(phase) + .032 * np.sin(band)
             + .021 * np.cos(3.2 * band + x) + .16 * pores)
    edge = np.minimum(np.abs(x - np.round(x)), np.abs(y - np.round(y)))
    grout = np.exp(-(edge / .010) ** 2)
    return stone + .50 * grout, -.43 * grout - .12 * pores


def wall_material(room_id):
    index = int(room_id[4:]) - 1
    finish = FINISHES[room_id]['wall']
    pattern, base, ink = (finish[key] for key in ('pattern', 'base', 'ink'))
    rng = np.random.default_rng(4100 + index)
    y, x = np.mgrid[0:512, 0:768].astype(float)
    u, v = x / 768, y / 512
    # Fine paper/fabric grain plus broad tonal variation gives even plain walls depth.
    grain = rng.normal(0, .004, x.shape)
    cloud = .008 * np.sin(u * 29 + np.sin(v * 18)) * np.cos(v * 27 - u * 9)
    weave = .005 * (np.sin(x * math.pi * .72) + np.sin(y * math.pi * .8))
    amount = np.zeros_like(x)
    relief = weave.copy()
    if pattern == 'paint':
        weave *= 0
        grain *= .55
        relief = grain * 2 + cloud
    elif pattern in ('linen', 'grasscloth', 'plaster'):
        if pattern == 'grasscloth':
            weave += .018 * np.sin(y * 2.1 + np.sin(x * .025))
        if pattern == 'plaster':
            cloud *= 3
        relief += cloud * 3 + weave * 2
    elif pattern == 'stripe':
        phase = (u * 18) % 1
        amount = np.where(phase < .43, .65, np.where(phase < .49, .2, 0))
    elif pattern in ('sprig', 'botanical'):
        # Staggered stems with paired pointed leaves, in a repeat sized for a dollhouse.
        cx = ((u * 12 + (np.floor(v * 5) % 2) * .5) % 1 - .5)
        cy = (v * 5) % 1 - .5
        stem = np.abs(cx - .07 * np.sin(cy * 6)) < .013
        mask = stem & (np.abs(cy) < .36)
        for side, level in [(-1, -.23), (1, -.09), (-1, .07), (1, .23)]:
            lx = cx - side * .12
            ly = cy - level
            leaf = ((lx * .82 + side * ly * .58) / .15) ** 2 + ((ly * .82 - side * lx * .58) / .06) ** 2 < 1
            mask |= leaf
        amount = mask.astype(float) * (.72 if pattern == 'botanical' else .45)
    elif pattern in ('scallop', 'deco'):
        row = np.floor(v * 9)
        cx = (u * 15 + (row % 2) * .5) % 1 - .5
        cy = (v * 9) % 1
        radius = np.sqrt(cx * cx + cy * cy)
        amount = (np.abs(radius - .65) < .025).astype(float) * .7
        if pattern == 'deco':
            amount += (np.abs(radius - .48) < .018).astype(float) * .5
    elif pattern == 'diamond':
        cx, cy = (u * 13) % 1 - .5, (v * 8) % 1 - .5
        amount = (np.abs(np.abs(cx) + np.abs(cy) - .46) < .025).astype(float) * .65
    elif pattern == 'trellis':
        cx = (u * 12 + (np.floor(v * 6) % 2) * .5) % 1 - .5
        cy = (v * 6) % 1 - .5
        amount = ((np.abs(cx) / .33 + np.abs(cy) / .42 < 1) &
                  (np.abs(cx) / .21 + np.abs(cy) / .30 > 1)).astype(float) * .55
    elif pattern in ('panel', 'beadboard'):
        phase = (u * (14 if pattern == 'panel' else 32)) % 1
        amount = np.where(phase < .045, .8, np.where(phase < .085, .25, 0))
        weave += .016 * np.sin(x * .7 + np.sin(y * .018) * 2)
        relief += amount * 1.5
    elif pattern in ('brick', 'tile'):
        rows = 14 if pattern == 'brick' else 12
        cols = 10 if pattern == 'brick' else 20
        row = np.floor(v * rows)
        px = (u * cols + (row % 2) * .5) % 1
        py = (v * rows) % 1
        amount = ((px < .035) | (py < .06)).astype(float)
        # Subtle per-brick/tile color differences without a costly geometry grid.
        cloud += .018 * np.sin(np.floor(u * cols + (row % 2) * .5) * 19 + row * 47)
        relief -= amount * 1.8
    elif pattern == 'stars':
        cx = (u * 14 + (np.floor(v * 7) % 2) * .5) % 1 - .5
        cy = (v * 7) % 1 - .5
        amount = ((np.abs(cx) + np.abs(cy) < .14) |
                  ((np.abs(cx) < .022) & (np.abs(cy) < .24)) |
                  ((np.abs(cy) < .022) & (np.abs(cx) < .24))).astype(float)
    elif pattern == 'daisy':
        cx = (u * 9 + (np.floor(v * 5) % 2) * .5) % 1 - .5
        cy = (v * 5) % 1 - .5
        angle = np.arctan2(cy, cx)
        radius = np.sqrt(cx * cx + cy * cy)
        amount = (radius < .23 + .065 * np.cos(angle * 8)).astype(float) * .75
        amount[radius < .085] = .2
    elif pattern == 'tropical':
        cx = (u * 7 + (np.floor(v * 3) % 2) * .5) % 1 - .5
        cy = (v * 3) % 1 - .5
        lx, ly = cx + cy * .32, cy
        leaf = (lx / .29) ** 2 + (ly / .43) ** 2 < 1
        cuts = (np.sin(ly * 57 + np.abs(lx) * 17) > .55) & (np.abs(lx) > .07)
        amount = (leaf & ~cuts).astype(float) * .85
    elif pattern == 'waves':
        row = np.floor(v * 8)
        cx = (u * 13 + (row % 2) * .5) % 1 - .5
        cy = (v * 8) % 1
        radius = np.sqrt(cx * cx + cy * cy)
        amount = np.zeros_like(x)
        for ring in [.28, .42, .56, .70, .84]:
            amount = np.maximum(amount, (np.abs(radius - ring) < .023).astype(float) * .85)
    elif pattern == 'redbrick':
        row = np.floor(v * 12)
        px, py = (u * 8 + (row % 2) * .5) % 1, (v * 12) % 1
        amount = ((px < .035) | (py < .07)).astype(float)
        cloud += .045 * np.sin(np.floor(u * 8 + (row % 2) * .5) * 19 + row * 47)
        relief -= amount * 2
    elif pattern == 'travertine':
        amount, relief = travertine(u, v, 4, rng)
        weave = 0
    elif pattern == 'concrete':
        cloud *= 4
        amount = .08 + .08 * np.sin(u * 12 + np.sin(v * 17))
        amount += ((u * 4) % 1 < .006).astype(float) * .3
        amount += ((v * 3) % 1 < .006).astype(float) * .3
        relief += cloud * 4
    elif pattern in ('arches', 'rainbow'):
        cx = (u * 8) % 1 - .5
        cy = (v * 4) % 1
        radius = np.sqrt(cx * cx + np.maximum(cy - .42, 0) ** 2)
        if pattern == 'arches':
            amount = ((radius < .42) & (radius > .27)).astype(float) * .9
        else:
            amount = np.where((radius < .44) & (radius > .34), .9,
                     np.where((radius < .31) & (radius > .22), .55,
                     np.where((radius < .19) & (radius > .10), .3, 0)))
    elif pattern == 'terrazzo':
        for _ in range(190):
            cx, cy = rng.random(2)
            sx, sy = rng.uniform(.003, .014, 2)
            chip = np.abs((u - cx) / sx) + np.abs((v - cy) / sy) < 1
            amount[chip] = rng.uniform(.25, .95)
    elif pattern == 'quatrefoil':
        cx, cy = (u * 13) % 1 - .5, (v * 8) % 1 - .5
        radius = np.sqrt(cx * cx + cy * cy)
        outline = .31 + .075 * np.cos(np.arctan2(cy, cx) * 4)
        amount = (np.abs(radius - outline) < .024).astype(float) * .9
    elif pattern == 'gingham':
        vertical, horizontal = (u * 22) % 1 < .5, (v * 13) % 1 < .5
        amount = vertical.astype(float) * .3 + horizontal.astype(float) * .3
    elif pattern == 'wainscot':
        phase = (u * 22) % 1
        panel = np.where(phase < .045, .95, .72)
        amount = np.where(v < .37, panel, np.where(v < .39, 1, 0))
        relief += amount * 1.5
    elif pattern == 'honeycomb':
        cx = (u * 16 + (np.floor(v * 9) % 2) * .5) % 1 - .5
        cy = (v * 9) % 1 - .5
        edge = np.maximum(np.abs(cx), np.abs(cx) * .5 + np.abs(cy) * .86)
        amount = (np.abs(edge - .43) < .018).astype(float) * .8
    elif pattern == 'mushroom':
        cx = (u * 10 + (np.floor(v * 5) % 2) * .5) % 1 - .5
        cy = (v * 5) % 1 - .5
        cap = ((cx / .23) ** 2 + (cy / .23) ** 2 < 1) & (cy > .025)
        stem = (np.abs(cx) < .045) & (cy > -.2) & (cy < .03)
        amount = cap.astype(float) * .9 + stem.astype(float) * .5
        amount[(np.sin(cx * 70) * np.cos(cy * 60) > .8) & cap] = .1
    elif pattern == 'nautical':
        amount = np.where(v < .36, .78, ((v * 12) % 1 < .34).astype(float) * .85)
        amount[(v < .36) & ((u * 26) % 1 < .035)] = 1
        amount[(v >= .36) & (v < .38)] = 1
    pixels = rgb(base) + (rgb(ink) - rgb(base)) * amount[:, :, None]
    if pattern == 'brick':
        # Glazed half-height brick tiles, a bullnose oak rail and a deeper cap.
        # Bake the mouldings so that wall fixtures can still sit flush.
        lip = np.minimum(np.minimum(px, 1-px), .45 * np.minimum(py, 1-py))
        glaze = .085 * np.exp(-((lip - .045) / .018)**2)
        pixels += glaze[:, :, None]
        relief += glaze * 5
        pixels[v > .56] = rgb('FFF1D9')
        cloud[v > .56] = 0
        relief[v > .56] = 0
        for height, half, color in ((.56, .014, 'BF7C42'), (.97, .035, 'A75729')):
            edge = (v - height) / half
            strip = np.abs(edge) < 1
            shape = np.sqrt(np.clip(1 - edge**2, 0, 1))
            wood = .05 * shape + .013 * np.cos(18*edge + 2*np.sin(10*u))
            pixels[strip] = rgb(color) + (wood + .085 * edge)[strip, None]
            pixels -= (.12 * np.exp(-((edge+1.07) / .25)**2))[:, :, None]
            relief += shape * 2
    # Painted joinery lives in the finish, so a flush window or a shelf can
    # still be mounted anywhere along the original, uninterrupted wall plane.
    if pattern in ('linen', 'sprig', 'diamond', 'botanical', 'daisy', 'stars',
                   'scallop', 'stripe', 'deco', 'trellis', 'gingham', 'mushroom'):
        paint = rgb(base) * .46 + rgb('FFEFDA') * .54
        if pattern in ('stars', 'deco', 'botanical'):
            paint = rgb(base) * .70 + rgb(ink) * .13
        # Six recessed panels, with a rebated edge below a stepped dado.
        across = np.abs(((u / .975 * 6) % 1) - .5)
        edge = np.minimum((.405 - across) * 128, (.105 - np.abs(v - .205)) * 512)
        recess = np.clip(edge / 3, 0, 1)
        lip = np.exp(-((edge + 1) / 1.65) ** 2)
        panel = paint * (1 - .075 * recess + .065 * lip)[:, :, None]
        panel -= (.11 * np.exp(-((edge - 2) / 1.5) ** 2))[:, :, None]
        pixels = np.where((v < .348)[:, :, None], panel, pixels)
        relief = np.where(v < .348, lip * .8 - recess * 1.2, relief)
        rail = np.exp(-((v - .349) / .008) ** 2)
        pixels += (.09 * rail - .15 * np.exp(-((v - .333) / .006) ** 2))[:, :, None]
        relief += rail * 2
    pixels += (grain + cloud + weave)[:, :, None]
    # Both wall UVs run from the open edge to the shared inside corner.
    corner = np.maximum(0, .975 - u)
    shade = .16 * np.exp(-corner * 21) + .09 * np.exp(-np.abs(v - .075) * 38)
    pixels *= (1.045 - shade - .058 * (1 - v))[:, :, None]
    return texture_material('Room %d %s wallpaper' % (index + 1, pattern), pixels, relief)


def timber(x, y, width, rng, base, ink):
    """Saw staggered planks from different parts of a log, including knots."""
    column = (x // width).astype(int)
    length = width * 4.5
    along = y + length * ((column * .382 + rng.uniform(-.08, .08, column.max() + 1)[column]) % 1)
    row = (along // length).astype(int)
    s, t = x % width, along % length
    boards = (column.max() + 1, row.max() + 1)

    def variation(low, high):
        return rng.uniform(low, high, boards)[column, row]

    phase = variation(0, math.tau)
    center = variation(-.55, 1.55) * width
    radial = np.hypot(s - center, (t - length * .53) * .13)
    knot = np.hypot(s - variation(.2, .8) * width, (t - variation(.2, .8) * length) * .57)
    knot_mask = np.exp(-(knot / (width * .16)) ** 2) * (variation(0, 1) < .44)
    rings = radial + np.sin(t * .038 + phase) * .83 + np.sin(t * .013) * 1.6
    rings += 5 * knot_mask
    grain = .011 * np.sin(rings * .52) + .006 * np.sin(rings * 1.87 + phase)
    grain -= .023 * np.maximum(0, np.cos(rings * .97)) ** 6
    grain -= knot_mask * (.08 + .08 * np.cos(knot * .96))
    edge = np.minimum(np.minimum(s, width - s), np.minimum(t, length - t))
    seam = np.exp(-(edge / 1.32) ** 2)
    grain += .04 * np.exp(-((edge - 2.2) / 1.1) ** 2) - seam * .16
    amount = variation(.08, .67)
    color = rgb(base) + (rgb(ink) - rgb(base)) * amount[:, :, None]
    color *= np.array([1., .966, .922])
    return color + grain[:, :, None], .65 * grain - .66 * seam


def floor_material(room_id):
    index = int(room_id[4:]) - 1
    finish = FINISHES[room_id]['floor']
    style, base, ink = (finish[key] for key in ('pattern', 'base', 'ink'))
    rng = np.random.default_rng(8100 + index)
    y, x = np.mgrid[0:768, 0:768].astype(float)
    u, v = x / 768, y / 768
    grain = rng.normal(0, .003, x.shape)
    amount = np.zeros_like(x)
    relief = np.zeros_like(x)
    roughness = .85
    pixels = None
    if style in ('classicOak', 'oak', 'bamboo'):
        size = 32 if style == 'bamboo' else (64 if index % 2 else 48)
        pixels, relief = timber(x, y, size, rng, base, ink)
        roughness = .62
    elif style in ('ash', 'walnut', 'pine', 'cherry'):
        width = {'ash': 80, 'walnut': 53, 'cherry': 42, 'pine': 96}[style]
        pixels, relief = timber(y, x, width, rng, base, ink)
        if style == 'ash':
            grain += .008 * np.sin(y * .96 + np.sin(x * .037))
        if style == 'pine':
            grain += .015 * np.sin(y * .36 + np.cos(x * .018))
        roughness = .52 if style in ('walnut', 'cherry') else .71
    elif style == 'herringbone':
        # Interlocking 4:1 boards on a 45-degree grid. Each strip alternates
        # horizontal and vertical ends at the stepped diagonal joint.
        a, b = (x + y) / 54, (y - x) / 54
        horizontal = (np.floor(a) - np.floor(b)) % 8 < 4
        s = np.where(horizontal, b, a)
        t = np.where(horizontal, a - np.floor(b), b - np.floor(a) - 1) % 4
        board = np.floor(s) * 317 + np.where(horizontal, np.floor((a - np.floor(b)) / 8),
                                              np.floor((b - np.floor(a) - 1) / 8) + .5)
        phase = np.sin(board * 37.75)
        amount = .4 + .23 * phase + np.where(horizontal, .06, -.06)
        grain += .018 * np.sin(s * 14 + np.sin(t * 3 + phase)) + .009 * np.sin(s * 51 + t)
        distance = np.minimum.reduce([s % 1, 1 - s % 1, t, 4 - t])
        seam = np.exp(-(distance / .033) ** 2)
        grain += .035 * np.exp(-((distance - .055) / .025) ** 2) - .16 * seam
        relief = grain - .58 * seam
        roughness = .56
    elif style in ('checker', 'slate', 'stone', 'mosaic'):
        count = 10 if style == 'mosaic' else 8 if style == 'stone' else 6
        col, row = np.floor(u * count), np.floor(v * count)
        dist = np.minimum(np.abs(u * count - np.rint(u * count)), np.abs(v * count - np.rint(v * count)))
        seam = np.clip((.026 - dist) * 70, 0, 1)
        if style in ('checker', 'stone'):
            amount = ((col + row) % 2) * .85
            roughness = .55
            if style == 'stone':
                grain += .009 * np.sin(u * 73 + np.sin(v * 38))
                roughness = .68
        elif style == 'mosaic':
            cx, cy = (u * count) % 1 - .5, (v * count) % 1 - .5
            amount = (np.abs(cx) + np.abs(cy) < .32).astype(float) * .8
        else:
            amount = .12 + .12 * np.sin(col * 19 + row * 31)
            grain += .015 * np.sin(u * 73 + np.sin(v * 38))
        amount += .045 * np.sin(row * 13 + col * 27)
        grain += .022 * np.exp(-((dist - .028) / .008) ** 2)
        pixels = rgb(base) + (rgb(ink) - rgb(base)) * amount[:, :, None]
        pixels += (rgb('B9AD9E') - pixels) * seam[:, :, None] * .85
        relief -= seam * .65
    elif style == 'tatami':
        col, row = np.floor(u * 3), np.floor(v * 2)
        seam = (((u * 3) % 1 < .035) | ((v * 2) % 1 < .025)).astype(float)
        amount = .1 + seam * .85 + .03 * ((col + row) % 2)
        grain += .025 * np.sin(y * 2.7)
        relief += grain * 2 - seam
    elif style == 'parquet':
        col, row = np.floor(u * 6), np.floor(v * 6)
        vertical = (col + row) % 2 == 0
        across = np.where(vertical, u, v) * 18
        along = np.where(vertical, v, u) * 6
        seam = (((across % 1) < .025) | ((along % 1) < .012)).astype(float)
        amount = .1 + .12 * np.sin(np.floor(across) * 7 + np.floor(along) * 19) + seam * .5
        grain += .015 * np.sin(across * 24 + np.sin(along * 5))
        grain += .008 * np.sin(across * 46 + np.sin(along * 8))
        grain -= .09 * seam
        relief -= .7 * seam
        roughness = .58
    elif style in ('terrazzo', 'cork'):
        for _ in range(650 if style == 'terrazzo' else 1400):
            cx, cy = rng.random(2)
            sx, sy = rng.uniform(.002, .013, 2)
            chip = np.abs((u - cx) / sx) + np.abs((v - cy) / sy) < 1
            amount[chip] = rng.uniform(.2, .9)
        roughness = .6 if style == 'terrazzo' else .95
    elif style == 'travertine':
        amount, relief = travertine(u, v, 6, rng)
        roughness = .51
    elif style == 'concrete':
        grain += .018 * np.sin(u * 39 + np.sin(v * 28)) * np.cos(v * 35)
        amount = .12 + .02 * np.sin(u * 9 - v * 7)
    if pixels is None:
        pixels = rgb(base) + (rgb(ink) - rgb(base)) * amount[:, :, None]
    pixels += grain[:, :, None]
    if style in ('parquet', 'herringbone', 'mosaic', 'terrazzo'):
        # A double inlaid line runs parallel to the exposed room edges.
        margin = np.minimum.reduce([u, v, 1 - u, 1 - v])
        band = ((margin > .052) & (margin < .062)) | ((margin > .069) & (margin < .072))
        pixels[band] = rgb(ink) * .82
        relief[band] = -.16
    # The inset edge of the skirting is 2.3075 units from the floor centre.
    shade = .16 * (np.exp(-np.abs(u - .0385) * 28) + np.exp(-np.abs(.9615 - v) * 28))
    pixels *= (1 - shade)[:, :, None]
    return texture_material('Room %d %s floor' % (index + 1, style), pixels, relief, roughness)


def map_surface(obj, surface, trim=None):
    """Keep repeats at a consistent physical scale on both walls and the floor."""
    uv = obj.data.uv_layers.active or obj.data.uv_layers.new()
    if trim:
        obj.data.materials.append(trim)
    for polygon in obj.data.polygons:
        if trim and (polygon.normal.x if surface == 'left' else -polygon.normal.y) < .99:
            polygon.material_index = 1
            continue
        for loop_index in polygon.loop_indices:
            point = obj.matrix_world @ obj.data.vertices[obj.data.loops[loop_index].vertex_index].co
            if surface == 'floor':
                coords = ((point.x + 2.5) / 5, (point.y + 2.5) / 5)
            else:
                distance = point.y + 2.5 if surface == 'left' else 2.5 - point.x
                coords = (distance / 5, point.z / 2.8)
            uv.data[loop_index].uv = coords
