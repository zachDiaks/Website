import { useState, useRef, useEffect, useCallback } from 'react';

/**
 * Custom React hook for microphone capture, audio recording, and test tone generation.
 * Supports both continuous live streaming and snapshot recording.
 * 
 * @param {Object} options
 * @param {number} [options.bufferSize=4096] - Size of audio analysis buffer (power of 2)
 */
export function useAudioCapture({ bufferSize = 4096 } = {}) {
  const [isListening, setIsListening] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordProgress, setRecordProgress] = useState(0);
  const [recordedSamples, setRecordedSamples] = useState(null);
  const [liveSamples, setLiveSamples] = useState(() => new Float32Array(bufferSize));
  const [sampleRate, setSampleRate] = useState(44100);
  const [error, setError] = useState(null);
  const [isPlayingTestTone, setIsPlayingTestTone] = useState(false);
  const [testToneFreq, setTestToneFreq] = useState(440);

  const audioContextRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const analyserRef = useRef(null);
  const sourceNodeRef = useRef(null);
  const animFrameRef = useRef(null);
  const testOscillatorRef = useRef(null);
  const testGainRef = useRef(null);

  // Initialize or get existing AudioContext
  const getAudioContext = useCallback(() => {
    if (!audioContextRef.current || audioContextRef.current.state === 'closed') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) {
        throw new Error('Web Audio API is not supported in this browser.');
      }
      audioContextRef.current = new AudioCtx();
    }
    if (audioContextRef.current.state === 'suspended') {
      audioContextRef.current.resume();
    }
    setSampleRate(audioContextRef.current.sampleRate);
    return audioContextRef.current;
  }, []);

  // Poll time-domain data for live visualizer
  const updateLiveData = useCallback(() => {
    if (!analyserRef.current) return;

    const dataArray = new Float32Array(analyserRef.current.fftSize);
    analyserRef.current.getFloatTimeDomainData(dataArray);
    setLiveSamples(dataArray);

    animFrameRef.current = requestAnimationFrame(updateLiveData);
  }, []);

  /**
   * Starts live microphone monitoring.
   */
  const startListening = useCallback(async () => {
    try {
      setError(null);
      const ctx = getAudioContext();

      // Disable browser filters (echo cancellation/noise suppression) to preserve raw guitar harmonics
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false
        }
      });

      mediaStreamRef.current = stream;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = bufferSize;
      analyserRef.current = analyser;

      const source = ctx.createMediaStreamSource(stream);
      source.connect(analyser);
      sourceNodeRef.current = source;

      setIsListening(true);
      animFrameRef.current = requestAnimationFrame(updateLiveData);
    } catch (err) {
      console.error('Microphone error:', err);
      setError(err.name === 'NotAllowedError' ? 'Microphone access denied.' : err.message);
      setIsListening(false);
    }
  }, [bufferSize, getAudioContext, updateLiveData]);

  /**
   * Stops live microphone monitoring.
   */
  const stopListening = useCallback(() => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }

    if (sourceNodeRef.current) {
      sourceNodeRef.current.disconnect();
      sourceNodeRef.current = null;
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }

    setIsListening(false);
  }, []);

  /**
   * Records a snapshot of audio for a fixed duration (default 2000ms).
   */
  const recordSnapshot = useCallback(
    async (durationMs = 2000) => {
      try {
        setError(null);
        setIsRecording(true);
        setRecordProgress(0);

        const ctx = getAudioContext();
        let stream = mediaStreamRef.current;
        let createdStream = false;

        if (!stream || !stream.active) {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: false,
              noiseSuppression: false,
              autoGainControl: false
            }
          });
          createdStream = true;
        }

        const source = ctx.createMediaStreamSource(stream);
        // Create ScriptProcessor or worklet/analyser buffer to record raw PCM data
        const recordedChunks = [];
        const scriptProcessor = ctx.createScriptProcessor(4096, 1, 1);

        scriptProcessor.onaudioprocess = (e) => {
          const inputData = e.inputBuffer.getChannelData(0);
          recordedChunks.push(new Float32Array(inputData));
        };

        source.connect(scriptProcessor);
        // Connect to destination (silent gain) to keep the processor pulling frames
        const silentGain = ctx.createGain();
        silentGain.gain.value = 0;
        scriptProcessor.connect(silentGain);
        silentGain.connect(ctx.destination);

        const startTime = Date.now();
        const intervalId = setInterval(() => {
          const elapsed = Date.now() - startTime;
          const prog = Math.min(100, Math.round((elapsed / durationMs) * 100));
          setRecordProgress(prog);
        }, 50);

        await new Promise((resolve) => setTimeout(resolve, durationMs));

        clearInterval(intervalId);
        scriptProcessor.disconnect();
        source.disconnect();
        silentGain.disconnect();

        if (createdStream && !isListening) {
          stream.getTracks().forEach((t) => t.stop());
        }

        // Merge recorded chunks
        const totalLength = recordedChunks.reduce((acc, c) => acc + c.length, 0);
        const merged = new Float32Array(totalLength);
        let offset = 0;
        for (const chunk of recordedChunks) {
          merged.set(chunk, offset);
          offset += chunk.length;
        }

        setRecordedSamples(merged);
        setIsRecording(false);
        setRecordProgress(100);
      } catch (err) {
        console.error('Record error:', err);
        setError(err.message);
        setIsRecording(false);
      }
    },
    [getAudioContext, isListening]
  );

  /**
   * Generates a synthetic test tone (Sine, Triangle, Guitar Harmonic model)
   * into both audio output and analyzer so users without a mic can test immediately.
   */
  const playTestTone = useCallback(
    (freq = 440, type = 'sine', durationSec = 3) => {
      try {
        const ctx = getAudioContext();
        stopTestTone();

        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        // If analyser is not active, create one to route the test tone through
        if (!analyserRef.current) {
          const analyser = ctx.createAnalyser();
          analyser.fftSize = bufferSize;
          analyserRef.current = analyser;
        }

        osc.type = type;
        osc.frequency.setValueAtTime(freq, ctx.currentTime);

        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationSec);

        osc.connect(gain);
        gain.connect(ctx.destination);
        gain.connect(analyserRef.current);

        osc.start();
        osc.stop(ctx.currentTime + durationSec);

        testOscillatorRef.current = osc;
        testGainRef.current = gain;
        setTestToneFreq(freq);
        setIsPlayingTestTone(true);

        if (!animFrameRef.current) {
          animFrameRef.current = requestAnimationFrame(updateLiveData);
        }

        osc.onended = () => {
          setIsPlayingTestTone(false);
          testOscillatorRef.current = null;
        };
      } catch (err) {
        console.error('Test tone error:', err);
      }
    },
    [bufferSize, getAudioContext, updateLiveData]
  );

  const stopTestTone = useCallback(() => {
    if (testOscillatorRef.current) {
      try {
        testOscillatorRef.current.stop();
        testOscillatorRef.current.disconnect();
      } catch (e) {
        // ignore already stopped
      }
      testOscillatorRef.current = null;
    }
    setIsPlayingTestTone(false);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if (mediaStreamRef.current) mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close().catch(() => {});
      }
    };
  }, []);

  return {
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
    clearRecorded: () => setRecordedSamples(null),
    playTestTone,
    stopTestTone
  };
}
