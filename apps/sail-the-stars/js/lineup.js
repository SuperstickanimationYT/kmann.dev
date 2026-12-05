import { DEGREES } from './milky-way.js';
import { add, cross, dot, normalize, scale, subtract } from './vectors.js';

export const LINEUP_FIELD_HEIGHT = 8 * DEGREES;
export const ORBIT_SAMPLE_MS = 3600000;
const STAR_SHARE_OF_ROW = 0.1;
const GAP_SHARE_OF_MEAN_WIDTH = 0.5;
const ROW_SHARE_OF_WIDTH = 0.92;
const WIDEST_SHARE_OF_HEIGHT = 0.6;
const LIGHT_FROM_CAMERA = 60 * DEGREES;
const NOT_PLANETS = ['star', 'mirror', 'wormhole', 'craft'];

const isPlanet = (body) => !body.parent && !body.dwarf && !NOT_PLANETS.includes(body.kind);
const isPrimaryStar = (body) => body.kind === 'star' && !body.companion;
const drawnAsEdge = (star) => star && !star.hole && !star.pulsar;
const reachKm = (body) => Math.max(body.radiusKm, body.rings ? body.ringOuterKm : 0);

export const canLineUp = (bodies) => Boolean(bodies?.some(isPlanet));

function orbitPole(body, later, star) {
  const bodyLater = later.find(({ name }) => name === body.name);
  if (!bodyLater) return star?.north ?? body.north;
  const starNow = star?.fromSunKm ?? [0, 0, 0];
  const starLater = later.find(({ name }) => name === star?.name)?.fromSunKm ?? starNow;
  const outward = subtract(body.fromSunKm, starNow);
  return normalize(cross(outward, subtract(subtract(bodyLater.fromSunKm, starLater), outward)));
}

export function lineUp(bodies, later) {
  const primary = bodies.find(isPrimaryStar);
  const star = drawnAsEdge(primary) ? primary : null;
  const fromStar = (body) => body.orbit?.a ?? Math.hypot(...subtract(body.fromSunKm, primary?.fromSunKm ?? [0, 0, 0]));
  const planets = bodies.filter(isPlanet).sort((a, b) => fromStar(a) - fromStar(b));
  const widths = planets.map((planet) => 2 * reachKm(planet));
  const planetsWidth = widths.reduce((sum, width) => sum + width, 0);
  const gap = (GAP_SHARE_OF_MEAN_WIDTH * planetsWidth) / planets.length;
  const starWidth = star ? (STAR_SHARE_OF_ROW / (1 - STAR_SHARE_OF_ROW)) * (planetsWidth + gap * planets.length) : 0;
  const rowWidth = (star ? starWidth + gap : 0) + planetsWidth + gap * (planets.length - 1);
  const slots = star ? [{ name: star.name, acrossKm: -rowWidth / 2 + starWidth - star.radiusKm }] : [];
  let cursor = -rowWidth / 2 + (star ? starWidth + gap : 0);
  for (const planet of planets) {
    slots.push({ name: planet.name, acrossKm: cursor + reachKm(planet), radiusKm: planet.radiusKm, reachKm: reachKm(planet), pole: orbitPole(planet, later, primary) });
    cursor += 2 * reachKm(planet) + gap;
  }
  return { slots, rowWidth, widestRadiusKm: Math.max(...planets.map(({ radiusKm }) => radiusKm)), withStar: Boolean(star) };
}

function turning(from, fromUp, to, toUp) {
  const across = normalize(subtract(fromUp, scale(from, dot(from, fromUp))));
  const third = cross(from, across);
  const toThird = cross(to, toUp);
  return (vector) => add(add(scale(to, dot(from, vector)), scale(toUp, dot(across, vector))), scale(toThird, dot(third, vector)));
}

function standIn(body, turn, light) {
  return {
    ...body,
    sunward: light,
    north: turn(body.north),
    meridian: turn(body.meridian),
    cloudMeridian: body.cloudMeridian && turn(body.cloudMeridian),
    otherSuns: body.otherSuns?.map((sun) => ({ ...sun, toward: turn(sun.toward) })),
    eclipsers: [],
    sunlitShare: body.lightShare ?? 1,
  };
}

export function lineupInView({ slots, rowWidth, widestRadiusKm, withStar }, bodyNamed, { basis, tanHalf, room }) {
  const [width, height] = [(room.right - room.left) * tanHalf[0], (room.top - room.bottom) * tanHalf[1]];
  const upright = height > width;
  const [alongTan, acrossTan] = upright ? [height, width] : [width, height];
  const along = upright ? scale(basis.up, -1) : basis.right;
  const nameSide = upright ? basis.right : scale(basis.up, -1);
  const distanceKm = Math.max(rowWidth / (ROW_SHARE_OF_WIDTH * alongTan), (2 * widestRadiusKm) / (WIDEST_SHARE_OF_HEIGHT * acrossTan));
  const centre = add(scale(basis.right, ((room.left + room.right) / 2) * tanHalf[0]), scale(basis.up, ((room.top + room.bottom) / 2) * tanHalf[1]));
  const light = normalize(add(scale(basis.right, -Math.sin(LIGHT_FROM_CAMERA)), scale(basis.forward, -Math.cos(LIGHT_FROM_CAMERA))));
  const seen = slots.map(({ name, acrossKm, radiusKm, reachKm: reach, pole }) => {
    const body = bodyNamed(name);
    const offsetKm = add(scale(add(basis.forward, centre), distanceKm), scale(along, acrossKm));
    return { body: pole ? standIn(body, turning(body.sunward, pole, light, basis.up), light) : body, offsetKm, nameAtKm: pole && add(offsetKm, scale(nameSide, upright ? reach : radiusKm)) };
  });
  return { seen, upright, starOffsetKm: withStar ? seen[0].offsetKm : scale(basis.forward, -distanceKm) };
}
