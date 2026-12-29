# Utilidades comunes para pre-renderizar sprites isométricos con Blender (bpy).
import bpy, math, random, os, json
import addon_utils
from mathutils import Vector, Euler

K = 45.2548  # píxeles por metro (baldosa de 2 m = 128 px de ancho)
R_AX = Vector((0.70710678, 0.70710678, 0))          # derecha de pantalla
U_AX = Vector((-0.35355339, 0.35355339, 0.8660254))  # arriba de pantalla
LOOK = Vector((-0.61237244, 0.61237244, -0.5))       # dirección de la cámara
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')

def reset(samples=48):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    addon_utils.enable('cycles', default_set=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.render.film_transparent = True
    sc.render.filter_size = 1.0
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    sc.view_settings.view_transform = 'AgX'
    try: sc.view_settings.look = 'AgX - Medium High Contrast'
    except Exception: pass
    sc.cycles.max_bounces = 4
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.012, 0.010, 0.009, 1); bg.inputs[1].default_value = 1
    cam = bpy.data.cameras.new('cam'); cam.type = 'ORTHO'; cam.sensor_fit = 'HORIZONTAL'
    co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
    co.rotation_euler = Euler((math.radians(60), 0, math.radians(45)))
    return sc

def lights(key=3.2, fill=0.6, rim=0.0, warm=True):
    sc = bpy.context.scene
    def sun(name, rot, energy, col):
        l = bpy.data.lights.new(name, 'SUN'); l.energy = energy; l.color = col; l.angle = math.radians(8)
        o = bpy.data.objects.new(name, l); sc.collection.objects.link(o); o.rotation_euler = Euler([math.radians(a) for a in rot]); return o
    # luz principal desde arriba-izquierda de la pantalla
    sun('key', (40, 0, 205), key, (1.0, 0.86, 0.7) if warm else (1, 1, 1))
    sun('fill', (65, 0, 20), fill, (0.55, 0.6, 0.8))
    if rim: sun('rim', (70, 0, 100), rim, (1, 0.8, 0.6))

def frame(w, h, P, ax, ay):
    """Encuadra para que el punto P del mundo quede en el píxel (ax, ay) de una imagen w x h."""
    sc = bpy.context.scene
    sc.render.resolution_x = w; sc.render.resolution_y = h; sc.render.resolution_percentage = 100
    cam = sc.camera; cam.data.ortho_scale = w / K
    dx, dy = ax - w / 2, ay - h / 2
    Pc = Vector(P) - R_AX * (dx / K) + U_AX * (dy / K)
    cam.location = Pc - LOOK * 40
    cam.data.clip_start = 0.1; cam.data.clip_end = 100

WEATHER = {}   # nombre de material -> amplitud: rompe aristas limpias de la piedra antes de renderizar
def weather_all():
    for o in list(bpy.context.scene.objects):
        if o.type != 'MESH' or o.get('weathered') or not o.data.materials or not o.data.materials[0]: continue
        mn = o.data.materials[0].name.split('.')[0]
        if mn not in WEATHER: continue
        amp = WEATHER[mn]; o['weathered'] = 1
        s1 = o.modifiers.new('ws', 'SUBSURF'); s1.levels = s1.render_levels = 3; s1.subdivision_type = 'SIMPLE'
        for k, (sc_, a) in enumerate(((0.3, amp), (0.07, amp * 0.45))):
            tx = bpy.data.textures.get(f'wtx{k}') or bpy.data.textures.new(f'wtx{k}', 'CLOUDS'); tx.noise_scale = sc_; tx.noise_depth = 2
            d = o.modifiers.new(f'wd{k}', 'DISPLACE'); d.texture = tx; d.strength = a; d.texture_coords = 'GLOBAL'

def render(path):
    sc = bpy.context.scene
    if WEATHER: weather_all()
    full = os.path.join(OUT, path); os.makedirs(os.path.dirname(full), exist_ok=True)
    sc.render.filepath = full
    bpy.ops.render.render(write_still=True)
    return full

# ---------- geometría ----------
def link(o):
    bpy.context.scene.collection.objects.link(o); return o

def box(name, c, s, mat, rot=(0, 0, 0), bevel=0.02, seg=2):
    hx, hy, hz = s[0] / 2, s[1] / 2, s[2] / 2
    v = [(-hx, -hy, -hz), (hx, -hy, -hz), (hx, hy, -hz), (-hx, hy, -hz), (-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.update()
    o = bpy.data.objects.new(name, me); link(o)
    o.location = c; o.rotation_euler = Euler(rot)
    if mat: me.materials.append(mat)
    if bevel:
        m = o.modifiers.new('bv', 'BEVEL'); m.width = min(bevel, min(s) * 0.45); m.segments = seg; m.limit_method = 'NONE'
    for p in me.polygons: p.use_smooth = True
    return o

def prim(kind, name, loc, scale, mat, rot=(0, 0, 0), smooth=True, sub=0, **kw):
    if kind == 'sphere': bpy.ops.mesh.primitive_uv_sphere_add(segments=kw.get('seg', 20), ring_count=kw.get('rings', 12), radius=1)
    elif kind == 'cyl': bpy.ops.mesh.primitive_cylinder_add(vertices=kw.get('seg', 16), radius=1, depth=1)
    elif kind == 'cone': bpy.ops.mesh.primitive_cone_add(vertices=kw.get('seg', 16), radius1=kw.get('r1', 1), radius2=kw.get('r2', 0), depth=1)
    elif kind == 'torus': bpy.ops.mesh.primitive_torus_add(major_radius=1, minor_radius=kw.get('minor', 0.1), major_segments=kw.get('seg', 24), minor_segments=8)
    elif kind == 'cube': bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.active_object; o.name = name
    o.location = loc; o.scale = scale; o.rotation_euler = Euler(rot)
    if mat: o.data.materials.append(mat)
    if smooth:
        for p in o.data.polygons: p.use_smooth = True
    if sub:
        m = o.modifiers.new('sub', 'SUBSURF'); m.levels = sub; m.render_levels = sub
    return o

# ---------- materiales ----------
def _n(nt, t, **kw):
    n = nt.nodes.new(t)
    for k, v in kw.items(): setattr(n, k, v)
    return n

def _in(n, ident):
    for s in n.inputs:
        if s.identifier == ident or s.name == ident: return s
    raise KeyError(ident)

def _out(n, ident):
    for s in n.outputs:
        if s.identifier == ident or s.name == ident: return s
    raise KeyError(ident)

def stone_mat(name, base=(0.23, 0.21, 0.19), var=0.35, rough=0.85, bump=0.6, scale=6.0, wet=0.0, dirt=0.6, moss=0.0, streaks=0.0):
    """Piedra envejecida: variación por bloque, ruido, picado, suciedad en grietas, humedad abajo."""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; L = nt.links
    bs = nt.nodes['Principled BSDF']
    tc = _n(nt, 'ShaderNodeTexCoord'); oi = _n(nt, 'ShaderNodeObjectInfo')
    # tono por bloque
    rmp = _n(nt, 'ShaderNodeValToRGB')
    rmp.color_ramp.elements[0].color = (base[0] * (1 - var), base[1] * (1 - var), base[2] * (1 - var), 1)
    rmp.color_ramp.elements[1].color = (base[0] * (1 + var), base[1] * (1 + var * 0.9), base[2] * (1 + var * 0.8), 1)
    at = _n(nt, 'ShaderNodeAttribute', attribute_type='OBJECT', attribute_name='tint')
    L.new(_out(at, 'Fac'), rmp.inputs[0])
    # ruido fino y manchas
    n1 = _n(nt, 'ShaderNodeTexNoise'); _in(n1, 'Scale').default_value = scale * 3; _in(n1, 'Detail').default_value = 10; _in(n1, 'Roughness').default_value = 0.65
    n2 = _n(nt, 'ShaderNodeTexNoise'); _in(n2, 'Scale').default_value = scale * 0.5; _in(n2, 'Detail').default_value = 4
    L.new(_out(tc, 'Object'), _in(n1, 'Vector'))
    mp = _n(nt, 'ShaderNodeMapping'); L.new(_out(tc, 'Object'), _in(mp, 'Vector'))
    L.new(_out(mp, 'Vector'), _in(n2, 'Vector'))
    mx1 = _n(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); _in(mx1, 'Factor_Float').default_value = 0.7
    L.new(rmp.outputs[0], _in(mx1, 'A_Color')); L.new(_out(n1, 'Fac'), _in(mx1, 'B_Color'))
    br = _n(nt, 'ShaderNodeBrightContrast'); _in(br, 'Bright').default_value = 0.25; _in(br, 'Contrast').default_value = 0.1
    L.new(_out(mx1, 'Result_Color'), br.inputs[0])
    col = _out(br, 'Color')
    # manchas grandes de suciedad
    rm2 = _n(nt, 'ShaderNodeValToRGB'); rm2.color_ramp.elements[0].position = 0.35; rm2.color_ramp.elements[1].position = 0.75
    rm2.color_ramp.elements[0].color = (0.45, 0.42, 0.38, 1); rm2.color_ramp.elements[1].color = (1, 1, 1, 1)
    L.new(_out(n2, 'Fac'), rm2.inputs[0])
    mx2 = _n(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); _in(mx2, 'Factor_Float').default_value = 1
    L.new(col, _in(mx2, 'A_Color')); L.new(rm2.outputs[0], _in(mx2, 'B_Color')); col = _out(mx2, 'Result_Color')
    # suciedad en grietas (oclusión)
    if dirt:
        ao = _n(nt, 'ShaderNodeAmbientOcclusion', samples=8); _in(ao, 'Distance').default_value = 0.12
        rm3 = _n(nt, 'ShaderNodeValToRGB'); rm3.color_ramp.elements[0].color = (0.08, 0.07, 0.06, 1); rm3.color_ramp.elements[1].position = 0.9
        L.new(_out(ao, 'AO'), rm3.inputs[0])
        mx3 = _n(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); _in(mx3, 'Factor_Float').default_value = dirt
        L.new(col, _in(mx3, 'A_Color')); L.new(rm3.outputs[0], _in(mx3, 'B_Color')); col = _out(mx3, 'Result_Color')
    # chorretones verticales
    if streaks:
        sm = _n(nt, 'ShaderNodeMapping'); _in(sm, 'Scale').default_value = (9, 9, 0.6)
        L.new(_out(tc, 'Object'), _in(sm, 'Vector'))
        n3 = _n(nt, 'ShaderNodeTexNoise'); _in(n3, 'Scale').default_value = 3; _in(n3, 'Detail').default_value = 6
        L.new(_out(sm, 'Vector'), _in(n3, 'Vector'))
        rm4 = _n(nt, 'ShaderNodeValToRGB'); rm4.color_ramp.elements[0].position = 0.45; rm4.color_ramp.elements[1].position = 0.7
        rm4.color_ramp.elements[0].color = (1, 1, 1, 1); rm4.color_ramp.elements[1].color = (0.35, 0.36, 0.3, 1)
        L.new(_out(n3, 'Fac'), rm4.inputs[0])
        mx4 = _n(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); _in(mx4, 'Factor_Float').default_value = streaks
        L.new(col, _in(mx4, 'A_Color')); L.new(rm4.outputs[0], _in(mx4, 'B_Color')); col = _out(mx4, 'Result_Color')
    # musgo / verdín
    if moss:
        n4 = _n(nt, 'ShaderNodeTexNoise'); _in(n4, 'Scale').default_value = 4; _in(n4, 'Detail').default_value = 8
        L.new(_out(tc, 'Object'), _in(n4, 'Vector'))
        rm5 = _n(nt, 'ShaderNodeValToRGB'); rm5.color_ramp.elements[0].position = 0.58; rm5.color_ramp.elements[1].position = 0.68
        rm5.color_ramp.elements[0].color = (0, 0, 0, 1); rm5.color_ramp.elements[1].color = (1, 1, 1, 1)
        L.new(_out(n4, 'Fac'), rm5.inputs[0])
        mx5 = _n(nt, 'ShaderNodeMix', data_type='RGBA'); L.new(rm5.outputs[0], _in(mx5, 'Factor_Float'))
        _in(mx5, 'B_Color').default_value = (0.06, 0.08, 0.035, 1)
        L.new(col, _in(mx5, 'A_Color')); mx5.inputs[0].default_value = 0; col = _out(mx5, 'Result_Color')
        _in(mx5, 'Factor_Float')
    # humedad: más oscuro y brillante abajo
    rough_out = None
    if wet:
        gp = _n(nt, 'ShaderNodeNewGeometry'); sx = _n(nt, 'ShaderNodeSeparateXYZ'); L.new(_out(gp, 'Position'), sx.inputs[0])
        mr = _n(nt, 'ShaderNodeMapRange'); _in(mr, 'From Min').default_value = 1.1; _in(mr, 'From Max').default_value = 0.0
        L.new(_out(sx, 'Z'), _in(mr, 'Value'))
        n5 = _n(nt, 'ShaderNodeTexNoise'); _in(n5, 'Scale').default_value = 2.5; L.new(_out(tc, 'Object'), _in(n5, 'Vector'))
        ml = _n(nt, 'ShaderNodeMath', operation='MULTIPLY'); L.new(_out(mr, 'Result'), ml.inputs[0]); L.new(_out(n5, 'Fac'), ml.inputs[1])
        ml2 = _n(nt, 'ShaderNodeMath', operation='MULTIPLY'); L.new(ml.outputs[0], ml2.inputs[0]); ml2.inputs[1].default_value = wet * 1.6
        mx6 = _n(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); L.new(ml2.outputs[0], _in(mx6, 'Factor_Float'))
        L.new(col, _in(mx6, 'A_Color')); _in(mx6, 'B_Color').default_value = (0.35, 0.33, 0.32, 1); col = _out(mx6, 'Result_Color')
        rr = _n(nt, 'ShaderNodeMapRange'); L.new(ml2.outputs[0], _in(rr, 'Value')); _in(rr, 'To Min').default_value = rough; _in(rr, 'To Max').default_value = 0.25
        rough_out = _out(rr, 'Result')
    L.new(col, _in(bs, 'Base Color'))
    if rough_out: L.new(rough_out, _in(bs, 'Roughness'))
    else: _in(bs, 'Roughness').default_value = rough
    # relieve: picado + ruido
    vo = _n(nt, 'ShaderNodeTexVoronoi'); _in(vo, 'Scale').default_value = scale * 2.2; L.new(_out(tc, 'Object'), _in(vo, 'Vector'))
    ad = _n(nt, 'ShaderNodeMath', operation='ADD'); L.new(_out(vo, 'Distance'), ad.inputs[0]); L.new(_out(n1, 'Fac'), ad.inputs[1])
    bu = _n(nt, 'ShaderNodeBump'); _in(bu, 'Strength').default_value = bump; _in(bu, 'Distance').default_value = 0.02
    L.new(ad.outputs[0], _in(bu, 'Height')); L.new(_out(bu, 'Normal'), _in(bs, 'Normal'))
    return m

def simple_mat(name, col, rough=0.6, metal=0.0, bump=0.0, bscale=40, emit=None, estr=0.0, noise_col=0.0, sheen=0.0, coat=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; L = nt.links
    bs = nt.nodes['Principled BSDF']
    _in(bs, 'Base Color').default_value = (*col, 1); _in(bs, 'Roughness').default_value = rough; _in(bs, 'Metallic').default_value = metal
    tc = _n(nt, 'ShaderNodeTexCoord')
    if noise_col:
        nz = _n(nt, 'ShaderNodeTexNoise'); _in(nz, 'Scale').default_value = bscale * 0.4; _in(nz, 'Detail').default_value = 8
        L.new(_out(tc, 'Object'), _in(nz, 'Vector'))
        rp = _n(nt, 'ShaderNodeValToRGB')
        rp.color_ramp.elements[0].color = (col[0] * (1 - noise_col), col[1] * (1 - noise_col), col[2] * (1 - noise_col), 1)
        rp.color_ramp.elements[1].color = (min(1, col[0] * (1 + noise_col)), min(1, col[1] * (1 + noise_col)), min(1, col[2] * (1 + noise_col)), 1)
        L.new(_out(nz, 'Fac'), rp.inputs[0]); L.new(rp.outputs[0], _in(bs, 'Base Color'))
        rr = _n(nt, 'ShaderNodeMapRange'); L.new(_out(nz, 'Fac'), _in(rr, 'Value')); _in(rr, 'To Min').default_value = max(0.05, rough - 0.2); _in(rr, 'To Max').default_value = min(1, rough + 0.2)
        L.new(_out(rr, 'Result'), _in(bs, 'Roughness'))
    if bump:
        nb = _n(nt, 'ShaderNodeTexNoise'); _in(nb, 'Scale').default_value = bscale; _in(nb, 'Detail').default_value = 6
        L.new(_out(tc, 'Object'), _in(nb, 'Vector'))
        bu = _n(nt, 'ShaderNodeBump'); _in(bu, 'Strength').default_value = bump; _in(bu, 'Distance').default_value = 0.01
        L.new(_out(nb, 'Fac'), _in(bu, 'Height')); L.new(_out(bu, 'Normal'), _in(bs, 'Normal'))
    if emit:
        _in(bs, 'Emission Color').default_value = (*emit, 1); _in(bs, 'Emission Strength').default_value = estr
    if sheen: _in(bs, 'Sheen Weight').default_value = sheen
    if coat: _in(bs, 'Coat Weight').default_value = coat
    return m

def metal_mat(name, col=(0.42, 0.42, 0.44), rough=0.38, rust=0.0, scratch=0.5):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; L = nt.links
    bs = nt.nodes['Principled BSDF']; tc = _n(nt, 'ShaderNodeTexCoord')
    _in(bs, 'Metallic').default_value = 1
    nz = _n(nt, 'ShaderNodeTexNoise'); _in(nz, 'Scale').default_value = 25; _in(nz, 'Detail').default_value = 10
    L.new(_out(tc, 'Object'), _in(nz, 'Vector'))
    rr = _n(nt, 'ShaderNodeMapRange'); L.new(_out(nz, 'Fac'), _in(rr, 'Value')); _in(rr, 'To Min').default_value = rough - 0.15; _in(rr, 'To Max').default_value = rough + 0.25
    L.new(_out(rr, 'Result'), _in(bs, 'Roughness'))
    col_out = None
    if rust:
        nr = _n(nt, 'ShaderNodeTexNoise'); _in(nr, 'Scale').default_value = 9; _in(nr, 'Detail').default_value = 12
        L.new(_out(tc, 'Object'), _in(nr, 'Vector'))
        rp = _n(nt, 'ShaderNodeValToRGB'); rp.color_ramp.elements[0].position = 0.5 - rust * 0.3; rp.color_ramp.elements[1].position = 0.62 - rust * 0.25
        L.new(_out(nr, 'Fac'), rp.inputs[0])
        mx = _n(nt, 'ShaderNodeMix', data_type='RGBA'); L.new(rp.outputs[0], _in(mx, 'Factor_Float'))
        _in(mx, 'A_Color').default_value = (*col, 1); _in(mx, 'B_Color').default_value = (0.16, 0.07, 0.03, 1)
        L.new(_out(mx, 'Result_Color'), _in(bs, 'Base Color'))
        mm = _n(nt, 'ShaderNodeMath', operation='SUBTRACT'); mm.inputs[0].default_value = 1; L.new(rp.outputs[0], mm.inputs[1])
        L.new(mm.outputs[0], _in(bs, 'Metallic'))
    else:
        _in(bs, 'Base Color').default_value = (*col, 1)
    bu = _n(nt, 'ShaderNodeBump'); _in(bu, 'Strength').default_value = 0.25 * scratch; _in(bu, 'Distance').default_value = 0.005
    L.new(_out(nz, 'Fac'), _in(bu, 'Height')); L.new(_out(bu, 'Normal'), _in(bs, 'Normal'))
    return m

def fire_mat(name, strength=12):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; L = nt.links
    for n in list(nt.nodes): nt.nodes.remove(n)
    o = _n(nt, 'ShaderNodeOutputMaterial'); em = _n(nt, 'ShaderNodeEmission'); tr = _n(nt, 'ShaderNodeBsdfTransparent'); mx = _n(nt, 'ShaderNodeMixShader')
    gp = _n(nt, 'ShaderNodeNewGeometry'); sx = _n(nt, 'ShaderNodeSeparateXYZ'); L.new(_out(gp, 'Position'), sx.inputs[0])
    tc = _n(nt, 'ShaderNodeTexCoord')
    lw = _n(nt, 'ShaderNodeLayerWeight'); _in(lw, 'Blend').default_value = 0.5
    rp = _n(nt, 'ShaderNodeValToRGB'); e = rp.color_ramp.elements
    e[0].position = 0.0; e[0].color = (1, 0.75, 0.3, 1); e[1].position = 1.0; e[1].color = (0.45, 0.04, 0.0, 1)
    mid = e.new(0.4); mid.color = (1, 0.36, 0.04, 1)
    gen = _out(tc, 'Generated'); sz = _n(nt, 'ShaderNodeSeparateXYZ'); L.new(gen, sz.inputs[0])
    ad = _n(nt, 'ShaderNodeMath', operation='ADD'); L.new(_out(sz, 'Z'), ad.inputs[0]); L.new(_out(lw, 'Facing'), ad.inputs[1])
    ml = _n(nt, 'ShaderNodeMath', operation='MULTIPLY'); L.new(ad.outputs[0], ml.inputs[0]); ml.inputs[1].default_value = 0.6
    L.new(ml.outputs[0], rp.inputs[0])
    L.new(rp.outputs[0], _in(em, 'Color')); _in(em, 'Strength').default_value = strength
    al = _n(nt, 'ShaderNodeMath', operation='SUBTRACT'); al.inputs[0].default_value = 1.15; L.new(ml.outputs[0], al.inputs[1])
    L.new(al.outputs[0], mx.inputs[0]); L.new(tr.outputs[0], mx.inputs[1]); L.new(em.outputs[0], mx.inputs[2])
    L.new(mx.outputs[0], o.inputs[0])
    return m
