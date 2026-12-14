import {isPlatformBrowser} from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  PLATFORM_ID,
  ViewChild,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import {GEMINI_VOICES, VideoArtifact, VideoScene} from '../models/studio.types';
import {StudioApiService} from '../services/studio-api';
import {StudioStateService} from '../services/studio-state';
import {extractApiError} from '../utils/studio-helpers';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
}

@Component({
  selector: 'app-video-studio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="h-full flex flex-col">
      <!-- Top Controls -->
      <div class="px-4 md:px-6 py-3 border-b border-white/[0.06] bg-[#13151b] flex flex-wrap items-center gap-3">
        <input
          type="text"
          [value]="prompt()"
          (input)="onPromptInput($event)"
          (keydown.enter)="generateVideo(Boolean(state.videoArtifact()))"
          [placeholder]="state.videoArtifact() ? 'Describe an edit (e.g., Make scene 2 faster, add golden embers)...' : 'Describe a motion video, explainer reel, or visual story...'"
          class="flex-1 min-w-[240px] bg-[#1b1e27] border border-white/[0.09] rounded-xl px-3.5 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-sky-400/50"
        />

        <select
          aria-label="Video aspect ratio"
          [value]="aspectRatio()"
          (change)="onRatioChange($event)"
          class="bg-[#1b1e27] border border-white/[0.09] rounded-xl px-3 py-2 text-xs text-zinc-200 focus:outline-none"
        >
          <option value="16:9">16:9 Widescreen</option>
          <option value="9:16">9:16 Vertical Reel</option>
        </select>

        @if (state.videoArtifact()) {
          <button
            type="button"
            (click)="generateVideo(true)"
            [disabled]="loading() || !prompt().trim()"
            class="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-zinc-950 font-medium text-xs hover:bg-zinc-200 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">auto_fix_high</mat-icon>
            <span>{{ loading() ? 'Editing...' : 'Edit Video with AI' }}</span>
          </button>
          <button
            type="button"
            (click)="generateVideo(false)"
            [disabled]="loading() || !prompt().trim()"
            class="px-3 py-2 rounded-xl bg-[#1a1c24] hover:bg-[#232632] border border-white/[0.08] text-xs text-zinc-200 disabled:opacity-40 transition-colors"
          >
            New
          </button>
        } @else {
          <button
            type="button"
            (click)="generateVideo(false)"
            [disabled]="loading() || !prompt().trim()"
            class="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-zinc-950 font-medium text-xs hover:bg-zinc-200 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">
              {{ loading() ? 'hourglass_top' : 'movie_creation' }}
            </mat-icon>
            <span>{{ loading() ? 'Directing...' : 'Generate Video' }}</span>
          </button>
        }
      </div>

      <!-- Main Studio Area -->
      <div class="flex-1 overflow-y-auto p-4 md:p-6">
        @if (loading()) {
          <div class="h-full min-h-[380px] flex flex-col items-center justify-center text-center">
            <mat-icon class="!text-[34px] !w-[34px] !h-[34px] leading-[34px] animate-spin text-sky-400 mb-3">
              progress_activity
            </mat-icon>
            <div class="font-display text-lg font-semibold text-white">
              Composing scenes & motion choreography...
            </div>
            <p class="text-xs text-zinc-400 mt-1">
              Generating multi-scene keyframes, camera motion, and voiceover narration.
            </p>
          </div>
        } @else if (state.videoArtifact(); as vid) {
          <div class="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6">
            <!-- Player Column -->
            <div class="space-y-4">
              <div class="rounded-2xl bg-[#0a0b0f] border border-white/[0.08] p-3 flex flex-col items-center justify-center">
                <canvas
                  #videoCanvas
                  [width]="canvasWidth()"
                  [height]="canvasHeight()"
                  class="max-h-[460px] w-auto max-w-full rounded-xl bg-black shadow-lg"
                ></canvas>

                <!-- Transport & Scrubber -->
                <div class="w-full pt-3 px-1 space-y-2.5">
                  <div class="flex items-center gap-3">
                    <button
                      type="button"
                      (click)="togglePlay()"
                      class="w-9 h-9 rounded-full bg-white text-zinc-950 flex items-center justify-center hover:bg-zinc-200 transition-colors shrink-0"
                      [attr.aria-label]="playing() ? 'Pause video' : 'Play video'"
                    >
                      <mat-icon class="!text-[20px] !w-5 !h-5 leading-5">
                        {{ playing() ? 'pause' : 'play_arrow' }}
                      </mat-icon>
                    </button>

                    <button
                      type="button"
                      (click)="restartVideo()"
                      title="Restart"
                      class="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.07] transition-colors"
                    >
                      <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-[18px]">replay</mat-icon>
                    </button>

                    <input
                      type="range"
                      min="0"
                      [max]="totalDuration()"
                      step="0.05"
                      [value]="currentTime()"
                      (input)="onSeek($event)"
                      aria-label="Video timeline scrubber"
                      class="flex-1 accent-sky-400 cursor-pointer"
                    />

                    <span class="text-xs font-mono tabular-nums text-zinc-300 shrink-0">
                      {{ currentTime().toFixed(1) }}s / {{ totalDuration().toFixed(1) }}s
                    </span>
                  </div>

                  <!-- Voiceover & Export Row -->
                  <div class="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-white/[0.06]">
                    <div class="flex items-center gap-2">
                      <select
                        aria-label="Narrator voice"
                        [value]="state.selectedVoice()"
                        (change)="onVoiceChange($event)"
                        class="bg-[#181a22] border border-white/[0.08] rounded-lg px-2.5 py-1.5 text-xs text-zinc-200"
                      >
                        @for (v of voices; track v.id) {
                          <option [value]="v.id">{{ v.name }} Narrator</option>
                        }
                      </select>

                      <button
                        type="button"
                        (click)="synthesizeFullNarration(vid)"
                        [disabled]="synthesizingAudio()"
                        class="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1d202a] hover:bg-[#252936] border border-white/[0.08] text-xs text-zinc-200 transition-colors whitespace-nowrap"
                      >
                        <mat-icon class="!text-[15px] !w-[15px] !h-[15px] leading-[15px]">
                          {{ synthesizingAudio() ? 'hourglass_top' : 'record_voice_over' }}
                        </mat-icon>
                        <span>{{ synthesizingAudio() ? 'Generating Voiceover...' : narrationUrl() ? 'Regenerate Voiceover' : 'Add Gemini Voiceover' }}</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      (click)="exportWebm(vid)"
                      [disabled]="exportingWebm()"
                      class="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-xs font-medium text-emerald-200 transition-colors whitespace-nowrap"
                    >
                      <mat-icon class="!text-[15px] !w-[15px] !h-[15px] leading-[15px]">
                        {{ exportingWebm() ? 'fiber_manual_record' : 'download' }}
                      </mat-icon>
                      <span>{{ exportingWebm() ? 'Recording WebM...' : 'Download WebM Video' }}</span>
                    </button>
                  </div>

                  @if (narrationUrl(); as audioSrc) {
                    <audio #narrationAudio controls [src]="audioSrc" class="w-full h-9 rounded-lg"></audio>
                  }
                </div>
              </div>
            </div>

            <!-- Storyboard Scene Inspector & Editor -->
            <div class="rounded-2xl bg-[#15171f] border border-white/[0.08] p-4 space-y-4">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0 flex-1">
                  <input
                    type="text"
                    aria-label="Video title"
                    [value]="vid.title"
                    (input)="updateVideoTitle($event)"
                    class="w-full font-display text-base font-semibold text-white bg-transparent focus:outline-none focus:bg-white/[0.04] rounded px-1 -mx-1"
                  />
                  <p class="text-xs text-zinc-400 mt-1">{{ vid.summary }}</p>
                </div>
                <button
                  type="button"
                  (click)="addScene()"
                  class="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1d202b] hover:bg-[#252936] text-[11px] text-zinc-200 shrink-0"
                >
                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-3.5">add</mat-icon>
                  <span>Scene</span>
                </button>
              </div>

              <div class="space-y-2 max-h-[210px] overflow-y-auto pr-1">
                @for (scene of vid.scenes; track $index) {
                  <button
                    type="button"
                    (click)="jumpToScene($index)"
                    class="w-full text-left p-2.5 rounded-xl border transition-colors"
                    [class.bg-white/[0.08]]="activeSceneIndex() === $index"
                    [class.border-sky-400/40]="activeSceneIndex() === $index"
                    [class.bg-[#1a1c24]]="activeSceneIndex() !== $index"
                    [class.border-white/[0.06]]="activeSceneIndex() !== $index"
                  >
                    <div class="flex items-center justify-between gap-2 text-xs">
                      <span class="font-semibold text-white truncate">
                        0{{ $index + 1 }}. {{ scene.title }}
                      </span>
                      <span class="font-mono tabular-nums text-zinc-400 shrink-0">
                        {{ scene.durationSec }}s
                      </span>
                    </div>
                  </button>
                }
              </div>

              @if (activeScene(); as curScene) {
                <div class="pt-3 border-t border-white/[0.07] space-y-2.5 text-xs">
                  <div class="flex items-center justify-between">
                    <span class="font-semibold text-sky-400">
                      Edit Scene 0{{ activeSceneIndex() + 1 }}
                    </span>
                    @if (vid.scenes.length > 1) {
                      <button
                        type="button"
                        (click)="removeScene(activeSceneIndex())"
                        class="text-zinc-500 hover:text-rose-400"
                      >
                        Delete Scene
                      </button>
                    }
                  </div>

                  <input
                    type="text"
                    aria-label="Overlay headline"
                    [value]="curScene.overlayTitle"
                    (input)="updateActiveScene('overlayTitle', $event)"
                    placeholder="On-screen headline"
                    class="w-full bg-[#1a1c24] border border-white/[0.08] rounded-lg px-2.5 py-1.5 text-white"
                  />

                  <textarea
                    rows="2"
                    aria-label="Voiceover narration"
                    [value]="curScene.narration"
                    (input)="updateActiveScene('narration', $event)"
                    placeholder="Scene narration / subtitle"
                    class="w-full bg-[#1a1c24] border border-white/[0.08] rounded-lg px-2.5 py-1.5 text-zinc-200 resize-none"
                  ></textarea>

                  <div class="grid grid-cols-2 gap-2">
                    <label class="space-y-1">
                      <span class="text-zinc-400 block">Motion</span>
                      <select
                        [value]="curScene.motionType"
                        (change)="updateActiveScene('motionType', $event)"
                        class="w-full bg-[#1a1c24] border border-white/[0.08] rounded-lg px-2 py-1 text-zinc-200"
                      >
                        <option value="cosmos">Cosmos</option>
                        <option value="waves">Waves</option>
                        <option value="aurora">Aurora</option>
                        <option value="city">City</option>
                        <option value="geometric">Geometric</option>
                        <option value="pulse">Pulse</option>
                      </select>
                    </label>

                    <label class="space-y-1">
                      <span class="text-zinc-400 block">Duration (s)</span>
                      <input
                        type="number"
                        min="2"
                        max="12"
                        step="0.5"
                        [value]="curScene.durationSec"
                        (input)="updateActiveSceneDuration($event)"
                        class="w-full bg-[#1a1c24] border border-white/[0.08] rounded-lg px-2 py-1 font-mono text-zinc-200"
                      />
                    </label>
                  </div>

                  <div class="flex items-center gap-3 pt-1">
                    <label class="flex items-center gap-1.5 text-zinc-400">
                      <input
                        type="color"
                        [value]="curScene.bgTop"
                        (input)="updateActiveScene('bgTop', $event)"
                        class="w-5 h-5 rounded bg-transparent border-0 p-0 cursor-pointer"
                      />
                      <span>Sky</span>
                    </label>
                    <label class="flex items-center gap-1.5 text-zinc-400">
                      <input
                        type="color"
                        [value]="curScene.bgBottom"
                        (input)="updateActiveScene('bgBottom', $event)"
                        class="w-5 h-5 rounded bg-transparent border-0 p-0 cursor-pointer"
                      />
                      <span>Base</span>
                    </label>
                    <label class="flex items-center gap-1.5 text-zinc-400">
                      <input
                        type="color"
                        [value]="curScene.accentColor"
                        (input)="updateActiveScene('accentColor', $event)"
                        class="w-5 h-5 rounded bg-transparent border-0 p-0 cursor-pointer"
                      />
                      <span>Accent</span>
                    </label>
                  </div>
                </div>
              }
            </div>
          </div>
        } @else {
          <div class="h-full min-h-[380px] flex flex-col items-center justify-center text-center">
            <div class="w-12 h-12 rounded-2xl bg-[#1a1c24] border border-white/[0.08] flex items-center justify-center mb-4">
              <mat-icon class="!text-[26px] !w-[26px] !h-[26px] leading-[26px] text-sky-400">
                movie
              </mat-icon>
            </div>
            <h2 class="font-display text-xl font-semibold text-white">Animated Video & Motion Studio</h2>
            <p class="text-sm text-zinc-400 max-w-md mt-1.5">
              Direct multi-scene animated videos with dynamic backgrounds, particle physics, Gemini voiceover narration, and real .webm video downloads.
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
export class VideoStudioComponent implements OnDestroy {
  readonly state = inject(StudioStateService);
  private readonly api = inject(StudioApiService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  @ViewChild('videoCanvas') videoCanvasRef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('narrationAudio') narrationAudioRef?: ElementRef<HTMLAudioElement>;

  readonly voices = GEMINI_VOICES;
  readonly prompt = signal('');
  readonly aspectRatio = signal<'16:9' | '9:16'>('16:9');
  readonly loading = signal(false);
  readonly playing = signal(false);
  readonly currentTime = signal(0);
  readonly synthesizingAudio = signal(false);
  readonly exportingWebm = signal(false);
  readonly narrationUrl = signal<string | null>(null);

  Boolean = Boolean;

  private rafId: number | null = null;
  private lastFrameTs = 0;
  private particles: Particle[] = [];

  readonly canvasWidth = computed(() =>
    this.state.videoArtifact()?.aspectRatio === '9:16' ? 540 : 960,
  );
  readonly canvasHeight = computed(() =>
    this.state.videoArtifact()?.aspectRatio === '9:16' ? 960 : 540,
  );

  readonly totalDuration = computed(() => {
    const scenes = this.state.videoArtifact()?.scenes ?? [];
    return scenes.reduce((acc, s) => acc + Math.max(2, s.durationSec || 4), 0) || 1;
  });

  readonly activeSceneIndex = computed(() => {
    const scenes = this.state.videoArtifact()?.scenes ?? [];
    let t = this.currentTime();
    for (let i = 0; i < scenes.length; i++) {
      const dur = Math.max(2, scenes[i].durationSec || 4);
      if (t <= dur || i === scenes.length - 1) return i;
      t -= dur;
    }
    return 0;
  });

  readonly activeScene = computed(() => {
    const scenes = this.state.videoArtifact()?.scenes ?? [];
    return scenes[this.activeSceneIndex()] ?? null;
  });

  readonly samplePrompts = [
    '5-scene cosmic journey from Earth orbit past Saturn rings into deep nebula starlight',
    'Product launch reel for a sleek electric hydrofoil surfboard gliding across calm twilight water',
    'Animated cyberpunk rainfall skyline transforming into a glowing solar morning city',
    'Minimalist geometric explainer on how neural transformers process language in parallel',
  ];

  constructor() {
    this.initParticles();
    effect(() => {
      const vid = this.state.videoArtifact();
      if (this.isBrowser && vid) {
        this.currentTime.set(0);
        this.narrationUrl.set(null);
        setTimeout(() => this.drawFrameAt(0), 30);
      }
    });
  }

  ngOnDestroy() {
    this.stopLoop();
  }

  private initParticles() {
    this.particles = Array.from({length: 65}, () => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.08,
      vy: (Math.random() - 0.5) * 0.08,
      size: 1.5 + Math.random() * 3.5,
      alpha: 0.25 + Math.random() * 0.65,
    }));
  }

  onPromptInput(e: Event) {
    this.prompt.set((e.target as HTMLInputElement).value);
  }

  onRatioChange(e: Event) {
    this.aspectRatio.set((e.target as HTMLSelectElement).value as '16:9' | '9:16');
  }

  onVoiceChange(e: Event) {
    this.state.selectedVoice.set((e.target as HTMLSelectElement).value as (typeof GEMINI_VOICES)[number]['id']);
  }

  updateVideoTitle(e: Event) {
    const val = (e.target as HTMLInputElement).value;
    this.state.videoArtifact.update((v) => (v ? {...v, title: val} : v));
  }

  updateActiveScene(
    field: 'overlayTitle' | 'narration' | 'motionType' | 'bgTop' | 'bgBottom' | 'accentColor',
    e: Event,
  ) {
    const idx = this.activeSceneIndex();
    const val = (e.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value;
    this.state.videoArtifact.update((v) =>
      v
        ? {
            ...v,
            scenes: v.scenes.map((s, i) =>
              i === idx
                ? {
                    ...s,
                    [field]: val,
                    ...(field === 'narration' ? {overlaySubtitle: val} : {}),
                  }
                : s,
            ),
          }
        : v,
    );
    setTimeout(() => this.drawFrameAt(this.currentTime()), 10);
  }

  updateActiveSceneDuration(e: Event) {
    const idx = this.activeSceneIndex();
    const num = parseFloat((e.target as HTMLInputElement).value);
    if (!Number.isFinite(num)) return;
    this.state.videoArtifact.update((v) =>
      v
        ? {
            ...v,
            scenes: v.scenes.map((s, i) => (i === idx ? {...s, durationSec: Math.max(2, num)} : s)),
          }
        : v,
    );
  }

  addScene() {
    this.state.videoArtifact.update((v) => {
      if (!v) return v;
      const newScene: VideoScene = {
        title: `Scene ${v.scenes.length + 1}`,
        durationSec: 4,
        narration: 'Describe what happens in this new scene.',
        overlayTitle: `Chapter ${v.scenes.length + 1}`,
        overlaySubtitle: 'Custom added motion scene',
        bgTop: '#090d16',
        bgBottom: '#162544',
        accentColor: '#38bdf8',
        secondaryColor: '#34d399',
        motionType: 'cosmos',
        particleStyle: 'stars',
        cameraMove: 'zoom-in',
      };
      return {...v, scenes: [...v.scenes, newScene]};
    });
  }

  removeScene(idx: number) {
    this.state.videoArtifact.update((v) =>
      v && v.scenes.length > 1
        ? {...v, scenes: v.scenes.filter((_, i) => i !== idx)}
        : v,
    );
    this.currentTime.set(0);
    setTimeout(() => this.drawFrameAt(0), 20);
  }

  async quickGenerate(text: string) {
    this.prompt.set(text);
    await this.generateVideo(false);
  }

  async generateVideo(editExisting = false) {
    const text = this.prompt().trim();
    if (!text || this.loading()) return;
    this.stopLoop();
    this.playing.set(false);
    this.state.errorBanner.set(null);
    this.loading.set(true);
    try {
      const existingData = editExisting ? this.state.videoArtifact() ?? undefined : undefined;
      const res = await this.api.generateVideo({
        prompt: text,
        aspectRatio: this.aspectRatio(),
        modelProfile: this.state.selectedModel().backendProfile,
        existingData,
      });
      this.state.videoArtifact.set(res);
      this.state.saveProject({
        mode: 'video',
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

  togglePlay() {
    if (this.playing()) {
      this.stopLoop();
      this.playing.set(false);
      this.narrationAudioRef?.nativeElement?.pause();
    } else {
      if (this.currentTime() >= this.totalDuration()) {
        this.currentTime.set(0);
      }
      this.playing.set(true);
      this.lastFrameTs = performance.now();
      const audioEl = this.narrationAudioRef?.nativeElement;
      if (audioEl) {
        audioEl.currentTime = this.currentTime();
        audioEl.play().catch(() => undefined);
      }
      this.startLoop();
    }
  }

  restartVideo() {
    this.currentTime.set(0);
    this.drawFrameAt(0);
    if (this.narrationAudioRef?.nativeElement) {
      this.narrationAudioRef.nativeElement.currentTime = 0;
    }
    if (!this.playing()) {
      this.togglePlay();
    }
  }

  onSeek(e: Event) {
    const val = parseFloat((e.target as HTMLInputElement).value);
    this.currentTime.set(val);
    this.drawFrameAt(val);
    if (this.narrationAudioRef?.nativeElement) {
      this.narrationAudioRef.nativeElement.currentTime = val;
    }
  }

  jumpToScene(index: number) {
    const scenes = this.state.videoArtifact()?.scenes ?? [];
    let offset = 0;
    for (let i = 0; i < index; i++) {
      offset += Math.max(2, scenes[i].durationSec || 4);
    }
    this.currentTime.set(offset + 0.05);
    this.drawFrameAt(offset + 0.05);
  }

  private startLoop() {
    if (!this.isBrowser) return;
    const step = (now: number) => {
      if (!this.playing()) return;
      const dt = Math.min(0.1, (now - this.lastFrameTs) / 1000);
      this.lastFrameTs = now;
      const nextTime = this.currentTime() + dt;
      if (nextTime >= this.totalDuration()) {
        this.currentTime.set(this.totalDuration());
        this.drawFrameAt(this.totalDuration());
        this.playing.set(false);
        this.stopLoop();
        return;
      }
      this.currentTime.set(nextTime);
      this.drawFrameAt(nextTime);
      this.rafId = requestAnimationFrame(step);
    };
    this.rafId = requestAnimationFrame(step);
  }

  private stopLoop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private getSceneAt(t: number): {scene: VideoScene; localT: number; progress: number} | null {
    const scenes = this.state.videoArtifact()?.scenes ?? [];
    if (scenes.length === 0) return null;
    let rem = t;
    for (let i = 0; i < scenes.length; i++) {
      const dur = Math.max(2, scenes[i].durationSec || 4);
      if (rem <= dur || i === scenes.length - 1) {
        const clamped = Math.min(rem, dur);
        return {scene: scenes[i], localT: clamped, progress: clamped / dur};
      }
      rem -= dur;
    }
    return null;
  }

  private drawFrameAt(t: number) {
    const canvas = this.videoCanvasRef?.nativeElement;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const info = this.getSceneAt(t);
    if (!ctx || !info) return;

    const {scene, progress} = info;
    const w = canvas.width;
    const h = canvas.height;

    // 1. Background Gradient
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, scene.bgTop || '#090d16');
    grad.addColorStop(1, scene.bgBottom || '#152238');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 2. Camera transform
    ctx.save();
    const scale =
      scene.cameraMove === 'zoom-in'
        ? 1 + progress * 0.12
        : scene.cameraMove === 'orbit'
          ? 1.05 + Math.sin(progress * Math.PI) * 0.06
          : 1.04;
    const panX = scene.cameraMove === 'pan-right' ? (progress - 0.5) * 40 : 0;
    ctx.translate(w / 2 + panX, h / 2);
    ctx.scale(scale, scale);
    ctx.translate(-w / 2, -h / 2);

    // 3. Motion Artwork Layer
    this.drawMotionVisual(ctx, w, h, scene, t, progress);

    // 4. Particles
    this.drawParticles(ctx, w, h, scene, t);
    ctx.restore();

    // 5. Contrast scrim + Kinetic Typography
    const scrim = ctx.createLinearGradient(0, h * 0.45, 0, h);
    scrim.addColorStop(0, 'rgba(0,0,0,0)');
    scrim.addColorStop(1, 'rgba(0,0,0,0.75)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, h * 0.45, w, h * 0.55);

    const fade = Math.min(1, progress * 4) * Math.min(1, (1 - progress) * 5 + 0.2);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, fade));
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.round(w * 0.042)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'left';
    const titleY = h - Math.round(h * 0.14) - (1 - Math.min(1, progress * 3)) * 16;
    ctx.fillText(scene.overlayTitle || scene.title, w * 0.06, titleY, w * 0.88);

    ctx.fillStyle = 'rgba(226, 232, 240, 0.88)';
    ctx.font = `400 ${Math.round(w * 0.022)}px "DM Sans", sans-serif`;
    ctx.fillText(scene.overlaySubtitle || scene.narration, w * 0.06, titleY + Math.round(h * 0.055), w * 0.88);
    ctx.restore();
  }

  private drawMotionVisual(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    scene: VideoScene,
    t: number,
    progress: number,
  ) {
    const accent = scene.accentColor || '#38bdf8';
    const secondary = scene.secondaryColor || '#34d399';
    const type = (scene.motionType || 'cosmos').toLowerCase();

    if (type === 'waves' || type === 'aurora') {
      for (let layer = 0; layer < 4; layer++) {
        ctx.beginPath();
        ctx.moveTo(0, h);
        const baseH = h * (0.42 + layer * 0.11);
        for (let x = 0; x <= w; x += 24) {
          const y =
            baseH +
            Math.sin(x * 0.008 + t * (1.2 + layer * 0.35) + layer) * (28 + layer * 8);
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fillStyle = layer % 2 === 0 ? accent : secondary;
        ctx.globalAlpha = 0.16 + layer * 0.08;
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (type === 'city') {
      const count = 16;
      const bw = w / count;
      for (let i = 0; i < count; i++) {
        const bh = h * (0.25 + ((i * 37) % 45) / 100);
        const bx = i * bw - ((t * 18) % bw);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
        ctx.fillRect(bx, h - bh, bw - 4, bh);
        ctx.fillStyle = i % 2 === 0 ? accent : secondary;
        ctx.globalAlpha = 0.45;
        for (let wy = h - bh + 14; wy < h - 40; wy += 24) {
          ctx.fillRect(bx + 8, wy, Math.max(6, bw * 0.25), 8);
        }
        ctx.globalAlpha = 1;
      }
    } else if (type === 'geometric' || type === 'pulse') {
      const cx = w * 0.5;
      const cy = h * 0.44;
      for (let r = 1; r <= 5; r++) {
        const radius = r * (w * 0.055) + Math.sin(t * 2 + r) * 12;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.strokeStyle = r % 2 === 0 ? accent : secondary;
        ctx.lineWidth = 2.5;
        ctx.globalAlpha = 0.45 - r * 0.06;
        ctx.stroke();
      }
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * 0.45);
      ctx.strokeStyle = accent;
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 3;
      const box = w * 0.12 * (0.9 + Math.sin(progress * Math.PI) * 0.2);
      ctx.strokeRect(-box / 2, -box / 2, box, box);
      ctx.restore();
      ctx.globalAlpha = 1;
    } else {
      // Cosmos / planet & orbital rings
      const cx = w * 0.55;
      const cy = h * 0.44;
      const radius = Math.min(w, h) * 0.2;
      const orbGrad = ctx.createRadialGradient(
        cx - radius * 0.35,
        cy - radius * 0.35,
        radius * 0.1,
        cx,
        cy,
        radius,
      );
      orbGrad.addColorStop(0, accent);
      orbGrad.addColorStop(0.65, secondary);
      orbGrad.addColorStop(1, 'rgba(10,12,20,0.95)');
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = orbGrad;
      ctx.fill();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.25 + Math.sin(t * 0.3) * 0.05);
      ctx.scale(1, 0.28);
      ctx.beginPath();
      ctx.arc(0, 0, radius * 1.65, 0, Math.PI * 2);
      ctx.strokeStyle = accent;
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  }

  private drawParticles(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    scene: VideoScene,
    t: number,
  ) {
    const style = (scene.particleStyle || 'stars').toLowerCase();
    for (const p of this.particles) {
      const px = ((p.x + t * p.vx + 10) % 1) * w;
      const py =
        style === 'rain'
          ? ((p.y + t * 0.55) % 1) * h
          : style === 'embers'
            ? ((p.y - t * 0.18 + 10) % 1) * h
            : ((p.y + t * p.vy + 10) % 1) * h;

      ctx.globalAlpha = p.alpha * (0.65 + 0.35 * Math.sin(t * 2 + p.x * 10));
      ctx.fillStyle = style === 'embers' ? scene.secondaryColor || '#fbbf24' : '#ffffff';

      if (style === 'rain') {
        ctx.fillRect(px, py, 1.5, 14);
      } else {
        ctx.beginPath();
        ctx.arc(px, py, style === 'bokeh' ? p.size * 3.5 : p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  async synthesizeFullNarration(vid: VideoArtifact) {
    if (this.synthesizingAudio()) return;
    this.synthesizingAudio.set(true);
    this.state.errorBanner.set(null);
    try {
      const script = vid.scenes.map((s) => s.narration).join(' ');
      const res = await this.api.synthesizeSpeech({
        text: script,
        voiceName: this.state.selectedVoice(),
        style: `Documentary voiceover matching ${this.state.selectedVoiceInfo().styleHint}`,
      });
      this.narrationUrl.set(res.audioDataUrl);
    } catch (err) {
      this.state.errorBanner.set(extractApiError(err));
    } finally {
      this.synthesizingAudio.set(false);
    }
  }

  async exportWebm(vid: VideoArtifact) {
    const canvas = this.videoCanvasRef?.nativeElement;
    if (!canvas || !this.isBrowser || this.exportingWebm()) return;

    if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
      this.state.errorBanner.set('Video recording is not supported in this browser.');
      return;
    }

    this.stopLoop();
    this.playing.set(false);
    this.exportingWebm.set(true);

    try {
      const stream = canvas.captureStream(30);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, {mimeType});
      const chunks: BlobPart[] = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const done = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, {type: 'video/webm'}));
      });

      recorder.start();
      const total = this.totalDuration();
      const fps = 30;
      const frameMs = 1000 / fps;
      let elapsed = 0;

      while (elapsed <= total) {
        this.currentTime.set(elapsed);
        this.drawFrameAt(elapsed);
        await new Promise((r) => setTimeout(r, frameMs));
        elapsed += 1 / fps;
      }

      recorder.stop();
      const blob = await done;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const slug = (vid.title || 'prism-video').toLowerCase().replace(/[^a-z0-9]+/g, '-');
      a.href = url;
      a.download = `${slug}.webm`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      this.state.errorBanner.set(extractApiError(err));
    } finally {
      this.exportingWebm.set(false);
    }
  }
}
