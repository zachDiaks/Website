/**
 * Cooley-Tukey Radix-2 Fast Fourier Transform and Spectral Analysis utilities.
 */

import { applyWindow, WindowType } from './windows';

/**
 * Computes in-place Radix-2 Cooley-Tukey FFT.
 * Modifies real and imag arrays directly. Length N MUST be a power of 2.
 * 
 * @param {Float32Array|Float64Array} real - Real part of the signal
 * @param {Float32Array|Float64Array} imag - Imaginary part of the signal (initially all 0s for real audio)
 */
export function cooleyTukeyFFT(real, imag) {
  const N = real.length;
  if ((N & (N - 1)) !== 0) {
    throw new Error(`FFT size must be a power of 2, received ${N}`);
  }

  // 1. Bit-reversal permutation
  let j = 0;
  for (let i = 0; i < N - 1; i++) {
    if (i < j) {
      const tempR = real[i];
      real[i] = real[j];
      real[j] = tempR;

      const tempI = imag[i];
      imag[i] = imag[j];
      imag[j] = tempI;
    }
    let k = N >> 1;
    while (k <= j) {
      j -= k;
      k >>= 1;
    }
    j += k;
  }

  // 2. Butterfly computations
  for (let len = 2; len <= N; len <<= 1) {
    const halfLen = len >> 1;
    const angle = (-2 * Math.PI) / len;
    const wStepR = Math.cos(angle);
    const wStepI = Math.sin(angle);

    for (let i = 0; i < N; i += len) {
      let wR = 1.0;
      let wI = 0.0;

      for (let k = 0; k < halfLen; k++) {
        const uR = real[i + k];
        const uI = imag[i + k];

        const tR = wR * real[i + k + halfLen] - wI * imag[i + k + halfLen];
        const tI = wR * imag[i + k + halfLen] + wI * real[i + k + halfLen];

        real[i + k] = uR + tR;
        imag[i + k] = uI + tI;

        real[i + k + halfLen] = uR - tR;
        imag[i + k + halfLen] = uI - tI;

        const nextWR = wR * wStepR - wI * wStepI;
        const nextWI = wR * wStepI + wI * wStepR;
        wR = nextWR;
        wI = nextWI;
      }
    }
  }
}

/**
 * Returns the nearest power of 2 less than or equal to n (or specified maximum).
 */
export function nearestPowerOfTwo(n) {
  return 1 << Math.floor(Math.log2(n));
}

/**
 * Computes frequency spectrum from time-domain audio samples.
 * 
 * @param {Float32Array|number[]} samples - Raw audio time-domain samples
 * @param {number} sampleRate - Audio sample rate in Hz (e.g. 44100 or 48000)
 * @param {Object} options
 * @param {string} [options.window=WindowType.HANN] - Windowing algorithm
 * @param {number} [options.fftSize] - Optional FFT size (power of 2)
 * @returns {{
 *   magnitudes: Float32Array,
 *   frequencies: Float32Array,
 *   sampleRate: number,
 *   fftSize: number,
 *   binWidth: number,
 *   peakBin: number,
 *   peakFrequency: number,
 *   peakMagnitude: number
 * }}
 */
export function computeSpectrum(samples, sampleRate = 44100, options = {}) {
  const windowType = options.window !== undefined ? options.window : WindowType.HANN;
  const targetSize = options.fftSize || nearestPowerOfTwo(samples.length);
  const N = Math.min(targetSize, nearestPowerOfTwo(samples.length));

  if (N <= 0) {
    return {
      magnitudes: new Float32Array(0),
      frequencies: new Float32Array(0),
      sampleRate,
      fftSize: 0,
      binWidth: 0,
      peakBin: 0,
      peakFrequency: 0,
      peakMagnitude: 0
    };
  }

  // Slice to length N and apply window
  let windowed;
  if (samples.length >= N) {
    windowed = samples.slice(0, N);
  } else {
    windowed = new Float32Array(N);
    windowed.set(samples);
  }

  if (windowType !== WindowType.RECTANGULAR) {
    windowed = applyWindow(windowed, windowType);
  }

  const real = new Float32Array(windowed);
  const imag = new Float32Array(N);

  cooleyTukeyFFT(real, imag);

  const halfN = N >> 1;
  const magnitudes = new Float32Array(halfN);
  const frequencies = new Float32Array(halfN);
  const binWidth = sampleRate / N;

  let peakBin = 0;
  let maxMag = -1;

  // Compute magnitude for positive frequencies k in [0, N/2 - 1]
  for (let k = 0; k < halfN; k++) {
    // Normalization factor: 2/N for k > 0, 1/N for DC
    const norm = k === 0 ? 1 / N : 2 / N;
    const mag = Math.sqrt(real[k] * real[k] + imag[k] * imag[k]) * norm;
    magnitudes[k] = mag;
    frequencies[k] = k * binWidth;

    // Ignore near-DC bins (e.g., < 40 Hz) when looking for peaks to avoid mic rumble
    if (frequencies[k] >= 40 && mag > maxMag) {
      maxMag = mag;
      peakBin = k;
    }
  }

  return {
    magnitudes,
    frequencies,
    sampleRate,
    fftSize: N,
    binWidth,
    peakBin,
    peakFrequency: frequencies[peakBin] || 0,
    peakMagnitude: maxMag >= 0 ? maxMag : 0
  };
}

/**
 * Refines a peak frequency using parabolic (quadratic) interpolation on adjacent bins.
 * 
 * Given bin k with magnitude y2, and neighbors y1 (k-1) and y3 (k+1):
 *   delta = 0.5 * (y1 - y3) / (y1 - 2*y2 + y3)
 *   interpolatedBin = k + delta
 *   interpolatedFreq = interpolatedBin * (sampleRate / N)
 * 
 * @param {Float32Array} magnitudes 
 * @param {number} peakBin 
 * @param {number} sampleRate 
 * @param {number} fftSize 
 * @returns {{ frequency: number, binOffset: number, refinedMagnitude: number }}
 */
export function interpolatePeak(magnitudes, peakBin, sampleRate, fftSize) {
  const binWidth = sampleRate / fftSize;
  const naiveFreq = peakBin * binWidth;

  if (peakBin <= 0 || peakBin >= magnitudes.length - 1) {
    return {
      frequency: naiveFreq,
      binOffset: 0,
      refinedMagnitude: magnitudes[peakBin] || 0
    };
  }

  const y1 = magnitudes[peakBin - 1];
  const y2 = magnitudes[peakBin];
  const y3 = magnitudes[peakBin + 1];

  const denom = y1 - 2 * y2 + y3;
  if (Math.abs(denom) < 1e-12) {
    return {
      frequency: naiveFreq,
      binOffset: 0,
      refinedMagnitude: y2
    };
  }

  const delta = (0.5 * (y1 - y3)) / denom;
  const clampedDelta = Math.max(-0.5, Math.min(0.5, delta));
  const refinedBin = peakBin + clampedDelta;
  const refinedFreq = refinedBin * binWidth;
  const refinedMag = y2 - 0.25 * (y1 - y3) * clampedDelta;

  return {
    frequency: refinedFreq,
    binOffset: clampedDelta,
    refinedMagnitude: Math.max(0, refinedMag)
  };
}

/**
 * Detects fundamental frequency using Harmonic Product Spectrum (HPS)
 * downsampling to prevent octave jump errors when harmonics are stronger than f0.
 * 
 * @param {Float32Array} magnitudes 
 * @param {number} sampleRate 
 * @param {number} fftSize 
 * @param {number} [numHarmonics=3] 
 * @param {number} [minFreq=60] 
 * @param {number} [maxFreq=1200] 
 * @returns {{ frequency: number, bin: number }}
 */
export function detectFundamentalHPS(
  magnitudes,
  sampleRate,
  fftSize,
  numHarmonics = 3,
  minFreq = 60,
  maxFreq = 1200
) {
  const binWidth = sampleRate / fftSize;
  const minBin = Math.max(1, Math.floor(minFreq / binWidth));
  const maxBin = Math.min(
    Math.floor(magnitudes.length / numHarmonics),
    Math.floor(maxFreq / binWidth)
  );

  if (minBin >= maxBin) {
    return { frequency: 0, bin: 0 };
  }

  const hps = new Float32Array(maxBin);
  for (let i = minBin; i < maxBin; i++) {
    let product = magnitudes[i];
    for (let h = 2; h <= numHarmonics; h++) {
      product *= magnitudes[i * h] || 0;
    }
    hps[i] = product;
  }

  let bestBin = minBin;
  let bestVal = -1;
  for (let i = minBin; i < maxBin; i++) {
    if (hps[i] > bestVal) {
      bestVal = hps[i];
      bestBin = i;
    }
  }

  // Refine using parabolic interpolation on the original magnitudes around bestBin
  const refined = interpolatePeak(magnitudes, bestBin, sampleRate, fftSize);

  return {
    frequency: refined.frequency,
    bin: bestBin,
    binOffset: refined.binOffset
  };
}
