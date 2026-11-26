# HASHOUT_LOG · backend/app/ldraw

Reasons behind the LDraw reader and writer, newest first. The format itself is in `spec/LDRAW.md`; this log holds only the choices made while writing the code.

## Errors carry the line and what was expected · 0.2.0 (errors.py)

Every error the package raises or reports is an `LDrawError` holding the line number (counted from 1 in the text as given), a phrase saying what was expected and the text that was found. The reader keeps going past a bad line and keeps the line itself, because `SPEC.md` 14.6 asks for the rest of the file to open and for a report the person can open; the error object is that report's entry. Subclasses name the concern (a line, the multi-part structure, a colour definition, the encoding) so a caller can sort the report without reading the message. `at()` re-stamps an error with a line number, so a parser that works on one line's text can raise without knowing where the line sits.
