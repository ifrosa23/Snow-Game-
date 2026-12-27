# Alud

Juego 3D de deportes de nieve en mundo abierto, para jugar en el navegador. Una montaña entera de 8 × 8 km, nueve deportes que se cambian al vuelo, carreras masivas, trucos, saltos BASE y un alud detrás de ti.

El paisaje está hecho para quedarse mirándolo: nieve suave que se enciende al sol, crestas de roca con nieve en las repisas, sierras que se pierden en la bruma, bosques de abetos y un pueblo de madera. La montaña, las casas, las personas, la ropa, el equipo, el cielo, los sonidos y la música se generan con código propio, y también lo es el motor gráfico, hecho a medida para que vaya suelto en un móvil. Lo único de fuera es la tipografía Barlow, de licencia libre.

## Jugar

```sh
python3 -m http.server 8000
```

Abre `http://localhost:8000`. No hay que instalar ni compilar nada, pero sí servirlo por HTTP (abrir `index.html` con doble clic no funciona). Hace falta un navegador con WebGL 2.

### En Android, como app

Descarga [`Alud.apk`](Alud.apk) en el móvil y ábrelo. Android avisará de que no viene de Google Play: hay que permitir que el navegador (o la app con la que lo abras) instale aplicaciones y seguir adelante. Vale desde Android 8.

El juego va entero dentro: funciona sin conexión, a pantalla completa y sin más permiso que el de vibrar. Las fotos del modo foto se guardan en la galería. Para seguir una partida empezada en el navegador, ve a **Ajustes › Partida** y pulsa **Copiar**; luego, en la app, pulsa **Pegar** en el mismo sitio.

La calidad se ajusta sola a tu equipo: empieza por lo que tu gráfica debería mover y sube o baja según los fotogramas que salgan. Se puede fijar a mano en **Ajustes**, donde también se ve cuántas imágenes por segundo salen y cuánto tardan en hacerlas el procesador y la gráfica.

## Qué hay

- **Deportes:** esquí, snowboard, trineo, bici, moto de nieve, traje aéreo, traje cohete, parapente y speed riding. También puedes ir a pie.
- **29 pruebas** con tres estrellas cada una: carreras contra rivales, estampidas de 32 corredores, carreras que mezclan deportes, snowpark, half-pipe, Gran Salto, vuelo rasante, diana, térmicas, guerra de muñecos, kilómetro lanzado y escapadas del alud.
- **Mundo libre:** 25 sitios por descubrir, 22 cencerros escondidos, remontes en marcha, gente esquiando, pisanieves, un helicóptero de rescate, sarrios, chovas y pingüinos, el pueblo de Valdenieve con sus calles y su plaza, un ibón helado, una pasarela de salto colgada sobre 330 metros de pared, ciclo de día y noche y cinco tipos de tiempo, de la ventisca al mar de nubes que deja solo las cumbres fuera.
- **Nieve viva:** cada canto, rueda, oruga y bota deja su marca y levanta su polvo; en las palas muy empinadas echan a correr coladas de nieve suelta, las bolas ruedan ladera abajo, los tejados descargan por el alero y el alud viene detrás con su nube de polvo.
- **Un monte que responde:** el viento va a rachas que se ven venir por las copas; los abetos se cimbrean y, si los rozas, sueltan la nieve. Los jalones, las puertas y las banderolas se doblan, y los muñecos de nieve se rompen por piezas, con la chistera por los aires.
- **Noche:** luna, estrellas y auroras; focos en las pistas iluminadas, farolas y ventanas encendidas en el pueblo y el frontal en la cabeza.
- **Vista de Montaña:** el valle desde el aire, con las pistas pintadas, para saltar a cualquier prueba o sitio. Toca la montaña y pones una marca (hasta cinco): se ve en la nieve como un haz de luz, en la brújula y en la pantalla, con los metros que faltan.
- **Mirador:** quédate quieto unos segundos y los rótulos se van, la cámara se abre y busca la mejor vista. Al tocar cualquier mando sigues bajando.
- **Personas:** ocho para elegir y 16 conjuntos, de la equipación de la escuela al yeti, con posturas propias para cada deporte y para cuando se espera de pie.
- **Dentro del juego:** se empieza sentado en la primera silla de la mañana, con las tablas colgando. Hay cámara cercana, lejana y en primera persona, con las manos en lo suyo: los bastones, el manillar, los frenos del parapente o los brazos abiertos del traje aéreo. La nieve salpica el cristal y los árboles pasan zumbando por su lado.
- **Subir también es viajar:** en los telesillas vas sentado con alguien al lado; en el teleférico, de pie entre la gente. Mira alrededor, cambia de vista, salta de la silla en marcha o pulsa «Llegar ya».
- **Físicas con peso:** los cantos muerden en la nieve pisada, resbalan en el hielo y flotan en el polvo; en los valles te comprimes y en los cambios de rasante te quedas ligero. La moto levanta el morro al dar gas, los trajes y las velas entran en pérdida si vas demasiado despacio y los choques entre corredores empujan. Al caer ruedas y patinas según la pendiente, y los esquís saltan por su cuenta.
- **Modo foto:** gira alrededor de tu deportista y cambia la hora, el tiempo y el zum. En la app de Android, la foto va a la galería.
- **Repetición:** al acabar (o desde la pausa) ves tu bajada como en la tele, con cámara fija, dron, casco, lado y órbita, y a cámara lenta en los saltos.
- **Fantasma:** tu mejor bajada de cada prueba corre a tu lado como una silueta de luz azul y te dice en cada puerta cuánto le sacas.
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

En el aire, `A` `D` giran y `W` `S` voltean. Tu deportista solo empieza los giros que caben en el salto y los acaba enteros; si sueltas antes de caer, clavas la recepción.

En el móvil o la tableta aparecen una palanca a la izquierda y los botones de salto e impulso a la derecha; al despegar salen los de agarre. Arrastrando el dedo por la imagen se gira la cámara. Está pensado para jugar en horizontal: si el teléfono está en vertical, la imagen se tumba sola, y al empezar se pone a pantalla completa.

## Cómo está hecho

| Carpeta | Contenido |
| --- | --- |
| `src/motor` | El motor gráfico, sobre WebGL 2 y sin librerías: luz, suelo, bosque, cielo, piezas repetidas, huellas, polvo, letras y sus cuentas |
| `src/world` | Lo que hay en la montaña: casas, remontes, rocas, vallas, señales, animales, máquinas y gente |
| `src/rider` | Personajes, ropa, equipo y animación procedural |
| `src/game` | Físicas a 120 Hz, trucos, eventos, rivales, alud, cámara, calidad y partida guardada |
| `src/audio` | Viento, cantos, golpes y música, sintetizados en directo |
| `src/ui` | Portada, marcador, mapa, menús y controles táctiles |
| `src/core` | Lo común: carga repartida entre varios núcleos (`taller.js`), lectura de los mapas, cuentas, mandos y pantalla |
| `tools` | Generador de la montaña, con erosión del agua (`tools/world.sh` lo rehace todo con Node), del relieve de la nieve y la roca (`tools/texturas.py`), de las pinceladas de la madera (`tools/pincel.py`), simulador de bajadas sin gráficos (`tools/sim.mjs`) y servidor de pruebas |
| `android` | La app de Android: una ventana que saca el juego del propio paquete. Se fabrica con `tools/apk.sh` (Java 17; el kit de Android lo baja solo) |
| `assets` | Lo que sale de esas herramientas: alturas y máscaras de la montaña y las texturas; y la tipografía |
| `dev` | Página de prueba para mirar el paisaje y los personajes por separado |

La partida se guarda en el propio navegador; en la app de Android, en el móvil.

## Ideas de partida

Se inspira en el espíritu de los juegos de deportes extremos en mundo abierto como *Steep* y *Riders Republic*: una montaña sin costuras, cambiar de deporte cuando apetece, carreras multitudinarias y poca seriedad. Los nombres, el mapa, los personajes y el código son originales, y no tiene relación con Ubisoft.
