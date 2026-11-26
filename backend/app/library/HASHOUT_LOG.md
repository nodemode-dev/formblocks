# Hashout log · backend/app/library

Reasons for the parts library service, newest first.

## One spelling for a file reference · 0.2.0 (names.py)

A type 1 line may write `s\3001s01.dat`, `S/3001S01.DAT` or `"s\3001s01.dat"`, and all mean one file because names are case-insensitive and both slashes are separators (`spec/LDRAW.md`, "Text and line structure"). Every other module compares references only after `normalise_reference`, which lower-cases, turns either slash into `/`, drops quotes and leading separators of a relative name, and keeps a drive letter or a leading slash so an absolute path is still known as one. The part number is the last component without `.dat`.

## Consent and attribution as data · 0.2.0 (notice.py)

The window shows the library card, so the engine hands it the address, the size, the licence, the consent sentence and the attribution as one plain dictionary instead of letting the window write its own wording. The sentences are copied from `spec/SPEC.md` 1.3 and `spec/LDRAW.md` "The attribution FormBlocks shows" word for word. The size is filled in from what the server reports when asked, rounded to whole megabytes, so the 146,853,687 bytes of 9 November 2026 read "about 147 MB" as the specification shows. No size is stored, because the archive changes with every release.
