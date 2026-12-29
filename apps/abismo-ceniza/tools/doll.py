# Figura de la guerrera para el fondo de la ventana de equipo (grabada en el metal).
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import chars2 as C, bl, bpy
from mathutils import Euler
from PIL import Image, ImageOps, ImageFilter, ImageEnhance
arm = C.setup('warrior')
arm.rotation_euler = Euler((0, 0, 5 * math.pi / 4)); C.pose(arm, 'idle', 0, 'warrior'); bpy.context.view_layer.update()
bl.K = 45.2548 * 3.6; bl.frame(240, 330, (0, 0, 0), 120, 312); bl.K = 45.2548
p = os.path.join(bl.OUT, 'ui', 'doll_raw.png'); bpy.context.scene.render.filepath = p; bpy.ops.render.render(write_still=True)
im = Image.open(p).convert('RGBA'); a = im.getchannel('A')
g = ImageOps.grayscale(im); g = ImageEnhance.Contrast(g).enhance(1.4)
tone = ImageOps.colorize(g, (8, 6, 4), (150, 118, 72)); tone.putalpha(a.point(lambda v: int(v * 0.55)))
tone.save(os.path.join(bl.OUT, 'ui', 'doll.png')); os.remove(p); print('doll ok')
