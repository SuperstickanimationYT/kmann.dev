const SURFACE_HIDING_KINDS = ['clouded', 'hazy'];

const hidesSurface = (body) => SURFACE_HIDING_KINDS.includes(body.kind);
const reddenedByAir = (body) => body.eclipsers?.some(({ reddens }) => reddens);

export function bodyWithoutAir(body) {
  if (!body.haze && !hidesSurface(body) && !reddenedByAir(body)) return body;
  return {
    ...body,
    haze: undefined,
    kind: hidesSurface(body) ? 'rocky' : body.kind,
    eclipsers: body.eclipsers?.map((eclipser) => ({ ...eclipser, reddens: false })),
  };
}

const bareGrounds = new WeakMap();

export function groundWithoutAir(settings) {
  if (!bareGrounds.has(settings)) {
    const { air, clouds, ...bare } = settings;
    bareGrounds.set(settings, bare);
  }
  return bareGrounds.get(settings);
}
