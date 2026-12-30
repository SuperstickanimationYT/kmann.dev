const SECONDS_PER_KM = 3;
const HEARD_WITHIN_KM = 20;
const THUNDER_SAMPLE_RATE = 16000;
const AIR_THINS_OVER_KM = 8;
const LOUDNESS = 0.55;
const FULL_LOUDNESS_WITHIN_KM = 2;
const CRACK_HEARD_WITHIN_KM = 4;
const RUMBLE_SECONDS = [3, 8];
const ROLLS = 9;
const MUFFLED_HERTZ = 110;
const SHARP_HERTZ = 2600;
const MUFFLED_OVER_KM = 3.5;
const NOISE_LEAK = 0.985;

function thunderSamples(distanceKm) {
  const seconds = Math.min(RUMBLE_SECONDS[1], RUMBLE_SECONDS[0] + 0.4 * distanceKm);
  const samples = new Float32Array(Math.round(seconds * THUNDER_SAMPLE_RATE));
  const rolls = Array.from({ length: ROLLS }, (_, i) => ({ from: (i / ROLLS) * 0.6 * seconds * (0.6 + 0.8 * Math.random()), strength: (0.3 + 0.7 * Math.random()) * (1 - (0.7 * i) / ROLLS), fade: 0.25 + 0.5 * Math.random() }));
  const crack = Math.max(0, 1 - distanceKm / CRACK_HEARD_WITHIN_KM);
  let rumble = 0;
  let loudest = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / THUNDER_SAMPLE_RATE;
    const white = 2 * Math.random() - 1;
    rumble = NOISE_LEAK * rumble + 0.1 * white;
    let envelope = 0;
    for (const { from, strength, fade } of rolls) if (t > from) envelope += strength * Math.min(1, (t - from) / 0.05) * Math.exp(-(t - from) / fade);
    const ending = Math.min(1, (seconds - t) / 0.5);
    samples[i] = (rumble * envelope + 0.5 * crack * white * Math.exp(-t / 0.12)) * ending;
    loudest = Math.max(loudest, Math.abs(samples[i]));
  }
  return samples.map((sample) => sample / loudest);
}

export function createThunder() {
  let context = null;
  const sounding = new Map();

  function schedule({ id, distanceKm, age }, cameraHeightKm) {
    const samples = thunderSamples(distanceKm);
    const buffer = context.createBuffer(1, samples.length, THUNDER_SAMPLE_RATE);
    buffer.copyToChannel(samples, 0);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const muffling = context.createBiquadFilter();
    muffling.type = 'lowpass';
    muffling.frequency.value = MUFFLED_HERTZ + SHARP_HERTZ * Math.exp(-distanceKm / MUFFLED_OVER_KM);
    const gain = context.createGain();
    const fading = 1 - distanceKm / HEARD_WITHIN_KM;
    gain.gain.value = LOUDNESS * fading * Math.min(1, FULL_LOUDNESS_WITHIN_KM / distanceKm) * Math.exp(-cameraHeightKm / AIR_THINS_OVER_KM);
    source.connect(muffling).connect(gain).connect(context.destination);
    source.onended = () => sounding.delete(id);
    source.start(context.currentTime + Math.max(0, SECONDS_PER_KM * distanceKm - age));
    sounding.set(id, source);
  }

  function silence() {
    for (const source of sounding.values()) source.stop();
    sounding.clear();
  }

  return {
    wake() {
      context ??= new AudioContext();
      context.resume();
    },
    hear(flashes, cameraHeightKm) {
      if (!context) return;
      for (const flash of flashes) if (flash.distanceKm < HEARD_WITHIN_KM && !sounding.has(flash.id)) schedule(flash, cameraHeightKm);
    },
    silence,
  };
}
