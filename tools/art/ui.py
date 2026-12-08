"""Interface: molduras 9-slice góticas, barras, joystick, botões, ícones e ícone do app.

Ícones de habilidades/relíquias: DCSS gui/spells e item/* (CC0). Molduras e barras são
pixel art montada aqui com a paleta bronze do jogo e textura de pedra do DCSS.
"""
from __future__ import annotations

from common import *
from sprites import bell_shape

BR = ["#1a0f06", "#5c3d0e", "#8a5a1a", "#b07f2a", "#e8c15a", "#fff1b8"]


def stone(w: int, h: int, k: float = 0.32) -> Arr:
    tex = tint_map(load("dungeon/wall/stone_dark_0"), "#08070c", "#6a6480", keep_sat=0.2)
    out = blank(w, h)
    for y in range(0, h, 32):
        for x in range(0, w, 32):
            paste(out, tex, x, y)
    return darken(out, k * 2.2)


def bevel_frame(w: int, h: int, fill: Arr | None, border: list[str] = BR, thick: int = 3, gem: str | None = "#d9302a",
                corner: bool = True) -> Arr:
    out = fill.copy() if fill is not None else blank(w, h)
    # borda em degraus: escuro fora, claro no meio, escuro dentro
    rings = [border[0], border[3], border[4], border[2], border[1]][:thick + 2]
    for i, col in enumerate(rings):
        c = (*hexrgb(col), 255)
        out[i, i:w - i] = c
        out[h - 1 - i, i:w - i] = c
        out[i:h - i, i] = c
        out[i:h - i, w - 1 - i] = c
    # sombra de luz: topo/esquerda mais claros
    hl = (*hexrgb(border[5]), 255)
    out[2, 3:w - 3] = hl
    out[3:h - 3, 2] = hl
    if corner:
        orn = grid([
            "..KKKK..",
            ".KaAaUK.",
            "KaAgGaUK",
            "KAgGGgaK",
            "KagGGgUK",
            "KUaggaUK",
            ".KUUUUK.",
            "..KKKK..",
        ], {"K": border[0], "a": border[4], "A": border[5], "U": border[2], "g": gem or border[3],
            "G": lerp_hex(gem or border[3], "#ffffff", 0.45)})
        for (x, y) in [(0, 0), (w - 8, 0), (0, h - 8), (w - 8, h - 8)]:
            paste(out, orn, x, y)
    return out


def lerp_hex(a: str, b: str, t: float) -> str:
    c = lerp_color(a, b, t)
    return "#%02x%02x%02x" % c


def round_frame(size: int, inner: float, outer: float, cols: list[str], fill: str | None = None,
                fill_alpha: int = 200) -> Arr:
    out = blank(size, size)
    c = (size - 1) / 2
    for y in range(size):
        for x in range(size):
            d = math.hypot(x - c, y - c)
            if d <= outer:
                if d >= inner:
                    t = (d - inner) / max(1, outer - inner)
                    # luz de cima-esquerda
                    ang = math.atan2(y - c, x - c)
                    light = 0.5 + 0.5 * math.cos(ang + 2.3)
                    k = (1 - abs(t - 0.5) * 2) * 0.6 + light * 0.4
                    idx = int(max(0, min(len(cols) - 1, round(k * (len(cols) - 1)))))
                    out[y, x] = (*hexrgb(cols[idx]), 255)
                    if d > outer - 1:
                        out[y, x] = (*hexrgb(cols[0]), 255)
                elif fill:
                    out[y, x] = (*hexrgb(fill), fill_alpha)
    return out


def arc_frames(size: int, n: int, r0: float, r1: float, color: str, bg: str | None = None) -> list[Arr]:
    frames = []
    c = (size - 1) / 2
    for i in range(n):
        t = i / (n - 1)
        f = blank(size, size)
        for y in range(size):
            for x in range(size):
                d = math.hypot(x - c, y - c)
                if r0 <= d <= r1:
                    a = (math.atan2(x - c, -(y - c)) / (2 * math.pi)) % 1.0
                    if a <= t:
                        f[y, x] = (*hexrgb(color), 255)
                    elif bg:
                        f[y, x] = (*hexrgb(bg), 200)
        frames.append(f)
    return frames


def pie_frames(size: int, n: int) -> list[Arr]:
    """Sobreposição escura de recarga (some no sentido horário)."""
    frames = []
    c = (size - 1) / 2
    for i in range(n):
        t = i / (n - 1)
        f = blank(size, size)
        for y in range(size):
            for x in range(size):
                d = math.hypot(x - c, y - c)
                if d <= size / 2 - 1:
                    a = (math.atan2(x - c, -(y - c)) / (2 * math.pi)) % 1.0
                    if a >= t:
                        f[y, x] = (8, 6, 12, 170)
        frames.append(f)
    return frames


def bar_fill(w: int, h: int, dark: str, mid: str, light: str) -> Arr:
    out = blank(w, h)
    for y in range(h):
        col = light if y == 1 else (mid if y < h - 2 else dark)
        if y == 0:
            col = lerp_hex(light, "#ffffff", 0.3)
        for x in range(w):
            cc = col
            if (x // 4 + y) % 7 == 0 and y > 1:
                cc = lerp_hex(col, "#ffffff", 0.12)
            out[y, x] = (*hexrgb(cc), 255)
    return out


ICONS: dict[str, str] = {
    # habilidades ativas
    "sk_lance": "gui/spells/earth/lehudibs_crystal_spear_new",
    "sk_scythe": "gui/spells/enchantment/tukimas_dance_new",
    "sk_note": "gui/spells/enchantment/projected_noise",
    "sk_shovel": "gui/abilities/dig",
    "sk_chain": "gui/skills/maces_flails",
    "sk_spikes": "gui/spells/necromancy/bone_shards",
    "sk_coldflame": "gui/spells/fire/conjure_flame_new",
    "sk_legion": "gui/spells/necromancy/animate_skeleton_new",
    "sk_wax": "gui/spells/fire/sticky_flame_new",
    "sk_lightning": "gui/spells/air/chain_lightning_new",
    "sk_skulls": "gui/spells/necromancy/haunt_new",
    "sk_incense": "gui/spells/poison/mephitic_cloud_new",
    # passivas
    "ps_forca": "gui/spells/enchantment/berserker_rage_new",
    "ps_pressa": "gui/spells/enchantment/haste_new",
    "ps_alcance": "gui/spells/translocation/dispersal_new",
    "ps_quantidade": "gui/spells/conjuration/magic_dart",
    "ps_duracao": "gui/spells/enchantment/extension",
    "ps_velocidade": "gui/spells/air/swiftness_new",
    "ps_vida": "gui/spells/necromancy/regeneration_new",
    "ps_armadura": "gui/spells/earth/stoneskin_new",
    "ps_ima": "gui/spells/translocation/apportation_new",
    "ps_sorte": "gui/spells/divination/detect_items",
    "ps_eco": "gui/spells/air/static_discharge_new",
    # ultimates / ações
    "ult_sineira": "gui/spells/conjuration/orb_of_destruction",
    "ult_coveiro": "gui/spells/necromancy/animate_dead_new",
    "ult_penitente": "gui/spells/fire/ring_of_flames_new",
    "act_dash": "gui/spells/translocation/blink",
    "act_potion": "item/potion/pink",
    "ic_gold": "item/gold/gold_pile_7",
    "ic_ash": "item/misc/misc_stone_new",
    "ic_book": "item/book/book_of_the_dead_new",
    "ic_skull": "gui/spells/components/skull",
    "ic_heal": "item/potion/pink",
    "ic_death": "gui/spells/necromancy/death_channel_new",
}
RELICS = ["bone_gray", "cameo_blue", "cameo_orange", "celtic_blue", "celtic_red", "celtic_yellow", "crystal_green",
          "crystal_red", "crystal_white", "cylinder_gray", "eye_cyan", "eye_green", "eye_magenta", "face_1_gold",
          "face_2", "penta_green", "penta_orange", "ring_cyan", "ring_green", "ring_red"]


def build_icons(m: Manifest) -> None:
    frames: list[Arr] = []
    index: dict[str, int] = {}

    def add(key: str, a: Arr) -> None:
        index[key] = len(frames)
        frames.append(pad_to(a, 32, 32, "center"))

    for k, p in ICONS.items():
        a = load(p)
        if k == "sk_coldflame":
            a = tint_map(a, "#02161a", "#bffff6", keep_sat=0.2)
        if k == "sk_incense":
            a = tint_map(a, "#14061e", "#e0c0ff", keep_sat=0.2)
        add(k, a)
    # Badalo Pesado: o sino do jogo
    bell_icon = stone(32, 32, 0.25)
    paste(bell_icon, bell_shape(), 3, 1)
    add("ps_badalo", bell_icon)
    for i, r in enumerate(RELICS):
        add(f"rl_{i}", load(f"item/amulet/{r}"))
    # evoluções: versões douradas dos ícones-base
    for k in ("sk_lance", "sk_legion", "sk_scythe", "sk_note", "sk_spikes", "sk_lightning"):
        a = frames[index[k]]
        g = tint_map(a, "#2a1a06", "#fff1b8", keep_sat=0.35)
        add("ev_" + k[3:], g)
    m.sheet("icons", frames, None, folder="ui", cols=16)
    m.sheets["icons"]["index"] = index


HAND_PAL = {"K": "#1a0f06", "s": "#6a6a78", "m": "#b8b8c8", "W": "#f0ece0", "c": "#1fa5a5", "C": "#6ef3e6"}
HAND = [  # manopla de osso a apontar para cima (pixel art feita à mão)
    "....KK......",
    "...KWmK.....",
    "...KWmK.....",
    "...KWmK.....",
    "...KWmKKK...",
    "...KWmKWmKK.",
    ".KKKWmKWmKmK",
    "KWmKWmmWmmmK",
    "KWmmWmmmmmsK",
    "KWmmmmmmmmsK",
    ".KmmmmmmmsK.",
    ".KmmmmmmssK.",
    "..KsmmmssK..",
    "..KcCCCccK..",
    "..KcCCCccK..",
    "...KKKKKK...",
]


def build_tutorial(m: Manifest) -> None:
    """Mão que toca (2 quadros) e anel de destaque pulsante para o tutorial."""
    hand = grid(HAND, HAND_PAL)
    up = blank(14, 20)
    paste(up, with_outline(hand, "#0d0b12"), 0, 0)
    press = blank(14, 20)
    paste(press, with_outline(squash_y(hand, 14), "#0d0b12"), 0, 4)
    m.sheet("tut_hand", [scale(up, 2), scale(press, 2)], {"tap": (0, 1, 3, -1)}, folder="ui")
    ring_cols = ["#0b3c49", "#1fa5a5", "#6ef3e6", "#bffff6", "#ffffff"]
    frames = []
    for i in range(8):
        t = i / 8
        r = 30 + 9 * t
        f = round_frame(84, r - 3, r, ring_cols)
        f[..., 3] = (f[..., 3].astype(float) * (1 - t * 0.85)).astype("uint8")
        frames.append(f)
    m.sheet("tut_ring", frames, {"pulse": (0, 7, 10, -1)}, folder="ui")


def squash_y(a: Arr, h: int) -> Arr:
    rows = [int(i * a.shape[0] / h) for i in range(h)]
    return a[rows]


def build_ui(m: Manifest) -> None:
    m.image("panel", bevel_frame(48, 48, stone(48, 48)))
    m.image("panel_dark", bevel_frame(48, 48, darken(stone(48, 48), 0.6), gem="#7a2bd9"))
    m.image("panel_clear", bevel_frame(48, 48, None, gem=None, corner=False))
    m.image("panel_frame", bevel_frame(48, 48, None))
    m.image("stone_fill", stone(32, 32, 0.26))
    m.image("button", bevel_frame(48, 24, stone(48, 24, 0.45), gem=None, corner=False))
    m.image("button_down", bevel_frame(48, 24, stone(48, 24, 0.25), border=["#1a0f06", "#3a2408", "#5c3d0e", "#8a5a1a", "#b07f2a", "#e8c15a"], gem=None, corner=False))
    rar = {"common": ["#101014", "#3a3a48", "#6a6a78", "#9a9aa8", "#c8c8d8", "#ffffff"],
           "rare": ["#04101c", "#0e3a6a", "#2a6ab0", "#4a9ae8", "#8ac8ff", "#e0f4ff"],
           "epic": ["#10041c", "#3a0e6a", "#6a2ab0", "#9a4ae8", "#c88aff", "#f4e0ff"],
           "legendary": BR}
    for name, cols in rar.items():
        m.image(f"card_{name}", bevel_frame(48, 48, None, border=cols, gem=cols[4]))
    m.image("slot", bevel_frame(40, 40, darken(stone(40, 40), 0.5), gem=None, corner=False))
    m.image("bar_frame", bevel_frame(48, 14, blank(48, 14), gem=None, corner=False, thick=2))
    m.image("bar_back", bar_fill(8, 8, "#08060c", "#141018", "#1e1a24"))
    m.image("fill_hp", bar_fill(8, 8, "#3d0d0d", "#8c1c13", "#e04a3a"))
    m.image("fill_ult", bar_fill(8, 8, "#0b3c49", "#1fa5a5", "#6ef3e6"))
    m.image("fill_xp", bar_fill(8, 6, "#3a1a5c", "#7a2bd9", "#c48bff"))
    m.image("fill_boss", bar_fill(8, 10, "#2a0606", "#a01a10", "#ff6a3a"))
    m.image("fill_gold", bar_fill(8, 8, "#5c3d0e", "#b07f2a", "#fff1b8"))
    # retrato + anel da Badalada
    m.image("portrait_frame", round_frame(76, 30, 37, BR, fill="#0d0b12", fill_alpha=255))
    m.sheet("badalada_arc", arc_frames(76, 25, 33, 36, "#6ef3e6", bg="#1a1420"), {}, folder="ui", cols=25)
    # joystick
    joy = round_frame(112, 46, 55, BR, fill="#0d0b12", fill_alpha=110)
    inner = round_frame(112, 24, 27, ["#1a0f06", "#5c3d0e", "#8a5a1a", "#5c3d0e"])
    inner[..., 3] = (inner[..., 3].astype(np.float32) * 0.7).astype(np.uint8)
    paste(joy, inner, 0, 0)
    m.image("joy_base", joy)
    m.image("joy_knob", round_frame(48, 0, 23, ["#1a0f06", "#5c3d0e", "#b07f2a", "#e8c15a", "#fff1b8"]))
    # botões de ação redondos
    for name, gem in (("btn_round", "#0d0b12"), ("btn_round_ready", "#103038")):
        m.image(name, round_frame(80, 33, 39, BR, fill=gem, fill_alpha=210))
    m.sheet("cooldown", pie_frames(66, 24), {}, folder="ui", cols=24)
    pause = grid([
        "KKKKKKKKKKKK",
        "KaaaKKKKaaaK",
        "KaAUKKKKaAUK",
        "KaAUKKKKaAUK",
        "KaAUKKKKaAUK",
        "KaAUKKKKaAUK",
        "KaAUKKKKaAUK",
        "KaAUKKKKaAUK",
        "KaUUKKKKaUUK",
        "KKKKKKKKKKKK",
    ], {"K": "#1a0f06", "a": "#e8c15a", "A": "#fff1b8", "U": "#b07f2a"})
    m.image("ic_pause", scale(pause, 2))
    # marcador de direção de recompensa/porta
    arrow = grid([
        "....K....",
        "...KaK...",
        "..KaAaK..",
        ".KaAAAaK.",
        "KaaUUUaaK",
        "KKKaUaKKK",
        "...KaK...",
        "...KKK...",
    ], {"K": "#1a0f06", "a": "#e8c15a", "A": "#fff1b8", "U": "#b07f2a"})
    m.image("arrow", arrow)
    build_tutorial(m)
    build_icons(m)
    # ícone do app, tela de girar
    for size in (192, 512):
        k = size // 32
        ic = stone(size, size, 0.35)
        paste(ic, scale(bell_shape(), k), (size - 24 * k) // 2, (size - 28 * k) // 2)
        m.image(f"icon_{size}", bevel_frame(size, size, ic, gem="#1fa5a5"))
    rot = blank(64, 48)
    phone = grid([
        "KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK",
        "KaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaK",
        "KaKKKKKKKKKKKKKKKKKKKKKKKKKKKKaK",
        "KaK..........................KaK",
        "KaK..........................KaK",
        "KaK..........................KaK",
        "KaK..........................KaK",
        "KaK..........................KaK",
        "KaK..........................KaK",
        "KaK..........................KaK",
        "KaK..........................KaK",
        "KaK..........................KaK",
        "KaK..........................KaK",
        "KaKKKKKKKKKKKKKKKKKKKKKKKKKKKKaK",
        "KaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaK",
        "KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK",
    ], {"K": "#1a0f06", "a": "#b07f2a"})
    paste(rot, phone, 16, 16)
    paste(rot, bell_shape()[0:28:2, 0:24:2], 26, 17)
    arrow_r = grid(["..K...", "..KK..", "KKKaK.", "KaaaaK", "KKKaK.", "..KK..", "..K..."], {"K": "#1a0f06", "a": "#6ef3e6"})
    paste(rot, arrow_r, 4, 2)
    m.image("rotate", rot)
