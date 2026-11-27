# Final audio mix for "Paus Meledak di Oregon (1970)": voice + music + SFX -> mix.wav (48 kHz stereo 24-bit)
import os
import subprocess
import numpy as np
from scipy import ndimage, signal
from dsp import SR, ns, st, dbg, read_wav, write_wav, integrated, true_peak, fades
import timeline as T

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
N = ns(T.DUR)
TARGET_LUFS = -15.0
CEIL_DBTP = -1.2
DUCK_DB = -3.5

MUSIC_TARGET = {
    "hook": -9.5, "beach": -10.5, "plan": -10.5, "warn": -11.5,
    "retreat": -10.5, "analogy": -11.5, "bury": -11.5, "park": -10.5,
}


def load_voice():
    x, sr = read_wav(os.path.join(ROOT, "voice", "voice.wav"))
    assert sr == SR
    v = x[0] if x.shape[0] == 1 else x.mean(0)
    out = np.zeros(N)
    out[:min(N, len(v))] = v[:N]
    return st(out)


def speech_spans(words, merge=0.3):
    sp = []
    for w in words:
        s, e = float(w["start"]), float(w["end"])
        if sp and s - sp[-1][1] < merge:
            sp[-1][1] = max(sp[-1][1], e)
        else:
            sp.append([s, e])
    return sp


def duck_db(spans, depth=DUCK_DB, pre=0.08, post=0.12, att=0.07, rel=0.45):
    ctrl = 1000
    nc = int(T.DUR * ctrl) + 2
    va = np.zeros(nc)
    for s, e in spans:
        va[max(0, int((s - pre) * ctrl)):int((e + post) * ctrl)] = 1.0
    ka, kr = 1 - np.exp(-1 / (att * ctrl)), 1 - np.exp(-1 / (rel * ctrl))
    env = np.zeros(nc)
    e = 0.0
    for i in range(nc):
        tgt = va[i]
        e += (tgt - e) * (ka if tgt > e else kr)
        env[i] = e
    return np.interp(np.arange(N) / SR, np.arange(nc) / ctrl, depth * env)


def section_db(m_ducked, v):
    import music
    gains = {}
    for name, a, b in music.SECTIONS:
        if name == "dropout":
            continue
        seg = slice(ns(a), ns(b))
        Lm, Lv = integrated(m_ducked[:, seg]), integrated(v[:, seg])
        gains[name] = (Lv + MUSIC_TARGET[name] - Lm) if (np.isfinite(Lm) and np.isfinite(Lv)) else 0.0
    gains["dropout"] = gains["retreat"]
    curve = np.zeros(N)
    t = np.arange(N) / SR
    for name, a, _b in music.SECTIONS:
        curve[t >= a] = gains[name]
    return ndimage.uniform_filter1d(curve, ns(0.35), mode="nearest")


def limiter(x, ceil_db=CEIL_DBTP, look=0.003, rel=0.08):
    c = dbg(ceil_db)
    n = x.shape[1]
    up = np.abs(signal.resample_poly(x, 4, 1, axis=-1)).max(0)
    pk = np.pad(up, (0, max(0, 4 * n - len(up))))[:4 * n].reshape(n, 4).max(1)
    gr = np.minimum(1.0, c / np.maximum(pk, 1e-12))
    La = max(1, ns(look))
    g1 = ndimage.minimum_filter1d(gr, 2 * La + 1, mode="nearest")
    g2 = g1.copy()
    idx = np.flatnonzero(g1 < 1.0)
    if len(idx):
        kr = 1 - np.exp(-1 / (rel * SR))
        for i in range(len(idx)):
            k = idx[i]
            if k > 0 and g2[k - 1] < g2[k]:
                g2[k] = min(g2[k], g2[k - 1] + (1 - g2[k - 1]) * kr)
    g3 = np.minimum(ndimage.uniform_filter1d(g2, 2 * La + 1, mode="nearest"), 1.0)
    return x * g3[None, :], g3


def main():
    words = T.words(os.path.join(ROOT, "voice", "words.json"))
    spans = speech_spans(words)
    v = load_voice()
    v_ref = integrated(v)
    print(f"Voice: {v_ref:.2f} LUFS, TP {true_peak(v):.2f} dBTP")

    import music
    b = music.build()
    m_raw, _ = music.render(b, ref=-20.0)
    m_d = m_raw * dbg(duck_db(spans))[None, :]
    m = m_d * dbg(section_db(m_d, v))[None, :]

    import sfx
    s_st, _ = sfx.render(v_ref)

    mix0 = v + m + s_st
    G = TARGET_LUFS - integrated(mix0)
    for it in range(5):
        y, _ = limiter(mix0 * dbg(G))
        L = integrated(y)
        print(f"Master iter {it}: gain {G:+.2f} dB -> {L:.2f} LUFS, TP {true_peak(y):.2f} dBTP")
        if abs(L - TARGET_LUFS) < 0.05:
            break
        G += TARGET_LUFS - L

    y = fades(y, 0.0, 0.03)
    write_wav(os.path.join(HERE, "mix.wav"), y)
    print("Wrote audio/mix.wav successfully.")


if __name__ == "__main__":
    main()
