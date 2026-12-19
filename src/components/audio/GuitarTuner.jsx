import React, { useState, useMemo } from 'react';
import { Mic, MicOff, Volume2, Square, Sliders, CheckCircle2 } from 'lucide-react';
import { useAudioCapture } from '../../utils/audio/useAudioCapture';
import { computeSpectrum, interpolatePeak, detectFundamentalHPS } from '../../utils/audio/fft';
import { WindowType } from '../../utils/audio/windows';
import { TUNING_PRESETS, findClosestPresetString, frequencyToNote } from '../../utils/audio/pitch';
import SpectrumVisualizer from './SpectrumVisualizer';
import './AudioComponents.css';

/**
 * Full-featured Instrument & Guitar Tuner for Section 4:
 * Equipped with Hann windowing, quadratic peak interpolation,
 * Harmonic Product Spectrum (HPS), and real-time cents deviation meter.
 */
export default function GuitarTuner() {
  const [fftSize] = useState(4096);
  const [selectedPresetKey, setSelectedPresetKey] = useState('GUITAR_STANDARD');
  const [lockedStringIndex, setLockedStringIndex] = useState(null); // null = auto-detect
  const [windowType, setWindowType] = useState(WindowType.HANN);
  const [useInterpolation, setUseInterpolation] = useState(true);
  const [useHPS, setUseHPS] = useState(true);

  const preset = TUNING_PRESETS[selectedPresetKey] || TUNING_PRESETS.GUITAR_STANDARD;

  const {
    isListening,
    liveSamples,
    sampleRate,
    error,
    isPlayingTestTone,
    startListening,
    stopListening,
    playTestTone,
    stopTestTone
  } = useAudioCapture({ bufferSize: fftSize });

  // Compute FFT Spectrum
  const spectrumData = useMemo(() => {
    if (!liveSamples || liveSamples.length === 0) return null;
    return computeSpectrum(liveSamples, sampleRate, {
      fftSize,
      window: windowType
    });
  }, [liveSamples, sampleRate, fftSize, windowType]);

  // Pitch & String Detection
  const tuningInfo = useMemo(() => {
    if (!spectrumData || !spectrumData.magnitudes) return null;

    // Check if there is enough audio energy above noise floor
    if (spectrumData.peakMagnitude < 0.005) {
      return null;
    }

    let detectedFreq = 0;
    let naiveFreq = spectrumData.peakFrequency;

    if (useHPS) {
      const hps = detectFundamentalHPS(
        spectrumData.magnitudes,
        sampleRate,
        fftSize,
        3,
        50,
        900
      );
      if (hps && hps.frequency > 40) {
        detectedFreq = useInterpolation ? hps.frequency : hps.bin * (sampleRate / fftSize);
      }
    }

    if (!detectedFreq || detectedFreq <= 40) {
      if (useInterpolation && spectrumData.peakBin > 0) {
        const refined = interpolatePeak(
          spectrumData.magnitudes,
          spectrumData.peakBin,
          sampleRate,
          fftSize
        );
        detectedFreq = refined.frequency;
      } else {
        detectedFreq = naiveFreq;
      }
    }

    if (detectedFreq <= 40 || !isFinite(detectedFreq)) return null;

    // Determine targeted string (either locked or closest)
    let targetString = null;
    let cents = 0;
    let diffHz = 0;
    let inTune = false;

    if (lockedStringIndex !== null && preset.strings[lockedStringIndex]) {
      targetString = preset.strings[lockedStringIndex];
      cents = 1200 * Math.log2(detectedFreq / targetString.frequency);
      diffHz = detectedFreq - targetString.frequency;
      inTune = Math.abs(cents) <= 4.0;
    } else {
      const closest = findClosestPresetString(detectedFreq, preset);
      if (closest) {
        targetString = closest.stringInfo;
        cents = closest.cents;
        diffHz = closest.diffHz;
        inTune = closest.inTune;
      }
    }

    const chromatic = frequencyToNote(detectedFreq);

    return {
      detectedFreq,
      naiveFreq,
      targetString,
      cents: Math.round(cents * 10) / 10,
      diffHz: Math.round(diffHz * 100) / 100,
      inTune,
      chromatic
    };
  }, [
    spectrumData,
    sampleRate,
    fftSize,
    useHPS,
    useInterpolation,
    lockedStringIndex,
    preset
  ]);

  // Needle position: maps cents [-50, +50] to [0%, 100%]
  const clampedCents = tuningInfo ? Math.max(-50, Math.min(50, tuningInfo.cents)) : 0;
  const needlePercent = ((clampedCents + 50) / 100) * 100;

  // Expected harmonics of target string for visualizer
  const expectedHarmonics = useMemo(() => {
    if (!tuningInfo?.targetString) return [];
    const f0 = tuningInfo.targetString.frequency;
    return [f0, 2 * f0, 3 * f0, 4 * f0];
  }, [tuningInfo]);

  return (
    <div className="audio-widget">
      <div className="audio-widget-header">
        <div>
          <h3 className="audio-widget-title">
            <CheckCircle2 size={20} /> High-Precision Instrument Tuner
          </h3>
          <p className="audio-widget-desc">
            Powered by Cooley-Tukey FFT, Hann windowing, and quadratic peak interpolation for sub-Hz accuracy.
          </p>
        </div>

        {/* Preset Selector */}
        <div className="options-group">
          <select
            className="select-input"
            value={selectedPresetKey}
            onChange={(e) => {
              setSelectedPresetKey(e.target.value);
              setLockedStringIndex(null);
            }}
          >
            {Object.entries(TUNING_PRESETS).map(([key, item]) => (
              <option key={key} value={key}>
                {item.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}

      {/* Control Buttons */}
      <div className="audio-controls-bar">
        {!isListening ? (
          <button className="audio-btn primary" onClick={startListening}>
            <Mic size={16} /> Start Live Tuner
          </button>
        ) : (
          <button className="audio-btn active" onClick={stopListening}>
            <MicOff size={16} /> Turn Off Tuner
          </button>
        )}

        {isPlayingTestTone && (
          <button className="audio-btn" onClick={stopTestTone}>
            <Square size={14} /> Stop Sound
          </button>
        )}
      </div>

      {/* Interactive String Pills */}
      <div className="string-selector-bar">
        {preset.strings.map((str, idx) => {
          const isSelected =
            lockedStringIndex === idx ||
            (lockedStringIndex === null && tuningInfo?.targetString?.name === str.name);
          const isStringInTune = isSelected && tuningInfo?.inTune;

          return (
            <div
              key={str.name + idx}
              className={`string-pill ${isSelected ? 'selected' : ''} ${
                isStringInTune ? 'in-tune' : ''
              }`}
              onClick={() => {
                setLockedStringIndex(lockedStringIndex === idx ? null : idx);
                playTestTone(str.frequency, 'sine', 3);
              }}
              title={`Click to tune string ${str.name} (${str.frequency} Hz)`}
            >
              <div className="string-pill-name">{str.name}</div>
              <div className="string-pill-freq">{str.frequency} Hz</div>
            </div>
          );
        })}
      </div>

      {/* Tuner Main Readout Card */}
      <div className="audio-note-card">
        <div
          className={`note-badge-large ${
            tuningInfo?.inTune
              ? 'in-tune'
              : tuningInfo?.cents < 0
              ? 'flat'
              : tuningInfo?.cents > 0
              ? 'sharp'
              : ''
          }`}
        >
          {tuningInfo?.targetString ? tuningInfo.targetString.name : '—'}
        </div>

        <div className="note-details-group">
          <div className="note-freq-text">
            Detected: <span style={{ color: '#66D9EF' }}>{tuningInfo ? `${tuningInfo.detectedFreq.toFixed(2)} Hz` : 'Listening...'}</span>
          </div>
          {tuningInfo?.targetString && (
            <div className="note-subtext">
              Target String: {tuningInfo.targetString.frequency.toFixed(2)} Hz •{' '}
              <span
                style={{
                  color: tuningInfo.inTune
                    ? '#A6E22E'
                    : tuningInfo.cents < 0
                    ? '#F92672'
                    : '#FD971F',
                  fontWeight: 600
                }}
              >
                {tuningInfo.cents > 0 ? `+${tuningInfo.cents}` : tuningInfo.cents} cents
              </span>{' '}
              ({tuningInfo.diffHz > 0 ? `+${tuningInfo.diffHz}` : tuningInfo.diffHz} Hz)
            </div>
          )}
        </div>

        {tuningInfo && (
          <span
            className={`tune-status-pill ${
              tuningInfo.inTune
                ? 'in-tune'
                : tuningInfo.cents < 0
                ? 'flat'
                : 'sharp'
            }`}
          >
            {tuningInfo.inTune
              ? 'IN TUNE'
              : tuningInfo.cents < 0
              ? 'FLAT ♭'
              : 'SHARP ♯'}
          </span>
        )}
      </div>

      {/* Tuner Needle & Meter Gauge */}
      <div className="tuner-meter-container">
        <div className="tuner-meter-track">
          <div className="tuner-center-mark" />
          <div
            className={`tuner-needle ${tuningInfo?.inTune ? 'in-tune' : ''}`}
            style={{
              left: `${tuningInfo ? needlePercent : 50}%`,
              opacity: tuningInfo ? 1 : 0.4
            }}
          />
        </div>
        <div className="tuner-meter-labels">
          <span>-50 Cents (Flat)</span>
          <span style={{ color: '#A6E22E', fontWeight: 600 }}>0 (Perfect Pitch)</span>
          <span>+50 Cents (Sharp)</span>
        </div>
      </div>

      {/* FFT Harmonics Spectrum Visualizer */}
      <SpectrumVisualizer
        magnitudes={spectrumData?.magnitudes}
        sampleRate={sampleRate}
        fftSize={fftSize}
        minFreq={40}
        maxFreq={700}
        peakFreq={tuningInfo?.detectedFreq}
        harmonics={expectedHarmonics}
        showNearbyNotes={true}
        height={160}
        title="Harmonic Spectrum (Target String & Overtones f₀, 2f₀, 3f₀, 4f₀)"
      />

      {/* DSP Bells & Whistles Toggle Controls */}
      <div className="options-bar" style={{ borderTop: '1px solid #3E3D32', paddingTop: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#FD971F' }}>
          <Sliders size={16} /> <strong>DSP Configuration:</strong>
        </div>

        <div className="options-group">
          <span>Windowing:</span>
          <select
            className="select-input"
            value={windowType}
            onChange={(e) => setWindowType(e.target.value)}
          >
            <option value={WindowType.HANN}>Hann Window (Low Leakage)</option>
            <option value={WindowType.HAMMING}>Hamming Window</option>
            <option value={WindowType.RECTANGULAR}>Rectangular (Naive / Unwindowed)</option>
          </select>
        </div>

        <div className="options-group">
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={useInterpolation}
              onChange={(e) => setUseInterpolation(e.target.checked)}
            />
            Parabolic Peak Interpolation
          </label>
        </div>

        <div className="options-group">
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={useHPS}
              onChange={(e) => setUseHPS(e.target.checked)}
            />
            Harmonic Product Spectrum (HPS)
          </label>
        </div>
      </div>
    </div>
  );
}
