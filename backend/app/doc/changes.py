from __future__ import annotations

from collections import deque

KEEP = 2000


class Feed:
    def __init__(self) -> None:
        self.entries: deque = deque(maxlen=KEEP)

    def record(self, revision: int, diff: dict | None) -> None:
        if diff is None:
            self.entries.append((revision, None))
            return
        self.entries.append((revision, {key: pair[0] is not None for key, pair in diff.items()}))

    def since(self, since: int, revision: int) -> dict | None:
        if since >= revision:
            return {}
        found = [e for e in self.entries if e[0] > since]
        if not found or found[0][0] != since + 1 or any(keys is None for _, keys in found):
            return None
        first: dict[str, bool] = {}
        for _, keys in found:
            for key, existed in keys.items():
                first.setdefault(key, existed)
        return first
