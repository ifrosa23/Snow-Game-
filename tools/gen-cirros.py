#!/usr/bin/env python3
"""Nubes altas: dibuja la baldosa de cirros que lee src/world/sky.js (se repite sin costura).

    python3 tools/gen-cirros.py [lado=2048] [salida=assets/cielo/cirros.jpg]

Cada mechón nace en una cabecita densa y suelta cristales de hielo que el viento arrastra: se siguen las líneas del viento desde cada
casilla hacia atrás y se va sumando lo que se encuentra. Las hebras son ruido corrido a lo largo de esas mismas líneas. Solo pide numpy y Pillow.
"""
import os
import sys

import numpy as np
from PIL import Image

N = int(sys.argv[1]) if len(sys.argv) > 1 else 2048
SALIDA = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'cielo', 'cirros.jpg')
f32 = np.float32
KX, KY = np.fft.rfftfreq(N, 1 / N)[None, :], np.fft.fftfreq(N, 1 / N)[:, None]
K = np.sqrt(KX ** 2 + KY ** 2)
K[0, 0] = 1e-6


def ruido(beta, k0, k1, semilla):
    """Campo periódico de media 0 y desviación 1 con ondas de k0 a k1 por lado: las mismas a cualquier tamaño."""
    r, m, F = np.random.default_rng(semilla), min(int(k1 * 3) + 2, N // 2), np.zeros((N, N // 2 + 1), complex)
    a = r.normal(size=(2 * m + 1, m + 1, 2))
    F[np.ix_(np.arange(-m, m + 1) % N, np.arange(m + 1))] = a[..., 0] + 1j * a[..., 1]
    A = np.where(K < k0, (K / k0) ** 3, (K / k0) ** -beta) * np.exp(-(K / k1) ** 2) / np.sqrt(np.maximum(K, 1))
    f = np.fft.irfft2(F * A, s=(N, N))
    f -= f.mean()
    return (f / f.std()).astype(f32)


def lee(f, x, y):
    """Lectura bilineal que da la vuelta en los bordes; x, y en casillas."""
    xi, yi = np.floor(x), np.floor(y)
    u, v = (x - xi).astype(f32), (y - yi).astype(f32)
    i, j = xi.astype(np.int32) % N, yi.astype(np.int32) % N
    i1, j1 = (i + 1) % N, (j + 1) % N
    return (f[j, i] * (1 - u) + f[j, i1] * u) * (1 - v) + (f[j1, i] * (1 - u) + f[j1, i1] * u) * v


def escalon(a, b, x):
    x = np.clip((x - a) / (b - a), 0, 1)
    return x * x * (3 - 2 * x)


Y, X = np.mgrid[0:N, 0:N].astype(f32)
E = N / 1024  # los pasos están pensados para 1024 casillas
rumbo = 0.36 * ruido(3.0, 1.0, 3.0, 1) + 0.15 * ruido(3.0, 3.0, 9.0, 2)
COS, SEN = np.cos(rumbo), np.sin(rumbo)
zona, mechones, fino, medio = ruido(2.6, 1.2, 5, 3), ruido(1.5, 7, 70, 4), ruido(0.4, 70, 330, 5), ruido(1.0, 18, 90, 6)
cabeza = escalon(1.0, 2.5, mechones + 1.05 * zona - 0.45)


def camina(paso, n, giro):
    """Recorre el viento hacia atrás desde cada casilla; giro: lo que tuerce al principio, que es lo que les da forma de coma."""
    x, y = X.copy(), Y.copy()
    for k in range(n):
        t = k * paso
        yield t, x, y
        a, b, c, s = lee(COS, x, y), lee(SEN, x, y), np.cos(giro(t)), np.sin(giro(t))
        x -= (a * c - b * s) * paso * E
        y -= (a * s + b * c) * paso * E


H1, H2, cola = np.zeros((N, N), f32), np.zeros((N, N), f32), np.zeros((N, N), f32)
for lado in (1, -1):
    for t, x, y in camina(lado * 2.0, 70, lambda t: 0.0):
        if abs(t) < 80:
            H1 += lee(fino, x, y) * f32(np.exp(-(t / 34) ** 2))
        H2 += lee(medio, x, y) * f32(np.exp(-(t / 80) ** 2))
H1 /= H1.std()
H2 /= H2.std()
LARGO = 62.0
for t, x, y in camina(3.0, 90, lambda t: 0.55 * np.exp(-t / 40)):
    cola += lee(cabeza, x, y) * f32(np.exp(-t / LARGO) * 3.0 / LARGO)

velo = escalon(-0.2, 2.2, zona + 0.25 * H2) * 0.10
d = cola * 1.15 * np.exp(0.36 * H1 + 0.50 * H2 - 0.2) + velo * np.exp(0.25 * H1 + 0.35 * H2)
op = 1 - np.exp(-1.25 * d)
os.makedirs(os.path.dirname(os.path.abspath(SALIDA)), exist_ok=True)
Image.fromarray((op * 255 + 0.5).astype(np.uint8)).save(SALIDA, quality=84)
print(f'{SALIDA}: {N}x{N}, cubre {op.mean() * 100:.0f} %, {os.path.getsize(SALIDA) // 1024} KB')
