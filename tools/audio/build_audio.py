"""Converte e trata os sons livres (OpenGameArt, CC0) em .ogg + .mp3 para o jogo.

Cada entrada: chave -> (arquivo de origem relativo ao cache, filtros ffmpeg, música?)
Filtros: corte, fade, troca de tom (asetrate), eco/reverb (aecho) e normalização.
"""
from __future__ import annotations

import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "art"))
from common import CACHE, OUT, Manifest  # noqa: E402

RD = "rubberduck_rpg"
R1 = "rubberduck_100"
RH = "rubberduck_hits"
KR = "kenney_rpg_sfx/OGG"
KI = "kenney_interface/Audio"

PITCH = lambda k: f"asetrate=44100*{k},aresample=44100"  # noqa: E731
REVERB = "aecho=0.8:0.7:90|180|320:0.45|0.3|0.2"
BIG_REVERB = "aecho=0.8:0.8:120|260|480|800:0.5|0.38|0.26|0.16"

SFX: dict[str, tuple[str, str]] = {
    # Badalada e sinos
    "badalada": (f"{R1}/gong_01.ogg", f"{PITCH(0.62)},{BIG_REVERB},afade=t=out:st=2.4:d=0.8,atrim=0:3.2"),
    "badalada_hi": (f"{R1}/bell_01.ogg", f"{PITCH(0.8)},{REVERB}"),
    "bell_ring": ("bell_dings/bell_ding2.wav", REVERB),
    "bell_done": ("bell_dings/bell_ding4.wav", REVERB),
    "boss_bell": (f"{R1}/gong_02.ogg", f"{PITCH(0.45)},{BIG_REVERB}"),
    # ataques do jogador
    "sk_lance": ("magic_spell_sfx/magical_1_0.ogg", f"{PITCH(1.25)},atrim=0:0.5,afade=t=out:st=0.3:d=0.2"),
    "sk_scythe": (f"{KR}/knifeSlice.ogg", PITCH(0.85)),
    "sk_note": ("metal_dings/ding.2.ogg", f"{PITCH(1.1)},atrim=0:0.6,afade=t=out:st=0.4:d=0.2"),
    "sk_shovel": (f"{KR}/chop.ogg", PITCH(0.9)),
    "sk_chain": (f"{RD}/chain_02.ogg", ""),
    "sk_spikes": (f"{RH}/bfh1_rock_breaking_01.ogg", PITCH(1.2)),
    "sk_coldflame": (f"{RD}/spell_fire_01.ogg", PITCH(1.3)),
    "sk_legion": (f"{RD}/creature_misc_03.ogg", PITCH(0.8)),
    "sk_wax": (f"{R1}/plop_01.ogg", PITCH(0.8)),
    "sk_lightning": ("magic_spell_sfx/magical_5.ogg", "atrim=0:0.8,afade=t=out:st=0.6:d=0.2"),
    "sk_skulls": (f"{RD}/creature_misc_06.ogg", PITCH(1.3)),
    "sk_incense": (f"{RD}/spell_02.ogg", PITCH(0.9)),
    "ult": ("magic_spell_sfx/magical_3.ogg", REVERB),
    # impactos e mortes
    "hit_flesh": (f"{RH}/bfh1_hit_01.ogg", "atrim=0:0.35"),
    "hit_bone": (f"{RH}/bfh1_wood_hit_01.ogg", "atrim=0:0.35"),
    "hit_metal": (f"{RH}/bfh1_metal_hit_01.ogg", "atrim=0:0.4"),
    "crit": (f"{RH}/bfh1_hit_06.ogg", PITCH(0.85)),
    "enemy_die": (f"{RD}/creature_die_01.ogg", ""),
    "enemy_die2": (f"{RD}/creature_hurt_01.ogg", PITCH(0.8)),
    "elite_die": (f"{RD}/creature_roar_02.ogg", PITCH(0.9)),
    "player_hurt": (f"{RD}/creature_hurt_02.ogg", PITCH(1.1)),
    "player_die": (f"{RD}/creature_roar_03.ogg", f"{PITCH(0.7)},{REVERB}"),
    "explosion": (f"{R1}/explosion.ogg", ""),
    "fireball": (f"{RD}/spell_fire_04.ogg", ""),
    "firezone": (f"{RD}/spell_fire_06.ogg", PITCH(0.8)),
    "boss_roar": (f"{RD}/creature_roar_01.ogg", f"{PITCH(0.75)},{REVERB}"),
    "telegraph": (f"{KI}/tick_002.ogg", PITCH(0.7)),
    "crate_break": (f"{RH}/bfh1_wood_breaking_01.ogg", ""),
    # movimento
    "dash": (f"{KR}/cloth3.ogg", PITCH(1.2)),
    "step": (f"{KR}/footstep03.ogg", "volume=0.6"),
    # coleta e progressão
    "xp": (f"{KI}/glass_001.ogg", "atrim=0:0.25"),
    "coin": (f"{RD}/item_coins_01.ogg", ""),
    "levelup": ("bell_dings/bell_ding3.wav", REVERB),
    "heal": ("magic_spell_sfx/magical_6_0.ogg", "atrim=0:1.2,afade=t=out:st=0.9:d=0.3"),
    "potion": (f"{KR}/metalPot1.ogg", ""),
    "relic": (f"{RD}/item_gem_01.ogg", REVERB),
    "chest": (f"{R1}/wooded_box_open.ogg", ""),
    "door": (f"{RD}/lock_02.ogg", ""),
    "gate": (f"{KR}/doorOpen_2.ogg", PITCH(0.7)),
    "sarc": (f"{RH}/bfh1_rock_falling_03.ogg", PITCH(0.8)),
    "brazier_out": (f"{RD}/spell_fire_05.ogg", PITCH(0.6)),
    "heartbeat": (f"{RH}/bfh1_hit_10.ogg", f"{PITCH(0.5)},lowpass=f=400,atrim=0:0.4"),
    # interface
    "ui_click": (f"{KI}/click_002.ogg", ""),
    "ui_select": (f"{KI}/select_002.ogg", ""),
    "ui_confirm": (f"{KI}/confirmation_002.ogg", ""),
    "ui_back": (f"{KI}/back_002.ogg", ""),
    "ui_error": (f"{KI}/error_004.ogg", ""),
    "ui_card": (f"{KR}/bookFlip2.ogg", ""),
    "ui_open": (f"{KR}/bookOpen.ogg", ""),
}

MUSIC: dict[str, tuple[str, str]] = {
    "mus_menu": ("cathedral/cathedral.wav", "afade=t=in:d=2"),
    "mus_hub": ("dark_ambiences/dark_ambiences/ambience-2.wav", "volume=1.4"),
    "mus_f1": ("dark_cavern/dark_cavern_ambient_001.ogg", ""),
    "mus_f2": ("evil_temple/evil_temple.ogg", ""),
    "mus_f3": ("dungeon_ambience/dungeon002_0.ogg", "atrim=0:140,afade=t=out:st=135:d=5"),
    "mus_boss": ("boss_metal/boss_battle_#2_metal_loop.wav", ""),
    "mus_victory": ("victory_fanfare/fanfare1_0.ogg", ""),
    "mus_defeat": ("eternal_sleep/10_eternal_sleep.flac", "atrim=0:48,afade=t=in:d=2,afade=t=out:st=42:d=6"),
    "amb_chant": ("creepy_chanting/chant8.wav", "volume=0.8"),
}


def run(src: pathlib.Path, filters: str, out_base: pathlib.Path, music: bool) -> list[str]:
    out_base.parent.mkdir(parents=True, exist_ok=True)
    af = (filters + "," if filters else "") + ("loudnorm=I=-18:TP=-2" if music else "loudnorm=I=-16:TP=-1.5")
    outs = []
    for ext, codec in (("ogg", ["-c:a", "libvorbis", "-q:a", "3" if music else "4"]),
                       ("mp3", ["-c:a", "libmp3lame", "-b:a", "112k" if music else "96k"])):
        dst = out_base.with_suffix("." + ext)
        if not dst.exists() or dst.stat().st_mtime < src.stat().st_mtime:
            cmd = ["ffmpeg", "-y", "-v", "error", "-i", str(src), "-af", af, "-ar", "44100",
                   "-ac", "2" if music else "1", *codec, str(dst)]
            subprocess.run(cmd, check=True)
        outs.append(f"assets/audio/{out_base.parent.name}/{dst.name}")
    return outs


def build_audio(m: Manifest) -> None:
    for key, (rel, flt) in SFX.items():
        m.audio[key] = run(CACHE / rel, flt, OUT / "audio" / "sfx" / key, False)
    for key, (rel, flt) in MUSIC.items():
        m.audio[key] = run(CACHE / rel, flt, OUT / "audio" / "music" / key, True)


if __name__ == "__main__":
    mm = Manifest()
    build_audio(mm)
    print(len(mm.audio))
