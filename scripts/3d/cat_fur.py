"""Combed, skinned fibres for the original plush cat."""
import math
import numpy as np
from mathutils import Vector


def comb(x, y, z):
    """Growth direction, length and strength at a lock's root."""
    if (y > .48 and z > 1.03) or (y > .30 and z > 1.57):
        # Follow the bend all the way around the hooked tail tip.
        angle = min(1, max(0, (z-1.42)/.43))*1.56
        return (0, -math.sin(angle), math.cos(angle)), .090, .76
    if y < -.20 and z > 1.03:
        if z > 1.64 and abs(x) > .21:
            return (x*.9, .14, 1), .065, .60
        # The coat radiates from the nose, over the brow and out past the cheeks.
        fan = max(0, min(1, (1.58-z)/.30))
        side = x*(.85+1.9*fan)
        rise = min(1, (z-1.25)*4)
        return (side, .60, rise), .090, .58 if y < -.84 and z < 1.45 else 1
    if z < .57 or y < -.42:
        return (x*.8, .10, -1), .068, .72 if z > .19 else .46
    return (x*.8, 1, -.28-1.15*(1.09-z)), .125, 1


def groom_fur(surface):
    """Grow short tapered fibres out of the skin, in one skinned draw.

    Each hair samples the UV and interpolated joint weights at its follicle.
    Keeping all three corners on the same weights avoids stretched tips when
    the tail curls or a leg folds against the body.
    """
    skin = surface.mesh.data
    triangles = list(skin.loop_triangles)
    areas = np.array([tri.area for tri in triangles])
    rng = np.random.default_rng(413)
    vertices, faces, normals, coords, roots = [], [], [], [], []
    atlas = skin.uv_layers.active.data
    samples = rng.choice(len(areas), 18500, p=areas/areas.sum())
    # Use a separate stream for the downy undercoat so it cannot change
    # the existing distribution of longer hairs on the silhouette.
    down = np.random.default_rng(608)
    for index in samples:
        tri = triangles[index]
        indices = surface.triangles[index]
        weights = rng.dirichlet((1, 1, 1))
        verts = [skin.vertices[i] for i in indices]
        point = sum((v.co*w for v,w in zip(verts, weights)), Vector())
        x, y, z = point
        if z < .105 or (y < -.58 and .89 < z < 1.04):
            continue
        normal = sum((v.normal*w for v,w in zip(verts, weights)), Vector()).normalized()
        direction, length, gain = comb(x, y, z)
        tangent = Vector(direction)
        tangent -= normal*tangent.dot(normal)
        if tangent.length < .08:
            continue
        tangent.normalize()
        velvet = y < -.82 and abs(x) < .34 and z < 1.445
        if velvet and (abs(x) < .115 or math.hypot(abs(x)-.222, z-1.314) < .115):
            continue
        random = down if velvet else rng
        if velvet:
            gain = .27
        tangent = (tangent+tangent.cross(normal)*random.uniform(-.24,.24)).normalized()
        across = tangent.cross(normal)
        length *= random.uniform(.40, .80)*gain
        # Mix short fibres into the saddle and leave longer, thinner tips
        # between stripes instead of a uniform comb along each tabby edge.
        if abs(x) > .16 and -.24 < y < .56 and .62 < z < 1.12:
            length *= down.uniform(.63, 1.23)
        lift = length*random.uniform(.25,.57)
        half = random.uniform(.0035,.010)*gain
        root = point-normal*(.0007 if velvet else .002)
        tip = root+tangent*length+normal*lift
        start = len(vertices)
        vertices.extend((root-across*half, root+across*half, tip))
        faces.append((start,start+1,start+2))
        roots.append(([start,start+1,start+2],indices,weights))
        uv = sum((atlas[i].uv*w for i,w in zip(tri.loops,weights)), Vector((0,0)))
        coords.extend([uv]*3)
        # Broader highlights on the brow and flanks let individual locks
        # catch the room light even when the key is nearly head-on.
        brow = y < -.32 and 1.44 < z < 1.72 and abs(x) < .34
        flank = -.24 < y < .56 and .62 < z < 1.12
        variation = .39 if brow or flank else .17
        shade = normal+across*random.uniform(-variation, variation)
        normals.extend(((shade-across*.19).normalized(), (shade+across*.19).normalized(),
                        (shade+tangent*.18).normalized()))
    obj = surface.bind('Short plush fur', vertices, faces, [skin.materials[0]], roots=roots)
    uv = obj.data.uv_layers.new(name='Follicle colour')
    for loop in obj.data.loops:
        uv.data[loop.index].uv = coords[loop.vertex_index]
    obj.data.normals_split_custom_set_from_vertices(normals)
    return obj
