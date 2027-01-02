import { siteUp } from './launch-site.js';
import { buildLaunchSite } from './launch-site-model.js';

const SEEN_WITHIN_KM = 160;
const NO_SITE = { drawn: [], beforeSun: [], casters: [] };
const apartKm = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export function createLaunchSiteParts() {
  let model = null;

  function visible(ground, { withinView, beforeSun, light }) {
    if (!ground.settings.launchSite) return NO_SITE;
    const camera = ground.cameraLocalKm;
    if (apartKm(camera, siteUp([0, 0]).map((value) => value * ground.body.radiusKm)) > SEEN_WITHIN_KM) return NO_SITE;
    model ??= buildLaunchSite();
    const casts = (chunk) => {
      const from = chunk.centreKm.map((value, axis) => value - camera[axis]);
      const along = from[0] * light.sun[0] + from[1] * light.sun[1] + from[2] * light.sun[2];
      const aside = Math.sqrt(Math.max(0, from[0] ** 2 + from[1] ** 2 + from[2] ** 2 - along * along)) - chunk.boundKm;
      return { ...chunk, model, within: light.halvesKm.map((halfKm) => aside < halfKm * Math.SQRT2 && Math.abs(along) - chunk.boundKm < light.depthKm) };
    };
    const shown = (test) => model.chunks.filter(test).map((chunk) => ({ ...chunk, model }));
    return {
      drawn: shown(withinView),
      beforeSun: shown((chunk) => chunk.casts && beforeSun(chunk)),
      casters: light ? model.chunks.filter((chunk) => chunk.casts).map(casts).filter(({ within }) => within.some(Boolean)) : [],
    };
  }

  return { visible };
}
