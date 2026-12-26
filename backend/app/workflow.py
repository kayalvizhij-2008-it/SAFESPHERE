"""Incident workflow state machine.

Allowed transitions:
    open -> acknowledged -> investigating -> resolved
A resolution note is required to move to resolved. A bad transition raises
ValueError; the API returns HTTP 409.
"""

NEXT = {
    "open": {"acknowledged"},
    "acknowledged": {"investigating"},
    "investigating": {"resolved"},
    "resolved": set(),
}


def check_transition(current, new, note):
    if new not in NEXT.get(current, set()):
        raise ValueError(f"Cannot move from {current} to {new}")
    if new == "resolved" and not (note or "").strip():
        raise ValueError("A resolution note is required")
    return True
