import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.ppe import confidence_status, ppe_status, ppe_status_detailed, _inside
from app.persistence import confirmed_violations
from app.workflow import check_transition, NEXT
from app.rules import point_in_polygon


def test_inside_center():
    person = [0, 0, 100, 200]
    item = [40, 10, 60, 30]  # center (50,20) in top region
    assert _inside(item, person, -0.1, 0.35) is True


def test_ppe_status_present():
    person = [0, 0, 100, 200]
    dets = [("helmet", 0.9, [40, 10, 60, 30]), ("vest", 0.8, [30, 60, 70, 150])]
    out = ppe_status(person, dets)
    assert out["helmet"] == "present"
    assert out["vest"] == "present"


def test_ppe_status_missing():
    person = [0, 0, 100, 200]
    dets = [("no_helmet", 0.9, [40, 10, 60, 30]), ("no_vest", 0.8, [30, 60, 70, 150])]
    out = ppe_status(person, dets)
    assert out["helmet"] == "missing"
    assert out["vest"] == "missing"


def test_ppe_low_confidence_is_uncertain():
    person = [0, 0, 100, 200]
    dets = [("no_helmet", 0.42, [40, 10, 60, 30])]
    out = ppe_status_detailed(person, dets)
    assert out["helmet"]["status"] == "uncertain"
    assert out["helmet"]["label"] == "Uncertain"
    assert out["helmet"]["confidence"] == 0.42
    assert ppe_status(person, dets)["helmet"] == "uncertain"


def test_confidence_status_labels():
    assert confidence_status(0.49) == "Uncertain"
    assert confidence_status(0.5) == "Detected"
    assert confidence_status(None) == "Uncertain"


def test_ppe_status_uncertain_when_no_dets():
    person = [0, 0, 100, 200]
    out = ppe_status(person, [])
    assert out["helmet"] == "uncertain"
    assert out["vest"] == "uncertain"


def test_confirmed_violations_short_clip_none():
    obs = [(0.0, "T1", "no_helmet"), (1.0, "T1", "no_helmet")]
    res = confirmed_violations(obs, min_seconds=15.0, max_gap=2.0)
    assert res == []


def test_confirmed_violations_long_run():
    obs = [(float(t), "T1", "no_helmet") for t in range(0, 20)]
    res = confirmed_violations(obs, min_seconds=15.0, max_gap=2.0)
    assert len(res) == 1
    assert res[0]["track"] == "T1"
    assert res[0]["type"] == "no_helmet"
    assert res[0]["duration"] >= 15.0


def test_confirmed_violations_gap_resets():
    # two runs separated by a large gap
    obs = [(float(t), "T1", "no_helmet") for t in range(0, 20)] + [(float(t), "T1", "no_helmet") for t in range(40, 60)]
    res = confirmed_violations(obs, min_seconds=15.0, max_gap=2.0)
    assert len(res) == 2


def test_check_transition_ok():
    check_transition("open", "acknowledged", "")
    check_transition("acknowledged", "investigating", "")
    check_transition("investigating", "resolved", "fixed it")


def test_check_transition_bad():
    import pytest
    with pytest.raises(ValueError):
        check_transition("open", "resolved", "note")
    with pytest.raises(ValueError):
        check_transition("resolved", "open", "")


def test_check_transition_requires_note():
    import pytest
    with pytest.raises(ValueError):
        check_transition("investigating", "resolved", "   ")


def test_point_in_polygon():
    square = [[0.2, 0.2], [0.8, 0.2], [0.8, 0.8], [0.2, 0.8]]
    assert point_in_polygon(0.5, 0.5, square) is True
    assert point_in_polygon(0.1, 0.1, square) is False
