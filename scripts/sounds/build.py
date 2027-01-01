# Собирает public/assets/sounds/sfx.pack из свободных записей.
#   python3 scripts/sounds/build.py <папка с исходниками> [папка для прослушивания wav]
# Исходники (все с opengameart.org, лицензии — в CREDITS.md):
#   ex2/        — готовые игровые выстрелы (Q009, Michel Baradari, Superpowers, rubberduck) и записи затворов и магазинов
#   ex/ffl/     — The Free Firearm Sound Library: настоящие стволы, отсюда резкое начало выстрела
#   dl/*.wav, ex/ — перезарядки, щелчки, шаги, ткань, удары
import json, os, struct, sys
import numpy as np, soundfile as sf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dsp import *

SRC, OUT = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None
F = SRC + '/ex/ffl/Prepared SFX Library/'; D = SRC + '/dl/'; X = SRC + '/ex/'; X2 = SRC + '/ex2/'
_c = {}
def src(p):
    if p not in _c: _c[p] = load(p)
    return _c[p]
S = {}   # имя → (звук, кбит/с, моно)
def add(name, x, peak=.9, k=96, mono=True): S[name] = (norm(x, peak) if peak else x, k, mono)

# ---------- выстрелы ----------
# Готовая сведённая запись выстрела (тело) + щелчок настоящего ствола (первые миллисекунды) + простое общее затухание.
# Полосы и огибающие не перекраиваем: от этого запись звучит ненатурально.
Q, Z, W, BG = X2 + 'q009-sounds/q009/', X2 + 'shots/shots/', X2 + 'superpowers-asset-packs-soundeffects_2/sound effects/western-fps-2d/', X2 + '25-CC0-bang-sfx/'
def body(f, r=1, ms=None):                    # ms — где оборвать: дальше в записи чужой затвор или помпа
    x = src(f); x = x[max(0, onset(x, .5, .2) - 24):][:int(2.4 * SR)]
    if ms: x = fade(x[:int(ms * 48)], .0002, ms * .00045)
    return norm(pitch(x, r) if r != 1 else x, 1)
def crack(f, t, r=1, ms=30, lo=300):
    x = src(F + f)[int((t - .06) * SR):int((t + .5) * SR)]; x = filt(x[max(0, onset(x, .16, .2) - 24):], lo, None, 1); x = pitch(x, r) if r != 1 else x
    n = int(ms * 4.5 * 48); return norm(x[:n] * np.exp(-np.arange(n) / (ms * 48))[:, None], 1)
def shot(name, sec, layers, cracks, tau=1, floor=1, cg=0, low=0, high=0, out=.2):
    """layers — [([варианты записи], высота, дБ, обрыв мс)], cracks — [(файл, момент, высота, мс)] по одному на вариант"""
    for i, c in enumerate(cracks):
        x = mix(*[(body(v[i % len(v)], r, ms), db(g), 0) for v, r, g, ms in layers])[:int(sec * SR)]
        if low: x = x + filt(x, None, 160, 1) * (db(low) - 1)
        if high: x = x + filt(x, 3500, None, 1) * (db(high) - 1)
        x = x * (floor + (1 - floor) * np.exp(-np.arange(len(x)) / SR / tau))[:, None]
        add(f'{name}.{i}', fade(limit(norm(mix((x, 1, 0), (crack(*c), db(cg), 0))[:len(x)], 1.15), .95), .0004, out), None, 128, False)
q = lambda n: [Q + f'{n}{k}.ogg' for k in ('', '2', '3')]
AK, AR, PPQ, G, W6, R3 = 'AK-47/C_28P.wav', 'AR-15/', 'Walther PPQ/', 'Carl Gustav M45/', 'Smith & Wesson 642/V_22P.wav', 'Ruger Mark III/'
shot('ak', .9, [(q('rifle'), 1, 0, 660), ([W + 'gun-4.ogg'], 1, -6, None)], [(AK, t, 1, 50) for t in (.61, 3.255, 6.02, 9.155)], .13, .1, 2, 3, 2)
shot('m4', .75, [(q('minigun'), 1.05, 0, None), ([W + 'gun-4.ogg'], 1.15, -7, None)], [(AR + 'D_24P.wav', .545, 1, 40), (AR + 'D_24P.wav', 3.91, 1, 40), (AR + 'D_32P.wav', .7, 1, 40)], .17, .1, 0, 1, 3)
shot('smg', .5, [(q('minigun'), 1.2, 0, None)], [(G + 'G_20P.wav', .345, 1.05, 25), (G + 'G_31P.wav', .31, 1.05, 25), (G + 'G_31P.wav', 3.5, 1.05, 25)], .09, .08, 0, 0, 1)
shot('glock', .55, [(q('pistol'), 1.25, 0, None)], [(PPQ + 'X_31P.wav', 1.085, 1.05, 25), (PPQ + 'X_31P.wav', 5.24, 1.05, 25), (PPQ + 'X_39P.wav', 1.405, 1.05, 25)], .1, .1, 1, -1, 3)
shot('usp', .7, [(q('minigun'), .95, 0, None), (q('grenade'), 1, -6, 260)], [(PPQ + 'X_31P.wav', 1.085, 1, 30), (PPQ + 'X_31P.wav', 5.24, 1, 30), (PPQ + 'X_39P.wav', 1.405, 1, 30)], .35, .2, 0, -4, 0)
shot('m1911', .7, [(q('pistol'), .98, 0, None)], [('1911/A_42P.wav', .94, 1, 30), ('1911/A_42P.wav', 5.0, 1, 30), ('1911/A_42P.wav', .94, .96, 30)], .16, .12, 1, 0, 2)
shot('deagle', 1.0, [([Z + 'pistol.wav'], .85, 0, None), ([W + 'gun-4.ogg'], .8, -1, None)], [(W6, .67, .9, 60), (W6, 5.505, .9, 60), ('1917/B_24P.wav', 1.305, .9, 60)], .3, .2, 1, 3, 1, .3)
shot('shotgun', 1.0, [(q('shotgun'), 1, 0, 560), ([W + 'explosion-2.ogg'], 1.15, -4, None)], [('Mossberg/N_26P.wav', t, 1, 50) for t in (.785, 4.57, 7.945)], .3, .2, 0, 2, 1, .3)
shot('sniper', 1.25, [([Z + 'rifle.wav'], .8, 0, 700), ([W + 'explosion-2.ogg'], 1, 0, None)], [('Tikka/W_24P.wav', .755, .85, 30), ('Tikka/W_24P.wav', 5.375, .85, 30), ('Mosin Nagant/M_26P.wav', 6.1, .85, 30)], 1, 1, 0, -4, -3, .35)
shot('usps', .42, [([BG + 'shot_01.ogg'], 1, 0, None), ([Z + 'cg1.wav'], 1, -6, None)], [(R3 + 'R_30P.wav', .455, 1, 14), (R3 + 'R_30P.wav', 3.875, 1, 14), (R3 + 'R_35P.wav', .48, 1, 14)], .2, .05, -14, 4, 6)
BO = 'Savage 10 .300 Blackout/'
shot('silrifle', .55, [([BG + 'shot_01.ogg'], .85, 0, None), ([Z + 'cg1.wav'], .85, -4, None)], [(BO + 'T_17P.wav', .86, 1, 40), (BO + 'T_17P.wav', 4.255, 1, 40), (BO + 'T_27P.wav', .95, 1, 40)], .2, .06, -5, 3, 3)

# ---------- детали оружия ----------
SH = X + 'shotgunsounds/ShotgunSounds/'; E1, E3 = D + 'equipmentclicks.wav', D + 'equipment_clicks3.wav'
def c(f, t0, t1, lo=70, hi=None, r=1, **k):
    x = filt(cut(src(f), t0, t1, **k), lo, hi); x = pitch(x, r) if r != 1 else x; return norm(x)
def part(x): return soft(x, 1.6)
thud = lambda g=.5, f=170, s=.09: (tone(f, 75, s, .022), g, 0)
TK, MK, G45 = X2 + 'restrained/tikka-t3/Export/Restrained Freedom - Tikka T3 - ', X2 + 'mike_koenig-shotgun/mike_koenig-shotgun/', X2 + 'Gary_Guns/Gary Guns/45ACP_slide.wav'
CH, EJ, POP, P2 = MK + 'Chambering A Round-SoundBible.com-854171848.wav', MK + 'Ejecting Magazine-SoundBible.com-1801520333.wav', MK + 'Pop Clip In-SoundBible.com-583746573.wav', MK + 'Pump Shotgun 2x-SoundBible.com-278688366.wav'
for n, *a in (   # одна настоящая запись на одно движение, без наложений
    ('ak_magout', EJ, .018, .42, 90, None, .86), ('ak_magin', POP, .375, .7, 60, None, .86), ('ak_rack', CH, .925, 1.12, 60), ('ak_forward', CH, 1.155, 1.45, 60),
    ('ar_magout', TK + 'Magazine Eject-003.wav', .0, .32, 90, None, 1.08), ('ar_magin', TK + 'Magazine Insert-001.wav', .575, .92, 60, None, 1.08), ('ar_rack', CH, .335, .47, 90, None, 1.05), ('ar_forward', CH, .672, .93, 60, None, 1.05),
    ('pistol_magout', EJ, .018, .36, 120, None, 1.05), ('pistol_magin', POP, .375, .66, 60, None, 1.05), ('pistol_rack', G45, 2.825, 3.02, 60), ('pistol_forward', G45, 3.135, 3.42, 60),
    ('bolt_magout', TK + 'Magazine Eject-002.wav', .0, .42, 60), ('bolt_magin', TK + 'Magazine Insert-001.wav', .575, 1.0, 50, None, .95),
    ('bolt_shell', TK + 'Open Bolt and Eject Brass-001.wav', .135, .36, 50), ('bolt_rack', TK + 'Open Bolt and Eject Brass-003.wav', .46, .82, 50), ('bolt_forward', TK + 'Load Round While Closing Bolt-003.wav', .1, .52, 50),
    ('pump_rack', P2, .5, .76, 50), ('pump_forward', P2, .945, 1.22, 50)):
    x = c(a[0], a[1], a[2], a[3], *(a[4:5] or [None]), **({'r': a[5]} if len(a) > 5 else {}))
    add(n + '.0', limit(x * 2.1, .9), .85)   # щелчки чуть плотнее, чтобы их было слышно рядом с выстрелами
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
for i, r in enumerate((1.25, 1.38)): add(f'hit_head.{i}', part(mix((meat(2 - i, r, 9000), .9, 0), (norm(filt(pitch(stone, 1.9), 700, 9000)), .6, 0), (norm(filt(pitch(metal, 2.1), 2200)), .22, 0), (grit(1.4, .1, 2000, 9000, .016, 80 + i), .5, .004))))

# в меня попали: настоящие попадания пули в тело + влажный шлепок; яркий плотный удар около 0,2 с. В бронежилете — чуть глуше
VB, SP, GF = SRC + '/fs/761506.mp3', SRC + '/ex3/independent_nu_ljudbank-wet_squish_slurp_impacts/impsplat/impactsplat01.mp3.flac', SRC + '/ex3/fleshy_fight_sounds/gun-1a.wav'
def bullet(name, t, r, lay, t2, low=0, high=0, lp=None):
    f = lambda p, a, q: norm(pitch(src(p)[int(a * SR):int((a + .36) * SR)], q), 1)
    x = mix((f(VB, t, r), 1, 0), (f(lay, t2, .92), 1, 0))[:int(.3 * SR)]
    if low: x = x + filt(x, None, 180, 1) * (db(low) - 1)
    if high: x = x + filt(x, 2500, None, 1) * (db(high) - 1)
    add(name, fade(limit(norm(filt(x, 45, lp), 1.1), .95), .0005, .12), .9, 112)
for i, (t, r, l, t2, h) in enumerate(((.01, 1.08, GF, .01, 3), (1.32, 1.08, GF, .01, 3), (2.64, .94, SP, .07, 3))): bullet(f'hurt.{i}', t, r, l, t2, 0, h)
for i, (t, r) in enumerate(((4.08, 1), (4.68, 1), (5.26, 1.08))): bullet(f'hurt_armor.{i}', t, r, SP, .07, 3, 0, 6500)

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

# ---------- гранаты и оружие на земле ----------
# металл, стекло, взрыв — CC0 записи; огонь, шипение дыма и хлопок вспышки собраны здесь из шума
M1, TD = X + '100-CC0-SFX_0/', X2 + 'superpowers-asset-packs-soundeffects_2/sound effects/'
hitm = lambda f, r=1, lo=90, hi=None, s=.5: (lambda x: norm(fade(filt(pitch(x[max(0, onset(x, .15) - 40):][:int(s * r * SR)], r), lo, hi), .0005, .08)))(src(f))
env = lambda n, a, d: np.minimum(1, np.arange(n) / SR / a)[:, None] * np.exp(-np.arange(n) / SR / d)[:, None]
def crackle(sec, seed, rate=38, lo=700, hi=7000):        # треск: редкие короткие щелчки разной силы
    r = np.random.default_rng(seed); n = int(sec * SR); o = np.zeros((n, 2))
    for _ in range(int(sec * rate)):
        i = r.integers(0, n - 900); L = r.integers(60, 700); a = r.pareto(2.2) * .16 + .03; c = r.normal(size=(L, 1)) * np.exp(-np.arange(L) / (L * .2))[:, None]; o[i:i + L] += c * min(a, 1.2) * np.array([[r.uniform(.5, 1), r.uniform(.5, 1)]])
    return filt(o, lo, hi)
def flame(sec, seed, lo=55, hi=700):                     # гул пламени: низкий шум, который дышит
    n = noise(sec, seed); t = np.arange(len(n)) / SR; r = np.random.default_rng(seed + 1); w = np.interp(t, np.linspace(0, sec, int(sec * 9) + 2), r.uniform(.45, 1, int(sec * 9) + 2)); return norm(filt(n, lo, hi)) * w[:, None]
add('wpn_drop.0', part(mix((hitm(M1 + 'metal_03.ogg', .8), .8, 0), (norm(filt(pitch(stone, .9), 90, 5000)), .8, 0), (hitm(M1 + 'metal_07.ogg', .95), .45, .13), (thud(.7, 150)[0], .8, 0))), .85)
add('wpn_drop.1', part(mix((hitm(M1 + 'metal_05.ogg', .75), .8, 0), (norm(filt(pitch(stone, 1), 90, 5000)), .8, 0), (hitm(M1 + 'metal_09.ogg', .9), .4, .16), (thud(.7, 140)[0], .8, 0))), .85)
add('nade_draw.0', mix((c(CL, 2.05, 2.4, 260, 9000, a=.02, b=.1), .6, 0), (part(gear(9.62, 9.8, 1.2)), .35, .09)))
add('nade_draw_molotov.0', mix((c(CL, 2.05, 2.4, 260, 9000, a=.02, b=.1), .6, 0), (hitm(M1 + 'glass_01.ogg', .85, 300), .22, .12)))
add('nade_pin.0', part(mix((c(E3, 5.09, 5.2, 700, r=1.3), .8, 0), (hitm(M1 + 'metal_10.ogg', 1.9, 1500, s=.25), .5, .05), (c(E3, 4.32, 4.42, 900, r=1.4), .6, .11))), .8)
add('nade_throw.0', whoosh(.3, 260, 1700, 31), .8); add('nade_throw.1', whoosh(.27, 300, 2000, 32), .8)
add('nade_toss.0', whoosh(.2, 500, 1500, 33) * .8, .5); add('nade_catch.0', part(mix((c(CL, .15, .4, 200, 6000, a=.004, b=.1), .6, 0), (thud(.5, 230, .06)[0], .6, 0), (c(E3, 6.4, 6.6, 300, r=1.2), .35, .005))), .75)
add('nade_rattle.0', part(mix(*[(hitm(M1 + 'metal_12.ogg', 1.5 + .12 * k, 900, s=.12), .6 - .1 * (k % 2), .07 * k) for k in range(5)])), .7)
add('nade_lid.0', part(mix((c(E3, 7.97, 8.1, 1200, r=1.5), .9, 0), (hitm(M1 + 'metal_11.ogg', 2.2, 2500, s=.2), .35, .008))), .75)
n_ = noise(.16, 41); add('nade_flick.0', mix((filt(n_, 2500, 12000) * env(len(n_), .004, .03), 1.2, 0), (c(E3, 9.63, 9.78, 900, r=1.4), .5, 0)), .7)
n_ = flame(.9, 42, 120, 1600); add('nade_ignite.0', mix((n_ * env(len(n_), .05, .25), 1, 0), (crackle(.9, 43, 20), .6, 0)), .75)
for i, (f, r) in enumerate((('metal_01', 1.25), ('metal_04', 1.35), ('metal_08', 1.2))): add(f'nade_bounce.{i}', part(mix((hitm(M1 + f + '.ogg', r, 250, s=.3), .75, 0), (norm(filt(pitch(stone, 1.35), 140, 7000)), .7, 0))), .85)
for i, f in enumerate(('glass_02', 'glass_03')): add(f'nade_clink.{i}', part(mix((hitm(M1 + f + '.ogg', .85, 300, s=.3), .8, 0), (norm(filt(pitch(stone, 1.3), 140, 6000)), .4, 0))), .8)
def blast(v, seed):   # осколочная: резкий треск, плотный низ, осыпь
    b = norm(src(Q + v)); t = np.arange(int(2.6 * SR)) / SR; low = norm(filt(noise(2.6, seed), 30, 260, 2)) * (np.exp(-t / .42) * np.minimum(1, t / .01))[:, None]; cr = filt(noise(.09, seed + 1), 900, 15000) * env(int(.09 * SR), .0004, .014)
    dr = crackle(2.6, seed + 2, 60, 900, 6000) * (np.exp(-t / .6) * np.clip((t - .2) / .3, 0, 1))[:, None]
    x = mix((b[max(0, onset(b, .2) - 30):], 1, 0), (norm(src(M1 + 'explosion.ogg')), .7, 0), (low, .8, 0), (cr, 2.4, 0), (dr, .3, 0), (tone(120, 34, .7, .2), .9, 0)); return fade(limit(soft(norm(space(x, 1.3, .15, 90, 3000)[:int(2.8 * SR)], 1), 2.3), .95), .0004, .8)
add('nade_he.0', blast('grenade.ogg', 51), None, 112); add('nade_he.1', blast('grenade3.ogg', 56), None, 112)
n_ = noise(.5, 61); fb = mix((filt(n_, 300, 16000) * env(len(n_), .0003, .035), 3, 0), (body(BG + 'shot_01.ogg'), .8, 0), (tone(210, 60, .3, .06), 1, 0), (filt(noise(.8, 62), 200, 2500) * env(int(.8 * SR), .002, .13), 1.1, 0))
add('nade_flash.0', fade(limit(soft(norm(space(fb, 1.3, .2, 300, 5000), 1), 2.6), .95)[:int(1.8 * SR)], .0003, .6), None, 112)
n_ = noise(2.2, 63); t = np.arange(len(n_)) / SR; hs = norm(filt(n_, 1400, 9000)) * (np.minimum(1, t / .03) * (.3 + .7 * np.exp(-t / .5)))[:, None] + norm(filt(noise(2.2, 64), 120, 900)) * (np.exp(-t / .3) * .7)[:, None]
add('nade_smoke.0', fade(mix((hs, .8, .02), (tone(260, 80, .16, .04), .9, 0), (filt(noise(.06, 65), 800, 12000) * env(int(.06 * SR), .0004, .012), 2, 0)), .0004, .7), .9)
n_ = noise(1.5, 66); t = np.linspace(0, 1, len(n_)); add('nade_hiss.0', norm(filt(n_, 1800, 9500)) * (np.sin(np.pi * t) ** .6)[:, None], .7, 80)
gb = norm(src(TD + 'western-fps-2d/glass-breaking-2.ogg')[:int(1.3 * SR)])
add('nade_glass.0', part(mix((gb, .9, 0), (hitm(M1 + 'glass_05.ogg', 1, 200, s=.9), .6, .01), (norm(filt(pitch(stone, 1.1), 120, 6000)), .5, 0))), .9)
n_ = flame(1.3, 67, 90, 2600); wf = n_ * env(len(n_), .04, .38)
add('nade_burn.0', fade(soft(mix((wf, 1.2, 0), (tone(90, 42, .5, .17), .7, .02), (crackle(1.5, 68, 45), .5, .1)), 1.5), .002, .4), .9)
add('nade_inc.0', fade(mix((filt(noise(.3, 69), 400, 14000) * env(int(.3 * SR), .0004, .03), 2.2, 0), (tone(200, 60, .25, .06), .9, 0), (wf, 1, .02), (hs[:int(1.2 * SR)], .25, .03)), .0004, .4), .9)
t = np.arange(int(2.1 * SR)) / SR; lp = (np.clip(t / .45, 0, 1) * np.clip((2.1 - t) / .6, 0, 1))[:, None]
for i in range(3): add(f'nade_fire.{i}', soft(mix((flame(2.1, 70 + i * 3), .8, 0), (norm(filt(noise(2.1, 71 + i * 3), 500, 3200)), .12, 0), (crackle(2.1, 72 + i * 3, 42), .8, 0)), 1.3) * lp, .85, 80)
n_ = noise(1.3, 80); add('nade_out.0', norm(filt(n_, 1500, 9000)) * env(len(n_), .03, .32), .8)
n_ = noise(.3, 81); add('nade_pop.0', fade(soft(mix((filt(n_, 300, 12000) * env(len(n_), .0004, .03), 2, 0), (tone(240, 70, .2, .045), 1, 0), (norm(src(M1 + 'explosion.ogg'))[:int(.4 * SR)], .5, 0)), 1.6), .0004, .1), .9)

# ---------- упаковка ----------
def level(x): return max(np.sqrt((x[i:i + 2400] ** 2).mean()) for i in range(0, max(1, len(x) - 1200), 1200))   # громкость самых громких 50 мс
head, body = {}, b''
for name, (x, k, m) in S.items():
    assert np.isfinite(x).all(), name
    b = mp3(x, k, m); g = 1.0
    # громкость выравниваем здесь, баланс между звуками задаёт sound.js
    if name.startswith(('nade_he', 'nade_flash')): g = 1.0
    elif m: g = min(4 if name.startswith('whiz') else 1.6, .2 / level(x))
    elif not name.startswith(('swing', 'c4')): g = min(1.4, max(.6, .26 / level(x)))
    head[name] = [len(body), len(b), round(float(g), 3)]; body += b
    if OUT: os.makedirs(OUT, exist_ok=True); sf.write(f'{OUT}/{name}.wav', x, SR)
h = json.dumps(head, separators=(',', ':')).encode()
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/assets/sounds/sfx.pack')
open(p, 'wb').write(struct.pack('<I', len(h)) + h + body); print(len(S), 'звуков,', round((len(h) + len(body)) / 1024), 'КБ,', round(sum(len(x) for x, _, _ in S.values()) / SR, 1), 'с')
