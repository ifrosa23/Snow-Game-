# Alud

Juego 3D de deportes de nieve en mundo abierto, para jugar en el navegador. Una montaña entera de 8 × 8 km, nueve deportes que se cambian al vuelo, carreras masivas, trucos, saltos BASE y un alud detrás de ti.

Todo está hecho con código: la montaña, los personajes, la ropa, las nubes, la nieve, los sonidos y la música. No usa imágenes, modelos ni grabaciones de nadie. Solo incluye la librería [three.js](https://threejs.org) y la tipografía Barlow, ambas de licencia libre.

## Jugar

```sh
python3 -m http.server 8000
```

Abre `http://localhost:8000`. No hay que instalar ni compilar nada, pero sí servirlo por HTTP (abrir `index.html` con doble clic no funciona). Hace falta un navegador con WebGL 2.

La calidad se ajusta sola a tu equipo. Se puede fijar a mano en **Ajustes**.

## Qué hay

- **Deportes:** esquí, snowboard, trineo, bici, moto de nieve, traje aéreo, traje cohete, parapente y speed riding. También puedes ir a pie.
- **29 pruebas** con tres estrellas cada una: carreras contra rivales, estampidas de 32 corredores, carreras que mezclan deportes, snowpark, half-pipe, Gran Salto, vuelo rasante, diana, térmicas, guerra de muñecos, kilómetro lanzado y escapadas del alud.
- **Mundo libre:** 25 sitios por descubrir, 22 cencerros escondidos, remontes, gente esquiando, un pueblo, ciclo de día y noche y cinco tipos de tiempo.
- **Vista de Montaña:** el valle desde el aire, con las pistas pintadas, para saltar a cualquier prueba o sitio.
- **Ropa:** 16 conjuntos, de la equipación de la escuela al traje de yeti.
- **Rebobinado:** si te caes, vuelves atrás unos segundos.

## Controles

| Acción | Teclado | Mando |
| --- | --- | --- |
| Agacharse y acelerar / frenar | `W` / `S` | `RT` / `LT` |
| Girar | `A` `D` | Palanca izquierda |
| Saltar (mantener y soltar) | `Espacio` | `A` |
| Agarres en el aire | `J` `K` `L` `I` | `X` `B` `Y` `RB` |
| Impulso | `Mayús` | `RT` a fondo |
| Rueda de deportes | `Q` o `1`–`0` | `LB` |
| Usar (empezar prueba, abrir traje o vela) | `E` | Cruceta arriba |
| Rebobinar / reiniciar | `R` / `T` | Cruceta izquierda / abajo |
| Vista de Montaña | `M` | `Select` |
| Cámara / mirar atrás | `V` / `C` | `R3` / `L3` |
| Prismáticos / foto / saludar | `B` / `F` / `H` | Cruceta derecha: saludar |

En el aire, `A` `D` giran y `W` `S` voltean. Suelta antes de caer y aterriza con las tablas en el sentido de la marcha. En el móvil aparecen una palanca y botones en pantalla.

## Cómo está hecho

| Carpeta | Contenido |
| --- | --- |
| `src/world` | Terreno con detalle continuo, bosque de 340.000 árboles, nubes con volumen, cielo, luz, pueblo y remontes |
| `src/rider` | Personajes esculpidos con funciones de distancia, ropa, equipo y animación procedural |
| `src/game` | Físicas a 120 Hz, trucos, eventos, rivales, alud, cámara y partida guardada |
| `src/gfx` | Texturas generadas, huellas en la nieve, partículas, sombras y postproceso |
| `src/audio` | Viento, cantos, golpes y música, sintetizados en directo |
| `src/ui` | Portada, marcador, mapa, menús y controles táctiles |
| `tools` | Generador de la montaña (`tools/world.sh` la rehace entera en unos 45 s con Node) |
| `dev` | Páginas de prueba para mirar el paisaje y los personajes por separado |

La partida se guarda en el propio navegador.

## Ideas de partida

Se inspira en el espíritu de los juegos de deportes extremos en mundo abierto como *Steep* y *Riders Republic*: una montaña sin costuras, cambiar de deporte cuando apetece, carreras multitudinarias y poca seriedad. Los nombres, el mapa, los personajes y el código son originales, y no tiene relación con Ubisoft.
