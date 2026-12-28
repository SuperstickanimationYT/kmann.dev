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
   Wide photos then lose the phone's glow blotches, which that surface is too smooth to follow. The star-free sky is blurred over 4% of the frame and subtracted fully more than 30° from the galactic plane, fading to nothing by 15°, so the Milky Way keeps its brightness. Then its colour, blurred over 0.6% of the frame, is subtracted from red and blue with brightness held fixed, which evens out colour blotches. Close-ups keep only the quartic, since smooth nebula and galaxy light there would pass for sky and lose its colour.
7. Places the planets at the capture time (EXIF time and UTC offset; without an offset, this computer's time zone) with astropy's built-in offline ephemeris, and keeps those that fall on the photo's sky. A planet shows in a photo as a bright star that is not on the map, so the viewer rings and labels it with the date.

Close-ups and crops have too few bright stars for that search. Give the rough target in degrees and every photo after it is solved by triangles instead: the shapes of triangles among the 12 brightest stars are matched to triangles of Hipparcos stars within 8° of the target, which needs no field-of-view guess. Each match suggests an alignment, scored by how many catalogue stars land on photo stars; a pixel map first caps every score cheaply, so only alignments that could still win are counted exactly. A zoomed shot has no foreground, so it keeps every pixel, except an eyepiece shot, which keeps only the bright round field of view. If Hipparcos has too few stars in the field (a telescope view under 2° wide), the tool fetches a Gaia DR3 cone to G 12 within 1.5° of the target from VizieR and tries again. Only the target coordinates leave the machine.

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
| `layer` | `dwarfMini` for a DWARF Mini picture, absent otherwise |
| `planets` | `name` and `[ra, dec]` of each planet on the photo's sky at capture time |

The viewer evaluates the cubic per screen pixel, so lens distortion is drawn as photographed. Photos draw coarsest first, so the one with the finest detail sits on top.

### DWARF Mini Pictures

Pictures from my DWARF Mini smart telescope carry `"layer": "dwarfMini"` in `data/photos.json`. They sit on their own layer, off by default, so they don't cover what I took with a phone or an old refractor. Photos without `layer` belong to the main one.
The solver sets the layer when the EXIF model is `DWARF mini`; an export without EXIF needs it added by hand.

## Telescope images

Under the photos, the viewer can stream two kinds of telescope image, fetching only tiles for the sky in view. All are off by default, so only my own photos show until you turn one on under Telescope images:

- [HiPS](https://www.ivoa.net/documents/HiPS/) surveys from CDS (`alasky.cds.unistra.fr`): one whole-sky survey (DSS2, Pan-STARRS, DESI Legacy DR11 or 2MASS), plus Euclid's first images and the Hubble PHAT mosaic of M31 (`js/survey.js`).
- Press images from ESA/Hubble, ESA/Webb and ESO, each drawn on its own from the archive's zoomable tiles (`js/releases.js`). CDS also offers these as HiPS, but it averages every release into one image. That leaves hard steps where releases overlap, and it keeps releases whose placement is wrong; Fomalhaut's ALMA ring there is about 300 times too big.

Both share `js/tiles.js`: at most 8 tiles load at once, tiles that leave the view stop loading, and the least recently drawn textures past 200 are freed.
Each tile is drawn as a mesh projected in double precision on the CPU, so tiles stay steady down to the 1′ field.
Tiles need a connection; the rest of the app still works offline.

### Surveys

A HiPS tile is 512 × 512 px and covers one HEALPix cell; each order splits a cell into 4.
`js/healpix.js` turns a nested cell number into its face and position, and that into a direction.
Image x runs along HEALPix y and image rows along HEALPix x, checked against Hipparcos stars on DSS2 tiles.

Each frame picks the order whose tile pixels are no larger than a screen pixel, capped at the survey's deepest, and walks the cell tree from the 12 base cells, keeping cells that meet the view.
Tiles 3 orders coarser load first, then full-order tiles under coarse tiles that loaded; a tile that answers 404 is empty, so nothing under it is asked for.
Until a tile arrives, its nearest loaded ancestor is drawn.
Pan-STARRS and DESI Legacy leave parts of the sky empty, so DSS2 is drawn under them. On those layers and on Euclid and PHAT, black fades to transparent and coverage edges feather over 24 tile pixels.

### Press images

`tools/solve-releases.py` places press images by plate solving them against Gaia DR3, so a release with wrong archive coordinates is caught:

```sh
python apps/sky-survey/tools/solve-releases.py heic1307a weic2411a eso1701a ...
```

For each release id (`heic…` ESA/Hubble, `weic…` ESA/Webb, `eso…` ESO) it:

1. Reads the release page for title, credit, position, field of view and orientation, and `ImageProperties.xml` for the full size of the Zoomify pyramid.
2. Builds the largest pyramid level at most 4096 px across from its 256 px tiles, so the solve sees exactly the pixels the viewer draws.
3. Fetches a Gaia DR3 cone to G 19 over the field.
4. Starts from the page's placement, both ways round, and grows a fit over all Gaia stars from 80 px tolerance down to 3 px, linear then cubic. If that fails, it falls back to the scale-free triangle search that `solve-photos.py` uses for close-ups.
5. Refuses the release if fewer than 12 stars match or they miss by more than 4 px on average. A refused release is left out rather than drawn somewhere wrong.

It merges entries into `data/releases.json`, with the same `centre`, `radiusDegrees`, `tangentPoint`, `pixelFromStandard` and `fit` fields as photos (in full-size pixels), plus `mission`, `title`, `credit`, `link`, `tiles` (the Zoomify base URL) and `size`.

The viewer picks the pyramid level whose pixels are no larger than a screen pixel and maps the screen into image pixels to find which tiles are in view.
Tile corners go from pixels to sky by inverting the cubic with Newton's method.
Releases draw coarsest first, so finer images sit on top. Each fades out over the outer quarter of its shorter side, and dark sky in it fades to transparent, so frames blend into the survey underneath.

## Data

`tools/build-sky.mjs` writes `data/stars.bin` and `data/sky.json`:

```sh
node apps/sky-survey/tools/build-sky.mjs
```

- `stars.bin`: every Hipparcos star brighter than Hp 9 (I/311 via VizieR), moved by proper motion to J2000 and sorted brightest first. 16 bytes per star: RA and Dec as float32 degrees, magnitude × 1000 and B−V × 1000 as int16, HIP number as uint32.
- `sky.json`: IAU star names (WGSN table on exopla.net), Bayer and Flamsteed letters (IV/27A), constellation lines and IAU borders from Stellarium's western sky culture (CC BY-SA). Borders are precessed from B1875 to J2000 with the IAU 1976 angles. Deep-sky objects with a Messier number or a common name come from [OpenNGC](https://github.com/mattiaverga/OpenNGC) release v20260501 (CC BY-SA 4.0), so search finds names like Pleiades, M42 or NGC 1976; `--near` photos are titled after the object within 1° of their target.
