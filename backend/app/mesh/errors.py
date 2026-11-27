from __future__ import annotations


class MeshError(Exception):
    def __init__(self, part: str, reason: str, *, missing: str | None = None, chain: tuple[str, ...] = ()) -> None:
        self.part = part
        self.reason = reason
        self.missing = missing
        self.chain = chain
        text = f"part {part} cannot be flattened: {reason}" if part.strip() else reason
        if missing is not None:
            text = f"part {part} cannot be flattened: {missing} was not found"
            if chain:
                text += " (referenced through " + " > ".join(chain) + ")"
        super().__init__(text)

    def as_dict(self) -> dict[str, object]:
        return {"part": self.part, "reason": self.reason, "missing": self.missing, "chain": list(self.chain), "message": str(self)}
