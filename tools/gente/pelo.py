# Atlas de mechones: de cada peinado toma la luz del pelo (gris con media fija, el color lo pone el juego) y su recorte.
# uso: python3 -I tools/gente/pelo.py <carpeta assets de ara3d-data> <carpeta de trabajo> <salida.jpg>
import json, sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
A, W, OUT = sys.argv[1:4]; H = json.load(open(W + '/pelo.hoja.json')); T = H['T']; at = np.zeros((T * H['FIL'], T * H['COL'], 3), np.uint8)
for f, cx, cy, x0, y0, x1, y1 in H['hoja']:
    im = Image.open(f'{A}/textures/{f}').convert('RGBA'); w, h = im.size; a = np.asarray(im, np.float32) / 255
    # premultiplicado, para que al reducir no se cuele el fondo
    pm = np.dstack([a[..., :3] * a[..., 3:], a[..., 3]]); caja = (x0 * w, y0 * h, x1 * w, y1 * h); q = np.dstack([np.asarray(Image.fromarray(pm[..., k]).resize((T, T), Image.LANCZOS, box=caja)) for k in range(4)])
    al = np.clip(q[..., 3], 0, 1); lum = (q[..., :3] @ np.array([0.35, 0.45, 0.2])) / np.maximum(al, 0.02); m = al > 0.4; me = lum[m].mean(); sd = max(lum[m].std(), me * 0.12)
    v = 0.46 + 0.17 * (lum - me) / sd; v = np.where(al > 0.03, v, 0.46); s = np.s_[cy * T:(cy + 1) * T, cx * T:(cx + 1) * T]
    at[s] = np.dstack([np.clip(v, 0, 1), al, np.full_like(al, 0.5)]) * 255; print(f, w, h, 'luz %.3f ± %.3f, lleno %.0f %%' % (me, lum[m].std(), 100 * al.mean()))
# Fuera de lo que usa la malla no queda nada (rótulos y sobras de la lámina original).
uso = Image.new('L', (at.shape[1], at.shape[0])); d = ImageDraw.Draw(uso); Q = np.fromfile(W + '/pelo.uvt', np.float32).reshape(-1, 6) * np.array([at.shape[1], at.shape[0]] * 3)
for q in Q: d.polygon([tuple(q[0:2]), tuple(q[2:4]), tuple(q[4:6])], fill=255, outline=255)
u = np.asarray(uso.filter(ImageFilter.MaxFilter(9))) > 0; at[~u] = [117, 0, 128]
Image.fromarray(at).save(OUT, quality=82, subsampling=0)
