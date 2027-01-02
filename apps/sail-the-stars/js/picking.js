import { HORIZON_KM_PER_SUN } from './black-holes.js';
import { LY_PER_PC } from './milky-way.js';
import { formatDistance } from './practice.js';
import { NEUTRON_STAR_RADIUS_KM } from './pulsars.js';
import { settlementShown } from './settlements.js';
import { KM_PER_PC } from './solar-system.js';
import { simNow } from './sim-clock.js';
import { flightDates } from './spacecraft.js';
import { KIND } from './stars.js';
import { speculationShown } from './speculation.js';
import { temperatureFromColour } from './stellar-properties.js';
import { spokenHost } from './wormholes.js';

const SUN_ABSOLUTE_MAGNITUDE = 4.83;
const SUN_KELVIN = 5772;
const UNNAMED_STAR = 'Unnamed star';
const ESTIMATED_MASS = { measured: '', least: 'at least ', guessed: 'about ' };
const MINUTES_PER_YEAR = 525960;
const MINUTES_PER_DAY = 1440;
const SPECTRAL_CLASSES = [
  [30000, 'O'],
  [10500, 'B'],
  [7500, 'A'],
  [6000, 'F'],
  [5200, 'G'],
  [3700, 'K'],
  [0, 'M'],
];
const BODY_KINDS = {
  star: 'Star',
  rocky: 'Rocky planet',
  clouded: 'Cloud-covered planet',
  ocean: 'Ocean world',
  giant: 'Giant planet',
  hazy: 'Hazy world',
};
const STAR_KINDS = {
  [KIND.sun]: 'Our star',
  [KIND.catalogue]: 'Catalogued star (Hipparcos)',
  [KIND.cluster]: 'Simulated young star',
  [KIND.field]: 'Simulated star',
  [KIND.galaxy]: 'Simulated star',
};

const spectralClass = (kelvin) => SPECTRAL_CLASSES.find(([floor]) => kelvin >= floor)[1];
const magnitude = (value) => value.toFixed(2);

const visualLuminosity = (absolute) => 10 ** (0.4 * (SUN_ABSOLUTE_MAGNITUDE - absolute));
const totalLuminosity = ({ radius, kelvin }) => radius ** 2 * (kelvin / SUN_KELVIN) ** 4;

function formatLuminosity(solar) {
  if (solar >= 100) return `${Math.round(solar).toLocaleString('en')} × Sun`;
  if (solar >= 0.01) return `${solar.toPrecision(2)} × Sun`;
  return `${solar.toExponential(1)} × Sun`;
}

function formatLightTravel(parsecs) {
  const years = parsecs * LY_PER_PC;
  const minutes = years * MINUTES_PER_YEAR;
  if (years >= 100) return `${Math.round(years).toLocaleString('en')} years ago`;
  if (years >= 1) return `${years.toFixed(1)} years ago`;
  if (minutes >= MINUTES_PER_DAY) return `${(minutes / MINUTES_PER_DAY).toFixed(1)} days ago`;
  if (minutes >= 1) return `${minutes.toFixed(1)} minutes ago`;
  return `${(minutes * 60).toFixed(1)} seconds ago`;
}

const formatKm = (km) => formatDistance(km / KM_PER_PC);

const GENERATED = 'procedurally generated';
const ONLY_PLAUSIBLE = 'not real, only plausible and consistent with physics.';
function notRealPlanets({ planets, madeUp, companions = [] }) {
  const madeUpParts = [companions.length && (companions.length === 1 ? 'companion star' : 'companion stars'), planets.length && 'planets'].filter(Boolean);
  if (!madeUp || !madeUpParts.length) return '';
  const plural = madeUpParts.length > 1 || companions.length > 1 || (!companions.length && planets.length);
  return `The ${madeUpParts.join(' and ')} ${plural ? 'are' : 'is'} ${ONLY_PLAUSIBLE}`;
}
const notRealPlanet = ({ madeUp, civilization, speculative }) => speculative ?? (madeUp ? `This planet is ${ONLY_PLAUSIBLE}${civilization && speculationShown() ? ' Its civilization is speculation.' : ''}` : '');

const alongsideCatalogueName = (iauName, catalogueName, kind) => (iauName ? `${catalogueName} · ${kind}` : kind);

const planetCount = (count, source) => `${count} ${source} planet${count === 1 ? '' : 's'}`;

function holeKind({ hole, planets }) {
  const source = hole.measured ? 'Black hole' : 'Simulated black hole';
  if (hole.glowing) return `${source} at the centre of the Milky Way`;
  return planets.length ? `${source} with ${planetCount(planets.length, GENERATED)}` : source;
}

const KM_PER_SUN_RADIUS = 695700;
const formatSuns = (suns) => `${Number(suns.toPrecision(3)).toLocaleString('en')} × Sun`;

function holeFacts(pick) {
  const { hole } = pick.hostData;
  const former = hole.star && [
    [hole.measured ? 'Was once, if it formed alone' : 'Was once', `a star of ${formatSuns(hole.star.suns)}`],
    ['Largest radius as a star', `about ${formatKm(hole.star.largestRadiusSuns * KM_PER_SUN_RADIUS)}`],
  ];
  return {
    title: pick.name,
    kind: holeKind(pick.hostData),
    facts: [
      ['Distance', formatDistance(pick.distance)],
      ['Mass', formatSuns(hole.suns)],
      ['Radius of event horizon', formatKm(hole.suns * HORIZON_KM_PER_SUN)],
      ...(former ?? []),
    ],
    note: notRealPlanets(pick.hostData),
  };
}

function starKind(pick) {
  const { madeUp } = pick.hostData ?? {};
  const planets = (pick.hostData?.planets ?? []).filter(({ speculative }) => !speculative);
  if (planets.length && !madeUp) return `Star with ${planetCount(planets.length, 'known')} here`;
  if (planets.length) return `${STAR_KINDS[pick.kind]} with ${planetCount(planets.length, GENERATED)}`;
  return pick.key?.home ? `${STAR_KINDS[pick.kind]} in ${pick.key.home}` : STAR_KINDS[pick.kind];
}

const companionFacts = (companions) =>
  companions.map(({ label, around, kelvin, orbit }) => [`Star ${label}`, `class ${spectralClass(kelvin)}, ${orbit.a.toPrecision(2)} AU from ${around}`]);

function starFacts(pick) {
  const apparent = pick.absolute + 5 * Math.log10(pick.distance / 10);
  const kelvin = pick.hostData?.kelvin ?? temperatureFromColour(pick.colour);
  const named = pick.hostData || pick.kind === KIND.sun || pick.kind === KIND.catalogue || pick.key?.home;
  return {
    title: pick.kind === KIND.sun ? 'Sun' : (named && (pick.iauName ?? pick.name)) || UNNAMED_STAR,
    kind: alongsideCatalogueName(pick.iauName, pick.name, starKind(pick)),
    facts: [
      ['Distance', formatDistance(pick.distance)],
      ['Brightness from here', `magnitude ${magnitude(apparent)}`],
      ['Absolute magnitude', magnitude(pick.absolute)],
      ['Luminosity', formatLuminosity(pick.hostData ? totalLuminosity(pick.hostData) : visualLuminosity(pick.absolute))],
      ['Surface', `${Math.round(kelvin / 100) * 100} K, class ${spectralClass(kelvin)}`],
      ...companionFacts(pick.hostData?.companions ?? []),
      ['Light left it', formatLightTravel(pick.distance)],
    ],
    note: pick.hostData && notRealPlanets(pick.hostData),
  };
}

const GENERATED_KINDS = { rocky: 'Procedurally generated rocky planet', hazy: 'Procedurally generated small gas planet', giant: 'Procedurally generated giant planet' };

function exoplanetKind({ kind, invented, looks, civilization, madeUp, speculative, thickAir }) {
  const peopled = civilization && speculationShown();
  if (speculative) return 'Proposed planet, probably not real; clouds and ring made up';
  if (madeUp) return `${GENERATED_KINDS[kind]}${peopled ? ' with a civilization' : ''}`;
  const world = invented?.openSea ? 'Water world under ice' : 'Rocky planet';
  if (peopled) return `${world}, surface and civilization made up`;
  if (looks && !invented.wet) return 'Rocky planet, surface made up; air and water unknown, shown bare';
  if (thickAir) return 'Lava world under thick air; surface and air thickness made up';
  if (invented) return `${world}, surface made up`;
  return kind === 'hazy' ? 'Small gas planet, clouds made up' : 'Giant planet, clouds made up';
}

function formatPeriod(days) {
  return days < 1000 ? `${days.toPrecision(3)} days` : `${(days / 365.25).toPrecision(3)} years`;
}

function exoplanetFacts(body, facts) {
  const { earthRadii, earthMasses, radiusMeasured, massKnown, periodDays, kelvin, moons } = body.measured;
  return {
    title: body.iauName ?? body.name,
    kind: alongsideCatalogueName(body.iauName, body.name, exoplanetKind(body)),
    facts: [
      facts[0],
      ['Radius', `${radiusMeasured ? '' : 'about '}${earthRadii.toPrecision(3)} × Earth`],
      ['Mass', `${ESTIMATED_MASS[massKnown]}${Number(earthMasses.toPrecision(3)).toLocaleString('en')} × Earth`],
      ['Orbits', body.hostStarName ?? body.hostIauName ?? body.host],
      [body.litFrom ? 'From the black hole' : 'From its star', `${body.sunDistanceAu.toPrecision(3)} AU`],
      ['Year', formatPeriod(periodDays)],
      ['Temperature', `about ${Math.round(kelvin)} K`],
      ...(moons ? [['Moons', moons.length ? String(moons.length) : 'none']] : []),
    ],
    note: notRealPlanet(body),
  };
}

const MOON_EARTH_MASSES = 0.0123;
const formatMoonMasses = (earthMasses) => (earthMasses / MOON_EARTH_MASSES).toLocaleString('en', { maximumSignificantDigits: 2 });

function exomoonFacts(body, facts) {
  const { earthMasses, aKm, retrograde, periodDays, kelvin } = body.measured;
  return {
    title: body.name,
    kind: `Procedurally generated moon of ${body.parent}`,
    facts: [
      ...facts,
      ['Mass', `${formatMoonMasses(earthMasses)} × the Moon`],
      ['From its planet', `${Math.round(aKm).toLocaleString('en')} km`],
      ['Goes round', retrograde ? "against the planet's spin (retrograde)" : "with the planet's spin"],
      ['Month', formatPeriod(periodDays)],
      ['Temperature', `about ${Math.round(kelvin)} K`],
    ],
    note: `This moon is ${ONLY_PLAUSIBLE}`,
  };
}

const DWARF_KINDS = { agreed: 'Dwarf planet', likely: 'Likely dwarf planet' };

function dwarfKind({ dwarf, map }) {
  return dwarf && `${DWARF_KINDS[dwarf]}${map ? '' : ', surface made up'}`;
}

const dateOf = (ms) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

function formatPlace({ lat, lon }) {
  return `${Math.abs(lat).toFixed(2)}° ${lat < 0 ? 'S' : 'N'}, ${Math.abs(lon).toFixed(2)}° ${lon < 0 ? 'W' : 'E'}`;
}

function flightFacts(body) {
  const dates = flightDates(body);
  if (!dates) return [];
  const { from, to } = dates;
  if (simNow() < from) return [[body.on ? 'Lands' : 'Leaves Earth', dateOf(from)]];
  if (simNow() > to) return [[body.ended ? 'Flew' : 'In the game', `${dateOf(from)} to ${dateOf(to)}`]];
  if (!body.fromSunKm) return [];
  if (body.landed) return [['Landed', dateOf(from)], ['Stands at', formatPlace(body.stop)]];
  const around = body.parent === 'Sun' ? 'the Sun' : body.parent === 'Moon' ? 'the Moon' : body.parent;
  return [['Flying since', dateOf(from)], ['Speed', `${body.kmPerSecond.toFixed(body.kmPerSecond < 10 ? 2 : 1)} km/s, measured from ${around}`]];
}

function craftFacts({ body, distanceKm }) {
  return {
    title: body.name,
    kind: body.on ? `${body.rover ? 'Rover' : 'Lander'} on ${body.on === 'Moon' ? 'the Moon' : body.on}` : body.speculative ? 'Planned spacecraft; path and look made up from the plan' : 'Spacecraft',
    facts: [...(body.fromSunKm ? [['Distance', formatKm(distanceKm)]] : []), ['Sent by', body.agency], ...flightFacts(body), ['', body.did]],
  };
}

function wormholeFacts({ body, distanceKm }) {
  return {
    title: body.name,
    kind: 'Wormhole (made up)',
    facts: [
      ['Distance', formatKm(distanceKm)],
      ['Radius of throat', formatKm(body.radiusKm)],
      ['At', `60° ahead of ${body.host === 'Sun' ? body.planet : `${body.host} ${body.planet}`}`],
      ['Leads to', spokenHost(body.leadsTo)],
      ['Built by', body.builders],
      ...(body.opened ? [['Opened', String(body.opened)]] : []),
    ],
  };
}

function bodyFacts(pick) {
  const { body } = pick;
  if (body.kind === 'wormhole') return wormholeFacts(pick);
  if (body.kind === 'craft') return craftFacts(pick);
  const facts = [
    ['Distance to centre', formatKm(pick.distanceKm)],
    ['Radius', `${Math.round(body.radiusKm).toLocaleString('en')} km`],
  ];
  if (body.parent) facts.push(['Orbits', body.parent]);
  if (body.measured && body.parent) return exomoonFacts(body, facts);
  if (body.measured) return exoplanetFacts(body, facts);
  if (body.kind !== 'star') facts.push(['From the Sun', `${body.sunDistanceAu.toFixed(2)} AU`]);
  if (settlementShown(body)) facts.push(['People (made up)', `about ${Number(body.settlement.people.toPrecision(2)).toLocaleString('en')}`]);
  if (body.kind === 'mirror') return { title: body.name, kind: 'Swarm of mirrors (made up)', facts };
  if (body.terraforming) {
    const { stage, temperature, people } = body.terraforming;
    facts.push(['Terraforming (made up)', stage], ['Temperature', temperature]);
    if (people > 0) facts.push(['People', `about ${Number(people.toPrecision(2)).toLocaleString('en')}`]);
  }
  const kind = body.parent ? `Moon of ${body.parent}` : dwarfKind(body) ?? BODY_KINDS[body.kind];
  return { title: body.name, kind, facts };
}

const MS_PER_MINUTE = 60000;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;

function whirlStage({ startsMs, endsMs }, ms) {
  const minutes = (until) => `${Math.max(1, Math.round((until - ms) / MS_PER_MINUTE))} min`;
  if (ms < startsMs) return ['Forms in', minutes(startsMs)];
  return ms < endsMs ? ['Lasts another', minutes(endsMs)] : ['Now', 'gone'];
}

function tornadoFacts({ whirl, distanceKm, nowMs }) {
  return {
    title: 'Tornado',
    kind: 'Made-up tornado on Earth',
    facts: [
      ['Distance', formatKm(distanceKm)],
      ['Width at the ground', `about ${Number((2 * whirl.radiusM).toPrecision(2))} m`],
      whirlStage(whirl, nowMs),
    ],
    note: nowMs >= whirl.endsMs ? 'Select "Nearest tornado" again to find the next one.' : undefined,
  };
}

function dustDevilFacts({ whirl, distanceKm, nowMs }) {
  return {
    title: 'Dust devil',
    kind: 'Made-up dust devil on Mars',
    facts: [
      ['Distance', formatKm(distanceKm)],
      ['Height', `about ${Number(whirl.heightM.toPrecision(2)).toLocaleString('en')} m`],
      ['Width', `about ${Number((2 * whirl.radiusM).toPrecision(2))} m`],
      ['Drifts at', `${whirl.metresPerSecond.toFixed(0)} m/s`],
      whirlStage(whirl, nowMs),
    ],
    note: nowMs >= whirl.endsMs ? 'Select "Nearest dust devil" again to find the next one.' : undefined,
  };
}

function showerStage({ startsMs, endsMs, wetnessAt }, ms) {
  const hours = (until) => `${Math.max(0.1, (until - ms) / MS_PER_HOUR).toFixed(1)} h`;
  if (ms < startsMs) return ['Forms in', hours(startsMs)];
  return ms < endsMs ? ['Lasts another', hours(endsMs)] : ['Now', wetnessAt(ms) > 0 ? 'over, but the ground is still wet' : 'over, and the ground is dry again'];
}

function showerFacts({ shower, distanceKm, nowMs }) {
  return {
    title: 'Methane shower',
    kind: 'Made-up shower on Titan',
    facts: [
      ['Distance', formatKm(distanceKm)],
      ['Width', `about ${Number((2 * shower.radiusKm).toPrecision(2))} km`],
      ['Drops', 'liquid methane, falling at 1.6 m/s'],
      showerStage(shower, nowMs),
    ],
    note: nowMs >= shower.endsMs ? 'Select "Nearest methane shower" again to find the next one.' : undefined,
  };
}

const nebulaKind = ({ remnant }) => (remnant ? 'Supernova remnant' : 'Star-forming nebula');

function deepSkyFacts(pick) {
  return {
    title: pick.name,
    kind: pick.kind === 'galaxy' ? 'Galaxy' : nebulaKind(pick),
    facts: [
      ['Distance', formatDistance(pick.distance)],
      ['Light left it', formatLightTravel(pick.distance)],
    ],
  };
}

const formatSpin = (seconds) => (seconds < 1 ? `${(1 / seconds).toPrecision(3)} turns a second` : `once every ${seconds.toPrecision(3)} s`);
const INVISIBLE_BEAMS = 'Its beams are invisible: in empty space nothing scatters their light toward you. Pulses show only where a beam sweeps over you.';

function pulsarFacts({ name, iauName, pulsar, radiusKm, distance, planets = [], beamHere }) {
  const kind = pulsar.kind ?? (planets.length ? `Pulsar with ${planetCount(planets.length, 'known')}` : 'Pulsar (spinning neutron star)');
  return {
    title: iauName ?? name,
    kind: alongsideCatalogueName(iauName, name, kind),
    facts: [
      ['Distance', distance],
      ['Spins', formatSpin(pulsar.periodSeconds)],
      ['Mass', `${formatSuns(pulsar.suns)}${pulsar.massMeasured ? '' : ', assumed'}`],
      ['Radius', `about ${NEUTRON_STAR_RADIUS_KM} km; looks ${radiusKm.toFixed(1)} km as gravity bends its light`],
      ['Surface', pulsar.kelvinNote ?? `about ${Number(pulsar.kelvin.toPrecision(2)).toLocaleString('en')} K`],
      ['Pulses seen from Earth in', pulsar.seenFromEarth],
      ['Beam here (model)', beamHere() ? 'sweeps over you' : 'misses you'],
    ],
    note: `${INVISIBLE_BEAMS} ${pulsar.story}`,
  };
}

export function describePick(pick) {
  if (pick.kind === 'body' && pick.body.pulsar) return pulsarFacts({ name: pick.body.name, iauName: pick.body.iauName, pulsar: pick.body.pulsar, radiusKm: pick.body.radiusKm, distance: formatKm(pick.distanceKm), beamHere: pick.beamHere });
  if (pick.hostData?.pulsar) return pulsarFacts({ name: pick.name, iauName: pick.iauName, pulsar: pick.hostData.pulsar, radiusKm: pick.radiusKm, distance: formatDistance(pick.distance), planets: pick.hostData.planets, beamHere: pick.beamHere });
  if (pick.kind === 'body') return bodyFacts(pick);
  if (pick.kind === 'tornado') return tornadoFacts(pick);
  if (pick.kind === 'dust devil') return dustDevilFacts(pick);
  if (pick.kind === 'shower') return showerFacts(pick);
  if (pick.kind === 'galaxy' || pick.kind === 'nebula') return deepSkyFacts(pick);
  return pick.hostData?.hole ? holeFacts(pick) : starFacts(pick);
}
