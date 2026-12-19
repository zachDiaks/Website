/**
 * Musical note calculations, frequency conversion, and instrument presets.
 */

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const A4_FREQUENCY = 440.0;

/**
 * Standard instrument tuning presets.
 */
export const TUNING_PRESETS = {
  GUITAR_STANDARD: {
    name: 'Guitar (Standard EADGBE)',
    strings: [
      { name: 'E2', note: 'E', octave: 2, frequency: 82.41, stringNum: 6 },
      { name: 'A2', note: 'A', octave: 2, frequency: 110.00, stringNum: 5 },
      { name: 'D3', note: 'D', octave: 3, frequency: 146.83, stringNum: 4 },
      { name: 'G3', note: 'G', octave: 3, frequency: 196.00, stringNum: 3 },
      { name: 'B3', note: 'B', octave: 3, frequency: 246.94, stringNum: 2 },
      { name: 'E4', note: 'E', octave: 4, frequency: 329.63, stringNum: 1 }
    ]
  },
  GUITAR_DROP_D: {
    name: 'Guitar (Drop D)',
    strings: [
      { name: 'D2', note: 'D', octave: 2, frequency: 73.42, stringNum: 6 },
      { name: 'A2', note: 'A', octave: 2, frequency: 110.00, stringNum: 5 },
      { name: 'D3', note: 'D', octave: 3, frequency: 146.83, stringNum: 4 },
      { name: 'G3', note: 'G', octave: 3, frequency: 196.00, stringNum: 3 },
      { name: 'B3', note: 'B', octave: 3, frequency: 246.94, stringNum: 2 },
      { name: 'E4', note: 'E', octave: 4, frequency: 329.63, stringNum: 1 }
    ]
  },
  BASS_STANDARD: {
    name: 'Bass (4-String Standard)',
    strings: [
      { name: 'E1', note: 'E', octave: 1, frequency: 41.20, stringNum: 4 },
      { name: 'A1', note: 'A', octave: 1, frequency: 55.00, stringNum: 3 },
      { name: 'D2', note: 'D', octave: 2, frequency: 73.42, stringNum: 2 },
      { name: 'G2', note: 'G', octave: 2, frequency: 98.00, stringNum: 1 }
    ]
  },
  UKULELE: {
    name: 'Ukulele (Standard GCEA)',
    strings: [
      { name: 'G4', note: 'G', octave: 4, frequency: 392.00, stringNum: 4 },
      { name: 'C4', note: 'C', octave: 4, frequency: 261.63, stringNum: 3 },
      { name: 'E4', note: 'E', octave: 4, frequency: 329.63, stringNum: 2 },
      { name: 'A4', note: 'A', octave: 4, frequency: 440.00, stringNum: 1 }
    ]
  }
};

/**
 * Converts a frequency in Hz to the nearest musical note and cents deviation.
 * Formula: n = 69 + 12 * log2(f / 440)
 * 
 * @param {number} freq - Detected frequency in Hz
 * @returns {{
 *   name: string,
 *   note: string,
 *   octave: number,
 *   targetFreq: number,
 *   cents: number,
 *   diffHz: number,
 *   inTune: boolean
 * } | null}
 */
export function frequencyToNote(freq) {
  if (!freq || freq <= 20 || !isFinite(freq)) {
    return null;
  }

  // MIDI note calculation
  const midiNote = 69 + 12 * Math.log2(freq / A4_FREQUENCY);
  const roundedMidi = Math.round(midiNote);
  const targetFreq = A4_FREQUENCY * Math.pow(2, (roundedMidi - 69) / 12);
  const cents = 1200 * Math.log2(freq / targetFreq);

  const noteIndex = ((roundedMidi % 12) + 12) % 12;
  const octave = Math.floor(roundedMidi / 12) - 1;
  const noteName = NOTE_NAMES[noteIndex];
  const fullName = `${noteName}${octave}`;

  return {
    name: fullName,
    note: noteName,
    octave,
    targetFreq,
    cents: Math.round(cents * 10) / 10,
    diffHz: Math.round((freq - targetFreq) * 100) / 100,
    inTune: Math.abs(cents) <= 4.0
  };
}

/**
 * Returns all musical notes within a given frequency range [minFreq, maxFreq].
 * Useful for labeling frequency axes and nearby note benchmarks.
 * 
 * @param {number} minFreq 
 * @param {number} maxFreq 
 * @returns {Array<{ name: string, note: string, octave: number, frequency: number }>}
 */
export function getNotesInRange(minFreq = 50, maxFreq = 1000) {
  const notes = [];
  const minMidi = Math.max(12, Math.floor(69 + 12 * Math.log2(Math.max(20, minFreq) / A4_FREQUENCY)));
  const maxMidi = Math.min(127, Math.ceil(69 + 12 * Math.log2(Math.max(minFreq, maxFreq) / A4_FREQUENCY)));

  for (let midi = minMidi; midi <= maxMidi; midi++) {
    const freq = A4_FREQUENCY * Math.pow(2, (midi - 69) / 12);
    if (freq >= minFreq && freq <= maxFreq) {
      const noteIndex = ((midi % 12) + 12) % 12;
      const octave = Math.floor(midi / 12) - 1;
      const note = NOTE_NAMES[noteIndex];
      notes.push({
        name: `${note}${octave}`,
        note,
        octave,
        frequency: freq,
        isNatural: !note.includes('#')
      });
    }
  }

  return notes;
}

/**
 * Finds the closest guitar string in a preset for a given detected frequency.
 * 
 * @param {number} freq 
 * @param {Object} preset - A preset from TUNING_PRESETS
 * @returns {{ stringInfo: Object, cents: number, diffHz: number } | null}
 */
export function findClosestPresetString(freq, preset = TUNING_PRESETS.GUITAR_STANDARD) {
  if (!freq || freq <= 20) return null;

  let bestString = null;
  let minAbsCents = Infinity;

  for (const str of preset.strings) {
    const cents = 1200 * Math.log2(freq / str.frequency);
    if (Math.abs(cents) < minAbsCents) {
      minAbsCents = Math.abs(cents);
      bestString = str;
    }
  }

  if (!bestString) return null;

  const cents = 1200 * Math.log2(freq / bestString.frequency);
  return {
    stringInfo: bestString,
    cents: Math.round(cents * 10) / 10,
    diffHz: Math.round((freq - bestString.frequency) * 100) / 100,
    inTune: Math.abs(cents) <= 4.0
  };
}
