import { cross, dot, normalize, scale, subtract } from './vectors.js';

const DEGREES = 180 / Math.PI;
const SKY_RGB = [38, 104, 168];
const GROUND_RGB = [120, 82, 46];
const LINE_RGB = [226, 236, 246];
const PITCH_LINE_DEGREES = 30;
const HEADING_LINE_DEGREES = 45;
const LINE_WIDTH_PX = 0.9;
const MAX_PIXEL_RATIO = 1.5;
const DARKEST_EDGE = 0.5;
const COMPASS = [['N', 0], ['E', 90], ['S', 180], ['W', 270]];
const COMPASS_SHOWN_ABOVE_DEPTH = 0.15;
const MARKER_PX = 7;
const NOSE_RGB = '255, 196, 64';

export const MARKER_RGB = { prograde: '235, 215, 90', retrograde: '235, 215, 90', burn: '120, 200, 255' };

export function horizonOf(localUp, polarAxis) {
  const north = normalize(subtract(polarAxis, scale(localUp, dot(polarAxis, localUp))));
  return { up: localUp, north, east: cross(north, localUp) };
}

export const headingDegrees = (direction, horizon) => (Math.atan2(dot(direction, horizon.east), dot(direction, horizon.north)) * DEGREES + 360) % 360;
export const pitchDegrees = (direction, horizon) => Math.asin(Math.max(-1, Math.min(1, dot(direction, horizon.up)))) * DEGREES;

const nearLine = (degrees, spacing, widthDegrees) => Math.abs(degrees - Math.round(degrees / spacing) * spacing) < widthDegrees;

export function createNavball(canvas) {
  const context = canvas.getContext('2d');
  let image = null;

  function fit() {
    const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    const size = Math.max(1, Math.round(canvas.clientWidth * ratio));
    if (canvas.width !== size) {
      canvas.width = canvas.height = size;
      image = null;
    }
    image ??= context.createImageData(size, size);
    return size;
  }

  function paintBall(size, attitude, horizon) {
    const pixels = image.data;
    const middle = size / 2;
    const radius = middle - 1;
    const pixelDegrees = DEGREES / radius;
    const [up, east, north] = [horizon.up, horizon.east, horizon.north].map((axis) => [dot(axis, attitude.forward), dot(axis, attitude.right), dot(axis, attitude.up)]);
    const along = (axis, depth, x, y) => depth * axis[0] + x * axis[1] + y * axis[2];
    for (let row = 0; row < size; row++) {
      const y = (middle - row - 0.5) / radius;
      for (let column = 0; column < size; column++) {
        const x = (column + 0.5 - middle) / radius;
        const at = 4 * (row * size + column);
        const outward = x * x + y * y;
        if (outward > 1) {
          pixels[at + 3] = 0;
          continue;
        }
        const depth = Math.sqrt(1 - outward);
        const pitch = Math.asin(Math.max(-1, Math.min(1, along(up, depth, x, y)))) * DEGREES;
        const heading = Math.atan2(along(east, depth, x, y), along(north, depth, x, y)) * DEGREES;
        const widthDegrees = (LINE_WIDTH_PX * pixelDegrees) / Math.max(depth, 0.25);
        const onLine = nearLine(pitch, PITCH_LINE_DEGREES, widthDegrees) || (Math.abs(pitch) < 80 && nearLine(heading, HEADING_LINE_DEGREES, widthDegrees / Math.cos(pitch / DEGREES)));
        const base = onLine ? LINE_RGB : pitch >= 0 ? SKY_RGB : GROUND_RGB;
        const shade = DARKEST_EDGE + (1 - DARKEST_EDGE) * depth;
        pixels[at] = base[0] * shade;
        pixels[at + 1] = base[1] * shade;
        pixels[at + 2] = base[2] * shade;
        pixels[at + 3] = 255;
      }
    }
    context.putImageData(image, 0, 0);
  }

  function spotOf(direction, attitude, size) {
    const depth = dot(direction, attitude.forward);
    const radius = size / 2 - 1;
    return { x: size / 2 + dot(direction, attitude.right) * radius, y: size / 2 - dot(direction, attitude.up) * radius, depth };
  }

  function paintCompass(size, attitude, horizon, ratio) {
    context.font = `700 ${Math.round(11 * ratio)}px system-ui, sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = `rgb(${LINE_RGB})`;
    for (const [letter, degrees] of COMPASS) {
      const angle = degrees / DEGREES;
      const spot = spotOf([0, 1, 2].map((i) => horizon.north[i] * Math.cos(angle) + horizon.east[i] * Math.sin(angle)), attitude, size);
      if (spot.depth > COMPASS_SHOWN_ABOVE_DEPTH) context.fillText(letter, spot.x, spot.y - 8 * ratio);
    }
  }

  function paintMarker(size, attitude, { direction, kind }, ratio) {
    const spot = spotOf(direction, attitude, size);
    if (spot.depth <= 0) return;
    const r = MARKER_PX * ratio;
    context.strokeStyle = `rgb(${MARKER_RGB[kind]})`;
    context.lineWidth = 2 * ratio;
    context.beginPath();
    context.arc(spot.x, spot.y, r, 0, 2 * Math.PI);
    const ticks = kind === 'burn' ? [[1, 0], [-1, 0], [0, 1], [0, -1]] : [[0, -1], [-1, 0], [1, 0]];
    for (const [dx, dy] of ticks) {
      context.moveTo(spot.x + dx * r, spot.y + dy * r);
      context.lineTo(spot.x + dx * (r + 5 * ratio), spot.y + dy * (r + 5 * ratio));
    }
    if (kind === 'retrograde') {
      const d = r * 0.6;
      context.moveTo(spot.x - d, spot.y - d);
      context.lineTo(spot.x + d, spot.y + d);
      context.moveTo(spot.x + d, spot.y - d);
      context.lineTo(spot.x - d, spot.y + d);
    } else if (kind === 'prograde') {
      context.moveTo(spot.x + 1.5 * ratio, spot.y);
      context.arc(spot.x, spot.y, 1.5 * ratio, 0, 2 * Math.PI);
    }
    context.stroke();
  }

  function paintNose(size, ratio) {
    const middle = size / 2;
    const reach = 22 * ratio;
    context.strokeStyle = `rgb(${NOSE_RGB})`;
    context.lineWidth = 3 * ratio;
    context.beginPath();
    context.moveTo(middle - reach, middle);
    context.lineTo(middle - reach / 3, middle);
    context.lineTo(middle, middle + reach / 3);
    context.lineTo(middle + reach / 3, middle);
    context.lineTo(middle + reach, middle);
    context.stroke();
  }

  return {
    draw(attitude, horizon, markers) {
      const size = fit();
      const ratio = size / canvas.clientWidth;
      paintBall(size, attitude, horizon);
      paintCompass(size, attitude, horizon, ratio);
      for (const marker of markers) paintMarker(size, attitude, marker, ratio);
      paintNose(size, ratio);
    },
  };
}
