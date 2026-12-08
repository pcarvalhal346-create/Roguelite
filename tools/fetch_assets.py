"""Baixa os pacotes de assets de licença livre usados pelo jogo para assets/vendor/_cache.

Uso: python3 -I tools/fetch_assets.py

Todos os pacotes vêm do OpenGameArt.org. As licenças estão listadas em PACKS e em CREDITS.md.
Se a pasta assets/source/ tiver pacotes do usuário, o build_assets.py os usa com prioridade.
"""
from __future__ import annotations

import json
import pathlib
import sys
import urllib.parse
import urllib.request
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
CACHE = ROOT / "assets" / "vendor" / "_cache"
OGA = "https://opengameart.org/sites/default/files/"

# id: (arquivos, autor, licença, página)
PACKS: dict[str, dict] = {
    "dcss": {
        "files": ["Dungeon Crawl Stone Soup Full_0.zip"],
        "author": "Dungeon Crawl Stone Soup tile artists (medicinestorm et al.)",
        "license": "CC0",
        "page": "https://opengameart.org/content/dungeon-crawl-32x32-tiles",
    },
    "m484_explosions": {
        "files": ["M484ExplosionSet1.png"],
        "author": "Master484",
        "license": "CC0",
        "page": "https://opengameart.org/content/explosion-set-1-m484-games",
    },
    "misc_scenery": {
        "files": ["misc_scenery.png"],
        "author": "Ettingrinder",
        "license": "CC0",
        "page": "https://opengameart.org/content/misc-dark-fantasy-scenery-sprites",
    },
    "kenney_rpg_sfx": {
        "files": ["RPGsounds_Kenney.zip"],
        "author": "Kenney (kenney.nl)",
        "license": "CC0",
        "page": "https://opengameart.org/content/50-rpg-sound-effects",
    },
    "kenney_interface": {
        "files": ["kenney_interfaceSounds.zip"],
        "author": "Kenney (kenney.nl)",
        "license": "CC0",
        "page": "https://opengameart.org/content/interface-sounds",
    },
    "rubberduck_rpg": {
        "files": ["80-CC0-RPG-SFX_0.zip"],
        "author": "rubberduck",
        "license": "CC0",
        "page": "https://opengameart.org/content/80-cc0-rpg-sfx",
    },
    "rubberduck_100": {
        "files": ["100-CC0-SFX_0.zip"],
        "author": "rubberduck",
        "license": "CC0",
        "page": "https://opengameart.org/content/100-cc0-sfx",
    },
    "rubberduck_hits": {
        "files": ["sfx_breaking_and_falling.zip"],
        "author": "rubberduck",
        "license": "CC0",
        "page": "https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx",
    },
    "magic_spell_sfx": {
        "files": ["magical_1_0.ogg", "magical_2.ogg", "magical_3.ogg", "magical_4.ogg", "magical_5.ogg", "magical_6_0.ogg"],
        "author": "jaggedstone",
        "license": "CC0",
        "page": "https://opengameart.org/content/magic-spell-sfx",
    },
    "metal_dings": {
        "files": ["ding_-_starninjas.zip"],
        "author": "StarNinjas",
        "license": "CC0",
        "page": "https://opengameart.org/content/4-metal-dingsrings",
    },
    "bell_dings": {
        "files": ["bell_ding1.wav", "bell_ding2.wav", "bell_ding3.wav", "bell_ding4.wav"],
        "author": "pwl",
        "license": "CC0",
        "page": "https://opengameart.org/content/bell-dingschimes",
    },
    "dungeon_ambience": {
        "files": ["dungeon002_0.ogg"],
        "author": "yd",
        "license": "CC0",
        "page": "https://opengameart.org/content/dungeon-ambience",
    },
    "dark_cavern": {
        "files": ["dark_cavern_ambient_001.ogg", "dark_cavern_ambient_002.ogg"],
        "author": "Paul Wortmann",
        "license": "CC0",
        "page": "https://opengameart.org/content/dark-cavern-ambient",
    },
    "evil_temple": {
        "files": ["evil_temple.ogg"],
        "author": "haeldb",
        "license": "CC0 (dual OGA-BY 3.0)",
        "page": "https://opengameart.org/content/evil-temple-ambiance-loop",
    },
    "dark_ambiences": {
        "files": ["dark_ambiences.zip"],
        "author": "ogrebane",
        "license": "CC0",
        "page": "https://opengameart.org/content/dark-ambiences",
    },
    "cathedral": {
        "files": ["cathedral.wav"],
        "author": "umplix",
        "license": "CC0",
        "page": "https://opengameart.org/content/cathedral-0",
    },
    "victory_fanfare": {
        "files": ["fanfare1_0.ogg"],
        "author": "aroachifoundonmypillow",
        "license": "CC0",
        "page": "https://opengameart.org/content/victory-fanfare",
    },
    "eternal_sleep": {
        "files": ["10_eternal_sleep.flac"],
        "author": "The Oracle",
        "license": "CC0",
        "page": "https://opengameart.org/content/eternal-sleep",
    },
    "boss_metal": {
        "files": ["boss_battle_%232_metal_pack.zip"],
        "author": "nene",
        "license": "CC0",
        "page": "https://opengameart.org/content/boss-battle-2-symphonic-metal",
    },
    "creepy_chanting": {
        "files": ["Creepychanting.zip"],
        "author": "OwlishMedia",
        "license": "CC0",
        "page": "https://opengameart.org/content/creepy-incoherent-chanting",
    },
}


def fetch(pack_id: str, pack: dict) -> None:
    dest = CACHE / pack_id
    marker = dest / ".done"
    if marker.exists():
        return
    dest.mkdir(parents=True, exist_ok=True)
    for name in pack["files"]:
        url = OGA + (name if "%" in name else urllib.parse.quote(name))
        local = dest / urllib.parse.unquote(name)
        print(f"  baixando {url}")
        with urllib.request.urlopen(url, timeout=180) as r:
            local.write_bytes(r.read())
        if local.suffix == ".zip":
            with zipfile.ZipFile(local) as z:
                for info in z.infolist():
                    target = (dest / info.filename).resolve()
                    if not str(target).startswith(str(dest.resolve())):
                        raise RuntimeError(f"caminho inseguro no zip: {info.filename}")
                z.extractall(dest)
            local.unlink()
    (dest / "pack.json").write_text(json.dumps({k: v for k, v in pack.items() if k != "files"}, indent=2))
    marker.write_text("ok")


def main() -> int:
    CACHE.mkdir(parents=True, exist_ok=True)
    for pid, pack in PACKS.items():
        print(f"[{pid}] {pack['license']} — {pack['author']}")
        fetch(pid, pack)
    print("ok")
    return 0


if __name__ == "__main__":
    sys.exit(main())
