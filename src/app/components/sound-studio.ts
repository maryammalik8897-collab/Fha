import {isPlatformBrowser} from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  PLATFORM_ID,
  ViewChild,
  effect,
  inject,
  signal,
} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import {DomSanitizer, SafeUrl} from '@angular/platform-browser';
import {SoundArtifact, SoundLayer} from '../models/studio.types';
import {StudioApiService} from '../services/studio-api';
import {StudioStateService} from '../services/studio-state';
import {extractApiError} from '../utils/studio-helpers';

@Component({
  selector: 'app-sound-studio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="h-full flex flex-col">
      <!-- Top Prompt & Controls -->
      <div class="px-4 md:px-6 py-3 border-b border-white/[0.06] bg-[#13151b] flex flex-wrap items-center gap-3">
        <input
          type="text"
          [value]="prompt()"
          (input)="onPromptInput($event)"
          (keydown.enter)="runPrompt(state.soundArtifact() !== null)"
          [placeholder]="state.soundArtifact() ? 'Describe an edit (e.g., Add deep sub bass, make shimmer brighter)...' : 'Describe a sound effect, ambient drone, sci-fi UI chime, or synth loop...'"
          class="flex-1 min-w-[230px] bg-[#1b1e27] border border-white/[0.09] rounded-xl px-3.5 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-sky-400/50"
        />

        <select
          aria-label="Sound category"
          [value]="category()"
          (change)="onCategoryChange($event)"
          class="bg-[#1b1e27] border border-white/[0.09] rounded-xl px-3 py-2 text-xs text-zinc-200 focus:outline-none"
        >
          @for (c of categories; track c) {
            <option [value]="c">{{ c }}</option>
          }
        </select>

        @if (state.soundArtifact()) {
          <button
            type="button"
            (click)="runPrompt(true)"
            [disabled]="loading() || !prompt().trim()"
            class="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-zinc-950 font-medium text-xs hover:bg-zinc-200 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">auto_fix_high</mat-icon>
            <span>{{ loading() ? 'Updating...' : 'Edit Sound with AI' }}</span>
          </button>
          <button
            type="button"
            (click)="runPrompt(false)"
            [disabled]="loading() || !prompt().trim()"
            class="px-3 py-2 rounded-xl bg-[#1a1c24] hover:bg-[#232632] border border-white/[0.08] text-xs text-zinc-200 disabled:opacity-40 transition-colors"
          >
            New
          </button>
        } @else {
          <button
            type="button"
            (click)="runPrompt(false)"
            [disabled]="loading() || !prompt().trim()"
            class="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-zinc-950 font-medium text-xs hover:bg-zinc-200 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">
              {{ loading() ? 'hourglass_top' : 'music_note' }}
            </mat-icon>
            <span>{{ loading() ? 'Synthesizing...' : 'Create Sound' }}</span>
          </button>
        }
      </div>

      <!-- Studio Body -->
      <div class="flex-1 overflow-y-auto p-4 md:p-6">
        @if (loading()) {
          <div class="h-full min-h-[360px] flex flex-col items-center justify-center text-center">
            <mat-icon class="!text-[34px] !w-[34px] !h-[34px] leading-[34px] animate-spin text-emerald-400 mb-3">
              progress_activity
            </mat-icon>
            <div class="font-display text-lg font-semibold text-white">Designing multi-layer audio patch...</div>
            <p class="text-xs text-zinc-400 mt-1">
              Generating oscillators, filters, and envelopes with {{ state.selectedModel().name }}.
            </p>
          </div>
        } @else if (state.soundArtifact(); as snd) {
          <div class="max-w-5xl mx-auto space-y-6">
            <!-- Master Player & Waveform -->
            <div class="rounded-2xl bg-[#15171f] border border-white/[0.08] p-5 space-y-4">
              <div class="flex flex-wrap items-start justify-between gap-4">
                <div class="min-w-0 flex-1">
                  <div class="text-xs text-emerald-400 font-medium flex flex-wrap items-center gap-2">
                    <span>{{ snd.category }}</span>
                    <span aria-hidden="true">·</span>
                    <label class="inline-flex items-center gap-1">
                      <input
                        type="number"
                        min="1.5"
                        max="14"
                        step="0.5"
                        aria-label="Duration seconds"
                        [value]="snd.durationSec"
                        (input)="updateSoundMetaNum('durationSec', $event)"
                        class="w-12 bg-[#1b1e28] border border-white/[0.08] rounded px-1.5 py-0.5 font-mono text-zinc-200"
                      />
                      <span>s</span>
                    </label>
                    <span aria-hidden="true">·</span>
                    <label class="inline-flex items-center gap-1">
                      <input
                        type="number"
                        min="40"
                        max="220"
                        step="5"
                        aria-label="Tempo BPM"
                        [value]="snd.bpm"
                        (input)="updateSoundMetaNum('bpm', $event)"
                        class="w-14 bg-[#1b1e28] border border-white/[0.08] rounded px-1.5 py-0.5 font-mono text-zinc-200"
                      />
                      <span>BPM</span>
                    </label>
                  </div>
                  <input
                    type="text"
                    aria-label="Sound title"
                    [value]="snd.title"
                    (input)="updateSoundTitle($event)"
                    class="w-full font-display text-xl font-semibold text-white bg-transparent focus:outline-none focus:bg-white/[0.03] rounded px-1 -mx-1 mt-0.5"
                  />
                  <p class="text-xs text-zinc-400 mt-1">{{ snd.description }}</p>
                </div>

                @if (wavUrl(); as url) {
                  <a
                    [href]="url"
                    [download]="slugName(snd.title) + '.wav'"
                    class="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-xs font-medium text-emerald-200 transition-colors whitespace-nowrap"
                  >
                    <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">download</mat-icon>
                    <span>Download .WAV</span>
                  </a>
                }
              </div>

              <canvas
                #waveformCanvas
                width="900"
                height="130"
                class="w-full h-28 rounded-xl bg-[#0e1016] border border-white/[0.06]"
              ></canvas>

              @if (wavUrl(); as url) {
                <audio controls [src]="url" class="w-full h-10"></audio>
              }
            </div>

            <!-- Interactive Layer Rack (Edit Anything) -->
            <div class="space-y-3">
              <div class="flex items-center justify-between">
                <h3 class="font-display text-sm font-semibold text-white">
                  Synth Layers ({{ snd.layers.length }}) — Edit Live
                </h3>
                <button
                  type="button"
                  (click)="addLayer()"
                  class="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#1c1f29] hover:bg-[#252936] border border-white/[0.08] text-xs text-zinc-200 transition-colors"
                >
                  <mat-icon class="!text-[15px] !w-[15px] !h-[15px] leading-[15px]">add</mat-icon>
                  <span>Add Layer</span>
                </button>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                @for (layer of snd.layers; track $index; let lIdx = $index) {
                  <div class="rounded-xl bg-[#15171f] border border-white/[0.08] p-4 space-y-3">
                    <div class="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        [value]="layer.name"
                        (input)="updateLayer(lIdx, 'name', $event)"
                        class="font-display text-sm font-semibold text-white bg-transparent focus:outline-none focus:bg-white/[0.04] rounded px-1 -mx-1"
                      />
                      @if (snd.layers.length > 1) {
                        <button
                          type="button"
                          (click)="removeLayer(lIdx)"
                          class="text-xs text-zinc-500 hover:text-rose-400"
                        >
                          Remove
                        </button>
                      }
                    </div>

                    <div class="grid grid-cols-2 gap-2.5 text-xs">
                      <label class="space-y-1">
                        <span class="text-zinc-400 block">Waveform</span>
                        <select
                          [value]="layer.waveform"
                          (change)="updateLayer(lIdx, 'waveform', $event)"
                          class="w-full bg-[#1b1e28] border border-white/[0.08] rounded-lg px-2.5 py-1.5 text-zinc-200"
                        >
                          <option value="sine">Sine</option>
                          <option value="triangle">Triangle</option>
                          <option value="sawtooth">Sawtooth</option>
                          <option value="square">Square</option>
                          <option value="noise">Noise</option>
                        </select>
                      </label>

                      <label class="space-y-1">
                        <span class="text-zinc-400 block">Filter</span>
                        <select
                          [value]="layer.filterType"
                          (change)="updateLayer(lIdx, 'filterType', $event)"
                          class="w-full bg-[#1b1e28] border border-white/[0.08] rounded-lg px-2.5 py-1.5 text-zinc-200"
                        >
                          <option value="lowpass">Lowpass</option>
                          <option value="highpass">Highpass</option>
                          <option value="bandpass">Bandpass</option>
                          <option value="none">None</option>
                        </select>
                      </label>

                      <label class="space-y-1">
                        <span class="text-zinc-400 block">Start Freq (Hz)</span>
                        <input
                          type="number"
                          [value]="layer.startFreq"
                          (input)="updateLayerNum(lIdx, 'startFreq', $event)"
                          class="w-full bg-[#1b1e28] border border-white/[0.08] rounded-lg px-2.5 py-1.5 font-mono text-zinc-200"
                        />
                      </label>

                      <label class="space-y-1">
                        <span class="text-zinc-400 block">End Freq (Hz)</span>
                        <input
                          type="number"
                          [value]="layer.endFreq"
                          (input)="updateLayerNum(lIdx, 'endFreq', $event)"
                          class="w-full bg-[#1b1e28] border border-white/[0.08] rounded-lg px-2.5 py-1.5 font-mono text-zinc-200"
                        />
                      </label>

                      <label class="space-y-1">
                        <span class="text-zinc-400 block">Gain ({{ layer.gain.toFixed(2) }})</span>
                        <input
                          type="range"
                          min="0.02"
                          max="0.7"
                          step="0.02"
                          [value]="layer.gain"
                          (input)="updateLayerNum(lIdx, 'gain', $event)"
                          class="w-full accent-emerald-400"
                        />
                      </label>

                      <label class="space-y-1">
                        <span class="text-zinc-400 block">Filter Hz</span>
                        <input
                          type="number"
                          [value]="layer.filterFreq"
                          (input)="updateLayerNum(lIdx, 'filterFreq', $event)"
                          class="w-full bg-[#1b1e28] border border-white/[0.08] rounded-lg px-2.5 py-1.5 font-mono text-zinc-200"
                        />
                      </label>
                    </div>
                  </div>
                }
              </div>
            </div>
          </div>
        } @else {
          <div class="h-full min-h-[380px] flex flex-col items-center justify-center text-center">
            <div class="w-12 h-12 rounded-2xl bg-[#1a1c24] border border-white/[0.08] flex items-center justify-center mb-4">
              <mat-icon class="!text-[26px] !w-[26px] !h-[26px] leading-[26px] text-emerald-400">
                music_note
              </mat-icon>
            </div>
            <h2 class="font-display text-xl font-semibold text-white">AI Sound &amp; Music Creator</h2>
            <p class="text-sm text-zinc-400 max-w-md mt-1.5">
              Generate custom sound effects, ambient soundscapes, UI chimes, and synth loops with live layer editing and instant .WAV export.
            </p>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-6 max-w-xl w-full">
              @for (sample of samplePrompts; track sample) {
                <button
                  type="button"
                  (click)="quickGenerate(sample)"
                  class="text-left px-3.5 py-2.5 rounded-xl bg-[#171920] hover:bg-[#1e212b] border border-white/[0.07] text-xs text-zinc-300 transition-colors"
                >
                  {{ sample }}
                </button>
              }
            </div>
          </div>
        }
      </div>
    </div>
  `,
})
export class SoundStudioComponent implements OnDestroy {
  readonly state = inject(StudioStateService);
  private readonly api = inject(StudioApiService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  @ViewChild('waveformCanvas') waveformCanvasRef?: ElementRef<HTMLCanvasElement>;

  readonly prompt = signal('');
  readonly category = signal('SFX');
  readonly loading = signal(false);
  readonly wavUrl = signal<SafeUrl | null>(null);

  private activeBlobUrl: string | null = null;

  readonly categories = ['SFX', 'Ambient', 'Music Loop', 'Sci-Fi', 'UI Chime', 'Cinematic'];

  readonly samplePrompts = [
    'Cinematic sci-fi spaceship hyperdrive power-up sweep with sub-bass rumble and crystal chime',
    'Warm lo-fi synth arpeggio loop at 95 BPM with soft lowpass chord pad',
    'Crisp modern mobile app payment success chime with two bright harmonic notes',
    'Deep ocean sonar ping followed by shimmering underwater ambient pad',
  ];

  constructor() {
    effect(() => {
      const snd = this.state.soundArtifact();
      if (this.isBrowser && snd) {
        this.renderPatchToWav(snd);
      }
    });
  }

  ngOnDestroy() {
    this.revokeBlob();
  }

  private revokeBlob() {
    if (this.activeBlobUrl) {
      URL.revokeObjectURL(this.activeBlobUrl);
      this.activeBlobUrl = null;
    }
  }

  slugName(title: string) {
    return (title || 'prism-sound').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  }

  onPromptInput(e: Event) {
    this.prompt.set((e.target as HTMLInputElement).value);
  }

  onCategoryChange(e: Event) {
    this.category.set((e.target as HTMLSelectElement).value);
  }

  updateSoundTitle(e: Event) {
    const val = (e.target as HTMLInputElement).value;
    this.state.soundArtifact.update((s) => (s ? {...s, title: val} : s));
  }

  updateSoundMetaNum(field: 'durationSec' | 'bpm', e: Event) {
    const num = parseFloat((e.target as HTMLInputElement).value);
    if (!Number.isFinite(num)) return;
    this.state.soundArtifact.update((s) => (s ? {...s, [field]: num} : s));
  }

  updateLayer(idx: number, field: 'name' | 'waveform' | 'filterType', e: Event) {
    const val = (e.target as HTMLInputElement | HTMLSelectElement).value;
    this.state.soundArtifact.update((s) =>
      s
        ? {
            ...s,
            layers: s.layers.map((l, i) => (i === idx ? {...l, [field]: val} : l)),
          }
        : s,
    );
  }

  updateLayerNum(idx: number, field: 'startFreq' | 'endFreq' | 'gain' | 'filterFreq', e: Event) {
    const num = parseFloat((e.target as HTMLInputElement).value);
    if (!Number.isFinite(num)) return;
    this.state.soundArtifact.update((s) =>
      s
        ? {
            ...s,
            layers: s.layers.map((l, i) => (i === idx ? {...l, [field]: num} : l)),
          }
        : s,
    );
  }

  addLayer() {
    this.state.soundArtifact.update((s) => {
      if (!s) return s;
      const layer: SoundLayer = {
        name: `Layer ${s.layers.length + 1}`,
        waveform: 'sine',
        startSec: 0,
        endSec: s.durationSec || 3,
        startFreq: 220,
        endFreq: 440,
        gain: 0.22,
        attackSec: 0.05,
        decaySec: 0.4,
        filterType: 'lowpass',
        filterFreq: 1800,
      };
      return {...s, layers: [...s.layers, layer]};
    });
  }

  removeLayer(idx: number) {
    this.state.soundArtifact.update((s) =>
      s && s.layers.length > 1
        ? {...s, layers: s.layers.filter((_, i) => i !== idx)}
        : s,
    );
  }

  async quickGenerate(text: string) {
    this.prompt.set(text);
    await this.runPrompt(false);
  }

  async runPrompt(editExisting: boolean) {
    const text = this.prompt().trim();
    if (!text || this.loading()) return;
    this.state.errorBanner.set(null);
    this.loading.set(true);
    try {
      const existingData = editExisting ? this.state.soundArtifact() ?? undefined : undefined;
      const res = await this.api.generateSound({
        prompt: text,
        category: this.category(),
        modelProfile: this.state.selectedModel().backendProfile,
        existingData,
      });
      this.state.soundArtifact.set(res);
      this.state.saveProject({
        mode: 'sound',
        title: res.title,
        prompt: text,
        modelUsed: res.modelUsed || this.state.selectedModel().name,
        payload: res,
      });
      this.prompt.set('');
    } catch (err) {
      this.state.errorBanner.set(extractApiError(err));
    } finally {
      this.loading.set(false);
    }
  }

  private async renderPatchToWav(snd: SoundArtifact) {
    if (!this.isBrowser || typeof OfflineAudioContext === 'undefined') return;
    const sampleRate = 44100;
    const dur = Math.min(14, Math.max(1, snd.durationSec || 3));
    const totalSamples = Math.floor(sampleRate * dur);
    const ctx = new OfflineAudioContext(2, totalSamples, sampleRate);

    const master = ctx.createGain();
    master.gain.value = 0.85;
    master.connect(ctx.destination);

    for (const layer of snd.layers || []) {
      const start = Math.max(0, Math.min(dur - 0.05, layer.startSec || 0));
      const end = Math.max(start + 0.08, Math.min(dur, layer.endSec || dur));
      const span = end - start;

      const env = ctx.createGain();
      const peak = Math.max(0.02, Math.min(0.7, layer.gain || 0.25));
      const atk = Math.min(span * 0.45, Math.max(0.005, layer.attackSec || 0.04));
      const rel = Math.min(span * 0.6, Math.max(0.04, layer.decaySec || 0.25));

      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(peak, start + atk);
      env.gain.setValueAtTime(peak, Math.max(start + atk, end - rel));
      env.gain.exponentialRampToValueAtTime(0.0001, end);

      let targetNode: AudioNode = env;
      if (layer.filterType && layer.filterType !== 'none') {
        const filter = ctx.createBiquadFilter();
        filter.type =
          layer.filterType === 'highpass'
            ? 'highpass'
            : layer.filterType === 'bandpass'
              ? 'bandpass'
              : 'lowpass';
        filter.frequency.setValueAtTime(
          Math.max(40, Math.min(18000, layer.filterFreq || 1800)),
          start,
        );
        filter.connect(env);
        targetNode = filter;
      }
      env.connect(master);

      if (layer.waveform === 'noise') {
        const buf = ctx.createBuffer(1, Math.floor(sampleRate * span), sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(targetNode);
        src.start(start);
        src.stop(end);
      } else if (layer.notes && layer.notes.length > 0) {
        const stepDur = span / layer.notes.length;
        const osc = ctx.createOscillator();
        osc.type = this.normalizeWave(layer.waveform);
        layer.notes.forEach((freq, idx) => {
          const safeF = Math.max(30, Math.min(6000, freq || 220));
          osc.frequency.setValueAtTime(safeF, start + idx * stepDur);
        });
        osc.connect(targetNode);
        osc.start(start);
        osc.stop(end);
      } else {
        const osc = ctx.createOscillator();
        osc.type = this.normalizeWave(layer.waveform);
        const f1 = Math.max(30, Math.min(6000, layer.startFreq || 220));
        const f2 = Math.max(30, Math.min(6000, layer.endFreq || f1));
        osc.frequency.setValueAtTime(f1, start);
        osc.frequency.exponentialRampToValueAtTime(f2, end);
        osc.connect(targetNode);
        osc.start(start);
        osc.stop(end);
      }
    }

    const rendered = await ctx.startRendering();
    this.drawWaveform(rendered);
    const wavBlob = this.audioBufferToWavBlob(rendered);
    this.revokeBlob();
    const url = URL.createObjectURL(wavBlob);
    this.activeBlobUrl = url;
    this.wavUrl.set(this.sanitizer.bypassSecurityTrustUrl(url));
  }

  private normalizeWave(w: string): OscillatorType {
    if (w === 'triangle' || w === 'sawtooth' || w === 'square') return w;
    return 'sine';
  }

  private drawWaveform(buffer: AudioBuffer) {
    const canvas = this.waveformCanvasRef?.nativeElement;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const data = buffer.getChannelData(0);
    const step = Math.ceil(data.length / w);
    const amp = h / 2;

    ctx.fillStyle = '#34d399';
    for (let x = 0; x < w; x += 2) {
      let min = 1;
      let max = -1;
      for (let j = 0; j < step; j++) {
        const val = data[x * step + j] ?? 0;
        if (val < min) min = val;
        if (val > max) max = val;
      }
      const barTop = (1 + min) * amp;
      const barH = Math.max(2, (max - min) * amp);
      ctx.fillRect(x, barTop, 1.5, barH);
    }
  }

  private audioBufferToWavBlob(buffer: AudioBuffer): Blob {
    const numChannels = buffer.numberOfChannels;
    const sampleRate = buffer.sampleRate;
    const length = buffer.length * numChannels * 2 + 44;
    const ab = new ArrayBuffer(length);
    const view = new DataView(ab);

    const writeStr = (offset: number, str: string) => {
      for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, length - 8, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * numChannels * 2, true);
    view.setUint16(32, numChannels * 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, buffer.length * numChannels * 2, true);

    const channels = Array.from({length: numChannels}, (_, i) => buffer.getChannelData(i));
    let offset = 44;
    for (let i = 0; i < buffer.length; i++) {
      for (let ch = 0; ch < numChannels; ch++) {
        const sample = Math.max(-1, Math.min(1, channels[ch][i] ?? 0));
        view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
        offset += 2;
      }
    }

    return new Blob([ab], {type: 'audio/wav'});
  }
}
