"""Rasteriza fontes OFL (Google Fonts via @fontsource) em BitmapFonts nítidas (PNG + XML BMFont).

Pixelify Sans (OFL, Stefie Justprince) — textos de interface.
Jacquarda Bastarda 9 (OFL, Christian Thalmann) — títulos góticos e números de dano.
"""
from __future__ import annotations

import pathlib
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "art"))
from common import OUT, Manifest, dilate, hexrgb  # noqa: E402

FS = ROOT / "node_modules" / "@fontsource"
CHARS = "".join(chr(c) for c in range(32, 127)) + "ÁÀÂÃÉÊÍÓÔÕÚÜÇáàâãéêíóôõúüç–—…’“”·×°ºª"


def build(m: Manifest, key: str, files: list[pathlib.Path], size: int, color: str, outline: str | None,
          shadow: bool = True, thresh: int = 110) -> None:
    fonts = [ImageFont.truetype(str(f), size) for f in files]
    asc, desc = fonts[0].getmetrics()
    line_h = asc + desc + 2
    pad = 2 if outline else 1
    glyphs = []
    for ch in CHARS:
        font = fonts[0]
        for f in fonts:
            if f.getmask(ch).getbbox() is not None or ch == " ":
                font = f
                break
        adv = int(round(font.getlength(ch)))
        w = max(1, adv + 4)
        img = Image.new("L", (w + pad * 2, line_h + pad * 2), 0)
        ImageDraw.Draw(img).text((pad, pad), ch, font=font, fill=255)
        a = np.array(img)
        mask = a >= thresh
        rgba = np.zeros((*a.shape, 4), dtype=np.uint8)
        if outline:
            ring = dilate(mask, 1) & ~mask
            if shadow:
                sh = np.roll(np.roll(mask, 1, axis=0), 1, axis=1) | np.roll(ring, 1, axis=0)
                rgba[sh & ~mask] = (*hexrgb(outline), 255)
            rgba[ring] = (*hexrgb(outline), 255)
        # leve degradê vertical no texto (luz de cima)
        rgb = np.array(hexrgb(color), dtype=np.float32)
        for y in range(a.shape[0]):
            k = 1.0 + 0.18 * (1 - y / a.shape[0]) - 0.1
            row = mask[y]
            rgba[y][row] = (*np.clip(rgb * k, 0, 255).astype(np.uint8), 255)
        ys, xs = np.nonzero(rgba[..., 3])
        if len(xs) == 0:
            glyphs.append((ch, None, 0, 0, adv))
            continue
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        glyphs.append((ch, rgba[y0:y1, x0:x1], x0 - pad, y0 - pad, adv))
    # empacota em linhas
    W = 512
    x = y = 0
    row_h = 0
    places = []
    for ch, g, ox, oy, adv in glyphs:
        if g is None:
            places.append((ch, 0, 0, 0, 0, ox, oy, adv))
            continue
        h, w = g.shape[:2]
        if x + w + 1 > W:
            x = 0
            y += row_h + 1
            row_h = 0
        places.append((ch, x, y, w, h, ox, oy, adv))
        x += w + 1
        row_h = max(row_h, h)
    H = 1
    while H < y + row_h + 1:
        H *= 2
    sheet = np.zeros((H, W, 4), dtype=np.uint8)
    for (ch, g, *_), (_, px, py, w, h, *__) in zip(glyphs, places):
        if g is not None:
            sheet[py:py + h, px:px + w] = g
    out = OUT / "fonts"
    out.mkdir(parents=True, exist_ok=True)
    Image.fromarray(sheet, "RGBA").save(out / f"{key}.png", optimize=True)
    lines = [f'<?xml version="1.0"?>\n<font>\n  <info face="{key}" size="{size}" />',
             f'  <common lineHeight="{line_h}" base="{asc}" scaleW="{W}" scaleH="{H}" pages="1" />',
             f'  <pages><page id="0" file="{key}.png" /></pages>', f'  <chars count="{len(places)}">']
    for ch, px, py, w, h, ox, oy, adv in places:
        lines.append(f'    <char id="{ord(ch)}" x="{px}" y="{py}" width="{w}" height="{h}" xoffset="{ox}" '
                     f'yoffset="{oy}" xadvance="{adv + (1 if outline else 0)}" page="0" />')
    lines.append("  </chars>\n</font>\n")
    (out / f"{key}.xml").write_text("\n".join(lines), encoding="utf-8")
    m.fonts[key] = {"png": f"assets/fonts/{key}.png", "xml": f"assets/fonts/{key}.xml"}


def build_fonts(m: Manifest) -> None:
    px = FS / "pixelify-sans" / "files"
    jb = FS / "jacquarda-bastarda-9" / "files"
    ui = [px / "pixelify-sans-latin-400-normal.woff", px / "pixelify-sans-latin-ext-400-normal.woff"]
    uib = [px / "pixelify-sans-latin-700-normal.woff", px / "pixelify-sans-latin-ext-700-normal.woff"]
    gt = [jb / "jacquarda-bastarda-9-latin-400-normal.woff", jb / "jacquarda-bastarda-9-latin-ext-400-normal.woff"]
    ui = [f for f in ui if f.exists()]
    uib = [f for f in uib if f.exists()]
    gt = [f for f in gt if f.exists()]
    build(m, "ui", ui, 16, "#ece6f4", "#0d0b12")
    build(m, "ui_small", ui, 12, "#ece6f4", "#0d0b12")
    build(m, "goth", gt, 20, "#fff1b8", "#1a0f06")
    build(m, "dmg", uib, 16, "#ffffff", "#1a0606")


if __name__ == "__main__":
    mm = Manifest()
    build_fonts(mm)
    print(mm.fonts)
