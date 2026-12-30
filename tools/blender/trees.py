# Makes the pictures of the trees: blender -b -P tools/blender/trees.py -- <out folder>
# Every tree is built from thousands of leaves, then photographed from the side and from the top.
# The game draws a tree as a few flat cards with these pictures on them (public/world/trees.webp):
# top two rows: from the side, bottom two rows: from above. 4 across, 512 pixels each.
import bpy, sys, math, random, os
from mathutils import Vector, Matrix, noise
import numpy as np
out = sys.argv[sys.argv.index('--') + 1]
S = 512
random.seed(5)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 40
scene.cycles.use_denoising = False
scene.render.film_transparent = True
scene.render.resolution_x = scene.render.resolution_y = S
scene.view_settings.view_transform = 'Standard'
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
w = bpy.data.worlds.new('w'); scene.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs[1].default_value = 0.95
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 1.1; sun.data.angle = 1.2
sun.rotation_euler = (0.35, 0.2, 0); scene.collection.objects.link(sun)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.type = 'ORTHO'; scene.collection.objects.link(cam); scene.camera = cam

def mat(name, col, rough=0.9):
    m = bpy.data.materials.new(name); m.use_nodes = True
    n = m.node_tree.nodes; b = n['Principled BSDF']; b.inputs['Roughness'].default_value = rough
    a = n.new('ShaderNodeVertexColor'); a.layer_name = 'Col'
    m.node_tree.links.new(a.outputs[0], b.inputs['Base Color'])
    return m
MAT = mat('leaf', None)

def build(verts, faces, cols, name):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces)
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    i = 0
    for f, c in zip(faces, cols):
        for _ in f: ca.data[i].color = (*c, 1); i += 1
    me.materials.append(MAT)
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); return o

class T:
    def __init__(s): s.v = []; s.f = []; s.c = []
    def leaf(s, p, d, up, l, wd, c):
        d = d.normalized(); side = d.cross(up)
        if side.length < 1e-3: side = d.cross(Vector((1, 0, 0)))
        side = side.normalized() * wd / 2; b = len(s.v)
        s.v += [p - side * 0.4, p + side * 0.4, p + d * l * 0.6 + side, p + d * l, p + d * l * 0.6 - side]
        s.f.append((b, b + 1, b + 2, b + 3, b + 4)); s.c.append(c)
    def limb(s, a, b, ra, rb, c, n=7):
        d = (b - a).normalized(); u = d.orthogonal().normalized(); w = d.cross(u); k = len(s.v)
        for p, r in ((a, ra), (b, rb)):
            for i in range(n): s.v.append(p + (u * math.cos(i / n * math.tau) + w * math.sin(i / n * math.tau)) * r)
        for i in range(n):
            j = (i + 1) % n; s.f.append((k + i, k + j, k + n + j, k + n + i)); s.c.append(c)
def rv(): 
    while True:
        v = Vector((random.uniform(-1, 1), random.uniform(-1, 1), random.uniform(-1, 1)))
        if 0.01 < v.length < 1: return v
def vary(c, k=0.25):
    f = 1 + random.uniform(-k, k); g = random.uniform(-0.12, 0.12); return (max(0, c[0] * (f + g)), max(0, c[1] * f), max(0, c[2] * (f - g)))
BARK = (0.10, 0.07, 0.05)

def conifer(col, h=1.0, wide=0.2, layers=34, droop=0.35, gap=0.1):
    t = T(); t.limb(Vector((0, 0, 0)), Vector((0, 0, h)), 0.018, 0.002, BARK)
    for i in range(layers):
        k = i / layers; z = h * (gap + (1 - gap) * k ** 0.92); r = wide * (1 - k) ** 0.85 * random.uniform(0.82, 1.12) + 0.008
        n = max(5, int(15 * (1 - k) + 5))
        for j in range(n):
            a = random.uniform(0, math.tau); rr = r * random.uniform(0.7, 1.05); d = Vector((math.cos(a), math.sin(a), -droop * (1 - k * 0.8) + 0.15))
            p0 = Vector((0, 0, z)); p1 = p0 + d * rr
            t.limb(p0, p1, 0.003, 0.001, BARK, 3)
            m = int(16 * rr / wide) + 6
            for q in range(m):
                u = (q + random.random()) / m; p = p0.lerp(p1, u ** 0.8); s = random.choice((-1, 1))
                out_ = (d.normalized() * 0.7 + Vector((-d.y, d.x, 0)) * s * 0.8 + Vector((0, 0, random.uniform(-0.55, 0.12))))
                light = 0.55 + 0.6 * u
                t.leaf(p, out_, Vector((0, 0, 1)) + rv() * 0.5, 0.05 * (0.6 + 0.6 * (1 - k)), 0.016, vary(tuple(c * light for c in col)))
    return t
def broad(col, blobs, trunk, r_leaf=0.034, n=9000, squash=0.85):
    t = T()
    for a, b, ra, rb in trunk: t.limb(Vector(a), Vector(b), ra, rb, BARK)
    tot = sum(b[3] ** 2 for b in blobs)
    for bx, by, bz, br in blobs:
        c = Vector((bx, by, bz))
        for i in range(int(n * br * br / tot)):
            d = rv().normalized(); bump = 1 + 0.28 * noise.noise(d * 2.3 + c * 9) + 0.12 * noise.noise(d * 6 + c * 5)
            rr = br * bump * random.uniform(0.72, 1.0) ** 0.5; p = c + Vector((d.x * rr, d.y * rr, d.z * rr * squash))
            light = 0.55 + 0.5 * max(0, d.z) + 0.12 * d.x
            t.leaf(p, d + rv() * 0.9, rv(), r_leaf * random.uniform(0.7, 1.2), r_leaf * 0.75, vary(tuple(q * light for q in col)))
    return t
def palm(col):
    t = T(); pts = [Vector((0.10 * (k / 10) ** 2, 0, 0.72 * k / 10)) for k in range(11)]
    for a, b in zip(pts, pts[1:]): t.limb(a, b, 0.017, 0.015, (0.22, 0.17, 0.12))
    top = pts[-1]
    for i in range(24):
        a = i / 24 * math.tau * 2.4; e = random.uniform(0.1, 1.0); L = random.uniform(0.3, 0.37); prev = top; d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
        for k in range(14):
            nx = prev + d * L / 14; d = (d + Vector((0, 0, -0.17))).normalized(); t.limb(prev, nx, 0.003, 0.002, (0.2, 0.22, 0.08), 3)
            side = d.cross(Vector((0, 0, 1))).normalized() if abs(d.z) < 0.99 else Vector((1, 0, 0))
            for s in (-1, 1):
                for q in range(3): t.leaf(prev.lerp(nx, q / 3), d * 0.6 + side * s + Vector((0, 0, -0.45)), Vector((0, 0, 1)), 0.085 * math.sin((k + 1.5) / 16 * math.pi) + 0.012, 0.012, vary(col))
            prev = nx
    return t
# (heights here are 1 = the whole tree)
species = [
    conifer((0.055, 0.12, 0.045), wide=0.19),
    conifer((0.07, 0.115, 0.06), wide=0.135, layers=40, droop=0.5, gap=0.06),
    broad((0.10, 0.17, 0.04), [(0, 0, 0.66, 0.26), (-0.17, 0.05, 0.55, 0.2), (0.18, -0.04, 0.56, 0.2), (0.03, 0.18, 0.55, 0.19), (0, -0.17, 0.53, 0.19), (0.07, 0, 0.8, 0.17)], [((0, 0, 0), (0, 0, 0.5), 0.035, 0.02), ((0, 0, 0.3), (-0.17, 0.05, 0.55), 0.015, 0.006), ((0, 0, 0.3), (0.18, -0.04, 0.55), 0.015, 0.006)]),
    broad((0.15, 0.20, 0.05), [(0, 0, 0.72, 0.2), (0.07, 0.03, 0.52, 0.17), (-0.08, -0.03, 0.56, 0.16), (0, 0, 0.88, 0.1), (0, 0.05, 0.38, 0.12)], [((0, 0, 0), (0, 0, 0.7), 0.022, 0.01)], r_leaf=0.026, n=8000, squash=1.05),
    palm((0.12, 0.20, 0.045)),
    broad((0.17, 0.17, 0.08), [(0, 0, 0.36, 0.22), (0.2, 0.06, 0.26, 0.17), (-0.2, 0, 0.24, 0.18), (0.02, -0.2, 0.22, 0.16)], [((0, 0, 0), (0, 0, 0.3), 0.03, 0.02)], n=3800, squash=0.62),
    broad((0.085, 0.16, 0.035), [(0, 0, 0.62, 0.24), (0.2, 0.1, 0.66, 0.2), (-0.2, -0.05, 0.7, 0.2), (0.0, -0.2, 0.68, 0.18), (0.0, 0.2, 0.7, 0.18), (0, 0, 0.8, 0.17)], [((0, 0, 0), (0, 0, 0.6), 0.03, 0.02)], r_leaf=0.045, n=7000, squash=0.6),
    broad((0.12, 0.15, 0.05), [(0, 0, 0.2, 0.2), (0.17, 0.05, 0.16, 0.16), (-0.18, 0.04, 0.15, 0.17), (0.05, -0.17, 0.15, 0.15)], [], n=4200, squash=0.8),
]
atlas = np.zeros((S * 4, S * 4, 4), dtype=np.float32)
for i, t in enumerate(species):
    o = build(t.v, t.f, t.c, f't{i}')
    for view in (0, 1):
        cam.data.ortho_scale = 1.02
        if view == 0: cam.location = (0, -5, 0.5); cam.rotation_euler = (math.pi / 2, 0, 0)
        else: cam.location = (0, 0, 5); cam.rotation_euler = (0, 0, 0)
        fp = os.path.join(out, f'tree_{i}_{view}.png'); scene.render.filepath = fp
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(fp); a = np.empty(S * S * 4, dtype=np.float32); im.pixels.foreach_get(a); a = a.reshape(S, S, 4)
        row = (i // 4) + view * 2; col = i % 4; y0 = (3 - row) * S
        # let the leaf colour bleed outwards under the see-through part, so the edges don't go dark
        rgb = a[..., :3].copy(); al = a[..., 3:4].copy(); acc = rgb * al; wt = al.copy()
        for _ in range(9):
            if _ < 9:
                acc2 = acc.copy(); wt2 = wt.copy(); st = 2 ** min(_, 6)
                for ax, sh in ((0, st), (0, -st), (1, st), (1, -st)): acc2 += np.roll(acc, sh, ax) * 0.5; wt2 += np.roll(wt, sh, ax) * 0.5
                acc, wt = acc2, wt2
        fill = acc / np.maximum(wt, 1e-6); a[..., :3] = np.where(al > 0.6, rgb, fill)
        atlas[y0:y0 + S, col * S:(col + 1) * S] = a
    o.hide_render = True
im = bpy.data.images.new('atlas', S * 4, S * 4, alpha=True); im.alpha_mode = 'CHANNEL_PACKED'; im.pixels.foreach_set(atlas.ravel()); im.filepath_raw = os.path.join(out, 'trees_atlas.png'); im.file_format = 'PNG'; im.save()
print('DONE')
