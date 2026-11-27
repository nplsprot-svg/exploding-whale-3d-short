import json

FPS = 30
TOTAL = 2865
DUR = TOTAL / FPS  # 95.500 s

FLASH = 225 / FPS  # 7.50 s
BLAST_T = 41.20
RAIN_T = 45.20
CAR_SLAM_T = 53.00
STOMP_T = 72.70
SIGN_PLANT_T = 85.40

SHOTS = {
    1: (0, 225, "day", "hook"),
    2: (225, 456, "day", "beach"),
    3: (456, 795, "day", "plan"),
    4: (795, 960, "day", "warn"),
    5: (960, 1050, "day", "plan"),
    6: (1050, 1236, "day", "retreat"),
    7: (1236, 1398, "day", "blast"),
    8: (1398, 1650, "day", "parking"),
    9: (1650, 1743, "day", "survivors"),
    10: (1743, 1965, "day", "seagulls"),
    11: (1965, 2085, "golden", "diagram"),
    12: (2085, 2259, "golden", "analogy"),
    13: (2259, 2454, "golden", "diagram"),
    14: (2454, 2610, "day", "bury"),
    15: (2610, TOTAL, "day", "park"),
}


def shot_t(i):
    a, b = SHOTS[i][:2]
    return a / FPS, b / FPS


def words(path):
    data = json.load(open(path, encoding="utf-8"))
    return data["words"] if isinstance(data, dict) else data
