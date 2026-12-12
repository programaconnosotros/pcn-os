# DESIGN.md · Piezas para redes de programaConNosotros

Guía visual para posts y stories de Instagram y posts de LinkedIn. Sirve para personas y para agentes que generen piezas. Todo sale del sitio (repo `pcn-os`): los valores de color vienen de `src/app/globals.css` y los principios de `/desarrollo/diseno`. Si el sitio cambia, gana el sitio y se actualiza esta guía.

## 1. La idea en una línea

Cada pieza es una pantalla de PCN OS: fondo negro verdoso, un solo acento verde fósforo, tipografía Geist Mono, prompts de terminal y llamados a la acción escritos como líneas de terminal. Hecho para nerds, no para todo el mundo.

## 2. Principios

1. **La terminal es la metáfora.** Prompts (`$`, `~/ruta`, `guest@pcn:~$`), comentarios (`//`), labels con `>` y llamados a la acción como líneas de terminal (`> Inscribite en programaconnosotros.com/showcase`).
2. **Un solo acento.** El verde `#04f4be` es lo único que llama la atención. Si todo es verde, nada es verde.
3. **Densidad antes que aire.** Información ordenada en celdas que comparten bordes, no tarjetas flotantes.
4. **Esquinas rectas.** Radio 0 o casi 0. Nunca pills ni tarjetas redondeadas.
5. **Glow verde, nunca sombras grises.**
6. **Alineado al píxel.** Todo cae en una grilla de 8 px.

## 3. Color

| Token                | Uso en piezas                                                   | Valor                                             |
| -------------------- | --------------------------------------------------------------- | ------------------------------------------------- |
| `background`         | Fondo de toda la pieza                                          | `#040807` (hsl 160 30% 2.5%). No usar `#000` puro |
| `card`               | Fondo de la ventana                                             | `#060c0a` (hsl 160 30% 3.5%)                      |
| `foreground`         | Texto principal, títulos en blanco                              | `#d9e8e0` (hsl 150 25% 88%). No usar `#fff` puro  |
| `muted-foreground`   | Texto secundario, labels, hints                                 | `#87a198` (hsl 160 12% 58%)                       |
| `pcnGreen`           | Acento: palabra clave del título, prompt, URL del CTA, esquinas | `#04f4be`                                         |
| `primary-foreground` | Texto sobre fondo verde (no se usa en piezas de redes)          | `#000000`                                         |
| `chart-3` (ámbar)    | Solo strings dentro de un comando (`"18 dic"`)                  | `#f9c31f` (hsl 45 95% 55%)                        |
| `destructive`        | Solo para avisos de error o cancelación                         | `#ee2b2b`                                         |

**Escala pcnGreen.** Es el mismo verde con opacidad, no otros tonos. Para herramientas sin transparencia, el valor ya resuelto sobre el fondo:

| Nivel | Opacidad | Sobre `#040807` | Uso                                      |
| ----- | -------- | --------------- | ---------------------------------------- |
| 50    | 4%       | `#04110e`       | Fondos de hover, casi invisible          |
| 100   | 10%      | `#042019`       | Relleno de badges                        |
| 200   | 20%      | `#04372c`       | Hairlines y bordes de celdas             |
| 300   | 30%      | `#044f3e`       | Borde izquierdo de listas                |
| 400   | 40%      | `#046650`       | Botones de ventana, bordes punteados     |
| 700   | 70%      | `#04ad87`       | Labels de categoría (`// evento online`) |
| —     | 100%     | `#04f4be`       | Acento                                   |

**Prohibido en piezas nuevas:** el violeta `pcnPurple` (`#5038bd`) y el azul `pcnBlue` (`#18293e`). Son herencia de marca y el sitio ya no los usa en UI nueva. Tampoco degradés de colores, arcoíris de sintaxis ni los tres puntitos rojo/amarillo/verde de macOS.

## 4. Tipografía

Familia **Geist** (paquete npm `geist` en la versión 1.3.1, la misma que fija el sitio; licencia OFL). Mono para todo lo que es "chrome" de terminal y títulos; Sans solo para frases de lectura.

| Rol                   | Fuente     | Peso | Tamaño en 1080 px | Detalles                                                  |
| --------------------- | ---------- | ---- | ----------------- | --------------------------------------------------------- |
| Display (título)      | Geist Mono | 600  | 96 a 120          | tracking -0.03em, interlineado 1.1                        |
| Cifra gigante (story) | Geist Mono | 600  | 180 a 220         | una sola cifra por pieza (`18:00`)                        |
| Subtítulo             | Geist Mono | 600  | 64 a 80           | tracking -0.03em                                          |
| Prompt                | Geist Mono | 400  | 26 a 28           | `guest@pcn` en verde, `:~$` en secundario                 |
| Bajada                | Geist Sans | 400  | 32 a 36           | interlineado 1.35, máximo 2 líneas                        |
| Label                 | Geist Mono | 500  | 20 a 24           | MAYÚSCULAS, tracking 0.14em, color secundario o verde 70% |
| Valor de celda        | Geist Mono | 500  | 32 a 36           | color principal                                           |
| CTA                   | Geist Mono | 500  | 28 a 30           | `>` y URL en verde, acción en principal                   |

Reglas: nunca más de 600 de peso (el sitio no usa bold extremo), nunca menos de 20 px, máximo dos familias y tres tamaños distintos por pieza más los labels.

## 5. Grilla y márgenes

Unidad base: 8 px (el sitio usa 4 px; en 1080 se duplica).

### Espaciado vertical

Escala: 8, 16, 24, 32, 48, 64, 80, 96. No se usan valores fuera de la escala. El espacio se mide de borde visible a borde visible: de la parte de abajo de las letras al borde del panel, no desde la caja del texto.

| Entre                                                                      | Mínimo                  |
| -------------------------------------------------------------------------- | ----------------------- |
| Líneas de un bloque (título en dos líneas, bajada)                         | interlineado, sin extra |
| Bloques de texto distintos (prompt y título, título y bajada)              | 64                      |
| Texto y un panel con borde (RuledGrid, lista con borde, hueco del sticker) | 80                      |
| Dos paneles seguidos                                                       | 80                      |
| Último bloque y el borde interno de la ventana                             | 48                      |

Si una pieza no entra con estos espacios, se saca texto o se pasa a otra página del carrusel. Nunca se achica el espacio.

| Formato               | Medida                     | Margen exterior | Zona segura                           | Notas                                                                     |
| --------------------- | -------------------------- | --------------- | ------------------------------------- | ------------------------------------------------------------------------- |
| Post IG (por defecto) | 1080 × 1350 (4:5)          | 72              | todo dentro de 72 a cada lado         | La grilla del perfil recorta a 3:4: 34 px por lado, el margen ya lo cubre |
| Post IG cuadrado      | 1080 × 1080                | 72              | igual                                 | Solo para carruseles mixtos                                               |
| Story IG              | 1080 × 1920                | 72              | 250 arriba, 340 abajo libres de texto | Dejar un hueco punteado para el sticker de link                           |
| Post LinkedIn         | 1080 × 1350                | 72              | igual que IG                          | Se reutiliza la misma pieza que en IG                                     |
| Carrusel LinkedIn     | PDF de páginas 1080 × 1350 | 72              | igual                                 | Siempre PDF, nunca imágenes sueltas. Una idea por página                  |
| Preview de link       | 1200 × 627                 | 64              | centro                                | Solo si se comparte un link sin imagen propia                             |

Estructura de un post:
1. Fila superior (y = 72): solo el label de categoría (`// evento online`). Sin logo: el avatar y el nombre del perfil ya están arriba a la izquierda en el feed, y repetirlos se lee doble.
2. Ventana PCN OS desde y = 128 hasta 120 px antes del borde inferior, con padding interno de 48.
3. Pie (fuera de la ventana): una línea de label con datos chicos (gratis, cupos, cierre) y, si hace falta, la firma.

### Carruseles

- **Un anuncio, un carrusel.** Todo lo de un mismo tema va en una sola publicación: no se parte en un post con el flyer y otro con las preguntas frecuentes. Así los likes, comentarios y guardados quedan juntos y el que llega ve todo en un lugar.
- **Orden de un anuncio de evento:**
  1. Portada: el flyer (plantilla `post-evento`), con fecha, hora, dónde y el CTA con la URL.
  2. Qué es y cómo funciona, en una o dos páginas.
  3. Preguntas frecuentes: tres o cuatro preguntas cortas por página.
  4. Cierre: el CTA otra vez y la firma.
- **Largo:** de 4 a 7 páginas. Todas en 1080 × 1350, con la misma ventana y el mismo fondo, para que se lea como una sola pieza.
- **Instagram:** se sube cada página como imagen, en orden.
- **LinkedIn:** se sube como documento PDF con las mismas páginas, porque LinkedIn solo muestra un carrusel deslizable si es un PDF. El título del documento es el nombre de lo que se anuncia. Para armar el PDF desde las imágenes:

```bash
python3 -c "import sys; from PIL import Image; p=[Image.open(f).convert('RGB') for f in sys.argv[2:]]; p[0].save(sys.argv[1], save_all=True, append_images=p[1:])" carrusel.pdf 01.png 02.png 03.png
```

## 6. Componentes

- **Ventana PCN OS.** Rectángulo `card` con borde de 2 px pcnGreen-200, barra de título de 64 px con tres cuadrados vacíos (cerrar, maximizar, minimizar) a la izquierda y la ruta `~/seccion` centrada en mono 24 secundario.
- **Esquinas iluminadas.** Cuatro ángulos verdes `#04f4be` de 28 × 4 px en las esquinas de la ventana. Es la firma visual de los diálogos del sitio.
- **Prompt.** Primera línea dentro de la ventana: `guest@pcn:~$ comando --flag="valor"` o `$ comando`. Strings en ámbar.
- **Título con caret.** La última palabra en verde o el título en principal, terminado en un cursor de bloque verde (rectángulo sólido, alto de la línea × 0.55 de ancho).
- **RuledGrid.** Datos clave (fecha, hora, dónde) en celdas que comparten bordes de 2 px pcnGreen-200, sin espacio entre celdas. Label arriba, valor abajo.
- **Lista con `+`.** Ítems en mono secundario con `+` verde y un borde izquierdo de 2 px pcnGreen-300.
- **CTA como línea de texto, nunca como botón.** Una imagen de un post no se puede tocar, así que nada con forma de botón (bloque de color, `anotarme();`, flecha `↗`). El CTA es una línea en mono que dice qué hacer y dónde: `> Inscribite en programaconnosotros.com/showcase`. El `>` y la URL van en verde, la acción en color principal. Cómo llega cada red al link:
  - **Post de Instagram:** la URL se lee en la imagen y el caption cierra con "Link en la bio".
  - **Story:** el CTA apunta al sticker de link, que sí se toca: `> Tocá el link de abajo para sumarte`.
  - **LinkedIn:** el link va en el texto del post.
- **Borde punteado.** Significa vacío o "acá va algo": se usa para el hueco del sticker en stories.
- **Fondo.** Grilla fina de 56 px al 6% que se desvanece hacia los bordes, más scanlines horizontales al 2.5% cada 3 px.

## 7. Logo y firma

- **Sin logo arriba.** En el feed, el avatar y el nombre del perfil ya aparecen arriba a la izquierda. La pieza arranca directo con el label de categoría y la ventana.
- **Firma abajo.** La pieza igual tiene que decir de quién es, porque circula fuera del perfil (Explorar, reposts, stories de otros, capturas por WhatsApp). La firma es `programaconnosotros.com` en Geist Mono 400, 22 px, color secundario, abajo a la derecha, alineada al margen.
- **Si el CTA ya muestra la URL completa** (`> Inscribite en programaconnosotros.com/showcase`), esa URL hace de firma y no se repite abajo.
- **Carruseles:** firma solo en la portada y en el cierre, no en cada slide. La portada puede llevar la marca sola (el `<>` de `public/logo.webp`, sin el nombre) a 96 px si el carrusel se va a compartir mucho.
- **Marca:** el `<>` verde de `public/logo.webp` (fondo transparente), siempre sobre fondo oscuro. No recolorear, no poner sobre placa clara, no estirar, no agregar sombras.
- El nombre se escribe siempre `programaConNosotros` (una palabra, p minúscula, C y N mayúsculas). En texto corrido también vale PCN.
- La foto de perfil de las cuentas es la marca sola, centrada sobre `#040807`.

## 8. Iconos y glifos

- Primero glifos de texto: `›` `→` `↗` `~` `/` `//` `$` `>` `+` `@`.
- Si hace falta un ícono: lucide, trazo simple, en el color del texto o en verde si marca algo activo. Nunca multicolor.
- En las piezas no van emojis.

## 9. Fotos

- Solo fotos reales de la comunidad (meetups, charlas, setups). Nada de stock.
- Tratamiento: oscurecidas al 70 a 80% con `#040807` encima, opcionalmente teñidas de verde, como el hero del sitio. El texto va siempre sobre la parte oscura.
- Logos de partners en monocromo blanco, sin placas de fondo, todos al mismo tamaño visual.

## 10. Copy

- **Voseo rioplatense:** "sumate", "anotá", "mirá". Directo y corto.
- **Sin signos de exclamación de más.** Uno como máximo por pieza, idealmente ninguno.
- **Sin ciudad.** PCN nació en Tucumán, pero el copy no la ata a una ciudad. El lugar va solo cuando es el dato del evento.
- **CTA en imperativo con voseo y con el destino:** "Inscribite en…", "Leé la reseña en…", "Tocá el link de abajo…". Nunca en forma de función (`inscribirme();`).
- **MAYÚSCULAS con tracking** en todos los labels: categoría, celdas de la RuledGrid y pies. Todo lo demás dentro de la ventana (prompts, valores, ítems, líneas de tipo como `> libro · arquitectura`) va en minúsculas.
- **En la imagen**, máximo 25 palabras fuera del título. El resto va en el caption.
- **Captions:** primera línea con el dato principal (qué y cuándo). Datos en líneas con glifos (`> viernes 18 de diciembre · 18:00`), no con emojis. Instagram: cierre con "Link en la bio" y 3 a 5 hashtags. LinkedIn: tono más explicativo, sin hashtags o con 2 como máximo.

## 11. Qué evitar

- Violeta, azul, degradés y más de un color de acento.
- Pills, esquinas redondeadas y sombras grises.
- Ventanas estilo macOS con puntitos de colores.
- Bold extremo (700 o más) y tipografías que no sean Geist.
- Fondos `#000` o textos `#fff` puros.
- Emojis dentro de la imagen.
- Logo o nombre de la comunidad arriba a la izquierda (duplica el perfil).
- Partir un mismo anuncio en varios posts (el flyer en uno, las preguntas frecuentes en otro).
- Carruseles de LinkedIn subidos como imágenes sueltas en lugar de PDF.
- CTAs con forma de botón o de función (`anotarme();`, bloques verdes, `↗`): la imagen no se puede tocar.
- Bloques pegados: una bajada o un título a menos de 80 px de un panel con borde, o dos bloques de texto a menos de 64 px.
- Fotos de stock e ilustraciones genéricas de "programador con hoodie".

## 12. Plantillas

En `docs/redes/plantillas/`:

| Archivo                            | Formato            | Uso                                            |
| ---------------------------------- | ------------------ | ---------------------------------------------- |
| `post-evento-1080x1350.png`        | Post IG y LinkedIn | Anuncio de evento                              |
| `post-recomendacion-1080x1350.png` | Post IG y LinkedIn | Recomendación de lectura, herramienta o charla |
| `story-recordatorio-1080x1920.png` | Story IG           | Recordatorio del día del evento                |

Se regeneran con `scripts/redes/render-plantillas.py` (Python + Pillow):

```bash
npm pack geist@1.3.1 && tar xzf geist-1.3.1.tgz
python3 scripts/redes/render-plantillas.py package/dist/fonts public/logo.webp docs/redes/plantillas/
```

## 13. Checklist antes de publicar

- [ ] Fondo `#040807`, un solo acento `#04f4be`.
- [ ] Todo el texto en Geist; títulos en Mono 600.
- [ ] Sin logo arriba; firma `programaconnosotros.com` abajo o URL completa en el CTA.
- [ ] Ventana con ruta `~/seccion` y esquinas iluminadas.
- [ ] Datos clave en una RuledGrid; CTA como línea de texto con la URL, sin forma de botón.
- [ ] Nada importante fuera de la zona segura del formato.
- [ ] Copy con voseo, sin ciudad, sin emojis en la imagen.
- [ ] Se lee a tamaño de celular (texto de 20 px o más).
- [ ] Espacios verticales dentro de la escala: 64 entre bloques de texto y 80 entre texto y panel, medidos de borde visible a borde visible.
- [ ] Si es carrusel: todo el tema en una sola publicación; en LinkedIn, subido como PDF.
