// Scratch buffers are reused across frames to avoid garbage collection in play.
const frame = new Float32Array(576);
const peaks = new Uint16Array(frame.length / 4 + 1);
const correlation = new Float32Array(frame.length / 2 + 1);

// Average adjacent samples before decimation, then remove the microphone's DC bias.
function prepare(samples, stride, n) {
  let mean = 0;
  let start = samples.length - n * stride;
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let j = 0; j < stride; j++) sum += samples[start++];
    frame[i] = sum / stride;
    mean += frame[i];
  }
  mean /= n;
  // Smooth high harmonics, which can obscure a high-pitched fundamental.
  let energy = 0;
  let prev = frame[0];
  for (let i = 0; i < n; i++) {
    const current = frame[i];
    const next = i + 1 < n ? frame[i + 1] : current;
    frame[i] = (prev + 2 * current + next) / 4 - mean;
    prev = current;
    energy += frame[i] * frame[i];
  }
  return energy;
}

// McLeod's normalized square difference function. Only the two edge
// samples leave the denominator when the lag increases by one.
function correlate(n, last, energy) {
  let norm = 2 * energy;
  correlation[0] = 1;
  for (let lag = 1; lag <= last; lag++) {
    const end = n - lag;
    norm -= frame[lag - 1] ** 2 + frame[end] ** 2;
    let dot = 0;
    for (let i = 0; i < end; i++) dot += frame[i] * frame[i + lag];
    correlation[lag] = 2 * dot / norm;
  }
}

function peakHeight(i) {
  const a = correlation[i - 1], b = correlation[i], c = correlation[i + 1];
  const curvature = 2 * b - a - c;
  return curvature > 0 ? b + (a - c) ** 2 / (8 * curvature) : b;
}

// Keep just the maximum in each positive lobe after the first zero
// crossing. Tiny bumps from background noise otherwise look like notes.
function period(last, threshold) {
  let count = 0;
  let strongest = 0;
  let pos = 0;
  for (let i = 1; i <= last; i++) {
    if (correlation[i] > correlation[pos]) pos = i;
    if (correlation[i] > 0 && i < last) continue;
    if (pos > 0 && pos < last && correlation[pos] > 0.65) {
      peaks[count++] = pos;
      strongest = Math.max(strongest, peakHeight(pos));
    }
    pos = i;
  }
  if (strongest < 0.74) return 0;

  // Choose the earliest strong peak to avoid multiples of the period.
  let k = 0;
  while (peakHeight(peaks[k]) < threshold * strongest) k++;
  const i = peaks[k];
  const w = Math.min(last - i, Math.max(1, Math.round(i / 36)));
  const a = correlation[i - w], b = correlation[i], c = correlation[i + w];
  return 2 * b > a + c ? i + w * (a - c) / (2 * (a + c - 2 * b)) : i;
}

/** Estimate a hummed note in Hz from AnalyserNode float time data. 0 = unvoiced. */
export function detectPitch(samples, sampleRate, threshold=.93) {
  const stride = Math.max(1, Math.round(sampleRate / 12000));
  const rate = sampleRate / stride;
  const n = Math.min(frame.length, Math.floor(samples.length / stride));
  if (n < 64) return 0;
  const energy = prepare(samples, stride, n);
  if (energy < n * 0.002 ** 2) return 0;
  const last = Math.min(Math.ceil(rate / 65) + 1, Math.floor(n / 2));
  correlate(n, last, energy);
  const lag = period(last, threshold);
  const hz = lag ? rate / lag : 0;
  return hz >= 70 && hz <= 1100 ? hz : 0;
}
