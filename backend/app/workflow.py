"""Incident workflow state machine.

Allowed transitions:
    detected -> acknowledged -> investigating -> resolved -> closed
A resolution note is required to move to resolved. A bad transition raises
ValueError; the API returns HTTP 409. Legacy names (open, reviewed, assigned)
are still accepted for incoming requests so old clients do not break.
"""

NEXT = {
    "open": {"acknowledged"},
    "detected": {"acknowledged"},
    "reviewed": {"acknowledged", "investigating"},
    "acknowledged": {"investigating"},
    "assigned": {"investigating"},
    "investigating": {"resolved"},
    "resolved": {"closed"},
    "closed": set(),
}

# Allowed next statuses shown in the UI for each canonical status.
CANONICAL_NEXT = {
    "detected": ["acknowledged"],
    "acknowledged": ["investigating"],
    "investigating": ["resolved"],
    "resolved": ["closed"],
    "closed": [],
}


def check_transition(current, new, note):
    if new not in NEXT.get(current, set()):
        raise ValueError(f"Cannot move from {current} to {new}")
    if new == "resolved" and not (note or "").strip():
        raise ValueError("A resolution note is required")
    return True
