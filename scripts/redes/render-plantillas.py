"""Renderiza las plantillas de redes de programaConNosotros siguiendo DESIGN.md.
Uso: python3 scripts/redes/render-plantillas.py <dir_fuentes_geist> <logo.webp> <dir_salida>
dir_fuentes_geist: carpeta con Geist-*.ttf y GeistMono-*.ttf (paquete npm `geist`, dist/fonts/*).
"""
import sys, os, glob
from PIL import Image, ImageDraw, ImageFont, ImageFilter

FONT_DIR, LOGO, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(OUT, exist_ok=True)

# Tokens (DESIGN.md, sección Color)
BG = (4, 8, 7)            # --background 160 30% 2.5%
CARD = (6, 12, 10)        # --card 160 30% 3.5%
FG = (217, 232, 224)      # --foreground 150 25% 88%
MUTED = (135, 161, 152)   # --muted-foreground 160 12% 58%
GREEN = (4, 244, 190)     # pcnGreen #04f4be
AMBER = (249, 195, 31)    # --chart-3 45 95% 55%
BLACK = (0, 0, 0)

def g(a):  # pcnGreen con opacidad, resuelto sobre el fondo
    return tuple(round(BG[i] + (GREEN[i] - BG[i]) * a) for i in range(3))

def font(name, size):
    p = glob.glob(os.path.join(FONT_DIR, '**', name), recursive=True)[0]
    return ImageFont.truetype(p, size)

MONO = lambda s, w='Regular': font(f'GeistMono-{w}.ttf', s)
SANS = lambda s, w='Regular': font(f'Geist-{w}.ttf', s)

def text(d, xy, s, f, fill, tracking=0.0):
    """Dibuja texto con tracking en em (0.14 = labels en mayúscula). Devuelve x final."""
    x, y = xy
    if not tracking:
        d.text((x, y), s, font=f, fill=fill)
        return x + d.textlength(s, font=f)
    for ch in s:
        d.text((x, y), ch, font=f, fill=fill)
        x += d.textlength(ch, font=f) + f.size * tracking
    return x

def runs(d, xy, parts, f):
    x, y = xy
    for s, c in parts:
        x = text(d, (x, y), s, f, c)
    return x

def base(w, h):
    im = Image.new('RGB', (w, h), BG)
    d = ImageDraw.Draw(im, 'RGBA')
    # grilla fina (bg-grid-fade): líneas cada 56 px al 6 %
    for x in range(0, w, 56):
        d.line([(x, 0), (x, h)], fill=GREEN + (14,), width=1)
    for y in range(0, h, 56):
        d.line([(0, y), (w, y)], fill=GREEN + (14,), width=1)
    # desvanecer la grilla hacia los bordes
    mask = Image.new('L', (w, h), 0)
    md = ImageDraw.Draw(mask)
    md.ellipse([-w * 0.2, -h * 0.1, w * 1.2, h * 0.9], fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(w // 6))
    clean = Image.new('RGB', (w, h), BG)
    im = Image.composite(im, clean, mask)
    return im

def scanlines(im):
    ov = Image.new('RGBA', im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    for y in range(0, im.size[1], 3):
        d.line([(0, y + 2), (im.size[0], y + 2)], fill=GREEN + (7,))  # 2.5 %
    return Image.alpha_composite(im.convert('RGBA'), ov).convert('RGB')

def brackets(d, box, L=28, t=4, c=GREEN):
    x0, y0, x1, y1 = box
    for (x, y, sx, sy) in [(x0, y0, 1, 1), (x1, y0, -1, 1), (x0, y1, 1, -1), (x1, y1, -1, -1)]:
        for (ax, ay) in [(x + sx * L, y + sy * t), (x + sx * t, y + sy * L)]:
            d.rectangle([min(x, ax), min(y, ay), max(x, ax), max(y, ay)], fill=c)

def window(d, box, path):
    """Ventana PCN OS: hairline 2 px pcnGreen-200, barra de título con [x][□][-] y ~/ruta."""
    x0, y0, x1, y1 = box
    d.rectangle(box, fill=CARD, outline=g(0.2), width=2)
    d.line([(x0, y0 + 64), (x1, y0 + 64)], fill=g(0.2), width=2)
    for i in range(3):
        bx = x0 + 24 + i * 40
        d.rectangle([bx, y0 + 18, bx + 28, y0 + 46], outline=g(0.4), width=2)
    f = MONO(24)
    tw = d.textlength(path, font=f)
    d.text(((x0 + x1 - tw) / 2, y0 + 18), path, font=f, fill=MUTED)
    brackets(d, box)

def firma(d, x_end, y, size=22):
    """Firma discreta abajo a la derecha. Arriba no va logo: el avatar y el nombre del perfil ya lo dicen."""
    f = MONO(size)
    s = 'programaconnosotros.com'
    d.text((x_end - d.textlength(s, font=f), y), s, font=f, fill=MUTED)

def logo_mark(im, xy, size):
    """Marca sola, para la portada de un carrusel o la foto de perfil."""
    logo = Image.open(LOGO).convert('RGBA').resize((size, size), Image.LANCZOS)
    im.paste(logo, xy, logo)

def label(d, xy, s, c=MUTED, size=22):
    return text(d, xy, s.upper(), MONO(size, 'Medium'), c, tracking=0.14)

def label_right(d, x_end, y, s, c=MUTED, size=22):
    f = MONO(size, 'Medium'); s = s.upper()
    w = sum(d.textlength(ch, font=f) + size * 0.14 for ch in s) - size * 0.14
    return label(d, (x_end - w, y), s, c, size)

def pie(d, W, H, M, s, c=MUTED, size=20):
    """Label de pie: su borde inferior real termina justo en el margen."""
    bottom = MONO(size, 'Medium').getbbox(s.upper())[3]
    return label(d, (M, H - M - bottom), s, c, size)

def cta(d, xy, accion, destino='', size=28):
    """CTA como línea de texto, no como botón: la imagen no se puede tocar.
    Dice qué hacer y dónde: `> Inscribite en programaconnosotros.com/showcase`."""
    return runs(d, xy, [('> ', GREEN), (accion, FG), (destino, GREEN)], MONO(size, 'Medium'))

def ruled(d, x0, y0, w, cells, h=128):
    """RuledGrid: celdas que comparten hairlines, sin gap."""
    cw = w / len(cells)
    d.rectangle([x0, y0, x0 + w, y0 + h], outline=g(0.2), width=2)
    for i, (lab, val) in enumerate(cells):
        cx = x0 + i * cw
        if i:
            d.line([(cx, y0), (cx, y0 + h)], fill=g(0.2), width=2)
        label(d, (cx + 24, y0 + 22), lab, size=20)
        text(d, (cx + 24, y0 + 62), val, MONO(34, 'Medium'), FG)

def caret(d, x, y, h, w=None):
    d.rectangle([x, y, x + (w or h * 0.55), y + h], fill=GREEN)

# ---------- 1. Anuncio de evento · post 1080x1350 ----------
def evento():
    W, H, M = 1080, 1350, 72
    im = base(W, H); d = ImageDraw.Draw(im, 'RGBA')
    label(d, (M, M), '// evento online', g(0.7))
    window(d, (M, 128, W - M, H - 120), '~/eventos/showcase')
    x = M + 48; y = 128 + 64 + 64
    runs(d, (x, y), [('guest@pcn', GREEN), (':~$ ', MUTED), ('./showcase --fecha=', FG), ('"18 dic"', AMBER)], MONO(26))
    y += 80
    hf = MONO(108, 'SemiBold')
    text(d, (x, y), 'Showcase', hf, FG, tracking=-0.03)
    y += 120
    ex = text(d, (x, y), 'de proyectos.', hf, GREEN, tracking=-0.03)
    caret(d, ex + 8, y + 22, 92, 50)
    y += 173  # título → bajada: 64 px
    sf = SANS(36)
    d.text((x, y), 'Mostrá lo que estás construyendo.', font=sf, fill=FG)
    d.text((x, y + 48), 'Demos de 7 minutos.', font=sf, fill=MUTED)
    y += 162  # bajada → panel de datos: 80 px
    ruled(d, x, y, W - 2 * x, [('fecha', 'vie 18 dic'), ('hora', '18:00'), ('dónde', 'Meet')])
    y += 128 + 76  # panel → CTA: 80 px
    cta(d, (x, y), 'Inscribite en ', 'programaconnosotros.com/showcase')
    # La URL completa del CTA ya firma la pieza: no se repite abajo.
    # El resto (quién puede sumarse, cómo funciona) va en el caption.
    pie(d, W, H, M, 'gratis · anotate hasta el mié 16')
    scanlines(im).save(os.path.join(OUT, 'post-evento-1080x1350.png'))

# ---------- 2. Recomendación · post 1080x1350 ----------
def recomendacion():
    W, H, M = 1080, 1350, 72
    im = base(W, H); d = ImageDraw.Draw(im, 'RGBA')
    label(d, (M, M), '// recomendación', g(0.7))
    window(d, (M, 128, W - M, H - 120), '~/lectura')
    x = M + 48; y = 128 + 64 + 64
    runs(d, (x, y), [('$ ', GREEN), ('cat recomendacion.md', FG)], MONO(26))
    y += 84  # prompt → línea de tipo: 64 px
    text(d, (x, y), '> libro · arquitectura · nivel intermedio', MONO(24), GREEN)
    y += 75  # línea de tipo → título: 64 px
    hf = MONO(80, 'SemiBold')
    for line in ['Designing', 'Data-Intensive', 'Applications']:
        text(d, (x, y), line, hf, FG, tracking=-0.03); y += 92
    y += 8
    runs(d, (x, y), [('@ ', GREEN), ('Martin Kleppmann', MUTED)], MONO(28))
    y += 110  # autor → lista con borde: 80 px
    # lista con borde izquierdo (como la del hero): border-l pcnGreen/30
    d.line([(x, y), (x, y + 190)], fill=g(0.3), width=2)
    bf = MONO(28)
    for item in ['qué pasa de verdad adentro de una base', 'replicación, particiones y consistencia', 'para decidir arquitectura con criterio']:
        runs(d, (x + 28, y + 10), [('+ ', GREEN), (item, MUTED)], bf); y += 62
    y += 80  # lista → CTA: 80 px
    cta(d, (x, y), 'Leé la reseña en ', 'programaconnosotros.com/lectura')
    pie(d, W, H, M, 'recomendado por la comunidad')
    scanlines(im).save(os.path.join(OUT, 'post-recomendacion-1080x1350.png'))

# ---------- 3. Recordatorio · story 1080x1920 ----------
def story():
    W, H, M = 1080, 1920, 72
    TOP, BOT = 250, 340  # zonas seguras de la UI de Instagram
    im = base(W, H); d = ImageDraw.Draw(im, 'RGBA')
    label(d, (M, TOP), '// recordatorio', g(0.7))
    window(d, (M, TOP + 56, W - M, H - BOT - 64), '~/eventos/hoy')
    x = M + 48; y = TOP + 56 + 64 + 64
    runs(d, (x, y), [('$ ', GREEN), ('date --hoy', FG)], MONO(28))
    y += 88
    text(d, (x, y), 'hoy · viernes 18 de diciembre', MONO(26), MUTED)
    y += 49
    big = MONO(220, 'SemiBold')
    ex = text(d, (x - 8, y), '18:00', big, GREEN, tracking=-0.03)
    y += 259
    hf = MONO(64, 'SemiBold')
    text(d, (x, y), 'Showcase', hf, FG, tracking=-0.03); y += 76
    ex = text(d, (x, y), 'de proyectos', hf, FG, tracking=-0.03)
    caret(d, ex + 10, y + 12, 58, 32)
    y += 128  # título → bajada: 64 px
    d.text((x, y), 'Demos de la comunidad por Google Meet.', font=SANS(36), fill=MUTED)
    y += 98  # bajada → CTA: 64 px
    cta(d, (x, y), 'Tocá el link de abajo para sumarte', size=30)
    y += 112  # CTA → hueco del sticker: 80 px
    # lugar para el sticker de link: borde punteado = vacío
    bx0, by0, bx1, by1 = x, y, W - x, y + 150
    for xx in range(int(bx0), int(bx1), 22):
        d.line([(xx, by0), (min(xx + 11, bx1), by0)], fill=g(0.4), width=2)
        d.line([(xx, by1), (min(xx + 11, bx1), by1)], fill=g(0.4), width=2)
    for yy in range(int(by0), int(by1), 22):
        d.line([(bx0, yy), (bx0, min(yy + 11, by1))], fill=g(0.4), width=2)
        d.line([(bx1, yy), (bx1, min(yy + 11, by1))], fill=g(0.4), width=2)
    f = MONO(24); s = '// acá va el sticker de link'
    d.text(((bx0 + bx1 - d.textlength(s, font=f)) / 2, by0 + 60), s, font=f, fill=MUTED)
    firma(d, W - M, H - BOT - 30)
    scanlines(im).save(os.path.join(OUT, 'story-recordatorio-1080x1920.png'))

evento(); recomendacion(); story()
print('ok')
