import { renderPluck } from './synth';

export type MicState = 'off' | 'starting' | 'on' | 'tone' | 'interrupted' | 'denied' | 'missing' | 'unsupported';

type SessionType = 'playback' | 'play-and-record';

/** Safari's Audio Session API. "playback" also makes sound ignore the silent switch. */
function setSession(type: SessionType): void {
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session) session.type = type;
}

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** Owns the one AudioContext, the microphone and everything that makes sound. */
export class AudioEngine {
  mic: MicState = 'off';
  analyser: AnalyserNode | null = null;
  onMic: () => void = () => {};
  /** Called when the app goes to the background or loses audio, so players can stop. */
  onSuspend: () => void = () => {};

  private ctx: AudioContext | null = null;
  private master: AudioNode | null = null;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private wantMic = false;
  private attempt = 0;
  private playing: AudioScheduledSourceNode[] = [];
  private toneTimer = 0;
  private cache = new Map<string, AudioBuffer>();

  constructor() {
    document.addEventListener('visibilitychange', () => (document.hidden ? this.background() : void this.foreground()));
    window.addEventListener('pageshow', (e) => { if (e.persisted) void this.foreground(); });
  }

  get now(): number { return this.ctx?.currentTime ?? 0; }
  /** Seconds between scheduling a sound and hearing it. */
  get latency(): number { return this.ctx?.outputLatency || this.ctx?.baseLatency || 0; }
  private get running(): boolean { return this.ctx?.state === 'running'; }
  get sampleRate(): number { return this.ctx?.sampleRate ?? 0; }

  /** Must be called from a tap the first time. Replaces a context that iOS refuses to wake. */
  async wake(): Promise<boolean> {
    if (!this.ctx || this.ctx.state === 'closed') this.create();
    if (await this.resume()) return true;
    void this.ctx!.close().catch(() => {});
    this.create();
    return this.resume();
  }

  private create(): void {
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -8;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.15;
    const gain = ctx.createGain();
    gain.gain.value = 1.6;
    gain.connect(limiter).connect(ctx.destination);
    ctx.addEventListener('statechange', () => { if (ctx === this.ctx) void this.contextChanged(); });
    this.ctx = ctx;
    this.master = gain;
    this.source = null;
    this.analyser = null;
  }

  private async resume(): Promise<boolean> {
    if (!this.running) await Promise.race([this.ctx!.resume().catch(() => {}), wait(900)]);
    return this.running;
  }

  private setMic(state: MicState): void {
    if (this.mic === state) return;
    this.mic = state;
    this.onMic();
  }

  // --- microphone

  async startMic(): Promise<void> {
    this.wantMic = true;
    const attempt = ++this.attempt;
    const stale = (): boolean => attempt !== this.attempt;
    this.stopSounds();
    this.releaseMic();
    if (!navigator.mediaDevices?.getUserMedia) return this.setMic('unsupported');
    this.setMic('starting');
    setSession('play-and-record');
    const awake = this.wake();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
      });
      const running = (await awake) || (!stale() && (await this.wake()));
      if (stale()) return stream.getTracks().forEach((t) => t.stop());
      if (!running) {
        stream.getTracks().forEach((t) => t.stop());
        return this.setMic('interrupted');
      }
      this.connect(stream);
      this.setMic('on');
    } catch (error) {
      if (stale()) return;
      const name = (error as DOMException).name;
      if (name === 'NotAllowedError' || name === 'SecurityError') this.setMic('denied');
      else if (name === 'NotFoundError') this.setMic('missing');
      else this.setMic('interrupted');
    }
  }

  private connect(stream: MediaStream): void {
    const ctx = this.ctx!;
    this.stream = stream;
    this.source = ctx.createMediaStreamSource(stream);
    const rumble = ctx.createBiquadFilter();
    rumble.type = 'highpass';
    rumble.frequency.value = 20;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = ctx.sampleRate > 50000 ? 32768 : 16384;
    // Safari only pulls audio through nodes that lead to the output, so add a silent path.
    const silent = ctx.createGain();
    silent.gain.value = 0;
    this.source.connect(rumble).connect(this.analyser).connect(silent).connect(ctx.destination);

    const track = stream.getAudioTracks()[0];
    const lost = (): void => { if (this.stream === stream) this.setMic('interrupted'); };
    track.addEventListener('ended', lost);
    track.addEventListener('mute', lost);
    track.addEventListener('unmute', () => {
      if (this.stream === stream && this.mic === 'interrupted') this.setMic('on');
    });
  }

  private releaseMic(): void {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.source?.disconnect();
    this.stream = null;
    this.source = null;
    this.analyser = null;
  }

  stopMic(): void {
    this.wantMic = false;
    this.attempt++;
    this.stopSounds();
    this.releaseMic();
    this.setMic('off');
  }

  // --- interruptions

  private background(): void {
    this.onSuspend();
    this.stopSounds();
    this.attempt++;
    this.releaseMic();
    if (this.wantMic) this.setMic('interrupted');
  }

  private async foreground(): Promise<void> {
    if (document.hidden || !this.wantMic || this.mic === 'on' || this.mic === 'starting' || !this.ctx) return;
    if (await this.resume()) await this.startMic();
    // Otherwise the screen shows "tap to resume", which supplies the tap iOS needs.
  }

  private async contextChanged(): Promise<void> {
    if (this.running || document.hidden) return;
    // iOS passes through short non-running states when the mic opens. Only react if it sticks.
    await wait(700);
    if (this.running || document.hidden || this.mic === 'starting') return;
    if (await this.resume()) return;
    this.onSuspend();
    this.stopSounds();
    if (this.wantMic) {
      this.releaseMic();
      this.setMic('interrupted');
    }
  }

  // --- sound

  private pluckBuffer(freq: number): AudioBuffer {
    const ctx = this.ctx!;
    const key = `${freq.toFixed(4)}@${ctx.sampleRate}`;
    let buffer = this.cache.get(key);
    if (!buffer) {
      const data = renderPluck(freq, ctx.sampleRate);
      buffer = ctx.createBuffer(1, data.length, ctx.sampleRate);
      buffer.getChannelData(0).set(data);
      if (this.cache.size > 60) this.cache.clear();
      this.cache.set(key, buffer);
    }
    return buffer;
  }

  /**
   * Plays notes, strummed when there are several. The mic is fully released first:
   * while it is open, iOS plays through a quieter route. It reopens when the notes end.
   */
  async playNotes(freqs: number[], ended: () => void = () => {}): Promise<void> {
    const attempt = ++this.attempt;
    this.stopSounds();
    if (this.wantMic) {
      this.releaseMic();
      this.setMic('tone');
    }
    setSession('playback');
    const running = await this.wake();
    if (attempt !== this.attempt) return;
    const finish = (): void => {
      if (attempt !== this.attempt) return;
      this.stopSounds();
      ended();
      if (this.wantMic) void this.startMic();
    };
    if (!running) return finish();

    const ctx = this.ctx!;
    const buffers = freqs.map((f) => this.pluckBuffer(f));
    const start = ctx.currentTime + 0.06;
    this.playing = buffers.map((buffer, i) => {
      const node = ctx.createBufferSource();
      const gain = ctx.createGain();
      gain.gain.value = freqs.length > 1 ? 0.45 : 1;
      node.buffer = buffer;
      node.connect(gain).connect(this.master!);
      node.start(start + i * 0.04);
      return node;
    });
    this.toneTimer = window.setTimeout(finish, (0.06 + freqs.length * 0.04 + 2.6) * 1000);
  }

  /** Ends a reference tone early and goes back to listening. */
  stopTone(): void {
    this.attempt++;
    this.stopSounds();
    if (this.wantMic) void this.startMic();
  }

  private stopSounds(): void {
    clearTimeout(this.toneTimer);
    for (const node of this.playing) node.stop();
    this.playing = [];
  }

  async startClicks(): Promise<boolean> {
    setSession('playback');
    return this.wake();
  }

  click(time: number, accent: boolean): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = accent ? 1760 : 1100;
    gain.gain.setValueAtTime(accent ? 1 : 0.6, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
    osc.connect(gain).connect(this.master!);
    osc.start(time);
    osc.stop(time + 0.06);
  }
}
