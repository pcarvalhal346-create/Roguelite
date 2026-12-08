"""Pipeline completo: baixa pacotes livres (se faltarem) e gera public/assets + manifest.json + CREDITS.md.

Uso: npm run assets   (equivale a: python3 -I tools/build_all.py)
"""
from __future__ import annotations

import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "art"))
sys.path.insert(0, str(ROOT / "fonts"))
sys.path.insert(0, str(ROOT / "audio"))
sys.path.insert(0, str(ROOT))

import fetch_assets  # noqa: E402
from common import Manifest  # noqa: E402
import sprites, world, vfx, ui  # noqa: E402,E401
import build_fonts  # noqa: E402
import build_audio  # noqa: E402


def credits() -> None:
    lines = ["# Créditos e licenças", "",
             "Todo o código, design, salas e textos são originais deste projeto.",
             "Arte, som e fontes vêm dos pacotes de licença livre abaixo, baixados por `tools/fetch_assets.py`",
             "e transformados (recorte, recolor para a paleta, quadros de animação, flipbooks, mixagem) por `tools/`.", "",
             "## Arte e áudio (OpenGameArt.org)", "", "| Pacote | Autor | Licença | Fonte |", "|---|---|---|---|"]
    for pid, p in fetch_assets.PACKS.items():
        lines.append(f"| {pid} | {p['author']} | {p['license']} | {p['page']} |")
    lines += ["", "## Fontes (Google Fonts via @fontsource)", "",
              "| Fonte | Autor | Licença |", "|---|---|---|",
              "| Pixelify Sans | Stefie Justprince | SIL Open Font License 1.1 |",
              "| Jacquarda Bastarda 9 | Christian Thalmann | SIL Open Font License 1.1 |", "",
              "## Bibliotecas", "", "- Phaser 4 — MIT — https://phaser.io",
              "- Capacitor — MIT — https://capacitorjs.com", "",
              "Pixel art adicional feita à mão para este projeto (sino de bronze, pá, sineta, chama de tocha, corrente,",
              "gota de cera, crânio espectral, espinhos de osso, molduras e ícones de interface): domínio público (CC0).", ""]
    (ROOT.parent / "CREDITS.md").write_text("\n".join(lines), encoding="utf-8")


def main() -> int:
    fetch_assets.main()
    m = Manifest()
    print("sprites..."); sprites.build_all(m)
    print("mundo..."); world.build_tilesets(m); world.build_props(m)
    print("vfx..."); vfx.build_vfx(m)
    print("ui..."); ui.build_ui(m)
    print("fontes..."); build_fonts.build_fonts(m)
    print("áudio..."); build_audio.build_audio(m)
    m.write()
    credits()
    print(f"ok: {len(m.sheets)} sheets, {len(m.images)} imagens, {len(m.audio)} sons, {len(m.fonts)} fontes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
