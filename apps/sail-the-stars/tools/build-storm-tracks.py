"""Pack the tracks of every storm since 1980 that reached hurricane strength, for Sail the Stars to draw on Earth.

Usage: python -I tools/build-storm-tracks.py <IBTrACS.since1980.v04r01.nc>   (needs numpy and h5py)

Source: NOAA NCEI, International Best Track Archive for Climate Stewardship, version 4r01 (Knapp and others 2010).
https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-stewardship-ibtracs/v04r01/access/netcdf/

File, little-endian:
  uint16 storms
  per storm: uint16 first step since 1980 began, int16 latitude and int16 longitude in tenths of a degree,
             uint8 gale radius / 4 km (0 unknown), uint8 places
  per place, in the same order: int8 change of latitude, int8 change of longitude, uint8 wind / 5 knots
"""

import sys
from pathlib import Path

import h5py
import numpy as np

OUT = Path(__file__).resolve().parent.parent / 'data' / 'planets' / 'storm-tracks.bin'
STEP_DAYS = 0.5
FIRST_DAY = (np.datetime64('1980-01-01') - np.datetime64('1858-11-17')).astype(int)
HURRICANE_KNOTS = 64
GALE_KNOTS = 34
KM_PER_NAUTICAL_MILE = 1.852
GALE_RADIUS_UNIT_KM = 4
WIND_UNIT_KNOTS = 5
NO_LONGER_TROPICAL = b'ET'


def known(values):
    return np.where(values < 0, np.nan, values.astype(float))


def tropical_part(wind, nature):
    strong = np.flatnonzero((wind >= GALE_KNOTS) & (nature != NO_LONGER_TROPICAL))
    return slice(strong[0], strong[-1] + 1)


def gale_radius_km(radii, wind):
    at_strength = radii[wind >= HURRICANE_KNOTS]
    return np.nanmedian(at_strength) * KM_PER_NAUTICAL_MILE if np.isfinite(at_strength).any() else 0


def packed(days, latitude, longitude, wind, gale_km):
    steps = np.arange(np.ceil(days[0] / STEP_DAYS), np.floor(days[-1] / STEP_DAYS) + 1)
    at = steps * STEP_DAYS
    tenths = [np.round(10 * np.interp(at, days, values)).astype(int) for values in (latitude, np.degrees(np.unwrap(np.radians(longitude))))]
    moved = np.stack([np.diff(values, prepend=values[0]) for values in tenths], 1)
    if len(steps) < 2 or np.abs(moved).max() > 127:
        return None
    places = np.zeros(len(steps), dtype=[('moved', 'i1', 2), ('wind', 'u1')])
    places['moved'] = moved
    places['wind'] = np.round(np.interp(at, days, wind) / WIND_UNIT_KNOTS)
    first_longitude = (tenths[1][0] + 1800) % 3600 - 1800
    header = np.array([(steps[0], tenths[0][0], first_longitude, round(gale_km / GALE_RADIUS_UNIT_KM), len(steps))],
                      dtype=[('first', '<u2'), ('latitude', '<i2'), ('longitude', '<i2'), ('gale', 'u1'), ('places', 'u1')])
    return header.tobytes(), places.tobytes()


def main():
    with h5py.File(sys.argv[1]) as archive:
        fields = {name: archive[name][:] for name in ('time', 'lat', 'lon', 'usa_wind', 'usa_r34', 'nature', 'track_type')}
    storms = []
    left_out = 0
    for i, track_type in enumerate(fields['track_type']):
        wind = known(fields['usa_wind'][i])
        if b''.join(track_type).startswith(b'spur') or not (wind >= HURRICANE_KNOTS).any():
            continue
        seen = np.isfinite(wind)
        wind = wind[seen]
        part = tropical_part(wind, np.array([b''.join(letters) for letters in fields['nature'][i][seen]]))
        days = fields['time'][i][seen][part] - FIRST_DAY
        radii = np.maximum(fields['usa_r34'][i][seen][part].astype(float), 0).mean(1)
        quadrant_mean = np.where(radii > 0, radii, np.nan)
        storm = packed(days, fields['lat'][i][seen][part], fields['lon'][i][seen][part], wind[part], gale_radius_km(quadrant_mean, wind[part]))
        if storm is None:
            left_out += 1
        else:
            storms.append(storm)
    storms.sort(key=lambda storm: int.from_bytes(storm[0][:2], 'little'))
    data = len(storms).to_bytes(2, 'little') + b''.join(header for header, _ in storms) + b''.join(places for _, places in storms)
    OUT.write_bytes(data)
    print(f'{len(storms)} storms, {left_out} left out, {len(data)} bytes')


main()
