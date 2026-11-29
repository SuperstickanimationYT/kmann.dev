import { toScreen } from './camera.js';
import { apoapsis, eccentricAnomalyAt, orbitPathThrough } from './orbits.js';
import { habitableZone, snowLine, stellarProperties } from './stars.js';
import { gravitationalParameter, hillRadius, treeOrder } from './system.js';
import { AU, KM, distance } from './units.js';

const BACKGROUND = '#03080f';
const LABEL = 'rgba(214, 228, 245, 0.85)';
const STATUS_COLOURS = { fail: '#ff5c5c', warn: '#ffb347' };
const SMALLEST_DOT = { star: 5, planet: 3.5, moon: 2.5 };
const SMALLEST_VISIBLE_ORBIT_PX = 6;
const PICK_RADIUS_PX = 14;
const SCALE_BAR_PX = 120;
const SCALE_BAR_LIFT_PX = 84;
const HABITABLE_FILL = 'rgba(127, 214, 143, 0.16)';
const OPTIMISTIC_HABITABLE_FILL = 'rgba(127, 214, 143, 0.07)';
const HABITABLE_LABEL = 'rgba(127, 214, 143, 0.85)';
const SNOW_LINE = 'rgba(150, 200, 255, 0.55)';
const SNOW_LABEL = 'rgba(150, 200, 255, 0.85)';
const SMALLEST_LABELLED_BAND_PX = 14;
const SMALLEST_LABELLED_RING_PX = 30;
const VIEW_MARGIN_PX = 40;
const WHOLE_CIRCLE_MOST_VIEW_RADII = 8;
const OFFSCREEN_REACH_VIEW_RADII = 3;
const ARC_SAMPLES = 128;

export function visibleBodies(system, camera, selectedId) {
  return treeOrder(system)
    .map(({ body }) => body)
    .filter((body) => !body.parent || body.id === selectedId || apoapsis(body.orbit) * camera.scale >= SMALLEST_VISIBLE_ORBIT_PX);
}

export function bodyAt(system, placed, camera, selectedId, screenX, screenY) {
  let nearest = null;
  let nearestGap = PICK_RADIUS_PX;
  for (const body of visibleBodies(system, camera, selectedId)) {
    const point = toScreen(camera, placed.get(body.id));
    const gap = Math.hypot(point.x - screenX, point.y - screenY) - body.radiusM * camera.scale;
    if (gap < nearestGap) {
      nearest = body;
      nearestGap = gap;
    }
  }
  return nearest;
}

function roundDown125(value) {
  const power = 10 ** Math.floor(Math.log10(value));
  const leading = value / power;
  return (leading >= 5 ? 5 : leading >= 2 ? 2 : 1) * power;
}

function niceLength(metres) {
  const unit = metres >= 0.01 * AU ? AU : KM;
  return roundDown125(metres / unit) * unit;
}

function drawScaleBar(context, camera) {
  const length = niceLength(SCALE_BAR_PX / camera.scale);
  const pixels = length * camera.scale;
  const y = camera.height - SCALE_BAR_LIFT_PX;
  context.strokeStyle = LABEL;
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(16, y - 4);
  context.lineTo(16, y);
  context.lineTo(16 + pixels, y);
  context.lineTo(16 + pixels, y - 4);
  context.stroke();
  context.fillStyle = LABEL;
  context.font = '12px system-ui, sans-serif';
  context.textBaseline = 'bottom';
  context.fillText(distance(length), 16, y - 6);
}

function drawOrbit(context, camera, path, origin, colour, width) {
  context.strokeStyle = colour;
  context.lineWidth = width;
  context.beginPath();
  path.forEach((offset, index) => {
    const point = toScreen(camera, { x: origin.x + offset.x, y: origin.y + offset.y });
    if (index === 0) context.moveTo(point.x, point.y);
    else context.lineTo(point.x, point.y);
  });
  context.stroke();
}

function traceOnscreenCircle(context, camera, point, radius, filled) {
  const view = { x: camera.width / 2, y: camera.height / 2, radius: Math.hypot(camera.width, camera.height) / 2 + VIEW_MARGIN_PX };
  const gap = Math.hypot(view.x - point.x, view.y - point.y);
  if (radius <= view.radius * WHOLE_CIRCLE_MOST_VIEW_RADII) {
    context.moveTo(point.x + radius, point.y);
    context.arc(point.x, point.y, radius, 0, Math.PI * 2);
    return;
  }
  if (gap >= radius + view.radius) return;
  if (radius >= gap + view.radius) {
    if (filled) context.rect(view.x - view.radius, view.y - view.radius, view.radius * 2, view.radius * 2);
    return;
  }
  const reach = view.radius * OFFSCREEN_REACH_VIEW_RADII;
  const halfSpan = Math.acos(Math.min(1, (gap ** 2 + radius ** 2 - reach ** 2) / (2 * gap * radius)));
  const towardView = Math.atan2(view.y - point.y, view.x - point.x);
  const along = (fraction, depth = 0) => {
    const angle = towardView + halfSpan * (2 * fraction - 1);
    return { x: point.x + (radius - depth) * Math.cos(angle), y: point.y + (radius - depth) * Math.sin(angle) };
  };
  for (let sample = 0; sample <= ARC_SAMPLES; sample += 1) {
    const { x, y } = along(sample / ARC_SAMPLES);
    if (sample === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  if (!filled) return;
  for (const fraction of [1, 0]) {
    const { x, y } = along(fraction, reach);
    context.lineTo(x, y);
  }
  context.closePath();
}

function ring(context, camera, point, radius, colour, width, dash = []) {
  context.strokeStyle = colour;
  context.lineWidth = width;
  context.setLineDash(dash);
  context.beginPath();
  traceOnscreenCircle(context, camera, point, radius, false);
  context.stroke();
  context.setLineDash([]);
}

function band(context, camera, point, inner, outer, colour) {
  context.fillStyle = colour;
  context.beginPath();
  traceOnscreenCircle(context, camera, point, outer, true);
  traceOnscreenCircle(context, camera, point, inner, true);
  context.fill('evenodd');
}

function labelAbove(context, point, radius, text, colour) {
  context.fillStyle = colour;
  context.textAlign = 'center';
  context.fillText(text, point.x, point.y - radius);
  context.textAlign = 'start';
}

function drawZones(context, camera, star, point) {
  const properties = stellarProperties(star);
  const zone = habitableZone(properties);
  const [optimisticInner, inner, outer, optimisticOuter, snow] = [
    zone.optimisticInner, zone.inner, zone.outer, zone.optimisticOuter, snowLine(properties),
  ].map((metres) => metres * camera.scale);
  band(context, camera, point, optimisticInner, inner, OPTIMISTIC_HABITABLE_FILL);
  band(context, camera, point, outer, optimisticOuter, OPTIMISTIC_HABITABLE_FILL);
  band(context, camera, point, inner, outer, HABITABLE_FILL);
  ring(context, camera, point, snow, SNOW_LINE, 1, [2, 4]);
  context.font = '11px system-ui, sans-serif';
  context.textBaseline = 'middle';
  if (outer - inner >= SMALLEST_LABELLED_BAND_PX) labelAbove(context, point, (inner + outer) / 2, 'Habitable zone', HABITABLE_LABEL);
  context.textBaseline = 'bottom';
  if (snow >= SMALLEST_LABELLED_RING_PX) labelAbove(context, point, snow + 3, 'Snow line', SNOW_LABEL);
}

export function drawSystem(context, { system, placed, seconds, camera, selectedId, statusByBody, showZones }) {
  context.fillStyle = BACKGROUND;
  context.fillRect(0, 0, camera.width, camera.height);
  const bodies = visibleBodies(system, camera, selectedId);

  if (showZones) {
    for (const star of system.bodies.filter((body) => body.kind === 'star')) {
      drawZones(context, camera, star, toScreen(camera, placed.get(star.id)));
    }
  }

  for (const body of bodies) {
    if (!body.parent) continue;
    const status = STATUS_COLOURS[statusByBody.get(body.id)];
    const selected = body.id === selectedId;
    const colour = status ?? (selected ? 'rgba(214, 228, 245, 0.8)' : 'rgba(120, 160, 210, 0.28)');
    const bodyE = eccentricAnomalyAt(body.orbit, gravitationalParameter(system, body), seconds);
    drawOrbit(context, camera, orbitPathThrough(body.orbit, bodyE), placed.get(body.parent), colour, selected ? 1.6 : 1);
  }

  context.font = '12px system-ui, sans-serif';
  context.textBaseline = 'middle';
  for (const body of bodies) {
    const point = toScreen(camera, placed.get(body.id));
    const radius = Math.max(body.radiusM * camera.scale, SMALLEST_DOT[body.kind]);
    if (body.kind === 'star') {
      context.shadowColor = body.color;
      context.shadowBlur = 16;
    }
    context.fillStyle = body.color;
    context.beginPath();
    traceOnscreenCircle(context, camera, point, radius, true);
    context.fill();
    context.shadowBlur = 0;

    const status = STATUS_COLOURS[statusByBody.get(body.id)];
    if (status) ring(context, camera, point, radius + 4, status, 2);
    if (body.id === selectedId) {
      ring(context, camera, point, radius + 8, 'rgba(255, 255, 255, 0.9)', 1.5);
      const hill = hillRadius(system, body) * camera.scale;
      if (Number.isFinite(hill) && hill > radius + 12) ring(context, camera, point, hill, 'rgba(159, 214, 200, 0.6)', 1, [5, 5]);
    }
    context.fillStyle = LABEL;
    context.fillText(body.name, point.x + radius + 12, point.y);
  }

  drawScaleBar(context, camera);
}
