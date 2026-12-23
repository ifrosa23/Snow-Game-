#!/usr/bin/env python3
"""Vía Láctea: dibuja la banda que lee src/world/sky.js.

    python3 tools/gen-vialactea.py [ancho=2048] [salida=assets/cielo/vialactea.jpg]

A lo ancho van 200° de longitud a lo largo de la banda (el horizonte sur cae en el grado 10) y a lo alto el seno de la latitud, de -25° a 25°.
La luz se junta de atrás hacia delante: en cada capa se suman estrellas y el polvo que hay por medio tapa lo de detrás, más el azul que el
rojo. Por eso los bordes de las nubes oscuras salen pardos y el núcleo, cálido. Todo lo demás es azar con semilla fija. Solo pide numpy y Pillow.
"""
import os
import sys

import numpy as np
from PIL import Image

W = int(sys.argv[1]) if len(sys.argv) > 1 else 2048
H = W // 4
SALIDA = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'cielo', 'vialactea.jpg')
f32 = np.float32
GRADO = 2048 / 200  # casillas por grado en el tamaño de referencia: los ruidos se piden en ciclos por grado
Y, X = np.mgrid[0:H, 0:W].astype(f32)
L = X / W * 200 - 10  # longitud desde el horizonte
B = np.degrees(np.arcsin((0.5 - (Y + 0.5) / H) * 2 * np.sin(np.radians(25))))  # latitud; hacia arriba en la imagen, positiva

PW, PH = W * 2, H * 4  # lienzo del ruido con aire alrededor: así no se nota que se repite
KX = np.fft.rfftfreq(PW, d=200 / W)[None, :]
KY = np.fft.fftfreq(PH, d=200 / W)[:, None]


def ruido(beta, k0, k1, semilla, ex=1.0, giro=0.0):
    """Media 0 y desviación 1, con ondas de k0 a k1 ciclos por grado; ex alarga el dibujo a lo largo de la banda y giro lo inclina (grados)."""
    a = np.radians(giro)
    K = np.sqrt(((KX * np.cos(a) + KY * np.sin(a)) * ex) ** 2 + (KY * np.cos(a) - KX * np.sin(a)) ** 2)
    K[0, 0] = 1e-6
    r = np.random.default_rng(semilla)
    F = r.normal(size=K.shape) + 1j * r.normal(size=K.shape)
    A = np.where(K < k0, (K / k0) ** 2, (K / k0) ** -beta) * np.exp(-(K / k1) ** 2) / np.sqrt(np.maximum(K, 1e-3))
    f = np.fft.irfft2(F * A, s=(PH, PW))[:H, :W]
    f -= f.mean()
    return (f / f.std()).astype(f32)


def lee(f, dx, dy):
    """Lee f corrida dx, dy grados: es lo que retuerce los filamentos."""
    e = W / 200
    x, y = np.clip(X + dx * e, 0, W - 1.001), np.clip(Y + dy * e, 0, H - 1.001)
    i, j = x.astype(np.int32), y.astype(np.int32)
    u, v = x - i, y - j
    return (f[j, i] * (1 - u) + f[j, i + 1] * u) * (1 - v) + (f[j + 1, i] * (1 - u) + f[j + 1, i + 1] * u) * v


def ss(a, b, x):
    x = np.clip((x - a) / (b - a), 0, 1)
    return x * x * (3 - 2 * x)


def bola(l, b, rl, rb, p=2.0):
    return np.exp(-(((L - l) / rl) ** 2 + ((B - b) / rb) ** 2) ** (p / 2))


CENTRO = 27.0  # el núcleo, a 17 grados sobre el horizonte: por encima de las cumbres
# --- Luz de estrellas sin tapar
eje = 0.7 * np.sin(np.radians(L * 2.1 + 40)) + 0.35 * ruido(2.4, 0.02, 0.10, 3)
alto = 2.7 + 1.6 * np.exp(-((L - CENTRO) / 24) ** 2) + 0.35 * ruido(2.4, 0.02, 0.12, 4)
lejos = np.exp(-((L - CENTRO) / 50) ** 2)
disco = (np.exp(-(np.abs(B - eje) / alto) ** 1.35) * 0.86 + 0.14 * np.exp(-(np.abs(B - eje) / (alto * 2.2)) ** 1.5)) * (0.30 + 0.70 * lejos)
bulbo = bola(CENTRO, -0.4, 12.0, 6.8, 1.45) * 1.15
nubes = 0.70 * bola(CENTRO + 5, -2.7, 3.4, 1.7) + 0.55 * bola(CENTRO + 23, -2.2, 5.0, 2.1) + 0.40 * bola(CENTRO + 78, 0.6, 11.0, 3.0) + 0.20 * bola(CENTRO + 122, -0.6, 13.0, 2.4) + 0.32 * bola(CENTRO - 17, -1.3, 6.0, 2.0)
cumulos = np.exp(0.20 * ruido(1.9, 0.05, 0.6, 5, 1.5) + 0.13 * ruido(1.5, 0.35, 2.6, 6, 1.2) - 0.03)
calor = ss(0.10, 1.0, bola(CENTRO, 0.0, 27.0, 10.0, 1.5))  # estrellas viejas y amarillas en el centro, jóvenes y azules en los brazos
VIEJA, JOVEN = np.array([1.0, 0.88, 0.72], f32), np.array([0.70, 0.85, 1.0], f32)
tono = JOVEN + (VIEJA - JOVEN) * calor[..., None]

# --- Capas de polvo, de lejos a cerca. La cantidad de polvo en el cielo sigue una campana en logaritmo: mucho hueco y unas pocas nubes muy densas con hilos.
RIFT = 0.9 + 1.7 * np.sin(np.radians(np.clip((L - CENTRO) * 1.7 - 6, -90, 170)))  # la gran grieta sube por un lado de la banda
CAPAS = 7
E_ext = np.array([0.76, 1.0, 1.26], f32)
img = np.zeros((H, W, 3), f32)
for k in range(CAPAS):
    c = k / (CAPAS - 1)  # 0 lejos, 1 cerca
    esc = 0.34 - 0.24 * c  # ciclos por grado: lo cercano se ve más grande
    n = ruido(1.45, esc, 4.6, 60 + k, 2.1, 6 - 4 * k)
    d = ruido(1.45, esc * 0.8, 4.6, 90 + k, 2.4, (38, -34, 52, -46, 30, -58, 44)[k])  # brazos de polvo que se escapan de la banda en diagonal
    wx, wy = 0.55 / esc * 0.3 * ruido(2.4, esc, esc * 4, 20 + k), 0.45 / esc * 0.3 * ruido(2.4, esc, esc * 4, 40 + k)
    n, d = lee(n, wx, wy), lee(d, wx, wy)
    ancho = (1.05 + 1.25 * c) * (1 + 0.45 * np.exp(-((L - CENTRO - 32) / 36) ** 2))
    centro = eje * (1 - c) + RIFT * c + 0.45 * ruido(2.0, 0.03, 0.25, 120 + k)
    q = np.abs(B - centro) / ancho
    tau = np.exp(-q ** 1.7) * np.exp(1.30 * n - 0.60) * 1.25 + np.exp(-(q / 2.5) ** 1.6) * np.exp(1.60 * d - 1.70) * 0.90
    tau *= 0.45 + 0.55 * np.exp(-((L - CENTRO - 20) / 58) ** 2)
    tau = 3.6 * tau / (3.6 + tau)
    img = img * np.exp(-tau[..., None] * E_ext) + (disco * (0.60 + 0.6 * c) + bulbo * (1.30 - 0.9 * c) + nubes * (0.9 + 0.3 * c))[..., None] * cumulos[..., None] * tono / CAPAS * np.exp(-0.25 * tau)[..., None]

# --- Nebulosas de hidrógeno: motas rosadas pegadas al plano, y alguna azulada al lado
r = np.random.default_rng(9)
rosa = np.zeros((H, W), f32)
azul = np.zeros((H, W), f32)
puntos = [(CENTRO + 5.5, -1.3, 0.75, 0.55), (CENTRO + 8.0, -0.4, 0.42, 0.40), (CENTRO + 15.5, 0.7, 0.55, 0.45), (CENTRO + 17.8, 1.0, 0.45, 0.38), (CENTRO + 80, -0.9, 1.7, 0.34), (CENTRO + 73, 1.6, 1.9, 0.24), (CENTRO + 128, 1.0, 1.4, 0.26), (CENTRO - 9, 0.9, 0.9, 0.35), (CENTRO - 7, 4.6, 1.8, 0.16)]
puntos += [(r.uniform(-8, 175), r.normal(0, 1.5), r.uniform(0.18, 0.5), r.uniform(0.12, 0.32)) for _ in range(26)]
jir = np.exp(0.9 * ruido(1.3, 0.3, 4.0, 201) - 0.4)
for l, b, s, a in puntos:
    rosa += a * np.exp(-(((L - l) + 0.35 * s * ruido(1.5, 0.4, 3, 300)) ** 2 + ((B - b)) ** 2) / s ** 2) * jir
azul += 0.30 * bola(CENTRO - 8, 4.4, 1.2, 1.0) * jir + 0.16 * bola(CENTRO + 9, 0.1, 0.5, 0.5)
img += rosa[..., None] * np.array([0.62, 0.17, 0.24], f32) * 0.55 + azul[..., None] * np.array([0.20, 0.34, 0.62], f32) * 0.6

# Polvo de estrellas: lo que no llega a verse como puntos sueltos.
grano = np.exp(0.07 * ruido(0.0, 0.8, 2.6, 401) + 0.05 * ruido(0.4, 0.5, 2.0, 402))
img *= grano[..., None]
# Se apaga hacia los bordes de la banda y del recorrido.
img *= (ss(25, 17, np.abs(B)) * ss(190, 168, L))[..., None]
lum = img @ np.array([0.27, 0.60, 0.13], f32)
img *= 1.0 / np.percentile(lum, 99.7)
sat = 1.12
img = np.maximum(lum[..., None] / np.percentile(lum, 99.7) * (1 - sat) + img * sat, 0)
out = np.clip(img / (1 + 0.18 * img) * 1.10, 0, 1) ** (1 / 2.2)  # se guarda con gamma 2,2
Image.fromarray((out * 255 + 0.5).astype(np.uint8)).save(SALIDA, quality=88, subsampling=0, optimize=True, progressive=True)
print(SALIDA, W, H, os.path.getsize(SALIDA) // 1024, 'KB')
