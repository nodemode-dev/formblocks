# Hashout log · backend/app/library

Reasons for the parts library service, newest first.

## Consent and attribution as data · 0.2.0 (notice.py)

The window shows the library card, so the engine hands it the address, the size, the licence, the consent sentence and the attribution as one plain dictionary instead of letting the window write its own wording. The sentences are copied from `spec/SPEC.md` 1.3 and `spec/LDRAW.md` "The attribution FormBlocks shows" word for word. The size is filled in from what the server reports when asked, rounded to whole megabytes, so the 146,853,687 bytes of 9 November 2026 read "about 147 MB" as the specification shows. No size is stored, because the archive changes with every release.
