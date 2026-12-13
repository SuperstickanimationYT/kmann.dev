import { DEGREES, projector } from './sphere.js';
import { limitingMagnitude } from './renderer.js';

const STAR_LABEL_LIMIT = 70;
const NAME_MAGNITUDE_BELOW_LIMIT = 3.2;
const DESIGNATION_MAGNITUDE_BELOW_LIMIT = 2.2;
const LABEL_FONT = '12px system-ui, sans-serif';
const CONSTELLATION_FONT = '600 11px system-ui, sans-serif';
const PHOTO_FONT = '600 12px system-ui, sans-serif';
const PLANET_COLOUR = 'rgba(255, 176, 140, 0.9)';
const PLANET_RING_RADIUS = 7;

function onScreen(point, width, height, margin = 0) {
  return point.z > -0.3 && point.x > -margin && point.y > -margin && point.x < width + margin && point.y < height + margin;
}

function claimer() {
  const taken = [];
  return (box) => {
    if (taken.some((t) => box.x < t.x + t.w && t.x < box.x + box.w && box.y < t.y + t.h && t.y < box.y + box.h)) return false;
    taken.push(box);
    return true;
  };
}

export function drawLabels(canvas, view, layers, catalog, photos, highlight) {
  const ratio = window.devicePixelRatio || 1;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  const context = canvas.getContext('2d');
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  const project = projector(view, width, height);
  const claim = claimer();
  context.textBaseline = 'middle';

  if (highlight) {
    const point = project(highlight.position);
    if (onScreen(point, width, height)) {
      context.strokeStyle = 'rgba(255, 214, 120, 0.9)';
      context.lineWidth = 1.5;
      context.beginPath();
      context.arc(point.x, point.y, 11, 0, 2 * Math.PI);
      context.stroke();
    }
  }

  if (layers.photos && layers.photoNames) {
    context.font = PHOTO_FONT;
    context.fillStyle = 'rgba(255, 214, 120, 0.85)';
    context.textAlign = 'center';
    for (const photo of photos) {
      if (layers.hiddenPhotos.has(photo.id)) continue;
      const point = project(photo.centre);
      if (!onScreen(point, width, height)) continue;
      const box = { x: point.x - context.measureText(photo.title).width / 2, y: point.y - 8, w: context.measureText(photo.title).width, h: 16 };
      if (claim(box)) context.fillText(photo.title, point.x, point.y);
    }
  }

  if (layers.photos && layers.planets) {
    context.font = LABEL_FONT;
    context.textAlign = 'left';
    context.strokeStyle = PLANET_COLOUR;
    context.fillStyle = PLANET_COLOUR;
    context.lineWidth = 1.2;
    for (const planet of photos.filter((photo) => !layers.hiddenPhotos.has(photo.id)).flatMap((photo) => photo.planets)) {
      const point = project(planet.position);
      if (!onScreen(point, width, height)) continue;
      context.beginPath();
      context.arc(point.x, point.y, PLANET_RING_RADIUS, 0, 2 * Math.PI);
      context.stroke();
      const w = context.measureText(planet.label).width;
      if (claim({ x: point.x + PLANET_RING_RADIUS + 2, y: point.y - 7, w, h: 14 })) context.fillText(planet.label, point.x + PLANET_RING_RADIUS + 3, point.y);
    }
  }

  if (layers.starNames && layers.stars) {
    const limit = limitingMagnitude(view.field, layers.depth);
    context.font = LABEL_FONT;
    context.textAlign = 'left';
    const candidates = [
      ...catalog.namedHips.map((hip) => ({ hip, text: catalog.nameOf(hip), below: NAME_MAGNITUDE_BELOW_LIMIT, colour: 'rgba(225, 235, 250, 0.85)' })),
      ...catalog.designatedHips.filter((hip) => !catalog.nameOf(hip)).map((hip) => ({ hip, text: catalog.designationOf(hip), below: DESIGNATION_MAGNITUDE_BELOW_LIMIT, colour: 'rgba(170, 190, 215, 0.7)' })),
    ];
    let drawn = 0;
    for (const { hip, text, below, colour } of candidates) {
      const i = catalog.indexOfHip.get(hip);
      if (catalog.stars.magnitudes[i] > limit - below) continue;
      const point = project(catalog.stars.positions.subarray(i * 3, i * 3 + 3));
      if (!onScreen(point, width, height)) continue;
      const w = context.measureText(text).width;
      if (!claim({ x: point.x + 6, y: point.y - 7, w, h: 14 })) continue;
      context.fillStyle = colour;
      context.fillText(text, point.x + 7, point.y);
      if (++drawn >= STAR_LABEL_LIMIT) break;
    }
  }

  if (layers.constellationNames) {
    context.font = CONSTELLATION_FONT;
    context.fillStyle = 'rgba(120, 170, 230, 0.7)';
    context.textAlign = 'center';
    const pixelsPerRadian = width / view.field;
    for (const constellation of catalog.constellations) {
      if (constellation.radius * pixelsPerRadian < 40 && view.field > 3 * DEGREES) continue;
      const point = project(constellation.centre);
      if (!onScreen(point, width, height)) continue;
      const text = constellation.name.toUpperCase();
      const w = context.measureText(text).width;
      if (claim({ x: point.x - w / 2, y: point.y - 7, w, h: 14 })) context.fillText(text, point.x, point.y);
    }
  }
}

export function starNear(catalog, view, width, height, layers, px, py, reach = 9) {
  const project = projector(view, width, height);
  const limit = limitingMagnitude(view.field, layers.depth);
  const { positions, magnitudes, count } = catalog.stars;
  let best = null;
  let bestScore = Infinity;
  for (let i = 0; i < count && magnitudes[i] <= limit; i++) {
    const point = project(positions.subarray(i * 3, i * 3 + 3));
    if (point.z < 0) continue;
    const distance = Math.hypot(point.x - px, point.y - py);
    const score = distance + magnitudes[i] * 0.6;
    if (distance < reach && score < bestScore) {
      best = i;
      bestScore = score;
    }
  }
  return best;
}
