# Procedural SFX for "Paus Meledak di Oregon (1970)" (numpy + scipy only)
import numpy as np
from dsp import SR, TAU, ns, tt, rng, lp, hp, bp, reson, colored, smooth_noise, fades, phase, pan, st, place, norm_to, make_ir, convolve_st, integrated
import sfx_gen as G
import timeline as T

N = ns(T.DUR)


class Cue:
    def __init__(self, t, name, desc, kind, naive, applied, p=0.0):
        self.t, self.name, self.desc, self.kind = t, name, desc, kind
        self.naive, self.applied, self.p = naive, applied, p
        self.measured = None


def ocean_bed(dur, r):
    n = ns(dur)
    t = np.arange(n) / SR
    swell = 0.55 + 0.45 * np.sin(TAU * 0.14 * t + 0.7) * (0.7 + 0.3 * smooth_noise(n, r, 0.25))
    surf = lp(colored(n, r, 0.9), 1800, 2) * swell * 0.6
    foam = bp(colored(n, r, 0.2), 1600, 5200, 1) * (swell ** 2) * 0.25
    out = np.stack([surf + foam, lp(colored(n, r, 0.9), 1800, 2) * swell * 0.6 + foam])
    return fades(out, 0.2, 0.3)


def seagull_call(r, pan_p=0.0, pitch=1.0):
    dur = r.uniform(0.32, 0.48)
    n = ns(dur)
    t = np.arange(n) / SR
    f = (1650 * pitch) * (1.15 - 0.35 * (t / dur) ** 1.3 + 0.08 * np.sin(TAU * 9 * t))
    ph = phase(f)
    y = (np.sin(ph) + 0.45 * np.sin(2 * ph) + 0.2 * np.sin(3 * ph)) * np.sin(np.pi * t / dur) ** 0.7
    y = bp(y, 800, 5000, 2)
    return pan(fades(y, 0.01, 0.04), pan_p)


def dynamite_boom(r):
    dur = 3.8
    n = ns(dur)
    t = np.arange(n) / SR
    sub = np.exp(-t / 0.42) * np.sin(phase(48 * (1 + 1.8 * np.exp(-t / 0.035)))) * 3.2
    crack = bp(r.standard_normal(n), 400, 7000, 1) * np.exp(-t / 0.025) * 2.5
    rumble = lp(colored(n, r, 1.3), 650, 2) * np.exp(-t / 0.95) * (1 - np.exp(-t / 0.02)) * 2.2
    sand = bp(colored(n, r, 0.5), 900, 4500, 1) * np.clip((t - 0.18) / 0.25, 0, 1) * np.exp(-np.maximum(t - 0.3, 0) / 1.1) * 1.1
    return fades(sub + crack + rumble + sand, 0.0, 0.35)


def blubber_splat(r, heavy=1.0):
    dur = 0.55
    n = ns(dur)
    t = np.arange(n) / SR
    thud = np.exp(-t / 0.07) * np.sin(phase(85 * (1 + 0.7 * np.exp(-t / 0.012)))) * 2.0 * heavy
    wet = bp(r.standard_normal(n), 350, 2800, 1) * np.exp(-t / 0.04) * 1.4
    return fades(thud + wet, 0.0, 0.08)


def car_crush(r):
    dur = 1.6
    n = ns(dur)
    t = np.arange(n) / SR
    slam = np.exp(-t / 0.12) * np.sin(phase(65 * (1 + 0.6 * np.exp(-t / 0.015)))) * 2.8
    metal = G.rattle(0.7, r, 60, np.exp(-np.linspace(0, 1, ns(0.7)) * 2.5), heavy=True) * 1.3
    crunch = bp(r.standard_normal(n), 600, 5500, 2) * np.exp(-t / 0.09) * 1.8
    glass = bp(r.standard_normal(n), 3500, 11000, 2) * np.exp(-np.maximum(t - 0.06, 0) / 0.14) * np.clip((t - 0.05) / 0.01, 0, 1) * 0.9
    y = slam + crunch + glass
    y[:len(metal)] += metal
    return fades(y, 0.0, 0.2)


def ketchup_squirt(r):
    dur = 0.75
    n = ns(dur)
    t = np.arange(n) / SR
    stomp = lp(r.standard_normal(n), 280, 2) * np.exp(-t / 0.025) * 2.2
    squirt = bp(colored(n, r, 0.4), 700, 3800, 2) * np.clip((t - 0.04) / 0.05, 0, 1) * np.exp(-np.maximum(t - 0.08, 0) / 0.18) * 1.6
    return fades(stomp + squirt, 0.0, 0.08)


def cues():
    return [
        Cue(0.0, "ocean_bed", "coastal surf & breeze bed", "bed", -24, -24.0),
        Cue(0.3, "crate_thud", "dynamite crate stacked", "event", -12, -18.0, -0.2),
        Cue(1.2, "seagull_1", "distant seagull", "event", -16, -22.0, 0.4),
        Cue(7.50, "flash_whoosh", "white flash transition", "event", -10, -16.0, 0.0),
        Cue(19.5, "crate_stack", "20 crates stacking", "event", -14, -20.0, 0.1),
        Cue(24.0, "seagull_plan", "hopeful seagulls", "event", -15, -21.0, -0.3),
        Cue(39.8, "plunger_click", "detonator plunger pressed", "event", -12, -18.0, 0.0),
        Cue(T.BLAST_T, "dynamite_boom", "half-ton dynamite detonation", "event", 0, -4.0, 0.0),
        Cue(45.2, "rain_whoosh", "blubber chunks arcing", "event", -8, -14.0, -0.2),
        Cue(47.0, "splat_1", "blubber splat", "event", -10, -16.0, 0.4),
        Cue(49.1, "splat_2", "blubber splat", "event", -10, -16.0, -0.4),
        Cue(T.CAR_SLAM_T, "car_crush", "coffee-table blubber crushes car", "event", -2, -7.0, 0.15),
        Cue(58.8, "seagull_panic", "terrified seagulls fleeing", "event", -10, -16.0, 0.3),
        Cue(T.STOMP_T, "ketchup_squirt", "boot stomps ketchup packet", "event", -6, -12.0, 0.0),
        Cue(T.SIGN_PLANT_T, "sign_hit", "new rule sign planted", "event", -10, -16.0, -0.1),
        Cue(89.5, "crowd_cheer", "Memorial Park applause & cheers", "event", -14, -20.0, 0.0),
    ]


def render(v_ref):
    r = rng(197001)
    dry = np.zeros((2, N))
    wet = np.zeros((2, N))
    C = cues()

    def add_ev(c, sig, send=0.25):
        g_t = v_ref + c.applied
        s_norm = norm_to(st(sig), g_t, mode="momentary")
        c.measured = c.applied
        place(dry, s_norm, c.t)
        wet_part = s_norm * send
        place(wet, wet_part, c.t)

    # Ocean bed across the whole film (quieter during golden-hour analogy)
    ob = ocean_bed(T.DUR, r)
    ob = norm_to(ob, v_ref - 25.0, mode="integrated")
    dry += ob

    for c in C:
        if c.kind == "bed":
            continue
        if c.name.startswith("crate"):
            add_ev(c, pan(G.push_thump(r), c.p), 0.15)
        elif c.name.startswith("seagull"):
            sig = seagull_call(r, c.p, 1.0)
            if "panic" in c.name:
                sig2 = np.zeros((2, ns(2.4)))
                for k in range(5):
                    place(sig2, seagull_call(r, r.uniform(-0.7, 0.7), r.uniform(0.95, 1.25)), k * 0.35)
                sig = sig2
            add_ev(c, sig, 0.35)
        elif c.name == "flash_whoosh":
            add_ev(c, pan(G.whoosh(0.45, r, peak=0.12, f_lo=400, f_hi=2600), 0.0), 0.2)
        elif c.name == "plunger_click":
            add_ev(c, pan(G.clink(r, 2200, 0.14), 0.0), 0.1)
        elif c.name == "dynamite_boom":
            add_ev(c, st(dynamite_boom(r)), 0.45)
        elif c.name == "rain_whoosh":
            add_ev(c, pan(G.whoosh(1.4, r, peak=0.4, f_lo=280, f_hi=1800), c.p), 0.3)
        elif c.name.startswith("splat"):
            add_ev(c, pan(blubber_splat(r, 1.0), c.p), 0.25)
        elif c.name == "car_crush":
            add_ev(c, pan(car_crush(r), c.p), 0.35)
        elif c.name == "ketchup_squirt":
            add_ev(c, pan(ketchup_squirt(r), c.p), 0.15)
        elif c.name == "sign_hit":
            add_ev(c, pan(G.hammer_hit(r, 0.8), c.p), 0.2)
        elif c.name == "crowd_cheer":
            app = G.applause(3.5, r, 24)
            add_ev(c, app, 0.3)

    ir = make_ir(1.6, 9, pre=0.015, hf=1.6)
    out = dry + 0.55 * convolve_st(wet.mean(0), ir)
    out = hp(out, 28, 2)
    return out, C
