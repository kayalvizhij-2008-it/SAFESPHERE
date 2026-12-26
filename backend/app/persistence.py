"""Persistence rule: a violation must last N seconds before it is confirmed.

Frames are sampled and capped, so we use timestamps, not frame counts. A long
video may have gaps of several seconds, so max_gap is about 1.5x the sampling
interval. Clips shorter than the threshold never raise a violation.
"""

DEFAULT_MIN_SECONDS = 15.0


def confirmed_violations(observations, min_seconds=DEFAULT_MIN_SECONDS, max_gap=2.0):
    """observations: (timestamp_s, track_id, violation_type), only for frames where it was seen.

    Returns a list of confirmed runs:
        {"track": track_id, "type": violation_type, "start": start_s, "duration": seconds}
    """
    runs, done = {}, []
    for t, track, kind in sorted(observations):
        key = (track, kind)
        run = runs.get(key)
        if run is None or t - run["last"] > max_gap:
            run = runs[key] = {"start": t, "last": t, "raised": None}
        run["last"] = t
        if t - run["start"] >= min_seconds:
            if run["raised"] is None:
                run["raised"] = {"track": track, "type": kind, "start": run["start"]}
                done.append(run["raised"])
            run["raised"]["duration"] = round(t - run["start"], 2)
    return done
