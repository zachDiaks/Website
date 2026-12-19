import React, { useState, useMemo } from 'react';
import { Mic, MicOff, Disc, Volume2, Square, Sparkles } from 'lucide-react';
import { useAudioCapture } from '../../utils/audio/useAudioCapture';
import { computeSpectrum, interpolatePeak } from '../../utils/audio/fft';
import { frequencyToNote } from '../../utils/audio/pitch';
import WaveformVisualizer from './WaveformVisualizer';
import SpectrumVisualizer from './SpectrumVisualizer';
import './AudioComponents.css';

/**
 * Interactive Signal Explorer for Section 3 of the blog post:
 * Allows readers to sing, play a guitar note, or test synthetic tones.
 * Displays both the raw time-domain signal and the FFT frequency spectrum,
 * labeling nearby musical notes to see how close they came.
 */
export default function SignalExplorer() {
  const [fftSize, setFftSize] = useState(4096);
  const [maxFreq, setMaxFreq] = useState(1200);
  const [showNotes, setShowNotes] = useState(true);

  const {
    isListening,
    isRecording,
    recordProgress,
    recordedSamples,
    liveSamples,
    sampleRate,
    error,
    isPlayingTestTone,
    testToneFreq,
    startListening,
    stopListening,
    recordSnapshot,
    clearRecorded,
    playTestTone,
    stopTestTone
  } = useAudioCapture({ bufferSize: fftSize });

  // Use recorded samples if available (frozen), otherwise live samples
  const activeSamples = useMemo(() => {
    if (recordedSamples && recordedSamples.length >= fftSize) {
      return recordedSamples.slice(0, fftSize);
    }
    return liveSamples;
  }, [recordedSamples, liveSamples, fftSize]);

  // Compute FFT spectrum on active samples
  const spectrumData = useMemo(() => {
    if (!activeSamples || activeSamples.length === 0) return null;
    return computeSpectrum(activeSamples, sampleRate, { fftSize });
  }, [activeSamples, sampleRate, fftSize]);

  // Interpolate peak frequency for high accuracy
  const peakInfo = useMemo(() => {
    if (!spectrumData || !spectrumData.peakBin) return null;
    const refined = interpolatePeak(
      spectrumData.magnitudes,
      spectrumData.peakBin,
      sampleRate,
      fftSize
    );
    const noteInfo = frequencyToNote(refined.frequency);
    return {
      ...refined,
      naiveFreq: spectrumData.peakFrequency,
      note: noteInfo
    };
  }, [spectrumData, sampleRate, fftSize]);

  const hasAudioActivity =
    (activeSamples && activeSamples.some((s) => Math.abs(s) > 0.01)) || isPlayingTestTone;

  return (
    <div className="audio-widget">
      <div className="audio-widget-header">
        <div>
          <h3 className="audio-widget-title">
            <Sparkles size={20} /> Audio Signal & FFT Explorer
          </h3>
          <p className="audio-widget-desc">
            Sing a note, pluck a string, or play a test tone to inspect the raw waveform alongside its frequency decomposition.
          </p>
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}

      {/* Control Buttons */}
      <div className="audio-controls-bar">
        {!isListening ? (
          <button className="audio-btn primary" onClick={startListening}>
            <Mic size={16} /> Start Live Mic
          </button>
        ) : (
          <button className="audio-btn active" onClick={stopListening}>
            <MicOff size={16} /> Stop Mic
          </button>
        )}

        <button
          className="audio-btn"
          disabled={isRecording}
          onClick={() => recordSnapshot(2000)}
        >
          <Disc size={16} /> {isRecording ? `Recording... (${recordProgress}%)` : 'Record 2s Snapshot'}
        </button>

        {recordedSamples && (
          <button className="audio-btn" onClick={clearRecorded}>
            Clear Frozen Snapshot
          </button>
        )}

        <div className="test-tone-group">
          <span style={{ fontSize: '0.85rem', color: '#75715E' }}>Test Tones:</span>
          <button
            className="audio-btn"
            style={{ padding: '0.35rem 0.6rem', fontSize: '0.8rem' }}
            onClick={() => playTestTone(440, 'sine', 3)}
          >
            <Volume2 size={14} /> A4 (440Hz)
          </button>
          <button
            className="audio-btn"
            style={{ padding: '0.35rem 0.6rem', fontSize: '0.8rem' }}
            onClick={() => playTestTone(110, 'sine', 3)}
          >
            <Volume2 size={14} /> A2 Guitar (110Hz)
          </button>
          <button
            className="audio-btn"
            style={{ padding: '0.35rem 0.6rem', fontSize: '0.8rem' }}
            onClick={() => playTestTone(82.41, 'sine', 3)}
          >
            <Volume2 size={14} /> E2 Low (82.4Hz)
          </button>
          {isPlayingTestTone && (
            <button
              className="audio-btn"
              style={{ padding: '0.35rem 0.6rem', fontSize: '0.8rem' }}
              onClick={stopTestTone}
            >
              <Square size={14} /> Stop
            </button>
          )}
        </div>
      </div>

      {/* Detected Note and Frequency Card */}
      {hasAudioActivity && peakInfo && peakInfo.frequency > 40 && (
        <div className="audio-note-card">
          <div
            className={`note-badge-large ${
              peakInfo.note?.inTune
                ? 'in-tune'
                : peakInfo.note?.cents < 0
                ? 'flat'
                : 'sharp'
            }`}
          >
            {peakInfo.note ? peakInfo.note.name : '—'}
          </div>
          <div className="note-details-group">
            <div className="note-freq-text">
              Dominant Frequency: <span style={{ color: '#66D9EF' }}>{peakInfo.frequency.toFixed(2)} Hz</span>
            </div>
            {peakInfo.note && (
              <div className="note-subtext">
                Target: {peakInfo.note.targetFreq.toFixed(2)} Hz • Offset:{' '}
                <span
                  style={{
                    color: peakInfo.note.cents >= 0 ? '#FD971F' : '#F92672',
                    fontWeight: 600
                  }}
                >
                  {peakInfo.note.cents > 0 ? `+${peakInfo.note.cents}` : peakInfo.note.cents} cents
                </span>{' '}
                ({peakInfo.note.diffHz > 0 ? `+${peakInfo.note.diffHz}` : peakInfo.note.diffHz} Hz)
              </div>
            )}
          </div>
          {peakInfo.note && (
            <span
              className={`tune-status-pill ${
                peakInfo.note.inTune
                  ? 'in-tune'
                  : peakInfo.note.cents < 0
                  ? 'flat'
                  : 'sharp'
              }`}
            >
              {peakInfo.note.inTune
                ? 'In Tune'
                : peakInfo.note.cents < 0
                ? 'Flat'
                : 'Sharp'}
            </span>
          )}
        </div>
      )}

      {/* 1. Raw Time-Domain Waveform Visualizer */}
      <WaveformVisualizer
        samples={activeSamples}
        sampleRate={sampleRate}
        height={130}
        color="#66D9EF"
        title="1. Raw Audio Signal (Time Domain)"
      />

      {/* 2. FFT Frequency Spectrum Visualizer */}
      <SpectrumVisualizer
        magnitudes={spectrumData?.magnitudes}
        sampleRate={sampleRate}
        fftSize={fftSize}
        minFreq={40}
        maxFreq={maxFreq}
        peakFreq={peakInfo?.frequency}
        showNearbyNotes={showNotes}
        height={190}
        title="2. Fast Fourier Transform (Frequency Spectrum with Nearby Notes)"
      />

      {/* Display Options Bar */}
      <div className="options-bar">
        <div className="options-group">
          <span>Frequency Range:</span>
          <select
            className="select-input"
            value={maxFreq}
            onChange={(e) => setMaxFreq(Number(e.target.value))}
          >
            <option value={600}>Bass / Low Guitar (40 – 600 Hz)</option>
            <option value={1200}>Guitar & Instruments (40 – 1,200 Hz)</option>
            <option value={2400}>Vocal & High Strings (40 – 2,400 Hz)</option>
            <option value={5000}>Full Audio Range (40 – 5,000 Hz)</option>
          </select>
        </div>

        <div className="options-group">
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={showNotes}
              onChange={(e) => setShowNotes(e.target.checked)}
            />
            Show Note Reference Grid
          </label>
        </div>
      </div>
    </div>
  );
}
