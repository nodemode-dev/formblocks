# Manual: Parts and Colours

The parts are the LDraw Parts Library, about 20,000 parts by many authors, fetched once after you agree or read from a folder you already have. Details and the licence: [[Parts-Library]]; the full text: `docs/MANUAL.md`, "Starting and the parts library" and "Finding parts and colours".

## The parts library card

On the first start the view shows **The parts library** with two ways forward:

1. **Use this folder**: type the full path of a library you already have (it must hold `parts`, `p` and `LDConfig.ldr`). FormBlocks reads it where it is and never writes into it.
2. **Fetch the library**: the card shows the address, the size (press **Ask the server** for the current size), the licence (CC BY 2.0 and CC BY 4.0) and what will happen. Nothing downloads until you press it.

The first use builds an index of the parts; the palette says "Reading the parts library" until it is done. **Check for an update** in Preferences asks the server whether a newer archive exists; nothing is checked by itself.

## The parts palette

- **Search**: click the box (or press `/` or Ctrl+F) and type; word order does not matter, and `brick 2 x 4` puts 3001 first. A part number finds that part; a moved number follows to its new one.
- **Categories**: the library's categories with counts; star a category to keep it near the top.
- **Favourites**: parts you starred (the star at a thumbnail's corner, or S). Since 0.26.0 favourites can be put in **folders**: make, rename, reorder, open and close them, and move a favourite into one from its right-click menu or by dragging. **Export Favourites** and **Import Favourites** (File menu) take them to another computer without listing a part twice.
- **Recent**: the parts you placed last; pin one (P) to keep it at the top.
- **This build**: the parts gathered in the model's parts bin.
- **Hidden**: parts you hid from the palette with the crossed eye.
- Three thumbnail sizes, and a switch that shows or hides printed and stickered parts.

Clicking a thumbnail **picks** the part: a ghost follows the pointer over the view · see [[Manual-Placing-and-Editing]].

## Colours

The **Colours** section at the top of the right column:

- The **current colour**, the large swatch: the colour of the next part you place.
- A colour search (the library spells grey with an e) and hue families.
- A row showing **Recent**, **In this model** or **Starred** colours (S or a right click stars a swatch).
- Every colour of the library by finish: **Solid**, **Transparent**, **Chrome**, **Pearl**, **Metallic**, **Rubber**, and **Glitter, speckle and fabric**.

Clicking a swatch makes it the current colour **and recolours the selected parts**, as one undo step. The brush (B) recolours parts you click or stroke; the sampler (I) takes a part's colour.

## The shadow library

Preferences, Library and agents offers an optional **Shadow library** of community connection data. Nothing is read until you fetch it after its consent, or choose a folder with **Shadow library folder**.

## Related

[[User-Manual]] · [[Manual-Placing-and-Editing]] · [[Manual-Settings]]
