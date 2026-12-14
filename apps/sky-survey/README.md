# Sky Survey

A camera at the centre of the celestial sphere, looking out at my astrophotos laid over the Hipparcos catalogue.

## View

The camera keeps celestial north up and draws a stereographic projection, so shapes stay true from a 1′ field to a 180° one.
`js/sphere.js` holds the projection and `viewHoldingPointAt`, which solves for the view that keeps a grabbed sky point under the pointer.
Drag, pinch and wheel zoom all go through it.

The address bar keeps the view as `#ra=<deg>&dec=<deg>&field=<deg>`, so any view can be linked.

## Photos

`tools/solve-photos.py` plate solves photos against `data/stars.bin`, so no star needs labelling by hand:

```sh
python apps/sky-survey/tools/solve-photos.py <photo.dng|.jpg|.png> ...
```

For each photo it:

1. Reads the image. A Samsung Expert RAW DNG gives up its full-size JPEG preview, and the EXIF 35 mm focal length becomes the starting guess for the field of view. Without EXIF it tries fields from 20° to 108°.
2. Masks the foreground. A quadratic colour and brightness model of the sky is fitted with outlier rejection; houses, trees and fences fall far off it and turn transparent. Lit branches too thin for that model are caught pixel by pixel: clusters brighter than the sky and far off its colour that touch the frame edge or other foreground are cut with a small margin. Regions with almost no stars are cut too, which catches lit walls coloured like the sky, cloud and horizon glow too bright to show stars.
3. Finds stars twice, once with diffuse glow such as the Milky Way removed and once without.
4. Turns the ten brightest into camera rays. Each pair is matched to Hipparcos pairs at the same angle; the rotation those two pairs imply is kept when the next 40 stars land on catalogue stars far more often than chance.
5. Fits a cubic map from tangent-plane coordinates to pixels, growing from bright stars to Hp 9, and rejects the solve if stars miss by more than 4 px on average.
6. Removes sky glow in linear light: a quartic surface through the 30th-percentile level of 48 cells across, fitted to the sky with bright cells (stars, Milky Way) rejected, is subtracted so the sky sits near black and photos blend into one mosaic.
7. Places the planets at the capture time (EXIF time and UTC offset; without an offset, this computer's time zone) with astropy's built-in offline ephemeris, and keeps those that fall on the photo's sky. A planet shows in a photo as a bright star that is not on the map, so the viewer rings and labels it with the date.

Close-ups and crops have too few bright stars for that search. Give the rough target in degrees and every photo after it is solved by triangles instead: the shapes of triangles among the 12 brightest stars are matched to triangles of Hipparcos stars within 8° of the target, which needs no field-of-view guess. A zoomed shot has no foreground, so it keeps every pixel, except an eyepiece shot, which keeps only the bright round field of view. If Hipparcos has too few stars in the field (a telescope view under 2° wide), the tool fetches a Gaia DR3 cone to G 12 within 1.5° of the target from VizieR and tries again. Only the target coordinates leave the machine.

```sh
python apps/sky-survey/tools/solve-photos.py --near=10.68,41.27 m31-closeup.png
```

A photo without an EXIF capture time can be given its night with `--date=2026-06-14` before it; planets are then placed at 22:00 local time that night.

The fit stays linear under 15 matched stars and quadratic under 40. A solve is refused if fewer than 12 stars match or they miss by more than 4 px on average.

It writes `photos/<taken>.webp` (at most 3072 px, foreground in alpha, fading in over 3% of the long side so overlapping frames blend; the viewer fades each frame's outer 6% too) and merges the entry into `data/photos.json`:

| Field | Meaning |
| --- | --- |
| `id`, `title`, `date` | Capture time as id; the title names the constellations most in view |
| `src`, `size` | Image path and its `[width, height]` |
| `centre`, `radiusDegrees` | Sky `[ra, dec]` at the image centre, and the angle out to the farthest corner |
| `tangentPoint` | `[ra, dec]` of the tangent plane |
| `pixelFromStandard` | `x` and `y`: 10 cubic coefficients each, for terms 1, ξ, η, ξ², ξη, η², ξ³, ξ²η, ξη², η³, with ξ east and η north in degrees; pixels run right and down from the top-left corner |
| `fit` | Stars matched and the RMS miss in output pixels |
| `planets` | `name` and `[ra, dec]` of each planet on the photo's sky at capture time |

The viewer evaluates the cubic per screen pixel, so lens distortion is drawn as photographed.

## Telescope images

Under the photos, `js/survey.js` streams [HiPS](https://www.ivoa.net/documents/HiPS/) tiles from CDS (`alasky.cds.unistra.fr`): one whole-sky survey (DSS2, Pan-STARRS, DESI Legacy DR11 or 2MASS) plus close-ups from the Hubble, Webb and ESO press images, the Hubble PHAT mosaic of M31 and Euclid's first images.

A HiPS tile is 512 × 512 px and covers one HEALPix cell; each order splits a cell into 4.
`js/healpix.js` turns a nested cell number into its face and position, and that into a direction.

Each frame:

1. Picks the order whose tile pixels are no larger than a screen pixel, capped at the survey's deepest.
2. Walks the cell tree from the 12 base cells, keeping cells whose bounding cap meets the view.
3. Fetches tiles 3 orders coarser first, then the full-order tiles under coarse tiles that loaded. A tile that answers 404 is empty, so nothing under it is asked for. That keeps sparse layers like the Webb images from asking about empty sky.
4. Draws each tile, or its nearest loaded ancestor until it arrives, as a mesh projected in double precision on the CPU. So tiles stay steady down to the 1′ field, where Webb and PHAT tiles are 0.025″ a pixel.

At most 8 tiles load at once; tiles that leave the view stop loading, and the least recently drawn textures past 160 are freed.
Image x runs along HEALPix y and image rows along HEALPix x, checked against Hipparcos stars on DSS2 tiles.

The press-image layers are composites of many releases, each with its own crop and sky level, so they show as overlapping rectangles.
Tiles need a connection; the rest of the app still works offline.

## Data

`tools/build-sky.mjs` writes `data/stars.bin` and `data/sky.json`:

```sh
node apps/sky-survey/tools/build-sky.mjs
```

- `stars.bin`: every Hipparcos star brighter than Hp 9 (I/311 via VizieR), moved by proper motion to J2000 and sorted brightest first. 16 bytes per star: RA and Dec as float32 degrees, magnitude × 1000 and B−V × 1000 as int16, HIP number as uint32.
- `sky.json`: IAU star names (WGSN table on exopla.net), Bayer and Flamsteed letters (IV/27A), constellation lines and IAU borders from Stellarium's western sky culture (CC BY-SA). Borders are precessed from B1875 to J2000 with the IAU 1976 angles. Deep-sky objects with a Messier number or a common name come from [OpenNGC](https://github.com/mattiaverga/OpenNGC) release v20260501 (CC BY-SA 4.0), so search finds names like Pleiades, M42 or NGC 1976; `--near` photos are titled after the object within 1° of their target.
