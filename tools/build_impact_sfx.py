# Builds the impact sounds (window glass, blast barrel, shock item, hook) from CC0 packs on OpenGameArt (2026-12-24).
# Usage: python3 tools/build_impact_sfx.py SRC_ROOT OUTDIR [name ...]   (needs numpy, scipy and ffmpeg)
# SRC_ROOT holds one folder per pack (the pages are listed in assets/sfx/impact/CREDITS.md):
#   glassbreak/ breaking/x/ sfx1/x/ sfx2/x/ ice/x/ ez/ chunky/ bang/x/ mech/ mw/x/ metalimp/ winch/x/ rpg/x/ swish/x/ muffled/
# Writes 44.1 kHz mono FLAC, peak -1 dB (tools/sfx_to_aac.py makes the shipped m4a). The parts were chosen from length, attack and
# spectrum measurements, not by ear; the owner picked between the finished candidates on a listening page.
import os, subprocess, sys
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve, resample

SR = 44100
SRC = OUT = None
rng = np.random.default_rng(1224)


def load(rel, rate=1.0, start=0.0, dur=None):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(SRC, rel), '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'],
                         capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).astype(float)
    idx = np.nonzero(np.abs(x) > .03 * np.abs(x).max())[0]
    x = x[max(0, idx[0] - 60):]                       # start on the attack
    x = x[int(start * SR):]
    if dur: x = x[:int(dur * SR)].copy(); f = min(len(x) // 3, int(.12 * SR)); x[-f:] *= np.linspace(1, 0, f) ** 1.5
    if rate != 1.0: x = resample(x, int(len(x) / rate))   # rate < 1: lower and longer
    return x / np.abs(x).max()


def band(x, hp=None, lp=None, order=2):
    if hp: x = sosfilt(butter(order, hp, 'hp', fs=SR, output='sos'), x)
    if lp: x = sosfilt(butter(order, lp, 'lp', fs=SR, output='sos'), x)
    return x


def sub(f0, f1, dur, drop=9.0):
    t = np.arange(int(dur * SR)) / SR
    f = f1 + (f0 - f1) * np.exp(-t * drop)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.minimum(1, t / .004) * np.exp(-t * 4.5 / dur) * np.minimum(1, (dur - t) / .03)


def air(dur, lo, hi, peak=.18):
    """Pushed air: noise whose brightness rises to the peak and falls again."""
    n = int(dur * SR); t = np.arange(n) / SR; x = rng.standard_normal(n); out = np.zeros(n)
    k = np.where(t < peak * dur, t / (peak * dur), np.exp(-(t - peak * dur) * 5 / dur))
    for i, w in enumerate(np.linspace(0, 1, 5)):
        fc = lo * (hi / lo) ** w
        out += band(x, fc * .7, fc * 1.4) * np.clip(1 - np.abs(k - w) * 2.2, 0, 1)
    return out / np.abs(out).max() * k ** .6


def room(x, wet=.18, dur=.9, lp=3800):
    """A short stone-street tail."""
    t = np.arange(int(dur * SR)) / SR
    ir = band(rng.standard_normal(len(t)) * np.exp(-t * 6.9 / dur), 180, lp); ir[:int(.012 * SR)] = 0
    ir /= np.sqrt((ir ** 2).sum())
    return mix([(x, 0, 1), (fftconvolve(x, ir), 0, wet)])


def mix(parts):
    n = max(int(d * SR) + len(s) for s, d, _ in parts); out = np.zeros(n)
    for s, d, g in parts:
        i = int(d * SR); out[i:i + len(s)] += s * g
    return out


def close_highs(x, fc=1800, tau=.45):
    """Lets the bright part die away (a recording with a steady hiss under its tail)."""
    lo = band(x, lp=fc); return lo + (x - lo) * np.exp(-np.arange(len(x)) / SR / tau)


def finish(x, dur, drive=1.0, fade=.25):
    x = x[:int(dur * SR)].copy(); x /= np.abs(x).max()
    if drive > 1: x = np.tanh(x * drive) / np.tanh(drive)
    f = int(fade * SR); x[-f:] *= np.linspace(1, 0, f) ** 1.6; x[:40] *= np.linspace(0, 1, 40)
    return x / np.abs(x).max() * .89


B = 'breaking/x/bfh1_'


def glass_a():   # one big crash, then pieces ringing on the floor
    return finish(room(mix([
        (load('glassbreak/glass_breaking.wav'), 0, 1), (load(B + 'glass_breaking_01.ogg'), 0, .7), (band(load(B + 'hit_07.ogg'), lp=500), 0, .55),
        (load(B + 'glass_falling_02.ogg'), .42, .5), (load(B + 'glass_falling_04.ogg'), .78, .42), (load(B + 'glass_falling_01.ogg', .94), 1.12, .3)]), .12, .7, 6000), 1.75, 1.5)


def glass_b():   # thin and sharp
    return finish(room(mix([
        (load(B + 'glass_breaking_01.ogg'), 0, 1), (load('sfx2/x/sfx100v2_glass_06.ogg'), .004, .5), (load(B + 'glass_breaking_06.ogg', .86), .02, .75),
        (load(B + 'glass_falling_02.ogg'), .5, .45), (load(B + 'glass_falling_04.ogg', .9), .82, .32)]), .1, .6, 7000), 1.5, 1.2)


def glass_c():   # a heavy pane: lower, thicker
    return finish(room(mix([
        (load('glassbreak/glass_breaking.wav', .76), 0, 1), (load('ice/x/LedasLuzta33.ogg', .82), .01, .6), (band(load(B + 'hit_02.ogg'), lp=600), 0, .85),
        (load(B + 'glass_falling_02.ogg', .78), .6, .5), (load(B + 'glass_falling_04.ogg', .72), 1.05, .42)]), .16, .9, 4500), 2.0, 1.6)


def blast_a():   # deep, long: boom, rolling tail, stones raining down
    return finish(room(mix([
        (close_highs(load('ez/explosion1.ogg', .92, 0, 2.0)), 0, .9), (band(load('chunky/chunky.mp3', 1, 0, 2.4), lp=900), 0, .75), (band(load('bang/x/bang_06.ogg'), hp=1200), 0, .7),
        (sub(95, 34, .9), 0, .8), (load(B + 'rock_falling_01.ogg'), .62, .2), (load(B + 'metal_falling_01.ogg', .9), .8, .16),
        (load(B + 'rock_falling_03.ogg'), 1.0, .2), (load(B + 'rock_falling_02.ogg'), 1.35, .16)]), .22, 1.3, 2600), 2.5, 2.4, .6)


def blast_b():   # dry, short crack
    return finish(room(mix([
        (load('bang/x/bang_09.ogg', .74), 0, 1), (load('bang/x/bang_06.ogg', .85), 0, .8), (load('bang/x/cannon_01.ogg', .8), 0, .6), (sub(120, 42, .5), 0, .7),
        (load(B + 'rock_falling_01.ogg'), .6, .16), (load(B + 'rock_falling_03.ogg'), .9, .14)]), .15, .9, 3200), 1.7, 2.6, .4)


def blast_c():   # the drum itself tears: sheet metal and lids clattering
    return finish(room(mix([
        (load('mech/mechanical.wav', .9), 0, 1), (load('mw/x/metal_sheet_03.ogg', .62), .01, .5), (load(B + 'metal_hit_02.ogg', .6), 0, .45), (sub(105, 38, .7), 0, .8),
        (load(B + 'metal_falling_02.ogg', .85), .62, .3), (load(B + 'metal_falling_01.ogg', .9), 1.0, .24), (load(B + 'rock_falling_01.ogg'), .85, .14)]), .18, 1.1, 3000), 2.2, 2.0, .5)


def shock_a():   # a pressure wave: a deep thump and the air pushed out
    return finish(room(mix([
        (sub(130, 38, .7), 0, 1), (load(B + 'hit_02.ogg', .85), 0, .8), (band(load('bang/x/bang_03.ogg', .8), 220, 2600), 0, .8), (air(.65, 320, 3200), .01, .75)]), .16, .8, 2400), 1.15, 3.2)


def shock_b():   # hits the ground: heavier, with grit
    return finish(room(mix([
        (load('bang/x/cannon_01.ogg', .72), 0, 1), (load(B + 'hit_07.ogg', .8), 0, .8), (sub(110, 40, .55), 0, .9), (load(B + 'rock_breaking_01.ogg', .9), .02, .22),
        (load(B + 'rock_falling_01.ogg'), .3, .14)]), .16, .8, 2200), 1.2, 2.2)


def hook_a():    # iron: launcher kick, the claw bites, ratchet, release
    return dict(
        fire=finish(mix([(band(load('bang/x/shot_01.ogg', 1.1), hp=300), 0, .8), (load('mw/x/metal_spring_01.ogg', .9), 0, .5), (air(.22, 700, 4200, .3), 0, .5),
                         (load('mw/x/metal_hit_03.ogg', .88), .085, 1), (load('metalimp/clink2.wav', .9), .13, .4)]), .55, 1.6, .15),
        reel=finish(load('winch/x/winch - Marker #8.wav', 1.45, .9, 1.45), 1.0, 1.2, .02),
        end=finish(mix([(load('sfx1/x/metal_05.ogg', 1.2), 0, .8), (load(B + 'metal_hit_04.ogg'), 0, .6)]), .3, 1.3, .12))


def hook_b():    # light: a rope gun, chain and a small clink
    return dict(
        fire=finish(mix([(band(load('bang/x/shot_02.ogg'), hp=400), 0, .7), (air(.3, 900, 6000, .25), 0, .7),
                         (load('metalimp/clink3.wav'), .08, .8), (load('rpg/x/chain_02.ogg', .8), .1, .55)]), .5, 1.3, .15),
        reel=finish(band(load('winch/x/winch - Marker #6.wav', 1.9, .35, 1.9), hp=500), 1.0, 1.1, .02),
        end=finish(mix([(load('rpg/x/chain_01.ogg', .85), 0, .7), (load('metalimp/clink1_0.wav'), 0, .5)]), .35, 1.1, .15))


ALL = dict(glass_a=glass_a, glass_b=glass_b, glass_c=glass_c, blast_a=blast_a, blast_b=blast_b, blast_c=blast_c, shock_a=shock_a, shock_b=shock_b, hook_a=hook_a, hook_b=hook_b)

# How far into the noise each sound starts: the grain the owner heard on the listening page (12/24), whichever sounds are built.
SKIP = dict(glass_a=0, glass_b=30869, glass_c=57329, blast_a=99225, blast_b=154349, blast_c=194039, shock_a=0, shock_b=63945, hook_a=339569, hook_b=349271)


def save(name, x):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', os.path.join(OUT, name + '.flac')], input=x.astype(np.float32).tobytes(), check=True)
    print(f'{name:14} {len(x) / SR:5.2f} s')


if __name__ == '__main__':
    SRC, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)
    for name in sys.argv[3:] or ALL:
        rng = np.random.default_rng(1224); rng.standard_normal(SKIP[name])
        got = ALL[name]()
        for key, x in (got.items() if isinstance(got, dict) else [('', got)]): save(name + ('_' + key if key else ''), x)
