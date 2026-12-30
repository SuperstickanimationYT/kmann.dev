"""Shrink real global maps into the small colour and height textures Sail the Stars ships.

Usage: python tools/build-planet-maps.py <folder with the raw downloads>

Raw downloads (all NASA, public domain):
  lroc_color_2k.jpg   NASA SVS CGI Moon Kit, LRO LROC WAC colour
  ldem_4_uint.tif     NASA SVS CGI Moon Kit, LRO LOLA elevation, uint16 half-metres
  mar0kuu2.jpg        JPL Solar System Simulator, Viking colour mosaic
  megt90n000cb.img    PDS Geosciences Node, MGS MOLA MEGDR 4 px/deg, int16 metres, big-endian
  world.200407.3x5400x2700.jpg     NASA Earth Observatory, Blue Marble Next Generation, July 2004
  gebco_08_rev_elev_5400x2700.jpg  NASA Earth Observatory from GEBCO, land elevation 0-6400 m
  BlackMarble_2016_3km_gray.jpg    NASA Earth Observatory, Black Marble 2016 night lights
  Venus_Magellan_Topography_Global_4641m_v02.tif  USGS Astrogeology, Magellan, int16 metres, -32768 where unmapped
  Titan_ISS_P19658_Mosaic_Global_4km.tif           USGS Astrogeology, Cassini ISS 938 nm, columns run 0-360 E
  topo_4PPD_interp.cub                             Cornell eCommons (Corlies 2017, CC0), ISIS cube, float32 metres
  ceres_dawn_fc_dlr_global_feb2016_1024.jpg               USGS Astrogeology, Dawn FC mosaic, shaded by the Sun
  pluto_newhorizons_global_mosaic_300m_jul2017_1024.jpg   USGS Astrogeology, New Horizons, 0-360 E, black where unseen
  charon_newhorizons_global_mosaic_300m_jul2017_1024.jpg  as above
  pluto_newhorizons_global_dem_300m_jul2017_1024.jpg      USGS Astrogeology, New Horizons heights as greys, black where unmapped
  charon_newhorizons_global_dem_300m_jul2017_1024.jpg     as above
  mercury_messenger_clrmosaic_global_1024.jpg             USGS Astrogeology, MESSENGER MDIS colour, -180-180 E
  mercury_messenger_dem_global_665m_1024.jpg              USGS Astrogeology, MESSENGER heights as greys, 0-360 E
  io_galileossi_voyager_clrmerge_full.jpg                 USGS Astrogeology full.jpg of Io Galileo SSI / Voyager Color Merged 1km, -180-180
  europa_voyager_galileossi_global_mosaic_500m_1024.jpg   USGS Astrogeology, 0-360
  ganymede_voyager_galileossi_global_mosaic_1024.jpg      USGS Astrogeology, 0-360
  callisto_voyager_galileossi_global_mosaic_1024.jpg      USGS Astrogeology, 0-360
  tethys_cassini_mosaic_global_293m_full.jpg              USGS Astrogeology full.jpg, -180-180
  dione_cassini_voyager_mosaic_global_154m_full.jpg       USGS Astrogeology full.jpg, -180-180
  rhea_cassini_voyager_mosaic_global_417m_full.jpg        USGS Astrogeology full.jpg, -180-180
  triton_voyager2_clrmosaic_1024.jpg                      USGS Astrogeology, Voyager 2, -180-180, black where unseen
  PIA18437.jpg                                            NASA Photojournal, Cassini colour map of Mimas, 0-360 E
  PIA18436.jpg                                            NASA Photojournal, Cassini colour map of Iapetus, 0-360 E
                                                          (USGS's Iapetus mosaic has its two-tone albedo flattened out)
  phobos_g_073m_spc_obj_0000n00000_v004.obj               JHU APL Small Body Mapping Tool shared files, Ernst et al. 2023
  deimos_g_041m_spc_obj_0000n00000_v002.obj               shape models, km in the IAU body frame (+x at 0 E, +z north)
  cas_enceladus_ssd_spc_0512icq_v2.bds                    NASA NAIF misc/enceladus_park2023, Park et al. shape model version 2,
                                                          SPICE DSK, km in the IAU body frame

The grey heights carry no scale: PLUTO_GREY_M and CHARON_GREY_M are set so that Sputnik Planitia
lies about 3 km below its surroundings and Charon's relief spans about 19 km. Mercury's greys run
linearly between the DEM's published extremes (MERCURY_RELIEF_M, Becker et al. 2016).
Phobos and Deimos have no colour maps: their height maps hold the distance from the centre to the
surface of the shape model, less the published mean radius, in 16 bits (red the high byte, green the
low) though only 4096 levels apart, and their colour is the body's flat tint.
Enceladus's heights are the distance from the centre to the surface of its shape model, less that of
the ellipsoid in ENCELADUS_ELLIPSOID_KM. Its photo mosaics are flattened to one brightness, so all they
would add is sunlight frozen onto the slopes: its colour is the body's flat tint too.
Colour maps of moons keep only brightness, scaled to the body's tint in js/solar-system.js, except Io,
whose merged mosaic is close to natural colour. Ground no spacecraft saw is borrowed from the other hemisphere.
Earth's land mask and the edges of its land colours come from data/planets/earth-coasts.bin: run
tools/build-earth-coasts.py first.
To rebuild only the dwarf planets, the moons and Mercury, Phobos and Deimos, Enceladus, or Earth's colours:
python tools/build-planet-maps.py <folder> dwarfs|moons|shaped|enceladus|earth-colour
"""

import gzip
import json
import re
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

Image.MAX_IMAGE_PIXELS = None
EARTH_COLOUR = 'world.200407.3x5400x2700.jpg'
WIDTH = 1024
HEIGHT = 512
COLOUR_QUALITY = 82
EARTH_HIGHEST_M = 6400
SEA_ICE_FLOOR = 50
COAST_LONG_STEP = -128
COAST_UNITS_PER_DEGREE = 180
COAST_SAMPLES = 2
SHORE_TRUST = 1e-2
SLIVER_TRUST = 1e-4
COAST_FILL_STEPS = 6
NEIGHBOUR_SHIFTS = [(1, 0), (-1, 0), (1, 1), (-1, 1)]
VENUS_UNMAPPED = -32768
VENUS_BASALT = (80, 74, 66)
TITAN_TINT = np.array([1.0, 0.84, 0.62])
GAP_FILL_STEPS = 400
PLUTO_TINT = np.array([1.16, 1.02, 0.88])
CHARON_TINT = np.array([0.95, 0.92, 0.88])
CHARON_POLE_TINT = np.array([1.0, 0.78, 0.62])
CHARON_POLE_LATITUDES = (55, 75)
CERES_TINT = np.array([0.56, 0.55, 0.53])
CERES_SHADING_SPREAD = 22
PLUTO_GREY_M = (-5000, 43)
CHARON_GREY_M = (-13000, 75)
PLUTO_BORROWED_LATITUDES = (50, 85)
CHARON_BORROWED_LATITUDES = (5, 45)
UNSEEN_GREY = 4
UNSEEN_MARGIN = 6
UNSEEN_FEATHER = 14
FRAME_ROWS = 4
INVENTED_RELIEF_M = 350
MERCURY_RELIEF_M = (-5380, 4480)
MAPPED_MOONS = {
    'mercury': ('mercury_messenger_clrmosaic_global_1024.jpg', False, (0.55, 0.52, 0.5), False),
    'io': ('io_galileossi_voyager_clrmerge_full.jpg', False, (0.9, 0.82, 0.45), True),
    'europa': ('europa_voyager_galileossi_global_mosaic_500m_1024.jpg', True, (0.85, 0.8, 0.72), False),
    'ganymede': ('ganymede_voyager_galileossi_global_mosaic_1024.jpg', True, (0.62, 0.58, 0.53), False),
    'callisto': ('callisto_voyager_galileossi_global_mosaic_1024.jpg', True, (0.45, 0.42, 0.38), False),
    'mimas': ('PIA18437.jpg', True, (0.75, 0.75, 0.74), False),
    'tethys': ('tethys_cassini_mosaic_global_293m_full.jpg', False, (0.88, 0.88, 0.87), False),
    'dione': ('dione_cassini_voyager_mosaic_global_154m_full.jpg', False, (0.82, 0.82, 0.8), False),
    'rhea': ('rhea_cassini_voyager_mosaic_global_417m_full.jpg', False, (0.8, 0.79, 0.77), False),
    'iapetus': ('PIA18436.jpg', True, (0.6, 0.52, 0.42), False),
    'triton': ('triton_voyager2_clrmosaic_1024.jpg', False, (0.8, 0.75, 0.72), False),
}
MERCURY_HEIGHTS = 'mercury_messenger_dem_global_665m_1024.jpg'
SHAPED_MOONS = {
    'phobos': ('phobos_g_073m_spc_obj_0000n00000_v004.obj', 11.08, (0.42, 0.4, 0.38)),
    'deimos': ('deimos_g_041m_spc_obj_0000n00000_v002.obj', 6.27, (0.48, 0.45, 0.42)),
}
ENCELADUS_SHAPE = 'cas_enceladus_ssd_spc_0512icq_v2.bds'
ENCELADUS_TINT = (0.95, 0.96, 0.97)
ENCELADUS_ELLIPSOID_KM = np.array([256.2, 251.4, 248.6])
DAS_RECORD_BYTES = 1024
DAS_RESERVED_AND_COMMENT_RECORDS_AT = (68, 76)
DSK_NUMBERS_BEFORE_VERTICES = 34
CUBE_FACES = 6
VERTICES_ALONG_FACE = 513
SAMPLES_ALONG_VERTEX_GAP = 4
SAMPLES_ALONG_FACET_EDGE = 16
SHAPE_HEIGHT_LEVELS = 4096
BRIGHTEST_KEPT_PERCENTILE = 99.5
LEAST_CONTRAST_KEPT = 0.5
LIGHTS_SIZE = (8192, 3072)
LIGHTS_NORTH = 75
LIGHTS_SOUTH = -60
LIGHTS_QUALITY = 28
LIGHTS_FLOOR = 0.008
OUT = Path(__file__).resolve().parent.parent / 'data' / 'planets'


def centred_on_prime_meridian(heights, starts_at_zero_east):
    return np.roll(heights, heights.shape[1] // 2, axis=1) if starts_at_zero_east else heights


def save_colour(source, name):
    Image.open(source).convert('RGB').resize((WIDTH, HEIGHT), Image.LANCZOS).save(OUT / f'{name}-colour.webp', quality=COLOUR_QUALITY, method=6, exact=True)


def save_earth_colour(source):
    pixels = np.asarray(Image.open(source).convert('RGB')).astype(np.float32)
    height, width = pixels.shape[:2]
    land = coverage_by_land(width, height)
    colour = land_colour_everywhere(pixels, land)
    colour.putalpha(Image.fromarray(np.round(shrunk_to_map(land) * 255).astype(np.uint8), 'L'))
    colour.save(OUT / 'earth-colour.webp', quality=COLOUR_QUALITY, method=6, exact=True)


def shrunk_to_map(values):
    return np.asarray(Image.fromarray(values.astype(np.float32), 'F').resize((WIDTH, HEIGHT), Image.BOX))


def coast_outlines():
    data = gzip.decompress((OUT / 'earth-coasts.bin').read_bytes())
    groups = struct.unpack_from('<3I', data)
    counts = struct.unpack_from(f'<{sum(groups)}I', data, 12)
    at = 12 + 4 * len(counts)
    for outline, points in enumerate(counts):
        place, ring = np.zeros(2), []
        for _ in range(points):
            step = struct.unpack_from('<bb', data, at)
            long = step[0] == COAST_LONG_STEP
            place = place + (struct.unpack_from('<hh', data, at + 2) if long else step)
            at += 6 if long else 2
            ring.append(place / COAST_UNITS_PER_DEGREE)
        yield np.array(ring), outline < groups[0]


def coverage_by_land(width, height):
    fine = (width * COAST_SAMPLES, height * COAST_SAMPLES)
    land = np.zeros(fine[::-1], dtype=bool)
    for ring, inner_ones_are_seas in coast_outlines():
        corners = np.stack([(ring[:, 0] + 180) / 360 * fine[0], (90 - ring[:, 1]) / 180 * fine[1]], 1) - 0.5
        (left, top), (right, bottom) = np.maximum(np.floor(corners.min(0)).astype(int), 0), np.minimum(np.ceil(corners.max(0)).astype(int) + 1, fine)
        filled = Image.new('1', (int(right - left), int(bottom - top)))
        ImageDraw.Draw(filled).polygon([tuple(corner) for corner in corners - (left, top)], fill=1)
        window = land[top:bottom, left:right]
        np.logical_xor(window, filled, out=window) if inner_ones_are_seas else np.logical_or(window, filled, out=window)
    return land.reshape(height, COAST_SAMPLES, width, COAST_SAMPLES).mean((1, 3), dtype=np.float32)


def land_colour_everywhere(pixels, land):
    solid = land >= 1
    inland = solid & np.logical_and.reduce([np.roll(solid, shift, axis) for shift, axis in NEIGHBOUR_SHIFTS])
    trust = inland + SHORE_TRUST * solid + SLIVER_TRUST * land
    weight = shrunk_to_map(trust)
    filled = np.stack([shrunk_to_map(pixels[..., band] * trust) for band in range(3)], -1) / np.maximum(weight, 1e-12)[..., None]
    known = weight > 0
    for _ in range(COAST_FILL_STEPS):
        neighbours = sum(np.roll(filled * known[..., None], shift, axis) for shift, axis in NEIGHBOUR_SHIFTS)
        count = sum(np.roll(known, shift, axis).astype(int) for shift, axis in NEIGHBOUR_SHIFTS)
        grow = ~known & (count > 0)
        filled[grow] = neighbours[grow] / count[grow, None]
        known |= grow
    filled[~known] = np.median(pixels[(land == 0) & (pixels.min(axis=2) <= SEA_ICE_FLOOR)], axis=0)
    return Image.fromarray(np.round(filled).astype(np.uint8), 'RGB')


def grey(path):
    return np.asarray(Image.open(path).convert('L'), dtype=np.float64)


def area_weighted_mean(metres):
    latitudes = (0.5 - (np.arange(metres.shape[0]) + 0.5) / metres.shape[0]) * np.pi
    weights = np.cos(latitudes)[:, None] * np.ones_like(metres)
    return float((metres * weights).sum() / weights.sum())


def save_height(metres, name, datum_metres=0.0):
    low, high = float(metres.min()), float(metres.max())
    scaled = np.round((metres - low) / (high - low) * 255).astype(np.uint8)
    Image.fromarray(scaled, 'L').resize((WIDTH, HEIGHT), Image.LANCZOS).save(OUT / f'{name}-height.webp', lossless=True, method=6)
    return {'lowKm': round(low / 1000, 3), 'highKm': round(high / 1000, 3), 'datumKm': round(datum_metres / 1000, 3)}


def save_fine_height(metres, name):
    low, high = float(metres.min()), float(metres.max())
    levels = np.round((metres - low) / (high - low) * (SHAPE_HEIGHT_LEVELS - 1))
    steps = np.round(levels * 65535 / (SHAPE_HEIGHT_LEVELS - 1)).astype(np.uint16)
    rgb = np.stack([steps >> 8, steps & 255, np.zeros_like(steps)], axis=2).astype(np.uint8)
    Image.fromarray(rgb, 'RGB').save(OUT / f'{name}-height.webp', lossless=True, method=6)
    return {'lowKm': round(low / 1000, 4), 'highKm': round(high / 1000, 4), 'datumKm': 0.0, 'bits': 16}


def uncompressed_int16_tiff(path):
    tiff = Image.open(path)
    width, height = tiff.size
    offsets = tiff.tag_v2[273]
    if tiff.tag_v2[259] != 1 or any(b - a != width * 2 for a, b in zip(offsets, offsets[1:])):
        raise SystemExit(f'{path.name} is not one contiguous uncompressed strip run.')
    order = '<' if path.read_bytes()[:2] == b'II' else '>'
    return np.fromfile(path, dtype=f'{order}i2', count=width * height, offset=offsets[0]).reshape(height, width)


def isis_tiled_cube(path):
    label = path.read_bytes()[:65536].decode('ascii', 'ignore')
    field = lambda name: int(re.search(rf'^\s*{name}\s*=\s*(\d+)', label, re.M).group(1))
    width, height = field('Samples'), field('Lines')
    tile_width, tile_height = field('TileSamples'), field('TileLines')
    tiles = np.fromfile(path, dtype='<f4', count=width * height, offset=field('StartByte') - 1)
    image = np.empty((height, width), np.float32)
    per_tile = tile_width * tile_height
    for index in range(width * height // per_tile):
        row, column = divmod(index, width // tile_width)
        image[row * tile_height:(row + 1) * tile_height, column * tile_width:(column + 1) * tile_width] = tiles[index * per_tile:(index + 1) * per_tile].reshape(tile_height, tile_width)
    return image


def block_mean_ignoring_gaps(metres, gap):
    rows, columns = metres.shape[0] // HEIGHT, metres.shape[1] // WIDTH
    known = (metres != gap).reshape(HEIGHT, rows, WIDTH, columns)
    values = np.where(known, metres.reshape(HEIGHT, rows, WIDTH, columns), 0).astype(np.float64)
    count = known.sum(axis=(1, 3))
    return np.where(count > 0, values.sum(axis=(1, 3)) / np.maximum(count, 1), np.nan)


def gaps_filled(metres):
    filled = metres.copy()
    gaps = np.isnan(metres)
    filled[gaps] = np.nanmean(metres)
    for _ in range(GAP_FILL_STEPS):
        neighbours = sum(np.roll(filled, shift, axis) for shift, axis in NEIGHBOUR_SHIFTS) / len(NEIGHBOUR_SHIFTS)
        filled[gaps] = neighbours[gaps]
    return filled


def save_flat_colour(rgb, name):
    Image.new('RGB', (WIDTH, HEIGHT), rgb).save(OUT / f'{name}-colour.webp', quality=COLOUR_QUALITY, method=6)


def save_tinted_brightness(path, name, tint, starts_at_zero_east):
    brightness = np.asarray(Image.open(path).convert('L').resize((WIDTH, HEIGHT), Image.LANCZOS), dtype=np.float64)
    brightness = centred_on_prime_meridian(brightness, starts_at_zero_east)
    brightness[brightness == 0] = np.median(brightness[brightness > 0])
    rgb = np.clip(brightness[..., None] * tint, 0, 255).round().astype(np.uint8)
    Image.fromarray(rgb, 'RGB').save(OUT / f'{name}-colour.webp', quality=COLOUR_QUALITY, method=6)


def save_night_lights(path, name):
    brightness = grey(path).astype(np.float32) / 255
    rows_per_degree = brightness.shape[0] / 180
    lit_band = brightness[int((90 - LIGHTS_NORTH) * rows_per_degree):int((90 - LIGHTS_SOUTH) * rows_per_degree)]
    shrunk = np.asarray(Image.fromarray(lit_band, 'F').resize(LIGHTS_SIZE, Image.BOX))
    without_noise = np.clip((shrunk - LIGHTS_FLOOR) / (1 - LIGHTS_FLOOR), 0, 1)
    Image.fromarray(np.round(np.sqrt(without_noise) * 255).astype(np.uint8), 'L').save(OUT / f'{name}-lights.webp', quality=LIGHTS_QUALITY, method=6)


def edge_strength(grey):
    return np.abs(np.diff(grey, axis=1, append=grey[:, :1])) + np.abs(np.diff(grey, axis=0, append=grey[:1, :]))


def best_half_turn(colour_path, heights):
    grey = np.asarray(Image.open(colour_path).convert('L').resize(heights.shape[::-1], Image.LANCZOS), dtype=np.float64)
    edges = edge_strength(grey)
    relief = edge_strength(heights.astype(np.float64))
    score = lambda shifted: np.corrcoef(edges.ravel(), shifted.ravel())[0, 1]
    as_is = score(relief)
    turned = score(np.roll(relief, relief.shape[1] // 2, axis=1))
    return turned > as_is, as_is, turned


def box_blurred(image, reach):
    padded = np.pad(np.pad(image, ((0, 0), (reach, reach)), 'wrap'), ((reach, reach), (0, 0)), 'edge')
    width = 2 * reach + 1
    for axis in (0, 1):
        total = np.cumsum(np.insert(padded, 0, 0, axis=axis), axis=axis)
        padded = (np.take(total, range(width, total.shape[axis]), axis=axis) - np.take(total, range(total.shape[axis] - width), axis=axis)) / width
    return padded


def shared_frame(path, starts_at_zero_east):
    image = np.asarray(Image.open(path).convert('L').resize((WIDTH, HEIGHT), Image.LANCZOS), dtype=np.float64).copy()
    image[:FRAME_ROWS] = image[FRAME_ROWS]
    return centred_on_prime_meridian(image, starts_at_zero_east)


def seen_share(image):
    unseen = box_blurred((image < UNSEEN_GREY).astype(np.float64), 2) > 0.6
    grown = box_blurred(unseen.astype(np.float64), UNSEEN_MARGIN) > 0
    return 1 - np.clip(box_blurred(grown.astype(np.float64), UNSEEN_FEATHER) * 2, 0, 1), ~grown


def northern_ground_moved_south(image, latitudes):
    nearest_equator, farthest = latitudes
    southern = np.clip((np.arange(HEIGHT) + 0.5) / HEIGHT * 180 - 90, 0, 90)
    source = nearest_equator + (farthest - nearest_equator) * southern / 90
    rows = np.clip((90 - source) / 180 * HEIGHT, 0, HEIGHT - 1).astype(int)
    return np.roll(image[rows], WIDTH // 2, axis=1)


def unseen_ground_invented(image, borrowed_latitudes):
    share, _ = seen_share(np.where(np.arange(HEIGHT)[:, None] < HEIGHT // 2, 255, image))
    return image * share + northern_ground_moved_south(image, borrowed_latitudes) * (1 - share)


def relief_noise(seed):
    random = np.random.default_rng(seed)
    total = np.zeros((HEIGHT, WIDTH))
    for octave in range(3, 8):
        cells = (2 ** (octave - 1), 2 ** octave)
        coarse = np.pad(random.standard_normal(cells), ((0, 0), (2, 2)), 'wrap')
        scale = WIDTH // cells[1]
        large = np.asarray(Image.fromarray(coarse.astype(np.float32), 'F').resize((coarse.shape[1] * scale, HEIGHT), Image.BICUBIC))
        total += large[:, 2 * scale:2 * scale + WIDTH] / 2 ** (octave - 3)
    return total / total.std()


def heights_from_greys(path, metres_at_black, metres_per_grey, seed):
    greys = shared_frame(path, starts_at_zero_east=True)
    share, seen = seen_share(greys)
    metres = np.where(seen, metres_at_black + metres_per_grey * greys, np.nan)
    return gaps_filled(metres) + (1 - share) * INVENTED_RELIEF_M * relief_noise(seed)


def save_tinted(brightness, tint, name):
    rgb = np.clip(brightness[..., None] * tint, 0, 255).round().astype(np.uint8)
    Image.fromarray(rgb, 'RGB').save(OUT / f'{name}-colour.webp', quality=COLOUR_QUALITY, method=6)


def evenly_shaded(brightness, spread):
    middle = np.median(brightness)
    by_row = np.abs(brightness - middle).mean(axis=1, keepdims=True)
    return middle + (brightness - middle) * np.minimum(1, spread / np.maximum(by_row, 1))


def charon_tint():
    latitude = 90 - (np.arange(HEIGHT) + 0.5) * 180 / HEIGHT
    low, high = CHARON_POLE_LATITUDES
    share = np.clip((latitude - low) / (high - low), 0, 1)[:, None, None]
    return CHARON_TINT * (1 - share) + CHARON_POLE_TINT * share


def save_flat_height(name):
    Image.new('L', (WIDTH, HEIGHT), 0).save(OUT / f'{name}-height.webp', lossless=True, method=6)
    return {'lowKm': 0.0, 'highKm': 0.0, 'datumKm': 0.0}


def build_dwarfs(raw, ranges):
    ceres = shared_frame(raw / 'ceres_dawn_fc_dlr_global_feb2016_1024.jpg', starts_at_zero_east=False)
    save_tinted(evenly_shaded(ceres, CERES_SHADING_SPREAD), CERES_TINT, 'ceres')
    ranges['Ceres'] = save_flat_height('ceres')

    for name, tint, greys, borrowed, seed in (('pluto', PLUTO_TINT, PLUTO_GREY_M, PLUTO_BORROWED_LATITUDES, 1), ('charon', charon_tint(), CHARON_GREY_M, CHARON_BORROWED_LATITUDES, 2)):
        mosaic = shared_frame(raw / f'{name}_newhorizons_global_mosaic_300m_jul2017_1024.jpg', starts_at_zero_east=True)
        save_tinted(unseen_ground_invented(mosaic, borrowed), tint, name)
        metres = heights_from_greys(raw / f'{name}_newhorizons_global_dem_300m_jul2017_1024.jpg', *greys, seed)
        ranges[name.capitalize()] = save_height(metres, name, datum_metres=area_weighted_mean(metres))


def area_weights():
    latitudes = (0.5 - (np.arange(HEIGHT) + 0.5) / HEIGHT) * np.pi
    return np.cos(latitudes)[:, None] * np.ones((HEIGHT, WIDTH))


def mapped_rgb(path, starts_at_zero_east):
    rgb = np.asarray(Image.open(path).convert('RGB').resize((WIDTH, HEIGHT), Image.LANCZOS), dtype=np.float64)
    return centred_on_prime_meridian(rgb, starts_at_zero_east)


def unseen_ground_borrowed_across_equator(rgb):
    share, _ = seen_share(rgb.mean(axis=2))
    mirrored = np.roll(rgb[::-1], WIDTH // 2, axis=1)
    mirrored_share = np.roll(share[::-1], WIDTH // 2, axis=1)[..., None]
    typical = np.median(rgb[share > 0.99], axis=0)
    borrowed = mirrored * mirrored_share + typical * (1 - mirrored_share)
    return rgb * share[..., None] + borrowed * (1 - share[..., None]), share


def scaled_to_tint(rgb, tint, keeps_colour):
    weights = area_weights()[..., None]
    shade = rgb if keeps_colour else rgb.mean(axis=2, keepdims=True)
    tint = np.full(3, np.mean(tint)) if keeps_colour else np.array(tint)
    per_mean = shade / ((shade.mean(axis=2, keepdims=True) * weights).sum() / weights.sum())
    brightest = np.percentile(per_mean.reshape(-1, per_mean.shape[2]), BRIGHTEST_KEPT_PERCENTILE, axis=0)
    contrast = float(np.clip(np.min((1 / tint - 1) / np.maximum(brightest - 1, 1e-6)), LEAST_CONTRAST_KEPT, 1))
    dimmed = min(1.0, float(np.min(1 / (tint * (1 + contrast * (brightest - 1))))))
    colour = np.clip(tint * dimmed * (1 + contrast * (per_mean - 1)) * 255, 0, 255).round().astype(np.uint8)
    return colour, contrast, dimmed


def heights_from_stretched_greys(path, starts_at_zero_east, lowest_metres, highest_metres):
    greys = np.asarray(Image.open(path).convert('L').resize((WIDTH, HEIGHT), Image.LANCZOS), dtype=np.float64)
    return centred_on_prime_meridian(lowest_metres + (highest_metres - lowest_metres) * greys / 255, starts_at_zero_east)


def build_moons(raw, ranges):
    for name, (source, starts_at_zero_east, tint, keeps_colour) in MAPPED_MOONS.items():
        rgb, seen = unseen_ground_borrowed_across_equator(mapped_rgb(raw / source, starts_at_zero_east))
        colour, contrast, dimmed = scaled_to_tint(rgb, tint, keeps_colour)
        Image.fromarray(colour, 'RGB').save(OUT / f'{name}-colour.webp', quality=COLOUR_QUALITY, method=6)
        weights = area_weights()
        clipped = ((colour == 255).any(axis=2) * weights).sum() / weights.sum()
        print(f'{name}: {100 * (1 - (seen * weights).sum() / weights.sum()):.1f}% unseen, contrast kept {contrast:.2f}, mean {dimmed:.2f} of tint, {100 * clipped:.1f}% clipped white')
        ranges[name.capitalize()] = save_flat_height(name)
    mercury = heights_from_stretched_greys(raw / MERCURY_HEIGHTS, True, *MERCURY_RELIEF_M)
    ranges['Mercury'] = save_height(mercury, 'mercury', datum_metres=area_weighted_mean(mercury))


def shape_model(path):
    vertices, facets = [], []
    with open(path) as lines:
        for line in lines:
            if line.startswith('v '):
                vertices.append(line[2:])
            elif line.startswith('f '):
                facets.append(line[2:])
    corners = np.array(' '.join(vertices).split(), dtype=np.float64).reshape(-1, 3)
    return corners, np.array(' '.join(facets).split(), dtype=np.int64).reshape(-1, 3) - 1


def surface_radii(corners, facets):
    a, b, c = (corners[facets[:, k]] for k in range(3))
    total = np.zeros((HEIGHT, WIDTH))
    count = np.zeros((HEIGHT, WIDTH))
    steps = SAMPLES_ALONG_FACET_EDGE + 1
    for i in range(steps):
        for j in range(steps - i):
            point = a + (b - a) * ((i + 1 / 3) / steps) + (c - a) * ((j + 1 / 3) / steps)
            radius = np.linalg.norm(point, axis=1)
            longitude = np.arctan2(point[:, 1], point[:, 0])
            latitude = np.arcsin(point[:, 2] / radius)
            column = np.clip(((longitude / (2 * np.pi) + 0.5) * WIDTH).astype(int), 0, WIDTH - 1)
            row = np.clip(((0.5 - latitude / np.pi) * HEIGHT).astype(int), 0, HEIGHT - 1)
            np.add.at(total, (row, column), radius)
            np.add.at(count, (row, column), 1)
    return polar_gaps_filled_along_rows(np.where(count > 0, total / np.maximum(count, 1), np.nan))


def polar_gaps_filled_along_rows(radii):
    columns = np.arange(WIDTH)
    filled = radii.copy()
    for row in np.flatnonzero(np.isnan(radii).any(axis=1)):
        known = ~np.isnan(radii[row])
        filled[row] = np.interp(columns, columns[known], radii[row, known], period=WIDTH)
    return filled


def volume_radius_km(radii):
    return float(np.cbrt((radii ** 3 * area_weights()).sum() / area_weights().sum()))


def build_shaped_moons(raw, ranges):
    for name, (source, mean_radius_km, tint) in SHAPED_MOONS.items():
        radii = surface_radii(*shape_model(raw / source))
        print(f'{name}: {radii.min():.2f} to {radii.max():.2f} km from centre, volume radius {volume_radius_km(radii):.2f} km (published mean {mean_radius_km} km)')
        save_flat_colour(tuple(round(255 * value) for value in tint), name)
        ranges[name.capitalize()] = save_fine_height((radii - mean_radius_km) * 1000, name)


def cube_faces_of_shape(path):
    reserved, comments = (int(np.fromfile(path, dtype='<i4', count=1, offset=at)[0]) for at in DAS_RESERVED_AND_COMMENT_RECORDS_AT)
    file_and_directory_records = 2
    start = (file_and_directory_records + reserved + comments) * DAS_RECORD_BYTES + 8 * DSK_NUMBERS_BEFORE_VERTICES
    shape = (CUBE_FACES, VERTICES_ALONG_FACE, VERTICES_ALONG_FACE, 3)
    return np.fromfile(path, dtype='<f8', count=int(np.prod(shape)), offset=start).reshape(shape)


def points_between(corners, share):
    return corners[:-1] * (1 - share) + corners[1:] * share


def km_above_ellipsoid(faces, axes_km):
    total = np.zeros((HEIGHT, WIDTH))
    count = np.zeros((HEIGHT, WIDTH))
    shares = (np.arange(SAMPLES_ALONG_VERTEX_GAP) + 0.5) / SAMPLES_ALONG_VERTEX_GAP
    for face in faces:
        for down in shares:
            rows = points_between(face, down).swapaxes(0, 1)
            for across in shares:
                point = points_between(rows, across)
                radius = np.linalg.norm(point, axis=2)
                direction = point / radius[..., None]
                above = radius - 1 / np.linalg.norm(direction / axes_km, axis=2)
                column = np.clip(((np.arctan2(direction[..., 1], direction[..., 0]) / (2 * np.pi) + 0.5) * WIDTH).astype(int), 0, WIDTH - 1)
                row = np.clip(((0.5 - np.arcsin(direction[..., 2]) / np.pi) * HEIGHT).astype(int), 0, HEIGHT - 1)
                np.add.at(total, (row, column), above)
                np.add.at(count, (row, column), 1)
    return polar_gaps_filled_along_rows(np.where(count > 0, total / np.maximum(count, 1), np.nan))


def build_enceladus(raw, ranges):
    metres = 1000 * km_above_ellipsoid(cube_faces_of_shape(raw / ENCELADUS_SHAPE), ENCELADUS_ELLIPSOID_KM)
    save_flat_colour(tuple(round(255 * value) for value in ENCELADUS_TINT), 'enceladus')
    ranges['Enceladus'] = save_height(metres, 'enceladus', datum_metres=area_weighted_mean(metres))


def write_ranges(ranges):
    (OUT / 'maps.json').write_text(json.dumps(ranges, indent=2) + '\n')
    for path in sorted(OUT.iterdir()):
        print(f'{path.name}: {path.stat().st_size / 1024:.0f} KB')


PARTIAL_BUILDS = {'earth-colour': lambda raw, ranges: save_earth_colour(raw / EARTH_COLOUR), 'dwarfs': build_dwarfs, 'moons': build_moons, 'shaped': build_shaped_moons, 'enceladus': build_enceladus}


def rebuild_in_place(raw, build):
    ranges = json.loads((OUT / 'maps.json').read_text())
    build(raw, ranges)
    write_ranges(ranges)


def main(raw):
    OUT.mkdir(parents=True, exist_ok=True)
    ranges = {}

    moon = np.asarray(Image.open(raw / 'ldem_4_uint.tif'), dtype=np.float64) * 0.5
    save_colour(raw / 'lroc_color_2k.jpg', 'moon')
    ranges['Moon'] = save_height(moon, 'moon', datum_metres=area_weighted_mean(moon))

    mola = np.fromfile(raw / 'megt90n000cb.img', dtype='>i2').reshape(720, 1440).astype(np.float64)
    mola = centred_on_prime_meridian(mola, starts_at_zero_east=True)
    turn, as_is, turned = best_half_turn(raw / 'mar0kuu2.jpg', mola)
    print(f'Mars colour vs MOLA edge correlation: as is {as_is:.3f}, half turn {turned:.3f}')
    if turn:
        raise SystemExit('Viking colour map is offset half a turn from MOLA; fix its centring before shipping.')
    save_colour(raw / 'mar0kuu2.jpg', 'mars')
    ranges['Mars'] = save_height(mola, 'mars')

    save_earth_colour(raw / EARTH_COLOUR)
    ranges['Earth'] = save_height(grey(raw / 'gebco_08_rev_elev_5400x2700.jpg') / 255 * EARTH_HIGHEST_M, 'earth')

    save_night_lights(raw / 'BlackMarble_2016_3km_gray.jpg', 'earth')

    venus = gaps_filled(block_mean_ignoring_gaps(uncompressed_int16_tiff(raw / 'Venus_Magellan_Topography_Global_4641m_v02.tif'), VENUS_UNMAPPED))
    save_flat_colour(VENUS_BASALT, 'venus')
    ranges['Venus'] = save_height(venus, 'venus', datum_metres=area_weighted_mean(venus))

    titan = isis_tiled_cube(raw / 'topo_4PPD_interp.cub').astype(np.float64)
    save_tinted_brightness(raw / 'Titan_ISS_P19658_Mosaic_Global_4km.tif', 'titan', TITAN_TINT, starts_at_zero_east=True)
    ranges['Titan'] = save_height(titan, 'titan', datum_metres=area_weighted_mean(titan))

    build_dwarfs(raw, ranges)
    build_moons(raw, ranges)
    build_shaped_moons(raw, ranges)
    build_enceladus(raw, ranges)
    write_ranges(ranges)


if __name__ == '__main__':
    if sys.argv[2:]:
        rebuild_in_place(Path(sys.argv[1]), PARTIAL_BUILDS[sys.argv[2]])
    else:
        main(Path(sys.argv[1]))
