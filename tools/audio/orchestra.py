"""
A orquestra que toca as partituras de score.py: gravações reais, nota a nota, da VSCO 2 Community Edition
(Versilian Studios, CC0: https://github.com/sgossner/VSCO-2-CE).

    git clone --depth 1 https://github.com/sgossner/VSCO-2-CE       (5 GB; não entra no jogo)
    VSCO=<pasta> python3 tools/audio/score.py [peça…]

Os instrumentos que ela não tem (coro, celesta, caixa de música, acordeão) continuam a sair do FluidSynth.
Cada parte fica com o volume que teria nele, para a mistura escrita na partitura não mudar.
"""
import os
import pathlib
import re

import numpy as np

from common import RATE, band, load, loudness

HOME = pathlib.Path(os.environ.get('VSCO', 'vsco-2-ce'))
STEPS = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
NOTE = re.compile(r'(?:^|_)([A-G])(#?)(\d)(?=[_.])')
#: Os cinco timbales, do mais grave ao mais agudo.
TIMPANI = (41.5, 46.8, 49.5, 52.4, 54.6)
#: Abaixo disto, em segundos, uma nota toca-se curta: com o arco a saltar, ou com a língua.
SHORT = 0.42


class Reed:
    """Uma pasta de gravações de um instrumento, tocadas de uma maneira."""
    def __init__(self, folder, match='', attack=0.004, release=0.12, ring=False, layers=()):
        self.folder, self.match, self.attack, self.release, self.ring, self.layers = folder, match, attack, release, ring, layers
        self._zones = None

    @property
    def zones(self):
        """[(altura em meios-tons, camada, ficheiro)], com a oitava confirmada pelo som: cada pasta conta-as à sua maneira."""
        if self._zones is None:
            found = []
            for path in sorted((HOME / self.folder).glob('*.wav')):
                if self.match and not re.search(self.match, path.name): continue
                name = NOTE.search(path.name)
                layer = next((i for i, tag in enumerate(self.layers) if f'_{tag}' in path.name), 0)
                drum = re.match(r'Timpani(\d)', path.name)
                found.append((STEPS[name[1]] + bool(name[2]) + 12 * (int(name[3]) + 1) if name else TIMPANI[int(drum[1]) - 1] if drum else None, layer, path))
            octave = 0
            if found and NOTE.search(found[0][2].name):
                probes = found[::max(1, len(found) // 9)]
                octave = 12 * round(float(np.median([(tuning(sample(p)[0].mean(0), n) - n) / 12 for n, _, p in probes])))
            self._zones = [((n + octave if n is not None else tuning(sample(p)[0].mean(0))), layer, p) for n, layer, p in found]
        return self._zones

    def pick(self, note, velocity, random):
        layers = sorted({layer for _, layer, _ in self.zones})
        layer = layers[min(len(layers) - 1, int(velocity / 128 * len(layers)))]
        pool = [z for z in self.zones if z[1] == layer] or self.zones
        near = min(abs(z[0] - note) for z in pool)
        return random.choice([z for z in pool if abs(z[0] - note) < near + 0.4])


_samples = {}


def sample(path):
    """Uma gravação pronta a tocar: sem o silêncio do princípio e com o volume acertado. Devolve também quanto demora a falar."""
    if path not in _samples:
        x = load(path, 2)
        env = np.abs(x).max(0)
        loud = np.sqrt(np.convolve(env ** 2, np.ones(882) / 882, 'same'))
        top = loud[:int(1.6 * RATE)].max()
        start = max(0, int(np.argmax(loud > top * 0.03)) - 90)
        speaks = (int(np.argmax(loud > top * 0.5)) - start) / RATE
        x = x[:, start:start + 10 * RATE]
        _samples[path] = (x / (np.sqrt((x[:, :int(0.9 * RATE)] ** 2).mean()) + 1e-9) * 0.1, min(0.11, speaks))
    return _samples[path]


def tuning(x, near=None):
    """A altura de um som, em meios-tons, pela autocorrelação do que vem depois do ataque."""
    seg = band(x, 30, 2400)[int(0.12 * RATE):int(0.62 * RATE)]
    if len(seg) < RATE // 8: return near or 60
    n = 1 << int(np.ceil(np.log2(len(seg) * 2)))
    ac = np.fft.irfft(np.abs(np.fft.rfft(seg * np.hanning(len(seg)), n)) ** 2)[:len(seg)]
    if near is None: lags = range(int(RATE / 2200), int(RATE / 30))
    else: lags = [int(round(RATE / (440 * 2 ** ((near + 12 * o + c / 10 - 69) / 12)))) for o in (-2, -1, 0, 1, 2) for c in range(-6, 7)]
    lags = [k for k in lags if 4 < k < len(ac)]
    # A menor repetição que seja quase tão boa como a melhor: senão ouve-se a oitava de baixo.
    best = max(ac[k] for k in lags)
    lag = next((k for k in sorted(lags) if ac[k] > 0.86 * best and ac[k] >= ac[k - 1] * 0.999), max(lags, key=lambda k: ac[k]))
    while lag + 1 < len(ac) and ac[lag + 1] > ac[lag]: lag += 1
    return 69 + 12 * np.log2(RATE / lag / 440)


def by_pitch(*choices):
    """Uma secção de cordas: cada nota vai para o naipe a que pertence, sentado no lugar dele."""
    return lambda note: next((reed, pan) for low, reed, pan in choices if note >= low)


S = 'Strings'
VIOLINS, VIOLAS, CELLOS, BASSES = f'{S}/Violin Section', f'{S}/Viola Section', f'{S}/Cello Section', f'{S}/Solo Contrabass'
sustain = by_pitch((62, Reed(f'{VIOLINS}/susVib', release=.28), -.3), (52, Reed(f'{VIOLAS}/susvib', release=.28), .12), (38, Reed(f'{CELLOS}/susvib', release=.3), .3), (0, Reed(f'{BASSES}/SusNV', release=.3), .15))
spiccato = by_pitch((62, Reed(f'{VIOLINS}/Spic', ring=True), -.3), (52, Reed(f'{VIOLAS}/spic', ring=True), .12), (36, Reed(f'{CELLOS}/spic', ring=True), .3), (0, Reed(f'{BASSES}/Spic', ring=True), .15))
plucked = by_pitch((60, Reed(f'{VIOLINS}/Pizz', ring=True), -.3), (50, Reed(f'{VIOLAS}/pizz', ring=True), .12), (36, Reed(f'{CELLOS}/pizzT', ring=True), .3), (0, Reed(f'{BASSES}/Pizz', ring=True), .15))
trembling = by_pitch((60, Reed(f'{VIOLINS}/Trem', release=.2), -.25), (50, Reed(f'{VIOLAS}/trem', release=.2), .12), (0, Reed(f'{CELLOS}/trem', release=.2), .25))
one = lambda reed: (lambda note: (reed, 0))
cello, contrabass = by_pitch((36, Reed(f'{CELLOS}/susvib', release=.25), 0), (0, Reed(f'{BASSES}/SusVib', release=.25), 0)), one(Reed(f'{BASSES}/SusNV', release=.2))

#: Programa MIDI → (nota comprida, nota curta).
PLAYERS = {
    0: (one(Reed('Keys/Upright Nr1', release=.3, layers=('pp', 'mf', 'f'))),) * 2,
    9: (one(Reed('Percussion/Glock', ring=True)),) * 2,
    12: (one(Reed('Percussion/Marimba', ring=True)),) * 2,
    14: (one(Reed('Percussion', '^TB_hit', ring=True)),) * 2,
    40: (one(Reed(f'{S}/Solo Violin/Arco Vib', attack=.02, release=.22)), one(Reed(f'{S}/Solo Violin/spic', ring=True))),
    42: (cello, spiccato),
    43: (contrabass, one(Reed(f'{BASSES}/Spic', ring=True))),
    44: (trembling, trembling),
    45: (plucked, plucked),
    46: (one(Reed(f'{S}/Harp', ring=True)),) * 2,
    47: (one(Reed('Percussion/Timpani', ring=True)),) * 2,
    48: (sustain, spiccato),
    49: (sustain, sustain),
    57: (one(Reed('Brass/Tenor Trombone/sus', release=.14, layers=('v1', 'v2', 'v3'))), one(Reed('Brass/Tenor Trombone/stac', ring=True, layers=('v1', 'v2', 'v3')))),
    58: (one(Reed('Brass/Tuba/sus', release=.14, layers=('v1', 'v2', 'v3'))), one(Reed('Brass/Tuba/stac', ring=True, layers=('v1', 'v2', 'v3')))),
    60: (one(Reed('Brass/F Horn/sus', release=.18, layers=('v1', 'v2', 'v3', 'v4'))), one(Reed('Brass/F Horn/stac', ring=True, layers=('v1', 'v2', 'v3')))),
    68: (one(Reed('Woodwinds/Oboe/Vib', release=.12)), one(Reed('Woodwinds/Oboe/Stacc', ring=True))),
    70: (one(Reed('Woodwinds/Bassoon/sus', release=.12)), one(Reed('Woodwinds/Bassoon/stac', ring=True))),
    71: (one(Reed('Woodwinds/Clarinet/susLong', release=.12, layers=('v1', 'v2', 'v3'))), one(Reed('Woodwinds/Clarinet/stac', ring=True))),
    73: (one(Reed('Woodwinds/Flute/susvib', release=.12)), one(Reed('Woodwinds/Flute/stac', ring=True))),
}
#: Percussão sem altura: nota da partitura → (ficheiros, velocidade da fita).
KIT = {
    36: (r'^BDrumNewhit_v[3-5]', 1.1), 49: (r'^cymbal-crash1_(mf|ff)', 1), 54: (r'^Tamb1-Hit', 1), 56: (r'^Anvil_Hit1_v2', 1),
    76: (r'^Claves1_Hit_v2', .92), 77: (r'^Claves1_Hit_v2', .66),
}
_kit = {}


def struck(pattern):
    if pattern not in _kit: _kit[pattern] = [p for p in sorted((HOME / 'Percussion').glob('*.wav')) if re.search(pattern, p.name)]
    return _kit[pattern]


def available(): return (HOME / 'Strings').is_dir()
def plays(program, note): return note in KIT if program == -1 else program == 116 or program in PLAYERS


def put(out, x, at, gain, pan):
    """Junta um som ao que já está gravado, no lugar dele."""
    start = int(at * RATE)
    if start < 0: x, start = x[:, -start:], 0
    n = min(x.shape[1], out.shape[1] - start)
    if n <= 0: return
    angle = (np.clip(pan, -1, 1) + 1) * np.pi / 4
    out[0, start:start + n] += x[0, :n] * gain * np.cos(angle) * 1.414
    out[1, start:start + n] += x[1, :n] * gain * np.sin(angle) * 1.414


def stretched(x, rate, length):
    """Lê a fita mais depressa ou mais devagar, até ao comprimento pedido."""
    n = min(int(length * RATE), int((x.shape[1] - 2) / rate))
    where = np.arange(n) * rate
    low = where.astype(int)
    frac = where - low
    return x[:, low] * (1 - frac) + x[:, low + 1] * frac


def perform(notes, program, seconds, tempo, random):
    """Uma parte inteira, a seco. `notes`: (princípio e duração em segundos, altura, força)."""
    out = np.zeros((2, int(seconds * RATE)))
    for at, length, note, velocity in notes:
        gain = (velocity / 90) ** 1.7
        if program == -1 or program == 116:
            pattern, rate = KIT[note] if program == -1 else (r'^BDrumNewhit_v[4-7]' if velocity > 88 else r'^BDrumNewhit_v[2-4]', 2 ** ((note - 41) / 16))
            x, _ = sample(random.choice(struck(pattern)))
            put(out, stretched(x, rate * random.uniform(.985, 1.015), 4), at, gain, 0)
            continue
        long, short = PLAYERS[program]
        reed, seat = (short if length < SHORT else long)(note)
        height, _, path = reed.pick(note, velocity, random)
        x, speaks = sample(path)
        y = stretched(x, 2 ** ((note - height) / 12), 6 if reed.ring else length + reed.release)
        n, rise = y.shape[1], int(reed.attack * RATE)
        shape = np.minimum(1, np.arange(n) / max(1, rise))
        if not reed.ring:
            fall = int(reed.release * RATE)
            shape[-fall:] *= np.cos(np.linspace(0, np.pi / 2, fall))[:n] if n >= fall else 1
        else:
            shape[-min(n, RATE // 4):] *= np.linspace(1, 0, min(n, RATE // 4))
        put(out, y * shape, at - speaks * (0 if reed.ring else .8), gain, seat)
    return out


def hall(seconds=2.6, seed=5):
    """Uma sala de concerto pequena: primeiras paredes, e uma cauda que perde os agudos primeiro."""
    random = np.random.default_rng(seed)
    n = int(seconds * RATE)
    t = np.arange(n) / RATE
    out = np.zeros((2, n))
    for low, high, life in ((60, 400, 2.3), (400, 2200, 1.9), (2200, 9000, 1.0)):
        out += band(random.normal(size=(2, n)), low, high) * 10 ** (-3 * t / life)
    out *= np.clip((t - 0.018) / 0.03, 0, 1)
    for k in range(10):
        at = int((0.013 + 0.062 * random.random()) * RATE)
        out[k % 2, at] += 28 * (1 - k / 12) * random.choice([-1, 1])
    return out / np.sqrt((out ** 2).sum(1).mean())


def echoed(x, room):
    n = x.shape[1] + room.shape[1]
    size = 1 << int(np.ceil(np.log2(n)))
    return np.fft.irfft(np.fft.rfft(x, size) * np.fft.rfft(room, size), size)[:, :x.shape[1]]


def swells(events, seconds, tempo):
    """A curva do pedal de expressão, com a mesma lei do MIDI: ao quadrado."""
    points = sorted((at * 60 / tempo, value / 127) for at, value in events)
    if not points: return 1.0
    t = np.arange(int(seconds * RATE)) / RATE
    return np.interp(t, [p[0] for p in points], [p[1] for p in points]) ** 1.6


def matched(x, like):
    """Põe esta parte ao volume que ela tem no FluidSynth."""
    return x * 10 ** ((loudness(like) - loudness(x)) / 20)
