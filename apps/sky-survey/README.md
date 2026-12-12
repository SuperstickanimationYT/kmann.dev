# Sky Survey

A camera at the centre of the celestial sphere, looking out at my astrophotos laid over the Hipparcos catalogue.

## View

The camera keeps celestial north up and draws a stereographic projection, so shapes stay true from a 3′ field to a 180° one.
`js/sphere.js` holds the projection and `viewHoldingPointAt`, which solves for the view that keeps a grabbed sky point under the pointer.
Drag, pinch and wheel zoom all go through it.

The address bar keeps the view as `#ra=<deg>&dec=<deg>&field=<deg>`, so any view can be linked.

## Photos

Each entry in `PHOTOS` (`js/photos.js`) pins one image to the sky with a gnomonic (TAN) projection, the same model as a FITS TAN WCS:

| Field | Meaning |
| --- | --- |
| `id`, `title` | Key for the layer toggle, and the label drawn on the sky |
| `src` | Image path, relative to the app folder (`photos/…`) |
| `size` | `[width, height]` of the original image in pixels |
| `referencePixel` | `[x, y]`, x right and y down from the top-left corner |
| `skyAtReferencePixel` | `[ra, dec]` in degrees, J2000, at that pixel |
| `degreesEastNorthPerPixel` | `[[eastPerX, eastPerY], [northPerX, northPerY]]`: how far one pixel step moves on the tangent plane |

An unrotated photo with north up and east left at 2″ per pixel has `[[-2/3600, 0], [0, -2/3600]]`.
Images larger than the GPU's texture limit are scaled down on load.

## Data

`tools/build-sky.mjs` writes `data/stars.bin` and `data/sky.json`:

```sh
node apps/sky-survey/tools/build-sky.mjs
```

- `stars.bin`: every Hipparcos star brighter than Hp 9 (I/311 via VizieR), moved by proper motion to J2000 and sorted brightest first. 16 bytes per star: RA and Dec as float32 degrees, magnitude × 1000 and B−V × 1000 as int16, HIP number as uint32.
- `sky.json`: IAU star names (WGSN table on exopla.net), Bayer and Flamsteed letters (IV/27A), constellation lines and IAU borders from Stellarium's western sky culture (CC BY-SA). Borders are precessed from B1875 to J2000 with the IAU 1976 angles.
