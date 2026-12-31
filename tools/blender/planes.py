# Builds the planes: blender -b -P tools/blender/planes.py -- <plane> <folder for the .glb> [preview.png]
# All of them are modelled from their real measurements (see planekit.py for how d, x and z work).
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from planekit import *
args = sys.argv[sys.argv.index('--') + 1:]
WHO, OUT = args[0], args[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
ROOT[0] = bpy.data.objects.new('plane', None); bpy.context.scene.collection.objects.link(ROOT[0])
INFO = {}

def airliner_wing(x_side, le, z, secs, **k): return wing('wing', secs, z0=z, **k)

def b737():
    CG[0] = 18.6; INFO.update(length=39.5, span=35.8)
    body('fuselage', [(0, -0.55, 0.02, 0.02, 0.02), (0.25, -0.5, 0.42, 0.36, 0.36), (0.9, -0.38, 0.86, 0.72, 0.8), (1.8, -0.22, 1.24, 1.12, 1.22), (2.7, -0.08, 1.5, 1.62, 1.55), (3.6, 0, 1.68, 1.9, 1.8), (5.2, 0, 1.84, 2.0, 1.98), (7, 0, 1.88, 2.0, 2.01), (24.5, 0, 1.88, 2.0, 2.01), (27.5, 0.08, 1.82, 1.92, 1.9), (31, 0.42, 1.48, 1.52, 1.5), (34.5, 0.86, 0.95, 1.0, 1.02), (37, 1.12, 0.48, 0.58, 0.6), (38.1, 1.22, 0.2, 0.28, 0.28)], length=38.1, step=0.55)
    body('fairing', [(11.3, -1.25, 0.6, 0.3, 0.55), (13.0, -1.3, 1.95, 0.7, 0.95, 2.4, 2.8), (17, -1.3, 2.2, 0.75, 1.0, 2.4, 3), (21, -1.3, 1.9, 0.65, 0.95, 2.4, 2.8), (23.6, -1.2, 0.5, 0.3, 0.6)], 'belly', step=0.7)
    S = [(0, 11.6, -1.3, 8.6, 0.135, 1.5), (1.9, 12.75, -1.15, 7.5, 0.13, 1.2), (5.9, 15.0, -0.75, 4.75, 0.115, 0.6), (17.1, 21.0, 0.42, 1.6, 0.1, -1.2)]
    wing('wing', S, ctl=[('flap1', 2.3, 5.4, 0.74), ('flap2', 6.0, 11.9, 0.74), ('aileron', 12.5, 16.2, 0.76)])
    wing('winglet', [(0, 21.0, 0.0, 1.62, 0.09, 0), (0.45, 21.5, 0.1, 1.3, 0.08, 0), (1.2, 22.05, 0.32, 1.0, 0.08, 0), (2.5, 23.0, 0.5, 0.55, 0.08, 0)], vertical=True, x0=17.08, z0=0.4, material='accent')
    wing('tail', [(0, 32.6, 0, 3.9, 0.1, 0), (0.7, 33.1, 0.08, 3.6, 0.1, 0), (7.17, 37.2, 0.85, 1.35, 0.09, 0)], ctl=[('elevator', 0.9, 6.8, 0.68)], z0=1.1, camber=0)
    wing('fin', [(0, 29.6, 0, 7.6, 0.1, 0), (0.55, 31.0, 0, 6.1, 0.1, 0), (6.9, 36.9, 0, 2.25, 0.09, 0)], ctl=[('rudder', 0.75, 6.6, 0.68)], vertical=True, both=False, z0=1.55, material='accent')
    wing('dorsal', [(0, 25.8, 0, 6.5, 0.05, 0), (0.9, 30.6, 0, 1.7, 0.06, 0)], vertical=True, both=False, z0=1.6, material='accent')
    for s, n in ((1, 'R'), (-1, 'L')):
        turbofan('eng_' + n, 11.0, s * 4.83, -1.95, 0.93, 3.5, squash=0.88); pylon('pyl_' + n, 11.9, 15.2, s * 4.83, -1.05, -0.78, 14.2, 18.6, 0.42)
        gear('main' + n, P(19.5, s * 2.86, -1.3), P(19.7, s * 2.86, -3.2), 0.56, 0.4, across=(-0.43, 0.43), leg=0.13, fold='s', door=(1.0, s * 0.62), brace=Vector((-s * 1.3, 0, 0)))
        light('nav' + n, P(22, s * 17.2, 0.45)); empty('tip_' + n, P(23.2, s * 17.6, 2.9))
        light('land' + n, P(12.9, s * 2.2, -1.1))
    gear('nose', P(4.0, 0, -1.6), P(4.1, 0, -3.42), 0.34, 0.2, across=(-0.2, 0.2), leg=0.08, fold='f', door=None)
    empty('eye', P(2.5, 0, 1.05)); light('beacon', P(16, 0, 2.05)); light('tail', P(38.1, 0, 1.2))

def b787():
    CG[0] = 29.8; INFO.update(length=62.8, span=60.1)
    body('fuselage', [(0, -0.9, 0.02, 0.02, 0.02), (0.35, -0.85, 0.75, 0.62, 0.62), (1.4, -0.62, 1.5, 1.35, 1.35), (3.0, -0.35, 2.12, 2.2, 2.0), (5.0, -0.1, 2.56, 2.8, 2.55), (7.5, 0, 2.8, 2.97, 2.9), (10, 0, 2.885, 2.97, 2.97), (40, 0, 2.885, 2.97, 2.97), (45, 0.15, 2.75, 2.82, 2.78), (51, 0.75, 2.1, 2.15, 2.05), (56.5, 1.4, 1.2, 1.3, 1.25), (60, 1.75, 0.6, 0.72, 0.72), (61.8, 1.9, 0.16, 0.3, 0.3)], length=61.8, step=0.8, n=52)
    body('fairing', [(16.5, -1.9, 0.8, 0.4, 0.8), (20, -2.0, 2.9, 1.0, 1.35, 2.4, 2.8), (28, -2.0, 3.2, 1.1, 1.45, 2.4, 3), (35, -1.95, 2.8, 1.0, 1.35, 2.4, 2.8), (39.5, -1.8, 0.7, 0.4, 0.8)], 'belly', step=1)
    S = [(0, 16.9, -1.9, 14.2, 0.13, 2), (2.9, 19.2, -1.6, 12.3, 0.13, 1.6), (9.6, 24.2, -0.9, 7.6, 0.115, 0.7), (18, 30.1, 0.15, 5.0, 0.1, 0), (25.5, 35.4, 1.5, 3.1, 0.095, -1), (28.2, 37.9, 2.2, 1.9, 0.09, -1.5), (30.05, 40.9, 2.85, 0.45, 0.09, -2)]
    wing('wing', S, ctl=[('flap1', 3.2, 8.9, 0.76), ('flap2', 10.2, 18.5, 0.76), ('aileron', 19.5, 25.2, 0.76)])
    wing('tail', [(0, 52.6, 0, 6.6, 0.1, 0), (1.0, 53.4, 0.1, 6.0, 0.1, 0), (9.9, 60.2, 1.05, 1.9, 0.09, 0)], ctl=[('elevator', 1.3, 9.4, 0.7)], z0=1.3, camber=0)
    wing('fin', [(0, 47.2, 0, 11.4, 0.1, 0), (0.9, 49.8, 0, 9.0, 0.1, 0), (8.9, 57.8, 0, 3.2, 0.09, 0), (9.6, 58.9, 0, 2.2, 0.08, 0)], ctl=[('rudder', 1.1, 8.8, 0.7)], vertical=True, both=False, z0=2.3, material='accent')
    for s, n in ((1, 'R'), (-1, 'L')):
        turbofan('eng_' + n, 17.4, s * 9.85, -2.95, 1.55, 5.3, serrated=True); pylon('pyl_' + n, 18.6, 23.5, s * 9.85, -1.35, -1.05, 23.2, 29.5, 0.62)
        gear('main' + n, P(31.6, s * 4.9, -1.6), P(31.8, s * 4.9, -4.55), 0.68, 0.5, axles=(0.73, -0.73), across=(-0.62, 0.62), leg=0.2, fold='s', door=(1.9, s * 0.95), brace=Vector((-s * 2.2, 0, 0)))
        light('nav' + n, P(38.5, s * 28.8, 2.45)); empty('tip_' + n, P(41.2, s * 30.0, 2.85)); light('land' + n, P(19.6, s * 3.2, -1.5))
    gear('nose', P(5.9, 0, -2.3), P(6.0, 0, -4.72), 0.51, 0.35, across=(-0.36, 0.36), leg=0.13)
    empty('eye', P(3.6, 0, 1.35)); light('beacon', P(26, 0, 3.0)); light('tail', P(61.8, 0, 1.9))

def b747():
    CG[0] = 32.0; INFO.update(length=70.66, span=64.4)
    body('fuselage', [(0, -0.9, 0.02, 0.02, 0.02), (0.4, -0.85, 0.85, 0.85, 0.7), (1.5, -0.65, 1.7, 2.0, 1.5), (3.2, -0.35, 2.4, 3.5, 2.2), (5.0, -0.12, 2.85, 4.35, 2.75), (7.2, 0, 3.12, 4.68, 3.1, 1.75), (10, 0, 3.25, 4.75, 3.25, 1.72), (19.5, 0, 3.25, 4.75, 3.25, 1.72), (24.5, 0, 3.25, 4.2, 3.25, 1.85), (29.5, 0, 3.25, 3.4, 3.25, 2), (33, 0, 3.25, 3.25, 3.25), (47, 0, 3.25, 3.25, 3.25), (52, 0.2, 3.05, 3.05, 3.0), (58, 0.85, 2.35, 2.35, 2.3), (63.5, 1.5, 1.4, 1.5, 1.45), (67, 1.9, 0.75, 0.85, 0.85), (68.6, 2.1, 0.25, 0.4, 0.4)], length=68.6, step=0.8, n=56)
    body('fairing', [(16.5, -2.2, 0.9, 0.4, 0.9), (20.5, -2.25, 3.2, 1.0, 1.4, 2.4, 2.8), (29, -2.25, 3.6, 1.1, 1.5, 2.4, 3), (38, -2.2, 3.2, 1.0, 1.4, 2.4, 2.8), (43.5, -2.1, 0.8, 0.4, 0.9)], 'belly', step=1.1)
    S = [(0, 17.4, -2.3, 19.2, 0.13, 2), (3.3, 20.6, -1.95, 15.9, 0.13, 1.7), (12.2, 29.0, -0.85, 9.7, 0.105, 0.6), (31.0, 45.6, 1.7, 4.0, 0.085, -1.5)]
    wing('wing', S, ctl=[('flap1', 3.6, 10.4, 0.76), ('aileron2', 10.7, 13.2, 0.76), ('flap2', 13.5, 21.5, 0.76), ('aileron', 22.4, 30.2, 0.78)])
    wing('winglet', [(0, 45.7, 0, 3.9, 0.08, 0), (1.95, 47.9, 0.75, 1.5, 0.07, 0)], vertical=True, x0=31.0, z0=1.7, material='accent', cant=8)
    wing('tail', [(0, 57.0, 0, 9.6, 0.1, 0), (1.2, 58.2, 0.12, 8.8, 0.1, 0), (11.1, 67.6, 1.4, 2.6, 0.09, 0)], ctl=[('elevator', 1.6, 10.6, 0.71)], z0=1.6, camber=0)
    wing('fin', [(0, 50.6, 0, 15.6, 0.1, 0), (1.0, 53.2, 0, 13.0, 0.1, 0), (10.4, 64.6, 0, 4.4, 0.09, 0)], ctl=[('rudder', 1.3, 10.0, 0.7)], vertical=True, both=False, z0=2.9, material='accent')
    for s, n in ((1, 'R'), (-1, 'L')):
        turbofan('eng1_' + n, 23.0, s * 11.7, -3.15, 1.28, 5.6, spinner=0.3); pylon('pyl1_' + n, 24.4, 29.5, s * 11.7, -1.85, -1.1, 28.4, 35, 0.55)
        turbofan('eng2_' + n, 32.2, s * 20.8, -2.0, 1.28, 5.6, spinner=0.3); pylon('pyl2_' + n, 33.6, 38.5, s * 20.8, -0.7, 0.15, 37.0, 42.5, 0.5)
        gear('wing' + n, P(32.3, s * 5.5, -1.9), P(32.5, s * 5.5, -4.9), 0.62, 0.45, axles=(0.73, -0.73), across=(-0.56, 0.56), leg=0.19, fold='s', door=(1.9, s * 0.95), brace=Vector((-s * 2, 0, 0)))
        gear('body' + n, P(35.4, s * 1.9, -2.6), P(35.6, s * 1.9, -4.9), 0.62, 0.45, axles=(0.73, -0.73), across=(-0.56, 0.56), leg=0.19, fold='f')
        light('nav' + n, P(47, s * 31.3, 1.9)); empty('tip_' + n, P(49.4, s * 32.0, 3.6)); light('land' + n, P(21.0, s * 3.6, -1.9))
    gear('nose', P(7.6, 0, -2.4), P(7.7, 0, -5.0), 0.6, 0.42, across=(-0.45, 0.45), leg=0.16)
    empty('eye', P(5.0, 0, 3.55)); light('beacon', P(22, 0, 4.75)); light('tail', P(68.6, 0, 2.1))

def an225():
    CG[0] = 41.5; INFO.update(length=84.0, span=88.4)
    # a huge pear-shaped body: widest low down around the cargo hold, narrow at the top where the
    # cockpit sits. The nose tip is low, with a long slope up to the small cockpit windows, and the
    # belly sweeps up to the tail
    HULL = [(0, -1.95, 0.04, 0.04, 0.04, 2, -1.9, 0.03, 0.03), (0.12, -1.95, 0.75, 0.6, 0.62, 2, -1.85, 0.5, 0.6), (0.5, -1.92, 1.6, 1.2, 1.25, 2.05, -1.6, 1.0, 1.1), (1.3, -1.82, 2.55, 1.8, 1.92, 2.15, -1.1, 1.5, 1.5), (2.6, -1.62, 3.42, 2.3, 2.52, 2.3, -0.25, 1.85, 1.72),
            (4.2, -1.42, 4.05, 2.8, 2.98, 2.45, 0.75, 2.05, 1.85), (5.8, -1.26, 4.42, 3.1, 3.32, 2.6, 1.65, 2.12, 1.95), (6.5, -1.21, 4.53, 3.2, 3.44, 2.65, 2.02, 2.14, 2.05), (7.6, -1.14, 4.66, 3.35, 3.58, 2.72, 2.6, 2.16, 2.3), (9.2, -1.06, 4.77, 3.5, 3.72, 2.8, 2.86, 2.28, 2.36), (13, -1.0, 4.86, 3.6, 3.85, 2.9, 2.7, 2.6, 2.6),
            (50, -1.0, 4.86, 3.6, 3.85, 2.9, 2.7, 2.6, 2.6), (56, -0.45, 4.65, 3.4, 3.72, 2.75, 2.75, 2.55, 2.55), (63, 0.75, 3.85, 2.9, 3.05, 2.45, 2.95, 2.3, 2.27), (70, 2.0, 2.7, 2.2, 2.25, 2.2, 3.2, 1.85, 1.85), (76, 3.0, 1.45, 1.4, 1.5, 2, 3.5, 1.15, 1.25), (79.2, 3.5, 0.33, 0.42, 0.45, 2, 3.58, 0.28, 0.38)]
    body('fuselage', HULL, length=79.2, step=0.75, n=68, zr=(-4.873, 5.46), section=pear)
    # the cockpit: two windows in front and two smaller ones on each side
    for s in (1, -1):
        for k, q in enumerate(((('x', 0.05, 3.78), ('x', 0.96, 3.7), ('x', 0.88, 4.42), ('x', 0.05, 4.52)), (('x', 1.06, 3.68), ('x', 1.62, 3.5), ('x', 1.44, 4.14), ('x', 0.98, 4.4)), (('d', 7.35, 3.46), ('d', 8.15, 3.5), ('d', 8.15, 3.95), ('d', 7.5, 4.02)))):
            pane(f'window{k}_{"R" if s > 0 else "L"}', HULL, q, s)
    # where the space shuttle Buran was carried: two fairings on top of the wing's middle
    for s in (1, -1): body('knob' + ('R' if s > 0 else 'L'), [(26.6, 5.75, 0.06, 0.06, 0.5), (27.4, 5.85, 0.52, 0.62, 0.9), (28.6, 5.9, 0.66, 0.78, 1.0), (30.4, 5.9, 0.6, 0.66, 1.0), (33.2, 5.8, 0.06, 0.06, 0.6)], 'skin', step=0.35, n=22, xoff=s * 2.55)
    body('sponsons', [(28, -3.2, 0.6, 0.5, 0.8, 2, 2), (33.5, -3.2, 5.4, 1.6, 1.8, 2.1, 3), (40, -3.2, 5.85, 1.9, 1.95, 2.1, 3.3), (52, -3.2, 5.85, 1.9, 1.95, 2.1, 3.3), (58, -3.0, 5.0, 1.5, 1.7, 2.1, 3), (64.5, -2.3, 0.6, 0.4, 0.7, 2, 2)], 'skin', step=1.2)
    body('hump', [(17.5, 4.3, 0.5, 0.3, 0.7), (23, 4.5, 3.0, 1.05, 1.5, 2.1, 2), (29, 4.6, 4.1, 1.7, 1.8, 2.1, 2), (38, 4.6, 4.1, 1.85, 1.9, 2.1, 2), (48, 4.6, 3.4, 1.4, 1.7, 2.1, 2), (60, 4.3, 0.6, 0.3, 0.9)], 'skin', step=1.2, length=79.2, zr=(-4.873, 5.46))
    S = [(0, 25.4, 4.85, 20.0, 0.13, 2.5), (4.3, 27.9, 4.75, 18.0, 0.13, 2.3), (13.5, 33.6, 4.1, 13.3, 0.12, 1.4), (22, 39.0, 3.3, 10.1, 0.11, 0.6), (43.2, 53.6, 1.25, 4.7, 0.1, -1.5), (44.2, 55.0, 1.15, 3.0, 0.08, -1.5)]
    wing('wing', S, ctl=[('flap1', 5.2, 13.2, 0.76), ('flap2', 13.6, 22.0, 0.76), ('flap3', 22.4, 31.5, 0.77), ('aileron', 32.2, 42.6, 0.78)])
    wing('tail', [(0, 66.8, 0, 10.6, 0.11, 0), (2.4, 68.2, 0.2, 9.8, 0.11, 0), (15.9, 75.4, 1.35, 5.8, 0.1, 0)], ctl=[('elevator', 2.7, 15.2, 0.7)], z0=3.3, camber=0)
    # the two fins: a third of them hangs below the tailplane
    wing('fin', [(-3.7, 75.6, 0, 5.2, 0.07, 0), (-2.9, 74.6, 0, 7.0, 0.09, 0), (0, 73.4, 0, 8.8, 0.1, 0), (2.8, 74.8, 0, 8.1, 0.1, 0), (6.9, 78.8, 0, 4.8, 0.09, 0)], ctl=[('rudder', -2.7, 6.5, 0.68)], vertical=True, x0=16.1, z0=4.65, cant=-4, material='accent')
    for s, n in ((1, 'R'), (-1, 'L')):
        for k, (x, d, z) in enumerate(((12.9, 25.8, 0.85), (20.9, 31.2, 0.25), (28.9, 36.8, -0.4))):
            turbofan(f'eng{k + 1}_{n}', d, s * x, z, 1.5, 6.0); wz = np.interp(x, [4.3, 13.5, 22, 43.2], [4.75, 4.1, 3.3, 1.25])
            pylon(f'pyl{k + 1}_{n}', d + 1.4, d + 6.4, s * x, z + 1.5, wz - 0.4, d + 7.9, d + 12.6, 0.66)
        for x, d, l in ((8.8, 44.6, 6.4), (17.6, 44.2, 5.2), (24.6, 46.0, 4.4), (31.4, 48.6, 3.8)):  # the rails the flaps run on
            wz = np.interp(x, [4.3, 13.5, 22, 43.2], [4.75, 4.1, 3.3, 1.25]); body(f'rail{int(x)}_{n}', [(d - l * 0.55, wz - 0.75, 0.05, 0.05, 0.05), (d - l * 0.2, wz - 0.85, 0.3, 0.45, 0.42), (d + l * 0.2, wz - 0.85, 0.28, 0.4, 0.38), (d + l * 0.5, wz - 0.7, 0.04, 0.05, 0.05)], 'paint', step=0.6, n=14, xoff=s * x)
        g = Merge(); top = P(43.5, s * 4.7, -4.0)
        for k in range(7):
            c = P(38.2 + k * 1.75, s * 4.7, -6.1); g.add(rod('', c + Vector((0, 0, 1.9)), c, 0.2), 'strut'); g.add(rod('', c + Vector((-0.55, 0, 0)), c + Vector((0.55, 0, 0)), 0.1), 'strut')
            g.add(rod('', c + Vector((0, 0.7, 1.5)), c, 0.09), 'metal')
            for x in (-0.46, 0.46):
                t, h = ringwheel(c + Vector((x, 0, 0)), 0.68, 0.56); g.add(t, 'tire'); g.add(h, 'strut')
        g.make(f'gear_u_main{n}', matrix=Matrix.Translation(top))
        gear('nose' + n, P(11.0, s * 1.3, -3.9), P(11.1, s * 1.3, -6.18), 0.6, 0.46, across=(-0.4, 0.4), leg=0.18, fold='f')
        light('nav' + n, P(56, s * 44.2, 1.2)); empty('tip_' + n, P(57.4, s * 44.2, 1.2)); light('land' + n, P(28.6, s * 5.0, 4.2))
    empty('eye', P(7.7, 0, 3.75)); light('beacon', P(36, 0, 6.5)); light('tail', P(79.2, 0, 3.5))

def concorde():
    CG[0] = 34.5; INFO.update(length=61.66, span=25.6)
    body('fuselage', [(0, -0.62, 0.02, 0.02, 0.02), (0.8, -0.58, 0.17, 0.16, 0.16), (3.2, -0.42, 0.55, 0.5, 0.5), (5.8, -0.25, 0.92, 0.86, 0.9), (7.4, -0.14, 1.08, 1.3, 1.12), (9.0, -0.05, 1.26, 1.52, 1.35), (12, 0, 1.4, 1.62, 1.58), (16, 0, 1.44, 1.66, 1.66), (43, 0, 1.44, 1.66, 1.66), (48, 0.1, 1.38, 1.52, 1.55), (54, 0.45, 1.0, 1.02, 1.15), (59, 0.85, 0.42, 0.45, 0.6), (61.66, 1.05, 0.03, 0.04, 0.06)], length=61.66, step=0.7, n=44)
    # the curved "ogee" wing: a gentle start along the body, sweeping out to the straight outer part
    te = lambda x: 52.4 + 0.4 * max(0, (x - 7) / 5.8)
    le = [(1.0, 14.0), (1.6, 18.0), (2.2, 22.0), (3.0, 26.3), (4.0, 30.2), (5.2, 33.6), (6.6, 36.8), (8.2, 40.0), (9.8, 43.1), (11.2, 46.2), (12.2, 49.0), (12.8, 51.4)]
    S = [(0, 13.0, -1.0, te(0) - 13.0, 0.022, 0)] + [(x, d, -1.0 - 0.015 * x, te(x) - d, 0.03 if x < 9 else 0.03, 0) for x, d in le]
    wing('wing', S, ctl=[('elevon1', 1.8, 3.9, 0.93), ('elevon2', 7.4, 9.6, 0.85), ('elevon3', 9.8, 12.2, 0.72)], camber=0.004, n=12)
    wing('fin', [(0, 44.6, 0, 15.2, 0.035, 0), (1.4, 47.8, 0, 11.6, 0.035, 0), (5.7, 54.2, 0, 4.9, 0.03, 0), (6.1, 55.2, 0, 3.6, 0.03, 0)], ctl=[('rudder', 0.9, 5.6, 0.76)], vertical=True, both=False, z0=1.2, material='accent')
    for s, n in ((1, 'R'), (-1, 'L')):
        # two engines side by side in one box, with sharp square intakes and round nozzles
        x0, x1 = 3.95, 6.85; V = []; F = []; M = []
        prof = [(35.2, -1.2, -2.55), (40, -1.2, -2.98), (47, -1.2, -2.98), (52.6, -1.2, -2.75), (54.2, -1.3, -2.6)]
        for d, zt, zb in prof:
            r = 0.02 if d < 36 else 0.18
            V += [P(d, s * x0, zt), P(d, s * x0, zb + r), P(d, s * (x0 + r), zb), P(d, s * (x1 - r), zb), P(d, s * x1, zb + r), P(d, s * x1, zt)]
        for i in range(len(prof) - 1):
            for k in range(5): F.append((i * 6 + k, i * 6 + k + 1, i * 6 + 7 + k, i * 6 + 6 + k)); M.append(0)
        F.append((0, 1, 2, 3, 4, 5)); M.append(1); F.append((24, 25, 26, 27, 28, 29)); M.append(1)
        obj('box_' + n, V, F, ('paint', 'dark'), face_mats=M, sharp=30)
        obj('split_' + n, *slab(P(34.9, s * 5.4, -1.2), P(37, s * 5.4, -1.2), P(37, s * 5.4, -2.7), P(34.9, s * 5.4, -2.5), 0.12), 'metal')
        for k, x in enumerate((4.68, 6.12)):
            lathe(f'noz{k}_{n}', [(0, 0.66), (1.1, 0.66), (1.75, 0.58), (1.72, 0.52), (0.9, 0.5), (0.5, 0.05)], P(53.4, s * x, -1.98), ('metal', 'hot'), mats=[0, 0, 0, 1, 1], n=28)
            empty(f'exhaust_{k}{n}', P(55.1, s * x, -1.98))
        gear('main' + n, P(35.8, s * 3.86, -1.2), P(36.0, s * 3.86, -4.75), 0.6, 0.42, axles=(0.7, -0.7), across=(-0.34, 0.34), leg=0.17, fold='s', door=(1.3, s * 0.65), brace=Vector((-s * 1.8, 0, 0)))
        light('nav' + n, P(51, s * 12.6, -1.15)); empty('tip_' + n, P(52.6, s * 12.8, -1.2)); light('land' + n, P(18, s * 1.7, -0.95))
    gear('nose', P(17.7, 0, -1.3), P(17.9, 0, -4.95), 0.4, 0.28, across=(-0.27, 0.27), leg=0.13)
    empty('eye', P(7.9, 0, 0.75)); light('beacon', P(30, 0, 1.7)); light('tail', P(61.6, 0, 1.05))

def sr71():
    CG[0] = 19.5; INFO.update(length=32.74, span=16.94)
    # the body is round on top of thin edges ("chines") running from the nose into the wing
    body('fuselage', [(1.4, 0, 0.02, 0.02, 0.02), (2.4, 0, 0.45, 0.22, 0.2, 1.3, 1.2), (4.5, 0, 1.0, 0.52, 0.42, 1.25, 1.1), (7, 0, 1.45, 0.82, 0.62, 1.15, 1.0), (9, 0, 1.68, 0.98, 0.75, 1.05, 0.95), (12, 0, 1.85, 0.98, 0.82, 1.0, 0.95), (16, 0, 1.95, 0.9, 0.82, 1.0, 0.95), (20, 0, 1.95, 0.84, 0.8, 1.0, 0.95), (25, 0, 1.75, 0.72, 0.65, 1.0, 1.0), (29.5, 0, 0.9, 0.42, 0.4, 1.2, 1.2), (32.7, 0.02, 0.05, 0.08, 0.08)], length=32.7, step=0.45, n=56, sharp=50)
    rod_v = rod('', P(1.45, 0, 0), P(0, 0, 0), 0.05, r2=0.015); obj('pitot', *rod_v, 'dark')
    wing('wing', [(0, 11.5, 0, 17.2, 0.03, 0), (1.9, 16.2, 0, 12.6, 0.032, 0), (3.9, 18.6, 0, 9.9, 0.034, 0), (6.2, 21.2, 0.0, 7.0, 0.035, 0), (8.2, 24.6, -0.03, 3.1, 0.035, 0), (8.47, 25.4, -0.04, 2.1, 0.03, 0)], ctl=[('elevon1', 1.6, 4.2, 0.86), ('elevon2', 6.6, 8.1, 0.62)], camber=0)
    for s, n in ((1, 'R'), (-1, 'L')):
        c = P(14.2, s * 5.32, 0.05)
        lathe('nac_' + n, [(13.3, 0.62), (13.5, 0.7), (11.5, 0.86), (8, 0.92), (4, 0.92), (1.2, 0.86), (0, 0.76), (0.1, 0.72), (2.4, 0.74)], c, ('skin', 'metal', 'dark'), mats=[2, 1, 0, 0, 0, 0, 1, 2], n=36)
        lathe('spike_' + n, [(-2.1, 0.01), (0, 0.38), (0.9, 0.52), (1.5, 0.46), (2.4, 0.42)], c, 'dark', n=28)
        lathe('noz_' + n, [(13.35, 0.66), (14.2, 0.55), (14.15, 0.5), (12.4, 0.52), (12.3, 0.02)], c, ('metal', 'hot'), mats=[0, 0, 1, 1], n=28)
        empty('exhaust_' + n, P(28.4, s * 5.32, 0.05))
        # the fins lean inwards; the whole fin turns
        V = []; k = math.radians(-15); secs = [(0.6, 21.9, 5.9, 0.05), (3.3, 25.0, 2.9, 0.045)]
        for x, d, ch, t in secs:
            up, lo = foil(18, t, 0)
            for q, h in list(reversed(cut(up, 0, 1, 8))) + cut(lo, 0, 1, 8)[1:]: V.append(P(d + ch * q, s * (5.32 + x * math.sin(k) + h * ch), 0.05 + x * math.cos(k)))
        m = 17; F = [(j, (j + 1) % m, m + (j + 1) % m, m + j) for j in range(m)] + [tuple(range(m, 2 * m))]
        ax = Vector((s * math.sin(k), 0, math.cos(k))); fw = Vector((0, 1, 0)); Mx = Matrix((ax, fw, ax.cross(fw))).transposed().to_4x4(); Mx.translation = P(24.6, s * 5.32, 0.6)
        obj('ctl_rudder_' + n, V, F, 'accent', matrix=Mx)
        gear('main' + n, P(20.6, s * 2.55, -0.25), P(20.7, s * 2.55, -2.35), 0.35, 0.24, across=(-0.36, 0, 0.36), leg=0.11, fold='s', door=(0.8, s * 0.55))
        light('nav' + n, P(26.2, s * 8.4, 0)); empty('tip_' + n, P(27.4, s * 8.45, 0)); light('land' + n, P(8.3, s * 0.2, -0.9))
    body('canopy', [(5.0, 0.42, 0.05, 0.05, 0.1), (5.9, 0.5, 0.42, 0.4, 0.2, 1.8), (6.9, 0.56, 0.5, 0.52, 0.2, 1.8), (8.6, 0.58, 0.5, 0.5, 0.2, 1.8), (10.2, 0.6, 0.38, 0.38, 0.2, 1.9), (12.5, 0.62, 0.12, 0.16, 0.1)], ('glass', 'skin'), step=0.3, n=32, fmat=lambda c: 0 if (5.35 < CG[0] - c.y < 7.0 or 7.4 < CG[0] - c.y < 8.7) and c.z > 0.62 else 1, sharp=60)
    gear('nose', P(8.3, 0, -0.5), P(8.4, 0, -2.4), 0.32, 0.2, across=(-0.2, 0.2), leg=0.09, fold='f')
    empty('eye', P(6.55, 0, 0.9)); light('beacon', P(16, 0, 0.95)); light('tail', P(32.4, 0, 0.05))

def f22():
    CG[0] = 11.3; INFO.update(length=18.92, span=13.56)
    body('fuselage', [(0, -0.1, 0.02, 0.02, 0.02), (0.5, -0.09, 0.3, 0.17, 0.15, 1.35, 1.25), (1.6, -0.04, 0.68, 0.42, 0.36, 1.35, 1.2), (3.0, 0, 0.98, 0.62, 0.56, 1.35, 1.2), (4.6, 0.02, 1.2, 0.72, 0.68, 1.35, 1.25), (6.4, 0.02, 1.55, 0.76, 0.78, 1.4, 1.5), (8.5, 0.02, 2.05, 0.8, 0.88, 1.5, 2.2), (12, 0, 2.15, 0.74, 0.88, 1.8, 2.6), (15, 0, 2.0, 0.62, 0.7, 2.2, 2.6), (16.6, 0, 1.75, 0.5, 0.5, 2.6, 2.6)], step=0.35, n=56, sharp=45, length=18.9)
    S = [(1.4, 6.9, 0.02, 9.0, 0.045, 0), (2.05, 8.0, 0.02, 7.05, 0.048, 0), (6.6, 12.1, -0.2, 1.62, 0.04, 0), (6.78, 12.45, -0.2, 1.1, 0.035, 0)]
    wing('wing', S, ctl=[('flap1', 2.35, 4.3, 0.78), ('aileron', 4.4, 6.4, 0.74)], camber=0.004)
    alltail('stab', [(0, 14.5, 0, 3.6), (2.1, 16.25, -0.02, 2.45), (2.45, 16.8, -0.02, 1.4)], 16.4, 1.97, -0.05)
    for s, n in ((1, 'R'), (-1, 'L')):
        # square intakes beside the cockpit, with the box running back into the body
        V = []; F = []; M = []
        prof = [(5.35, 1.02, 1.95, 0.4, -0.72), (6.1, 1.0, 2.0, 0.42, -0.82), (8.0, 0.9, 2.1, 0.3, -0.88), (10.5, 0.7, 2.1, 0.1, -0.88)]
        for i, (d, xi, xo, zt, zb) in enumerate(prof):
            V += [P(d + (0.45 if i == 0 else 0), s * xi, zt), P(d, s * (xo - 0.05), zt - 0.1), P(d + (0.35 if i == 0 else 0), s * (xo - 0.22), zb), P(d + (0.75 if i == 0 else 0), s * (xi + 0.12), zb)]
        for i in range(3):
            for k in range(4): F.append((i * 4 + k, i * 4 + (k + 1) % 4, i * 4 + 4 + (k + 1) % 4, i * 4 + 4 + k)); M.append(0)
        obj('intake_' + n, V, F, ('skin', 'dark'), face_mats=M, sharp=25)
        q = 0.07; a = [P(6.0, s * (1.02 + q), 0.4 - q), P(5.6, s * (1.9 - q), 0.3 - q), P(5.95, s * (1.73 - q), -0.72 + q), P(6.35, s * (1.14 + q), -0.72 + q)]; obj('hole_' + n, a, [(0, 1, 2, 3)], 'dark')
        # flat nozzles
        V = []; F = []; M = []
        for d, zt, zb, xi, xo in ((16.4, 0.47, -0.47, 0.12, 1.55), (17.75, 0.2, -0.2, 0.16, 1.45)): V += [P(d, s * xi, zt), P(d, s * xo, zt), P(d, s * xo, zb), P(d, s * xi, zb)]
        F = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]; obj('noz_' + n, V, F, 'metal', sharp=20)
        obj('nozin_' + n, [P(17.3, s * 0.17, 0.17), P(17.3, s * 1.42, 0.17), P(17.3, s * 1.42, -0.17), P(17.3, s * 0.17, -0.17)], [(0, 1, 2, 3)], 'hot')
        empty('exhaust_' + n, P(17.7, s * 0.8, 0))
        obj('boom_' + n, *slab(P(13.2, s * 1.45, 0.02), P(17.9, s * 1.52, 0), P(17.9, s * 1.98, 0), P(13.2, s * 2.12, 0.02), 0.42), 'paint')
        gear('main' + n, P(12.4, s * 1.55, -0.6), P(12.5, s * 1.62, -1.72), 0.46, 0.3, across=(0,), leg=0.09, fold='s', door=(0.9, s * 0.3))
        light('nav' + n, P(12.9, s * 6.75, -0.2)); empty('tip_' + n, P(13.6, s * 6.78, -0.2)); light('land' + n, P(5.5, s * 0.1, -0.8))
    obj('beaver', *slab(P(15.6, -0.3, 0), P(17.5, -0.14, 0), P(17.5, 0.14, 0), P(15.6, 0.3, 0), 0.62), 'paint')
    wing('fin', [(0, 11.9, 0, 4.9, 0.045, 0), (2.75, 14.5, 0, 1.75, 0.04, 0), (3.0, 15.0, 0, 1.0, 0.035, 0)], ctl=[('rudder', 0.25, 2.55, 0.7)], vertical=True, x0=1.55, z0=0.4, cant=28)
    body('canopy', [(2.55, 0.42, 0.04, 0.04, 0.1), (3.3, 0.5, 0.36, 0.34, 0.25), (4.3, 0.56, 0.5, 0.58, 0.25), (5.3, 0.58, 0.52, 0.6, 0.25), (6.4, 0.6, 0.44, 0.42, 0.25), (7.8, 0.62, 0.15, 0.15, 0.15)], ('glass', 'skin'), step=0.25, n=32, fmat=lambda c: 0 if CG[0] - c.y < 6.5 else 1, sharp=70)
    gear('nose', P(5.6, 0, -0.55), P(5.7, 0, -1.82), 0.3, 0.2, across=(0,), leg=0.07, fold='f')
    empty('eye', P(4.35, 0, 0.92)); light('beacon', P(9, 0, 0.85)); light('tail', P(17.8, 1.9, 0))

def f16():
    CG[0] = 9.4; INFO.update(length=15.06, span=9.96)
    body('fuselage', [(0.35, -0.02, 0.02, 0.02, 0.02), (0.8, -0.01, 0.15, 0.14, 0.14), (1.9, 0.0, 0.38, 0.35, 0.36), (3.1, 0.03, 0.52, 0.48, 0.5), (4.2, 0.05, 0.62, 0.5, 0.58), (5.4, 0.05, 0.85, 0.52, 0.62, 1.7), (7, 0.05, 1.08, 0.55, 0.62, 1.4, 2.2), (9, 0.04, 1.05, 0.58, 0.6, 1.45, 2.3), (11, 0.02, 0.85, 0.58, 0.58, 1.8, 2.2), (12.6, 0.0, 0.64, 0.58, 0.56), (13.6, 0, 0.56, 0.54, 0.54)], step=0.28, n=48, length=15.0, sharp=50)
    obj('pitot', *rod('', P(0.4, 0, -0.02), P(-0.55, 0, -0.02), 0.03, r2=0.012), 'metal')
    # the big intake under the belly
    body('intake', [(3.9, -0.92, 0.62, 0.36, 0.42, 2.4, 2.2), (4.4, -0.86, 0.68, 0.42, 0.48, 2.4, 2.2), (6, -0.72, 0.7, 0.6, 0.58, 2.4, 2.4), (8.5, -0.55, 0.74, 0.6, 0.6, 2.4, 2.4), (11, -0.35, 0.66, 0.5, 0.5, 2.4, 2.3), (12.8, -0.15, 0.4, 0.3, 0.38)], 'skin', step=0.3, n=40, length=15.0, zr=(-1.3, 1.1), cap=False)
    V = []; m = 24
    for k in range(m): a = k / m * math.tau; V.append(P(4.35, math.cos(a) * 0.58, -0.92 + math.sin(a) * 0.33))
    obj('hole', V, [tuple(range(m))], 'dark')
    obj('lipsplit', *slab(P(3.95, -0.6, -0.5), P(3.95, 0.6, -0.5), P(5.4, 0.62, -0.5), P(5.4, -0.62, -0.5), 0.05), 'skin')
    # leading edge extensions, then the wing
    wing('lex', [(0.45, 3.4, 0.02, 4.4, 0.02, 0), (0.75, 4.6, 0.02, 3.4, 0.022, 0), (1.05, 5.9, 0.02, 2.2, 0.025, 0)], camber=0)
    wing('wing', [(0.8, 6.0, 0, 5.3, 0.04, 0), (1.1, 6.35, 0, 4.85, 0.04, 0), (4.72, 9.25, 0, 1.22, 0.04, 0)], ctl=[('aileron', 1.35, 3.7, 0.79)], camber=0.004)
    alltail('stab', [(0, 11.9, 0, 2.55), (1.95, 13.5, -0.33, 0.95)], 13.1, 0.82, -0.05, t=0.04)
    wing('fin', [(0, 9.9, 0, 4.4, 0.05, 0), (0.45, 10.9, 0, 3.2, 0.05, 0), (2.72, 13.2, 0, 1.4, 0.04, 0)], ctl=[('rudder', 0.55, 2.45, 0.74)], vertical=True, both=False, z0=0.45)
    lathe('nozzle', [(-0.1, 0.55), (0.55, 0.52), (1.3, 0.4), (1.28, 0.36), (0.4, 0.44), (0.35, 0.02)], P(13.6, 0, 0), ('metal', 'hot'), mats=[0, 0, 0, 1, 1], n=30)
    empty('exhaust_1', P(14.9, 0, 0))
    for s, n in ((1, 'R'), (-1, 'L')):
        obj('shelf_' + n, *slab(P(10.8, s * 0.5, -0.05), P(14.0, s * 0.45, -0.05), P(13.9, s * 0.85, -0.05), P(10.8, s * 0.98, 0), 0.3), 'skin')
        flat('ventral_' + n, [P(11.0, s * 0.45, -0.5), P(12.6, s * 0.45, -0.5), P(12.45, s * 0.72, -1.05), P(11.5, s * 0.72, -1.05)], 0.05, 'paint')
        obj('tiprail_' + n, *rod('', P(9.15, s * 4.73, 0), P(10.62, s * 4.73, 0), 0.04, r2=0.03), 'belly')  # the bare rail on the wing tip
        gear('main' + n, P(9.5, s * 0.55, -0.95), P(9.8, s * 1.18, -1.58), 0.33, 0.2, across=(0,), leg=0.06, fold='s', door=(0.7, s * 0.12))
        light('nav' + n, P(4.9, s * 0.72, -0.9)); empty('tip_' + n, P(10.5, s * 4.75, 0)); light('land' + n, P(5.4, s * 0.1, -1.2))
    body('canopy', [(2.25, 0.38, 0.04, 0.04, 0.1), (2.9, 0.42, 0.33, 0.34, 0.2), (3.8, 0.46, 0.42, 0.62, 0.2), (4.8, 0.48, 0.44, 0.62, 0.2), (5.9, 0.5, 0.38, 0.4, 0.2), (7.6, 0.52, 0.2, 0.12, 0.1)], ('glass', 'skin'), step=0.22, n=32, fmat=lambda c: 0 if CG[0] - c.y < 5.7 else 1, sharp=70)
    gear('nose', P(5.6, 0, -1.2), P(5.75, 0, -1.67), 0.24, 0.15, across=(0,), leg=0.05, fold='b')
    empty('eye', P(3.85, 0, 0.85)); light('beacon', P(13.4, 0, 3.15)); light('tail', P(14.6, 0, 0.5))

def spitfire():
    CG[0] = 3.0; INFO.update(length=9.12, span=11.23)
    body('fuselage', [(0.55, 0.0, 0.33, 0.33, 0.33), (0.9, 0.01, 0.4, 0.42, 0.44, 2.2, 2.2), (1.8, 0.02, 0.44, 0.5, 0.58, 2.2, 2.2), (2.8, 0.02, 0.46, 0.54, 0.64, 2.1, 2.1), (3.6, 0.02, 0.47, 0.58, 0.62), (4.6, 0.02, 0.44, 0.6, 0.56), (5.8, 0.03, 0.33, 0.48, 0.42), (7.4, 0.08, 0.19, 0.3, 0.26), (8.6, 0.13, 0.09, 0.2, 0.15), (9.0, 0.16, 0.02, 0.05, 0.05)], step=0.16, n=36, length=9.0)
    # the famous elliptical wing
    S = []; half = 5.61
    for x in [0, 0.45, 1.2, 2.0, 2.8, 3.5, 4.1, 4.6, 5.0, 5.3, 5.5, 5.59]:
        e = math.sqrt(max(0.0, 1 - (x / half) ** 2)); ch = max(0.12, 2.54 * e); S.append((x, 2.1 + (2.54 - ch) * 0.34, -0.42 + 0.105 * max(0, x - 0.5), ch, lerp(0.132, 0.07, x / half), lerp(2, -0.5, x / half)))
    wing('wing', S, ctl=[('flap1', 0.75, 2.6, 0.84), ('aileron', 3.0, 5.0, 0.78)], camber=0.02)
    T = [(x, 7.35 + (1.1 - max(0.08, 1.1 * math.sqrt(max(0, 1 - (x / 1.61) ** 2)))) * 0.55, 0, max(0.08, 1.1 * math.sqrt(max(0, 1 - (x / 1.61) ** 2))), 0.09, 0) for x in [0, 0.4, 0.8, 1.15, 1.4, 1.55, 1.6]]
    wing('tail', T, ctl=[('elevator', 0.12, 1.4, 0.58)], z0=0.26, camber=0)
    wing('fin', [(-0.15, 7.35, 0, 1.55, 0.09, 0), (0.35, 7.62, 0, 1.4, 0.09, 0), (0.8, 7.86, 0, 1.18, 0.08, 0), (1.1, 8.08, 0, 0.86, 0.07, 0), (1.25, 8.3, 0, 0.45, 0.06, 0)], ctl=[('rudder', -0.1, 1.15, 0.5)], vertical=True, both=False, z0=0.3)
    prop('1', P(0.5, 0, 0), 1.64, 4, 0.27, 0.33, 0.55, tip=None)
    body('canopy', [(3.0, 0.5, 0.1, 0.05, 0.1), (3.35, 0.52, 0.27, 0.27, 0.15), (3.8, 0.54, 0.29, 0.33, 0.15), (4.35, 0.55, 0.28, 0.3, 0.15), (4.9, 0.56, 0.23, 0.18, 0.12), (5.9, 0.5, 0.08, 0.04, 0.1)], ('glass', 'skin'), step=0.14, n=28, fmat=lambda c: 0 if CG[0] - c.y < 4.75 else 1, sharp=70)
    for s, n in ((1, 'R'), (-1, 'L')):
        g = Merge()
        for k in range(6): c = P(1.25 + k * 0.19, s * 0.41, 0.26); g.add(rod('', c, c + Vector((s * 0.09, -0.1, 0.01)), 0.038), 'hot')
        g.make('stacks_' + n)
        body('radiator_' + n, [(3.15, -0.62, 0.3, 0.06, 0.16, 3, 3), (3.5, -0.6, 0.32, 0.06, 0.2, 3, 3), (4.1, -0.56, 0.3, 0.06, 0.14, 3, 3), (4.5, -0.5, 0.2, 0.05, 0.04, 3, 3)], 'belly', step=0.2, n=24, xoff=s * 1.75)
        obj('cannon_' + n, *rod('', P(2.35, s * 2.3, -0.25), P(1.45, s * 2.3, -0.27), 0.045, r2=0.03), 'dark')
        gear('main' + n, P(2.45, s * 0.85, -0.5), P(2.15, s * 0.98, -1.72), 0.29, 0.17, across=(0.08 * s,), leg=0.045, fold='s', door=(0.36, s * 0.12))
        light('nav' + n, P(3.2, s * 5.5, 0.1)); empty('tip_' + n, P(3.6, s * 5.6, 0.1)); light('land' + n, P(2.6, s * 1.6, -0.45))
    g = Merge(); c = P(8.15, 0, -0.42); g.add(rod('', P(8.05, 0, 0), c, 0.03), 'strut'); t, h = ringwheel(c, 0.13, 0.09); g.add(t, 'tire'); g.add(h, 'strut'); g.make('tailwheel')
    obj('mast', *rod('', P(5.0, 0, 0.6), P(5.05, 0, 1.15), 0.02, r2=0.012), 'dark')
    empty('eye', P(4.0, 0, 0.74)); light('beacon', P(5.6, 0, 0.55)); light('tail', P(9.0, 0, 0.3))

def c172():
    CG[0] = 2.6; INFO.update(length=8.28, span=11.0)
    body('fuselage', [(0.32, -0.12, 0.3, 0.26, 0.3, 2.6, 2.6), (0.6, -0.12, 0.47, 0.36, 0.42, 2.8, 2.8), (1.3, -0.1, 0.53, 0.42, 0.5, 2.8, 3), (1.75, -0.1, 0.55, 0.48, 0.52, 2.8, 3), (2.35, -0.05, 0.56, 0.82, 0.58, 2.9, 3), (3.2, -0.05, 0.56, 0.84, 0.58, 2.9, 3), (3.9, -0.03, 0.53, 0.78, 0.55, 2.8, 2.9), (4.7, 0.0, 0.42, 0.52, 0.45, 2.4, 2.6), (6, 0.08, 0.27, 0.33, 0.3, 2.2, 2.4), (7.4, 0.17, 0.12, 0.19, 0.16), (8.0, 0.2, 0.04, 0.1, 0.08)], step=0.14, n=40, length=8.0, sharp=50)
    wing('wing', [(0, 1.72, 0, 1.63, 0.12, 1.5), (2.55, 1.72, 0.075, 1.63, 0.12, 1.5), (5.3, 1.95, 0.155, 1.13, 0.12, -1), (5.48, 2.1, 0.17, 0.8, 0.1, -1)], ctl=[('flap1', 0.6, 2.75, 0.7), ('aileron', 2.8, 5.25, 0.74)], z0=0.82, camber=0.02)
    wing('tail', [(0, 6.75, 0, 1.4, 0.08, 0), (1.6, 7.05, 0, 0.85, 0.08, 0), (1.72, 7.15, 0, 0.6, 0.07, 0)], ctl=[('elevator', 0.1, 1.62, 0.6)], z0=0.22, camber=0)
    wing('fin', [(0, 6.4, 0, 1.75, 0.08, 0), (0.35, 6.95, 0, 1.25, 0.08, 0), (1.36, 7.55, 0, 0.76, 0.07, 0)], ctl=[('rudder', 0.02, 1.28, 0.58)], vertical=True, both=False, z0=0.32, material='accent')
    wing('dorsal', [(0, 5.2, 0, 1.6, 0.05, 0), (0.28, 6.45, 0, 0.5, 0.08, 0)], vertical=True, both=False, z0=0.3, material='accent')
    prop('1', P(0.28, 0, -0.1), 0.95, 2, 0.15, 0.17, 0.32, pitch=0.35, spinner='paint')
    for s, n in ((1, 'R'), (-1, 'L')):
        V = []; F = []
        for (d, x, z) in ((2.25, 0.5, -0.5), (2.2, 2.55, 0.83)):
            for k in range(10): a = k / 10 * math.tau; V.append(P(d + math.cos(a) * 0.09, s * x, z + math.sin(a) * 0.03))
        for k in range(10): F.append((k, (k + 1) % 10, 10 + (k + 1) % 10, 10 + k))
        obj('strut_' + n, V, F, 'paint')
        V = []; F = []
        for (d, x, z) in ((3.0, 0.42, -0.55), (3.05, 0.9, -0.78), (3.1, 1.22, -1.06)):
            for k in range(8): a = k / 8 * math.tau; V.append(P(d + math.cos(a) * 0.075, s * x, z + math.sin(a) * 0.025))
        for i in range(2):
            for k in range(8): F.append((i * 8 + k, i * 8 + (k + 1) % 8, i * 8 + 8 + (k + 1) % 8, i * 8 + 8 + k))
        obj('leg_' + n, V, F, 'paint')
        g = Merge(); t, h = ringwheel(P(3.1, s * 1.27, -1.12), 0.21, 0.15); g.add(t, 'tire'); g.add(h, 'strut'); g.make('wheel_' + n)
        body('spat_' + n, [(2.72, -1.06, 0.03, 0.03, 0.03), (2.86, -1.04, 0.11, 0.11, 0.1), (3.12, -1.04, 0.125, 0.14, 0.13), (3.4, -1.04, 0.09, 0.09, 0.08), (3.68, -1.04, 0.01, 0.01, 0.01)], 'paint', step=0.08, n=18, xoff=s * 1.27)
        light('nav' + n, P(2.3, s * 5.5, 1.0)); empty('tip_' + n, P(2.9, s * 5.5, 1.0)); light('land' + n, P(0.5, s * 0.2, -0.35))
    g = Merge(); c = P(1.12, 0, -1.14); g.add(rod('', P(1.05, 0, -0.45), c, 0.04), 'strut'); t, h = ringwheel(c, 0.19, 0.13); g.add(t, 'tire'); g.add(h, 'strut'); g.make('nosewheel')
    body('spat_n', [(0.78, -1.08, 0.03, 0.03, 0.03), (0.9, -1.06, 0.1, 0.1, 0.1), (1.14, -1.06, 0.115, 0.13, 0.12), (1.4, -1.06, 0.08, 0.08, 0.08), (1.66, -1.06, 0.01, 0.01, 0.01)], 'paint', step=0.08, n=18)
    empty('eye', P(2.45, -0.0, 0.48)); light('beacon', P(7.9, 0, 1.71)); light('tail', P(8.0, 0, 0.25))

def b2():
    # a flying wing has no separate body: the whole plane is one smooth sheet of points, worked out
    # from its outline (every edge runs at the same angle) and how thick it is at each spot
    CG[0] = 11.6; INFO.update(length=21.0, span=52.4)
    K = 0.649; HS = 26.2; N1, T1, N2, OC = 3.9, 7.7, 16.1, 5.0  # notch, point, notch, chord of the outer wing
    a1 = 21 - K * N1; a2 = a1 + K * (T1 - N1); a3 = a2 - K * (N2 - T1); OC = a3 - K * N2; X3 = (2 * K * HS - OC) / (2 * K)
    def le(x): return K * abs(x)
    def te(x):
        x = abs(x)
        if x < N1: return 21 - K * x
        if x < T1: return a1 + K * (x - N1)
        if x < N2: return a2 - K * (x - T1)
        if x < X3: return K * x + OC
        return 2 * K * HS - K * x
    # further from an edge its corners fade out, so the skin stays smooth
    def soft(f, x, d, sg):
        w = max(0.0, sg * (f(x) - d)) * 0.62
        return sum(f(min(HS, abs(x + w * (i / 6 - 1)))) for i in range(13)) / 13
    def shape(x, d):
        l = max(0.0, d - soft(le, x, d, -1)) * 0.84; t = max(0.0, soft(te, x, d, 1) - d) * 0.84; ax = abs(x)
        big = math.exp(-(ax / 8.6) ** 2.2); H = 0.3 + 1.3 * big; wl = 1.6 + 5.2 * big; wt = 3.0 + 6.0 * big
        q = min(1, l / wl); r = min(1, t / wt)
        return H * math.sqrt(max(0, 1 - (1 - q) ** 2)) * (1 - (1 - r) ** 1.9), q * r
    def hump(x, d):  # the cockpit
        if d < 1.4 or d > 14.5: return 0
        up = smooth((d - 1.4) / 3.9) if d < 5.3 else 1 - smooth((d - 5.3) / 9.2)
        w = 1.9 + 0.5 * smooth((d - 2) / 6); return 0.98 * up * math.exp(-(abs(x) / w) ** 2.7)
    def top(x, d): return shape(x, d)[0] + hump(x, d)
    def bot(x, d): return -shape(x, d)[0] * 0.78
    ctl = [('elevon1', 8.6, 11.9, 1.5), ('elevon2', 12.0, 15.5, 1.5), ('elevon3', 16.7, 19.3, 1.35), ('rudder', 19.4, 22.2, 1.35)]
    def hinge(x):
        x = abs(x)
        for c in ctl:
            if c[1] <= x <= c[2]: return te(x) - c[3]
        return te(x)
    base = sorted(set([0, N1, T1, N2, X3, HS] + [i * 0.42 for i in range(1, 62)] + [c[i] for c in ctl for i in (1, 2)]))
    base = [x for i, x in enumerate(base) if x in (0, N1, T1, N2, X3, HS) or any(x in c for c in ctl) or all(abs(x - y) > 0.12 for y in (N1, T1, N2, X3, HS) + tuple(c[i] for c in ctl for i in (1, 2)))]
    NC = 30
    def column(x, d0, d1, close=True):
        ts = [0.5 * (1 - math.cos(math.pi * i / NC)) for i in range(NC + 1)]
        ds = [lerp(d0, d1, t) for t in ts]
        return [P(d, x, top(x, d)) for d in reversed(ds)] + [P(d, x, bot(x, d)) for d in ds[1:]]
    V = []; F = []; m = 2 * NC + 1
    eps = 1e-4
    xs = [-x for x in reversed(base[1:])] + base
    cols = []
    for x in xs:
        s = 1 if x >= 0 else -1
        ha, hb = hinge(max(0, abs(x) - eps)), hinge(min(HS, abs(x) + eps))
        pair = [hb, ha] if s < 0 else [ha, hb]  # (a step where a rudder begins or ends)
        cols.append((x, pair[0]))
        if abs(pair[0] - pair[1]) > 0.05: cols.append((x, pair[1]))
    for x, h in cols: V += column(x, le(x), max(h, le(x) + 1e-3))
    for i in range(len(cols) - 1):
        if cols[i][0] == cols[i + 1][0]:  # (only the little wall at the end of the gap)
            x, (h0, h1) = cols[i][0], sorted((cols[i][1], cols[i + 1][1])); b = len(V)
            for j in range(7): d = lerp(h0, h1, j / 6); V += [P(d, x, top(x, d)), P(d, x, bot(x, d))]
            for j in range(6): F.append((b + j * 2, b + j * 2 + 1, b + j * 2 + 3, b + j * 2 + 2))
            continue
        for j in range(m):
            k = (j + 1) % m; F.append((i * m + j, i * m + k, (i + 1) * m + k, (i + 1) * m + j))
    obj('wing', V, F, 'paint', sharp=30)
    for name, x0, x1, ch in ctl:
        for s, n in ((1, 'R'), (-1, 'L')):
            V = []; F = []; q = [lerp(x0 + 0.03, x1 - 0.03, i / 8) for i in range(9)]; mm = 13
            for x in q:
                hh = te(x) - ch + 0.03; ds = [lerp(hh, te(x), i / 6) for i in range(7)]
                V += [P(d, s * x, top(x, d)) for d in reversed(ds)] + [P(d, s * x, bot(x, d)) for d in ds[1:]]
            for i in range(8):
                for j in range(mm):
                    k = (j + 1) % mm; F.append((i * mm + j, i * mm + k, (i + 1) * mm + k, (i + 1) * mm + j))
            F += [tuple(range(mm)), tuple(range(8 * mm, 9 * mm))]
            p0, p1 = P(te(x0) - ch, s * x0, 0), P(te(x1) - ch, s * x1, 0); ax = (p1 - p0).normalized()
            if ax.x < 0: ax = -ax
            fw = Vector((0, 1, 0)); fw = (fw - ax * fw.dot(ax)).normalized(); Mx = Matrix((ax, fw, ax.cross(fw))).transposed().to_4x4(); Mx.translation = p0
            obj('ctl_' + name + '_' + n, V, F, 'paint', matrix=Mx, sharp=30)
    # a patch that lies on the skin: four corners (x, d), a little above it
    def patch(name, c, mat_, off, face=top, n=8, k=None, sharp=60):
        V = []; F = []
        for i in range(n + 1):
            for j in range(n + 1):
                u, v = i / n, j / n; x = lerp(lerp(c[0][0], c[1][0], u), lerp(c[3][0], c[2][0], u), v); d = lerp(lerp(c[0][1], c[1][1], u), lerp(c[3][1], c[2][1], u), v)
                V.append(P(d, x, face(x, d) + off))
        for i in range(n):
            for j in range(n): F.append((i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j + 1, (i + 1) * (n + 1) + j))
        return obj(name, V, F, mat_, matrix=k, sharp=sharp)
    # the four big windows
    for s in (1, -1):
        patch('glass_front', [(s * 0.05, 3.05), (s * 0.95, 3.2), (s * 0.88, 4.3), (s * 0.05, 4.2)], 'glass', 0.022)
        patch('glass_side', [(s * 1.06, 3.24), (s * 1.72, 3.95), (s * 1.45, 5.0), (s * 0.98, 4.34)], 'glass', 0.022)
    XE = 4.55; W = 1.85
    for s, n in ((1, 'R'), (-1, 'L')):
        # the engines breathe through zigzag openings on top and blow out over a flat deck
        def front(u): return 6.35 + 0.62 * (1 - abs(2 * abs(u) - 1)) + 0.35 * abs(u)
        def back(u): return 14.7 - 0.9 * abs(u)
        def roof(x, d, u, down=0.0):
            t = (d - 6.3) / 8.4; hh = 0.98 * (1 - 0.72 * smooth((t - 0.3) / 0.7)) * (0.86 + 0.14 * smooth(t / 0.25)) - down
            return top(x, min(d, 13.5)) + hh * (1 - abs(u) ** 3.4) ** 0.55 - 0.05
        nu, nd = 26, 22; V = []; F = []; FM = []
        for j in range(nd + 1):
            for i in range(nu + 1):
                u = -math.cos(math.pi * i / nu); d = lerp(front(u), back(u), j / nd); x = s * XE + u * W * (1 - 0.14 * j / nd); V.append(P(d, x, roof(x, d, u)))
        g = nu + 1
        for j in range(nd):
            for i in range(nu): F.append((j * g + i, j * g + i + 1, (j + 1) * g + i + 1, (j + 1) * g + i)); FM.append(0)
        for (e, dirn, deep, thick) in ((0, 1, 1.5, 0.09), (nd, -1, 0.9, 0.05)):  # the lip, the dark duct behind it and its back wall
            b = len(V)
            for q in (0.03, deep):
                for i in range(nu + 1):
                    u = -math.cos(math.pi * i / nu); d = (front(u) if e == 0 else back(u)) + dirn * q; x = s * XE + u * 0.965 * W * (1 - 0.14 * e / nd); V.append(P(d, x, roof(x, d, u, thick)))
            for i in range(nu): F.append((e * g + i, e * g + i + 1, b + i + 1, b + i)); FM.append(0); F.append((b + i, b + i + 1, b + g + i + 1, b + g + i)); FM.append(1)
            c = len(V)
            for i in range(nu + 1): v = V[b + g + i]; V.append(Vector((v.x, v.y, min(v.z, top(v.x, CG[0] - v.y) - 0.1))))
            for i in range(nu): F.append((b + g + i, b + g + i + 1, c + i + 1, c + i)); FM.append(1)
        obj('eng_' + n, V, F, ('paint', 'dark'), sharp=40, face_mats=FM)
        x0, x1 = s * XE - 1.42, s * XE + 1.42
        patch('deck_' + n, [(x0, 13.4), (x1, 13.4), (s * XE + 1.15, 15.7), (s * XE - 1.15, 15.7)], 'hot', 0.02)
        patch('mouth_' + n, [(s * (XE - 1.4), 5.3), (s * (XE + 1.4), 6.2), (s * (XE + 1.4), 7.8), (s * (XE - 1.4), 7.8)], 'dark', 0.02)
        empty('exhaust_' + n, P(15.4, s * XE, top(XE, 15.4) + 0.15))
        # the two bomb bays: doors that swing down, and a dark hole behind them
        xb = s * 1.25; dk = [(xb - 0.98, 7.6), (xb + 0.98, 7.6), (xb + 0.98, 13.4), (xb - 0.98, 13.4)]
        patch('bay_' + n, dk, 'dark', -0.02, bot)
        for h, mid in ((0.98, 'o'), (-0.98, 'i')):
            xh = xb + s * h; p0 = P(7.62, xh, bot(xh, 9) - 0.03); Mx = Matrix((Vector((0, 1, 0)), Vector((-1, 0, 0)), Vector((0, 0, 1)))).transposed().to_4x4(); Mx.translation = p0
            patch('bay' + mid + '_' + n, [(xh, 7.62), (xb, 7.62), (xb, 13.38), (xh, 13.38)], 'paint', -0.045, bot, k=Mx).name = 'ctl_door' + ('A' if h * s > 0 else 'B') + mid + '_' + n
        gear('main' + n, P(12.6, s * 6.1, -0.55), P(12.75, s * 6.1, -2.62), 0.56, 0.4, axles=(0.72, -0.72), across=(-0.42, 0.42), leg=0.17, fold='f', door=(2.6, s * 0.95))
        light('nav' + n, P(17.6, s * 26.1, 0.0)); empty('tip_' + n, P(18.6, s * 24.6, 0)); light('land' + n, P(5.6, s * 0.25, -1.4))
    gear('nose', P(5.1, 0, -0.75), P(5.35, 0, -2.75), 0.42, 0.28, across=(-0.26, 0.26), leg=0.12, fold='b', door=(1.6, 0.5))
    empty('eye', P(4.35, -0.45, 1.62)); light('beacon', P(9.5, 0, 2.35)); light('tail', P(20.9, 0, 0.0))

def cl415():
    # a flying boat: a deep hull with a V-shaped bottom and a step, the wing on top, floats near the tips
    CG[0] = 9.2; INFO.update(length=19.82, span=28.6)
    body('fuselage', [(0, -0.38, 0.03, 0.03, 0.03), (0.2, -0.36, 0.46, 0.4, 0.42, 2, 1.9), (0.9, -0.24, 0.92, 0.8, 0.95, 2.1, 1.7), (1.9, -0.1, 1.17, 1.02, 1.32, 2.2, 1.5), (2.75, 0, 1.27, 1.13, 1.52, 2.3, 1.42), (3.55, 0, 1.31, 1.66, 1.6, 2.35, 1.4), (4.5, 0, 1.33, 1.8, 1.64, 2.5, 1.4), (10.5, 0, 1.33, 1.8, 1.64, 2.5, 1.4), (10.6, 0, 1.33, 1.8, 1.3, 2.5, 1.55), (13.4, 0.26, 1.1, 1.42, 1.2, 2.35, 1.6), (16.4, 0.72, 0.68, 0.86, 0.88, 2.1, 1.7), (18.9, 1.16, 0.24, 0.36, 0.4), (19.75, 1.32, 0.04, 0.06, 0.06)], length=19.8, step=0.3, n=52, sharp=42)
    wing('wing', [(0, 6.75, 0, 3.6, 0.17, 1.5), (13.6, 6.75, 0.22, 3.6, 0.17, 0), (14.12, 7.0, 0.23, 3.0, 0.13, 0)], ctl=[('flap1', 1.55, 8.0, 0.72), ('aileron', 8.3, 13.4, 0.74)], z0=1.86, camber=0.02)
    wing('winglet', [(-0.75, 8.5, 0, 1.3, 0.07, 0), (0, 7.3, 0, 2.6, 0.08, 0), (1.35, 8.75, 0, 1.15, 0.07, 0)], vertical=True, x0=14.1, z0=2.1, material='accent')
    wing('tail', [(0, 15.9, 0, 2.75, 0.11, 0), (5.35, 16.25, 0, 2.15, 0.1, 0), (5.5, 16.45, 0, 1.7, 0.08, 0)], ctl=[('elevator', 0.35, 5.25, 0.64)], z0=3.75, camber=0)
    wing('finlet', [(-0.75, 16.75, 0, 1.0, 0.07, 0), (0, 16.35, 0, 1.75, 0.08, 0), (0.85, 16.85, 0, 1.0, 0.07, 0)], vertical=True, x0=4.1, z0=3.75, material='accent')
    wing('fin', [(-0.3, 13.9, 0, 5.4, 0.1, 0), (0.5, 14.5, 0, 4.75, 0.11, 0), (5.0, 16.75, 0, 2.75, 0.1, 0), (5.2, 17.0, 0, 2.2, 0.08, 0)], ctl=[('rudder', 0.55, 4.9, 0.66)], vertical=True, both=False, z0=1.35, material='accent')
    wing('dorsal', [(0, 11.6, 0, 3.6, 0.05, 0), (0.75, 14.4, 0, 0.9, 0.08, 0)], vertical=True, both=False, z0=1.55, material='accent')
    for s, n in ((1, 'R'), (-1, 'L')):
        x = 3.62
        body('eng_' + n, [(4.55, 2.33, 0.36, 0.36, 0.4), (4.75, 2.33, 0.47, 0.5, 0.62, 2.2, 2.3), (5.6, 2.33, 0.56, 0.62, 0.78, 2.4, 2.6), (7.2, 2.33, 0.6, 0.64, 0.72, 2.4, 2.6), (9.2, 2.3, 0.52, 0.5, 0.5, 2.3, 2.3), (10.9, 2.2, 0.2, 0.2, 0.2), (11.4, 2.15, 0.03, 0.03, 0.03)], 'paint', step=0.22, n=32, xoff=s * x)
        obj('scoop_' + n, *slab(P(4.54, s * x - 0.24, 1.83), P(4.54, s * x + 0.24, 1.83), P(4.6, s * x + 0.26, 1.98), P(4.6, s * x - 0.26, 1.98), 0.08), 'dark')
        prop(n, P(4.45, s * x, 2.33), 1.98, 4, 0.36, 0.34, 0.62, tip='metal', spinner='metal')
        obj('stack_' + n, *rod('', P(6.6, s * (x + 0.42), 2.5), P(7.35, s * (x + 0.72), 2.56), 0.15), 'hot')
        # the float under the outer wing, on two short legs
        xf = 11.3; body('float_' + n, [(6.7, 0.12, 0.03, 0.03, 0.03), (7.0, 0.1, 0.22, 0.2, 0.22, 2, 1.6), (7.9, 0.08, 0.34, 0.28, 0.36, 2.2, 1.5), (9.0, 0.1, 0.33, 0.26, 0.34, 2.2, 1.5), (9.08, 0.1, 0.33, 0.26, 0.26, 2.2, 1.6), (10.7, 0.24, 0.05, 0.08, 0.08)], 'accent', step=0.16, n=24, xoff=s * xf)
        for d0, d1 in ((7.6, 7.5), (8.75, 8.9)):
            V = []; F = []
            for (d, z) in ((d0, 0.25), (d1, 1.95)):
                for k in range(12): a = k / 12 * math.tau; V.append(P(d + math.cos(a) * 0.2, s * xf + math.sin(a) * 0.05, z))
            for k in range(12): F.append((k, (k + 1) % 12, 12 + (k + 1) % 12, 12 + k))
            F += [tuple(range(12)), tuple(range(12, 24))]
            obj('leg_' + n, V, F, 'paint', sharp=60)
        obj('rail_' + n, *slab(P(1.3, s * 0.93, -0.55), P(10.45, s * 1.34, -0.42), P(10.45, s * 1.47, -0.5), P(1.3, s * 1.04, -0.62), 0.04), 'accent')  # keeps the spray low
        gear('main' + n, P(9.9, s * 1.5, -0.35), P(10.1, s * 2.0, -1.93), 0.52, 0.34, across=(0,), leg=0.12, fold='b', brace=Vector((-s * 0.25, 0.7, -0.1)))
        light('nav' + n, P(8.4, s * 14.2, 2.1)); empty('tip_' + n, P(9.9, s * 14.1, 3.3)); light('land' + n, P(6.8, s * 5.6, 1.85))
    gear('nose', P(2.75, 0, -0.95), P(2.85, 0, -2.12), 0.33, 0.2, across=(-0.2, 0.2), leg=0.08, fold='f')
    obj('mast', *rod('', P(5.6, 0, 1.75), P(5.7, 0, 2.6), 0.03, r2=0.015), 'dark')
    empty('eye', P(3.25, -0.42, 1.12)); light('beacon', P(18.1, 0, 6.6)); light('tail', P(19.75, 0, 1.3))

def c130():
    # the Hercules: a fat body close to the ground, a straight wing on top with four big propellers, and a
    # tail that sweeps up over a ramp. The hold is hollow, and the ramp and the hatch behind it open
    CG[0] = 13.1; INFO.update(length=29.8, span=40.4)
    HULL = [(0, -0.72, 0.03, 0.03, 0.03), (0.1, -0.72, 0.5, 0.46, 0.48), (0.55, -0.67, 1.05, 0.92, 1.0), (1.45, -0.52, 1.52, 1.28, 1.42), (2.35, -0.32, 1.74, 1.46, 1.64, 2.05, 2.05), (2.75, -0.24, 1.85, 1.66, 1.76, 2.1, 2.1), (3.75, -0.08, 2.03, 2.22, 2.0, 2.15, 2.3), (4.6, 0, 2.11, 2.28, 2.12, 2.15, 2.5), (6, 0, 2.15, 2.28, 2.15, 2.15, 2.6),
            (18.4, 0, 2.15, 2.28, 2.15, 2.15, 2.6), (20.5, 0.22, 2.12, 2.06, 1.95, 2.15, 2.6), (23, 0.78, 1.88, 1.55, 1.52, 2.15, 2.6), (25.6, 1.32, 1.4, 1.05, 1.05, 2.1, 2.5), (27.8, 1.72, 0.82, 0.68, 0.62, 2, 2.3), (29.1, 1.95, 0.34, 0.4, 0.36), (29.5, 2.0, 0.05, 0.07, 0.07)]
    N = 56; M = 6; R0, R1, R2 = 18.4, 21.9, 25.6  # the ramp, then the hatch
    inside = lambda c: R0 < CG[0] - c.y < R2 and c.z < -0.1 + (CG[0] - c.y - R0) * 0.3
    o = body('fuselage', HULL, length=29.5, step=0.35, n=N)
    # cut the opening out of the body
    import bmesh
    S = resample(HULL, 0.35); rows = [i for i in range(len(S) - 1) if R0 - 0.01 <= S[i][0] and S[i + 1][0] <= R2 + 0.01]
    gone = {i * N + k % N for i in rows for k in range(-M, M)}
    bm = bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.faces[i] for i in gone], context='FACES'); bm.to_mesh(o.data); bm.free()
    def pts(i, grow=1.0):
        s = list(S[i]); s[2] *= grow; s[3] *= grow; s[4] *= grow; return [P(*p) for p in ring(s, N)]
    def panel(name, i0, i1, hinge):  # a piece of the skin that opens, a little thick
        V = []; F = []; w = 2 * M + 1
        for g in (1.0, 0.955):
            for i in range(i0, i1 + 1): q = pts(i, g); V += [q[k % N] for k in range(-M, M + 1)]
        m = i1 - i0 + 1; b = m * w
        for i in range(m - 1):
            for k in range(w - 1): a = i * w + k; F += [(a, a + 1, a + w + 1, a + w), (b + a, b + a + w, b + a + w + 1, b + a + 1)]
            for a in (i * w, i * w + w - 1): F.append((a, a + w, b + a + w, b + a))
        for k in range(w - 1):
            for a in (k, (m - 1) * w + k): F.append((a, a + 1, b + a + 1, b + a))
        obj(name, V, F, 'skin', matrix=Matrix.Translation(hinge), sharp=40)
    mid = min(rows, key=lambda i: abs(S[i][0] - R1)); a, b = rows[0], rows[-1] + 1
    panel('ctl_ramp', a, mid, pts(a)[0]); panel('ctl_hatch', mid, b, pts(b)[0])
    # the hold: walls, floor with rails, ribs
    g = Merge(); V = []; F = []; i0 = min(range(len(S)), key=lambda i: abs(S[i][0] - 9.5)); G = 0.945
    for i in range(i0, b + 1): V += pts(i, G)
    for j in range(b - i0):
        for k in range(N):
            if j + i0 >= a and (k < M or k >= N - M): continue
            F.append((j * N + k, j * N + (k + 1) % N, j * N + N + (k + 1) % N, j * N + N + k))
    F += [tuple(range(N)), tuple(range((b - i0) * N, (b - i0) * N + N))]
    g.add((V, F), 'interior')
    for side in (-M, M):  # the edge of the opening
        V = []; F = []
        for i in range(a, b + 1): V += [pts(i)[side % N], pts(i, G)[side % N]]
        for q in range(b - a): F.append((2 * q, 2 * q + 1, 2 * q + 3, 2 * q + 2))
        g.add((V, F), 'dark')
    A, B = pts(a), pts(a, G); g.add(([A[k % N] for k in range(-M, M + 1)] + [B[k % N] for k in range(-M, M + 1)], [(k, k + 1, 2 * M + 2 + k, 2 * M + 1 + k) for k in range(2 * M)]), 'dark')
    fl = -1.62; g.add(slab(P(9.6, -1.62, fl), P(9.6, 1.62, fl), P(R0, 1.62, fl), P(R0, -1.62, fl), 0.06), 'dark')
    for x in (-1.2, -0.4, 0.4, 1.2): g.add(slab(P(9.6, x - 0.05, fl + 0.05), P(9.6, x + 0.05, fl + 0.05), P(R0, x + 0.05, fl + 0.05), P(R0, x - 0.05, fl + 0.05), 0.05), 'metal')
    for d in np.arange(10.6, R0 + 0.1, 1.3):
        i = min(range(len(S)), key=lambda i: abs(S[i][0] - d)); q, w = pts(i, G - 0.004), pts(i, G - 0.05); V = []; F = []
        for k in range(M, N - M + 1): V += [q[k], w[k]]
        for k in range(N - 2 * M): F.append((2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2))
        g.add((V, F), 'strut')
    g.make('hold')
    # windows, windows, windows
    for s in (1, -1):
        W = ((('x', 0.05, 1.2), ('x', 0.66, 1.16), ('x', 0.6, 1.76), ('x', 0.05, 1.82)), (('x', 0.75, 1.14), ('x', 1.3, 1.0), ('x', 1.16, 1.62), ('x', 0.69, 1.74)), (('d', 3.12, 0.92), ('d', 3.78, 0.95), ('d', 3.86, 1.5), ('d', 3.42, 1.52)), (('d', 3.9, 0.95), ('d', 4.72, 0.95), ('d', 4.72, 1.42), ('d', 3.97, 1.5)),
             (('d', 2.62, 0.28), ('d', 3.2, 0.3), ('d', 3.2, 0.72), ('d', 2.8, 0.7)), (('d', 3.32, 0.3), ('d', 3.95, 0.3), ('d', 3.95, 0.74), ('d', 3.32, 0.72)))
        for k, q in enumerate(W): pane(f'window{k}_{"R" if s > 0 else "L"}', HULL, q, s, section=ring, lift=0.03)
    body('hump', [(7.4, 1.9, 0.7, 0.2, 0.4), (10.3, 1.98, 1.6, 0.6, 0.6, 2.3, 2), (13, 2.0, 1.8, 0.7, 0.6, 2.3, 2), (15.4, 1.98, 1.5, 0.55, 0.6, 2.3, 2), (19.2, 1.9, 0.6, 0.2, 0.4)], 'skin', step=0.5, n=32, length=29.5, zr=(-2.15, 2.36))
    S2 = [(0, 10.55, 0, 4.95, 0.17, 1.5), (5.6, 10.6, 0.1, 4.9, 0.17, 1.5), (19.5, 11.5, 0.75, 2.6, 0.12, -0.5), (20.05, 11.8, 0.78, 1.9, 0.1, -0.5), (20.2, 12.15, 0.79, 1.1, 0.08, -0.5)]
    wing('wing', S2, ctl=[('flap1', 2.3, 9.4, 0.74), ('flap2', 9.6, 12.7, 0.74), ('aileron', 13.0, 19.2, 0.74)], z0=2.2, camber=0.02)
    wing('tail', [(0, 23.7, 0, 5.0, 0.12, 0), (0.8, 23.85, 0, 4.85, 0.12, 0), (7.7, 25.3, 0, 2.35, 0.1, 0), (8.05, 25.75, 0, 1.6, 0.08, 0)], ctl=[('elevator', 1.0, 7.6, 0.66)], z0=2.12, camber=0)
    wing('fin', [(0, 21.3, 0, 7.9, 0.1, 0), (0.7, 22.7, 0, 6.5, 0.12, 0), (6.5, 25.6, 0, 3.35, 0.11, 0), (6.95, 26.1, 0, 2.5, 0.08, 0)], ctl=[('rudder', 0.8, 6.35, 0.7)], vertical=True, both=False, z0=2.15)
    wing('dorsal', [(0, 17.6, 0, 6.0, 0.05, 0), (1.05, 22.3, 0, 1.5, 0.08, 0)], vertical=True, both=False, z0=2.1)
    for s, n in ((1, 'R'), (-1, 'L')):
        body('sponsons' + n, [(10.0, -1.25, 0.1, 0.25, 0.3), (10.7, -1.28, 0.42, 0.62, 0.75, 2.4, 2.6), (12.2, -1.3, 0.66, 0.92, 0.95, 2.5, 3), (17.2, -1.3, 0.66, 0.92, 0.95, 2.5, 3), (19.4, -1.22, 0.42, 0.62, 0.68, 2.4, 2.6), (20.8, -1.1, 0.06, 0.15, 0.2)], 'skin', step=0.4, n=32, xoff=s * 2.16, length=29.5, zr=(-2.15, 2.36))
        for x, wz, k in ((5.05, 2.3, 1), (10.25, 2.54, 2)):
            z = wz - 0.68; X = s * x
            body(f'eng{k}_{n}', [(8.32, z, 0.45, 0.45, 0.46), (8.7, z, 0.54, 0.54, 0.86, 2.1, 2.1), (9.3, z, 0.58, 0.6, 1.0, 2.3, 2.2), (10.6, z, 0.6, 0.66, 0.92, 2.4, 2.3), (12.2, z + 0.03, 0.56, 0.62, 0.66, 2.4, 2.2), (14.0, z + 0.12, 0.38, 0.42, 0.42), (15.3, z + 0.2, 0.05, 0.08, 0.08)], 'paint', step=0.3, n=32, xoff=X)
            lathe(f'intake{k}_{n}', [(0.0, 0.25), (0.02, 0.3), (0.25, 0.33)], P(8.56, X, z - 0.58), ('dark', 'metal'), mats=[1, 1], n=24)
            obj(f'mouth{k}_{n}', *rod('', P(8.6, X, z - 0.58), P(8.75, X, z - 0.58), 0.26, n=20), 'dark')
            obj(f'stack{k}_{n}', *rod('', P(12.0, X, z - 0.52), P(13.0, X, z - 0.78), 0.26, n=18), 'hot')
            prop(f'{k}{n}', P(8.2, X, z), 2.06, 6, 0.44, 0.45, 0.82, tip='strut', spinner='prop')
        g = Merge(); top = P(14.95, s * 2.2, -1.1)
        for d in (14.2, 15.75):
            c = P(d, s * 2.2, -2.06); g.add(rod('', c + Vector((-s * 0.3, 0, 1.0)), c + Vector((-s * 0.3, 0, 0)), 0.1), 'strut'); g.add(rod('', c + Vector((-0.3, 0, 0)), c + Vector((0.3, 0, 0)), 0.09), 'strut')
            t, h = ringwheel(c, 0.7, 0.5, 26); g.add(t, 'tire'); g.add(h, 'strut')
        g.make('gear_u_main' + n, matrix=Matrix.Translation(top))
        light('nav' + n, P(12.4, s * 20.15, 3.0)); empty('tip_' + n, P(13.3, s * 20.1, 3.0)); light('land' + n, P(11.1, s * 14.6, 2.75))
    gear('nose', P(4.7, 0, -1.6), P(4.8, 0, -2.28), 0.48, 0.3, across=(-0.27, 0.27), leg=0.1, fold='f')
    empty('eye', P(3.75, -0.5, 1.5)); light('beacon', P(15.0, 0, 2.75)); light('tail', P(29.5, 0, 2.0)); empty('drop', P(22.5, 0, -1.2))

dict(c130=c130, cl415=cl415, b2=b2, b737=b737, b787=b787, b747=b747, an225=an225, concorde=concorde, sr71=sr71, f22=f22, f16=f16, spitfire=spitfire, c172=c172)[WHO]()
fix_normals()
bpy.context.view_layer.update()
zs = [(o.matrix_world @ v.co).z for o in bpy.data.objects if o.type == 'MESH' for v in o.data.vertices]
ROOT[0]['length'] = INFO['length']; ROOT[0]['span'] = INFO['span']; ROOT[0]['bottom'] = min(zs); ROOT[0]['cg'] = CG[0]
if 'draft' in args:  # just a quick picture of the shape
    preview(args[2], max(INFO['length'], INFO['span'] * 0.74), (min(zs) + max(zs)) / 2); sys.exit()
bake_ao()
export(os.path.join(OUT, WHO + '.glb'))
print('PLANE', WHO, 'tris', tris(), 'bottom', round(min(zs), 2), 'top', round(max(zs) - min(zs), 2), 'KB', os.path.getsize(os.path.join(OUT, WHO + '.glb')) // 1024)
if len(args) > 2: preview(args[2], max(INFO['length'], INFO['span'] * 0.74), (min(zs) + max(zs)) / 2)
