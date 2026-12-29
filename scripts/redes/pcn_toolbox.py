"""Toolbox creativo de programaConNosotros: componentes para armar flyers y carruseles.

Cada función es una pieza que ya se usó y se aprobó (Projects Showcase, dic 2026). La regla de uso
de cada una está en DESIGN.md, sección "Toolbox creativo". Un flyer nuevo se arma combinando estas
piezas, no rehaciéndolas.

Uso mínimo:

    from pcn_toolbox import Toolbox, Carrusel
    tb = Toolbox('package/dist/fonts', 'public/logo.webp')
    c = Carrusel(tb, 6)

    @c.slide(2)
    def _(s):
        s.fila_superior('preguntas frecuentes')
        y = s.pregunta(y=220, n=1, total=5, texto='¿Tengo que presentar un proyecto?')
        s.respuesta(y + GAP_TITULO_PANEL, 'No.', 'Mostrá tu proyecto solo si querés.')
        s.pie('projects showcase · 18/12 · 18:00')

    c.logo_grande(entre=1, tratamiento='contorno')
    c.render('salida/', 'mi-carrusel')   # PNG por slide + PDF para LinkedIn + vista continua

Requiere Pillow y numpy. Fuentes: paquete npm `geist@1.3.1` (dist/fonts).
"""
import glob
import math
import os
import random

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

# ---------- Tokens (DESIGN.md, sección Color) ----------
BG = (4, 8, 7)
CARD = (6, 12, 10)
FG = (217, 232, 224)
MUTED = (135, 161, 152)
GREEN = (4, 244, 190)
TEAL = (18, 150, 165)        # solo dentro de la banda de luz del fondo y del halo de los logos
HIGHLIGHT = (6, 58, 47)      # #063a2f, fondo de la respuesta corta (texto seleccionado)
W, H, M = 1080, 1350, 72     # post 4:5 y margen exterior

# Espaciados aprobados, medidos sobre la tinta (DESIGN.md, Grilla y márgenes)
GAP_BAJADA_PANEL = 100
GAP_PANEL_CTA = 80
GAP_TITULO_PANEL = 80
GAP_TITULO_LOGO = 80         # aire horizontal mínimo entre el título y el logo de al lado
PAD_PANEL = 60               # padding del panel RESPUESTA.TXT
PIE_ALTO = 130               # la línea del pie va a H - 130
PAD_DATOS = 56               # padding mínimo de un panel (DESIGN.md, espaciado horizontal)
FADE_PIE = (270, 140)        # el arte se apaga entre H-270 y H-140, antes del pie


def g(a):
    """pcnGreen con opacidad, resuelto sobre el fondo."""
    return tuple(round(BG[i] + (GREEN[i] - BG[i]) * a) for i in range(3))


class Toolbox:
    def __init__(self, font_dir, logo_path):
        self.font_dir = font_dir
        self.logo_path = logo_path
        self._fonts = {}
        logo = Image.open(logo_path).convert('RGBA')
        alpha = logo.getchannel('A')
        self.logo_alpha = alpha.crop(alpha.getbbox())

    # ---------- tipografía ----------
    def font(self, fam, size, weight='Regular'):
        key = (fam, size, weight)
        if key not in self._fonts:
            name = f'{"GeistMono" if fam == "mono" else "Geist"}-{weight}.ttf'
            path = glob.glob(os.path.join(self.font_dir, '**', name), recursive=True)[0]
            self._fonts[key] = ImageFont.truetype(path, size)
        return self._fonts[key]

    def mono(self, size, weight='Regular'):
        return self.font('mono', size, weight)

    def sans(self, size, weight='Regular'):
        return self.font('sans', size, weight)

    # ---------- marca ----------
    def logo_mask(self, width):
        """Alfa del `<>` escalado a `width` px de ancho."""
        lw, lh = self.logo_alpha.size
        return self.logo_alpha.resize((width, round(lh * width / lw)), Image.LANCZOS)

    # ---------- fondo ----------
    def fondo_fluido(self, n, w=W, h=H, fase=0.0):
        """Fondo de `n` slides seguidas: banda de luz verde/turquesa en onda que cruza los bordes,
        grilla fina de 56 px y scanlines. Devuelve una sola imagen de n*w de ancho."""
        tot = n * w
        out = np.zeros((h, tot, 3), np.float32)
        ys = np.arange(h, dtype=np.float32)[:, None]
        bg = np.array(BG, np.float32)
        green = np.array(GREEN, np.float32)
        teal = np.array(TEAL, np.float32)
        for x0 in range(0, tot, w):
            x = np.arange(x0, x0 + w, dtype=np.float32)[None, :]
            cy = h * (0.40 + 0.24 * np.sin(2 * np.pi * x / (2.6 * w) + fase)) \
                + 0.07 * h * np.sin(2 * np.pi * x / (0.95 * w) + 1.3 + fase)
            sigma = 170 + 70 * np.sin(2 * np.pi * x / (1.7 * w) + 0.4)
            band = np.exp(-((ys - cy) ** 2) / (2 * sigma ** 2))
            core = np.exp(-((ys - cy) ** 2) / (2 * (sigma * 0.22) ** 2))
            t = (0.5 + 0.5 * np.sin(2 * np.pi * x / (3.1 * w) + fase))[..., None]
            color = green * (1 - t) + teal * t
            k = (0.17 * band + 0.05 * core)[..., None]
            out[:, x0:x0 + w] = bg + (color - bg) * k
        img = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), 'RGB')
        # grilla de 56 px al 6 %, desvanecida hacia los bordes de cada slide
        grid = Image.new('L', (w, h), 0)
        gd = ImageDraw.Draw(grid)
        for gx in range(0, w, 56):
            gd.line([(gx, 0), (gx, h)], fill=255)
        for gy in range(0, h, 56):
            gd.line([(0, gy), (w, gy)], fill=255)
        fade = Image.new('L', (w, h), 0)
        ImageDraw.Draw(fade).ellipse([-w * 0.25, -h * 0.15, w * 1.25, h * 1.05], fill=15)
        fade = fade.filter(ImageFilter.GaussianBlur(w // 6))
        gmask = ImageChops.multiply(grid, fade.point(lambda v: min(255, v * 17)))
        gmask = gmask.point(lambda v: v * 15 // 255)
        full = Image.new('L', (tot, h), 0)
        for i in range(n):
            full.paste(gmask, (i * w, 0))
        img = Image.composite(Image.new('RGB', img.size, GREEN), img, full)
        # scanlines al 2.5 %
        arr = np.asarray(img).astype(np.float32)
        arr[2::3] = arr[2::3] * 0.975 + np.array(GREEN, np.float32) * 0.025 * 0.25
        return Image.fromarray(arr.astype(np.uint8), 'RGB')

    # ---------- logo grande: cuatro tratamientos ----------
    def logo_tratado(self, tratamiento, width, seed=7):
        """Devuelve una capa RGBA del `<>` con uno de los tratamientos aprobados:
        'contorno' (doble línea), 'glitch' (girado y cortado), 'trama' (puntos), 'ascii' (caracteres)."""
        fn = {'contorno': self._contorno, 'glitch': self._glitch,
              'trama': self._trama, 'ascii': self._ascii}[tratamiento]
        return fn(width, seed)

    @staticmethod
    def _dilate(m, r):
        return m.filter(ImageFilter.GaussianBlur(r)).point(lambda v: 255 if v > 18 else 0)

    def _pad(self, width, pad):
        m = self.logo_mask(width).point(lambda v: 255 if v > 128 else 0)
        canvas = Image.new('L', (m.width + 2 * pad, m.height + 2 * pad), 0)
        canvas.paste(m, (pad, pad))
        return canvas

    def _paint(self, mask, color, alpha):
        layer = Image.new('RGBA', mask.size, color + (0,))
        layer.putalpha(mask.point(lambda v: round(v * alpha)))
        return layer

    def _contorno(self, width, seed):
        m = self._pad(width, 60)
        inner = ImageChops.subtract(self._dilate(m, 3), m)
        outer = ImageChops.subtract(self._dilate(m, 16), self._dilate(m, 12))
        out = self._paint(outer, TEAL, 0.55)
        out.alpha_composite(self._paint(inner, GREEN, 0.75))
        return out

    def _glitch(self, width, seed, angle=-18):
        rnd = random.Random(seed)
        m = self._pad(width, 80).rotate(angle, resample=Image.BICUBIC, expand=True)
        a = np.asarray(m).copy()
        y = 0
        while y < a.shape[0]:
            hgt = rnd.randint(8, 34)
            if rnd.random() < 0.35:
                a[y:y + hgt] = np.roll(a[y:y + hgt], rnd.randint(-48, 48), axis=1)
            y += hgt
        for i in range(4, 8):
            a[i::8] = 0                  # scanlines: 4 filas llenas, 4 vacías
        glitched = Image.fromarray(a)
        ghost = ImageChops.offset(glitched, 14, 0)
        out = self._paint(ghost, TEAL, 0.25)
        out.alpha_composite(self._paint(glitched, GREEN, 0.42))
        return out

    def _trama(self, width, seed, paso=18):
        m = self._pad(width, 40).filter(ImageFilter.GaussianBlur(5))
        a = np.asarray(m)
        dots = Image.new('L', m.size, 0)
        d = ImageDraw.Draw(dots)
        for y in range(paso // 2, m.height, paso):
            for x in range(paso // 2, m.width, paso):
                v = a[y, x] / 255
                if v > 0.05:
                    r = v * paso * 0.42
                    d.ellipse([x - r, y - r, x + r, y + r], fill=255)
        return self._paint(dots, GREEN, 0.55)

    def _ascii(self, width, seed, fs=22):
        rnd = random.Random(seed)
        pad = 60
        m = self._pad(width, pad)
        a = np.asarray(m)
        f = self.mono(fs, 'Medium')
        cw = round(f.getlength('M'))
        ch = round(fs * 1.15)
        txt = Image.new('L', m.size, 0)
        d = ImageDraw.Draw(txt)
        cx = m.width / 2
        for y in range(0, m.height - ch, ch):
            for x in range(0, m.width - cw, cw):
                if a[y + ch // 2, x + cw // 2] > 128:
                    r = rnd.random()
                    if r < 0.62:
                        c = '<' if x < cx else '>'
                    elif r < 0.8:
                        c = '+'
                    elif r < 0.9:
                        c = '='
                    else:
                        c = rnd.choice('{}:;')
                    d.text((x, y), c, font=f, fill=255)
        halo = m.filter(ImageFilter.GaussianBlur(40))
        out = self._paint(halo, GREEN, 0.16)
        out.alpha_composite(self._paint(txt, GREEN, 0.85))
        return out

    def logo_artistico(self, width, seed=3):
        """El `<>` al lado del título del flyer: teñido de verde, con scanlines, cortes de glitch
        y halo. No firma la pieza (la firma va abajo): es ilustración."""
        rnd = random.Random(seed)
        pad = 70
        m = self._pad(width, pad)
        a = np.asarray(m).copy()
        for _ in range(4):               # cortes de glitch
            y = rnd.randint(pad, m.height - pad - 20)
            hgt = rnd.randint(6, 18)
            a[y:y + hgt] = np.roll(a[y:y + hgt], rnd.choice([-1, 1]) * rnd.randint(10, 26), axis=1)
        lines = a.copy()
        lines[3::6] = 0
        lines[4::6] = 0
        lines[5::6] = 0                  # scanlines: 3 filas llenas, 3 vacías
        # degradé suave: más claro arriba a la izquierda
        yy, xx = np.mgrid[0:m.height, 0:m.width]
        grad = 0.55 + 0.45 * (1 - (xx / m.width * 0.5 + yy / m.height * 0.5))
        lines = (lines * grad).astype(np.uint8)
        halo = Image.fromarray(a).filter(ImageFilter.GaussianBlur(34))
        out = self._paint(halo, GREEN, 0.35)
        out.alpha_composite(self._paint(Image.fromarray(lines), GREEN, 0.95))
        return out


class Slide:
    """Una slide (o un flyer suelto). Los métodos dibujan componentes y devuelven el borde
    inferior de la tinta para encadenar espaciados."""

    def __init__(self, tb, img, n=None, total=None):
        self.tb = tb
        self.img = img
        self.d = ImageDraw.Draw(img, 'RGBA')
        self.w, self.h = img.size
        self.n, self.total = n, total
        self.rects = []              # zonas con texto: el logo grande baja su opacidad ahí

    # ---------- utilidades ----------
    def mark(self, box):
        self.rects.append(tuple(int(v) for v in box))

    def text(self, xy, s, f, fill, tracking=0.0):
        x, y = xy
        if not tracking:
            self.d.text((x, y), s, font=f, fill=fill)
            return x + self.d.textlength(s, font=f)
        for c in s:
            self.d.text((x, y), c, font=f, fill=fill)
            x += self.d.textlength(c, font=f) + f.size * tracking
        return x

    def width(self, s, f, tracking=0.0):
        return sum(self.d.textlength(c, font=f) + f.size * tracking for c in s) - (f.size * tracking if s else 0)

    def label(self, xy, s, fill=MUTED, size=24):
        f = self.tb.mono(size, 'Medium')
        x = self.text(xy, s.upper(), f, fill, tracking=0.14)
        self.mark((xy[0], xy[1], x, xy[1] + size * 1.2))
        return x

    def label_right(self, x_end, y, s, fill=MUTED, size=24):
        f = self.tb.mono(size, 'Medium')
        return self.label((x_end - self.width(s.upper(), f, 0.14), y), s, fill, size)

    def wrap(self, s, f, maxw):
        lines, cur = [], ''
        for word in s.split():
            t = (cur + ' ' + word).strip()
            if self.d.textlength(t, font=f) <= maxw or not cur:
                cur = t
            else:
                lines.append(cur)
                cur = word
        if cur:
            lines.append(cur)
        return lines

    def caret(self, x, y, hgt):
        self.d.rectangle([x, y, x + hgt * 0.55, y + hgt], fill=GREEN)

    def brackets(self, box, L=36, t=4):
        x0, y0, x1, y1 = box
        for (x, y, sx, sy) in [(x0, y0, 1, 1), (x1, y0, -1, 1), (x0, y1, 1, -1), (x1, y1, -1, -1)]:
            for (ax, ay) in [(x + sx * L, y + sy * t), (x + sx * t, y + sy * L)]:
                self.d.rectangle([min(x, ax), min(y, ay), max(x, ax), max(y, ay)], fill=GREEN)

    def panel(self, box):
        """Panel con borde pcnGreen-200, fondo card y esquinas iluminadas. Tapa al logo grande."""
        self.d.rectangle(box, fill=CARD + (238,), outline=g(0.2), width=2)
        self.brackets(box)
        self.mark(box)

    # ---------- cabecera y pie ----------
    def fila_superior(self, categoria=None, deslizar=False):
        """Arriba: label de categoría a la izquierda, número de página a la derecha.
        En la portada, `deslizar();` va al lado del número. Nunca logo arriba a la izquierda."""
        y = M
        if categoria:
            self.label((M, y), categoria, fill=g(0.85))
        if self.n:
            pag = f'{self.n:02d}/{self.total:02d}'
            x = self.label_right(self.w - M, y, pag)
            if deslizar:
                f = self.tb.mono(24, 'Medium')
                xe = self.w - M - self.width(pag, f, 0.14) - 40
                self.deslizar(xe, y + 1, size=22)

    def deslizar(self, x_end, y, size=24):
        """`deslizar();` como función: deslizar en verde, (); en secundario. No va en la última slide."""
        f = self.tb.mono(size, 'Medium')
        x = x_end - self.d.textlength('deslizar();', font=f)
        x = self.text((x, y), 'deslizar', f, GREEN)
        self.text((x, y), '();', f, MUTED)

    def pie(self, izquierda=None, firma=False, sponsor=None, deslizar=True):
        """Pie limpio: hairline a H-130 y una línea de texto. Sin sombras ni placas detrás:
        el arte de fondo ya se apagó antes (ver Carrusel.render)."""
        yl = self.h - PIE_ALTO
        self.d.line([(M, yl), (self.w - M, yl)], fill=g(0.2), width=2)
        # el borde inferior de la tinta (con descendentes) termina justo en el margen
        y = self.h - M - self.tb.mono(24).getbbox('gjpqy();')[3]
        if firma:
            # firma a la derecha salvo que el sponsor o deslizar(); ocupen ese lado (DESIGN.md, sección 7)
            ff = self.tb.mono(24)
            fx = M if (sponsor or deslizar) else self.w - M - self.d.textlength('programaconnosotros.com', font=ff)
            self.text((fx, y), 'programaconnosotros.com', ff, MUTED)
        elif izquierda:
            self.label((M, y + 1), izquierda, size=22)
        if sponsor:
            self.sponsor(self.w - M, y - 14, *sponsor)
        elif deslizar:
            self.deslizar(self.w - M, y)

    def sponsor(self, x_end, y, nombre, logo_path=None, size=40):
        """Sponsor discreto abajo a la derecha: label SPONSOR, logo chico y nombre."""
        f = self.tb.mono(28, 'SemiBold')
        x = x_end - self.d.textlength(nombre, font=f)
        self.text((x, y + 6), nombre, f, FG)
        if logo_path:
            lg = Image.open(logo_path).convert('RGBA')
            lg = lg.crop(lg.getchannel('A').getbbox())
            lg.thumbnail((size, size), Image.LANCZOS)
            x -= 16 + lg.width
            ly = min(round(y + 20 - lg.height / 2), self.h - M - lg.height)
            self.img.paste(lg, (round(x), ly), lg)
        lf = self.tb.mono(20, 'Medium')
        self.text((x - 18 - self.width('SPONSOR', lf, 0.14), y + 9), 'SPONSOR', lf, MUTED, 0.14)

    # ---------- bloques de texto ----------
    def prompt(self, y, comando, size=40, caret=True):
        """`$ ./comando --flag` en verde con cursor de bloque."""
        f = self.tb.mono(size)
        x = self.text((M, y), '$ ' + comando, f, GREEN)
        bb = self.d.textbbox((M, y), '$ ' + comando, font=f)
        if caret:
            self.caret(x + 12, bb[1] - 4, bb[3] - bb[1] + 8)
        self.mark(bb)
        return bb[3]

    def titulo(self, y, lineas, size=106, caret=False, x=M, acento=None):
        """Título display en Geist Mono 600, tracking -0.03em. Devuelve (bottom, right) de la tinta.
        `acento`: palabra que va en verde."""
        f = self.tb.mono(size, 'SemiBold')
        lh = size * 1.1
        right = bottom = 0
        for i, ln in enumerate(lineas):
            yy = y + i * lh
            xx = x
            for word in ln.split(' '):
                col = GREEN if word == acento else FG
                xx = self.text((xx, yy), word + ' ', f, col, tracking=-0.03)
            bb = self.d.textbbox((x, yy), ln, font=f)
            right = max(right, x + self.width(ln, f, -0.03))
            bottom = bb[3]
        if caret:
            self.caret(right + 16, bottom - size * 0.78, size * 0.78)
        self.mark((x, y, right, bottom))
        return bottom, right

    def bajada(self, y, texto, maxw=None, size=40, fill=MUTED):
        f = self.tb.sans(size)
        lines = self.wrap(texto, f, maxw or self.w - 2 * M)
        bottom = y
        for i, ln in enumerate(lines):
            yy = y + i * size * 1.35
            self.d.text((M, yy), ln, font=f, fill=fill)
            bottom = self.d.textbbox((M, yy), ln, font=f)[3]
        self.mark((M, y, self.w - M, bottom))
        return bottom

    def pregunta(self, y, n, total, texto, size=58):
        """Pregunta frecuente: `// pregunta 01 de 05`, barra verde de 5 px, ¿ y ? en verde, cursor."""
        cf = self.tb.mono(26)
        self.text((M, y), f'// pregunta {n:02d} de {total:02d}', cf, MUTED)
        yq = self.d.textbbox((M, y), '//', font=cf)[3] + 48
        f = self.tb.mono(size, 'SemiBold')
        x0 = M + 36
        lines = self.wrap(texto, f, self.w - M - x0 - size)
        lh = size * 1.22
        top = bottom = None
        xe = x0
        for i, ln in enumerate(lines):
            yy = yq + i * lh
            xx = x0
            for c in ln:
                xx = self.text((xx, yy), c, f, GREEN if c in '¿?' else FG, tracking=-0.02)
            bb = self.d.textbbox((x0, yy), ln, font=f)
            top = bb[1] if top is None else top
            bottom, xe = bb[3], xx
        self.caret(xe + 10, bottom - size * 0.74, size * 0.74)
        self.d.rectangle([M, top - 6, M + 4, bottom + 10], fill=GREEN)
        self.mark((M, y, self.w - M, bottom))
        return bottom

    def respuesta(self, y, corta, detalle='', archivo='RESPUESTA.TXT'):
        """Respuesta como salida de terminal: panel con padding 60, barra RESPUESTA.TXT / exit 0,
        respuesta corta en verde resaltada como texto seleccionado y detalle en Geist Sans."""
        x0, x1 = M, self.w - M
        inner = x1 - x0 - 2 * PAD_PANEL
        hf = self.tb.mono(22, 'Medium')
        cf = self.tb.mono(40, 'SemiBold')
        df = self.tb.sans(38)
        c_lines = self.wrap(corta, cf, inner - 24)
        d_lines = self.wrap(detalle, df, inner) if detalle else []
        clh, dlh = 52, 38 * 1.42
        top, bot = hf.getbbox('RESPUESTA.TXT')[1], hf.getbbox('RESPUESTA.TXT')[3]
        y_head = y + PAD_PANEL - top          # tinta del encabezado a 60 px del borde
        y_div = y_head + bot + 32
        y_c = y_div + 48
        y_d = y_c + len(c_lines) * clh + 28
        # borde inferior real de la última línea (cubre descendentes como ç o j)
        if d_lines:
            ink = y_d + (len(d_lines) - 1) * dlh + max(df.getbbox(d_lines[-1])[3], df.getbbox('gjpqy')[3])
        else:
            ink = y_c + (len(c_lines) - 1) * clh + max(cf.getbbox(c_lines[-1])[3], cf.getbbox('gjpqy')[3]) + 8
        y_end = ink + PAD_PANEL
        self.panel((x0, y, x1, y_end))
        self.text((x0 + PAD_PANEL, y_head), archivo, hf, MUTED, 0.14)
        ex = 'exit 0'
        self.text((x1 - PAD_PANEL - self.d.textlength(ex, font=hf), y_head), ex, hf, GREEN)
        self.d.line([(x0 + PAD_PANEL, y_div), (x1 - PAD_PANEL, y_div)], fill=g(0.2), width=2)
        for i, ln in enumerate(c_lines):
            yy = y_c + i * clh
            bb = self.d.textbbox((x0 + PAD_PANEL, yy), ln, font=cf)
            self.d.rectangle([bb[0] - 8, bb[1] - 8, bb[2] + 8, bb[3] + 8], fill=HIGHLIGHT)
            self.d.text((x0 + PAD_PANEL, yy), ln, font=cf, fill=GREEN)
        for i, ln in enumerate(d_lines):
            self.d.text((x0 + PAD_PANEL, y_d + i * dlh), ln, font=df, fill=FG)
        return y_end

    def datos(self, y, filas, label_w=200):
        """Datos clave (fecha, hora, lugar) en un panel con esquinas iluminadas."""
        lf = self.tb.mono(26, 'Medium')
        vf = self.tb.mono(38, 'Medium')
        rh = 60
        y0 = y + PAD_DATOS - vf.getbbox('Fh')[1]           # tinta de la primera fila a 56 px
        y_end = y0 + (len(filas) - 1) * rh + vf.getbbox('gjpqy()')[3] + PAD_DATOS
        x0 = M + PAD_DATOS
        self.panel((M, y, self.w - M, y_end))
        for i, (lab, val) in enumerate(filas):
            yy = y0 + i * rh
            self.text((x0, yy + 6), lab.upper(), lf, MUTED, 0.14)
            self.text((x0 + label_w, yy), val, vf, FG)
        return y_end

    def cta(self, y, accion, url, size=38):
        """CTA en texto estilo terminal, nunca botón: `> Inscribite en` y la URL en verde abajo."""
        f = self.tb.mono(size, 'SemiBold')
        x = self.text((M, y), '> ', f, GREEN)
        self.text((x, y), accion, f, FG)
        y2 = y + size * 1.42
        self.text((x, y2), url, f, GREEN)
        bottom = self.d.textbbox((x, y2), url, font=f)[3]
        self.mark((M, y, self.w - M, bottom))
        return bottom

    def logo_junto_al_titulo(self, titulo_right, centro_y, ancho=300):
        """Logo artístico a la derecha del título con 80 px de aire mínimo. Si no entra, se achica
        el logo hasta 200 px; si aun así no entra, hay que achicar el título (lo avisa)."""
        x = titulo_right + GAP_TITULO_LOGO
        disponible = self.w - M - x
        ancho = min(ancho, disponible)
        if ancho < 200:
            raise ValueError(f'El título es muy ancho: quedan {disponible} px para el logo. Achicá el título.')
        art = self.tb.logo_artistico(round(ancho))
        pad = 70
        self.img.paste(art, (round(x - pad), round(centro_y - art.height / 2)), art)

    def cierre_whoami(self, bajada='comunidad de apasionados por el software', sponsor=None):
        """Slide final de marca: `<>` en ASCII con halo, `$ whoami`, programaConNosotros con cursor
        y la bajada. Sin paneles. Firma y sponsor en el pie."""
        art = self.tb.logo_tratado('ascii', 820)
        self.img.paste(art, (round((self.w - art.width) / 2), 70), art)
        y = 880
        mf = self.tb.mono(34, 'Medium')
        self.text((M, y), '$ whoami', mf, GREEN)
        nf = self.tb.mono(76, 'SemiBold')
        yn = y + 64
        xe = self.text((M, yn), 'programaConNosotros', nf, FG, tracking=-0.02)
        bb = self.d.textbbox((M, yn), 'programaConNosotros', font=nf)
        self.caret(xe + 14, bb[1] - 2, bb[3] - bb[1] + 4)
        self.d.text((M, bb[3] + 40), bajada, font=self.tb.sans(40), fill=MUTED)
        self.pie(firma=True, sponsor=sponsor, deslizar=False)


class Carrusel:
    """Carrusel de `n` slides con fondo continuo y logos grandes que cruzan de una slide a la otra."""

    def __init__(self, tb, n, size=(W, H), fase=0.0):
        self.tb, self.n = tb, n
        self.w, self.h = size
        self.fase = fase
        self.builders = {}
        self.logos = []              # (centro_x global, centro_y, capa RGBA)

    def slide(self, i):
        def deco(fn):
            self.builders[i] = fn
            return fn
        return deco

    def logo_grande(self, entre, tratamiento, ancho=720, centro_y=None, dx=0, seed=7):
        """Logo grande cruzando el borde entre la slide `entre` y la siguiente.
        Un tratamiento distinto por cruce y nunca dos logos que se pisen."""
        layer = self.tb.logo_tratado(tratamiento, ancho, seed)
        cx = entre * self.w + dx
        cy = centro_y if centro_y is not None else self.h * 0.55
        box = (cx - layer.width / 2, cy - layer.height / 2, cx + layer.width / 2, cy + layer.height / 2)
        for (_, _, other, obox) in self.logos:
            sep = 24
            if not (box[2] + sep < obox[0] or obox[2] + sep < box[0]):
                raise ValueError('Dos logos grandes se pisan: movelos o dejá una slide sin logo.')
        self.logos.append((cx, cy, layer, box))

    def _quiet_mask(self, rects_por_slide):
        """1 donde hay texto (difuso), 0 lejos: el logo baja hasta 45 % cerca del texto."""
        m = Image.new('L', (self.n * self.w, self.h), 0)
        d = ImageDraw.Draw(m)
        for i, rects in enumerate(rects_por_slide):
            for (x0, y0, x1, y1) in rects:
                d.rectangle([i * self.w + x0 - 24, y0 - 24, i * self.w + x1 + 24, y1 + 24], fill=255)
        return m.filter(ImageFilter.GaussianBlur(40))

    def _pie_mask(self):
        a, b = FADE_PIE
        col = np.ones(self.h, np.float32)
        y0, y1 = self.h - a, self.h - b
        col[y0:y1] = np.linspace(1, 0, y1 - y0)
        col[y1:] = 0
        return np.repeat(col[:, None], self.n * self.w, axis=1)

    def render(self, outdir, nombre, pdf=True, vista=True):
        os.makedirs(outdir, exist_ok=True)
        # 1) primera pasada en blanco: dónde hay texto
        rects = []
        for i in range(1, self.n + 1):
            s = Slide(self.tb, Image.new('RGB', (self.w, self.h), BG), i, self.n)
            if i in self.builders:
                self.builders[i](s)
            rects.append(s.rects)
        # 2) fondo continuo + logos grandes atenuados cerca del texto y antes del pie
        strip = self.tb.fondo_fluido(self.n, self.w, self.h, self.fase).convert('RGBA')
        logos = Image.new('RGBA', strip.size, (0, 0, 0, 0))
        for (cx, cy, layer, _) in self.logos:
            logos.alpha_composite(layer, (round(cx - layer.width / 2), round(cy - layer.height / 2)))
        q = np.asarray(self._quiet_mask(rects), np.float32) / 255
        k = (1 - 0.55 * q) * self._pie_mask()
        la = np.asarray(logos.getchannel('A'), np.float32) * k
        logos.putalpha(Image.fromarray(la.astype(np.uint8)))
        strip.alpha_composite(logos)
        strip = strip.convert('RGB')
        # 3) contenido encima
        paths = []
        for i in range(1, self.n + 1):
            img = strip.crop(((i - 1) * self.w, 0, i * self.w, self.h))
            s = Slide(self.tb, img, i, self.n)
            if i in self.builders:
                self.builders[i](s)
            p = os.path.join(outdir, f'{nombre}-{i:02d}.png')
            img.save(p)
            paths.append(p)
        if pdf:
            pages = [Image.open(p).convert('RGB') for p in paths]
            pages[0].save(os.path.join(outdir, f'{nombre}-linkedin.pdf'), save_all=True,
                          append_images=pages[1:], resolution=72)
        if vista:
            sw = 360
            v = Image.new('RGB', (sw * self.n, round(self.h * sw / self.w)), BG)
            for i, p in enumerate(paths):
                v.paste(Image.open(p).resize((sw, v.height), Image.LANCZOS), (i * sw, 0))
            v.save(os.path.join(outdir, f'{nombre}-vista.png'))
        return paths


def flyer(tb, w=W, h=H, fase=0.6):
    """Pieza suelta (flyer o story) con el mismo fondo fluido. Devuelve un Slide para dibujar."""
    return Slide(tb, tb.fondo_fluido(1, w, h, fase))
