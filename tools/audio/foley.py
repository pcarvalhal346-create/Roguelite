"""
Passos, armas, magia, bichos e vozes. Cada som junta camadas: gravações em domínio público (SFX Kit e VSCO 2, CC0),
instrumentos do FluidR3 (MIT) e sons feitos aqui de raiz, vozes incluídas. Fica tudo em src/audio/bank.

    npm pack @fastmotion/sfx@0.7.0 && tar -xzf fastmotion-sfx-0.7.0.tgz
    VSCO=<pasta da VSCO-2-CE> python3 tools/audio/foley.py package/sounds [som…]
"""
import pathlib
import sys

import numpy as np

import orchestra
import score
from common import RATE, band, level, load, save

KIT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '.')
rng = np.random.default_rng(7)


# ── Peças soltas ────────────────────────────────────────────────────────────

def seconds(t): return np.zeros(int(t * RATE))
def ramp(t): return np.arange(int(t * RATE)) / RATE


def bend(x, rate):
    """Mais depressa e mais agudo, ou o contrário, como uma fita."""
    return np.interp(np.arange(0, len(x) - 1, rate), np.arange(len(x)), x)


def shape(x, attack=0.0, hold=0.0, decay=None):
    n, a, h = len(x), max(1, int(attack * RATE)), int(hold * RATE)
    env = np.ones(n)
    env[:a] = np.linspace(0, 1, a)[:n]
    if decay:
        t = np.maximum(0, np.arange(n) - a - h) / RATE
        env *= 10 ** (-3 * t / decay)
    return x * env


def clip(path, rate=1.0, low=0.0, high=RATE / 2, reverse=False, length=None, decay=None):
    x = load(next(KIT.glob(f'*/{path}.flac')))[0]
    if rate != 1: x = bend(x, rate)
    if low or high < RATE / 2: x = band(x, low, high)
    if reverse: x = x[::-1]
    if length: x = x[:int(length * RATE)] * np.minimum(1, np.linspace(6, 0, min(len(x), int(length * RATE))))
    return shape(x, 0.001, 0, decay) if decay else x


def mix(*layers):
    """[(som, volume, atraso), …] somados."""
    layers = [(x, gain, int(at * RATE)) for x, gain, at in ((*l, 0)[:3] for l in layers)]
    out = np.zeros(max(len(x) + at for x, _, at in layers))
    for x, gain, at in layers: out[at:at + len(x)] += x / (np.abs(x).max() + 1e-9) * gain
    return out


def ring(freq, modes, length, attack=0.001):
    """Um corpo que ressoa: [(razão, volume, duração), …]."""
    t = ramp(length)
    return shape(sum(g * np.sin(2 * np.pi * freq * r * t + rng.uniform(0, 6)) * 10 ** (-3 * t / (length * d)) for r, g, d in modes), attack)


STEEL = [(1, 1, .9), (1.51, .7, .8), (2.13, .8, .7), (2.76, .5, .6), (3.44, .5, .45), (4.6, .35, .35), (5.9, .25, .25), (7.3, .2, .2)]
CHURCH = [(.5, .5, 1), (1, .8, .9), (1.19, .55, .7), (1.5, .3, .55), (2, .7, .5), (2.6, .25, .35), (3.1, .2, .3), (4.2, .16, .2)]
GLASS = [(1, 1, 1), (2.32, .5, .7), (4.25, .3, .45), (6.63, .14, .3)]


def instrument(program, notes, length, velocity=90, hold=None, spread=0.0):
    """Uma ou mais notas de um instrumento verdadeiro."""
    p = score.Piece(60, length)
    p.part('a', program, 120, 64, 45)
    for i, n in enumerate(notes): p.play('a', i * spread, hold or length, n, velocity, 0)
    return p.render().mean(0)[:int((length + 0.4) * RATE)]


def grains(length, count, low, high, size=(0.004, 0.03), rise=0.2):
    """Folhas, cascalho, poeira: muitos estalidos pequenos, mais juntos no meio."""
    out = seconds(length)
    for _ in range(count):
        n = int(rng.uniform(*size) * RATE)
        at = int(np.clip(rng.beta(1.6, 3) if rise < .5 else rng.uniform(), 0, .98) * (len(out) - n))
        grain = band(rng.standard_normal(n), rng.uniform(low, (low + high) / 2), rng.uniform((low + high) / 2, high), 1)
        out[at:at + n] += grain * np.exp(-np.linspace(0, 6, n)) * rng.uniform(.2, 1)
    return out


def air(length, low, high, peak=0.4):
    """Uma lufada: ruído que abre e fecha."""
    t = np.linspace(0, 1, int(length * RATE))
    env = np.where(t < peak, (t / peak) ** 2, ((1 - t) / (1 - peak)) ** 2)
    return band(rng.standard_normal(len(t)), low, high) * env


# ── Vozes ───────────────────────────────────────────────────────────────────

VOWELS = {'a': (730, 1200, 2500, 3400), 'o': (480, 860, 2450, 3300), 'u': (340, 760, 2300, 3200), 'e': (520, 1750, 2500, 3500), 'i': (310, 2150, 2900, 3600), 'h': (600, 1500, 2500, 3500)}


def curve(points, n):
    at, value = zip(*points)
    return np.interp(np.linspace(0, 1, n), at, value)


def voice(length, pitch_, loud, vowels, breath=0.25, strain=0.2, size=1.0, rough=0.0):
    """
    Uma garganta: impulsos da glote com altura, tremor e esforço, ar por cima, e as ressonâncias da boca.
    `pitch_`, `loud` e `vowels` são curvas [(instante de 0 a 1, valor), …]. `size` maior é um corpo maior.
    """
    n = int(length * RATE)
    f0 = curve(pitch_, n) * (1 + 0.012 * np.interp(np.arange(n), np.arange(0, n + 400, 400), rng.standard_normal(n // 400 + 2)[:len(np.arange(0, n + 400, 400))]))
    phase = np.cumsum(f0 / RATE)
    cycle = phase % 1
    open_ = 0.62 - 0.22 * strain
    # Abre devagar e fecha de repente: é o fecho que dá brilho à voz.
    glottis = np.where(cycle < open_, np.sin(np.pi * (cycle / open_) ** 1.7), 0)
    source = np.diff(glottis, prepend=0) * RATE / f0 * 0.12
    if rough: source *= 1 - rough * (np.floor(phase) % 2) * (0.6 + 0.4 * rng.random()) # voz que se parte ao meio
    noise = rng.standard_normal(n) * (0.35 + 0.65 * glottis)
    source = source * (1 - breath) + noise * breath * 0.5
    names, times = [v for _, v in vowels], [t for t, _ in vowels]
    out = np.zeros(n)
    for k, (width, gain) in enumerate(((90, 1), (110, .7), (160, .35), (220, .22))):
        track = np.interp(np.linspace(0, 1, n), times, [VOWELS[v][k] for v in names]) / size
        out += resonate(source, track, width / size ** .5) * gain
    out = np.tanh(out / (np.abs(out).max() + 1e-9) * (1 + 3 * strain))
    return shape(out * curve(loud, n), 0.004)


def resonate(x, freq, width):
    """Filtro ressonante com a frequência a mudar."""
    r = np.exp(-np.pi * width / RATE)
    a1, a2 = 2 * r * np.cos(2 * np.pi * freq / RATE), -r * r
    y, y1, y2 = np.empty(len(x)), 0.0, 0.0
    for i, (s, a) in enumerate(zip((x * (1 - r)).tolist(), a1.tolist())):
        y1, y2 = s + a * y1 + a2 * y2, y1
        y[i] = y1
    return y


def effort(length, high, low, strain=.5, vowels=((0, 'h'), (.15, 'a'), (1, 'o')), size=1.0, breath=.3, **more):
    return voice(length, [(0, high * .85), (.12, high), (1, low)], [(0, 0), (.06, .5), (.18, 1), (.55, .6), (1, 0)], vowels, breath, strain, size, **more)


def exhale(length, size=1.0, low=700, high=5200):
    n = int(length * RATE)
    return band(rng.standard_normal(n), low / size, high / size) * curve([(0, 0), (.12, 1), (.4, .5), (1, 0)], n)


def bugle(length, notes, breath=.35):
    """O chamamento do Eco Errante: um veado ouvido através de uma parede."""
    n = int(length * RATE)
    f = curve(notes, n) * (1 + .012 * np.sin(2 * np.pi * 6.5 * ramp(length)[:n]))
    phase = 2 * np.pi * np.cumsum(f) / RATE
    tone = np.sin(phase) + .45 * np.sin(2 * phase) + .3 * np.sin(3.01 * phase) + .15 * np.sin(4.02 * phase)
    hiss = resonate(rng.standard_normal(n), f * 2, 260) * 9
    env = curve([(0, 0), (.08, .8), (.35, 1), (.75, .7), (1, 0)], n)
    return (np.tanh(tone * 1.2) * (1 - breath) + hiss * breath) * env


def helmet(x):
    """Ouvido de dentro de um elmo."""
    return band(x, 260, 2600) + np.convolve(band(x, 500, 1500), np.r_[np.zeros(190), .5, np.zeros(150), .3], 'full')[:len(x)]


# ── Os sons ─────────────────────────────────────────────────────────────────

W, I, C, S, F, M, R = 'whoosh', 'impact', 'cinematic', 'shimmer', 'foley', 'mechanical', 'reverse-whoosh'


def rattle(length=.22, count=5, pitch_=1900):
    out = seconds(length)
    for _ in range(count):
        x = ring(pitch_ * rng.uniform(.75, 1.35), STEEL, rng.uniform(.03, .08))
        at = int(rng.uniform(0, .6) * (len(out) - len(x)))
        out[at:at + len(x)] += x * rng.uniform(.3, 1)
    return out


def step(kind, i):
    rate = [1, 1.12, .92, 1.05][i % 4]
    if kind == 'pedra': return mix((clip(f'{I}-light-soft', .8 * rate, 90, 3800, decay=.13), 1), (clip(f'{F}-wood-touch', 1.25 * rate, 700), .3, .004), (grains(.09, 14, 2200, 7800), .3, .012))
    if kind == 'erva': return mix((clip(f'{F}-fabric-touch', .9 * rate, 200, 5200, length=.2), .7), (grains(.2, 46, 1800, 8800), .8), (clip(f'{I}-light-soft', .62 * rate, 60, 700, decay=.1), .55))
    if kind == 'ferro': return mix((clip(f'{I}-medium-soft', .85 * rate, 60, 2600, decay=.16), 1), (rattle(.2, 5, 2300 * rate), .45, .01), (grains(.08, 9, 2000, 6500), .18, .01))
    if kind == 'casco': return mix((clip(f'{F}-wood-touch', .7 * rate, 150, 3500), .8), (grains(.18, 30, 1800, 8000), .7, .01))
    return mix((clip(f'{I}-heavy-soft', .7 * rate, 30, 1500), 1), (clip(f'{I}-deep-soft', .9 * rate, 25, 400, decay=.5), .7), (rattle(.3, 6, 900), .32, .02), (grains(.2, 20, 900, 5000), .25, .02))


SOUNDS = {}


def sound(volume, takes=1):
    def add(make):
        name = make.__name__.replace('_', '-')
        for i in range(takes): SOUNDS[f'{name}-{i + 1}' if takes > 1 else name] = (make, i, volume)
        return make
    return add


@sound(-17.5, 4)
def passo_pedra(i): return step('pedra', i)
@sound(-25, 4)
def passo_erva(i): return step('erva', i)
@sound(-20, 3)
def passo_ferro(i): return step('ferro', i)
@sound(-20, 2)
def passo_casco(i): return step('casco', i)
@sound(-18, 2)
def passo_sineiro(i): return step('sineiro', i)

# Lucius
@sound(-21, 3)
def estilhaco(i):
    note = [1174.7, 1396.9, 1760][i]
    return mix((clip(f'{W}-fast-soft', [1.4, 1.5, 1.32][i], 500), 1), (ring(note, GLASS, .32, .004), .32, .03), (clip(f'{F}-glass-touch', 1.5 + .1 * i, 1500, length=.16), .22, .02))
@sound(-19, 3)
def acerta(i): return mix((clip(f'{I}-medium-hard', [1, .9, 1.1][i], 60), 1), (clip(f'{F}-glass-touch', [1.7, 1.5, 1.9][i], 1800, length=.2), .4, .006), (grains(.14, 18, 3000, 11000), .3, .01))
@sound(-22, 2)
def no_ferro(i): return mix((ring([620, 740][i], STEEL, .42), .8), (clip(f'{M}-latch-heavy', [.9, 1.05][i], 300), .5), (clip(f'{I}-heavy-soft', 1, 60, 2000), .7))
@sound(-22, 2)
def nas_folhas(i): return mix((grains(.3, 70, 1500, 8500), 1), (clip(f'{F}-wood-touch', [.7, .8][i], 200, 3000), .7), (clip(f'{F}-paper-touch', .8, 600), .5))
@sound(-19, 2)
def no_sino(i): return mix((ring([147, 165][i], CHURCH, 1.1), .9), (ring([590, 655][i], STEEL, .4), .4), (clip(f'{I}-heavy-firm', .8, 50, 1800), .7))
@sound(-20, 2)
def salta(i):
    """Time Skip: o ar rasga-se, e fecha-se um passo mais à frente. Curto, que se usa a toda a hora."""
    return mix((clip('zip-in-hard', [1.45, 1.6][i], 350, length=.2), .7), (clip(f'{W}-fast-hard', [1.15, 1.3][i], 200, length=.3), 1, .05), (ring([1174.7, 1318.5][i], GLASS, .4, .002), .22, .09), (clip(f'{F}-fabric-slide', 1.25, 300, length=.2), .35, .02), (clip('bass-sub-drop-short', 2.2, 45, 400, length=.22), .35, .07))
@sound(-18)
def rewind(_):
    clock = clip('time-clock-fast', 3.2, 300, reverse=True)[:int(.32 * RATE)]
    back = clip(f'{R}-short-strong', 1.08)[:int(.42 * RATE)]
    chords = instrument(score.CELESTA, ['D5', 'A5', 'D6', 'F6'], .5, 100)[:int(.32 * RATE)][::-1]
    return mix((back, 1), (clock * np.linspace(.3, 1, len(clock)), .5), (chords, .5))
@sound(-15)
def rewind_chega(_):
    return mix((clip(f'{C}-slam-big', 1.05, length=1.7), 1), (clip('boom-hit-medium', 1.1), .6), (clip(f'{S}-medium-bright', 1, 900), .42, .02), (instrument(score.BELLS, ['D4', 'A4'], 1.4, 110), .4), (clip(f'{F}-glass-touch', .9, 1200), .3, .03), (grains(.7, 70, 2500, 10000), .22, .05))
@sound(-18)
def ponteiro(_):
    """Full Circle: as doze horas passam numa volta, cada vez mais acesas, com o ar a rodar por baixo."""
    lap = .85
    ticks = [(mix((clip(f'{M}-latch-heavy', 1.5 + h * .05, 700, length=.06), .7), (ring([1174.7, 1760][h % 2] * (1 + h * .012), GLASS, .14, .001), .5)), .35 + .5 * h / 12, h * lap / 12) for h in range(12)]
    spin = clip(f'{W}-slow-hard', 1.25, 120, 5200, length=lap)
    turn = 1 + .5 * np.sin(2 * np.pi * np.arange(len(spin)) / len(spin) * 2 - 1.2)
    return mix((spin * turn, 1), (clip(f'{R}-medium-soft', 1.5, 200, length=lap), .45), *ticks)
@sound(-16)
def da_a_hora(_): return mix((ring(293.7, CHURCH, 1.5), 1), (instrument(score.BELLS, ['D4', 'A4'], 1.3, 105), .5), (clip(f'{I}-heavy-firm', .95, 45, 1800), .8), (clip(f'{F}-glass-touch', 1.1, 1500), .25, .01), (clip('boom-hit-soft', 1.3, 40, 500, length=.6), .45))
@sound(-19)
def pausa(_):
    slow = seconds(2.1)
    for k, at in enumerate([0, .16, .38, .7, 1.16, 1.75]):
        tick = clip('time-clock', 1.15 - .1 * k, 200)[:int(.2 * RATE)]
        slow[int(at * RATE):int(at * RATE) + len(tick)] += shape(tick, .001, 0, .3) * (1 - .1 * k)
    return mix((clip('bass-sub-drop-medium', 1.3, 35, 300, length=1.4), .8), (clip(f'{S}-long-soft', .85, 700), .5, .02), (slow, .75), (instrument(score.OOH, ['D4', 'A4', 'D5'], 1.8, 80), .35))
@sound(-23, 2)
def suspenso(i):
    """Um golpe em quem está parado: um toque em vidro, que não chega a soar."""
    return mix((ring([1396.9, 1760][i], GLASS, .3, .001), 1), (clip(f'{F}-glass-touch', [1.5, 1.7][i], 1500, length=.14), .6), (clip(f'{I}-light-soft', 1.1, 120, 2400, length=.09), .5))
@sound(-15)
def tudo_de_uma_vez(_):
    """O tempo volta e os golpes caem todos juntos: cinco lâminas quase ao mesmo tempo, vidro, e o peso no fim."""
    blades = [(clip(f'{W}-fast-hard', 1.2 + .12 * k, 300, length=.22), .55, .022 * k) for k in range(5)]
    return mix(*blades, (clip(f'{I}-heavy-hard', 1, 50), 1, .1), (clip(f'{F}-glass-touch', .8, 1000), .55, .1), (grains(.6, 90, 2500, 11000), .35, .1), (clip('boom-hit-medium', 1.25, 40, 900, length=.8), .55, .1))
@sound(-18)
def colapso(_): return mix((clip('riser-1s-strong', 1.31)[:int(.76 * RATE)], 1), (clip(f'{R}-medium-strong', .94)[:int(.75 * RATE)], .8), (clip('time-clock-fast', 2, 400)[:int(.72 * RATE)], .35))
@sound(-14.5)
def colapso_rebenta(_): return mix((clip(f'{C}-slam-massive', 1.1, length=2.4)[int(.07 * RATE):], 1), (clip(f'{C}-metal-big', .9, 200, length=1.6), .35), (clip('bass-sub-drop-medium', 1.1, 30, 300), .7), (clip(f'{F}-glass-touch', .7, 900), .4, .02), (grains(1.1, 130, 2000, 11000), .3, .04))
@sound(-19)
def perfeita(_): return mix((clip(f'{S}-medium-sparkle', .8, 800), .6), (clip('bass-sub-drop-short', 1.1, 35, 260), .9), (instrument(score.BELLS, ['D5'], 1.6, 80), .5), (clip(f'{R}-short-soft', 1.2), .3))
@sound(-19, 3)
def dor(i): return mix((effort([.24, .3, .2][i], [205, 190, 235][i], [120, 105, 140][i], .55), 1), (clip(f'{I}-medium-soft', 1, 60, 1600), .8), (clip(f'{F}-fabric-touch', 1, 300), .3))
@sound(-24, 3)
def esforco(i): return effort([.16, .2, .15][i], [185, 170, 200][i], [130, 118, 150][i], .35, ((0, 'h'), (.2, ['a', 'e', 'a'][i]), (1, 'h')), breath=.5)
@sound(-19)
def ultimo_ar(_): return mix((effort(.7, 175, 78, .3, ((0, 'h'), (.1, 'a'), (.6, 'o'), (1, 'u')), breath=.45), 1), (exhale(.8), .3, .25), (clip(f'{F}-fabric-slide', .8, 200), .4, .5), (clip(f'{I}-medium-soft', .75, 50, 1500), .7, .72))

# Guarda e arqueiro
@sound(-22, 2)
def guarda_alerta(i): return mix((helmet(effort([.3, .36][i], [135, 122][i], [98, 88][i], .5, ((0, 'h'), (.2, 'e'), (1, 'a')), 1.12)), 1), (rattle(.3, 7), .3, .03))
@sound(-22, 2)
def guarda_ergue(i): return mix((clip(f'{M}-slider-heavy', [1.1, 1][i], 500, length=.5), .55), (helmet(effort(.34, [112, 125][i], [96, 104][i], .6, ((0, 'h'), (.3, 'u'), (1, 'o')), 1.15, rough=.4)), .8, .05), (ring(1450, STEEL, .5, .05), .25, .1))
@sound(-19, 2)
def espada(i): return mix((clip(f'{W}-medium-hard', [1.25, 1.12][i]), 1), (ring([1180, 1320][i], STEEL, .7, .02), .28, .1), (helmet(effort(.22, 165, 105, .75, size=1.12)), .5, .05))
@sound(-20)
def investida(_): return mix((clip(f'{W}-slow-medium', 1.4), .8), (rattle(.55, 14), .5), (helmet(effort(.5, 150, 118, .8, ((0, 'h'), (.1, 'a'), (1, 'a')), 1.12, rough=.3)), .8, .02))
@sound(-16)
def embate(_): return mix((clip(f'{I}-heavy-hard', .85), 1), (clip(f'{C}-metal-big', 1.25, 150, length=1.1), .55), (rattle(.5, 16), .5, .03), (grains(.5, 50, 600, 6000), .5, .03))
@sound(-19, 2)
def guarda_cai(i): return mix((helmet(effort(.5, [140, 128][i], 70, .5, ((0, 'h'), (.1, 'a'), (.7, 'o'), (1, 'u')), 1.12, .4)), 1), (rattle(.6, 18, 1500), .6, .28), (clip(f'{I}-heavy-soft', .9, 50, 2200), .8, .34), (clip(f'{S}-short-soft', .8, 900), .25, .4))
@sound(-23, 2)
def arco_puxa(i): return mix((clip(f'{M}-ratchet-light', [.55, .62][i], 150, 3200), .6), (clip(f'{F}-wood-slide', [.75, .7][i], 200, 4000), 1), (exhale(.35)[::-1], .25, .1))
@sound(-19, 2)
def arco_solta(i): return mix((instrument(score.PIZZ, [['D2', 'A1'][i]], .4, 120), 1), (clip('swish-hard', [1.05, .95][i]), .9, .01), (clip(f'{F}-wood-touch', 1.1), .5))
@sound(-23, 2)
def arqueiro_alerta(i): return mix((effort(.2, [215, 240][i], [170, 185][i], .3, ((0, 'h'), (.3, 'e'), (1, 'i')), .92, .45), 1), (clip(f'{F}-fabric-touch', 1.1, 300), .5))
@sound(-20, 2)
def arqueiro_cai(i): return mix((effort(.42, [250, 225][i], 110, .4, ((0, 'h'), (.1, 'e'), (.8, 'a'), (1, 'u')), .92, .45), 1), (clip(f'{F}-fabric-slide', .9, 200), .6, .2), (clip(f'{F}-wood-touch', .7), .5, .36), (clip(f'{S}-short-soft', .8, 900), .25, .35))

# Eco Errante
@sound(-19, 2)
def errante_chama(i): return mix((bugle([.8, .7][i], [(0, 280), (.15, 520), (.5, [880, 760][i]), (.8, 700), (1, 340)]), 1), (exhale(.8, 1.4), .3), (grains(.6, 40, 1500, 7000), .2))
@sound(-21, 2)
def errante_some(i): return mix((clip(f'{R}-short-soft', [1.1, 1.2][i], 200), .8), (grains(.45, 110, 1500, 8500), 1), (bugle(.4, [(0, 620), (1, 1250)], .7), .3))
@sound(-18, 2)
def errante_cai_em_cima(i): return mix((clip(f'{I}-heavy-firm', [.9, .82][i]), 1), (voice(.42, [(0, 95), (.2, 125), (1, 62)], [(0, 0), (.08, 1), (.5, .7), (1, 0)], [(0, 'a'), (1, 'o')], .4, .9, 1.45, .7), .8), (grains(.35, 80, 900, 7000), .5, .01), (ring(2100, STEEL, .16), .2))
@sound(-19)
def errante_desfaz(_): return mix((bugle(1.0, [(0, 700), (.2, 640), (1, 170)], .5), 1), (grains(1.2, 240, 1500, 9000, rise=.9), .8, .1), (clip(f'{S}-medium-soft', .8, 900), .25, .3))

# Guardião da Meia-Noite
def giant(length, a, b, vowels, rough=.6): return voice(length, [(0, a), (.3, a * 1.08), (1, b)], [(0, 0), (.15, .9), (.6, 1), (1, 0)], vowels, .22, .8, 1.75, rough)
@sound(-17, 2)
def sineiro_fala(i): return mix((giant([1.3, 1.1][i], [68, 62][i], [50, 56][i], [(0, 'u'), (.3, 'o'), (.6, 'a'), (1, 'u')]), 1), (instrument(score.CHOIR, [['D2', 'A2'], ['D2', 'Eb2']][i], 1.2, 90), .7), (ring(73.4, CHURCH, 1.6, .02), .45))
@sound(-15.5, 2)
def martelo(i): return mix((clip(f'{C}-slam-big', [.88, .8][i], length=1.9), 1), (ring([98, 87][i], CHURCH, 1.8), .55), (clip(f'{I}-heavy-hard', .7), .7), (grains(.7, 70, 400, 5000), .4, .03))
@sound(-18)
def martelo_ergue(_): return mix((giant(.8, 58, 82, [(0, 'u'), (.5, 'o'), (1, 'a')]), .9), (clip(f'{M}-ratchet-heavy', .7, 120, 3500), .6), (clip(f'{W}-slow-soft', .8), .5, .1))
@sound(-17, 3)
def badalada(i): return mix((ring([146.8, 174.6, 130.8][i], CHURCH, 1.7), 1), (instrument(score.BELLS, [['D4', 'F4', 'C4'][i]], 1.5, 110), .7), (clip(f'{I}-deep-firm', 1, 30, 500), .8), (grains(.3, 26, 800, 6000), .2, .02))
@sound(-17)
def badaladas_chama(_): return mix((ring(73.4, CHURCH, 2.2), 1), (giant(1.1, 62, 74, [(0, 'o'), (.5, 'a'), (1, 'o')]), .7), (clip('riser-1s-soft', 1, 120), .5))
@sound(-15)
def vira_o_dia(_):
    bell = ring(110, CHURCH, 3.35)[::-1]
    clock = clip('time-clock-fast', 1.5, 300, reverse=True)
    choir = instrument(score.CHOIR, ['D3', 'A3', 'Eb4'], 3.3, 110)[:int(3.35 * RATE)]
    return mix((bell * np.linspace(.1, 1, len(bell)), 1), (clock, .4, .3), (choir * np.linspace(.15, 1, len(choir)), .8), (giant(1.2, 64, 92, [(0, 'u'), (.4, 'o'), (1, 'a')]), .7, .1), (clip(f'{C}-slam-massive', .95, length=2.2), .95, 3.3))
@sound(-15)
def sineiro_cala(_): return mix((clip(f'{C}-metal-massive', .9, length=2.8), .9), (ring(73.4, CHURCH, 3.4), .9), (giant(1.6, 76, 38, [(0, 'a'), (.5, 'o'), (1, 'u')]), .8), (rattle(1.2, 30, 800), .4, .25), (instrument(score.CHOIR, ['D3', 'F#3', 'A3'], 2.6, 85), .5, .5))
@sound(-19)
def martela_o_ar(_): return mix((clip(f'{W}-slow-hard', .8), 1), (giant(.6, 88, 66, [(0, 'a'), (1, 'o')]), .6, .05))

# Os quatro segundos ao lado dela: as primeiras notas da Wren, cada uma com mais luz por baixo.
SECONDS = [['C5'], ['F5', 'C4'], ['G5', 'E4', 'C4'], ['A5', 'F5', 'C5', 'A4', 'F3']]
def second(i): return mix((instrument(score.CELESTA, SECONDS[i][:1], 1.9, 100 + 5 * i), 1), (instrument(score.OOH, SECONDS[i], 1.7 + .5 * (i == 3), 62 + 10 * i), .5, .02), (clip('time-clock', 1.2, 500, length=.3), .35))
@sound(-19)
def segundo_um(_): return second(0)
@sound(-18.5)
def segundo_dois(_): return second(1)
@sound(-18)
def segundo_tres(_): return second(2)
@sound(-16.5)
def segundo_quatro(_): return second(3)
@sound(-20)
def segundos_perdidos(_): return mix((instrument(score.CELESTA, ['G5', 'C5'], 1.1, 80)[::-1], .8), (clip(f'{S}-medium-soft', .8, 900), .4, .1))

# O golpe que fecha a sequência de três: a lâmina inteira, com um sino por dentro.
@sound(-16.5, 2)
def remate(i): return mix((clip(f'{W}-slow-hard', [1.05, .96][i]), 1), (clip(f'{I}-heavy-hard', [.95, .88][i], 60), .55, .07), (ring([587.3, 698.5][i], CHURCH, .9, .02), .22, .07), (clip(f'{S}-short-bright', 1, 1500), .35, .08))

# O mundo
@sound(-22, 2)
def pedra(i): return mix((clip(f'{I}-light-hard', [.8, .95][i]), 1), (grains(.3, 26, 1200, 7000), .5, .02), (clip(f'{F}-glass-touch', 1.8, 2500, length=.14), .2))
@sound(-15.5)
def fratura(_): return mix((clip(f'{C}-thunder-big', 1.1, length=3), 1), (clip(f'{F}-glass-touch', .6, 700), .5, .05), (grains(1.8, 170, 1800, 10000), .35, .06), (clip(f'{S}-long-bright', .8, 900), .4, .15), (instrument(score.CHOIR, ['D3', 'A3', 'E4'], 2.6, 80), .4, .1))
@sound(-17)
def travessia(_): return mix((clip(f'{R}-long-strong', 1), 1), (clip(f'{S}-long-sparkle', .9, 800), .5, .9), (clip('boom-hit-soft', .9), .7, 1.1), (instrument(score.OOH, ['D4', 'A4', 'E5'], 2.6, 90), .6, .4))
@sound(-19)
def apaga(_): return mix((clip('faller-2s-soft', .8, 100), .8), (grains(2.4, 260, 1500, 9000, rise=.9), .7), (instrument(score.OOH, ['D4', 'Eb4'], 2.4, 70)[::-1], .5))
@sound(-27, 2)
def coruja(i): return mix((instrument(score.OCARINA, [['A4', 'G4'][i]], .32, 60, .22), .9), (instrument(score.OCARINA, [['A4', 'G4'][i]], .8, 70, .6), 1, .5))
@sound(-28, 2)
def ramo(i): return mix((clip(f'{F}-wood-slide', [.5, .42][i], 120, 2600), 1), (grains(.5, 26, 1500, 7000), .3, .2))
@sound(-26, 2)
def lufada(i): return mix((air([2.2, 2.8][i], 250, 2400), 1), (grains([2.2, 2.8][i], 420, 1800, 9000, rise=.9), .55))
@sound(-27, 3)
def gota(i):
    # O ar preso debaixo da gota canta, e o som sobe enquanto a bolha encolhe.
    t = ramp(.16)
    low, high = [(620, 1450), (760, 1800), (520, 1180)][i]
    drop = np.sin(2 * np.pi * (low * t + (high - low) * t * t / .32)) * np.exp(-t * 34) * np.minimum(1, t * 900)
    return mix((clip('props-drip', [.8, 1, .68][i], 200, 7000), .9), (drop, .6), (band(drop, 200, 2600), .4, .19), (band(drop, 200, 1800), .2, .41), (band(drop, 200, 1300), .1, .66))
@sound(-28, 2)
def seixo(i): return band(mix((clip(f'{I}-light-soft', [1.7, 1.45][i], 300, 5200), 1), (clip(f'{I}-light-soft', [2.1, 1.9][i], 400, 5200), .6, [.16, .21][i]), (clip(f'{I}-light-soft', [2.4, 2.2][i], 500, 5200), .35, [.27, .36][i]), (grains(.7, 34, 1400, 6500), .35, .05)), 200, 5200)
@sound(-28)
def chamamento_ao_longe(_): return band(mix((bugle(1.3, [(0, 260), (.2, 480), (.55, 760), (1, 300)], .3), 1)), 200, 1400)
@sound(-27)
def sino_ao_longe(_): return band(ring(146.8, CHURCH, 3.5, .01), 80, 1100)
@sound(-29, 2)
def grilo(i):
    t = ramp(1.5)
    return np.sin(2 * np.pi * [4300, 4750][i] * t) * (np.sin(2 * np.pi * [34, 29][i] * t) > .1) * (np.sin(2 * np.pi * 2.1 * t) > -.1) * np.minimum(1, np.minimum(t * 6, (1.5 - t) * 6))
@sound(-28)
def portada(_): return band(mix((clip(f'{F}-wood-slide', .6, 150, 2200), .7), (clip(f'{I}-light-soft', .7, 90, 1600), 1, .7), (clip(f'{I}-light-soft', .78, 90, 1600), .5, .98)), 80, 1900)

# Vozes sem palavras, para quem fala nas cenas
@sound(-22)
def voz_desconhecida(_):
    whisper = mix((exhale(.5, 1, 900, 6500), 1), (exhale(.5, 1.2, 900, 6500), .9, .3), (exhale(.5, .9, 900, 6500), 1, .65))
    return mix((whisper[::-1], .6), (instrument(score.OOH, ['D4', 'Eb4', 'A4'], 1.6, 80)[::-1], 1), (clip('time-clock', .8, 300)[:int(1.2 * RATE)], .25))
@sound(-23)
def voz_de_mulher(_): return mix((instrument(score.OOH, ['A4', 'F5'], 1.6, 80, spread=.25), 1), (instrument(score.CELESTA, ['A5', 'D6'], 1.4, 70, spread=.25), .4))

def child(length, points, vowels, breath=.3, strain=.25): return voice(length, points, [(0, 0), (.12, .9), (.6, .8), (1, 0)], vowels, breath, strain, .7)
@sound(-21, 2)
def riso(i):
    """O riso da Wren: seis risinhos, cada um mais baixo e mais junto do que o anterior."""
    out, at = [], 0
    for k in range(6):
        high = [560, 610][i] * (1 + .13 * np.sin(k * 1.9 + i)) * (1 - .03 * k)
        out += [(child(.12, [(0, high * .86), (.3, high), (1, high * .74)], [(0, 'h'), (.3, 'e' if k % 2 else 'a'), (1, 'e')], .35, .3), 1 - .1 * k, at)]
        at += .165 - .008 * k
    return mix(*out, (exhale(.3, .6), .25, at))
@sound(-22, 2)
def voz_pequena(i): return mix((child([.34, .42][i], [(0, 330), (.3, [430, 390][i]), (1, [500, 340][i])], [(0, 'h'), (.25, 'a'), (1, ['i', 'a'][i])]), 1), (instrument(score.GLOCK, [['A5', 'E6'][i]], 1, 50), .18, .02))
@sound(-21, 2)
def voz_do_pai(i):
    """A voz de Lucius, mais velha, com ela própria três décimos atrás."""
    said = effort([.7, .85][i], [122, 108][i], [84, 78][i], .35, ((0, 'h'), (.2, 'o'), (.6, 'a'), (1, 'o')), 1.06, .4, rough=.35)
    return mix((said, 1), (band(said, 200, 1800), .4, .3), (exhale(.9, 1.1), .2, .1), (instrument(score.CELLO, [['D2', 'A2'], ['D2', 'F2']][i], 1.4, 70), .55))
@sound(-20, 2)
def voz_da_irma(i): return mix((instrument(score.CHOIR, [['D4', 'A4'], ['C4', 'F4']][i], 1.4, 85), 1), (voice(.7, [(0, 230), (.3, 262), (1, [196, 220][i])], [(0, 0), (.2, 1), (.7, .8), (1, 0)], [(0, 'u'), (.5, 'a'), (1, 'u')], .55, .2, .95), .7), (clip('props-page-turn', .8), .5, .1))
@sound(-19, 2)
def voz_do_barqueiro(i): return mix((voice([1.2, 1][i], [(0, 78), (.4, 92), (1, 58)], [(0, 0), (.2, 1), (.7, .8), (1, 0)], [(0, 'o'), (.5, 'u'), (1, 'o')], .4, .5, 1.5, .5), 1), (gurgle(1.1), .6), (ring(196, CHURCH, 1.6, .02), .3, .15), (clip(f'{F}-wood-slide', .45, 90, 1400), .4))
@sound(-18, 2)
def voz_da_forja(i): return mix((giant([.9, .75][i], [96, 84][i], [70, 66][i], [(0, 'h'), (.25, 'o'), (1, 'a')], .45), 1), (ring([620, 740][i], STEEL, .9), .3, .05), (air(1, 90, 900, .3), .6), (grains(.9, 60, 2500, 9000), .3))
@sound(-20, 2)
def voz_do_jardineiro(i): return mix((voice([.9, 1.1][i], [(0, 150), (.35, 172), (1, 112)], [(0, 0), (.2, .9), (.6, .7), (1, 0)], [(0, 'h'), (.3, 'a'), (.7, 'e'), (1, 'o')], .55, .25, 1.08, .3), 1), (clip(f'{F}-wood-slide', [.6, .52][i], 150, 2600), .5, .1), (grains(.8, 90, 2000, 9000), .3))
@sound(-19, 2)
def voz_do_pregoeiro(i):
    laugh = [(effort(.15, 240 - 14 * k, 150 - 8 * k, .75, ((0, 'h'), (.3, 'a'), (1, 'a')), .98), 1 - .08 * k, .17 * k) for k in range([4, 5][i])]
    return mix(*laugh, (instrument(score.OCARINA, [['E5', 'G5', 'Bb5'], ['D5', 'F5', 'Ab5']][i], .8, 70, spread=.09), .35), (rattle(.5, 9, 2600), .25))
@sound(-20, 2)
def voz_calada(i): return mix((voice([1.1, .9][i], [(0, 92), (.5, 100), (1, 70)], [(0, 0), (.3, .8), (.7, .8), (1, 0)], [(0, 'u'), (.6, 'o'), (1, 'u')], .7, .3, 1.25, .4)[::-1], 1), (instrument(score.OOH, [['D3', 'Ab3'], ['C3', 'F#3']][i], 1.2, 80), .7), (ring(233, GLASS, 1.4, .05), .2))

# A décima segunda badalada: a que faltava desde o princípio
@sound(-16)
def doze(_): return mix((ring(146.8, CHURCH, 5.5), 1), (ring(73.4, CHURCH, 6), .8), (instrument(score.BELLS, ['D4', 'A4', 'D5'], 4.5, 110), .7), (instrument(score.CHOIR, ['D3', 'F#3', 'A3', 'D4'], 4, 80), .35, .4), (clip('boom-hit-soft', .8), .5))

# O sininho dos sete anos, que toca com o ritmo do riso dela, e o fogo que assustou os cavalos
@sound(-20)
def sininho(_):
    out, at = [], 0
    for k in range(6):
        out += [(ring(1760 * (1 + .012 * np.sin(k * 1.9)), CHURCH, 1.5 - .12 * k), 1 - .11 * k, at)]
        at += .165 - .008 * k
    return mix(*out)
@sound(-17)
def foguete(_):
    t = ramp(1)
    whistle = np.sin(2 * np.pi * np.cumsum(900 + 1300 * t ** .7) / RATE) * np.sin(np.pi * t) ** .6
    return mix((whistle, .22), (air(1, 1500, 7000, .5), .3), (clip('boom-hit-soft', 1.2), 1, 1), (clip(f'{C}-slam-big', 1.3, 60, 2600, length=1.4), .7, 1), (grains(1.8, 260, 2500, 11000, rise=.9), .5, 1.1))

# Os inimigos dos outros capítulos
def gurgle(length):
    """Falar debaixo de água: bolhas que sobem de tom."""
    out = seconds(length)
    for _ in range(int(26 * length)):
        size = rng.uniform(.02, .06)
        t = ramp(size)
        bubble = np.sin(2 * np.pi * rng.uniform(180, 620) * t * (1 + 6 * t)) * np.sin(np.pi * t / size)
        at = int(rng.uniform(0, 1) * (len(out) - len(bubble)))
        out[at:at + len(bubble)] += bubble * rng.uniform(.3, 1)
    return band(out, 90, 2400)
@sound(-20, 2)
def papel_alerta(i): return mix((clip('props-page-turn', [1.5, 1.8][i]), 1), (clip(f'{F}-paper-touch', [1.1, 1.3][i], 500), .8, .05), (exhale(.35, [.9, .75][i], 1200, 7000), .5, .04))
@sound(-20)
def papel_cai(_): return mix((clip(f'{F}-paper-touch', .8, 400), 1), (grains(.8, 130, 1800, 9000, rise=.9), .7, .08), (clip('props-page-turn', .9), .5, .12))
@sound(-19, 2)
def afogado_alerta(i): return mix((gurgle([.55, .7][i]), 1), (voice(.55, [(0, 105), (.3, [130, 118][i]), (1, 80)], [(0, 0), (.2, 1), (1, 0)], [(0, 'u'), (1, 'o')], .5, .4, 1.2, .5), .8))
@sound(-19)
def afogado_cai(_): return mix((gurgle(.9), 1), (air(.7, 200, 2600, .15), .8, .1), (clip(f'{I}-medium-soft', .8, 50, 1500), .6, .3))
@sound(-21, 2)
def vidro_alerta(i): return mix((ring([880, 1046][i], GLASS, 1), 1), (ring([1318, 1396][i], GLASS, .8), .6, .07), (exhale(.4, .9), .25))
@sound(-19)
def vidro_parte(_): return mix((clip(f'{F}-glass-touch', .9, 600), 1), (grains(.7, 90, 3500, 12000), .8, .02), (ring(740, GLASS, 1.1), .6))
@sound(-19, 2)
def brasa_alerta(i): return mix((grains(.45, 80, 1500, 9000), 1), (air(.5, 200, 2600, .2), .9), (effort(.22, [330, 300][i], 210, .7, ((0, 'h'), (.4, 'i'), (1, 'e')), .7, .5), .5, .04))
@sound(-20, 2)
def ramos_alerta(i): return mix((clip(f'{F}-wood-slide', [.7, .58][i], 120, 3200), 1), (voice(.5, [(0, 120), (.4, 142), (1, 96)], [(0, 0), (.2, 1), (1, 0)], [(0, 'o'), (1, 'e')], .6, .5, 1.1, .6), .6, .05), (grains(.4, 50, 1500, 8000), .4))
@sound(-19)
def ramos_caem(_): return mix((clip(f'{F}-wood-slide', .5, 100, 2800), 1), (clip(f'{F}-wood-touch', .7), .9, .2), (clip(f'{F}-wood-touch', .55), .8, .38), (grains(.8, 150, 1500, 8500, rise=.9), .6, .1))
@sound(-20, 2)
def feira_alerta(i): return mix(*[(effort(.1, [390, 350][i] * (1 + .12 * (k % 2)), 260, .5, ((0, 'h'), (.3, 'i'), (1, 'i')), .76, .35), 1 - .15 * k, .12 * k) for k in range(3)], (instrument(score.OCARINA, [['B5'], ['G5']][i], .3, 70), .3, .3))
@sound(-20, 2)
def vazio_alerta(i): return mix((exhale(.6, 1.1, 500, 5000)[::-1], 1), (instrument(score.OOH, [['D3', 'Eb3'], ['F3', 'E3']][i], .7, 80)[::-1], .8), (clip('time-clock', .7, 300)[:int(.6 * RATE)], .3))
@sound(-20)
def vazio_cai(_): return mix((clip('faller-2s-soft', 1.5, 100), .8), (grains(1, 160, 1500, 9000, rise=.9), .7), (exhale(.8, 1.2)[::-1], .5))

# Oficina, equipamento e menus
@sound(-20, 2)
def bigorna(i): return mix((ring([880, 960][i], STEEL, .9), .8), (clip(f'{I}-heavy-firm', 1.2, 150), .8), (grains(.2, 14, 4000, 12000), .3))
@sound(-18)
def fabrica(_): return mix((bigorna(0), .8), (bigorna(1), .9, .34), (bigorna(0), 1, .68), (clip(f'{S}-medium-sparkle', 1, 900), .5, .74), (instrument(score.CELESTA, ['D5', 'A5', 'D6'], 1.2, 90, spread=.07), .5, .76))
@sound(-17)
def nivel(_): return mix((instrument(score.HARP, ['D4', 'F#4', 'A4', 'D5', 'F#5', 'A5', 'D6'], 1.8, 90, spread=.055), .9), (instrument(score.BELLS, ['D5'], 2, 90), .5, .38), (instrument(score.HORN, ['D4', 'A4'], 1.6, 95, 1), .6, .36), (clip(f'{S}-long-bright', 1, 900), .35, .36))
@sound(-20)
def no_da_grelha(_): return mix((clip(f'{M}-lock-light', 1.1, 200), .7), (instrument(score.CELESTA, ['A5', 'D6'], 1, 95, spread=.06), 1, .2), (clip(f'{S}-short-bright', 1, 1200), .4, .2))
@sound(-22)
def equipa(_): return mix((clip(f'{M}-latch-heavy', 1), 1), (clip(f'{F}-fabric-slide', 1.2, 250), .6), (ring(1500, STEEL, .3), .2, .07))
@sound(-23, 2)
def apanha(i): return mix((clip('money-coin-stack', [1.1, 1.25][i], 500, length=.3), .6), (clip(f'{S}-short-soft', [1.1, 1.2][i], 900), .5), (clip(f'{F}-fabric-touch', 1.3), .4))
@sound(-18)
def reliquia(_): return mix((clip(f'{S}-long-sparkle', 1, 700), .6), (instrument(score.CELESTA, ['D5', 'A5', 'E6', 'F#6'], 1.6, 100, spread=.09), .9), (clip('boom-hit-soft', 1.1), .5), (instrument(score.OOH, ['D4', 'A4', 'F#5'], 1.6, 85), .5))
@sound(-19)
def arca(_): return mix((clip('props-box-open', .8), 1), (clip(f'{M}-lock-heavy', .9), .7), (clip(f'{S}-medium-soft', .9, 800), .4, .45))
@sound(-21, 2)
def recolhe(i): return mix((clip(f'{F}-wood-touch', [.9, .8][i]), .9), (clip(f'{I}-light-firm', .9), .7), (grains(.25, 30, 1500, 7000), .4, .02))
@sound(-26)
def pagina(_): return clip('props-page-turn', 1.15)


# ── Metal, pele e vidro a sério ─────────────────────────────────────────────
# Camadas da orquestra por cima do que já lá está: (gravação, volume, atraso, velocidade da fita, mais).

DRUM, CYMBAL, METAL, JUNK = 'Percussion/BDrumNewhit', 'Percussion/susCymb1', 'VSCO 1 Percussion/varMetal', 'Miscellania Raw/Misc 1'
GIANT, CLASH = 'VSCO 1 Percussion/drums/other/ethnic/giant', f'{METAL}/Cymbals/clash'
REAL = {
    'acerta': [(f'{GIANT}/sticks/EthnicLargeSticks_hit_f_1', .5, 0, 1.25, dict(length=.35))],
    'no-ferro': [('Percussion/Anvil_Hit1_v1_Sum', .45, 0, [1.05, .94], dict(length=.7)), ('Percussion/BrakeDrum1_Hammer_v1_Sum', .5, .004, 1.1, dict(length=.5))],
    'no-sino': [('Percussion/TB_hit_C4_v4_rr1', .7, 0, [.5, .56], dict(length=1.6)), ('Percussion/BrakeDrum1_Hammer_v2_Sum', .5, 0, .8, dict(length=.7))],
    'espada': [(f'{CYMBAL}-scrape1_v1', .3, 0, 1.7, dict(low=1500, length=.4)), (f'{METAL}/various/brake_mp', .16, .1, 1.7, dict(low=900, length=.5))],
    'embate': [(f'{CLASH}/crash_hit_ff_verytight', .4, 0, .85, dict(length=1)), ('Percussion/BrakeDrum1_Hammer_v3_Sum', .7, .01, .8, dict(length=.9)), (f'{DRUM}_v5_rr1_Sum', .7, 0, 1.2, dict(length=.8))],
    'guarda-cai': [('Percussion/BrakeDrum1_Hammer_v1_Sum', .35, .33, .85, dict(length=.6))],
    'remate': [('Percussion/Anvil_Hit1_v2_Sum', .3, .06, [1.5, 1.34], dict(length=.7)), (f'{DRUM}_v5_rr2_Sum', .6, .06, 1.35, dict(length=.5)), (f'{CLASH}/crash_hit_mp_loose', .2, .06, 1.3, dict(low=1200, length=.8))],
    'rewind': [(f'{CYMBAL}-hit_mp_rr1', .4, 0, 1.6, dict(low=900, length=.42, reverse=True))],
    'rewind-chega': [(f'{METAL}/Gong/gong_smack_2', .55, 0, 1.15, dict(length=2)), (f'{DRUM}_v7_rr1_Sum', .7, 0, 1.1, dict(length=1)), (f'{CLASH}/crash_hit_ff_loose', .3, .01, 1.1, dict(low=700, length=1.6))],
    'salta': [(f'{METAL}/various/Fing_Cymb', .16, .08, [1.25, 1.4], dict(length=.5))],
    'ponteiro': [(f'{CYMBAL}-bow-1', .3, 0, 1.4, dict(low=600, length=.85))],
    'tudo-de-uma-vez': [(f'{JUNK}/glass_break3', .5, .1, .95, dict(low=700, length=1)), (f'{DRUM}_v7_rr2_Sum', .7, .1, 1.05, dict(length=1))],
    'da-a-hora': [(f'{METAL}/Gong/gong_smack_2', .3, 0, 1.35, dict(length=1.4)), (f'{METAL}/various/Fing_Cymb', .25, 0, .9, dict(length=1.2))],
    'pausa': [(f'{CYMBAL}-bow-1', .5, 0, .7, dict(length=2.1)), ('Percussion/vibraring_v1_rr1', .3, .05, .9, dict(length=2))],
    'colapso': [(f'{CYMBAL}-cresc-Short_v1', .6, 0, 'fim', dict(low=300, length=.75)), (f'{GIANT}/mallet/EthnicLargeMallet_hit_mf_1', .4, .36, 1.1, dict(length=.3)), (f'{GIANT}/mallet/EthnicLargeMallet_hit_f_1', .5, .56, 1.2, dict(length=.2))],
    'colapso-rebenta': [(f'{METAL}/Gong/gong_hit_ff_hard', .7, 0, .9, dict(length=3)), (f'{DRUM}_v7_rr2_Sum', .9, 0, .85, dict(length=1.6)), (f'{JUNK}/glass_break3', .25, .03, .8, dict(low=1200, length=1.2))],
    'perfeita': [(f'{METAL}/various/Fing_Cymb', .5, 0, .75, dict(length=2)), (f'{METAL}/various/bell_tree_scrape2', .16, .02, 1, dict(low=2000, length=1.6))],
    'martelo': [('Percussion/Anvil_Hit1_v3_Sum', .4, 0, [.62, .56], dict(length=1.6)), (f'{DRUM}_v7_rr1_Sum', .8, 0, .8, dict(length=1.6)), (f'{METAL}/Gong/gong_smack_low_1', .5, .01, .9, dict(length=2))],
    'badalada': [('Percussion/TB_hit_C4_v4_rr1', .8, 0, [.561, .667, .5], dict(length=2.4)), (f'{METAL}/Gong/gong_hit_mp', .3, 0, 1, dict(length=2))],
    'vira-o-dia': [(f'{METAL}/Gong/gong_roll_medium_f', .5, 0, 'fim', dict(length=3.3)), (f'{METAL}/Gong/gong_hit_fff', .8, 3.3, .8, dict(length=3)), (f'{DRUM}_v7_rr1_Sum', .8, 3.3, .75, dict(length=2))],
    'sineiro-cala': [(f'{METAL}/Gong/gong_hit_ff', .6, 0, .7, dict(length=4)), (f'{CLASH}/crash_hit_fff_loose', .3, 0, .7, dict(length=3))],
    'fratura': [(f'{JUNK}/glass_break2', .4, .04, .7, dict(low=500, length=2)), (f'{METAL}/Gong/gong_hit_f', .5, 0, .8, dict(length=3))],
    'vidro-parte': [(f'{JUNK}/glass_break5', .9, 0, 1, dict(length=1.2))],
    'bigorna': [('Percussion/Anvil_Hit1_v2_Sum', .9, 0, [1, 1.12], dict(length=1.1))],
    'fabrica': [('Percussion/Anvil_Hit1_v2_Sum', .8, 0, 1, dict(length=1)), ('Percussion/Anvil_Hit1_v2_Sum', .8, .34, 1.12, dict(length=1)), ('Percussion/Anvil_Hit1_v3_Sum', .9, .68, 1, dict(length=1.6))],
    'nivel': [(f'{CYMBAL}-cresc-Short_v1', .22, 0, 'fim', dict(low=600, length=.4)), (f'{CLASH}/crash_hit_mp_loose', .25, .38, 1, dict(low=500, length=2.2)), (f'{METAL}/various/windchimes_asc1', .2, .4, 1, dict(low=2000, length=1.8))],
    'reliquia': [(f'{METAL}/various/bell_tree_scrape1', .3, 0, 1, dict(low=1500, length=2.4)), (f'{METAL}/various/Fing_Cymb', .3, .3, 1, dict(length=1.6))],
    'arca': [(f'{METAL}/various/windchimes_fastAsc1', .2, .4, 1, dict(low=1500, length=1.2))],
    'segundo': [(f'{METAL}/various/Fing_Cymb', .16, 0, 1.2, dict(length=1.8))],
    'foguete': [(f'{DRUM}_v7_rr2_Sum', .8, 1, 1.1, dict(length=1.4))],
    'doze': [('Percussion/TB_hit_C4_v4_rr1', .7, 0, .561, dict(length=6)), (f'{METAL}/Gong/gong_hit_mf', .4, 0, .75, dict(length=6))],
}


def recorded(path, rate=1.0, low=0.0, length=None, reverse=False):
    """Uma gravação da orquestra. `rate='fim'`: guarda o fim, para um crescendo acabar onde deve."""
    x = orchestra.sample(orchestra.HOME / f'{path}.wav')[0].mean(0)
    if rate == 'fim': return band(x, low)[:int(np.argmax(np.convolve(np.abs(x), np.ones(2000), 'same')))][-int(length * RATE):]
    x = bend(x, rate)
    if low: x = band(x, low)
    if length:
        x = x[:int(length * RATE)]
        x = x * np.minimum(1, np.linspace(5, 0, len(x)))
    return x[::-1] if reverse else x


def enriched(name, take, x):
    """Junta as gravações a sério, se a orquestra lá estiver."""
    base = name.rsplit('-', 1)[0] if name[-1].isdigit() else name
    layers = REAL.get(base) or (REAL['segundo'] if name.startswith('segundo-') else None)
    if not layers or not orchestra.available(): return x
    one = lambda rate: rate[take % len(rate)] if isinstance(rate, list) else rate
    return mix((x, 1), *[(recorded(path, one(rate), **more), gain, at) for path, gain, at, rate, more in layers])


if __name__ == '__main__':
    wanted = sys.argv[2:]
    for name, (make, i, volume) in SOUNDS.items():
        if wanted and not any(name.startswith(w) for w in wanted): continue
        rng = np.random.default_rng(sum(map(ord, name)))
        x = enriched(name, i, make(i))
        top = np.abs(x).max()
        last = np.nonzero(np.abs(x) > top * 0.003)[0][-1] + 1
        x = band(x[:last], 28, 16000)
        fade = min(len(x), int(0.03 * RATE))
        x[-fade:] *= np.linspace(1, 0, fade)
        save(name, level(x, volume), '64k')
