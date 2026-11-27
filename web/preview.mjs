// Audible preview of the quantized pitches. The board produces its own PWM.
export class Preview {
  constructor() {
    this.tones = [null, null];
    this.enabled = false;
  }
  async enable(value) {
    if (value) {
      this.context ??= new AudioContext();
      await this.context.resume();
    }
    this.enabled = value;
  }
  update(frequencies) {
    frequencies.forEach((hz, i) => {
      const old = this.tones[i];
      if (old && this.enabled && old.hz === hz) return;
      if (old) {
        const now = this.context.currentTime;
        old.gain.gain.setTargetAtTime(0, now, 0.002);
        old.osc.stop(now + 0.015);
        old.osc.onended = () => { old.osc.disconnect(); old.gain.disconnect(); };
        this.tones[i] = null;
      }
      if (!hz || !this.enabled) return;
      const osc = this.context.createOscillator(), gain = this.context.createGain();
      osc.type = "square";
      osc.frequency.value = hz;
      gain.gain.value = 0.045;
      osc.connect(gain).connect(this.context.destination);
      osc.start();
      this.tones[i] = {osc, gain, hz};
    });
  }
}
