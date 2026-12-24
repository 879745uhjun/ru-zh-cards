"""The opening shot of brand.html, one take: a winter dusk, a train, a window, a table.

    blender -b --python-exit-code 1 -P scenes/film.py -- --out /tmp/rz-film/a [--size 1920x1080] [--frames 1-570] [--spp 48]

Everything is built here from numbers: no models, textures or pictures are loaded. Units are metres.
x runs along the track, the train travels towards +x, the camera comes from -y.
"""
import argparse, math, os, random, sys
os.environ.setdefault('CYCLES_CONCURRENT_STATES_FACTOR', '.08')      # Cycles otherwise takes 5 GB for buffers and the Mac starts swapping
import bmesh, bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

ap = argparse.ArgumentParser()
ap.add_argument('--out', required=True); ap.add_argument('--size', default='1920x1080')
ap.add_argument('--frames', default='1-570'); ap.add_argument('--step', type=int, default=1); ap.add_argument('--spp', type=int, default=48)
ap.add_argument('--list', default=''); ap.add_argument('--save', default=''); ap.add_argument('--nosmoke', action='store_true'); ap.add_argument('--noblur', action='store_true')
A = ap.parse_args(sys.argv[sys.argv.index('--') + 1:])
W, H = map(int, A.size.split('x'))
FPS, SECONDS, LOOP = 30, 12, 7                        # the take, then the view from the table for a loop
END = FPS * (SECONDS + LOOP)
rng = np.random.default_rng(7); random.seed(7)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ------------------------------------------------------------------ helpers
def smooth(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def mesh(name, verts, faces, mats=(), index=None, flat=True):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    for k in mats: m.materials.append(k)
    if index is not None: m.polygons.foreach_set('material_index', np.asarray(index, np.int32))
    if not flat: m.polygons.foreach_set('use_smooth', np.ones(len(m.polygons), bool))
    m.update(); return m

def put(m, name=None, at=(0, 0, 0), parent=None, rot=(0, 0, 0), scale=(1, 1, 1)):
    o = bpy.data.objects.new(name or m.name, m); o.location = at; o.rotation_euler = rot; o.scale = scale
    scene.collection.objects.link(o)
    if parent: o.parent = parent
    return o

class Build:
    """Collects simple solids into one mesh with several materials."""
    def __init__(s): s.v, s.f, s.i, s.m, s.s = [], [], [], [], []
    def slot(s, mat):
        if mat not in s.m: s.m.append(mat)
        return s.m.index(mat)
    def add(s, v, f, mat, soft=False):
        n = len(s.v); s.v += [tuple(p) for p in v]; s.f += [tuple(n + k for k in q) for q in f]; s.i += [s.slot(mat)] * len(f); s.s += [soft] * len(f)
    def box(s, a, b, mat):
        (x0, y0, z0), (x1, y1, z1) = [(min(p, q), max(p, q)) for p, q in zip(a, b)] and (tuple(map(min, a, b)), tuple(map(max, a, b)))
        s.add([(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)],
              [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mat)
    def tube(s, a, b, r0, mat, r1=None, n=20, caps=True):
        a, b = Vector(a), Vector(b); r1 = r0 if r1 is None else r1; q = (b - a).to_track_quat('Z', 'Y'); v = []
        for p, r in ((a, r0), (b, r1)): v += [p + q @ Vector((r * math.cos(k * math.tau / n), r * math.sin(k * math.tau / n), 0)) for k in range(n)]
        s.add(v, [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)], mat, True)
        if caps: s.add(v, [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))], mat)
    def lathe(s, prof, mat, at=(0, 0, 0), axis='Z', n=40):
        v, f = [], []
        for r, z in prof:
            for k in range(n):
                a = k * math.tau / n; p = (r * math.cos(a), r * math.sin(a), z)
                if axis == 'X': p = (p[2], p[0], p[1])
                if axis == 'Y': p = (p[0], p[2], p[1])
                v.append((p[0] + at[0], p[1] + at[1], p[2] + at[2]))
        for j in range(len(prof) - 1): f += [(j * n + k, j * n + (k + 1) % n, (j + 1) * n + (k + 1) % n, (j + 1) * n + k) for k in range(n)]
        s.add(v, f, mat, True)
    def make(s, name):
        m = mesh(name, s.v, s.f, s.m, s.i); m.polygons.foreach_set('use_smooth', np.asarray(s.s, bool)); return m

# ------------------------------------------------------------------ materials
class Nodes:
    def __init__(s, tree): s.t = tree; tree.nodes.clear()
    def __call__(s, kind, _in=None, **props):
        n = s.t.nodes.new(kind)
        for k, v in props.items(): setattr(n, k, v)
        for k, v in (_in or {}).items():
            sock = n.inputs[k]
            if isinstance(v, bpy.types.NodeSocket): s.t.links.new(v, sock)
            else: sock.default_value = v
        return n
    def ramp(s, fac, stops):
        n = s('ShaderNodeValToRGB', {0: fac}); r = n.color_ramp
        while len(r.elements) < len(stops): r.elements.new(.5)
        for e, (p, c) in zip(r.elements, stops): e.position = p; e.color = (*c, 1) if len(c) == 3 else c
        return n.outputs[0]
    def math(s, op, a, b=0., c=0., clamp=False): return s('ShaderNodeMath', {0: a, 1: b, 2: c}, operation=op, use_clamp=clamp).outputs[0]
    def mix(s, f, a, b): return s('ShaderNodeMix', {0: f, 6: a, 7: b}, data_type='RGBA').outputs[2]
    def noise(s, vec, scale, detail=4., rough=.55): return s('ShaderNodeTexNoise', {'Vector': vec, 'Scale': scale, 'Detail': detail, 'Roughness': rough}).outputs[0]

GLOW = Vector((-.80, .60, 0)).normalized()          # where the sun went down
def sky_colour(N, direction):
    """Dusk as a function of a direction; the haze uses the same colours, so far hills melt into the sky."""
    sep = N('ShaderNodeSeparateXYZ', {0: direction}); z = sep.outputs[2]
    to = N('ShaderNodeVectorMath', {0: direction, 1: GLOW}, operation='DOT_PRODUCT').outputs['Value']
    west = N.math('POWER', N.math('MULTIPLY_ADD', to, .5, .5, True), 6.5)
    cold = N.ramp(N.math('ABSOLUTE', z), [(0, (.085, .125, .235)), (.10, (.058, .098, .215)), (.32, (.026, .052, .140)), (1, (.007, .015, .050))])
    warm = N.ramp(N.math('ABSOLUTE', z), [(0, (1.05, .34, .10)), (.045, (.70, .235, .115)), (.13, (.255, .130, .165)), (.30, (.048, .062, .150)), (1, (.008, .016, .052))])
    return N.mix(west, cold, warm)

def material(name, fn, haze=True):
    m = bpy.data.materials.new(name); m.use_nodes = True; N = Nodes(m.node_tree); shader = fn(N)
    if haze:
        dist = N('ShaderNodeCameraData').outputs['View Distance']; g = N('ShaderNodeNewGeometry')
        away = N('ShaderNodeVectorMath', {0: g.outputs['Incoming'], 3: -1.}, operation='SCALE').outputs[0]
        flat = N('ShaderNodeVectorMath', {0: away, 1: (1, 1, .25)}, operation='MULTIPLY').outputs[0]
        low = N('ShaderNodeSeparateXYZ', {0: g.outputs['Position']}).outputs[2]
        thin = N.math('MULTIPLY_ADD', N.math('MULTIPLY', low, -.012), 1., 1.15, True)
        f = N.math('SUBTRACT', 1., N.math('EXPONENT', N.math('MULTIPLY', N.math('DIVIDE', dist, -2100.), thin)))
        f = N.math('MULTIPLY', f, N('ShaderNodeLightPath').outputs['Is Camera Ray'])
        em = N('ShaderNodeEmission', {0: sky_colour(N, flat), 1: .92}).outputs[0]
        shader = N('ShaderNodeMixShader', {0: f, 1: shader, 2: em}).outputs[0]
    N('ShaderNodeOutputMaterial', {0: shader}); return m

def plain(name, colour, rough=.6, metal=0., grain=0., scale=8., haze=True, coat=0., sheen=0., bump=0.):
    def fn(N):
        c = (*colour, 1); r = rough; extra = {}
        if grain or bump:
            pos = N('ShaderNodeTexCoord').outputs['Object']; n = N.noise(pos, scale, 6.)
            if grain: c = N.mix(N.math('MULTIPLY', n, 1.), tuple(x * (1 - grain) for x in colour) + (1,), tuple(min(1, x * (1 + grain)) for x in colour) + (1,)); r = N.math('MULTIPLY_ADD', n, .3, rough - .15)
            if bump: extra['Normal'] = N('ShaderNodeBump', {'Height': n, 'Strength': bump, 'Distance': .02}).outputs[0]
        return N('ShaderNodeBsdfPrincipled', {'Base Color': c, 'Roughness': r, 'Metallic': metal, 'Coat Weight': coat, 'Sheen Weight': sheen, **extra}).outputs[0]
    return material(name, fn, haze)

def glow(name, colour, power, haze=True): return material(name, lambda N: N('ShaderNodeEmission', {0: (*colour, 1), 1: power}).outputs[0], haze)

def snow_fn(N):
    pos = N('ShaderNodeNewGeometry').outputs['Position']
    big, small = N.noise(pos, .35, 5.), N.noise(pos, 5., 5.)
    b = N('ShaderNodeBump', {'Height': N.math('MULTIPLY_ADD', big, 1., N.math('MULTIPLY', small, .16)), 'Strength': .75, 'Distance': .6}).outputs[0]
    return N('ShaderNodeBsdfPrincipled', {'Base Color': (.80, .845, .90, 1), 'Roughness': .62, 'Specular IOR Level': .3, 'Sheen Weight': .25, 'Normal': b}).outputs[0]
SNOW = material('snow', snow_fn)

def wood_fn(dark, light, scale=1., rough=.32, coat=.35, upright=False):
    def fn(N):
        pos = N('ShaderNodeTexCoord').outputs['Object']
        stretched = N('ShaderNodeVectorMath', {0: pos, 1: (22 * scale, 22 * scale, 1.4 * scale) if upright else (1.4 * scale, 22 * scale, 22 * scale)}, operation='MULTIPLY').outputs[0]
        n = N.noise(stretched, 1.3, 8., .62); fine = N.noise(stretched, 9., 3.)
        c = N.ramp(N.math('MULTIPLY_ADD', fine, .25, N.math('MULTIPLY', n, .8)), [(.32, dark), (.68, light)])
        b = N('ShaderNodeBump', {'Height': fine, 'Strength': .06, 'Distance': .002}).outputs[0]
        return N('ShaderNodeBsdfPrincipled', {'Base Color': c, 'Roughness': rough, 'Coat Weight': coat, 'Coat Roughness': .12, 'Normal': b}).outputs[0]
    return fn

def pane_fn(frost):
    def fn(N):
        pos = N('ShaderNodeTexCoord').outputs['Object']; sep = N('ShaderNodeSeparateXYZ', {0: pos})
        clear = N('ShaderNodeBsdfTransparent', {0: (.97, .98, .98, 1)}).outputs[0]; shine = N('ShaderNodeBsdfGlossy', {0: (1, 1, 1, 1), 'Roughness': .02}).outputs[0]
        glass = N('ShaderNodeMixShader', {0: N.math('MULTIPLY', N('ShaderNodeFresnel', {0: 1.45}).outputs[0], .55 if frost else .15, 0, True), 1: clear, 2: shine}).outputs[0]
        if not frost: return glass
        # frost creeps in from the edges of the pane (attribute written on the mesh)
        edge = N('ShaderNodeAttribute', attribute_name='edge').outputs['Fac']
        f = N.math('MULTIPLY', N.math('POWER', N.math('ADD', edge, N.math('MULTIPLY_ADD', N.noise(pos, 14., 9., .7), .7, -.38), 0, True), 2.2), .8, 0, True)
        ice = N('ShaderNodeBsdfTranslucent', {0: (.85, .9, .96, 1)}).outputs[0]
        warm = N('ShaderNodeAddShader', {0: ice, 1: N('ShaderNodeEmission', {0: (1, .45, .14, 1), 1: .28}).outputs[0]}).outputs[0]
        return N('ShaderNodeMixShader', {0: f, 1: glass, 2: warm}).outputs[0]
    return fn
PANE, FROSTED = material('pane', pane_fn(False), False), material('frosted', pane_fn(True), False)

GREEN = plain('car green', (.026, .105, .068), .30, grain=.25, scale=3., coat=.35)
BLACK = plain('iron', (.024, .025, .028), .42, .3, grain=.3, scale=4., bump=.05)
ENGINE = plain('engine green', (.028, .125, .075), .24, grain=.2, scale=2., coat=.5)
RED = plain('wheel red', (.36, .022, .016), .42, grain=.25, scale=5.)
CREAM = plain('cream line', (.62, .50, .30), .4)
STEEL = plain('steel', (.55, .56, .58), .28, 1., grain=.2)
BRASS = plain('brass', (.83, .52, .20), .24, 1., grain=.08, scale=20.)
SILVER = plain('silver', (.86, .82, .76), .20, 1., grain=.12, scale=60., haze=False)
ROOF = plain('roof', (.055, .058, .062), .6, grain=.3)
WALLS = material('panelling', wood_fn((.075, .026, .011), (.21, .088, .036), .55, upright=True), False)
TABLE = material('table', wood_fn((.055, .017, .007), (.19, .072, .027), 1., .24, .55), False)
CEIL = plain('ceiling', (.60, .52, .40), .6, haze=False)
LINO = plain('floor', (.055, .030, .020), .45, haze=False)
SEAT = plain('seat', (.17, .013, .016), .85, grain=.35, scale=140., haze=False, sheen=.6, bump=.06)
VELVET = plain('velvet', (.22, .012, .018), .9, grain=.3, scale=40., haze=False, sheen=.8)
LINEN = plain('linen', (.74, .70, .62), .9, haze=False, bump=.3, scale=220.)
CEILING_LAMP = glow('ceiling lamp', (1, .62, .30), 46., False)
FARWIN = glow('lit window', (1, .43, .12), 2.6)

# ------------------------------------------------------------------ the land
def fbm(x, y, seed=0, octaves=5):
    """Value noise on numpy arrays."""
    out, amp = 0., .5
    for o in range(octaves):
        xi, yi = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64); u, v = x - xi, y - yi; u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
        def h(a, b):
            n = (a * 374761393 + b * 668265263 + (seed + o) * 974711) & 0xffffffff; n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff; return ((n ^ (n >> 16)) & 0xffff) / 65535.
        out = out + amp * ((h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v)
        x, y, amp = x * 2.03 + 11.3, y * 2.03 + 5.7, amp * .5
    return out

def bend(x): return 210. * np.clip((-230. - np.asarray(x, float)) / 620., 0, None) ** 2      # the line comes round a bend
CHURCH = (-345., 215.)
def land(x, y):
    x, y = np.asarray(x, float), np.asarray(y, float); d = y - bend(x); a = np.abs(d)
    far = smooth(60, 900, d) * (30 + 95 * fbm(x / 420, y / 420, 3)) + smooth(700, 2200, d) * 170 * fbm(x / 700, y / 700, 9)
    near = -9 * smooth(8, 90, -d) + smooth(260, 900, -d) * 70 * fbm(x / 300, y / 300, 5)
    roll = (fbm(x / 38, y / 38, 1) - .47) * 5.5 * smooth(9, 60, a) + (fbm(x / 7, y / 7, 2) - .47) * .8 * smooth(4, 14, a)
    river = -5 * np.exp(-((d + 135 + 40 * np.sin(x / 130.)) / 26.) ** 2)
    knoll = 15 * np.exp(-(((x - CHURCH[0]) ** 2 + (y - CHURCH[1]) ** 2) / 60. ** 2) ** 1.3)
    k = smooth(20, 70, np.hypot(x - CHURCH[0], y - CHURCH[1]))
    bank = -1.1 * smooth(3.0, 6.5, a)
    return (far + near + roll) * (.25 + .75 * k) + river + knoll + bank

def axis(a, b, near, fine, coarse):
    out, x = [], a
    while x < b: out.append(x); x += fine + (coarse - fine) * float(smooth(near[2], near[2] + near[3], max(near[0] - x, x - near[1], 0)))
    return np.array(out + [b])
gx = axis(-3200, 2200, (-420, 160, 0, 900), 2.2, 45); gy = axis(-1100, 3400, (-60, 60, 0, 500), 1.1, 40)
X, Y = np.meshgrid(gx, gy); Z = land(X, Y); nx, ny = len(gx), len(gy)
idx = np.arange(nx * ny).reshape(ny, nx); quads = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1).reshape(-1, 4)
put(mesh('land', np.stack([X, Y, Z], -1).reshape(-1, 3).tolist(), quads.tolist(), [SNOW], flat=False))

# ------------------------------------------------------------------ trees
NEEDLE = plain('needles', (.018, .036, .028), .8, grain=.5, scale=1.5)
BARK = plain('bark', (.045, .032, .026), .9, grain=.4, scale=9.)
def birch_bark(N):
    p = N('ShaderNodeVectorMath', {0: N('ShaderNodeTexCoord').outputs['Object'], 1: (2., 2., 9.)}, operation='MULTIPLY').outputs[0]
    return N('ShaderNodeBsdfPrincipled', {'Base Color': N.ramp(N.noise(p, 1.6, 6., .7), [(.40, (.03, .027, .026)), (.47, (.55, .53, .50)), (1, (.72, .70, .67))]), 'Roughness': .75}).outputs[0]
BIRCH = material('birch', birch_bark); TWIG = plain('twig', (.075, .042, .034), .85)
ON_TREES = plain('snow on trees', (.74, .79, .86), .7)

def spruce(k):
    r = np.random.default_rng(100 + k); h = r.uniform(13, 22); b = Build(); b.tube((0, 0, -1), (0, 0, h), .19, BARK, .02, 7, False)
    v, f, i = [], [], []
    z, spread = h * r.uniform(.04, .10), h * r.uniform(.145, .185)
    while z < h * .985:
        t = z / h; reach = spread * (1 - t) ** .82 + .10
        for q in range(int(5 + 6 * (1 - t))):
            a = r.uniform(0, math.tau); L = reach * r.uniform(.72, 1.12); drop = L * r.uniform(.25, .42) * (1 - .8 * t); ca, sa = math.cos(a), math.sin(a)
            def spot(u, side, lift=0.): # along the bough, across it, above it
                x = u * L; zz = z - drop * max(0, u) ** 1.4 + .16 * L * max(0, u - .7) + lift; return (ca * x - sa * side, sa * x + ca * side, zz)
            n = max(4, int(L * 4.5))
            for j in range(n):                       # side shoots, two a step, each a hanging sliver
                u = (j + .6) / n; w = L * .34 * (1 - u * .72) * r.uniform(.7, 1.15); g = .5 / n + .045
                for s in (-1, 1):
                    base = len(v); tip = spot(min(1.06, u + .10), s * w, -.30 * w - r.uniform(0, .07)); v += [spot(u - g, 0), spot(u + g, 0, .01), tip]; f.append((base, base + 1, base + 2)); i.append(0)
            if r.random() < .80 - .1 * t:            # a pad of snow lying on the bough
                base = len(v); m = 4; ww = L * r.uniform(.11, .20); th = .05 + .05 * L * r.uniform(.5, 1)
                for j in range(m + 1):
                    u = .18 + .78 * j / m; e = math.sin(math.pi * (.08 + .84 * j / m)); v += [spot(u, -ww * e, -.10 * ww), spot(u, 0, th * e), spot(u, ww * e, -.10 * ww)]
                for j in range(m):
                    o = base + 3 * j; f += [(o, o + 3, o + 4, o + 1), (o + 1, o + 4, o + 5, o + 2)]; i += [1, 1]
        z += h * .021 * (1.15 - .55 * t) * r.uniform(.8, 1.2)
    n0 = len(b.v); b.v += v; b.f += [tuple(n0 + x for x in q) for q in f]; s0, s1 = b.slot(NEEDLE), b.slot(ON_TREES); b.i += [s1 if x else s0 for x in i]; b.s += [bool(x) for x in i]
    return b.make('spruce%d' % k)

def birch(k):
    r = np.random.default_rng(300 + k); b = Build(); h = r.uniform(11, 17)
    def limb(p, d, L, rad, depth):
        steps = 5 if depth == 0 else 3
        for s in range(steps):
            d2 = (d + Vector(r.normal(0, .07 + .05 * depth, 3)) + Vector((0, 0, .05 if depth < 2 else -.10))).normalized(); q = p + d2 * (L / steps); r2 = rad * (.80 if depth else .84)
            b.tube(p, q, rad, BIRCH if rad > .035 else TWIG, r2, 6 if depth == 0 else 3, False)
            if depth < 4 and (depth or s > 0):
                for _ in range(2 if depth else 3):
                    side = Vector(r.normal(0, 1, 3)); side = (side - side.project(d2)).normalized(); limb(q, (d2 * .75 + side * r.uniform(.5, .9)).normalized(), L * r.uniform(.36, .55), r2 * .45, depth + 1)
            p, d, rad = q, d2, r2
    limb(Vector((0, 0, -.5)), Vector((.03, .02, 1)).normalized(), h, .15, 0); return b.make('birch%d' % k)

SPRUCES, BIRCHES = [spruce(k) for k in range(7)], [birch(k) for k in range(3)]

# ------------------------------------------------------------------ the shot: train and camera
SPEED0, SPEED1 = 40., 25.
def travel(t):                                        # metres the train has covered since the start
    u = np.linspace(0, t, 200); return float(np.trapezoid(SPEED1 + (SPEED0 - SPEED1) * (1 - smooth(1.5, 7.5, u)), u))
TOTAL = travel(SECONDS); HERO_WINDOW = .0
def hero_at(t): return travel(t) - TOTAL              # x of the carriage we end up in; 0 on the last frame

def ease(t, a, b, p=2.):
    u = min(max((t - a) / (b - a), 0), 1); return u ** p / (u ** p + (1 - u) ** p)
def spline(keys, t):
    """Smooth interpolation through (time, vector) keys with matched velocities (Catmull-Rom in time)."""
    T = [k[0] for k in keys]; P = [Vector(k[1]) for k in keys]
    if t <= T[0]: return P[0].copy()
    if t >= T[-1]: return P[-1].copy()
    i = max(j for j in range(len(T) - 1) if T[j] <= t); h = T[i + 1] - T[i]; u = (t - T[i]) / h
    def m(j):
        if j == 0: return (P[1] - P[0]) / (T[1] - T[0]) * .6
        if j == len(T) - 1: return P[0] * 0
        return (P[j + 1] - P[j - 1]) / (T[j + 1] - T[j - 1])
    return P[i] * (2 * u ** 3 - 3 * u ** 2 + 1) + m(i) * h * (u ** 3 - 2 * u ** 2 + u) + P[i + 1] * (-2 * u ** 3 + 3 * u ** 2) + m(i + 1) * h * (u ** 3 - u ** 2)

# world-space opening, then positions relative to the carriage window
EYE_W = [(0, (120, -215, 44)), (4, (70, -160, 30)), (8, (0, -90, 16))]
AIM_W = [(0, (-250, 120, 6)), (4, (-170, 60, 5)), (8, (-60, 0, 4))]
EYE_T = [(2.5, (185, -120, 26)), (4.4, (108, -46, 9.5)), (5.8, (68, -13, 3.3)), (6.8, (38, -8.6, 2.9)), (7.8, (10, -7.2, 2.75)), (8.7, (.9, -4.0, 2.62)), (9.45, (.0, -1.55, 2.60)), (10.3, (-.01, -.72, 2.58)), (12, (-.02, -.40, 2.55))]
AIM_T = [(2.5, (30, 0, 4)), (4.4, (52, 0, 4.2)), (5.8, (50, 0, 3.3)), (6.8, (22, 0, 2.8)), (7.8, (2.4, 0, 2.62)), (8.7, (.05, 1.0, 2.50)), (9.45, (0, 1.3, 2.40)), (10.3, (0, 1.4, 2.32)), (12, (0, 1.4, 2.29))]
def view(t):
    w = float(smooth(1.6, 4.6, t)); base = Vector((hero_at(t), 0, 0)); eye = spline(EYE_W, t).lerp(base + spline(EYE_T, t), w); aim = spline(AIM_W, t).lerp(base + spline(AIM_T, t), w)
    return eye, aim
PATH = [view(k / 4)[0] for k in range(SECONDS * 4 + 1)]

# ------------------------------------------------------------------ planting
def plant():
    n = 0
    def clear(x, y, z, r):
        return all((p.x - x) ** 2 + (p.y - y) ** 2 > (r + .10 * abs(p.z - z)) ** 2 or p.z > z + 26 for p in PATH)
    def go(x, y, birchy, s=1.):
        nonlocal n
        z = float(land(x, y)); m = random.choice(BIRCHES if birchy else SPRUCES)
        o = put(m, 't', (x, y, z - .2), None, (random.uniform(-.03, .03), random.uniform(-.03, .03), random.uniform(0, 6.28)), (s * random.uniform(.8, 1.2),) * 3); n += 1
    for _ in range(60000):
        x, y = random.uniform(-1500, 900), random.uniform(-520, 1500); d = y - float(bend(x)); a = abs(d)
        if a < 11 or n > 9000: continue
        patch = float(fbm(np.array(x / 90.), np.array(y / 90.), 21, 3)); church = math.hypot(x - CHURCH[0], y - CHURCH[1])
        want = (float(smooth(14, 60, d)) * (.30 + 1.6 * max(0, patch - .36)) + float(smooth(150, 700, d)) * .5) if d > 0 else (.07 + 1.3 * max(0, patch - .47) + .55 * float(smooth(220, 600, -d))) * (0 if 105 < -d < 180 else 1)
        if church < 85 or (-430 < x < -120 and 20 < d < 190 and random.random() < .93): continue      # leave the church in view
        if random.random() > want * (1. if a < 400 else .8): continue
        if d < 0 and not clear(x, y, float(land(x, y)), 9): continue
        go(x, y, random.random() < (.30 if a < 70 else .06))
    for _ in range(66): # birches by the line, for scale and for speed in the window
        x, d = random.uniform(-330, 480), random.uniform(9, 24); go(x, d + float(bend(x)), True, .9)
    tufts = []
    for k in range(4):
        r = np.random.default_rng(500 + k); v, f = [], []
        for _ in range(46):
            a, h, lean = r.uniform(0, 6.28), r.uniform(.25, .85), r.uniform(.05, .45); x, y = r.normal(0, .16, 2); c, s = math.cos(a), math.sin(a); base = len(v); w = .006
            for u, wd in ((0, w), (.5, w * .8), (1, .0015)): px, py, pz = x + c * lean * h * u * u, y + s * lean * h * u * u, h * u - .12; v += [(px - s * wd, py + c * wd, pz), (px + s * wd, py - c * wd, pz)]
            f += [(base, base + 1, base + 3, base + 2), (base + 2, base + 3, base + 5, base + 4)]
        tufts.append(mesh('tuft', v, f, [plain('dry grass', (.21, .135, .075), .9)]))
    for _ in range(5200):
        x = random.uniform(-330, 420); d = (3.6 + abs(random.gauss(0, 9))) * random.choice((-1, -1, 1)); y = d + float(bend(x))
        if fbm(np.array(x / 11.), np.array(y / 11.), 40, 3) < .43: continue
        put(random.choice(tufts), 'g', (x, y, float(land(x, y))), None, (0, 0, random.uniform(0, 6.28)), (random.uniform(.6, 1.3),) * 3)
    print('trees', n)
plant()

# ------------------------------------------------------------------ church and village
def church():
    b = Build(); white = plain('plaster', (.66, .64, .62), .8, grain=.12, scale=1.); gold = plain('gold', (.95, .58, .17), .22, 1., grain=.15); teal = plain('tin roof', (.05, .12, .11), .5)
    onion = [(.62, 0), (.66, .25), (1.0, .8), (1.16, 1.35), (1.08, 1.95), (.78, 2.55), (.42, 3.05), (.17, 3.5), (.06, 4.0), (0, 4.3)]
    def drum(x, y, z, r, h):
        b.tube((x, y, z), (x, y, z + h), r, white, n=24)
        for k in range(8):
            a = k * math.tau / 8; c, s = math.cos(a), math.sin(a); p = Vector((x + c * r * 1.005, y + s * r * 1.005, 0)); q = Vector((-s, c, 0)) * r * .12
            b.add([p - q + Vector((0, 0, z + h * .25)), p + q + Vector((0, 0, z + h * .25)), p + q + Vector((0, 0, z + h * .8)), p - q + Vector((0, 0, z + h * .8))], [(0, 1, 2, 3)], FARWIN)
        b.tube((x, y, z + h), (x, y, z + h + .25 * r), r * 1.14, white, n=24); k = r * 1.18
        b.lathe([(p * k, q * k) for p, q in onion], gold, (x, y, z + h + .25 * r)); t = z + h + .25 * r + 4.2 * k
        b.box((x - .05 * r, y - .05 * r, t), (x + .05 * r, y + .05 * r, t + 1.5 * r), gold); b.box((x - .42 * r, y - .04 * r, t + .85 * r), (x + .42 * r, y + .04 * r, t + .95 * r), gold)
    b.box((-8, -8, -3), (8, 8, 11), white); b.box((-8.5, -8.5, 11), (8.5, 8.5, 11.6), white); b.add([(-8.5, -8.5, 11.6), (8.5, -8.5, 11.6), (8.5, 8.5, 11.6), (-8.5, 8.5, 11.6), (0, 0, 15)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], ON_TREES)
    drum(0, 0, 12, 2.9, 6.5)
    for x in (-5, 5):
        for y in (-5, 5): drum(x, y, 11.6, 1.45, 3.6)
    for x in (-4.6, 0, 4.6):
        for s in (-1, 1): b.box((x - .55, s * 8.02, 3), (x + .55, s * 7.9, 7), FARWIN); b.box((s * 8.02, x - .55, 3), (s * 7.9, x + .55, 7), FARWIN)
    # bell tower
    b.box((14, -3.2, -3), (20.4, 3.2, 13), white); b.box((14.5, -2.7, 13), (19.9, 2.7, 19), white); b.box((8, -2.4, -3), (14, 2.4, 6), white)
    for s in (-1, 1): b.box((16.3, s * 2.72, 14), (18.1, s * 2.6, 17.6), FARWIN); b.box((17.2 + s * 2.72, -.9, 14), (17.2 + s * 2.6, .9, 17.6), FARWIN)
    b.add([(14.2, -3, 19), (20.2, -3, 19), (20.2, 3, 19), (14.2, 3, 19), (17.2, 0, 26)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], teal); drum(17.2, 0, 24.4, .8, 1.6)
    put(b.make('church'), at=(*CHURCH, float(land(*CHURCH)) + .5), rot=(0, 0, -.5), scale=(1.45,) * 3)
    log = plain('logs', (.075, .045, .030), .9, grain=.3); r = random.Random(3)
    for k in range(13):
        h = Build(); w, d = r.uniform(3.2, 4.6), r.uniform(4, 6); h.box((-w, -d, -2), (w, d, 3), log); t = 3 + w * .95
        h.add([(-w - .6, -d - .5, 2.7), (w + .6, -d - .5, 2.7), (w + .6, d + .5, 2.7), (-w - .6, d + .5, 2.7), (0, -d - .5, t), (0, d + .5, t)], [(0, 4, 5, 3), (1, 2, 5, 4)], ON_TREES); h.add([(-w, -d, 3), (w, -d, 3), (0, -d, t - .4)], [(0, 1, 2)], log)
        for x in (-w * .5, w * .5): h.box((x - .42, -d - .02, .9), (x + .42, -d + .05, 2.1), FARWIN)
        for y in (-d * .5, d * .5): h.box((w - .05, y - .42, .9), (w + .02, y + .42, 2.1), FARWIN)
        h.box((.6, 0, 3), (1.3, .7, t + 1.), log); x, y = CHURCH[0] + r.uniform(35, 190), CHURCH[1] + r.uniform(-125, 10)
        put(h.make('izba'), at=(x, y, float(land(x, y)) + .3), rot=(0, 0, r.uniform(-.9, .3)))
church()

# ------------------------------------------------------------------ the line
def line():
    b = Build(); xs = np.arange(-700, 640, 6.)
    for s in (-.76, .76):
        for a, c in zip(xs[:-1], xs[1:]):
            ya, yc = float(bend(a)) + s, float(bend(c)) + s; z0, z1, w = .02, .18, .036
            b.add([(a, ya - w, z0), (c, yc - w, z0), (c, yc - w, z1), (a, ya - w, z1), (a, ya + w, z0), (c, yc + w, z0), (c, yc + w, z1), (a, ya + w, z1)], [(0, 1, 2, 3), (3, 2, 6, 7), (5, 4, 7, 6)], STEEL)
    tie = plain('sleeper', (.045, .034, .028), .9)
    for x in np.arange(-420, 200, .6):
        y = float(bend(x)); b.box((x - .12, y - 1.3, -.06), (x + .12, y + 1.3, .05), tie)
    put(b.make('rails'), at=(0, 0, .0))
line()

# ------------------------------------------------------------------ carriages
WZ0, WZ1, WW, BAY, BAYS, HALF, SIDE = 2.06, 3.00, 1.06, 1.94, 9, 11.9, 1.47      # window sill, head, width; compartment pitch; half length and width
FLOOR, TOP = 1.28, 3.62
def edge_pane(b_name, w, h, mat, n=16):
    v, f, e = [], [], []
    for j in range(n + 1):
        for i in range(n + 1): x, z = (i / n - .5) * w, (j / n - .5) * h; v.append((x, 0, z)); e.append(1 - min(1, min(w / 2 - abs(x), h / 2 - abs(z)) / .20))
    for j in range(n):
        for i in range(n): k = j * (n + 1) + i; f.append((k, k + 1, k + n + 2, k + n + 1))
    m = mesh(b_name, v, f, [mat], flat=False); m.attributes.new('edge', 'FLOAT', 'POINT').data.foreach_set('value', e); return m
PANE_MESH, CLEAR_MESH = edge_pane('window pane', WW, WZ1 - WZ0, FROSTED), edge_pane('inner pane', WW, WZ1 - WZ0, PANE)

def wall_with_holes(b, y0, y1, x0, x1, z0, z1, holes, mat):
    """A slab along x with rectangular openings (x0, x1, z0, z1)."""
    x = x0
    for a, c, lo, hi in sorted(holes):
        b.box((x, y0, z0), (a, y1, z1), mat); b.box((a, y0, z0), (c, y1, lo), mat) if lo > z0 else None; b.box((a, y0, hi), (c, y1, z1), mat); x = c
    b.box((x, y0, z0), (x1, y1, z1), mat)

BAYX = [(k - BAYS // 2) * BAY for k in range(BAYS)]
def carriage(hero):
    b = Build(); holes = [(x - WW / 2, x + WW / 2, WZ0, WZ1) for x in BAYX]
    for s in (-1, 1):
        wall_with_holes(b, s * SIDE, s * (SIDE - .05), -HALF, HALF, 1.0, 3.50, holes, GREEN); wall_with_holes(b, s * (SIDE - .05), s * (SIDE - .075), -HALF + .1, HALF - .1, FLOOR, TOP - .1, holes, WALLS)
        for z in np.arange(1.14, 1.95, .115): b.box((-HALF, s * SIDE, z), (HALF, s * (SIDE + .016), z + .05), GREEN)         # pressed ribs
        for z in (2.0, 3.10): b.box((-HALF, s * SIDE, z), (HALF, s * (SIDE + .012), z + .03), CREAM)
        for x0, x1, z0, z1 in holes:                                                                                         # frames
            for q in ((x0 - .05, x1 + .05, z0 - .05, z0), (x0 - .05, x1 + .05, z1, z1 + .05), (x0 - .05, x0, z0, z1), (x1, x1 + .05, z0, z1)):
                b.box((q[0], s * (SIDE + .025), q[2]), (q[1], s * (SIDE - .10), q[3]), BLACK if s < 0 or not hero else BRASS)
    arc = [(SIDE + .05, 3.46), (SIDE - .06, 3.62), (SIDE - .30, 3.80), (.75, 3.97), (.35, 4.05), (0, 4.07)]; arc = arc + [(-y, z) for y, z in arc[-2::-1]]
    for mat, lift, L in ((ROOF, 0, HALF + .05), (ON_TREES, .07, HALF - .1)):
        pts = arc if not lift else [(y, z + lift * (1 - (y / SIDE) ** 4)) for y, z in arc[1:-1]]
        n = len(pts); v = [(-L, y, z) for y, z in pts] + [(L, y, z) for y, z in pts]; b.add(v, [(k, k + 1, n + k + 1, n + k) for k in range(n - 1)] + [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))], mat, bool(lift))
    for x in np.arange(-10, 11, 2.5): b.tube((x, 0, 4.05), (x, 0, 4.30), .13, ROOF, n=12); b.tube((x, 0, 4.30), (x, 0, 4.40), .20, ON_TREES, .10, n=12)
    for s in (-1, 1): b.box((s * HALF, -SIDE, 1.0), (s * (HALF - .06), SIDE, 3.6), GREEN); b.box((s * HALF, -.55, 1.1), (s * (HALF + .45), .55, 3.3), BLACK)
    b.box((-HALF, -SIDE, .95), (HALF, SIDE, FLOOR - .02), BLACK); b.box((-HALF + .1, -1.42, FLOOR - .02), (HALF - .1, 1.42, FLOOR), LINO); b.box((-HALF + .1, -1.42, TOP), (HALF - .1, 1.42, TOP + .03), CEIL)
    for x0, x1 in ((-3.2, -1.2), (.6, 3.4)): b.box((x0, -1.2, .45), (x1, 1.2, .95), BLACK)
    for bx in (-8.2, 8.2):
        b.box((bx - 1.75, -1.12, .42), (bx + 1.75, 1.12, .66), BLACK)
    # corridor wall with a door to every compartment; the one we use stands open
    doors = [(x - .36, x + .36, FLOOR, 3.30) for x in BAYX]; wall_with_holes(b, -.70, -.66, -HALF + .1, HALF - .1, FLOOR, TOP, doors, WALLS)
    for x in BAYX:
        open_ = hero and abs(x) < .1
        if open_: b.box((x + .38, -.735, FLOOR), (x + 1.08, -.705, 3.29), WALLS)
        else: b.box((x - .36, -.69, FLOOR), (x + .36, -.67, 3.30), WALLS); b.box((x + .22, -.71, 2.25), (x + .27, -.69, 2.4), BRASS)
        for z in (3.31,): b.box((x - .42, -.715, z), (x + .42, -.70, z + .05), BRASS)
        b.box((x - .15, -1.15, TOP - .03), (x + .15, -.95, TOP - .001), CEILING_LAMP); b.box((x - .16, .25, TOP - .03), (x + .16, .55, TOP - .001), CEILING_LAMP) if not (hero and abs(x) < .1) else None
        b.box((x + BAY / 2 - .02, -.66, FLOOR), (x + BAY / 2 + .02, 1.40, TOP), WALLS)
        for s in (-1, 1):                                                       # berths
            e = x + s * (BAY / 2 - .02); b.box((e, -.60, FLOOR + .1), (e - s * .60, 1.38, FLOOR + .47), SEAT); b.box((e, -.60, FLOOR + .47), (e - s * .10, 1.38, FLOOR + 1.05), SEAT)
    b.tube((-HALF + .2, -1.36, 2.02), (HALF - .2, -1.36, 2.02), .018, BRASS, n=10)
    return b.make('carriage hero' if hero else 'carriage')

def wheel(r, spokes=0, mat=BLACK):
    b = Build(); b.lathe([(r * .95, -.07), (r, -.07), (r * 1.0, .05), (r * 1.06, .06), (r * 1.06, .09), (r * .95, .09), (r * .95, -.07)], STEEL, axis='Y', n=44)
    if spokes:
        b.tube((0, -.09, 0), (0, .10, 0), r * .20, mat, n=20)
        for k in range(spokes): a = k * math.tau / spokes; b.tube((r * .15 * math.cos(a), 0, r * .15 * math.sin(a)), (r * .9 * math.cos(a), 0, r * .9 * math.sin(a)), .045, mat, .033, 8, False)
        b.lathe([(r * .80, -.05), (r * .96, -.055), (r * .96, .055), (r * .80, .05), (r * .80, -.05)], mat, axis='Y', n=44)
    else: b.tube((0, -.05, 0), (0, .05, 0), r * .92, mat, n=30)
    return b.make('wheel')

# ------------------------------------------------------------------ the locomotive: a green Soviet 4-8-4 with red wheels
HEAD = glow('headlamp', (1, .80, .52), 160.)
def locomotive():
    b = Build(); boiler = 3.05
    b.lathe([(0, 9.62), (.55, 9.60), (.86, 9.50), (.93, 9.40), (.93, 7.4), (.95, 7.4), (.95, 7.32), (.97, 7.3), (.97, -.8), (1.02, -.9), (1.02, -3.2), (0, -3.2)], ENGINE, (0, 0, boiler), 'X', 48)
    b.lathe([(0, 9.70), (.12, 9.70), (.20, 9.64), (.62, 9.60)], STEEL, (0, 0, boiler), 'X'); b.lathe([(.95, 9.42), (.97, 9.36), (.955, 7.5)], BLACK, (0, 0, boiler), 'X', 48)
    for x in (5.6, 3.4, 1.2, -.9): b.lathe([(.985, x), (.985, x + .07), (.97, x + .08)], CREAM, (0, 0, boiler), 'X', 48)
    b.box((6.2, -.33, boiler + .80), (-3, .33, boiler + 1.22), ENGINE)                                                # casing on the boiler
    b.lathe([(.36, .75), (.33, .95), (.30, 1.28), (.36, 1.34), (.36, 1.38), (.27, 1.38), (.27, 1.1)], BLACK, (8.35, 0, boiler)); b.lathe([(.42, .7), (.42, 1.05), (.33, 1.26), (0, 1.32)], ENGINE, (4.4, 0, boiler))
    # five-pointed star and lamp on the smokebox
    star = [(9.74, (.30 if k % 2 == 0 else .125) * math.sin(k * math.tau / 10), boiler + (.30 if k % 2 == 0 else .125) * math.cos(k * math.tau / 10)) for k in range(10)]; b.add(star + [(9.82, 0, boiler)], [(k, (k + 1) % 10, 10) for k in range(10)], RED)
    b.tube((9.30, 0, boiler + 1.02), (9.66, 0, boiler + 1.02), .20, BLACK, .25); b.tube((9.665, 0, boiler + 1.02), (9.675, 0, boiler + 1.02), .21, HEAD)
    for s in (-1, 1):
        b.tube((9.95, s * .95, 1.75), (10.12, s * .95, 1.75), .13, BLACK, .15); b.tube((10.125, s * .95, 1.75), (10.13, s * .95, 1.75), .12, HEAD)
        b.box((9.7, s * 1.30, 2.35), (6.9, s * 1.34, 4.25), ENGINE); b.box((9.72, s * 1.285, 2.33), (6.88, s * 1.345, 2.39), CREAM)          # smoke deflectors
        b.box((9.6, s * .98, 2.18), (-3.2, s * 1.50, 2.26), ENGINE); b.box((9.6, s * 1.50, 2.12), (-3.2, s * 1.53, 2.27), CREAM)                                  # running board
        b.tube((8.55, s * 1.15, .95), (7.35, s * 1.15, .95), .40, ENGINE); b.tube((8.6, s * 1.15, 1.45), (7.3, s * 1.15, 1.45), .24, ENGINE)                       # cylinders
        for y in (boiler + .38, boiler - .1): b.tube((7.2, s * 1.03, y), (-2.8, s * 1.03, y), .022, BRASS, n=8)
        b.tube((7.3, s * 1.15, .95), (4.9, s * 1.15, .95), .045, STEEL, n=10)
    b.box((9.9, -1.45, 1.0), (10.02, 1.45, 1.62), RED); b.add([(10.0, -1.35, 1.0), (10.0, 1.35, 1.0), (10.75, 0, .35), (9.9, -1.35, .3), (9.9, 1.35, .3)], [(0, 1, 2), (0, 2, 3), (1, 4, 2)], RED)
    b.box((10.0, -1.4, 1.75), (6.8, 1.4, 1.62), ENGINE); b.box((9.9, -.6, .9), (-5.6, .6, 1.3), BLACK)
    # cab
    b.box((-3.2, -1.5, 1.7), (-5.7, 1.5, 3.9), ENGINE); b.add([(-3.0, -1.6, 3.85), (-6.1, -1.6, 3.85), (-6.1, 0, 4.25), (-3.0, 0, 4.25), (-6.1, 1.6, 3.85), (-3.0, 1.6, 3.85)], [(0, 3, 2, 1), (3, 5, 4, 2)], ON_TREES)
    for s in (-1, 1):
        for x in (-3.95, -4.95): b.box((x - .36, s * 1.51, 2.75), (x + .36, s * 1.49, 3.45), FARWIN)
    # tender
    b.box((-6.5, -1.5, 1.35), (-14.6, 1.5, 3.55), ENGINE); b.box((-7.2, -1.2, 3.5), (-12.2, 1.2, 3.75), plain('coal', (.012, .012, .013), .7, bump=1.5, scale=5.)); b.box((-6.5, -1.4, .85), (-14.6, 1.4, 1.35), BLACK); b.box((-12.2, -1.42, 3.55), (-14.5, 1.42, 3.63), ON_TREES)
    for s in (-1, 1): b.box((-6.6, s * 1.5, 2.9), (-14.5, s * 1.515, 2.95), CREAM); b.box((-6.6, s * 1.5, 1.6), (-14.5, s * 1.515, 1.65), CREAM)
    return b.make('locomotive')

class Car:
    """Something on rails: placed from its two pivots, with its wheels turning."""
    def __init__(s, body, offset, half, wheels):
        s.o = put(body); s.off, s.half, s.w = offset, half, []
        for x, r, m in wheels:
            for side in (-1, 1): s.w.append((put(m, 'w', (x, side * .80, r + .18), s.o, (0, 0, 0 if side > 0 else math.pi)), r, side))
    def place(s, x, frame):
        c = x + s.off; a, b = c - s.half, c + s.half; ya, yb = float(bend(a)), float(bend(b))
        s.o.location = ((a + b) / 2, (ya + yb) / 2, 0); s.o.rotation_euler = (0, 0, math.atan2(yb - ya, b - a)); s.o.keyframe_insert('location', frame=frame); s.o.keyframe_insert('rotation_euler', frame=frame)
        for o, r, side in s.w: o.rotation_euler[1] = side * (x / r % (math.tau * 1000)); o.keyframe_insert('rotation_euler', index=1, frame=frame)

small, big = wheel(.475), wheel(.92, 15, RED); lead = wheel(.45, 10, RED); body, hero_body = carriage(False), carriage(True)
bogies = [(bx + d, .475, small) for bx in (-8.2, 8.2) for d in (-1.2, 1.2)]
PITCH = 24.7; LOCO = PITCH + HALF + .6 + 14.6
cars = [Car(hero_body, 0, 8.2, bogies)] + [Car(body, k * PITCH, 8.2, bogies) for k in (1, -1, -2, -3, -4, -5, -6)]
engine = Car(locomotive(), LOCO, 4.5, [(x, .92, big) for x in (5.4, 3.45, 1.5, -.45)] + [(x, .45, lead) for x in (9.1, 7.0, -2.2, -3.9)] + [(x, .475, small) for x in (-7.6, -9.2, -11.9, -13.5)])
rods = []
for s in (-1, 1):
    b = Build(); b.box((-.45, -.03, -.055), (5.4, .03, .055), STEEL)
    for x in (5.4, 3.45, 1.5, -.45): b.tube((x, -.05, 0), (x, .05, 0), .11, STEEL)
    rods.append((put(b.make('coupling rod'), parent=engine.o), s))
hero = cars[0].o
for x in BAYX:
    for s in (-1, 1):
        for c in cars: put(PANE_MESH if s < 0 or c is not cars[0] else CLEAR_MESH, 'pane', (x, s * (SIDE - .03), (WZ0 + WZ1) / 2), c.o)

# light spilling out of the windows and off the engine
def lamp(kind, name, colour, power, at, parent=None, **k):
    d = bpy.data.lights.new(name, kind); d.color = colour; d.energy = power
    for a, v in k.items(): setattr(d, a, v)
    o = bpy.data.objects.new(name, d); scene.collection.objects.link(o); o.location = at; o.parent = parent; return o
beam = lamp('SPOT', 'headlight', (1, .82, .58), 90000, (9.9, 0, 4.07), engine.o, spot_size=.30, spot_blend=.8, shadow_soft_size=.2); beam.rotation_euler = (0, -math.pi / 2 + .035, 0)
def beam_fn(N):
    p = N('ShaderNodeSeparateXYZ', {0: N('ShaderNodeTexCoord').outputs['Object']}).outputs[0]
    f = N.math('MULTIPLY', N.math('POWER', N.math('SUBTRACT', 1., N.math('DIVIDE', p, 60.), 0, True), 2.6), N.math('POWER', N('ShaderNodeLayerWeight', {0: .5}).outputs[1], 1.) if False else 1.)
    face = N.math('POWER', N.math('SUBTRACT', 1., N('ShaderNodeLayerWeight', {0: .5}).outputs['Facing'], 0, True), 2.)
    e = N('ShaderNodeEmission', {0: (1, .80, .55, 1), 1: N.math('MULTIPLY', N.math('MULTIPLY', f, face), .05)}).outputs[0]; return N('ShaderNodeAddShader', {0: e, 1: N('ShaderNodeBsdfTransparent').outputs[0]}).outputs[0]
b = Build(); b.tube((0, 0, 0), (60, 0, -1.6), .20, material('beam', beam_fn, False), 3.6, 48, False); cone = put(b.make('beam'), at=(9.7, 0, 4.07), parent=engine.o)
cone.visible_shadow = cone.visible_diffuse = cone.visible_glossy = False

# ------------------------------------------------------------------ the compartment at the end of the shot
TZ = 2.04                                                       # table top
def props():
    b = Build(); y0, y1 = .60, 1.40
    b.box((-.46, y0, TZ - .035), (.46, y1, TZ), TABLE); b.box((-.46, y0 - .006, TZ - .03), (.46, y0, TZ - .005), BRASS); b.tube((0, 1.1, FLOOR), (0, 1.1, TZ - .03), .03, BRASS)
    # tea in a podstakannik
    glass = material('glass', lambda N: N('ShaderNodeMixShader', {0: N.math('MULTIPLY', N('ShaderNodeFresnel', {0: 1.5}).outputs[0], .9, 0, True), 1: N('ShaderNodeBsdfTransparent', {0: (.95, .97, .97, 1)}).outputs[0], 2: N('ShaderNodeBsdfGlossy', {0: (1, 1, 1, 1), 'Roughness': .03}).outputs[0]}).outputs[0], False)
    tea = material('tea', lambda N: N('ShaderNodeAddShader', {0: N('ShaderNodeBsdfGlass', {0: (.90, .34, .06, 1), 'Roughness': 0., 'IOR': 1.33}).outputs[0], 1: N('ShaderNodeEmission', {0: (1, .22, .03, 1), 1: .05}).outputs[0]}).outputs[0], False)
    c = Vector((.085, .84, TZ)); r = .0335
    for prof, mat in (([(0, .012), (r, .012), (r + .001, .10), (r + .002, .135), (r - .0005, .135), (r - .0025, .10), (r - .0025, .017), (0, .017)], glass), ([(0, .0172), (r - .0027, .0172), (r - .0027, .104), (0, .104)], tea)):
        q = Build(); q.lathe(prof, mat, n=64); m = q.make('tea glass'); bm = bmesh.new(); bm.from_mesh(m); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(m); bm.free(); put(m, at=c, parent=hero)
    b.lathe([(0, 0), (r + .010, 0), (r + .010, .006), (r + .004, .010), (r + .004, .014), (0, .014)], SILVER, c, n=56)
    n, rows, ro = 96, 26, r + .0035; v, f = [], []                                                                    # pierced silver sleeve
    for j in range(rows + 1):
        for i in range(n): a = i * math.tau / n; v.append((c.x + ro * math.cos(a), c.y + ro * math.sin(a), c.z + .010 + .075 * j / rows))
    for j in range(rows):
        for i in range(n):
            u, w = ((i + .5) / n * 12) % 1 - .5, (j + .5) / rows - .5; hole = (u * 1.9) ** 2 + (w * 2.7) ** 2 < .42 and not (abs(u) < .05 or abs(w) < .035) or (abs(abs(u) - .5) < .10 and .30 < abs(w) < .40)
            if not hole: f.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
    sleeve = put(mesh('podstakannik', v, f, [SILVER], flat=False), parent=hero); sleeve.modifiers.new('t', 'SOLIDIFY').thickness = .0018
    for z in (.011, .085): b.lathe([(ro + .0022 * math.cos(q), z + .0022 * math.sin(q)) for q in np.linspace(0, math.tau, 9)], SILVER, c, n=56)
    pts = [c + Vector((ro + .030 * max(0, math.sin(q)) ** .8 if 0 < q < math.pi else ro, 0, .048 + .030 * math.cos(q))) for q in np.linspace(0.02, math.pi - .02, 18)]
    for p, q in zip(pts[:-1], pts[1:]): b.tube(p, q, .0032, SILVER, n=10)
    b.tube(c + Vector((-.004, .010, .02)), c + Vector((-.028, -.012, .170)), .0014, SILVER, n=8); b.lathe([(0, 0), (.005, .004), (.0065, .012), (.004, .021), (0, .025)], SILVER, c + Vector((-.028, -.012, .166)), n=16)
    # sugar on a saucer
    china = plain('china', (.82, .81, .78), .15, haze=False, coat=.6); s = Vector((-.02, .97, TZ)); b.lathe([(0, .003), (.022, .003), (.045, .011), (.046, .0125), (.022, .006), (0, .006)], china, s, n=48)
    sugar = plain('sugar', (.92, .91, .88), .8, haze=False, bump=.5, scale=900.); put_cube = lambda x, y, z, a: cubes.append((x, y, z, a)); cubes = []; put_cube(-.012, .006, .014, .3); put_cube(.010, -.004, .014, 1.0); put_cube(.0, .004, .029, .6)
    for x, y, z, a in cubes:
        q = Build(); q.box((-.0085, -.0085, -.0075), (.0085, .0085, .0075), sugar); o = put(q.make('sugar'), at=s + Vector((x, y, z)), parent=hero, rot=(0, 0, a)); o.modifiers.new('b', 'BEVEL').width = .0012
    # lamp with a pleated shade
    L = Vector((.30, 1.12, TZ)); b.lathe([(0, 0), (.062, 0), (.064, .008), (.050, .016), (.018, .022), (.012, .035), (.016, .055), (.020, .075), (.013, .100), (.008, .125), (.008, .200)], BRASS, L, n=48)
    def shade_fn(N):
        g = N('ShaderNodeSeparateXYZ', {0: N('ShaderNodeTexCoord').outputs['Object']}).outputs[2]; h = N.math('DIVIDE', N.math('SUBTRACT', g, TZ + .165), .15)
        e = N('ShaderNodeEmission', {0: N.ramp(h, [(0, (1, .50, .17)), (.45, (1, .64, .29)), (1, (.95, .42, .13))]), 1: N.ramp(h, [(0, (.55,) * 3), (.42, (1,) * 3), (1, (.42,) * 3)])}); e2 = N('ShaderNodeEmission', {0: e.inputs[0].links[0].from_socket, 1: N.math('MULTIPLY', e.inputs[1].links[0].from_socket, 1.7)}).outputs[0]
        return N('ShaderNodeAddShader', {0: e2, 1: N('ShaderNodeBsdfDiffuse', {0: (.75, .60, .40, 1)}).outputs[0]}).outputs[0]
    v, f, n = [], [], 180
    for j, (rr, z) in enumerate(((.108, .165), (.100, .205), (.088, .255), (.074, .315))):
        for i in range(n): a = i * math.tau / n; q = rr + (.0016 if i % 2 else -.0016); v.append((L.x + q * math.cos(a), L.y + q * math.sin(a), L.z + z))
    for j in range(3): f += [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for i in range(n)]
    put(mesh('shade', v, f, [material('shade', shade_fn, False)]), parent=hero)
    for rr, z in ((.108, .165), (.074, .315)): b.lathe([(rr + .003 * math.cos(q), z + .003 * math.sin(q)) for q in np.linspace(0, math.tau, 9)], BRASS, L, n=60)
    lamp('POINT', 'table lamp', (1, .60, .28), 11, L + Vector((0, 0, .235)), hero, shadow_soft_size=.05); lamp('AREA', 'cabin light', (1, .70, .42), 5, (0, .1, TOP - .06), hero, size=.4, use_shadow=True); bpy.data.objects['cabin light'].visible_glossy = False
    # three cloth-bound volumes
    paper = plain('page edges', (.70, .62, .47), .9, haze=False, grain=.2, scale=300.); y = 0.
    for k, (col, a, w, d, h) in enumerate((((.30, .020, .022), .10, .200, .140, .030), ((.022, .085, .20), -.07, .196, .138, .028), ((.026, .125, .075), .05, .190, .134, .024))):
        cloth = plain('cloth%d' % k, col, .75, haze=False, grain=.25, scale=400., bump=.3, sheen=.2); q = Build(); w2, d2 = w / 2, d / 2; t = .0025
        q.box((-w2 + .004, -d2 + .006, t), (w2 - .004, d2 - .003, h - t), paper); q.box((-w2, -d2, 0), (w2, d2, t), cloth); q.box((-w2, -d2, h - t), (w2, d2, h), cloth); q.box((-w2, -d2 - .0015, 0), (w2, -d2 + .003, h), cloth)
        for x in (-w2 * .82, -w2 * .74, w2 * .74, w2 * .82): q.box((x - .0009, -d2 - .0019, .002), (x + .0009, -d2 - .0014, h - .002), BRASS)
        for x in np.arange(-w2 * .5, w2 * .5, .0075): q.box((x, -d2 - .0019, h * .36), (x + .0045 * random.uniform(.5, 1), -d2 - .0014, h * .62), BRASS)
        o = put(q.make('volume'), at=(-.285, 1.15, TZ + y), parent=hero, rot=(0, 0, a)); o.modifiers.new('b', 'BEVEL').width = .0008; y += h
    # an open notebook with handwriting, and a pencil
    def ink(N):
        g = N('ShaderNodeSeparateXYZ', {0: N('ShaderNodeTexCoord').outputs['Object']}); x, y = g.outputs[0], g.outputs[1]; row = N.math('MULTIPLY', y, 118.); k = N.math('FLOOR', row); inrow = N.math('SUBTRACT', row, k)
        wob = N('ShaderNodeCombineXYZ', {0: N.math('MULTIPLY', x, 420.), 1: N.math('MULTIPLY', k, 7.3), 2: 0.}).outputs[0]; word = N('ShaderNodeCombineXYZ', {0: N.math('MULTIPLY', x, 62.), 1: N.math('MULTIPLY', k, 3.1), 2: 1.}).outputs[0]
        height = N.math('MULTIPLY_ADD', N.math('SUBTRACT', N.noise(wob, 1., 2.), .5), 1.5, .46); stroke = N.math('LESS_THAN', N.math('ABSOLUTE', N.math('SUBTRACT', inrow, height)), .085); gaps = N.math('GREATER_THAN', N.noise(word, 1., 1.), .43)
        ax = N.math('ABSOLUTE', x); inside = N.math('MULTIPLY', N.math('GREATER_THAN', ax, .012), N.math('LESS_THAN', ax, .093)); inside = N.math('MULTIPLY', inside, N.math('LESS_THAN', N.math('ABSOLUTE', y), .073)); f = N.math('MULTIPLY', N.math('MULTIPLY', stroke, gaps), inside)
        rule = N.math('LESS_THAN', inrow, .05); c = N.mix(N.math('MULTIPLY', rule, .30), (.76, .69, .55, 1), (.32, .42, .60, 1)); c = N.mix(N.math('MULTIPLY', f, .88), c, (.018, .030, .105, 1)); return N('ShaderNodeBsdfPrincipled', {'Base Color': c, 'Roughness': .85}).outputs[0]
    page = material('page', ink, False); n, m = 40, 2; v, f = [], []
    for j in range(m + 1):
        for i in range(n + 1): u = (i / n - .5) * 2; a = abs(u); v.append((u * .104, (j / m - .5) * .165, .0035 + .0105 * math.sqrt(min(1, a * 5)) * (1 - .55 * a)))
    for j in range(m): f += [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for i in range(n)]
    NB = (-.115, .735, TZ); put(mesh('pages', v, f, [page], flat=False), at=NB, parent=hero, rot=(0, 0, .13)); q = Build(); q.box((-.108, -.0865, 0), (.108, .0865, .0032), plain('cover', (.10, .012, .012), .6, haze=False)); put(q.make('cover'), at=NB, parent=hero, rot=(0, 0, .13))
    q = Build(); wood = plain('pencil wood', (.62, .42, .24), .7, haze=False); q.tube((0, 0, 0), (.135, 0, 0), .0036, plain('pencil', (.42, .018, .014), .3, haze=False, coat=.5), n=6); q.tube((.135, 0, 0), (.150, 0, 0), .0036, wood, .0011, 12); q.tube((.150, 0, 0), (.154, 0, 0), .0011, BLACK, .0002, 8)
    put(q.make('pencil'), at=(-.075, .690, TZ + .0165), parent=hero, rot=(0, -.02, .55))
    # curtains: velvet to the sides, a brass rail
    b.tube((-.78, 1.33, 3.10), (.78, 1.33, 3.10), .010, BRASS, n=12)
    for s in (-1, 1):
        v, f, n, m = [], [], 120, 26
        for j in range(m + 1):
            t = j / m; z = 3.10 - t * 1.13; tie = math.exp(-((t - .70) / .16) ** 2); wd = .25 - .13 * tie
            for i in range(n + 1): u = i / n; v.append((s * (.70 - u * wd), 1.33 - .012 * tie + (.020 - .009 * tie) * math.sin(u * 47 + .7 * math.sin(t * 4)) * (.55 + .45 * min(1, t * 6)), z))
        for j in range(m): f += [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for i in range(n)]
        o = put(mesh('curtain', v, f, [VELVET], flat=False), parent=hero); o.modifiers.new('t', 'SOLIDIFY').thickness = .003; b.box((s * .705, 1.295, 2.292), (s * .565, 1.360, 2.316), BRASS)
    for s in (-1, 1): # pillows on the berths
        v, f, n = [], [], 18
        for j in range(n + 1):
            for i in range(n + 1): x, y = i / n * 2 - 1, j / n * 2 - 1; k = max(0, (1 - x * x) * (1 - y * y)) ** .38; v.append((x * .15 * (1 - .10 * y * y), y * .24 * (1 - .08 * x * x), .085 * k + .006 * math.sin(x * 9 + y * 5) * k))
        for j in range(n): f += [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for i in range(n)]
        put(mesh('pillow', v, f, [LINEN], flat=False), at=(s * .70, 1.02, FLOOR + .475), parent=hero, rot=(0, -s * .16, s * .12))
    # steam over the tea: two thin veils that turn slowly
    def steam_fn(N):
        g = N('ShaderNodeTexCoord').outputs['Object']; sep = N('ShaderNodeSeparateXYZ', {0: g}); t = N('ShaderNodeValue'); t.outputs[0].default_value = 0; d = t.outputs[0].driver_add('default_value').driver; d.expression = 'frame/%d' % FPS
        up = N('ShaderNodeCombineXYZ', {0: N.math('MULTIPLY', sep.outputs[0], 38.), 1: t.outputs[0], 2: N.math('MULTIPLY_ADD', sep.outputs[2], 13., N.math('MULTIPLY', t.outputs[0], -.95))}).outputs[0]
        n = N('ShaderNodeTexNoise', {'Vector': up, 'Scale': 1., 'Detail': 3., 'Distortion': 1.1}).outputs[0]; h = N.math('DIVIDE', sep.outputs[2], .19); x = N.math('DIVIDE', sep.outputs[0], N.math('MULTIPLY_ADD', h, .018, .022))
        body = N.math('SUBTRACT', 1., N.math('MULTIPLY', x, x), 0, True); fade = N.math('MULTIPLY', N.math('MULTIPLY', h, 6., 0, True), N.math('POWER', N.math('SUBTRACT', 1., h, 0, True), 1.4))
        a = N.math('MULTIPLY', N.math('MULTIPLY', N.math('POWER', N.math('MULTIPLY_ADD', n, 2.6, -1.05, True), 1.6), body), fade); return N('ShaderNodeMixShader', {0: N.math('MULTIPLY', a, .34), 1: N('ShaderNodeBsdfTransparent').outputs[0], 2: N('ShaderNodeBsdfTranslucent', {0: (.95, .93, .90, 1)}).outputs[0]}).outputs[0]
    veil = material('steam', steam_fn, False)
    for a in (0, .9): o = put(mesh('steam', [(-.045, 0, 0), (.045, 0, 0), (.045, 0, .19), (-.045, 0, .19)], [(0, 1, 2, 3)], [veil]), at=c + Vector((0, 0, .108)), parent=hero, rot=(0, 0, a)); o.visible_shadow = False
    put(b.make('table things'), parent=hero)
props()

# ------------------------------------------------------------------ smoke from the chimney: puffs that stay behind in the air
def smoke_fn(N):
    p = N('ShaderNodeTexCoord').outputs['Object']; info = N('ShaderNodeObjectInfo'); r = N('ShaderNodeVectorMath', {0: p}, operation='LENGTH').outputs['Value']
    shifted = N('ShaderNodeVectorMath', {0: p, 1: N('ShaderNodeVectorMath', {0: info.outputs['Random'], 3: 40.}, operation='SCALE').outputs[0]}).outputs[0]
    n = N.noise(shifted, 1.7, 4., .6); body = N.math('SUBTRACT', N.math('MULTIPLY_ADD', n, 1.7, .08), N.math('MULTIPLY', r, 1.15), 0, True); fade = N('ShaderNodeSeparateColor', {0: info.outputs['Color']}).outputs[0]
    return N('ShaderNodeVolumePrincipled', {'Color': (.97, .96, .97, 1), 'Density': N.math('MULTIPLY', N.math('MULTIPLY', body, fade), 5.), 'Anisotropy': .35, 'Emission Strength': N.math('MULTIPLY', N.math('MULTIPLY', body, fade), 1.25), 'Emission Color': (.46, .34, .38, 1)}).outputs[0]
smoke = bpy.data.materials.new('smoke'); smoke.use_nodes = True; N = Nodes(smoke.node_tree); N('ShaderNodeOutputMaterial', {1: smoke_fn(N)})
b = Build(); b.lathe([(math.sin(a), -math.cos(a)) for a in np.linspace(0, math.pi, 10)], smoke, n=16); PUFF = b.make('puff')
puffs, GAP = [], .08
for k in range(int((SECONDS + 4) / GAP)):
    born = -4 + k * GAP; r = random.Random(k); o = put(PUFF, 'puff', rot=(r.uniform(0, 6), r.uniform(0, 6), r.uniform(0, 6))); puffs.append((o, born, r.uniform(-1, 1), r.uniform(.85, 1.2)))
def place_puffs(t, frame):
    for o, born, jig, size in puffs:
        age = t - born; on = 0 < age < 4. and t < 8.7 and not A.nosmoke; o.hide_render = not on; o.keyframe_insert('hide_render', frame=frame)
        x = hero_at(born) if born >= 0 else -TOTAL + SPEED0 * born; x += LOCO + 8.35; age = max(age, 0); follow = 7 * (1 - math.exp(-age * 1.6))
        o.location = (x + follow, float(bend(x)) + jig * .3 * age + 1.0 * age, 4.6 + 6.2 * (1 - math.exp(-age * .55)) + jig * .3); o.scale = (size * (.62 + 1.45 * age ** .72),) * 3; k = max(0, 1 - age / 4.) ** 1.5 / (1 + 1.1 * age); o.color = (k, k, k, 1)
        o.keyframe_insert('location', frame=frame); o.keyframe_insert('scale', frame=frame); o.keyframe_insert('color', frame=frame)

# ------------------------------------------------------------------ falling snow, hanging along the whole flight path
FLIGHT = [view(k / 16)[0] - Vector((0, 0, 8 - .9 * k / 16)) for k in range(SECONDS * 16 + 1)]      # the flakes sink while the camera flies
def flakes():
    pts = []
    for k in range(24000):
        p = PATH[int(random.random() ** .8 * (len(PATH) - 1))]; q = Vector((p.x + random.gauss(0, 16), p.y + random.gauss(0, 13), p.z + random.uniform(-9, 26)))
        if abs(q.y - float(bend(q.x))) > 2.6 and q.z > float(land(q.x, q.y)) and min((q - s).length for s in FLIGHT) > 7: pts.append(q)      # nothing close enough to smear across the lens
    for k in range(15000): # beyond the far window
        pts.append(Vector((random.uniform(-190, 240), random.uniform(2.6, 22), random.uniform(0, 22))))
    v, f = [], []
    for q in pts:
        r = random.uniform(.009, .021); n = len(v); v += [q + d * r for d in BALL]; f += [(n + a, n + b, n + c) for a, b, c in BALLF]
    lit = material('flake', lambda N: N('ShaderNodeAddShader', {0: N('ShaderNodeBsdfTranslucent', {0: (.9, .93, .98, 1)}).outputs[0], 1: N('ShaderNodeEmission', {0: (.40, .42, .58, 1), 1: .75}).outputs[0]}).outputs[0])
    o = put(mesh('flakes', v, f, [lit])); o.visible_shadow = False; return o
G = (1 + 5 ** .5) / 2; BALL = [Vector(p).normalized() for p in ((-1, G, 0), (1, G, 0), (-1, -G, 0), (1, -G, 0), (0, -1, G), (0, 1, G), (0, -1, -G), (0, 1, -G), (G, 0, -1), (G, 0, 1), (-G, 0, -1), (-G, 0, 1))]
BALLF = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
falling = flakes()

# ------------------------------------------------------------------ sky, camera, animation
world = bpy.data.worlds.new('dusk'); scene.world = world; world.use_nodes = True; N = Nodes(world.node_tree)
d = N('ShaderNodeTexCoord').outputs['Generated']; sep = N('ShaderNodeSeparateXYZ', {0: d}); base = sky_colour(N, d)
over = N('ShaderNodeCombineXYZ', {0: N.math('DIVIDE', sep.outputs[0], N.math('ADD', N.math('ABSOLUTE', sep.outputs[2]), .10)), 1: N.math('DIVIDE', sep.outputs[1], N.math('ADD', N.math('ABSOLUTE', sep.outputs[2]), .10)), 2: 0.}).outputs[0]
cl = N('ShaderNodeTexNoise', {'Vector': N('ShaderNodeMapping', {'Vector': over, 'Location': (3.37, 1.71, 5.3), 'Rotation': (0, 0, .7), 'Scale': (.62, 1.15, 1)}).outputs[0], 'Scale': 1.1, 'Detail': 9., 'Roughness': .56, 'Distortion': .35}).outputs[0]
cover = N.math('MULTIPLY', N.math('MULTIPLY_ADD', cl, 3.4, -1.65, True), .72); to = N('ShaderNodeVectorMath', {0: d, 1: GLOW}, operation='DOT_PRODUCT').outputs['Value']
lit = N.mix(N.math('POWER', N.math('MULTIPLY_ADD', to, .5, .5, True), 3.), (.035, .045, .090, 1), (.62, .19, .12, 1)); col = N.mix(cover, base, lit)
N('ShaderNodeOutputWorld', {0: N('ShaderNodeBackground', {0: col, 1: 1.}).outputs[0]})
sun = lamp('SUN', 'afterglow', (1, .46, .24), .30, (0, 0, 0), angle=.35); sun.rotation_euler = Vector((GLOW.x, GLOW.y, .085)).to_track_quat('Z', 'Y').to_euler()

cam = bpy.data.objects.new('camera', bpy.data.cameras.new('camera')); scene.collection.objects.link(cam); scene.camera = cam; cam.data.sensor_width = 36; cam.data.clip_start = .02; cam.data.clip_end = 9000; cam.rotation_mode = 'QUATERNION'; cam.data.dof.use_dof = True
tall = H > W; cam.data.sensor_fit = 'VERTICAL' if tall else 'HORIZONTAL'
last = None
for frame in range(0, END + 2):
    t = max(0., (frame - 1) / FPS); x = hero_at(min(t, SECONDS)) + max(0, t - SECONDS) * SPEED1
    for c in cars + [engine]: c.place(x, frame)
    for o, s in rods: a = -x / .92 + (math.pi / 2 if s > 0 else 0); o.location = (.33 * math.sin(-a), s * .97, 1.10 + .33 * math.cos(a)); o.keyframe_insert('location', frame=frame)
    place_puffs(t, frame); falling.location = (0, 0, 8 - .9 * t); falling.keyframe_insert('location', frame=frame)
    eye, aim = view(t); sway = float(smooth(4, 8, t)) * (1 - .75 * float(smooth(9, 11.5, t))); eye = eye + Vector((.010 * math.sin(t * math.tau * 5 / 6), .006 * math.sin(t * math.tau * 7 / 6), .014 * math.sin(t * math.tau + 1))) * sway
    q = (aim - eye).to_track_quat('-Z', 'Y') @ Quaternion((0, 0, 1), -.10 * math.sin(math.pi * float(smooth(4, 8.6, t)))); q = -q if last and last.dot(q) < 0 else q; last = q.copy()
    cam.location = eye; cam.rotation_quaternion = q; cam.keyframe_insert('location', frame=frame); cam.keyframe_insert('rotation_quaternion', frame=frame)
    inside = float(smooth(8.6, 10.8, t)); wide = 30 + (24 - 30) * float(smooth(3, 8.5, t)); cam.data.lens = wide + (25 - wide) * inside if not tall else 26 + 2 * inside; cam.data.keyframe_insert('lens', frame=frame)
    cam.data.dof.focus_distance = max(.2, (aim - eye).length * (1 - inside) + inside * 1.24); cam.data.dof.aperture_fstop = 2.8 * (1 - inside) + 2.2 * inside; cam.data.dof.keyframe_insert('focus_distance', frame=frame); cam.data.dof.keyframe_insert('aperture_fstop', frame=frame)
def linear(action):
    curves = getattr(action, 'fcurves', None) or [c for l in action.layers for s in l.strips for bag in s.channelbags for c in bag.fcurves]
    for c in curves:
        for k in c.keyframe_points: k.interpolation = 'LINEAR'
for act in bpy.data.actions: linear(act)

# ------------------------------------------------------------------ render
r = scene.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y, r.fps = W, H, FPS; r.use_motion_blur = not A.noblur; r.motion_blur_shutter = .5; r.use_persistent_data = True; r.image_settings.file_format = 'JPEG'; r.image_settings.color_mode = 'RGB'; r.image_settings.quality = 98
p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
for dev in p.devices: dev.use = dev.type == 'METAL'
c = scene.cycles; c.device = 'GPU'; c.samples = A.spp; c.use_adaptive_sampling = True; c.adaptive_threshold = .02; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'
for k, v in dict(denoising_use_gpu=True, max_bounces=14, diffuse_bounces=3, glossy_bounces=3, transmission_bounces=14, transparent_max_bounces=24, volume_bounces=0, volume_biased=True, volume_step_rate=2., volume_max_steps=48, sample_clamp_indirect=6, sample_clamp_direct=30, caustics_reflective=False, caustics_refractive=False).items():
    try: setattr(c, k, v)
    except Exception as e: print('skip', k, e)
scene.view_settings.view_transform = 'AgX'; scene.view_settings.look = 'AgX - Medium High Contrast'; scene.view_settings.exposure = .75
if A.save: bpy.ops.wm.save_as_mainfile(filepath=A.save)
import os, time
a, z = map(int, A.frames.split('-')); todo = [int(x) for x in A.list.split(',')] if A.list else range(a, z + 1, A.step)
for f in todo:
    path = '%s/%04d.jpg' % (A.out, f)
    if os.path.exists(path): continue
    t0 = time.time(); scene.frame_set(f); r.filepath = path; bpy.ops.render.render(write_still=True); print('FRAME', f, round(time.time() - t0, 1), 's', flush=True)
