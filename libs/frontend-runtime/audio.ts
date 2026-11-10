import type { SkinManifest, SoundDef } from './skin/types';
import { assetUrl } from './assets';

export type AudioMix = {
  muted: boolean;
  sfx: number;
  soundtrack: number;
};

type Soundtrack = {
  url: string;
  volume: number;
  channel?: GainNode;
  loading?: boolean;
};

type MusicOutput = { context: AudioContext; gain: GainNode };

export class AudioEngine {
  private sounds = new Map<string, { audio: HTMLAudioElement; volume: number }>();
  private soundtracks = new Map<'base' | 'feature', Soundtrack>();
  private featureMusic = false;
  private music?: MusicOutput;
  private load = new AbortController();

  constructor(
    skin: SkinManifest,
    name: string,
    private mix: AudioMix,
  ) {
    const register = (key: string, def: string | SoundDef | undefined) => {
      const src = typeof def === 'string' ? def : def?.src;
      if (!src) return;
      const audio = new Audio(assetUrl(name, src));
      const volume = typeof def === 'object' ? Math.max(0, Math.min(1, def.volume ?? 0.5)) : 0.5;
      audio.loop = typeof def === 'object' && !!def.loop;
      this.sounds.set(key, { audio, volume });
    };
    const sounds = skin.sounds;
    if (!sounds) return;
    register('controls.hover', sounds.controls?.hover);
    register('controls.click', sounds.controls?.click);
    for (const key of [
      'spin',
      'match',
      'explosion',
      'multiplierMatch',
      'multiplierExplosion',
      'freeSpinsIntro',
      'freeSpinsOutro',
    ] as const)
      register(key, sounds[key]);
    for (const [tier, def] of Object.entries(sounds.win ?? {})) register(`win.${tier}`, def);
    this.setMix(mix);

    for (const [mode, track] of [
      ['base', sounds.soundtrack],
      ['feature', sounds.featureSoundtrack],
    ] as const) {
      if (!track) continue;
      this.soundtracks.set(mode, {
        url: assetUrl(name, typeof track === 'string' ? track : track.src),
        volume: typeof track === 'string' ? 0.5 : (track.volume ?? 0.5),
      });
    }
    if (this.soundtracks.size) {
      window.addEventListener('click', this.startSoundtrack, true);
      window.addEventListener('keydown', this.startSoundtrack, true);
    }
  }

  setMix(mix: AudioMix) {
    this.mix = mix;
    for (const { audio, volume } of this.sounds.values()) {
      audio.muted = mix.muted || mix.sfx === 0;
      audio.volume = volume * mix.sfx;
    }
    if (this.music) this.music.gain.gain.value = mix.muted ? 0 : mix.soundtrack;
  }

  setFeatureMusic(active: boolean) {
    if (this.featureMusic === active) return;
    this.featureMusic = active;
    this.updateSoundtracks();
  }

  private updateSoundtracks() {
    if (!this.music) return;
    const now = this.music.context.currentTime;
    const mode = this.featureMusic && this.soundtracks.get('feature')?.channel ? 'feature' : 'base';
    for (const [name, track] of this.soundtracks) {
      const gain = track.channel?.gain;
      if (!gain) continue;
      gain.cancelScheduledValues(now);
      gain.setTargetAtTime(name === mode ? track.volume : 0, now, 0.045);
    }
  }

  private startSoundtrack = (event: Event) => {
    if (!event.isTrusted || !window.AudioContext) return;
    if (!this.music) {
      const context = new AudioContext();
      const gain = context.createGain();
      gain.connect(context.destination);
      this.music = { context, gain };
      this.setMix(this.mix);
    }

    const music = this.music;
    if (music.context.state !== 'running') void music.context.resume().catch(() => {});
    for (const track of this.soundtracks.values()) {
      if (!track.channel && !track.loading) void this.loadSoundtrack(track, music);
    }
  };

  private async loadSoundtrack(track: Soundtrack, { context, gain }: MusicOutput) {
    track.loading = true;
    try {
      const response = await fetch(track.url, { signal: this.load.signal });
      if (!response.ok) return;
      const buffer = await context.decodeAudioData(await response.arrayBuffer());
      if (this.load.signal.aborted) return;

      const channel = context.createGain();
      channel.gain.value = 0;
      channel.connect(gain);
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(channel);
      source.start();
      track.channel = channel;
      this.updateSoundtracks();
    } catch {
      // Music is optional. A later gesture can retry without interrupting play.
    } finally {
      track.loading = false;
    }
  }

  play(key: string, playbackRate = 1) {
    if (this.mix.muted || this.mix.sfx === 0) return;
    const sound = this.sounds.get(key)?.audio;
    if (!sound) return;
    sound.preservesPitch = false;
    sound.playbackRate = playbackRate;
    sound.currentTime = 0;
    void sound.play().catch(() => {});
  }
  destroy() {
    window.removeEventListener('click', this.startSoundtrack, true);
    window.removeEventListener('keydown', this.startSoundtrack, true);
    this.load.abort();
    void this.music?.context.close().catch(() => {});
    this.music = undefined;
    for (const { audio } of this.sounds.values()) {
      audio.pause();
      audio.removeAttribute('src');
    }
    this.sounds.clear();
  }
}
