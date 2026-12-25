"""Parametric café residents. Coordinates are (right, forward, up) in room rig units.

No external geometry or textures. The two outfits share the joint interface
and facial controls of the room player. See render-cafe.py for review views.
"""

import sys
from functools import lru_cache
from itertools import pairwise
from math import acos, asin, copysign, cos, exp, pi, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
from household_motion import HEAD, export, smooth

OUTPUT = Path('assets/3d/household/cafe')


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


class Model:
    def __init__(self, small):
        self.small = small
        self.name = 'Mia' if small else 'Alex'
        self.scale = 0.84 if small else 1
        self.top = 'Pullover' if small else 'Blazer'  # cloth solver slots
        self.eye = HEAD[self.name.lower()]['eyes']
        self.mouth = -HEAD[self.name.lower()]['lipBelowEyes']
        self.hip = 242 if small else 272
        self.skin = 'f7b493' if small else 'f5af8a'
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
        self.cloth = self.paint.copy()
        nodes = self.cloth.node_tree
        bsdf = nodes.nodes.get('Principled BSDF')
        bsdf.inputs['Roughness'].default_value = 0.83
        bsdf.inputs['Sheen Weight'].default_value = 0.077
        noise = nodes.nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = 1.37
        noise.inputs['Detail'].default_value = 2
        coord = nodes.nodes.new('ShaderNodeTexCoord')
        bump = nodes.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = 0.32
        bump.inputs['Distance'].default_value = 0.24
        nodes.links.new(coord.outputs['Object'], noise.inputs['Vector'])
        nodes.links.new(noise.outputs['Fac'], bump.inputs['Height'])
        nodes.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
        yarn = nodes.nodes.new('ShaderNodeMixRGB')
        yarn.blend_type = 'MULTIPLY'
        yarn.inputs[0].default_value = 0.165
        contrast = nodes.nodes.new('ShaderNodeMapRange')
        contrast.inputs['To Min'].default_value = -0.06
        contrast.inputs['To Max'].default_value = 2.06
        contrast.clamp = False
        nodes.links.new(noise.outputs['Fac'], contrast.inputs['Value'])
        nodes.links.new(contrast.outputs['Result'], yarn.inputs[2])
        nodes.links.new(bsdf.inputs['Base Color'].links[0].from_socket, yarn.inputs[1])
        nodes.links.new(yarn.outputs[0], bsdf.inputs['Base Color'])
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
        data.from_pydata([xyz(v) for v in verts], [], faces)
        data.polygons.foreach_set('use_smooth', [True] * len(faces))
        tint = data.color_attributes.new(name='Tint', type='BYTE_COLOR', domain='POINT')
        colors = [color(*v) for v in verts] if callable(color) else [rgb(color)] * len(verts)
        tint.data.foreach_set('color', [c for col in colors for c in (*col, 1)])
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
        )
        data.materials.append(self.cloth if textile else self.paint)
        obj = bpy.data.objects.new(name, data)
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

    def face(self, night):
        m, lip = self.small, self.mouth
        self.at('Night Head' if night else 'Head', (0, 0, self.eye))
        chin = -34 if m else -42

        def skin(x, d, z):
            blush = exp(-(((abs(x) - 19) / 10) ** 2) - ((z + 13) / 8) ** 2) * smooth(d / 15)
            shadow = smooth((z - 5) / 25) * 0.21 + smooth((-z - 25) / 22) * 0.09
            base = mix(rgb(self.skin), rgb('f57763'), 0.37 * blush)
            nose = exp(-(((z + (11.9 if m else 15.9)) / 2.1) ** 2) - (x / 4.5) ** 2) * smooth(d / 20)
            base = mix(base, rgb('ba5437'), 0.53 * nose)
            return mix(base, rgb('ad513b'), shadow)

        tip = -10.7 if m else -13.4

        def features(x, d, z, a):
            # Use a continuous occipital curve behind the ears. Closely
            # spaced facial sections around the nose otherwise pinch the nape.
            if not m and d < 0:
                weight = smooth(-d / 14) * smooth((z + 35) / 10) * smooth((17 - z) / 14)
                back = 34 * max(0, 1 - ((z - 4) / 43) ** 2) ** 0.5
                d += (back * cos(a) - d) * weight
            bridge = 2.45 * exp(-((x / 3.7) ** 2) - ((z + 5) / 7) ** 2)
            nose = (2.42 if m else 4.68) * exp(-((x / 4.7) ** 2) - ((z - tip) / (4 if z > tip else 2.1)) ** 2)
            cheek = 1.35 * exp(-(((abs(x) - 15) / 11) ** 2) - ((z + 12) / 9) ** 2)
            return x * (0.968 if m else 1), d + smooth(d / 16) * (bridge + nose + cheek), z

        jaw = (
            [
                (chin, 2, 4, 0, 19),
                (-33, 8, 12, 0, 17),
                (-30.3, 14.6, 20, 0, 13),
                (-27, 19.2, 25, 0, 7.65),
                (lip, 24.9, 29, 0, 3.65),
            ]
            if m
            else [
                (chin, 2, 4, 0, 19),
                (-41, 8, 11, 0, 16),
                (-38, 13.35, 18, 0, 13.8),
                (-33, 18.94, 25, 0, 8.19),
                (-28, 23.45, 28, 0, 4.76),
                (lip, 26.15, 30, 0, 2.65),
            ]
        )
        face = self.loft(
            'Peach',
            skin,
            jaw
            + [
                (-17, 28.9 if m else 28.3, 32, 0, 0.45),
                (tip - 2, 30.6 if m else 28.8, 32, 0, 0.35),
                (tip, 31.6 if m else 29.1, 32, 0, 0.53),
                (tip + 3, 32.2 if m else 29.5, 32.5),
                (0, 33 if m else 30, 33, 0, -0.55),
                (12, 32.5 if m else 30.5, 33),
                (24, 29 if m else 28, 30),
                (34, 20, 23),
                (40, 4, 5),
            ],
            n=72,
            detail=3,
            warp=features,
        )
        self.shape(
            face,
            'CheekLift',
            lambda x, d, z: (
                0,
                0.64 * smooth(d / 12),
                1.8 * exp(-(((abs(x) - 16) / 10) ** 2) - ((z + 13) / 9) ** 2) * smooth(d / 12),
            ),
        )

        def smile(x, d, z):
            corner = exp(-(((abs(x) - 10) / 7) ** 2) - ((z - lip) / 7) ** 2) * smooth(d / 15)
            return 0.17 * x * corner, -0.28 * corner, 2.45 * corner

        self.shape(face, 'Smile', smile)
        self.shape(face, 'PartLips', lambda x, d, z: (0, -0.25, -2.6 * smooth((lip - z) / 8) * smooth(d / 13)))
        for s in (-1, 1):
            x = s * (32 if m else 34.3)
            ear = 8 if m else 0
            self.bean('Ear', 'f1b293', (x, 1 + ear, -8.2), (6.2 if m else 7.2, 5.2, 8.3 if m else 9.6), 20)
            self.bean('Concha', 'e5947b', (x + s * 0.65, 5.3 + ear, -8), (4.4, 1.5, 6), 16)
            if m and not night:
                self.trim(
                    'Gold hoop',
                    'd4a774',
                    [
                        (x - s * 1.6 + 5.9 * cos(tau * i / 32), 18, -21.2 + 6.1 * sin(tau * i / 32))
                        for i in range(33)
                    ],
                    0.555,
                    detail=1,
                )
                self.bean('Stud', 'ffe3ae', (x - s, 16.4, -14.6), (1.7, 1.45, 1.65), 12)
            brow = self.trim(
                'Arch',
                '372522' if m else '52352d',
                [
                    (s * 6, 32.2, 14),
                    (s * 11, 31.3, 16),
                    (s * 18, 28, 16.4),
                    (s * 24, 22.6 if m else 20.8, 13.5),
                    (s * 26, 19.8 if m else 17.6, 11.6),
                ],
                [0.55, 1.35, 1.4, 1.1, 0.32] if m else [0.4, 0.94, 1.1, 0.94, 0.3],
                detail=4,
            )
            self.shape(brow, 'BrowLift', lambda x, d, z: (0, -0.4, 3.2 - 0.06 * abs(x)))
        self.lips()
        self.hair(night)
        if not night:
            self.sunglasses()

    def lips(self):
        m, h = self.small, self.mouth
        width = 7.72 if m else 7
        # The closed seam expands into the mouth on the PartLips channel.
        for upper in (True, False):
            rows = []
            for i in range(25):
                u = i / 12 - 1
                w = 0.035 + 1 - u * u
                bow = 0.6 * exp(-(((abs(u) - 0.32) / 0.25) ** 2))
                height = (1.56 if m else 0.86) * w + (0.36 * bow if upper else 0.12 * w)
                if m:
                    z = h + 0.91 + 0.96 * u * u + (height + 0.15 * w - 0.08 if upper else -height - 0.82 * w + 0.08)
                else:
                    z = h - 0.12 * u * u + (height - 0.12 if upper else -height + 0.12)
                rows.append(
                    [
                        (u * width, 32.5 - 2 * u * u + 1.45 * cos(tau * j / 10), z - height * sin(tau * j / 10))
                        for j in range(10)
                    ]
                )
            lip = self.surface(
                'Cupid' if upper else 'Lower lip',
                ('b8402e' if upper else 'e7694f') if m else ('cd765d' if upper else 'eb896b'),
                rows,
            )
            self.shape(lip, 'Smile', lambda x, d, z: (0.31 * x, -0.16 * x * x / 10, 4.7 * (x / width) ** 2))
            self.shape(
                lip,
                'PartLips',
                lambda x, d, z, upper=upper: (0, 0, (1.15 if upper else -4.5) * (1 - 0.84 * (x / width) ** 2)),
            )
        cavity = self.bean(
            'Mouth',
            '762b22' if m else 'b66552',
            (0, 32.82, h + 0.61 if m else h - 0.25),
            (width * 0.84, 1.11, 1.16 if m else 0.52),
            24,
        )
        if m:
            for v in cavity.data.vertices:
                v.co.z += 0.88 * (v.co.x / width) ** 2
        self.shape(cavity, 'Smile', lambda x, d, z: (0.29 * x, -0.32 * x * x / 10, 4.7 * (x / width) ** 2))
        self.shape(
            cavity,
            'PartLips',
            lambda x, d, z: (
                0,
                0.14,
                -1.42 + (2 * (z - h - 0.61 - 0.88 * (x / width) ** 2) if m else 4.8 * (z - h + 0.25)),
            ),
        )

    def sunglasses(self):
        m = self.small

        def glass(x, d, z):
            t = smooth(0.44 - 0.026 * z + 0.014 * (x % 32 - 16))
            base = mix(rgb('493330' if m else '231f20'), rgb('835449' if m else '42312d'), t)
            return mix(base, rgb('b68a6b'), 0.26 * exp(-(((z + 9) / 8) ** 2) - ((x - 20) / 15) ** 2))

        for s in (-1, 1):
            x, r = s * 16.3, 13.22
            self.bean('Tea lenses', glass, (x, 37, -0.5), (r, 1.65, r), 36)
            for radius, y, gauge, color in [(r + 0.15, 36.68, 0.75, 'ac9078'), (r + 0.25, 37.48, 0.64, 'dcd3c6')]:
                self.trim(
                    'Champagne rims',
                    color,
                    [(x + radius * cos(i * tau / 48), y, -0.5 + radius * sin(i * tau / 48)) for i in range(49)],
                    gauge,
                    detail=1,
                )
            self.trim(
                'Temple',
                'efd7ae',
                [(s * 29.7, 37, 1.8), (s * 32.1, 35, 1.7), (s * 33, 9, 2), (s * 34, 1, 0), (s * 34, -4, -4)],
                0.95,
            )
            self.bean('Rivet', 'fff3d4', (s * 30.6, 37.7, 1.6), (1.8, 1.32, 1.55), 12)
        self.trim('Bridge', 'f1e5d7', [(-3.5, 37.4, 2.2), (0, 37.5, 2.9), (3.5, 37.4, 2.2)], 0.73)

    def eyes(self):
        self.at('Night Eyes', (0, 0, self.eye))
        for s in (-1, 1):
            x, d = s * 14, 29.7 if self.small else 29
            for name, col, pos, size in [
                ('Eye', 'fff2df', (x, d - 0.85, 0.1), (6.15, 3.85, 5.25)),
                ('Iris', '542e28', (x - s * 0.5, d + 1.3, 0.15), (4.35, 2, 4.56)),
                ('Pupil', '24191a', (x - s * 0.55, d + 2.55, 0.26), (3.1, 1.18, 3.35)),
                ('Glimmer', 'fff8df', (x - 1.75, d + 3.47, 1.8), (0.98, 0.5, 0.98)),
            ]:
                ob = self.bean(name, col, pos, size)
                self.shape(ob, 'Blink', lambda x, d, z: (0, -6.5, -1.1 - 0.94 * z))
                self.shape(ob, 'CheekLift', lambda x, d, z: (0, -0.45, 1.35 - 0.08 * z))
            arc = self.trim(
                'Lash',
                '4b2f27',
                [
                    (x + 6.6 * u, d + 1.6 - 2 * u * u - 2.9 * s * u, 4.7 - 5.1 * u * u)
                    for u in [j / 8 - 1 for j in range(17)]
                ],
                0.84,
            )
            self.shape(arc, 'Blink', lambda a, b, c, x=x: (0, -0.18, -1.4 + 1.75 * ((a - x) / 6.6) ** 2 - c))
            self.shape(arc, 'CheekLift', lambda a, b, c: (0, 0, 1.28))

    def hair(self, night):
        if self.small:
            if night:
                self.loft(
                    'Side part',
                    '2b2526',
                    [
                        (-4, 33, 34),
                        (11, 34, 35),
                        (24, 33, 35),
                        (35, 29, 32),
                        (42, 20, 24),
                        (46, 10, 16),
                        (47, 2, 4),
                    ],
                    n=40,
                    detail=3,
                    warp=lambda x, d, z, a: (
                        x,
                        d,
                        z + (31 + sin(2 * a) * 5) * max(0, cos(a)) ** 0.48 * max(0, (47 - z) / 51),
                    ),
                )
            # One curled-under bob, open in front and cut straight across the back.
            rows = []
            for z, w, d, opening in [
                (-42, 47.8, 42, 1.18),
                (-41.5, 48.5, 43, 1.17),
                (-39.5, 48.2, 41, 1.17),
                (-14, 39.5, 33, 1.28),
                (2, 37, 31, 1.29),
                (13, 35, 29, 1.0),
                (24, 31, 26, 0.45),
                (27, 28, 25, 0),
                (33, 22, 21, 0),
                (38, 12, 16, 0),
                (41, 2, 3, 0),
            ]:
                rows.append(
                    [
                        (w * sin(a), d * cos(a) - 8, z + 4.8 * smooth(-z / 36))
                        for a in [opening + (tau - 2 * opening) * i / 48 for i in range(49)]
                    ]
                )
            self.surface('Blunt bob', '262326', rows, caps=False, wrap=False)
            self.loft(
                'Lining',
                '292326',
                [
                    (-37.1, 47.32, 26, 0, -22),
                    (-36.2, 47.8, 26, 0, -22),
                    (-10, 36, 25, 0, -14),
                    (10, 33, 26, 0, -10),
                    (30, 25, 23, 0, -7),
                ],
                n=40,
            )
            if not night:
                self.loft(
                    'Fringe',
                    '282321',
                    [(1, 35, 34), (11, 36, 35), (21, 34, 33), (29, 29, 31), (39, 20, 23)],
                    n=40,
                    detail=3,
                    warp=lambda x, d, z, a: (x, d, z + 29 * max(0, cos(a)) ** 0.62 * max(0, (39 - z) / 39)),
                )

                # Vary latitude around the opening. The brim lies across the forehead
                # and drops behind the ears without flattening the crown.
                def brim(u, extra):
                    points = []
                    for i in range(56):
                        a = tau * i / 56
                        edge = 2 + 22 * cos(a) + 4 * cos(a) ** 2
                        theta = (1 - u) * acos((edge - 11) / 41)
                        radius = sin(theta) * (40 + extra)
                        points.append((radius * sin(a), radius * cos(a) * 1.103 - 1.45, 11 + 41 * cos(theta)))
                    return points

                self.surface('Cashmere', 'dbd0c0', [brim(i / 18.01, 0) for i in range(19)], caps=False)
                edge = [
                    (0, -8),
                    (-0.012, -0.5),
                    (-0.006, 1.1),
                    (0.025, 1.36),
                    (0.083, 1.3),
                    (0.099, 0.95),
                    (0.103, -0.2),
                ]
                self.surface('Turn-up', 'e5d7c6', [brim(u, w) for u, w in edge], caps=False)
        else:

            def hairline(x, d, z, a):
                lower = max(0, (43 - z) / 56)
                rear = max(0, -cos(a))
                return (x, d - 1 - rear * lower, z + (40 * max(0, cos(a)) ** 0.45 - 9 * rear) * lower)

            self.loft(
                'Crop',
                '302423',
                [
                    (-13, 28, 28),
                    (-12, 30, 29),
                    (-8, 31.4, 31.8),
                    (2, 31.8, 33.4),
                    (22, 30, 33),
                    (34, 23, 26),
                    (40, 14, 17),
                    (43, 1, 1),
                ],
                n=56,
                detail=3,
                warp=hairline,
            )
            for s in (-1, 1):
                self.trim(
                    'Temple curl',
                    '352c27',
                    [(s * 29.8, 7, 21), (s * 30.4, 7, 13), (s * 30.4, 8, 5)],
                    [1.6, 1.85, 0.34],
                )
            if not night:
                self.loft(
                    'Charcoal cap',
                    '343339',
                    [
                        (15, 30, 34),
                        (17, 32.3, 36),
                        (24, 32.4, 36),
                        (35, 28, 32),
                        (45, 19, 23),
                        (50, 9, 12),
                        (51, 2, 3),
                    ],
                    n=40,
                    detail=3,
                    warp=lambda x, d, z, a: (x, d, z + 9 * cos(a) * smooth((47 - z) / 26)),
                )
                rows = []
                for i in range(41):
                    a = (i / 20 - 1) * 1.48
                    rows.append(
                        [
                            (
                                32 * sin(a),
                                cos(a) * (42 + 10 * cos(tau * j / 12)),
                                17 + 14 * cos(a) - 2.5 * sin(tau * j / 12),
                            )
                            for j in range(12)
                        ]
                    )
                self.surface('Peak', '232329', rows)
                self.trim(
                    'Visor edge',
                    '4c4845',
                    [
                        (32 * sin(a), 51.8 * cos(a), 17 + 14 * cos(a))
                        for a in [(i / 20 - 1) * 1.48 for i in range(41)]
                    ],
                    0.64,
                    detail=1,
                )

    def body(self):
        for night in (False, True):
            layer = 'Night ' if night else ''
            color = ('af7768' if self.small else '596368') if night else ('515149' if self.small else '313439')
            pants = ('895648' if self.small else '3f4b51') if night else ('bb7856' if self.small else '2f3032')
            self.jacket(layer, color)
            self.at(layer + 'Waist', (0, 0, self.hip))
            w = 43 if self.small else 51

            def seat(x, d, z, a):
                return x, d - smooth(cos(a)) * smooth(-z / 25) * 16, z

            self.loft(
                'Seat',
                pants,
                [(-37, w * 0.68, 20), (-26, w * 0.93, 29), (6, w, 31), (23, w * 0.96, 30), (39, w * 0.82, 25)],
                power=0.85,
                warp=seat,
            )
            if not layer and not self.small:
                self.loft(
                    'Tucked knit',
                    'd7bea3',
                    [
                        (-4, 6, 5, 0, 29),
                        (1, 14, 8, 0, 29),
                        (14, 18, 8, 0, 28),
                        (31, 16, 6, 0, 25),
                        (45, 10, 4, 0, 24),
                    ],
                    n=20,
                )
            for s in (-1, 1):
                self.arm(s, layer, color)
                self.leg(s, layer, pants)
                if not night:
                    self.hand(s)

    def jacket(self, layer, color):
        m, r = self.small, self.scale
        # Hem, break, shoulder and stand in the hip frame.
        gap = 12 if layer else (16 if m else 29)
        collar = (self.eye - self.hip) - (34 if m else 42) - gap
        cream = 'd7bea3' if not layer else ('ffd8b6' if m else 'b2bcba')
        self.at(layer + 'Chest', (0, 0, self.hip))
        self.loft(
            'Neck',
            lambda x, d, z: mix(rgb(self.skin), rgb('c16349'), 0.45 * smooth((z - collar - 4) / 31)),
            [
                (collar - 28, 17 * r, 16 * r),
                (collar + 1, 13 * r, 14 * r),
                (collar + 27, 12.8 * r, 14 * r),
                (collar + 41, 15 * r, 16 * r),
                (collar + 61, 12 * r, 14 * r),
            ],
            n=32,
        )
        self.at(layer + self.top, (0, 0, self.hip))

        # The front of the roll neck dips lower than the nape.
        def rim(x, d, z, a):
            return x, d, z - 3 * cos(a) * smooth((z - collar + 16) / 14)

        self.loft(
            'Roll collar',
            cream,
            [
                (collar - 21, 21 * r, 22 * r),
                (collar - 13, 16 * r, 17 * r),
                (collar - 9, 15.6 * r, 16.8 * r),
                (collar + 2, 15.8 * r, 16.7 * r),
                (collar + 3, 14.5 * r, 15.5 * r),
                (collar + 2.6, 12.7 * r, 13 * r),
            ],
            n=32,
            warp=rim,
        )
        knit = [
            (-17, 26 * r, 29),
            (0, 39 * r, 32),
            (46, 42 * r, 33),
            (97, 39 * r, 34),
            (collar - 38, 38 * r, 31),
            (collar - 19, 28 * r, 23),
            (collar - 12, 16 * r, 17 * r),
        ]
        if layer:
            # Match the 77 mm drop and 132 mm depth used by hemMotion.
            def ease(x, d, z, a):
                rear = smooth(-d / 32) * smooth((8 - z) / 23)
                return x, d - 3.9 * rear, z + 6.6 * rear

            self.loft(
                'Jersey',
                color,
                [
                    (-27, 50 * r, 34.7),
                    (-26, 52 * r, 35.1),
                    (-19, 52 * r, 35.1),
                    (-16, 53 * r, 35),
                    (24, 50 * r, 34),
                    (93, 48 * r, 33),
                    (collar - 31, 51 * r, 30),
                    (collar - 15, 41 * r, 24),
                    (collar - 7, 18 * r, 16),
                ],
                n=32,
                power=0.89,
                warp=ease,
            )
            self.loft(
                'Piped hem', cream, [(-24, 52.25 * r, 35.35), (-22, 52.3 * r, 35.35)], n=32, power=0.89, warp=ease
            )
            return
        self.loft('Merino', cream, knit, n=32, power=0.9)
        lapel = '59594e' if m else '35373b'
        # A continuous open coat. Each horizontal section describes the sweep
        # around the back, the front opening and the folded satin facing.
        sections = [
            (-35, 56 * r, 33, 1),
            (-33, 57 * r, 34, 0),
            (-22, 57 * r, 36, 0),
            (20, 55 * r, 37, 4),
            (60, 49 * r, 37, 9),
            (collar - 79, 49 * r, 37, 11.6),
            (collar - 46, 59 * r, 34, 12),
            (collar - 26, (52.5 if m else 54) * r, 31, 13),
            (collar - 15, 45 * r, 26, 14),
            (collar - 5, 34 * r, 21, 15),
            (collar + 8, 20 * r, 17, 15),
            (collar + 16, 16 * r, 14, 15.6),
        ]
        rows = []
        for z, w, d, gap in interpolate(sections, 3):
            start = asin(min(0.995, max(0.001, gap * r / w) ** 1.17))
            ring = []
            for j in range(49):
                a = start + (tau - 2 * start) * j / 48
                x, y = w * signed(sin(a), 0.86), d * signed(cos(a), 0.86)
                fold = 1.15 * sin(7 * a + 0.013 * z) * smooth((112 - z) / 135)
                # Keep room across the moving thighs and roll the front hem upward.
                lap = smooth(y / 20) * smooth((22 - z) / 51)
                ring.append(
                    (
                        x,
                        y + fold + lap * 11,
                        z
                        + lap * (6 - (6 if m else 0) * smooth(abs(x) / 32))
                        + smooth((z - collar + 30) / 40) * (-3 * cos(a)),
                    )
                )
            rows.append(ring)
        self.surface('Open coat', color, rows, caps=False, wrap=False)
        self.loft(
            'Button stand', color, [(-20, 5, 4, 0, 40), (-11, 5, 5, 0, 38), (3, 5, 4, 0, 35), (15, 5, 3, 0, 34)]
        )
        for s in (-1, 1):
            # small roll at the edge facing the shirt, mitred notch on the outside
            panel = [
                (6, 2, 4),
                (25, 4, 11),
                (62, 9, 22),
                (collar - 74, 11.5, 30),
                (collar - 47, 12, 34),
                (collar - 42, 12.4, 33),
                (collar - 38, 12.7, 26),
                (collar - 37, 12.9, 32),
                (collar - 34, 13, 32),
                (collar - 14, 14, 26),
                (collar + 5, 14.8, 19),
                (collar + 15, 15.5, 16),
            ]
            facing = []
            for z, inside, outside in panel:
                a, b = next((a, b) for a, b in pairwise(sections) if a[0] <= z <= b[0])
                _, w, d, _ = mix(a, b, (z - a[0]) / (b[0] - a[0]))
                row = []
                for i in range(9):
                    u = i / 8
                    x = (inside + (outside - inside) * u) * r
                    y = d * max(0.03, 1 - (x / w) ** 2.32) ** 0.43
                    row.append((s * x, y + 1.25 + 2.05 * sin(pi * u), z))
                facing.append(row if s > 0 else row[::-1])
            # Turn the free edge back into the shell under the facing.
            lining = [[(x * 0.91, y - 6, z - 0.9) for x, y, z in reversed(row)] for row in facing]
            self.surface('Notched lapel', lapel, [a + b for a, b in zip(facing, lining)])
            self.trim('Roll line', color, [row[0 if s > 0 else -1] for row in facing], 1.06, detail=1)
        for z in (-11, 11):
            self.bean('Horn', '39332e', (2, 44 if z < 0 else 37.4, z), (2.4, 1.2, 2.4), 12)

    def arm(self, s, layer, color):
        t, r = str(s), self.scale
        upper = self.rig['Sleeve' + t]['pivot']
        x, _, elbow = self.rig['Forearm' + t]['pivot']
        hand = self.rig['Cup' if s > 0 else 'Palm-1']['pivot']
        reach, rise = elbow - hand[2], upper[2] - elbow
        cuff = '806051' if self.small else '3e494e'
        self.at(layer + 'Sleeve' + t, (x, 0, elbow))
        rows = [
            (-reach + 17, 13, 14, s * 2, 12),
            (-reach + 18, 15, 16, s * 2, 12),
            (-reach + 27, 15.5, 16.5, s * 2, 10),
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
            (rise - 13, 18.5, 20, -s * 18, 3),
            (rise - 6, 16, 18, -s * 20.8, 2),
            (rise + 1, 13, 15, -s * 24.7, 1),
            (rise + 5, 8.5, 10, -s * 30, 1),
            (rise + 8, 2, 3, -s * 36, 1),
        ]
        factor = r * (0.88 if layer else 1)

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
            return x + volume * sin(a), d + volume * cos(a), z

        def wool(x, d, z):
            q = z + s * x * 0.3 + d * 0.14
            valley = 0.32 * exp(-(((q + 14) / 6) ** 2)) + 0.13 * exp(-(((q - 15) / 5) ** 2))
            return tuple(c * (1 - valley) for c in rgb(color))

        self.loft(
            'Dolman',
            wool,
            [(z, w * factor, d * factor, u * r, v) for z, w, d, u, v in rows],
            n=24,
            detail=3 if not layer and not self.small else 2,
            power=0.96,
            warp=creases,
        )
        self.at(layer + 'Forearm' + t, (hand[0], -hand[1], hand[2]))
        self.loft('Wrist', self.skin, [(-2, 6, 7), (5, 7.3, 8), (24, 9, 9, -s * 2, -4)], n=16)
        if self.small and not layer:
            self.loft(
                'Linen cuff',
                'efe3cb',
                [
                    (4.2, 8.3, 8.7, 0, -0.5),
                    (4.8, 9.0, 9.55, 0, -0.5),
                    (10.4, 9.45, 10.1, 0, -1),
                    (12, 9.0, 9.4, 0, -1),
                ],
                n=20,
            )
            self.loft(
                'Bangle',
                'c69a62',
                [(5.9, 9.1, 9.5, 0, -0.5), (6.6, 9.7, 10.25, 0, -0.5), (7.5, 9.35, 9.9, 0, -0.65)],
                n=20,
            )
        self.loft(
            'Cuff',
            cuff if layer else ('46463e' if self.small else '2b292a'),
            [
                (9, 11 * r, 12 * r, 0, -1),
                (10, 13 * r, 13.5 * r, 0, -1),
                (19, 14 * r, 15 * r, 0, -2),
                (21, 12 * r, 12 * r, 0, -2),
            ],
            n=20,
        )

    def hand(self, s):
        key = 'Cup' if s > 0 else 'Palm-1'
        x, y, z = self.rig[key]['pivot']
        self.at(key, (x, -y, z))
        self.bean('Palm', self.skin, (0, 0, 1.8), (5.85, 9.0, 9.2))
        for index, length in enumerate((12.4, 15.8, 13.1, 8.1)):
            d = 6.35 - 4.18 * index
            bend = (1.1, 0.25, -0.18, -1.02)[index]
            finger = self.trim(
                'Fingertip',
                self.skin,
                [
                    (s * 2, d, -2),
                    (s * 2.7, d + bend * 0.31, -7),
                    (s * 1.8, d + bend * 0.82, -length - 1),
                    (s * 0.4, d + bend, -length - 3),
                    (-s * 0.3, d + bend * 0.73, -length - 3.6),
                ],
                [2.25, 2.12, 1.88, 1.52, 0.46],
                n=10,
            )
            finger['digit'] = index
        self.trim(
            'Thumb',
            self.skin,
            [(-s * 1, 5, 7), (-s * 3, 9, 2), (-s * 6, 10, -4), (-s * 7, 9, -7)],
            [3.3, 3.54, 2.95, 1.36],
            n=12,
        )

    def leg(self, s, layer, pants):
        t, m = str(s), self.small
        x, _, knee = self.rig['Shin' + t]['pivot']
        self.at(layer + 'Thigh' + t, (x, 0, knee))
        upper = self.hip - knee
        hem = (58 if m else 55) - knee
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

        def tailor(u, d, z, a):
            flare = smooth((61 - z) / 118) * 5.1 if m and not layer else smooth((-z - 21) / 53) * 0.64
            ripple = (0.305 * sin(5 * a + 0.007 * z) + 0.06 * sin(8 * a - 0.013 * z)) * flare
            tuck = smooth((z - upper + 73) / 46)
            opening = smooth((hem + 36 - z) / 34) * (d * (0.09 if m else 0.24) - 1) if not layer else 0
            inset = 3.65 * smooth((-z + 12) / 72) * smooth((-s * u + 1) / 22) if m and not layer else 0
            if m and not layer:
                across = smooth((36 - z) / 65)
                pleat = exp(-(((s * u + 14 + 0.06 * z) / 5) ** 2))
                d += (4.12 * pleat - 1.92 * exp(-(((s * u + 7 + 0.06 * z) / 5) ** 2))) * smooth(d / 15) * across
            return (
                u * (1 - tuck * 0.094) - s * tuck * (4 if m else 2) + (ripple + flare) * sin(a) + s * inset,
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
            self.loft('Wide leg', textile, rows, n=32, detail=1, power=drape, warp=tailor, caps=False)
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

    def mobile(self):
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
        export(self.name, self.rig['Body'], int(self.small), self.collection, self.rig, output=OUTPUT)
