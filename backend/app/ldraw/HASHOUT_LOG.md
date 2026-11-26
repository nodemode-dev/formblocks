# HASHOUT_LOG · backend/app/ldraw

Reasons behind the LDraw reader and writer, newest first. The format itself is in `spec/LDRAW.md`; this log holds only the choices made while writing the code.

## Lines as frozen records, with the source text beside them · 0.2.0 (lines.py)

Each line becomes a frozen dataclass: `SubfileRef`, `EdgeLine`, `Triangle`, `Quad` and `OptionalLine` for types 1 to 5, `Meta` for a type 0 line nothing else claims, `Blank` for an empty line and `BadLine` for a line that could not be read. Records compare by their content only; the line number and the original text ride along outside the comparison, so a record read from `1.000` equals the one written as `1`, and a report can still quote the line as it was. `Meta`, `Blank` and `BadLine` write back their text unchanged, which is how anything not understood survives a save. A type 1 file name is the rest of the line after the fourteenth field, trimmed and never split, as the format says. A type 2 to 5 line with too few or too many fields is refused rather than guessed at, so the line is kept whole and reported instead of being half read. Colour 24 on a type 1 line is read as written: the format forbids it, but refusing the line would lose the placement, and the flattener already resolves 24 like any code.

## Colour codes: one integer, written in the form it came in · 0.2.0 (colours.py)

A colour on a line is kept as one integer. Codes below 0x1000000 are written in decimal and anything from there up in upper-case hexadecimal with `0x`, so a direct colour `0x2008000` is written back exactly as `spec/LDRAW.md` shows it, and the obsolete hexadecimal forms above it survive a save without being understood. `resolve_code` is the specification's resolution rule (16 takes the current colour, 24 its edge, anything else itself); the edge lookup is passed in, so a caller with a colour table answers it and a direct colour's edge, which the format leaves open, is the caller's choice. An edge given as an RGB value is expected back as a direct-colour code, so every colour in the pipeline stays one integer.

## Numbers: read as decimals, written in the shortest exact form · 0.2.0 (numbers.py)

A coordinate is read as a Python float from a plain decimal, with an exponent accepted because some writers emit one; `nan`, `inf`, hexadecimal and underscores are refused, since Python's own `float()` would take them and the format has no such numbers. Writing uses the float's shortest round-trip text, so `1.000` comes back as `1` and `0.70711` stays `0.70711`, and a value always reads back to the same float. An exponent in that text is spread out into plain digits, because the specification only shows plain decimals and other readers may not take `1e-05`. Negative zero is written `0`; it reads back equal. `format_fixed` serves the `!FORMBLOCKS` lines, which `spec/LDRAW.md` limits to three places.

## Errors carry the line and what was expected · 0.2.0 (errors.py)

Every error the package raises or reports is an `LDrawError` holding the line number (counted from 1 in the text as given), a phrase saying what was expected and the text that was found. The reader keeps going past a bad line and keeps the line itself, because `SPEC.md` 14.6 asks for the rest of the file to open and for a report the person can open; the error object is that report's entry. Subclasses name the concern (a line, the multi-part structure, a colour definition, the encoding) so a caller can sort the report without reading the message. `at()` re-stamps an error with a line number, so a parser that works on one line's text can raise without knowing where the line sits.
