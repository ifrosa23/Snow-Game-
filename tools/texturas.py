"""Relieve de la nieve y de la roca, sin costuras: assets/nieve.png y assets/roca.png.
rojo y verde: hacia dónde se inclina (128 = llano); azul: en la nieve, compacta u hondonada; en la roca, claro u oscuro."""
import sys
import numpy as np
from PIL import Image
N = 512; R = np.random.default_rng(7); fy = np.fft.fftfreq(N)[:, None] * N; fx = np.fft.fftfreq(N)[None, :] * N
norma = lambda a: (a - a.mean()) / a.std()
def ruido(p, lo, hi, ax=1.0, ay=1.0):
    k = np.hypot(fx * ax, fy * ay); k[0, 0] = 1; f = np.where((k >= lo) & (k <= hi), k ** -p, 0) * np.exp(2j * np.pi * R.random((N, N))); return norma(np.real(np.fft.ifft2(f)))
def en(a, x, y):
    x = x % N; y = y % N; i = np.floor(x).astype(int); j = np.floor(y).astype(int); u = x - i; v = y - j; i1 = (i + 1) % N; j1 = (j + 1) % N; i %= N; j %= N
    return (a[j, i] * (1 - u) + a[j, i1] * u) * (1 - v) + (a[j1, i] * (1 - u) + a[j1, i1] * u) * v
Y, X = np.mgrid[0:N, 0:N].astype(float)
def pend(h, f): return (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * f, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * f
def celdas(n, sx=1.0):
    P = R.random((n, n, 2)); d1 = np.full((N, N), 9.0); d2 = d1.copy(); idc = np.zeros((N, N)); u = X / N * n; v = Y / N * n
    for dj in (-1, 0, 1):
        for di in (-1, 0, 1):
            a = np.floor(u).astype(int) + di; b = np.floor(v).astype(int) + dj; q = P[b % n, a % n]; d = np.hypot((a + q[..., 0] - u) * sx, b + q[..., 1] - v); m = d < d1
            d2 = np.where(m, d1, np.minimum(d2, d)); idc = np.where(m, (a % n) * 37.7 + (b % n) * 91.3, idc); d1 = np.minimum(d1, d)
    return d2 - d1, (np.sin(idc) * 43758.5453) % 1
def guarda(n, gx, gy, b, lim):
    im = np.stack([np.clip(0.5 + gx / lim * 0.5, 0, 1), np.clip(0.5 + gy / lim * 0.5, 0, 1), np.clip(b, 0, 1)], -1); Image.fromarray((im * 255 + 0.5).astype(np.uint8)).save(sys.argv[1] + '/' + n, optimize=True); print(n, float(np.abs(gx).mean() / lim), float(np.mean(b)))
# Nieve: ondas largas y tendidas que el viento peina, con el canto algo más vivo a sotavento, y grano muy fino.
base = ruido(1.9, 2, 26, 1.0, 2.6); w = ruido(1.6, 1, 8); s = en(base, X + w * 9, Y + base * 5); s = s - 0.32 * np.abs(s); fino = ruido(1.2, 24, 120, 1.0, 1.7)
h = norma(s) * 5.0 + fino * 0.22; gx, gy = pend(h, 0.5); guarda('nieve.png', gx, gy, 0.5 + 0.17 * norma(s) + 0.08 * fino, 1.0)
# Roca: bancos tumbados, grietas de arriba abajo y caras rotas.
w1, w2 = ruido(1.8, 1, 24), ruido(1.8, 1, 24); xx, yy = X + w1 * 14, Y + w2 * 12; e1, c1 = celdas(5, 1.5); e2, c2 = celdas(13, 1.35); E1, C1, E2, C2 = en(e1, xx, yy), c1[(yy % N).astype(int) % N, (xx % N).astype(int) % N], en(e2, xx * 1.0, yy), c2[(yy % N).astype(int) % N, (xx % N).astype(int) % N]
ban = (yy / N * 9 + w1 * 0.22) % 1.0; ban = np.where(ban < 0.86, ban / 0.86, (1 - ban) / 0.14); rid = 1 - np.abs(ruido(1.7, 3, 90)) ; f2 = ruido(1.3, 14, 200)
gri = np.clip(E1 / 0.10, 0, 1) * 0.6 + np.clip(E2 / 0.13, 0, 1) * 0.4; pl1 = (C1 - 0.5) * X * 0  # caras
h = 9.0 * gri + 6.0 * C1 + 3.2 * C2 + 5.5 * ban + 3.4 * norma(rid) + 1.5 * f2
for _ in range(2): h = (h * 2 + np.roll(h, 1, 0) + np.roll(h, -1, 0) + np.roll(h, 1, 1) + np.roll(h, -1, 1)) / 6
gx, gy = pend(h, 0.5); b = 0.50 + 0.12 * norma(rid) + 0.13 * (C1 - 0.5) + 0.12 * (C2 - 0.5) + 0.05 * f2 - 0.34 * (1 - gri) + 0.10 * (ban - 0.5); guarda('roca.png', gx, gy, b, 2.6)
