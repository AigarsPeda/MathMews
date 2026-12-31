"""Parametric café residents. Coordinates are (right, forward, up) in room rig units.

No external geometry or textures. The two outfits share the joint interface
and facial controls of the room player. See render-cafe.py for review views.
"""

import sys
from functools import lru_cache
from itertools import pairwise
from math import acos, asin, atan2, copysign, cos, exp, hypot, pi, sin, tau
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
from cafe_heads import HEAD_SCALE, Portrait, capsule, dress, ellipsoid, grid_uv, isosurface, join, lay_uv, weather
from household_motion import HEAD, export, smooth
from sleeve_fit import knit_fit

OUTPUT = Path('assets/3d/household/cafe')
# Studio response of every surface on the head. The game export keeps the
# roughness, metal and opacity and drops the offline subsurface light.
FINISHES = {
    'skin': {
        'Roughness': 0.62,
        'Subsurface Weight': 0.48,
        'Subsurface Radius': (2.6, 1.0, 0.55),
        'Subsurface Scale': 1.9,
    },
    'hair': {'Roughness': 0.6, 'Specular IOR Level': 0.22},
    # Single hairs of the studio renders, too fine for a swatch.
    'strand': {'Roughness': 0.55, 'Specular IOR Level': 0.2, 'Subsurface Weight': 0.12, 'Subsurface Radius': (1.0, 0.5, 0.3), 'Subsurface Scale': 0.6},
    'gloss': {'Roughness': 0.3, 'Emission Color': (1, 0.9, 0.78, 1), 'Emission Strength': 0.2},
    'eye': {'Roughness': 0.12, 'Specular IOR Level': 0.08},
    'glint': {'Roughness': 0.3, 'Emission Color': (1, 1, 1, 1), 'Emission Strength': 0.9},
    'metal': {'Roughness': 0.24, 'Metallic': 0.85},
    'lens': {'Roughness': 0.08, 'Alpha': 0.42},
    'shade': {'Specular IOR Level': 0.22, 'Roughness': 0.34, 'Coat Weight': 0.05, 'Coat Roughness': 0.2},
}


@lru_cache(None)
def rgb(code):
    return tuple(((v / 255 + 0.055) / 1.055) ** 2.4 for v in bytes.fromhex(code))


def mix(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def xyz(p):
    return Vector((p[0], -p[1], p[2]))


def interpolate(rows, count):
    """Catmull-Rom through garment sections or along trim."""
    if count == 1:
        return rows
    result = []
    for i, b in enumerate(rows[:-1]):
        a, c, d = rows[max(0, i - 1)], rows[i + 1], rows[min(len(rows) - 1, i + 2)]
        for k in range(count):
            u = k / count
            result.append(
                tuple(
                    y + 0.5 * u * (z - x + u * (2 * x - 5 * y + 4 * z - w + u * (3 * (y - z) + w - x)))
                    for x, y, z, w in zip(a, b, c, d)
                )
            )
    return result + [rows[-1]]


def signed(v, power):
    return copysign(abs(v) ** power, v)


SKIN = ('Neck', 'Wrist', 'Calf')
METALS = {'Champagne rims': 'metal', 'Temple': 'metal', 'Rivet': 'metal', 'Bridge': 'metal', 'Bangle': 'metal', 'Clear lenses': 'lens', 'Frame': 'shade'}


class Model(Portrait):
    def __init__(self, small, lite=False, strands=1):
        self.lite = lite
        self.strands = strands  # share of the studio hairs
        self.small = small
        self.name = 'Mia' if small else 'Alex'
        self.scale = 0.84 if small else 1
        self.top = 'Pullover' if small else 'Blazer'  # cloth solver slots
        self.eye = HEAD[self.name.lower()]['eyes']
        self.mouth = -HEAD[self.name.lower()]['lipBelowEyes']
        self.hip = 242 if small else 272
        self.skin = 'f6b590' if small else 'efab84'
        self.collection = bpy.data.collections.new(self.name)
        bpy.context.scene.collection.children.link(self.collection)
        self.rig = {}
        self.paint = bpy.data.materials.new('Porcelain ' + self.name)
        nodes = self.paint.node_tree
        src = nodes.nodes.new('ShaderNodeVertexColor')
        src.layer_name = 'Tint'
        bsdf = nodes.nodes.get('Principled BSDF')
        bsdf.inputs['Roughness'].default_value = 0.69
        nodes.links.new(src.outputs['Color'], bsdf.inputs['Base Color'])
        self.finishes = {'paint': self.paint}
        for finish, settings in FINISHES.items():
            mat = self.paint.copy()
            mat.name = finish.title() + ' ' + self.name
            tone = mat.node_tree.nodes.get('Principled BSDF')
            for key, value in settings.items():
                tone.inputs[key].default_value = value
            self.finishes[finish] = mat
        dress(self.finishes['hair'], 'hair', 0.6)
        if not lite:
            weather(self.finishes['skin'], 0.5 if small else 0.75, small)
        # The studio hair scatters light along every fibre.
        fibre = self.finishes['fibre'] = bpy.data.materials.new('Fibre ' + self.name)
        fibre.use_nodes = True
        nodes = fibre.node_tree
        nodes.nodes.remove(nodes.nodes.get('Principled BSDF'))
        strand, tint = nodes.nodes.new('ShaderNodeBsdfHairPrincipled'), nodes.nodes.new('ShaderNodeAttribute')
        strand.parametrization = 'COLOR'
        tint.attribute_name = 'Tint'
        strand.inputs['Roughness'].default_value = 0.42
        strand.inputs['Radial Roughness'].default_value = 0.6
        strand.inputs['IOR'].default_value = 1.3
        nodes.links.new(tint.outputs['Color'], strand.inputs['Color'])
        nodes.links.new(strand.outputs[0], nodes.nodes.get('Material Output').inputs['Surface'])
        glass = self.finishes['lens'].node_tree
        glass.links.new(
            next(node for node in glass.nodes if node.type == 'VERTEX_COLOR').outputs['Alpha'],
            glass.nodes.get('Principled BSDF').inputs['Alpha'],
        )
        self.cloth = self.paint.copy()
        nodes = self.cloth.node_tree
        bsdf = nodes.nodes.get('Principled BSDF')
        bsdf.inputs['Roughness'].default_value = 0.83
        bsdf.inputs['Sheen Weight'].default_value = 0.077
        dress(self.cloth, 'wool', 0.6 if lite else 0.9)
        # Sweaters show their stitches in the studio, coats their weave.
        self.weave = self.cloth
        self.knit = self.paint.copy()
        bsdf = self.knit.node_tree.nodes.get('Principled BSDF')
        bsdf.inputs['Roughness'].default_value = 0.9
        bsdf.inputs['Sheen Weight'].default_value = 0.12
        dress(self.knit, 'knit', 1.0)
        if not lite:
            self.weave = self.paint.copy()
            bsdf = self.weave.node_tree.nodes.get('Principled BSDF')
            bsdf.inputs['Roughness'].default_value = 0.88
            bsdf.inputs['Sheen Weight'].default_value = 0.3
            dress(self.weave, 'weave', 1.15)
        self.skeleton()

    def joint(self, key, p, link=None):
        bone = bpy.data.objects.new(key, None)
        self.collection.objects.link(bone)
        bone.empty_display_size = 3
        bone['pivot'] = list(xyz(p))
        if link:
            bone.parent = self.rig[link]
        bone.location = xyz(p) - (Vector(bone.parent['pivot']) if link else Vector())
        self.rig[key] = bone

    def skeleton(self):
        h, r = self.hip, self.scale
        self.joint('Body', (0, 0, h + 3))
        self.joint('Chest', (0, 0, h + 3), 'Body')
        self.joint(self.top, (0, 0, h + 135), 'Chest')
        self.joint('Head', (0, 0, self.eye - HEAD['pivotBelowEyes']), 'Chest')
        self.joint('Waist', (0, 0, h), 'Body')
        for s in (-1, 1):
            t = str(s)
            x = s * (24 if self.small else 29)
            elbow = (s * 62 * r, 0, h + 112 * r - 36)
            knee = (x, 0, (h - 32) * 0.58)
            wrist = (s * (62 * r + 6), 14, h - 27) if self.small else (s * 62, 16, h - 21)
            self.joint('Sleeve' + t, (s * 46 * r, 4, h + 200 * r - 32), 'Chest')
            for name in ('Forearm', 'Fold Forearm', 'Cuff'):
                self.joint(name + t, elbow, 'Sleeve' + t)
            self.joint('Cup' if s == 1 else 'Palm-1', wrist, 'Forearm' + t)
            self.joint('Thigh' + t, (x, 0, h), 'Body')
            for name in ('Shin', 'Fold Shin'):
                self.joint(name + t, knee, 'Thigh' + t)
            self.joint('Foot' + t, (x, 0, 18), 'Shin' + t)
        for key in list(self.rig):
            if key in (self.top, 'Waist', 'Chest', 'Head') or key.startswith(
                ('Sleeve', 'Forearm', 'Thigh', 'Shin', 'Foot')
            ):
                p = self.rig[key]['pivot']
                self.joint('Night ' + key, (p[0], -p[1], p[2]), key)
        self.joint('Night Eyes', (0, 0, self.eye - HEAD['pivotBelowEyes']), 'Head')

    def at(self, key, origin=(0, 0, 0)):
        self.parent = self.rig[key]
        self.grow = HEAD_SCALE if key in ('Head', 'Night Head', 'Night Eyes') else 1
        self.origin = xyz(origin) - Vector(self.parent['pivot'])

    def surface(self, name, color, rows, caps=True, wrap=True):
        n = len(rows[0])
        verts = [point for row in rows for point in row]
        faces = [
            (j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i)
            for j in range(len(rows) - 1)
            for i in range(n if wrap else n - 1)
        ]
        if caps:
            faces.extend((tuple(reversed(range(n))), tuple(range(len(verts) - n, len(verts)))))
        data = bpy.data.meshes.new(name)
        data.from_pydata([xyz(v) * self.grow for v in verts], [], faces)
        data.polygons.foreach_set('use_smooth', [True] * len(faces))
        tint = data.color_attributes.new(name='Tint', type='BYTE_COLOR', domain='POINT')
        colors = [color(*v) for v in verts] if callable(color) else [rgb(color)] * len(verts)
        tint.data.foreach_set('color', [c for col in colors for c in (*col, 1)[:4]])
        data.color_attributes.active_color = tint
        textile = name in (
            'Cashmere',
            'Turn-up',
            'Charcoal cap',
            'Open coat',
            'Notched lapel',
            'Merino',
            'Roll collar',
            'Dolman',
            'Wide leg',
            'Cuff',
            'Jersey',
            'Peak',
            'Seat',
        )
        finish = 'skin' if name in SKIN else METALS.get(name, 'paint')
        knitted = name in ('Jersey', 'Merino', 'Roll collar') or name == 'Cuff' or name == 'Dolman' and (self.small or self.parent.name.startswith('Night'))
        if textile:
            lay_uv(data, grid_uv(verts, faces, n, (34, 34) if name in ('Open coat', 'Notched lapel', 'Charcoal cap', 'Peak') or name == 'Wide leg' and not self.small or name == 'Dolman' and self.parent.name.startswith('Sleeve') and not self.small else (22, 22) if self.lite and not knitted and (not self.small or self.parent.name.startswith('Night')) else (27, 27) if self.lite and not knitted else (23, 23) if not self.small or self.parent.name.startswith('Night') else (32, 32) if name in ('Wide leg', 'Seat') else (17, 18.5), name == 'Jersey' and not self.lite, not self.lite))
        data.materials.append((self.knit if knitted else self.cloth if name in ('Cashmere', 'Turn-up') else self.weave) if textile else self.finishes[finish])
        obj = bpy.data.objects.new(name, data)
        obj['finish'] = ('knit' if knitted else 'cloth') if textile else finish
        # Glasses cast no shadow on the cheek.
        obj.visible_shadow = name not in ('Clear lenses', 'Frame')
        self.collection.objects.link(obj)
        obj.parent = self.parent
        obj.location = self.origin
        return obj

    def loft(self, name, color, sections, n=24, detail=2, power=1, warp=None, caps=True):
        sections = [tuple(row) + (0,) * (5 - len(row)) for row in sections]
        rows = []
        for z, w, d, cx, cy in interpolate(sections, detail):
            row = []
            for i in range(n):
                a = tau * i / n
                v = (cx + w * signed(sin(a), power), cy + d * signed(cos(a), power), z)
                row.append(warp(*v, a) if warp else v)
            rows.append(row)
        return self.surface(name, color, rows, caps=caps)

    def bean(self, name, col, p, size, n=16, tilt=0):
        rows = []
        for j in range(n // 2 + 1):
            a = (pi - 0.02) * (j / (n // 2) - 0.5)
            row = []
            for i in range(n):
                b = tau * i / n
                x, y, z = size[0] * cos(a) * sin(b), size[1] * cos(a) * cos(b), size[2] * sin(a)
                row.append((p[0] + x, p[1] + y * cos(tilt) - z * sin(tilt), p[2] + z * cos(tilt) + y * sin(tilt)))
            rows.append(row)
        return self.surface(name, col, rows)

    def trim(self, name, color, path, width, n=8, detail=2):
        sizes = width if isinstance(width, (list, tuple)) else [width] * len(path)
        coords = interpolate([(*p, r) for p, r in zip(path, sizes)], detail)
        rows, u = [], None
        for j, (x, y, z, rad) in enumerate(coords):
            axis = (xyz(coords[min(j + 1, len(coords) - 1)]) - xyz(coords[max(0, j - 1)])).normalized()
            if u is None:
                u = axis.orthogonal()
            v = axis.cross(u).normalized()
            u = v.cross(axis).normalized()
            row = []
            for i in range(n):
                a = tau * i / n
                offset = (u * cos(a) + v * sin(a)) * rad
                row.append((x + offset.x, y - offset.y, z + offset.z))
            rows.append(row)
        return self.surface(name, color, rows)

    @staticmethod
    def shape(ob, name, fn):
        if ob.data.shape_keys is None:
            ob.shape_key_add(name='Basis')
        key = ob.shape_key_add(name=name, from_mix=False)
        for v in key.data:
            x, d, z = v.co
            v.co += xyz(fn(x, -d, z))
        key.value = 0

    def glasses(self):
        """Everyday clear glasses in a flat black frame. Only he wears them,
        day and evening."""
        mid, black = -1.35, '060505'
        apart, wide, tall = 14.1, 10.0, 9.5

        def lens(x, z):
            """Signed distance to the lens opening: rounded, broader and flatter on top."""
            x, z = np.abs(x) - apart, z - mid
            rx = wide * (1 + 0.05 * np.tanh(z / 4))
            p = 2.32 + 0.2 * np.tanh(z / 3)
            f = ((np.abs(x) / rx) ** p + (np.abs(z) / tall) ** p + 1e-9) ** (1 / p)
            r = np.hypot(x, z)
            return r * (1 - 1 / np.maximum(f, 1e-3)), z / np.maximum(r, 1e-3)

        def wrap(x, y):
            # The frame curves around the face.
            return y - 0.8 - 0.11 * np.maximum(0, np.abs(x) - 12)

        def box(x, z, w, h, r):
            q = np.stack([np.abs(x) - w + r, np.abs(z) - h + r], -1)
            return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r

        def plate(p):
            """The front is one cut plate: two rims, a keyhole bridge and square corners."""
            x, y, z = p[..., 0], p[..., 1] - wrap(p[..., 0], 37.4), p[..., 2]
            hole, up = lens(x, z)
            shape = hole - 1.6 - 0.25 * up
            corner = box(np.abs(x) - 24.2, z - 5.9 + 0.16 * (np.abs(x) - 24.2), 3.6, 2.2, 0.55)
            shape = join(shape, corner, 2.2)
            bridge = box(x, z - 5.3 + 0.045 * x * x, 5.2, 1.3, 0.5)
            shape = join(shape, bridge, 1.6)
            shape = np.maximum(shape, -hole)
            r = 0.32
            q = np.stack([shape + r, np.abs(y) - 1.0 + r], -1)
            return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r

        verts, faces = isosurface(plate, (-28.6, 32.8, -14), (28.6, 38.8, 11.5), 1.0 if self.lite else 0.36)
        self.mesh('Frame', black, verts, faces, 'shade').visible_shadow = False

        def glass(x, d, z):
            # A soft window reflection in the upper outer corner.
            slant = 0.8 * (z - mid) - 0.6 * (abs(x) - apart)
            sheen = 0.07 * exp(-(((slant - 7.4) / 1.5) ** 2)) + 0.03 * exp(-(((slant - 4.2) / 0.6) ** 2))
            return (*rgb('fff6ec'), 0.008 + sheen * smooth((z - 2.5) / 4) * smooth((abs(x) - apart) / 4))

        turn = np.linspace(0, tau, 64, endpoint=False)
        edge = np.full(64, 9.0)
        for _ in range(12):
            edge = edge - lens(apart + edge * np.sin(turn), mid + edge * np.cos(turn))[0]
        for s in (-1, 1):
            rows = []
            for q in (1.03, 0.93, 0.85, 0.76, 0.66, 0.56, 0.45, 0.34, 0.22, 0.1, 5e-4):
                x = s * (apart + q * edge * np.sin(turn))
                rows.append([tuple(map(float, v)) for v in zip(x, wrap(x, 38.2 - 1.0 * q * q), mid + q * edge * np.cos(turn))])
            if not self.lite:
                # Phone glass would only veil the eyes.
                self.surface('Clear lenses', glass, rows, caps=False)
            # Flat arms, tall at the hinge and slim over the ear.
            side = []
            for y0, x0, z0, h in interpolate([(35.6, 26.9, 5.5, 2.0), (31, 28.6, 5.2, 1.9), (22, 31.3, 4.4, 1.6), (10, 33.4, 3.4, 1.35), (2, 34.3, 2.0, 1.2), (-3, 34.3, -1.8, 1.1), (-6, 33.8, -6.0, 0.9)], 4):
                side.append([(s * (x0 + 0.6 * signed(cos(tau * j / 16), 0.5)), y0, z0 + h * signed(sin(tau * j / 16), 0.5)) for j in range(16)][::s])
            self.surface('Frame', black, side)
            self.bean('Rivet', 'e9e4da', (s * 24.6, float(wrap(24.6, 38.45)), 5.8), (1.25, 0.35, 0.5), 16)
        # He sleeps without them: this shape folds the whole pair away inside the head.
        for piece in self.parent.children:
            if piece.name.split('.')[0] in ('Frame', 'Clear lenses', 'Rivet'):
                if not piece.data.shape_keys:
                    piece.shape_key_add(name='Basis')
                bare = piece.shape_key_add(name='Bare', from_mix=False)
                bare.data.foreach_set('co', [0, -8, 4] * len(piece.data.vertices))
                bare.value = 0

    def beret(self):
        # Vary latitude around the opening. The brim lies across the forehead
        # and drops behind the ears without flattening the crown.
        def brim(u, extra):
            points = []
            many = 56 if self.lite else 224
            for i in range(many):
                a = tau * i / many
                edge = 2 + 22 * cos(a) + 4 * cos(a) ** 2
                theta = (1 - u) * acos((edge - 11) / 41)
                radius = sin(theta) * (40 + extra)
                if not self.lite:
                    # Soft felt: a slouch to one side and a few shallow dents.
                    soft = smooth((u - 0.13) / 0.25)
                    dent = sin(3 * a + 5 * u + 0.6) * 0.55 + sin(5 * a - 7 * u) * 0.35 - 1.5 * exp(-(((a - 1.9 - 0.9 * u) / 0.22) ** 2)) - 1.2 * exp(-(((a - 4.2 + 0.8 * u) / 0.2) ** 2))
                    radius += soft * dent * sin(theta) ** 0.5
                x, y, z = radius * sin(a), radius * cos(a) * 1.103 - 1.45, 11 + 41 * cos(theta)
                if not self.lite:
                    # The crown leans over one ear and sinks a little in the middle.
                    lean = smooth((u - 0.12) / 0.5)
                    x += 5.0 * lean
                    z -= lean * (0.09 * x + 3.2 * exp(-(((x + 5) / 15) ** 2) - ((y - 6) / 17) ** 2))
                points.append((x, y, z))
            return points

        self.surface('Cashmere', 'd6c8b2' if self.lite else 'cbbda8', [brim(i / 18.01, 0) for i in range(19)] if self.lite else [brim(i / 72.01, 0) for i in range(73)], caps=False)
        edge = [
            (0, -8),
            (-0.012, -0.5),
            (-0.006, 1.1),
            (0.025, 1.36),
            (0.083, 1.3),
            (0.099, 0.95),
            (0.103, -0.2),
        ]
        if not self.lite:
            edge = [(0, -8), (-0.014, -0.5), (-0.012, 1.3), (0.0, 2.1), (0.03, 2.5), (0.07, 2.4), (0.092, 1.9), (0.101, 1.0), (0.103, -0.3)]
        self.surface('Turn-up', 'ddcdb6' if self.lite else 'd2c3ad', [brim(u, w) for u, w in edge], caps=False)

    def cap(self):
        self.loft(
            'Charcoal cap',
            '4c4b53' if self.lite else '343339',
            [
                (15, 32, 36.6),
                (17, 34.3, 38.8),
                (24, 34.2, 38.6),
                (35, 29.2, 33.6),
                (45, 19.6, 23.8),
                (50, 9, 12),
                (51, 2, 3),
            ],
            n=40 if self.lite else 480,
            detail=3 if self.lite else 14,
            warp=lambda x, d, z, a: (x, d, z + 9 * cos(a) * smooth((47 - z) / 26) - (0 if self.lite else 0.55 * exp(-(((abs(x) - 11.5) / 0.42) ** 2)) * smooth((z - 20) / 10))),
        )
        rows = []
        for i in range(41):
            a = (i / 20 - 1) * 1.48
            rows.append(
                [
                    (
                        32 * sin(a),
                        cos(a) * (42 + 10 * cos(tau * j / 12)),
                        17 + (14 if self.lite else 9.5) * cos(a) - (2.5 if self.lite else 1.5) * sin(tau * j / 12) - (0 if self.lite else 3.2 * cos(a) * cos(tau * j / 12)),
                    )
                    for j in range(12)
                ]
            )
        self.surface('Peak', '38383f' if self.lite else '232329', rows)
        self.trim(
            'Visor edge',
            '4c4845' if self.lite else '2b2b31',
            [
                (32 * sin(a), 51.8 * cos(a), 17 + (14 if self.lite else 6.3) * cos(a))
                for a in [(i / 20 - 1) * 1.48 for i in range(41)]
            ],
            0.64,
            detail=1,
        )

    def top_color(self, night):
        if night:
            return 'af7768' if self.small else '596368'
        return 'f0dbbf' if self.small else '50555e' if self.lite else '363a40'

    def body(self):
        for night in (False, True):
            layer = 'Night ' if night else ''
            color = self.top_color(night)
            pants = ('895648' if self.small else '3f4b51') if night else (('ae8068' if self.lite else 'bb7856') if self.small else '535862' if self.lite else '3a3d44')
            self.jacket(layer, color)
            self.at(layer + 'Waist', (0, 0, self.hip))
            w = 43 if self.small else 51

            def seat(x, d, z, a):
                if not self.small:
                    # The legs part in a soft arch, not in a square block.
                    z += 9 * exp(-((x / 9) ** 2)) * smooth((-z - 6) / 26)
                return x, d - smooth(cos(a)) * smooth(-z / 25) * (16 if self.lite else 7), z

            self.loft(
                'Seat',
                pants,
                # The seat closes in a soft arch between the legs.
                [(z + (0 if self.small else -19 * smooth((-z - 6) / 27)), a, b) for z, a, b in ((-41, 2, 6), (-40, w * 0.2, 11), (-37.5, w * 0.4, 16), (-33, w * 0.68, 21))] + [(-22, w * 0.93, 29), (6, w, 31), (23, w * 0.96, 30), (39, w * 0.82, 25)],
                power=0.85,
                warp=seat,
            )
            for s in (-1, 1):
                self.arm(s, layer, color)
                self.leg(s, layer, pants)
                if not night:
                    self.hand(s)

    def figure(self, y, z, collar):
        """The body from the side: a rounded chest and upper back over a slimmer waist."""
        ease = 0.84 if self.small else 1

        def at(height, reach):
            return exp(-(((z - height) / (reach * ease)) ** 2))

        if y > 0:
            return y + (4.4 * at(collar - 58 * ease, 25) - 2.6 * at(collar - 108 * ease, 26)) * smooth(y / 24)
        return y + (5.6 * at(collar - 108 * ease, 32) - (1.4 if self.small else 2.4) * at(collar - (62 if self.small else 48) * ease, 26) + (0.8 if self.small else 2.4) * at(collar - 13 * ease, 9)) * smooth(-y / 24)

    def jacket(self, layer, color):
        m, r = self.small, self.scale
        # Hem, break, shoulder and stand in the hip frame.
        gap = (12 if m else 8) if layer else (14 if m else 18)
        # Anchor the garment to the torso. Eye height changes with skull
        # size while the chin and shoulder line stay at the same height.
        collar = (412 if m else 467) - self.hip - gap
        cream = 'd7bea3' if not layer else ('ffd8b6' if m else 'b2bcba')
        self.at(layer + 'Chest', (0, 0, self.hip))
        # His neck carries a wider jaw.
        neck = r * (1.12 if m else 1.16)
        self.loft(
            'Neck',
            lambda x, d, z: mix(rgb(self.skin), rgb('c16349'), 0.45 * smooth((z - collar - 4) / 31)),
            [
                (collar - 28, 17 * r, 16 * r),
                *([] if not m else [(collar - 14, 20 * r, 20 * r), (collar - 8, 17 * r, 17.6 * r)]),
                (collar + 1, 13 * neck, 14 * neck),
                (collar + 27, 12.8 * neck, 14 * neck),
                (collar + 41, 15 * neck, 16 * neck),
                (collar + 61, 12 * neck, 14 * neck),
            ],
            n=32 if self.lite else 238,
        )
        self.at(layer + self.top, (0, 0, self.hip))

        # The front of the roll neck dips lower than the nape.
        def rim(x, d, z, a):
            rib = 1 + 0.016 * cos(34 * a) * smooth((z - collar + 9.5) / 3)
            return x * rib, d * rib, z - 3 * cos(a) * smooth((z - collar + 16) / 14)

        def knitted(x, d, z, a):
            rib = 1 if self.lite else 1 + 0.009 * cos(40 * a)
            return x * rib, self.figure(d * rib, z, collar), z

        if not m:
            self.loft(
                'Roll collar',
                cream,
                [
                    (collar - 21, 21 * r, 22 * r),
                    (collar - 13, 17.2 * r, 18.2 * r),
                    (collar - 11.6, 18.2 * r, 19.3 * r),
                    (collar - 9.5, 18.3 * r, 19.4 * r),
                    (collar - 3, 17.3 * r, 18.5 * r),
                    (collar + 1.5, 16.9 * r, 17.9 * r),
                    (collar + 3.3, 16.0 * r, 16.9 * r),
                    (collar + 3.6, 14.8 * r, 15.8 * r),
                    (collar + 2.6, 12.7 * r, 13 * r),
                ],
                n=32 if self.lite else 272,
                warp=rim,
            )
        knit = [
            (-9, 28 * r, 29.5),
            (-8, 34 * r, 31),
            (6, 40 * r, 32),
            (46, 42 * r, 33),
            (97, 39 * r, 34),
            (collar - 38, 38 * r, 31),
            (collar - 19, 28 * r, 23),
            (collar - 12, 16 * r, 17 * r),
        ]
        if layer or m:
            # Match the 77 mm drop and 132 mm depth used by hemMotion.
            def ease(x, d, z, a):
                rear = smooth(-d / 32) * smooth((8 - z) / 23) if layer else 0
                if not self.lite:
                    # Knit pulls in soft folds from the armpit towards the chest.
                    across, rise = 47 * r - abs(x), z - collar + 50
                    far, turn = hypot(across, rise), atan2(rise, across) + (0.1 if x > 0 else 0)
                    pull = sum(k * exp(-(((turn - t) / 0.13) ** 2)) for t, k in (((0.98, 0.7), (0.62, -0.6), (0.22, 0.8), (-0.12, -0.6), (-0.5, 1.0), (-0.9, -0.7)) if x > 0 else ((0.75, 0.6), (0.4, -0.5), (-0.3, 0.9), (-0.68, -0.6), (-1.05, 0.7))))
                    d += copysign(1.5, d) * smooth((abs(x) - 17) / 14) * pull * smooth((far - 4) / 9) * smooth(((50 if x > 0 else 36) - far) / 26)
                    if m and d > 0:
                        # The arm on her hip draws the cloth towards the waist.
                        for low, deep, reach in ((74, 1.3, 34), (93, 1.0, 26), (112, 0.8, 20)):
                            q = z - collar + low - 0.6 * (x - 46)
                            d += deep * (exp(-((q / 4.6) ** 2)) - 0.6 * exp(-(((q + 6.4) / 3.8) ** 2))) * smooth((x - 48 + reach) / 14) * smooth(d / 16)
                d = self.figure(d, z, collar)
                rib = 1 if self.lite else 1 + (0.026 if m else 0.013) * cos((52 if m else 40) * a) * smooth((z - collar + 13.6) / 0.5)
                if not (layer or self.lite):
                    # Ribbed hem on her light sweater.
                    rib += 0.017 * cos(64 * a) * smooth((-8 - z) / 1.6)
                if not layer:
                    # Room for the thighs in front.
                    d += 8 * smooth(d / 20) * smooth((26 - z) / 32)
                    # The body gathers softly into the hem.
                    gather = 1 + 0.015 * (sin(17 * a) + 0.7 * sin(27 * a + 1.3)) * exp(-(((z + 3) / 9) ** 2))
                    x, d = x * gather, d * gather
                return x * rib, (d - 3.9 * rear) * rib, z + 6.6 * rear - 3 * cos(a) * smooth((z - collar + 22) / 10)

            self.loft(
                'Jersey',
                color,
                [
                    *(
                        [(-27, 50 * r, 34.7), (-26, 52 * r, 35.1), (-19, 52 * r, 35.1), (-16, 53 * r, 35), (24, 50 * r, 34)]
                        if layer
                        # A short light sweater gathered into its ribbed hem.
                        else [(-21.6, 50.4 * r, 31.4), (-23.0, 51.2 * r, 32.2), (-23.2, 52 * r, 33), (-22.2, 52.8 * r, 33.8), (-20, 53 * r, 34), (-11, 52.6 * r, 33.6), (-8.8, 54.6 * r, 35), (-6.4, 58.2 * r, 37.2), (-1, 60 * r, 38.6), (8, 58.8 * r, 38), (30, 54 * r, 35.6)]
                    ),
                    (93, 49 * r, 33),
                    # His collar sits lower under the longer chin, his shoulders do not.
                    *([] if m else [(collar - 52, 52.4 * r, 32.8)]),
                    (collar - 37 + (0 if m else 2), 53.6 * r, 31.4),
                    (collar - 26 + (0 if m else 4.4), 51.4 * r, 27 if m else 29),
                    (collar - 16 + (0 if m else 1.2), 41 * r, 21.4 if m else 24),
                    *([
                        (collar - 12.4, 26 * r, 24.4 * r), (collar - 11.9, 24.6 * r, 24.2 * r), (collar - 11.6, 24.6 * r, 24.7 * r), (collar - 10.2, 22.8 * r, 23.6 * r),
                        (collar - 8.6, 21.0 * r, 21.9 * r), (collar - 8.1, 20.0 * r, 21.0 * r), (collar - 8.4, 19.0 * r, 20.0 * r), (collar - 10, 17.6 * r, 18.6 * r)] if not m else [
                        # Her neckband is a soft rolled rib of its own.
                        (collar - 12.6, 25 * r, 21.6 * r), (collar - 12.2, 24 * r, 21.4 * r), (collar - 11.4, 24.4 * r, 22.4 * r), (collar - 9.6, 23.4 * r, 21.8 * r), (collar - 7.4, 21.6 * r, 20.6 * r),
                        (collar - 6.2, 20.0 * r, 19.4 * r), (collar - 6.0, 18.9 * r, 18.6 * r), (collar - 6.8, 17.8 * r, 17.8 * r), (collar - 10, 17.0 * r, 17.2 * r)]),
                ],
                n=32 if self.lite else 320,
                detail=2 if self.lite else 9,
                power=0.89,
                warp=ease,
            )
            if layer:
                self.loft(
                    'Piped hem', cream, [(-24, 52.25 * r, 35.35), (-22, 52.3 * r, 35.35)], n=32, power=0.89, warp=ease
                )
            return
        self.loft('Merino', cream, knit, n=32 if self.lite else 320, power=0.9, warp=knitted)
        self.blazer(color, collar)

    def blazer(self, color, collar):
        """A single-breasted blazer: waisted, buttoned high and cut away below the buttons."""
        r, lite = self.scale, self.lite
        # Height, half width, half depth and half of the front opening.
        sections = [
            (-35, 56, 33, 26),
            (-34, 57, 33.6, 21.5),
            (-31, 57, 34.4, 16.6),
            (-26, 56.8, 35.4, 13),
            (-18, 56, 36.2, 10),
            (-6, 54.4, 36.6, 7.4),
            (8, 52, 36.6, 5),
            (22, 50.2, 36.5, 2.6),
            (36, 49.6, 36.6, 1),
            (62, 49.8, 36.9, 1),
            (78, 50.4, 37, 3.6),
            (100, 51.7, 37, 8),
            # Padded shoulders, so the sleeve is set in at the point of the shoulder.
            (collar - 46, 60, 34, 12.4),
            (collar - 26, 59.5, 31.5, 13.6),
            (collar - 17, 57.5, 28.6, 14.2),
            (collar - 11.5, 52, 25.4, 14.7),
            (collar - 6.5, 38.5, 22.6, 15),
            (collar - 2.5, 23, 21, 15.2),
            (collar + 1.5, 20, 20.5, 15.6),
            (collar + 1.9, 18.8, 19.5, 15.4),
            (collar, 18, 18.8, 15),
        ]
        outer = interpolate(sections[:-2], 3 if lite else 8)

        def drag(x, y, z):
            """Cloth pulls from the buttons up towards the chest and the side seam."""
            if lite or y < 0:
                return 0
            across, rise = abs(x) - 2, z - 49
            far, turn = hypot(across, rise), atan2(rise, across) + (0.07 if x > 0 else 0)
            fold = sum(k * exp(-(((turn - t) / 0.085) ** 2)) for t, k in ((0.98, 0.7), (0.66, -0.7), (0.3, 1.0), (0.02, -0.8), (-0.35, 0.7), (-0.6, -0.6)))
            return 2.4 * fold * smooth((far - 12) / 14) * smooth((52 - far) / 24) * smooth(y / 14)

        def drape(w, d, a, z):
            """One point of the cloth at an angle around the body."""
            x, y = w * signed(sin(a), 0.86), d * signed(cos(a), 0.86)
            fold = 1.15 * sin(7 * a + 0.013 * z) * smooth((112 - z) / 135) + drag(x, y, z)
            # Keep room across the moving thighs and roll the front hem upward.
            lap = smooth(y / 20) * smooth((16 - z) / 48)
            if y < 0 and not lite:
                # The centre seam of the back.
                fold += 0.8 * exp(-((x / 1.5) ** 2)) * smooth((collar - 14 - z) / 5)
            return x, self.figure(y, z, collar) + fold + lap * 11, z + lap * 6 + smooth((z - collar + 30) / 40) * (-3 * cos(a))

        def girth(z):
            a, b = next((a, b) for a, b in pairwise(outer) if a[0] <= z <= b[0])
            return mix(a, b, (z - a[0]) / (b[0] - a[0]))[1:]

        def angle(x, w):
            return copysign(asin(min(0.999, abs(x) / w) ** (1 / 0.86)), x)

        def on(x, z, lift=0):
            """The cloth seen from the front at (x, z), raised by a layer."""
            w, d, _ = girth(z)
            px, py, pz = drape(w, d, angle(x, w), z)
            return px, py + lift, pz

        rows = []
        around = 48 if lite else 192
        for z, w, d, gap in interpolate(sections, 3 if lite else 8):
            if not lite:
                # The stand stays inside the collar that falls over it.
                slim = 1 - 0.05 * smooth((z - collar + 7) / 5)
                w, d = w * slim, d * slim
            start = angle(gap, w)
            ring = [drape(w, d, start + (tau - 2 * start) * j / around, z) for j in range(around + 1)]
            # The front edge turns under, so it reads as folded cloth.
            for k, s in ((0, 1), (-1, -1)):
                x, y, h = ring[k]
                under = [(x + s * 6, y - 3.2, h), (x + s * 0.5, y - 1.5, h)]
                ring = under + ring if k == 0 else ring + under[::-1]
            rows.append(ring)
        rows.insert(0, [(x * 0.95, y * 0.95, z + 3) for x, y, z in rows[0]])
        self.surface('Open coat', color, rows, caps=False, wrap=False)

        def sheet(name, tint, face, sink=2.6):
            """A lined layer of cloth from a grid of raised points."""
            back = [[(x * 0.97, y - sink, z) for x, y, z in reversed(row)] for row in face]
            self.surface(name, tint, [a + b for a, b in zip(face, back)])

        def spline(points, count):
            """Smooth rows of (x, z) pairs through the pattern points."""
            p = np.array(points, dtype=float)
            at = np.linspace(0, len(p) - 1, count)
            slope = np.gradient(p, axis=0)
            i = np.minimum(at.astype(int), len(p) - 2)
            u = (at - i)[:, None]
            return (2 * u**3 - 3 * u**2 + 1) * p[i] + (u**3 - 2 * u**2 + u) * slope[i] + (3 * u**2 - 2 * u**3) * p[i + 1] + (u**3 - u**2) * slope[i + 1]

        # The left front laps over the right one between the break and the cutaway.
        def lap(z):
            free = -5.2 + (girth(z)[2] + 5.2) * smooth((35 - z) / 19)
            return free + 0.85 * max(0, z - 62)

        heights = np.linspace(16, 70, 10 if lite else 40)
        across = 6 if lite else 12
        face = []
        for i, z in enumerate(heights):
            x0, row = lap(z), []
            for j in range(across):
                u = j / (across - 1)
                lift = 1.5 * smooth((1 - u) / 0.7) * smooth((z - 15) / 9) - 0.9 * smooth(u / 0.8) - (0.7 if j == 0 else 0)
                row.append(on(x0 + (14 - x0) * u, z, lift))
            face.append(row)
        sheet('Open coat', color, face)

        # Lapels: rows run from the roll line to the outer edge, the last one is the gorge.
        pattern = [
            (1.0, 61, 3.0, 61.5),
            (2.0, 69, 9.5, 71.5),
            (4.0, 79, 17.5, 85),
            (6.2, 91, 25, 99.5),
            (8.4, 105, 31, 114.5),
            (10.6, 120, 34.8, 129),
            (12.4, collar - 41, 36.4, collar - 37),
            (14.1, collar - 27, 38, collar - 31.5),
            (15.3, collar - 15, 37.6, collar - 29),
        ]
        cloth = '383c43'
        wide = 9 if lite else 18
        for s in (-1, 1):
            face, edge = [], []
            for x0, z0, x1, z1 in spline(pattern, 14 if lite else 72):
                row = []
                for i in range(wide):
                    u = i / (wide - 1)
                    x, z = x0 + (x1 - x0) * u, z0 + (z1 - z0) * u
                    # The upper lapel starts at the free edge of the left front.
                    shift = 6.2 * smooth((76 - z) / 15) if s > 0 else 0
                    lift = 1.4 + 1.4 * sin(pi * u**0.55) + (0 if lite else 0.8 * smooth((u - 0.7) / 0.25)) + (0.9 if s > 0 else 0) * smooth((86 - z) / 20) - (0.6 if i in (0, wide - 1) else 0)
                    # The roll grows softly out of the closed front.
                    lift = 0.5 + (lift - 0.5) * smooth((z - 58) / 11) if not lite else lift
                    if not lite:
                        # Its top end tucks under the collar.
                        lift -= 2.6 * smooth((z - collar + 21.5) / 3) * smooth((27 - x) / 5)
                    px, py, pz = on(s * x - shift, z, lift + (1.1 if s > 0 and not lite else 0) * smooth((74 - z) / 10))
                    row.append((px, py, pz))
                face.append(row if s > 0 else row[::-1])
                p, q = row[-2], row[-1]
                edge.append(tuple(0.5 * (a + b) for a, b in zip(p, q)))
            sheet('Notched lapel', cloth, face, 4)
            if not lite:
                top = face[-2] if s > 0 else face[-2][::-1]
                self.stitch(color, [(x, y + 0.15, z) for x, y, z in edge[6:-2] + top[-2:5:-1]])

        # The collar falls from the neck and ends above the lapel with one clear notch.
        steps = 40 if lite else 200
        fall = 6 if lite else 14

        def across(x, z):
            return angle(x, girth(z)[0])

        # From the front end to the nape: the roll line (angle, z), then the free edge.
        course = []
        for near, far in (
            ((None, -21.5), (27.0, -18.0)),
            ((None, -12.5), (30.4, -14)),
            ((None, -5.5), (33.6, -9.8)),
            ((None, 0.2), (37.4, -7.0)),
            ((1.24, 1.3), (1.3, -6.8)),
            ((1.85, 1.3), (1.85, -7.4)),
            ((2.5, 1.3), (2.5, -10)),
            ((pi, 1.3), (pi, -11.8)),
        ):
            z, h = collar + near[1], collar + far[1]
            course.append((near[0] or across(girth(z)[2] - 0.3, z), z, across(far[0], h) if far[0] > 4 else far[0], h))
        half = spline(course, steps // 2 + 1)
        # In front both edges are straight lines on the chest, whatever the slope under them.
        for row, t in zip(half, np.linspace(0, 7, len(half))):
            if t < 3:
                row[0] = across(girth(row[1])[2] - 0.3, row[1])
                row[2] = across(np.interp(t, (0, 1, 2, 3), (27.0, 30.2, 33.6, 37.4)), row[3])
        # Ease the bend where the front turns around the neck.
        for _ in range(1 if lite else 26):
            half[1:-1] = (half[:-2] + 2 * half[1:-1] + half[2:]) / 4
        path = [(1, *row) for row in half] + [(-1, *row) for row in half[-2::-1]]
        rows, hem = [], []
        for i in range(-1, fall + 3):
            u = min(1, max(0, i / fall))
            lift = (0.7 + 1.6 * sin(pi / 2 * min(1, u / 0.3)) - (0 if lite else 1.2) * smooth((u - 0.35) / 0.6) if i < fall else 1.6 if lite else 0.9) - (2 if i < 0 else 1.3 if i == fall + 1 else 3.6 if i == fall + 2 else 0)
            crown = 1.3 * exp(-((u / 0.14) ** 2)) if i >= 0 else 0
            ring = []
            for s, a, z, b, h in path:
                height = min(collar + 1.45, z + (h - z) * u)
                w, d, _ = girth(height)
                x, y, top = drape(w + lift, d + lift, a + (b - a) * u, height)
                ring.append((s * x, y, top + 0.45 * lift + crown))
            if i == fall - 1:
                hem = ring
            # Folded ends in front, where the notch shows the thickness.
            ends = [(x, y - sink, top - 0.2) for (x, y, top), sink in ((ring[0], 3.2), (ring[0], 1.6), (ring[-1], 1.6), (ring[-1], 3.2))]
            rows.append(ends[:2] + ring + ends[2:])
        self.surface('Open coat', color, rows, caps=False, wrap=False)
        if not lite:
            self.stitch(color, [(x * 1.004, y * 1.004 + 0.1, z + 0.1) for x, y, z in hem[1:-1]])
            for s in (-1, 1):
                edge = [z for z in np.linspace(-31, 32 if s < 0 else 17.5, 48)]
                self.stitch(color, [on(s * (girth(z)[2] + 1.9), z, 0.1) for z in edge])
            self.stitch(color, [on(lap(z) + 1.9, z, 1.62 * smooth((z - 15) / 9) + 0.1) for z in np.linspace(18, 61, 44)])

        for z in (57, 37):
            x, y, z = on(-1.4, z, 1.7)
            self.bean('Horn', '4a3a2f', (x, y + 0.5, z), (3.3, 1.3, 3.3), 16)
            if lite:
                self.bean('Horn', '2a211c', (x, y + 1.4, z), (1.6, 0.55, 1.6), 10)
                continue
            self.trim('Horn', '5b4738', [(x + 2.6 * cos(tau * i / 24), y + 1.25, z + 2.6 * sin(tau * i / 24)) for i in range(25)], 0.55, detail=1)
            for i in range(4):
                a = tau * (i + 0.5) / 4
                self.bean('Horn', '17110e', (x + 0.95 * cos(a), y + 1.6, z + 0.95 * sin(a)), (0.42, 0.4, 0.42), 10)

        def patch(x0, x1, z0, z1, slant=0):
            face = []
            for v in (0, 0.05, 0.3, 0.6, 0.92, 1):
                row = []
                for i in range(13):
                    u = i / 12
                    x = x0 + (x1 - x0) * u
                    row.append(on(x, z0 + (z1 - z0) * v + slant * (x - x0), 0.4 if i in (0, 12) or v in (0, 1) else 1.0))
                face.append(row)
            sheet('Notched lapel', cloth, face)

        patch(24, 45, -7.4, 3.6, 0.06)
        patch(-45, -24, -7.4, 3.6, -0.06)
        # Welt pocket on the chest.
        patch(31, 46, 95, 100.8, 0.12)

    def stitch(self, color, path):
        """Tonal topstitching: a thread that dives under the cloth between stitches."""
        p = np.array(path, dtype=float)
        far = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
        points, sizes = [], []
        for k in range(int(far[-1] / 2.1)):
            for step, sink, wide in ((0.0, 0.5, 0.04), (0.15, 0.0, 0.24), (0.75, -0.1, 0.3), (1.35, 0.0, 0.24), (1.5, 0.5, 0.04)):
                x, y, z = (np.interp(2.1 * k + step, far, p[:, i]) for i in range(3))
                away = hypot(x, y) or 1
                points.append((x - sink * x / away, y - sink * y / away, z))
                sizes.append(wide)
        self.trim('Stitch', '%02x%02x%02x' % tuple(min(255, int(int(color[i:i + 2], 16) * 1.35 + 12)) for i in (0, 2, 4)), points, sizes, n=5, detail=1)

    def sleeve(self, s, layer, color):
        t, r = str(s), self.scale
        fit = knit_fit(bool(layer)) if self.small and self.lite else None
        upper = self.rig['Sleeve' + t]['pivot']
        x, _, elbow = self.rig['Forearm' + t]['pivot']
        hand = self.rig['Cup' if s > 0 else 'Palm-1']['pivot']
        reach, rise = elbow - hand[2], upper[2] - elbow
        self.at(layer + 'Sleeve' + t, (x, 0, elbow))
        # The wrist sits a little outside the elbow.
        tilt, wide = (4.5, 1.6) if self.small else (2, 0)
        rows = [
            (-reach + 17, 13 + wide, 14 + wide, s * tilt, 13),
            (-reach + 18, 15 + wide, 16 + wide, s * tilt, 13),
            (-reach + 27, 15.5 + wide, 16.5 + wide, s * (1 + tilt / 2), 10.5),
            (-reach + 32, 17.5, 19, s * 2, 9.5),
            (-reach + 41, 17, 18.5, s * 2, 7),
            (-35, 19, 20, s * 2, 4),
            (-24, 20.5, 21, s * 2, 2),
            (-16, 20.2, 21, s * 1.6, 1),
            (-9, 21, 21.3, s, 0),
            (0, 20.8, 22, 0, 0),
            (9, 20.6, 22, -s, 0),
            (16, 20.4, 21.5, -s * 2, 0),
            (24, 20, 21.4, -s * 3, 1),
            (35, 19.8, 21.4, -s * 5.2, 1.5),
            (rise * 0.68, 20, 22, -s * 10.8, 3),
            *(
                [
                    (rise - 13, 18.5, 20, -s * 18, 3),
                    (rise - 6, 16, 18, -s * 20.8, 2),
                    (rise + 1, 13, 15, -s * 24.7, 1),
                    (rise + 5, 8.5, 10, -s * 30, 1),
                    (rise + 8, 2, 3, -s * 36, 1),
                ]
                if layer or self.small
                # The blazer sleeve is set in at the point of the shoulder.
                else [
                    (rise - 15, 17.6, 20, -s * 13.5, 2.5),
                    (rise - 9, 16, 18.5, -s * 15.5, 2),
                    (rise - 4, 13, 15.5, -s * 18.5, 1),
                    (rise - 1, 9, 10.5, -s * 22, 1),
                    (rise + 0.5, 2, 3, -s * 25, 1),
                ]
            ),
        ]
        factor = r * (0.88 if layer or self.small else 0.95)
        # A few broad folds. Small ripples only make the outline nervous.
        calm = (0.6 if layer or self.small else 0.65) * (1 if self.lite else 0.95)

        def creases(x, d, z, a):
            q = z + 5.2 * sin(a + 0.035 * z) + s * x * 0.28 + s * 2
            broad = 2.72 * exp(-(((q + 23) / 5.2) ** 2)) - 2 * exp(-(((q + 15) / 5.5) ** 2))
            ridge = 0.94 * exp(-(((q - 26) / 7) ** 2)) - 0.76 * exp(-(((q - 18) / 6) ** 2))
            volume = (broad + ridge) * (0.64 + 0.36 * cos(a)) + 0.85 * sin(4 * a + 0.03 * z) * smooth(
                (59 - abs(z)) / 26
            )
            # Broad bias wrinkles meet on the outside of the elbow.
            wave = z + 8 * cos(a + 0.62 * s) + 3 * sin(2 * a + 0.21 * s) - 5
            welt = (2.35 * exp(-(((wave - 7) / 4.3) ** 2)) - 2.46 * exp(-(((wave + 1) / 4.4) ** 2))) * (
                0.43 + 0.48 * cos(a)
            )
            volume += welt
            if not layer and not self.small:
                # Diagonal tuck below the elbow where the cloth gathers towards the wrist.
                crease = z + 24 + s * (5.5 + 0.44 * x) - 0.32 * d
                pinch = 2.35 * exp(-(((crease + 5.3) / 4.7) ** 2)) - 3.2 * exp(-((crease / 3.6) ** 2))
                volume += pinch * smooth(0.52 + s * sin(a) * 0.47 + cos(a) * 0.34)
                volume += 0.31 * welt
            volume *= calm
            return x + volume * sin(a), d + volume * cos(a), z

        def wool(x, d, z):
            q = z + s * x * 0.3 + d * 0.14
            valley = 0.32 * exp(-(((q + 14) / 6) ** 2)) + 0.13 * exp(-(((q - 15) / 5) ** 2))
            if fit:
                # A shallow, local occlusion tint on the inner seam.
                # Follow the knit bias, leaving the outer arc unpainted.
                inside = smooth((s * x + 7) / 20)
                crease = (z + fit.bias * d + 1) / (fit.fold_width * 1.5)
                valley = max(valley * fit.shadow, fit.contact * inside * exp(-crease**2))
            return tuple(c * (1 - valley) for c in rgb(color))

        detail = (3 if not layer and not self.small else 2) if self.lite else 7
        if fit:
            # Keep the original sections and halve the spacing only
            # where the outside of the elbow stretches during a wave.
            rows = [row for i, row in enumerate(interpolate(rows, 4))
                    if i % 2 == 0 or abs(row[0]) < 30]
            detail = 1
        sleeve = self.loft(
            'Dolman',
            wool,
            [(z, w * factor, d * factor, u * r, v) for z, w, d, u, v in rows],
            n=24 if self.lite else 120,
            detail=detail,
            power=0.96,
            warp=creases,
        )
        if not (layer or self.small or self.lite):
            for i in range(3):
                z, a = -reach + 21.5 + 4.4 * i, s * 0.95
                p = creases(s * tilt * r * 0.8 + 15.3 * factor * sin(a), 12 + 16.3 * factor * cos(a), z, a)
                self.bean('Horn', '4a3a2f', (p[0] + 0.5 * sin(a), p[1] + 0.5 * cos(a), p[2]), (1.7, 1.2, 1.7), 14)
        return sleeve

    def arm(self, s, layer, color):
        self.sleeve(s, layer, color)
        t = str(s)
        hand = self.rig['Cup' if s > 0 else 'Palm-1']['pivot']
        cuff = '806051' if self.small else '3e494e'
        self.at(layer + 'Forearm' + t, (hand[0], -hand[1], hand[2]))
        self.loft('Wrist', self.skin, [(3, 5.3, 6.2), (8, 5.9, 6.8), ((24, 8.6, 8.9, -s * 2, -4) if self.lite else (17, 6.4, 7, 0, -1.6))], n=16)
        if self.small and not layer and (s > 0 or self.lite):
            self.loft(
                'Bangle',
                'a67236' if self.lite else 'c69a62',
                [(5.0, 9.2, 10.0, 0, -0.6), (5.8, 9.8, 10.6, 0, -0.6), (6.7, 9.4, 10.2, 0, -0.7)],
                n=20,
            )
        # Her sweater and his roll neck end in a ribbed wristband.
        ribbed = not self.lite
        slim = (0.86 if self.small else 1.02) if layer else 0.9 if self.small else 0.96
        self.loft(
            'Cuff',
            cuff if layer else (color if self.small else 'd7bea3'),
            [
                (8.4, 10.6 * slim, 11.4 * slim, 0, -1),
                (9.2, 12 * slim, 12.8 * slim, 0, -1),
                (16, 12.2 * slim, 13 * slim, 0, -1.6),
                (20, 11 * slim, 11.8 * slim, 0, -2),
                (24, 8.6 * slim, 9.4 * slim, 0, -2),
            ],
            n=160 if ribbed else 20,
            detail=4 if ribbed else 2,
            warp=(lambda x, d, z, a: (x * (1 + 0.022 * cos(26 * a) * smooth((19 - z) / 4)), d * (1 + 0.022 * cos(26 * a) * smooth((19 - z) / 4)), z)) if ribbed else None,
        )

    def hand(self, s):
        key = 'Cup' if s > 0 else 'Palm-1'
        x, y, z = self.rig[key]['pivot']
        self.at(key, (x, -y, z))
        # One continuous skin: palm, knuckles, webbing and digits. Solved for the
        # right hand, whose palm faces -x, then mirrored.
        lengths, spread = (13.6, 15.8, 14.4, 10.8), 5.05
        digits = []
        for index, length in enumerate(lengths):
            d = 7.5 - spread * index
            fan = (1.1, 0.3, -0.4, -1.3)[index]
            curl = (0.55, 0.8, 1.0, 1.2)[index]
            size = 0.9 if index == 3 else 1
            path = [
                (0.9, d * 0.92, -1.5),
                (1.7 - 0.9 * curl, d + fan * 0.6, -6 - length * 0.42),
                (0.9 - 2.6 * curl, d + fan, -5.6 - length * 0.8),
                (0.2 - 4.0 * curl, d + fan, -4.9 - length),
            ]
            # Leave a channel between adjacent digits on the mobile
            # distance grid. A shared cell otherwise joins fingertips
            # and leaves a hole in the web when the fingers spread.
            if self.lite:
                size *= 0.9
            digits.append((path, [g * size for g in (2.95, 2.62, 2.42, 2.2)]))
        thumb = (
            [(-1.0, 4.6, 7), (-3.0, 8.8, 2.5), (-5.0, 11.6, -3), (-6.4, 11.9, -8.6)],
            [3.7, 3.9, 3.05, 2.55],
        )

        def digit(q, path, sizes, k=1.1):
            f = capsule(q, path[0], path[1], sizes[0], sizes[1])
            for (a, b), (g, h) in zip(list(pairwise(path))[1:], list(pairwise(sizes))[1:]):
                f = join(f, capsule(q, a, b, g, h), k)
            return f

        def palm(q):
            f = ellipsoid(q, (0.2, 0, 1.5), (5.0, 10.4, 9.4))
            f = join(f, ellipsoid(q, (-1.7, 5.4, 1.6), (4.5, 5.2, 6.2)), 3)
            f = join(f, ellipsoid(q, (-1.4, -5.4, 3.4), (4.2, 4.6, 7.2)), 3)
            squash = np.array([1, 0.87, 1])
            return join(f, capsule(q * squash, (0, -0.2, 6), (0, -0.4, 13 if self.lite else 8.4), 6.3, 6.5 if self.lite else 5.6), 5)

        def field(q):
            f = palm(q)
            fingers = [digit(q, *part) for part in digits]
            web = fingers[0]
            for other in fingers[1:]:
                web = join(web, other, 0.45)
            return join(join(f, web, 3.2), digit(q, *thumb), 3.4)

        verts, faces = isosurface(field, (-13, -15.5, -24), (9, 16.5, 21), 1.1 if self.lite else 0.8)
        near = np.stack([digit(verts, *part) for part in digits], -1)
        share = np.exp(-(near - near.min(-1, keepdims=True)) / 0.7)
        order = (share * np.arange(4)).sum(-1) / share.sum(-1)
        opposed = np.clip(0.5 + (np.minimum(near.min(-1), palm(verts)) - digit(verts, *thumb)) / 2.4, 0, 1)
        # Warm knuckles and fingertips, a rosy palm and pale nails.
        tone = np.tile(np.array(rgb(self.skin)), (len(verts), 1))
        warm, nail = np.array(rgb('e2806a')), np.array(rgb('ffd9c8'))
        z = verts[:, 2]
        tip = 0.32 * np.clip((-z - 11) / 7, 0, 1) + 0.2 * np.exp(-(((z + 4.5) / 2.4) ** 2)) * (verts[:, 0] > 0.6)
        tip = np.maximum(tip, 0.3 * opposed * np.clip((-z - 1) / 7, 0, 1))
        tip = np.maximum(tip, 0.16 * (verts[:, 0] < -2.5))
        tone += (warm - tone) * tip[:, None]
        for path, sizes in [*digits, thumb]:
            a, b = np.array(path[-2]), np.array(path[-1])
            along = (b - a) / np.linalg.norm(b - a)
            back = np.array([1, 0, 0]) if path is not thumb[0] else np.array([0.45, 0.9, 0])
            back = back - along * (back @ along)
            back /= np.linalg.norm(back)
            q = verts - (b + back * sizes[-1])
            side = np.cross(along, back)
            on = ((q @ along) / 1.9) ** 2 + ((q @ side) / 1.45) ** 2 + ((q @ back) / 1.3) ** 2
            tone += (nail - tone) * (0.75 * np.clip((1.35 - on) / 0.6, 0, 1))[:, None]
        verts = verts * np.array([s, 1, 1]) * 1.1
        faces = faces if s > 0 else [f[::-1] for f in faces]
        data = bpy.data.meshes.new('Palm')
        data.from_pydata([xyz(v) for v in verts], [], faces)
        data.polygons.foreach_set('use_smooth', [True] * len(faces))
        tint = data.color_attributes.new(name='Tint', type='BYTE_COLOR', domain='POINT')
        tint.data.foreach_set('color', np.column_stack([np.clip(tone, 0, 1), np.ones(len(tone))]).ravel())
        data.color_attributes.active_color = tint
        for label, values in (('Digit', order), ('Opposed', opposed)):
            data.attributes.new(label, 'FLOAT', 'POINT').data.foreach_set('value', values)
        data.materials.append(self.finishes['skin'])
        obj = bpy.data.objects.new('Palm', data)
        obj['finish'] = 'skin'
        self.collection.objects.link(obj)
        obj.parent = self.parent
        obj.location = self.origin

    def leg(self, s, layer, pants):
        t, m = str(s), self.small
        x, _, knee = self.rig['Shin' + t]['pivot']
        self.at(layer + 'Thigh' + t, (x, 0, knee))
        upper = self.hip - knee
        hem = (17 if m else 19) - knee if not layer else (58 if m else 55) - knee
        w = (24 if m else 26) if not layer else 20
        rows = [
            (hem, w - 1, w + 1),
            (hem + 2, w, w + 3),
            (hem + 12, w, w + 3),
            (hem + 15, w - 0.45, w + 2.8),
            (-42, w - 1.6, w),
            (-32, w - 1.7, w - 0.1),
            (-23, w - 1.9, w + 0.8),
            (-16, w - 1.9, w + 1),
            (-8, w - 1.8, w + 2),
            (0, w - 1.6, w + 2.8),
            (8, w - 1.4, w + 3),
            (16, w - 1, w + 3.3),
            (23, w - 0.8, w + 3.4),
            (32, w - 0.6, w + 3.7),
            (44, w, w + 4.4),
            (upper * 0.75, w + 0.9, w + 5.4),
            (upper, w + 1, w + 5),
            (upper + 15, w - 2, w),
        ]
        if not m and not layer:
            rows[:4] = [
                (hem, w - 0.9, w + 1.3),
                (hem + 0.45, w - 0.3, w + 1.8),
                (hem + 1.1, w - 0.23, w + 1.94),
                (hem + 11.6, w - 0.35, w + 1.84),
                (hem + 12.2, w - 0.49, w + 1.73),
                (hem + 12.75, w - 1.12, w + 1.52),
                (hem + 15, w - 1.25, w + 1.52),
            ]
            # The long leg narrows towards the shoe.
            rows = [(z, a * k, b * k) for z, a, b in rows for k in (1 - 0.13 * smooth((4 - z) / 50),)]

        if not layer:
            # Even steps along the shin keep the cloth free of kinks.
            at = next(i for i, row in enumerate(rows) if row[0] > hem + 14)
            low, top = rows[at], rows[at + 1]
            rows[at + 1:at + 1] = [mix(low, top, k) for k in (0.12, 0.3, 0.52, 0.76)]

        def tailor(u, d, z, a):
            flare = smooth((61 - z) / 118) * 5.1 if m and not layer else smooth((-z - 21) / 53) * 0.64
            ripple = (0.305 * sin(5 * a + 0.007 * z) + 0.06 * sin(8 * a - 0.013 * z)) * flare
            tuck = smooth((z - upper + 73) / 46)
            opening = smooth((hem + 36 - z) / 34) * (d * 0.24 - 1) if not layer else 0
            inset = 3.65 * smooth((-z + 12) / 72) * smooth((-s * u + 1) / 22) if m and not layer else 0
            if m and not layer:
                across = smooth((36 - z) / 65)
                pleat = exp(-(((s * u + 14 + 0.06 * z) / 5) ** 2))
                d += 0.3 * (4.12 * pleat - 1.92 * exp(-(((s * u + 7 + 0.06 * z) / 5) ** 2))) * smooth(d / 15) * across
            if not layer:
                # Soft breaks behind the knee and above the hem, drag lines from
                # the crotch, and a pressed crease down his front.
                ripple += (0.9 if m else 1.3) * exp(-((u / (1.7 if m else 1.9)) ** 2)) * smooth(d / 14)
                # A few real folds: a round ridge with a crisp valley under it,
                # starting at one seam and dying out across the leg.
                for at, slant, wide_, deep, side in (
                    (
                        (upper * 0.95, -1.7, 3.8, 1.7, -1),
                        (upper * 0.76, -1.5, 5.0, 2.3, -1),
                        (upper * 0.52, -1.1, 4.4, 1.2, -1),
                        (9, 0.8, 4.6, 2.2, 1),
                        (-9, 0.55, 4.0, 1.5, 1),
                        (hem + 26, -0.6, 3.8, 1.9, -1),
                        (hem + 16, 0.4, 3.0, 1.2, 1),
                    )
                    if s > 0
                    else (
                        (upper * 0.9, -1.3, 4.6, 2.3, -1),
                        (upper * 0.74, -1.8, 3.6, 1.3, -1),
                        (upper * 0.6, -1.4, 4.8, 1.6, -1),
                        (16, 0.35, 4.0, 1.3, 1),
                        (-2, 0.65, 4.6, 2.2, 1),
                        (hem + 32, 0.45, 3.8, 1.7, 1),
                        (hem + 19, -0.5, 3.2, 1.3, -1),
                    )
                ):
                    if self.lite:
                        wide_ *= 1.45  # as soft as the coarser phone mesh can hold
                    q = z - at - slant * s * u + 1.2 * sin(a + at)
                    ripple += deep * (exp(-((q / wide_) ** 2)) - 0.7 * exp(-(((q + 1.45 * wide_) / (0.75 * wide_)) ** 2))) * smooth(0.45 + side * s * sin(a) * 0.8) * (1 - 0.4 * sin(a) ** 6)
                # Side seam and inseam.
                ripple -= 0.7 * (not self.lite) * exp(-(((abs(sin(a)) - 1) / 0.0011) ** 2)) * smooth((z - hem - 1) / 2)
            return (
                u * (1 - tuck * 0.094) - s * tuck * (4.6 if m else 4.4) + (ripple + flare) * sin(a) + s * inset,
                d * (1 - tuck * 0.16) + (ripple + flare) * cos(a),
                z + opening + (0.21 * ripple * smooth((-z - 36) / 22) if m else 0),
            )

        if layer:
            self.loft('Night leg', pants, rows, n=32, detail=1, power=0.92, warp=tailor)
        else:
            # Turn the cloth into the leg. Leave a dark, open bell around the calf.
            _, width, depth = rows[0]
            seam = [
                (hem + 17, width - 5, depth - 6),
                (hem + 3, width - 1, depth - 1),
                (hem + 0.15, width - 0.65, depth - 0.65),
            ]

            def textile(x, d, z):
                fold = 0.88 + 0.12 * smooth((z - hem) / 13)
                weave = 0.956 + 0.044 * cos(0.23 * x + 0.014 * z)
                return mix(rgb('70422f' if m else '1b1919'), rgb(pants), fold * weave)

            drape = 0.73 if m else 0.9
            self.loft('Wide leg', textile, rows, n=40 if self.lite else 192, detail=3 if self.lite else 7, power=drape, warp=tailor, caps=False)
            if not self.lite:
                table = np.array(rows)

                def sew(points):
                    path = []
                    for a, z in points:
                        rx, ry = np.interp(z, table[:, 0], table[:, 1]), np.interp(z, table[:, 0], table[:, 2])
                        path.append(tailor(rx * signed(sin(a), drape), ry * signed(cos(a), drape), z, a))
                    self.stitch('6a3c29', path)

                # Tonal topstitching round her hem.
                if m:
                    sew([(a, hem + 9) for a in np.linspace(0, tau, 120)])
            self.loft(
                'Facing',
                '875337' if m else '191818',
                seam + [rows[0]],
                n=32,
                detail=1,
                power=drape,
                warp=tailor,
                caps=False,
            )
            self.loft(
                'Lining',
                '6a3e2f' if m else '1c1a19',
                [(hem + 13, width - 4, depth - 5), (hem + 15, width - 6, depth - 7)],
                n=32,
                power=drape,
                warp=tailor,
            )
        self.at(layer + 'Shin' + t, (x, 0, 0))
        self.loft('Calf', self.skin, [(21, 9, 9), (50, 10, 11), (68, 12, 14), (84, 15, 16)])
        sock = ('eeb396' if m else 'aec0c2') if layer else 'e6d9cd'
        self.loft(
            'Rib sock',
            sock,
            [
                (12, 10, 10),
                (30, 10.6, 11),
                (32, 11.8, 12.4),
                (34, 10.5, 11.2),
                (38, 11.7, 12.4),
                (40, 10.3, 11.3),
                (42, 11.5, 12.6),
                (46, 11, 12),
            ],
            n=20,
        )
        self.at(layer + 'Foot' + t, (x, 0, 0))
        if layer:
            self.loft(
                'Sleep sock',
                sock,
                [(0, 12, 29, 0, 16), (3, 13, 31, 0, 16), (11, 14, 30, 0, 16), (17, 12, 21, 0, 7), (23, 10, 12)],
                power=0.8,
            )
            return
        self.loft(
            'Outsole',
            'dbccb6',
            [(0, 14, 30.7, 0, 16.8), (1.1, 15, 31.7, 0, 16.8), (3, 15, 32, 0, 16.7), (4.4, 14.8, 31.5, 0, 16.6)],
            power=0.71,
        )
        self.loft(
            'Ivory canvas',
            'eae0cf',
            [
                (3.7, 14.5, 31.6, 0, 16),
                (6.4, 14.4, 31.4, 0, 16),
                (10.4, 14.2, 29.7, 0, 15),
                (16, 13.3, 24, 0, 9),
                (24, 12.6, 16.8, 0, 2),
                (26, 12.6, 14, 0, 0.8),
                (25.5, 11.5, 12.8),
            ],
            power=0.77,
        )
        self.bean('Tongue', 'c5b29f', (0, 21, 19.8), (8.8, 16, 2.45), 20, -0.51)
        for i in range(4):
            z, d = 25.1 - i * 2.85, 15 + 5 * i
            self.trim('Lace', 'e9ddc9', [(-9, d, z - 2.8), (-5, d, z + 1), (5, d, z + 1), (9, d, z - 2.8)], 1.25)
        for side in (-1, 1):
            self.trim(
                'Quarter seam',
                'e4d7c3',
                [
                    (side * 12.18, 5, 22),
                    (side * 13.65, 9, 14),
                    (side * 14.15, 11, 10),
                    (side * 14.42, 17, 9),
                    (side * 13.18, 30, 8),
                ],
                0.29,
            )
        self.trim('Heel loop', 'cbaf8f', [(0, -14, 18), (0, -15, 28), (0, -11, 28), (0, -11, 22)], 1.8)

    def mobile(self, bake=True):
        # The room owns all props. Only the three timed bathing/watering
        # particle layers are part of the actor timeline.
        base = (0, 0, self.hip + 3)
        for key in ('Steam', 'Suds', 'Drops'):
            self.joint(key, base, 'Body')
            self.at(key, base)
            if key == 'Steam':
                for i in range(5):
                    self.bean('Cloud', 'e8f6f7', (0, 0, 0), (96 + i * 24, 96 + i * 24, 138 + i * 22), 24)
            elif key == 'Suds':
                for i in range(13):
                    p = (138 * cos(i * 2.4), 118 * sin(i * 2.4), 70 + (i * 47) % 140)
                    self.bean('Foam', 'e8f6f7', p, (11 + 4 * (i % 4),) * 3, 10)
            else:
                for i in range(9):
                    self.bean('Drop', 'e8f6f7', (7 * sin(i * 4), i * 3, -i * 11), (2.4, 2.4, 4), 6)
        export(self.name, self.rig['Body'], int(self.small), self.collection, self.rig, output=OUTPUT, bake=bake)
