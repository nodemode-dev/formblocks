from __future__ import annotations


class LDrawError(ValueError):
    def __init__(self, line_no: int | None, expected: str, found: str = "") -> None:
        self.line_no = line_no
        self.expected = expected
        self.found = found
        super().__init__(self.describe())

    def describe(self) -> str:
        where = f"line {self.line_no}: " if self.line_no is not None else ""
        text = f"{where}expected {self.expected}"
        if self.found:
            text += f", found {self.found!r}"
        return text

    def at(self, line_no: int | None) -> LDrawError:
        return type(self)(line_no, self.expected, self.found)


class LineError(LDrawError):
    pass


class StructureError(LDrawError):
    pass


class ColourError(LDrawError):
    pass


class EncodingError(LDrawError):
    pass
