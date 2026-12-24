"""
A música do jogo. Cada peça escreve-se aqui em notas, toca-se com o FluidSynth e guarda-se em src/audio/bank.

    python3 tools/audio/score.py [peça…]        (precisa de fluidsynth, fluid-soundfont-gm, ffmpeg e numpy)

Três ideias mandam em tudo:
- A 80 batidas por minuto, um compasso dura três segundos. O tema de Lucius é um cânone a um compasso:
  a celesta repete tudo o que o piano disse há três segundos, como o holograma do Rewind.
- Em combate, o relógio partido acerta o passo: duas batidas por segundo, tique, taque.
- O Guardião está em 11/8. Falta-lhe sempre o décimo segundo tempo, como ao sino dele.
"""
import random
import struct
import subprocess
import sys
import tempfile

import numpy as np

import orchestra
from common import RATE, band, level, load, save

FONT = '/usr/share/sounds/sf2/FluidR3_GM.sf2'
TAIL = 4.0
PIANO, CELESTA, GLOCK, BOX, BELLS, ORGAN = 0, 8, 9, 10, 14, 19
VIOLIN, CELLO, BASS, TREMOLO, PIZZ, HARP, TIMPANI = 40, 42, 43, 44, 45, 46, 47
STRINGS, SLOW, CHOIR, OOH, TROMBONE, TUBA, HORN = 48, 49, 52, 53, 57, 58, 60
OBOE, BASSOON, CLARINET, FLUTE, OCARINA, TAIKO, TOM, REVERSE = 68, 70, 71, 73, 79, 116, 117, 119
KIT = -1
STEPS = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def pitch(name):
    if isinstance(name, int): return name
    step = STEPS[name[0]] + name.count('#') - name[1:].count('b')
    return 12 * (int(name[-1]) + 1) + step


class Piece:
    def __init__(self, tempo, beats, seed=1):
        self.tempo, self.beats, self.random = tempo, beats, random.Random(seed)
        self.parts, self.events, self.notes, self.pedal = {}, [], {}, {}

    @property
    def seconds(self): return self.beats * 60 / self.tempo

    def part(self, name, program, volume=100, pan=64, reverb=60):
        free = [c for c in range(16) if c != 9 and c not in [p for p, *_ in self.parts.values()]]
        channel = 9 if program == KIT else free[0]
        self.parts[name] = (channel, program, volume, pan, reverb)

    def play(self, part, at, length, notes, velocity=70, loose=0.012):
        """Toca uma nota ou um acorde, com a imprecisão de uma mão."""
        channel = self.parts[part][0]
        for note in notes if isinstance(notes, (list, tuple)) else [notes]:
            start = max(0, at + self.random.gauss(0, loose) * self.tempo / 60)
            strength = max(1, min(127, round(velocity * self.random.uniform(0.93, 1.07))))
            self.notes.setdefault(part, []).append((start, length, pitch(note), strength))
            self.events += [(start, 1, bytes([0x90 | channel, pitch(note), strength])), (start + length, 0, bytes([0x80 | channel, pitch(note), 0]))]

    def line(self, part, at, notes, velocity=70, legato=1.0):
        """Melodia: [(nota ou None, duração), …]."""
        for note, length in notes:
            if note: self.play(part, at, length * legato, note, velocity)
            at += length

    def swell(self, part, at, length, low, high, shape=0.5):
        """Cresce e volta a descer, pelo pedal de expressão."""
        channel = self.parts[part][0]
        steps = max(2, int(length * 4))
        for i in range(steps + 1):
            t = i / steps
            rise = t / shape if t < shape else (1 - t) / (1 - shape)
            self.pedal.setdefault(part, []).append((at + t * length * 0.999, low + (high - low) * np.sin(rise * np.pi / 2)))
            self.events.append((at + t * length * 0.999, 0, bytes([0xB0 | channel, 11, round(low + (high - low) * np.sin(rise * np.pi / 2))])))

    def render(self):
        """Com a orquestra a sério, se a houver; o que ela não tem, e tudo se não a houver, sai do FluidSynth."""
        if not orchestra.available(): return self.synth()
        seconds, beat = self.seconds + TAIL, 60 / self.tempo
        out, sent = np.zeros((2, int(seconds * RATE))), np.zeros((2, int(seconds * RATE)))
        for part, (_, program, _, pan, reverb) in self.parts.items():
            notes = self.notes.get(part, [])
            real = [(at * beat, length * beat, note, force) for at, length, note, force in notes if orchestra.plays(program, note)]
            dry = np.zeros_like(out)
            if real:
                x = orchestra.perform(real, program, seconds, self.tempo, self.random) * orchestra.swells(self.pedal.get(part, []), seconds, self.tempo)
                x = orchestra.matched(x, self.synth(part, lambda note, p=program: orchestra.plays(p, note)))
                lean = (pan - 64) / 64
                dry += x * np.array([[1 - max(0, lean) * .7], [1 + min(0, lean) * .7]])
            if len(real) < len(notes): dry += self.synth(part, lambda note, p=program: not orchestra.plays(p, note))
            out += dry
            sent += dry * 0.55 * (reverb / 127) ** 1.3
        return out + orchestra.echoed(band(sent, 140, 9000), orchestra.hall())

    def synth(self, only=None, where=None):
        """No FluidSynth. `only`: só esta parte, a seco."""
        channel = self.parts[only][0] if only else None
        events = [e for e in self.events if channel is None or (e[2][0] & 15 == channel and (e[2][0] & 0xF0 == 0xB0 or where(e[2][1])))]
        head = [(0, -1, bytes([0xB0 | c, k, v])) for c, _, vol, pan, rev in self.parts.values() for k, v in ((7, vol), (10, pan), (91, rev), (93, 8))]
        head += [(0, -1, bytes([0xC0 | c, 48 if p == KIT else p])) for c, p, *_ in self.parts.values()]
        data, last = b'\xff\x51\x03' + round(6e7 / self.tempo).to_bytes(3, 'big'), 0
        track = b'\x00' + data
        for at, _, message in sorted(head + events, key=lambda e: (e[0], e[1])):
            tick = round(at * 480)
            track += varint(tick - last) + message
            last = tick
        end = round((self.beats + TAIL * self.tempo / 60) * 480)
        track += varint(max(0, end - last)) + b'\xff\x2f\x00'
        midi = b'MThd' + struct.pack('>IHHH', 6, 0, 1, 480) + b'MTrk' + struct.pack('>I', len(track)) + track
        with tempfile.TemporaryDirectory() as folder:
            open(f'{folder}/a.mid', 'wb').write(midi)
            subprocess.run(['fluidsynth', '-niq', *(['-o', 'synth.reverb.active=0', '-o', 'synth.chorus.active=0'] if only else []), '-g', '0.5', '-r', str(RATE), '-F', f'{folder}/a.wav',
                            '-o', 'synth.reverb.room-size=0.82', '-o', 'synth.reverb.damp=0.35', '-o', 'synth.reverb.width=0.9', '-o', 'synth.reverb.level=0.75',
                            '-o', 'synth.polyphony=512', FONT, f'{folder}/a.mid'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            x = load(f'{folder}/a.wav', 2)
        length = int((self.seconds + TAIL) * RATE)
        return np.pad(x, ((0, 0), (0, max(0, length - x.shape[1]))))[:, :length]


def varint(n):
    out = [n & 127]
    while n := n >> 7: out.append(n & 127 | 128)
    return bytes(reversed(out))


def chord(root, kind, *octaves): return [pitch(root + str(octaves[0])) + i for i in kind]


# ── A Rua dos Relojoeiros: o tema de Lucius ─────────────────────────────────

def street():
    p = Piece(80, 64)
    p.part('piano', PIANO, 104, 58, 70)
    p.part('echo', CELESTA, 92, 88, 105)
    p.part('box', BOX, 58, 96, 110)
    p.part('strings', SLOW, 78, 50, 80)
    p.part('cello', CELLO, 92, 44, 70)
    p.part('bass', BASS, 70, 64, 50)
    p.part('harp', HARP, 70, 36, 80)
    p.part('choir', OOH, 46, 70, 110)
    # (melodia do compasso, nota onde fica, acorde de cada um dos dois compassos)
    phrases = [
        ([('A4', 1), ('D5', 1), ('F5', 1.5), ('E5', .5)], 'D5', ['D2', 'A3', 'D4', 'F4'], ['Bb1', 'Bb3', 'D4', 'F4']),
        ([('Bb4', 1), ('D5', 1), ('G5', 1.5), ('F5', .5)], 'D5', ['G2', 'Bb3', 'D4', 'G4'], ['Eb2', 'Bb3', 'Eb4', 'G4']),
        ([('D5', 1), ('F5', 1), ('Bb5', 1.5), ('A5', .5)], 'G5', ['Bb1', 'F3', 'Bb3', 'D4'], ['G2', 'F3', 'Bb3', 'D4']),
        ([('A5', 1.5), ('G5', .5), ('E5', 1), ('D5', 1)], 'D5', ['A1', 'E3', 'A3', 'D4'], ['D2', 'F3', 'A3', 'D4']),
        ([('C5', 1), ('F5', 1), ('A5', 1.5), ('G5', .5)], 'F5', ['F2', 'A3', 'C4', 'F4'], ['D2', 'A3', 'C4', 'F4']),
        ([('C5', 1), ('E5', 1), ('G5', 1.5), ('F5', .5)], 'E5', ['E2', 'G3', 'C4', 'E4'], ['A1', 'G3', 'C4', 'E4']),
        ([('D5', 1), ('F5', 1), ('Bb5', 1), ('C6', 1)], 'A5', ['Bb1', 'F3', 'Bb3', 'D4'], ['G2', 'F3', 'Bb3', 'D4']),
        ([('Bb5', 1.5), ('G5', .5), ('D5', 2)], 'E5', ['Eb2', 'G3', 'Bb3', 'D4'], ['A1', 'E3', 'A3', 'D4']),
    ]
    for i, (tune, rest, first, second) in enumerate(phrases):
        at, late = i * 8, i >= 4
        strength = [58, 60, 66, 58, 64, 66, 74, 62][i]
        p.line('piano', at, [*tune, (rest, 3.6)], strength, 1.05)
        p.line('echo', at + 4, tune, strength * 0.72, 1.6)
        p.line('box', at + 4, [(pitch(n) + 12, d) for n, d in tune], strength * 0.5)
        if late: p.line('cello', at, [(pitch(n) - 12, d) for n, d in tune] + [(pitch(rest) - 12, 3.8)], strength * 0.95, 1.02)
        for k, (root, *upper) in enumerate((first, second)):
            bar = at + k * 4
            p.play('bass', bar, 3.9, root, 56)
            if i == 7 and k: # a suspensão só resolve no fim, depois de o eco passar
                p.play('strings', bar, 3.9, ['E3', 'A3'], 54); p.play('strings', bar, 2.9, 'D4', 54); p.play('strings', bar + 3, 1, 'C#4', 50)
            else: p.play('strings', bar, 4.1, upper, 56)
            if late: p.play('choir', bar, 4.1, [pitch(upper[-1]) + 12, pitch(upper[0]) + 12], 50)
            low = pitch(root) + 12
            p.play('piano', bar, 3.5, [low, pitch(upper[0])], strength * 0.62)
            if k or late:
                for j, note in enumerate([low, *map(pitch, upper), pitch(upper[0]) + 12]): p.play('harp', bar + 0.5 + j * 0.5, 2.5, note, 40 + 3 * j)
        for name, low, high in (('strings', 52, 96), ('choir', 40, 90), ('cello', 70, 110)): p.swell(name, at, 8, low, high, 0.42)
    return p


def street_fight():
    p = Piece(120, 96)
    p.part('low', STRINGS, 104, 50, 40)
    p.part('bass', BASS, 108, 64, 30)
    p.part('high', STRINGS, 74, 84, 60)
    p.part('tremolo', TREMOLO, 70, 78, 70)
    p.part('horn', HORN, 100, 44, 80)
    p.part('brass', TROMBONE, 76, 72, 70)
    p.part('drum', TAIKO, 112, 64, 50)
    p.part('timpani', TIMPANI, 96, 58, 60)
    p.part('kit', KIT, 88, 64, 60)
    p.part('swell', REVERSE, 70, 64, 60)
    figure = [0, 0, 7, 0, 0, 8, 7, None]
    third = {'D': 3, 'G': 3, 'Bb': 4, 'A': 4, 'F': 4, 'C': 4, 'Eb': 4}
    bars = 'D D Bb Bb G G A A D F C G Bb F G A D Eb D Eb Bb C A A'.split()
    for i, root in enumerate(bars):
        at, part = i * 4, i // 8
        base = pitch(root + '2') + (12 if pitch(root + '2') < pitch('D2') + 0 else 0)
        minor6 = 9 if third[root] == 4 and root not in 'A' else 8
        for step, interval in enumerate(figure):
            tone = third[root] if interval is None else minor6 if interval == 8 else interval
            accent = step in (0, 3, 6)
            p.play('low', at + step / 2, 0.36, [base + 12 + tone] + ([base + tone] if accent else []), 96 if accent else 68, 0.004)
            if accent:
                p.play('bass', at + step / 2, 0.45, base, 100, 0.004)
                p.play('drum', at + step / 2, 1, [38, 50] if step == 0 else 45, (108 if step == 0 else 84) - (0 if part else 10), 0.003)
        # Tique, taque: duas batidas por segundo.
        for beat in range(4): p.play('kit', at + beat, 0.2, 76 if beat % 2 == 0 else 77, 62 if beat % 2 == 0 else 50, 0.002)
        if part: p.play('kit', at + 3.5, 0.2, 54, 40)
        if i % 4 == 3:
            for k in range(4): p.play('drum', at + 3 + k / 4, 0.5, 43 + 2 * k, 70 + 9 * k, 0.003)
        if part == 0 and i % 2 == 0: p.play('tremolo', at, 7.8, [base + 24, base + 24 + third[root]], 58)
        if part == 2:
            chord_ = [base + 24, base + 24 + third[root], base + 31]
            for step in (0, 3, 6): p.play('brass', at + step / 2, 0.42, [base + 12, base + 19], 92, 0.004)
            for step in range(16): p.play('high', at + step / 4, 0.22, chord_[[0, 1, 2, 1][step % 4]] + (12 if step % 8 > 3 else 0), 62 + (16 if step % 4 == 0 else 0), 0.004)
            p.play('tremolo', at, 4, [base + 36], 54 + i)
        if part == 1: p.play('high', at, 3.9, [base + 24, base + 24 + third[root], base + 31], 60)
    song = [('D4', 3), ('E4', 1), ('F4', 3), ('A4', 1), ('G4', 3), ('E4', 1), ('D4', 4), ('D4', 3), ('F4', 1), ('A4', 3), ('C5', 1), ('Bb4', 2), ('A4', 1), ('G4', 1), ('A4', 3.6), (None, .4)]
    p.line('horn', 32, song, 92, 0.98)
    p.line('brass', 32, [(n and pitch(n) - 12, d) for n, d in song], 66, 0.95)
    for i, note in enumerate(['A4', 'Bb4', 'A4', 'G4']): p.play('horn', 64 + i * 4, 3.6, [note, pitch(note) - 12], 88)
    p.line('horn', 80, [('D5', 2), ('C5', 1), ('Bb4', 1), ('C5', 2), ('G4', 2), ('A4', 6)], 98)
    for at in (0, 32, 64): p.play('kit', at, 4, 49, 88); p.play('timpani', at, 2, 'D2', 104)
    for k in range(16): p.play('timpani', 92 + k / 4, 0.4, 'A2', 50 + k * 3.4, 0.004)
    p.play('swell', 92, 4, 60, 88)
    for at in (0, 8, 16, 24): p.swell('tremolo', at, 8, 40, 112, 0.85)
    return p


# ── Bosque dos Ecos: o outono parado ────────────────────────────────────────

def woods():
    p = Piece(80, 64, 2)
    p.part('flute', FLUTE, 96, 56, 90)
    p.part('echo', OCARINA, 74, 90, 115)
    p.part('clarinet', CLARINET, 66, 30, 90)
    p.part('harp', HARP, 84, 40, 80)
    p.part('strings', SLOW, 62, 76, 90)
    p.part('pizz', PIZZ, 78, 58, 60)
    p.part('glock', GLOCK, 42, 98, 110)
    p.part('bassoon', BASSOON, 62, 40, 80)
    phrases = [
        ([('A4', .5), ('C5', .5), ('F5', 1.5), ('E5', .5), ('C5', 1)], 'A5', ['D3', 'A3', 'E4', 'F4', 'A4'], ['F2', 'C4', 'E4', 'A4', 'C5']),
        ([('B4', .5), ('D5', .5), ('G5', 1.5), ('A5', .5), ('G5', 1)], 'E5', ['G2', 'D4', 'G4', 'B4', 'D5'], ['E3', 'B3', 'D4', 'G4', 'B4']),
        ([('C5', .5), ('E5', .5), ('A5', 1.5), ('G5', .5), ('E5', 1)], 'C5', ['A2', 'E3', 'C4', 'G4', 'C5'], ['F2', 'C4', 'E4', 'A4', 'C5']),
        ([('D5', .5), ('G5', .5), ('B5', 1.5), ('A5', .5), ('G5', 1)], 'A5', ['G2', 'D4', 'G4', 'B4', 'D5'], ['D3', 'A3', 'E4', 'F4', 'A4']),
        ([('F5', 1), ('D5', 1), ('Bb4', 1), ('C5', 1)], 'D5', ['Bb2', 'F3', 'D4', 'F4', 'A4'], ['G2', 'D4', 'F4', 'Bb4', 'D5']),
        ([('C5', .5), ('F5', .5), ('A5', 1.5), ('G5', .5), ('F5', 1)], 'G5', ['F2', 'C4', 'F4', 'A4', 'C5'], ['C3', 'G3', 'D4', 'E4', 'G4']),
        ([('A5', 1), ('F5', .5), ('E5', .5), ('D5', 2)], 'B4', ['D3', 'A3', 'D4', 'F4', 'A4'], ['G2', 'D4', 'F4', 'B4', 'D5']),
        ([('E5', 1.5), ('D5', .5), ('A4', 2)], 'E5', ['A2', 'E3', 'A3', 'D4', 'E4'], ['A2', 'E3', 'G3', 'D4', 'E4']),
    ]
    for i, (tune, rest, *harmony) in enumerate(phrases):
        at = i * 8
        strength = [60, 64, 68, 62, 64, 70, 64, 56][i]
        p.line('flute', at, [*tune, (rest, 3.4)], strength, 1.02)
        p.line('echo', at + 4, tune, strength * 0.7)
        for k, tones in enumerate(harmony):
            bar = at + k * 4
            for step, tone in enumerate([0, 1, 2, 3, 4, 3, 2, 1]): p.play('harp', bar + step / 2, 1.8, tones[tone], (62 if step == 0 else 44) + 4 * (step == 4))
            p.play('strings', bar, 4.1, [pitch(t) + 12 for t in tones[2:4]] + [tones[1]], 48)
            p.play('pizz', bar, 0.8, tones[0], 62); p.play('pizz', bar + 2.5, 0.8, tones[1], 44)
            if i % 2 == k: p.play('glock', bar + p.random.choice([1.5, 2.5, 3.5]), 2, pitch(tones[3]) + 24, 40)
        if i in (2, 3, 6): p.line('clarinet', at + 4, [(harmony[1][3], 2), (harmony[1][2], 1), (harmony[1][3], 1)], 54, 1.0)
        if i >= 4: p.line('bassoon', at, [(pitch(harmony[0][0]) + 12, 3), (pitch(harmony[0][1]), 1), (pitch(harmony[1][0]) + 12, 3.8)], 52)
        p.swell('strings', at, 8, 44, 88)
        p.swell('flute', at, 8, 84, 116, 0.35)
    return p


def woods_fight():
    """Uma caçada em seis por oito."""
    p = Piece(189, 144, 3)
    p.part('low', STRINGS, 100, 52, 40)
    p.part('bassoon', BASSOON, 88, 40, 50)
    p.part('bass', BASS, 104, 64, 30)
    p.part('clarinet', CLARINET, 74, 84, 60)
    p.part('flute', FLUTE, 72, 92, 60)
    p.part('horn', HORN, 100, 46, 85)
    p.part('tremolo', TREMOLO, 66, 78, 70)
    p.part('tom', TOM, 100, 58, 50)
    p.part('drum', TAIKO, 104, 66, 50)
    p.part('kit', KIT, 80, 70, 60)
    minor = {'D': 3, 'A': 3, 'G': 3}
    bars = ('D D C C D D A A ' 'D D C C Bb C D D ' 'D D F F C C G G ' 'Bb Bb F F G G A A ' 'D C D C Bb C D D ' 'D C D C G G A A').split()
    for i, root in enumerate(bars):
        at, part = i * 3, i // 16
        base = pitch(root + '2') + (12 if root in 'C' else 0)
        three = minor.get(root, 4)
        for step, tone in enumerate([0, 7, 12, 7, 12, 7]):
            strong = step in (0, 3)
            p.play('low', at + step / 2, 0.34, base + 12 + tone, 90 if strong else 62, 0.004)
            if part != 1 or strong: p.play('bassoon', at + step / 2, 0.3, base + tone, 80 if strong else 56, 0.004)
        p.play('bass', at, 1.2, base, 98); p.play('bass', at + 1.5, 0.9, base + (7 if i % 2 else 0), 78)
        p.play('drum', at, 1, 38, 100, 0.003)
        for step, note, force in ((1.5, 45, 74), (2, 47, 56), (2.5, 50, 64)): p.play('tom', at + step, 0.5, note, force + 5 * part, 0.004)
        for step in range(6): p.play('kit', at + step / 2, 0.2, 54 if step in (0, 3) else 70, 44 if step in (0, 3) else 34, 0.004)
        if i % 8 == 7:
            for k in range(6): p.play('tom', at + k / 2, 0.4, 41 + 2 * k, 74 + 7 * k, 0.003)
        if part == 2: p.play('tremolo', at, 3, [base + 24, base + 24 + three, base + 31], 66)
        elif i % 2 == 0: p.play('tremolo', at, 5.9, [base + 24 + 7], 46)
    # Trompas de caça, e as madeiras a fugir-lhes.
    call = [('D4', 1.5), ('A4', 1), ('A4', .5), ('D5', 3), ('C5', 1.5), ('G4', 1), ('E4', .5), ('G4', 3), ('F4', 1.5), ('A4', 1.5), ('D5', 1.5), ('F5', 1.5), ('E5', 4.5), (None, 1.5)]
    p.line('horn', 0, call, 88, 0.95)
    p.line('horn', 72, [('F4', 3), ('A4', 3), ('G4', 3), ('E4', 3)], 80); p.line('horn', 60, [('D4', 3), ('F4', 3), ('A4', 4.5), ('G4', 1.5)], 84)
    p.line('horn', 96, call, 100, 0.95)
    p.line('horn', 120, [('D5', 3), ('C5', 3), ('D5', 3), ('E5', 3), ('D5', 3), ('Bb4', 3), ('A4', 5.4)], 100)
    run = ['D5', 'E5', 'F5', 'A5', 'G5', 'F5', 'E5', 'F5', 'E5', 'C5', 'D5', 'A4']
    for at in (24, 30, 48, 54, 84, 90, 132): p.line('clarinet', at, [(n, .5) for n in run], 66, 0.9); p.line('flute', at + .5, [(pitch(n) + 12, .5) for n in run[:-1]], 52, 0.9)
    for at in (0, 48, 96): p.play('kit', at, 4, 49, 80)
    for at in (96, 108, 120, 132): p.swell('tremolo', at, 12, 60, 116, 0.9)
    return p


# ── Adro da Meia-Noite: onze badaladas ──────────────────────────────────────

ELEVEN = [0, 0, 1, 0, 0, 3, 0, 0, 1, 0, -2]


def bell_yard(second=False):
    """Onze por oito. A seguir ao décimo primeiro sino vem sempre um compasso calado."""
    p = Piece(180 if second else 165, 132, 5 if second else 4)
    p.part('low', STRINGS, 104, 52, 45)
    p.part('bass', BASS, 112, 64, 30)
    p.part('bells', BELLS, 104, 64, 100)
    p.part('choir', CHOIR, 100 if second else 90, 64, 100)
    p.part('tuba', TUBA, 92, 70, 60)
    p.part('brass', TROMBONE, 96, 48, 70)
    p.part('horn', HORN, 92, 80, 80)
    p.part('organ', ORGAN, 40, 64, 90)
    p.part('tremolo', TREMOLO, 74, 84, 70)
    p.part('drum', TAIKO, 118, 64, 50)
    p.part('timpani', TIMPANI, 104, 58, 60)
    p.part('kit', KIT, 90, 64, 60)
    shift = [0, 0, 0, 0, -4, -4, -2, -2, 1, 1, 0, 0] if second else [0, 0, 0, 0, 1, 1, 0, 0, -4, -4, -1, -1]
    root = pitch('D2')
    for i in range(24):
        at, k = i * 5.5, i % 12
        base = root + shift[k]
        for step, tone in enumerate(ELEVEN):
            head = step in (0, 3, 6, 9)
            if not (k == 11 and step >= 9): # o buraco onde devia estar o último tempo
                p.play('low', at + step / 2, 0.34, [base + 12 + tone] + ([base + tone] if head else []) + ([base + 24 + tone] if second else []), 100 if head else 70, 0.003)
            if head and not (k == 11 and step >= 9):
                p.play('bass', at + step / 2, 0.8, base, 104, 0.003)
                p.play('drum', at + step / 2, 1, [36, 43] if step == 0 else 43 + step // 3, 116 if step == 0 else 86, 0.003)
            elif second and step % 3 == 2: p.play('drum', at + step / 2, 0.5, 50, 62, 0.003)
        if k < 11: p.play('bells', at, 5, ['D4', 'D5'] if k % 2 == 0 else 'D4', 104 if k == 0 else 86)
        p.play('kit', at, 0.3, 76, 60); p.play('kit', at + 3, 0.3, 77, 46)
        if i % 2 == 0 and k < 10:
            chord_ = [base + 12, base + 19, base + 24, base + 27 if base != root - 4 and base != root + 1 and base != root - 2 else base + 28]
            p.play('choir', at, 10.8, chord_ + ([base + 36] if second else []), 84)
            p.play('organ', at, 10.8, [base, base + 12], 60)
            p.play('tremolo', at, 10.8, [base + 36, base + 43], 62)
            p.swell('tremolo', at, 11, 50, 110, 0.9)
        p.play('timpani', at, 2, base if base >= 38 else base + 12, 96)
    if second:
        # O tema de Lucius do fim para o princípio: "esse gesto era meu".
        back = [('D4', 1), ('E4', .5), ('F4', 3), ('D4', 1), ('A3', 5.5), ('D4', 1), ('F4', .5), ('G4', 3), ('D4', 1), ('Bb3', 5.5)]
        for at in (0, 66): p.line('horn', at, back, 104); p.line('brass', at, [(pitch(n) - 12, d) for n, d in back], 90)
        for at in (22, 88): p.line('brass', at, [('F4', 5.5), ('Eb4', 5.5), ('E4', 5.5), ('G4', 5.5), ('Bb4', 3), ('A4', 2.5), ('G4', 5.5), ('F4', 3), ('E4', 2.5)], 100); p.line('horn', at, [('D5', 11), ('C5', 11), ('Eb5', 11), ('D5', 5)], 92)
    else:
        toll = [('D3', 4.5), ('Eb3', 1), ('D3', 5.5), ('F3', 3), ('Eb3', 1.5), ('C3', 1), ('D3', 5.5)]
        for at in (0, 66): p.line('tuba', at, [(pitch(n) - 12, d) for n, d in toll], 98); p.line('brass', at, toll, 86)
        for at in (22, 88): p.line('horn', at, [('Bb3', 5.5), ('G3', 5.5), ('A3', 11), ('F3', 5.5), ('G3', 5.5), ('E3', 11)], 88); p.line('brass', at + 22, [('Bb2', 3), ('C3', 1.5), ('D3', 1), ('Bb2', 5.5), ('C#3', 9)], 92)
    for at in (0, 66): p.play('kit', at, 4, 49, 96); p.play('kit', at, 4, 36, 110)
    for at in (55, 121):
        for k in range(18): p.play('timpani', at + 5.5 + k / 4, 0.4, 'A2', 40 + k * 3.6, 0.004)
    return p


# ── Os outros lugares ───────────────────────────────────────────────────────
# A Wren tem sete notas só dela. Aparecem antes de Lucius saber de quem são.

WREN = [('C5', .5), ('F5', .5), ('G5', .5), ('A5', 1), ('F5', .5), ('C5', 1)]
GUITAR, ACCORDION, CALLIOPE, MARIMBA, TUBULAR, FIDDLE, HARMONIUM = 24, 21, 82, 12, 14, 40, 20
MINOR, MAJOR = (0, 3, 7), (0, 4, 7)


def up(tune, by): return [(n and pitch(n) + by, d) for n, d in tune]


def triad(root, octave=3):
    """Acorde pelo nome: `Dm`, `Bb`, `F`."""
    kind = MINOR if root.endswith('m') else MAJOR
    return [pitch(root.rstrip('m') + str(octave)) + i for i in kind]


def pads(p, part, roots, beats, octave=3, velocity=54, overlap=.1):
    for i, root in enumerate(roots): p.play(part, i * beats, beats + overlap, triad(root, octave), velocity)


def fitting(tune, at, roots, beats):
    """O eco cala as notas que já não cabem no acorde a que chega."""
    out = []
    for note, length in tune:
        chord = triad(roots[int(at // beats) % len(roots)]) if note else []
        out.append((None if any((pitch(note) - n) % 12 in (1, 11) for n in chord) else note, length)); at += length
    return out


def sanctuary():
    """O santuário: um coro que copia, e as penas a raspar por baixo."""
    p = Piece(80, 64, 11)
    p.part('choir', CHOIR, 84, 64, 115); p.part('organ', HARMONIUM, 46, 50, 100); p.part('voice', OOH, 92, 74, 110); p.part('echo', CELESTA, 70, 92, 115)
    p.part('pens', PIZZ, 72, 38, 50); p.part('bass', BASS, 66, 60, 60); p.part('bells', BELLS, 48, 90, 115)
    roots = 'Dm Dm Am Am Bb Bb F C Gm Gm Dm Dm Bb C Am Dm'.split()
    pads(p, 'choir', roots, 4, 3, 56); pads(p, 'organ', roots, 4, 2, 44)
    lines = [[('A4', 2), ('D5', 1), ('E5', 1), ('F5', 3), ('E5', 1)], [('C5', 2), ('E5', 1), ('D5', 1), ('C5', 4)], [('D5', 2), ('F5', 1), ('G5', 1), ('A5', 2), ('G5', 2)], [('F5', 1.5), ('E5', .5), ('D5', 2), ('E5', 4)],
             [('G5', 2), ('F5', 1), ('D5', 1), ('Bb4', 4)], [('A4', 1), ('D5', 1), ('F5', 1), ('E5', 1), ('D5', 4)], [('F5', 2), ('D5', 1), ('F5', 1), ('G5', 2), ('E5', 2)], [('E5', 1.5), ('C5', .5), ('A4', 2), ('D5', 4)]]
    for i, line in enumerate(lines):
        p.line('voice', i * 8, line, 62 + 6 * (i in (2, 4, 6)), 1.03); p.line('echo', i * 8 + 4, fitting(line, i * 8 + 4, roots, 4), 40, 1.2)
    for i, root in enumerate(roots):
        t = triad(root, 4)
        for k in range(16):
            if (k * 5 + i) % 7 < 4: p.play('pens', i * 4 + k / 4, .2, t[(k + i) % 3] + (12 if k % 5 == 0 else 0), 34 + 14 * (k % 4 == 0), .004)
        p.play('bass', i * 4, 3.9, triad(root, 2)[0], 58)
        if i % 4 == 3: p.play('bells', i * 4, 4, triad(root, 4)[0], 50)
    for at in range(0, 64, 16): p.swell('choir', at, 16, 46, 104, .55)
    return p


def harbor():
    """O porto: uma barcarola de domingo, com o baloiço do barco."""
    p = Piece(120, 96, 12)
    p.part('box', ACCORDION, 66, 54, 80); p.part('fiddle', FIDDLE, 78, 78, 95); p.part('guitar', GUITAR, 92, 40, 70); p.part('strings', SLOW, 62, 64, 95); p.part('bass', BASS, 82, 60, 50); p.part('wren', OCARINA, 56, 96, 115)
    roots = 'F F C C Dm Dm Bb Bb F F C C Gm C F F Dm Dm Am Am Bb Bb F C Dm Dm Gm Gm Bb C F F'.split()
    pads(p, 'strings', roots, 3, 3, 50)
    tune = [('A4', 2), ('C5', 1), ('F5', 2), ('E5', 1), ('G5', 2), ('E5', 1), ('C5', 3), ('D5', 2), ('F5', 1), ('A5', 2), ('G5', 1), ('F5', 2), ('D5', 1), ('Bb4', 3),
            ('A4', 2), ('C5', 1), ('F5', 2), ('A5', 1), ('G5', 2), ('E5', 1), ('C5', 3), ('D5', 1), ('Bb4', 1), ('G4', 1), ('E5', 2), ('D5', 1), ('F5', 6)]
    p.line('box', 0, tune, 60, 1.0)
    p.line('fiddle', 48, [('F5', 2), ('A5', 1), ('D6', 3), ('C6', 2), ('B5', 1), ('A5', 3), ('Bb5', 2), ('A5', 1), ('F5', 2), ('D5', 1), ('A5', 2), ('F5', 1), ('G5', 3), ('F5', 2), ('A5', 1), ('D6', 2), ('A5', 1), ('Bb5', 2), ('G5', 1), ('D5', 3), ('D5', 1), ('F5', 1), ('Bb5', 1), ('G5', 2), ('E5', 1), ('F5', 5.6)], 66, 1.0)
    p.line('box', 48, fitting(up(tune[14:], -12), 48, roots, 3), 38)
    for at in (21, 45, 93): p.line('wren', at, up([(n, d * .5) for n, d in WREN], 12), 44, 1.2)
    for i, root in enumerate(roots):
        low, *t = triad(root, 2)[0], *triad(root, 3)
        p.play('bass', i * 3, 1.6, low, 66); p.play('guitar', i * 3, 1.4, low + 12, 62)
        for k, note in ((1, t[1]), (1.5, t[2]), (2, t[0] + 12), (2.5, t[2])): p.play('guitar', i * 3 + k, 1.2, note, 46)
    for at in range(0, 96, 12): p.swell('strings', at, 12, 40, 92); p.swell('box', at, 12, 80, 118, .4)
    return p


def foundry():
    """A fundição: o trabalho que não para, e um homem a trautear por cima."""
    p = Piece(100, 80, 13)
    p.part('cello', CELLO, 100, 46, 60); p.part('low', STRINGS, 84, 58, 50); p.part('horn', HORN, 84, 74, 90); p.part('hum', BASSOON, 80, 40, 85); p.part('drum', TAIKO, 96, 64, 60); p.part('steel', TUBULAR, 50, 90, 110); p.part('kit', KIT, 70, 70, 80); p.part('bass', BASS, 88, 64, 40)
    roots = 'Dm Dm Bb Bb Gm Gm Am Am Dm Dm F F Gm Bb Am Am Dm C Bb Dm'.split()
    for i, root in enumerate(roots):
        t = triad(root, 2)
        for k, step in enumerate((0, 0, 2, 0, 1, 0, 2, 0)): p.play('low', i * 4 + k / 2, .36, t[step] + 12, 70 if k % 4 == 0 else 48, .005)
        p.play('bass', i * 4, 3.6, t[0], 74)
        p.play('drum', i * 4, 1, 38, 92, .004); p.play('drum', i * 4 + 2.5, .6, 45, 58, .004)
        # A bigorna cai sempre no mesmo sítio, e o martelo mais leve responde.
        p.play('kit', i * 4 + 1, .2, 76, 58, .003); p.play('kit', i * 4 + 3, .2, 76, 50, .003); p.play('kit', i * 4 + 3.5, .2, 77, 34, .003)
        if i % 4 == 2: p.play('steel', i * 4 + 1, 4, t[0] + 24, 58)
    song = [('D3', 2), ('F3', 1), ('G3', 1), ('A3', 3), ('G3', 1), ('F3', 2), ('D3', 2), ('F3', 4), ('G3', 2), ('Bb3', 1), ('A3', 1), ('G3', 3), ('F3', 1), ('E3', 2), ('G3', 2), ('A3', 4)]
    p.line('hum', 0, song, 70, 1.0); p.line('cello', 32, song[:8], 78, 1.02)
    p.line('horn', 32, up([('A3', 4), ('D4', 4), ('C4', 4), ('A3', 4), ('Bb3', 4), ('D4', 4), ('C4', 4), ('E4', 4)], 0), 62, .98)
    p.line('cello', 64, [('D4', 2), ('F4', 1), ('E4', 1), ('E4', 3), ('C4', 1), ('D4', 2), ('Bb3', 2), ('D4', 3.6)], 84); p.line('hum', 64, up(song[:5], 0), 58)
    for at in range(0, 80, 16): p.swell('horn', at, 16, 60, 112)
    return p


def winter():
    """O inverno: quase nada, e um violino que não quer acabar a frase."""
    p = Piece(75, 60, 14)
    p.part('glock', GLOCK, 62, 88, 118); p.part('celesta', CELESTA, 82, 44, 110); p.part('violin', FIDDLE, 82, 66, 110); p.part('tremolo', TREMOLO, 44, 78, 110); p.part('strings', SLOW, 66, 56, 105); p.part('harp', HARP, 64, 30, 100); p.part('bass', BASS, 56, 64, 80)
    roots = 'F Am Dm Bb F C Bb C Dm Am Bb F Gm Dm C'.split()
    pads(p, 'strings', roots, 4, 3, 46)
    for i, root in enumerate(roots):
        t = triad(root, 5)
        for k, step in enumerate((0, 1, 2, 1)): p.play('celesta', i * 4 + k + .5 * (i % 2 and k == 3), 2.2, t[step] + (12 if k == 2 and i % 3 == 0 else 0), 44 + 8 * (k == 0))
        p.play('tremolo', i * 4, 4.1, [t[0], t[2]], 34); p.play('bass', i * 4, 3.8, triad(root, 2)[0], 46)
        if i % 5 == 4:
            for k in range(6): p.play('harp', i * 4 + 2 + k * .16, 2.5, triad(root, 3 + k // 3)[k % 3], 42)
    p.line('violin', 8, [('F5', 3), ('E5', 1), ('D5', 4), ('C5', 2), ('F5', 1), ('G5', 1), ('E5', 4), ('D5', 3), ('F5', 1), ('G5', 3.4), (None, .6)], 60, 1.04)
    p.line('violin', 32, [('A5', 3), ('F5', 1), ('E5', 2), ('C5', 2), ('D5', 3), ('Bb4', 1), ('C5', 4), ('D5', 2), ('G5', 2), ('F5', 3), ('D5', 1), ('E5', 3.2)], 68, 1.04)
    for at, by in ((4, 12), (28, 12), (52, 24)): p.line('glock', at, up(WREN, by), 40, 1.8)
    for at in range(0, 60, 12): p.swell('strings', at, 12, 38, 90); p.swell('violin', at, 12, 70, 116, .45)
    return p


def carnival():
    """A feira: uma valsa de carrossel que já deu voltas a mais."""
    p = Piece(150, 120, 15)
    p.part('organ', CALLIOPE, 52, 56, 95); p.part('box', BOX, 92, 84, 100); p.part('tuba', TUBA, 82, 60, 50); p.part('chords', ACCORDION, 48, 44, 70); p.part('flute', FLUTE, 74, 76, 85); p.part('kit', KIT, 56, 64, 60); p.part('low', OOH, 44, 64, 110)
    roots = 'F F C C C C F F F F Bb Bb Gm C F F Dm Dm Am Am Bb Bb F F Gm Gm Dm Dm Bb C Am Dm Bb Bb F F Gm C F F'.split()
    for i, root in enumerate(roots):
        t = triad(root, 3)
        p.play('tuba', i * 3, .8, triad(root, 2)[0 if i % 2 == 0 else 2] - (0 if i % 2 == 0 else 12) , 74)
        for k in (1, 2): p.play('chords', i * 3 + k, .42, t, 46)
        p.play('kit', i * 3, .2, 36, 48); p.play('kit', i * 3 + 1, .2, 54, 30); p.play('kit', i * 3 + 2, .2, 54, 24)
        if 16 <= i < 32: p.play('low', i * 3, 3.05, [n + 12 for n in t], 44)
    a = [('A5', 1), ('C6', 1), ('A5', 1), ('F5', 2), ('C5', 1), ('G5', 1), ('A5', 1), ('G5', 1), ('E5', 3), ('G5', 1), ('Bb5', 1), ('G5', 1), ('E5', 2), ('C5', 1), ('A5', 1), ('G5', 1), ('E5', 1), ('F5', 3)]
    p.line('box', 0, a, 66, 1.1); p.line('organ', 24, [('A5', 1), ('C6', 1), ('A5', 1), ('F5', 2), ('A5', 1), ('D6', 1), ('C6', 1), ('Bb5', 1), ('F5', 3), ('G5', 1), ('Bb5', 1), ('D6', 1), ('C6', 1), ('Bb5', 1), ('E5', 1), ('F5', 5.5)], 58, .9)
    p.line('flute', 48, [('D5', 2), ('F5', 1), ('A5', 3), ('G5', 2), ('E5', 1), ('C5', 3), ('D5', 2), ('F5', 1), ('Bb5', 3), ('A5', 2), ('G5', 1), ('F5', 3), ('G5', 2), ('A5', 1), ('Bb5', 3), ('A5', 2), ('F5', 1), ('D5', 3), ('F5', 2), ('D5', 1), ('E5', 3), ('C5', 2), ('E5', 1), ('D5', 3)], 62, 1.0)
    for at in (51, 75): p.line('box', at, up([(n, d) for n, d in WREN], 12), 48, 1.3)
    p.line('organ', 96, [('D6', 1), ('F6', 1), ('D6', 1), ('Bb5', 3), ('C6', 1), ('A5', 1), ('F5', 1), ('C5', 3), ('Bb5', 1), ('G5', 1), ('D5', 1), ('E5', 1), ('G5', 1), ('C6', 1), ('F5', 5.5)], 54, .9); p.line('box', 96, up([('D6', 3), ('Bb5', 3), ('C6', 3), ('A5', 3), ('Bb5', 3), ('G5', 3), ('F5', 6)], 0), 56)
    return p


def paradox():
    """O avesso: o tema de Lucius ao contrário, e o eco dele a chegar primeiro."""
    p = Piece(80, 64, 16)
    p.part('glass', CELESTA, 88, 40, 118); p.part('clarinet', CLARINET, 78, 76, 100); p.part('choir', OOH, 72, 64, 118); p.part('strings', SLOW, 74, 52, 100); p.part('marimba', MARIMBA, 60, 92, 90); p.part('bass', BASS, 80, 64, 70); p.part('swell', REVERSE, 40, 64, 90)
    roots = 'Dm Dm Ebm Ebm Bb Bb Am Am Gm Gm Ebm Ebm Bb F Am Dm'.replace('Ebm', 'Eb').split()
    pads(p, 'strings', roots, 4, 3, 48); pads(p, 'choir', roots, 4, 4, 40)
    back = [[('D5', 1), ('E5', .5), ('F5', 1.5), ('D5', 1), ('A4', 4)], [('Eb5', 1), ('F5', .5), ('G5', 1.5), ('Eb5', 1), ('Bb4', 4)], [('F5', 1), ('A5', .5), ('Bb5', 1.5), ('F5', 1), ('D5', 4)], [('D5', 1), ('E5', .5), ('C5', 1.5), ('E5', 1), ('A4', 4)]]
    for i in range(8):
        line = back[i % 4]
        p.line('glass', i * 8, line, 50 + 6 * (i > 3), 1.6)
        p.line('clarinet', i * 8 + 4, fitting(up(line[:4], -12), i * 8 + 4, roots, 4), 54, 1.0)
    for i, root in enumerate(roots):
        t = triad(root, 4)
        for k in range(7): p.play('marimba', i * 4 + k * 4 / 7, .5, t[(k * 2) % 3] + (12 if k % 3 == 0 else 0), 34 + 8 * (k == 0), .004)
        p.play('bass', i * 4, 3.9, triad(root, 2)[0], 60)
        if i % 4 == 3: p.play('swell', i * 4 + 1, 3, 60, 52)
    for at in range(0, 64, 16): p.swell('choir', at, 16, 30, 104, .7); p.swell('strings', at, 16, 46, 96)
    return p


def evening():
    """Evenfall de volta: o mesmo tema, agora com gente à mesa."""
    p = Piece(80, 64, 17)
    p.part('guitar', GUITAR, 104, 44, 70); p.part('clarinet', CLARINET, 82, 72, 85); p.part('violin', FIDDLE, 58, 86, 95); p.part('strings', SLOW, 66, 56, 90); p.part('bass', BASS, 84, 62, 50); p.part('echo', CELESTA, 62, 96, 115); p.part('piano', PIANO, 72, 58, 75)
    roots = 'F Dm Bb C F Am Bb C Dm Am Bb F Gm Bb C F'.split()
    pads(p, 'strings', roots, 4, 3, 48)
    for i, root in enumerate(roots):
        low, t = triad(root, 2)[0], triad(root, 3)
        p.play('bass', i * 4, 1.9, low, 62); p.play('bass', i * 4 + 2.5, 1.3, low + 7, 48)
        for k, note in enumerate((low + 12, t[1], t[2], t[0] + 12, t[2], t[1] + 12, t[2], t[0] + 12)): p.play('guitar', i * 4 + k / 2, 1.4, note, 58 if k == 0 else 42)
    one = [('C5', 1), ('F5', 1), ('A5', 1.5), ('G5', .5), ('F5', 3), (None, 1)]
    p.line('clarinet', 0, one, 62); p.line('echo', 4, one[:5], 38, 1.5)
    p.line('clarinet', 8, [('D5', 1), ('F5', 1), ('Bb5', 1.5), ('A5', .5), ('G5', 3), (None, 1)], 64); p.line('clarinet', 16, [('A5', 1), ('C6', 1), ('A5', 1.5), ('G5', .5), ('E5', 3), (None, 1)], 68); p.line('clarinet', 24, [('F5', 1), ('D5', 1), ('Bb4', 1), ('D5', 1), ('C5', 3), (None, 1)], 60)
    p.line('violin', 32, [('D5', 2), ('F5', 1), ('A5', 1), ('C6', 3), ('A5', 1), ('Bb5', 2), ('F5', 2), ('A5', 4), ('Bb5', 2), ('G5', 2), ('F5', 2), ('D5', 2), ('E5', 2), ('G5', 2), ('F5', 3.6)], 62, 1.03)
    for at in (28, 44, 60): p.line('piano', at, up(WREN, 12 if at == 44 else 0), 46, 1.4)
    for at in range(0, 64, 8): p.swell('strings', at, 8, 46, 90)
    return p


def drums(p, bars, beats, roots, power=1.0, swing=(0, 1.5, 3)):
    """O chão dos combates: tambores, relógio e baixo."""
    for i in range(bars):
        at, low = i * beats, triad(roots[i % len(roots)], 2)[0]
        for step in swing:
            p.play('drum', at + step, 1, [38, 50] if step == 0 else 45, (108 if step == 0 else 84) * power, .003)
            p.play('bass', at + step, .5, low, 98 * power, .004)
        for beat in range(int(beats)): p.play('kit', at + beat, .2, 76 if beat % 2 == 0 else 77, 58 if beat % 2 == 0 else 44, .002)
        if i % 4 == 3:
            for k in range(4): p.play('drum', at + beats - 1 + k / 4, .5, 43 + 2 * k, 70 + 9 * k, .003)


def forge_fight():
    """Combate na fundição: tudo bate, e bate a tempo."""
    p = Piece(130, 104, 18)
    p.part('low', STRINGS, 104, 50, 40); p.part('bass', BASS, 106, 64, 30); p.part('brass', TROMBONE, 98, 74, 70); p.part('horn', HORN, 98, 44, 80); p.part('drum', TAIKO, 114, 64, 50); p.part('kit', KIT, 92, 64, 60); p.part('steel', TUBULAR, 66, 88, 90); p.part('tremolo', TREMOLO, 66, 80, 70)
    roots = 'Dm Dm F C Dm Dm Bb Am Gm Gm Dm Dm Bb C Am Am Dm F C Gm Dm F Bb A Dm Dm'.split()
    drums(p, 26, 4, roots, 1, (0, 1.5, 2.5))
    for i, root in enumerate(roots):
        at, t = i * 4, triad(root, 2)
        for step in range(8): p.play('low', at + step / 2, .3, [t[0] + 12] + ([t[2]] if step in (0, 3, 6) else []) if step != 5 else [t[1] + 12], 98 if step in (0, 3, 5) else 68, .004)
        for step in (1, 3): p.play('kit', at + step, .2, 56, 66, .002)
        if i % 2 == 0: p.play('steel', at, 3, t[0] + 24, 70)
        if i >= 8: p.play('tremolo', at, 3.9, [n + 24 for n in t], 50 + i)
        if i >= 16:
            for step in (0, 1.5, 3): p.play('brass', at + step, .4, [t[0] + 12, t[2] + 12], 90, .004)
    song = [('D4', 1.5), ('F4', .5), ('G4', 2), ('A4', 3), ('G4', 1), ('F4', 1.5), ('A4', .5), ('C5', 2), ('G4', 4), ('D4', 1.5), ('F4', .5), ('G4', 2), ('A4', 3), ('C5', 1), ('D5', 2), ('Bb4', 2), ('A4', 3.6), (None, .4)]
    p.line('horn', 0, song, 90, .96); p.line('brass', 32, [('G3', 3), ('Bb3', 1), ('D4', 4), ('F4', 3), ('E4', 1), ('D4', 4), ('F4', 3), ('D4', 1), ('E4', 3), ('G4', 1), ('E4', 4), ('A3', 3.6)], 88, .96)
    p.line('horn', 64, up(song, 0), 100, .96); p.line('horn', 96, [('D5', 4), ('D5', 1.5), ('C5', .5), ('A4', 1.6)], 100)
    for at in (0, 32, 64): p.play('kit', at, 4, 49, 90)
    return p


def carnival_fight():
    """Combate na feira: a valsa perde o travão."""
    p = Piece(190, 150, 19)
    p.part('low', STRINGS, 98, 52, 40); p.part('bass', BASS, 102, 64, 30); p.part('organ', CALLIOPE, 60, 82, 70); p.part('brass', TROMBONE, 84, 44, 70); p.part('flute', FLUTE, 72, 92, 60); p.part('box', BOX, 74, 30, 80); p.part('drum', TAIKO, 104, 64, 50); p.part('kit', KIT, 88, 64, 60); p.part('tremolo', TREMOLO, 60, 78, 70)
    roots = 'Dm Dm Gm Gm Am Am Dm Dm F F C C Bb Bb Am Am Dm Dm Bb Bb Gm Gm A Dm Dm C Bb Am Gm Gm Am Am F F Gm Gm Bb C Dm Dm Gm Gm Dm Dm Bb Gm A Dm Dm Dm'.split()
    drums(p, 50, 3, roots, .92, (0, 2))
    for i, root in enumerate(roots):
        at, t = i * 3, triad(root, 3)
        p.play('low', at, .4, [t[0] - 12, t[0]], 98, .004)
        for k in (1, 2): p.play('low', at + k, .3, t[1:], 74, .004)
        p.play('tremolo', at, 2.95, [t[0] + 12, t[1] + 12], 44 + 8 * (i > 31))
        if 16 <= i < 32 or i >= 40: p.play('brass', at, .8, [t[0], t[2]], 82, .004)
    spin = [('D6', .5), ('C#6', .5), ('D6', .5), ('F6', .5), ('E6', .5), ('D6', .5)]
    a = [('A5', 1), ('D6', 1), ('A5', 1), ('F5', 2), ('D5', 1), ('Bb5', 1), ('D6', 1), ('Bb5', 1), ('G5', 3), ('E5', 1), ('A5', 1), ('C6', 1), ('E6', 2), ('C6', 1), ('D6', 1), ('A5', 1), ('F5', 1), ('D5', 3)]
    for at in (0, 48, 120): p.line('organ', at, a, 74, .85); p.line('box', at, up(a, 0), 60)
    for at in (24, 30, 72, 78, 84, 108, 144): p.line('flute', at, spin, 66, .8)
    p.line('brass', 24, [('F4', 3), ('A4', 3), ('G4', 3), ('E4', 3), ('F4', 3), ('D4', 3), ('E4', 5.5)], 88); p.line('brass', 96, [('F4', 3), ('A4', 3), ('Bb4', 3), ('G4', 3), ('Bb4', 3), ('C5', 3), ('D5', 5.5)], 96)
    for at in (0, 48, 96): p.play('kit', at, 4, 49, 84)
    return p


def warden():
    """Um guardião: alguém que se recusa a acabar. O baixo desce sempre os mesmos quatro degraus e volta a subi-los."""
    p = Piece(140, 112, 20)
    p.part('low', STRINGS, 106, 50, 40); p.part('bass', BASS, 108, 64, 30); p.part('choir', CHOIR, 96, 64, 100); p.part('horn', HORN, 100, 42, 80); p.part('brass', TROMBONE, 88, 78, 70); p.part('organ', ORGAN, 38, 64, 90); p.part('drum', TAIKO, 116, 64, 50); p.part('timpani', TIMPANI, 98, 58, 60); p.part('kit', KIT, 86, 64, 60); p.part('high', TREMOLO, 72, 84, 70)
    roots = 'Dm C Bb A Dm C Bb A Gm F Eb D Gm Am Bb A Dm C Bb A F C Gm A Bb C Dm A'.split()
    drums(p, 28, 4, roots, 1, (0, 1.5, 3))
    for i, root in enumerate(roots):
        at, t = i * 4, triad(root, 2)
        for step, k in enumerate((0, 0, 1, 0, 2, 0, 1, 0)): p.play('low', at + step / 2, .32, [t[k] + 12] + ([t[0]] if step % 3 == 0 else []), 98 if step % 3 == 0 else 70, .004)
        if i >= 4: p.play('choir', at, 3.95, [n + 24 for n in t] + [t[0] + 12], 78 + (i > 15) * 10); p.play('organ', at, 3.95, [t[0], t[0] + 12], 56)
        p.play('high', at, 3.9, [t[0] + 36, t[2] + 24], 54 + i)
    song = [('A4', 3), ('F4', 1), ('G4', 2), ('E4', 2), ('F4', 3), ('D4', 1), ('E4', 3.6), (None, .4)]
    p.line('horn', 16, song, 92); p.line('horn', 32, [('Bb4', 3), ('G4', 1), ('A4', 2), ('F4', 2), ('G4', 3), ('Eb4', 1), ('F#4', 4), ('G4', 2), ('Bb4', 2), ('C5', 2), ('A4', 2), ('D5', 3), ('Bb4', 1), ('C#5', 3.6), (None, .4)], 96)
    p.line('horn', 64, up(song, 0), 102); p.line('brass', 64, up(song, -12), 90); p.line('horn', 80, [('C5', 3), ('A4', 1), ('G4', 2), ('E4', 2), ('Bb4', 3), ('G4', 1), ('A4', 4), ('D5', 3), ('F5', 1), ('E5', 2), ('C5', 2), ('D5', 2), ('A4', 2), ('C#5', 3.4)], 104)
    for at in (0, 32, 64, 96): p.play('kit', at, 4, 49, 92); p.play('timpani', at, 2, 'D2', 100)
    for k in range(14): p.play('timpani', 108.5 + k / 4, .4, 'A2', 50 + k * 3.6, .004)
    return p


def father():
    """O Pai: o tema de Lucius, e três segundos depois outra vez, e outra vez, cada vez mais alto."""
    p = Piece(80, 64, 21)
    p.part('piano', PIANO, 110, 58, 80); p.part('horn', HORN, 100, 44, 90); p.part('cello', CELLO, 96, 52, 80); p.part('low', STRINGS, 92, 60, 60); p.part('choir', CHOIR, 92, 70, 110); p.part('bass', BASS, 96, 64, 50); p.part('drum', TAIKO, 112, 64, 70); p.part('violin', FIDDLE, 84, 82, 100); p.part('kit', KIT, 70, 64, 60)
    roots = 'Dm Bb Gm Eb Bb Gm A A Dm Bb Gm C Bb Gm Eb A'.split()
    tunes = [[('A4', 1), ('D5', 1), ('F5', 1.5), ('E5', .5)], [('Bb4', 1), ('D5', 1), ('G5', 1.5), ('F5', .5)], [('D5', 1), ('F5', 1), ('Bb5', 1.5), ('A5', .5)], [('A5', 1.5), ('G5', .5), ('E5', 1), ('D5', 1)]]
    for i in range(8):
        tune = tunes[i % 4]
        p.line('piano', i * 8, tune, 74 + 3 * i, 1.1); p.line('piano', i * 8, up(tune, -12), 62 + 3 * i, 1.1)
        p.line('horn', i * 8 + 4, up(tune, -12), 74 + 3 * i, 1.02)
        if i >= 4: p.line('violin', i * 8, up(tune, 12), 62 + 4 * i, 1.03); p.line('violin', i * 8 + 4, up(tune, 0), 58 + 4 * i, 1.03)
    for i, root in enumerate(roots):
        at, t = i * 4, triad(root, 2)
        p.play('bass', at, 3.9, t[0], 84); p.play('choir', at, 4.05, [n + 24 for n in t], 48 + 3 * i)
        for k in range(16): p.play('low', at + k / 4, .2, t[(0, 1, 2, 1)[k % 4]] + 12, (84 if k % 4 == 0 else 54) + i, .004)
        # Um, dois, três. O quarto tempo fica sempre por bater.
        for beat in range(3): p.play('drum', at + beat, 1, 38 if beat == 0 else 43, 104 - 12 * beat, .003); p.play('kit', at + beat, .2, 76, 56, .002)
        p.line('cello', at, [(t[0] + 12, 2), (t[2] + 12, 2)], 70)
    for at in range(0, 64, 16): p.swell('choir', at, 16, 56, 118, .8)
    return p


def ending():
    """O fim: o tema dele, e o eco que há vinte horas o repete três segundos depois diz, enfim, o dela."""
    p = Piece(80, 72, 22)
    p.part('piano', PIANO, 108, 56, 90); p.part('echo', CELESTA, 98, 90, 115); p.part('box', BOX, 60, 98, 110); p.part('strings', SLOW, 88, 52, 100); p.part('cello', CELLO, 88, 44, 90); p.part('violin', FIDDLE, 74, 76, 110); p.part('horn', HORN, 66, 40, 100); p.part('choir', OOH, 60, 70, 118); p.part('bass', BASS, 80, 64, 60); p.part('harp', HARP, 76, 34, 100)
    roots = 'F Dm Bb C F Am Bb C Dm Am Bb F Gm C F F F F'.split()
    pads(p, 'strings', roots, 4, 3, 52)
    his = [[('C5', 1), ('F5', 1), ('A5', 1.5), ('G5', .5)], [('D5', 1), ('F5', 1), ('Bb5', 1.5), ('A5', .5)], [('A5', 1), ('C6', 1), ('A5', 1.5), ('G5', .5)], [('F5', 1), ('D5', 1), ('Bb5', 1), ('G5', 1)], [('A5', 1.5), ('F5', .5), ('E5', 1), ('C5', 1)], [('D5', 1), ('F5', 1), ('A5', 1), ('C6', 1)], [('Bb5', 1.5), ('G5', .5), ('E5', 1), ('G5', 1)], [('F5', 4)]]
    for i, tune in enumerate(his):
        at = i * 8
        p.line('piano', at, [*tune, (tune[-1][0], 3.4)] if i < 7 else tune, 58 + 3 * min(i, 5), 1.1)
        p.line('echo', at + 4, up(WREN, 12 if i % 2 else 0), 50 + 2 * i, 1.5); p.line('box', at + 4, up(WREN, 12), 30 + 2 * i)
        if i >= 4: p.line('violin', at, [(n, d) for n, d in up(tune, 0)] + [(pitch(tune[-1][0]), 3.6)] if i < 7 else [('A5', 6)], 60, 1.03); p.line('cello', at, [(n, d) for n, d in up(tune, -12)], 66)
    for i, root in enumerate(roots):
        at, low, t = i * 4, triad(root, 2)[0], triad(root, 3)
        p.play('bass', at, 3.9, low, 54); p.play('piano', at, 3.4, [low + 12, t[2]], 40)
        if i >= 8: p.play('choir', at, 4.1, [n + 12 for n in t], 40); p.play('horn', at, 4, [t[0], t[2]], 44)
        if i >= 4 or i == 0:
            for k, n in enumerate((low + 12, t[1], t[2], t[0] + 12, t[1] + 12, t[2] + 12)): p.play('harp', at + k * .5, 2.6, n, 38 + 2 * k)
    p.line('echo', 64, up([(n, d * 1.5) for n, d in WREN], 12), 46, 1.6); p.play('piano', 70, 2, ['F3', 'C4', 'A4', 'F5'], 44)
    for at in range(0, 72, 8): p.swell('strings', at, 8, 52, 98 + min(at // 4, 14))
    return p


def remembrance():
    """Uma coisa dela na mão dele: o piano procura as sete notas, e só à terceira as encontra todas."""
    p = Piece(66, 44, 23)
    p.part('piano', PIANO, 108, 58, 95); p.part('strings', SLOW, 60, 56, 105); p.part('cello', CELLO, 70, 46, 95); p.part('box', BOX, 44, 96, 115)
    roots = 'F Dm Bb C F Am Bb C Dm Bb F'.split()
    pads(p, 'strings', roots, 4, 3, 44)
    for i, root in enumerate(roots):
        low, t = triad(root, 2)[0], triad(root, 3)
        for k, n in enumerate((low, t[2], t[0] + 12, t[2])): p.play('piano', i * 4 + k, 2.4, n, 46 if k == 0 else 34)
    p.line('piano', 1, [('C5', .5), ('F5', .5), ('G5', 2)], 54, 1.4); p.line('piano', 9, [('C5', .5), ('F5', .5), ('G5', .5), ('F5', 2.5)], 56, 1.4)
    p.line('piano', 17, [(n, d * 1.25) for n, d in WREN], 62, 1.5); p.line('piano', 25, [('D5', 1), ('F5', 1), ('Bb5', 1.5), ('A5', .5), ('G5', 3)], 60, 1.2)
    p.line('piano', 33, [('A5', 1), ('F5', 1), ('D5', 1), ('F5', 1), ('D5', 1), ('Bb4', 2), ('C5', 3.6)], 56, 1.2)
    p.line('cello', 16, [('A3', 4), ('C4', 4), ('D4', 4), ('E4', 4), ('F4', 4), ('D4', 4), ('C4', 3.6)], 52); p.line('box', 21, up(WREN, 12), 34, 1.6)
    for at in range(0, 44, 4): p.swell('strings', at, 4, 48, 84)
    return p


# ── Remates: tocam uma vez ──────────────────────────────────────────────────

def memory():
    """Uma lembrança que volta: a harpa sobe, e a celesta diz o tema."""
    p = Piece(100, 7.5)
    p.part('harp', HARP, 110, 44, 90); p.part('celesta', CELESTA, 112, 80, 100); p.part('choir', OOH, 90, 64, 110); p.part('strings', SLOW, 86, 56, 90); p.part('glock', GLOCK, 60, 90, 110)
    for i, n in enumerate(['D3', 'A3', 'D4', 'E4', 'F4', 'A4', 'D5', 'E5', 'F5', 'A5', 'D6']): p.play('harp', i * 0.09, 3, n, 60 + 3 * i)
    p.line('celesta', 1.1, [('A5', .5), ('D6', .5), ('F6', .75), ('E6', .25), ('D6', 3)], 92, 1.5)
    p.line('glock', 1.1, [('A5', .5), ('D6', .5), ('F6', .75), ('E6', .25), ('A6', 3)], 60)
    p.play('strings', 0.4, 5.6, ['D3', 'A3', 'F4', 'E4'], 84); p.play('choir', 0.4, 5.6, ['A4', 'D5', 'F5'], 84)
    p.swell('strings', 0.4, 6, 50, 120, 0.35); p.swell('choir', 0.4, 6, 40, 120, 0.4)
    return p


def rest():
    """O dia acaba: o tema fecha em maior, com a décima segunda badalada."""
    p = Piece(80, 14)
    p.part('piano', PIANO, 104, 58, 80); p.part('celesta', CELESTA, 90, 88, 110); p.part('strings', SLOW, 96, 54, 90); p.part('horn', HORN, 84, 44, 90); p.part('choir', CHOIR, 74, 70, 110); p.part('bells', BELLS, 104, 64, 110); p.part('bass', BASS, 84, 64, 60); p.part('harp', HARP, 90, 36, 90)
    p.line('piano', 0, [('A4', 1), ('D5', 1), ('F5', 1.5), ('G5', .5), ('F#5', 8)], 76, 1.1); p.line('celesta', 4, [('A5', 1), ('D6', 1), ('F#6', 1.5), ('G6', .5), ('A6', 4)], 58)
    for at, root, upper in ((0, 'D2', ['A3', 'D4', 'F4']), (2, 'G2', ['Bb3', 'D4', 'G4']), (4, 'D2', ['A3', 'D4', 'F#4', 'A4'])):
        length = 2.05 if at < 4 else 8
        p.play('bass', at, length, root, 70); p.play('strings', at, length, upper, 74); p.play('horn', at, length, upper[0], 66)
        if at == 4: p.play('choir', at, length, [pitch(u) + 12 for u in upper[:3]], 66)
    for i, n in enumerate(['D3', 'A3', 'D4', 'F#4', 'A4', 'D5', 'F#5', 'A5']): p.play('harp', 4 + i * 0.16, 4, n, 60)
    p.play('bells', 4, 8, ['D4', 'D5'], 100)
    return p


def lost():
    """Lucius cai: o tema parte-se a meio."""
    p = Piece(66, 6)
    p.part('piano', PIANO, 110, 60, 90); p.part('cello', CELLO, 96, 48, 90); p.part('strings', SLOW, 80, 64, 90); p.part('bells', BELLS, 70, 64, 110); p.part('bass', BASS, 90, 64, 60)
    p.line('piano', 0.2, [('F5', .5), ('E5', .5), ('D5', 1), ('A4', 3)], 80, 1.3)
    p.line('cello', 0, [('D4', 1), ('C4', 1), ('Bb3', 1), ('A3', 2.6)], 84)
    p.play('strings', 0, 2, ['F3', 'Bb3', 'D4'], 74); p.play('strings', 2, 3.6, ['E3', 'A3', 'C#4'], 70); p.play('bass', 0, 2, 'Bb1', 84); p.play('bass', 2, 3.6, 'A1', 84); p.play('bells', 0, 5, 'D3', 84)
    return p


PIECES = {
    'rua': (street, -23), 'rua-luta': (street_fight, -19), 'bosque': (woods, -24), 'bosque-luta': (woods_fight, -19),
    'santuario': (sanctuary, -23.5), 'cais': (harbor, -23), 'forja': (foundry, -22.5), 'inverno': (winter, -24.5), 'feira': (carnival, -23.5), 'paradoxo': (paradox, -23.5), 'serao': (evening, -23),
    'forja-luta': (forge_fight, -19), 'feira-luta': (carnival_fight, -19.5), 'guardiao': (warden, -19.5), 'pai': (father, -19), 'fim': (ending, -20.5), 'lembranca': (remembrance, -24),
    'adro': (bell_yard, -20.5), 'adro-2': (lambda: bell_yard(True), -21.5), 'memoria': (memory, -17), 'descanso': (rest, -17), 'derrota': (lost, -18),
}

# As primeiras ficaram gravadas com mais espaço.
OLD = {'rua', 'rua-luta', 'bosque', 'bosque-luta', 'adro', 'adro-2', 'memoria', 'descanso', 'derrota'}

if __name__ == '__main__':
    print('Toca:', 'a orquestra VSCO 2' if orchestra.available() else 'o FluidSynth (sem VSCO)')
    for name in sys.argv[1:] or PIECES:
        make, volume = PIECES[name]
        piece = make()
        x = piece.render()
        length = int((piece.seconds + TAIL) * RATE)
        x = band(x, 32, 15000)
        fade = int(1.5 * RATE)
        x[:, -fade:] *= np.linspace(1, 0, fade) ** 2
        save(name, level(x, volume), '64k' if name not in OLD else '72k')
        print(f'{name}: repete a cada {piece.seconds:.3f} s')
