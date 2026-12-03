/**
 * Synthétiseur sonore Web Audio API (zéro dépendance, zéro fichier externe).
 * Produit des sons doux et respectueux des préférences d'accessibilité.
 */
class CasinoSoundEngine {
  private ctx: AudioContext | null = null;

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.06,
    delay = 0
  ) {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playCardFlip(enabled: boolean) {
    if (!enabled) return;
    this.playTone(340, 0.08, 'triangle', 0.045, 0);
    this.playTone(520, 0.09, 'sine', 0.035, 0.03);
  }

  playChipBet(enabled: boolean) {
    if (!enabled) return;
    this.playTone(1240, 0.055, 'sine', 0.05, 0);
    this.playTone(1680, 0.065, 'triangle', 0.035, 0.04);
  }

  playShuffle(enabled: boolean) {
    if (!enabled) return;
    [0, 0.045, 0.09, 0.135].forEach((d, idx) => {
      this.playTone(260 + idx * 55, 0.04, 'triangle', 0.03, d);
    });
  }

  playWinJackpot(enabled: boolean) {
    if (!enabled) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      this.playTone(freq, 0.16, 'sine', 0.055, idx * 0.075);
    });
  }

  playSoftMiss(enabled: boolean) {
    if (!enabled) return;
    this.playTone(280, 0.14, 'sine', 0.04, 0);
    this.playTone(220, 0.18, 'sine', 0.035, 0.09);
  }
}

export const casinoSounds = new CasinoSoundEngine();
