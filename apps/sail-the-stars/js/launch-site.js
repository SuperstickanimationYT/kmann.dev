import { dot, normalize, scale } from './vectors.js';

const EARTH_METRES = 6371000;
const DEGREES = Math.PI / 180;
const ORIGIN = { latitude: 28.6083 * DEGREES, longitude: -80.6041 * DEGREES };
const [SIN_LATITUDE, COS_LATITUDE] = [Math.sin(ORIGIN.latitude), Math.cos(ORIGIN.latitude)];
const [SIN_LONGITUDE, COS_LONGITUDE] = [Math.sin(ORIGIN.longitude), Math.cos(ORIGIN.longitude)];
export const SITE_UP = [COS_LATITUDE * COS_LONGITUDE, COS_LATITUDE * SIN_LONGITUDE, SIN_LATITUDE];
export const SITE_EAST = [-SIN_LONGITUDE, COS_LONGITUDE, 0];
export const SITE_NORTH = [-SIN_LATITUDE * COS_LONGITUDE, -SIN_LATITUDE * SIN_LONGITUDE, COS_LATITUDE];

export const PLAIN_METRES = 2.3;
const MIDDLE = [-4700, -300];
const LEVEL_WITHIN_METRES = 7000;
const LEVEL_FADES_BY_METRES = 10500;
const NEAR_SITE_COSINE = Math.cos((Math.hypot(...MIDDLE) + LEVEL_FADES_BY_METRES) / EARTH_METRES);
const BANK_METRES = 30;
const WATER_DEEPENS = 0.1;
const DEEPEST_METRES = 4;

export function siteUp([east, north]) {
  const [x, y] = [east / EARTH_METRES, north / EARTH_METRES];
  const z = Math.sqrt(1 - x * x - y * y);
  const along = (axis) => SITE_UP[axis] * z + SITE_EAST[axis] * x + SITE_NORTH[axis] * y;
  return [along(0), along(1), along(2)];
}

const sitePlace = (up) => (dot(up, SITE_UP) < NEAR_SITE_COSINE ? null : [dot(up, SITE_EAST) * EARTH_METRES, dot(up, SITE_NORTH) * EARTH_METRES]);

export const CRAWLERWAY = {
  laneHalfWidth: 6.1,
  laneFromMiddle: 13.7,
  toPadA: [[-4504, -2473], [-4302, -2423], [-3741, -2292], [-3717, -2285], [-3695, -2276], [-160, -726], [-138, -715], [-108, -695], [-80, -670], [-64, -652], [-44, -621], [-27, -589], [-13, -555], [-5, -515], [-2.7, -470], [-2.7, -310], [-2.7, -63], [-2.7, -14]],
  toPadB: [[-1385, -1263], [-1362, -1251], [-1343, -1236], [-1327, -1216], [-1316, -1194], [-1308, -1161], [-1304, -1111], [-1305, -1069], [-1312, -1028], [-1319, -1004], [-1341, -950], [-1622, -387], [-1632, -364], [-1637, -348], [-1642, -324], [-1645, -299], [-1646, -265], [-1641, 900], [-1638, 1740], [-1638, 2029], [-1638, 2078]],
  aroundAssembly: [[-4665, -2512], [-4715, -2521], [-4737, -2522], [-4777, -2515], [-4797, -2506], [-4822, -2490], [-4839, -2475], [-4857, -2452], [-4872, -2422], [-4881, -2391], [-4905, -2290], [-4909, -2253], [-4906, -2224], [-4897, -2192], [-4886, -2173], [-4865, -2148], [-4838, -2129], [-4811, -2118], [-4649, -2078], [-4567, -2058], [-4534, -2055], [-4486, -2060], [-4450, -2077], [-4420, -2103], [-4404, -2123], [-4392, -2146], [-4379, -2180], [-4354, -2273], [-4347, -2294], [-4334, -2320], [-4317, -2344], [-4296, -2364], [-4254, -2386], [-4203, -2394], [-4151, -2388]],
};
export const RUNWAY = { from: [-9972.2, 2710.1], to: [-7685.5, -1249.5], halfWidth: 45.7 };
export const TOW_WAY = { halfWidth: 16, path: [[-7668, -1180], [-7579, -1200], [-6686, -1399], [-6320, -1503], [-6120, -1573], [-5848, -1682], [-5595, -1802], [-5522, -1859], [-5481, -1913], [-5234, -2350], [-5187, -2396], [-5136, -2416], [-5078, -2417], [-4920, -2380]] };
export const SITE_ROADS = [
  { kind: 'motorway', path: [[-8784, 3394], [-6463, -734], [-6371, -864], [-5540, -1834], [-5241, -2346], [-5122, -2592], [-5062, -2854], [-5042, -4030], [-5048, -5282], [-5808, -8770]] },
  { kind: 'road', path: [[-5037, -3025], [-4678, -2940], [-4482, -2891], [-4395, -2843], [-4110, -2466], [-4010, -2388], [-3685, -2299], [-1846, -1493], [-1669, -1526], [-1603, -1510], [-1479, -1447], [-1265, -1260], [-1207, -1211], [-117, -730], [-47, -668], [-1, -593], [36, -420]] },
  { kind: 'road', path: [[3500, -6659], [3184, -4468], [2925, -3606], [2625, -2706], [2273, -1887], [1719, -1112], [1037, -263], [307, 561], [-94, 1069]] },
  { kind: 'road', path: [[-1265, -1260], [-1289, -1201], [-1279, -1085], [-1306, -967], [-1612, -312], [-1606, 1650]] },
];

const WATERS = [
  [[-5600, 10700], [-1916, 3992], [-871, 2376], [1256, -390], [2110, -1430], [2455, -1892], [2865, -2523], [3400, -4327], [3499, -4746], [3603, -5515], [4500, -11200], [16000, -11200], [16000, 10700]],
  [[1250, -11200], [1175, -7188], [1348, -6505], [1334, -6419], [1163, -6362], [1246, -5967], [1346, -5980], [1448, -5794], [1424, -5718], [1264, -5724], [1223, -5571], [1702, -4675], [1594, -4630], [1661, -4355], [1615, -4135], [1683, -4034], [1641, -3879], [1709, -3710], [1652, -3657], [1463, -3740], [1617, -3615], [1083, -3535], [1033, -3381], [1061, -2854], [862, -2825], [749, -2368], [608, -2291], [644, -2157], [409, -2053], [319, -1904], [348, -1623], [623, -1167], [856, -1223], [960, -1072], [925, -915], [696, -919], [604, -817], [622, -225], [556, -206], [321, -528], [255, -476], [180, -524], [110, -1113], [190, -1181], [82, -1246], [-80, -1145], [5, -1108], [50, -972], [-22, -872], [-386, -1025], [-430, -1196], [-177, -1661], [-468, -1841], [-520, -1801], [-283, -1650], [-474, -1438], [-584, -1413], [-561, -1207], [-776, -1156], [-1181, -1287], [-1311, -1474], [-1518, -1578], [-1636, -1547], [-1679, -1681], [-1954, -1815], [-3689, -2573], [-3791, -2498], [-3962, -2546], [-4122, -2719], [-4086, -2849], [-3827, -2943], [-3776, -3080], [-3679, -3105], [-3502, -2965], [-3529, -2619], [-3470, -2551], [-1599, -1745], [-1015, -2642], [-958, -2875], [-781, -2838], [-668, -2960], [-603, -2944], [-571, -2482], [-372, -2440], [-275, -2533], [-238, -2646], [-371, -2692], [-492, -2952], [-272, -3226], [-358, -3555], [-237, -4231], [-317, -4433], [-228, -4563], [-326, -4946], [-321, -5384], [-488, -5786], [-508, -6141], [-668, -6451], [-507, -6657], [-280, -6226], [-235, -6349], [-514, -7054], [-667, -7194], [-900, -11200]],
  [[-7382, -2368], [-6262, -1756], [-5400, -2101], [-5520, -2305], [-6008, -2506], [-6134, -2479], [-6272, -2611], [-6342, -2339], [-6683, -2416], [-7003, -2674], [-7017, -2952], [-6824, -3040], [-6944, -3154], [-6607, -3533], [-6586, -3806], [-6623, -3611], [-6945, -3290], [-6983, -3093], [-7392, -2865], [-7533, -2876], [-7871, -2584], [-8420, -2319], [-8702, -2429], [-8800, -2271], [-8990, -2275], [-8905, -2421], [-9169, -2534], [-9216, -2892], [-9242, -2503], [-10185, -2508], [-10306, -2301], [-10542, -2332], [-10758, -2153], [-11725, -1956]],
  [[-5306, 1781], [-4937, 1063], [-5071, 612], [-4941, 437], [-4866, 758], [-4857, 282], [-4152, 124], [-3497, 704], [-3418, 741], [-3464, 600], [-3300, 712], [-3566, 1156], [-2742, 399], [-2670, 211], [-1755, -336], [-1512, -737], [-1533, -1058], [-1705, -1108], [-1856, -891], [-2129, -829], [-1961, -1317], [-2074, -1417], [-2255, -1351], [-2272, -1480], [-2468, -1306], [-2553, -950], [-2742, -937], [-2528, -1614], [-2767, -1610], [-2876, -1459], [-2876, -1104], [-3237, -738], [-3388, -712], [-3472, -328], [-3143, -379], [-3139, 195], [-3314, 1], [-3806, -117], [-3842, -252], [-4192, -483], [-4568, -578], [-4838, -184], [-4916, -281], [-5252, -277], [-5537, -624], [-5340, -1062], [-5037, -1129], [-4902, -1652], [-5050, -2023], [-5184, -2132], [-5268, -2081], [-5328, -1952], [-5197, -1894], [-5314, -1455], [-6053, -895], [-6364, -199], [-6016, 762], [-5697, 775], [-5986, 424], [-5818, 295], [-5189, 712], [-5126, 908], [-5382, 1581]],
  [[-1238, -996], [-1320, -564], [-1213, -428], [-1295, -240], [-1263, -33], [-1125, -31], [-1024, -148], [-860, -528], [-828, -580], [-619, -590], [-512, -724], [-750, -770], [-817, -879]],
  [[-1524, 1370], [-1501, 1448], [-1123, 1186], [-996, 1222], [-903, 866], [-791, 805], [-844, 740], [-658, 672], [-777, 645], [-508, 607], [-696, 364], [-865, 386], [-813, 294], [-833, 377], [-1103, 415], [-1449, 735], [-1553, 954], [-1389, 843], [-1372, 881], [-1530, 1042], [-1440, 1068], [-1422, 1183], [-1311, 1140], [-1282, 1192]],
  [[-1144, 388], [-1004, 307], [-1110, 366], [-965, 95], [-863, 165], [-638, 105], [-644, -131], [-564, -386], [-616, -472], [-699, -466], [-736, -369], [-656, -311], [-800, -302], [-884, 47], [-937, 105], [-991, 29], [-1281, 399], [-1287, 446]],
];

const BEND_METRES = 26;
const bent = (x, y) => [
  x + BEND_METRES * (0.6 * Math.sin(y / 31 + 2 * Math.sin(x / 83)) + 0.4 * Math.sin(y / 13 + x / 37)),
  y + BEND_METRES * (0.6 * Math.sin(x / 29 + 2 * Math.sin(y / 71)) + 0.4 * Math.sin(x / 11 - y / 41)),
];

const DRY_STRIPS = [
  ...[CRAWLERWAY.toPadA, CRAWLERWAY.toPadB, CRAWLERWAY.aroundAssembly].map((path) => ({ path, halfWidth: 28.5 })),
  { path: TOW_WAY.path, halfWidth: 25 },
  ...SITE_ROADS.map(({ path, kind }) => ({ path, halfWidth: kind === 'motorway' ? 25 : 12 })),
];

function edgesOf(points, closed) {
  const edges = [];
  for (let k = 0; k + (closed ? 0 : 1) < points.length; k++) {
    const [[ax, ay], [bx, by]] = [points[k], points[(k + 1) % points.length]];
    edges.push({ ax, ay, bx, by, runX: bx - ax, runY: by - ay, perRun: 1 / ((bx - ax) ** 2 + (by - ay) ** 2) });
  }
  return edges;
}

const SQUARE_METRES = 250;
const squareKey = (x, y) => Math.floor(x / SQUARE_METRES) * 4096 + Math.floor(y / SQUARE_METRES);

function awayFromEdge({ ax, ay, runX, runY, perRun }, x, y) {
  const share = Math.min(1, Math.max(0, ((x - ax) * runX + (y - ay) * runY) * perRun));
  return Math.hypot(x - ax - share * runX, y - ay - share * runY);
}

const insideOutline = (edges, x, y) => edges.reduce((inside, { ax, ay, bx, by }) => ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !inside : inside), false);

function nearestEdges(shapes, reach) {
  const squares = new Map();
  return (x, y) => {
    const key = squareKey(x, y);
    if (!squares.has(key)) {
      const [middleX, middleY] = [x, y].map((value) => (Math.floor(value / SQUARE_METRES) + 0.5) * SQUARE_METRES);
      const near = ({ edges, halfWidth = 0 }) => edges.filter((edge) => awayFromEdge(edge, middleX, middleY) < reach + halfWidth + SQUARE_METRES * Math.SQRT1_2);
      squares.set(key, shapes.map((shape) => ({ shape, edges: near(shape) })).map(({ shape, edges }) => ({ edges, halfWidth: shape.halfWidth ?? 0, inside: shape.closed && !edges.length && insideOutline(shape.edges, middleX, middleY), shape })));
    }
    return squares.get(key);
  };
}

const watersAt = nearestEdges(WATERS.map((points) => ({ edges: edgesOf(points, true), closed: true })), DEEPEST_METRES / WATER_DEEPENS + BEND_METRES);
const stripsAt = nearestEdges(DRY_STRIPS.map(({ path, halfWidth }) => ({ edges: edgesOf(path, false), halfWidth })), BANK_METRES);

const nearest = (edges, x, y) => edges.reduce((least, edge) => Math.min(least, awayFromEdge(edge, x, y)), Infinity);
const smooth = (f) => f * f * (3 - 2 * f);

function metresFromWater(x, y) {
  let least = Infinity;
  const waters = watersAt(x, y);
  const shore = waters.some(({ edges }) => edges.length) ? bent(x, y) : null;
  for (const { shape, edges, inside } of waters) {
    if (inside) return -Infinity;
    if (!edges.length) continue;
    const away = nearest(edges, ...shore);
    least = Math.min(least, insideOutline(shape.edges, ...shore) ? -away : away);
  }
  return least;
}

function metresInsideStrip(x, y) {
  return stripsAt(x, y).reduce((most, { edges, halfWidth }) => (edges.length ? Math.max(most, halfWidth - nearest(edges, x, y)) : most), -Infinity);
}

function plainHeight(x, y) {
  const fromWater = Math.max(metresFromWater(x, y), metresInsideStrip(x, y) + BANK_METRES);
  return fromWater > 0 ? PLAIN_METRES * smooth(Math.min(1, fromWater / BANK_METRES)) : Math.max(-DEEPEST_METRES, fromWater * WATER_DEEPENS);
}

export function siteGround(up) {
  const place = sitePlace(up);
  if (!place) return null;
  const away = Math.hypot(place[0] - MIDDLE[0], place[1] - MIDDLE[1]);
  if (away >= LEVEL_FADES_BY_METRES) return null;
  const share = smooth(Math.min(1, (LEVEL_FADES_BY_METRES - away) / (LEVEL_FADES_BY_METRES - LEVEL_WITHIN_METRES)));
  return { share, height: plainHeight(place[0], place[1]) };
}

export const PAD = {
  top: { west: -65, east: 33, south: -63, north: 58 },
  foot: { west: -113, east: 75, south: -107, north: 94 },
  ramp: { halfWidth: 24, slope: 0.05, sideRun: 3 },
  trench: { middle: -2.7, halfWidth: 8.84, south: -14, north: 135.9, floor: 0.06 },
  base: { north: 18 },
};
export const PADS = [
  { at: [0, 0], height: 12.33 },
  { at: [-1635.3, 2092], height: 14.46 },
];
export const LAUNCH_MOUNT = [PAD.trench.middle, 2];

const clamped = (value, low, high) => Math.min(high, Math.max(low, value));

export function padHeight(height, x, y) {
  const { top, foot, ramp, trench, base } = PAD;
  if (Math.abs(x - trench.middle) < trench.halfWidth && y > base.north && y < trench.north) return trench.floor;
  const slopes = [(x - foot.west) / (top.west - foot.west), (foot.east - x) / (foot.east - top.east), (y - foot.south) / (top.south - foot.south), (foot.north - y) / (foot.north - top.north)];
  const mound = height * clamped(Math.min(...slopes), 0, 1);
  if (y > top.south) return mound;
  const aside = Math.max(0, Math.abs(x - trench.middle) - ramp.halfWidth);
  return Math.max(mound, height - (top.south - y) * ramp.slope - aside / ramp.sideRun, 0);
}

export const rampFoot = (height) => PAD.top.south - height / PAD.ramp.slope;

function padUnder(x, y) {
  return PADS.find(({ at, height }) => x - at[0] > PAD.foot.west && x - at[0] < PAD.foot.east && y - at[1] > rampFoot(height) && y - at[1] < PAD.trench.north);
}

export function builtHeightMetres(ground, up) {
  const place = ground.launchSite ? sitePlace(up) : null;
  const pad = place && padUnder(...place);
  return pad ? PLAIN_METRES + padHeight(pad.height, place[0] - pad.at[0], place[1] - pad.at[1]) : -Infinity;
}

const TURNED = 13.35 * DEGREES;
export const ASSEMBLY = {
  middle: [-4588.25, -2458.6],
  across: [Math.cos(TURNED), Math.sin(TURNED)],
  high: { width: 157.9, depth: 136.2, height: 160 },
  low: { width: 134.7, depth: 82, height: 64 },
};
export const LAUNCH_CONTROL = { middle: [-4412, -2548.5], across: normalize([94, -67]), width: 117, depth: 50.6, height: 23.2 };

const PAVED_PATHS = [
  ...[CRAWLERWAY.toPadA, CRAWLERWAY.toPadB, CRAWLERWAY.aroundAssembly].map((path) => ({ path, halfWidth: CRAWLERWAY.laneFromMiddle + CRAWLERWAY.laneHalfWidth })),
  { path: [RUNWAY.from, RUNWAY.to], halfWidth: RUNWAY.halfWidth },
  TOW_WAY,
  { path: [ASSEMBLY.middle, ASSEMBLY.middle], halfWidth: 110 },
  { path: [[-4562, -2565], [-4562, -2565]], halfWidth: 80 },
  { path: [[-4455, -2518], [-4369, -2579]], halfWidth: 27 },
].map(({ path, halfWidth }) => ({ edges: edgesOf(path, false).map((edge) => (Number.isFinite(edge.perRun) ? edge : { ...edge, perRun: 0 })), halfWidth }));
const pavedAt = nearestEdges(PAVED_PATHS, 0);

export function siteCovers(ground, up) {
  const place = ground.launchSite ? sitePlace(up) : null;
  if (!place) return false;
  return Boolean(padUnder(...place)) || pavedAt(...place).some(({ edges, halfWidth }) => edges.length && nearest(edges, ...place) < halfWidth);
}

const ROAD_POINTS_APART = 60;
const SITE_ROAD_LEVEL = 0.35;

function closelySpaced(path) {
  return path.flatMap((point, k) => {
    const next = path[k + 1];
    if (!next) return [point];
    const steps = Math.max(1, Math.round(Math.hypot(next[0] - point[0], next[1] - point[1]) / ROAD_POINTS_APART));
    return Array.from({ length: steps }, (_, step) => [0, 1].map((axis) => point[axis] + ((next[axis] - point[axis]) * step) / steps));
  });
}

export const siteRoadLinks = () => SITE_ROADS.map(({ kind, path }, k) => {
  const route = closelySpaced(path).map(siteUp);
  return { key: `launch site ${k}`, from: route[0], to: route[route.length - 1], level: SITE_ROAD_LEVEL, kind, route };
});

export function passesSite(from, to) {
  const steps = 16;
  return Array.from({ length: steps + 1 }, (_, k) => normalize(from.map((value, axis) => value + ((to[axis] - value) * k) / steps))).some((up) => siteGround(up));
}

export const siteFromEarthCentre = (metres) => scale(SITE_UP, EARTH_METRES + metres);
