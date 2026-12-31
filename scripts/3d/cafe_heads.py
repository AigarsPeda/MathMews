"""Animated-film portraits for the café residents.

The face is one continuous skin. Its form is a smooth union of simple volumes,
sampled along rays from the middle of the head. Lids, lips and the mouth seam
are constrained edges of the triangulation, so every expression bends the skin
instead of moving parts on top of it. Coordinates are (right, forward, up) with
the origin between the eyes. All sizes are before the shared HEAD_SCALE.
"""

import random
from functools import lru_cache
from math import cos, pi, radians, sin, tau

import bpy
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

from household_motion import HEAD

HEAD_SCALE = HEAD['pivotBelowEyes'] / 18
# Points around one lock of hair on the phone.
RIBBON = 6
EYE_X = 12.1
BALL = 7.98
LID = 8.8
CENTRE = np.array([0.0, 0.0, -6.0])


def wave(size, cycles, rng):
    """Periodic noise: a few random harmonics below `cycles`."""
    t = np.arange(size) / size
    out = np.zeros(size)
    for _ in range(26):
        k = rng.integers(max(1, cycles // 3), cycles + 1)
        out += np.sin(tau * (k * t + rng.random()))
    return out / 5


def rim_of_lock():
    """Cross-section of a phone lock: a rounded top over a flat underside."""
    turn = tau * (np.arange(RIBBON) + 0.5) / RIBBON
    return np.cos(turn)[:, None], (np.sin(turn) > 0).astype(float)[:, None]


def tip_of_lock(count):
    """The last stretch of a phone lock, where it closes to a point."""
    return np.clip((np.linspace(0, 1, count)[None] - 0.8) / 0.2, 0, 1)


@lru_cache(None)
def swatch(kind):
    """Tileable colour and normal image for hair strands or brushed wool."""
    rng = np.random.default_rng(7)
    size = 256 if kind == 'wool' else 512
    if kind == 'weave':
        size = 1024
    if kind == 'hair':
        # Fine strands run along v and drift slowly sideways.
        v = np.arange(size)[:, None]
        u = np.arange(size)[None, :] + 5 * np.sin(tau * (v / size + 0.1)) + 3 * np.sin(tau * (2 * v / size + 0.6))
        height = np.zeros((size, size))
        for cycles, gain in ((5, 0.5), (34, 0.6), (92, 0.7)):
            row = wave(size, cycles, rng)
            other = wave(size, cycles, rng)
            fade = 0.5 + 0.5 * np.sin(tau * (v / size + rng.random()))
            at = u % size
            low = np.floor(at).astype(int) % size
            part = at - np.floor(at)
            read = lambda r: r[low] * (1 - part) + r[(low + 1) % size] * part
            height += gain * (read(row) * fade + read(other) * (1 - fade))
        height = np.tanh(height * 0.75)
        tone = 0.90 + 0.10 * height
        relief = 1.15
    elif kind == 'knit':
        # Stocking stitch: every column is a chain of small V loops of soft yarn.
        y, x = np.mgrid[0:size, 0:size] / size
        leg = np.abs((x * 10) % 1 - 0.5) * 2
        loop = np.abs(np.sin(pi * (y * 13 + 0.62 * leg)))
        yarn = np.sin(pi * np.clip(leg * 0.94 + 0.03, 0, 1)) ** 0.7 * loop**0.6
        ply = 0.12 * np.sin(tau * (y * 39 - 0.9 * leg * 3))
        height = 5.5 * (yarn + ply * yarn) + 0.35 * rng.random((size, size))
        tone = 0.7 + 0.3 * yarn
        relief = 0.45
    elif kind == 'weave':
        # Coat twill: fine diagonal ribs of soft yarn, every thread a little different.
        y, x = np.mgrid[0:size, 0:size] / size
        along = (x + y) * 28
        rib = np.abs(np.sin(pi * along)) ** 0.8
        cut = np.abs(np.sin(pi * ((x - y) * 18 + 0.5 * np.floor(along)))) ** 0.6
        thread = rng.random(28)[np.floor(along).astype(int) % 28]
        spot = rng.random((size, size))
        # Heathered wool: light and dark fibres in small soft flecks.
        fleck = sum(np.roll(spot, (a, b), (0, 1)) for a in range(-2, 3) for b in range(-1, 2)) / 15
        fleck = (fleck - fleck.mean()) / fleck.std()
        height = 2.6 * rib * (0.55 + 0.45 * cut) + 0.5 * spot
        tone = 0.74 + 0.2 * rib + 0.02 * (thread - 0.5) + 0.055 * fleck
        relief = 0.5
    else:
        # Melange yarn: short soft fibres over a faint diagonal twill.
        noise = rng.random((size, size))
        spectrum = np.fft.fft2(noise - noise.mean())
        f = np.fft.fftfreq(size)[:, None] ** 2, np.fft.fftfreq(size)[None, :] ** 2
        cloud = np.real(np.fft.ifft2(spectrum * np.exp(-(f[0] + f[1]) * 420)))
        fuzz = np.real(np.fft.ifft2(spectrum * np.exp(-(f[0] * 25 + f[1] * 160))))
        x, y = np.meshgrid(np.arange(size), np.arange(size))
        twill = np.sin(tau * (x + y) * 32 / size)
        height = 0.22 * cloud / cloud.std() + 0.45 * fuzz / fuzz.std() + 0.35 * twill
        height = np.tanh(height * 0.7)
        tone = 0.955 + 0.045 * height
        relief = 0.6
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * relief
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * relief
    n = np.stack([-dx, -dy, np.ones_like(dx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    images = []
    for label, rgb in (('tone', np.repeat(tone[..., None], 3, -1)), ('normal', n * 0.5 + 0.5)):
        image = bpy.data.images.new(f'{kind} {label}', size, size)
        if label == 'normal':
            image.colorspace_settings.name = 'Non-Color'
        image.pixels.foreach_set(np.concatenate([rgb, np.ones((size, size, 1))], -1).astype(np.float32).ravel())
        image.pack()
        images.append(image)
    return images


def dress(material, kind, strength=1.0, tint=True):
    """Lay the swatch over the vertex colour. The game multiplies the two."""
    tree = material.node_tree
    bsdf = tree.nodes.get('Principled BSDF')
    tone, normal = swatch(kind)
    colour, relief = tree.nodes.new('ShaderNodeTexImage'), tree.nodes.new('ShaderNodeTexImage')
    colour.image, relief.image = tone, normal
    bend = tree.nodes.new('ShaderNodeNormalMap')
    bend.inputs['Strength'].default_value = strength
    tree.links.new(relief.outputs['Color'], bend.inputs['Color'])
    tree.links.new(bend.outputs['Normal'], bsdf.inputs['Normal'])
    if not tint:
        tree.links.new(colour.outputs['Color'], bsdf.inputs['Base Color'])
        return
    mix = tree.nodes.new('ShaderNodeMixRGB')
    mix.blend_type = 'MULTIPLY'
    mix.inputs[0].default_value = 1
    tree.links.new(bsdf.inputs['Base Color'].links[0].from_socket, mix.inputs[1])
    tree.links.new(colour.outputs['Color'], mix.inputs[2])
    tree.links.new(mix.outputs[0], bsdf.inputs['Base Color'])


def weather(material, age=1.0, freckles=False):
    """Living skin for the studio: blotches, fine mottling, pores and soft down."""
    tree = material.node_tree
    bsdf = tree.nodes.get('Principled BSDF')
    add = lambda kind: tree.nodes.new('ShaderNode' + kind)
    place = add('TexCoord').outputs['Object']

    def noise(scale, detail=3.0):
        node = add('TexNoise')
        node.inputs['Scale'].default_value = scale
        node.inputs['Detail'].default_value = detail
        tree.links.new(place, node.inputs['Vector'])
        return node.outputs[0]

    def spread(value, low, high, a, b):
        node = add('MapRange')
        for key, number in zip(('From Min', 'From Max', 'To Min', 'To Max'), (low, high, a, b)):
            node.inputs[key].default_value = number
        tree.links.new(value, node.inputs['Value'])
        return node.outputs[0]

    colour = bsdf.inputs['Base Color'].links[0].from_socket
    for value, low, high, tone, power in (
        (noise(0.11), 0.42, 0.68, (1.0, 0.78, 0.72, 1), 0.55),
        (noise(0.42), 0.45, 0.7, (1.0, 0.86, 0.76, 1), 0.5),
        (noise(1.5, 5.0), 0.5, 0.72, (0.86, 0.68, 0.6, 1), 0.5),
    ):
        layer = add('MixRGB')
        layer.blend_type = 'MULTIPLY'
        layer.inputs[2].default_value = tone
        tree.links.new(spread(value, low, high, 0, power * age), layer.inputs[0])
        tree.links.new(colour, layer.inputs[1])
        colour = layer.outputs[0]
    if freckles:
        spots = add('TexVoronoi')
        spots.inputs['Scale'].default_value = 0.34
        tree.links.new(place, spots.inputs['Vector'])
        axes = add('SeparateXYZ')
        tree.links.new(place, axes.inputs[0])
        low, high = spread(axes.outputs[2], -21, -14, 0, 1), spread(axes.outputs[2], -7, -2, 1, 0)
        amount = spread(spots.outputs['Distance'], 0.05, 0.11, 0.3, 0)
        for other in (low, high, spread(axes.outputs[1], -36, -30, 1, 0)):
            both = add('Math')
            both.operation = 'MULTIPLY'
            tree.links.new(amount, both.inputs[0])
            tree.links.new(other, both.inputs[1])
            amount = both.outputs[0]
        layer = add('MixRGB')
        layer.blend_type = 'MULTIPLY'
        layer.inputs[2].default_value = (0.62, 0.36, 0.24, 1)
        tree.links.new(amount, layer.inputs[0])
        tree.links.new(colour, layer.inputs[1])
        colour = layer.outputs[0]
    tree.links.new(colour, bsdf.inputs['Base Color'])
    pores = add('TexVoronoi')
    pores.inputs['Scale'].default_value = 1.35
    pores.inputs['Randomness'].default_value = 1
    tree.links.new(place, pores.inputs['Vector'])
    pit = spread(pores.outputs['Distance'], 0.0, 0.34, 0, 1)
    normal = None
    for height, strength, distance in ((pit, 0.34 * age, 0.16), (noise(1.1, 6.0), 0.3 * age, 0.3)):
        bump_ = add('Bump')
        bump_.inputs['Strength'].default_value = strength
        bump_.inputs['Distance'].default_value = distance
        tree.links.new(height, bump_.inputs['Height'])
        if normal:
            tree.links.new(normal, bump_.inputs['Normal'])
        normal = bump_.outputs[0]
    tree.links.new(normal, bsdf.inputs['Normal'])
    tree.links.new(spread(noise(0.8), 0.35, 0.7, 0.58, 0.8), bsdf.inputs['Roughness'])
    # A veil of down catches the light along the edge of the face.
    bsdf.inputs['Sheen Weight'].default_value = 0.16
    bsdf.inputs['Sheen Roughness'].default_value = 0.42
    bsdf.inputs['Sheen Tint'].default_value = (1, 0.86, 0.76, 1)


def lay_uv(data, uv):
    """uv maps (face, corner position) to texture space, one row per loop."""
    layer = data.uv_layers.new(name='UVMap')
    layer.data.foreach_set('uv', np.asarray(uv, dtype=np.float32).ravel())


def grid_uv(verts, faces, n, period, own=False, even=False):
    """Wrap a lofted grid of n points per ring. Rings follow v. With `even` the
    columns follow the real width of the cloth, so all stitches are as wide."""
    verts = np.asarray(verts, float)
    rows = verts[: len(verts) // n * n].reshape(-1, n, 3)
    round_ = np.linalg.norm(rows - np.roll(rows, 1, 1), axis=-1).sum(-1).max()
    # Knitted yokes measure every column on its own, so stitches keep their height.
    step = np.linalg.norm(np.diff(rows, axis=0), axis=-1)
    step = step if own else np.repeat(step.mean(-1)[:, None], n, 1)
    along = np.concatenate([np.zeros((1, n)), np.cumsum(step, 0)])
    turns = max(1, round(round_ / period[0]))
    share = np.arange(n + 1) / n
    if even:
        width = np.linalg.norm(np.roll(rows, -1, 1) - rows, axis=-1)
        width = width[width.sum(-1) > 0.8 * round_].mean(0)
        share = np.concatenate([[0], np.cumsum(width)]) / width.sum()
    out = []
    for face in faces:
        columns = [i % n for i in face]
        wrap = len(face) == 4 and max(columns) - min(columns) > n / 2
        for i, c in zip(face, columns):
            j = min(i // n, len(rows) - 1)
            out.append(((share[c] + (1 if wrap and c < n / 2 else 0)) * turns, along[j, c] / period[1]))
    return out


def srgb(code):
    c = np.array(list(bytes.fromhex(code))) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def ramp(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def bump(v, width):
    return np.exp(-((v / width) ** 2))


def blend(a, b, t):
    t = np.asarray(t)[..., None]
    return a + (b - a) * t


def ellipsoid(p, centre, radii):
    q = p - np.array(centre)
    r = np.array(radii, dtype=float)
    k0 = np.linalg.norm(q / r, axis=-1)
    k1 = np.linalg.norm(q / (r * r), axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-9)


def capsule(p, a, b, ra, rb):
    a, b = np.array(a, dtype=float), np.array(b, dtype=float)
    ab = b - a
    t = np.clip((p - a) @ ab / (ab @ ab), 0, 1)
    return np.linalg.norm(p - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)


def join(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def isosurface(field, low, high, step):
    """Quads around the zero level of a distance field (surface nets)."""
    axes = [np.arange(a, b + step, step) for a, b in zip(low, high)]
    grid = np.stack(np.meshgrid(*axes, indexing='ij'), -1)
    value = field(grid.reshape(-1, 3)).reshape(grid.shape[:3])
    inside = value < 0
    cells = tuple(n - 1 for n in value.shape)
    total, count = np.zeros((*cells, 3)), np.zeros(cells)
    edges = []
    for axis in range(3):
        a = tuple(slice(0, -1) if i == axis else slice(None) for i in range(3))
        b = tuple(slice(1, None) if i == axis else slice(None) for i in range(3))
        cross = inside[a] != inside[b]
        at = np.argwhere(cross)
        va, vb = value[a][cross], value[b][cross]
        point = grid[a][cross].copy()
        point[:, axis] += step * va / (va - vb)
        around = []
        u, v = (axis + 1) % 3, (axis + 2) % 3
        for du, dv in ((0, 0), (1, 0), (1, 1), (0, 1)):
            c = at.copy()
            c[:, u] -= du
            c[:, v] -= dv
            around.append(c)
            np.add.at(total, tuple(c.T), point)
            np.add.at(count, tuple(c.T), 1)
        edges.append((around, inside[a][cross]))
    used = count > 0
    index = np.full(cells, -1)
    index[used] = np.arange(np.count_nonzero(used))
    verts = total[used] / count[used][:, None]
    faces = []
    for around, solid in edges:
        quad = np.stack([index[tuple(c.T)] for c in around], -1)
        faces += [tuple(map(int, q if s else q[::-1])) for q, s in zip(quad, solid)]
    for _ in range(3):
        d = field(verts)
        slope = np.stack([field(verts + e) - field(verts - e) for e in np.eye(3) * 0.2], -1) / 0.4
        verts = verts - slope * (d / np.maximum((slope**2).sum(-1), 0.1))[:, None] * 0.8
    return verts, faces


# Alex: forehead, temple, sideburn, around the ear, then a round nape.
HAIRLINE = (
    [0, 0.4, 0.72, 0.95, 1.1, 1.22, 1.35, 1.46, 1.62, 1.95, 2.35, pi],
    [29.0, 30.6, 31.0, 23.5, 9, -10, -13, -6, 1.0, -18, -28, -31],
)


class Portrait:
    """Head, hair, eyes and glasses. Mixed into the full-body Model."""

    # ---------------------------------------------------------------- form

    def traits(self):
        if self.small:
            return dict(
                # The face below the eyes is longer than its building blocks.
                long=0.985,
                chin=-33.0,
                mouth=self.mouth / HEAD_SCALE + 2.1,
                width=10.1,
                eye_x=EYE_X if self.lite else 11.9,
                eye_y=19.4,
                span=radians(52),
                upper=radians(32.2),
                lower=radians(40),
                tilt=radians(3.8),
                yaw=radians(9),
                lip=(2.4, 3.6),
            )
        return dict(
            long=1.075,
            chin=-41.5,
            mouth=self.mouth / HEAD_SCALE + 3.6,
            width=11.3,
            eye_x=EYE_X if self.lite else 10.7,
            eye_y=19.0,
            span=radians(46),
            upper=radians(27.2),
            lower=radians(32.5),
            tilt=radians(1.5),
            yaw=radians(9),
            lip=(1.9, 3.1),
        )

    def field(self, p):
        """Signed distance of the skin, without lips and lid creases."""
        m = self.small
        q = p.copy()
        low = ramp(-q[..., 2] / 12)
        q[..., 0] = np.abs(q[..., 0]) * (1 + 0.02 * low)
        q[..., 2] *= 1 - (1 - 1 / self.trait['long']) * low
        # A broad cranium tapers in one sweep to a small chin. The jaw rises from
        # the chin to the ear, and the cheeks sit high and forward.
        if m:
            f = ellipsoid(q, (0, -2, 9), (32.5, 34, 32))
            f = join(f, ellipsoid(q, (0, 8, -7), (28.0, 21.5, 19)), 10)
            f = join(f, ellipsoid(q, (0, 15.3, -17.6), (17.0, 13.8, 13.0)), 11)
            f = join(f, ellipsoid(q, (0, 18.0, -22.8), (11.8, 11.2, 8.4)), 9)
            f = join(f, ellipsoid(q, (0, 23.0, -28.2), (6.6, 6.8, 6.0)), 11)
            f = join(f, ellipsoid(q, (13.6, 15.6, -12.8), (11.2, 11.6, 10.0)), 12)
            f = join(f, ellipsoid(q, (0, 21.5, -19.6), (11.8, 8.1, 7.2)), 7)
            nose = capsule(q, (0, 26.4, 3), (0, 33.0, -8.6), 1.7, 2.4)
            nose = join(nose, ellipsoid(q, (0, 36.8, -10.1), (3.9, 4.7, 3.6)), 3.4)
            nose = join(nose, ellipsoid(q, (3.4, 33.4, -11.5), (2.0, 3.3, 2.0)), 1.6)
            ridge = capsule(q, (5, 27, 12.5), (20, 21.5, 13), 4, 4)
        else:
            f = ellipsoid(q, (0, -2, 9), (31.5, 34, 33))
            f = join(f, ellipsoid(q, (0, 7.5, -9), (27.6, 22.5, 21)), 10)
            f = join(f, ellipsoid(q, (0, 14.8, -20.0), (22.9, 15.2, 12.8)), 11)
            f = join(f, ellipsoid(q, (17.0, 7.5, -19.4), (7.0, 10.5, 7.6)), 11)
            f = join(f, ellipsoid(q, (0, 17.6, -26.6), (17.0, 11.6, 8.6)), 11)
            f = join(f, ellipsoid(q, (0, 22.4, -32.0), (11.4, 7.4, 6.1)), 12)
            f = join(f, ellipsoid(q, (15.6, 20.0, -11.8), (10.4, 10.8, 8.0)), 7.5)
            f = join(f, ellipsoid(q, (0, 22.8, -22.6), (12.6, 9.0, 7.7)), 7)
            nose = capsule(q, (0, 26.6, 5), (0, 33.4, -6.6), 1.5, 2.8)
            nose = join(nose, ellipsoid(q, (0, 37.3, -10.4), (4.8, 6.0, 4.8)), 2.4)
            nose = join(nose, ellipsoid(q, (4.6 if self.lite else 4.9, 33.6, -11.8), (2.6, 4.1, 2.7)), 2.0)
            ridge = capsule(q, (5, 27.4, 11.5), (21, 21.2, 12), 4.6, 4.2)
        f = join(f, ridge, 7)
        f = join(f, nose, 5.4 if m else 4.6 if self.lite else 4.3)
        # A shallow socket, so the lids round out of it and the bridge of the
        # nose never leans over the inner corner.
        basin = ellipsoid(q, (11.2, 32.6, -1.6), (9.4, 5.4, 7.4)) if m else ellipsoid(q, (11.6 if self.lite else 10.5, 31.6, 0), (8.6, 5.8, 6.3))
        f = -join(-f, basin, 2.6 if self.lite else 5.0)
        eye = p - self.socket(1) * np.array([0, 1, 1])
        lid = np.linalg.norm(np.stack([np.abs(eye[..., 0]) - self.trait['eye_x'], eye[..., 1], eye[..., 2]], -1), axis=-1) - LID
        f = join(f, lid, 5.6 if self.lite else 3.4 if m else 6.0)
        if not self.lite:
            f = -join(-f, ellipsoid(q, *self.opening()), 0.5)
            # Cheek and nose rise gradually from the lid edge, never over it.
            side = p.copy()
            side[..., 0] = np.abs(side[..., 0])
            u, e, rho, ahead = self.lid_coords(side, 1)
            up, down = self.lid_edge(u)
            beside = np.maximum(np.abs(u) - 1, 0) * self.trait['span']
            away = np.degrees(np.hypot(np.maximum(np.maximum(e - up, down - e), 0), beside))
            roof = np.where((ahead > 0) & (rho < 24), (rho - LID - 0.1 * away - 34 * np.maximum(ramp((away - 0.1) / (2.2 if m else 4)), ramp((5.2 - side[..., 0]) / (3.6 if m else 3.6)))) * 0.4, -9.0)
            f = join(-join(-f, -roof, 0.5 if m else 2.4), lid, 0.3)
        return f

    def opening(self):
        """Centre and radii of one nostril."""
        return ((2.45, 36.1, -13.1), (0.86, 2.2, 0.6)) if self.small else ((3.0, 37.6, -14.7), (1.35, 3.0, 0.85))

    def socket(self, s):
        return np.array([s * self.trait['eye_x'], self.trait['eye_y'], 0.0])

    def march(self, origin, axis, far=64.0):
        """Outermost crossing of the skin along each ray."""
        t = np.full(len(axis), far)
        hit = np.zeros(len(axis), dtype=bool)
        for _ in range(110):
            d = self.field(origin + axis * t[:, None])
            hit |= d <= 0
            t = np.where(hit, t, t - np.clip(d * 0.7, 0.04, 3))
        lo, hi = t.copy(), t + 3.0
        for _ in range(16):
            mid = (lo + hi) / 2
            inside = self.field(origin + axis * mid[:, None]) <= 0
            lo, hi = np.where(inside, mid, lo), np.where(inside, hi, mid)
        return origin + axis * lo[:, None]

    def front(self, x, z, lift=0.0):
        """Skin point straight ahead of (x, z), raised by lift."""
        x, z = np.atleast_1d(np.asarray(x, float)), np.atleast_1d(np.asarray(z, float))
        x, z = np.broadcast_arrays(x, z)
        origin = np.stack([x, np.zeros_like(x), z], -1)
        p = self.march(origin, np.tile([0.0, 1.0, 0.0], (len(x), 1)), 50.0)
        return p + self.normal(p) * lift

    def normal(self, p):
        g = np.stack(
            [self.field(p + e) - self.field(p - e) for e in np.eye(3) * 0.25],
            -1,
        )
        return g / np.maximum(np.linalg.norm(g, axis=-1, keepdims=True), 1e-9)

    # ------------------------------------------------------------- eyelids

    def lid_axes(self, s):
        a = self.trait['yaw']
        return np.array([s * sin(a), cos(a), 0]), np.array([s * cos(a), -sin(a), 0]), np.array([0, 0, 1.0])

    def lid_edge(self, u):
        t = self.trait
        u = np.clip(u, -1, 1)
        arch = (1 - np.abs(u) ** (2.5 if self.small else 2.15)) ** 0.62
        up = t['tilt'] * u + t['upper'] * arch * (1 + 0.07 * u)
        low = t['tilt'] * u - t['lower'] * (1 - np.abs(u) ** 2.4) ** 0.72 * (1 - 0.1 * u)
        return up, low

    def lid_point(self, s, u, elevation, radius):
        f, r, z = self.lid_axes(s)
        a = np.asarray(u) * self.trait['span']
        e = np.asarray(elevation)
        d = np.cos(e)[..., None] * (np.cos(a)[..., None] * f + np.sin(a)[..., None] * r)
        return self.socket(s) + (d + np.sin(e)[..., None] * z) * np.asarray(radius)[..., None]

    def lid_coords(self, p, s):
        f, r, _ = self.lid_axes(s)
        q = p - self.socket(s)
        rho = np.linalg.norm(q, axis=-1)
        side, ahead = q @ r, q @ f
        return np.arctan2(side, ahead) / self.trait['span'], np.arcsin(np.clip(q[..., 2] / rho, -1, 1)), rho, ahead

    def move_lids(self, p, closing, squint=0.0, widen=0.0, flat=True):
        """Slide lids over the eyeball. All movement stays on the lid sphere."""
        delta = np.zeros_like(p)
        for s in (-1, 1):
            u, e, rho, ahead = self.lid_coords(p, s)
            up, low = self.lid_edge(u)
            window = ramp((1.8 - np.abs(u)) / 0.8) * (ahead > 0) * ramp((LID + 7 - rho) / 4) * (s * p[..., 0] > 0)
            meet = low + 0.16 * (up - low)
            above = e > meet
            top = radians(70)
            # Beside the opening the sheet relaxes, so no straight fold is left.
            broad = np.exp(-((np.clip(np.abs(u), 0, 2) / 0.82) ** 2)) * (radians(27) if self.small else radians(24))
            far = ramp((e - up) / radians(16))
            pull = (1 - far) * (up - meet) + far * np.minimum(broad, np.maximum(up - meet, broad))
            wu = 1 - ramp((e - up) / np.maximum(top - up, 0.2))
            wl = 1 - ramp((low - e) / radians(34))
            shift = np.where(
                above,
                wu * (closing * -pull + widen * radians(5) * (1 - np.clip(np.abs(u), 0, 1) ** 2)),
                wl * (closing * (meet - low) + squint * (0.75 + 0.35 * bump(u - 0.35, 0.6)) * (up - low)),
            )
            # The resting crease flattens against the eyeball as the lid closes.
            smooth_ = LID + (rho - LID) * (1 - 0.92 * flat * closing * wu * above * ramp((1.12 - np.abs(u)) / 0.3) * ramp((radians(52) - e) / radians(16)))
            target = self.lid_point(s, u, e + shift * window, np.where(window > 0, rho + (smooth_ - rho) * window, rho))
            delta += np.where((window > 0)[..., None], target - p, 0)
        return delta

    # ------------------------------------------------------------ the mouth

    def seam(self, x):
        t = self.trait
        u = np.clip(np.abs(x) / t['width'], 0, 1)
        return t['mouth'] + (1.15 * u**2.8 if self.small else 1.35 * u**2.4) - 0.14 * bump(x, 2.8)

    def lip_borders(self, x):
        t = self.trait
        u = np.clip(np.abs(x) / t['width'], 0, 1)
        up, low = t['lip']
        bow = 1 + 0.2 * bump(np.abs(x) - 2.1, 1.4) - 0.2 * bump(x, 1.1)
        s = self.seam(x)
        if self.small:
            # The lower lip is a short round cushion; the mouth line runs on past it.
            return s + up * bow * (1 - u**2.1) ** 1.05, s - low * np.maximum((1 - np.clip(u / 0.84, 0, 1) ** 2.4) ** 0.95, 0.16 * (1 - u**4))
        return s + up * bow * (1 - u**1.7) ** 1.05, s - low * (1 - u**1.8) ** 1.25

    def nostril(self, x, z):
        m = self.small
        side, at = (1.9, -11.4) if m else (4.4, -14.8)
        return bump(np.abs(x) - side, 0.85 if m else 1.3) * bump(z - at, 0.55 if m else 0.75)

    def relief(self, p):
        """Lip volume, philtrum, chin crease and lid folds on top of the form."""
        t = self.trait
        x, d, z = p[..., 0], p[..., 1], p[..., 2]
        out = np.zeros_like(p)
        ahead = ramp((d - 14) / 8)
        up, low = self.lip_borders(x)
        s = self.seam(x)
        u = np.clip(np.abs(x) / t['width'], 0, 1)
        fade = (1 - u**3) * ahead
        full = 1.15 if self.small else 1.35
        a = np.clip((z - s) / np.maximum(up - s, 0.05), 0, 1)
        b = np.clip((s - z) / np.maximum(s - low, 0.05), 0, 1)
        lips = full * np.where(z > s, np.sin(pi * a**0.72), 1.18 * np.sin(pi * b**(0.72 if self.lite else 0.62)) ** (1 if self.lite else 1.25))
        lips = np.where((z < up) & (z > low), lips, 0)
        # The two lips press together in a soft valley.
        valley = (-0.6 if self.small else -0.6) * bump(z - s, 0.4) * (1 - u**6)
        phil = (-0.2 if self.small else -0.42) * bump(x, 1.25) * ramp((z - up) / 1.2) * ramp((t['mouth'] + 8.5 - z) / 3)
        fold = (-0.85 if self.small else -1.5) * bump(z - (t['mouth'] - (6.0 if self.small else 6.6)), 1.9) * bump(x, 8)
        corner = -0.65 * bump(np.abs(x) - t['width'] - 0.4, 1.5) * bump(z - s, 1.5)
        nostril = self.nostril(x, z) * ramp((d - 27) / 3) * self.lite
        out[..., 1] += lips * fade + (valley + phil + fold + corner) * ahead
        out[..., 2] += (0.3 if self.small else 0.5) * nostril
        n = None
        for side in (-1, 1):
            uu, e, rho, front = self.lid_coords(p, side)
            hi, lo = self.lid_edge(uu)
            near = (ramp((1.45 - np.abs(uu)) / 0.75) if self.lite else ramp((1.5 - np.abs(uu)) / 1.0)) * (front > 0) * ramp((LID + 7 - rho) / 3)
            crease = -0.5 * ramp((uu + 1.0) / 0.5) * (1 if self.lite else ramp(((0.96 if self.small else 0.74) - uu) / 0.45)) * (1.6 if self.lite else 3.0) * bump(e - hi - radians(11.8 if self.lite else 10.2), radians(1.7 if self.lite else 1.8)) + (0.34 if self.lite else 0.2) * bump(e - hi - radians(5.5), radians(4.2)) - (0.15 if self.small or not self.lite else 0.35) * bump(lo - radians(12) - e, radians(7))
            # Rolled rims give both lids a visible thickness.
            crease = crease + (0.55 if self.lite else 1.0) * bump(e - hi - radians(2.6), radians(3.6)) + (0.2 if self.lite else 0.62) * bump(lo - radians(2.2) - e, radians(2.6)) - (0 if self.lite else 0.22) * bump(lo - radians(7.5) - e, radians(2.2))
            if not self.lite:
                crease = crease * ramp((1.14 - np.abs(uu)) / 0.3)
            if n is None:
                n = self.normal(p)
            out += n * (crease * near)[..., None]
        return out

    # ---------------------------------------------------------- expressions

    def smile(self, p):
        t = self.trait
        x, z = p[..., 0], p[..., 2]
        s, a = np.sign(x), np.abs(x)
        w, m = t['width'], t['mouth']
        ahead = ramp((p[..., 1] - 10) / 12)
        near = bump(z - m, 7.4) * np.where(a > w, bump(a - w, 7), 1) * ahead
        u = np.clip(a / w, 0, 1)
        out = np.zeros_like(p)
        wide, rise = (1.7, 1.15) if self.small else (3.9, 1.8)
        out[..., 0] = s * wide * u * near
        out[..., 2] = (rise * u ** (2.1 if self.lite or not self.small else 2.7) - 0.3 * (1 - u**2)) * near
        # Corners wrap around the teeth and tuck into the cheek.
        out[..., 1] = -(0.052 * a * wide * u + 1.6 * bump(a - w - 0.6, 2.2) * bump(z - m, 3.0)) * near
        apple = bump(a - 19.5, 7) * bump(z + 12.5, 7.4) * ahead
        out[..., 1] += 3.4 * apple
        out[..., 0] += s * 0.45 * apple
        out[..., 2] += 2.7 * apple
        # One corner leads, as in a natural smile.
        out[..., 2] += 0.45 * x / w * bump(np.maximum(a - w, 0), 4) * near
        # Crease from the nostril to the corner of the mouth.
        run = np.clip((-12.2 - z) / (-12.2 - m - 2), 0, 1)
        line = 8.2 + (w + 5.0 - 8.2) * run**0.85
        crease = bump(a - line, 1.5) * ramp((z - m + 2) / 4) * ramp((-10.5 - z) / 3) * ahead
        out[..., 1] -= (0.3 if self.small else 0.55 if self.lite else 0.3) * crease
        return out

    def cheek_lift(self, p):
        x, z = p[..., 0], p[..., 2]
        a = np.abs(x)
        apple = bump(a - 18.4, 8.6) * bump(z + 14, 7.4) * ramp((p[..., 1] - 8) / 12)
        # The rim of the lid follows the eyeball, not the cheek.
        gap = np.linalg.norm(np.stack([a - self.trait['eye_x'], p[..., 1] - self.trait['eye_y'], z], -1), axis=-1) - LID
        apple = apple * (0.12 + 0.88 * ramp((gap - 0.2) / 5.5))
        out = np.stack([np.sign(x) * 0.5 * apple, 0.9 * apple, 3.1 * apple], -1)
        return out + self.move_lids(p, 0, squint=0.26 if self.small else 0.13)

    def brow_lift(self, p):
        x, z = p[..., 0], p[..., 2]
        area = bump(np.abs(x) - 11.5, 12) * bump(z - 15.5, 6.5) * ramp(p[..., 1] / 12)
        out = np.stack([0 * x, -0.1 * area, 2.5 * area], -1)
        return out + self.move_lids(p, 0, widen=0.8)

    def part_lips(self, p):
        t = self.trait
        x, d, z = p[..., 0], p[..., 1], p[..., 2]
        u = np.clip(np.abs(x) / t['width'], 0, 1)
        s = self.seam(x)
        open_ = (1 - (np.clip(u / 0.78, 0, 1) ** 2.4 if self.small else u**4.4)) * ramp((d - 12) / 8)
        below = z < s
        jaw = ramp((s - z) / 1.2) * 0 + 1
        fall = (2.7 if self.small else 2.8) * open_ * np.where(z < s, bump(np.minimum(s - z - 3, 0) * 0, 1), 0)
        chin = 2.6 * ramp((s - z) / 6) * ramp((d - 2) / 18)
        fade = 1 - 0.55 * ramp((s - z - 3) / 9)
        down = np.where(below, np.maximum(fall * fade * jaw, chin), 0)
        lift = np.where(below, 0, 1.15 * open_ * bump(z - s, 4))
        return np.stack([0 * x, -0.09 * down, lift - down], -1)

    def blink(self, p):
        return self.move_lids(p, 1.0)

    def expressions(self):
        return {
            'Smile': self.smile,
            'CheekLift': self.cheek_lift,
            'BrowLift': self.brow_lift,
            'PartLips': self.part_lips,
            'Blink': self.blink,
        }

    # ------------------------------------------------------------ the mesh

    @staticmethod
    def flatten(p):
        """Azimuthal chart around the face. It has no poles near a feature."""
        q = p - CENTRE
        q = q / np.linalg.norm(q, axis=-1, keepdims=True)
        angle = np.arccos(np.clip(q[..., 1], -1, 1))
        plane = np.hypot(q[..., 0], q[..., 2])
        k = angle / np.maximum(plane, 1e-9)
        return np.stack([q[..., 0] * k, q[..., 2] * k], -1) * 34

    @staticmethod
    def unflatten(c):
        c = c / 34
        angle = np.linalg.norm(c, axis=-1)
        k = np.where(angle > 1e-6, np.sin(angle) / np.maximum(angle, 1e-9), 1)
        return np.stack([c[..., 0] * k, np.cos(angle), c[..., 1] * k], -1)

    def skin_mesh(self):
        """Half of the triangulation is solved, then mirrored for exact symmetry."""
        t = self.trait
        n = 44 if self.lite else 92
        u = -np.cos(np.linspace(0, pi, n // 2 + 1))
        up, low = self.lid_edge(u)
        eye = np.concatenate([self.lid_point(1, u, up, np.full_like(u, LID)),
                              self.lid_point(1, u[-2:0:-1], low[-2:0:-1], np.full(len(u) - 2, LID))])
        w = t['width']
        mx = np.concatenate([np.linspace(0, w * 0.86, 13), [w * 0.93, w * 0.975, w]])
        hi, lo = self.lip_borders(mx)
        mouth = self.front(mx, self.seam(mx))
        over, under = self.front(mx[:-1], hi[:-1]), self.front(mx[:-1], lo[:-1])
        crease = []
        for k in (6.0, 16.0):
            uu = np.linspace(-0.98, 0.98, 21)
            top, bottom = self.lid_edge(uu)
            crease.append(self.lid_point(1, uu, top + radians(k), np.full_like(uu, LID)))
            crease.append(self.lid_point(1, uu, bottom - radians(k), np.full_like(uu, LID)))
        uu = np.linspace(-0.98, 0.98, 31)
        for k in (8.4, 10.0, 11.0, 11.8, 12.6, 13.8):
            crease.append(self.lid_point(1, uu, self.lid_edge(uu)[0] + radians(k), np.full_like(uu, LID)))
        fixed = [self.flatten(v) for v in (eye, mouth, over, under)]
        rows = mx[:-4]
        # An even first row keeps the parting line clean from corner to corner.
        for k in (0, 0.45, 0.74, 2):
            for edge in (hi, lo):
                s = self.seam(rows)
                gap = edge[:-4] - s
                off = gap + np.sign(gap) * 0.6 if k == 2 else gap * k if k else np.sign(gap) * np.minimum(0.52, np.abs(gap) * 0.4)
                crease.append(self.front(rows, s + off))
        loose = [self.flatten(v) for v in crease]
        points, edges = [], []
        for i, line in enumerate(fixed):
            base = len(points)
            points.extend(map(tuple, line))
            edges.extend((base + j, base + j + 1) for j in range(len(line) - 1))
            if i == 0:
                edges.append((base + len(line) - 1, base))
        eye_n, seam_at = len(eye), len(eye)
        # The outer ends of both lip borders meet the seam in one corner.
        corner = seam_at + len(mx) - 1
        top_at, low_at = seam_at + len(mx), seam_at + 2 * len(mx) - 1
        edges.extend([(top_at + len(mx) - 2, corner), (low_at + len(mx) - 2, corner)])
        taken = np.array(points)
        loop = np.array(fixed[0])

        def inside(q):
            a, b = loop, np.roll(loop, -1, 0)
            cross = (a[:, 1] > q[1]) != (b[:, 1] > q[1])
            with np.errstate(divide='ignore', invalid='ignore'):
                at = (b[:, 0] - a[:, 0]) * (q[1] - a[:, 1]) / (b[:, 1] - a[:, 1]) + a[:, 0]
            return np.count_nonzero(cross & (q[0] < at)) % 2 == 1

        nose = self.flatten(np.array([[0, 34.0, -13.5]]))[0]
        lips = self.flatten(self.front([0], [t['mouth']]))[0]
        hole = self.flatten(self.front(*([v] for v in ((2.3, -13.0) if self.small else (5.0, -17.2)))))[0]
        ball = loop.mean(0)
        tip = self.flatten(np.array([[1.5, 34.0, -12.5 if self.small else -14.5]]))[0]

        def spacing(q):
            r = np.hypot(*q)
            h = 2.0 + 3.6 * ramp((r - 38) / 40)
            h = min(h, 1.05 + 0.1 * max(0, np.hypot(*(q - nose)) - 7))
            h = min(h, 0.66 + 0.13 * max(0, np.hypot(*(q - hole)) - 2.2))
            h = min(h, 0.95 + 0.1 * max(0, np.hypot((q[0] - lips[0]) * 0.62, q[1] - lips[1]) - 7))
            if not self.lite:
                h = min(h, 0.34 + 0.13 * max(0, np.hypot(*(q - tip)) - 5.5), 0.32 + 0.14 * max(0, np.hypot((q[0] - lips[0]) * 0.5, q[1] - lips[1]) - 4.5))
            return min(h, (1.0 if self.lite else 0.62) + 0.11 * max(0, np.hypot(*(q - ball)) - 11))

        rng = random.Random(7)
        limit = 34 * 2.86
        cells = {}

        def put(q):
            cells.setdefault((int(q[0] // 2), int(q[1] // 2)), []).append(q)

        def clear(q, h):
            reach = int(h // 2) + 1
            cx, cy = int(q[0] // 2), int(q[1] // 2)
            for i in range(cx - reach, cx + reach + 1):
                for j in range(cy - reach, cy + reach + 1):
                    for o in cells.get((i, j), ()):
                        if (o[0] - q[0]) ** 2 + (o[1] - q[1]) ** 2 < h * h:
                            return False
            return True

        for q in taken:
            put(q)
        free = []
        for line in loose:
            for q in line:
                if (q[0] > 0.6 or abs(q[0]) < 1e-6) and clear(q, 0.3):
                    put(q)
                    free.append(q)
        # Profile first, then the rest of the half head.
        z = -limit
        while z < limit:
            q = np.array([0.0, z])
            h = spacing(q)
            if clear(q, h * 0.55):
                put(q)
                free.append(q)
            z += h * 0.92
        candidates = [
            np.array([x * 0.62 + rng.uniform(-0.2, 0.2), y * 0.62 + rng.uniform(-0.2, 0.2)])
            for x in range(1, int(limit / 0.62))
            for y in range(int(-limit / 0.62), int(limit / 0.62))
        ]
        if not self.lite:
            candidates += [np.array([x * 0.25 + rng.uniform(-0.08, 0.08), y * 0.25 + rng.uniform(-0.08, 0.08)])
                           for x in range(1, 60) for y in range(int((lips[1] - 7) / 0.25), int((tip[1] + 8) / 0.25))]
        rng.shuffle(candidates)
        candidates.sort(key=lambda q: round(spacing(q) * 1.5))
        for q in candidates:
            if np.hypot(*q) > limit:
                continue
            h = spacing(q)
            if q[0] < h * 0.5 or not clear(q, h * 0.9) or inside(q):
                continue
            put(q)
            free.append(q)
        count = len(points)
        chart = np.array([*points, *free])
        for turn in range(5):
            _, _, tris, origin, _, _ = delaunay_2d_cdt([Vector(q) for q in chart], edges, [], 0, 1e-6)
            if turn == 4:
                break
            total, weight = np.zeros_like(chart), np.zeros(len(chart))
            for f in tris:
                for a, b in ((0, 1), (1, 2), (2, 0)):
                    i, j = f[a], f[b]
                    if i < len(chart) and j < len(chart):
                        total[i] += chart[j]
                        weight[i] += 1
                        total[j] += chart[i]
                        weight[j] += 1
            mean = total / np.maximum(weight, 1)[:, None]
            rim = np.hypot(*chart.T) > limit * 0.95
            move = (np.arange(len(chart)) >= count) & ~rim & (weight > 0)
            axis = chart[:, 0] < 1e-6
            step = (mean - chart) * 0.5
            step[axis, 0] = 0
            chart[move] += step[move]
        tris = [f for f in tris if not inside(chart[list(f)].mean(0))]
        # Close the disc behind the nape, where the hair and the neck meet.
        sides = {}
        for f in tris:
            for a, b in zip(f, (*f[1:], f[0])):
                sides[(a, b)] = f
        far = np.hypot(*chart.T) > 34 * 1.9
        rear = len(chart)
        tris += [(b, a, rear) for a, b in list(sides)
                 if (b, a) not in sides and far[a] and far[b] and max(chart[a][0], chart[b][0]) > 1e-6]
        chart = np.concatenate([chart, [[0.0, -34 * 3.13]]])
        p = self.march(CENTRE, self.unflatten(chart))
        p[:eye_n] = eye
        # Split the seam, the corner stays shared.
        seam_ids = list(range(seam_at, corner))
        copy = {v: len(p) + i for i, v in enumerate(seam_ids)}
        p = np.concatenate([p, p[seam_ids]])
        s = self.seam(p[:, 0])
        lower = np.zeros(len(p), dtype=bool)
        lower[len(p) - len(seam_ids):] = True
        out = []
        for f in tris:
            mid = p[list(f)].mean(0)
            if any(v in copy for v in f) and mid[2] < self.seam(mid[0]):
                f = [copy.get(v, v) for v in f]
            out.append(tuple(f))
        on_seam = np.zeros(len(p), dtype=bool)
        on_seam[seam_ids] = True
        on_seam |= lower
        return p, out, dict(eye=list(range(eye_n)), upper=[*seam_ids, corner], lower=[*copy.values(), corner],
                            low=lower, seam=on_seam, s=s)

    @lru_cache(None)
    def face_parts(self):
        p, tris, info = self.skin_mesh()
        n = len(p)
        base = p + self.relief(p)
        eye = info['eye']
        # Keep the lid margin exactly on its sphere.
        base[eye] = p[eye]
        rows, faces = [base], [*tris]
        tags = [np.zeros(n)]
        at = n

        def extrude(ring, new, closed, tag, flip=False):
            nonlocal at
            rows.append(new)
            tags.append(np.full(len(new), tag))
            ids = list(range(at, at + len(new)))
            at += len(new)
            pairs = list(zip(range(len(ring)), range(1, len(ring))))
            if closed:
                pairs.append((len(ring) - 1, 0))
            for i, j in pairs:
                quad = (ring[i], ring[j], ids[j], ids[i])
                faces.append(quad[::-1] if flip else quad)
            return ids

        c = self.socket(1)
        q = p[eye] - c
        u, e, _, _ = self.lid_coords(p[eye], 1)
        up, low = self.lid_edge(u)
        mid = (up + low) / 2
        inward = e + (mid - e) * 0.05
        ring = extrude(eye, self.lid_point(1, u, inward, np.full(len(eye), LID - 0.42)), True, 1, True)
        extrude(ring, self.lid_point(1, u, e + (mid - e) * 0.03, np.full(len(eye), BALL - 0.5)), True, 1, True)
        del q
        for name, flip, sign in (('upper', False, 1), ('lower', True, -1)):
            ids = info[name]
            edge = base[ids]
            fade = (1 - (edge[:, 0] / self.trait['width']) ** 4)[:, None]
            one = extrude(ids, edge + np.array([0, -0.9, 0.22 * sign]) * fade, False, 2 * sign, flip)
            extrude(one, edge + np.array([0, -3.2, 0.9 * sign]) * fade, False, 2 * sign, flip)
        verts = np.concatenate(rows)
        tag = np.concatenate(tags)
        low_side = np.concatenate([info['low'], np.zeros(len(verts) - n, dtype=bool)]) | (tag == -2)
        return verts, faces, tag, low_side

    def pose_skin(self, verts, tag, low):
        """Morph deltas. Seam copies are identical at rest, so nudge them apart."""
        probe = verts.copy()
        rim = np.abs(tag) == 2
        s = self.seam(verts[:, 0])
        probe[:, 2] = np.where(low, np.minimum(probe[:, 2], s - 0.02), probe[:, 2])
        probe[:, 2] = np.where((np.abs(probe[:, 2] - s) < 0.02) & ~low, s + 0.02, probe[:, 2])
        probe[:, 2] = np.where(rim & ~low, np.maximum(probe[:, 2], s + 0.02), probe[:, 2])
        probe[rim, 1] = 33
        lids = verts.copy()
        result = {}
        for name, fn in self.expressions().items():
            result[name] = fn(lids if name == 'Blink' else probe)
        return result

    def skin_tint(self, p, tag):
        m = self.small
        x, d, z = p[:, 0], p[:, 1], p[:, 2]
        a = np.abs(x)
        ahead = ramp(d / 15)
        skin = srgb('ffb78f' if m else 'eba37e')
        warm, deep, red = srgb('f26d57' if m else 'ec7462'), srgb('c9714f'), srgb('dd5a4b')
        c = np.tile(skin, (len(p), 1))
        blush = bump(a - (17.5 if m else 19.0), 10.0 if m else 9.0) * bump(z + (12.6 if m else 13.0), 8.0) * ahead
        c = blend(c, warm, (0.56 if self.lite else 0.74 if m else 0.52) * blush)
        if m:
            line = np.where(x > 0, np.interp(x, [0, 8, 14, 20, 25, 29, 31.5], [37, 36, 33, 28, 19.5, 10.5, 4]),
                            np.interp(x, [-31, -28.8, -23.5, -17, -8, 0], [5, 11, 20, 29, 35, 37]))
            c = blend(c, srgb('3a2419'), 0.7 * ramp((z - line - 0.8) / 5))
        tip = -9.8 if m else -11.6
        nose = bump(x, 6.4 if m else 8.0) * bump(z - tip, 5.0 if m else 5.2) * ramp((d - 28) / 4)
        c = blend(c, red, (0.84 if m else 0.68) * nose)
        # Warmth gathers around the eyes and on the chin.
        c = blend(c, warm, (0.2 if m else 0.1) * (1 if self.lite else 0.4) * bump(a - 12, 12) * bump(z - 1, 13) * ahead)
        # Soft contact shade keeps the nose, cheeks and lids readable in flat light.
        n = self.normal(p)
        for reach, power in ((2.2, 0.09 if m else 0.13), (6.0, 0.04)):
            shut = 1 - np.clip(self.field(p + n * reach) / reach, 0, 1)
            c = blend(c, srgb('d0694a'), power * shut * ahead)
        if self.lite:
            c = blend(c, srgb('7a2d20'), 0.6 * self.nostril(x, z) * ramp((d - 27) / 3))
        else:
            centre, size = (np.array(v) for v in self.opening())
            q = np.stack([a, d, z * (1 - (1 - 1 / self.trait['long']) * ramp(-z / 12))], -1)
            c = blend(c, srgb('8a3022'), 0.8 * ramp((1.42 - np.linalg.norm((q - centre) / size, axis=-1)) / 0.5))
        chin = bump(x, 9) * bump(z - self.trait['chin'] - 6, 5) * ahead
        c = blend(c, warm, 0.26 * chin)
        c = blend(c, deep, 0.3 * ramp((-z + self.trait['chin'] + 9) / 12) * ramp((22 - d) / 16))
        c = blend(c, deep, 0.2 * ramp((-d) / 22))
        if not m:
            # The skin is a shade darker between the hairs of the stubble.
            c = blend(c, srgb('54362a' if self.lite else '8f6049'), (0.94 if self.lite else 0.6) * self.beard_cover(p) ** (0.6 if self.lite else 1))
            # A shaded scalp under the hair, so no skin shines through the roots.
            turn = np.abs(np.arctan2(x, d + 2))
            c = blend(c, srgb('4a3123'), 0.9 * ramp((z - np.interp(turn, *HAIRLINE) + 1.6 * ramp((1.0 - turn) / 0.4) - 0.5 - 4 * ramp((turn - 1.8) / 0.3)) / 4) * np.maximum(ramp((2.4 - turn) / 0.4), self.lite * ramp((z - 14) / 6)))
        c = blend(c, srgb('fccfab' if self.lite or not m else 'ffa77d'), (0.3 * bump(x, 12) * bump(z - 20, 9) if self.lite or not m else 0.6 * bump(x, 26) * bump(z - 17, 17)) * ahead)
        for s in (-1, 1):
            u, e, rho, front = self.lid_coords(p, s)
            hi, lo = self.lid_edge(u)
            near = ramp((1.35 - np.abs(u)) / 0.5) * ramp((u + 1.2) / 0.55) * (front > 0) * ramp((LID + 5 - rho) / 4)
            c = blend(c, srgb('b8674a'), (0.2 if m else 0.3) * (1 if self.lite else 3.3 if m else 2.9) * bump(e - hi - radians(11.8 if self.lite else 10.2), radians(2.6 if self.lite else 2.0)) * near * ramp((1.12 - np.abs(u)) / 0.3) * ramp((u + 1.0) / 0.5))
            if not self.lite:
                # Warm shade settles in the socket above the fold.
                c = blend(c, srgb('d8693f' if m else 'c9683f'), (0.62 if m else 0.6) * bump(e - hi - radians(15), radians(9)) * (e > hi) * near)
            c = blend(c, srgb('e59a78'), 0.3 * ramp((hi + radians(11) - e) / radians(8)) * (e > hi - 0.01) * near)
            c = blend(c, srgb('e57f6e' if self.lite else 'f29a86'), 0.55 * bump(lo - radians(1.6) - e, radians(2.6)) * near)
            c = blend(c, srgb('dd8a6c'), (0.3 if self.lite else 0.1) * bump(lo - radians(9) - e, radians(7)) * near)
        up, low = self.lip_borders(x)
        s = self.seam(x)
        soft, u = 0.8 if m else 0.7, a / self.trait['width']
        on = ramp((up - z) / soft + 0.5) * ramp((z - low) / soft + 0.5) * (a < self.trait['width']) * ahead
        lip = blend(np.tile(srgb('ee6a56' if self.lite else 'f45c3e') if m else srgb('dc6656'), (len(p), 1)),
                    srgb('dc5a48' if m else 'c65e4e'), (z > s).astype(float))
        lip = blend(lip, srgb('f09a88' if m else 'e39a83'), 0.6 * bump(z - (s + low) / 2, 0.85) * bump(x, 3.6))
        c = blend(c, lip, on * (0.94 if m else 0.9))
        c = blend(c, srgb('551a14'), 0.88 * bump(z - s, 0.34 + (0.16 * ramp((u - 0.6) / 0.3) if m else 0)) * ramp((self.trait['width'] + (1.3 if m and not self.lite else 0.7) - a) / 1.4) * ahead * bump(d - 33, 6))
        c = np.where((np.abs(tag) == 1)[:, None], srgb('e49a83'), c)
        c = np.where((np.abs(tag) == 2)[:, None], srgb('a23c31'), c)
        return c

    # ------------------------------------------------------- Blender output

    def mesh(self, name, tint, verts, faces, finish='skin', shapes=None, ring=0):
        """Create a vertex-coloured piece and optional morphs in the current joint."""
        verts = np.asarray(verts, dtype=float) * HEAD_SCALE
        data = bpy.data.meshes.new(name)
        data.from_pydata([(v[0], -v[1], v[2]) for v in verts], [], faces)
        data.polygons.foreach_set('use_smooth', [True] * len(data.polygons))
        c = np.asarray(tint if not isinstance(tint, str) else srgb(tint), dtype=float)
        if c.ndim == 1:
            c = np.tile(c, (len(verts), 1))
        layer = data.color_attributes.new(name='Tint', type='BYTE_COLOR', domain='POINT')
        layer.data.foreach_set('color', np.column_stack([np.clip(c, 0, 1), np.ones(len(c))]).ravel())
        data.color_attributes.active_color = layer
        if finish == 'hair' and self.lite:
            # The game light is harder than the studio light and swallows brown.
            c = np.minimum(c * (1.1 if self.small else 1.35), 1)
            layer.data.foreach_set('color', np.column_stack([np.clip(c, 0, 1), np.ones(len(c))]).ravel())
        if finish == 'hair':
            lay_uv(data, grid_uv(verts, faces, ring or 1, (26, 46)))
        data.materials.append(self.finishes[finish])
        ob = bpy.data.objects.new(name, data)
        ob['finish'] = finish
        self.collection.objects.link(ob)
        ob.parent = self.parent
        ob.location = self.origin
        if shapes:
            ob.shape_key_add(name='Basis')
            for key, delta in shapes.items():
                block = ob.shape_key_add(name=key, from_mix=False)
                co = verts + np.asarray(delta) * HEAD_SCALE
                block.data.foreach_set('co', np.column_stack([co[:, 0], -co[:, 1], co[:, 2]]).ravel())
                block.value = 0
        return ob

    @staticmethod
    def mirrored(verts, faces, *extra):
        """Weld a right half to its reflection along the profile."""
        on = np.abs(verts[:, 0]) < 1e-4
        index = np.zeros(len(verts), dtype=int)
        index[on] = np.flatnonzero(on)
        index[~on] = len(verts) + np.arange(np.count_nonzero(~on))
        flip = np.array([-1, 1, 1])
        both = np.concatenate([verts, verts[~on] * flip])
        polygons = [*faces, *(tuple(int(index[v]) for v in reversed(f)) for f in faces)]
        joined = []
        for e in extra:
            joined.append(np.concatenate([e, e[~on] * flip if e.ndim == 2 else e[~on]]))
        return both, polygons, joined

    @staticmethod
    def sweep(path, side, lift, wide, thick, n=12, grooves=0, depth=0.0, point=True):
        """Flattened strand along a path. side and lift are frames per section."""
        rows, shade = [], []
        for p, a, b, w, h in zip(path, side, lift, wide, thick):
            row = []
            for i in range(n):
                t = tau * i / n
                k = 1 - depth * (0.5 + 0.5 * cos(grooves * t)) if grooves else 1
                row.append(p + a * (w * cos(t) * k) + b * (h * sin(t) * k))
                shade.append(1 - k)
            rows.append(row)
        verts = np.array([v for row in rows for v in row])
        m = len(rows)
        faces = [
            (j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i)
            for j in range(m - 1)
            for i in range(n)
        ]
        faces += [tuple(reversed(range(n))), tuple(range((m - 1) * n, m * n))]
        return verts, faces, np.array(shade) / max(depth, 1e-9)

    def fibres(self, name, p, size, tint):
        """Real hair curves for the studio. p is (hairs, points, 3), tint per point."""
        many, count = p.shape[:2]
        if self.strands < 1:
            # A film clip shows the head small: fewer, wider hairs of the same groom.
            keep = np.random.default_rng(5).random(many) < self.strands
            step = np.unique(np.linspace(0, count - 1, max(8, count // 2)).round().astype(int))
            size = np.broadcast_to(size, (many, count))[keep][:, step] * self.strands**-0.6
            tint = np.broadcast_to(tint, (many, count, 3))[keep][:, step]
            p = p[keep][:, step]
            many, count = p.shape[:2]
        data = bpy.data.hair_curves.new(name)
        data.add_curves([count] * many)
        at = (p * HEAD_SCALE * np.array([1, -1, 1])).reshape(-1, 3)
        data.attributes['position'].data.foreach_set('vector', at.astype(np.float32).ravel())
        thick = data.attributes.get('radius') or data.attributes.new('radius', 'FLOAT', 'POINT')
        thick.data.foreach_set('value', (np.broadcast_to(size, (many, count)) * HEAD_SCALE).astype(np.float32).ravel())
        layer = data.attributes.new('Tint', 'FLOAT_COLOR', 'POINT')
        # The hair shader scatters twice, so its pigment is deeper than the paint.
        colour = np.clip(np.broadcast_to(tint, (many, count, 3)).reshape(-1, 3), 0, 1) * np.array([0.42, 0.3, 0.22])
        layer.data.foreach_set('color', np.column_stack([colour, np.ones(len(colour))]).astype(np.float32).ravel())
        data.materials.append(self.finishes['fibre'])
        ob = bpy.data.objects.new(name, data)
        ob['finish'] = 'fibre'
        self.collection.objects.link(ob)
        ob.parent = self.parent
        ob.location = self.origin
        return ob

    def ribbons(self, name, rows, shades, colours):
        """Phone hair: every lock of the studio cut as one slim closed ribbon."""
        dark, body, shine = (srgb(c) for c in colours)
        verts, faces, tint, n = [], [], [], RIBBON
        for row, shade in zip(rows, shades):
            base, count = len(verts) * n, row.shape[1]
            tone = np.clip(np.broadcast_to(shade, row.shape[:2]), 0, 1).T[..., None]
            tint.append((dark + (body - dark) * np.clip(tone * 2, 0, 1) + (shine - body) * 0.8 * np.clip(tone * 2 - 1, 0, 1)).reshape(-1, 3))
            verts.extend(row.transpose(1, 0, 2))
            faces += [(base + j * n + i, base + j * n + (i + 1) % n, base + (j + 1) * n + (i + 1) % n, base + (j + 1) * n + i) for j in range(count - 1) for i in range(n)]
            faces.append(tuple(base + (count - 1) * n + i for i in range(n)))
        self.mesh(name, np.concatenate(tint), np.concatenate(verts), faces, 'hair', ring=n)

    @staticmethod
    def tubes(p, a, b, size, n):
        """Many thin hairs at once. p, a, b are (hairs, points, 3)."""
        q = tau * np.arange(n) / n
        ring = a[:, :, None] * np.cos(q)[:, None] + b[:, :, None] * np.sin(q)[:, None]
        verts = (p[:, :, None] + ring * size[:, :, None, None]).reshape(-1, 3)
        many, count = p.shape[:2]
        base = np.arange(many * count * n).reshape(many, count, n)
        near, far = base[:, :-1], base[:, 1:]
        faces = np.stack([near, np.roll(near, -1, 2), np.roll(far, -1, 2), far], -1).reshape(-1, 4)
        return verts, faces.tolist()

    @staticmethod
    def curve(points, count):
        """Catmull-Rom resampling through control points of any width."""
        pts = np.asarray(points, dtype=float)
        ext = np.concatenate([[2 * pts[0] - pts[1]], pts, [2 * pts[-1] - pts[-2]]])
        out = []
        for t in np.linspace(0, len(pts) - 1, count):
            i = min(int(t), len(pts) - 2)
            u = t - i
            a, b, c, d = ext[i : i + 4]
            out.append(b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a))))
        return np.array(out)

    # ---------------------------------------------------------------- parts

    def face(self, night):
        self.trait = self.traits()
        self.at('Night Head' if night else 'Head', (0, 0, self.eye))
        verts, faces, tag, low = self.face_parts()
        both, polygons, (tag, low) = self.mirrored(verts, faces, tag, low.astype(float))
        # Posed after mirroring, so the smile may lead with one corner.
        morphs = self.pose_skin(both, tag, low > 0.5)
        self.mesh('Peach', self.skin_tint(both, tag), both, polygons, 'skin', morphs)
        if not self.small:
            self.beard(both, polygons, morphs, tag)
        self.inner_mouth()
        for s in (-1, 1):
            self.ear(s)
            self.brow(s)
            if self.small:
                self.earring(s)
        self.hair(night)
        if not self.small:
            self.glasses()

    def beard_cover(self, p):
        """How densely the stubble grows, 0 to 1."""
        x, d, z = p[..., 0], p[..., 1], p[..., 2]
        a, w, m = np.abs(x), self.trait['width'], self.trait['mouth']
        up, low = self.lip_borders(x)
        # The cheek line runs low along the jaw and fades out softly.
        cheek = np.interp(a, [0, 8, 13, 18, 22, 26, 29], [m - 7.0, m - 6.6, m - 5.0, m - 1.5, m + 3, m + 9, m + 16])
        jaw = (0.86 if self.lite else 0.78) * ramp((cheek - z) / 11 + 0.28) ** 0.95
        patch = (0.9 if self.lite else 0.62) * bump(x, 3.4) * bump(z - low + 3.4, 2.4)
        # The moustache starts at the nose, passes the corners and thins out.
        top = m + 9.0 - 0.026 * a * a
        base = np.where(a < w, up + 0.3, self.seam(x) - 0.55 * np.maximum(a - w, 0) ** 1.2)
        lip = ramp((top - z) / 3) * ramp((z - base) / 1.1 + 0.2) * ramp((w + 4 - a) / 5) * (1 - 0.25 * bump(x, 0.9))
        side = 0.66 * bump(a - w - 2.6, 3.0) * ramp((m + 4 - z) / 4) * ramp((z - m + 15) / 6)
        cover = np.maximum(np.maximum(jaw, 0.6 * lip), np.maximum(side, patch)) * (z < np.where(a < w, low - 0.3, 99)) + 0.55 * lip * (z > base) * (a < w)
        return np.clip(cover, 0, 1) * ramp((d + 1) / 9)

    def beard(self, verts, faces, morphs, tag):
        """Three-day stubble. Every hair rides on the skin and its expressions."""
        rng = np.random.default_rng(3)
        tris = np.array([(f[0], f[i], f[i + 1]) for f in faces for i in range(1, len(f) - 1) if not any(tag[list(f)])])
        c = verts[tris]
        normal = np.cross(c[:, 1] - c[:, 0], c[:, 2] - c[:, 0])
        area = np.linalg.norm(normal, axis=1) / 2
        weight = area * self.beard_cover(c.mean(1)) ** (2.2 if self.lite else 1)
        many = 820 if self.lite else 120000
        pick = rng.choice(len(tris), many, p=weight / weight.sum())
        r1, r2 = np.sqrt(rng.random(many)), rng.random(many)
        bary = np.stack([1 - r1, r1 * (1 - r2), r1 * r2], -1)[..., None]
        root = (c[pick] * bary).sum(1)
        out = self.normal(root)
        x = root[:, 0]
        # Hairs lie downwards and a little towards the chin.
        flow = np.stack([-0.25 * np.sign(x) * ramp((np.abs(x) - 4) / 8), 0 * x, -1 + 0 * x], -1) + rng.normal(0, 0.28 if self.lite else 0.17, (many, 3))
        flow[:, 0] += 1.1 * np.sign(x) * ramp((np.abs(x) - 0.5) / 5) * bump(root[:, 2] - self.trait['mouth'] - 4, 5)
        flow -= out * (flow * out).sum(1)[:, None]
        flow /= np.maximum(np.linalg.norm(flow, axis=1, keepdims=True), 1e-6)
        across = np.cross(flow, out)
        long = rng.uniform(0.6, 1.4, many) * (0.85 if self.lite else 1)
        long *= 1 if self.lite else 0.74 + 0.14 * ramp((-root[:, 2] + self.trait['mouth'] - 4) / 8)
        thick = rng.uniform(0.024, 0.041, many) * (5.2 if self.lite else 0.85)
        if not self.lite:
            edge = 1 - self.beard_cover(root)
            thick *= 1 - 0.3 * edge
        rows, sides = [], 2 if self.lite else 3  # flat blades on the phone
        for along, rise, size in ((0, -0.05, 1), (0.5, 0.32, 0.85), (0.92, 0.6, 0.15)):
            mid = root + flow * (long * along)[:, None] + out * (long * rise)[:, None]
            for k in range(sides):
                q = tau * k / sides
                rows.append(mid + (across * cos(q) + out * sin(q)) * (thick * size)[:, None])
        points = np.stack(rows, 1).reshape(-1, 3)
        quads = []
        for i in range(many):
            o = i * 3 * sides
            for j in (0, sides):
                quads += [(o + j + k, o + j + (k + 1) % sides, o + j + sides + (k + 1) % sides, o + j + sides + k) for k in range(1 if self.lite else 3)]
        dark, light = (srgb('35221a'), srgb('694636')) if self.lite else (srgb('3a251d'), srgb('7a543e'))
        mix = rng.random((many, 1))
        if not self.lite:
            # Sparse hairs along the cheek line are finer and lighter.
            mix = np.clip(mix + 0.55 * edge[:, None], 0, 1)
        # The moustache and the patch under the lip are the darkest.
        mix *= 1 - 0.22 * (bump(x, 9) * bump(root[:, 2] - self.trait['mouth'] - 4, 5) + bump(x, 3.5) * bump(root[:, 2] - self.trait['mouth'] + 7, 2.5)).clip(0, 1)[:, None]
        tint = dark + (light - dark) * mix
        if not self.lite:
            # Uneven density over the jaw, so that it never reads as one dark cap.
            tint = tint * (1.12 + 0.13 * np.sin(0.62 * x + 1.1 * np.sin(0.4 * root[:, 2])) * np.cos(0.55 * root[:, 2] + 0.7 * np.sin(0.5 * x)))[:, None]
        tint = np.repeat(tint, 3 * sides, 0)
        shapes = {k: np.repeat((v[tris[pick]] * bary).sum(1), 3 * sides, 0) for k, v in morphs.items()}
        self.mesh('Stubble', tint, points, quads, 'skin' if self.lite else 'strand', shapes)

    def inner_mouth(self):
        t = self.trait
        w, m = t['width'], t['mouth']
        # Dark pocket, tongue and one clean band of upper teeth.
        def patch(name, tint, half, top, bottom, depth, follow, finish='skin', n=17, rows=5):
            verts = []
            for j in range(rows):
                v = j / (rows - 1)
                for i in range(n):
                    u = 2 * i / (n - 1) - 1
                    x = half * u
                    # The biting edge runs flatter than the lip above it.
                    arch = self.seam(np.array(x * 0.96)) * (1 - 0.5 * v) + self.seam(np.array(0.0)) * 0.5 * v
                    z = arch + (top + (bottom - top) * v) * (1 - (((0.35 if self.lite else 0.6) * u * u + 0.75 * abs(u) ** 6) * v if name == 'Teeth' else 0.5 * u**6))
                    if name == 'Teeth':
                        # Each tooth ends in its own shallow curve.
                        z += 0.11 * v**3 * abs(cos(pi * x / 2.5)) ** 7
                    verts.append((x, depth - (0.052 + (0.055 if name == 'Teeth' else 0.045) * u * u) * x * x - (0.6 * (2 * v - 1) ** 2 if name != 'Mouth' else 0), z))
            verts = np.array(verts, dtype=float)
            if name == 'Teeth' and not self.lite:
                line = np.linspace(-half, half, n)
                skin = self.front(line, self.seam(line))[:, 1]
                verts[:, 1] = np.tile(skin - 1.6 - 0.9 * np.linspace(-1, 1, n) ** 2, rows) - 0.5 * np.repeat(2 * np.linspace(0, 1, rows) - 1, n) ** 2
            faces = [(j * n + i, (j + 1) * n + i, (j + 1) * n + i + 1, j * n + i + 1)
                     for j in range(rows - 1) for i in range(n - 1)]
            probe = verts.copy()
            probe[:, 1] = 33
            shapes = {}
            for key in ('Smile', 'PartLips'):
                q = probe.copy()
                if follow == 'upper':
                    q[:, 2] = np.maximum(q[:, 2], self.seam(q[:, 0]) + 0.1)
                shapes[key] = self.expressions()[key](q)
            if follow == 'upper':
                shapes['PartLips'] *= 0.2
            if name == 'Teeth':
                k = np.abs(np.tile(np.linspace(-1, 1, n), rows))[:, None]
                tint = srgb('fbf1e2') + (srgb('a9654e') - srgb('fbf1e2')) * 0.95 * ramp((k - (0.44 if self.small else 0.62 if self.lite else 0.5)) / 0.42)
                gap = np.abs(np.cos(pi * verts[:, :1] / 2.5)) ** 24
                tint = tint * (1 - 0.2 * gap) * (1 - 0.3 * np.repeat(np.linspace(1, 0, rows), n)[:, None] ** 2)
            self.mesh(name, tint, verts, faces, finish, shapes)

        front = 33.4 if self.small else 33.4
        patch('Mouth', '8f3229', w * 0.98, 0.9, -1.3, front - 3.6, 'both')
        patch('Teeth', 'fffaf0', w * 0.9, 2.2, (-1.5 if self.small else -1.7) if self.lite else -2.2, front - 1.6, 'upper', 'gloss', 25 if self.lite else 97, 9)
        patch('Tongue', 'd8695f', w * 0.55, -1.0, -2.0, front - 3.1, 'both')

    def ear(self, s):
        m = self.small
        rx, rz = (6.0, 8.8) if m else (7.4, 9.9)
        pos = np.array([s * (30.4 if m else 31.0), 1.5 if not m else 5.0, -8.4])
        yaw = radians(38)
        out = np.array([s * cos(yaw), sin(yaw), 0])
        back = np.array([s * sin(yaw), -cos(yaw), 0.0])
        up = np.array([0, 0.12, 1.0])
        verts, tint = [], []
        rings, n = (9, 28) if self.lite else (24, 88)
        skin, flush = srgb('f0987a' if m else 'e88f6d'), srgb('d8674e' if m else 'cf4f38')
        for side in (1, -1):
            for j in range(rings):
                r = j / (rings - 1)
                for i in range(n):
                    a = tau * i / n
                    # a = 0 points to the back of the head, pi/2 is the top.
                    lobe = 1 - 0.07 * ramp((-sin(a) - 0.25) / 0.75)
                    point = 1 + 0.05 * max(0, sin(a)) ** 2
                    x, z = rx * r * cos(a) * lobe, rz * r * sin(a) * point
                    rim = bump(np.array(r - 0.84), 0.13) * ramp((sin(a) + 0.85) / 0.8) * ramp((cos(a) + 0.8) / 0.55)
                    bowl = bump(np.array(np.hypot(x + rx * 0.2, z * 0.72 + rz * 0.1) / rx), 0.42)
                    fold = bump(np.array(r - 0.5), 0.13) * ramp((cos(a) + 0.15) / 0.5) * ramp((sin(a) + 0.6) / 0.6)
                    if side > 0:
                        h = 1.25 * (1 - r**6) + (3.1 if self.lite else 4.1) * rim + (1.5 if self.lite else 2.5) * fold - (3.8 if self.lite else 4.4) * bowl
                        t = np.clip(0.75 * bowl + 0.42 * bump(np.array(r - 0.68), 0.1) * (rim > 0.05), 0, 1)
                    else:
                        h = (-2.3 if self.lite else -4.6) * (1 - r**4) ** 0.5
                        if not self.lite:
                            # Both sheets meet on the rim.
                            h += r**6 * (4.1 * bump(np.array(0.16), 0.13) * ramp((sin(a) + 0.85) / 0.8) * ramp((cos(a) + 0.8) / 0.55) - 4.4 * bowl)
                        t = 0.1
                    verts.append(pos + back * x + up * z + out * h)
                    tint.append(skin + (flush - skin) * min(1, t * (1.2 if self.lite else 2.0) + 0.18))
        faces = []
        for k in range(2):
            o = k * rings * n
            for j in range(rings - 1):
                for i in range(n):
                    q = (o + j * n + i, o + j * n + (i + 1) % n, o + (j + 1) * n + (i + 1) % n, o + (j + 1) * n + i)
                    faces.append(q if (k == 0) != (s > 0) else q[::-1])
        self.mesh('Ear', np.array(tint), np.array(verts), faces)

    def earring(self, s):
        rx = 5.9
        # Hers hangs from the bare ear on one side and shows through the hair on the other.
        c = np.array([32.6, 6.6, -23.5]) if s > 0 else np.array([-32.6, 6.6, -23.5])
        c = c + np.array([0, 0, 0.9])
        path = np.array([c + [rx * sin(tau * i / 36) * s * 0.55, rx * sin(tau * i / 36) * 0.83, 6.1 * cos(tau * i / 36)]
                         for i in range(37)])
        self.tube('Gold hoop', 'd9a860', path, 0.46 if self.lite else 0.5 - 0.2 * np.cos(tau * np.arange(37) / 36), 'metal')

    def tube(self, name, tint, path, radius, finish, n=8, shapes=None):
        path = np.asarray(path, dtype=float)
        radius = np.broadcast_to(radius, len(path))
        t = np.gradient(path, axis=0)
        t /= np.linalg.norm(t, axis=1, keepdims=True)
        ref = np.array([0.31, 0.17, 0.93])
        a = np.cross(t, ref)
        a /= np.linalg.norm(a, axis=1, keepdims=True)
        b = np.cross(t, a)
        verts, faces, _ = self.sweep(path, a, b, radius, radius, n)
        return self.mesh(name, tint, verts, faces, finish, shapes(verts) if shapes else None, n)

    def brow(self, s):
        m = self.small
        keys = (
            [(5.0, 11.2), (9.2, 12.2), (14.4, 12.5), (19.8, 11.0), (23.4, 8.6)]
            if m
            else [(5.2, 14.0), (9, 15.0), (14.4, 14.9), (19.8, 12.6), (23.6, 9.6)]
        )
        heights = [0.68, 1.0, 0.92, 0.57, 0.12] if m else [1.18, 1.7, 1.58, 1.02, 0.2]
        c = self.curve([(x, z, h) for (x, z), h in zip(keys, heights)], 26)
        p = self.front(c[:, 0], c[:, 1])
        normal = self.normal(p)
        t = np.gradient(p, axis=0)
        t /= np.linalg.norm(t, axis=1, keepdims=True)
        side = np.cross(t, normal)
        side /= np.linalg.norm(side, axis=1, keepdims=True)
        h = np.maximum(c[:, 2], 0.05)
        end = np.sqrt(1 - (1 - np.clip(np.arange(26) / 2.4 + 0.12, 0, 1)) ** 2)
        verts, faces, shade = self.sweep(p + normal * 0.1, side, normal, h * end * (1 if self.lite else ramp((np.arange(26) - 1.2) / 9)) * (1.1 if self.lite else 0.12), (0.42 if self.lite else 0.26) * end * ramp(h / 1.2) + 0.08, 18, 9, 0.05)
        dark, light = srgb('4c3024' if m else '3d271e'), srgb('86593f' if m else '755040')
        tint = blend(np.tile(light, (len(verts), 1)), dark, 0.25 + 0.75 * shade)
        delta = self.expressions()
        shapes = {k: delta[k](verts) for k in ('Smile', 'CheekLift', 'BrowLift')}
        shapes['CheekLift'] *= 0.4
        # A smile lifts one brow more than the other.
        shapes['Smile'] = shapes['Smile'] + np.array([0, 0, 1.0 if s > 0 else 0.35]) + ramp((13 - np.abs(verts[:, :1])) / 9) * np.array([0, 0, 0.6 if s > 0 else 0])
        # One brow sits a little higher, faces are never perfectly even.
        verts = verts + np.array([0, 0, (1.0 if m else 0.55) if s > 0 else 0])
        flip = np.array([s, 1, 1])
        self.brow_hairs(s, p, side, normal, h * end, (dark, light), flip)
        faces = faces if s > 0 else [f[::-1] for f in faces]
        self.mesh('Arch', tint, verts * flip, faces, 'hair', {k: v * flip for k, v in shapes.items()}, 18)

    def brow_hairs(self, s, p, side, normal, h, colours, flip):
        """Fine hairs that follow the arch and soften its ends."""
        rng = np.random.default_rng(5)
        n, count = (3, 4) if self.lite else (3, 6)
        many = 18 if self.lite else 2300
        at = np.arange(len(p))
        begin = rng.uniform(0.2, 21.5, many) if self.lite else 21.5 * rng.random(many) ** 0.7
        k = np.linspace(0, 1, count)
        spray = 1.55 * np.tanh(0.85 * rng.normal(0, 1, many))
        if not self.lite:
            # The inner end is rounded: its upper and lower hairs start later.
            begin = begin + 0.9 * spray**2 * ramp((4 - begin) / 4)
        v = begin[:, None] + rng.uniform(3.2, 5.2, many)[:, None] * k
        read = lambda x: np.stack([np.interp(v, at, x[:, c]) for c in range(3)], -1)
        tall = np.interp(v, at, np.maximum(h, (0.62 if self.lite else 0.42) * h.max() * (at < 2)))
        up = 1 if side[:, 2].mean() > 0 else -1
        # Hairs stand up near the nose and lie down along the arch.
        climb = rng.uniform(0, 0.35, many) + (0.25 if self.lite else 0.7) * ramp((5 - begin) / 5)
        if not self.lite:
            climb = np.where(rng.random(many) < 0.22, rng.uniform(-0.6, 1.2, many), climb)
        level = np.clip((rng.uniform(-1.12, 1.0, many) if self.lite else spray)[:, None] + climb[:, None] * k, -1.2 if self.lite else -2.0, 1.4 if self.lite else 2.2)
        a, b = read(side), read(normal)
        dome = 0.62 * (1 if self.lite else 0.7) * np.sqrt(np.clip(1.08 - level**2, 0.02, 1)) + rng.uniform(0, 0.16, many)[:, None]
        q = read(p) + a * (level * tall * up)[..., None] + b * dome[..., None]
        size = rng.uniform(0.06, 0.1, many)[:, None] * np.sin(pi * np.linspace(0.14, 0.97, count)) ** 0.6 * (3 if self.lite else 1)
        verts, faces = self.tubes(q, a, b, size, n)
        mix = rng.random(many) ** 1.3
        tint = np.repeat(colours[0] + (colours[1] - colours[0]) * (0.8 * mix)[:, None], n * count, 0)
        delta = self.expressions()
        shapes = {k: delta[k](verts) for k in ('Smile', 'CheekLift', 'BrowLift')}
        shapes['CheekLift'] *= 0.4
        # A smile lifts one brow more than the other.
        shapes['Smile'] = shapes['Smile'] + np.array([0, 0, 1.0 if s > 0 else 0.35]) + ramp((13 - np.abs(verts[:, :1])) / 9) * np.array([0, 0, 0.6 if s > 0 else 0])
        verts = verts + np.array([0, 0, (1.0 if self.small else 0.55) if s > 0 else 0])
        faces = faces if s > 0 else [f[::-1] for f in faces]
        self.mesh('Arch', tint, verts * flip, faces, 'hair' if self.lite else 'strand', {k: v * flip for k, v in shapes.items()}, n)

    def eyes(self):
        self.trait = self.traits()
        self.at('Night Eyes', (0, 0, self.eye))
        m = self.small
        iris_r = radians(29.5 if m else 27)
        pupil_r = radians(15.8 if m else 14.4)
        rings = [0, 0.5, 1, 1.0001, 1.3, 1.7, 2.05, 2.05001]
        polar = [0, pupil_r * 0.6, pupil_r * 0.94, pupil_r * 1.06]
        polar += list(np.linspace(pupil_r * 1.3, iris_r * 0.84, 4)) + [iris_r * 0.93, iris_r * 0.99, iris_r * 1.04]
        polar += list(np.linspace(iris_r * 1.2, radians(100), 9))
        del rings
        n = 36 if self.lite else 160
        warm, amber, rimmed = (srgb('4f2a17' if self.lite else '3d1f11'), srgb('b8692b' if self.lite else 'a35c27'), srgb('190b08')) if m else (
            srgb('522d15' if self.lite else '40220f'), srgb('b26a2c' if self.lite else 'a05c26'), srgb('1c0d09'))
        white, shadow = srgb('fffdf9'), srgb('d8c8c2' if self.lite else 'e6d9d3')
        for s in (-1, 1):
            c = self.socket(s)
            verts, tint = [], []
            # A small convergence keeps the pair focused on the viewer.
            toe = s * radians(5.5)
            for a in polar:
                for i in range(n):
                    b = tau * i / n
                    v = np.array([sin(a) * cos(b), cos(a), sin(a) * sin(b)])
                    v = np.array([v[0] * cos(toe) + v[1] * sin(toe), v[1] * cos(toe) - v[0] * sin(toe), v[2]])
                    radius = BALL + 0.24 * max(0, 1 - (a / (iris_r * 1.15)) ** 2)
                    verts.append(c + v * radius)
                    if a < pupil_r:
                        col = srgb('120c0b')
                    elif a <= iris_r:
                        f = (a - pupil_r) / (iris_r - pupil_r)
                        fibre = 0.5 + 0.28 * sin(b * 23 + 1.7 * sin(b * 5)) + 0.22 * sin(b * 41 + 2 * sin(b * 7))
                        glow = ramp(0.5 - 0.75 * sin(b)) * (1 - 0.35 * f)
                        col = warm + (amber - warm) * np.clip(glow * 0.95 + (0.16 if self.lite else 0.26) * (fibre - 0.5), 0, 1)
                        col = col + (rimmed - col) * (ramp((f - (0.72 if self.lite else 0.66)) / 0.26) * 0.95 + 0.35 * bump(np.array(f), 0.14))
                        # The upper lid shades the iris.
                        col = col * (1 - (0.5 if self.lite else 0.72) * ramp((sin(a) * sin(b) + 0.06) / 0.36))
                    else:
                        col = white + (shadow - white) * np.clip(
                            ramp((v[2] - 0.2) / 0.34) + 0.2 * ramp((abs(v[0]) - 0.55) / 0.4), 0, 1)
                    tint.append(col)
            faces = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i)
                     for j in range(len(polar) - 1) for i in range(n)]
            verts = np.array(verts)
            back = np.zeros_like(verts)
            back[:, 1] = -3.4
            self.mesh('Eye', np.array(tint), verts, faces, 'eye', {'Blink': back, 'CheekLift': verts * 0})
            for (dx, dz), r in (((-0.13, 0.19), 0.72), ((0.2, -0.15), 0.2 if self.lite else 0.16)):
                v = np.array([dx, 0, dz])
                v[1] = (1 - dx * dx - dz * dz) ** 0.5
                a = np.cross(v, [0, 0, 1.0])
                a /= np.linalg.norm(a)
                b = np.cross(a, v)
                disc = [c + v * (BALL + 0.46)]
                soft = 1 if self.lite else 0.62
                box = lambda t: np.sign(t) * abs(t) ** soft
                disc += [c + v * (BALL + 0.3) + a * r * 0.94 * box(cos(tau * i / 16)) + b * r * box(sin(tau * i / 16)) for i in range(16)]
                disc = np.array(disc)
                back = np.zeros_like(disc)
                back[:, 1] = -4.4
                self.mesh('Glimmer', 'ffffff', disc, [(0, 1 + (i + 1) % 16, 1 + i) for i in range(16)], 'glint',
                          {'Blink': back, 'CheekLift': disc * 0})
            self.lashes(s)

    def lashes(self, s):
        m = self.small
        u = np.linspace(-0.97, 1.0 if m else 0.93, 30)
        up, _ = self.lid_edge(u)
        p = self.lid_point(s, u, up + radians(0.5), LID - 0.1 + (0 if self.lite or not m else 0.5) * ramp((u - 0.1) / 0.6))
        size = ((0.42 + 0.42 * ramp((u + 0.7) / 1.5)) if self.lite else (0.24 + 0.62 * ramp((u + 0.7) / 1.6))) if m else (0.42 + 0.26 * ramp((u + 0.8) / 1.3))
        size = size * ramp((1.03 - u) / 0.22 + 0.12) * ramp((u + 1.02) / 0.5)
        colour = ('241615' if self.lite else '2e1a15') if m else '4a2f26'

        def shapes(verts):
            closed = self.move_lids(verts, 1.0, flat=False)
            return {'Blink': closed, 'CheekLift': verts * 0}

        self.tube('Lash', colour, p, size, 'hair', 8, shapes)
        if not self.lite:
            v = np.linspace(-0.96, 0.96, 40)
            _, down = self.lid_edge(v)
            margin = self.lid_point(s, v, down + radians(0.6), np.full(40, LID - 0.05))
            low = lambda verts: {'Blink': verts * 0, 'CheekLift': self.cheek_lift(verts)}
            self.tube('Lid margin', 'eba68c' if m else 'd98f70', margin, 0.2 * ramp((1 - np.abs(v)) / 0.3) ** 0.7 + 0.03, 'skin', 10, low)
        if not m:
            return
        f, r, z = self.lid_axes(s)
        for at, long in [(0.3 + 0.67 * k, 0.45 + 1.5 * k**1.3) for k in np.linspace(0, 1, 7)] if self.lite else [(0.2 + 0.76 * k, 0.4 + 1.3 * k**1.1) for k in np.linspace(0, 1, 10)]:
            root = self.lid_point(s, np.array([at]), self.lid_edge(np.array([at]))[0] + radians(1 if self.lite else 0.2), np.array([LID + (0.2 if self.lite else 0.1 + 0.45 * at)]))[0]
            out = r * (0.45 + 0.75 * at) + z * (0.8 - 0.5 * at) + f * 1.6 if self.lite else r * (0.55 + 0.8 * at) + z * (0.62 - 0.36 * at) + f * 1.7
            path = np.array([root + out * long * k + z * 0.42 * long * k * k for k in (0, 0.35, 0.7, 1)])
            fall = self.move_lids(root[None], 1.0, flat=False)[0]

            def droop(verts, root=root, fall=fall):
                # The clump follows its root and turns down with the lid.
                q = verts - root
                return {'Blink': np.tile(fall, (len(verts), 1)) - z * (2 * (q @ z))[:, None] * 0.85, 'CheekLift': verts * 0}

            self.tube('Lash', colour, path, np.array([0.2, 0.18, 0.12, 0.03]) * 1.5 if self.lite else np.array([0.3, 0.22, 0.12, 0.02]), 'hair', 5, droop)

    # ----------------------------------------------------------------- hair

    def scalp(self, a, z):
        """Point of the skull at heading a (0 ahead, positive right) and height z."""
        a, z = np.asarray(a, float), np.asarray(z, float)
        axis = np.stack([np.sin(a), np.cos(a), 0 * a], -1)
        origin = np.stack([0 * a, 0 * a - 2, z], -1)
        return self.march(origin, axis)

    def hair(self, night):
        (self.bob if self.small else self.crop)(night)

    def bob(self, night):
        self.drape(night, ('2c160d', '51301f', 'ab6c47'))
        if not night:
            self.beret()

    def drape(self, night, colours):
        """Short layered cut for the studio, combed hair by hair from a side
        parting between guide lines: a deep sweep on one side, the other side
        tucked behind the ear, tips that flick out."""
        rng = np.random.default_rng(8)
        guides = np.array([
            # The temple under the sweep, combed back over the ear.
            [(-17, 31, 29), (-23.5, 27, 20), (-28.8, 21, 11), (-32, 15, 5), (-34.3, 7.5, 1.8), (-36.4, -1, -4), (-39, -7, -14), (-35.5, -7, -29)],
            # Front edge of the sweep, over the outer brow and the top of the ear.
            [(8, 28, 37), (5.2, 37, 45), (-0.8, 43.2, 40.5), (-6.5, 44.6, 29.5), (-14.5, 42.8, 19), (-26.5, 35.8, 12), (-38.5, 20.5, 8.5), (-49, 5, 11.5)],
            [(8, 23, 42), (-0.5, 31, 52.5), (-12, 33.6, 48.5), (-25, 29, 36.5), (-37, 16, 19.5), (-43.8, 0.5, 3), (-47, -7.5, -12), (-41, -10, -31)],
            [(7.5, 15, 44.5), (-4, 18.5, 53), (-19.5, 14.8, 49), (-34, 5.8, 32), (-38.5, -5, 11), (-43.5, -13, -6), (-44, -15, -21), (-32, -12, -37)],
            [(6.5, 4, 47), (-5, 3.5, 53), (-20, -3, 47.5), (-31.5, -11, 30), (-38, -18, 10), (-39, -23, -8), (-35.5, -25, -23), (-26, -21, -37)],
            [(5, -8, 47), (-3, -11, 50), (-12, -21, 44), (-19.5, -32, 27), (-23, -38, 7), (-23, -38, -10), (-20, -32.5, -25), (-14, -24, -37)],
            [(4, -14, 45), (2, -20, 46), (1, -31, 37.5), (0, -40, 20), (0, -42.5, 2), (0, -41, -12), (0, -34.5, -26), (0, -25, -37)],
            [(6, -8, 47), (11, -12, 48.5), (17.5, -22, 42.5), (22, -32, 26), (23.5, -37.5, 6), (23, -37, -10), (20, -32, -25), (14, -23.5, -37)],
            [(8, 4, 47), (15.5, 3, 50), (26.5, -3, 44.5), (34.5, -10, 29), (38, -17, 9), (41.5, -21, -8), (40, -23, -23), (29.5, -19, -38)],
            [(9, 15, 44.5), (15.5, 17.5, 48), (28, 12, 42.2), (37, 5, 29), (42.3, -5, 12.5), (45.5, -11, -4), (45, -12, -20), (33, -10, -37)],
            [(9.5, 26.5, 37), (13.5, 30.4, 39), (21, 30.5, 32.5), (28.6, 25, 23), (34.8, 15.5, 14), (39, 4.5, 6), (44, -4.5, -7), (37.5, -6, -30)],
            [(20, 29.3, 28), (25, 26.3, 19.5), (29.2, 21, 10.5), (31.8, 16, 4), (34.4, 8.5, 1.4), (38.4, 0, -5), (41, -5, -17), (34.5, -4, -31)],
        ], dtype=float)
        # The crown stays low and rounded over the parting.
        guides[..., 2] -= 0.35 * np.maximum(guides[..., 2] - 43.5, 0)
        guides[4:9, 0, 2] -= 1.8
        guides[4:9, 1, 2] -= 1.0
        guides[[1, 2, 3, 9, 10], 0, 2] += 2.4
        guides[[1, 2, 3], 1, 2] -= 0.8
        guides[2:10, -1, 2] -= 6.5
        # Below the ears the outline draws in towards the neck.
        guides[1:-1, 5:, 0] *= 1 - 0.1 * ramp((-guides[1:-1, 5:, 2] - 2) / 12)
        fine = np.stack([self.curve(g, 90) for g in guides])
        table = np.stack([self.curve(fine[:, j], 181) for j in range(90)], 1)
        heart = np.array([0, -4.0, 7.0])

        def at(u, t):
            i, j = np.clip(u, 0, 1) * 179.999, np.clip(t, 0, 1) * 88.999
            i0, j0 = i.astype(int), j.astype(int)
            a, b = (i - i0)[..., None], (j - j0)[..., None]
            return (table[i0, j0] * (1 - a) + table[i0 + 1, j0] * a) * (1 - b) + (table[i0, j0 + 1] * (1 - a) + table[i0 + 1, j0 + 1] * a) * b

        def under(p):
            """By day the crown is pressed inside the hat."""
            if night:
                return p
            a = np.arctan2(p[..., 0], p[..., 1] + 1.45)
            c = np.cos(a)
            edge = 2 + 22 * c + 4 * c**2
            z = np.maximum(p[..., 2], edge - 7) if self.lite else p[..., 2]
            r = 40 * np.sqrt(np.maximum(0.05, 1 - ((z - 11) / 41) ** 2)) - 7.6
            hat = np.stack([r * np.sin(a), r * c * 1.103 - 1.45, np.minimum(p[..., 2], 40)], -1)
            tight = ramp((p[..., 2] - edge + 7.5) / 8)
            if self.lite:
                # The broad phone locks leave the band in one long curve, without a kink.
                tight = ramp((p[..., 2] - edge + 14) / 15)
            return p + (hat - p) * tight[..., None]

        def hem(t, u, out, much):
            """The last fifth of every hair turns in under the jaw."""
            x = np.maximum((t - 0.76) / 0.24, 0) ** 2 * ramp((u - 0.1) / 0.12) * much * (0.25 if self.lite and not night else 1)
            return -out * (9.5 * x)[..., None] + np.array([0, 0, 6.4]) * x[..., None]

        # As many hairs per width everywhere.
        width = np.linalg.norm(np.diff(table[:, 45], axis=0), axis=1)
        total = np.concatenate([[0], np.cumsum(width)]) / width.sum()
        even = lambda x: np.interp(x, total, np.linspace(0, 1, 181))
        many, count, locks, tufts = (64, 11 if night else 14, 38, 520) if self.lite else (54000, 32, 38, 520)
        u = even(rng.random(many))
        lock_u = even((np.arange(locks) + rng.uniform(0.15, 0.85, locks)) / locks)
        tuft_u = even(rng.random(tufts))
        depth = rng.random(many) ** 1.2
        # Hairs in the middle of a lock are the longest, so it ends in a point.
        # Every lock has its own length, wave and turn of the tip.
        level = rng.integers(0, 3, many)
        own = np.array([np.argmin(np.abs(lock_u - v)) for v in tuft_u])
        big = np.argmin(np.abs(u[:, None] - lock_u[None]), 1)
        small = np.concatenate([np.argmin(np.abs(part[:, None] - tuft_u[None]), 1) for part in np.array_split(u, 16)])
        del own
        span = rng.uniform(-1, 1, (3, locks))[level, big]
        end = np.array([0.91, 0.83, 0.73])[level] + np.array([0, 0.06, 0.12])[level] * bump(u - 0.5, 0.26) + 0.05 * span - 0.07 * rng.random(many) ** 1.5 + 0.015 * rng.normal(0, 1, tufts)[small]
        end = end - 0.1 * (1 - 0.7 * bump(u - 0.5, 0.3)) * np.clip(np.abs(u - lock_u[big]) * locks * 1.6, 0, 1) ** 1.3
        # The sweep ends in clean tips, not in a frayed edge.
        end = end + (0.9 + 0.012 * rng.normal(0, 1, many) - end) * ramp((0.27 - u) / 0.09)
        begin = rng.random(many) ** 1.6 * 0.3
        end = np.where((rng.random(many) < 0.24) & (u > 0.17), np.maximum(end, 0.83 + 0.06 * rng.random(many)), end)
        t = begin[:, None] + (end - begin)[:, None] * np.linspace(0, 1, count) ** 0.95
        rel = np.linspace(0, 1, count)[None]
        phase = rng.uniform(0, tau, (3, locks))[level, big]
        # Beside the face the combed locks end, not the filler hairs.
        end = end - 0.02 * ramp((0.24 - u) / 0.1)
        t = begin[:, None] + (end - begin)[:, None] * np.linspace(0, 1, count) ** 0.95
        nape = bump(u - 0.5, 0.26)
        pull = 0.3 * (1 - 0.4 * nape)[:, None] * ramp((t - 0.5) / 0.5) ** 1.4
        pull = pull * (1 - 0.15 * bump(u - 0.16, 0.2))[:, None]
        loose = rng.random(many) < 0.2
        pull = pull * np.where(loose, 0.15, 1.0)[:, None]
        # The tips of the sweep gather into clean points over the ear.
        sweep_ = ramp((0.2 - u) / 0.08)[:, None]
        pull = pull + (0.8 * ramp((t - 0.35) / 0.4) - pull) * sweep_
        v = u[:, None] + (lock_u[big] - u)[:, None] * pull
        v = v + (tuft_u[small] - u)[:, None] * 0.34 * ramp((t - 0.1) / 0.6) * (1 - pull)
        v = v + 0.016 * ramp((t - 0.3) / 0.5) * np.sin(7.5 * t + 0.3 * phase[:, None] + 9 * u[:, None])
        v = v + (0.006 * rng.normal(0, 1, tufts)[small] + 0.0025 * rng.normal(0, 1, many))[:, None] * np.maximum(rel - 0.45, 0) ** 1.6
        p = at(v, t)
        out = p - heart
        out[..., 2] *= ramp((p[..., 2] + 6) / 20)
        out /= np.linalg.norm(out, axis=-1, keepdims=True)
        # Shorter layers lie on top of the longer ones, locks rise and fall.
        lift = (np.array([-0.9, 0.0, 1.1])[level] * (1 - 0.6 * bump(u - 0.16, 0.2)))[:, None] * ramp((t - 0.12) / 0.3) - 2.6 * depth[:, None] * (1 - 0.6 * pull) * np.sin(pi * np.clip(t * 0.9 + 0.1, 0, 1)) ** 0.6
        lift = lift + (0.35 * np.sin(phase)[:, None] + 1.2 * np.sin(tau * 6 * u[:, None] + 2.5 * t)) * ramp((t - 0.25) / 0.4)
        turn = np.where(rng.random((3, locks))[level, big] < np.array([0.12, 0.3, 0.75])[level], 1.0, -1.0)
        lift = lift + 1.5 * np.sin(8.5 * t + 5 * u[:, None] - 1.2) * ramp((t - 0.2) / 0.2) * ramp((1 - t) / 0.2)
        curl = (np.where(turn > 0, 5.0, 8.0) * turn + 1.4 * span) * (1 - 0.4 * depth)
        # The nape hugs the neck, the sides flick out.
        curl = curl * (1 - 0.9 * ramp((u - 0.12) / 0.1))
        # All tips of the sweep lift the same way, so they never fray.
        sweep_tip = ramp((0.24 - u) / 0.07)
        curl = curl + 0.45 * rng.normal(0, 1, tufts)[small]
        curl = curl + (2.4 - curl) * sweep_tip
        lift = lift + curl[:, None] * np.maximum((rel - 0.55) / 0.45, 0) ** 1.9 * ramp((-p[..., 2] + 14) / 16)
        p = p + out * lift[..., None]
        p = p + hem(t, u[:, None], out, (0.85 + 0.3 * rng.random((3, locks)))[level, big][:, None])
        # Nothing dips under the skin.
        centre, skull = self.skull()

        def settle(p, depth):
            d = p - centre
            reach = np.linalg.norm(d, axis=-1)
            short = np.maximum(skull(d / reach[..., None]) + 0.3 + 1.1 * (1 - depth) - reach, 0) * ramp((p[..., 2] + 24) / 8)
            return p + d / reach[..., None] * short[..., None]

        p = settle(p, depth[:, None])
        # Hair leaves the scalp under the sheet and rises into it.
        sink = (1.5 + 5.0 * begin / 0.3)[:, None] * (1 - ramp(rel / 0.2))
        p = p - out * sink[..., None]
        stray = rng.uniform(0.4, 1.6, many) * (rng.random(many) < 0.03)
        p = p + out * (stray[:, None] * rel)[..., None]
        p = p + rng.normal(0, 0.1, (many, 1, 3)) * rel[..., None] ** 3
        dark, body, shine = (srgb(c) for c in colours)

        def paint(tone):
            tone = np.clip(tone, 0, 1)[..., None]
            return dark + (body - dark) * np.clip(tone * 2, 0, 1) + (shine - body) * 0.8 * np.clip(tone * 2 - 1, 0, 1)

        tone = 0.47 + 0.07 * rng.normal(0, 1, (3, locks))[level, big] + 0.06 * rng.normal(0, 1, tufts)[small] + rng.normal(0, 0.12, many)
        tone = tone[:, None] - 0.22 * depth[:, None] + 0.3 * (t - 0.45) * (1 - 1.2 * ramp((0.32 - u) / 0.1)[:, None])
        size = rng.uniform(0.055, 0.085, many)[:, None] * np.sin(pi * np.linspace(0.16, 0.97, count)) ** 0.5
        if not self.lite:
            self.fibres('Bob', under(p), size, paint(tone))
        # Broad locks in three layers give the cut its shape. Each is a rounded
        # ribbon with an S-bend that narrows to a soft point.
        span_ = width.sum()
        rows, shades = [], []
        grain = 0 if self.lite else 1
        close = 1 - 0.72 * tip_of_lock(count) if self.lite else 1
        for layer, amount in enumerate((21, 29, 29)):
            for i in range(amount):
                e0 = (i + 0.5 + rng.uniform(-0.22, 0.22)) / amount
                if self.lite and not night and e0 > 0.27:
                    # Below her hat the phone shows one smooth, grooved shell instead.
                    continue
                back = float(bump(np.array(e0 - 0.5), 0.2))
                sweep = float(ramp((0.3 - e0) / 0.12))
                start = (0.2, 0.08, 0.0)[layer] * rng.uniform(0.6, 1.4)
                stop = (rng.uniform(0.9, 0.95), rng.uniform(0.8, 0.9), rng.uniform(0.62, 0.77))[layer] + 0.1 * sweep * (layer == 2) + (0, 0.05, 0.13)[layer] * float(ramp((e0 - 0.72) / 0.1))
                half = rng.uniform(4.8, 6.6) * 1.2 if layer == 0 else rng.uniform(1.7, 4.8) + (2.9 if layer == 2 else 1.9) * sweep
                raised = (-0.5, 0.9, 1.8)[layer] * (1 - 0.65 * sweep)
                curl = (0.0, rng.choice((-3.5, -1.0)), rng.uniform(1.0, 2.6) * (sweep > 0) - 2.5 * (sweep == 0))[layer]
                if layer and back > 0.5:
                    curl = -1.0
                flick = layer == 1 and rng.random() < 0.07 and back < 0.6
                if flick:
                    curl = rng.uniform(3.0, 5.0)
                n = int((1300, 170 * half, 180 * half)[layer] + 150)
                s, r = rim_of_lock() if self.lite else (rng.uniform(-1, 1, n)[:, None], rng.random(n)[:, None] ** 0.6)
                n = len(s)
                k = np.linspace(0, 1, count)[None] ** (1 + grain * rng.uniform(-0.14, 0.16, (n, 1))) * (1 - 0.15 * np.abs(s) ** 2 - 0.07 * grain * rng.random((n, 1)) ** 1.6)
                k = k + (1 - np.linspace(0, 1, count)[None]) * 0.1 * grain * rng.random((n, 1))
                turn_ = rng.uniform(0, tau)
                form = (0.5 + 0.5 * ramp(k / 0.3)) * (1 - (0.2, 0.3, 0.5)[layer] * ramp((k - 0.45) / 0.55)) * close
                bend = rng.uniform(2.0, 3.8) * np.sin(tau * 0.95 * k + turn_) * ramp(k / 0.35)
                drift = rng.uniform(-1.6, 1.6) * np.maximum(k - 0.5, 0) ** 1.5 * 2
                q = at(even(np.clip(e0 + (s * half * form + bend + drift) / span_, 0, 1)), start + (stop - start) * k)
                o = q - heart
                o[..., 2] *= ramp((q[..., 2] + 6) / 20)
                o /= np.linalg.norm(o, axis=-1, keepdims=True)
                up_ = raised * ramp((k - 0.05) / 0.4) + (0.5 + 1.0 * ramp(k / 0.4)) * np.sqrt(1 - s**2) * r * form + 0.7 * np.sin(tau * k + turn_) * ramp(k / 0.3)
                up_ = up_ - (1 - r) * max(raised, 0) * ramp((k - 0.05) / 0.4) * (1 - ramp((k - 0.6) / 0.3))
                if layer == 2 and e0 < 0.3:
                    up_ = up_ + (1.5 * r + 0.2) * bump(k - 0.22, 0.14)
                up_ = up_ + curl * np.maximum((k - 0.52) / 0.48, 0) ** 1.8 - (2.8 + 2.2 * float(bump(np.array(e0 - 0.5), 0.16))) * (1 - ramp(k / 0.14))
                q = q + o * up_[..., None] + hem(start + (stop - start) * k, e0, o, 0.0 if flick else rng.uniform(0.9, 1.3))
                if flick:
                    q[..., 2] += 4.0 * np.maximum((k - 0.6) / 0.4, 0) ** 2
                if layer == 2 and sweep > 0:
                    # The long front locks lift off the ear at their tips.
                    q[..., 2] += 1.6 * np.maximum((k - 0.6) / 0.4, 0) ** 2
                q = settle(q, 1 - r)
                q = q + grain * rng.normal(0, 0.1, (n, 1, 3)) * k[..., None] ** 2
                rows.append(q)
                shade = 0.46 + rng.normal(0, 0.045) + grain * rng.normal(0, 0.1, (n, 1)) - 0.2 * (1 - 0.5 * sweep) * np.abs(s) ** 3 - 0.2 * (1 - r) + 0.26 * (1 - 0.7 * sweep) * (k - 0.45)
                shades.append(shade)
        if self.lite:
            self.ribbons('Bob locks', [q if night else settle(under(q), 0.6) for q in rows], shades, colours)
        else:
            rows, shades = np.concatenate(rows), np.concatenate(shades)
            size = rng.uniform(0.055, 0.085, len(rows))[:, None] * np.sin(pi * np.linspace(0.16, 0.97, count)) ** 0.5
            self.fibres('Bob locks', under(rows), size, paint(shades))
        # Dark lining, so no light falls through.
        across, along = (46, 12) if self.lite else (90, 24)
        g, h = np.meshgrid(np.linspace(0.02, 0.985, across), np.linspace(0.03, 0.76 if self.lite and not night else 0.82, along), indexing='ij')
        q = at(g, h)
        out = q - heart
        out[..., 2] *= ramp((q[..., 2] + 6) / 20)
        out /= np.linalg.norm(out, axis=-1, keepdims=True)
        q = under(q - out * 3.3)
        faces = [(i * along + j, i * along + j + 1, (i + 1) * along + j + 1, (i + 1) * along + j) for i in range(across - 1) for j in range(along - 1)]
        self.mesh('Bob lining', '3a2118' if self.lite else '57382a', q.reshape(-1, 3), faces, 'hair', ring=along)
        if self.lite and not night:
            across, along, waves = 121, 16, 19
            g, h = np.meshgrid(np.linspace(0.16, 0.985, across), np.linspace(0.05, 1, along), indexing='ij')
            swell = np.abs(np.sin(pi * waves * g + 1.6 * h)) ** 0.7
            t = h * (0.92 - 0.075 * (1 - swell[:, -1:]) - 0.03 * np.sin(7 * g))
            q = at(g, t)
            out = q - heart
            out[..., 2] *= ramp((q[..., 2] + 6) / 20)
            out /= np.linalg.norm(out, axis=-1, keepdims=True)
            q = settle(under(q + out * (1.9 * swell - 0.7)[..., None] + hem(t, g, out, 0.7)), 0.4)
            faces = [(i * along + j, i * along + j + 1, (i + 1) * along + j + 1, (i + 1) * along + j) for i in range(across - 1) for j in range(along - 1)]
            self.mesh('Bob locks', paint(0.16 + 0.42 * swell + 0.12 * h).reshape(-1, 3), q.reshape(-1, 3), faces, 'hair', ring=along)
        if self.lite:
            return
        # A few loose wisps: over the forehead, at the temples and at the nape.
        wisps = [
            ([(-1, 37.5, 42.5), (0.6, 41, 37.5), (-0.6, 41.5, 31), (-6, 40.6, 22.4), (-16, 38.4, 15)], 46),
            ([(3, 29, 40), (-5, 34.5, 38), (-11.5, 35, 31), (-18, 32, 22), (-25, 26.5, 14.5)], 40),
            ([(-27, 21, 20), (-30, 18, 11), (-31, 16, 2), (-31, 15, -7), (-29.5, 16, -14)], 22),
            ([(27, 21, 21), (30, 17, 13), (30.8, 15.5, 5), (30.5, 15, -3), (29, 16, -9)], 22),
            ([(12, 32, 36), (18.5, 31.6, 31), (24.6, 28, 23), (29, 23.4, 14.5), (32, 18, 7)], 60),
        ]
        rows = []
        tones = []
        for keys, n in wisps[0 if night else 2:]:
            c = self.curve(keys, count)
            w = np.linspace(0, 1, count)[None, :, None]
            rows.append(c[None] + rng.normal(0, 0.55 if n < 100 else 1.5, (n, 1, 3)) * (1 - (0.75 if n < 100 else 0.9) * w) + rng.normal(0, 0.5 if n < 100 else 0.2, (n, 1, 3)) * w**2)
            tones.append(np.clip(rng.normal(0.4, 0.15, n), 0, 1))
        rows = np.concatenate(rows)
        size = rng.uniform(0.05, 0.075, len(rows))[:, None] * np.sin(pi * np.linspace(0.16, 0.97, count)) ** 0.5
        self.fibres('Wisps', under(rows), size, paint(np.repeat(np.concatenate(tones)[:, None], count, 1)))

    def stubble(self, colours, night):
        """Short hairs over the back and sides that feather the hairline."""
        rng = random.Random(21)
        n, count = (3, 4) if self.lite else (3, 6)
        many = 240 if self.lite else 16000
        dark, body, shine = (srgb(c) for c in colours)
        a0 = np.array([rng.uniform(-pi, pi) for _ in range(many)])
        edge = np.array([rng.random() < 0.4 for _ in range(many)])
        k0 = np.array([rng.uniform(0.1, 0.2) if e else rng.uniform(0.15, 0.85) for e in edge])
        reach = np.array([rng.uniform(0.09, 0.17) for _ in range(many)])
        # Over the forehead the hair grows up, elsewhere it falls back and down.
        t = np.linspace(0, 1, count)[None, :]
        a = a0[:, None] + (np.sign(a0) * 0.09 + 0.035 * np.sin(9 * a0) * np.sin(14 * k0 + 3 * a0))[:, None] * t * ramp((np.abs(a0) - 0.6) / 0.4)[:, None]
        k = np.maximum(k0[:, None] - reach[:, None] * t, -0.035)
        b = np.abs((a + pi) % tau - pi)
        line = np.interp(b, *HAIRLINE)
        z = line + (39 - line) * k
        keep = z.max(1) < (34 if night else 7)
        if self.lite:
            # The nape ends in an even edge.
            keep &= (np.abs(a0) < 2.1) | (k[:, -1] > 0.12)
        a, k, b, z = a[keep], k[keep], b[keep], z[keep]
        p = self.scalp(a.ravel(), z.ravel()).reshape(*a.shape, 3)
        grow = -0.35 + 2.45 * ramp(k / (0.34 + 0.2 * ramp((b - 1.7) / 0.4)))
        if not night:
            grow = grow * (1 - 0.6 * ramp((z - 6 - 9 * np.cos(a)) / 7))
        away = p - np.array([0, -2, 4])
        away /= np.linalg.norm(away, axis=-1, keepdims=True)
        lay = np.array([rng.uniform(0.04, 0.3) for _ in range(len(p))])[:, None]
        p = p + away * (np.maximum(grow, 0) + lay)[..., None]
        d = np.gradient(p, axis=1)
        side = np.cross(d, away)
        side /= np.maximum(np.linalg.norm(side, axis=-1, keepdims=True), 1e-9)
        size = np.array([rng.uniform(0.07, 0.12) for _ in range(len(p))])[:, None] * np.sin(pi * np.linspace(0.12, 0.97, count)) ** 0.6
        tone = np.array([rng.random() for _ in range(len(p))])[:, None]
        tint = np.where(tone > 0.45, body + (shine - body) * 0.6 * (tone - 0.45), body + (dark - body) * (0.45 - tone) * 1.3)
        if not self.lite:
            self.fibres('Crop', p, size * 0.8, tint[:, None])
            return
        verts, faces = self.tubes(p, side, away, size * 2.6, n)
        self.mesh('Crop', np.repeat(tint, n * count, 0), verts, faces, 'hair', ring=n)

    def skull(self):
        """Centre of the head and the distance to the skin along any direction."""
        centre = np.array([0, -3.0, 6.0])
        polar, around = np.linspace(0, 2.45, 50), np.linspace(-pi, pi, 121)
        g, h = np.meshgrid(polar, around, indexing='ij')
        rays = np.stack([np.sin(g) * np.sin(h), np.sin(g) * np.cos(h), np.cos(g)], -1).reshape(-1, 3)
        reach = np.linalg.norm(self.march(np.tile(centre, (len(rays), 1)), rays) - centre, axis=1).reshape(g.shape)

        def skull(d):
            """Distance to the skin along each direction."""
            i = np.clip(np.arccos(np.clip(d[..., 2], -1, 1)) / polar[-1] * 49, 0, 48.999)
            j = np.clip((np.arctan2(d[..., 0], d[..., 1]) + pi) / tau * 120, 0, 119.999)
            i0, j0 = i.astype(int), j.astype(int)
            u, v = i - i0, j - j0
            return ((reach[i0, j0] * (1 - v) + reach[i0, j0 + 1] * v) * (1 - u)
                    + (reach[i0 + 1, j0] * (1 - v) + reach[i0 + 1, j0 + 1] * v) * u)

        return centre, skull

    def groom(self, colours, night=True, short=False):
        """Hair grown one by one from the scalp for the studio: a raised quiff
        that rolls back over the crown, combed sides and a faded edge."""
        rng = np.random.default_rng(12)
        centre, skull = self.skull()

        def rooted(d):
            p = centre + d * skull(d)[..., None]
            turn = np.arctan2(p[..., 0], p[..., 1] + 2)
            line = np.interp(np.abs(turn), *HAIRLINE) + 0.8 * np.sin(11 * turn + 1) + 0.6 * np.sin(23 * turn) - 2.0 * bump(np.abs(turn) - 0.52, 0.22) - 0.5 * bump(turn + 0.1, 0.22) + 0.7 * np.sin(41 * turn + 2) * np.sin(7 * turn)
            return p, p[..., 2] - line, (p[..., 2] - line) / np.maximum(39 - line, 1)

        d = rng.normal(0, 1, (170000, 3))
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        d = d[d[:, 2] > -0.72]
        p, edge, k = rooted(d)
        d = d[rng.random(len(d)) < ramp((edge + 1.8) / np.interp(np.abs(np.arctan2(p[:, 0], p[:, 1] + 2)), [0.8, 1.1], [5.0, 3.0]))][:66000]
        p, edge, k = rooted(d)
        if night and short:
            # The wave covers the front, so no stubs show on the forehead.
            turn = np.abs(np.arctan2(p[:, 0], p[:, 1] + 2))
            seen = (turn > 0.75) | (edge > 3.5)
            d, p, edge, k = d[seen], p[seen], edge[seen], k[seen]
        if not night:
            # Under the cap only the sides and the nape are seen.
            turn = np.arctan2(p[:, 0], p[:, 1] + 2)
            seen = p[:, 2] < 13 + 9 * np.cos(turn)
            d, p, edge, k = d[seen], p[seen], edge[seen], k[seen]
        guides = 1000
        count = 18
        near = np.concatenate([np.argmax(part @ d[:guides].T, 1) for part in np.array_split(d, 20)])
        big = np.argmax(d[:guides] @ d[:42].T, 1)[near]
        bend = rng.normal(0, 0.05, 42)[big] + rng.normal(0, 0.06, guides)[near]
        tall = rng.normal(1, 0.05, 42)[big] + rng.normal(0, 0.035, guides)[near]
        far = rng.normal(1, 0.08, 42)[big] + rng.normal(0, 0.06, guides)[near]
        bend, tall, far = bend + rng.normal(0, 0.05, len(d)), tall * rng.normal(1, 0.05, len(d)), far * rng.uniform(0.82, 1.1, len(d))
        top = ramp((p[:, 2] - 13) / 16)
        if not night:
            top = top * 0
        elif short:
            # Combed back behind the wave, long enough to lie smoothly.
            top = 0.7 * ramp((p[:, 2] + 2) / 22) * ramp((6 - p[:, 1]) / 16)
        front = ramp((p[:, 1] - 4) / 18) * top
        fade = ramp(edge / 11)
        # The crest rises on one side and settles on the other.
        tall = tall * (1 + front * (0.16 * bump(p[:, 0] + 7, 9) - 0.14 * bump(p[:, 0] - 14, 8)))
        long = (3.9 + 7.4 * top + 21.5 * front) * far * (0.4 + 0.6 * np.maximum(fade, top))
        rise = (0.4 + (1.8 if short else 3.6) * top + 10.4 * front) * tall * (0.3 + 0.7 * np.maximum(fade, top))
        cover = np.maximum(-0.35 + 2.3 * ramp(k / 0.36), 0)
        t = np.linspace(0, 1, count)
        path, at = [], d.copy()
        travel = long[:, None] * t ** (1 + 0.8 * front[:, None]) - 4.3 * front[:, None] * np.sin(pi * np.minimum(1, 1.5 * t))
        for i in range(count):
            here = centre + at * (skull(at) + cover - 0.15 + rise * (1 - (1 - t[i]) ** 2.1 - 0.42 * front * t[i] ** 3))[:, None]
            path.append(here)
            if i == count - 1:
                break
            up = ramp((here[:, 2] - 13) / 14)[:, None]
            nape = ramp((-here[:, 1] - 14) / 10)[:, None] * (1 - up)
            flow = up * (np.array([0.24, -1, 0]) + np.array([0.3, 0, 0]) * front[:, None]) + (1 - up) * ((1 - nape) * np.array([0, -1, -0.62]) + nape * np.array([0, -0.2, -1]))
            flow = flow - at * (flow * at).sum(1, keepdims=True)
            flow /= np.maximum(np.linalg.norm(flow, axis=1, keepdims=True), 1e-6)
            across = np.cross(flow, at)
            swing = (bend + 0.34 * front * np.sin(5.2 * t[i] + 0.16 * p[:, 0]))[:, None]
            step = (travel[:, i + 1] - travel[:, i])[:, None]
            at = at + (flow * np.cos(swing) + across * np.sin(swing)) * step / 36
            at /= np.linalg.norm(at, axis=1, keepdims=True)
        path = np.stack(path, 1)
        # Hairs gather in small tufts towards their tips.
        path += (path[big] - path) * ((0.05 if short else 0.45) * top)[:, None, None] * t[None, :, None] ** 1.7
        path += (path[near] - path) * ((0.24 + (-0.16 if short else 0.38) * top)[:, None] * t[None, :] ** 1.5)[..., None]
        path += rng.normal(0, 0.22, (len(d), 1, 3)) * t[None, :, None] ** 3
        stray = rng.uniform(0.3, 1.2, len(d)) * (rng.random(len(d)) < 0.025)
        path += (d * stray[:, None])[:, None] * t[None, :, None]
        dark, body, shine = (srgb(c) for c in colours)
        tone = 0.42 + (0.08 if short else 0.17) * rng.normal(0, 1, guides)[near] + rng.normal(0, 0.16, len(d))
        tone = np.clip(tone[:, None] + 0.35 * (t - 0.4), 0, 1)[..., None]
        tint = dark + (body - dark) * np.clip(tone * 2, 0, 1) + (shine - body) * 0.8 * np.clip(tone * 2 - 1, 0, 1)
        size = rng.uniform(0.055, 0.085, len(d))[:, None] * np.sin(pi * np.linspace(0.16, 0.97, count)) ** 0.5
        self.fibres('Crop', path, size, tint)

    def wavy(self, colours):
        """His evening hair for the studio: a side parting, one big wave that rolls
        over the forehead and flicks up at its tip, and combed-back sides. Broad
        locks follow the guide lines, every lock is made of real hairs."""
        rng = np.random.default_rng(21)
        centre, skull = self.skull()
        heart = np.array([0, -4.0, 12.0])
        # Guide lines run from the parting to the tips, (x, y forward, z up).
        crest = [
            # The first guide lies on the scalp, so the wave closes at the hairline.
            [(17, 21, 29.5), (10, 25.5, 30.5), (1, 27.6, 31.5), (-8, 28.2, 30), (-17, 27.4, 25), (-26, 22.5, 19.5), (-33, 15, 19.5), (-38, 8, 25)],
            [(17.5, 22, 32.5), (11.5, 28.5, 42), (2, 32.8, 47), (-8, 35.6, 41.5), (-17.5, 35.4, 29.5), (-27.5, 30.5, 18.5), (-37.5, 20.5, 19.5), (-44.5, 9.5, 27)],
            [(17.5, 20, 34), (12, 27.5, 49), (1.5, 32.4, 57), (-10, 34, 51), (-21, 31, 39.5), (-31.5, 24, 30.5), (-41, 14, 28.5), (-49, 4, 35)],
            [(18, 16, 35), (13, 23.5, 53), (1, 28, 62), (-13, 28, 57.5), (-26, 21.5, 47), (-37, 12, 38), (-43.5, 3, 32), (-49, -6, 31)],
            [(18, 9, 39), (14, 14, 59), (1, 17, 68), (-15, 16, 64), (-29, 9.5, 52.5), (-39, 0.5, 40.5), (-44, -7.5, 32.5), (-47, -14, 31)],
            [(17, 1, 41), (13, 3, 55), (0, 4, 61), (-16, 3, 57.5), (-30, -2, 47.5), (-38, -9, 35), (-41, -15, 24), (-40.5, -20, 15)],
            [(15.5, -8, 41), (10, -11.5, 44.5), (0, -14, 45), (-13, -15.5, 41.5), (-24, -18, 33), (-31, -21, 22), (-34, -24, 12), (-32, -28, 4)],
            [(14, -18, 38), (8, -22.5, 39.5), (0, -26, 38.5), (-10, -28.5, 33.5), (-19, -30.5, 25), (-25, -32, 14.5), (-28, -32.5, 5), (-27, -33, -3)],
        ]
        near = [
            [(20, 20, 29.5), (24.5, 18, 30.5), (29, 12.5, 26.5), (31.5, 5, 18.5), (32.5, -3, 10), (33, -11, 3), (33, -18, -3)],
            [(20, 19, 31), (25, 18, 33), (30, 12.5, 30), (33.3, 4.5, 23.5), (34.8, -4, 15), (34.5, -11.5, 6.5), (33, -18, -1)],
            [(19, 13, 36), (24.5, 11.5, 38.8), (31, 5, 35), (35.6, -4, 27), (37, -13, 17.5), (35.2, -20.5, 8), (31, -26, -1)],
            [(18, 4, 40), (24, 1, 41.3), (30.5, -6, 36), (35.3, -15, 27.5), (35.6, -22.5, 15.5), (32, -28.5, 4.5), (27, -31.5, -5)],
            [(16, -7, 41), (21, -13, 42.5), (28, -20, 36), (31.5, -26, 25), (31, -31, 13), (28, -34, 3), (24, -35, -6)],
            [(14, -17, 38.5), (16.5, -23, 38), (20, -29.5, 31), (22, -34, 20.5), (21.5, -37, 9), (19, -38, 0), (16, -38, -7)],
        ]
        far = [
            [(-23, 21.5, 26), (-28, 17, 24), (-31, 11, 18), (-32.5, 4, 10.5), (-33, -4, 4), (-33.5, -11, -1)],
            [(-22, 22, 27), (-31, 18.5, 27), (-38, 11.5, 21), (-40, 4.5, 13), (-40, -4, 6.5), (-38, -11, 3)],
            [(-26, 12, 32), (-36.5, 6.5, 33), (-45, -1, 26), (-45.5, -8.5, 15), (-38.5, -16, 6.5), (-33.5, -22, -1)],
            [(-28, -6, 31), (-33, -12, 27.5), (-35.5, -19, 19), (-34, -25.5, 9), (-30, -30.5, 0), (-26, -32, -7)],
        ]
        dark, body, shine = (srgb(c) for c in colours)
        count, rows, shades = 11 if self.lite else 32, [], []
        grain = 0 if self.lite else 1
        close = 1 - 0.8 * tip_of_lock(count) if self.lite else 1
        w = np.linspace(0, 1, count)[None]

        def comb(guides, plan, high):
            guides = np.asarray(guides, float)
            # The wave stays full but close to the head.
            guides[..., 2] -= (0.52 + 0.24 * ramp((16 - guides[..., 1]) / 18)) * np.maximum(guides[..., 2] - 40.5, 0)
            guides[..., 0] -= 0.62 * np.sign(guides[..., 0]) * np.maximum(np.abs(guides[..., 0]) - 32.5, 0)
            fine = np.stack([self.curve(g, 60) for g in guides])
            table = np.stack([self.curve(fine[:, j], 121) for j in range(60)], 1)
            span = np.linalg.norm(np.diff(table[:, 26], axis=0), axis=1).sum()

            def at(u, t):
                i, j = np.clip(u, 0, 1) * 119.999, np.clip(t, 0, 1) * 58.999
                i0, j0 = i.astype(int), j.astype(int)
                a, b = (i - i0)[..., None], (j - j0)[..., None]
                return (table[i0, j0] * (1 - a) + table[i0 + 1, j0] * a) * (1 - b) + (table[i0, j0 + 1] * (1 - a) + table[i0 + 1, j0 + 1] * a) * b

            plan = [(layer, amount, range(amount)) for layer, amount in enumerate(plan)]
            if high > 2.5:
                # Slim locks run along the hairline and close the wave in front.
                plan += [(0, 30, (-0.2, 0.7, 1.6, 2.6)), (1, 38, (-0.3, 0.5, 1.3, 2.2, 3.1, 4.2, 5.3))]
            bold = 1.25 if high > 2.5 else 1.0
            for layer, amount, places in plan:
                for i in places:
                    e0 = max(0.004, (i + 0.5 + rng.uniform(-0.2, 0.2)) / amount)
                    if high > 2.5 and e0 > 0.8 and not self.lite:
                        # The combed hair of the crown takes over behind the wave.
                        continue
                    half = span / amount * ((0.8, 0.6 * bold, 0.42 * bold)[layer]) * rng.uniform(0.85, 1.25)
                    start = (0.0, 0.0, 0.12)[layer] * rng.uniform(0.3, 1.5)
                    stop = (rng.uniform(0.8, 0.94), rng.uniform(0.76, 1.0), rng.uniform(0.62, 0.95))[layer]
                    n = int((200, 250, 230)[layer] * half) + 120
                    s, r = rim_of_lock() if self.lite else (rng.uniform(-1, 1, n)[:, None], rng.random(n)[:, None] ** 0.55)
                    n = len(s)
                    k = w ** (1 + grain * rng.uniform(-0.14, 0.16, (n, 1))) * (1 - 0.13 * np.abs(s) ** 1.6 - 0.1 * grain * rng.random((n, 1)) ** 1.6)
                    turn = rng.uniform(0, tau)
                    # A lock is broad in the middle and ends in a soft point.
                    form = (0.72 + 0.28 * ramp(k / 0.3)) * (1 - (0.55, 0.82, 0.88)[layer] * ramp((k - 0.5) / 0.5) ** 1.3) * close
                    bend = rng.uniform(0.6, 1.5) * ramp((e0 + 0.03) / 0.1) * np.sin(tau * 0.8 * k + turn) * ramp(k / 0.3)
                    sway = (5.6 * ramp((e0 + 0.03) / 0.16) if high > 2.5 else 2.2) * np.sin(tau * 0.95 * k + 2.5 * e0) * ramp(k / 0.35)
                    q = at(np.clip(e0 + (s * half * form + bend + sway) / span, 0, 1), start + (stop - start) * k)
                    o = q - heart
                    o /= np.linalg.norm(o, axis=-1, keepdims=True)
                    raised = (-1.2, 0.2, 1.2 * bold**2)[layer] + rng.uniform(-0.9, 1.3) * (1.35 if high > 2.5 else 1)
                    lift = raised * ramp(k / 0.35) + high * (1.0, 1.0, 0.55)[layer] * np.sqrt(1 - s**2) * r * form + 0.5 * np.sin(tau * k + turn) * ramp(k / 0.3)
                    lift = lift + rng.uniform(-0.6, 1.8) * (high - 2) * np.maximum((k - 0.7) / 0.3, 0) ** 2 - (1.6 if high > 2.5 else 3.0) * (1 - ramp(k / 0.12))
                    q = q + o * lift[..., None]
                    # Nothing dips under the skin.
                    d = q - centre
                    reach = np.linalg.norm(d, axis=-1)
                    q = q + d / reach[..., None] * np.maximum(skull(d / reach[..., None]) + 0.3 + 0.8 * r - reach, 0)[..., None] * ramp((k - 0.02) / 0.06)[..., None]
                    # Sides and back taper into the short hair instead of hanging over it.
                    tuck = np.maximum(ramp((k - 0.4) / 0.6), ramp((e0 - 0.55) / 0.3)) if high < 2.5 else ramp((e0 - 0.52) / 0.3) * ramp(k / 0.2)
                    d = q - centre
                    reach = np.linalg.norm(d, axis=-1)
                    # Phone locks lie above the cap in steps, and only their tips sink into it.
                    over = (3.2 + 0.7 * layer + 0.9 * (i * 0.618 % 1)) * ramp((q[..., 2] - 9) / 14) * (1 - 0.6 * ramp((k - 0.72) / 0.28)) * self.lite
                    q = q + d / reach[..., None] * ((skull(d / reach[..., None]) + 1.3 + over + 1.2 * r + 2.2 * (high < 2.5) * (1 - ramp((k - 0.6) / 0.4)) - reach) * tuck)[..., None]
                    q = q + grain * rng.normal(0, 0.16, (n, 1, 3)) * k[..., None]
                    stray = grain * rng.uniform(0.3, 1.1, (n, 1)) * (rng.random((n, 1)) < 0.03)
                    q = q + o * (stray * k)[..., None]
                    rows.append(q)
                    shades.append(0.5 + 0.2 * bump(e0 - 0.12, 0.14) * (high > 2.5) + rng.normal(0, 0.1) + grain * (rng.normal(0, 0.2, (n, 1)) + 0.4 * (rng.random((n, 1)) < 0.05)) - (0.95 if high > 2.5 else 0.6) * np.abs(s) ** 2.0 - 0.36 * (1 - r) + 0.25 * (k - 0.4) + (0.2 if high > 2.5 else 0.12) * np.sin(tau * k + turn))
            wide, long = (24, 12) if self.lite else (60, 24)
            g, h = np.meshgrid(np.linspace(0.06, 0.6 if high > 2.5 and not self.lite else 0.9, wide), np.linspace(0.02, 0.8 if high > 2.5 else 0.5, long), indexing='ij')
            q = at(g, h)
            o = q - heart
            q = q - o / np.linalg.norm(o, axis=-1, keepdims=True) * (2.4 + 5 * ramp((g - 0.45) / 0.4) * ramp((h - 0.3) / 0.3) + 2.2 * (high < 2.5) + 5 * ramp((g - 0.5) / 0.25))[..., None]
            faces = [(i * long + j, i * long + j + 1, (i + 1) * long + j + 1, (i + 1) * long + j) for i in range(wide - 1) for j in range(long - 1)]
            self.mesh('Quiff lining', '33201a' if self.lite else '4a3123', q.reshape(-1, 3), faces, 'hair', ring=long)

        def hero(keys, half, flick, glow):
            """One loose lock on top, drawn by hand."""
            n = int(330 * half)
            c = self.curve(np.asarray(keys, float), count)
            c[:, 2] -= (0.5 + 0.2 * ramp((16 - c[:, 1]) / 18)) * np.maximum(c[:, 2] - 41, 0)
            c[:, 0] -= 0.45 * np.sign(c[:, 0]) * np.maximum(np.abs(c[:, 0]) - 34, 0)
            along = np.gradient(c, axis=0)
            along /= np.linalg.norm(along, axis=1, keepdims=True)
            o = c - heart
            o -= along * (o * along).sum(1, keepdims=True)
            o /= np.linalg.norm(o, axis=1, keepdims=True)
            side = np.cross(along, o)
            s, r = rim_of_lock() if self.lite else (rng.uniform(-1, 1, n)[:, None], rng.random(n)[:, None] ** 0.55)
            n = len(s)
            k = w ** (1 + grain * rng.uniform(-0.14, 0.16, (n, 1))) * (1 - 0.1 * np.abs(s) ** 1.6 - 0.07 * grain * rng.random((n, 1)) ** 1.6)
            read = lambda v: np.stack([np.interp(k, w[0], v[:, i]) for i in range(3)], -1)
            form = (0.12 + 0.88 * ramp(k / 0.38)) * (1 - 0.92 * ramp((k - 0.5) / 0.5) ** 1.4)
            lift = -3.0 * (1 - ramp(k / 0.16)) + 0.75 * half * np.sqrt(1 - s**2) * r * form + flick * np.maximum((k - 0.72) / 0.28, 0) ** 2
            swing = rng.uniform(1.0, 2.0) * np.sin(tau * 0.95 * k + rng.uniform(-0.5, 0.5)) * ramp(k / 0.3)
            q = read(c) + read(side) * (s * half * form + swing)[..., None] + read(o) * lift[..., None]
            rows.append(q + grain * rng.normal(0, 0.16, (n, 1, 3)) * k[..., None])
            shades.append(0.5 + glow + grain * (rng.normal(0, 0.2, (n, 1)) + 0.4 * (rng.random((n, 1)) < 0.06)) - 0.8 * np.abs(s) ** 2.4 - 0.25 * (1 - r) + 0.2 * (k - 0.4))

        comb(far, (10, 10, 9), 2.0)
        comb(near, (13, 13, 12), 2.3)
        comb(crest, (17, 18, 15), 3.6)
        # Loose locks on top of the wave.
        for keys, half, flick, glow in (
            ([(11, 25.5, 32), (7, 30.5, 42), (-3, 34, 46), (-13, 34.4, 39.5), (-22.5, 30.5, 31.5), (-31, 23.5, 26), (-38.5, 15.5, 25), (-45.5, 6, 32)], 4.2, 1.6, 0.12),
            ([(2, 26, 31), (-3, 30.5, 38), (-11, 32.6, 36.5), (-20, 29.8, 29), (-28, 24.5, 22), (-36, 16, 21.5), (-43, 7, 22)], 3.2, 0.6, 0.05),
            ([(15, 22, 34), (11, 28.5, 46), (0, 32, 53), (-13, 32.4, 49), (-24, 27.5, 41), (-34, 19.5, 33), (-43, 9, 32), (-51, 0, 40)], 4.4, 2.0, 0.12),
            ([(16, 13, 38), (12, 20, 51), (0, 25, 58), (-14, 25, 54), (-27, 19, 44.5), (-36.5, 9, 37), (-42, -2, 34.5)], 4.2, 1.4, 0.05),
        ):
            hero(keys, half, flick, glow)
        if self.lite:
            # Combed locks close the crown and the back, where the studio grows single hairs.
            comb([
                [(17, -12, 41), (19, -24, 38), (21, -32, 28), (20, -37, 16), (18, -39, 5), (15, -38, -5)],
                [(8, -12, 44), (9, -25, 41), (10, -35, 31), (10, -40, 18), (9, -41, 7), (7, -40, -4)],
                [(-2, -12, 45), (-2, -26, 42), (-2, -36, 32), (-2, -41, 19), (-2, -42, 7), (-2, -40, -4)],
                [(-13, -12, 43), (-14, -25, 39), (-15, -34, 30), (-15, -39, 18), (-13, -41, 7), (-11, -39, -4)],
                [(-23, -10, 38), (-26, -22, 34), (-27, -30, 25), (-25, -35, 14), (-22, -38, 4), (-18, -37, -5)],
            ], (8, 9, 8), 2.0)
            self.ribbons('Quiff', rows, shades, colours)
            return
        p, tone = np.concatenate(rows), np.clip(np.concatenate(shades), 0, 1)[..., None]
        tint = dark + (body - dark) * np.clip(tone * 2, 0, 1) + (shine - body) * 0.8 * np.clip(tone * 2 - 1, 0, 1)
        size = rng.uniform(0.06, 0.11, len(p))[:, None] * np.sin(pi * np.linspace(0.16, 0.97, count)) ** 0.5
        self.fibres('Quiff', p, size, tint)

    def crop(self, night):
        colours = ('2d1a10', '4d2f1f', '8b5c3e')
        rng = random.Random(11)
        skin = srgb('e9a682')
        # Short back and sides, faded into the skin along the hairline.
        n, rows, tint = 120, [], []
        heights = np.array([-0.0, 0.05, 0.11, 0.18, 0.27, 0.4, 0.6, 0.8, 1.0])
        for k in heights:
            for i in range(n):
                a = tau * i / n
                b = abs((a + pi) % tau - pi)
                line = np.interp(b, *HAIRLINE)
                z = line + (39 - line) * k
                p = self.scalp(np.array([a]), np.array([min(z, 36)]))[0]
                if z > 36:
                    p = p * np.array([1 - (z - 36) / 8, 1 - (z - 36) / 8, 1]) + [0, 0, z - 36]
                grow = -0.35 + 2.45 * ramp(k / (0.34 + 0.2 * ramp((b - 1.7) / 0.4)))
                if not night:
                    # The sweatband presses the hair flat.
                    grow *= 1 - 0.6 * ramp((z - 6 - 9 * cos(a)) / 7)
                if night and not self.lite:
                    # The studio hair grows from the skin, the cap only darkens the crown.
                    grow -= 3.4 * (1 - 0.6 * ramp((k - 0.3) / 0.4))
                if night and self.lite:
                    # The phone cap closes the crown behind the wave.
                    grow += 2.2 * ramp((k - 0.55) / 0.3)
                strand = 0.5 + 0.3 * sin(40 * a + 4 * k) + 0.2 * sin(23 * a - 3 * k)
                q = p - np.array([0, -2, 4])
                p = p + q / np.linalg.norm(q) * (grow + 0.1 * strand * ramp(k / 0.2))
                rows.append(p)
                hair = srgb(colours[0]) + (srgb(colours[1]) - srgb(colours[0])) * (0.3 + 0.4 * strand)
                tint.append(skin + (hair - skin) * ramp((k + 0.02) / (0.13 + 0.12 * ramp((b - 1.7) / 0.4))) * 1)
        faces = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i)
                 for j in range(len(heights) - 1) for i in range(n)]
        faces.append(tuple(range((len(heights) - 1) * n, len(heights) * n)))
        self.mesh('Crop', np.array(tint), np.array(rows), faces, 'hair', ring=n)
        if not night or self.lite:
            self.stubble(colours, night)
        if not night:
            if not self.lite:
                self.groom(colours, False)
            self.cap()
            return
        if not self.lite:
            self.groom(colours, short=True)
        self.wavy(colours)
