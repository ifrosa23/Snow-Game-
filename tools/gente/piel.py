#!/usr/bin/env python3
"""Pieles: pasa la textura de cada persona a su casilla y le pinta cejas, barba, pecas y la marca del frío.
uso: python3 -I tools/gente/piel.py <carpeta assets de ara3d-data> <carpeta de trabajo de cabezas.mjs> <salida.jpg>"""
import json, sys
import numpy as np
from PIL import Image, ImageFilter
A, W, OUT = sys.argv[1:4]; J = json.load(open(W + '/gente.json')); TW, TH = J['tile']
tri = np.fromfile(W + '/piel.tri', np.uint32).reshape(-1, 3); uv = np.fromfile(W + '/piel.uv', np.float32).reshape(-1, 2); src = np.fromfile(W + '/piel.src', np.float32).reshape(-1, 2)
# Qué triángulo cae en cada píxel de la casilla, y con qué pesos.
T = np.full((TH, TW), -1, np.int32); L = np.zeros((TH, TW, 3), np.float32)
for i, t in enumerate(tri):
    a, b, c = uv[t]; x0, y0 = np.floor(np.minimum(np.minimum(a, b), c) - 0.5).astype(int); x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c) + 0.5).astype(int); x0 = max(x0, 0); y0 = max(y0, 0); x1 = min(x1, TW); y1 = min(y1, TH)
    if x1 <= x0 or y1 <= y0: continue
    X, Y = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5); d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
    if abs(d) < 1e-9: continue
    u = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / d; v = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / d; w = 1 - u - v; m = np.minimum(np.minimum(u, v), w); ok = (m > -0.02) & ((T[y0:y1, x0:x1] < 0) | (m >= 0))
    T[y0:y1, x0:x1][ok] = i; L[y0:y1, x0:x1][ok] = np.stack([w, u, v], -1)[ok]
llena = T >= 0; Ti = np.where(llena, T, 0); S = (src[tri[Ti]] * L[..., None]).sum(2); print('casilla llena', round(llena.mean() * 100), '%')
rng = np.random.default_rng(7)
def ruido(n, k):  # ruido suave de n×n celdas estirado a la casilla
    return np.asarray(Image.fromarray(rng.random((n * TH // TW + 2, n + 2)).astype(np.float32)).resize((TW, TH), Image.BICUBIC))
def bil(im, x, y):
    x = np.clip(x - 0.5, 0, im.shape[1] - 1.001); y = np.clip(y - 0.5, 0, im.shape[0] - 1.001); i = x.astype(int); j = y.astype(int); f = (x - i)[..., None]; g = (y - j)[..., None]
    return (im[j, i] * (1 - f) + im[j, i + 1] * f) * (1 - g) + (im[j + 1, i] * (1 - f) + im[j + 1, i + 1] * f) * g
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
rgb = lambda h: np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255], np.float32) / 255
cache = {}
def piel(n):
    if n not in cache: cache[n] = np.asarray(Image.open(f'{A}/textures/{n}.jpg').convert('RGB'), np.float32) / 255
    return cache[n]
def cejas(g, P, N, C):
    """Proyecta las cejas (tarjetas con textura) sobre la piel, a lo largo de la normal."""
    cp = np.fromfile(f'{W}/{g["id"]}.cpos', np.float32).reshape(-1, 3); ct = np.fromfile(f'{W}/{g["id"]}.ctri', np.float32).reshape(-1, 3, 3); im = np.asarray(Image.open(f'{A}/textures/eyebrows_{g["cejas"]}.png').convert('RGBA').filter(ImageFilter.GaussianBlur(0.6)), np.float32) / 255
    v = cp[ct[..., 0].astype(int)]; lo = v.min((0, 1)) - 0.004; hi = v.max((0, 1)) + 0.004; R = llena & (P > lo).all(-1) & (P < hi).all(-1) & (N[..., 2] > 0.1); ii = np.argwhere(R); O = P[R]; D = N[R]; al = np.zeros(len(O)); best = np.full(len(O), 9.0)
    for k in range(len(v)):
        a, b, c = v[k]; e1 = b - a; e2 = c - a; p = np.cross(D, e2); det = p @ e1; ok = np.abs(det) > 1e-14; inv = np.where(ok, 1 / np.where(ok, det, 1), 0); s = O - a; u = (s * p).sum(-1) * inv; q = np.cross(s, e1); w = (D * q).sum(-1) * inv; t = (q @ e2) * inv; h = ok & (u >= 0) & (w >= 0) & (u + w <= 1) & (np.abs(t) < 0.009) & (np.abs(t) < best)
        if not h.any(): continue
        z = 1 - u[h] - w[h]; x = z * ct[k, 0, 1] + u[h] * ct[k, 1, 1] + w[h] * ct[k, 2, 1]; y = z * ct[k, 0, 2] + u[h] * ct[k, 1, 2] + w[h] * ct[k, 2, 2]; al[h] = bil(im, x * im.shape[1], y * im.shape[0])[..., 3]; best[h] = np.abs(t[h])
    m = np.zeros((TH, TW)); m[ii[:, 0], ii[:, 1]] = al; return np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.35)), np.float32) / 255
fino, medio, grueso, poro = ruido(380, 1), ruido(120, 1), ruido(26, 1), rng.random((TH, TW)).astype(np.float32)
pelillo = np.asarray(Image.fromarray((poro * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7)), np.float32) / 255; pelillo = np.clip((pelillo - 0.5) * 2.6 + 0.5, 0, 1) # pelo corto: motas de un píxel
cols = 2; filas = (len(J['gente']) + 1) // cols; AT = np.zeros((filas * TH, cols * TW, 3), np.uint8)
for k, g in enumerate(J['gente']):
    P = np.fromfile(f'{W}/{g["id"]}.pos', np.float32).reshape(-1, 3); N = np.fromfile(f'{W}/{g["id"]}.nor', np.float32).reshape(-1, 3); P = (P[tri[Ti]] * L[..., None]).sum(2); N = (N[tri[Ti]] * L[..., None]).sum(2); N /= np.linalg.norm(N, axis=-1, keepdims=True) + 1e-9
    C = sum(w * bil(piel(n), S[..., 0], S[..., 1]) for n, w in g['piel']); x, y, z = P[..., 0], P[..., 1], P[..., 2]; ax = np.abs(x)
    labio = np.clip((C[..., 0] - 1.42 * C[..., 1]) * 6, 0, 1) * (ax < 0.034) * (np.abs(y - 1.6) < 0.022) * (z > 0.06)
    C = C * np.array(g['tono'], np.float32); lum = C.mean(-1, keepdims=True)
    # Labios menos de pintalabios
    C += labio[..., None] * ((lum * 0.55 + C * 0.45) * np.array([1.06, 0.92, 0.9]) - C) * 0.65
    # Sol de montaña: morena la cara, clara la marca de las gafas; frío en nariz, pómulos y orejas
    gaf = (1 - sm(0.8, 1.1, np.hypot(ax / 0.072, (y - 1.668) / 0.033))) * sm(0.02, 0.05, z); cara = sm(0.0, 0.05, z) * sm(1.53, 1.56, y)
    C *= 1 - (cara * (1 - gaf))[..., None] * np.array([0.045, 0.070, 0.080]) * (0.7 if g.get('nino') else 1)
    d = lambda c, r: np.exp(-((P - np.array(c)) ** 2).sum(-1) / r ** 2); mej = P.copy(); mej[..., 0] = ax
    frio = 0.55 * d([0, 1.632, 0.118], 0.017) + 0.6 * np.exp(-((mej - np.array([0.043, 1.634, 0.078])) ** 2).sum(-1) / 0.021 ** 2) + 0.35 * sm(0.071, 0.082, ax) * sm(1.62, 1.64, y) + 0.25 * d([0, 1.56, 0.09], 0.02)
    C *= 1 - (frio * (0.8 + 0.4 * medio))[..., None] * np.array([0.0, 0.14, 0.12])
    # Nacimiento del pelo según la profundidad: nuca, detrás de la oreja, patilla, entradas y frente
    lin = np.interp(z, [-0.10, -0.055, -0.02, -0.008, 0.012, 0.024, 0.031, 0.037, 0.043, 0.054, 0.070, 0.085, 0.11], [1.578, 1.585, 1.618, 1.652, 1.668, 1.640, 1.652, 1.682, 1.703, 1.722, 1.736, 1.745, 1.747]) + 0.010 * (medio - 0.5) + 0.006 * (fino - 0.5)
    ore = np.exp(-((mej - np.array([0.081, 1.655, 0.004])) ** 2 / np.array([0.013, 0.030, 0.021]) ** 2).sum(-1)); pe = sm(-0.004, 0.012, y - lin) * (1 - np.clip(ore * 1.9 - 0.1, 0, 1)) * sm(1.56, 1.575, y)
    # Barba de pocos días: mejillas bajas, mandíbula, bigote y la patilla que la une con el pelo
    if g['barba']:
        lim = 1.6075 + 0.85 * np.clip(ax - 0.030, 0, 1) - 0.004 + 0.006 * (medio - 0.5); b = sm(0.007, -0.013, y - lim) * sm(1.538, 1.562, y - 0.18 * np.clip(0.06 - z, 0, 1)) * sm(-0.004, 0.012, z); big = (1 - sm(0.022, 0.034, ax)) * sm(1.629, 1.620, y) * sm(1.598, 1.603, y) * sm(0.07, 0.085, z); pat = sm(0.004, 0.014, z) * sm(0.036, 0.026, z) * sm(1.612, 1.625, y) * sm(1.665, 1.650, y) * sm(0.055, 0.062, ax)
        b = np.clip(np.maximum(np.maximum(b, big), pat), 0, 1) * (1 - np.clip(labio * 1.6, 0, 1)); b *= 1 - 0.75 * np.exp(-(((ax - 0.012) / 0.007) ** 2 + ((y - 1.584) / 0.006) ** 2)); h = rgb(g['pelo']) * 0.72 + 0.03; pel = np.clip((pelillo - 0.50) * 3.2, 0, 1); C += (b * g['barba'] * (0.26 + 0.40 * pel))[..., None] * (h - C)
    if g['pecas']: # motas blandas de medio a un milímetro, más juntas en pómulos y nariz
        def motas(cuantas, r):
            a = (rng.random((TH, TW)) < cuantas) * rng.uniform(0.35, 1.0, (TH, TW)) * 6.2832 * r * r; e = np.exp(-(np.arange(-5, 6) / r) ** 2 / 2); e /= e.sum()
            for eje in (0, 1): a = sum(np.roll(a, i - 5, eje) * e[i] for i in range(11))
            return a
        q = (mej - np.array([0.033, 1.643, 0.094])) / np.array([0.026, 0.017, 0.034]); m = np.clip(np.exp(-(q ** 2).sum(-1)) + 0.8 * d([0, 1.650, 0.112], 0.017) + 0.20 * cara, 0, 1) * (0.55 + 0.9 * medio) * g['pecas'] * (1 - np.clip(labio * 2, 0, 1)); C *= 1 - np.clip(m * (motas(0.022, 0.95) + 0.8 * motas(0.012, 1.5)), 0, 1)[..., None] * np.array([0.12, 0.25, 0.32])
    # Cejas y pelo corto en sienes y nuca
    h = rgb(g['pelo']); ce = cejas(g, P, N, C); C += np.clip(ce * (0.95 if g['sexo'] else 0.8), 0, 0.92)[..., None] * (h * 0.7 + 0.01 - C)
    C += (np.clip(pe, 0, 1) * (0.55 + 0.42 * pelillo))[..., None] * (h * (0.42 + 0.75 * pelillo)[..., None] - C)
    C *= (0.985 + 0.03 * poro)[..., None]
    im = (np.clip(C, 0, 1) * 255).astype(np.uint8)
    # Los bordes de la isla se estiran para que al alejarse no asome el fondo.
    ok = llena.copy(); f = im.astype(np.float32) * ok[..., None]
    for r in range(26):
        s = np.zeros_like(f); n = np.zeros(ok.shape)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)): q = np.roll(ok, (dy, dx), (0, 1)); s += np.roll(f, (dy, dx), (0, 1)) * q[..., None]; n += q
        nu = ~ok & (n > 0); f[nu] = s[nu] / n[nu][..., None]; ok |= nu
    f[~ok] = f[llena].mean(0); AT[(k // cols) * TH:(k // cols + 1) * TH, (k % cols) * TW:(k % cols + 1) * TW] = np.clip(f, 0, 255)
Image.fromarray(AT).save(OUT, quality=86, subsampling=0, optimize=True, progressive=False); print(OUT, AT.shape)
