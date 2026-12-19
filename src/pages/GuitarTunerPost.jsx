import React from 'react';
import Header from '../components/Header';
import BlogPost from '../components/BlogPost';
import {
  SignalExplorer,
  GuitarTuner,
  AdvancedFFTExplorer
} from '../components/audio';

/**
 * Blog Post Page: Tuning an Instrument with the Fast Fourier Transform (FFT)
 * 
 * Modular sections allowing text/markdown to be interspersed with
 * interactive browser audio widgets and visualizers.
 */
export default function GuitarTunerPost() {
  // Section 1 & 2: Introduction, math background, and FFT concepts
  const introMarkdown = `
# Tuning an Instrument with the Fast Fourier Transform (FFT)
---

## 1. What is a Fourier Transform?
*Draft your explanation here: how complex waveforms break down into constituent sine and cosine waves, time-domain vs frequency-domain, Euler's formula $e^{i\\theta} = \\cos\\theta + i\\sin\\theta$, and the continuous/discrete Fourier transform:$$X[k] = \\sum_{n=0}^{N-1} x[n] e^{-i \\frac{2\\pi}{N} k n}$$*

## 2. What Can You Do With It?
*Draft your discussion of real-world applications of the FFT, why $O(N \\log N)$ Cooley-Tukey changed digital signal processing, and how pitch detection in audio works.*

---

## 3. Experimenting with Audio: Waveform vs. Spectrum
Before building a dedicated guitar tuner, try singing a pitch, plucking a string, or playing one of the test tones below. Notice how the chaotic oscillation in the time domain resolves into sharp, distinct frequency spikes in the frequency spectrum!
`;

  // Section 4 transition markdown
  const tunerMarkdown = `
---

## 4. The Instrument Tuner: Windowing & Peak Interpolation
A naive FFT bin is often too coarse to tune a musical instrument. For example, an FFT buffer of $N = 4096$ at $44.1\\text{ kHz}$ gives bins spaced $\\approx 10.77\\text{ Hz}$ apart. But for guitar strings (like Low E at $82.41\\text{ Hz}$), a $10\\text{ Hz}$ error is unacceptable!

By applying a **Hann window** to eliminate spectral leakage and **quadratic parabolic interpolation** across adjacent bins, we can achieve sub-Hertz accuracy. Test it out live below:
`;

  // Section 5 transition markdown
  const advancedMarkdown = `
---

## 5. Under the Hood: Deep Dive for the Interested Reader
*Explore the mathematical mechanics of spectral leakage, why rectangular windows produce sinc sidelobes, and how fitting a parabola through $y_1, y_2, y_3$ pinpoints the continuous peak frequency.*
`;

  return (
    <div>
      <Header />
      <div className="blogPost">
        {/* Sections 1 & 2 */}
        <BlogPost contents={introMarkdown} />

        {/* Section 3: Interactive audio signal explorer */}
        <SignalExplorer />

        {/* Section 4: Tuner writeup & interactive widget */}
        <BlogPost contents={tunerMarkdown} />
        <GuitarTuner />

        {/* Section 5: Advanced math deep-dive */}
        <BlogPost contents={advancedMarkdown} />
        <AdvancedFFTExplorer />
      </div>
    </div>
  );
}
