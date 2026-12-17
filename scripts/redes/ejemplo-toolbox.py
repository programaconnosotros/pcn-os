"""Carrusel y flyer de prueba armados solo con el toolbox (pcn_toolbox.py).

Sirve de ejemplo para piezas nuevas y para chequear que los componentes siguen andando.

    npm pack geist@1.3.1 && tar xzf geist-1.3.1.tgz
    python3 scripts/redes/ejemplo-toolbox.py package/dist/fonts public/logo.webp salida/

Con sponsor (opcional), sumá al final: --sponsor NOMBRE logo.png
Requiere Python 3 con Pillow y numpy.

Genera: ejemplo-01..06.png, ejemplo-linkedin.pdf, ejemplo-vista.png, flyer-ejemplo.png y
tratamientos.png (los cuatro tratamientos del logo grande, uno al lado del otro).
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image  # noqa: E402

from pcn_toolbox import (BG, GAP_BAJADA_PANEL, GAP_PANEL_CTA, GAP_TITULO_PANEL, M,  # noqa: E402
                         Carrusel, Toolbox, flyer)

args = sys.argv[1:]
sponsor = None
if '--sponsor' in args:
    i = args.index('--sponsor')
    sponsor = (args[i + 1], args[i + 2])
    del args[i:i + 3]
FONTS, LOGO, OUT = args
os.makedirs(OUT, exist_ok=True)
tb = Toolbox(FONTS, LOGO)

PIE = 'meetup de prueba · 20/01 · 19:00'
DATOS = [('fecha', 'miércoles 20 de enero'), ('hora', '19:00 (hora de Argentina)'), ('lugar', 'Google Meet')]
PREGUNTAS = [
    ('¿Hace falta experiencia?', 'No.', 'Es para cualquier nivel, desde quien recién empieza.'),
    ('¿Cuánto cuesta?', 'Nada, es gratis.', 'Solo tenés que inscribirte en el sitio para recibir el link.'),
    ('¿Queda grabado?', 'Sí.', 'La grabación queda en el canal de YouTube de la comunidad.'),
]

c = Carrusel(tb, 6)


@c.slide(1)
def portada(s):
    s.fila_superior(deslizar=True)
    y = s.prompt(150, './meetup --online', size=34)
    bottom, right = s.titulo(y + 64, ['Meetup', 'de prueba'], size=96)
    s.logo_junto_al_titulo(right, (y + 64 + bottom) / 2, ancho=260)
    y = s.bajada(bottom + 48, 'Un ejemplo armado solo con el toolbox.', size=36)
    y = s.datos(y + GAP_BAJADA_PANEL, DATOS)
    s.cta(y + GAP_PANEL_CTA, 'Inscribite en', 'programaconnosotros.com/eventos', size=34)
    s.pie(firma=True, sponsor=sponsor, deslizar=False)


for n, (q, corta, detalle) in enumerate(PREGUNTAS, start=1):
    def faq(s, q=q, corta=corta, detalle=detalle, n=n):
        s.fila_superior('preguntas frecuentes')
        y = s.pregunta(260, n, len(PREGUNTAS), q)
        s.respuesta(y + GAP_TITULO_PANEL, corta, detalle)
        s.pie(PIE)
    c.slide(n + 1)(faq)


@c.slide(5)
def datos(s):
    s.fila_superior()
    y = s.prompt(300, './meetup --online', size=34)
    bottom, _ = s.titulo(y + 64, ['Te esperamos'], size=80)
    y = s.datos(bottom + GAP_TITULO_PANEL, DATOS)
    s.cta(y + GAP_PANEL_CTA, 'Inscribite en', 'programaconnosotros.com/eventos', size=34)
    s.pie(PIE)


@c.slide(6)
def cierre(s):
    s.fila_superior()
    s.cierre_whoami(sponsor=sponsor)


# Logos grandes: uno por cruce, un tratamiento distinto cada vez, la slide de datos sin logo.
c.logo_grande(entre=1, tratamiento='contorno', centro_y=1000)
c.logo_grande(entre=3, tratamiento='glitch', centro_y=900)
paths = c.render(OUT, 'ejemplo')

# Flyer suelto: logo artístico al lado del título y sponsor abajo a la derecha.
f = flyer(tb)
y = f.prompt(90, './meetup --online')
bottom, right = f.titulo(y + 64, ['Meetup', 'de prueba'])
f.logo_junto_al_titulo(right, (y + 64 + bottom) / 2, ancho=300)
y = f.bajada(bottom + 48, 'Un ejemplo armado solo con el toolbox.')
y = f.datos(y + GAP_BAJADA_PANEL, DATOS)
f.cta(y + GAP_PANEL_CTA, 'Inscribite en', 'programaconnosotros.com/eventos')
f.pie(firma=True, sponsor=sponsor, deslizar=False)
f.img.save(os.path.join(OUT, 'flyer-ejemplo.png'))

# Muestra de los cuatro tratamientos del logo grande.
tiles = []
for t in ['contorno', 'glitch', 'trama', 'ascii']:
    layer = tb.logo_tratado(t, 420)
    tile = Image.new('RGBA', (600, 600), BG + (255,))
    tile.alpha_composite(layer, ((600 - layer.width) // 2, (600 - layer.height) // 2))
    tiles.append(tile.convert('RGB'))
sheet = Image.new('RGB', (600 * 4, 600), BG)
for i, t in enumerate(tiles):
    sheet.paste(t, (i * 600, 0))
sheet.save(os.path.join(OUT, 'tratamientos.png'))
print('\n'.join(paths))
