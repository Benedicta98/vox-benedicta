"""Scene files of the simulator, prepared for Sequencer. Pure Python: runs without the editor.

    python3 ec_scene.py ../../Scenes/pinatubo.json     prints the time plan and the shot list

Positions are (km east, km north, metres above sea level), times are playback seconds.
"""
import bisect
import json
import math
import sys

FORMAT = "earth-catastrophe-scene"
VERSION = 1
SUDDEN = ("earthquake", "impact")  # over within minutes: shown in real time
MIN_SHOT_S = 1.5


class SceneError(ValueError):
    pass


def load(path):
    with open(path, encoding="utf-8") as handle:
        return validate(json.load(handle))


def validate(scene):
    if not isinstance(scene, dict) or scene.get("format") != FORMAT:
        raise SceneError("not a scene file (format %r expected)" % FORMAT)
    if scene.get("version", 0) > VERSION:
        raise SceneError("scene version %s is newer than this script (%d)" % (scene.get("version"), VERSION))
    disclaimer = scene.get("disclaimer") or {}
    if not disclaimer.get("hu") or not disclaimer.get("en"):
        raise SceneError("the scene carries no fictional-simulation label")
    terrain = scene["terrain"]
    if len(terrain["elevationM"]) != terrain["n"] ** 2 or len(terrain["land"]) != terrain["n"] ** 2:
        raise SceneError("terrain size does not match n")
    ticks = scene["track"]["ticks"]
    if len(ticks) < 2 or any(b <= a for a, b in zip(ticks, ticks[1:])):
        raise SceneError("track needs at least two increasing ticks")
    if not scene.get("shots"):
        raise SceneError("the scene has no shots")
    return scene


def effect_kind(scene):
    return (scene["track"].get("effects") or {}).get("kind")


def strong_motion(scene):
    """(tick the event starts, real seconds worth showing) of a sudden event inside the scene, else None."""
    ticks, event = scene["track"]["ticks"], scene.get("event") or {}
    start = event.get("startTick")
    if effect_kind(scene) not in SUDDEN or start is None or not ticks[0] <= start < ticks[-1]:
        return None
    values = scene["track"]["effects"].get("values") or {}
    frame = bisect.bisect_left(ticks, start)

    def at(name, default):
        track = values.get(name)
        return track[frame] if track else default

    return start, min(45.0, max(12.0, at("sWaveDelayS", 0) + at("strongMotionS", 20) + 8))


def time_plan(scene, seconds=60.0):
    """[(playback second, tick)], piecewise linear, both increasing. Sudden events run in real time."""
    ticks = scene["track"]["ticks"]
    first, last = float(ticks[0]), float(ticks[-1])
    quake = strong_motion(scene)
    if not quake:
        return [(0.0, first), (float(seconds), last)]
    start, real = quake
    plan = [(0.0, first)]
    if start > first:
        plan.append((min(8.0, 0.15 * seconds), float(start)))
    begin = plan[-1][0]
    plan.append((begin + real, start + real / 3600.0))
    plan.append((begin + real + max(20.0, seconds - begin - real), last))
    return plan


def _interpolate(points, x):
    if x <= points[0][0]:
        return points[0][1]
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        if x < x1:
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    return points[-1][1]


def tick_at(plan, second):
    return _interpolate(plan, second)


def second_at(plan, tick):
    return _interpolate([(t, s) for s, t in plan], tick)


def _lerp(a, b, f):
    return tuple(x + (y - x) * f for x, y in zip(a, b))


def _pose(keys, tick):
    """Camera position and target of a shot at a tick."""
    if tick <= keys[0]["tick"]:
        return tuple(keys[0]["pos"]), tuple(keys[0]["lookAt"])
    for a, b in zip(keys, keys[1:]):
        if tick <= b["tick"]:
            f = (tick - a["tick"]) / (b["tick"] - a["tick"]) if b["tick"] > a["tick"] else 1.0
            return _lerp(a["pos"], b["pos"], f), _lerp(a["lookAt"], b["lookAt"], f)
    return tuple(keys[-1]["pos"]), tuple(keys[-1]["lookAt"])


def _overview(scene):
    """From above, wide enough for the whole set."""
    r = scene["origin"]["radiusKm"]
    return [((0.0, -0.1 * r, 2200.0 * r), (0.0, 0.0, 0.0)), ((0.0, -0.05 * r, 1500.0 * r), (0.0, 0.0, 0.0))]


def _outside(scene, shot):
    """The set only reaches as far as the terrain patch; a cyclone brings its own clouds."""
    r, target = scene["origin"]["radiusKm"], shot["target"]
    far = max(abs(target["eastKm"]), abs(target["northKm"])) > r or shot["keys"][0]["pos"][2] > 4000.0 * r
    return far and shot["kind"] in ("satellite", "radar") and effect_kind(scene) != "cyclone"


def _street(scene):
    """Eye-level camera at the edge of the largest city."""
    cities = scene.get("cities") or []
    if not cities:
        return None
    city = max(cities, key=lambda c: c.get("pop", 0))
    x, y, z = city["eastKm"], city["northKm"], city.get("elevM", 0)
    spread = 0.5 * math.sqrt(max(city.get("pop", 0), 1e4) / 1e6) + 0.3
    pos = (x - spread, y - 0.6 * spread, z + 1.7)
    return [(pos, (x, y, z + 40.0)), (pos, (x, y, z + 40.0))]


def shot_list(scene, plan):
    """Gapless list of {id, kind, start, end, focal_mm, ground, keys: [(second, pos, lookAt)]}."""
    total = plan[-1][0]
    quake = strong_motion(scene)
    raw = []
    for shot in scene["shots"]:
        start, end = second_at(plan, shot["fromTick"]), second_at(plan, shot["toTick"])
        if end - start < 1e-6:
            continue
        if _outside(scene, shot):
            poses = _overview(scene)
            keys = [(start, *poses[0]), (end, *poses[1])]
        else:
            steps = max(1, min(48, int(math.ceil((end - start) * 2))))
            keys = []
            for i in range(steps + 1):
                second = start + (end - start) * i / steps
                keys.append((second, *_pose(shot["keys"], tick_at(plan, second))))
        raw.append(dict(id=shot["id"], kind=shot["kind"], start=start, end=end, keys=keys,
                        focal_mm=float(shot["lens"]["focalLengthMm"]), ground=bool(shot.get("snapToGround"))))
    poses = _street(scene) if quake else None
    if poses:
        s0 = second_at(plan, quake[0])
        s1 = s0 + quake[1]
        clipped = []
        for shot in raw:
            if shot["start"] < s0:
                clipped.append(dict(shot, end=min(shot["end"], s0)))
            if shot["end"] > s1:
                clipped.append(dict(shot, start=max(shot["start"], s1)))
        clipped.append(dict(id="strong_motion", kind="street", start=s0, end=s1, focal_mm=24.0, ground=True,
                            keys=[(s0, *poses[0]), (s1, *poses[1])]))
        raw = sorted(clipped, key=lambda s: s["start"])
    # Too short to read: give the time to the neighbour. Then close every gap.
    shots = [s for s in raw if s["end"] - s["start"] >= MIN_SHOT_S] or raw[:1]
    for a, b in zip(shots, shots[1:]):
        a["end"] = b["start"]
    shots[0]["start"], shots[-1]["end"] = 0.0, total
    return shots


def unwrap(angles):
    """Removes 360 degree jumps, so that a camera never spins the long way round."""
    out = []
    for a in angles:
        if out:
            a += 360.0 * round((out[-1] - a) / 360.0)
        out.append(a)
    return out


def rotation(pos, look_at):
    """(pitch, yaw) in degrees; yaw is a compass bearing."""
    east, north, up = look_at[0] - pos[0], look_at[1] - pos[1], (look_at[2] - pos[2]) / 1000.0
    return math.degrees(math.atan2(up, math.hypot(east, north))), math.degrees(math.atan2(east, north))


def world(pos):
    """Unreal position in cm: X = north, Y = east, Z = up."""
    return pos[1] * 100000.0, pos[0] * 100000.0, pos[2] * 100.0


if __name__ == "__main__":
    SCENE = load(sys.argv[1])
    PLAN = time_plan(SCENE, float(sys.argv[2]) if len(sys.argv) > 2 else 60.0)
    print("label:", SCENE["disclaimer"]["hu"], "/", SCENE["disclaimer"]["en"])
    print("time plan:", ", ".join("%.1f s = tick %.3f" % p for p in PLAN))
    for s in shot_list(SCENE, PLAN):
        print("%6.1f - %6.1f s  %-10s %-22s %3.0f mm  %d keys" % (s["start"], s["end"], s["kind"], s["id"], s["focal_mm"], len(s["keys"])))
