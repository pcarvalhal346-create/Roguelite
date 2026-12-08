"""Tilesets por andar e adereços de cenário (DCSS CC0 + Misc Dark Fantasy Scenery CC0)."""
from __future__ import annotations

from common import *

T = 32

FLOORS = {
    # andar: (pisos, paredes, líquido, tint do piso, tint da parede)
    "f1": (["dungeon/floor/tomb_0_new", "dungeon/floor/tomb_1_new", "dungeon/floor/tomb_2_new", "dungeon/floor/tomb_3_new"],
           ["dungeon/wall/catacombs_0", "dungeon/wall/catacombs_1", "dungeon/wall/catacombs_2", "dungeon/wall/catacombs_3"],
           ["dungeon/water/shallow_water", "dungeon/water/shallow_water_2"],
           ("#0c0e14", "#7a8494"), ("#0e1016", "#9aa2b0")),
    "f2": (["dungeon/floor/cobble_blood_1_new", "dungeon/floor/cobble_blood_2_new", "dungeon/floor/cobble_blood_3_new", "dungeon/floor/cobble_blood_4_new"],
           ["dungeon/wall/brick_dark_0", "dungeon/wall/brick_dark_1", "dungeon/wall/brick_dark_2", "dungeon/wall/brick_dark_3"],
           ["dungeon/floor/lava_0", "dungeon/floor/lava_1"],
           ("#140808", "#9a7468"), ("#100808", "#a88070")),
    "f3": (["dungeon/floor/black_cobalt_1", "dungeon/floor/black_cobalt_2", "dungeon/floor/black_cobalt_3", "dungeon/floor/black_cobalt_4"],
           ["dungeon/wall/stone_black_marked_0", "dungeon/wall/stone_black_marked_1", "dungeon/wall/stone_black_marked_2", "dungeon/wall/stone_black_marked_3"],
           ["dungeon/water/deep_water_murky", "dungeon/water/deep_water_murky"],
           ("#0a0812", "#6a6088"), ("#0a0810", "#8a80a8")),
    "hub": (["dungeon/floor/marble_floor_1", "dungeon/floor/marble_floor_2", "dungeon/floor/marble_floor_3", "dungeon/floor/marble_floor_4"],
            ["dungeon/wall/church_0", "dungeon/wall/church_1", "dungeon/wall/church_2", "dungeon/wall/church_3"],
            ["dungeon/water/shallow_water", "dungeon/water/shallow_water_2"],
            ("#0e0c12", "#8a8090"), ("#100e14", "#a89cac")),
}

# índice dos tiles no tileset (o jogo lê estes números)
TILE_INDEX = {"floor": [0, 1, 2, 3], "floor_shadow": [4, 5], "wall_top": 6, "wall_face": [7, 8], "void": 9,
              "liquid": [10, 11], "decal_bones": 12, "decal_blood": 13, "sigil": 14, "wall_top_edge": 15}


def wall_face(w: Arr) -> Arr:
    f = darken(w, 0.82)
    h = f.shape[0]
    for y in range(h):
        k = 1.0
        if y < 3:
            k = 1.35  # beiral iluminado
        elif y > h - 6:
            k = 0.55 + 0.08 * (h - 1 - y)
        f[y, :, :3] = np.clip(f[y, :, :3].astype(np.float32) * k, 0, 255)
    f[0, :, :3] = np.clip(f[0, :, :3].astype(np.float32) * 1.3 + 20, 0, 255)
    return f


def wall_top(w: Arr) -> Arr:
    t = darken(w, 0.38)
    return t


def floor_shadow(f: Arr) -> Arr:
    s = f.copy()
    for y in range(12):
        k = 0.35 + 0.65 * (y / 12)
        s[y, :, :3] = np.clip(s[y, :, :3].astype(np.float32) * k, 0, 255)
    return s


def build_tilesets(m: Manifest) -> None:
    for fid, (floors, walls, liquids, ftint, wtint) in FLOORS.items():
        fl = [tint_map(load(p), *ftint, keep_sat=0.35) for p in floors]
        wl = [tint_map(load(p), *wtint, keep_sat=0.35) for p in walls]
        lq = [load(p) for p in liquids]
        if fid == "f3":
            lq = [tint_map(x, "#05020c", "#7a4aff", keep_sat=0.2) for x in lq]
            lq[1] = recolor_hsv(lq[1], dh=0.03, vm=1.2)
        if fid == "f1":
            lq = [tint_map(x, "#040a10", "#5aa0b0", keep_sat=0.5) for x in lq]
        void = blank(T, T)
        void[..., :3] = hexrgb("#07060b")
        void[..., 3] = 255
        for (x, y) in [(5, 7), (21, 3), (27, 22), (11, 26), (16, 15)]:
            void[y, x, :3] = hexrgb("#2a2440")
        bones = tint_map(load("dungeon/floor/green_bones_1"), "#0c0a10", "#c8c0b0", keep_sat=0.0)
        bones = stack(fl[0], bones)
        blood = stack(fl[1], recolor_hsv(load("dungeon/floor/cobble_blood_5_new"), vm=0.75))
        sig = stack(fl[2], tint_map(load("dungeon/floor/sigil_circle"), "#2a0606", "#d9480f", keep_sat=0.0))
        tiles = [fl[0], fl[1], fl[2], fl[3], floor_shadow(fl[0]), floor_shadow(fl[1]), wall_top(wl[0]),
                 wall_face(wl[0]), wall_face(wl[1]), void, lq[0], lq[1], bones, blood, sig, wall_top(wl[2])]
        # bordas dos tiles de topo de parede com linha escura para ler como volume
        for i in (6, 15):
            tiles[i][-2:, :, :3] = hexrgb("#07060b")
        img = blank(T * 8, T * 2)
        for i, t in enumerate(tiles):
            paste(img, t, (i % 8) * T, (i // 8) * T)
        m.image(f"tiles_{fid}", img, folder="tiles")


# ------------------------------------------------------------------ adereços

def misc_scenery() -> tuple[Arr, list[tuple[int, int, int, int]]]:
    a = np.array(Image.open(CACHE / "misc_scenery" / "misc_scenery.png").convert("RGBA"))
    return a, components(a, 10)


def cut(a: Arr, box: tuple[int, int, int, int]) -> Arr:
    x0, y0, x1, y1 = box
    return a[y0:y1, x0:x1].copy()


def pillar(wall: Arr) -> Arr:
    """Coluna 32x64 feita com a textura de pedra + sombreamento cilíndrico."""
    col = blank(32, 64)
    shaft = np.concatenate([wall, wall], axis=0)
    for y in range(64):
        for x in range(4, 28):
            t = (x - 4) / 23
            k = 0.55 + 0.75 * math.sin(math.pi * (0.15 + 0.7 * t)) - 0.25 * t
            col[y, x, :3] = np.clip(shaft[y, x, :3].astype(np.float32) * k, 0, 255)
            col[y, x, 3] = 255
    # capitel e base
    for y, (x0, x1, k) in {0: (2, 30, 1.2), 1: (2, 30, 1.0), 2: (3, 29, 0.8), 3: (3, 29, 0.6),
                           60: (3, 29, 0.9), 61: (2, 30, 1.0), 62: (2, 30, 0.8), 63: (1, 31, 0.6)}.items():
        for x in range(x0, x1):
            col[y, x, :3] = np.clip(wall[y % 32, x, :3].astype(np.float32) * k + 10, 0, 255)
            col[y, x, 3] = 255
    return with_outline(col, "#07060b")[:, :]


def gallows_bell() -> Arr:
    pal = {"K": "#120a04", "b": "#3a2410", "n": "#6a4424", "N": "#8a6034"}
    frame = grid([
        "KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK",
        "KNNNNNNNNNNNNNNNNNNNNNNNNNNNNNNK",
        "KnnnnnnnnnnnnnnnnnnnnnnnnnnnnnnK",
        "KKKKbKKKKKKKKKKKKKKKKKKKKKKbKKKK",
        "...KnK.....................KnK..",
        "...KnK.....................KnK..",
        "...KnK.....................KnK..",
        "...KnK.....................KnK..",
    ], pal)
    out = blank(32, 48)
    paste(out, frame, 0, 0)
    for y in range(8, 48):
        out[y, 3:6] = (*hexrgb("#120a04"), 255)
        out[y, 4] = (*hexrgb("#6a4424"), 255)
        out[y, 26:29] = (*hexrgb("#120a04"), 255)
        out[y, 27] = (*hexrgb("#6a4424"), 255)
    return out


def build_props(m: Manifest) -> None:
    sc, boxes = misc_scenery()
    pick = lambda i: crop_alpha(cut(sc, boxes[i]))  # noqa: E731

    # tocha de parede (4 quadros do DCSS)
    m.sheet("p_torch", [load(f"dungeon/wall/torches/torch_{i}") for i in range(1, 5)], {"burn": (0, 3, 9, -1)})
    # braseiro: altar com chamas (8 quadros) + apagado
    br = [load(f"dungeon/altars/altar_makhleb_flame_{i}") for i in range(1, 9)]
    off = tint_map(load("dungeon/altars/altar_base"), "#0a0808", "#7a6e6a")
    m.sheet("p_brazier", br + [off], {"burn": (0, 7, 10, -1), "off": (8, 8, 1, 0)})
    # sarcófago (fechado / abrindo / aberto)
    closed = load("dungeon/vaults/sarcophagus_sealed")
    opened = load("dungeon/sarcophagus_open")
    mid = stack(opened, shift(closed, 0, -3))
    m.sheet("p_sarc", [closed, mid, opened], {"open": (0, 2, 8, 0)})
    # baú
    m.sheet("p_chest", [load("dungeon/chest_2_closed"), load("dungeon/chest_2_open")], {"open": (0, 1, 6, 0)})
    # caixote destrutível
    crate = load("dungeon/large_box")
    m.sheet("p_crate", [crate] + dissolve_frames(crate, 5, ember="#b07f2a", ash="#3a2410"), {"break": (1, 5, 16, 0)})
    # portão (fechado → aberto)
    gc, go = load("dungeon/doors/gate_closed_middle"), load("dungeon/doors/gate_open_middle")
    half = stack(go, shift(gc, 0, -12))
    m.sheet("p_gate", [gc, stack(go, shift(gc, 0, -6)), half, stack(go, shift(gc, 0, -20)), go], {"open": (0, 4, 12, 0)})
    # escada de saída do andar
    m.image("p_stairs", load("dungeon/gateways/enter_crypt"), folder="sprites")
    # estátuas, colunas, altares
    m.image("p_statue_angel", load("dungeon/statues/statue_angel"), folder="sprites")
    m.image("p_statue_wraith", load("dungeon/statues/statue_wraith"), folder="sprites")
    m.image("p_column_broken", load("dungeon/statues/crumbled_column"), folder="sprites")
    m.image("p_pillar_f1", pillar(tint_map(load("dungeon/wall/catacombs_0"), "#0e1016", "#9aa2b0", keep_sat=0.35)), folder="sprites")
    m.image("p_pillar_f2", pillar(tint_map(load("dungeon/wall/brick_dark_0"), "#100808", "#a88070", keep_sat=0.35)), folder="sprites")
    m.image("p_pillar_f3", pillar(tint_map(load("dungeon/wall/stone_black_marked_0"), "#0a0810", "#8a80a8", keep_sat=0.35)), folder="sprites")
    m.image("p_pillar_hub", pillar(tint_map(load("dungeon/wall/church_0"), "#100e14", "#a89cac", keep_sat=0.35)), folder="sprites")
    m.image("p_altar_blood", load("dungeon/altars/altar_yredelemnul"), folder="sprites")
    m.sheet("p_fountain", [load("dungeon/blood_fountain"), load("dungeon/blood_fountain_2")], {"flow": (0, 1, 3, -1)})
    m.image("p_shop", load("dungeon/shops/shop_general"), folder="sprites")
    # sino do objetivo pendurado
    m.image("p_gallows", gallows_bell(), folder="sprites")
    # cenário escuro (Ettingrinder)
    m.image("p_cage", pick(3), folder="sprites")
    m.image("p_candelabra", pick(8), folder="sprites")
    m.image("p_candles", pick(35), folder="sprites")
    m.image("p_candle2", pick(36), folder="sprites")
    m.image("p_chain_a", pick(5), folder="sprites")
    m.image("p_chain_b", pick(6), folder="sprites")
    m.image("p_skullpike_a", pick(21), folder="sprites")
    m.image("p_skullpike_b", pick(25), folder="sprites")
    m.image("p_gargoyle_a", pick(18), folder="sprites")
    m.image("p_gargoyle_b", pick(30), folder="sprites")
    m.image("p_mushroom", pick(28), folder="sprites")
    m.image("p_blood_pool", pick(19), folder="sprites")
    m.image("p_pike", pick(2), folder="sprites")
    m.image("p_noose", pick(4), folder="sprites")
