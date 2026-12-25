#!/usr/bin/env python3
"""Pinta la textura de pinceladas del juego (assets/pincel.png), que se repite sin costura.
R: brochazos anchos y curvos (nieve, muros). G: trazos largos hacia abajo (roca, madera, tejados). B: manchas de borde roto, para recortar nieve, tierra y roca.
Uso: python3 tools/pincel.py"""
import numpy as np, os
N = 512
rng = np.random.default_rng(7)

def onda(n, k, r):
    """Ruido suave que se repite, de k ondas por lado."""
    g = r.random((k, k)); t = np.arange(n) / n * k; i = np.floor(t).astype(int); f = t - i; f = f * f * (3 - 2 * f); a = i % k; b = (i + 1) % k
    A = g[a][:, a] * (1 - f)[None] + g[a][:, b] * f[None]; B = g[b][:, a] * (1 - f)[None] + g[b][:, b] * f[None]
    return A * (1 - f)[:, None] + B * f[:, None]

def brochazos(n, cuantos, largo, ancho, rumbo, curva, contraste, seco, r, fondo=0.5):
    """Estampa brochazos: cada uno con sus cerdas, su curva y sus puntas secas."""
    L = np.full((n, n), fondo)
    for k in range(cuantos):
        t = k / cuantos; la = largo * (1.5 - 0.9 * t) * r.uniform(0.6, 1.4); an = ancho * (1.6 - 1.0 * t) * r.uniform(0.6, 1.4); cx, cy = r.uniform(0, n, 2); a = rumbo(cx / n, cy / n) + r.normal(0, 0.16); c, s = np.cos(a), np.sin(a); cu = r.normal(0, curva) / la ** 2
        R = int(la + an) + 3; xs = np.arange(int(cx) - R, int(cx) + R + 1); X, Y = np.meshgrid(xs - cx, np.arange(int(cy) - R, int(cy) + R + 1) - cy); u = (X * c + Y * s) / la; v = -X * s + Y * c; v = (v - cu * (u * la) ** 2) / an
        m = (np.abs(u) < 1.0) & (np.abs(v) < 1.0)
        if not m.any(): continue
        nc = max(6, int(an * 1.3)); cer = r.random(nc * 2 + 3); q = (v + 1) * nc; qi = np.clip(q.astype(int), 0, nc * 2 + 1); qf = q - qi; ce = cer[qi] * (1 - qf) + cer[qi + 1] * qf # cerdas
        carga = 1 - seco * np.clip((u + 1) / 2, 0, 1) ** 1.5; al = np.clip((1 - np.abs(v) ** 4) * 3, 0, 1) * np.clip((1 - np.abs(u) + 0.35 * (ce - 0.5)) * 9, 0, 1) * np.clip((carga - ce * seco) * 6, 0, 1)
        val = np.clip(fondo + r.normal(0, contraste) + (ce - 0.5) * contraste * 0.7 + v * contraste * 0.35, 0, 1); al = np.where(m, al * r.uniform(0.65, 1.0), 0)
        ix = np.arange(int(cx) - R, int(cx) + R + 1) % n; iy = np.arange(int(cy) - R, int(cy) + R + 1) % n; I = np.ix_(iy, ix); L[I] = L[I] * (1 - al) + val * al
    return L

def iguala(L, k=0.0):
    """Reparte los tonos por igual (k = 1) o solo estira."""
    o = np.argsort(np.argsort(L.ravel())).reshape(L.shape) / (L.size - 1); e = np.clip((L - np.percentile(L, 0.5)) / (np.percentile(L, 99.5) - np.percentile(L, 0.5)), 0, 1); return o * k + e * (1 - k)

R = brochazos(N, 1500, 74, 21, lambda x, y: 0.35 + 0.8 * np.sin(2 * np.pi * x) * np.cos(2 * np.pi * y), 13, 0.15, 0.6, rng) * 0.8 + onda(N, 4, rng) * 0.2
G = brochazos(N, 1500, 104, 12, lambda x, y: np.pi / 2 + 0.05 * np.sin(2 * np.pi * x), 5, 0.19, 0.7, rng)
B = brochazos(N, 900, 44, 19, lambda x, y: rng.uniform(0, np.pi), 9, 0.24, 0.8, rng) * 0.5 + onda(N, 5, rng) * 0.36 + onda(N, 11, rng) * 0.2
im = np.stack([iguala(R, 0.35), iguala(G, 0.35), iguala(B, 1.0)], -1); im = (np.clip(im, 0, 1) * 255 + 0.5).astype(np.uint8)
ruta = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'pincel.png')
from PIL import Image
Image.fromarray(im).save(ruta, optimize=True); print(os.path.getsize(ruta), im.reshape(-1, 3).mean(0), im.reshape(-1, 3).std(0))
