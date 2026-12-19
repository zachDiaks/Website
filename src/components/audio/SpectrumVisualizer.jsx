import React, { useRef, useEffect } from 'react';
import { getNotesInRange, frequencyToNote } from '../../utils/audio/pitch';

/**
 * High-DPI Canvas visualizer for frequency spectrum (FFT magnitude vs. frequency).
 * Supports frequency zooming, peak indicator markers, harmonic markers,
 * and musical note gridlines to show how close audio is to target notes.
 * 
 * @param {Object} props
 * @param {Float32Array} props.magnitudes - Array of FFT magnitude values
 * @param {number} [props.sampleRate=44100] - Audio sample rate in Hz
 * @param {number} [props.fftSize=4096] - FFT buffer length
 * @param {number} [props.minFreq=40] - Lower frequency bound in Hz
 * @param {number} [props.maxFreq=1000] - Upper frequency bound in Hz (e.g. guitar range)
 * @param {number} [props.peakFreq=null] - Detected peak frequency to highlight
 * @param {boolean} [props.showNearbyNotes=true] - Whether to render musical note lines
 * @param {number[]} [props.harmonics=[]] - Optional harmonic frequencies [f0, 2*f0, 3*f0...]
 * @param {number} [props.height=200]
 * @param {string} [props.title='Fast Fourier Transform (Frequency Spectrum)']
 */
export default function SpectrumVisualizer({
  magnitudes,
  sampleRate = 44100,
  fftSize = 4096,
  minFreq = 40,
  maxFreq = 1000,
  peakFreq = null,
  showNearbyNotes = true,
  harmonics = [],
  height = 200,
  title = 'Fast Fourier Transform (Frequency Spectrum)'
}) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = rect.width || 600;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    // Background
    ctx.fillStyle = '#1E1F1C';
    ctx.fillRect(0, 0, width, height);

    // Padding for bottom axis and top labels
    const padTop = 24;
    const padBottom = 22;
    const plotHeight = height - padTop - padBottom;
    const binWidth = sampleRate / fftSize;

    // Map frequency (Hz) to X coordinate
    const freqToX = (f) => {
      const clamped = Math.max(minFreq, Math.min(maxFreq, f));
      return ((clamped - minFreq) / (maxFreq - minFreq)) * width;
    };

    // 1. Draw musical note reference grid lines (if enabled)
    if (showNearbyNotes) {
      const notes = getNotesInRange(minFreq, maxFreq);
      for (const n of notes) {
        const x = freqToX(n.frequency);
        const isAorE = n.note === 'A' || n.note === 'E';

        ctx.strokeStyle = isAorE ? 'rgba(166, 226, 46, 0.25)' : 'rgba(117, 113, 94, 0.2)';
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 3]);
        ctx.beginPath();
        ctx.moveTo(x, padTop);
        ctx.lineTo(x, height - padBottom);
        ctx.stroke();
        ctx.setLineDash([]);

        // Label natural notes at the top
        if (n.isNatural) {
          ctx.fillStyle = isAorE ? '#A6E22E' : '#75715E';
          ctx.font = '10px Inter, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(n.name, x, padTop - 6);
        }
      }
    }

    // 2. Draw frequency axis tick marks at the bottom
    ctx.strokeStyle = '#3E3D32';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, height - padBottom);
    ctx.lineTo(width, height - padBottom);
    ctx.stroke();

    const freqStep = maxFreq - minFreq <= 600 ? 50 : 100;
    const firstTick = Math.ceil(minFreq / freqStep) * freqStep;
    ctx.fillStyle = '#75715E';
    ctx.font = '10px Inter, sans-serif';
    ctx.textAlign = 'center';

    for (let f = firstTick; f <= maxFreq; f += freqStep) {
      const x = freqToX(f);
      ctx.beginPath();
      ctx.moveTo(x, height - padBottom);
      ctx.lineTo(x, height - padBottom + 4);
      ctx.stroke();
      ctx.fillText(`${f}Hz`, x, height - 6);
    }

    if (!magnitudes || magnitudes.length === 0) {
      ctx.fillStyle = '#75715E';
      ctx.font = '12px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Awaiting audio input to compute FFT spectrum...', width / 2, height / 2);
      return;
    }

    // Determine max magnitude in visible range for vertical auto-scaling
    const startBin = Math.max(0, Math.floor(minFreq / binWidth));
    const endBin = Math.min(magnitudes.length - 1, Math.ceil(maxFreq / binWidth));

    let visibleMaxMag = 0.001;
    for (let i = startBin; i <= endBin; i++) {
      if (magnitudes[i] > visibleMaxMag) {
        visibleMaxMag = magnitudes[i];
      }
    }

    // 3. Draw spectrum curve with gradient
    const gradient = ctx.createLinearGradient(0, padTop, 0, height - padBottom);
    gradient.addColorStop(0, 'rgba(253, 151, 31, 0.85)'); // Monokai accent orange
    gradient.addColorStop(0.7, 'rgba(102, 217, 239, 0.4)'); // Monokai cyan
    gradient.addColorStop(1, 'rgba(39, 40, 34, 0.0)');

    ctx.beginPath();
    ctx.moveTo(0, height - padBottom);

    let started = false;
    for (let i = startBin; i <= endBin; i++) {
      const freq = i * binWidth;
      const x = freqToX(freq);
      const normalizedMag = Math.min(1.0, magnitudes[i] / visibleMaxMag);
      const y = height - padBottom - normalizedMag * plotHeight;

      if (!started) {
        ctx.lineTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
    }

    ctx.lineTo(width, height - padBottom);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();

    // Line stroke on top of fill
    ctx.strokeStyle = '#FD971F';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    started = false;
    for (let i = startBin; i <= endBin; i++) {
      const freq = i * binWidth;
      const x = freqToX(freq);
      const normalizedMag = Math.min(1.0, magnitudes[i] / visibleMaxMag);
      const y = height - padBottom - normalizedMag * plotHeight;

      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();

    // 4. Highlight Harmonics if provided
    if (harmonics && harmonics.length > 0) {
      harmonics.forEach((hFreq, idx) => {
        if (hFreq >= minFreq && hFreq <= maxFreq) {
          const hX = freqToX(hFreq);
          ctx.strokeStyle = 'rgba(166, 226, 46, 0.6)'; // Monokai green
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 2]);
          ctx.beginPath();
          ctx.moveTo(hX, padTop + 10);
          ctx.lineTo(hX, height - padBottom);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = '#A6E22E';
          ctx.font = '10px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`${idx + 1}f₀`, hX, padTop + 8);
        }
      });
    }

    // 5. Highlight detected peak frequency
    if (peakFreq && peakFreq >= minFreq && peakFreq <= maxFreq) {
      const peakX = freqToX(peakFreq);
      const noteInfo = frequencyToNote(peakFreq);

      // Vertical line
      ctx.strokeStyle = '#F92672'; // Monokai magenta/error
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(peakX, padTop);
      ctx.lineTo(peakX, height - padBottom);
      ctx.stroke();

      // Peak badge readout
      const badgeText = `${peakFreq.toFixed(1)} Hz ${noteInfo ? `(${noteInfo.name})` : ''}`;
      ctx.font = 'bold 11px Inter, monospace';
      const textWidth = ctx.measureText(badgeText).width;
      const badgeX = Math.max(textWidth / 2 + 10, Math.min(width - textWidth / 2 - 10, peakX));

      ctx.fillStyle = '#F92672';
      ctx.beginPath();
      ctx.roundRect(badgeX - textWidth / 2 - 5, padTop - 2, textWidth + 10, 18, 4);
      ctx.fill();

      ctx.fillStyle = '#F8F8F2';
      ctx.textAlign = 'center';
      ctx.fillText(badgeText, badgeX, padTop + 11);
    }
  }, [magnitudes, sampleRate, fftSize, minFreq, maxFreq, peakFreq, showNearbyNotes, harmonics, height]);

  return (
    <div className="audio-visualizer-container">
      {title && <div className="audio-visualizer-title">{title}</div>}
      <canvas
        ref={canvasRef}
        style={{ width: '100%', height: `${height}px`, display: 'block' }}
      />
    </div>
  );
}
