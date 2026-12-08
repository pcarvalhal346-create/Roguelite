"""Personagens, inimigos, aliados, chefes e NPCs.

Base: Dungeon Crawl Stone Soup 32x32 (CC0). Os sprites originais são estáticos; aqui
geramos os quadros de animação (andar, atacar, dano, morte em cinza, conjurar) a partir
da arte original, deslocando partes do corpo pixel a pixel, e recolorimos para a paleta
do jogo. Itens de mão exclusivos (sino, pá) são pixel art escrita à mão.
"""
from __future__ import annotations

from common import *

PL = DCSS / "player"

BRONZE = {"K": "#1a0f06", "k": "#120c08", "d": "#5c3d0e", "m": "#8a5a1a", "U": "#b07f2a",
          "a": "#e8c15a", "A": "#fff1b8", "b": "#3a2410", "n": "#7a5230", "h": "#6a6a78",
          "H": "#b8b8c8", "g": "#3a3a48", "W": "#ffffff", "e": "#6ef3e6", "r": "#ff3a2a"}

HANDBELL = grid([
    "...KK...",
    "...Kn...",
    "..KaUK..",
    ".KaAUUK.",
    ".KaUUdK.",
    "KaAUUUdK",
    "KUUUUddK",
    ".KKKKKK.",
    "...Kk...",
], BRONZE)

SHOVEL = grid([
    "...Kb.....",
    "..KnbK....",
    "...nb.....",
    "...nb.....",
    "...nb.....",
    "...nb.....",
    "...nb.....",
    "...nb.....",
    "...nb.....",
    "..KhgK....",
    ".KhHHgK...",
    ".KhHhgK...",
    ".KhhhgK...",
    ".KhhggK...",
    "..KhgK....",
    "...KK.....",
], BRONZE)


def bell_shape(width: int = 24, height: int = 28, face: bool = False) -> Arr:
    """Sino de bronze desenhado a partir de um perfil escrito à mão (meia-largura por linha)."""
    profile = [0, 0, 0, 0, 3, 4, 5, 5, 6, 6, 6, 6, 7, 7, 7, 7, 8, 8, 8, 9, 9, 10, 10, 11, 12, 12, 11, 0]
    ramp = ["#2a1a08", "#5c3d0e", "#8a5a1a", "#b07f2a", "#d9a441", "#e8c15a", "#fff1b8"]
    out = blank(width, height)
    cx = width / 2 - 0.5
    for y, hw in enumerate(profile[:height]):
        if hw == 0:
            continue
        for x in range(width):
            t = (x - cx) / hw
            if abs(t) > 1.0:
                continue
            # luz vindo da esquerda/topo
            light = 0.62 - 0.55 * t - 0.25 * t * t
            if y in (9, 10):
                light -= 0.25  # faixa decorativa
            if y in (19,):
                light += 0.15
            if y >= 24:
                light += 0.2  # lábio
            idx = int(max(0, min(len(ramp) - 1, round(light * (len(ramp) - 1)))))
            out[y, x] = (*hexrgb(ramp[idx]), 255)
    # boca escura + badalo
    for x in range(width):
        if abs(x - cx) < 10:
            out[26, x] = (*hexrgb("#120c08"), 255)
    out[26, int(cx) : int(cx) + 2] = (*hexrgb("#5c3d0e"), 255)
    # alça (coroa)
    for (x, y) in [(10, 0), (11, 0), (12, 0), (13, 0), (9, 1), (14, 1), (9, 2), (14, 2), (10, 3), (11, 3), (12, 3), (13, 3)]:
        out[y, x] = (*hexrgb("#8a5a1a"), 255)
    out[1, 10:14] = (*hexrgb("#e8c15a"), 255)
    if face:
        for (x, y) in [(8, 14), (9, 14), (14, 14), (15, 14), (9, 15), (14, 15)]:
            out[y, x] = (*hexrgb("#ff3a2a"), 255)
        out[13, 7:10] = (*hexrgb("#2a1a08"), 255)
        out[13, 14:17] = (*hexrgb("#2a1a08"), 255)
        for x in range(9, 15):
            out[20, x] = (*hexrgb("#120c08"), 255)
        for x in (10, 12, 14):
            out[21, x] = (*hexrgb("#fff1b8"), 255)
    return with_outline(out, "#120a04")


# ------------------------------------------------------------------ quadros
#
# As animações são feitas por partes: o sprite é primeiro posto num quadro com folga e
# depois dividido em tronco e pernas (esquerda/direita) a partir da caixa do corpo.
# Cada quadro desloca, inclina, achata ou roda essas partes pixel a pixel.

from PIL import Image as _Img

FR = 40  # quadro padrão (sprite 32x32 + margem para deslocamentos)


def framed(a: Arr, size: int = FR, width: int | None = None) -> Arr:
    w = width or size
    if a.shape[0] == size and a.shape[1] == w:
        return a
    return pad_to(a, w, size, "bottom")


def bbox(a: Arr) -> tuple[int, int, int, int]:
    ys, xs = np.nonzero(a[..., 3])
    if len(xs) == 0:
        return 0, 0, a.shape[1], a.shape[0]
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def upper_bob(a: Arr, y_to: int, dy: int) -> Arr:
    if dy == 0:
        return a.copy()
    out = a.copy()
    top = a[:y_to].copy()
    out[:max(0, y_to + dy)] = 0
    paste(out, top, 0, dy)
    return out


def region(a: Arr, mask: np.ndarray) -> tuple[Arr, Arr]:
    """Separa a imagem em (parte dentro da máscara, resto)."""
    inside = a.copy()
    inside[~mask] = 0
    rest = a.copy()
    rest[mask] = 0
    return inside, rest


def parts(a: Arr) -> dict[str, np.ndarray]:
    x0, y0, x1, y1 = bbox(a)
    h = y1 - y0
    hip = y0 + int(h * 0.68)
    ys, xs = np.mgrid[0:a.shape[0], 0:a.shape[1]]
    alpha = a[..., 3] > 0
    lower = alpha & (ys >= hip)
    cols = np.nonzero(lower.any(axis=0))[0]
    cx = int(round(cols.mean())) if len(cols) else (x0 + x1) // 2
    return {
        "upper": alpha & (ys < hip),
        "legL": lower & (xs < cx),
        "legR": lower & (xs >= cx),
        "hip": np.array(hip),
    }


def squash(a: Arr, sx: float, sy: float) -> Arr:
    """Achatar/esticar ancorado nos pés (vizinho mais próximo)."""
    x0, y0, x1, y1 = bbox(a)
    body = a[y0:y1, x0:x1]
    w, h = body.shape[1], body.shape[0]
    nw, nh = max(1, round(w * sx)), max(1, round(h * sy))
    im = _Img.fromarray(body.astype(np.uint8), "RGBA").resize((nw, nh), _Img.NEAREST)
    out = blank(a.shape[1], a.shape[0])
    cx = (x0 + x1) / 2
    return paste(out, np.array(im), int(round(cx - nw / 2)), y1 - nh)


def rotate_fall(a: Arr, deg: float, direction: int = -1) -> Arr:
    """Tomba o corpo em torno dos pés; direction -1 = cai para trás (cabeça para -x)."""
    x0, y0, x1, y1 = bbox(a)
    H, W = a.shape[:2]
    big = blank(W * 3, H * 3)
    cx = (x0 + x1) // 2
    paste(big, a, W * 3 // 2 - cx, H * 3 // 2 - y1)
    im = _Img.fromarray(big.astype(np.uint8), "RGBA")
    im = im.rotate(deg * (1 if direction < 0 else -1), resample=_Img.NEAREST, center=(W * 3 // 2, H * 3 // 2))
    r = crop_alpha(np.array(im))
    out = blank(W, H)
    # centra o corpo caído no quadro e o apoia no chão
    return paste(out, r, (W - r.shape[1]) // 2, min(H, y1 + 1) - r.shape[0])


def lean(a: Arr, dx: int) -> Arr:
    """Inclina o tronco: o topo desloca dx, os pés ficam."""
    x0, y0, x1, y1 = bbox(a)
    return shear(a, y0, y1, dx)


def smear(a: Arr, color: str, strength: float, reach: float = 0.62, span: tuple[float, float] = (-80, 55)) -> Arr:
    """Rasto de golpe (arco) à frente do corpo; desenhado em tempo de build."""
    x0, y0, x1, y1 = bbox(a)
    w, h = x1 - x0, y1 - y0
    cx, cy = (x0 + x1) / 2, y0 + h * 0.42
    R = min(max(w, h) * reach, a.shape[1] - 2 - cx)
    out = blank(a.shape[1], a.shape[0])
    rgb = hexrgb(color)
    for deg10 in range(int(span[0] * 10), int(span[1] * 10), 15):
        t = (deg10 / 10 - span[0]) / (span[1] - span[0])
        ang = math.radians(deg10 / 10)
        thick = 1 + int(2.5 * math.sin(t * math.pi))
        for k in range(thick):
            rr = R - k
            x = int(round(cx + math.cos(ang) * rr))
            y = int(round(cy + math.sin(ang) * rr))
            if 0 <= x < out.shape[1] and 0 <= y < out.shape[0]:
                al = int(255 * strength * (0.35 + 0.65 * t) * (1 - k / (thick + 1)))
                if al > out[y, x, 3]:
                    out[y, x] = (*(rgb if k else (255, 255, 255)), al)
    return stack(a, out)


def afterimage(a: Arr, color: str, dx: int, alpha: float) -> Arr:
    ghost = silhouette(a, hexrgb(color))
    ghost[..., 3] = (ghost[..., 3].astype(np.float32) * alpha).astype(np.uint8)
    return shift(ghost, dx, 0)


def step_pose(a: Arr, P: dict, lx: int, ly: int, rx: int, ry: int, body: int, tilt: int = 0) -> Arr:
    up, rest = region(a, P["upper"])
    lL, _ = region(a, P["legL"])
    lR, _ = region(a, P["legR"])
    out = blank(a.shape[1], a.shape[0])
    paste(out, shift(lL, lx, ly), 0, 0)
    paste(out, shift(lR, rx, ry), 0, 0)
    torso = shift(up, 0, body)
    if tilt:
        torso = lean(torso, tilt)
    return paste(out, torso, 0, 0)


def anim_idle(a: Arr) -> list[Arr]:
    x0, y0, x1, y1 = bbox(a)
    chest = y0 + int((y1 - y0) * 0.55)
    inhale = squash(a, 1.0, 1.0 + 1.0 / max(8, y1 - y0))
    return [a, a, upper_bob(a, chest, 1), upper_bob(a, chest, 1), a, inhale]


WALK = [  # (perna E dx, dy, perna D dx, dy, tronco dy, inclinação)
    (1, 0, -1, 0, 0, 1),
    (1, 0, -1, 0, 1, 1),
    (0, 0, 0, -2, -1, 0),
    (-1, 0, 1, 0, 0, 1),
    (-1, 0, 1, 0, 1, 1),
    (0, -2, 0, 0, -1, 0),
]


def anim_walk(a: Arr, n: int = 6) -> list[Arr]:
    P = parts(a)
    seq = WALK if n == 6 else [WALK[0], WALK[2], WALK[3], WALK[5]]
    return [step_pose(a, P, *s) for s in seq]


def anim_attack(a: Arr, color: str = "#ffe0c8") -> list[Arr]:
    """Antecipação → golpe com rasto → recuperação."""
    back = lean(squash(a, 1.08, 0.92), -2)
    hold = lean(squash(a, 1.1, 0.9), -3)
    strike = smear(shift(lean(squash(a, 0.94, 1.06), 3), 2, 0), color, 0.95)
    follow = smear(shift(lean(a, 2), 1, 0), color, 0.45, span=(-20, 70))
    return [back, hold, strike, follow, lean(a, 1)]


def anim_hurt(a: Arr) -> list[Arr]:
    hit = tint_add(shift(lean(squash(a, 1.1, 0.9), -2), -2, 0), "#ffffff", 0.6)
    return [hit, shift(lean(a, -1), -1, 0), a]


def anim_death(a: Arr, ember: str) -> list[Arr]:
    hit = tint_add(shift(lean(a, -3), -2, 0), "#ffffff", 0.55)
    falls = [rotate_fall(a, d) for d in (22, 52, 80)]
    lying = rotate_fall(a, 90)
    bounce = shift(lying, 0, -1)
    return [hit, *falls, bounce, lying, *dissolve_frames(lying, 5, ember=ember)]


def anim_cast(a: Arr, glow: str) -> list[Arr]:
    out = []
    for k in (0.0, 0.25, 0.45, 0.25):
        f = squash(a, 1.0 - k * 0.08, 1.0 + k * 0.12) if k else a
        f = stack(outline(f, glow), f) if k > 0 else f
        out.append(tint_add(f, glow, k * 0.5))
    return out


def anim_dash(a: Arr, glow: str) -> list[Arr]:
    stretch = shift(lean(squash(a, 1.12, 0.9), 3), 2, 0)
    return [
        stack(afterimage(stretch, glow, -7, 0.4), stretch),
        stack(afterimage(stretch, glow, -14, 0.22), afterimage(stretch, glow, -7, 0.45), stretch),
        stack(afterimage(a, glow, -6, 0.25), lean(a, 1)),
    ]


def build_character(m: Manifest, key: str, base: Arr, *, glow: str, size: int = FR, k: int = 1,
                    outline_sheet: bool = True, kind: str = "enemy") -> None:
    if k > 1:
        base = scale(base, k)
    # quadro mais largo que alto: o corpo caído ocupa a largura da altura do corpo
    width = size + (24 if k > 1 else 0)
    base = framed(base, size, width)
    frames: list[Arr] = []
    anims: dict[str, tuple[int, int, int, int]] = {}

    def add(name: str, fs: list[Arr], fps: int, rep: int) -> None:
        anims[name] = (len(frames), len(frames) + len(fs) - 1, fps, rep)
        frames.extend(framed(f, size, width) for f in fs)

    ember = "#ffb347" if kind != "ally" else "#6ef3e6"
    if kind == "ally":
        add("spawn", reveal_frames(base, 6), 14, 0)
    add("idle", anim_idle(base), 6, -1)
    add("walk", anim_walk(base), 11, -1)
    add("attack", anim_attack(base, "#bffff6" if kind == "ally" else "#ffd0a8"), 14, 0)
    add("hurt", anim_hurt(base), 16, 0)
    add("death", anim_death(base, ember), 15, 0)
    if kind in ("boss", "player"):
        add("cast", anim_cast(base, glow), 10, 0)
    m.sheet(key, frames, anims)
    if outline_sheet:
        ol = [outline(f, "#ffffff") for f in frames]
        m.sheet(key + "_ol", ol, anims)


# ------------------------------------------------------------------ jogador

def doll(*parts: tuple[str, str]) -> Arr:
    layers = []
    for sub, name in parts:
        p = PL / sub / f"{name}.png"
        layers.append(load(p))
    return stack(*layers)


def build_players(m: Manifest) -> None:
    sineira = doll(("cloak", "cyan"), ("base", "human_female"), ("boots", "short_brown"),
                   ("legs", "skirt_blue"), ("body", "robe_blue"), ("head", "hood_cyan"))
    sineira = tint_map(sineira, "#06161c", "#bff8f0", keep_sat=0.55)
    paste(sineira, HANDBELL, 3, 15)

    coveiro = doll(("cloak", "brown"), ("base", "human_male"), ("boots", "middle_brown"),
                   ("legs", "pants_brown"), ("body", "coat_black"), ("head", "straw"))
    paste(coveiro, SHOVEL, 1, 9)

    penitente = doll(("cloak", "gray"), ("base", "human_male"), ("boots", "short_brown"),
                     ("legs", "pants_l_white"), ("body", "monk_black"), ("head", "hood_white_2"),
                     ("hand_right", "holy_scourge_2"))
    penitente = recolor_hsv(penitente, dh=-0.08, sm=1.1, mask=lambda h, s, v: 0.08 < h < 0.2 and s > 0.4)

    for key, base, glow in (("pl_sineira", sineira, "#6ef3e6"), ("pl_coveiro", coveiro, "#c48bff"),
                            ("pl_penitente", penitente, "#ffb347")):
        frames: list[Arr] = []
        anims: dict[str, tuple[int, int, int, int]] = {}

        def add(name: str, fs: list[Arr], fps: int, rep: int) -> None:
            anims[name] = (len(frames), len(frames) + len(fs) - 1, fps, rep)
            frames.extend(framed(f) for f in fs)

        base = framed(base)
        add("idle", anim_idle(base), 6, -1)
        add("run", anim_walk(base, 6), 13, -1)
        add("dash", anim_dash(base, glow), 18, 0)
        add("hurt", anim_hurt(base), 16, 0)
        add("death", anim_death(base, glow), 11, 0)
        add("cast", anim_cast(base, glow), 12, 0)
        add("attack", anim_attack(base, glow), 20, 0)
        m.sheet(key, frames, anims)
        # retrato (rosto ampliado) para o HUD
        face = base[10:28, 10:30]
        m.image(f"portrait_{key[3:]}", scale(face, 2), folder="ui")
        # estátua cinzenta para o Hub
        statue = tint_map(base, "#1a1820", "#a8a4b8")
        m.image(f"statue_{key[3:]}", framed(statue), folder="sprites")


# ------------------------------------------------------------------ inimigos e afins

def flame_overlay(frame_i: int) -> Arr:
    pal = {"o": "#d9480f", "O": "#ffb347", "y": "#ffe9a8", "r": "#8c1c13"}
    shapes = [
        ["..y..", ".yOy.", ".OOo.", "oOOor", ".ooo."],
        [".y...", ".Oy..", "oOOy.", "oOOo.", ".rof."],
        ["...y.", "..yO.", ".yOOo", ".oOOo", ".oor."],
    ]
    rows = [r.replace("f", "o") for r in shapes[frame_i % 3]]
    return grid(rows, pal)


ENEMIES: dict[str, dict] = {
    "e_acolito": {"src": "monster/necromancer_new", "tint": ("#2a0504", "#ff7040", 0.12), "torches": True},
    "e_fiel": {"src": "monster/orc_priest_new", "tint": ("#120406", "#d07a6a", 0.25)},
    "e_morcego": {"src": "monster/animals/fire_bat"},
    "e_incensadora": {"src": "monster/deep_elf_priest", "tint": ("#120a1a", "#e8dcf8", 0.45)},
    "e_carnical": {"src": "monster/undead/necrophage_new", "tint": ("#06181c", "#a8e0d0", 0.2)},
    "e_rato": {"src": "monster/animals/rat"},
    "e_flagelante": {"src": "monster/demons/executioner", "tint": ("#140608", "#f0a080", 0.4)},
    "e_sacerdote": {"src": "monster/deep_elf_high_priest", "hue": 0.40},
    "e_gargula": {"src": "monster/nonliving/gargoyle"},
    "e_brutamontes": {"src": "monster/fire_giant_new", "tint": ("#100c0e", "#c8b8a8", 0.35), "k": 2},
}

ALLIES = {
    "a_espadachim": {"src": "monster/undead/skeletal_warrior_new"},
    "a_lanceiro": {"src": "monster/undead/skeletons/skeleton_humanoid_small_new"},
    "a_espirito": {"src": "monster/undead/spectrals/spectral_small", "tint": ("#02161a", "#bffff6", 0.0)},
}

NPCS = {
    "n_fundidora": "monster/deep_dwarf",
    "n_bibliotecario": "monster/wizard",
    "n_mercador": "monster/human_monk_ghost",
}


def build_enemies(m: Manifest) -> None:
    for key, spec in ENEMIES.items():
        base = load(spec["src"])
        if "tint" in spec:
            d, l, ks = spec["tint"]
            base = tint_map(base, d, l, keep_sat=ks)
        if "hue" in spec:
            base = recolor_hsv(base, dh=spec["hue"], mask=lambda h, s, v: s > 0.25)
        k = spec.get("k", 1)
        size = 40 if k == 1 else 72
        build_character(m, key, base, glow="#ffb347", size=size, k=k)
        if spec.get("torches"):
            # sheet separado das chamas animadas que o jogo prende às mãos do acólito
            m.sheet("fx_handflame", [pad_to(flame_overlay(i), 8, 8) for i in range(3)], {"burn": (0, 2, 10, -1)}, folder="vfx")

    for key, spec in ALLIES.items():
        base = load(spec["src"])
        if "tint" in spec:
            d, l, ks = spec["tint"]
            base = tint_map(base, d, l, keep_sat=ks)
        else:
            base = tint_add(base, "#6ef3e6", 0.18)
        base = stack(outline(base, "#1fa5a5"), base)
        build_character(m, key, base, glow="#6ef3e6", kind="ally", outline_sheet=False)

    for key, src in NPCS.items():
        base = load(src)
        base = framed(base)
        m.sheet(key, [framed(f) for f in anim_idle(base)], {"idle": (0, 5, 5, -1)})


def build_bosses(m: Manifest) -> None:
    specs = {
        "b_abadessa": tint_map(load("monster/undead/silent_spectre"), "#2a0606", "#ffc070", keep_sat=0.1),
        "b_campanario": pad_to(bell_shape(face=True), 32, 32),
        "b_arauto": tint_map(load("monster/undead/ancient_lich_new"), "#0a0408", "#ff7a5a", keep_sat=0.2),
    }
    for key, base in specs.items():
        big = framed(scale(base, 2), 80)
        frames: list[Arr] = []
        anims: dict[str, tuple[int, int, int, int]] = {}

        def add(name: str, fs: list[Arr], fps: int, rep: int) -> None:
            anims[name] = (len(frames), len(frames) + len(fs) - 1, fps, rep)
            frames.extend(framed(f, 80) for f in fs)

        add("idle", anim_idle(big), 5, -1)
        add("cast", anim_cast(big, "#ffb347"), 10, 0)
        add("hurt", anim_hurt(big)[:1], 14, 0)
        shake = [tint_add(shift(big, dx, 0), "#ffffff", w) for dx, w in ((-2, 0.6), (2, 0.2), (-1, 0.5), (1, 0.1))]
        add("death", shake + [squash(big, 1.06, 0.94)] + dissolve_frames(squash(big, 1.06, 0.94), 8), 10, 0)
        hot = tint_add(big, "#ff5a1a", 0.22)
        hot = stack(outline(hot, "#ffb347"), hot)
        add("rage", anim_idle(hot), 7, -1)
        add("walk", anim_walk(big), 9, -1)
        m.sheet(key, frames, anims)


def build_all(m: Manifest) -> None:
    build_players(m)
    build_enemies(m)
    build_bosses(m)
    # sino do objetivo (pequeno) e o do logotipo
    m.image("bell_small", bell_shape(), folder="sprites")
    m.image("bell_logo", scale(bell_shape(), 4), folder="ui")
