# Original lighthearted coastal-band score for "Paus Meledak di Oregon (1970)" (Bb major, 120 bpm)
import numpy as np
from dsp import SR, ns, rng, pan, place, dbg, make_ir, convolve_st, integrated, hp
import instruments as I
import timeline as T

N = ns(T.DUR)
Q = 0.5
F = I.m2f

THEME = [
    (1, 0, 1, 82), (1, 1, .75, 82), (1, 1.75, .25, 84), (1, 2, 1, 86), (1, 3, 1, 82),
    (2, 0, 1, 77), (2, 1, .5, 79), (2, 1.5, .5, 81), (2, 2, 1, 82), (2, 3.5, .5, 77),
    (3, 0, .75, 79), (3, .75, .25, 81), (3, 1, .5, 82), (3, 1.5, .5, 79), (3, 2, 1, 87), (3, 3, .5, 86), (3, 3.5, .5, 84),
    (4, 0, 2, 84), (4, 3.5, .5, 77),
    (5, 0, 1, 82), (5, 1, .75, 82), (5, 1.75, .25, 84), (5, 2, 1, 86), (5, 3, 1, 89),
    (6, 0, .5, 87), (6, .5, .5, 86), (6, 1, .5, 84), (6, 1.5, .5, 82), (6, 2, 1, 81), (6, 3, .5, 82), (6, 3.5, .5, 84),
    (7, 0, .75, 86), (7, .75, .25, 84), (7, 1, .5, 82), (7, 1.5, .5, 81), (7, 2, 1, 79), (7, 3, 1, 84),
    (8, 0, 1, 82), (8, 1, .5, 77), (8, 1.5, .5, 74), (8, 2, 1, 70),
]

CHB = {
    1: ["Bb"] * 4, 2: ["F", "F", "Bb", "Bb"], 3: ["Cm", "Cm", "Eb", "Eb"], 4: ["F7"] * 4,
    5: ["Bb"] * 4, 6: ["Eb", "Eb", "F", "F"], 7: ["Gm", "Gm", "Cm", "F7"], 8: ["Bb"] * 4,
}
CH = {
    "Bb": dict(oom=(34, 41), pah=[53, 58, 62], hi=[58, 62, 65]),
    "F": dict(oom=(41, 36), pah=[53, 57, 60], hi=[57, 60, 65]),
    "F7": dict(oom=(41, 36), pah=[51, 57, 60], hi=[57, 60, 63]),
    "Cm": dict(oom=(36, 43), pah=[55, 60, 63], hi=[60, 63, 67]),
    "Eb": dict(oom=(39, 46), pah=[55, 58, 63], hi=[58, 63, 67]),
    "Gm": dict(oom=(43, 38), pah=[55, 58, 62], hi=[58, 62, 67]),
}

SECTIONS = [
    ("hook", 0.0, T.FLASH),
    ("beach", T.FLASH, 15.20),
    ("plan", 15.20, 26.50),
    ("warn", 26.50, 35.00),
    ("retreat", 35.00, 41.20),
    ("dropout", 41.20, 65.50),
    ("analogy", 65.50, 81.80),
    ("bury", 81.80, 87.00),
    ("park", 87.00, T.DUR),
]


class Band:
    def __init__(self):
        self.tr = {}
        self.send = {}
        self.cues = []

    def track(self, name, send):
        if name not in self.tr:
            self.tr[name] = np.zeros((2, N))
            self.send[name] = send
        return self.tr[name]

    def add(self, name, x, t, p=0.0, g=1.0, send=0.15):
        buf = self.track(name, send)
        place(buf, pan(x, p) if np.ndim(x) == 1 else x, t, g)


R = rng(1970)


def _r():
    return rng(int(R.integers(1 << 30)))


def theme(t0, bars=range(1, 9)):
    ev = []
    for (b, beat, d, m) in THEME:
        if b in bars:
            ev.append((t0 + (b - 1) * 4 * Q + beat * Q, d * Q, m))
    return sorted(ev)


def oompah(b, t_bar, chords, vel=0.55, pah_vel=0.35):
    for beat in range(4):
        c = CH[chords[beat]]
        t = t_bar + beat * Q
        m = c["oom"][beat % 2]
        b.add("tuba", I.brass(F(m), 0.28, vel, _r(), "tuba"), t, -0.1)
        for k, mm in enumerate(c["pah"]):
            b.add("pah", I.brass(F(mm), 0.14, pah_vel, _r(), "horn", scoop=-12), t + Q / 2 + 0.004 * k, 0.3 - 0.12 * k)


def melody(b, name, notes, vel, transpose=0, fn="glock", p=0.0):
    for (t, d, m) in notes:
        mm = m + transpose
        if fn == "glock":
            x = I.glock(F(mm), vel * R.uniform(0.92, 1.05), _r())
        elif fn == "fife":
            x = I.fife(F(mm), d * 0.88, vel * R.uniform(0.94, 1.04), _r())
        elif fn == "vibes":
            x = I.vibes(F(mm), vel * R.uniform(0.92, 1.05), _r(), dur=max(1.2, d + 0.6), damp=d + 0.3)
        else:
            x = I.musicbox(F(mm), vel * R.uniform(0.92, 1.05), _r())
        b.add(name, x, t, p)


def build():
    b = Band()
    for name, send in [("fife", 0.16), ("glock", 0.22), ("tuba", 0.10), ("pah", 0.18), ("snare", 0.13),
                       ("cymbal", 0.16), ("stab", 0.16), ("timpani", 0.18), ("pad", 0.25), ("vibes", 0.26),
                       ("musicbox", 0.26), ("pluck", 0.18), ("brush", 0.12), ("triangle", 0.25)]:
        b.track(name, send)

    # 1. Hook (0 - 7.5s): punchy brass & glockenspiel, cuts on flash at 7.5s
    h = theme(0.0, bars=[1, 2, 3])
    melody(b, "glock", h, 0.48, 12, "glock", -0.3)
    melody(b, "fife", h, 0.45, 0, "fife", 0.25)
    for bar in (1, 2, 3):
        oompah(b, (bar - 1) * 2.0, CHB[bar], 0.62, 0.38)
        for s in range(0, 16, 4):
            b.add("snare", I.snare(0.55, _r()), (bar - 1) * 2.0 + s * Q / 4, 0.05)
    b.add("cymbal", I.cymbal(0.4, _r()), 0.0, 0.0)
    cut_end = ns(T.FLASH)
    for k in b.tr:
        b.tr[k][:, cut_end:] = 0.0
    for m in [46, 53, 58, 62, 65]:
        b.add("stab", I.brass(F(m), 0.18, 0.72, _r(), "stab"), T.FLASH, (m - 56) / 20)
    b.cues.append((0.0, "hook: upbeat brass & glockenspiel, button stab on white flash"))

    # 2. Beach & Plan (7.5 - 26.5s): cheerful coastal march
    for rep_idx, t0 in enumerate([8.0, 24.0]):
        bars = range(1, 9) if rep_idx == 0 else [1]
        notes = theme(t0, bars=bars)
        melody(b, "glock", notes, 0.38, 12, "glock", -0.3)
        melody(b, "fife", notes, 0.40, 0, "fife", 0.25)
        for bar in bars:
            tb = t0 + (bar - 1) * 2.0
            oompah(b, tb, CHB[bar], 0.52, 0.34)
            for s in (0, 4, 8, 12):
                b.add("snare", I.snare(0.42 if s in (0, 8) else 0.32, _r()), tb + s * Q / 4, 0.05)
    b.cues.append((8.0, "beach & plan: playful coastal march"))

    # 3. Warning & Escalation (26.5 - 35.0s): low pizzicato + deadpan pauses
    for k, t in enumerate(np.arange(26.5, 34.5, 0.5)):
        m = [46, 43, 45, 41][k % 4]
        b.add("pluck", I.pluck(F(m), 0.7, _r(), dur=0.7), t, -0.1)
    for k, m in enumerate([58, 62, 65]):
        b.add("vibes", I.vibes(F(m), 0.4, _r(), dur=1.2), 32.2 + k * 0.15, 0.2)
    b.cues.append((26.5, "warning: stealthy pizzicato under veteran warning"))

    # 4. Retreat & Snare Roll Tension (35.0 - 41.2s) -> DEAD STOP at 41.20s
    for k, t in enumerate(np.arange(35.0, 40.5, 0.5)):
        b.add("tuba", I.brass(F(41 if k % 2 == 0 else 36), 0.25, 0.65, _r(), "tuba"), t, -0.1)
    for t, v in I.snare_roll(38.0, 41.15, 0.18, 0.95, _r()):
        b.add("snare", I.snare(v, _r(), dur=0.14, buzz=True), t, 0.05)
    stop_i = ns(41.18)
    for k in b.tr:
        b.tr[k][:, stop_i:] = 0.0
    b.cues.append((41.20, "DEAD STOP on dynamite detonation — silence through rain & car smash"))

    # 5. Analogy & Sand Cannon (65.5 - 81.8s): warm pad + music-box waltz & vibes
    for (ta, tb, ms) in [(65.5, 69.5, [46, 58, 62, 65]), (69.5, 75.3, [46, 55, 63, 67]), (75.3, 81.8, [41, 57, 60, 63])]:
        b.add("pad", I.pad([F(m) for m in ms], tb - ta, 0.45, _r(), att=0.4, rel=0.5), ta, 0.0)
    for k, t in enumerate(np.arange(66.0, 81.0, 0.5)):
        m = [70, 74, 77, 82, 77, 74][k % 6]
        b.add("musicbox", I.musicbox(F(m), 0.52, _r()), t, 0.2)
    b.add("triangle", I.triangle(0.35, _r()), T.STOMP_T, 0.3)
    b.cues.append((65.5, "analogy: warm pad + playful music-box physics explanation"))

    # 6. Bury & Memorial Park Finale (81.8 - 95.5s): relaxed swung band + final Bb chord
    for k, m in enumerate([46, 50, 53, 50, 41, 45, 46, 48, 46, 41, 34]):
        b.add("pluck", I.pluck(F(m), 0.78, _r(), dur=0.8), 82.0 + k * 0.5, -0.05)
    fin = theme(87.0, bars=[1, 2, 8])
    melody(b, "vibes", [n for n in fin if n[0] < 94.5], 0.55, 0, "vibes", -0.2)
    for mm in [58, 62, 65, 70]:
        b.add("vibes", I.vibes(F(mm), 0.45, _r(), dur=1.4), 93.8, 0.15)
    b.add("cymbal", I.cymbal(0.3, _r(), dur=1.4), 93.8, 0.0)
    b.cues.append((87.0, "park finale: cheerful Memorial Park outro"))

    end = np.ones(N)
    a = ns(T.DUR - 0.15)
    end[a:] = np.linspace(1, 0, N - a) ** 1.5
    for k in b.tr:
        b.tr[k] *= end[None, :]
    return b


TARGET = {
    "fife": -3.0, "glock": -5.5, "tuba": -2.5, "pah": -7.5, "snare": -5.5, "cymbal": -11.0,
    "stab": -3.0, "timpani": -5.0, "pad": -4.0, "vibes": -2.5, "musicbox": -2.0, "pluck": -4.0,
    "brush": -13.0, "triangle": -14.0,
}


def render(b, ref=-20.0):
    hall = make_ir(1.3, 7, pre=0.015, hf=1.4)
    dry = np.zeros((2, N))
    wet = np.zeros((2, N))
    levels = {}
    for k, x in b.tr.items():
        if not np.any(x):
            continue
        L = integrated(x)
        if not np.isfinite(L):
            continue
        g = dbg(ref + TARGET.get(k, -6) - L)
        levels[k] = (round(L, 1), round(ref + TARGET.get(k, -6), 1))
        x = x * g
        b.tr[k] = x
        dry += x
        wet += b.send[k] * x
    out = dry + 0.65 * convolve_st(wet.mean(0), hall)
    out = hp(out, 30, 2)
    return out, levels
