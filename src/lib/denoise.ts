import { clamp } from './music';

/**
 * Clean a recorded sample before playback.
 * 1. A high-pass filter removes rumble and low hum.
 * 2. A light spectral gate lowers steady background noise (hiss, fans, room tone).
 * The gate keeps a gain floor so the voice is not cut to silence between words.
 */
export function denoiseSample(input: Float32Array, sampleRate: number): Float32Array {
  if (input.length < 64) return input.slice();
  const data = input.slice();
  highPass(data, sampleRate, 75);
  spectralGate(data, sampleRate);
  fadeEdges(data, sampleRate);
  return data;
}

function highPass(data: Float32Array, sampleRate: number, cutoffHz: number): void {
  const freq = clamp(cutoffHz, 20, sampleRate * 0.2);
  const w0 = (2 * Math.PI * freq) / sampleRate;
  const cos = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * Math.SQRT1_2);
  const a0 = 1 + alpha;
  const b0 = (1 + cos) / 2 / a0;
  const b1 = -(1 + cos) / a0;
  const b2 = (1 + cos) / 2 / a0;
  const a1 = (-2 * cos) / a0;
  const a2 = (1 - alpha) / a0;

  let x1 = data[0];
  let x2 = data[0];
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < data.length; i += 1) {
    const x0 = data[i];
    const y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    data[i] = y0;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
  }
}

function nextPowerOfTwo(value: number): number {
  let size = 1;
  while (size < value) size *= 2;
  return size;
}

/** In-place radix-2 FFT. `inverse` divides the result by the size. */
function fft(real: Float64Array, imag: Float64Array, inverse: boolean): void {
  const n = real.length;
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = real[i];
      real[i] = real[j];
      real[j] = tr;
      const ti = imag[i];
      imag[i] = imag[j];
      imag[j] = ti;
    }
  }

  for (let len = 2; len <= n; len <<= 1) {
    const angle = ((inverse ? 2 : -2) * Math.PI) / len;
    const wLenR = Math.cos(angle);
    const wLenI = Math.sin(angle);
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let wR = 1;
      let wI = 0;
      for (let k = 0; k < half; k += 1) {
        const uR = real[i + k];
        const uI = imag[i + k];
        const vR = real[i + k + half] * wR - imag[i + k + half] * wI;
        const vI = real[i + k + half] * wI + imag[i + k + half] * wR;
        real[i + k] = uR + vR;
        imag[i + k] = uI + vI;
        real[i + k + half] = uR - vR;
        imag[i + k + half] = uI - vI;
        const nextR = wR * wLenR - wI * wLenI;
        wI = wR * wLenI + wI * wLenR;
        wR = nextR;
      }
    }
  }

  if (inverse) {
    for (let i = 0; i < n; i += 1) {
      real[i] /= n;
      imag[i] /= n;
    }
  }
}

function spectralGate(data: Float32Array, sampleRate: number): void {
  const size = sampleRate >= 32000 ? 2048 : 1024;
  const hop = size >> 2;
  const bins = (size >> 1) + 1;
  const length = data.length;
  if (length < 256) return;

  const starts: number[] = [];
  if (length <= size) {
    starts.push(0);
  } else {
    for (let start = 0; start + size <= length; start += hop) starts.push(start);
    const last = length - size;
    if (starts[starts.length - 1] !== last) starts.push(last);
  }
  const frameCount = starts.length;

  const window = new Float64Array(size);
  for (let i = 0; i < size; i += 1) {
    window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size);
  }

  const real = new Float64Array(size);
  const imag = new Float64Array(size);
  const magnitudes = new Float32Array(frameCount * bins);
  const energies = new Float32Array(frameCount);

  for (let f = 0; f < frameCount; f += 1) {
    const start = starts[f];
    for (let i = 0; i < size; i += 1) {
      real[i] = (data[start + i] ?? 0) * window[i];
      imag[i] = 0;
    }
    fft(real, imag, false);
    let energy = 0;
    const offset = f * bins;
    for (let k = 0; k < bins; k += 1) {
      const magnitude = Math.hypot(real[k], imag[k]);
      magnitudes[offset + k] = magnitude;
      energy += magnitude * magnitude;
    }
    energies[f] = energy;
  }

  // Use the quietest frames as the noise profile.
  const sortedEnergies = Array.from(energies).sort((a, b) => a - b);
  const quietCount = Math.max(1, Math.min(frameCount, Math.ceil(frameCount * 0.15)));
  const quietLimit = sortedEnergies[quietCount - 1];
  const noise = new Float32Array(bins);
  let quietFrames = 0;
  for (let f = 0; f < frameCount; f += 1) {
    if (energies[f] > quietLimit * 1.05 + 1e-9) continue;
    quietFrames += 1;
    const offset = f * bins;
    for (let k = 0; k < bins; k += 1) noise[k] += magnitudes[offset + k];
  }
  if (quietFrames === 0) return;

  let noiseTotal = 0;
  let magnitudeTotal = 0;
  for (let k = 0; k < bins; k += 1) {
    noise[k] /= quietFrames;
    noiseTotal += noise[k] * noise[k];
  }
  for (let i = 0; i < magnitudes.length; i += 1) magnitudeTotal += magnitudes[i] * magnitudes[i];
  // Almost no noise: keep the sample as it is (apart from the high-pass filter).
  if (noiseTotal < magnitudeTotal * 1e-4) return;

  const output = new Float64Array(length);
  const weight = new Float64Array(length);
  const gains = new Float32Array(bins);
  const smoothGains = new Float32Array(bins);
  const previousGains = new Float32Array(bins).fill(1);
  const alpha = 1.45;
  const floorGain = 0.12;

  for (let f = 0; f < frameCount; f += 1) {
    const start = starts[f];
    for (let i = 0; i < size; i += 1) {
      real[i] = (data[start + i] ?? 0) * window[i];
      imag[i] = 0;
    }
    fft(real, imag, false);
    const offset = f * bins;

    for (let k = 0; k < bins; k += 1) {
      const magnitude = magnitudes[offset + k];
      const n = noise[k];
      let gain: number;
      if (n < 1e-5 || magnitude < 1e-5) {
        gain = magnitude < 1e-5 && n < 1e-5 ? 1 : floorGain;
      } else {
        const ratio = (alpha * n * n) / (magnitude * magnitude);
        gain = ratio >= 1 ? floorGain : Math.max(floorGain, Math.sqrt(1 - ratio));
      }
      gains[k] = gain;
    }

    for (let k = 0; k < bins; k += 1) {
      const left = gains[Math.max(0, k - 1)];
      const right = gains[Math.min(bins - 1, k + 1)];
      const smoothed = (left + 2 * gains[k] + right) / 4;
      const value = 0.55 * smoothed + 0.45 * previousGains[k];
      previousGains[k] = value;
      smoothGains[k] = value;
    }

    for (let k = 0; k < bins; k += 1) {
      const gain = smoothGains[k];
      real[k] *= gain;
      imag[k] *= gain;
      if (k > 0 && k < bins - 1) {
        real[size - k] *= gain;
        imag[size - k] *= gain;
      }
    }

    fft(real, imag, true);
    for (let i = 0; i < size; i += 1) {
      const sample = start + i;
      if (sample >= length) break;
      output[sample] += real[i] * window[i];
      weight[sample] += window[i] * window[i];
    }
  }

  for (let i = 0; i < length; i += 1) {
    const w = weight[i];
    data[i] = w > 1e-4 ? output[i] / w : data[i];
  }
}

function fadeEdges(data: Float32Array, sampleRate: number): void {
  const fade = Math.min(Math.floor(sampleRate * 0.004), Math.floor(data.length / 2));
  if (fade < 1) return;
  for (let i = 0; i < fade; i += 1) {
    const gain = i / fade;
    data[i] *= gain;
    data[data.length - 1 - i] *= gain;
  }
}

/** Smallest power of two at or above `value`. Useful for tests and tools. */
export function denoiseFrameSize(sampleRate: number): number {
  return nextPowerOfTwo(sampleRate >= 32000 ? 2048 : 1024);
}
