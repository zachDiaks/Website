/**
 * Window functions for spectral analysis to reduce spectral leakage.
 */

export const WindowType = {
  RECTANGULAR: 'rectangular',
  HANN: 'hann',
  HAMMING: 'hamming',
  BLACKMAN: 'blackman'
};

/**
 * Generates a window lookup table of length N.
 * @param {number} N - Window length
 * @param {string} type - 'rectangular' | 'hann' | 'hamming' | 'blackman'
 * @returns {Float32Array}
 */
export function getWindow(N, type = WindowType.HANN) {
  const window = new Float32Array(N);

  switch (type) {
    case WindowType.RECTANGULAR:
      window.fill(1.0);
      break;

    case WindowType.HAMMING:
      for (let n = 0; n < N; n++) {
        window[n] = 0.54 - 0.46 * Math.cos((2 * Math.PI * n) / (N - 1));
      }
      break;

    case WindowType.BLACKMAN:
      for (let n = 0; n < N; n++) {
        window[n] =
          0.42 -
          0.5 * Math.cos((2 * Math.PI * n) / (N - 1)) +
          0.08 * Math.cos((4 * Math.PI * n) / (N - 1));
      }
      break;

    case WindowType.HANN:
    default:
      for (let n = 0; n < N; n++) {
        window[n] = 0.5 * (1 - Math.cos((2 * Math.PI * n) / (N - 1)));
      }
      break;
  }

  return window;
}

/**
 * Applies a window function to input samples in-place or returns a new Float32Array.
 * @param {Float32Array|number[]} samples
 * @param {string} type
 * @returns {Float32Array}
 */
export function applyWindow(samples, type = WindowType.HANN) {
  const N = samples.length;
  const win = getWindow(N, type);
  const out = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    out[i] = samples[i] * win[i];
  }
  return out;
}
