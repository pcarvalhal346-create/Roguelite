"""
Os sons de Lucius: um por golpe de cada arma, e os de cada habilidade. São de um relojoeiro, não de um feiticeiro:

  o tique      um relógio a sério, em tudo o que ele faz
  a lâmina     ferro afinado pela música, em ré menor
  o vidro      o tempo: parte-se, cola-se, canta
  ao contrário o que se desfaz ouve-se de trás para a frente

    npm pack @fastmotion/sfx@0.7.0 && tar -xzf fastmotion-sfx-0.7.0.tgz
    apt-get download sonic-pi-samples && dpkg-deb -x sonic-pi-samples_*.deb pi
    git clone --depth 1 https://github.com/facebookincubator/Meta-open-sound
    VSCO=<VSCO-2-CE> SONICPI=pi/usr/share/sonic-pi/samples OCULUS=Meta-open-sound/corpora/oculus-audio-pack/ogg \\
        python3 tools/audio/lucius.py package/sounds [som…]
"""
import os
import pathlib
import sys

import numpy as np

import foley
import score
from common import RATE, band, level, load, save
from foley import CHURCH, CLASH, CYMBAL, DRUM, GLASS, JUNK, METAL, STEEL, air, bend, curve, effort, exhale, grains, instrument, ramp, recorded, ring, shape

PI = pathlib.Path(os.environ.get('SONICPI', '.'))
OCULUS = pathlib.Path(os.environ.get('OCULUS', '.'))
D3, A3, D4, F4, A4, D5, F5, A5, C6, D6, E6, F6, G6, A6, D7 = (440 * 2 ** (n / 12) for n in (-19, -12, -7, -4, 0, 5, 8, 12, 15, 17, 19, 20, 22, 24, 29))


# ── De onde vem ────────────────────────────────────────────────────────

def cut(x, rate=1.0, low=0.0, high=RATE / 2, reverse=False, start=0.0, length=None, decay=None):
    """Um bocado de uma gravação, a apagar-se no fim. `rate` pode mudar pelo caminho: (do princípio, ao fim)."""
    if length and not reverse and not decay:
        x = x[int(start * RATE):][:int(length * RATE * (1 if isinstance(rate, tuple) else max(1, rate)))]
        start, length = 0, None
        x = x * fading(len(x))
    if start or length: x = x[int(start * RATE):][:int(length * RATE) if length else None]
    if isinstance(rate, tuple): x = glide(x, *rate)
    elif rate != 1: x = bend(x, rate)
    if low or high < RATE / 2: x = band(x, low, high)
    if reverse: x = x[::-1]
    x = x * np.minimum(1, np.minimum(np.linspace(0, len(x) / RATE / .002, len(x)), np.linspace(len(x) / RATE / .03, 0, len(x))))
    return shape(x, 0, 0, decay) if decay else x


def fading(n, share=.45):
    """Um fim que não se nota."""
    return np.sin(np.clip(np.linspace(1 / share, 0, n), 0, 1) * np.pi / 2) ** 2


def peak(x, at):
    """Corta o princípio de uma lufada para ela ir no máximo ao instante `at`: o ar chega antes do ferro."""
    size = int(.02 * RATE)
    top = int(np.argmax(np.convolve(x ** 2, np.ones(size), 'same'))) - int(at * RATE)
    if top < 0: return np.pad(x, (-top, 0))
    x = x[top:]
    n = min(len(x), int(at * RATE * .8))
    return np.concatenate([x[:n] * np.linspace(0, 1, n) ** 1.5, x[n:]])


cache = {}


def raw(path):
    if path not in cache: cache[path] = load(path)[0]
    return cache[path]


def kit(name, rate=1.0, *a, **more): return cut(raw(next(foley.KIT.glob(f'*/{name}.flac'))), rate, *a, **more)
def pi(name, rate=1.0, *a, **more): return cut(raw(PI / f'{name}.flac'), rate, *a, **more)
def oculus(name, rate=1.0, *a, **more): return cut(raw(next(OCULUS.glob(f'*_{name}.ogg'))), rate, *a, **more)


def tick(rate=1.0, low=300, length=.2):
    """O relógio a sério: um passo do escape…"""
    return oculus('ClockCreepy_OS_01', rate, low, start=1.685, length=length * rate, decay=length)


def tock(rate=1.0, low=200, length=.24):
    """…e o outro, mais fundo e com dois dentes."""
    return oculus('ClockCreepy_OS_01', rate, low, start=1.115, length=length * rate, decay=length)


def blade(freq, length=.5, low=900, other=False):
    """Uma lâmina a sério, afinada: a gravação canta em 1706 Hz, ou em 1356 a outra."""
    return oculus('Sword_OS_02' if other else 'Sword_OS_01', freq / (1356 if other else 1706), low, decay=length)


def sung(length, start=3.0):
    """Copos que cantam ao longe, em ré e lá: a terceira nota deles não é deste mundo, e fica de fora."""
    x = pi('ambi_glass_hum', 4 / 3, 90, 560, start=start, length=length * 4 / 3)
    return x * np.sin(np.linspace(0, np.pi, len(x))) ** .7


def swing(i, rate=1.0, small=False): return oculus(f'Whoosh{"Small" if small else "Medium"}_OS_0{i % 3 + 1}', rate, 150)


# ── O que se lhe faz ───────────────────────────────────────────────────

def glide(x, a, b):
    """A fita a mudar de velocidade: de `a` a `b`. Perto de zero, para."""
    at, out, n = 0.0, [], len(x)
    # A velocidade depende de onde vai a fita.
    steps = np.cumsum(1 / np.maximum(.04, a + (b - a) * np.arange(n) / n))
    return np.interp(np.arange(0, steps[-1]), steps, x)


def stretch(x, factor, size=2048):
    """Estica o tempo sem mexer no tom: um segundo que não acaba."""
    hop = size // 8
    window = np.hanning(size)
    x = np.pad(x, (size, size * 2))
    steps = np.arange(0, len(x) - size - hop, hop / factor).astype(int)
    out, weight = np.zeros(len(steps) * hop + size), np.zeros(len(steps) * hop + size)
    phase = np.angle(np.fft.rfft(window * x[steps[0]:steps[0] + size]))
    for k, at in enumerate(steps):
        a, b = np.fft.rfft(window * x[at:at + size]), np.fft.rfft(window * x[at + hop:at + hop + size])
        out[k * hop:k * hop + size] += window * np.fft.irfft(np.abs(b) * np.exp(1j * phase), size)
        weight[k * hop:k * hop + size] += window ** 2
        phase = phase + np.angle(b) - np.angle(a)
    return out / np.maximum(weight, .1)


def hall(x, length=.8, wet=.25, low=500, high=9000, up=0.0):
    """Uma sala de vidro à volta. `up`: quanto da sala volta uma oitava acima, que é o que faz soar a magia."""
    x = np.atleast_2d(x)
    if len(x) == 1: x = np.vstack([x, x])
    n = int(length * RATE)
    size = 1 << int(np.ceil(np.log2(x.shape[1] + 2 * n)))
    source = x + up * np.vstack([bend(np.pad(c, (0, len(c))), 2)[:len(c)] for c in x]) if up else x
    room = band(foley.rng.standard_normal((2, n)), low, high) * 10 ** (-3 * np.arange(n) / n) * np.minimum(1, np.arange(n) / (.012 * RATE))
    tail = np.fft.irfft(np.fft.rfft(source, size) * np.fft.rfft(room, size), size)[:, :x.shape[1] + n]
    out = np.pad(x, ((0, 0), (0, n)))
    return out + tail / (np.abs(tail).max() + 1e-9) * np.abs(x).max() * wet


def stage(*layers):
    """[(som, volume, instante, lado), …] em estéreo. O lado vai de -1 a 1, e pode andar: (de, para)."""
    layers = [((*layer, 0, 0)[:4]) for layer in layers]
    out = np.zeros((2, max(np.atleast_2d(x).shape[1] + int(at * RATE) for x, _, at, _ in layers)))
    for x, gain, at, side in layers:
        x = np.atleast_2d(x)
        n, at = x.shape[1], int(at * RATE)
        where = (np.linspace(*side, n) if isinstance(side, tuple) else side) if not callable(side) else side(np.arange(n) / RATE)
        turn = (np.clip(where, -1, 1) + 1) * np.pi / 4
        out[:, at:at + n] += np.vstack([x[0] * np.cos(turn), x[-1] * np.sin(turn)]) * 2 ** .5 * gain / (np.abs(x).max() + 1e-9)
    return out


def warm(x, push=1.6):
    """Um pouco de fita: junta as camadas e dá corpo ao embate."""
    return np.tanh(x / np.abs(x).max() * push) / np.tanh(push)


def lap(turns=1, length=1.0, wide=.85): return lambda t: wide * np.sin(2 * np.pi * turns * t / length)
def glass(freq, length=.4, attack=.001): return ring(freq, GLASS, length, attack)
def play(program, notes, length=1.0, strong=95, spread=0.0):
    x = instrument(program, notes, length, strong, spread=spread)
    return x * fading(len(x), .6)


SOUNDS = {}


def sound(volume, takes=1, bitrate='96k'):
    def add(make):
        name = make.__name__.replace('_', '-')
        for i in range(takes): SOUNDS[f'{name}-{i + 1}' if takes > 1 else name] = (make, i, volume, bitrate)
        return make
    return add


# ── Hour Hand: a hora. Tique, taque, e ao terceiro bate ───────────────────────────────

@sound(-20.5, 2)
def hora_tique(i):
    k = [1, 1.06][i]
    return hall(stage((swing(i, .95 * k), 1, 0, (.4, -.3)), (kit('whoosh-fast-soft', 1.3 * k, 500, length=.24), .55, 0, (.4, -.3)),
                      (tick(1.15 * k), .9, .07), (blade(D6, .6), .46, .08, -.15), (glass(D6 * 2, .4), .13, .085, .25)), .45, .12)


@sound(-20.5, 2)
def hora_taque(i):
    k = [1, .95][i]
    return hall(stage((swing(i + 1, .78 * k), 1, 0, (-.4, .3)), (kit('whoosh-fast-soft', 1.02 * k, 350, length=.28), .55, 0, (-.4, .3)),
                      (tock(.9 * k), 1, .07), (blade(A5, .7, 600, True), .48, .08, .15), (glass(A5, .45), .15, .085, -.25)), .45, .12)


@sound(-16.5, 2)
def hora_bate(i):
    k = [1, .94][i]
    return hall(stage((oculus('SwordScrape_OS_01', 1.5 * k, 900, start=.14, length=.36), .28, 0, .3), (peak(kit('whoosh-slow-hard', 1.35 * k, 120), .075), 1, 0, (.6, -.6)),
                      (warm(foley.mix((kit('impact-heavy-hard', .92 * k, 45), 1), (recorded(f'{DRUM}_v5_rr2_Sum', 1.3, length=.5), .7))), .85, .085),
                      (ring(D4, CHURCH, 1.2), .5, .09), (recorded('Percussion/TB_hit_C4_v4_rr1', 1.122, length=1), .3, .09, -.2),
                      (blade(D6, .7, 700), .4, .08, .15), (tock(.7), .5, .085)), .9, .16, up=.3)


# ── Twin Hands: os dois ponteiros. Quatro toques a correr, e as agulhas no fim ──────────────

def twin(i, side, rate, *steel):
    k = [1, 1.07][i]
    return hall(stage((swing(i, rate * k, True), 1, 0, (side, -side)), *((x if callable(x) is False else x(k), g, at, side * .6) for x, g, at in steel)), .3, .1)


@sound(-18.5, 2)
def gemeos_um(i): return twin(i, .45, 1.1, (lambda k: tick(1.75 * k, 700, .1), .9, .035), (blade(D6 * 2, .3, 1800), .5, .04))
@sound(-19, 2)
def gemeos_dois(i): return twin(i, -.45, .7, (lambda k: tock(1.05 * k, 250, .15), 1, .035), (blade(D5, .38, 400, True), .6, .04))
@sound(-19.5, 2)
def gemeos_tres(i):
    return twin(i, .45, 1.3, (lambda k: oculus('KnifeScrape_OS_01', 1.7 * k, 2200, start=.18, length=.24), .7, .0), (lambda k: tick(1.9 * k, 800, .08), .7, .03), (lambda k: tick(2.2 * k, 900, .08), .7, .085), (blade(F6, .32, 1200), .45, .04))


@sound(-18.5, 2)
def gemeos_agulhas(i):
    k = [1, 1.05][i]
    needles = [(glass(note, .5), .34, .06 + .035 * n, side) for n, (note, side) in enumerate(((D6, -.7), (A6, 0), (D7, .7)))]
    darts = [(kit('swish-soft', 1.9 + .2 * n, 1500, length=.14), .4, .055 + .035 * n, side) for n, side in enumerate((-.7, 0, .7))]
    return hall(stage((swing(i, .9 * k, True), 1, 0, (.6, -.6)), (swing(i + 1, 1.05 * k, True), .9, .03, (-.6, .6)), (oculus('SwordScrape_OS_02', 1.9 * k, 1500, start=.24, length=.4), .35, .01),
                      (blade(D6 * 2, .4, 1500), .45, .04), (tock(1.3, 500, .14), .7, .04), *needles, *darts), .7, .2, up=.4)


# ── Pendulum: vai devagar, e quando volta ninguém fica de pé ─────────────────────────────

@sound(-19.5, 2)
def pendulo_vai(i):
    k = [1, .94][i]
    return hall(stage((peak(kit('whoosh-slow-hard', .92 * k, 60, 3800), .15), 1, 0, (.7, -.7)), (oculus('Swoosh_OS_03', .7 * k, 40, 2500), .7, .04, (.7, -.7)),
                      (oculus('ChainsCreepy_OS_01', .8, 500, start=.4, length=.35), .14, 0, .3), (tock(.52 * k, 60, .4), 1, .16), (kit('impact-deep-soft', .8 * k, 30, 700, decay=.4), .7, .17),
                      (blade(D5, .6, 300, True), .3, .17, -.2)), .6, .14, 200)


@sound(-16.5, 2)
def pendulo_bate(i):
    k = [1, .95][i]
    return hall(stage((peak(kit('whoosh-slow-hard', .8 * k, 50, 3000), .16), .8, 0, (-.8, .5)), (oculus('LeverPull_OS_01', 1, 80, start=.45, length=.4), .3, .04),
                      (warm(foley.mix((kit('cinematic-slam-big', 1.15 * k, 30, length=1.1), 1), (recorded(f'{DRUM}_v7_rr1_Sum', 1.05, length=.9), .8), (recorded('Percussion/Anvil_Hit1_v3_Sum', .6 * k, length=1.1), .35)), 2), 1, .175),
                      (tock(.42, 40, .5), .7, .17), (ring(D3, CHURCH, 1.7), .55, .18), (grains(.5, 50, 500, 5000), .25, .19)), 1.1, .16, 150, 5000)


# ── Astrolabe: anéis que rodam e vidro em leque. À terceira, a volta inteira ──────────────

def fan(notes, start, gap): return [(glass(note, .55), .5, start + gap * n, side) for n, (note, side) in enumerate(zip(notes, np.linspace(-.8, .8, len(notes))))]


@sound(-21.5, 2)
def astro_um(i):
    return hall(stage((kit('mechanical-slider-light', [1.5, 1.6][i], 900, length=.2), .4, 0, (-.4, .4)), (peak(kit('swish-medium', [1.2, 1.3][i], 400), .09), .9, 0, (-.6, .6)), (kit('impact-light-firm', 1.1, 120), .45, .1), (tick(1.4, 700, .12), .6, .1),
                      *fan((D6, F6, A6), .1, .028)), .8, .28, up=.5)


@sound(-21.5, 2)
def astro_dois(i):
    return hall(stage((kit('mechanical-slider-light', [1.25, 1.3][i], 700, length=.22), .4, 0, (.4, -.4)), (peak(kit('swish-medium', [.92, 1][i], 300), .09), .9, 0, (.6, -.6)), (kit('impact-light-firm', .9, 100), .5, .1), (tock(1.1, 350, .18), .75, .1),
                      *fan((A5, F5, D5), .1, .045)), .9, .24, up=.4)


@sound(-18, 2)
def astro_roda(i):
    wheel = [(glass(note, .8), .42, .1 + .022 * n, side) for n, (note, side) in enumerate(zip((D5, A5, D6, F6, A6, D7, A6, F6, D6), .9 * np.sin(np.arange(9) / 9 * 2 * np.pi)))]
    return hall(stage((kit('mechanical-ratchet-light', [2.1, 2.3][i], 700, length=.22), .4, 0, lap(1, .22)), (peak(kit('whoosh-medium-hard', [1.15, 1.25][i], 200), .1), .9, 0, lap(1.5, .5)),
                      (oculus('BelltreeUp_OS_01', 2.6, 2000, start=.2, length=.6), .3, .06, lap(1, .25)), (warm(kit('impact-medium-hard', .95, 60)), .6, .105), *wheel, (ring(D4, CHURCH, .9), .25, .11)), 1.1, .3, up=.6)


@sound(-17, 2)
def critico(i):
    """Um golpe que levou mais do que devia: o ferro canta, e a hora também."""
    k = [1, .93][i]
    return hall(stage((warm(foley.mix((kit('impact-heavy-hard', 1.15 * k, 60), 1), (recorded(f'{DRUM}_v5_rr1_Sum', 1.4 * k, length=.4), .6))), 1), (oculus('SwordClash_OS_01', 1.2 * k, 500, length=.55), .7, 0, .1),
                      (glass(A6, .5), .3, .005, -.3), (tick(1.2 * k, 400, .12), .8), (grains(.2, 24, 3000, 11000), .25, .01)), .5, .14)


# ── Rewind, Time Skip e a esquiva perfeita ───────────────────────────────────────

@sound(-17)
def rewind(_):
    """A fita anda para trás: três segundos em três décimos."""
    back = [(cut(tick(1.2 + .12 * n, 400, .1), reverse=True), .5 + .06 * n, .02 + .3 * (1 - (1 - n / 8) ** 1.6), .7 * (-1) ** n) for n in range(8)]
    tape = pi('vinyl_rewind', 1.7, 180, start=.62)[:int(.42 * RATE)]
    return stage((tape * np.linspace(.35, 1, len(tape)), 1, 0, (.8, -.8)), (recorded(f'{CYMBAL}-hit_mp_rr1', 1.6, 900, .42, True), .5), (kit('reverse-whoosh-short-strong', 1.1, 80)[:int(.42 * RATE)], .7),
                 (play(score.CELESTA, ['D5', 'A5', 'D6', 'F6'], .5, 100)[:int(.34 * RATE)][::-1], .4), *back)


@sound(-14.5)
def rewind_chega(_):
    """E chega, com os três segundos todos de uma vez."""
    return hall(stage((warm(foley.mix((kit('impact-heavy-hard', .9, 60), 1), (recorded(f'{DRUM}_v5_rr2_Sum', 1.2, length=.6), .7)), 1.8), .7), (kit('whoosh-medium-hard', .95, 150, length=.55), .7, 0, (0, .9)), (kit('whoosh-medium-hard', 1.05, 150, length=.55), .7, 0, (0, -.9)),
                      (recorded(f'{METAL}/Gong/gong_smack_2', 1.5, 150, 1.5), .45, 0, -.2), (oculus('MagicSpell_OS_01', 1.5, 150, start=.27, length=1), .45, .01), (oculus('BelltreeDown_OS_01', 1.6, 1500, start=.2, length=1.8), .35, .03, (.7, -.7)),
                      (play(score.BELLS, ['D4', 'A4', 'D5'], 1.6, 115), .7, .01), (glass(D6, 1), .3, .01, .3), (tock(.75, 150, .3), .8, 0)), 1.4, .26, up=.6)


@sound(-20, 3)
def salta(i):
    """Um segundo que não acontece: a agulha salta o risco, e o tique já é do outro lado."""
    k = [1, 1.09, .94][i]
    return hall(stage((pi('vinyl_scratch', 1.35 * k, 250), .55, 0, -.6), (kit('zip-in-hard', 1.55 * k, 350, length=.18), .6, 0, (-.7, .2)), (kit('whoosh-fast-hard', 1.25 * k, 200, length=.28), 1, .06, (-.2, .7)),
                      (tick(1.3 * k, 500, .12), .8, .15, .4), (glass([D6, F6, C6][i], .3), .16, .155, .5)), .5, .16)


@sound(-18.5)
def perfeita(_):
    """O tique fica a meio: tudo o resto espera por ele."""
    slow = [(stretch(tick(.9 - .1 * n, 200, .16), 1.6 + .7 * n), .7 - .12 * n, .02 + [0, .22, .58][n], [-.5, .5, 0][n]) for n in range(3)]
    return hall(stage((kit('bass-sub-drop-short', 1.1, 35, 260), .9), (recorded(f'{METAL}/various/Fing_Cymb', .75, length=2), .5, 0, .2), (pi('perc_bell', .9, 1200, length=2), .22, .01, -.3), (kit('shimmer-medium-sparkle', .8, 800), .4),
                      (play(score.BELLS, ['D5'], 1.6, 80), .4), *slow), 1.6, .3, up=.6)


# ── As doze habilidades ──────────────────────────────────────────────────

@sound(-17)
def ponteiro(_):
    """Borrowed Time: assina-se com uma volta inteira do relógio, as doze horas, e o sino diz que está escrito."""
    turn = .62
    hours = [(tick(1.05 + .05 * h, 350, .11), .45 + .5 * h / 12, h * turn / 12, .9 * np.sin(2 * np.pi * h / 12)) for h in range(12)]
    notes = [(glass([D6, A6 / 2][h % 2] * (1 + h * .01), .16), .22, h * turn / 12, .9 * np.sin(2 * np.pi * h / 12)) for h in range(12)]
    return hall(stage((kit('whoosh-slow-hard', 1.25, 120, 5200, length=turn), .7, 0, lap(1, turn)), (recorded(f'{CYMBAL}-bow-1', 1.4, 600, .85), .3), *hours, *notes,
                      (kit('money-coin-spin', 1.1, 900, length=.5), .2, .3, .3), (ring(D4, CHURCH, 1.1), .5, turn), (kit('impact-deep-firm', 1.1, 30, 600), .5, turn)), 1, .2, up=.3)


@sound(-23, 3)
def suspenso(i):
    """Mais um golpe na conta: uma moeda no vidro."""
    return stage((kit('money-coin-drop', [1.5, 1.6, 1.42][i], 900, length=.16), .6, 0, .2), (glass([D6, F6, D6][i], .28), .7, 0, -.2), (tick(1.8, 700, .08), .7))


@sound(-14.5)
def tudo_de_uma_vez(_):
    """O prazo acabou: todos os golpes que ficaram por acontecer acontecem agora."""
    blades = [(blade([D6, F6, A6, D6 * 2, F6][n], .3, 900), .5, .02 * n, side) for n, side in enumerate((-.8, .8, -.4, .4, 0))]
    cuts = [(swing(n, 1.2 + .1 * n, True), .5, .02 * n, side) for n, side in enumerate((-.8, .8, -.4, .4, 0))]
    return hall(stage(*cuts, *blades, (warm(foley.mix((kit('impact-heavy-hard', .95, 45), 1), (recorded(f'{DRUM}_v7_rr2_Sum', 1.05, length=1), .9), (kit('boom-hit-medium', 1.25, 40, 900, length=.9), .5)), 2), 1, .1),
                      (oculus('WindowPaneSmallBreak_OS_01', .85, 500), .5, .1), (grains(.6, 90, 2500, 11000), .25, .11), (tock(.6, 100, .3), .6, .1)), .9, .16)


@sound(-15.5)
def cobrada(_):
    """A conta era maior do que a vida que tinha."""
    return hall(stage((ring(D4, CHURCH, 1.7), 1), (recorded('Percussion/TB_hit_C4_v4_rr1', .561, length=2), .5, 0, -.2), (recorded(f'{METAL}/Gong/gong_smack_2', 1.2, length=1.4), .3, 0, .2), (kit('impact-heavy-firm', .95, 45, 1800), .8),
                      (cut(exhale(.5), reverse=True), .3, .02), (tick(.8, 200, .3), .8, 0), (tock(.6, 100, .4), .8, .3)), 1.2, .22)


@sound(-18)
def pausa(_):
    """Stasis: o relógio perde a força até parar, e o que ele media fica preso em vidro."""
    beats = [(cut((tick if n % 2 else tock)(1.15 - .13 * n, 150, .2 + .03 * n)), 1 - .06 * n, at, .35 * (-1) ** n) for n, at in enumerate((0, .13, .29, .5, .78, 1.15))]
    frost = foley.mix((grains(.9, 130, 3500, 12000), 1), (cut(raw(next(OCULUS.glob('*_GlassBottleDrop_OS_01.ogg'))), .8, 2500, length=.7), .4))
    return hall(stage((kit('bass-sub-drop-medium', 1.5, 50, 300, length=.9), .3), (pi('vinyl_backspin', (1.1, .12), 200, 5000, length=.55), .35, 0, (.5, -.5)), *beats, (frost, .28, .05, (-.7, .7)),
                      (sung(2.4), .42, .1), (pi('ambi_glass_rub', .794, 300), .3, .15, (-.5, .5)), (play(score.OOH, ['D4', 'A4', 'D5'], 1.8, 80), .25, .1), (recorded(f'{CYMBAL}-bow-1', .7, 0, 2.1), .3)), 1.6, .3, up=.6)


@sound(-21)
def recomeca(_):
    """O instante acaba, e o relógio volta a andar: três tiques, cada vez mais certos."""
    beats = [((tick if n % 2 else tock)(.85 + .1 * n, 200, .16), .7 + .1 * n, at, .3 * (-1) ** n) for n, at in enumerate((.12, .34, .5, .63))]
    return hall(stage((cut(grains(.35, 60, 3000, 11000), reverse=True), .4, 0, (.6, -.6)), (kit('reverse-whoosh-short-soft', 1.3, 200, length=.35), .6), *beats, (glass(D5, .5), .2, .12)), .6, .18)


@sound(-15.5)
def instante_estala(_):
    """Thin Glass: o vidro estala, com eles lá dentro."""
    return hall(stage((oculus('GlassBottleBreak_OS_01', .8, 300), 1, 0, -.25), (oculus('WindowPaneSmallBreak_OS_01', .9, 400), .9, .02, .3), (recorded(f'{JUNK}/glass_break5', 1, length=1.2), .6, .01), (warm(kit('impact-heavy-hard', 1.05, 50)), .7),
                      (grains(.9, 130, 3500, 12000), .4, .04), (glass(D5, 1.1), .4), (tick(.8, 150, .3), .7)), .9, .2)


def fall(length, beats):
    """Tudo a cair para o mesmo sítio: os tiques apertam-se, o ar vira-se para dentro."""
    at = length * (1 - (1 - np.arange(beats) / beats) ** 1.7)
    ticks = [(cut(tick(1 + .9 * n / beats, 300, .09), reverse=n % 2 == 1), .3 + .6 * n / beats, t, .9 * np.sin(n * 1.7) * (1 - n / beats)) for n, t in enumerate(at)]
    n = int(length * RATE)
    woosh = pi('ambi_dark_woosh', 1.27 / length if length < 1.2 else .6, 40, start=0 if length < 1.2 else .1, length=1.28)[-n:]
    rise = recorded(f'{CYMBAL}-cresc-Short_v1', 'fim', 300, min(length, 1.4))
    deep = np.sin(2 * np.pi * np.cumsum(curve([(0, 55), (1, 150)], n)) / RATE) * np.linspace(.1, 1, n) ** 2
    return stage((woosh, 1, length - len(woosh) / RATE), (rise, .6, length - len(rise) / RATE), (deep, .4), (kit('riser-1s-strong', 1 / length if length < 1.2 else .5, 120)[-n:], .5), *ticks)


@sound(-17.5)
def colapso(_): return fall(.75, 13)
@sound(-19)
def colapso_longo(_): return fall(2.5, 34)


@sound(-14)
def colapso_rebenta(_):
    return hall(stage((warm(foley.mix((kit('cinematic-slam-massive', 1.1, 28, length=2.2)[int(.07 * RATE):], 1), (recorded(f'{DRUM}_v7_rr2_Sum', .85, length=1.6), .9), (kit('bass-sub-drop-medium', 1.1, 30, 300), .5)), 2), 1),
                      (recorded(f'{METAL}/Gong/gong_hit_ff_hard', .9, length=2.8), .5, 0, -.2), (oculus('MagicSpell_OS_02', 1.05, 50, start=1.08, length=2), .6, 0, .15), (oculus('WindowPaneSmallBreak_OS_01', .7, 700), .4, .03, .5),
                      (grains(1.2, 140, 1500, 10000), .3, .05, -.4), (ring(D3, CHURCH, 1.8), .4), (tock(.4, 50, .5), .6)), 1.5, .18, 200)


def twelve(gap, spin):
    out = []
    for h in range(12):
        side = .95 * np.sin(2 * np.pi * h / 12 * spin)
        out += [(tick(1.35 + .03 * h, 500, .09), .6, h * gap, side), (blade([D6, F6, A6][h % 3] * (2 if h > 5 else 1), .22, 1500), .3, h * gap, side)]
    return out


@sound(-16.5)
def doze_ponteiros(_):
    """Twelve Hands: doze lâminas saem à roda, e meio segundo depois voltam."""
    away, home = kit('whoosh-medium-hard', .95, 150, length=.5), kit('reverse-whoosh-short-strong', 1.05, 200)[:int(.42 * RATE)]
    return hall(stage((away, 1, .02, lap(1, .5)), *twelve(.024, 1), (oculus('SwordScrape_OS_02', 1.35, 1200, start=.22, length=.6), .4, 0), (kit('impact-medium-hard', .9, 60), .5),
                      (home, .75, .4, lap(1, .42)), (blade(D6, .4, 900), .35, .8), (tock(.9, 200, .2), .8, .8)), .8, .2, up=.3)


@sound(-18.5)
def doze_a_roda(_):
    """Around the Clock: ficam a rodar à volta dele."""
    turns = [(kit('whoosh-medium-medium', .95 + .06 * n, 200, length=.62) * 1.0, .8 - .13 * n, .44 * n, lap(1, .62)) for n in range(4)]
    return hall(stage(*twelve(.05, 2), *turns, (recorded(f'{CYMBAL}-bow-1', 1.2, 500, 1.9), .35), (oculus('SwordScrape_OS_01', 1.2, 1200, start=.14, length=.7), .35)), .8, .2, up=.3)


@sound(-20)
def segundo_longo(_):
    """Long Second: um tique só, esticado até à ponta do seu segundo."""
    n = int(.38 * RATE)
    held = stretch(tick(1.1, 300, .16), 3.2)[2048:][:n]
    thin = np.sin(2 * np.pi * np.cumsum(curve([(0, A4), (1, D6)], n)) / RATE) * np.linspace(0, 1, n) ** 2
    return stage((held * np.linspace(.5, 1, len(held)), 1, 0, (-.6, 0)), (thin, .22), (cut(blade(D6, .5), reverse=True)[-n:], .5, 0, (.6, 0)), (kit('riser-1s-soft', 2.6, 400)[-n:], .5), (tick(1.1, 300, .12), .8))


@sound(-15)
def segundo_longo_parte(_):
    """E parte: uma linha de luz de uma ponta à outra."""
    n = int(.5 * RATE)
    beam = foley.mix(*[(np.sin(2 * np.pi * np.cumsum(curve([(0, f * 1.5), (.12, f), (1, f * .94)], n)) / RATE) * 10 ** (-2.4 * np.linspace(0, 1, n)), g) for f, g in ((D5, 1), (A5, .7), (D6, .5), (F6, .25))])
    return hall(stage((warm(beam, 3), 1, 0, (-.2, .6)), (oculus('LaserShootUI_OS_02', 1.4, 120, length=.5), .35), (blade(D6 * 2, .9, 1500), .7, 0, (-.5, .8)), (kit('whoosh-fast-hard', .9, 150, length=.4), .9, 0, (-.9, .9)),
                      (kit('impact-heavy-hard', 1.3, 80, decay=.25), .5), (oculus('GlassBottleDrop_OS_01', 1.2, 2000, start=.18, length=.6), .4, .03, .5)), 1.3, .24, up=.6)


@sound(-17.5)
def acelera(_):
    """Quicken: o relógio desata a correr, e o coração com ele."""
    at = np.cumsum(np.geomspace(.15, .018, 18)) - .15
    run = [((tick if n % 2 else tock)(1 + .06 * n, 300, .1), .6 + .02 * n, t, .5 * (-1) ** n) for n, t in enumerate(at)]
    heart = [(kit('impact-deep-firm', 1.2 + .1 * n, 35, 500, decay=.22), .8, t) for n, t in enumerate((0, .13, .42, .53))]
    n = int(at[-1] * RATE)
    return hall(stage(*run, *heart, (kit('riser-1s-soft', 1.25, 250)[-n:], .6), (oculus('BelltreeUp_OS_01', 1.9, 1800, start=.2, length=1.6), .28, .12, (-.7, .7)), (kit('whoosh-fast-hard', 1.3, 250, length=.35), 1, at[-1] - .06, (-.6, .6)),
                      (play(score.BELLS, ['D5', 'A5'], 1, 100), .5, at[-1])), .7, .12, up=.5)


@sound(-19.5)
def quarto_calado(_):
    """Quiet Room: fecha-se uma porta, e lá fora deixa de haver barulho."""
    return hall(stage((oculus('GlassDoorClose_OS_01', .9, 45, 3000), .9), (kit('reverse-whoosh-medium-soft', 1.6, 150, 3500, length=.5), .5, 0, (.8, 0)), (sung(2.6, 4), .7, .08, (-.3, .3)),
                      (play(score.OOH, ['D4', 'F4', 'A4'], 2.1, 78), .5, .12), (pi('ambi_glass_rub', .595, 250, 5000, length=1.6), .2, .2, .4), (glass(A5, 1.4, .02), .14, .15, -.5), (tock(.75, 120, .3), .6, .02)), 1.8, .34, 200, 6000, up=.5)


@sound(-19.5)
def ainda_nao(_):
    """Not Yet: um tique, e o seguinte fica por cair."""
    held = stretch(tick(1, 300, .16), 5)[2048:][:int(.75 * RATE)]
    wait = glass(D6, .9, .05) * (1 + .35 * np.sin(2 * np.pi * 11 * ramp(.9)))
    return hall(stage((tick(1, 200, .2), 1), (oculus('SwordScrape_OS_02', 1.25, 800, start=.24, length=.5), .6, .03, (-.5, .3)), (held * np.linspace(1, .1, len(held)), .45, .12), (wait, .4, .1), (recorded(f'{CYMBAL}-scrape1_v1', 1.5, 1500, .4), .2, .04)), .8, .2, up=.4)


@sound(-14.5)
def ainda_nao_responde(_):
    """O golpe não chega, e a resposta vai para todos os lados."""
    return hall(stage((oculus('SwordClash_OS_01', .95, 350), 1, 0, .15), (recorded('Percussion/Anvil_Hit1_v2_Sum', 1.12, length=1.2), .9, 0, -.25), (warm(foley.mix((kit('impact-heavy-hard', .9, 45), 1), (recorded(f'{DRUM}_v7_rr1_Sum', 1.1, length=.9), .8)), 2), .9, .015),
                      (ring(D4, CHURCH, 1.4), .5, .01), (kit('whoosh-medium-hard', 1, 150, length=.5), .6, .05, (0, .9)), (kit('whoosh-medium-hard', 1.08, 150, length=.5), .6, .05, (0, -.9)), (tock(.7, 100, .3), .8, .01), (blade(A5, .9, 600), .35, .02)), 1, .18)


@sound(-17.5)
def ileso(_):
    """Unhurt: o vidro partido a colar-se, ao contrário, e no fim está inteiro."""
    mend = foley.mix((oculus('GlassBottleBreak_OS_01', 1.5, 500, reverse=True), 1), (oculus('WindowPaneSmallBreak_OS_01', 1.15, 700, reverse=True), .7))[-int(.62 * RATE):]
    done = len(mend) / RATE
    return hall(stage((mend * np.linspace(.15, 1, len(mend)), .85, 0, (-.8, 0)), (kit('reverse-whoosh-medium-soft', 1.45, 150)[:len(mend)], .5), (oculus('BelltreeUp_OS_01', 1.5, 1500, start=.22, length=2), .3, done - .15, (-.6, .6)),
                      (glass(D6, 1.2), .5, done), (play(score.OOH, ['D4', 'F#4', 'A4', 'D5'], 1.6, 85), .55, done - .08), (play(score.HARP, ['D5', 'F#5', 'A5'], 1.4, 95, .06), .5, done), (tick(1, 300, .16), .6, done)), 1.4, .3, up=.6)


@sound(-18.5)
def outro_eu(_):
    """Another Me: o mesmo gesto duas vezes. O segundo é o de há bocado."""
    gesture = foley.mix((kit('whoosh-medium-hard', 1.15, 150, length=.4), 1), (tick(1.1, 300, .14), .7, .1), (effort(.2, 190, 130, .4, breath=.45), .45, .06), (blade(D6, .35, 1200), .3, .1))
    ghost = band(bend(gesture, .92), 250, 3200)
    return hall(stage((gesture, 1, 0, (-.8, -.4)), (ghost, .85, .26, (.4, .9)), (band(bend(gesture, .84), 300, 1800), .4, .55, .9), (cut(exhale(.4), reverse=True), .4, .12, (-.4, .6)), (pi('vinyl_scratch', 1, 200, 5000), .3, .2, .3),
                      (play(score.OOH, ['D4', 'A4'], 1, 75), .3, .2)), .9, .24, up=.3)


@sound(-16)
def outro_eu_rebenta(_):
    """O isco cumpriu: não era ele."""
    laugh = [(band(effort(.12, 230 - 12 * n, 160 - 8 * n, .5), 300, 4000), .3, .1 + .13 * n, .5 * (-1) ** n) for n in range(3)]
    return hall(stage((oculus('WindowPaneSmallBreak_OS_01', .95, 300), 1, 0, -.2), (kit('impact-medium-hard', .9, 70), .55), (pi('vinyl_backspin', 1.2, 150, length=.7), .8, 0, (.6, -.6)), (kit('whoosh-fast-hard', 1, 150, length=.4), .6, 0, (0, .9)),
                      (glass(F5, .8), .35, .01, .3), *laugh), .9, .2)


@sound(-18)
def laco(_):
    """Tangle: as cordas esticam-se de uns para os outros, e o nó prende."""
    strings = [(play(score.PIZZ, [note], .5, 118), .8, .055 * n, side) for n, (note, side) in enumerate((('D3', -.8), ('A3', .8), ('D4', -.45), ('F4', .45), ('A4', 0)))]
    pull = cut(kit('foley-wood-slide', .8, 250), (.8, 1.7), length=.45)
    thread = play(score.HARP, ['D4', 'F4', 'A4', 'D5', 'F5', 'A5'], 1, 95, spread=.035)
    return hall(stage(*strings, (thread, .55, .08, (-.6, .6)), (kit('mechanical-ratchet-light', (1, 2.2), 300, length=.4), .45, .1), (pull, .35, .05, (-.5, .5)), (kit('mechanical-lock-light', .95, 150), .8, .45), (tock(1, 200, .2), .9, .45), (ring(D4, STEEL, .5), .2, .46)), .9, .2)


@sound(-19)
def outono(_):
    """Autumn: vento, folhas secas, e um relógio de sala muito velho."""
    leaves = np.vstack([grains(1.9, 300, 1500, 9000, rise=.9) for _ in range(2)]) * fading(int(1.9 * RATE), .7)
    old = [(band(foley.mix((tock(.62 - .05 * n, 70, .35), 1), (kit('foley-wood-touch', .6, 120, 1800), .5)), 60, 3500), .8 - .16 * n, .05 + .52 * n, .25 * (-1) ** n) for n in range(3)]
    return hall(stage((air(1.7, 200, 2200, .35), .8, 0, (-.8, .8)), (leaves, .7), (play(score.CELESTA, ['A5', 'F5', 'D5', 'A4'], 1.5, 72, spread=.2), .32, .1), (kit('foley-wood-slide', .5, 120, 2600), .3, .1, -.4), *old), 1.2, .2, 300, 6000)


@sound(-25, 3)
def folha_seca(i): return stage((grains(.28, 55, 1800, 9000), 1, 0, [-.3, .3, 0][i]), (kit('foley-paper-touch', [.9, 1.05, .8][i], 700), .5), (tock([.62, .58, .66][i], 80, .2), .4))


@sound(-20, 2)
def meia_volta(i):
    """Uma flecha que muda de ideias."""
    return stage((kit('reverse-whoosh-short-soft', [1.9, 2.1][i], 500, length=.24), .8, 0, (.5, 0)), (glass([A6, F6][i], .4), .7, .16), (kit('swish-hard', [1.4, 1.5][i], 500), .8, .17, (0, .6)), (tick(1.6, 600, .1), .6, .16))


# ── A mão fria: o Lucius que nunca a teria largado ───────────────────────────────

def ice(length, count): return grains(length, count, 4500, 13000)


@sound(-20)
def mao_pronta(_):
    whisper = foley.mix((exhale(.45, 1, 900, 6500), 1), (exhale(.45, 1.2, 900, 6500), .9, .25))[::-1]
    return hall(stage((whisper, .5, 0, (-.8, .3)), (cut(ring(D4 / 1.0595, CHURCH, 1), reverse=True, length=.7), .7), (ring(D4, CHURCH, 1.4), .5, .68), (ice(.6, 40), .25, .6), (tock(.6, 80, .4), .7, .68)), 1.3, .25, 200, 5000)


@sound(-14)
def mao_dada(_):
    gong = recorded(f'{METAL}/Gong/gong_smack_2', 1.6, length=.5, reverse=True)[-int(.2 * RATE):]
    return hall(stage((gong, .5), (warm(foley.mix((kit('cinematic-slam-massive', .95, 28, length=2.2)[int(.07 * RATE):], 1), (recorded(f'{DRUM}_v7_rr1_Sum', .8, length=1.6), .9)), 2.2), 1, .12), (oculus('GlassBottleBreak_OS_01', .55, 500), .5, .13, .4), (ice(1.4, 160), .35, .15, -.4),
                      (play(score.CHOIR, ['D3', 'A3', 'Eb4'], 2, 115), .6, .1), (ring(D3 / 2, CHURCH, 2.2), .6, .12), (recorded(f'{METAL}/Gong/gong_hit_f', .7, length=2.6), .4, .12, -.2)), 1.6, .2, 150, 6000)


@sound(-17)
def mao_largada(_):
    return hall(stage((exhale(.9), .5, 0, (0, .8)), (oculus('GlassBottleBreak_OS_01', .7, 700), .5, .02, -.4), (ice(1.1, 130), .4, .02, .4), (kit('faller-2s-soft', 1.5, 80), .6), (play(score.OOH, ['D4', 'A4'], 1.8, 80), .5, .1), (ring(D4, CHURCH, 1.6), .5), (tick(.9, 200, .2), .8, .75)), 1.6, .26, up=.3)


@sound(-19.5, 2)
def mao_golpe(i):
    k = [1, .92][i]
    return hall(stage((kit('reverse-whoosh-short-strong', 1.6 * k, 90, length=.24), .6, 0, (.7, 0)), (oculus('Swoosh_OS_05', .85 * k, 60), 1, .05, (.5, -.5)), (blade(D5 / 1.0595 ** (i * 2), .5, 300, True), .5, .1), (ice(.35, 45), .4, .1, -.3), (tock(.55, 80, .3), .8, .1)), .7, .18, 200, 5000)


@sound(-16.5)
def mao_golpe_fecha(_):
    return hall(stage((oculus('Swoosh_OS_02', .7, 40), 1, 0, (.8, -.8)), (warm(foley.mix((kit('impact-heavy-hard', .75, 35), 1), (recorded(f'{DRUM}_v5_rr1_Sum', .95, length=.8), .8)), 2), .9, .1), (blade(A4 * 2, .8, 300, True), .4, .1), (oculus('GlassBottleBreak_OS_01', .7, 900), .35, .11, .4), (ring(D3, CHURCH, 1.1), .45, .1), (ice(.6, 70), .3, .12, -.4)), .9, .18, 150, 5000)


if __name__ == '__main__':
    wanted = sys.argv[2:]
    for name, (make, i, volume, bitrate) in SOUNDS.items():
        if wanted and not any(name.startswith(w) for w in wanted): continue
        foley.rng = np.random.default_rng(sum(map(ord, name)))
        x = band(np.atleast_2d(make(i)), 28, 17000)
        last = np.nonzero(np.abs(x).max(0) > np.abs(x).max() * .003)[0][-1] + 1
        x = x[:, :last]
        fade = min(last, int(.04 * RATE))
        x[:, -fade:] *= np.linspace(1, 0, fade)
        save(name, level(x, volume), bitrate)
        print(f'{name:22} {last / RATE:.2f} s')
