# Superficies "pintadas": mapas de relieve y color de mampostería irregular y losas, generados como imágenes
# periódicas, y superficies continuas esculpidas a partir de ellos (no se ensamblan bloques).
import os, math, random
import numpy as np
from scipy.spatial import cKDTree
from scipy import ndimage as ndi
from PIL import Image

TEXDIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'build_tex')
os.makedirs(TEXDIR, exist_ok=True)

# ---------------- ruido periódico ----------------
def pnoise(shape, sigma, rng):
    f = ndi.gaussian_filter(rng.standard_normal(shape), sigma, mode='wrap')
    return f / (f.std() + 1e-9)

def fbm(shape, rng, base, octaves=4, gain=0.55):
    out = np.zeros(shape); a = 1.0; s = base
    for _ in range(octaves):
        out += a * pnoise(shape, max(s, 0.6), rng); a *= gain; s /= 2
    return out / (out.std() + 1e-9)

def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

# ---------------- celdas de Voronoi periódicas con distancia exacta al borde ----------------
def cells(W, H, pts, warp=None, sy=1.0):
    box = np.array([W, H * sy], float)
    P = np.mod(np.asarray(pts, float) * [1, sy], box)
    t = cKDTree(P, boxsize=box)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float64)
    if warp is not None: xx = xx + warp[0]; yy = yy + warp[1]
    Q = np.stack([np.mod(xx, W).ravel(), np.mod(yy * sy, H * sy).ravel()], 1)
    d, i = t.query(Q, k=2)
    dv = P[i[:, 1]] - P[i[:, 0]]; dv -= np.round(dv / box) * box
    L = np.linalg.norm(dv, axis=1) + 1e-6
    e = (d[:, 1] ** 2 - d[:, 0] ** 2) / (2 * L)
    return i[:, 0].reshape(H, W), e.reshape(H, W)

def to_srgb(rgb): return np.clip(rgb, 0, 1) ** (1 / 2.2)

def save_rgb(name, rgb):
    p = os.path.join(TEXDIR, name); Image.fromarray((to_srgb(rgb) * 255).astype(np.uint8)).save(p); return p

def save_gray(name, g):
    p = os.path.join(TEXDIR, name); Image.fromarray((np.clip(g, 0, 1) * 65535).astype(np.uint16)).save(p); return p

STONE_TONES = [(0.30, 0.27, 0.23), (0.25, 0.24, 0.23), (0.33, 0.29, 0.24), (0.21, 0.19, 0.17), (0.28, 0.25, 0.21), (0.24, 0.22, 0.2)]

# ---------------- hiladas: bloques rectangulares con bordes deformados ----------------
def coursed(W, H, rows, warp, splits=0.0, sr=None, wrap_y=False):
    """rows: lista de (y0, y1, cortes_x) en píxeles, periódico en x (W). Devuelve id de bloque y distancia al borde."""
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float64)
    xx = np.mod(xx + warp[0], W); yy = np.mod(yy + warp[1], H) if wrap_y else np.clip(yy + warp[1], 0, H - 1e-3)
    y0s = np.array([r[0] for r in rows]); ri = np.clip(np.searchsorted(y0s, yy, 'right') - 1, 0, len(rows) - 1)
    ids = np.zeros((H, W), np.int64); e = np.zeros((H, W)); base = 0
    for k, (a, b, cuts) in enumerate(rows):
        m = ri == k
        if not m.any(): base += len(cuts); continue
        c = np.asarray(cuts, float); x = xx[m]
        j = np.searchsorted(c, x, 'right') - 1
        left = np.where(j < 0, c[-1] - W, c[np.clip(j, 0, None)]); jj = np.where(j < 0, len(c) - 1, j)
        right = np.where(jj + 1 < len(c), c[np.clip(jj + 1, 0, len(c) - 1)], c[0] + W)
        y = yy[m]
        ids[m] = base + jj
        e[m] = np.minimum(np.minimum(x - left, right - x), np.minimum(y - a, b - y))
        base += len(cuts)
    return ids, e, base

# ---------------- mampostería de muro ----------------
def masonry(name, Lm=8.0, Hm=3.4, ppm=128, seed=3, rough=1.0):
    """Hiladas irregulares de piedra tallada a mano, periódico en horizontal (Lm metros)."""
    rng = np.random.default_rng(seed); r = random.Random(seed)
    W, H = int(Lm * ppm), int(Hm * ppm)
    rows = []; z = 0.0
    while z < Hm:
        hh = r.choice([0.2, 0.24, 0.28, 0.32, 0.38, 0.44]) * r.uniform(0.9, 1.1)
        cuts = []; x = r.uniform(0, 0.4)
        while x < Lm - 0.2:
            cuts.append(x * ppm); x += r.uniform(0.28, 0.95) * (1.3 if hh > 0.34 else 1)
        rows.append((z * ppm, (z + hh) * ppm, cuts)); z += hh
    rows = [(H - b, H - a, c) for (a, b, c) in rows][::-1]      # la hilada 0 abajo
    warp = (fbm((H, W), rng, 6, 3) * 3.0 * rough + fbm((H, W), rng, 1.5, 2) * 0.45, fbm((H, W), rng, 6, 3) * 2.6 * rough + fbm((H, W), rng, 1.5, 2) * 0.45)
    ids, e, n = coursed(W, H, rows, warp)
    sr = np.random.default_rng(seed + 1)
    thick = sr.uniform(0.6, 1.0, n); bev = sr.uniform(5, 12, n); tilt = sr.normal(0, 0.12, (n, 2))
    tone = np.array([STONE_TONES[k] for k in sr.integers(0, len(STONE_TONES), n)]) * sr.uniform(0.7, 1.15, (n, 1))
    mort = 2.6 + 1.2 * sstep(0.3, 1.5, fbm((H, W), rng, 8, 2))
    yy, xx = np.mgrid[0:H, 0:W]
    face = sstep(mort, mort + bev[ids], e)
    pit = fbm((H, W), rng, 2.0, 3); chip = fbm((H, W), rng, 4.0, 2)
    chipped = (chip > 0.9) & (e < 14)
    hgt = face * (thick[ids] + 0.1 * pit + tilt[ids, 0] * np.sin(xx / 37.0) * 0.3) - chipped * 0.35 * face
    hgt = np.where(e < mort, 0.05 + 0.04 * pit, hgt)
    hgt = np.clip(hgt, 0, None); hgt = ndi.gaussian_filter(hgt, 0.7, mode='wrap')
    # color
    fine = fbm((H, W), rng, 1.2, 2); mid = fbm((H, W), rng, 14, 3)
    rgb = tone[ids] * (0.86 + 0.1 * fine + 0.08 * mid)[..., None]
    rgb *= (0.65 + 0.35 * sstep(0, 10, e))[..., None]       # suciedad junto a las juntas
    rgb = np.where((e < mort)[..., None], np.array([0.07, 0.062, 0.055]) * (0.8 + 0.2 * fine[..., None]), rgb)
    zf = 1 - yy / H   # 0 arriba, 1 abajo (la imagen se lee de arriba abajo)
    streak = ndi.gaussian_filter(rng.standard_normal((H, W)), (45, 1.5), mode='wrap'); streak /= streak.std()
    rgb *= (1 - 0.35 * sstep(0.4, 1.6, streak) * (0.5 + 0.5 * (1 - zf)))[..., None]    # chorretones de humedad
    damp = sstep(0.78, 1.0, zf + 0.06 * mid)
    rgb = rgb * (1 - 0.45 * damp)[..., None] + damp[..., None] * np.array([0.0, 0.006, 0.004])
    soot = sstep(0.25, 0.0, zf + 0.05 * mid)
    rgb *= (1 - 0.55 * soot)[..., None]
    rgb *= (1 - 0.25 * sstep(0.8, 2.0, mid))[..., None]
    hn = hgt / (hgt.max() + 1e-9)
    return {'h': hn, 'rgb': rgb, 'Lm': Lm, 'Hm': Hm, 'ppm': ppm,
            'hp': save_gray(name + '_h.png', hn), 'cp': save_rgb(name + '_c.png', rgb)}

# ---------------- losas de suelo ----------------
def flagstones(name, Sm=16.0, ppm=128, seed=7):
    rng = np.random.default_rng(seed); r = random.Random(seed)
    N = int(Sm * ppm)
    # hileras de losas grandes de anchura y largo variables
    rows = []; y = 0.0
    while y < Sm - 0.3:
        hh = r.choice([0.7, 0.85, 1.0, 1.15, 1.35]); hh = min(hh, Sm - y) if Sm - y - hh < 0.4 else hh
        cuts = []; x = r.uniform(0, 0.8)
        while x < Sm - 0.3:
            cuts.append(x * ppm); x += r.uniform(0.75, 2.0)
        rows.append((y * ppm, (y + hh) * ppm, cuts)); y += hh
    rows[-1] = (rows[-1][0], N, rows[-1][2])
    warp = (fbm((N, N), rng, 9, 3) * 4.5 + fbm((N, N), rng, 1.5, 2) * 0.5 + pnoise((N, N), 90, rng) * 28, fbm((N, N), rng, 9, 3) * 4.5 + fbm((N, N), rng, 1.5, 2) * 0.5 + pnoise((N, N), 90, rng) * 22)
    ids, e, n = coursed(N, N, rows, warp, wrap_y=True)
    # cascotes en algunas zonas: celdas pequeñas
    rub = sstep(1.6, 2.2, fbm((N, N), rng, 70, 2)) * 0
    pts = [(r.uniform(0, N), r.uniform(0, N)) for _ in range(int(Sm * Sm * 9))]
    rid, re_ = cells(N, N, pts, (warp[0] * 0.5, warp[1] * 0.5))
    isr = rub > 0.5
    ids = np.where(isr, n + rid, ids); e = np.where(isr, re_ * 0.8 - 3, e)
    pts = [(0, 0)] * (n + len(pts))
    n = len(pts); sr = np.random.default_rng(seed + 3)
    thick = sr.uniform(0.7, 1.0, n); bev = sr.uniform(7, 18, n); sink = sr.uniform(0, 0.3, n)
    tone = np.array([STONE_TONES[q] for q in sr.integers(0, len(STONE_TONES), n)]) * sr.uniform(0.62, 1.1, (n, 1))
    pit = fbm((N, N), rng, 1.6, 3); wear = fbm((N, N), rng, 30, 3)
    mort = 1.6 + 3.5 * sstep(0.2, 1.6, wear) + 1.2 * sstep(0.5, 1.5, fbm((N, N), rng, 3, 2))
    face = sstep(mort, mort + bev[ids], e)
    yy, xx = np.mgrid[0:N, 0:N]
    hgt = face * (thick[ids] - sink[ids] + 0.08 * pit)
    # grietas: líneas quebradas dentro de algunas losas
    crack = np.zeros((N, N), np.float32)
    from PIL import ImageDraw
    cim = Image.new('L', (N, N), 0); dr = ImageDraw.Draw(cim)
    for q in range(n):
        if sr.random() > 0.3: continue
        cx, cy = pts[q]; a = sr.uniform(0, math.pi); L = sr.uniform(0.15, 0.5) * ppm
        px, py = cx - math.cos(a) * L, cy - math.sin(a) * L; seg = []
        for s in range(8):
            px += math.cos(a) * L / 4 + sr.normal(0, 3); py += math.sin(a) * L / 4 + sr.normal(0, 3); seg.append((px % N, py % N))
        for (x0, y0), (x1, y1) in zip(seg, seg[1:]):
            if abs(x1 - x0) < N / 2 and abs(y1 - y0) < N / 2: dr.line([(x0, y0), (x1, y1)], fill=255, width=2)
    crack = ndi.gaussian_filter(np.asarray(cim, np.float32) / 255, 0.8, mode='wrap')
    hgt = hgt * (1 - 0.6 * np.clip(crack * 2, 0, 1))
    small = (np.bincount(ids.ravel(), minlength=n) < (0.22 * ppm) ** 2)[ids]      # cascotes
    hgt = np.where(small, hgt * 0.7 + 0.15 * pit.clip(0), hgt)
    hgt = np.where(e < mort, 0.08 + 0.05 * pit, hgt); hgt = np.clip(hgt, 0, None)
    hgt = ndi.gaussian_filter(hgt, 0.7, mode='wrap')
    fine = fbm((N, N), rng, 1.2, 2); mid = fbm((N, N), rng, 20, 3); big = fbm((N, N), rng, 60, 2)
    rgb = tone[ids] * (0.84 + 0.1 * fine + 0.08 * mid)[..., None]
    rgb *= (0.6 + 0.4 * sstep(0, 12, e))[..., None]
    rgb = rgb * (1 - 0.7 * np.clip(crack * 2, 0, 1))[..., None]
    dirtc = np.array([0.075, 0.058, 0.04]) * (0.7 + 0.3 * fine[..., None]) * (1 + 0.5 * sstep(0, 1.5, mid))[..., None]
    rgb = np.where((e < mort)[..., None], dirtc, rgb)
    rgb = np.where(isr[..., None], rgb * 0.8, rgb)
    stain = sstep(0.6, 1.8, big); rgb *= (1 - 0.45 * stain)[..., None]
    dust = sstep(0.9, 2.0, -big) * sstep(0.2, 1.0, mid); rgb = rgb * (1 - 0.25 * dust[..., None]) + dust[..., None] * np.array([0.07, 0.06, 0.05])
    hn = hgt / (hgt.max() + 1e-9)
    return {'h': hn, 'rgb': rgb, 'Sm': Sm, 'ppm': ppm,
            'hp': save_gray(name + '_h.png', hn), 'cp': save_rgb(name + '_c.png', rgb)}

# ---------------- Blender: superficies esculpidas ----------------
def tex_mat(name, tex, rough=0.86, bump=0.7, spec=0.35):
    import bpy
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N = nt.nodes
    bs = N['Principled BSDF']
    ic = N.new('ShaderNodeTexImage'); ic.image = bpy.data.images.load(tex['cp']); ic.interpolation = 'Cubic'
    ih = N.new('ShaderNodeTexImage'); ih.image = bpy.data.images.load(tex['hp']); ih.image.colorspace_settings.name = 'Non-Color'
    nt.links.new(ic.outputs['Color'], bs.inputs['Base Color'])
    bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = 0.03
    nt.links.new(ih.outputs['Color'], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], bs.inputs['Normal'])
    mr = N.new('ShaderNodeMapRange'); mr.inputs['To Min'].default_value = rough; mr.inputs['To Max'].default_value = rough - 0.2
    nt.links.new(ih.outputs['Color'], mr.inputs['Value']); nt.links.new(mr.outputs['Result'], bs.inputs['Roughness'])
    for k in ('Specular IOR Level', 'Specular'):
        if k in bs.inputs: bs.inputs[k].default_value = spec
    return m

def _samp(h, u, v):
    H, W = h.shape
    x = (u % 1.0) * W - 0.5; y = (1 - (v % 1.0)) * H - 0.5
    return ndi.map_coordinates(h, [y.ravel(), x.ravel()], order=1, mode='wrap').reshape(np.shape(u))

def face(name, tex, mat, origin, ua, va, nrm, ulen, vlen, u0, v0, amp, res=48, umod=None):
    """Rejilla esculpida: origen + u*ua + v*va + nrm*amp*h. u0, v0 en metros dentro de la textura."""
    import bpy
    nu, nv = max(2, int(ulen * res)), max(2, int(vlen * res))
    us = np.linspace(0, ulen, nu + 1); vs = np.linspace(0, vlen, nv + 1)
    U, V = np.meshgrid(us, vs)
    Lm = tex.get('Lm', tex.get('Sm')); Hm = tex.get('Hm', tex.get('Sm'))
    tu = (u0 + U) / Lm; tv = (v0 + V) / Hm
    hh = _samp(tex['h'], tu, tv)
    o, a, b, n = map(np.array, (origin, ua, va, nrm))
    P = o + U[..., None] * a + V[..., None] * b + (amp * (hh - 0.75))[..., None] * n
    verts = P.reshape(-1, 3)
    faces = [(j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i) for j in range(nv) for i in range(nu)]
    if np.dot(np.cross(a, b), n) < 0: faces = [f[::-1] for f in faces]
    me = bpy.data.meshes.new(name); me.from_pydata(verts.tolist(), [], faces); me.update()
    uvl = me.uv_layers.new(); uvs = np.stack([tu.ravel(), tv.ravel()], 1)
    loop_uv = np.array([uvs[vi] for f in faces for vi in f])
    uvl.data.foreach_set('uv', loop_uv.ravel())
    me.materials.append(mat)
    for p in me.polygons: p.use_smooth = True
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    return ob

def weather(ob, amp=0.03, scale=0.25, levels=3, seed=0):
    """Rompe aristas limpias: subdivide y desplaza con ruido (bordes gastados, piedra irregular)."""
    import bpy
    s = ob.modifiers.new('ws', 'SUBSURF'); s.levels = s.render_levels = levels; s.subdivision_type = 'SIMPLE'
    tx = bpy.data.textures.new(f'wt{seed}', 'CLOUDS'); tx.noise_scale = scale; tx.noise_depth = 2
    d = ob.modifiers.new('wd', 'DISPLACE'); d.texture = tx; d.strength = amp; d.mid_level = 0.5; d.texture_coords = 'GLOBAL'
    s2 = ob.modifiers.new('ws2', 'SUBSURF'); s2.levels = s2.render_levels = 1
    return ob

def rubble_crest(name, cen, size, mat, seed=0):
    """Remate superior de muro: piedra suelta y argamasa rota en lugar de una tapa recta."""
    import bl
    o = bl.box(name, cen, size, mat, bevel=0.05)
    weather(o, amp=0.12, scale=0.18, levels=4, seed=seed)
    return o

_WT = {}
def wall_tex():
    if 'w' not in _WT: _WT['w'] = masonry('wall', Lm=8.0, Hm=3.4, seed=3)
    return _WT['w']
