# Personajes v2: cuerpo continuo (modificador Skin) deformado por un esqueleto (armature),
# armaduras y armas rígidas sobre los huesos. Render a doble resolución y reducción.
import sys, os, math, random, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl
from bl import prim, box
import bpy, bmesh
from mathutils import Euler, Vector, Matrix

SC = 1.45                     # personajes algo mayores que la escala del mundo
FW, FH, AX, AY = 224, 200, 112, 160
SS = 2                        # supermuestreo
ANIMS = [('idle', 4), ('walk', 8), ('attack', 10), ('hit', 4), ('death', 10)]
TMP = '/tmp/abismo_frames2'

def ctx_active(o):
    for x in bpy.context.selected_objects: x.select_set(False)
    bpy.context.view_layer.objects.active = o; o.select_set(True)

# ---------------- esqueleto de animación ----------------
BONES = {  # nombre: (cabeza, cola, padre)
    'hips': ((0, 0, 0.92), (0, 0, 1.04), None),
    'spine': ((0, 0, 1.04), (0, 0, 1.26), 'hips'),
    'chest': ((0, 0, 1.26), (0, 0, 1.49), 'spine'),
    'neck': ((0, 0, 1.49), (0, 0.01, 1.6), 'chest'),
    'head': ((0, 0.01, 1.6), (0, 0.01, 1.84), 'neck'),
}
for s, k in (('L', -1), ('R', 1)):
    BONES.update({
        'clav' + s: ((k * 0.03, 0, 1.46), (k * 0.17, 0, 1.47), 'chest'),
        'upper' + s: ((k * 0.19, 0, 1.46), (k * 0.21, 0, 1.17), 'clav' + s),
        'fore' + s: ((k * 0.21, 0, 1.17), (k * 0.22, 0.02, 0.92), 'upper' + s),
        'hand' + s: ((k * 0.22, 0.02, 0.92), (k * 0.22, 0.03, 0.8), 'fore' + s),
        'thigh' + s: ((k * 0.1, 0, 0.94), (k * 0.11, 0.01, 0.51), 'hips'),
        'shin' + s: ((k * 0.11, 0.01, 0.51), (k * 0.11, -0.01, 0.09), 'thigh' + s),
        'foot' + s: ((k * 0.11, -0.01, 0.09), (k * 0.11, 0.14, 0.02), 'shin' + s),
    })

def make_armature():
    ad = bpy.data.armatures.new('rig'); ao = bpy.data.objects.new('rig', ad); bpy.context.scene.collection.objects.link(ao)
    ctx_active(ao); bpy.ops.object.mode_set(mode='EDIT')
    eb = {}
    for n in BONES:  # padres primero
        pass
    order = ['hips', 'spine', 'chest', 'neck', 'head'] + [n for n in BONES if n not in ('hips', 'spine', 'chest', 'neck', 'head')]
    for n in order:
        h, t, p = BONES[n]
        b = ad.edit_bones.new(n); b.head = h; b.tail = t
        # eje X del hueso = eje X del mundo, para que rotar en X sea "adelante/atrás"
        b.align_roll(Vector((0, 1, 0)) if abs(t[2] - h[2]) > abs(t[1] - h[1]) else Vector((0, 0, 1)))
        if p: b.parent = ad.edit_bones[p]; b.use_connect = False
        eb[n] = b
    bpy.ops.object.mode_set(mode='OBJECT')
    for pb in ao.pose.bones: pb.rotation_mode = 'XYZ'
    return ao

def skin_mesh(name, verts, edges, radii, root=0):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, edges, []); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    sk = o.modifiers.new('skin', 'SKIN'); sk.use_smooth_shade = True
    for i, r in enumerate(radii):
        o.data.skin_vertices[0].data[i].radius = r if isinstance(r, tuple) else (r, r)
    o.data.skin_vertices[0].data[root].use_root = True
    sd = o.modifiers.new('sub', 'SUBSURF'); sd.levels = sd.render_levels = 2
    ctx_active(o)
    bpy.ops.object.modifier_apply(modifier='skin'); bpy.ops.object.modifier_apply(modifier='sub')
    for p in o.data.polygons: p.use_smooth = True
    return o

def rigid(o, arm, bone):
    """Une un objeto entero a un hueso (peso 1)."""
    vg = o.vertex_groups.new(name=bone); vg.add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')
    m = o.modifiers.new('arm', 'ARMATURE'); m.object = arm
    return o

def auto(o, arm):
    ctx_active(o); arm.select_set(True); bpy.context.view_layer.objects.active = arm
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    return o

def apply_all(o):
    ctx_active(o)
    for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    return o

def P(kind, name, loc, scale, mat, rot=(0, 0, 0), **kw):
    """Primitiva ya transformada y con modificadores aplicados (para unir a un hueso)."""
    o = prim(kind, name, loc, scale, mat, rot=rot, **kw)
    bv = kw.get('bevel'); sub = kw.get('sub')
    if sub: m = o.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = sub
    ctx_active(o); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return apply_all(o)

def dome(name, loc, scale, mat, rot=(0, 0, 0), cut=0.0, th=0.012, seg=28):
    """Casquete (media esfera hueca con grosor): hombreras, yelmos, rodilleras."""
    o = prim('sphere', name, (0, 0, 0), (1, 1, 1), mat, seg=seg, rings=16)
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < cut - 1e-4], context='VERTS'); bm.to_mesh(o.data); bm.free()
    o.scale = scale; o.rotation_euler = Euler(rot); o.location = loc
    ctx_active(o); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    so = o.modifiers.new('so', 'SOLIDIFY'); so.thickness = th; so.offset = -1
    bv = o.modifiers.new('bv', 'BEVEL'); bv.width = th * 0.4; bv.segments = 2
    for p in o.data.polygons: p.use_smooth = True
    return apply_all(o)

def B(name, loc, size, mat, rot=(0, 0, 0), bevel=0.01):
    o = box(name, loc, size, mat, rot=rot, bevel=bevel, seg=2)
    ctx_active(o); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return apply_all(o)

def solid_outline(name, pts2d, plane, th, mat, bevel=0.008):
    if plane == 'xz': v = [(x, 0, z) for x, z in pts2d]
    else: v = [(0, y, z) for y, z in pts2d]
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], [tuple(range(len(v)))]); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); me.materials.append(mat)
    so = o.modifiers.new('so', 'SOLIDIFY'); so.thickness = th; so.offset = 0
    bv = o.modifiers.new('bv', 'BEVEL'); bv.width = bevel; bv.segments = 2
    return apply_all(o)

# ---------------- materiales ----------------
def mats():
    return {
        'skin': bl.simple_mat('skin', (0.42, 0.26, 0.19), rough=0.55, bump=0.15, bscale=80, noise_col=0.15),
        'mail': chainmail(),
        'plate': bl.metal_mat('plate', (0.46, 0.45, 0.43), rough=0.44, rust=0.18, scratch=1.6),
        'dplate': bl.metal_mat('dplate', (0.22, 0.21, 0.2), rough=0.5, rust=0.3, scratch=1.6),
        'steel': bl.metal_mat('steel', (0.6, 0.6, 0.62), rough=0.25, scratch=0.8),
        'brass': bl.metal_mat('brass', (0.5, 0.33, 0.12), rough=0.35, rust=0.1),
        'leather': bl.simple_mat('leather', (0.085, 0.052, 0.03), rough=0.7, bump=0.5, bscale=90, noise_col=0.4),
        'dleather': bl.simple_mat('dleather', (0.035, 0.022, 0.015), rough=0.7, bump=0.5, bscale=90, noise_col=0.4),
        'cloth': bl.simple_mat('cloth', (0.17, 0.022, 0.018), rough=0.92, bump=0.9, bscale=160, noise_col=0.45, sheen=0.8),
        'trou': bl.simple_mat('trou', (0.045, 0.04, 0.036), rough=0.9, bump=0.5, bscale=120, noise_col=0.35, sheen=0.4),
        'wood': bl.simple_mat('wood', (0.12, 0.07, 0.035), rough=0.7, bump=0.5, bscale=40, noise_col=0.45),
        'paint': bl.simple_mat('paint', (0.2, 0.03, 0.02), rough=0.6, bump=0.6, bscale=25, noise_col=0.5),
        'hair': bl.simple_mat('hair', (0.04, 0.025, 0.015), rough=0.55, bump=0.6, bscale=200),
        'bone': bone_mat(), 'void': bl.simple_mat('void', (0.004, 0.003, 0.002), rough=1),
        'teeth': bl.simple_mat('teeth', (0.55, 0.5, 0.38), rough=0.4),
        'rust': bl.metal_mat('rust', (0.3, 0.27, 0.25), rough=0.6, rust=0.85, scratch=1.5),
        'rag': bl.simple_mat('rag', (0.06, 0.05, 0.038), rough=0.95, bump=0.7, bscale=60, noise_col=0.55),
    }

def chainmail():
    m = bpy.data.materials.new('mail'); m.use_nodes = True; nt = m.node_tree; L = nt.links
    bs = nt.nodes['Principled BSDF']; bs.inputs['Metallic'].default_value = 1; bs.inputs['Base Color'].default_value = (0.25, 0.25, 0.26, 1)
    bs.inputs['Roughness'].default_value = 0.45
    tc = nt.nodes.new('ShaderNodeTexCoord'); w = nt.nodes.new('ShaderNodeTexWave'); w.inputs['Scale'].default_value = 140; w.wave_profile = 'SIN'
    L.new(tc.outputs['Object'], w.inputs['Vector'])
    v = nt.nodes.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = 260; L.new(tc.outputs['Object'], v.inputs['Vector'])
    ad = nt.nodes.new('ShaderNodeMath'); ad.operation = 'ADD'; L.new(w.outputs['Fac'], ad.inputs[0]); L.new(v.outputs['Distance'], ad.inputs[1])
    bu = nt.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = 0.8; bu.inputs['Distance'].default_value = 0.004
    L.new(ad.outputs[0], bu.inputs['Height']); L.new(bu.outputs['Normal'], bs.inputs['Normal'])
    rp = nt.nodes.new('ShaderNodeValToRGB'); rp.color_ramp.elements[0].color = (0.05, 0.05, 0.05, 1); rp.color_ramp.elements[1].color = (0.35, 0.34, 0.33, 1)
    L.new(v.outputs['Distance'], rp.inputs[0]); L.new(rp.outputs[0], bs.inputs['Base Color'])
    return m

def bone_mat():
    m = bl.simple_mat('bone', (0.5, 0.44, 0.33), rough=0.5, bump=0.5, bscale=60, noise_col=0.3)
    nt = m.node_tree; L = nt.links; bs = nt.nodes['Principled BSDF']
    ao = nt.nodes.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = 0.05
    rp = nt.nodes.new('ShaderNodeValToRGB'); rp.color_ramp.elements[0].color = (0.06, 0.045, 0.03, 1); rp.color_ramp.elements[1].position = 0.8
    L.new(ao.outputs['AO'], rp.inputs[0])
    mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
    src = bs.inputs['Base Color'].links[0].from_socket if bs.inputs['Base Color'].links else None
    if src: L.new(src, mx.inputs[6])
    else: mx.inputs[6].default_value = (0.5, 0.44, 0.33, 1)
    L.new(rp.outputs[0], mx.inputs[7]); L.new(mx.outputs[2], bs.inputs['Base Color'])
    bs.inputs['Subsurface Weight'].default_value = 0.15; bs.inputs['Subsurface Radius'].default_value = (0.02, 0.01, 0.005)
    return m

# ---------------- cuerpo humano ----------------
def human_body(M, female=True):
    w = 0.92 if female else 1.0
    V = [(0, 0, 0.97), (0, 0, 1.1), (0, 0.01, 1.28), (0, 0, 1.42), (0, 0.005, 1.52), (0, 0.01, 1.6)]   # 0-5 tronco y cuello
    R = [(0.16 * w, 0.11), (0.14 * w, 0.1), (0.165 * w, 0.12), (0.18 * w, 0.11), (0.06, 0.06), (0.055, 0.055)]
    E = [(0, 1), (1, 2), (2, 3), (3, 4), (4, 5)]
    for k in (-1, 1):
        i = len(V)
        V += [(k * 0.17 * w, 0, 1.46), (k * 0.205, 0, 1.31), (k * 0.21, 0.005, 1.17), (k * 0.215, 0.015, 1.04), (k * 0.22, 0.02, 0.93), (k * 0.222, 0.028, 0.84)]
        R += [0.068, 0.056, 0.046, 0.043, 0.035, 0.038]
        E += [(3, i), (i, i + 1), (i + 1, i + 2), (i + 2, i + 3), (i + 3, i + 4), (i + 4, i + 5)]
        j = len(V)
        V += [(k * 0.1, 0, 0.92), (k * 0.105, 0.012, 0.72), (k * 0.11, 0.012, 0.51), (k * 0.11, 0, 0.3), (k * 0.11, -0.01, 0.09), (k * 0.11, 0.08, 0.035), (k * 0.11, 0.15, 0.03)]
        R += [0.1, 0.085, 0.06, 0.056, 0.045, (0.05, 0.04), (0.045, 0.028)]
        E += [(0, j), (j, j + 1), (j + 1, j + 2), (j + 2, j + 3), (j + 3, j + 4), (j + 4, j + 5), (j + 5, j + 6)]
    body = skin_mesh('body', V, E, R)
    # materiales por zona
    names = ['skin', 'mail', 'leather', 'trou', 'dleather']
    for n in names: body.data.materials.append(M[n])
    for p in body.data.polygons:
        c = p.center; ax = abs(c.x)
        if c.z > 1.52: p.material_index = 0
        elif c.z > 0.86 and ax < 0.19: p.material_index = 1                       # cota del torso
        elif ax >= 0.17 and c.z > 1.12: p.material_index = 1                      # mangas
        elif ax >= 0.17 and c.z > 0.86: p.material_index = 2                      # antebrazo de cuero
        elif ax >= 0.17: p.material_index = 4                                     # mano enguantada
        elif c.z > 0.6: p.material_index = 1                                      # quijotes de malla
        elif c.z > 0.36: p.material_index = 3                                     # calzas
        else: p.material_index = 4                                                # botas
    return body

def warrior(arm, M):
    body = human_body(M); auto(body, arm)
    # cabeza y yelmo
    head = P('sphere', 'head', (0, 0.015, 1.7), (0.085, 0.1, 0.11), M['skin'], seg=24, rings=16); rigid(head, arm, 'head')
    hel = dome('helm', (0, -0.005, 1.68), (0.118, 0.13, 0.15), M['plate'], cut=0.0, th=0.01); rigid(hel, arm, 'head')
    rim = P('torus', 'hrim', (0, -0.005, 1.685), (0.121, 0.133, 0.12), M['dplate'], minor=0.1, seg=32); rigid(rim, arm, 'head')
    crest = P('torus', 'crest', (0, -0.01, 1.73), (0.012, 0.134, 0.15), M['dplate'], minor=0.18, rot=(0, math.pi / 2, 0), seg=32); rigid(crest, arm, 'head')
    for k in (-1, 1):
        for i in range(5):
            a_ = -0.9 + i * 0.45
            rigid(P('sphere', 'rivet', (k * 0.122 * math.cos(a_) * 0 + 0.121 * math.sin(a_), 0.133 * math.cos(a_), 1.69), (0.008, 0.008, 0.008), M['brass']), arm, 'head') if k == 1 else None
    nas = B('nasal', (0, 0.13, 1.67), (0.022, 0.018, 0.12), M['plate'], bevel=0.006); rigid(nas, arm, 'head')
    for k in (-1, 1):
        ch = B('cheek', (k * 0.098, 0.05, 1.63), (0.018, 0.09, 0.1), M['plate'], rot=(0, 0, k * 0.25), bevel=0.006); rigid(ch, arm, 'head')
    # trenza
    br = skin_mesh('braid', [(0, -0.1, 1.68), (0, -0.14, 1.58), (0, -0.15, 1.46), (0, -0.14, 1.36)], [(0, 1), (1, 2), (2, 3)], [0.032, 0.03, 0.025, 0.018])
    br.data.materials.append(M['hair']); rigid(br, arm, 'neck')
    # coraza y hombreras
    bp = P('sphere', 'breast', (0, 0.03, 1.33), (0.165, 0.115, 0.19), M['plate'], seg=28, rings=18); rigid(bp, arm, 'chest')
    for k, s in ((-1, 'L'), (1, 'R')):
        for i in range(3):   # hombrera de tres láminas superpuestas
            pa = dome('paul', (k * (0.19 + i * 0.012), 0, 1.47 - i * 0.045), (0.11 - i * 0.008, 0.115 - i * 0.008, 0.085 - i * 0.01), M['plate'] if i == 0 else M['dplate'], rot=(0, k * (0.5 + i * 0.22), 0), cut=-0.15, th=0.01)
            rigid(pa, arm, 'upper' + s)
        rigid(P('sphere', 'rivet', (k * 0.24, 0.07, 1.47), (0.01, 0.01, 0.01), M['brass']), arm, 'upper' + s)
        rigid(P('sphere', 'rivet', (k * 0.24, -0.07, 1.47), (0.01, 0.01, 0.01), M['brass']), arm, 'upper' + s)
        cop = dome('couter', (k * 0.215, -0.03, 1.17), (0.05, 0.05, 0.05), M['plate'], rot=(math.pi / 2, 0, 0), cut=-0.2, th=0.008); rigid(cop, arm, 'fore' + s)
        bra = P('cyl', 'bracer', (k * 0.217, 0.012, 1.0), (0.046, 0.048, 0.15), M['plate'], seg=20); rigid(bra, arm, 'fore' + s)
        kn = dome('knee', (k * 0.11, 0.02, 0.51), (0.06, 0.06, 0.07), M['plate'], rot=(-math.pi / 2, 0, 0), cut=-0.1, th=0.008); rigid(kn, arm, 'shin' + s)
        gr = P('cyl', 'greave', (k * 0.11, 0.02, 0.3), (0.055, 0.05, 0.3), M['dplate'], seg=20); rigid(gr, arm, 'shin' + s)
        cuf = P('cyl', 'cuff', (k * 0.11, 0.0, 0.42), (0.065, 0.06, 0.06), M['leather'], seg=20); rigid(cuf, arm, 'shin' + s)
    # cinturón y sobreveste
    belt = P('torus', 'belt', (0, 0, 0.99), (0.165, 0.115, 0.3), M['leather'], minor=0.15, seg=32); rigid(belt, arm, 'hips')
    bk = B('buckle', (0, 0.12, 0.99), (0.055, 0.02, 0.05), M['brass'], bevel=0.006); rigid(bk, arm, 'hips')
    skirt(arm, M)
    for sgn in (1,):   # pechera de tela sobre la cota, bajo la coraza
        pts = [(-0.15, 1.42), (0.15, 1.42), (0.16, 1.0), (-0.16, 1.0)]
        tb = solid_outline('tabard', pts, 'xz', 0.01, M['cloth'])
        tb.location = (0, sgn * 0.125, 0); ctx_active(tb); bpy.ops.object.transform_apply(location=True)
        apply_all(tb); rigid(tb, arm, 'chest')
    em = solid_outline('emblem', [(0, 1.33), (0.06, 1.27), (0, 1.17), (-0.06, 1.27)], 'xz', 0.004, M['brass'], bevel=0.002)
    em.location = (0, 0.142, 0); ctx_active(em); bpy.ops.object.transform_apply(location=True); rigid(em, arm, 'chest')
    # espada en la mano derecha (hoja hacia delante)
    g = bpy.data.objects.new('swordg', None)
    parts = []
    parts.append(B('grip', (0, 0, 0), (0.032, 0.032, 0.16), M['leather'], bevel=0.008))
    parts.append(B('guard', (0, 0, 0.09), (0.21, 0.04, 0.03), M['brass'], bevel=0.008))
    parts.append(B('blade', (0, 0, 0.53), (0.055, 0.012, 0.84), M['steel'], bevel=0.004))
    parts.append(B('fuller', (0, 0, 0.5), (0.012, 0.016, 0.7), M['dplate'], bevel=0.002))
    tip = P('cone', 'tip', (0, 0, 0.99), (0.0275, 0.006, 0.09), M['steel'], seg=4, r1=1, r2=0, rot=(0, 0, math.pi / 4)); parts.append(tip)
    parts.append(P('sphere', 'pom', (0, 0, -0.1), (0.03, 0.03, 0.035), M['brass']))
    attach_weapon(parts, arm, 'handR', (0.22, 0.03, 0.86), pitch=-2.1)
    # escudo de cometa en el antebrazo izquierdo
    pts = [(-0.24, 0.3), (0.24, 0.3), (0.25, 0.05), (0.18, -0.2), (0, -0.38), (-0.18, -0.2), (-0.25, 0.05)]
    sh = []
    sh.append(solid_outline('srim', [(x * 1.0, z) for x, z in pts], 'xz', 0.03, M['dplate']))
    face = solid_outline('sface', [(x * 0.9, z * 0.9) for x, z in pts], 'xz', 0.04, M['paint']); sh.append(face)
    st = solid_outline('stripe', [(-0.04, 0.27), (0.04, 0.27), (0.04, -0.32), (-0.04, -0.32)], 'xz', 0.045, M['brass']); sh.append(st)
    st2 = solid_outline('stripe2', [(-0.22, 0.12), (0.22, 0.12), (0.22, 0.05), (-0.22, 0.05)], 'xz', 0.045, M['brass']); sh.append(st2)
    sh.append(P('sphere', 'boss', (0, -0.03, 0.08), (0.05, 0.035, 0.05), M['steel']))
    for o in sh:
        o.rotation_euler = Euler((0, 0, -math.pi / 2)); o.location = (-0.3, 0.07, 1.02)
        ctx_active(o); bpy.ops.object.transform_apply(location=True, rotation=True); rigid(o, arm, 'foreL')

def skirt(arm, M, top=1.0, bot=0.5, rt=(0.185, 0.135), rb=(0.27, 0.22), folds=9, mat='cloth', slit=True):
    """Faldón de sobreveste con pliegues; pesos repartidos entre cadera y muslos para que siga las piernas."""
    import numpy as np
    nu, nv = 48, 14; V = []; F = []
    rng = random.Random(4)
    hem = [rng.uniform(-0.035, 0.02) for _ in range(nu)]
    for j in range(nv + 1):
        t = j / nv; z = top + (bot - top) * t
        for i in range(nu):
            th = i / nu * math.tau
            if slit and (abs(math.sin(th / 2)) < 0.05 or abs(math.cos(th / 2)) < 0.05) and t > 0.35: th += 0.0
            fold = (0.006 + 0.022 * t) * math.sin(folds * th + 0.8 * math.sin(3 * th))
            rx = rt[0] + (rb[0] - rt[0]) * t + fold; ry = rt[1] + (rb[1] - rt[1]) * t + fold
            zz = z + (hem[i] * t * t if j == nv else 0)
            V.append((rx * math.sin(th), ry * math.cos(th), zz))
    for j in range(nv):
        for i in range(nu):
            a, b = j * nu + i, j * nu + (i + 1) % nu
            if slit and j > nv * 0.4 and i in (0, nu // 2): continue   # aberturas delante y detrás para andar
            F.append((a, b, b + nu, a + nu))
    me = bpy.data.meshes.new('skirt'); me.from_pydata(V, [], F); me.update()
    o = bpy.data.objects.new('skirt', me); bpy.context.scene.collection.objects.link(o); me.materials.append(M[mat])
    so = o.modifiers.new('so', 'SOLIDIFY'); so.thickness = 0.008
    sd = o.modifiers.new('sd', 'SUBSURF'); sd.levels = 1
    tx = bpy.data.textures.new('sk', 'STUCCI'); tx.noise_scale = 0.06; dm = o.modifiers.new('d', 'DISPLACE'); dm.texture = tx; dm.strength = 0.012
    apply_all(o)
    for p_ in o.data.polygons: p_.use_smooth = True
    gh = o.vertex_groups.new(name='hips'); gl = o.vertex_groups.new(name='thighL'); gr = o.vertex_groups.new(name='thighR')
    for v in o.data.vertices:
        t = max(0.0, min(1.0, (top - v.co.z) / (top - bot)))
        side = max(-1.0, min(1.0, v.co.x / 0.12))
        w = min(1.0, t * 1.3) * abs(side) ** 0.7
        gh.add([v.index], 1 - w, 'REPLACE')
        (gl if v.co.x < 0 else gr).add([v.index], w, 'REPLACE')
    m = o.modifiers.new('arm', 'ARMATURE'); m.object = arm
    return o

def attach_weapon(parts, arm, bone, at, pitch):
    for o in parts:
        o.rotation_euler = Euler((pitch, 0, 0)); o.location = at
        ctx_active(o); bpy.ops.object.transform_apply(location=True, rotation=True); rigid(o, arm, bone)

# ---------------- esqueleto (criatura) ----------------
def longbone(name, a, b, r1, r2, M):
    a, b = Vector(a), Vector(b); m = (a + b) / 2
    v = [a, a.lerp(b, 0.12), m, b.lerp(a, 0.12), b]
    o = skin_mesh(name, [tuple(x) for x in v], [(0, 1), (1, 2), (2, 3), (3, 4)], [r1 * 1.15, r1 * 0.75, min(r1, r2) * 0.55, r2 * 0.75, r2 * 1.1])
    o.data.materials.append(M['bone']); return o

def skeleton(arm, M, variant):
    Bn = M['bone']
    # columna: vértebras con apófisis
    for i in range(14):
        z = 0.98 + i * 0.04; yb = -0.04 - 0.02 * math.sin((z - 0.98) / 0.6 * math.pi)
        bone = 'hips' if z < 1.04 else 'spine' if z < 1.26 else 'chest' if z < 1.49 else 'neck'
        v = P('cyl', 'vert', (0, yb, z), (0.022, 0.02, 0.022), Bn, seg=10); rigid(v, arm, bone)
        sp = P('cone', 'spin', (0, yb - 0.03, z), (0.008, 0.03, 0.012), Bn, rot=(math.pi / 2, 0, 0), r1=1, r2=0.3, seg=6); rigid(sp, arm, bone)
    # costillas: arcos reales con hueco entre ellas
    for k in range(6):
        z = 1.43 - k * 0.045; wd = 0.14 - abs(k - 1.8) * 0.012; dp = 0.105 - abs(k - 2) * 0.006
        for sx in (-1, 1):
            pts = []
            for j in range(9):
                a = j / 8 * math.pi * 0.92
                pts.append((sx * math.sin(a) * wd, -0.05 + (1 - math.cos(a)) * dp * 0.95, z - 0.03 * math.sin(a) - j * 0.004))
            o = skin_mesh('rib', pts, [(i, i + 1) for i in range(8)], [0.009] * 9); o.data.materials.append(Bn); rigid(o, arm, 'chest')
    st = skin_mesh('stern', [(0, 0.15, 1.44), (0, 0.155, 1.33), (0, 0.15, 1.22)], [(0, 1), (1, 2)], [(0.022, 0.008), (0.02, 0.008), (0.014, 0.008)]); st.data.materials.append(Bn); rigid(st, arm, 'chest')
    for sx, s in ((-1, 'L'), (1, 'R')):
        cl = longbone('clav', (sx * 0.02, 0.07, 1.47), (sx * 0.17, 0.01, 1.48), 0.011, 0.012, M); rigid(cl, arm, 'clav' + s)
        sc = solid_outline('scap', [(sx * 0.05, 1.47), (sx * 0.15, 1.46), (sx * 0.08, 1.3)], 'xz', 0.008, Bn)
        sc.location = (0, -0.08, 0); ctx_active(sc); bpy.ops.object.transform_apply(location=True); rigid(sc, arm, 'chest')
        # brazos
        rigid(longbone('hum', (sx * 0.19, 0, 1.45), (sx * 0.21, 0, 1.18), 0.022, 0.02, M), arm, 'upper' + s)
        for dx in (-0.012, 0.012):
            rigid(longbone('ulna', (sx * 0.21 + dx, 0.0, 1.16), (sx * 0.22 + dx, 0.02, 0.94), 0.012, 0.011, M), arm, 'fore' + s)
        rigid(P('sphere', 'carp', (sx * 0.22, 0.022, 0.91), (0.022, 0.014, 0.025), Bn), arm, 'hand' + s)
        for f in range(4):
            fx = sx * 0.22 + (f - 1.5) * 0.009
            rigid(longbone('fing', (fx, 0.025, 0.89), (fx, 0.04, 0.8), 0.005, 0.004, M), arm, 'hand' + s)
        # piernas
        rigid(longbone('fem', (sx * 0.1, 0, 0.93), (sx * 0.11, 0.012, 0.52), 0.03, 0.027, M), arm, 'thigh' + s)
        rigid(P('sphere', 'pat', (sx * 0.11, 0.04, 0.51), (0.022, 0.012, 0.026), Bn), arm, 'shin' + s)
        rigid(longbone('tib', (sx * 0.105, 0.012, 0.5), (sx * 0.11, -0.005, 0.1), 0.022, 0.018, M), arm, 'shin' + s)
        rigid(longbone('fib', (sx * 0.13, 0, 0.48), (sx * 0.13, -0.01, 0.12), 0.009, 0.009, M), arm, 'shin' + s)
        rigid(P('sphere', 'heel', (sx * 0.11, -0.025, 0.05), (0.022, 0.03, 0.025), Bn), arm, 'foot' + s)
        for f in range(4):
            fx = sx * 0.11 + (f - 1.5) * 0.013
            rigid(longbone('meta', (fx, 0.0, 0.06), (fx, 0.15, 0.015), 0.008, 0.006, M), arm, 'foot' + s)
    # pelvis: alas ilíacas + sacro
    for sx in (-1, 1):
        il = P('sphere', 'ilium', (sx * 0.09, -0.01, 1.0), (0.075, 0.03, 0.065), Bn, rot=(0.2, sx * 0.5, sx * 0.4)); rigid(il, arm, 'hips')
        rigid(P('sphere', 'acet', (sx * 0.1, 0.01, 0.93), (0.035, 0.035, 0.035), Bn), arm, 'hips')
        rigid(P('torus', 'obt', (sx * 0.06, 0.04, 0.92), (0.035, 0.03, 0.035), Bn, minor=0.3, rot=(1.2, 0, sx * 0.4)), arm, 'hips')
    rigid(P('cone', 'sacr', (0, -0.06, 0.97), (0.05, 0.03, 0.09), Bn, r1=0.4, r2=1, seg=10), arm, 'hips')
    # cráneo con cuencas huecas
    sk = prim('sphere', 'skull', (0, 0, 1.73), (0.092, 0.112, 0.1), Bn, seg=32, rings=20)
    face = prim('sphere', 'face', (0, 0.055, 1.67), (0.07, 0.07, 0.07), Bn, seg=24, rings=16)
    for c in ((-0.032, 0.11, 1.69), (0.032, 0.11, 1.69)):
        cut = prim('sphere', 'cut', c, (0.026, 0.035, 0.024), None, seg=16, rings=10)
        for t in (sk, face):
            m = t.modifiers.new('b', 'BOOLEAN'); m.object = cut; m.operation = 'DIFFERENCE'
        cut.hide_render = True
    nz = prim('cone', 'nz', (0, 0.125, 1.655), (0.012, 0.03, 0.025), None, rot=(math.pi / 2, 0, 0), seg=3)
    m = face.modifiers.new('b2', 'BOOLEAN'); m.object = nz; m.operation = 'DIFFERENCE'; nz.hide_render = True
    for t in (sk, face): apply_all(t); rigid(t, arm, 'head')
    for c in ((-0.032, 0.095, 1.69), (0.032, 0.095, 1.69)):
        rigid(P('sphere', 'sock', c, (0.022, 0.012, 0.02), M['void']), arm, 'head')
        g = P('sphere', 'glow', (c[0], c[1] + 0.006, c[2]), (0.006, 0.004, 0.006), bl.simple_mat('g', (1, 0.2, 0.05), emit=(1, 0.25, 0.05), estr=25)); rigid(g, arm, 'head')
    for sx in (-1, 1): rigid(P('sphere', 'zyg', (sx * 0.06, 0.07, 1.665), (0.025, 0.03, 0.018), Bn), arm, 'head')
    jaw = skin_mesh('jaw', [(-0.065, 0.0, 1.66), (-0.05, 0.08, 1.6), (0, 0.11, 1.595), (0.05, 0.08, 1.6), (0.065, 0.0, 1.66)], [(0, 1), (1, 2), (2, 3), (3, 4)], [0.012, 0.014, 0.016, 0.014, 0.012])
    jaw.data.materials.append(Bn); rigid(jaw, arm, 'head')
    for i in range(8):
        a = (i - 3.5) / 3.5 * 0.9
        for zz in (1.633, 1.615):
            rigid(B('tooth', (math.sin(a) * 0.05, 0.075 + math.cos(a) * 0.035, zz), (0.009, 0.008, 0.016), M['teeth'], rot=(0, 0, a), bevel=0.002), arm, 'head')
    # equipo
    rag = solid_outline('rag', [(-0.14, 1.0), (0.14, 1.0), (0.12, 0.76), (0.05, 0.7), (-0.02, 0.78), (-0.1, 0.7), (-0.15, 0.78)], 'xz', 0.008, M['rag'])
    rag.location = (0, 0.1, 0); ctx_active(rag); bpy.ops.object.transform_apply(location=True)
    tx = bpy.data.textures.new('f', 'STUCCI'); tx.noise_scale = 0.06; sd = rag.modifiers.new('s', 'SUBSURF'); sd.levels = 2; sd.subdivision_type = 'SIMPLE'
    dm = rag.modifiers.new('d', 'DISPLACE'); dm.texture = tx; dm.strength = 0.03; apply_all(rag); rigid(rag, arm, 'hips')
    belt = P('torus', 'belt', (0, 0, 1.0), (0.14, 0.1, 0.3), M['dleather'], minor=0.14, seg=24); rigid(belt, arm, 'hips')
    if variant == 'a':
        parts = [B('grip', (0, 0, 0), (0.03, 0.03, 0.14), M['dleather'], bevel=0.006), B('guard', (0, 0, 0.08), (0.16, 0.035, 0.025), M['rust'], bevel=0.006),
                 B('blade', (0, 0, 0.45), (0.05, 0.012, 0.72), M['rust'], bevel=0.004),
                 P('cone', 'tip', (0, 0, 0.85), (0.025, 0.006, 0.08), M['rust'], seg=4, r1=1, r2=0, rot=(0, 0, math.pi / 4))]
        # muescas en la hoja
        attach_weapon(parts, arm, 'handR', (0.22, 0.03, 0.86), pitch=-2.1)
        sh = []
        d = P('cyl', 'disk', (0, 0, 0), (0.22, 0.22, 0.03), M['wood'], seg=32, rot=(math.pi / 2, 0, 0)); sh.append(d)
        r = P('torus', 'rim', (0, 0, 0), (0.22, 0.22, 0.22), M['rust'], minor=0.07, seg=32, rot=(math.pi / 2, 0, 0)); sh.append(r)
        sh.append(P('sphere', 'boss', (0, -0.025, 0), (0.05, 0.035, 0.05), M['rust']))
        for k in range(4): sh.append(B('plank', (-0.15 + k * 0.1, -0.017, 0), (0.006, 0.004, 0.4), M['void'], bevel=0))
        for o in sh:
            o.rotation_euler = Euler((0, 0, -math.pi / 2)); o.location = (-0.28, 0.06, 1.0)
            ctx_active(o); bpy.ops.object.transform_apply(location=True, rotation=True); rigid(o, arm, 'foreL')
    else:
        parts = [P('cyl', 'haft', (0, 0, 0.25), (0.02, 0.02, 0.85), M['wood'], seg=10)]
        hd = solid_outline('axe', [(0, 0.66), (0.24, 0.78), (0.3, 0.62), (0.27, 0.44), (0.02, 0.52)], 'xz', 0.025, M['rust']); parts.append(hd)
        attach_weapon(parts, arm, 'handR', (0.22, 0.03, 0.86), pitch=-2.1)
        hm = P('sphere', 'helm', (0, -0.005, 1.765), (0.105, 0.12, 0.095), M['rust'], seg=28, rings=16); rigid(hm, arm, 'head')
        hb = P('torus', 'hb', (0, 0, 1.72), (0.11, 0.125, 0.11), M['rust'], minor=0.12, seg=32); rigid(hb, arm, 'head')
        for sp in range(3): rigid(P('cone', 'spk', (0, -0.02 + sp * 0.04 - 0.04, 1.86 - abs(sp - 1) * 0.02), (0.012, 0.012, 0.05), M['rust'], r1=1, r2=0, seg=6), arm, 'head')
        pl = P('sphere', 'paul', (-0.2, 0, 1.48), (0.1, 0.1, 0.065), M['rust'], rot=(0, -0.5, 0)); rigid(pl, arm, 'upperL')
        ch = skin_mesh('chain', [(-0.2, 0.05, 1.47), (-0.08, 0.11, 1.3), (0.05, 0.12, 1.12), (0.14, 0.09, 1.0)], [(0, 1), (1, 2), (2, 3)], [0.012] * 4)
        ch.data.materials.append(M['rust']); rigid(ch, arm, 'chest')

# ---------------- poses ----------------
def pose(arm, anim, t, kind):
    pb = arm.pose.bones
    for b in pb: b.rotation_euler = Euler((0, 0, 0)); b.location = (0, 0, 0)
    arm.location = (0, 0, 0); rz = arm.rotation_euler.z; arm.rotation_euler = Euler((0, 0, rz))
    def R(n, x=0, y=0, z=0): pb[n].rotation_euler = Euler((x, y, z))
    sk = kind.startswith('skeleton')
    shield = kind != 'skeleton_b'
    # pose base: brazo del escudo al frente, espada baja hacia delante
    base = {'upperL': (0.45, 0, -0.2), 'foreL': (1.2, 0, 0), 'upperR': (0.25, 0, 0.1), 'foreR': (0.6, 0, 0)} if shield else \
           {'upperL': (0.15, 0, -0.1), 'foreL': (0.4, 0, 0), 'upperR': (0.25, 0, 0.1), 'foreR': (0.6, 0, 0)}
    for k, v in base.items(): R(k, *v)
    if sk: R('head', 0.15, 0, 0.12); R('spine', 0.08)
    ph = t * math.tau
    if anim == 'idle':
        b = math.sin(ph) * 0.025
        R('chest', 0.03 + b); R('thighL', 0.05, 0, 0.04); R('thighR', -0.05, 0, -0.04); R('shinL', -0.1); R('shinR', -0.08)
        pb['hips'].location = (0, -abs(b) * 0.3, 0)
    elif anim == 'walk':
        s, c = math.sin(ph), math.cos(ph)
        R('thighL', 0.55 * s); R('thighR', -0.55 * s)
        R('shinL', -(0.1 + 0.9 * max(0, c))); R('shinR', -(0.1 + 0.9 * max(0, -c)))
        R('footL', 0.25 * max(0, -s)); R('footR', 0.25 * max(0, s))
        pb['hips'].location = (0, 0.035 * abs(c) - 0.03, 0)
        R('spine', 0.06, 0, -0.1 * s); R('chest', 0.04, 0, -0.05 * s)
        R('upperR', 0.25 - 0.45 * s, 0, 0.1)
        if not shield: R('upperL', 0.15 + 0.45 * s, 0, -0.1)
    elif anim == 'attack':
        if t < 0.35: k = t / 0.35; e = math.sin(k * math.pi / 2); sr, er, wr, tw, ln = 0.25 - 2.95 * e, 0.6 + 0.8 * e, 0, 0.5 * e, -0.05 * e
        elif t < 0.6: k = (t - 0.35) / 0.25; e = 1 - (1 - k) ** 3; sr, er, wr, tw, ln = -2.7 + 3.8 * e, 1.4 - 1.3 * e, -0.9 * e, 0.5 - 1.0 * e, 0.3 * e
        else: k = (t - 0.6) / 0.4; e = k * k * (3 - 2 * k); sr, er, wr, tw, ln = 1.1 - 0.85 * e, 0.1 + 0.5 * e, -0.9 * (1 - e), -0.5 * (1 - e), 0.3 * (1 - e)
        R('upperR', sr, 0, 0.15); R('foreR', er); R('handR', wr)
        R('spine', ln * 0.5, 0, tw * 0.5); R('chest', ln * 0.5 + 0.03, 0, tw * 0.5)
        st = min(1, t / 0.5)
        R('thighL', 0.4 * st); R('shinL', -0.35 * st); R('thighR', -0.35 * st); R('shinR', -0.25 * st)
        if not shield: R('upperL', 0.3 - tw * 0.5, 0, -0.2)
    elif anim == 'hit':
        h = [0.6, 1.0, 0.7, 0.3][min(3, int(t * 4))]
        R('spine', -0.25 * h, 0, 0.12 * h); R('chest', -0.2 * h); R('head', -0.35 * h + (0.15 if sk else 0), 0, 0.25 * h)
        R('upperR', 0.25 - 0.6 * h, 0, 0.1 + 0.3 * h); R('foreR', 0.6 + 0.5 * h)
        R('thighL', -0.15 * h); R('thighR', 0.2 * h); R('shinL', -0.2 * h); R('shinR', -0.3 * h)
        pb['hips'].location = (0, -0.03 * h, -0.07 * h)
    elif anim == 'death':
        # se le doblan las rodillas y cae de espaldas hasta quedar tendido
        a = min(1, t / 0.3); a = a * a * (3 - 2 * a)
        b = max(0, (t - 0.25) / 0.75); b = b * b * (3 - 2 * b)
        R('thighL', 0.7 * a - 0.55 * b, 0, -0.15 * b); R('thighR', 0.5 * a - 0.35 * b, 0, 0.2 * b)
        R('shinL', -1.1 * a + 0.85 * b); R('shinR', -0.9 * a + 0.5 * b)
        R('spine', 0.3 * a - 0.35 * b); R('chest', 0.1 * a - 0.15 * b)
        R('head', 0.35 * a - 0.5 * b + (0.15 if sk else 0), 0, 0.5 * b)
        R('upperR', 0.25 - 0.9 * b, 0.9 * b, 0.4 * b); R('foreR', 0.6 - 0.4 * b)
        R('upperL', 0.45 - 0.7 * b, -0.9 * b, -0.3 * b); R('foreL', 1.2 - 0.9 * b)
        pb['hips'].location = (0, -0.22 * a * (1 - b), 0)
        arm.rotation_euler = Euler((1.45 * b, 0, rz)); arm.location = (0, 0, 0.14 * b)

def setup(kind):
    bl.reset(28)
    bpy.context.scene.cycles.use_denoising = True
    bl.lights(key=3.6, fill=0.9, rim=2.6)
    w = bpy.context.scene.world or bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True
    bg = w.node_tree.nodes.get('Background'); bg.inputs[0].default_value = (0.09, 0.085, 0.08, 1); bg.inputs[1].default_value = 1.0
    M = mats(); arm = make_armature()
    if kind == 'warrior': warrior(arm, M)
    else: skeleton(arm, M, kind[-1])
    for o in bpy.context.scene.objects:   # todas las piezas siguen al objeto armadura (caídas, giros)
        if o.type == 'MESH' and o.parent is None and any(m.type == 'ARMATURE' for m in o.modifiers): o.parent = arm
    # cámara: escala de personaje algo mayor y supermuestreo
    bl.K = 45.2548 * SC * SS
    bl.frame(FW * SS, FH * SS, (0, 0, 0), AX * SS, AY * SS)
    bl.K = 45.2548
    return arm

def build(kind, only_test=False):
    arm = setup(kind)
    from PIL import Image, ImageFilter
    os.makedirs(TMP, exist_ok=True)
    total = sum(n for _, n in ANIMS)
    sheet = Image.new('RGBA', (FW * total, FH * 8), (0, 0, 0, 0))
    sc = bpy.context.scene
    for d in range(8):
        arm.rotation_euler = Euler((0, 0, d * math.pi / 4)); col = 0
        for an, n in ANIMS:
            for f in range(n):
                t = f / n if an in ('walk', 'idle') else (f / (n - 1) if n > 1 else 0)
                pose(arm, an, t, kind); bpy.context.view_layer.update()
                pth = f'{TMP}/{kind}_{d}_{col}.png'; sc.render.filepath = pth; bpy.ops.render.render(write_still=True)
                im = Image.open(pth).resize((FW, FH), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.2, percent=70, threshold=2))
                sheet.alpha_composite(im, (col * FW, d * FH)); col += 1
    sheet.save(os.path.join(bl.OUT, 'chars', kind + '.png'), optimize=True)
    return {'img': f'chars/{kind}.png', 'fw': FW, 'fh': FH, 'ax': AX, 'ay': AY, 'anims': {a: n for a, n in ANIMS}, 'order': [a for a, _ in ANIMS]}

if __name__ == '__main__':
    kinds = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['warrior', 'skeleton_a', 'skeleton_b']
    mp = os.path.join(bl.OUT, 'chars.json'); man = json.load(open(mp)) if os.path.exists(mp) else {}
    for k in kinds:
        man[k] = build(k); json.dump(man, open(mp, 'w'), indent=1); print('done', k, flush=True)
