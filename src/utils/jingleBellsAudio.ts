// Warm acoustic piano Web Audio API synthesizer playing "Jingle Bells"

interface PianoEvent {
  melody?: number[]; // right-hand piano keys (Hz)
  beats: number;
  leftHand?: number[]; // left-hand bass/chord keys (Hz)
  velocity?: number;
}

const NOTE: Record<string, number> = {
  F2: 87.31,
  G2: 98.0,
  A2: 110.0,
  B2: 123.47,
  C3: 130.81,
  D3: 146.83,
  E3: 164.81,
  F3: 174.61,
  G3: 196.0,
  A3: 220.0,
  B3: 246.94,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
  A5: 880.0,
};

// Expressive piano arrangement (Chorus + Verse) in C Major
const JINGLE_BELLS_PIANO_SCORE: PianoEvent[] = [
  // --- CHORUS ---
  // Jingle bells, jingle bells
  { melody: [NOTE.E5], beats: 1, leftHand: [NOTE.C3, NOTE.G3, NOTE.E4], velocity: 0.82 },
  { melody: [NOTE.E5], beats: 1, velocity: 0.72 },
  { melody: [NOTE.E5], beats: 2, leftHand: [NOTE.G3, NOTE.E4], velocity: 0.85 },

  { melody: [NOTE.E5], beats: 1, leftHand: [NOTE.C3, NOTE.G3, NOTE.E4], velocity: 0.82 },
  { melody: [NOTE.E5], beats: 1, velocity: 0.72 },
  { melody: [NOTE.E5], beats: 2, leftHand: [NOTE.G3, NOTE.E4], velocity: 0.85 },

  // Jingle all the way!
  { melody: [NOTE.E5], beats: 1, leftHand: [NOTE.C3, NOTE.G3, NOTE.E4], velocity: 0.84 },
  { melody: [NOTE.G5], beats: 1, velocity: 0.88 },
  { melody: [NOTE.C5], beats: 1.5, leftHand: [NOTE.G3, NOTE.E4], velocity: 0.8 },
  { melody: [NOTE.D5], beats: 0.5, velocity: 0.74 },
  { melody: [NOTE.E5, NOTE.C4], beats: 4, leftHand: [NOTE.C3, NOTE.G3, NOTE.E4], velocity: 0.88 },

  // Oh what fun it is to ride
  { melody: [NOTE.F5], beats: 1, leftHand: [NOTE.F3, NOTE.C4, NOTE.A4], velocity: 0.84 },
  { melody: [NOTE.F5], beats: 1, velocity: 0.76 },
  { melody: [NOTE.F5], beats: 1.5, leftHand: [NOTE.A3, NOTE.C4], velocity: 0.82 },
  { melody: [NOTE.F5], beats: 0.5, velocity: 0.72 },

  { melody: [NOTE.F5], beats: 1, leftHand: [NOTE.C3, NOTE.G3, NOTE.E4], velocity: 0.8 },
  { melody: [NOTE.E5], beats: 1, velocity: 0.76 },
  { melody: [NOTE.E5], beats: 1, leftHand: [NOTE.G3, NOTE.C4], velocity: 0.78 },
  { melody: [NOTE.E5], beats: 0.5, velocity: 0.7 },
  { melody: [NOTE.E5], beats: 0.5, velocity: 0.72 },

  // In a one-horse open sleigh, hey!
  { melody: [NOTE.E5], beats: 1, leftHand: [NOTE.G3, NOTE.D4], velocity: 0.82 },
  { melody: [NOTE.D5], beats: 1, velocity: 0.76 },
  { melody: [NOTE.D5], beats: 1, leftHand: [NOTE.D3, NOTE.A3], velocity: 0.78 },
  { melody: [NOTE.E5], beats: 1, velocity: 0.8 },
  { melody: [NOTE.D5], beats: 2, leftHand: [NOTE.G2, NOTE.G3, NOTE.B3], velocity: 0.84 },
  { melody: [NOTE.G5], beats: 2, leftHand: [NOTE.B3, NOTE.F4], velocity: 0.88 },

  // Jingle bells, jingle bells (repeat)
  { melody: [NOTE.E5], beats: 1, leftHand: [NOTE.C3, NOTE.G3, NOTE.E4], velocity: 0.82 },
  { melody: [NOTE.E5], beats: 1, velocity: 0.72 },
  { melody: [NOTE.E5], beats: 2, leftHand: [NOTE.G3, NOTE.E4], velocity: 0.85 },

  { melody: [NOTE.E5], beats: 1, leftHand: [NOTE.C3, NOTE.G3, NOTE.E4], velocity: 0.82 },
  { melody: [NOTE.E5], beats: 1, velocity: 0.72 },
  { melody: [NOTE.E5], beats: 2, leftHand: [NOTE.G3, NOTE.E4], velocity: 0.85 },

  // Jingle all the way!
  { melody: [NOTE.E5], beats: 1, leftHand: [NOTE.C3, NOTE.G3, NOTE.E4], velocity: 0.84 },
  { melody: [NOTE.G5], beats: 1, velocity: 0.88 },
  { melody: [NOTE.C5], beats: 1.5, leftHand: [NOTE.G3, NOTE.E4], velocity: 0.8 },
  { melody: [NOTE.D5], beats: 0.5, velocity: 0.74 },
  { melody: [NOTE.E5, NOTE.C4], beats: 4, leftHand: [NOTE.C3, NOTE.G3, NOTE.E4], velocity: 0.88 },

  // Oh what fun it is to ride in a one-horse open sleigh!
  { melody: [NOTE.F5], beats: 1, leftHand: [NOTE.F3, NOTE.C4, NOTE.A4], velocity: 0.84 },
  { melody: [NOTE.F5], beats: 1, velocity: 0.76 },
  { melody: [NOTE.F5], beats: 1.5, leftHand: [NOTE.A3, NOTE.C4], velocity: 0.82 },
  { melody: [NOTE.F5], beats: 0.5, velocity: 0.72 },

  { melody: [NOTE.F5], beats: 1, leftHand: [NOTE.C3, NOTE.G3, NOTE.E4], velocity: 0.8 },
  { melody: [NOTE.E5], beats: 1, velocity: 0.76 },
  { melody: [NOTE.E5], beats: 1, leftHand: [NOTE.G3, NOTE.C4], velocity: 0.78 },
  { melody: [NOTE.E5], beats: 0.5, velocity: 0.7 },
  { melody: [NOTE.E5], beats: 0.5, velocity: 0.72 },

  { melody: [NOTE.G5], beats: 1, leftHand: [NOTE.G2, NOTE.G3, NOTE.B3, NOTE.F4], velocity: 0.86 },
  { melody: [NOTE.G5], beats: 1, velocity: 0.82 },
  { melody: [NOTE.F5], beats: 1, leftHand: [NOTE.B3, NOTE.D4], velocity: 0.8 },
  { melody: [NOTE.D5], beats: 1, velocity: 0.76 },
  { melody: [NOTE.C5, NOTE.E4], beats: 3, leftHand: [NOTE.C3, NOTE.G3, NOTE.C4], velocity: 0.88 },
  { beats: 1 },

  // --- VERSE ---
  // Dashing through the snow
  { melody: [NOTE.G4], beats: 1, leftHand: [NOTE.C3, NOTE.E3, NOTE.G3], velocity: 0.76 },
  { melody: [NOTE.E5], beats: 1, velocity: 0.82 },
  { melody: [NOTE.D5], beats: 1, leftHand: [NOTE.G3, NOTE.C4], velocity: 0.78 },
  { melody: [NOTE.C5], beats: 1, velocity: 0.74 },
  { melody: [NOTE.G4], beats: 3, leftHand: [NOTE.C3, NOTE.G3, NOTE.E4], velocity: 0.78 },
  { melody: [NOTE.G4], beats: 0.5, velocity: 0.68 },
  { melody: [NOTE.G4], beats: 0.5, velocity: 0.72 },

  // In a one-horse open sleigh
  { melody: [NOTE.G4], beats: 1, leftHand: [NOTE.C3, NOTE.G3, NOTE.E4], velocity: 0.76 },
  { melody: [NOTE.E5], beats: 1, velocity: 0.82 },
  { melody: [NOTE.D5], beats: 1, leftHand: [NOTE.G3, NOTE.C4], velocity: 0.78 },
  { melody: [NOTE.C5], beats: 1, velocity: 0.74 },
  { melody: [NOTE.A4], beats: 4, leftHand: [NOTE.F2, NOTE.F3, NOTE.C4], velocity: 0.82 },

  // O'er the fields we go, laughing all the way
  { melody: [NOTE.A4], beats: 1, leftHand: [NOTE.F3, NOTE.C4], velocity: 0.78 },
  { melody: [NOTE.F5], beats: 1, velocity: 0.84 },
  { melody: [NOTE.E5], beats: 1, leftHand: [NOTE.D3, NOTE.A3], velocity: 0.8 },
  { melody: [NOTE.D5], beats: 1, velocity: 0.76 },
  { melody: [NOTE.B4], beats: 4, leftHand: [NOTE.G2, NOTE.G3, NOTE.D4], velocity: 0.82 },

  { melody: [NOTE.G5], beats: 1, leftHand: [NOTE.G3, NOTE.B3, NOTE.F4], velocity: 0.84 },
  { melody: [NOTE.G5], beats: 1, velocity: 0.8 },
  { melody: [NOTE.F5], beats: 1, leftHand: [NOTE.B3, NOTE.D4], velocity: 0.78 },
  { melody: [NOTE.D5], beats: 1, velocity: 0.74 },
  { melody: [NOTE.E5, NOTE.C4], beats: 4, leftHand: [NOTE.C3, NOTE.G3, NOTE.E4], velocity: 0.85 },

  // Bells on bobtail ring, making spirits bright
  { melody: [NOTE.G4], beats: 1, leftHand: [NOTE.C3, NOTE.G3, NOTE.E4], velocity: 0.76 },
  { melody: [NOTE.E5], beats: 1, velocity: 0.82 },
  { melody: [NOTE.D5], beats: 1, leftHand: [NOTE.G3, NOTE.C4], velocity: 0.78 },
  { melody: [NOTE.C5], beats: 1, velocity: 0.74 },
  { melody: [NOTE.G4], beats: 4, leftHand: [NOTE.C3, NOTE.G3, NOTE.E4], velocity: 0.78 },

  { melody: [NOTE.G4], beats: 1, leftHand: [NOTE.C3, NOTE.G3, NOTE.E4], velocity: 0.76 },
  { melody: [NOTE.E5], beats: 1, velocity: 0.82 },
  { melody: [NOTE.D5], beats: 1, leftHand: [NOTE.G3, NOTE.C4], velocity: 0.78 },
  { melody: [NOTE.C5], beats: 1, velocity: 0.74 },
  { melody: [NOTE.A4], beats: 3, leftHand: [NOTE.F2, NOTE.F3, NOTE.C4], velocity: 0.82 },
  { melody: [NOTE.A4], beats: 1, velocity: 0.74 },

  // What fun it is to ride and sing a sleighing song tonight!
  { melody: [NOTE.A4], beats: 1, leftHand: [NOTE.F3, NOTE.C4], velocity: 0.78 },
  { melody: [NOTE.F5], beats: 1, velocity: 0.84 },
  { melody: [NOTE.E5], beats: 1, leftHand: [NOTE.A3, NOTE.C4], velocity: 0.8 },
  { melody: [NOTE.D5], beats: 1, velocity: 0.76 },
  { melody: [NOTE.G5], beats: 1, leftHand: [NOTE.G3, NOTE.B3, NOTE.F4], velocity: 0.85 },
  { melody: [NOTE.G5], beats: 1, velocity: 0.8 },
  { melody: [NOTE.G5], beats: 1, leftHand: [NOTE.D3, NOTE.G3], velocity: 0.82 },
  { melody: [NOTE.G5], beats: 1, velocity: 0.84 },

  { melody: [NOTE.A5], beats: 1, leftHand: [NOTE.G2, NOTE.G3, NOTE.B3, NOTE.F4], velocity: 0.88 },
  { melody: [NOTE.G5], beats: 1, velocity: 0.82 },
  { melody: [NOTE.F5], beats: 1, leftHand: [NOTE.B3, NOTE.D4], velocity: 0.8 },
  { melody: [NOTE.D5], beats: 1, velocity: 0.76 },
  { melody: [NOTE.C5, NOTE.E4], beats: 3, leftHand: [NOTE.C3, NOTE.G3, NOTE.C4], velocity: 0.88 },
  { beats: 1 },
];

const BEAT_SECONDS = 60 / 132;

class JingleBellsPlayer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private hammerBuffer: AudioBuffer | null = null;
  private timerId: number | null = null;
  private playing = false;
  private nextNoteTime = 0;
  private stepIndex = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -16;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 3;
      this.compressor.attack.value = 0.005;
      this.compressor.release.value = 0.2;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.34;
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.hammerBuffer = this.createHammerBuffer(this.ctx);
    }
    return this.ctx;
  }

  private createHammerBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.025);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }
    return buffer;
  }

  private playPianoKey(
    freq: number,
    time: number,
    ringDuration: number,
    velocity: number
  ) {
    if (!this.ctx || !this.compressor) return;
    const ctx = this.ctx;

    // Low-pass filter mimics piano string brightness decaying after felt-hammer strike
    const toneFilter = ctx.createBiquadFilter();
    toneFilter.type = 'lowpass';
    const strikeCutoff = Math.min(6800, Math.max(1400, freq * (4.2 + velocity * 2.5)));
    const warmCutoff = Math.max(480, freq * 1.9);
    toneFilter.frequency.setValueAtTime(strikeCutoff, time);
    toneFilter.frequency.exponentialRampToValueAtTime(warmCutoff, time + 0.55);
    toneFilter.Q.value = 0.7;

    const noteGain = ctx.createGain();
    const peak = 0.24 * velocity;
    noteGain.gain.setValueAtTime(0.0001, time);
    noteGain.gain.linearRampToValueAtTime(peak, time + 0.007);
    noteGain.gain.exponentialRampToValueAtTime(peak * 0.48, time + 0.14);
    noteGain.gain.exponentialRampToValueAtTime(0.0006, time + ringDuration);

    toneFilter.connect(noteGain);
    noteGain.connect(this.compressor);

    // 1. Warm triangle fundamental
    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, time);
    const g1 = ctx.createGain();
    g1.gain.value = 0.65;
    osc1.connect(g1);
    g1.connect(toneFilter);

    // 2. Slightly detuned unison string for acoustic richness
    const oscUnison = ctx.createOscillator();
    oscUnison.type = 'sine';
    oscUnison.frequency.setValueAtTime(freq * 1.0016, time);
    const gUnison = ctx.createGain();
    gUnison.gain.value = 0.3;
    oscUnison.connect(gUnison);
    gUnison.connect(toneFilter);

    // 3. 2nd harmonic partial
    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, time);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.24, time);
    g2.gain.exponentialRampToValueAtTime(0.03, time + Math.min(ringDuration, 0.7));
    osc2.connect(g2);
    g2.connect(toneFilter);

    // 4. 3rd harmonic partial (decays quickly like real piano wire)
    const osc3 = ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 3, time);
    const g3 = ctx.createGain();
    g3.gain.setValueAtTime(0.09, time);
    g3.gain.exponentialRampToValueAtTime(0.002, time + 0.28);
    osc3.connect(g3);
    g3.connect(toneFilter);

    const stopAt = time + ringDuration + 0.05;
    osc1.start(time);
    oscUnison.start(time);
    osc2.start(time);
    osc3.start(time);

    osc1.stop(stopAt);
    oscUnison.stop(stopAt);
    osc2.stop(stopAt);
    osc3.stop(time + 0.34);

    // Subtle felt hammer thump
    if (this.hammerBuffer) {
      const hammer = ctx.createBufferSource();
      hammer.buffer = this.hammerBuffer;
      const hFilter = ctx.createBiquadFilter();
      hFilter.type = 'bandpass';
      hFilter.frequency.value = Math.min(2600, Math.max(600, freq * 1.6));
      hFilter.Q.value = 1.2;
      const hGain = ctx.createGain();
      hGain.gain.setValueAtTime(0.03 * velocity, time);
      hGain.gain.exponentialRampToValueAtTime(0.0005, time + 0.024);
      hammer.connect(hFilter);
      hFilter.connect(hGain);
      hGain.connect(this.compressor);
      hammer.start(time);
      hammer.stop(time + 0.026);
    }
  }

  private scheduleAhead = () => {
    if (!this.playing || !this.ctx) return;
    while (this.nextNoteTime < this.ctx.currentTime + 0.28) {
      const ev = JINGLE_BELLS_PIANO_SCORE[this.stepIndex];
      const duration = ev.beats * BEAT_SECONDS;
      const melodyVel = ev.velocity ?? 0.8;

      if (ev.melody) {
        const ring = Math.max(0.75, duration * 1.45);
        for (const freq of ev.melody) {
          this.playPianoKey(freq, this.nextNoteTime, ring, melodyVel);
        }
      }

      if (ev.leftHand) {
        // Gentle rolled arpeggio across left-hand piano keys
        ev.leftHand.forEach((freq, idx) => {
          const strumOffset = idx * 0.018;
          this.playPianoKey(freq, this.nextNoteTime + strumOffset, 1.35, 0.38);
        });
      }

      this.nextNoteTime += duration;
      this.stepIndex = (this.stepIndex + 1) % JINGLE_BELLS_PIANO_SCORE.length;
    }
  };

  async start(): Promise<'playing' | 'needs_interaction' | 'unsupported'> {
    const ctx = this.ensureContext();
    if (!ctx) return 'unsupported';

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return 'needs_interaction';
      }
    }

    if ((ctx.state as string) !== 'running') {
      return 'needs_interaction';
    }

    if (this.playing) return 'playing';
    this.playing = true;
    this.nextNoteTime = ctx.currentTime + 0.06;
    if (this.masterGain) {
      this.masterGain.gain.cancelScheduledValues(ctx.currentTime);
      this.masterGain.gain.setValueAtTime(0.01, ctx.currentTime);
      this.masterGain.gain.linearRampToValueAtTime(0.34, ctx.currentTime + 0.25);
    }

    this.scheduleAhead();
    this.timerId = window.setInterval(this.scheduleAhead, 75);
    return 'playing';
  }

  stop() {
    this.playing = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend().catch(() => {
        // Ignore suspend error
      });
    }
  }

  resetSong() {
    this.stepIndex = 0;
  }

  isPlaying(): boolean {
    return this.playing;
  }
}

export const jingleBellsPlayer = new JingleBellsPlayer();
