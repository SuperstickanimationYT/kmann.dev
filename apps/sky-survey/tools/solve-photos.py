import io
import itertools
import json
import math
import struct
import sys
import time
import urllib.parse
import urllib.request
from datetime import date, datetime, time as time_of_day, timedelta, timezone
from pathlib import Path

import numpy as np
from astropy.coordinates import get_body
from astropy.utils import iers
from astropy.time import Time
from PIL import Image, ImageOps
from scipy.ndimage import (binary_closing, binary_dilation, binary_erosion, binary_fill_holes, binary_opening,
                           distance_transform_edt, gaussian_filter, label, maximum_filter, median_filter, minimum_filter, uniform_filter, zoom)
from scipy.spatial import cKDTree

APP = Path(__file__).resolve().parent.parent
STARS = APP / 'data' / 'stars.bin'
SKY = APP / 'data' / 'sky.json'
MANIFEST = APP / 'data' / 'photos.json'
PHOTO_DIR = APP / 'photos'

FULL_FRAME_DIAGONAL_MM = 43.27
WHOLE_SKY_SQUARE_DEGREES = 41253
OUTPUT_LONG_SIDE = 3072
WEBP_QUALITY = 82
MASK_FEATHER_FRACTION = 0.03
MASK_CELLS_ACROSS = 500
FOREGROUND_SCORE = 7
LIT_FOREGROUND_CELLS = 10
LIT_FOREGROUND_MARGIN_CELLS = 6
STAR_DENSITY_WINDOW = 1 / 30
STARLESS_FRACTION = 0.08
DETECTIONS = 400
PAIR_STARS = 10
VOTING_STARS = 40
PAIR_MAGNITUDE = 4.3
VOTING_MAGNITUDE = 5.2
VOTE_RADIUS_PX = 12
PAIR_ANGLE_SLACK = 0.015
HYPOTHESES_REFINED = 4
REFINEMENT = [(6.0, 12, 2), (6.5, 6, 3), (7.5, 4, 3), (8.5, 3, 3), (9, 3, 3)]
MAXIMUM_ACCEPTED_RMS_PX = 4
MINIMUM_MATCHED_STARS = 12
STARS_FOR_QUADRATIC = 15
STARS_FOR_CUBIC = 40
NEAR_SEARCH_DEGREES = 8
TARGET_NAME_DEGREES = 1
NEAR_CATALOGUE_LIMIT = 9
TRIANGLE_DETECTIONS = 12
TRIANGLE_CATALOGUE_STARS = (30, 60, 120)
TRIANGLE_SHAPE_SLACK = 0.01
TRIANGLE_VOTERS = 60
TRIANGLE_VOTE_RADIUS_PX = 2.5
PIXEL_DIAGONAL = math.sqrt(2)
AFFINES_PER_BATCH = 2000
SIMILARITY_ASPECT = 0.9
GAIA_CONE = 'https://vizier.cfa.harvard.edu/viz-bin/asu-tsv'
GAIA_CONE_DEGREES = 1.5
GAIA_MAGNITUDE_LIMIT = 12
GAIA_REFINEMENT = [(9.5, 12, 2), (10.5, 6, 3), (11.5, 4, 3), (12, 3, 3)]
EYEPIECE_BLUR_FRACTION = 1 / 60
EYEPIECE_CONTRAST = 2
EYEPIECE_ROUNDNESS = 0.8
EYEPIECE_EDGE_MARGIN_FRACTION = 1 / 100
GLOW_CELLS_ACROSS = 48
GLOW_DEGREE = 4
GLOW_FLOOR_PERCENTILE = 30
BLACK_LEVEL = 0.0015
GLOW_SAMPLE_STEP = 8
LUMA = np.array([0.2126, 0.7152, 0.0722], np.float32)
BLOTCH_FRACTION = 0.006
LOCAL_GLOW_FRACTION = 0.04
STAR_FREE_SIGMAS = 3
STAR_HALO_PX = 7
MIN_SKY_COVERAGE = 1e-3
BLUR_BIN_SIGMAS = 4
MILKY_WAY_FADE_LATITUDES = (15, 30)
LATITUDE_GRID = 24
GALACTIC_NORTH = np.array([-0.8676661, -0.1980764, 0.4559838])
DEG = math.pi / 180
EXIF_MODEL = 272
DWARF_MINI_MODEL = 'DWARF mini'
iers.conf.auto_download = False
UNKNOWN_TIME_OF_NIGHT = time_of_day(22)
PLANETS = ('Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune')
CATALOGUE_DTYPE = np.dtype([('ra', '<f4'), ('dec', '<f4'), ('mag', '<i2'), ('bv', '<i2'), ('hip', '<u4')])


def tiff_entries(data, offset):
    count = struct.unpack_from('<H', data, offset)[0]
    return {
        struct.unpack_from('<H', data, offset + 2 + 12 * i)[0]: struct.unpack_from('<HHI4s', data, offset + 2 + 12 * i)[1:]
        for i in range(count)
    }


def ascii_tag(data, entry):
    _, count, value = entry
    raw = value[:count] if count <= 4 else data[struct.unpack('<I', value)[0]:struct.unpack('<I', value)[0] + count]
    return raw.rstrip(b'\0').decode()


def dng_preview(path):
    data = path.read_bytes()
    root = tiff_entries(data, struct.unpack_from('<I', data, 4)[0])
    preview = tiff_entries(data, struct.unpack('<I', root[330][2])[0])
    start, length = struct.unpack('<I', preview[273][2])[0], struct.unpack('<I', preview[279][2])[0]
    exif = tiff_entries(data, struct.unpack('<I', root[34665][2])[0])
    focal35 = struct.unpack('<H', exif[41989][2][:2])[0] if 41989 in exif else None
    taken = ascii_tag(data, exif[36867]) if 36867 in exif else ascii_tag(data, root[306])
    utc_offset = ascii_tag(data, exif[36881]) if 36881 in exif else None
    return Image.open(io.BytesIO(data[start:start + length])), focal35, taken, utc_offset


def embedded_exif(image):
    profile = image.info.get('Raw profile type APP1') or image.info.get('Raw profile type exif')
    if not profile:
        return image.getexif()
    exif = Image.Exif()
    exif.load(bytes.fromhex(''.join(profile.split()[3:])))
    return exif


def clock_time(taken, utc_offset):
    if not taken:
        return None
    local = datetime.strptime(taken, '%Y:%m:%d %H:%M:%S')
    if not utc_offset:
        return local.astimezone()
    sign = -1 if utc_offset.startswith('-') else 1
    hours, minutes = (int(part) for part in utc_offset.lstrip('+-').split(':'))
    return local.replace(tzinfo=timezone(sign * timedelta(hours=hours, minutes=minutes)))


def load_photo(path):
    if path.suffix.lower() == '.dng':
        image, focal35, taken, utc_offset = dng_preview(path)
    else:
        image = Image.open(path)
        exif = embedded_exif(image)
        details = exif.get_ifd(0x8769)
        focal35 = details.get(41989)
        taken = details.get(36867) or exif.get(306)
        utc_offset = details.get(36881)
        image = ImageOps.exif_transpose(image)
    return image.convert('RGB'), focal35, clock_time(taken, utc_offset)


def from_dwarf_mini(path):
    return path.suffix.lower() != '.dng' and embedded_exif(Image.open(path)).get(EXIF_MODEL) == DWARF_MINI_MODEL


def mask_cell(rgb):
    return max(1, round(max(rgb.shape[:2]) / MASK_CELLS_ACROSS))


def faint_peaks(gray):
    size = max(7, round(max(gray.shape) / 400))
    smooth = gaussian_filter(gray - gaussian_filter(maximum_filter(minimum_filter(gray, size), size), size / 2), 1.2)
    noise = 1.4826 * np.median(np.abs(smooth - np.median(smooth)))
    return (smooth == maximum_filter(smooth, size=9)) & (smooth > 5 * noise)


def starless(rgb, cell, colour_sky):
    peaks = faint_peaks(rgb.mean(axis=2))
    h, w = colour_sky.shape
    counts = peaks[:h * cell, :w * cell]
    counts = np.pad(counts, ((0, h * cell - counts.shape[0]), (0, w * cell - counts.shape[1])))
    counts = counts.reshape(h, cell, w, cell).sum(axis=(1, 3)).astype(np.float32)
    window = 2 * round(max(h, w) * STAR_DENSITY_WINDOW) + 1
    density = uniform_filter(counts, window, mode='reflect')
    empty = density < STARLESS_FRACTION * np.median(density[colour_sky])
    return binary_dilation(empty, iterations=window // 2)


def colour_features(rgb):
    total = rgb.sum(axis=-1, keepdims=True) + 0.03
    return np.concatenate([rgb / total, 0.15 * np.log(total)], axis=-1)


def off_sky_residual(features, terms, coef, sky):
    residual = features.reshape(-1, features.shape[-1]) - terms @ coef
    sigma = 1.4826 * np.median(np.abs(residual[sky]), axis=0) + 1e-4
    return residual / sigma


def off_sky_score(features, terms, coef, sky):
    return np.abs(off_sky_residual(features, terms, coef, sky)).max(axis=1)


def lit_foreground(sky_cells, sampled, terms, coef, sky):
    shape = sky_cells.shape
    residual = off_sky_residual(colour_features(sampled), terms, coef, sky)
    flagged = ((np.abs(residual).max(axis=1) > FOREGROUND_SCORE) & (residual[:, -1] > 0)).reshape(shape)
    clusters, _ = label(binary_dilation(flagged))
    flagged_count = np.bincount(clusters.ravel(), weights=flagged.ravel(), minlength=clusters.max() + 1)
    anchored = np.zeros(shape, bool)
    anchored[[0, -1], :] = anchored[:, [0, -1]] = True
    anchored |= binary_dilation(~sky_cells, iterations=2)
    touches = np.zeros(len(flagged_count), bool)
    touches[np.unique(clusters[anchored & (clusters > 0)])] = True
    kept = (flagged_count >= LIT_FOREGROUND_CELLS) & touches
    kept[0] = False
    return binary_dilation(kept[clusters], iterations=LIT_FOREGROUND_MARGIN_CELLS)


def largest_region(mask):
    regions, count = label(mask)
    if count < 2:
        return mask
    sizes = np.bincount(regions.ravel())
    sizes[0] = 0
    return regions == sizes.argmax()


def sky_mask(rgb):
    cell = mask_cell(rgb)
    sampled = rgb[::cell, ::cell]
    small = np.stack([median_filter(sampled[..., c], size=5) for c in range(3)], -1)
    features = colour_features(small)
    h, w, k = features.shape
    ys, xs = np.mgrid[0:h, 0:w]
    u, v = xs / w - 0.5, ys / h - 0.5
    terms = np.stack([np.ones_like(u), u, v, u * u, u * v, v * v], -1).reshape(-1, 6)
    flat = features.reshape(-1, k)
    typical = np.median(flat, axis=0)
    spread = 1.4826 * np.median(np.abs(flat - typical), axis=0) + 1e-4
    sky = (np.abs(flat - typical) / spread).max(axis=1) < 2.5
    for _ in range(12):
        coef, *_ = np.linalg.lstsq(terms[sky], flat[sky], rcond=None)
        score = off_sky_score(features, terms, coef, sky)
        sky = score < 3
    margin = 6
    colour_sky = (score < FOREGROUND_SCORE).reshape(h, w)
    padded = np.pad(colour_sky & ~starless(rgb, cell, colour_sky), margin, mode="edge")
    mask = binary_closing(binary_opening(padded, iterations=2), iterations=3)[margin:-margin, margin:-margin]
    mask = binary_fill_holes(largest_region(mask))
    return largest_region(mask & ~lit_foreground(mask, sampled, terms, coef, sky))


def full_size(mask, h, w):
    return zoom(mask.astype(np.float32), (h / mask.shape[0], w / mask.shape[1]), order=0)[:h, :w] > 0.5


def block_background(gray, block=64):
    h, w = gray.shape
    bh, bw = h // block, w // block
    tiles = gray[:bh * block, :bw * block].reshape(bh, block, bw, block).transpose(0, 2, 1, 3).reshape(bh, bw, -1)
    return zoom(gaussian_filter(np.median(tiles, axis=2), 1), (h / bh, w / bw), order=1)[:h, :w]


def detect_stars(rgb, mask, diffuse_glow_removed):
    gray = rgb.mean(axis=2)
    h, w = gray.shape
    if diffuse_glow_removed:
        size = max(7, round(max(h, w) / 400))
        background = gaussian_filter(maximum_filter(minimum_filter(gray, size), size), size / 2)
    else:
        background = block_background(gray)
    residual = gray - background
    smooth = gaussian_filter(residual, 1.2)
    usable = binary_erosion(full_size(mask, h, w), iterations=12)
    noise = 1.4826 * np.median(np.abs(smooth[usable] - np.median(smooth[usable])))
    peaks = (smooth == maximum_filter(smooth, size=9)) & (smooth > 6 * noise) & usable
    peaks[:5], peaks[-5:], peaks[:, :5], peaks[:, -5:] = False, False, False, False
    offsets = np.arange(-3, 4)
    stars = []
    for y, x in zip(*np.nonzero(peaks)):
        patch = np.clip(residual[y - 3:y + 4, x - 3:x + 4], 0, None)
        total = patch.sum()
        if total > 0:
            stars.append((x + (patch.sum(axis=0) * offsets).sum() / total, y + (patch.sum(axis=1) * offsets).sum() / total, total))
    stars = np.array(stars)
    return stars[np.argsort(-stars[:, 2])][:DETECTIONS]


def load_catalogue():
    raw = np.fromfile(STARS, dtype=CATALOGUE_DTYPE)
    ra, dec = np.radians(raw['ra'].astype(np.float64)), np.radians(raw['dec'].astype(np.float64))
    return np.stack([np.cos(dec) * np.cos(ra), np.cos(dec) * np.sin(ra), np.sin(dec)], -1), raw['mag'] / 1000, raw['hip']


def triad(a, b):
    first = a / np.linalg.norm(a, axis=-1, keepdims=True)
    second = np.cross(a, b)
    second /= np.linalg.norm(second, axis=-1, keepdims=True)
    return np.stack([first, second, np.cross(first, second)], -1)


def camera_rays(stars, width, height, focal):
    v = np.stack([stars[:, 0] - width / 2, stars[:, 1] - height / 2, np.full(len(stars), focal)], -1)
    return v / np.linalg.norm(v, axis=1, keepdims=True)


def likely_orientations(stars, width, height, focals, catalogue):
    vectors, mags, _ = catalogue
    bright = vectors[mags < PAIR_MAGNITUDE]
    voters = vectors[mags < VOTING_MAGNITUDE]
    voter_tree = cKDTree(voters)
    density = len(voters) / WHOLE_SKY_SQUARE_DEGREES
    first, second = np.triu_indices(len(bright), 1)
    separations = np.arccos(np.clip((bright[first] * bright[second]).sum(1), -1, 1))
    order = np.argsort(separations)
    separations, first, second = separations[order], first[order], second[order]
    candidates = []
    for focal in focals:
        best = (-math.inf, None, focal)
        radius_deg = min(0.5, max(0.12, math.degrees(VOTE_RADIUS_PX / focal)))
        chord = 2 * math.sin(radius_deg * DEG / 2)
        chance = VOTING_STARS * density * math.pi * radius_deg ** 2
        rays = camera_rays(stars[:VOTING_STARS], width, height, focal)
        for a in range(PAIR_STARS):
            for b in range(a + 1, PAIR_STARS):
                angle = math.acos(np.clip(rays[a] @ rays[b], -1, 1))
                if angle < 3 * DEG:
                    continue
                lo, hi = np.searchsorted(separations, [angle * (1 - PAIR_ANGLE_SLACK), angle * (1 + PAIR_ANGLE_SLACK)])
                if hi <= lo:
                    continue
                ends = np.concatenate([first[lo:hi], second[lo:hi]]), np.concatenate([second[lo:hi], first[lo:hi]])
                rotations = triad(bright[ends[0]], bright[ends[1]]) @ triad(rays[a][None], rays[b][None])[0].T
                landed = np.einsum('hij,nj->hni', rotations, rays).reshape(-1, 3)
                distances, _ = voter_tree.query(landed, distance_upper_bound=chord)
                votes = np.isfinite(distances).reshape(len(rotations), -1).sum(1)
                k = votes.argmax()
                significance = (votes[k] - chance) / math.sqrt(chance + 1)
                if significance > best[0]:
                    best = (significance, rotations[k], focal)
        if best[1] is not None:
            candidates.append(best)
    return sorted(candidates, key=lambda candidate: -candidate[0])[:HYPOTHESES_REFINED]


def tangent_basis(ra, dec):
    east = np.array([-math.sin(ra), math.cos(ra), 0])
    north = np.array([-math.sin(dec) * math.cos(ra), -math.sin(dec) * math.sin(ra), math.cos(dec)])
    forward = np.array([math.cos(dec) * math.cos(ra), math.cos(dec) * math.sin(ra), math.sin(dec)])
    return east, north, forward


def standard_coordinates(vectors, tangent_point):
    east, north, forward = tangent_basis(*tangent_point)
    along = vectors @ forward
    return np.degrees(np.stack([vectors @ east / along, vectors @ north / along], -1)), along


def polynomial_terms(standard, order=3):
    xi, eta = standard[:, 0], standard[:, 1]
    columns = [np.ones_like(xi)]
    for degree in range(1, order + 1):
        columns += [xi ** (degree - q) * eta ** q for q in range(degree + 1)]
    return np.stack(columns, -1)


def clipped_fit(standard, pixels, order):
    terms = polynomial_terms(standard, order)
    kept = np.ones(len(terms), bool)
    for _ in range(5):
        coef, *_ = np.linalg.lstsq(terms[kept], pixels[kept], rcond=None)
        misses = np.linalg.norm(terms @ coef - pixels, axis=1)
        rms = math.sqrt(np.mean(misses[kept] ** 2))
        kept = misses < max(3 * rms, 1.0)
    return coef, rms, int(kept.sum())


def refine(stars, width, height, rotation, focal, catalogue):
    vectors, mags, _ = catalogue
    axis = rotation @ np.array([0, 0, 1.0])
    tangent_point = (math.atan2(axis[1], axis[0]) % (2 * math.pi), math.asin(axis[2]))
    seeds = stars[:60]
    landed = camera_rays(seeds, width, height, focal) @ rotation.T
    bright = vectors[mags < 5.5]
    distances, nearest = cKDTree(bright).query(landed, distance_upper_bound=2 * math.sin(0.25 * DEG))
    found = np.isfinite(distances)
    coef, rms, _ = clipped_fit(standard_coordinates(bright[nearest[found]], tangent_point)[0], seeds[found, :2], 1 if found.sum() < 15 else 2)
    return tangent_point, *grown_fit(stars, width, height, tangent_point, coef, rms, catalogue)


def grown_fit(stars, width, height, tangent_point, coef, rms, catalogue, schedule=REFINEMENT):
    vectors, mags, _ = catalogue
    star_tree = cKDTree(stars[:, :2])
    for limit, radius_floor, order in schedule:
        standard, along = standard_coordinates(vectors[mags < limit], tangent_point)
        standard = standard[along > 0.25]
        predicted = polynomial_terms(standard, 1 if len(coef) == 3 else 2 if len(coef) == 6 else 3) @ coef
        inside = (predicted[:, 0] > 0) & (predicted[:, 0] < width) & (predicted[:, 1] > 0) & (predicted[:, 1] < height)
        distances, star_index = star_tree.query(predicted[inside], distance_upper_bound=max(3 * rms, radius_floor))
        hit = np.isfinite(distances)
        _, first_hit = np.unique(star_index[hit], return_index=True)
        coef, rms, matched = clipped_fit(standard[inside][hit][first_hit], stars[star_index[hit][first_hit], :2], min(order, order_supported_by(len(first_hit))))
    return coef, rms, matched


def order_supported_by(star_count):
    return 3 if star_count >= STARS_FOR_CUBIC else 2 if star_count >= STARS_FOR_QUADRATIC else 1


def triangle_shapes(points, triples):
    corners = points[triples]
    sides = np.stack([np.linalg.norm(corners[:, (i + 1) % 3] - corners[:, (i + 2) % 3], axis=1) for i in range(3)], 1)
    order = np.argsort(sides, axis=1)
    sides = np.take_along_axis(sides, order, 1)
    return np.stack([sides[:, 1] / sides[:, 2], sides[:, 0] / sides[:, 1]], 1), np.take_along_axis(triples, order, 1)


def affines_through(sky_triangles, pixel_triangles):
    sky_edges = sky_triangles[:, 1:] - sky_triangles[:, :1]
    pixel_edges = pixel_triangles[:, 1:] - pixel_triangles[:, :1]
    solvable = np.abs(np.linalg.det(sky_edges)) > 0
    linear = np.linalg.solve(sky_edges[solvable], pixel_edges[solvable])
    offset = pixel_triangles[solvable, 0] - np.einsum('ni,nij->nj', sky_triangles[solvable, 0], linear)
    return np.concatenate([linear, offset[:, None]], 1)


def near_similarities(affines):
    stretch = np.linalg.svd(affines[:, :2], compute_uv=False)
    return affines[stretch[:, 1] >= SIMILARITY_ASPECT * stretch[:, 0]]


def vote_limit_map(voters, width, height):
    empty = np.ones((height + 1, width + 1), bool)
    columns, rows = np.floor(voters).astype(int).T
    empty[rows, columns] = False
    reachable = distance_transform_edt(empty) <= TRIANGLE_VOTE_RADIUS_PX + PIXEL_DIAGONAL
    reachable[-1], reachable[:, -1] = False, False
    return reachable


def vote_limits(affines, standard, reachable):
    height, width = reachable.shape[0] - 1, reachable.shape[1] - 1
    limits = []
    for start in range(0, len(affines), AFFINES_PER_BATCH):
        batch = affines[start:start + AFFINES_PER_BATCH]
        landed = standard @ batch[:, :2] + batch[:, 2:]
        columns = np.where((landed[..., 0] > 0) & (landed[..., 0] < width), landed[..., 0], width).astype(np.intp)
        rows = np.where((landed[..., 1] > 0) & (landed[..., 1] < height), landed[..., 1], height).astype(np.intp)
        limits.append(reachable[rows, columns].sum(axis=1))
    return np.concatenate(limits)


def votes_for(affine, standard, voter_tree, width, height):
    landed = standard @ affine[:2] + affine[2]
    inside = (landed[:, 0] > 0) & (landed[:, 0] < width) & (landed[:, 1] > 0) & (landed[:, 1] < height)
    distances, _ = voter_tree.query(landed[inside], distance_upper_bound=TRIANGLE_VOTE_RADIUS_PX)
    return np.isfinite(distances).sum()


def triangle_match(stars, width, height, standard):
    detected = stars[:TRIANGLE_DETECTIONS, :2]
    shapes, corners = triangle_shapes(detected, np.array(list(itertools.combinations(range(len(detected)), 3))))
    voters = stars[:TRIANGLE_VOTERS, :2]
    voter_tree = cKDTree(voters)
    reachable = vote_limit_map(voters, width, height)
    best_votes, best = 0, None
    for count in TRIANGLE_CATALOGUE_STARS:
        triples = np.array(list(itertools.combinations(range(min(count, len(standard))), 3)))
        catalogue_shapes, catalogue_corners = triangle_shapes(standard, triples)
        matches = cKDTree(catalogue_shapes).query_ball_point(shapes, TRIANGLE_SHAPE_SLACK)
        detected_index = np.repeat(np.arange(len(matches)), [len(candidates) for candidates in matches])
        if not len(detected_index):
            continue
        candidates = np.concatenate(matches).astype(int)
        affines = near_similarities(affines_through(standard[catalogue_corners[candidates]], detected[corners[detected_index]]))
        if not len(affines):
            continue
        limits = vote_limits(affines, standard, reachable)
        for index in np.argsort(-limits, kind='stable'):
            if limits[index] <= best_votes:
                break
            votes = votes_for(affines[index], standard, voter_tree, width, height)
            if votes > best_votes:
                best_votes, best = votes, affines[index]
    return None if best is None else best[[2, 0, 1]]


def roundness(region):
    rows, columns = np.nonzero(region)
    diameter = max(np.ptp(rows), np.ptp(columns)) + 1
    return len(rows) / (math.pi * diameter ** 2 / 4)


def eyepiece_field(rgb):
    height, width, _ = rgb.shape
    glow = gaussian_filter(rgb.mean(axis=2), max(height, width) * EYEPIECE_BLUR_FRACTION)
    border = np.median(np.concatenate([glow[0], glow[-1], glow[:, 0], glow[:, -1]]))
    inside = np.percentile(glow, 95)
    if inside < EYEPIECE_CONTRAST * border:
        return np.ones((height, width), bool)
    regions, _ = label(glow > (border + inside) / 2)
    sizes = np.bincount(regions.ravel())
    sizes[0] = 0
    field = binary_fill_holes(regions == sizes.argmax())
    if roundness(field) < EYEPIECE_ROUNDNESS:
        return np.ones((height, width), bool)
    margin = round(max(height, width) * EYEPIECE_EDGE_MARGIN_FRACTION)
    return binary_erosion(field, iterations=margin)


def gaia_cone(near, radius_degrees=GAIA_CONE_DEGREES, magnitude_limit=GAIA_MAGNITUDE_LIMIT, most=100000):
    query = urllib.parse.urlencode({
        '-source': 'I/355/gaiadr3', '-c': f'{near[0]:.4f} {near[1]:+.4f}', '-c.rd': radius_degrees,
        'Gmag': f'<{magnitude_limit}', '-out': 'RA_ICRS,DE_ICRS,Gmag', '-sort': 'Gmag', '-out.max': most,
    })
    for attempt in range(4):
        try:
            with urllib.request.urlopen(f'{GAIA_CONE}?{query}', timeout=120) as response:
                text = response.read().decode()
            break
        except OSError:
            if attempt == 3:
                raise
            time.sleep(5)
    rows = np.array([[float(value) for value in line.split('\t')] for line in text.splitlines() if line[:1].isdigit()])
    ra, dec = np.radians(rows[:, 0]), np.radians(rows[:, 1])
    return np.stack([np.cos(dec) * np.cos(ra), np.cos(dec) * np.sin(ra), np.sin(dec)], -1), rows[:, 2], None


def triangle_attempts(rgb, mask, tangent_point, catalogue, search_degrees, schedule):
    height, width, _ = rgb.shape
    vectors, mags, _ = catalogue
    standard, along = standard_coordinates(vectors, tangent_point)
    nearby = (along > 0.5) & (np.hypot(*standard.T) < search_degrees)
    standard = standard[nearby][np.argsort(mags[nearby])]
    attempts = []
    for diffuse_glow_removed in (True, False):
        stars = detect_stars(rgb, mask, diffuse_glow_removed)
        affine = triangle_match(stars, width, height, standard)
        if affine is not None:
            attempts.append((tangent_point, *grown_fit(stars, width, height, tangent_point, affine, TRIANGLE_VOTE_RADIUS_PX, catalogue, schedule)))
    return attempts


def solve_near(rgb, near, catalogue):
    tangent_point = tuple(math.radians(angle) for angle in near)
    mask = eyepiece_field(rgb)
    vectors, mags, hips = catalogue
    bright = mags < NEAR_CATALOGUE_LIMIT
    attempts = triangle_attempts(rgb, mask, tangent_point, (vectors[bright], mags[bright], hips[bright]), NEAR_SEARCH_DEGREES, REFINEMENT)
    if not any(trustworthy(attempt) for attempt in attempts):
        attempts += triangle_attempts(rgb, mask, tangent_point, gaia_cone(near), GAIA_CONE_DEGREES, GAIA_REFINEMENT)
    return mask, attempts


def standard_at_pixel(coef, pixel):
    linear = coef[1:3].T
    s = np.linalg.solve(linear, pixel - coef[0])
    for _ in range(30):
        step = 1e-4
        here = polynomial_terms(s[None])[0] @ coef
        jacobian = np.stack([(polynomial_terms((s + d)[None])[0] @ coef - here) / step for d in np.eye(2) * step], -1)
        s = s - np.linalg.solve(jacobian, here - pixel)
    return s


def sky_from_standard(standard, tangent_point):
    east, north, forward = tangent_basis(*tangent_point)
    xi, eta = np.radians(standard)
    v = forward + xi * east + eta * north
    return v / np.linalg.norm(v)


def ra_dec(v):
    return [round(math.degrees(math.atan2(v[1], v[0])) % 360, 5), round(math.degrees(math.asin(v[2])), 5)]


def trustworthy(attempt):
    _, _, rms, matched = attempt
    return rms <= MAXIMUM_ACCEPTED_RMS_PX and matched >= MINIMUM_MATCHED_STARS


def solve(path, catalogue, near):
    image, focal35, taken = load_photo(path)
    rgb = np.asarray(image, dtype=np.float32) / 255
    if near:
        mask, attempts = solve_near(rgb, near, catalogue)
    else:
        mask, attempts = solve_wide(rgb, focal35, catalogue)
    if not attempts:
        raise RuntimeError(f'{path.name}: no orientation found')
    trusted = [attempt for attempt in attempts if trustworthy(attempt)]
    if not trusted:
        _, _, rms, matched = min(attempts, key=lambda attempt: attempt[2])
        raise RuntimeError(f'{path.name}: best fit matches {matched} stars and misses them by {rms:.1f} px on average, so it is probably wrong')
    tangent_point, coef, rms, matched = min(trusted, key=lambda attempt: attempt[2])
    return image, mask, taken, tangent_point, coef, rms, matched


def solve_wide(rgb, focal35, catalogue):
    height, width, _ = rgb.shape
    mask = sky_mask(rgb)
    diagonal = math.hypot(width, height)
    if focal35:
        focals = diagonal / 2 / (FULL_FRAME_DIAGONAL_MM / 2 / focal35) * np.array([1, 0.96, 1.04, 0.92, 1.08, 0.88, 1.12])
    else:
        focals = diagonal / 2 / np.tan(np.radians(np.arange(20, 110, 4)) / 2)
    attempts = []
    for diffuse_glow_removed in (True, False):
        stars = detect_stars(rgb, mask, diffuse_glow_removed)
        for _, rotation, focal in likely_orientations(stars, width, height, focals, catalogue):
            attempts.append(refine(stars, width, height, rotation, focal, catalogue))
    return mask, attempts


def deep_sky_label(target):
    sky = json.loads(SKY.read_text(encoding='utf-8'))
    ra0, dec0 = (math.radians(angle) for angle in target)
    def separation(item):
        ra, dec = math.radians(item['ra']), math.radians(item['dec'])
        return math.degrees(math.acos(min(1, math.sin(dec) * math.sin(dec0) + math.cos(dec) * math.cos(dec0) * math.cos(ra - ra0))))
    nearest = min(sky['deepSky'], key=separation)
    if separation(nearest) > TARGET_NAME_DEGREES:
        return None
    name = min(nearest['names'], key=len, default=None)
    messier = nearest['messier'] and f"M{nearest['messier']}"
    if name:
        return f'{name} ({messier})' if messier else name
    return messier or nearest['designation']


def constellation_title(tangent_point, coef, width, height, mask):
    sky = json.loads(SKY.read_text(encoding='utf-8'))
    raw = np.fromfile(STARS, dtype=CATALOGUE_DTYPE)
    where = {int(hip): i for i, hip in enumerate(raw['hip'])}
    counts = {}
    closeness = {}
    for figure in sky['figures']:
        hips = [hip for line in figure['lines'] for hip in line if hip in where]
        if not hips:
            continue
        idx = np.array([where[hip] for hip in set(hips)])
        ra, dec = np.radians(raw['ra'][idx].astype(np.float64)), np.radians(raw['dec'][idx].astype(np.float64))
        vectors = np.stack([np.cos(dec) * np.cos(ra), np.cos(dec) * np.sin(ra), np.sin(dec)], -1)
        standard, along = standard_coordinates(vectors, tangent_point)
        closeness[figure['name']] = along.max()
        pixels = polynomial_terms(standard) @ coef
        cells = (pixels / (width / mask.shape[1])).astype(int)
        visible = (along > 0.3) & (pixels[:, 0] >= 0) & (pixels[:, 0] < width) & (pixels[:, 1] >= 0) & (pixels[:, 1] < height)
        visible[visible] &= mask[np.clip(cells[visible, 1], 0, mask.shape[0] - 1), np.clip(cells[visible, 0], 0, mask.shape[1] - 1)]
        if visible.sum():
            counts[figure['name']] = visible.sum() / len(idx)
    if not counts:
        return max(closeness, key=closeness.get)
    ranked = sorted(counts, key=counts.get, reverse=True)
    return ' & '.join(ranked[:2])


def to_linear(srgb):
    return np.where(srgb <= 0.04045, srgb / 12.92, ((srgb + 0.055) / 1.055) ** 2.4)


def to_srgb(linear):
    linear = np.clip(linear, 0, 1)
    return np.where(linear <= 0.0031308, linear * 12.92, 1.055 * linear ** (1 / 2.4) - 0.055)


def glow_terms(u, v):
    return np.stack([u ** (d - q) * v ** q for d in range(GLOW_DEGREE + 1) for q in range(d + 1)], -1)


def without_sky_glow(rgb, mask, away_from_milky_way):
    linear = to_linear(rgb)
    h, w, _ = linear.shape
    cell = max(h, w) // GLOW_CELLS_ACROSS
    gh, gw = h // cell, w // cell
    tiles = linear[:gh * cell, :gw * cell].reshape(gh, cell, gw, cell, 3).transpose(0, 2, 1, 3, 4).reshape(gh, gw, -1, 3)
    floor = np.percentile(tiles, GLOW_FLOOR_PERCENTILE, axis=2)
    ys, xs = np.mgrid[0:gh, 0:gw]
    sky = full_size(mask, gh, gw)
    terms = glow_terms((xs + 0.5) / gw - 0.5, (ys + 0.5) / gh - 0.5)[sky]
    levels = floor[sky]
    kept = np.ones(len(terms), bool)
    for _ in range(10):
        coef, *_ = np.linalg.lstsq(terms[kept], levels[kept], rcond=None)
        excess = (levels - terms @ coef).mean(axis=1)
        sigma = 1.4826 * np.median(np.abs(excess[kept]))
        kept = (excess < 1.5 * sigma) & (excess > -4 * sigma)
    ys, xs = np.mgrid[0:h:GLOW_SAMPLE_STEP, 0:w:GLOW_SAMPLE_STEP]
    coarse = glow_terms((xs + 0.5) / w - 0.5, (ys + 0.5) / h - 0.5) @ coef
    glow = np.stack([zoom(coarse[..., c], (h / coarse.shape[0], w / coarse.shape[1]), order=1)[:h, :w] for c in range(3)], -1)
    residual = linear - glow
    if away_from_milky_way is None:
        return to_srgb(residual + BLACK_LEVEL)
    weights = star_free_sky(residual @ LUMA, mask)
    local = np.stack(weighted_blur([residual[..., c] for c in range(3)], weights, LOCAL_GLOW_FRACTION * max(h, w)), -1)
    flattened = residual - away_from_milky_way[..., None] * local + BLACK_LEVEL
    return to_srgb(without_colour_blotches(flattened, weights))


def star_free_sky(brightness, mask):
    smooth = gaussian_filter(brightness, 1.5)
    floor = gaussian_filter(minimum_filter(smooth, STAR_HALO_PX * 2), STAR_HALO_PX * 2)
    excess = smooth - floor
    sky = full_size(mask, *brightness.shape)
    noise = 1.4826 * np.median(np.abs(excess[sky] - np.median(excess[sky])))
    quiet = sky & (excess < STAR_FREE_SIGMAS * noise)
    return minimum_filter(quiet, STAR_HALO_PX).astype(np.float32)


def weighted_blur(planes, weights, sigma):
    h, w = weights.shape
    shrink = max(1, int(sigma // BLUR_BIN_SIGMAS))
    bh, bw = h // shrink, w // shrink

    def binned(values):
        return values[:bh * shrink, :bw * shrink].reshape(bh, shrink, bw, shrink).mean(axis=(1, 3))

    coverage = np.maximum(gaussian_filter(binned(weights), sigma / shrink), MIN_SKY_COVERAGE)
    return [zoom(gaussian_filter(binned(plane * weights), sigma / shrink) / coverage, (h / bh, w / bw), order=1)[:h, :w] for plane in planes]


def without_colour_blotches(linear, weights):
    brightness = linear @ LUMA
    red_tint, blue_tint = weighted_blur([linear[..., 0] - brightness, linear[..., 2] - brightness], weights, BLOTCH_FRACTION * max(brightness.shape))
    red, blue = linear[..., 0] - red_tint, linear[..., 2] - blue_tint
    green = (brightness - LUMA[0] * red - LUMA[2] * blue) / LUMA[1]
    return np.stack([red, green, blue], -1)


def smoothstep(low, high, x):
    t = np.clip((x - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def away_from_milky_way(coef, tangent_point, height, width):
    ys, xs = np.linspace(0, height, LATITUDE_GRID), np.linspace(0, width, LATITUDE_GRID)
    latitude = np.array([[math.degrees(math.asin(np.clip(sky_from_standard(standard_at_pixel(coef, np.array([x, y])), tangent_point) @ GALACTIC_NORTH, -1, 1))) for x in xs] for y in ys])
    fade = smoothstep(*MILKY_WAY_FADE_LATITUDES, np.abs(latitude))
    return zoom(fade, (height / LATITUDE_GRID, width / LATITUDE_GRID), order=1)[:height, :width]


def soft_alpha(mask, width, height):
    sky = np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).resize((width, height), Image.BILINEAR)) > 127
    ramp = np.clip(distance_transform_edt(np.pad(sky, 1, constant_values=True))[1:-1, 1:-1] / (MASK_FEATHER_FRACTION * max(width, height)), 0, 1)
    return Image.fromarray((ramp * ramp * (3 - 2 * ramp) * 255 + 0.5).astype(np.uint8))


def planets_on_sky(taken, tangent_point, coef, width, height, mask):
    if taken is None:
        return []
    when = Time(taken.astimezone(timezone.utc).replace(tzinfo=None), scale='utc')
    found = []
    for name in PLANETS:
        position = get_body(name.lower(), when)
        ra, dec = position.ra.radian, position.dec.radian
        direction = np.array([math.cos(dec) * math.cos(ra), math.cos(dec) * math.sin(ra), math.sin(dec)])
        standard, along = standard_coordinates(direction[None], tangent_point)
        if along[0] <= 0:
            continue
        x, y = polynomial_terms(standard)[0] @ coef
        if not (0 <= x < width and 0 <= y < height):
            continue
        if mask[int(y * mask.shape[0] / height), int(x * mask.shape[1] / width)]:
            found.append({'name': name, 'position': ra_dec(direction)})
    return found


def write_photo(path, catalogue, manifest, near, night):
    image, mask, taken, tangent_point, coef, rms, matched = solve(path, catalogue, near)
    when = taken or (night and datetime.combine(night, UNKNOWN_TIME_OF_NIGHT).astimezone())
    coef = np.vstack([coef, np.zeros((10 - len(coef), 2))])
    width, height = image.size
    shrink = min(1, OUTPUT_LONG_SIDE / max(width, height))
    out_size = (round(width * shrink), round(height * shrink))
    photo_id = taken.strftime('%Y-%m-%d-%H%M%S') if taken else path.stem.replace(' ', '-')
    away = None if near else away_from_milky_way(coef, tangent_point, height, width)
    flattened = without_sky_glow(np.asarray(image, dtype=np.float32) / 255, mask, away)
    out = Image.fromarray((flattened * 255 + 0.5).astype(np.uint8)).resize(out_size, Image.LANCZOS)
    out.putalpha(soft_alpha(mask, *out_size))
    PHOTO_DIR.mkdir(exist_ok=True)
    out.save(PHOTO_DIR / f'{photo_id}.webp', quality=WEBP_QUALITY, method=6)
    corners = [standard_at_pixel(coef, np.array(p, float)) for p in [(0, 0), (width, 0), (0, height), (width, height)]]
    axis = tangent_basis(*tangent_point)[2]
    radius = max(math.degrees(math.acos(np.clip(sky_from_standard(c, tangent_point) @ axis, -1, 1))) for c in corners)
    centre = sky_from_standard(standard_at_pixel(coef, np.array([width / 2, height / 2])), tangent_point)
    entry = {
        'id': photo_id,
        'title': (near and deep_sky_label(near)) or constellation_title(tangent_point, coef, width, height, mask),
        'date': when.strftime('%Y-%m-%d') if when else None,
        **({'layer': 'dwarfMini'} if from_dwarf_mini(path) else {}),
        'src': f'photos/{photo_id}.webp',
        'size': list(out_size),
        'centre': ra_dec(centre),
        'radiusDegrees': round(radius * 1.02, 3),
        'tangentPoint': ra_dec(tangent_basis(*tangent_point)[2]),
        'pixelFromStandard': {axis_name: [float(f'{c * shrink:.9g}') for c in coef[:, i]] for i, axis_name in enumerate('xy')},
        'fit': {'stars': matched, 'rmsPixels': round(rms * shrink, 2)},
        'planets': planets_on_sky(when, tangent_point, coef, width, height, mask),
    }
    manifest[photo_id] = entry
    print(f"{path.name} -> {photo_id}: {entry['title']}, centre {entry['centre']}, {matched} stars, {rms:.2f} px rms{''.join(f", {planet['name']} at {planet['position']}" for planet in entry['planets'])}")


if __name__ == '__main__':
    catalogue = load_catalogue()
    manifest = {entry['id']: entry for entry in json.loads(MANIFEST.read_text(encoding='utf-8'))} if MANIFEST.exists() else {}
    near = None
    night = None
    for argument in sys.argv[1:]:
        if argument.startswith('--near='):
            near = tuple(float(angle) for angle in argument[len('--near='):].split(','))
        elif argument.startswith('--date='):
            night = date.fromisoformat(argument[len('--date='):])
        else:
            write_photo(Path(argument), catalogue, manifest, near, night)
    MANIFEST.write_text(json.dumps(sorted(manifest.values(), key=lambda entry: entry['date'] or ''), indent=1), encoding='utf-8')
