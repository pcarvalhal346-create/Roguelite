"""Ferramentas comuns: ler, medir, filtrar e gravar som. Só precisa de numpy e do ffmpeg."""
import pathlib
import subprocess

import numpy as np

RATE = 44100
ROOT = pathlib.Path(__file__).resolve().parents[2]
BANK = ROOT / 'src/audio/bank'


def load(path, channels=1):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le', '-ac', str(channels), '-ar', str(RATE), '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, channels).T.astype(np.float64)


def save(name, x, bitrate):
    """Grava em MP3: é o formato que todos os browsers sabem abrir."""
    BANK.mkdir(parents=True, exist_ok=True)
    x = np.atleast_2d(x)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', str(len(x)), '-ar', str(RATE), '-i', '-', '-map_metadata', '-1',
                    '-c:a', 'libmp3lame', '-b:a', bitrate, '-joint_stereo', '1', str(BANK / f'{name}.mp3')],
                   input=x.T.astype(np.float32).tobytes(), check=True)


def loudness(x):
    """Volume da parte que se ouve, em dB: a média dos 300 ms mais fortes, com os graves a pesar menos, como no ouvido."""
    y = band(np.atleast_2d(x).mean(0), 120, 9000)
    size = min(len(y), int(0.3 * RATE))
    total = np.concatenate([[0], np.cumsum(y ** 2)])
    power = (total[size:] - total[:-size]).max() / size
    return 10 * np.log10(power + 1e-12)


def level(x, target, peak=0.89):
    """Leva um som ao volume pedido, sem o deixar passar do pico."""
    x = x * 10 ** ((target - loudness(x)) / 20)
    top = np.abs(x).max()
    return np.tanh(x / top * 1.1) / np.tanh(1.1) * peak if top > peak else x


def band(x, low=0.0, high=RATE / 2, slope=2):
    """Deixa passar só entre `low` e `high`, sem mexer na fase."""
    n = x.shape[-1]
    size = 1 << int(np.ceil(np.log2(n + RATE // 4)))
    f = np.fft.rfftfreq(size, 1 / RATE)
    shape = np.ones_like(f)
    if low > 0: shape *= 1 / np.sqrt(1 + (low / np.maximum(f, 1e-3)) ** (2 * slope))
    if high < RATE / 2: shape *= 1 / np.sqrt(1 + (f / high) ** (2 * slope))
    return np.fft.irfft(np.fft.rfft(x, size) * shape, size)[..., :n]
