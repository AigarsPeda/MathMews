"""Raised-arm corrective for both resident outfits in glTF coordinates."""
import numpy as np
from sleeve_fit import knit_fit


def bind_sleeves(doc, binary):
    def array(index, width):
        a = doc['accessors'][index]
        view = doc['bufferViews'][a['bufferView']]
        offset = view.get('byteOffset', 0) + a.get('byteOffset', 0)
        dtype = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}[a['componentType']]
        size = np.dtype(dtype).itemsize
        return np.ndarray((a['count'], width), dtype, buffer=binary, offset=offset,
                          strides=(view.get('byteStride', size * width), size))

    def read(index, width):
        # Appending targets can reallocate the GLB byte array. Keep
        # only independent NumPy arrays alive across those writes.
        return array(index, width).copy()

    def add(rows):
        v = rows.astype('<f4')
        doc['bufferViews'].append(dict(buffer=0, byteOffset=len(binary), byteLength=v.nbytes))
        binary.extend(v.tobytes())
        doc['accessors'].append(dict(bufferView=len(doc['bufferViews'])-1, componentType=5126,
                                    type='VEC3', count=len(v), min=v.min(0).tolist(), max=v.max(0).tolist()))
        return len(doc['accessors'])-1

    nodes = {n['name']: n for n in doc['nodes']}
    body = 'Pullover' if 'Pullover' in nodes else 'Blazer'
    # Day and night variants can share the same packed vertex data.
    # Fit each physical buffer once, even after GLB compaction.
    adjusted = set()
    for node in doc['nodes']:
        if not node['name'].startswith(('Sleeve', 'Night Sleeve')) or 'mesh' not in node:
            continue
        mesh = doc['meshes'][node['mesh']]
        if 'Armhole' in mesh['extras']['targetNames']:
            continue
        elbow = doc['nodes'][doc['skins'][node['skin']]['joints'][1]]['translation']
        fit = knit_fit(node['name'].startswith('Night ')) if body == 'Pullover' else None
        for part in mesh['primitives']:
            p = read(part['attributes']['POSITION'], 3)
            normals = read(part['attributes']['NORMAL'], 3)
            faces = read(part['indices'], 1).reshape(-1, 3)
            position = doc['accessors'][part['attributes']['POSITION']]
            offset = doc['bufferViews'][position['bufferView']].get('byteOffset', 0) + position.get('byteOffset', 0)
            if body == 'Pullover' and offset not in adjusted:
                adjusted.add(offset)
                # The knit was cut to the same elbow profile as the
                # structured blazer. Take in the waist of each loop,
                # leaving the shoulder cap, fold pivots and cuffs intact.
                tailored = p.copy()
                for y in np.unique(p[:, 1].round(3)):
                    h = y - elbow[1]
                    if abs(h) >= 44:
                        continue
                    ring = p[:, 1].round(3) == y
                    row = p[ring, ::2]
                    centre = (row.min(0) + row.max(0))/2
                    taper = fit.taper * np.cos((h+4)*np.pi/80)**2 if h < 36 else 0
                    tailored[ring, ::2] -= taper * (row-centre)
                # Soften the rest crease as well, so it does not pop back
                # into view as the arm straightens at either end of a wave.
                height = tailored[:, 1] - elbow[1]
                band = np.abs(height) < 44
                levels, rings, angles = knit_loops(tailored[band], height[band])
                rest = tailored[band, ::2]
                smooth = smooth_loops(rest, height[band], levels, rings, angles, 6, weighted=True)
                blend = np.clip((34 - np.abs(height[band]))/13, 0, 1)[:, None]
                tailored[band, ::2] += .75 * blend * (smooth - rest)
                normals = surface_normals(p, tailored, faces, normals)
                p = tailored
                for attr, values in [('POSITION', p), ('NORMAL', normals)]:
                    a = doc['accessors'][part['attributes'][attr]]
                    array(part['attributes'][attr], 3)[:] = values
                    if 'min' in a:
                        a.update(min=values.min(0).tolist(), max=values.max(0).tolist())
            fitted = raise_sleeve(p, elbow)
            # Fit the cap to the corresponding outfit, keeping its back and
            # front lighting continuous where the two cloth panels meet.
            shirt = ('Night ' if node['name'].startswith('Night ') else '') + body + ' surface'
            panel = doc['meshes'][nodes[shirt]['mesh']]['primitives'][0]
            reach = panel['targets'][5 if elbow[0] < 0 else 6]
            torso = read(panel['attributes']['POSITION'], 3)
            cloth = read(panel['attributes']['NORMAL'], 3)
            turn = read(reach['NORMAL'], 3)
            lift = read(reach['POSITION'], 3)
            cap = surface_normals(p, fitted, faces, normals)
            swing = match_seam(p, fitted, normals, cap, elbow, torso, cloth, lift, turn, False, body == 'Pullover')
            skin = read(part['attributes']['WEIGHTS_0'], 4)
            relaxed = relax_loops(p, elbow, skin)
            # Extend the underarm gusset towards the side seam when the
            # arm is overhead. Taper it out on the collar side.
            inside = np.clip(-np.sign(elbow[0])*fitted[:, 0]/17, 0, 1)
            lower = np.exp(-((fitted[:, 1]-19)/11)**2) * inside**2
            lower *= np.clip((p[:, 1]+30)/12, 0, 1)
            relaxed[:, 0] -= np.sign(elbow[0])*4.8*lower
            relaxed[:, 1] += 2.3*lower
            if body == 'Blazer':
                # Continue the jacket side seam up the raised sleeve.
                # Roll the last cap rings under the side panel instead
                # of letting the dome end in a notch at the armpit.
                side = np.sign(elbow[0])
                tuck = np.exp(-((fitted[:, 1] - 11)/11)**2) * inside**2
                tuck *= np.clip((p[:, 1] + 30)/12, 0, 1)
                relaxed[:, 0] += side * tuck
            extended = fitted + relaxed
            high = match_seam(p, extended, normals, surface_normals(p, extended, faces, normals),
                              elbow, torso, cloth, lift, turn, True, body == 'Pullover')
            part['targets'].append(dict(POSITION=add(fitted-p), NORMAL=add(swing-normals)))
            # A half-angle skin rotates the centres of neighbouring rings
            # out past the elbow. For a lateral bend, move each ring back
            # towards its own segment without changing its circumference.
            h = p[:, 1] - elbow[1]
            middle = skin[:, 1]
            lateral = np.zeros_like(p)
            lateral[:, 0] = np.sign(elbow[0]) * (np.hypot(h, 6) - 6) * middle * 0.98
            lateral[:, 1] = h * middle * (0.28 - middle * 0.52)
            # Taper the outer knit around the olecranon. The original
            # loose sleeve has extra ease on both sides of the hinge.
            squeeze = 0.152 * np.exp(-(h / 30)**2) * np.clip((46 - np.abs(h)) / 16, 0, 1)
            lateral[:, 0] -= (p[:, 0]-elbow[0]) * squeeze
            lateral[:, 2] += (p[:, 2]-elbow[2]) * squeeze / (1-squeeze)
            # Shift the inside folds towards the point of the elbow,
            # preserving cross-section as the fabric doubles back.
            lateral[:, 0] -= np.sign(elbow[0]) * 2.4 * np.exp(-(h / 17)**2) * np.clip((44-np.abs(h))/8, 0, 1)
            # Recover the small loss at the transition between the
            # half-angle joint and the two rigid panels.
            lateral[:, 2] += (p[:, 2]-elbow[2]) * .026 * np.exp(-((np.abs(h)-14)/7)**2) * middle
            lateral[:, 2] += .35 * relaxed[:, 2]
            lateral[:, 0] += .5*relaxed[:, 0] * (np.abs(h) < 42)
            if not fit:
                # Blazer pleats are part of the structured base shape.
                radius = .2 * abs(elbow[1])
                inside = np.clip(.5 + .5*np.sign(elbow[0])*(p[:, 0]-elbow[0])/radius, 0, 1)
                line = h + .33*(p[:, 2]-elbow[2])
                ridge = .5*np.exp(-((line-7)/5)**2) + .5*np.exp(-((line+8)/5)**2) - np.exp(-(line/6.5)**2)
                ridge *= np.clip((38-np.abs(h))/8, 0, 1)
                lateral[:, 2] += (p[:, 2]-elbow[2]) * .065 * ridge * inside
                lateral[:, 0] += np.sign(elbow[0]) * .7 * ridge * inside
            columns = read(part['attributes']['TEXCOORD_0'], 2)[:, 0] if fit else None
            lateral, crease = lateral_shape(p, normals, faces, lateral, elbow, skin, fit, columns)
            part['targets'].append(dict(POSITION=add(lateral), NORMAL=add(crease)))
            part['targets'].append(dict(POSITION=add(relaxed), NORMAL=add(high-swing)))
        mesh['extras']['targetNames'].extend(['Armhole', 'Lateral bend', 'Overhead'])
        mesh['weights'].extend([0, 0, 0])


def knit_loops(points, height):
    levels, rings = np.unique(height.round(3), return_inverse=True)
    rings = rings.ravel()
    rest = points[:, ::2]
    rows = [rest[rings == j] for j in range(len(levels))]
    centres = np.array([(row.min(0) + row.max(0))/2 for row in rows])
    offsets = rest - centres[rings]
    return levels, rings, np.arctan2(offsets[:, 1], offsets[:, 0])


def smooth_loops(points, height, levels, rings, angles, radius, weighted=False):
    # Match each sample by its polar angle on adjacent loops. This
    # also keeps coincident vertices at the UV seam together.
    rows = []
    for j in range(len(levels)):
        ring = rings == j
        rows.append([np.interp(angles, angles[ring], axis[ring], period=2*np.pi)
                     for axis in points.T])
    kernel = np.exp(-0.5 * ((height[:, None]-levels)/radius)**2)
    if weighted:
        # Extra samples on the elbow should not pull the neighbouring
        # panels inwards. Weight each loop by the length it represents.
        kernel *= np.gradient(levels)
    kernel /= kernel.sum(1, keepdims=True)
    return np.einsum('ij,jki->ik', kernel, np.asarray(rows))


def relax_loops(p, elbow, skin):
    # The hanging sleeve has an authored crease just above the elbow.
    # Tension in a lifted arm pulls it out. Fair the longitudinal lines
    # of the knit, pairing vertices by angle even across split UVs.
    height = p[:, 1] - elbow[1]
    band = np.abs(height) < 52
    levels, rings = np.unique(height[band].round(3), return_inverse=True)
    rings = rings.ravel()
    # The bind pose and the straight elbow differ by about 22 degrees.
    # Smooth in the stretched pose, then transfer the correction back.
    turn = np.sign(elbow[0]) * np.array([0, .19, .38])
    c, s = skin[band, :3] @ np.cos(turn), skin[band, :3] @ np.sin(turn)
    x, y, z = (p[band] - elbow).T
    points = np.column_stack((c*x-s*y, z))
    centres = np.array([(points[rings == j].min(0) + points[rings == j].max(0)) / 2
                        for j in range(len(levels))])
    offsets = points - centres[rings]
    angles = np.arctan2(offsets[:, 1], offsets[:, 0])
    smooth = smooth_loops(points, height[band], levels, rings, angles, 10)
    blend = np.clip((42-np.abs(height[band]))/17, 0, 1)
    delta = np.zeros_like(p)
    dx, dz = ((smooth-points) * (blend*blend*(3-2*blend))[:, None]).T
    delta[band] = np.column_stack((c*dx, -s*dx, dz))
    # Keep the area of each section while fairing the knit. Linear
    # skinning will still compress the inside of a bend slightly.
    def area(xz):
        x, z = xz.T
        return abs(x @ np.roll(z, 1) - z @ np.roll(x, 1))

    indices = np.flatnonzero(band)
    for j in range(len(levels)):
        ring = rings == j
        row_ids = indices[ring][np.argsort(angles[ring])]
        base = p[row_ids, ::2]
        row = base + delta[row_ids, ::2]
        scale = np.sqrt(area(base)/max(1e-8, area(row)))
        delta[row_ids, ::2] += (scale-1) * (row - (row.min(0)+row.max(0))/2)
    return delta


def raise_sleeve(p, elbow):
    # The rest cap hooks inwards, which rotates its point away from the torso
    # overhead. Unroll the upper rings into a dome centred on the arm axis.
    # Preserve the lower panel, elbow loops, hand and cuff exactly.
    out = p.copy()
    top = p[:, 1].max()
    base = -0.39 * abs(elbow[1])
    radius = 0.213 * abs(elbow[1])
    for y in np.unique(p[:, 1].round(3)):
        if y <= elbow[1] + 25:
            continue
        ring = p[:, 1].round(3) == y
        rows = p[ring][:, [0, 2]]
        centre = (rows.min(0) + rows.max(0)) / 2
        radial = rows-centre
        t = np.clip((y-base)/(top-base), 0, 1)
        # A quarter-ellipse from the upper arm to the centre of the seam.
        angle = np.arcsin(t**2.15) * 0.95
        height = y + (radius*1.26-top)*t**1.55
        axis = np.array([elbow[0], elbow[2]]) * y/elbow[1]
        axis[0] -= 0.73 * elbow[0] * t**1.8
        r = (rows.max(0)-rows.min(0))/2
        size = np.array([radius, radius*1.06])*np.cos(angle)
        blend = np.clip((y-elbow[1]-25)/24, 0, 1)
        blend = blend*blend*(3-2*blend)
        # A gusset spreads from the underarm into the body. The outer
        # edge rolls over the deltoid while the inner edge follows the ribs.
        section = radial*size/np.maximum(r, 0.1)
        inner = np.clip(0.5 - np.sign(elbow[0])*section[:, 0]/(2*radius), 0, 1)
        flare = np.exp(-((t - 0.77)/0.42)**2)
        section[:, 0] -= np.sign(elbow[0]) * radius * flare * (0.17*inner**2 - 0.03)
        section[:, 1] *= 1 + 0.09 * flare
        out[ring, 0::2] = rows + blend * (axis + section - rows)
        out[ring, 1] = height
    return out

def unit(v):
    return v / np.maximum(1e-8, np.linalg.norm(v, axis=-1, keepdims=True))


def surface_normals(rest, fitted, faces, original):
    # Accumulate by position so that UV splits do not make a hard edge.
    a, b, c = fitted[faces].transpose(1, 0, 2)
    normal = np.cross(b-a, c-a)
    _, indices = np.unique(rest.round(4), axis=0, return_inverse=True)
    indices = indices.ravel()
    average = np.zeros_like(rest)
    for column in faces.T:
        np.add.at(average, indices[column], normal)
    result = unit(average[indices])
    missing = np.linalg.norm(result, axis=1) < 0.1
    result[missing] = original[missing]
    return result


def arc(row):
    return np.r_[0, np.cumsum(np.linalg.norm(np.diff(row, axis=0), axis=1))]


def column_weights(y, radius):
    weight = np.exp(-.5 * ((y[:, None] - y) / radius)**2) * np.gradient(y)
    return weight / weight.sum(axis=1, keepdims=True)


def round_contact(pose, columns, height, outside, radius):
    """Round the inner elbow, keeping each stitch at its fraction of the arc."""
    for column in np.unique(columns):
        ids = np.flatnonzero(columns == column)
        ids = ids[np.argsort(height[ids])]
        y = height[ids]
        curve = pose[ids]
        contact = np.clip((-outside[ids] - .35) * 2.4, 0, 1)
        weight = contact * np.exp(-(y / 14)**2)
        rounded = curve + weight[:, None] * (column_weights(y, radius) @ curve - curve)
        before, after = arc(curve), arc(rounded)
        distance = before * (after[-1] / before[-1])
        pose[ids] = np.column_stack([np.interp(distance, after, axis) for axis in rounded.T])


def ease_columns(rest, posed, columns, height, slip, outer, middle, soften=None):
    """Spread local compression down each stitch column without moving the UVs."""
    # The loft puts the two copies of the seam in separate columns.
    # Both follow the same 3D curve. Leave the cap and cuff anchored.
    for column in np.unique(columns):
        ids = np.flatnonzero(columns == column)
        ids = ids[np.argsort(height[ids])]
        # On the second pass follow the actual yarn line across the
        # inner roll. Adjacent loops need not have the same polar angle.
        if soften is not None:
            y = height[ids]
            weight = column_weights(y, 13)
            window = np.clip((-outer[ids] - .36) * 2.8, 0, 1)[:, None]
            posed[ids] += soften[ids] * window * (weight @ posed[ids] - posed[ids])
        curve = posed[ids]
        before, after = arc(rest[ids]), arc(curve)
        if len(ids) < 3 or before[-1] < 1e-6 or np.any(np.diff(after) <= 0):
            raise ValueError('Expected continuous sleeve columns from cuff to shoulder')
        # During release the two adjacent bones pull hardest on the
        # outside where they share equal weight. Reserve some length
        # for that transition, then renormalize to fix both endpoints.
        w = (middle[ids][1:] + middle[ids][:-1]) * .5
        ease = (4 * w * (1 - w))**2
        step = np.diff(before) * (1 - .26 * ease * np.clip(outer[ids][1:], 0, 1)**2)
        # Distribute the load at the hinge and where the skin blends
        # back into each rigid segment over the intervening stitches.
        h = np.abs((height[ids][1:] + height[ids][:-1]) * .5)
        pressure = np.exp(-((h - 28) / 6)**2) + np.exp(-(h / 5)**2)
        step *= 1 + .12 * pressure * np.clip(-outer[ids][1:], 0, 1)**2
        target = np.r_[0, np.cumsum(step)]
        target *= after[-1] / target[-1]
        distance = after + slip * (target - after)
        posed[ids] = np.column_stack([np.interp(distance, after, axis) for axis in curve.T])


def gather_knit(p, bent, band, pose, normals, faces, elbow, angles, height, blend, fit):
    # Taper the folds around the sides before the stretched outer arc.
    # Reduce their depth again at contact so the inner elbow stays round.
    inside = (2.6 + np.sign(elbow[0]) * np.cos(angles)) / 3.6
    inside = inside**2 * (3 - 2*inside)
    bias = fit.bias * (p[band, 2] - elbow[2]) + .9 * np.sin(2 * angles)
    phase = (height + bias + 1) / fit.fold_width
    depth = .5 * fit.fold_depth * inside * (1 - .94 * inside**3)
    ridge = .29 * np.exp(-((phase + 1.3) / 1.2)**2) - np.exp(-phase**2)
    ridge -= fit.secondary * np.exp(-((height + 14 + .56 * bias) / 4.1)**2)
    base = bent.copy()
    base[band] = pose
    pose += surface_normals(p, base, faces, normals)[band] * blend * (depth * ridge)[:, None]


def lateral_shape(p, normals, faces, lateral, elbow, skin, fit, columns):
    # Find the normals after bending the elbow, then undo the skin rotation
    # to store the corrective in the sleeve's local coordinates.
    # Half-angle and cuff transforms sampled from the greeting near
    # peak flexion. They include the forward component of the arm swing.
    half = np.array([[.614, -.789, .022], [.762, .600, .244], [-.206, -.133, .969]])
    full = half @ half
    side = np.array([np.sign(elbow[0]), 1, 1])
    rot = np.einsum('ij,jkl->ikl', skin[:, :3], [np.eye(3), half, full])
    rot *= side[None, :, None] * side
    amount = .96 if fit else .78
    bent = np.einsum('ijk,ik->ij', rot, p+amount*lateral-elbow)
    inset = (.046 if fit else .038) * np.linalg.norm(elbow)
    bent += skin[:, 1, None] * inset * (side * [.95, 1.28, .12])
    if fit:
        # Fair the knit in the bent pose along each longitudinal line.
        # Fit length and section area in turn. Each pass affects the other.
        height = p[:, 1] - elbow[1]
        band = np.abs(height) < 50
        levels, rings, angles = knit_loops(p[band], height[band])
        smooth = smooth_loops(bent[band], height[band], levels, rings, angles, fit.bend_radius, weighted=True)
        blend = np.clip((40 - np.abs(height[band]))/19, 0, 1)[:, None]
        knit_pose = bent[band] + blend * (smooth - bent[band])
        gather_knit(p, bent, band, knit_pose, normals, faces, elbow, angles, height[band], blend, fit)
        outside = -side[0] * np.cos(angles)
        lines = (p[band], knit_pose, columns[band], height[band], fit.slip, outside, skin[band, 1])
        ease_columns(*lines)

        def area(row):
            return np.linalg.norm(np.cross(row, np.roll(row, 1, axis=0)).sum(0))
        sections = []
        for j in range(len(levels)):
            if abs(levels[j]) > 46:
                continue
            ring = np.flatnonzero(rings == j)
            ids = ring[np.argsort(angles[ring])]
            row = knit_pose[ids]
            # Retain part of the uncompressed cross-section.
            rest_area = area(p[band][ids])
            sections.append((ids, rest_area))
            target = .85 * area(bent[band][ids]) + .15 * rest_area
            scale = np.sqrt(target/max(1e-8, area(row)))
            # Keep the stretched outer arc smooth. Put most of the
            # restored fullness on the inside, where the fabric gathers.
            outer = np.average(row, axis=0, weights=np.maximum(0, outside[ids])**6)
            centre = row.mean(0)
            anchor = centre + .89 * (outer-centre)
            knit_pose[ids] += (scale-1) * (row - anchor)

        # Soften both edges of the silhouette, leaving the folds on
        # the flanks. Ease the inner roll away from the contact line.
        smooth = smooth_loops(knit_pose, height[band], levels, rings, angles, 6, weighted=True)
        contact = np.clip((-outside - .55) / .45, 0, 1)
        weight = np.clip(.5 + .74 * outside, 0, 1) + .95 * contact
        knit_pose += blend * (smooth - knit_pose) * weight[:, None]
        roll = np.exp(-(height[band] / 11)**2) * contact**2
        knit_pose -= (side * [2.4, 2.4, 0]) * roll[:, None] * blend
        ease_columns(*lines, soften=blend)
        # Recheck the volume after the stitches have slid around the
        # bend. Fade out at the fixed rings on either side of the panel.
        for ids, rest_area in sections:
            row = knit_pose[ids]
            scale = np.sqrt(rest_area/max(1e-8, area(row)))
            knit_pose[ids] += blend[ids] * .94 * (scale-1) * (row - row.mean(0))
        # Rounding adds fabric at the crook. Take it back mostly from
        # the opposite side to preserve both the radius and the fit.
        round_contact(knit_pose, columns[band], height[band], outside, .7 * fit.bend_radius)
        for ids, rest_area in sections:
            row = knit_pose[ids]
            scale = np.sqrt(rest_area/max(1e-8, area(row)))
            centre = row.mean(0)
            inner = np.average(row, axis=0, weights=np.maximum(0, -outside[ids])**6)
            anchor = centre + .23 * (inner - centre)
            knit_pose[ids] += .77 * blend[ids] * (scale-1) * (row - anchor)
        shift = knit_pose - bent[band]
        bent[band] = knit_pose
        lateral[band] += np.linalg.solve(rot[band], shift[..., None])[..., 0] / amount
    posed = surface_normals(p, bent, faces, normals)
    if fit:
        # Area restoration can leave a highlight on a single loop.
        # Average along the sleeve without crossing the inner elbow.
        soft = smooth_loops(posed[band], height[band], levels, rings, angles, fit.normal_radius, weighted=True)
        # Bring back fold-scale shading without accenting individual edges.
        broad = smooth_loops(soft, height[band], levels, rings, angles, 5, weighted=True)
        detail = soft + .62 * fit.relief * (soft - broad)
        # Bake the two converging fold shadows from a temporary relief
        # surface. Only its normals travel to the game. This keeps the
        # valley readable without collapsing the actual stitch columns.
        wrap = -outside
        slack = np.exp(-((wrap - .22) / .86)**2)
        reach = -20 * fit.bias * wrap
        tuck = (height[band] - 2.5 + reach) / fit.fold_width
        return_fold = (height[band] + 11.5 + .15 * reach) / (fit.return_width * fit.fold_width)
        pattern = np.exp(-tuck**2) + fit.secondary * np.exp(-return_fold**2)
        crease = bent.copy()
        depth = min(.75 * fit.fold_depth * fit.relief, 1.1 * fit.fold_width)
        crease[band] -= depth * posed[band] * blend * (slack * pattern)[:, None]
        # Limit the angular deviation even on a tightly folded pattern.
        relief = surface_normals(p, crease, faces, normals)[band] - posed[band]
        detail += relief * (.6 / np.maximum(.6, np.linalg.norm(relief, axis=1, keepdims=True)))
        posed[band] = unit(posed[band] + blend * (detail - posed[band]))
    corrected = unit(np.linalg.solve(rot, posed[..., None])[..., 0])
    # The blazer can double back inside the elbow. Limit its normal
    # swing, but keep the refitted knit aligned with its actual surface.
    delta = corrected - normals
    window = np.clip((42 - np.abs(p[:, 1]-elbow[1]))/18, 0, 1)
    if fit:
        return lateral, delta * window[:, None]
    return lateral, delta * window[:, None] * np.maximum(0, 1-(delta*delta).sum(1, keepdims=True)/2)


def match_seam(p, fitted, normals, cap, elbow, torso, cloth, lift, turn, overhead, small):
    # Local frames measured on the game rigs, in shirt space, at the high
    # stretch and greeting. Mirror the reference about the chest midline.
    side = np.sign(elbow[0])
    mirror = np.array([side, 1, 1])
    if overhead:
        rotation = np.array([[-.805,-.556,-.206], [.593,-.774,-.224], [-.035,-.302,.953]])
        offset = (40,2,4) if small else (48,32,3.4)
        weight, reach = 1, .78
    else:
        rotation = np.array([[.508,-.746,-.432], [.856,.491,.159], [.093,-.450,.888]])
        offset = (42.3,-1.4,6.9) if small else (50.6,29.2,6.8)
        weight, reach = .83, .45
    root = np.asarray(offset)
    band = p[:, 1] > -37
    arm = ((p[band]*(1-weight) + fitted[band]*weight)*mirror) @ rotation.T + root
    panel = (torso + reach*lift)*mirror
    keep = (panel[:, 0] > 16) & (panel[:, 1] > root[1]-45)
    panel = panel[keep]
    facing = unit((cloth[keep]+reach*turn[keep])*mirror)
    # Smooth across the nearest panels. Opposing inside faces are not
    # part of the same visible surface at the underside of the arm.
    d2 = ((arm[:, None]-panel)**2).sum(2)
    seam = unit(np.exp(-d2/72) @ facing)
    blend = np.exp(-d2.min(1)/140)[:, None]
    local = unit((cap[band]*mirror) @ rotation.T)
    blend *= np.clip(1.6 + (seam*local).sum(1, keepdims=True)*2, 0, 1)
    blended = unit(local + .94*blend*(seam-local))
    target = normals.copy()
    target[band] = unit(blended @ rotation)*mirror
    changed = np.linalg.norm(fitted-p, axis=1) > 1e-5
    target[changed & ~band] = cap[changed & ~band]
    return target
