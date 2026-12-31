# Собирает public/assets/sounds/sfx.pack из свободных записей.
#   python3 scripts/sounds/build.py <папка с исходниками> [папка для прослушивания wav]
# Исходники (все с opengameart.org, лицензии — в CREDITS.md):
#   ffl/        — The Free Firearm Sound Library (CC0): настоящие выстрелы
#   dl/*.wav, ex/ — перезарядки, щелчки, шаги, ткань, удары
# Характер выстрела (громкость полос во времени) подгоняется под профили PROF; сами записи — из этих наборов, звуки других игр не использованы.
import json, os, struct, sys
import numpy as np, soundfile as sf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dsp import *

SRC, OUT = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None
F = SRC + '/ex/ffl/Prepared SFX Library/'; D = SRC + '/dl/'; X = SRC + '/ex/'
_c = {}
def src(p):
    if p not in _c: _c[p] = load(p)
    return _c[p]
N = None
# громкость (дБ) в полосах 30–90 … 7–16 кГц по окнам WIN: короткий плотный удар, сухая середина, хвост
PROF = {
 'ak': [[-21,-24,-31,-29,-26,-34,-37,-48,-50,-67,-80],[-17,-22,-20,-30,-35,-31,-35,-41,-47,-63,-80],[-24,-25,-23,-28,-31,-32,-30,-40,-44,-61,-80],[-31,-24,-29,-30,-34,-34,-36,-44,-46,-63,-80],[-26,-24,-30,-33,-32,-36,-41,-45,-47,-60,-80],[-28,-27,-31,-33,-31,-35,-43,-48,-49,-63,-80],[-31,-30,-35,-37,-34,-41,-46,-50,-50,-65,-80]],
 'usps': [[-33,-21,-18,-14,-26,-38,-50,-60,-70,-80,-80],[-29,-18,-21,-36,-38,-45,-48,-52,-70,-80,-80],[-18,-27,-31,-41,-38,-48,-56,-62,-70,-80,-80],[-22,-24,-36,-42,-37,-45,-54,-59,-70,-80,-80],[-24,-29,-33,-37,-37,-40,-46,-59,-70,-80,-80],[-23,-25,-31,-39,-37,-40,-43,-65,-75,-80,-80],[-25,-27,-30,-39,-35,-40,-45,-68,-80,-80,-80]],
 'usp': [[-31,-20,-25,-24,-21,-22,-28,-36,-42,-60,-80],[-30,-18,-19,-30,-29,-35,-35,-47,-57,-70,-80],[-21,-25,-30,-38,-34,-31,-29,-40,-60,-70,-80],[-22,-24,-28,-30,-30,-29,-33,-45,-51,-70,-80],[-20,-27,-26,-29,-30,-29,-35,-44,-47,-65,-80],[-24,-26,-30,-31,-29,-32,-37,-46,-46,-65,-80],[-26,-28,-32,-38,-33,-35,-42,-52,-53,-70,-80]],
 'awp': [[-24,-17,-15,-18,-20,-23,-25,-28,-28,-32,-44],[-18,-16,-20,-23,-27,-27,-25,-31,-28,-33,-46],[-18,-23,-22,-23,-22,-24,-27,-28,-32,-36,-48],[-24,-23,-22,-24,-24,-25,-28,-30,-31,-36,-48],[-23,-26,-25,-26,-25,-24,-25,-27,-31,-38,-50],[-28,-28,-27,-27,-27,-27,-28,-33,-39,-46,-58],[-32,-33,-32,-35,-36,-37,-43,-49,-57,-66,-80]],
}
def mod(name, bands, times=None):    # профиль другого ствола: сдвиг полос и окон в дБ
    p = np.array(PROF[name], float) + np.array(bands)[:, None]
    return (p + np.array(times)[None, :] if times else p).tolist()
P = {**PROF,
 'm4': mod('ak', [-3, -1, 0, 1, 2, 2, 2], [0, 0, -1, -2, -2, -2, -3, -3, -3, -3, 0]),      # суше и звонче АК
 'smg': mod('usp', [-4, -1, 1, 1, 0, 0, -1], [0, 0, -1, -3, -6, -8, -8, -6, -6, -4, 0]),
 'glock': mod('usp', [-5, -1, 2, 1, 1, 1, 1], [0, 0, 0, -2, -4, -4, -3, -2, -2, 0, 0]),
 'm1911': mod('usp', [0, 2, 1, 0, 0, -1, -2], [0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]),
 'deagle': mod('usp', [4, 5, 4, 3, 2, 2, 1], [1, 1, 2, 3, 3, 4, 5, 6, 5, 8, 10]),          # тяжёлый, с долгим раскатом
 'shotgun': mod('awp', [2, 1, 2, 1, 0, -1, -2], [1, 1, 0, -2, -3, -4, -6, -7, -8, -10, -10]),
 'silrifle': mod('usps', [2, 2, 3, 4, 2, 1, 0], [0, 0, 1, 3, 6, 8, 8, 10, 14, 14, 0]),
}

def shot(files, prof, sec, click=0, drive=1.5, wet=.1, rate=1, low=None, seed=1):
    """files — [(файл, момент выстрела, громкость)] — слои одного выстрела."""
    L = []
    for f, t, g in files:
        w = src(F + f)[int((t - .06) * SR):int((t + sec + .1) * SR)]; i = max(0, onset(w, .16, .2) - 24); w = w[i:]
        if rate != 1: w = pitch(w, rate)
        L.append((norm(w, 1), g, 0))
    x = mix(*L)[:int(sec * SR)]
    # у записей с открытого стрельбища мало низа: подмешиваем тихий гул, чтобы подгонке было что усилить; второй проход добирает остаток
    body = filt(noise(len(x) / SR + .01, 40 + seed), 28, 420)[:len(x)] * (np.exp(-np.arange(len(x)) / SR / .25))[:, None]
    x = shape(shape(x + body * .045, P[prof], 24), P[prof], 12)
    if low: x = mix((x, 1, 0), (tone(*low), 1, 0))[:len(x)]
    if click: x = mix((x, 1, 0), (norm(filt(cut(src(D + 'reload.wav'), 1.09, 1.17), 900), 1), click, .035), (norm(filt(cut(src(D + 'reload.wav'), 1.185, 1.3), 700), 1), click * .8, .085))[:len(x)]
    x = space(x, .5, wet, seed=seed)[:int((sec + .1) * SR)]
    x = soft(norm(x, 1), drive)
    return fade(limit(norm(x, 1.25), .95), .0004, .18)

S = {}   # имя → (звук, кбит/с, моно)
def add(name, x, peak=.9, k=96, mono=True): S[name] = (norm(x, peak) if peak else x, k, mono)
def shots(name, L, **kw):
    for i, files in enumerate(L): add(f'{name}.{i}', shot(files, **kw, seed=i + 1), None, 128, False)

AK, AR, PPQ = 'AK-47/', 'AR-15/', 'Walther PPQ/'
shots('ak', [[(AK + 'C_28P.wav', t, 1)] for t in (.61, 3.255, 6.02, 9.155)], prof='ak', sec=.95, click=0.023, drive=1.7, low=(120, 52, .16, .05, .22))
shots('m4', [[(AR + 'D_24P.wav', .545, 1)], [(AR + 'D_24P.wav', 3.91, 1)], [(AR + 'D_32P.wav', .7, .8), (AR + 'D_24P.wav', .545, .4)]], prof='m4', sec=.85, click=0.027, drive=1.6, rate=1.03)
G = 'Carl Gustav M45/'
shots('smg', [[(G + 'G_20P.wav', .345, 1)], [(G + 'G_31P.wav', .31, 1)], [(G + 'G_31P.wav', 3.5, 1)]], prof='smg', sec=.55, click=0.036, drive=1.6, rate=1.08, wet=.07)
shots('glock', [[(PPQ + 'X_31P.wav', 1.085, 1)], [(PPQ + 'X_31P.wav', 5.24, 1)], [(PPQ + 'X_39P.wav', 1.405, 1)]], prof='glock', sec=.6, click=0.032, drive=1.6, rate=1.05)
shots('usp', [[(PPQ + 'X_31P.wav', 1.085, 1)], [(PPQ + 'X_31P.wav', 5.24, 1)]], prof='usp', sec=.7, click=0.023, drive=1.6, rate=.93)
shots('m1911', [[('1911/A_42P.wav', .94, 1)], [('1911/A_42P.wav', 5.0, 1)]], prof='m1911', sec=.7, click=0.027, drive=1.6)
W6 = 'Smith & Wesson 642/'
shots('deagle', [[(W6 + 'V_22P.wav', .67, 1), ('1917/B_24P.wav', 1.305, .6)], [(W6 + 'V_22P.wav', 5.505, 1), ('1917/B_24P.wav', 6.73, .6)]], prof='deagle', sec=1.05, click=0.018, drive=1.9, rate=.9, wet=.14, low=(150, 46, .26, .08, .35))
shots('shotgun', [[('Mossberg/N_26P.wav', t, 1)] for t in (.785, 4.57, 7.945)], prof='shotgun', sec=1.0, drive=1.9, wet=.12, low=(130, 40, .24, .08, .35))
shots('sniper', [[('Tikka/W_24P.wav', .755, 1), ('Mosin Nagant/M_26P.wav', 6.1, .5)], [('Tikka/W_24P.wav', 5.375, 1), ('Mosin Nagant/M_26P.wav', 10.74, .5)]], prof='awp', sec=1.3, drive=1.9, wet=.16, low=(140, 38, .32, .1, .4))
R3 = 'Ruger Mark III/'
shots('usps', [[(R3 + 'R_30P.wav', .455, 1), (PPQ + 'X_31P.wav', 1.085, .3)], [(R3 + 'R_30P.wav', 3.875, 1), (PPQ + 'X_31P.wav', 5.24, .3)], [(R3 + 'R_35P.wav', .48, 1), (PPQ + 'X_39P.wav', 1.405, .3)]], prof='usps', sec=.42, click=0.045, drive=1.3, wet=.04, rate=.92)
shots('silrifle', [[('Savage 10 .300 Blackout/T_17P.wav', .86, 1)], [('Savage 10 .300 Blackout/T_17P.wav', 4.255, 1)], [('Savage 10 .300 Blackout/T_27P.wav', .95, 1)]], prof='silrifle', sec=.6, click=0.045, drive=1.4, wet=.06)

# ---------- детали оружия ----------
RL, GR, AR1, SC = D + 'reload.wav', D + 'gunreload1.wav', D + 'assaultriflereload1_0.wav', D + 'shotguncock_0.wav'
SH = X + 'shotgunsounds/ShotgunSounds/'; E1, E3 = D + 'equipmentclicks.wav', D + 'equipment_clicks3.wav'
def c(f, t0, t1, lo=70, hi=None, r=1, **k):
    x = filt(cut(src(f), t0, t1, **k), lo, hi); x = pitch(x, r) if r != 1 else x; return norm(x)
def part(x): return soft(x, 1.6)
thud = lambda g=.5, f=170, s=.09: (tone(f, 75, s, .022), g, 0)
add('ak_magout.0', part(mix((c(AR1, .13, .5, r=.93), 1, 0), (c(E1, 2.02, 2.2, 300), .5, .01))))
add('ak_magin.0', part(mix((c(AR1, 1.03, 1.19, r=.9), .6, 0), (c(GR, 1.27, 1.55, r=.92), 1, .07), (tone(190, 80, .1, .025), .5, .08))))
add('ak_rack.0', part(mix((c(AR1, 1.19, 1.285, r=.92), .8, 0), (c(SC, .085, .2, r=1.0), .8, .03))))
add('ak_forward.0', part(mix((c(AR1, 1.275, 1.55, r=.92), 1, 0), thud(.55))))
add('ar_magout.0', part(mix((c(GR, .06, .36, 200, r=1.08), 1, 0), (c(E1, 1.08, 1.22, 300), .7, 0))))
add('ar_magin.0', part(mix((c(RL, .63, .8), .7, 0), (c(GR, 1.285, 1.52, r=1.1), .9, .05), (tone(210, 90, .08, .02), .4, .055))))
add('ar_rack.0', part(c(SC, .1, .2, 120, r=1.12)))
add('ar_forward.0', part(mix((c(AR1, 1.275, 1.52, r=1.1), 1, 0), (c(E1, 2.36, 2.55, 200), .5, 0), thud(.4, 200))))
add('pistol_magout.0', part(mix((c(RL, .09, .21, 200), 1, 0), (c(E1, .08, .3, 400), .45, .02))))
add('pistol_magin.0', part(mix((c(RL, .56, .82, 90), .8, 0), (c(D + 'clipload1.wav', .085, .24, 90), .8, .09))))
add('pistol_rack.0', part(c(RL, 1.02, 1.17, 90)))
add('pistol_forward.0', part(mix((c(RL, 1.175, 1.4, 70), 1, 0), thud(.35, 220, .07))))
add('bolt_magout.0', part(mix((c(AR1, .13, .45, r=.85), 1, 0), (c(E1, 3.75, 3.95, 200, r=.9), .6, .05))))
add('bolt_magin.0', part(mix((c(GR, 1.27, 1.56, r=.85), 1, .06), (c(D + 'clipload2.wav', .06, .2, 100, r=.9), .5, 0), (tone(170, 70, .11, .03), .5, .065))))
add('bolt_shell.0', part(mix((c(E1, 3.76, 3.87, 200, r=.92), .9, 0), (c(E3, 1.44, 1.6, 200, r=.85), .6, .015))), .8)   # рукоять вверх
add('bolt_rack.0', part(mix((c(E1, 3.78, 4.12, 150, r=.88), .9, 0), (c(SC, .085, .21, r=.9), .8, .07))))      # рукоять вверх и назад
add('bolt_forward.0', part(mix((c(SC, .2, .4, r=.9), .9, 0), (c(E1, 5.36, 5.62, 200, r=.9), .8, .07), (tone(180, 70, .1, .028), .5, .07))))
add('pump_rack.0', part(mix((c(SH + 'Rack.mp3', .62, .81, r=.97), 1, 0), thud(.4, 160))))
add('pump_forward.0', part(mix((c(SH + 'Rack.mp3', .815, 1.05, r=.97), 1, 0), thud(.5, 160))))
for i, (f, a, b) in enumerate([('First Shell.mp3', .35, .56), ('First Shell.mp3', .63, .86), ('Subsequent Shells.mp3', .88, 1.02), ('Subsequent Shells.mp3', 1.02, 1.22)]): add(f'pump_shell.{i}', part(c(SH + f, a, b, 90)), .8)
add('pump_magin.0', S['pump_shell.0'][0], .8)
add('dry.0', part(c(E3, 5.09, 5.2, 200)), .8); add('zoom.0', part(mix((c(E3, 7.96, 8.1, 300), 1, 0), (c(E3, 12.55, 12.65, 400), .5, .05))), .7); add('tick.0', part(c(E3, 4.32, 4.42, 300)), .8)
for i, (a, b) in enumerate([(6.4, 6.6), (21.27, 21.45), (11.4, 11.58)]): add(f'tap.{i}', part(mix((c(E3, a, b, 120, 6000, r=.8), .8, 0), (tone(190, 90, .1, .022), .8, 0))), .8)
CL = D + 'cloth_sounds.wav'
for i, (a, b) in enumerate([(.15, .75), (3.65, 4.4), (5.35, 6.1), (6.25, 6.95), (7.05, 7.55)]): add(f'cloth.{i}', c(CL, a, b, 260, 9000, a=.03, b=.12), .7)
gear = lambda a, b, r=1: c(E3, a, b, 300, r=r)
add('draw_rifle.0', mix((c(CL, 3.0, 3.5, 200, 9000, a=.02, b=.1), .7, 0), (part(gear(12.38, 12.75, .9)), .5, .06), (part(gear(3.25, 3.5, .9)), .6, .2)))
add('draw_rifle.1', mix((c(CL, 2.0, 2.5, 200, 9000, a=.02, b=.1), .7, 0), (part(gear(2.7, 3.0, .9)), .6, .12)))
add('draw_pistol.0', mix((c(CL, 2.05, 2.4, 260, 9000, a=.02, b=.1), .6, 0), (part(gear(9.62, 9.8, 1.05)), .6, .07)))
add('draw_knife.0', mix((c(CL, 2.05, 2.4, 400, 9000, a=.02, b=.1), .4, 0), (filt(part(gear(22.5, 22.75, 1.35)), 1800), .7, .04)))
add('buy.0', mix((c(CL, 3.0, 3.4, 250, 9000, a=.02, b=.1), .5, 0), (part(gear(1.44, 1.7)), .7, .03), (part(gear(6.4, 6.6, .9)), .6, .15)))

# ---------- нож ----------
def whoosh(sec, f0, f1, seed, g=1):
    n = noise(sec, seed); t = np.linspace(0, 1, len(n)); o = np.zeros_like(n); K = 14
    for k in range(K):                           # пролёт полосы по частоте
        f = f0 * (f1 / f0) ** (k / (K - 1)); w = np.exp(-((t - (k + .5) / K) / .075) ** 2); o += filt(n, f * .75, min(f * 1.4, 18000), 1) * w[:, None]
    e = np.sin(np.pi * t ** .8) ** 2; pan = np.stack([np.linspace(1, .55, len(n)), np.linspace(.55, 1, len(n))], 1); return fade(o * e[:, None] * pan * g, .004, .03)
for i in range(3): add(f'swing.{i}', whoosh(.24, 700 + 90 * i, 4200 + 300 * i, 10 + i), .8, 96, False)
add('swing_heavy.0', mix((whoosh(.34, 420, 3000, 20), 1, 0), (whoosh(.3, 200, 900, 21), .5, .02)), .85, 96, False)
QB = X + 'qubodupImpact/qubodupImpact/qubodupImpact'
meat = lambda n, r=1, hi=6000: norm(pitch(filt(src(QB + f'Meat0{n}.flac')[max(0, onset(src(QB + f'Meat0{n}.flac'), .2) - 40):][:int(.35 * SR)], 60, hi), r))
grit = lambda a, sec, lo, hi, dec, seed: noise(sec, seed) * 0 + filt(noise(sec, seed), lo, hi) * np.exp(-np.arange(int(sec * SR)) / SR / dec)[:, None] * a
add('stab.0', part(mix((meat(1, 1.1), 1, 0), (grit(1.2, .16, 1500, 7000, .035, 3), .6, 0)))); add('stab.1', part(mix((meat(2, 1.1), 1, 0), (grit(1.2, .16, 1700, 8000, .03, 4), .6, .01))))
metal = src(QB + 'Metal.flac'); metal = metal[max(0, onset(metal, .2) - 30):][:int(.35 * SR)]; stone = src(QB + 'Stone.flac'); stone = stone[max(0, onset(stone, .2) - 30):][:int(.4 * SR)]
for i, r in enumerate((1.5, 1.72)): add(f'knife_wall.{i}', part(mix((norm(filt(pitch(metal, r), 900)), .7, 0), (norm(filt(pitch(stone, 1.4), 150)), .7, 0))))
for i, (a, b) in enumerate([(4.32, 4.45), (7.18, 7.32), (7.97, 8.1), (19.71, 19.85), (9.63, 9.78)]): add(f'flip.{i}', filt(part(c(E3, a, b, 900, r=1.25)), 900), .8)

# ---------- шаги ----------
FZ = X + 'Fantozzi-footsteps/Fantozzi-footsteps/flac/Fantozzi-'
def foot(f, r, g, seed):                       # подошва: запись + мягкий удар пятки
    x = src(f); x = norm(pitch(filt(fade(x[max(0, onset(x, .15) - 60):][:int(.26 * SR)], .001, .1), 70, 9000), r)); return mix((x, 1, 0), (tone(130, 62, .09, .02), g, 0), (grit(.5, .1, 900, 5000, .025, seed), .35, .012))
n = 0
for s in ('L1', 'R1', 'L2', 'R2', 'L3', 'R3'): add(f'step_stone.{n}', foot(FZ + f'Stone{s}.flac', .92 + .03 * (n % 3), .8, n)); add(f'step_sand.{n}', foot(FZ + f'Sand{s}.flac', .95 + .03 * (n % 3), .5, 30 + n)); n += 1
for i, s in enumerate(('L1', 'R2')): add(f'land.{i}', part(mix((foot(FZ + f'Stone{s}.flac', .8, 1.2, 50 + i), 1, 0), (foot(FZ + f'Stone{s[0]}3.flac', .85, .8, 52 + i), .8, .035), (tone(110, 45, .16, .045), .9, 0))))

# ---------- пули ----------
for i, (r, h) in enumerate(((1.15, 7000), (1.3, 8000), (1.0, 6500), (1.45, 9000))): add(f'imp.{i}', part(mix((norm(filt(pitch(stone, r), 120, h)), .9, 0), (grit(1.6, .2, 1200, 9000, .03 + .008 * i, 60 + i), .7, 0), (grit(.6, .3, 2500, 9000, .09, 70 + i), .25, .03), (tone(240, 110, .06, .014), .5, 0))))
def ric(f0, f1, sec, seed):
    t = np.arange(int(sec * SR)) / SR; f = f1 + (f0 - f1) * np.exp(-t / (sec * .4)); r = np.random.default_rng(seed); f *= 1 + .012 * np.sin(2 * np.pi * r.uniform(24, 34) * t); ph = 2 * np.pi * np.cumsum(f) / SR
    x = (np.sin(ph) + .5 * np.sin(2.02 * ph) + .25 * np.sin(3.1 * ph)) * np.exp(-t / (sec * .3)); return fade(np.stack([x, x], 1) * .5 + filt(noise(sec, seed), 1500, 7000) * np.exp(-t / (sec * .2))[:, None] * .6, .001, .08)
add('ric.0', ric(3600, 1500, .42, 1), .7); add('ric.1', ric(2800, 1100, .5, 2), .7); add('ric.2', ric(4300, 2100, .36, 3), .7)
for i, s in enumerate((5, 6, 7)): x = whoosh(.15, 6500, 1600, s); add(f'whiz.{i}', mix((x, 1, .004), (grit(2.2, .03, 2500, 16000, .003, 90 + i), 1.2, 0)), .85)
for i, r in enumerate((1.0, 1.12, .92)): add(f'hit_body.{i}', part(mix((meat(1 + i % 2, r, 4200), 1, 0), (tone(170, 80, .08, .02), .6, 0))))
for i, r in enumerate((1.25, 1.38)): add(f'hit_head.{i}', part(mix((meat(2 - i, r, 9000), .9, 0), (norm(filt(pitch(stone, 1.9), 700, 9000)), .6, 0), (norm(filt(pitch(metal, 2.1), 2200)), .22, 0), (grit(1.4, .1, 2000, 9000, .016, 80 + i), .5, .004))))

# ---------- бомба ----------
def beep(f, sec, dec=.6): t = np.arange(int(sec * SR)) / SR; x = (np.sin(2 * np.pi * f * t) + .28 * np.sin(4 * np.pi * f * t) + .12 * np.sin(6 * np.pi * f * t)) * np.minimum(1, (sec - t) / .012) * np.exp(-t * dec); return fade(np.stack([x, x], 1), .0015, .01)
for i, f in enumerate((1180, 1320, 1240)): add(f'c4_key.{i}', mix((beep(f, .06, 6), .55, .008), (part(c(E3, 4.32, 4.4, 500)), .5, 0)), .7)
add('c4_beep.0', space(beep(2350, .085), .25, .06), .8)
add('c4_arm.0', space(mix((beep(1560, .07), .8, 0), (beep(1560, .07), .8, .11), (beep(2080, .16), .9, .22), (part(c(E1, 2.36, 2.55, 200)), .6, 0)), .3, .06), .85)
add('c4_disarm.0', mix((part(c(E1, 3.75, 4.12, 150)), .9, 0), (beep(1320, .06), .4, .12)), .8)
add('c4_off.0', space(mix((part(c(E1, 2.36, 2.55, 200)), .8, 0), (beep(1560, .08), .7, .06), (beep(1040, .2), .8, .17)), .3, .06), .85)
bang = src(F + 'Mossberg/N_26P.wav')[int(.72 * SR):int(2.6 * SR)]; bang = norm(filt(pitch(bang, .42), None, 5200)); t = np.arange(int(3.6 * SR)) / SR
rumble = norm(filt(noise(3.6, 7), 28, 240, 2)) * (np.exp(-t / .75) * np.minimum(1, t / .03))[:, None]; debris = filt(noise(3.6, 8), 900, 5200) * (np.random.default_rng(9).random(len(t)) > .9985).astype(float)[:, None]
from scipy.signal import fftconvolve
debris = norm(fftconvolve(debris, (np.exp(-np.arange(1500) / 240))[:, None], axes=0)[:len(t)]) * (np.exp(-t / .9) * np.clip((t - .35) / .4, 0, 1))[:, None]
boom = mix((bang, 1, 0), (norm(src(X + '100-CC0-SFX_0/explosion.ogg')), .6, 0), (rumble, .85, 0), (debris, .16, 0), (tone(95, 27, 1.1, .36), 1.0, 0))
add('c4_boom.0', fade(limit(soft(norm(space(boom, 1.6, .16, 80, 2600)[:int(3.8 * SR)], 1), 2.4), .95), .0005, .9), None, 128, False)

# ---------- упаковка ----------
def level(x): return max(np.sqrt((x[i:i + 2400] ** 2).mean()) for i in range(0, max(1, len(x) - 1200), 1200))   # громкость самых громких 50 мс
head, body = {}, b''
for name, (x, k, m) in S.items():
    assert np.isfinite(x).all(), name
    b = mp3(x, k, m); g = 1.0
    # громкость выравниваем здесь, баланс между звуками задаёт sound.js
    if m: g = min(4 if name.startswith('whiz') else 1.6, .2 / level(x))
    elif not name.startswith(('swing', 'c4')): g = min(1.4, max(.6, .26 / level(x)))
    head[name] = [len(body), len(b), round(float(g), 3)]; body += b
    if OUT: os.makedirs(OUT, exist_ok=True); sf.write(f'{OUT}/{name}.wav', x, SR)
h = json.dumps(head, separators=(',', ':')).encode()
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/assets/sounds/sfx.pack')
open(p, 'wb').write(struct.pack('<I', len(h)) + h + body); print(len(S), 'звуков,', round((len(h) + len(body)) / 1024), 'КБ,', round(sum(len(x) for x, _, _ in S.values()) / SR, 1), 'с')
