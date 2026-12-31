# Tools for building aeroplanes in Blender, used by planes.py.
# Measurements: d = meters behind the nose, x = meters to the right, z = meters above the middle of
# the fuselage. In Blender +Y is forwards; the exported .glb has its nose at -Z and +Y up.
import bpy, math, os, sys
import numpy as np
from mathutils import Vector, Matrix

CG = [0.0]
def P(d, x, z): return Vector((x, CG[0] - d, z))
def lerp(a, b, t): return a + (b - a) * t
def smooth(t): t = min(1, max(0, t)); return t * t * (3 - 2 * t)

MATS = {
    'skin': ((0.8, 0.8, 0.8), 0.35, 0.0), 'paint': ((0.72, 0.74, 0.76), 0.4, 0.0), 'accent': ((0.05, 0.12, 0.3), 0.35, 0.0),
    'metal': ((0.7, 0.71, 0.73), 0.28, 1.0), 'dark': ((0.03, 0.032, 0.035), 0.6, 0.2), 'glass': ((0.02, 0.03, 0.04), 0.04, 0.0),
    'tire': ((0.02, 0.02, 0.02), 0.85, 0.0), 'fan': ((0.16, 0.17, 0.19), 0.4, 0.8), 'hot': ((0.12, 0.1, 0.09), 0.5, 0.9), 'strut': ((0.55, 0.56, 0.58), 0.4, 0.4),
    'prop': ((0.03, 0.03, 0.03), 0.45, 0.0), 'belly': ((0.35, 0.37, 0.4), 0.45, 0.0), 'interior': ((0.05, 0.055, 0.06), 0.8, 0.0),
}
def mat(name):
    m = bpy.data.materials.get(name)
    if m: return m
    c, r, mt = MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = mt
    return m

ROOT = [None]
def obj(name, verts, faces, material, parent=None, matrix=None, sharp=35, uvs=None, face_mats=None):
    me = bpy.data.meshes.new(name)
    if matrix is not None:
        inv = matrix.inverted(); verts = [inv @ Vector(v) for v in verts]
    me.from_pydata([tuple(v) for v in verts], [], faces)
    mats = [material] if isinstance(material, str) else list(material)
    for m in mats: me.materials.append(mat(m))
    if face_mats:
        for p, k in zip(me.polygons, face_mats): p.material_index = k
    me.validate(clean_customdata=False)
    for p in me.polygons: p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(sharp))
    if uvs:
        uv = me.uv_layers.new(name='UVMap')
        for l in me.loops: uv.data[l.index].uv = uvs(me, l)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    o.parent = parent or ROOT[0]
    if matrix is not None: o.matrix_local = matrix
    return o
def empty(name, loc, parent=None, rot=None):
    o = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(o)
    o.empty_display_size = 0.3; o.parent = parent or ROOT[0]; o.location = loc
    if rot: o.rotation_euler = rot
    return o

# ---------- bodies ----------
# stations: (d, z, half width, up, down, roundness top, roundness bottom); roundness 2 = ellipse,
# more = boxier, 1 = diamond, less than 1 = hollow (a body that blends into thin edges)
def resample(st, step):
    st = [tuple(s) + (2,) * (7 - len(s)) for s in st]
    out = []
    ds = np.array([s[0] for s in st])
    A = np.array(st, dtype=float)
    # smooth monotone interpolation (Fritsch-Carlson)
    n = len(st); h = np.diff(ds); slopes = np.zeros_like(A)
    dl = np.diff(A, axis=0) / h[:, None]
    for c in range(A.shape[1]):
        m = np.zeros(n); m[0] = dl[0, c]; m[-1] = dl[-1, c]
        for i in range(1, n - 1):
            if dl[i - 1, c] * dl[i, c] > 0:
                w1 = 2 * h[i] + h[i - 1]; w2 = h[i] + 2 * h[i - 1]; m[i] = (w1 + w2) / (w1 / dl[i - 1, c] + w2 / dl[i, c])
        slopes[:, c] = m
    for i in range(n - 1):
        k = max(1, int(math.ceil(h[i] / step)))
        for j in range(k):
            t = j / k; t2 = t * t; t3 = t2 * t
            out.append((2 * t3 - 3 * t2 + 1) * A[i] + (t3 - 2 * t2 + t) * h[i] * slopes[i] + (-2 * t3 + 3 * t2) * A[i + 1] + (t3 - t2) * h[i] * slopes[i + 1])
    out.append(A[-1])
    return out
def ring(s, n):
    d, z, w, up, dn, rt, rb = s
    pts = []
    for k in range(n):
        a = k / n * math.tau - math.pi / 2  # starts at the bottom, goes up the right side
        c, si = math.cos(a), math.sin(a); r = rt if si >= 0 else rb
        x = w * math.copysign(abs(c) ** (2 / max(r, 0.35) if r < 2 else 2 / r), c); hgt = up if si >= 0 else dn
        pts.append((d, x, z + hgt * math.copysign(abs(si) ** (2 / r), si)))
    return pts
# a pear-shaped slice: a wide body with a narrower round one on top, and a skin stretched around both.
# stations: (d, z, half width, up, down, roundness, z of the top part, its half width, its half height)
def pear(s, n):
    d, z, w, up, dn, r, zu, wu, hu = s; m = 180; pts = []
    for k in range(m):
        a = k / m * math.tau; c, si = math.cos(a), math.sin(a)
        pts.append((w * math.copysign(abs(c) ** (2 / r), c), z + (up if si >= 0 else dn) * math.copysign(abs(si) ** (2 / r), si))); pts.append((wu * c, zu + hu * si))
    pts = sorted(set((round(x, 6), round(y, 6)) for x, y in pts))
    def half(q):
        h = []
        for p in q:
            while len(h) > 1 and (h[-1][0] - h[-2][0]) * (p[1] - h[-2][1]) - (h[-1][1] - h[-2][1]) * (p[0] - h[-2][0]) <= 0: h.pop()
            h.append(p)
        return h[:-1]
    H = half(pts) + half(pts[::-1]); lo = min(p[1] for p in H); hi = max(p[1] for p in H); mz = lo + (hi - lo) * 0.45
    # the same number of points on every slice: where rays from the middle meet the skin
    A = np.array(H); E = np.roll(A, -1, 0) - A; x0, y0 = A[:, 0], A[:, 1] - mz; ex, ey = E[:, 0], E[:, 1]
    a = np.arange(n) / n * math.tau - math.pi / 2; c = (np.cos(a) * w)[:, None]; si = (np.sin(a) * (hi - lo) * 0.5)[:, None]
    q = c * ey - si * ex; q = np.where(abs(q) < 1e-12, 1e-12, q); t = (x0 * ey - y0 * ex) / q; u = (x0 * si - y0 * c) / q
    best = np.where((t > 0) & (u >= -1e-6) & (u <= 1 + 1e-6), t, 0).max(1)
    return [(d, float(c[k, 0] * best[k]), float(mz + si[k, 0] * best[k])) for k in range(n)]
# a window pane lying on a body made of such slices. corners: ('x', x, z) as seen from the front or
# ('d', d, z) as seen from the side; side: 1 or -1
def pane(name, st, corners, side=1, section=pear, material='glass', lift=0.035, m=6, near=1.0):
    S = np.array(resample(st, 0.1)); n = 180
    seen = {}
    def on(d, a):
        k = round(d, 3)
        if k not in seen: seen[k] = section([float(np.interp(k, S[:, 0], S[:, c])) for c in range(S.shape[1])], n)
        r = seen[k]
        f = (0.5 + a / 2) * n; i = int(math.floor(f)); t = f - i; p, q = r[i % n], r[(i + 1) % n]
        return P(d, lerp(p[1], q[1], t), lerp(p[2], q[2], t))
    def find(c):
        kind, v, z = c
        def half(d):  # where the right side of the slice is z high: (x, position along the slice)
            on(d, 0); r = seen[round(d, 3)][:n // 2 + 1]; zs = [p[2] for p in r]
            return (0 if z >= zs[-1] else float(np.interp(z, zs, [p[1] for p in r]))), float(np.interp(z, zs, range(len(r))))
        if kind == 'x':
            lo, hi = near, 9.5
            for _ in range(24): d = (lo + hi) / 2; lo, hi = (d, hi) if half(d)[0] < v else (lo, d)
        else: d = v
        return d, -side * (half(d)[1] / n - 0.5) * 2
    A, B, C, D = [find(c) for c in corners]; V = []; F = []; NR = []
    for j in range(m + 1):
        for i in range(m + 1):
            u, v = i / m, j / m
            d = lerp(lerp(A[0], B[0], u), lerp(D[0], C[0], u), v); a = lerp(lerp(A[1], B[1], u), lerp(D[1], C[1], u), v)
            p = on(d, a); nrm = (on(d + 0.06, a) - on(d - 0.06, a)).cross(on(d, a + 0.004) - on(d, a - 0.004)).normalized()
            sl = seen[round(d, 3)]; mz = (min(q[2] for q in sl) + max(q[2] for q in sl)) / 2
            if nrm.dot(p - P(d, 0, mz)) < 0: nrm = -nrm  # (outwards, also below the middle)
            V.append(p + nrm * lift); NR.append(nrm)
    w = m + 1; F = [(j * w + i, j * w + i + 1, j * w + w + i + 1, j * w + w + i) for j in range(m) for i in range(m)]
    # an edge all around, going into the body
    rim = [i for i in range(w)] + [j * w + m for j in range(1, w)] + [m * w + i for i in range(m - 1, -1, -1)] + [j * w for j in range(m - 1, 0, -1)]
    b = len(V); V += [V[i] - NR[i] * lift * 2.2 for i in rim]
    F += [(rim[k], rim[(k + 1) % len(rim)], b + (k + 1) % len(rim), b + k) for k in range(len(rim))]
    return obj(name, V, F, material, sharp=50)
def body(name, st, material='skin', n=48, step=0.8, cap=True, length=None, zr=None, sharp=40, xoff=0, parent=None, fmat=None, section=ring):
    S = resample(st, step); V = []; F = []
    for s in S: V += [P(p[0], p[1] + xoff, p[2]) for p in section(s, n)]
    for i in range(len(S) - 1):
        for k in range(n):
            a = i * n + k; b = i * n + (k + 1) % n
            F.append((a, b, b + n, a + n))
    if cap:
        F.append(tuple(range(n))[::-1]); F.append(tuple(range((len(S) - 1) * n, len(S) * n)))
    # the picture on the body is a side view: nose to tail across, bottom to top up;
    # the right side in the lower half of the picture and the left side in the upper half
    L = length or st[-1][0]
    if zr is None: zr = (min(s[1] - s[4] for s in st), max(s[1] + s[3] for s in st))
    side = {}
    def uvs(me, l):
        co = me.vertices[l.vertex_index].co
        poly = side['f'][l.index]
        u = (CG[0] - co.y) / L; v = (co.z - zr[0]) / (zr[1] - zr[0])
        return (u, min(0.998, max(0.002, v)) * 0.5 + (0.0 if poly else 0.5))
    me_side = {}
    def pre(me):
        d = {}
        for p in me.polygons:
            for li in p.loop_indices: d[li] = p.center.x - xoff >= 0
        side['f'] = d
    fm = None
    if fmat: fm = [fmat(sum((V[i] for i in f), Vector()) / len(f)) for f in F]
    o = obj(name, V, F, material, parent, sharp=sharp, face_mats=fm)
    pre(o.data)
    uv = o.data.uv_layers.new(name='UVMap')
    for l in o.data.loops: uv.data[l.index].uv = uvs(o.data, l)
    o['len'] = L; o['z0'] = zr[0]; o['z1'] = zr[1]
    return o

# ---------- wings ----------
def foil(n, t, camber):
    up = []; lo = []
    for i in range(n + 1):
        c = 0.5 * (1 - math.cos(math.pi * i / n))
        y = 5 * t * (0.2969 * math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1036 * c ** 4)
        m = camber * 4 * c * (1 - c)
        up.append((c, m + y)); lo.append((c, m - y))
    return up, lo
def cut(line, a, b, n=9):
    xs = [p[0] for p in line]; ys = [p[1] for p in line]
    r = [a + (b - a) * (0.5 * (1 - math.cos(math.pi * i / n)) if a == 0 else i / n) for i in range(n + 1)]
    return [(x, float(np.interp(x, xs, ys))) for x in r]
# secs: (x, d of the front edge, z, chord, thickness, twist in degrees); ctl: (name, x0, x1, hinge)
def wing(name, secs, ctl=(), material='paint', camber=0.012, vertical=False, x0=0.0, z0=0.0, both=True, cant=0, ctlmat=None, tipcap=True, n=9, edge=None):
    secs = sorted(secs)
    def at(x):
        for a, b in zip(secs, secs[1:]):
            if x <= b[0] + 1e-9:
                t = (x - a[0]) / (b[0] - a[0]) if b[0] > a[0] else 0
                return tuple(lerp(p, q, t) for p, q in zip(a, b))
        return secs[-1]
    cuts = sorted(set([s[0] for s in secs] + [c[1] for c in ctl] + [c[2] for c in ctl]))
    made = []
    for sgn in ((1, -1) if both else (1,)):
        def pt(s, c, h):
            x, d, z, ch, t, tw = s; a = math.radians(tw)
            dd = d + ch * (0.3 + (c - 0.3) * math.cos(a) + h * math.sin(a)); zz = ch * (h * math.cos(a) - (c - 0.3) * math.sin(a))
            if vertical:  # x runs up the fin, thickness goes sideways
                k = math.radians(cant); return P(dd, sgn * (x0 + z + x * math.sin(k) + zz * math.cos(k)), z0 + x * math.cos(k) - zz * math.sin(k))
            return P(dd, sgn * (x0 + x), z0 + z + zz)
        V = []; F = []; M = []
        def strip(A, B, V, F, close=True):
            b = len(V); m = len(A); V += A + B
            for i in range(m if close else m - 1):
                j = (i + 1) % m; f = (b + i, b + j, b + m + j, b + m + i); F.append(f if (sgn > 0) != vertical else f[::-1])
        def loop(s, a, b):
            up, lo = foil(18, s[4], camber if not vertical else 0)
            U = cut(up, a, b, n); Lw = cut(lo, a, b, n)
            pts = [pt(s, *q) for q in reversed(U)] + [pt(s, *q) for q in Lw[1 if a == 0 else 0:]]
            return pts
        def capf(A, V, F, flip):
            b = len(V); V += A; f = tuple(range(b, b + len(A))); F.append(f if flip else f[::-1])
        prev = None
        for a, b in zip(cuts, cuts[1:]):
            if b - a < 1e-6: continue
            c = next((c for c in ctl if c[1] <= a + 1e-6 and c[2] >= b - 1e-6), None)
            h = c[3] if c else 1.0; A = loop(at(a), 0, h); B = loop(at(b), 0, h)
            strip(A, B, V, F)
        f1 = (sgn > 0) != vertical
        capf(loop(at(cuts[0]), 0, 1), V, F, f1)
        capf(loop(at(cuts[-1]), 0, 1), V, F, not f1)
        suffix = ('_R' if sgn > 0 else '_L') if both else ''
        w = obj(name + suffix, V, F, material, sharp=38); made.append(w)
        for cn, a, b, h in ctl:
            V = []; F = []; gap = (b - a) * 0.004
            pcs = [a + gap] + [q for q in cuts if a + 1e-6 < q < b - 1e-6] + [b - gap]
            for p, q in zip(pcs, pcs[1:]): strip(loop(at(p), h + 0.006, 1), loop(at(q), h + 0.006, 1), V, F)
            capf(loop(at(pcs[0]), h + 0.006, 1), V, F, f1); capf(loop(at(pcs[-1]), h + 0.006, 1), V, F, not f1)
            p0 = pt(at(a), h, 0); p1 = pt(at(b), h, 0)
            ax = (p1 - p0).normalized()
            if not vertical and ax.x < 0: ax = -ax
            fw = Vector((0, 1, 0)); fw = (fw - ax * fw.dot(ax)).normalized(); up = ax.cross(fw)
            Mx = Matrix((ax, fw, up)).transposed().to_4x4(); Mx.translation = p0
            obj('ctl_' + cn + suffix, V, F, ctlmat or material, matrix=Mx, sharp=38)
    return made
# a control surface that is a whole tail plane, turning around d = pivot
def alltail(name, secs, pivot, x0, z0, material='paint', cant=0, t=0.04):
    for sgn in (1, -1):
        V = []; F = []
        n = 8
        for s in secs:
            x, d, z, ch = s[:4]; up, lo = foil(18, t if len(s) < 5 else s[4], 0)
            k = math.radians(cant)
            for c, h in [q for q in reversed(cut(up, 0, 1, n))] + cut(lo, 0, 1, n)[1:]:
                V.append(P(d + ch * c, sgn * (x0 + x * math.cos(k) - h * ch * math.sin(k)), z0 + z + x * math.sin(k) + h * ch * math.cos(k)))
        m = 2 * n + 1
        for i in range(len(secs) - 1):
            for j in range(m):
                f = (i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j); F.append(f if sgn > 0 else f[::-1])
        a = tuple(range(m)); b = tuple(range((len(secs) - 1) * m, len(secs) * m)); F += [a[::-1] if sgn < 0 else a, b if sgn < 0 else b[::-1]]
        M = Matrix.Translation(P(pivot, sgn * x0, z0)); obj('ctl_' + name + ('_R' if sgn > 0 else '_L'), V, F, material, matrix=M, sharp=38)

# ---------- round things ----------
def lathe(name, prof, center, material, n=40, parent=None, axis='y', mats=None, sharp=35, squash=None, matrix=None):
    # prof: (d offset, radius); center: Vector; runs along the plane
    V = []; F = []; FM = []
    for d, r in prof:
        for k in range(n):
            a = k / n * math.tau; x = math.cos(a) * r; z = math.sin(a) * r
            if squash and z < 0: z *= lerp(1, squash, min(1, r))
            V.append(center + Vector((x, -d, z)) if axis == 'y' else center + Vector((-d, x, z)))
    for i in range(len(prof) - 1):
        for k in range(n):
            a = i * n + k; b = i * n + (k + 1) % n; F.append((a, a + n, b + n, b) if axis == 'x' else (a, b, b + n, a + n)); FM.append(mats[i] if mats else 0)
    return obj(name, V, F, material, parent, sharp=sharp, face_mats=FM if mats else None, matrix=matrix)
def rod(name, a, b, r, material='strut', parent=None, n=12, r2=None):
    d = (b - a).normalized(); u = d.orthogonal().normalized(); w = d.cross(u); V = []; F = []
    for p, rr in ((a, r), (b, r if r2 is None else r2)):
        for k in range(n): t = k / n * math.tau; V.append(p + (u * math.cos(t) + w * math.sin(t)) * rr)
    for k in range(n): F.append((k, (k + 1) % n, n + (k + 1) % n, n + k))
    F += [tuple(range(n))[::-1], tuple(range(n, 2 * n))]
    return V, F
def slab(a, b, c, d, t):  # a thin plate through four corners
    nrm = (b - a).cross(d - a).normalized() * t / 2
    V = [a - nrm, b - nrm, c - nrm, d - nrm, a + nrm, b + nrm, c + nrm, d + nrm]
    return V, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
class Merge:  # many small parts as one object with several materials
    def __init__(s): s.V = []; s.F = []; s.M = []; s.names = []
    def add(s, VF, m):
        if m not in s.names: s.names.append(m)
        b = len(s.V); s.V += VF[0]; s.F += [tuple(i + b for i in f) for f in VF[1]]; s.M += [s.names.index(m)] * len(VF[1])
    def make(s, name, parent=None, matrix=None, sharp=40): return obj(name, s.V, s.F, s.names, parent, matrix, sharp, face_mats=s.M)
def ringwheel(c, r, w, n=20):
    prof = [(-0.5, 0.55), (-0.5, 0.86), (-0.36, 1.0), (0.36, 1.0), (0.5, 0.86), (0.5, 0.55)]
    V = []; F = []
    for d, q in prof:
        for k in range(n): a = k / n * math.tau; V.append(c + Vector((d * w, math.cos(a) * r * q, math.sin(a) * r * q)))
    for i in range(len(prof) - 1):
        for k in range(n): F.append((i * n + k, i * n + n + k, i * n + n + (k + 1) % n, i * n + (k + 1) % n))
    H = []; HF = []
    for sx in (-0.42, 0.42):
        b = len(H); H.append(c + Vector((sx * w * (1.0), 0, 0)))
        for k in range(n): a = k / n * math.tau; H.append(c + Vector((sx * w * 0.8, math.cos(a) * r * 0.57, math.sin(a) * r * 0.57)))
        for k in range(n): f = (b, b + 1 + k, b + 1 + (k + 1) % n); HF.append(f if sx > 0 else f[::-1])
    return (V, F), (H, HF)
# a landing gear leg. top: where it folds, foot: middle of the wheels, axles: [forward offsets],
# across: [sideways offsets of the wheels]; fold: 'f' forwards, 'b' backwards, 's' sideways (inwards)
def gear(name, top, foot, wr, ww, axles=(0,), across=(-0.3, 0.3), leg=0.12, fold='f', door=None, brace=None):
    M = Matrix.Translation(top); g = Merge(); hub = foot
    g.add(rod('', top, foot + Vector((0, 0, wr * 0.2)), leg), 'strut')
    g.add(rod('', lerp(top, foot, 0.45), foot + Vector((0, 0, wr * 0.1)), leg * 0.72), 'metal')
    if len(axles) > 1: g.add(rod('', foot + Vector((0, max(axles), 0)), foot + Vector((0, min(axles), 0)), leg * 0.7), 'strut')
    for a in axles:
        g.add(rod('', foot + Vector((min(across), a, 0)), foot + Vector((max(across), a, 0)), leg * 0.45), 'strut')
        for x in across:
            t, h = ringwheel(foot + Vector((x, a, 0)), wr, ww); g.add(t, 'tire'); g.add(h, 'strut')
    if brace: g.add(rod('', lerp(top, foot, 0.55), top + brace, leg * 0.5), 'strut')
    if door:
        # a door plate beside the leg
        w, x = door; a = top + Vector((x, w / 2, 0.05)); b = top + Vector((x, -w / 2, 0.05)); lo = (foot - top) * 0.72
        g.add(slab(a, b, b + lo, a + lo, 0.05), 'belly')
    return g.make(f'gear_{fold}_{name}', matrix=M)

# a big fan engine: d = front lip, r = lip radius, length of the cowl; core = the hot part sticking out
def turbofan(name, d, x, z, r, length, exhaust=0.72, core=0.9, squash=None, serrated=False, spinner=0.33, material='paint', lip='metal'):
    c = P(d, x, z)
    k = r
    prof = [(length * 0.985, k * 0.80), (length, k * 0.83), (length * 0.78, k * 1.0), (length * 0.5, k * 1.13), (length * 0.28, k * 1.18), (length * 0.12, k * 1.14), (length * 0.035, k * 1.06), (0.0, k * 0.98), (length * 0.02, k * 0.92), (length * 0.07, k * 0.885), (length * 0.2, k * 0.89), (length * 0.3, k * 0.9)]
    o = lathe(name, [(p[0], p[1]) for p in prof], c, (material, lip, 'dark'), mats=[2, 0, 0, 0, 0, 0, 1, 1, 1, 2, 2], squash=squash, n=44)
    # the back: bypass opening, the hot core and its cone
    lathe(name + '_core', [(length * 0.8, k * 0.8), (length * 0.8, k * 0.62), (length * 1.02, k * 0.56), (length * 1.22, k * 0.42), (length * 1.2, k * 0.36), (length * 1.1, k * 0.34)], c, ('dark', 'hot'), mats=[0, 1, 1, 1, 0], n=32)
    lathe(name + '_cone', [(length * 1.05, k * 0.27), (length * 1.25, k * 0.2), (length * 1.45, k * 0.02)], c, 'hot', n=20)
    # the fan
    M = Matrix.Translation(P(d + length * 0.24, x, z)); g = Merge(); n = 22; cc = P(d + length * 0.24, x, z)
    for i in range(n):
        a = i / n * math.tau; V = []
        for q in range(5):
            t = q / 4; rr = lerp(k * 0.24, k * 0.89, t); tw = lerp(0.35, 1.05, t); wd = lerp(k * 0.1, k * 0.17, t)
            er = Vector((math.cos(a), 0, math.sin(a))); et = Vector((-math.sin(a), 0, math.cos(a))); dirv = et * math.sin(tw) + Vector((0, 1, 0)) * math.cos(tw)
            sweep = 0.12 * k * math.sin(t * math.pi) 
            V += [cc + er * rr + dirv * wd + et * sweep, cc + er * rr - dirv * wd + et * sweep]
        g.add((V, [(2 * q, 2 * q + 1, 2 * q + 3, 2 * q + 2) for q in range(4)]), 'fan')
    V = []; F = []; m = 20
    for dd, rr in ((-0.3 * k / 0.33 * spinner * 1.6, 0.01), (-0.36 * k * 0.6, k * 0.12), (0, k * 0.26), (0.3 * k, k * 0.27)):
        for i in range(m): a = i / m * math.tau; V.append(cc + Vector((math.cos(a) * rr, -dd, math.sin(a) * rr)))
    for q in range(3):
        for i in range(m): F.append((q * m + i, q * m + (i + 1) % m, q * m + m + (i + 1) % m, q * m + m + i))
    g.add((V, F), 'dark')
    V = []; F = []
    for rr in (k * 0.2, k * 0.9):
        for i in range(m): a = i / m * math.tau; V.append(cc + Vector((math.cos(a) * rr, -0.35 * k, math.sin(a) * rr)))
    for i in range(m): F.append((i, (i + 1) % m, m + (i + 1) % m, m + i))
    g.add((V, F), 'dark')
    g.make('spin_' + name, matrix=M)
    empty('exhaust_' + name, P(d + length * 1.2, x, z))
    return o
def pylon(name, d0, d1, x, z0, z1, d2, d3, w, material='paint'):
    # from the engine's top (d0..d1 at height z0) up to the wing (d2..d3 at z1)
    V = []; n = 8
    for z, a, b, ww in ((z0, d0, d1, w), (lerp(z0, z1, 0.5), lerp(d0, d2, 0.45), lerp(d1, d3, 0.5), w), (z1, d2, d3, w)):
        for q in range(2 * n):
            t = q / n if q < n else 2 - q / n; s = 1 if q < n else -1
            V.append(P(lerp(a, b, t), x + s * ww * 0.5 * math.sin(math.pi * t ** 0.6), z))
    F = []
    for i in range(2):
        for q in range(2 * n): F.append((i * 2 * n + q, i * 2 * n + 2 * n + q, i * 2 * n + 2 * n + (q + 1) % (2 * n), i * 2 * n + (q + 1) % (2 * n)))
    return obj(name, V, F, material)
def light(name, p): return empty('light_' + name, p)
def prop(name, center, r, blades, chord, spin_r, spin_len, material='prop', pitch=0.5, spinner='accent', tip=None):
    M = Matrix.Translation(center); g = Merge()
    for i in range(blades):
        a = i / blades * math.tau; er = Vector((math.cos(a), 0, math.sin(a))); et = Vector((-math.sin(a), 0, math.cos(a))); V = []; F = []; N = 9
        for q in range(N):
            t = q / (N - 1); rr = lerp(spin_r * 0.7, r, t); w = chord * (0.45 + 0.75 * math.sin(math.pi * min(1, 0.12 + t * 0.82)) ** 0.8) * (0.35 if q == N - 1 else 1); tw = lerp(1.15, pitch * 0.6, t); dv = et * math.cos(tw) + Vector((0, 1, 0)) * math.sin(tw); nn = dv.cross(er) * chord * 0.13 * (1.2 - t)
            V += [center + er * rr + dv * w * 0.5, center + er * rr + nn, center + er * rr - dv * w * 0.5, center + er * rr - nn]
        for q in range(N - 1):
            for s in range(4): F.append((q * 4 + s, q * 4 + (s + 1) % 4, q * 4 + 4 + (s + 1) % 4, q * 4 + 4 + s))
        F.append((N * 4 - 4, N * 4 - 3, N * 4 - 2, N * 4 - 1))
        cutq = 7
        g.add((V, F[:cutq * 4]), material); 
        b = len(g.V) - len(V); mm = tip or material
        if mm not in g.names: g.names.append(mm)
        g.F += [tuple(i + b for i in f) for f in F[cutq * 4:]]; g.M += [g.names.index(mm)] * len(F[cutq * 4:])
    V = []; F = []; m = 24; pf = [(-spin_len, 0.01), (-spin_len * 0.93, spin_r * 0.25), (-spin_len * 0.7, spin_r * 0.6), (-spin_len * 0.3, spin_r * 0.92), (0.05, spin_r)]
    for dd, rr in pf:
        for i in range(m): a = i / m * math.tau; V.append(center + Vector((math.cos(a) * rr, -dd, math.sin(a) * rr)))
    for q in range(len(pf) - 1):
        for i in range(m): F.append((q * m + i, q * m + (i + 1) % m, q * m + m + (i + 1) % m, q * m + m + i))
    g.add((V, F), spinner)
    o = g.make('prop_' + name, matrix=M); o['r'] = r
    empty('exhaust_' + name, center + Vector((0, -1.5, -0.4)))
    return o
def flat(name, pts, thick, material, parent=None):  # a plate from an outline of points, with thickness along the normal
    n = (pts[1] - pts[0]).cross(pts[2] - pts[0]).normalized() * thick / 2; m = len(pts)
    V = [p + n for p in pts] + [p - n for p in pts]; F = [tuple(range(m)), tuple(range(m, 2 * m))[::-1]]
    for i in range(m): F.append((i, m + i, m + (i + 1) % m, (i + 1) % m))
    return obj(name, V, F, material, parent)

# ---------- finishing ----------
def fix_normals():
    import bmesh
    for o in bpy.data.objects:
        if o.type != 'MESH': continue
        bm = bmesh.new(); bm.from_mesh(o.data)
        if not o.name.startswith(('spin_', 'prop_')) or True:
            bmesh.ops.recalc_face_normals(bm, faces=[f for f in bm.faces])
        if o.name.startswith(('wing', 'swing', 'glove', 'tail', 'fin', 'dorsal', 'ventral', 'ctl_', 'pyl')):
            # these are made of separate open tubes, and Blender can turn such a piece inside out
            # (it's black in the game then): make every piece face away from its own middle
            left = set(bm.faces)
            while left:
                part = [left.pop()]
                for q in part:
                    for e in q.edges:
                        for g in e.link_faces:
                            if g in left: left.discard(g); part.append(g)
                area = sum(q.calc_area() for q in part) or 1; mid = sum((q.calc_center_median() * q.calc_area() for q in part), Vector()) / area
                if sum((q.calc_center_median() - mid).dot(q.normal) * q.calc_area() for q in part) < 0: bmesh.ops.reverse_faces(bm, faces=part)
        bm.to_mesh(o.data); bm.free()
def bake_ao(samples=24):
    # how much sky every point sees, kept as a colour on the points
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.device = 'CPU'
    w = sc.world or bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = 6
    bpy.ops.object.select_all(action='DESELECT'); objs = [o for o in bpy.data.objects if o.type == 'MESH']
    for o in objs:
        if 'AO' not in o.data.color_attributes:
            ca = o.data.color_attributes.new('AO', 'BYTE_COLOR', 'POINT'); 
        o.data.color_attributes.active_color = o.data.color_attributes['AO']; o.data.color_attributes.render_color_index = 0
        moving = o.name.startswith(('gear_', 'prop_', 'spin_'))
        o.hide_render = moving
        if moving:
            for c in o.data.color_attributes['AO'].data: c.color = (1, 1, 1, 1)
    st = [o for o in objs if not o.hide_render]
    for o in st: o.select_set(True)
    bpy.context.view_layer.objects.active = st[0]
    sc.render.bake.target = 'VERTEX_COLORS'
    bpy.ops.object.bake(type='AO')
    for o in st:
        for c in o.data.color_attributes['AO'].data:
            v = c.color[0]; v = 0.25 + 0.75 * min(1, v * 1.15); c.color = (v, v, v, 1)
    for o in objs: o.hide_render = False
def export(path):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_extras=True, export_yup=True, export_apply=False, export_normals=True, export_texcoords=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_materials='EXPORT', export_animations=False)
def preview(path, L, zmid=0):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 12; sc.cycles.use_denoising = True
    W, H = 900, 520; sc.render.resolution_x = W; sc.render.resolution_y = H; sc.render.film_transparent = False
    w = sc.world or bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.45, 0.6, 0.8, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.8
    s = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); s.data.energy = 3.5; s.rotation_euler = (0.7, 0.35, 0.4); sc.collection.objects.link(s)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'
    shots = [((0.75, 0.9, 0.35), L * 0.98), ((-0.8, -0.9, 0.5), L * 0.98), ((1, 0, 0), L * 1.08), ((0, 0, 1), L * 1.35), ((0, 1, 0), L * 1.1), ((0.6, 0.7, -0.5), L * 0.98)]
    pics = []
    mid = Vector((0, 0, zmid)); ys = [ (o.matrix_world @ Vector(c)).y for o in bpy.data.objects if o.type == 'MESH' for c in o.bound_box]; mid.y = (min(ys) + max(ys)) / 2
    for i, (v, sc_) in enumerate(shots):
        v = Vector(v).normalized(); cam.location = mid + v * L * 3; cam.data.clip_end = L * 10; cam.data.ortho_scale = sc_
        cam.rotation_euler = (-v).to_track_quat('-Z', 'Y').to_euler() if abs(v.z) < 0.99 else (0, 0, math.pi / 2)
        f = path + f'.{i}.png'; sc.render.filepath = f; sc.render.image_settings.file_format = 'PNG'; bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(f); a = np.empty(W * H * 4, dtype=np.float32); im.pixels.foreach_get(a); pics.append(a.reshape(H, W, 4)); os.remove(f)
    out = np.concatenate([np.concatenate(pics[4:6], 1), np.concatenate(pics[2:4], 1), np.concatenate(pics[0:2], 1)], 0)
    im = bpy.data.images.new('m', W * 2, H * 3); im.pixels.foreach_set(out.ravel()); im.filepath_raw = path; im.file_format = 'PNG'; im.save()
def tris(): return sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == 'MESH' for p in o.data.polygons)
