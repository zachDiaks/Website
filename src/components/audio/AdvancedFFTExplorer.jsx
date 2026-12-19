import React, { useState, useMemo } from 'react';
import { BookOpen, Play, Volume2, Square } from 'lucide-react';
import { computeSpectrum, interpolatePeak } from '../../utils/audio/fft';
import { WindowType } from '../../utils/audio/windows';
import { frequencyToNote } from '../../utils/audio/pitch';
import SpectrumVisualizer from './SpectrumVisualizer';
import './AudioComponents.css';

/**
 * Interactive Deep-Dive Widget for Section 5 of the blog:
 * Demonstrates Spectral Leakage and Parabolic Peak Interpolation.
 * Allows the reader to test any synthetic frequency and compare:
 * 1. Rectangular window (high leakage) vs Hann window (clean peak).
 * 2. Naive bin rounding (discrete frequency jump) vs Quadratic Interpolation (sub-Hz precision).
 */
export default function AdvancedFFTExplorer() {
  const [testFreq, setTestFreq] = useState(82.41); // Default: Guitar Low E
  const [sampleRate] = useState(44100);
  const [fftSize] = useState(4096);
  const [numHarmonics, setNumHarmonics] = useState(1);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);

  // Generate synthetic test signal in time domain
  const testSignal = useMemo(() => {
    const signal = new Float32Array(fftSize);
    for (let i = 0; i < fftSize; i++) {
      const t = i / sampleRate;
      let val = Math.sin(2 * Math.PI * testFreq * t);
      if (numHarmonics >= 2) {
        val += 0.5 * Math.sin(2 * Math.PI * (2 * testFreq) * t);
      }
      if (numHarmonics >= 3) {
        val += 0.25 * Math.sin(2 * Math.PI * (3 * testFreq) * t);
      }
      signal[i] = val;
    }
    return signal;
  }, [testFreq, sampleRate, fftSize, numHarmonics]);

  // Compute naive unwindowed spectrum (Rectangular)
  const rectSpectrum = useMemo(() => {
    return computeSpectrum(testSignal, sampleRate, {
      fftSize,
      window: WindowType.RECTANGULAR
    });
  }, [testSignal, sampleRate, fftSize]);

  // Compute Hann windowed spectrum
  const hannSpectrum = useMemo(() => {
    return computeSpectrum(testSignal, sampleRate, {
      fftSize,
      window: WindowType.HANN
    });
  }, [testSignal, sampleRate, fftSize]);

  // Compute interpolation results
  const comparisonResults = useMemo(() => {
    const binWidth = sampleRate / fftSize;
    const naiveBin = hannSpectrum.peakBin;
    const naiveFreq = naiveBin * binWidth;
    const naiveErrorHz = Math.abs(naiveFreq - testFreq);
    const naiveNote = frequencyToNote(naiveFreq);

    const refined = interpolatePeak(
      hannSpectrum.magnitudes,
      naiveBin,
      sampleRate,
      fftSize
    );
    const refinedFreq = refined.frequency;
    const refinedErrorHz = Math.abs(refinedFreq - testFreq);
    const refinedNote = frequencyToNote(refinedFreq);

    return {
      binWidth,
      naiveBin,
      naiveFreq,
      naiveErrorHz,
      naiveCents: naiveNote ? naiveNote.cents : 0,
      refinedFreq,
      refinedErrorHz,
      refinedCents: refinedNote ? refinedNote.cents : 0,
      improvementFactor:
        refinedErrorHz > 0 ? (naiveErrorHz / refinedErrorHz).toFixed(1) : '> 1000'
    };
  }, [hannSpectrum, testFreq, sampleRate, fftSize]);

  // Web Audio tone preview
  const toggleAudio = () => {
    if (isPlayingAudio) {
      if (window._testAudioCtx) {
        window._testAudioCtx.close();
        window._testAudioCtx = null;
      }
      setIsPlayingAudio(false);
      return;
    }

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      window._testAudioCtx = ctx;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.setValueAtTime(testFreq, ctx.currentTime);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();

      setIsPlayingAudio(true);
      osc.onended = () => setIsPlayingAudio(false);
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="audio-widget">
      <div className="audio-widget-header">
        <div>
          <h3 className="audio-widget-title">
            <BookOpen size={20} /> Deep Dive: Spectral Leakage & Sub-Bin Interpolation
          </h3>
          <p className="audio-widget-desc">
            Explore why a naive FFT is not enough for an instrument tuner, and how windowing and quadratic interpolation solve it.
          </p>
        </div>
      </div>

      {/* Interactive Controls */}
      <div className="audio-controls-bar">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', width: '100%', maxWidth: '340px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
            <span>Target Frequency:</span>
            <span style={{ color: '#66D9EF', fontWeight: 700 }}>{testFreq.toFixed(2)} Hz</span>
          </div>
          <input
            type="range"
            min="60"
            max="400"
            step="0.05"
            value={testFreq}
            onChange={(e) => setTestFreq(parseFloat(e.target.value))}
            style={{ width: '100%', accentColor: '#FD971F' }}
          />
        </div>

        <button
          className={`audio-btn ${isPlayingAudio ? 'active' : ''}`}
          onClick={toggleAudio}
        >
          {isPlayingAudio ? <Square size={14} /> : <Volume2 size={14} />}{' '}
          {isPlayingAudio ? 'Stop Tone' : 'Hear Frequency'}
        </button>

        <div className="test-tone-group">
          <span style={{ fontSize: '0.8rem', color: '#75715E' }}>Presets:</span>
          <button
            className="audio-btn"
            style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }}
            onClick={() => setTestFreq(82.41)}
          >
            Low E (82.41 Hz)
          </button>
          <button
            className="audio-btn"
            style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }}
            onClick={() => setTestFreq(110.00)}
          >
            A2 (110.00 Hz)
          </button>
          <button
            className="audio-btn"
            style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }}
            onClick={() => setTestFreq(146.83)}
          >
            D3 (146.83 Hz)
          </button>
          <button
            className="audio-btn"
            style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }}
            onClick={() => setTestFreq(440.00)}
          >
            A4 (440.00 Hz)
          </button>
        </div>
      </div>

      {/* Comparison Metrics Table */}
      <div style={{ overflowX: 'auto', marginBottom: '1.25rem' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem', textAlign: 'left' }}>
          <thead>
            <tr style={{ borderBottom: '2px solid #49483E', color: '#FD971F' }}>
              <th style={{ padding: '8px' }}>Method</th>
              <th style={{ padding: '8px' }}>Detected Frequency</th>
              <th style={{ padding: '8px' }}>Absolute Error</th>
              <th style={{ padding: '8px' }}>Cents Deviation</th>
              <th style={{ padding: '8px' }}>Verdict</th>
            </tr>
          </thead>
          <tbody>
            <tr style={{ borderBottom: '1px solid #3E3D32' }}>
              <td style={{ padding: '8px' }}>
                <strong>1. Naive FFT Bin</strong>
                <div style={{ fontSize: '0.75rem', color: '#75715E' }}>
                  Bin #{comparisonResults.naiveBin} (Resolution: {comparisonResults.binWidth.toFixed(2)} Hz)
                </div>
              </td>
              <td style={{ padding: '8px', color: '#F92672', fontWeight: 600 }}>
                {comparisonResults.naiveFreq.toFixed(2)} Hz
              </td>
              <td style={{ padding: '8px', color: '#F92672' }}>
                {comparisonResults.naiveErrorHz.toFixed(2)} Hz
              </td>
              <td style={{ padding: '8px', color: '#F92672' }}>
                {comparisonResults.naiveCents} cents
              </td>
              <td style={{ padding: '8px', color: '#F92672', fontSize: '0.8rem' }}>
                ❌ Too coarse to tune
              </td>
            </tr>
            <tr style={{ borderBottom: '1px solid #3E3D32', backgroundColor: 'rgba(166, 226, 46, 0.05)' }}>
              <td style={{ padding: '8px' }}>
                <strong>2. Hann Window + Parabolic Peak</strong>
                <div style={{ fontSize: '0.75rem', color: '#A6E22E' }}>
                  Sub-bin quadratic curve fitting
                </div>
              </td>
              <td style={{ padding: '8px', color: '#A6E22E', fontWeight: 600 }}>
                {comparisonResults.refinedFreq.toFixed(2)} Hz
              </td>
              <td style={{ padding: '8px', color: '#A6E22E' }}>
                {comparisonResults.refinedErrorHz.toFixed(3)} Hz
              </td>
              <td style={{ padding: '8px', color: '#A6E22E' }}>
                {comparisonResults.refinedCents} cents
              </td>
              <td style={{ padding: '8px', color: '#A6E22E', fontSize: '0.8rem' }}>
                ✓ {comparisonResults.improvementFactor}× more accurate
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Visualizer 1: Rectangular Window (Notice spectral leakage sidelobes) */}
      <SpectrumVisualizer
        magnitudes={rectSpectrum.magnitudes}
        sampleRate={sampleRate}
        fftSize={fftSize}
        minFreq={Math.max(20, testFreq - 80)}
        maxFreq={testFreq + 80}
        peakFreq={rectSpectrum.peakFrequency}
        showNearbyNotes={false}
        height={130}
        title="Unwindowed / Rectangular Window (High Spectral Leakage Sidelobes)"
      />

      {/* Visualizer 2: Hann Window (Clean peak, suppressed sidelobes) */}
      <SpectrumVisualizer
        magnitudes={hannSpectrum.magnitudes}
        sampleRate={sampleRate}
        fftSize={fftSize}
        minFreq={Math.max(20, testFreq - 80)}
        maxFreq={testFreq + 80}
        peakFreq={comparisonResults.refinedFreq}
        showNearbyNotes={true}
        height={140}
        title="Hann Window + Parabolic Interpolation (Suppressed Sidelobes & Sub-Hz Accuracy)"
      />
    </div>
  );
}
