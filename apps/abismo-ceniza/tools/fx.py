# Efectos mágicos pre-renderizados (fuego volumétrico, onda expansiva, nube venenosa, flechas).
import sys, os, math, random, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl
from bl import box, prim, frame, reset
import bpy
from mathutils import Euler, Vector
from PIL import Image

ONLY = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def want(k): return not ONLY or k in ONLY
MP = os.path.join(bl.OUT, 'fx.json'); man = json.load(open(MP)) if os.path.exists(MP) else {}
TMP = '/tmp/abismo_fx'; os.makedirs(TMP, exist_ok=True)

def vol_mat(name, emit_col, strength, density, scale=3.0, phase=0.0, smoke=(0.02, 0.02, 0.02), absorb=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; L = nt.links
    for n in list(nt.nodes): nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial'); pv = nt.nodes.new('ShaderNodeVolumePrincipled')
    tc = nt.nodes.new('ShaderNodeTexCoord'); nz = nt.nodes.new('ShaderNodeTexNoise'); nz.noise_dimensions = '4D'
    nz.inputs['Scale'].default_value = scale; nz.inputs['Detail'].default_value = 6; nz.inputs['W'].default_value = phase
    L.new(tc.outputs['Object'], nz.inputs['Vector'])
    # densidad: ruido recortado y atenuado hacia el borde de la esfera
    gr = nt.nodes.new('ShaderNodeTexGradient'); gr.gradient_type = 'SPHERICAL'; L.new(tc.outputs['Object'], gr.inputs['Vector'])
    mul = nt.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'
    rp = nt.nodes.new('ShaderNodeValToRGB'); rp.color_ramp.elements[0].position = 0.42; rp.color_ramp.elements[1].position = 0.72
    L.new(nz.outputs['Fac'], rp.inputs[0])
    L.new(rp.outputs[0], mul.inputs[0]); L.new(gr.outputs['Fac'], mul.inputs[1])
    dm = nt.nodes.new('ShaderNodeMath'); dm.operation = 'MULTIPLY'; dm.inputs[1].default_value = density; L.new(mul.outputs[0], dm.inputs[0])
    L.new(dm.outputs[0], pv.inputs['Density'])
    pv.inputs['Color'].default_value = (*smoke, 1); pv.inputs['Absorption Color'].default_value = (absorb, absorb, absorb, 1)
    em = nt.nodes.new('ShaderNodeMath'); em.operation = 'MULTIPLY'; em.inputs[1].default_value = strength; L.new(mul.outputs[0], em.inputs[0])
    pv.inputs['Emission Color'].default_value = (*emit_col, 1); L.new(em.outputs[0], pv.inputs['Emission Strength'])
    L.new(pv.outputs[0], out.inputs['Volume'])
    return m

def sphere(name, loc, r, mat, sc=(1, 1, 1)):
    o = prim('sphere', name, loc, (r * sc[0], r * sc[1], r * sc[2]), mat, seg=24, rings=14); return o

def strip(name, frames, w, h, ax, ay, extra=None):
    sheet = Image.new('RGBA', (w * len(frames), h))
    for i, f in enumerate(frames): sheet.alpha_composite(Image.open(f), (i * w, 0))
    sheet.save(os.path.join(bl.OUT, 'fx', name + '.png'))
    d = {'img': f'fx/{name}.png', 'fw': w, 'fh': h, 'ax': ax, 'ay': ay, 'n': len(frames)}
    if extra: d.update(extra)
    man[name] = d

def shot(path):
    bpy.context.scene.render.filepath = path; bpy.ops.render.render(write_still=True); return path

def base(samples=16):
    reset(samples); sc = bpy.context.scene
    sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
    sc.cycles.volume_step_rate = 2.0; sc.cycles.volume_max_steps = 256
    bl.lights(key=1.0, fill=0.3)

def build_fireball(n=8):
    os.makedirs(os.path.join(bl.OUT, 'fx'), exist_ok=True)
    out = []
    for f in range(n):
        base()
        core = vol_mat('core', (1.0, 0.5, 0.12), 9, 18, scale=4, phase=f * 0.35)
        tail = vol_mat('tail', (1.0, 0.22, 0.03), 5, 9, scale=3, phase=f * 0.35 + 5)
        sphere('c', (0, 0, 0.9), 0.4, core)
        # cola hacia atrás: hacia la izquierda de la pantalla (dirección -R)
        R = Vector((0.7071, 0.7071, 0))
        for k in range(4):
            sphere('t', Vector((0, 0, 0.9)) - R * (0.35 + k * 0.28), 0.28 - k * 0.05, tail)
        frame(96, 64, (0, 0, 0.9), 64, 32)
        out.append(shot(f'{TMP}/fb{f}.png'))
    strip('fireball', out, 96, 64, 64, 32, {'blend': 'lighter'})

def build_explosion(n=10):
    out = []
    for f in range(n):
        t = f / (n - 1); base()
        r = 0.35 + 1.05 * (1 - (1 - t) ** 2)
        col = (1.0, 0.55 - 0.4 * t, 0.12 - 0.1 * t)
        m = vol_mat('ex', col, 12 * (1 - t) ** 1.5 + 0.6, 14 * (1 - t * 0.6), scale=2.6, phase=f * 0.3)
        sphere('e', (0, 0, 0.6 + 0.4 * t), r, m, sc=(1, 1, 0.8))
        for k in range(6):   # brasas proyectadas
            a = k * 1.05 + 0.3
            sphere('b', (math.cos(a) * r * 1.2, math.sin(a) * r * 1.2, 0.3 + 0.8 * t + (k % 3) * 0.2), 0.08 * (1 - t), m)
        frame(192, 176, (0, 0, 0), 96, 128)
        out.append(shot(f'{TMP}/ex{f}.png'))
    strip('explosion', out, 192, 176, 96, 128, {'blend': 'lighter', 'r': 1.5})

def build_nova(n=10):
    """Onda expansiva a ras de suelo: anillo de energía y polvo (gris claro, se tiñe en el juego)."""
    out = []
    for f in range(n):
        t = f / (n - 1); base()
        r = 0.25 + 0.75 * (1 - (1 - t) ** 2)
        m = vol_mat('nv', (1, 0.95, 0.85), 14 * (1 - t) + 2, 22 * (1 - t * 0.6), scale=5, phase=f * 0.4)
        o = prim('torus', 'ring', (0, 0, 0.12), (r * 2.0, r * 2.0, 0.6 + 0.6 * (1 - t)), m, minor=0.2 + 0.08 * t, seg=48)
        frame(320, 192, (0, 0, 0), 160, 96)
        out.append(shot(f'{TMP}/nv{f}.png'))
    strip('nova', out, 320, 192, 160, 96, {'blend': 'lighter', 'r': 2.0, 'tint': True})

def build_cloud(n=8):
    out = []
    for f in range(n):
        base()
        m = vol_mat('cl', (0.35, 0.8, 0.15), 1.4, 7, scale=2.2, phase=f * 0.5, smoke=(0.25, 0.45, 0.12), absorb=0.3)
        rng = random.Random(4)
        for k in range(7):
            a = k / 7 * math.tau
            sphere('p', (math.cos(a) * 0.9 + rng.uniform(-.2, .2), math.sin(a) * 0.9, 0.35 + rng.uniform(0, 0.25)), 0.7, m)
        sphere('p', (0, 0, 0.5), 0.9, m)
        frame(256, 176, (0, 0, 0), 128, 110)
        out.append(shot(f'{TMP}/cl{f}.png'))
    strip('cloud', out, 256, 176, 128, 110, {'blend': 'normal', 'r': 1.6})

def build_arrow(n=16):
    out = []
    reset(32); bl.lights(key=3.0, fill=0.8)
    wood = bl.simple_mat('w', (0.25, 0.15, 0.07), rough=0.6); steel = bl.metal_mat('s', (0.5, 0.5, 0.52), rough=0.3)
    fl = bl.simple_mat('f', (0.45, 0.4, 0.33), rough=0.8)
    piv = bpy.data.objects.new('piv', None); bpy.context.scene.collection.objects.link(piv)
    parts = [prim('cyl', 'shaft', (0, 0, 0), (0.012, 0.012, 0.8), wood, rot=(0, math.pi / 2, 0), seg=8),
             prim('cone', 'head', (0.45, 0, 0), (0.03, 0.012, 0.1), steel, rot=(0, math.pi / 2, 0), seg=4)]
    for a in (0, 2.1, 4.2):
        o = box('fl', (-0.33, 0, 0), (0.14, 0.004, 0.035), fl, bevel=0)
        o.location = (-0.33, math.sin(a) * 0.03, math.cos(a) * 0.03); o.rotation_euler = (a, 0, 0); parts.append(o)
    for o in parts: o.parent = piv
    piv.location = (0, 0, 1.0)
    for d in range(n):
        piv.rotation_euler = (0, 0, d * math.tau / n)
        frame(64, 64, (0, 0, 1.0), 32, 32)
        out.append(shot(f'{TMP}/ar{d}.png'))
    strip('arrow', out, 64, 64, 32, 32, {'dirs': n, 'blend': 'normal', 'h': 1.0})

if want('fireball'): build_fireball()
if want('explosion'): build_explosion()
if want('nova'): build_nova()
if want('cloud'): build_cloud()
if want('arrow'): build_arrow()
json.dump(man, open(MP, 'w'), indent=1); print('FX OK', list(man))
