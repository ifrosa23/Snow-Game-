# Alud

Juego 3D de deportes de nieve en mundo abierto, para jugar en el navegador. Una montaña entera de 8 × 8 km, nueve deportes que se cambian al vuelo, carreras masivas, trucos, saltos BASE y un alud detrás de ti.

La montaña, el bosque, las casas, la ropa, el equipo, las nubes, la nieve, los sonidos y la música se generan con código propio. Las cabezas, la piel y el pelo de las personas parten de los moldes de [MakeHuman](http://www.makehumancommunity.org), que son de dominio público (CC0); las diez personas que salen de ahí son inventadas. Incluye además la librería [three.js](https://threejs.org) y la tipografía Barlow, ambas de licencia libre.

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
- **Mundo libre:** 25 sitios por descubrir, 22 cencerros escondidos, remontes en marcha, gente esquiando, chovas en las cumbres, el pueblo de Valdenieve con sus calles y su plaza, un ibón helado, una pasarela de salto colgada sobre 330 metros de pared, ciclo de día y noche (al anochecer se encienden ventanas, farolas y guirnaldas) y cinco tipos de tiempo, de la ventisca que no deja ver al mar de nubes que deja solo las cumbres fuera.
- **Huellas de verdad:** cada canto, rueda, oruga, bota y bastón deja su marca, con su ancho y su hondura en metros, el cordón de nieve a los lados y sombra dentro del surco. Las pistas amanecen con la pana de la máquina, el pueblo está pisoteado y con roderas, y siempre hay eses de quien pasó antes.
- **Nieve viva:** polvo que salta de los cantos, coladas de nieve suelta que echan a correr cuando giras en una pala muy empinada, bolas que se sueltan de las laderas empinadas y ruedan dejando su rastro, penachos en las crestas cuando sopla el viento, pistas pisadas por la máquina y aludes con una nube de polvo con volumen de verdad, que hierve, avanza y te deja a la sombra.
- **Un monte que responde:** el bosque mezcla abetos cargados de nieve con rodales de alerces desnudos; el viento va a rachas que se ven venir por las copas, levantan velos de nieve y se oyen al llegar; los abetos se cimbrean y, si los rozas, sueltan la nieve de las ramas y se quedan verdes un buen rato. En el pueblo, los tejados descargan de vez en cuando por el alero y dejan el montón debajo (y si te estampas contra una pared, te cae encima).
- **Sombras de verdad:** nítidas donde algo toca la nieve y más borrosas cuanto más lejos cae la sombra, con el oscurecido justo debajo de tablas, botas, ruedas y patas. El revelado va por zonas, como en una buena foto: desde la umbría, la ladera de sol conserva todo su relieve, y la vista se acostumbra poco a poco a la sombra, tanto en claridad como en color.
- **Vista de Montaña:** el valle desde el aire, con las pistas pintadas, para saltar a cualquier prueba o sitio.
- **Personas:** ocho para elegir, con mirada, parpadeo, gestos y pelo dibujado mechón a mechón; 16 conjuntos, de la equipación de la escuela al yeti de pelaje largo, que tiembla con la velocidad; tela con pliegues sacados de una simulación de tela que cambian al doblar brazos y piernas; y posturas propias para cada deporte y para cuando se espera de pie.
- **Dentro del juego:** se empieza sentado en la primera silla de la mañana, con las tablas colgando y el valle bajo las nubes; después, una cámara baja y pegada a ti que pesa, se comprime en los valles, vibra en la nieve dura y mira a la salida de la curva; otra lejana, y la de primera persona, con las gafas puestas y las manos en lo suyo: los bastones, el equilibrio de la tabla, el manillar, los frenos del parapente o los brazos abiertos del traje aéreo. El objetivo es natural, sin ojo de pez, y mantiene derechos los árboles y los postes. La nieve que levantas, la ventisca y la que echa quien va delante se pegan al cristal, se derriten y el viento se lleva las gotas; se oye tu respiración, y los árboles, las balizas y los rivales pasan zumbando por su lado. Cuando bajas por libre los rótulos se apartan solos.
- **Subir también es viajar:** en los telesillas vas sentado, con los esquís colgando, las manos en la barra y alguien al lado; en el teleférico, de pie entre la gente, con escarcha en los cristales, los asideros balanceándose y el sol paseándose por el suelo. Mira alrededor, cambia de vista, salta de la silla en marcha o pulsa «Llegar ya».
- **Noche de verdad:** la Vía Láctea y miles de estrellas sobre la sierra, la luna alumbrando la nieve, auroras algunas noches y alguna estrella fugaz. Abajo, focos en las pistas iluminadas y en el parque, farolas en el pueblo y el frontal en la cabeza, cada uno con su charco de luz, su haz en el aire y sombras que giran a tu alrededor al pasar por debajo. En Valdenieve hay escaparates encendidos, braseros, y ventanas que se van apagando según avanza la noche.
- **Físicas con peso:** los cantos muerden en la pana, resbalan en el hielo y flotan en el polvo; en los valles te comprimes y en los cambios de rasante te quedas ligero. La moto levanta el morro al dar gas, la bici y el trineo cabecean, los trajes y las velas entran en pérdida si vas demasiado despacio, y las rachas de viento se notan en el aire. Los choques entre corredores empujan de verdad, y caer en nieve blanda duele menos.
- **Caídas y cosas que ceden:** al caer ruedas y patinas según la pendiente y la nieve, dejas surco, te rebozas, y los esquís y los bastones saltan por su cuenta y vuelven cuando te levantas. Los jalones, las puertas y las banderolas se doblan y vuelven a su sitio, las vallas de red ceden y las de madera no, y los muñecos de nieve se rompen por piezas, con la chistera por los aires.
- **Aire que se ve:** cristales de hielo que brillan al sol o bajo los focos, cintas de nieve a ras de suelo que siguen el viento, la rociada que se enciende a contraluz y rincones oscurecidos bajo aleros, ramas y deportistas.
- **Modo foto:** gira alrededor de tu deportista, cambia la hora y el tiempo y desenfoca el fondo como con una cámara de verdad. En la app de Android, la foto va a la galería.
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

En el aire, `A` `D` giran y `W` `S` voltean. Suelta antes de caer y aterriza con las tablas en el sentido de la marcha.

En el móvil o la tableta aparecen una palanca a la izquierda y los botones de salto e impulso a la derecha; al despegar salen los de agarre. Arrastrando el dedo por la imagen se gira la cámara. Está pensado para jugar en horizontal: si el teléfono está en vertical, la imagen se tumba sola, y al empezar se pone a pantalla completa.

## Cómo está hecho

| Carpeta | Contenido |
| --- | --- |
| `src/world` | Terreno con detalle continuo y paredes de roca con volumen, bosque de más de 300.000 árboles, con rodales, claros y canales de alud, nubes y mar de nubes con volumen, cielo, luz, pueblo, remontes, pasarela, señales y aves |
| `src/rider` | Personajes, ropa, manos, botas, equipo y animación procedural |
| `src/game` | Físicas a 120 Hz, trucos, eventos, rivales, alud, cámara y partida guardada |
| `src/gfx` | Texturas generadas, huellas en la nieve (cuatro mapas, de 20 a 720 metros), partículas, sombras, oclusión de rincones, nieve en el cristal y postproceso |
| `src/audio` | Viento, cantos, golpes y música, sintetizados en directo |
| `src/ui` | Portada, marcador, mapa, menús y controles táctiles |
| `src/core` | Lo común: carga repartida entre varios núcleos (`taller.js`), lectura de los mapas, cuentas, mandos y pantalla |
| `tools` | Generador de la montaña y de la sierra del horizonte, con erosión del agua (`tools/world.sh` lo rehace todo con Node); dibujo de las nubes altas siguiendo el viento (`tools/gen-cirros.py`); horno de la ropa con simulación de tela (`tools/gen-ropa.mjs`) y preparación de cabezas, piel y pelo (`tools/gente`) |
| `android` | La app de Android: una ventana que saca el juego del propio paquete. Se fabrica con `tools/apk.sh` (Java 17; el kit de Android lo baja solo) |
| `assets` | Lo que sale de esas herramientas: alturas y máscaras de la montaña, nubes altas, caras, pelo y ropa |
| `dev` | Páginas de prueba para mirar el paisaje y los personajes por separado |

La partida se guarda en el propio navegador; en la app de Android, en el móvil.

## Ideas de partida

Se inspira en el espíritu de los juegos de deportes extremos en mundo abierto como *Steep* y *Riders Republic*: una montaña sin costuras, cambiar de deporte cuando apetece, carreras multitudinarias y poca seriedad. Los nombres, el mapa, los personajes y el código son originales, y no tiene relación con Ubisoft.
