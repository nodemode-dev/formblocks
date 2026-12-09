from app.cmd.registry import CommandError, Param, command
from app.library import NoLibrary

NO_LIBRARY = "No LDraw parts library is installed: the person finds a library folder or fetches the library from the library card."
LISTS = ("", "favourites", "recent", "hidden")
GROUPS = ("", "solid", "transparent", "chrome", "pearl", "metallic", "rubber", "material")


def _library(work):
    try:
        return work()
    except NoLibrary:
        raise CommandError(NO_LIBRARY) from None


@command(
    "parts.search",
    "Search Parts",
    "Search the parts library by words, part number or category, ranked as the parts palette ranks them; each hit has its number, description, category and keywords, and a moved number says where it moved.",
    params=(
        Param("text", "string", "Words or a part number, in any order, such as brick 2 x 4.", False, 200),
        Param("category", "string", "Only parts of this category.", False, 200),
        Param("list", "string", "favourites, recent or hidden: search only that list.", False, 12),
        Param("printed", "boolean", "Include printed parts and sticker shortcuts.", False),
        Param("limit", "integer", "How many hits, from 1 to 500; 20 when left out.", False),
        Param("offset", "integer", "How many hits to skip, for the next page.", False),
    ),
    kind="read",
)
def search(doc, text: str = "", category: str = "", list: str = "", printed: bool = False, limit: int = 20, offset: int = 0) -> dict:
    from app.routers import parts

    if list not in LISTS:
        raise CommandError("list must be favourites, recent or hidden, not %s." % list)
    if not 1 <= limit <= 500 or offset < 0:
        raise CommandError("limit is from 1 to 500 and offset from 0.")
    return _library(lambda: parts.search(text, category, list, printed, limit, offset))


@command(
    "parts.show",
    "Part Details",
    "Show one part of the library: its description, category, keywords, author and licence, following a moved number to the part it moved to.",
    params=(Param("part", "string", "The part number or file name, such as 3001 or 3001.dat.", True, 255),),
    kind="read",
)
def show(doc, part: str) -> dict:
    from app.routers import parts

    shown = _library(lambda: parts.show(part.strip()))
    if shown is None:
        raise CommandError("part: there is no part %s in this library." % part.strip())
    return shown


@command(
    "library.status",
    "Library Status",
    "Read whether a parts library is in use, where it was found, its update, whether its index is ready, the fetch in progress if any, and the consent and attribution the library card shows. Reading never fetches; only the person can consent to a fetch.",
    kind="read",
)
def status(doc) -> dict:
    from app.services import library_host

    return library_host.status()


@command(
    "shadow.status",
    "Shadow Library Status",
    "Read whether the optional shadow library of connection data is installed, where, how many files it has, the fetch in progress if any, and the card the person sees. It is third-party data that may lag behind the parts library; only the person can fetch, choose or remove it.",
    kind="read",
)
def shadow_status(doc) -> dict:
    from app.services import shadow_host

    return shadow_host.status()


@command(
    "colours.list",
    "Colours",
    "List the library's colours with code, name, value, edge and finish, or the swatches of one group, hue family or name words.",
    params=(
        Param("text", "string", "Name words in any order, such as dark blue.", False, 200),
        Param("group", "string", "solid, transparent, chrome, pearl, metallic, rubber or material.", False, 20),
        Param("hue", "string", "One hue family, written as each colour's hue field writes it: reds, oranges, yellows, greens, blues, purples, pinks, browns or greys; all or left out for every family.", False, 40),
    ),
    kind="read",
)
def colours(doc, text: str = "", group: str = "", hue: str = "") -> dict:
    from app.library.colours import HUES
    from app.routers import colours as route

    if group not in GROUPS:
        raise CommandError("group must be one of %s, not %s." % (", ".join(g for g in GROUPS if g), group))
    if hue not in ("", "all", *HUES):
        raise CommandError("hue must be one of %s or all, not %s." % (", ".join(HUES), hue))
    return _library(lambda: route.colours(group, hue, text))
