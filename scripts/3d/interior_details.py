"""Small baked textiles, wood and upholstery shared by the shop and Filament."""
import math

import bpy
import numpy as np

from room_finishes import rgb, texture_material
from modern_kitchen import MODERN_KITCHEN_FINISHES

SOFAS = {
    'sofaA': '97B398', 'sofaB': '97B398', 'sofaCornerSage': '9BB69F',
    'sofaBlueClassic': '9BBFCF', 'sofaCreamCloud': 'F4E4CD',
    'sofaRoseTufted': 'DC9897', 'sofaTanLeather': 'BD7851',
}
TABLES = {
    'livingTable': 'DAA46F', 'livingSmallTable': 'E6B77D', 'tableTan': 'D9A375',
    'tablePink': 'ECADA4', 'tableBlue': '8EBBCB', 'tablePurple': 'BAA7CF',
}
SHELVES = {'shelfWood', 'shelfGreen', 'shelfBlue'}
RUGS = {'carpetRound', 'carpetClassic', 'carpetRed', 'carpetTile', 'carpetSmall',
        'bedroomRug', 'bathroomBathCarpet', 'rugBraidedRound', 'rugGeometricTeal', 'rugStripedRunner'}
BOOKS = {'booksPile', 'booksNotebooks', 'booksBookGreen', 'livingBook'}
BEDS = {'kidsCottageBed': '9AC3D0', 'bedroomDoubleBed': '788FCC', 'bedroomBedRose': 'E99493', 'bedroomBedLilac': 'AA98CA',
        'bed-houseA': '97B6A1', 'bed-houseB': 'C57458', 'bed-houseC': '7096B1',
        'bed-houseD': 'DFAC66', 'bed-houseE': '6BABA9', 'bed-houseF': 'DA91A1',
        'bed-houseG': '536884'}
CASEWORK = {'officeWoodClosetAni', 'officeMetallicClosetAni', 'japaneseClothesCase',
            'japaneseCloset', 'japaneseClosetBase', 'japaneseClosetDrawerClosed', 'japaneseClosetDrawerOpen',
            'japaneseClosetDoor1Closed', 'japaneseClosetDoor1Open', 'japaneseClosetDoor2Closed', 'japaneseClosetDoor2Open'}
CABINETS = CASEWORK | {'bedroomDresser', 'bedroomNightstand', 'bedroomWardrobe',
            'bathroomDoubleVanity', 'kitchenSinkCabinet', 'kitchenWallCabinetSage', 'kitchenWallCabinetOak'}
PRINTS = {
    'poster1': ('E69E73', 'FFEBAB', 'CF7760', '84475B', '493449'),
    'poster2': ('A7C9C9', 'FFDA88', '729A89', '3C7670', '234B58'),
    'poster3': ('384272', 'FFF6D6', '73629A', '35375F', '1D2340'),
    'poster4': ('EAC290', 'E96B49', 'C59261', '94614C', '553B40'),
    'poster5': ('C4DEEF', 'FFF7BD', '7CA1C1', '345877', '263650'),
    'poster16': ('EEC1B0', 'FFFBDB', 'D38990', 'A74C6A', '5C3753'),
    'poster17': ('558C88', 'FFEBAB', '2A7170', '174849', '142E3B'),
}
CHAIRS = {'chair' + style + variant for style in ('Classic', 'Gaming', 'Office')
          for variant in ('AB' if style == 'Office' else 'ABCD')}
CHAIRS.update({'chairOfficeMain', 'chairRockingOak', 'kitchenChairUpholstered', 'kitchenChairMint'})
DESKS = {'deskWoodA', 'deskWoodB', 'deskOffice', 'officeDrawingTable'}
SOFT_IDS = (set(SOFAS) | set(TABLES) | set(BEDS) | CHAIRS | DESKS |
            {'bedroomDresser', 'bedroomNightstand', 'bedroomWardrobe'})
DETAIL_IDS = (SOFT_IDS | SHELVES | RUGS | BOOKS | CABINETS | set(PRINTS) |
              {'portraitCat', 'kitchenDiningTable'})


def project(obj, axes=None):
    """Fit UVs to the local mesh bounds, independent of the model's pivot."""
    mesh = obj.data
    uv = mesh.uv_layers.active or mesh.uv_layers.new()
    low = [min(v.co[k] for v in mesh.vertices) for k in range(3)]
    size = [max(v.co[k] for v in mesh.vertices) - low[k] for k in range(3)]
    for face in mesh.polygons:
        side = max(range(3), key=lambda k: abs(face.normal[k]))
        a, b = axes or ((1, 2), (0, 2), (0, 1))[side]
        for i in face.loop_indices:
            p = mesh.vertices[mesh.loops[i].vertex_index].co
            uv.data[i].uv = ((p[a] - low[a]) / size[a], (p[b] - low[b]) / size[b])


def weave(name, pixels, rng):
    y, x = np.indices(pixels.shape[:2])
    thread = .016 * (np.sin(x * 2.45) + np.cos(y * 2.45)) + rng.normal(0, .012, x.shape)
    return texture_material(name, pixels + thread[:, :, None], thread * 2, .95)


def rug(model):
    rng = np.random.default_rng(92)
    y, x = np.mgrid[-1:1:384j, -1:1:384j]
    radius, angle = np.hypot(x, y), np.arctan2(y, x)
    if model in ('rugBraidedRound', 'bathroomBathCarpet'):
        # Short lilac terry loops with a deeper woven edge.
        border = radius if model == 'rugBraidedRound' else np.maximum(np.abs(x), np.abs(y))
        nap = rng.normal(0, .055, x.shape) + .015*np.sin(110*y + np.sin(x*77)*4)
        nap -= .075*(border > .90) + .05*(np.abs(border-.84) < .016)
        if model == 'rugBraidedRound':
            nap += .024*np.cos(radius*176 + np.sin(64*angle))
        return weave('Lavender terry', rgb('B895C6') + nap[:, :, None], rng)
    if model == 'rugStripedRunner':
        stripes = np.floor((y+1)*6)
        dist = np.abs((y+1)*6 % 1 - .5)
        colors = np.array([rgb(c) for c in ('73998E','E9B870','C97965','597E82')])
        pixels = colors[stripes.astype(int) % len(colors)]
        pixels[dist > .28] = rgb('FFE8C5')
        pixels[(dist > .38) & (dist < .44)] = rgb('B68C63')
        pixels[np.abs(x) > .91] = rgb('F3D0A0')
        return weave('Flax runner', pixels, rng)
    colors = {
        'rugGeometricTeal': ('65A6A1', '387574', 'F9E4BC', 'DB9462'),
        'carpetRound': ('9FC7CC', '578D99', 'FFF1D9', 'EDAE69'),
        'carpetClassic': ('E5C69A', 'A66044', 'FFF1D9', '669186'),
        'carpetTile': ('A4BA9F', '577C70', 'FBF3DB', 'F3B685'),
        'carpetSmall': ('E5C6B9', 'B9786A', 'FFEFCE', '628780'),
        'carpetRed': ('C15C58', '813E46', 'FFE5BA', 'F6B165'),
        'bedroomRug': ('F7E5CB', 'A789AC', 'FFF7E4', 'DA917F'),
    }[model]
    design = np.zeros_like(x, dtype=int)
    if model == 'carpetSmall':
        # The flocked ivory pile follows a cloud-shaped silhouette.
        pile = np.sin(11*x+2*y)*.008 + np.sin(9*y)*.007
        return weave('Vanilla fleece', rgb('F8E7CD') + pile[:, :, None], rng)
    if model == 'carpetRound':
        # A scalloped medallion and a ring of paired leaves around the field.
        design[radius > .78] = 1
        scallop = .54 + .045 * np.cos(12 * angle)
        design[radius < scallop] = 2
        design[radius < scallop - .03] = 0
        arc = ((angle / math.tau * 24 + .5) % 1 - .5) * .175
        design[(np.abs(arc + (radius - .68) * .35) / .037 + np.abs(radius - .68) / .068) < 1] = 2
        design[np.abs(radius - .88) < .018] = 3
        design[np.abs(radius - .80) < .009] = 2
        design[radius < .235 + .067 * np.cos(angle * 8)] = 2
        design[radius < .11] = 3
    elif model == 'bedroomRug':
        # A low-contrast bound edge and flecked oatmeal pile.
        border = np.maximum(np.abs(x),np.abs(y))
        fibers = rng.normal(0,.039,x.shape) + .014*np.sin(207*y)
        pixels = rgb('E9D7BB') + fibers[:,:,None]
        pixels[border > .946] *= .92
        pixels[(border > .904) & (border < .914)] *= .95
        return weave('Oatmeal loop pile', pixels, rng)
    else:
        edge = np.maximum(np.abs(x), np.abs(y))
        design[edge > .76] = 1
        design[(edge > .8) & (edge < .89)] = 2
        diamond = np.abs((x * 1.5 + .5) % 1 - .5) + np.abs(y) * .68
        design[(diamond < .37) & (edge < .76)] = 2
        design[(diamond < .26) & (edge < .76)] = 1
        design[(diamond < .17) & (edge < .76)] = 3
        design[(np.abs(y) > .52) & (edge < .74) & (np.abs(np.sin(x * 14)) < .42)] = 2
    pixels = np.array([rgb(c) for c in colors])[design]
    pixels += .014 * np.cos((radius if model == 'carpetRound' else y) * 215)[:, :, None]
    return weave(model + ' wool', pixels, rng)


def upholstery(model):
    rng = np.random.default_rng(25)
    y, x = np.mgrid[0:1:128j, 0:1:128j]
    border = np.maximum(np.abs(x - .5), np.abs(y - .5))
    pixels = rgb(SOFAS[model]) * (1.06 - .13 * (border * 2) ** 4)[:, :, None]
    if model == 'sofaTanLeather':
        pores = rng.normal(0, .014, x.shape)
        return texture_material('Saddle leather', pixels + pores[:, :, None], pores, .44)
    return weave('Brushed linen', pixels, rng)


def quilt(model):
    # Six by five squares line up with the stitches on the liftable cloth.
    y, x = np.mgrid[0:1:240j, 0:1:288j]
    if model == 'bedroomDoubleBed':
        folds = .047*np.cos(5*y + np.sin(x*5)) - .037*np.exp(-((y-.754)/.033)**2)
        return weave('Periwinkle cotton', rgb(BEDS[model]) + folds[:,:,None], np.random.default_rng(42))
    u, v = (x * 6) % 1 - .5, (y * 5) % 1 - .5
    alternate = (np.floor(x * 6) + np.floor(y * 5)) % 2
    bloom = np.hypot(u, v) < .2 + .075 * np.cos(6 * np.arctan2(v, u))
    blend = np.where(alternate, .12 + .72 * bloom, .43)
    pixels = rgb(BEDS[model]) + (rgb('FFF6DA') - rgb(BEDS[model])) * blend[:, :, None]
    pixels[np.hypot(u, v) < .058] = rgb('E9B269')
    pixels *= (1 - .12 * (np.maximum(np.abs(u), np.abs(v)) * 2) ** 9)[:, :, None]
    return weave('Wildflower coverlet', pixels, np.random.default_rng(4))


def cabinet_front(model):
    y, x = np.mgrid[-1:1:192j, -1:1:192j]
    edge = np.maximum(np.abs(x), np.abs(y))
    rib = np.maximum(0, np.cos(x * math.pi * 12)) ** 4
    moulding = np.exp(-((edge - .81) / .025) ** 2)
    relief = np.where(edge > .8, .4, -.25 * rib) - .65 * moulding
    tone = np.where(edge > .8, 1.08, .96 - .17 * rib) - .16 * moulding
    base = 'C99466' if model.endswith('Oak') else (
        '63B4B1' if model.startswith('bathroom') else 'A1B69A')
    if model == 'kitchenWallCabinetSage':
        base = MODERN_KITCHEN_FINISHES['Sage'][0]
    if model in CASEWORK:
        base = '8DABAA' if model == 'officeMetallicClosetAni' else 'D7AB7C' if model == 'officeWoodClosetAni' else 'EDDCBB'
    if model.startswith('kitchenModern'):
        base = next(tones[0] for name, tones in MODERN_KITCHEN_FINISHES.items() if model.endswith(name))
        tone = 1 - .073 * rib - .09 * moulding
    return texture_material('Fluted front', rgb(base) * tone[:, :, None], relief, .6)


def veneer(base, strength=1):
    y, x = np.mgrid[0:128, 0:256]
    r = np.hypot(y - 42, .17 * (x - 96)) + 1.4 * np.sin(.04 * x + .21 * y)
    grain = .025 * np.cos(r * .31) + .008 * np.sin(r * 2.4) - .047 * np.maximum(0, np.cos(r)) ** 6
    grain += .016 * np.sin(y * .1 + np.cos(x * .03))
    grain *= strength
    return texture_material('Satin oak veneer', rgb(base) + grain[:, :, None], grain, .52)


def landscape(model):
    """A series of miniature screen prints, with an unprinted paper margin."""
    sky, sun, far, near, shore = map(rgb, PRINTS[model])
    y, x = np.mgrid[0:1:320j, 0:1:240j]
    phase = int(model[6:])
    u = x if phase % 2 else 1 - x
    pixels = sky + (rgb('FFE2AE') - sky) * ((1 - y) ** 2)[:, :, None]
    if model in ('poster3', 'poster17'):
        stars = np.random.default_rng(phase).random(x.shape) < .0016
        pixels[stars] = sun
    pixels[np.hypot((u - .65) * .75, y - .69) < .135] = sun
    for level, color in ((.50, far), (.34, near), (.16, shore)):
        ridge = level + .11 * np.sin(u * 5 + phase + 12 * level)
        if model in ('poster3', 'poster5'):
            ridge += .08 * np.arcsin(np.cos(u * 16 + level * 17))
        pixels[y < ridge] = color
    if model in ('poster1', 'poster2', 'poster16'):
        pixels[y < .30] = near
        ripple = np.abs(u - .65 + .04 * np.sin(y * 122)) < (.30 - y) * .7
        pixels[ripple & (np.sin(y * 151) > .3)] = sun
    pixels[(np.abs(x - .5) > .43) | (np.abs(y - .5) > .44)] = rgb('FFEFDA')
    return texture_material('Horizon print', pixels, np.zeros_like(y))


def rounded_form(obj, cloth, radius, profile, upright=False, piping=None):
    """Loft horizontal or upright rounded rectangles, keeping the native pivot.

    The corner radius in the face plane is independent of the thickness of a
    panel. Full-width and full-height rings preserve the support extrema.
    """
    width, depth, height = (max(v.co[i] for v in obj.data.vertices) for i in range(3))
    if upright:
        depth, height = height, depth
    radius = min(width, depth) * radius
    outline = []
    for i, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for j in range(6):
            a = (i + j / 5) * math.pi / 2
            outline.append((sx * (width - radius) + radius * math.cos(a),
                            sy * (depth - radius) + radius * math.sin(a)))
    points, faces = [], []
    n = len(outline)
    for z, k in profile:
        for x, y in outline:
            points.append((x*k, -z*height, y*k) if upright else (x*k, y*k, z*height))
    for row in range(len(profile) - 1):
        for j in range(n):
            a, b = row*n + j, row*n + (j+1) % n
            faces.append((a, b, b+n, a+n))
    faces.extend((tuple(reversed(range(n))), tuple(range(len(points) - n, len(points)))))
    mesh = bpy.data.meshes.new(obj.name)
    mesh.from_pydata(points, [], faces)
    mesh.update()
    obj.modifiers.clear()
    obj.data = mesh
    mesh.materials.append(cloth)
    if piping:
        mesh.materials.append(piping)
    for face in mesh.polygons:
        face.use_smooth = len(face.vertices) == 4 or bool(piping)
        if piping and face.index // n == 4:
            face.material_index = 1
    project(obj, (0, 2) if upright else (0, 1))


def cushion(obj, cloth, piping, upright, pillow=False, tailored=False):
    # Piping is integral to the deforming mesh. Plump throw pillows taper to
    # a round crown. The cat's seat keeps a broader level contact area.
    crown = [(.76, .78), (.92, .57), (.98, .34), (1, .14)] if pillow else [
        (.76, .90), (.94, .80), (1, .66)]
    profile = [(-1, .63), (-.86, .83), (-.48, .96), (0, 1), (.31, .985), (.40, .977)] + crown
    radius = (.57 if pillow else .48) if tailored else (.68 if pillow else .54)
    rounded_form(obj, cloth, radius, profile, upright, piping)


def soft_edge(obj, radius, upright=False, finish=None):
    # Rounded end grain on wood and continuous curved edges on padded frames.
    rounded_form(obj, finish or obj.data.materials[0], radius,
                 [(-1, .91), (-.90, .97), (-.58, .995), (0, 1),
                  (.58, .995), (.90, .97), (1, .91)], upright)


def finish_interior(model, objects, material):
    if model in SOFAS:
        cloth = upholstery(model)
        welt = material('Linen piping', 'F8E5C3' if model != 'sofaCreamCloud' else 'D0AE85')
        for obj in objects:
            name = obj.name.lower()
            if 'cushion' in name:
                back = 'back' in name
                cushion(obj, cloth, None if model == 'sofaBlueClassic' else welt, back, pillow=back, tailored=True)
            elif name.startswith('tailored arm'):
                soft_edge(obj, .72, finish=cloth)
            elif name.startswith(('rounded arm', 'rolled arm', 'left sofa arm', 'long chaise arm')):
                cushion(obj, cloth, welt, False)
            elif name.endswith('base') or name.endswith('back'):
                soft_edge(obj, .56 if name.endswith('back') else .41, name.endswith('back'), cloth)
            elif obj.type == 'MESH' and obj.data.materials[0].name in ('sage', 'brown', 'pink', 'blue', 'cream'):
                obj.data.materials[0] = cloth
                project(obj)
    elif model in CHAIRS:
        for obj in objects:
            if obj.name.startswith(('Seat', 'Backrest', 'Soft sage seat pad', 'Rounded dining chair back',
                                    'Head rest', 'Rocker back pillow')):
                upright = obj.name.startswith(('Backrest', 'Head rest', 'Rounded dining', 'Rocker back'))
                cushion(obj, obj.data.materials[0], material('Warm piping', 'F3DCB7'), upright, pillow=upright)
            elif obj.name.startswith(('Oak rocker seat', 'Rocking chair armrest', 'Arm rest')):
                soft_edge(obj, .68)
    elif model in RUGS:
        obj = next(o for o in objects if o.name in ('Round rug', 'Rug', 'Woven bedroom rug',
                                                    'Woven rectangle rug', 'Runner backing'))
        obj.data.materials[0] = rug(model)
        project(obj)
    elif model in BEDS:
        cloth = next(o for o in objects if o.name == 'Soft quilt cloth')
        cloth.data.materials[0] = quilt(model)
        project(cloth, (0, 1))
        for obj in objects:
            if obj.name.startswith('Bed pillow'):
                cushion(obj, material('white'), material('Honey welt', 'E6BD83'), False, pillow=True)
            elif obj.name.startswith('Upholstered headboard'):
                soft_edge(obj, .44, upright=True)
            elif obj.name in ('Mattress', 'Oak bed frame'):
                soft_edge(obj, .21)
    elif model in PRINTS:
        paper = next(o for o in objects if o.name == 'Paper')
        paper.data.materials[0] = landscape(model)
        project(paper, (0, 2))
    elif model in ('bedroomWardrobe', 'bedroomNightstand', 'bedroomDresser'):
        for obj in objects:
            if obj.name.startswith('Rounded cabinet top'):
                soft_edge(obj, .26, finish=veneer('B3BF9A', .27))
    elif model.startswith('kitchenModern') and not model.endswith('Sage'):
        front = None
        for obj in objects:
            if obj.name.startswith(('Flat handleless cabinet door', 'Handleless sink cabinet door',
                                    'Handleless kitchen drawer', 'Handleless island drawer',
                                    'Integrated fridge door', 'Integrated freezer door', 'Over-fridge cabinet door')):
                if front is None:
                    front = cabinet_front(model)
                obj.data.materials[0] = front
                project(obj, (0, 2))
    elif model in TABLES or model in DESKS or model in SHELVES or model in CABINETS or model in (
            'kitchenDiningTable', 'japaneseTable', 'officeKitchenTable', 'officeProjectorStand',
            'officeRack', 'officeLongRack', 'bedroomVanity', 'bedroomBench', 'bedroomQuiltChest'):
        wood = {'deskOffice':'C99665', 'officeDrawingTable':'F0C997', 'japaneseTable':'BB8055'}
        oak = veneer(TABLES.get(model, wood.get(model, 'DEAC78')))
        front = cabinet_front(model) if model in CABINETS else None
        for obj in objects:
            if obj.name.startswith(('Bench oak base', 'Chest lid', 'Vanity tabletop')):
                soft_edge(obj, .22, finish=oak)
            elif obj.name.startswith(('Mirror frame', 'Vanity mirror')):
                soft_edge(obj, .76, upright=True)
            elif obj.name.startswith('Tufted bench cushion'):
                soft_edge(obj, .36)
            elif obj.name.startswith('Rounded tabletop'):
                radius = .88 if model == 'livingTable' else .62 if model in TABLES else .32
                soft_edge(obj, radius, finish=oak)
            elif obj.name.startswith(('Rounded cabinet top', 'Recessed apron')):
                soft_edge(obj, .46 if model in TABLES else .28, finish=oak)
            elif obj.name.startswith(('Round oak tabletop', 'Drawer face', 'Linen chest', 'Inner shelf', 'Equipment shelf')) or (
                    obj.name.startswith('Shelf') and obj.data.materials[0].name == 'wood'):
                obj.data.materials[0] = oak
                project(obj)
            elif model in CASEWORK and obj.name in ('Cabinet', 'Drawer') and model != 'officeMetallicClosetAni':
                obj.data.materials[0] = oak
                project(obj)
            elif front and obj.name.startswith(('Cabinet panel', 'Drawer front', 'Cabinet door', 'Wall cabinet door', 'Inset oak panel', 'Inset oak door panel')):
                obj.data.materials[0] = front
                project(obj)
            elif obj.name.startswith(('Brass handle', 'Wardrobe door handle', 'Cabinet handle')):
                obj.data.materials[0] = material('Brushed brass', 'D19D52', .31, .48)
