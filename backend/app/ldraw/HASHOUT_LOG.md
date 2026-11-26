# HASHOUT_LOG · backend/app/ldraw

Reasons behind the LDraw reader and writer, newest first. The format itself is in `spec/LDRAW.md`; this log holds only the choices made while writing the code.

## Numbers: read as decimals, written in the shortest exact form · 0.2.0 (numbers.py)

A coordinate is read as a Python float from a plain decimal, with an exponent accepted because some writers emit one; `nan`, `inf`, hexadecimal and underscores are refused, since Python's own `float()` would take them and the format has no such numbers. Writing uses the float's shortest round-trip text, so `1.000` comes back as `1` and `0.70711` stays `0.70711`, and a value always reads back to the same float. An exponent in that text is spread out into plain digits, because the specification only shows plain decimals and other readers may not take `1e-05`. Negative zero is written `0`; it reads back equal. `format_fixed` serves the `!FORMBLOCKS` lines, which `spec/LDRAW.md` limits to three places.

## Errors carry the line and what was expected · 0.2.0 (errors.py)

Every error the package raises or reports is an `LDrawError` holding the line number (counted from 1 in the text as given), a phrase saying what was expected and the text that was found. The reader keeps going past a bad line and keeps the line itself, because `SPEC.md` 14.6 asks for the rest of the file to open and for a report the person can open; the error object is that report's entry. Subclasses name the concern (a line, the multi-part structure, a colour definition, the encoding) so a caller can sort the report without reading the message. `at()` re-stamps an error with a line number, so a parser that works on one line's text can raise without knowing where the line sits.
