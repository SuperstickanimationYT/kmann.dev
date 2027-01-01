import { BOX_INDICES, CAR, carIndices, carLightVertex, carVertex, distantCarVertex, headlightPoolVertex, lampsSeen, SEEN_FROM_CAMERA, WHOLE_CAR_INDICES } from './car-shaders.js';
import { setUniforms } from './gl.js';
import { CAR_INTS, LANE_TEXTURE_WIDTH } from './lanes.js';

const LANE_POINTS_UNIT = 0;
const CAR_LOCATION = 0;
const NEARER_PIXELS = 4;
const WHOLE_CARS_KM = 0.15;
const POOLS_SEEN_KM = 0.18;

const STREET_CARS = `
${SEEN_FROM_CAMERA}
${CAR}
layout(location = ${CAR_LOCATION}) in uvec4 aCar;
uniform highp isampler2D uLanePoints;
uniform float uUnitMetres;
uniform float uLapClock;
uniform vec3 uLanesFromCamera;
uniform vec3 uLanesEast;
uniform vec3 uLanesNorth;
uniform vec3 uLanesUp;

ivec4 lanePoint(int k) {
  int at = int(aCar.x) + k % int(aCar.y & 65535u);
  return texelFetch(uLanePoints, ivec2(at % ${LANE_TEXTURE_WIDTH}, at / ${LANE_TEXTURE_WIDTH}), 0);
}

vec3 inGround(vec3 local) {
  return uLanesEast * local.x + uLanesNorth * local.y + uLanesUp * local.z;
}

Car carAt(int index) {
  Car car;
  car.hash = aCar.w;
  car.type = carType(car.hash, 9u);
  float lap = fract(uLapClock * float(aCar.y >> 16) + float(aCar.z) / 4294967296.0);
  float steps = lap * float(aCar.y & 65535u);
  int from = int(steps);
  float share = steps - float(from);
  ivec4 a = lanePoint(from);
  ivec4 b = lanePoint(from + 1);
  ivec4 c = lanePoint(from + 2);
  car.present = (a.w & b.w & c.w) == 1;
  if (!car.present) return car;
  vec3 weights = vec3(0.5 * (1.0 - share) * (1.0 - share), 0.5 + share - share * share, 0.5 * share * share);
  vec3 place = uUnitMetres * (weights.x * vec3(a.xyz) + weights.y * vec3(b.xyz) + weights.z * vec3(c.xyz));
  car.at = uLanesFromCamera + inGround(place);
  car.forward = normalize(inGround(mix(vec3(b.xyz - a.xyz), vec3(c.xyz - b.xyz), share)));
  car.up = cross(normalize(cross(car.forward, uLanesUp)), car.forward);
  return car;
}`;

export const STREET_CAR_VERTEX = carVertex(STREET_CARS);
export const DISTANT_STREET_CAR_VERTEX = distantCarVertex(STREET_CARS);
export const STREET_POOL_VERTEX = headlightPoolVertex(STREET_CARS);
export const STREET_LIGHT_VERTEX = carLightVertex(STREET_CARS);

export function createStreetView(gl, { streetCarProgram, distantStreetCarProgram, streetPoolProgram, streetLightProgram }) {
  let carMesh = null;

  function bindCarMesh() {
    if (carMesh) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, carMesh);
      return;
    }
    carMesh = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, carMesh);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, carIndices(), gl.STATIC_DRAW);
  }

  function upload(tile) {
    const [vao, buffer, texture] = [gl.createVertexArray(), gl.createBuffer(), gl.createTexture()];
    gl.bindVertexArray(vao);
    bindCarMesh();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, tile.cars, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(CAR_LOCATION);
    gl.vertexAttribDivisor(CAR_LOCATION, 1);
    gl.activeTexture(gl.TEXTURE0 + LANE_POINTS_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16I, LANE_TEXTURE_WIDTH, tile.lanePoints.length / 4 / LANE_TEXTURE_WIDTH, 0, gl.RGBA_INTEGER, gl.SHORT, tile.lanePoints);
    [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach((filter) => gl.texParameteri(gl.TEXTURE_2D, filter, gl.NEAREST));
    tile.onStreets = { vao, buffer, texture };
    tile.cars = null;
    tile.lanePoints = null;
  }

  function release(tile) {
    if (!tile.onStreets) return;
    gl.deleteVertexArray(tile.onStreets.vao);
    gl.deleteBuffer(tile.onStreets.buffer);
    gl.deleteTexture(tile.onStreets.texture);
    tile.onStreets = null;
  }

  function eachPart(program, parts, cameraKm, uniforms, draw) {
    if (!parts.length) return;
    gl.useProgram(program.program);
    setUniforms(gl, program, { ...uniforms, uLanePoints: { int: LANE_POINTS_UNIT } });
    let bound = null;
    for (const part of parts) {
      const { tile, first } = part;
      if (!tile.onStreets) upload(tile);
      if (bound !== tile) {
        gl.bindVertexArray(tile.onStreets.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, tile.onStreets.buffer);
        gl.activeTexture(gl.TEXTURE0 + LANE_POINTS_UNIT);
        gl.bindTexture(gl.TEXTURE_2D, tile.onStreets.texture);
        setUniforms(gl, program, {
          uLanesFromCamera: tile.originKm.map((value, axis) => (value - cameraKm[axis]) * 1000),
          uLanesEast: tile.east,
          uLanesNorth: tile.north,
          uLanesUp: tile.up,
          uUnitMetres: tile.unitMetres,
        });
        bound = tile;
      }
      gl.vertexAttribIPointer(CAR_LOCATION, CAR_INTS, gl.UNSIGNED_INT, 0, first * CAR_INTS * Uint32Array.BYTES_PER_ELEMENT);
      draw(part);
    }
  }

  const sharedBy = ({ lapClock, dark, lightsReachKm }, { pixelAngle, ...uniforms }) => ({ ...uniforms, uPixelAngle: pixelAngle, uNearerShare: NEARER_PIXELS * pixelAngle, uLapClock: lapClock, uDark: dark, uSeenToMetres: lightsReachKm * 1000 });

  function drawSurfaces(streets, cameraKm, uniforms) {
    const shared = sharedBy(streets, uniforms);
    eachPart(streetCarProgram, streets.cars, cameraKm, shared, ({ awayKm, out }) => {
      gl.drawElementsInstanced(gl.TRIANGLES, awayKm < WHOLE_CARS_KM ? WHOLE_CAR_INDICES : BOX_INDICES, gl.UNSIGNED_SHORT, 0, out);
    });
    eachPart(distantStreetCarProgram, streets.distantCars, cameraKm, shared, ({ out }) => gl.drawArraysInstanced(gl.POINTS, 0, 1, out));
  }

  function drawOver(streets, cameraKm, uniforms) {
    if (!streets.lights.length) return;
    const shared = sharedBy(streets, uniforms);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    eachPart(streetPoolProgram, streets.cars.filter(({ awayKm }) => awayKm < POOLS_SEEN_KM), cameraKm, shared, ({ out }) => gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, out));
    eachPart(streetLightProgram, streets.lights, cameraKm, shared, ({ awayKm, carsPerLight, lit }) => {
      const lampsPerCar = lampsSeen(awayKm, uniforms.pixelAngle);
      gl.uniform1f(streetLightProgram.uniforms.uCarsPerLight, carsPerLight);
      gl.uniform1i(streetLightProgram.uniforms.uLampsPerCar, lampsPerCar);
      gl.drawArraysInstanced(gl.POINTS, 0, lampsPerCar, lit);
    });
    gl.disable(gl.BLEND);
    gl.depthMask(true);
  }

  return { drawSurfaces, drawOver, release };
}
