"""Flipbooks de efeitos visuais, projéteis e texturas de luz.

Fontes: DCSS effects (CC0), M484 Explosion Set 1 (CC0). Anéis, telégrafos, colunas de luz e
gradientes de luz são flipbooks gerados aqui (texturas prontas; o jogo só as reproduz).
"""
from __future__ import annotations

from common import *


def m484() -> Arr:
    return black_to_alpha(np.array(Image.open(CACHE / "m484_explosions" / "M484ExplosionSet1.png").convert("RGBA")))


def strip(img: Arr, x0: int, y0: int, x1: int, y1: int, size: int) -> list[Arr]:
    region = img[y0:y1, x0:x1]
    boxes = sorted(components(region, 4), key=lambda b: b[0])
    # junta caixas sobrepostas em x (anéis quebrados)
    merged: list[list[int]] = []
    for b in boxes:
        if merged and b[0] < merged[-1][2] - 2:
            mb = merged[-1]
            merged[-1] = [min(mb[0], b[0]), min(mb[1], b[1]), max(mb[2], b[2]), max(mb[3], b[3])]
        else:
            merged.append(list(b))
    frames = []
    for (bx0, by0, bx1, by1) in merged:
        f = region[by0:by1, bx0:bx1]
        frames.append(pad_to(f, size, size, "center"))
    return frames


def ring_frames(size: int, n: int, inner: str, outer: str, thick: float = 3.0, dither: bool = True) -> list[Arr]:
    frames = []
    c = (size - 1) / 2
    for i in range(n):
        t = (i + 1) / n
        r = 3 + (size / 2 - 4) * (1 - (1 - t) ** 2)
        th = thick * (1.2 - 0.7 * t) + 1
        f = blank(size, size)
        for y in range(size):
            for x in range(size):
                d = math.hypot(x - c, y - c)
                if abs(d - r) <= th:
                    k = 1 - abs(d - r) / th
                    if dither and t > 0.55 and ((x + y + i) % 2 == 0) and k < 0.6:
                        continue
                    col = lerp_color(outer, inner, quantize(k, 3))
                    f[y, x] = (*col, 255)
        frames.append(f)
    return frames


def disc_fill_frames(size: int, n: int, color: str = "#d9302a", rim: str = "#ff8a6a") -> list[Arr]:
    """Telégrafo: círculo translúcido que se preenche do centro até a borda."""
    frames = []
    c = (size - 1) / 2
    R = size / 2 - 1
    for i in range(n):
        t = (i + 1) / n
        f = blank(size, size)
        for y in range(size):
            for x in range(size):
                d = math.hypot(x - c, y - c)
                if d > R:
                    continue
                if d >= R - 1.5:
                    f[y, x] = (*hexrgb(rim), 230)
                elif d <= R * t:
                    f[y, x] = (*hexrgb(color), 120 if d < R * t - 2 else 200)
                elif (x + y) % 4 == 0:
                    f[y, x] = (*hexrgb(color), 70)
        frames.append(f)
    return frames


def light_texture(size: int, falloff: float = 2.0) -> Arr:
    f = blank(size, size)
    c = (size - 1) / 2
    for y in range(size):
        for x in range(size):
            d = math.hypot(x - c, y - c) / (size / 2)
            if d >= 1:
                continue
            v = (1 - d) ** falloff
            v = quantize(v, 12)  # degraus suaves = luz com cara de pixel art
            f[y, x] = (255, 255, 255, int(255 * v))
    return f


def column_frames(w: int, h: int, n: int, core: str, edge: str) -> list[Arr]:
    frames = []
    for i in range(n):
        t = (i + 1) / n
        f = blank(w, h)
        width = (w / 2) * (1 - abs(2 * t - 1)) + 2
        for y in range(h):
            for x in range(w):
                d = abs(x - (w - 1) / 2)
                if d <= width:
                    k = 1 - d / max(width, 1)
                    if (y + i * 3) % 7 == 0 and k < 0.5:
                        continue
                    a = int(255 * min(1.0, k * 1.5) * (1 - 0.6 * (y / h) ** 2))
                    f[y, x] = (*lerp_color(edge, core, quantize(k, 3)), a)
        frames.append(f)
    return frames


def particles_frames(size: int, n: int, color: str, count: int = 9, rise: bool = True, seed: int = 3) -> list[Arr]:
    rng = np.random.default_rng(seed)
    pts = rng.random((count, 3))
    frames = []
    for i in range(n):
        t = i / (n - 1)
        f = blank(size, size)
        for px, py, sp in pts:
            x = int(2 + px * (size - 5))
            y = int((size - 3) - (py * 0.4 + t * (0.5 + sp * 0.5)) * (size - 4)) if rise else int(py * (size - 3))
            if 0 <= y < size - 1 and t < 0.95:
                col = hexrgb(color)
                f[y, x] = (*col, 255)
                f[y + 1, x] = (*lerp_color(color, "#000000", 0.4), 200)
                if sp > 0.6:
                    f[y, min(size - 1, x + 1)] = (*col, 180)
        frames.append(f)
    return frames


def fade_frames(a: Arr, n: int) -> list[Arr]:
    frames = []
    for i in range(n):
        t = i / n
        f = a.copy()
        f[..., 3] = (f[..., 3].astype(np.float32) * (1 - t)).astype(np.uint8)
        # dissolve por padrão ordenado (estilo pixel)
        if t > 0.3:
            mask = (NOISE[:a.shape[0], :a.shape[1]] < (t - 0.3) * 1.4)
            f[mask, 3] = 0
        frames.append(f)
    return frames


def spikes() -> list[Arr]:
    pal = {"K": "#14100c", "w": "#e8e4d8", "h": "#b8b0a0", "g": "#7a7266"}
    one = grid([
        "..K..",
        "..wK.",
        ".Kwh.",
        ".Kwh.",
        ".whhK",
        "Kwhh.",
        "Kwhg.",
        "Kwhg.",
        "whhgK",
        "whggK",
        "KKKKK",
    ], pal)
    big = blank(32, 32)
    paste(big, one, 13, 18)
    paste(big, one, 6, 21)
    paste(big, one, 20, 20)
    paste(big, scale(one, 1), 10, 14)
    frames = reveal_frames(big, 4) + [big, big] + fade_frames(big, 4)[1:]
    return frames


def chain_link() -> Arr:
    pal = {"K": "#0d0b12", "h": "#8a8698", "H": "#d8d4e8", "g": "#4a4658"}
    return grid([
        ".KKKKK..",
        "KhHHHhK.",
        "KH...gK.",
        "KhHHHgK.",
        ".KKKKK..",
    ], pal)


def wax_drop() -> Arr:
    pal = {"K": "#2a1a08", "y": "#fff1b8", "a": "#e8c15a", "U": "#b07f2a"}
    return grid([
        "...K...",
        "..KyK..",
        "..Kya..",
        ".KyyaK.",
        ".KyaaK.",
        "KyaaaUK",
        "KaaaUUK",
        ".KUUUK.",
        "..KKK..",
    ], pal)


def ember() -> list[Arr]:
    pal = {"y": "#ffe9a8", "O": "#ffb347", "o": "#d9480f", "r": "#8c1c13"}
    return [grid(["..o..", ".oOo.", "oOyOo", ".oOo.", "..r.."], pal),
            grid([".....", ".oOo.", ".Oyo.", ".oOr.", "....."], pal)]


def skull_proj() -> list[Arr]:
    pal = {"K": "#06161a", "w": "#e6fffb", "e": "#6ef3e6", "C": "#1fa5a5", "k": "#020808"}
    a = grid([
        "...KKKKK...",
        "..KwwwwwK..",
        ".KwwwwwwwK.",
        ".KwkkwkkwK.",
        ".KwkewkewK.",
        ".KwwwkwwwK.",
        "..KwwwwwK..",
        "..KwkwkwK..",
        "...KKKKK...",
    ], pal)
    b = tint_add(a, "#6ef3e6", 0.3)
    return [pad_to(stack(outline(a, "#1fa5a5"), a), 14, 14, "center"), pad_to(stack(outline(b, "#6ef3e6"), b), 14, 14, "center")]


def slash_frames(size: int, n: int, core: str, edge: str) -> list[Arr]:
    """Arco de golpe (pá): crescente que varre ~150° e some; aponta para +x."""
    frames = []
    c = (size - 1) / 2
    R = size / 2 - 2
    for i in range(n):
        t = (i + 1) / n
        f = blank(size, size)
        a1 = -1.3 + 2.6 * min(1.0, t * 1.6)
        a0 = max(-1.3, a1 - 1.6)
        fade = 1.0 if t < 0.6 else 1 - (t - 0.6) / 0.4
        for y in range(size):
            for x in range(size):
                d = math.hypot(x - c, y - c)
                ang = math.atan2(y - c, x - c)
                if not (a0 <= ang <= a1) or d > R or d < R * 0.55:
                    continue
                k = (d - R * 0.55) / (R * 0.45)
                tail = (ang - a0) / max(1e-3, a1 - a0)
                if tail < 0.35 and (x + y + i) % 2 == 0:
                    continue
                alpha = int(255 * fade * (0.45 + 0.55 * tail))
                f[y, x] = (*lerp_color(edge, core, quantize(k, 3)), alpha)
        frames.append(f)
    return frames


def beam_frames(w: int, h: int, n: int, core: str, edge: str, thin: bool = False) -> list[Arr]:
    """Segmento horizontal de feixe (esticado em x pelo jogo)."""
    frames = []
    cy = (h - 1) / 2
    for i in range(n):
        f = blank(w, h)
        pulse = 0.75 + 0.25 * math.sin(i / n * math.tau)
        half = (1.5 if thin else h / 2 - 1) * pulse
        for y in range(h):
            for x in range(w):
                d = abs(y - cy)
                if d > half + 0.5:
                    continue
                k = max(0.0, 1 - d / max(half, 0.5))
                if thin and (x // 3 + i) % 2 == 0:
                    continue
                if not thin and (x * 3 + y + i * 5) % 11 == 0 and k < 0.4:
                    continue
                f[y, x] = (*lerp_color(edge, core, quantize(k, 3)), int(255 * min(1.0, 0.4 + k)))
        frames.append(f)
    return frames


def build_vfx(m: Manifest) -> None:
    ex = m484()
    m.sheet("fx_explosion", strip(ex, 88, 4, 340, 46, 34), {"play": (0, 6, 16, 0)}, folder="vfx")
    m.sheet("fx_explosion_blue", strip(ex, 88, 144, 340, 186, 34), {"play": (0, 6, 16, 0)}, folder="vfx")
    m.sheet("fx_explosion_red", strip(ex, 88, 292, 340, 334, 34), {"play": (0, 6, 16, 0)}, folder="vfx")
    m.sheet("fx_ring_fire", strip(ex, 370, 4, 620, 46, 32), {"play": (0, 6, 16, 0)}, folder="vfx")
    m.sheet("fx_ring_blue", strip(ex, 370, 144, 620, 186, 32), {"play": (0, 6, 16, 0)}, folder="vfx")
    m.sheet("fx_hit_fire", strip(ex, 632, 30, 720, 56, 20), {"play": (0, 5, 24, 0)}, folder="vfx")
    m.sheet("fx_hit_spectral", strip(ex, 632, 148, 720, 172, 20), {"play": (0, 5, 24, 0)}, folder="vfx")
    m.sheet("fx_hit_blood", strip(ex, 632, 318, 720, 344, 20), {"play": (0, 5, 24, 0)}, folder="vfx")
    m.sheet("fx_hit_white", [tint_map(f, "#6a6a78", "#ffffff") for f in strip(ex, 632, 30, 720, 56, 20)], {"play": (0, 5, 24, 0)}, folder="vfx")

    # Badalada: anel dourado → ciano, grande
    m.sheet("fx_badalada", ring_frames(128, 10, "#fff1b8", "#1fa5a5", thick=4), {"play": (0, 9, 20, 0)}, folder="vfx")
    m.sheet("fx_badalada_red", ring_frames(128, 10, "#ffe9a8", "#8c1c13", thick=4), {"play": (0, 9, 20, 0)}, folder="vfx")
    m.sheet("fx_note", ring_frames(24, 4, "#fff1b8", "#b07f2a", thick=1.5, dither=False), {"pulse": (0, 3, 12, -1)}, folder="vfx")
    m.sheet("fx_telegraph", disc_fill_frames(64, 10), {"fill": (0, 9, 10, 0)}, folder="vfx")
    # runas de surgimento (anel vermelho do DCSS girando/brilhando)
    runes = [load(f"effect/drain_red_{i}") for i in range(3)]
    m.sheet("fx_runes", runes + [tint_add(r, "#ff5a3a", 0.3) for r in runes], {"play": (0, 5, 10, 0)}, folder="vfx")
    # poeira / fumaça
    smoke = tint_map(load("effect/cloud_grey_smoke"), "#1a1820", "#8a86a0")
    m.sheet("fx_dust", fade_frames(smoke, 6), {"play": (0, 5, 16, 0)}, folder="vfx")
    m.sheet("fx_spectral_cloud", [load("effect/cloud_spectral_0"), load("effect/cloud_spectral_1"), load("effect/cloud_spectral_2")]
            + fade_frames(load("effect/cloud_spectral_2"), 4)[1:], {"play": (0, 5, 12, 0)}, folder="vfx")
    # level up, cura, brilhos
    m.sheet("fx_slash", slash_frames(64, 6, "#f4f0e0", "#7a6a8a"), {"play": (0, 5, 24, 0)}, folder="vfx")
    m.sheet("fx_slash_violet", slash_frames(64, 6, "#f0d8ff", "#7a3ac8"), {"play": (0, 5, 24, 0)}, folder="vfx")
    m.sheet("fx_laser", beam_frames(16, 24, 4, "#fff4f0", "#e0281e"), {"play": (0, 3, 16, -1)}, folder="vfx")
    m.sheet("fx_laser_warn", beam_frames(16, 8, 2, "#ff7060", "#8a1410", thin=True), {"play": (0, 1, 8, -1)}, folder="vfx")
    m.sheet("fx_levelup", column_frames(40, 80, 10, "#fff1b8", "#b07f2a"), {"play": (0, 9, 16, 0)}, folder="vfx")
    m.sheet("fx_heal", particles_frames(32, 8, "#7aff8a", 12), {"play": (0, 7, 14, 0)}, folder="vfx")
    m.sheet("fx_sparkle", [load(f"effect/gold_sparkles_{i}") for i in (1, 2, 3)], {"play": (0, 2, 12, 0)}, folder="vfx")
    m.sheet("fx_chestrays", [load(f"effect/goldaura_{i}") for i in range(3)], {"play": (0, 2, 10, -1)}, folder="vfx")
    # status
    m.sheet("fx_burn", [load("effect/flame_0"), load("effect/flame_1"), load("effect/flame_2")], {"play": (0, 2, 10, -1)}, folder="vfx")
    m.sheet("fx_frost", [load("effect/frost_0"), load("effect/frost_1")], {"play": (0, 1, 6, -1)}, folder="vfx")
    m.sheet("fx_curse", [load(f"effect/umbra_{i}") for i in range(4)], {"play": (0, 3, 8, -1)}, folder="vfx")
    # zonas
    m.sheet("fx_firezone", [load(f"effect/cloud_fire_{i}") for i in range(3)], {"burn": (0, 2, 8, -1)}, folder="vfx")
    m.sheet("fx_coldflame", [tint_map(load(f"effect/cloud_fire_{i}"), "#02161a", "#bffff6") for i in range(3)], {"burn": (0, 2, 8, -1)}, folder="vfx")
    m.sheet("fx_incense", [tint_map(load(f"effect/cloud_meph_{i}"), "#14061e", "#d8a8ff") for i in range(3)], {"puff": (0, 2, 6, -1)}, folder="vfx")
    m.sheet("fx_spikes", spikes(), {"play": (0, 8, 14, 0)}, folder="vfx")
    m.sheet("fx_lightning", [tint_map(load(f"effect/zap_{i}"), "#5c3d0e", "#fff8d8") for i in range(4)], {"play": (0, 3, 20, 0)}, folder="vfx")
    m.sheet("fx_burst", [load(f"effect/searing_ray_{i}") for i in range(6)], {"play": (0, 5, 20, 0)}, folder="vfx")
    m.sheet("fx_irradiate", [load(f"effect/irradiate_{i}") for i in range(4)], {"play": (0, 3, 14, 0)}, folder="vfx")
    m.sheet("fx_magicbolt", [load(f"effect/magic_bolt_{i}") for i in range(1, 9)], {"play": (0, 7, 20, 0)}, folder="vfx")

    # projéteis
    lance = load("effect/crystal_spear_2")
    lance = tint_map(lance, "#02161a", "#e6fffb", keep_sat=0.3)
    m.sheet("pr_lance", [lance, tint_add(lance, "#6ef3e6", 0.3)], {"fly": (0, 1, 12, -1)}, folder="vfx")
    scythe = tint_map(load("item/weapon/scythe_1_new"), "#06161a", "#bffff6", keep_sat=0.1)
    scythe = stack(outline(scythe, "#1fa5a5"), scythe)
    m.image("pr_scythe", scythe, folder="vfx")
    m.sheet("pr_fireball", [load("effect/flame_0"), load("effect/flame_1"), load("effect/flame_2")], {"fly": (0, 2, 12, -1)}, folder="vfx")
    m.sheet("pr_orb", [tint_map(load(f"effect/magic_dart_{i}"), "#3d0d0d", "#ffe9a8") for i in range(6)], {"fly": (0, 5, 16, -1)}, folder="vfx")
    m.sheet("pr_orb_violet", [load(f"effect/magic_dart_{i}") for i in range(6)], {"fly": (0, 5, 16, -1)}, folder="vfx")
    m.sheet("pr_ember", [pad_to(e, 6, 6, "center") for e in ember()], {"fly": (0, 1, 10, -1)}, folder="vfx")
    m.image("pr_wax", wax_drop(), folder="vfx")
    m.image("pr_chain", chain_link(), folder="vfx")
    m.sheet("pr_skull", skull_proj(), {"fly": (0, 1, 8, -1)}, folder="vfx")
    m.sheet("pr_spark", [tint_map(load(f"effect/zap_{i}"), "#3a2a08", "#fff8d8") for i in range(4)], {"fly": (0, 3, 16, -1)}, folder="vfx")

    # luz, sombra e vinhetas
    m.image("light_soft", light_texture(128, 1.6), folder="vfx")
    m.image("light_hard", light_texture(64, 0.9), folder="vfx")
    sh = blank(24, 8)
    for y in range(8):
        for x in range(24):
            d = ((x - 11.5) / 12) ** 2 + ((y - 3.5) / 4) ** 2
            if d < 1:
                sh[y, x] = (0, 0, 0, int(140 * (1 - d * 0.6)))
    m.image("shadow", sh, folder="vfx")

    def vignette(color: str, strength: float, power: float) -> Arr:
        w, h = 480, 270
        v = blank(w, h)
        c = hexrgb(color)
        for y in range(h):
            for x in range(w):
                d = math.hypot((x - w / 2) / (w / 2), (y - h / 2) / (h / 2)) / 1.25
                a = max(0.0, d) ** power * strength
                v[y, x] = (*c, int(255 * min(1.0, quantize(a, 16))))
        return v

    m.image("vignette", vignette("#05040a", 1.15, 2.4), folder="vfx")
    m.image("vignette_red", vignette("#6a0606", 1.0, 1.8), folder="vfx")
    # partícula de brasa para mortes de elite
    m.sheet("fx_embers", particles_frames(24, 8, "#ffb347", 10), {"play": (0, 7, 14, 0)}, folder="vfx")
