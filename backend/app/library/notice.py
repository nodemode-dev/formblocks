from __future__ import annotations

LIBRARY_URL = "https://library.ldraw.org/library/updates/complete.zip"
LIBRARY_HOST = "library.ldraw.org"
LAST_SIZE = 146_853_687
LICENCE = "CC BY 2.0 and CC BY 4.0"
LICENCE_URLS = (
    "https://creativecommons.org/licenses/by/2.0/",
    "https://creativecommons.org/licenses/by/4.0/",
)

ATTRIBUTION = (
    "Parts and colours: the LDraw Parts Library, by its many authors, from library.ldraw.org. "
    "Licensed under CC BY 2.0 and CC BY 4.0 (creativecommons.org/licenses/by/2.0 and "
    "creativecommons.org/licenses/by/4.0); each part's author and licence are in its own file, "
    "and CAreadme.txt is included with the library. FormBlocks draws the parts from these files "
    "and does not change them. LDraw is a trademark owned and licensed by the Estate of James "
    "Jessiman. FormBlocks is not made or endorsed by LDraw.org."
)

_CONSENT = (
    "FormBlocks will download the LDraw Parts Library, about {size}, from library.ldraw.org "
    "and keep it on this computer. The parts are the work of the library's many authors. "
    "Each part is licensed under CC BY 4.0, or, for some older parts, under CC BY 2.0 and "
    "CC BY 4.0; each part's own file names its author and its licence. FormBlocks fetches "
    "nothing else."
)


def format_size(size: int | None) -> str:
    if size is None or size <= 0:
        return format_size(LAST_SIZE) + " at the last check"
    if size >= 1_000_000_000:
        return f"{size / 1_000_000_000:.1f} GB"
    if size >= 1_000_000:
        return f"{round(size / 1_000_000)} MB"
    if size >= 1_000:
        return f"{round(size / 1_000)} kB"
    return f"{size} bytes"


def consent_text(size: int | None) -> str:
    return _CONSENT.format(size=format_size(size))


def library_card(size: int | None) -> dict[str, object]:
    return {
        "address": LIBRARY_URL,
        "size": size,
        "size_text": format_size(size),
        "licence": LICENCE,
        "licence_urls": list(LICENCE_URLS),
        "consent": consent_text(size),
        "attribution": ATTRIBUTION,
        "stays_local": True,
    }
