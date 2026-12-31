# Обработка звука: нарезка, полосы, подгонка огибающей, ограничитель.
import io, subprocess
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfiltfilt, resample_poly
SR = 48000
BANDS = [30, 90, 200, 500, 1200, 3000, 7000, 16000]          # границы полос, Гц
WIN = [0, 8, 20, 40, 70, 110, 170, 260, 400, 600, 900, 1300]  # границы окон огибающей, мс

def load(path):
    b = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '2', '-ar', str(SR), '-f', 'wav', '-c:a', 'pcm_f32le', '-'], capture_output=True, check=True).stdout
    return sf.read(io.BytesIO(b), dtype='float64')[0]
def db(v): return 10 ** (v / 20)
def fade(x, a=.0008, b=.02):
    x = x.copy(); n, m = max(1, int(a * SR)), max(1, int(b * SR)); m = min(m, len(x))
    x[:n] *= np.linspace(0, 1, n)[:, None]; x[-m:] *= (np.cos(np.linspace(0, np.pi, m)) * .5 + .5)[:, None]; return x
def cut(x, t0, t1, a=.0008, b=.03): return fade(x[int(t0 * SR):int(t1 * SR)], a, b)
def onset(x, th=.12, search=None):   # начало удара: первый отсчёт громче th от пика
    m = abs(x).max(1); m = m[:int(search * SR)] if search else m; return int(np.argmax(m > th * m.max()))
def filt(x, lo=None, hi=None, order=2):
    if lo: x = sosfiltfilt(butter(order, lo, 'high', fs=SR, output='sos'), x, axis=0)
    if hi: x = sosfiltfilt(butter(order, hi, 'low', fs=SR, output='sos'), x, axis=0)
    return x
def pitch(x, r):                      # r > 1 — выше и короче
    n = int(len(x) / r); t = np.arange(n) * r; i = np.arange(len(x)); return np.stack([np.interp(t, i, x[:, c]) for c in range(x.shape[1])], 1)
def norm(x, peak=.95): return x * (peak / (abs(x).max() + 1e-9))
def soft(x, drive=1.5): return np.tanh(x * drive) / np.tanh(drive)
def limit(x, ceil=.95):               # ограничитель с упреждением: пики не срезаются, а плавно прижимаются
    p = abs(x).max(1); w = int(.0015 * SR); k = np.ones(w) / w
    from scipy.ndimage import maximum_filter1d
    g = np.minimum(1, ceil / (maximum_filter1d(p, 2 * w) + 1e-9)); r = np.exp(-1 / (.03 * SR)); o = np.empty_like(g); c = 1.
    for i, v in enumerate(g): c = v if v < c else 1 - (1 - c) * r; c = min(c, v) if v < c else c; o[i] = c
    return x * np.convolve(np.pad(o, w, mode='edge'), k, 'same')[w:-w][:, None]
def mix(*layers):                     # (звук, громкость, сдвиг в секундах)
    n = max(int(d * SR) + len(x) for x, _, d in layers); o = np.zeros((n, 2))
    for x, g, d in layers: i = int(d * SR); o[i:i + len(x)] += x * g
    return o
def split(x):                         # полосы, в сумме дающие исходный сигнал
    n = len(x) + SR // 4; X = np.fft.rfft(x, n, axis=0); f = np.fft.rfftfreq(n, 1 / SR); lf = np.log(np.maximum(f, 1)); out = []; prev = np.ones_like(f)
    for e in BANDS[1:-1]:
        u = np.clip((lf - np.log(e)) / .5 + .5, 0, 1); lo = np.cos(u * np.pi / 2) ** 2; out.append(prev * lo); prev = prev * (1 - lo)
    out.append(prev); return [np.fft.irfft(X * h[:, None], n, axis=0)[:len(x)] for h in out]
def shape(x, prof, lim=16):
    """Подгоняет громкость каждой полосы во времени под профиль (дБ): сама запись остаётся, меняется её характер."""
    mid = np.array([(a + b) / 2 for a, b in zip(WIN, WIN[1:])]) * SR / 1000; out = np.zeros_like(x); t = np.arange(len(x))
    for y, row in zip(split(x), prof):
        g, m = [], []
        for k, v in enumerate(row):
            a, b = int(WIN[k] * 48), int(WIN[k + 1] * 48)
            if v is None or a >= len(x): break
            r = 10 * np.log10((y[a:b] ** 2).mean() + 1e-10); g.append(np.clip(v - r, -30, lim)); m.append(mid[k])
        G = np.interp(t, m, g); out += y * db(G)[:, None]
    return out
def space(x, sec=.7, wet=.12, lo=250, hi=5200, seed=1):   # короткое эхо стен: шум с затуханием, свой в каждом ухе
    r = np.random.default_rng(seed); n = int(sec * SR); e = np.exp(-np.linspace(0, 6.5, n)); h = r.normal(size=(n, 2)) * e[:, None]; h[:int(.012 * SR)] = 0; h = filt(h, lo, hi); h /= np.sqrt((h ** 2).sum(0)).max()
    y = np.stack([np.fft.irfft(np.fft.rfft(x[:, c], len(x) + n) * np.fft.rfft(h[:, c], len(x) + n))[:len(x) + n] for c in (0, 1)], 1)
    y[:len(x)] = y[:len(x)] * wet + x; y[len(x):] *= wet; return y
def tone(f0, f1, sec, dec, amp=1):    # падающий по частоте удар низа
    t = np.arange(int(sec * SR)) / SR; f = f1 + (f0 - f1) * np.exp(-t / (sec * .18)); s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / dec) * amp; return np.stack([s, s], 1)
def noise(sec, seed=0): return np.random.default_rng(seed).normal(size=(int(sec * SR), 2)) * .3
def rms(x, a=0, b=.1): s = x[int(a * SR):int(b * SR)]; return np.sqrt((s ** 2).mean())
def mp3(x, kbps=112, mono=False):
    b = io.BytesIO(); sf.write(b, x.mean(1) if mono else x, SR, format='WAV', subtype='FLOAT')
    return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'wav', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-map_metadata', '-1', '-f', 'mp3', '-'], input=b.getvalue(), capture_output=True, check=True).stdout
