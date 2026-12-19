import React, { useRef, useEffect } from 'react';

/**
 * High-DPI Canvas visualizer for raw time-domain audio waveforms.
 * 
 * @param {Object} props
 * @param {Float32Array} props.samples - Audio time-domain samples [-1.0, 1.0]
 * @param {number} [props.sampleRate=44100] - Sample rate in Hz
 * @param {number} [props.height=160] - Canvas height in pixels
 * @param {string} [props.color='#66D9EF'] - Waveform line color (Monokai cyan default)
 * @param {string} [props.title='Raw Audio Signal (Time Domain)']
 */
export default function WaveformVisualizer({
  samples,
  sampleRate = 44100,
  height = 160,
  color = '#66D9EF',
  title = 'Raw Audio Signal (Time Domain)'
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

    // Draw horizontal grid lines & zero reference line
    ctx.strokeStyle = '#3E3D32';
    ctx.lineWidth = 1;
    ctx.beginPath();
    // +0.5, 0.0, -0.5 lines
    const midY = height / 2;
    ctx.moveTo(0, midY);
    ctx.lineTo(width, midY);
    ctx.stroke();

    ctx.strokeStyle = '#2F3129';
    ctx.strokeRect(0, 0, width, height);

    if (!samples || samples.length === 0) {
      ctx.fillStyle = '#75715E';
      ctx.font = '12px Inter, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('No audio signal detected (Start mic or play a tone)', width / 2, midY - 6);
      return;
    }

    // Determine duration represented
    const sampleCount = samples.length;
    const durationMs = ((sampleCount / sampleRate) * 1000).toFixed(1);

    // Draw waveform
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.8;
    ctx.lineJoin = 'round';
    ctx.beginPath();

    const sliceWidth = width / sampleCount;
    let x = 0;

    for (let i = 0; i < sampleCount; i++) {
      const v = samples[i]; // value in range [-1, 1]
      // Map [-1, 1] to [height, 0] with some padding
      const y = midY - v * (height * 0.45);

      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
      x += sliceWidth;
    }

    ctx.stroke();

    // Top-left label and duration badge
    ctx.fillStyle = '#75715E';
    ctx.font = '11px Inter, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${sampleCount} samples (~${durationMs} ms)`, 10, 16);

    ctx.textAlign = 'right';
    ctx.fillText('±1.0 Amplitude', width - 10, 16);
  }, [samples, sampleRate, height, color]);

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
