// A short local click. Browser audio policy may require a gesture and can reject resume.
export class AttachAudio {
  private context: AudioContext | null = null;

  play() {
    if (typeof AudioContext === "undefined") return;
    this.context ??= new AudioContext();
    const context = this.context;
    void context.resume().then(() => {
      if (context.state !== "running") return;
      const now = context.currentTime;
      const click = context.createOscillator();
      const envelope = context.createGain();
      click.type = "triangle";
      click.frequency.setValueAtTime(720, now);
      click.frequency.exponentialRampToValueAtTime(240, now + 0.035);
      envelope.gain.setValueAtTime(0.12, now);
      envelope.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      click.connect(envelope).connect(context.destination);
      click.start(now);
      click.stop(now + 0.05);
      click.onended = () => { click.disconnect(); envelope.disconnect(); };
    }).catch(() => { /* Audio availability does not affect placement. */ });
  }

  dispose() {
    if (this.context) void this.context.close().catch(() => {});
    this.context = null;
  }
}
