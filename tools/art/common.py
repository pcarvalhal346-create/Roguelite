"""Utilitários de pixel art para o pipeline de assets (build-time apenas).

Nada aqui roda no jogo: estes scripts transformam pacotes de assets livres em
spritesheets/flipbooks prontos para o Phaser.
"""
from __future__ import annotations

import colorsys
import json
import math
import pathlib
from collections import deque
from typing import Callable, Iterable, Sequence

import numpy as np
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[2]
CACHE = ROOT / "assets" / "vendor" / "_cache"
SOURCE = ROOT / "assets" / "source"
DCSS = CACHE / "dcss" / "Dungeon Crawl Stone Soup Full"
OUT = ROOT / "public" / "assets"

Arr = np.ndarray  # H x W x 4 uint8


# ---------------------------------------------------------------- IO

def load(path: str | pathlib.Path) -> Arr:
    p = pathlib.Path(path)
    if not p.is_absolute():
        # Pacotes do usuário em assets/source/ têm prioridade sobre o DCSS.
        user = SOURCE / "dcss" / p
        p = user if user.exists() else DCSS / p
    if p.suffix == "":
        p = p.with_suffix(".png")
    im = Image.open(p).convert("RGBA")
    return np.array(im, dtype=np.uint8)


def save(arr: Arr, rel: str) -> pathlib.Path:
    out = OUT / rel
    out.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(arr.astype(np.uint8), "RGBA").save(out, optimize=True)
    return out


def blank(w: int, h: int) -> Arr:
    return np.zeros((h, w, 4), dtype=np.uint8)


def hexrgb(h: str) -> tuple[int, int, int]:
    h = h.lstrip("#")
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


# ---------------------------------------------------------------- composição

def paste(dst: Arr, src: Arr, x: int, y: int) -> Arr:
    """Alpha-over de src em dst na posição (x, y), com recorte."""
    h, w = src.shape[:2]
    H, W = dst.shape[:2]
    x0, y0 = max(0, x), max(0, y)
    x1, y1 = min(W, x + w), min(H, y + h)
    if x0 >= x1 or y0 >= y1:
        return dst
    s = src[y0 - y:y1 - y, x0 - x:x1 - x].astype(np.float32)
    d = dst[y0:y1, x0:x1].astype(np.float32)
    sa = s[..., 3:4] / 255.0
    da = d[..., 3:4] / 255.0
    oa = sa + da * (1 - sa)
    rgb = np.where(oa > 0, (s[..., :3] * sa + d[..., :3] * da * (1 - sa)) / np.maximum(oa, 1e-6), 0)
    dst[y0:y1, x0:x1, :3] = np.clip(rgb, 0, 255)
    dst[y0:y1, x0:x1, 3:4] = np.clip(oa * 255, 0, 255)
    return dst


def stack(*layers: Arr) -> Arr:
    out = blank(layers[0].shape[1], layers[0].shape[0])
    for l in layers:
        paste(out, l, 0, 0)
    return out


def crop_alpha(a: Arr) -> Arr:
    ys, xs = np.nonzero(a[..., 3])
    if len(xs) == 0:
        return a
    return a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


def pad_to(a: Arr, w: int, h: int, anchor: str = "bottom") -> Arr:
    out = blank(w, h)
    ah, aw = a.shape[:2]
    x = (w - aw) // 2
    y = h - ah if anchor == "bottom" else (h - ah) // 2
    return paste(out, a, x, y)


def scale(a: Arr, k: int) -> Arr:
    return np.repeat(np.repeat(a, k, axis=0), k, axis=1)


def flip_h(a: Arr) -> Arr:
    return a[:, ::-1].copy()


def shift(a: Arr, dx: int, dy: int) -> Arr:
    out = blank(a.shape[1], a.shape[0])
    return paste(out, a, dx, dy)


def rows_shift(a: Arr, y_from: int, dx: int) -> Arr:
    """Desloca horizontalmente as linhas a partir de y_from (passo de perna)."""
    out = a.copy()
    if dx == 0:
        return out
    part = a[y_from:].copy()
    out[y_from:] = 0
    tmp = blank(a.shape[1], part.shape[0])
    paste(tmp, part, dx, 0)
    out[y_from:] = tmp
    return out


def shear(a: Arr, y_from: int, y_to: int, dx: int) -> Arr:
    """Inclinação em degraus: linhas de y_from a y_to deslocadas progressivamente."""
    out = a.copy()
    n = max(1, y_to - y_from)
    for y in range(y_from, min(y_to, a.shape[0])):
        k = round(dx * (y_to - y) / n)
        row = a[y:y + 1].copy()
        out[y:y + 1] = 0
        tmp = blank(a.shape[1], 1)
        paste(tmp, row, k, 0)
        out[y:y + 1] = tmp
    return out


# ---------------------------------------------------------------- cor

def recolor_hsv(a: Arr, dh: float = 0.0, sm: float = 1.0, vm: float = 1.0,
                mask: Callable[[float, float, float], bool] | None = None) -> Arr:
    """Gira matiz / multiplica saturação e brilho (só pixels opacos, opcionalmente filtrados)."""
    out = a.copy()
    h, w = a.shape[:2]
    for y in range(h):
        for x in range(w):
            r, g, b, al = a[y, x]
            if al == 0:
                continue
            hh, ss, vv = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            if mask and not mask(hh, ss, vv):
                continue
            hh = (hh + dh) % 1.0
            ss = min(1.0, ss * sm)
            vv = min(1.0, vv * vm)
            rr, gg, bb = colorsys.hsv_to_rgb(hh, ss, vv)
            out[y, x, :3] = (int(rr * 255), int(gg * 255), int(bb * 255))
    return out


def tint_map(a: Arr, dark: str, light: str, keep_sat: float = 0.0) -> Arr:
    """Mapeia luminância para um gradiente dark→light (recolor estilo 'palette swap')."""
    out = a.copy()
    d = np.array(hexrgb(dark), dtype=np.float32)
    l = np.array(hexrgb(light), dtype=np.float32)
    rgb = a[..., :3].astype(np.float32)
    lum = (0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]) / 255.0
    lum = np.clip(lum * 1.15, 0, 1)[..., None]
    mapped = d + (l - d) * lum
    out[..., :3] = np.clip(mapped * (1 - keep_sat) + rgb * keep_sat, 0, 255)
    return out


def darken(a: Arr, k: float) -> Arr:
    out = a.copy()
    out[..., :3] = np.clip(a[..., :3].astype(np.float32) * k, 0, 255)
    return out


def tint_add(a: Arr, color: str, k: float) -> Arr:
    out = a.copy()
    c = np.array(hexrgb(color), dtype=np.float32)
    out[..., :3] = np.clip(a[..., :3].astype(np.float32) * (1 - k) + c * k, 0, 255)
    return out


def black_to_alpha(a: Arr) -> Arr:
    out = a.copy()
    lum = a[..., :3].max(axis=2)
    out[..., 3] = np.where(lum < 8, 0, 255)
    return out


# ---------------------------------------------------------------- formas

def silhouette(a: Arr, color: tuple[int, int, int] = (255, 255, 255)) -> Arr:
    out = blank(a.shape[1], a.shape[0])
    m = a[..., 3] > 0
    out[m] = (*color, 255)
    return out


def dilate(mask: np.ndarray, r: int = 1) -> np.ndarray:
    out = mask.copy()
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            if abs(dx) + abs(dy) > r:
                continue
            out |= np.roll(np.roll(mask, dy, axis=0), dx, axis=1)
    return out


def outline(a: Arr, color: str = "#ffffff", r: int = 1) -> Arr:
    """Somente o contorno (para elites)."""
    m = a[..., 3] > 0
    ring = dilate(m, r) & ~m
    out = blank(a.shape[1], a.shape[0])
    out[ring] = (*hexrgb(color), 255)
    return out


def with_outline(a: Arr, color: str = "#0d0b12") -> Arr:
    return stack(outline(a, color), a)


def components(a: Arr, min_px: int = 6) -> list[tuple[int, int, int, int]]:
    """Caixas (x0, y0, x1, y1) dos blocos conectados (8-vizinhança) de pixels opacos."""
    m = a[..., 3] > 0
    h, w = m.shape
    seen = np.zeros_like(m)
    boxes = []
    for y in range(h):
        for x in range(w):
            if m[y, x] and not seen[y, x]:
                q = deque([(y, x)])
                seen[y, x] = True
                x0 = x1 = x
                y0 = y1 = y
                n = 0
                while q:
                    cy, cx = q.popleft()
                    n += 1
                    x0, x1, y0, y1 = min(x0, cx), max(x1, cx), min(y0, cy), max(y1, cy)
                    for dy in (-1, 0, 1):
                        for dx in (-1, 0, 1):
                            ny, nx = cy + dy, cx + dx
                            if 0 <= ny < h and 0 <= nx < w and m[ny, nx] and not seen[ny, nx]:
                                seen[ny, nx] = True
                                q.append((ny, nx))
                if n >= min_px:
                    boxes.append((x0, y0, x1 + 1, y1 + 1))
    return boxes


def grid(rows: Sequence[str], pal: dict[str, str]) -> Arr:
    """Pixel art escrita à mão: cada caractere é um pixel da paleta ('.' = transparente)."""
    h = len(rows)
    w = max(len(r) for r in rows)
    out = blank(w, h)
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch in (".", " "):
                continue
            out[y, x] = (*hexrgb(pal[ch]), 255)
    return out


# ---------------------------------------------------------------- dissolve / efeitos de frames

_rng = np.random.default_rng(1337)
NOISE = _rng.random((256, 256)).astype(np.float32)


def dissolve_frames(a: Arr, n: int = 6, ember: str = "#ffb347", ash: str = "#5a5672") -> list[Arr]:
    """Morte: o sprite se desfaz em cinza com borda incandescente (flipbook)."""
    h, w = a.shape[:2]
    noise = NOISE[:h, :w].copy()
    # dissolve de cima para baixo com ruído
    grad = np.linspace(0, 0.35, h)[:, None]
    field = noise * 0.65 + grad
    frames = []
    for i in range(n):
        t = (i + 1) / (n + 1)
        f = a.copy()
        gone = field < t * 1.05
        edge = (field < t * 1.05 + 0.08) & ~gone
        f[..., :3] = np.where(edge[..., None] & (a[..., 3:4] > 0), np.array(hexrgb(ember)), f[..., :3])
        # escurece em direção à cinza
        k = 1 - 0.55 * t
        f[..., :3] = np.clip(f[..., :3].astype(np.float32) * k + np.array(hexrgb(ash)) * (1 - k) * 0.6, 0, 255)
        f[gone, 3] = 0
        # cai 1px nos frames finais
        if i >= n // 2:
            f = shift(f, 0, 1)
        frames.append(f)
    return frames


def reveal_frames(a: Arr, n: int = 6) -> list[Arr]:
    """Surgir do chão (aliados): revela de baixo para cima."""
    h = a.shape[0]
    frames = []
    for i in range(n):
        t = (i + 1) / n
        f = blank(a.shape[1], h)
        cut = int(h * t)
        part = a[:cut]
        paste(f, part, 0, h - cut)
        frames.append(f)
    return frames


# ---------------------------------------------------------------- spritesheets + manifesto

class Manifest:
    def __init__(self) -> None:
        self.sheets: dict[str, dict] = {}
        self.images: dict[str, str] = {}
        self.audio: dict[str, list[str]] = {}
        self.fonts: dict[str, dict] = {}

    def sheet(self, key: str, frames: list[Arr], anims: dict[str, tuple[int, int, int, int]] | None = None,
              folder: str = "sprites", cols: int | None = None) -> None:
        """frames de mesmo tamanho; anims = nome -> (início, fim, fps, repeat)."""
        fh, fw = frames[0].shape[:2]
        n = len(frames)
        cols = cols or min(n, max(1, 2048 // fw))
        rows = math.ceil(n / cols)
        img = blank(cols * fw, rows * fh)
        for i, fr in enumerate(frames):
            assert fr.shape[:2] == (fh, fw), (key, i, fr.shape, (fh, fw))
            paste(img, fr, (i % cols) * fw, (i // cols) * fh)
        rel = f"{folder}/{key}.png"
        save(img, rel)
        self.sheets[key] = {"file": f"assets/{rel}", "fw": fw, "fh": fh, "frames": n,
                            "anims": {k: [min(v[0], n - 1), min(v[1], n - 1), v[2], v[3]] for k, v in (anims or {}).items()}}

    def image(self, key: str, arr: Arr, folder: str = "ui") -> None:
        rel = f"{folder}/{key}.png"
        save(arr, rel)
        self.images[key] = f"assets/{rel}"

    def write(self) -> None:
        data = {"sheets": self.sheets, "images": self.images, "audio": self.audio, "fonts": self.fonts}
        (OUT / "manifest.json").write_text(json.dumps(data, separators=(",", ":")))


def lerp_color(a: str, b: str, t: float) -> tuple[int, int, int]:
    ca, cb = hexrgb(a), hexrgb(b)
    return tuple(int(ca[i] + (cb[i] - ca[i]) * t) for i in range(3))  # type: ignore


def quantize(v: float, steps: int) -> float:
    return math.floor(v * steps) / steps


def iter_px(w: int, h: int) -> Iterable[tuple[int, int]]:
    for y in range(h):
        for x in range(w):
            yield x, y
