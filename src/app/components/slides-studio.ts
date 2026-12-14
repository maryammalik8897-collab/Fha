import {ChangeDetectionStrategy, Component, computed, inject, signal} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import {SlidesArtifact} from '../models/studio.types';
import {StudioApiService} from '../services/studio-api';
import {StudioStateService} from '../services/studio-state';
import {downloadTextFile, extractApiError} from '../utils/studio-helpers';

@Component({
  selector: 'app-slides-studio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  host: {
    '(document:keydown)': 'onKeyNav($event)',
  },
  template: `
    <div class="h-full flex flex-col">
      <!-- Top Controls -->
      <div class="px-4 md:px-6 py-3 border-b border-white/[0.06] bg-[#13151b] flex flex-wrap items-center gap-3">
        <!-- Quick Doc Workspace Switcher -->
        <div class="flex items-center p-1 rounded-lg bg-[#191b23] border border-white/[0.07] shrink-0">
          <button type="button" (click)="state.activeMode.set('pdf')" class="px-2.5 py-1 rounded-md text-xs font-medium text-zinc-400 hover:text-white">PDF</button>
          <button type="button" (click)="state.activeMode.set('slides')" class="px-2.5 py-1 rounded-md text-xs font-medium bg-white/[0.12] text-white">Slides</button>
          <button type="button" (click)="state.activeMode.set('sheets')" class="px-2.5 py-1 rounded-md text-xs font-medium text-zinc-400 hover:text-white">Sheets</button>
          <button type="button" (click)="state.activeMode.set('docs')" class="px-2.5 py-1 rounded-md text-xs font-medium text-zinc-400 hover:text-white">Docs</button>
        </div>

        <input
          type="text"
          [value]="prompt()"
          (input)="onPromptInput($event)"
          (keydown.enter)="runPrompt(Boolean(state.slidesArtifact()))"
          [placeholder]="state.slidesArtifact() ? 'Describe an AI edit (e.g., Add a pricing comparison slide, sharpen metrics)...' : 'Describe a keynote, pitch deck, lesson, or product review...'"
          class="flex-1 min-w-[200px] bg-[#1b1e27] border border-white/[0.09] rounded-xl px-3.5 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-sky-400/50"
        />

        <select
          aria-label="Slide theme"
          [value]="deckTheme()"
          (change)="onThemeChange($event)"
          class="bg-[#1b1e27] border border-white/[0.09] rounded-xl px-3 py-2 text-xs text-zinc-200 focus:outline-none"
        >
          <option value="obsidian">Obsidian Dark</option>
          <option value="light">Crisp Paper</option>
          <option value="emerald">Emerald Executive</option>
          <option value="cobalt">Cobalt Slate</option>
        </select>

        @if (state.slidesArtifact()) {
          <button
            type="button"
            (click)="runPrompt(true)"
            [disabled]="loading() || !prompt().trim()"
            class="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-zinc-950 font-medium text-xs hover:bg-zinc-200 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">auto_fix_high</mat-icon>
            <span>{{ loading() ? 'Editing...' : 'Edit Deck with AI' }}</span>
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
              {{ loading() ? 'hourglass_top' : 'slideshow' }}
            </mat-icon>
            <span>{{ loading() ? 'Designing Slides...' : 'Generate Deck' }}</span>
          </button>
        }

        @if (state.slidesArtifact(); as deck) {
          <button
            type="button"
            (click)="presenting.set(true)"
            class="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/30 text-xs font-medium text-sky-200 transition-colors whitespace-nowrap"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">present_to_all</mat-icon>
            <span>Present</span>
          </button>

          <button
            type="button"
            (click)="exportDeckHtml(deck)"
            class="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1a1c24] hover:bg-[#232632] border border-white/[0.08] text-xs text-zinc-200 transition-colors whitespace-nowrap"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">download</mat-icon>
            <span>Export HTML</span>
          </button>
        }
      </div>

      <!-- Main Deck Area -->
      <div class="flex-1 overflow-hidden">
        @if (loading()) {
          <div class="h-full flex flex-col items-center justify-center p-8 text-center">
            <mat-icon class="!text-[34px] !w-[34px] !h-[34px] leading-[34px] animate-spin text-sky-400 mb-3">
              progress_activity
            </mat-icon>
            <div class="font-display text-lg font-semibold text-white">Updating slide deck...</div>
            <p class="text-xs text-zinc-400 mt-1">
              Organizing story arc, metrics, and speaker notes with {{ state.selectedModel().name }}.
            </p>
          </div>
        } @else if (state.slidesArtifact(); as deck) {
          <div class="h-full grid grid-cols-1 lg:grid-cols-[240px_1fr] overflow-hidden">
            <!-- Left Slide Rail -->
            <div class="border-r border-white/[0.06] bg-[#121318] overflow-y-auto p-3 space-y-2 hidden lg:flex lg:flex-col">
              <div class="flex-1 space-y-2">
                @for (s of deck.slides; track $index) {
                  <div class="group relative">
                    <button
                      type="button"
                      (click)="activeIndex.set($index)"
                      class="w-full text-left p-2.5 rounded-xl border transition-colors"
                      [class.bg-white/[0.09]]="activeIndex() === $index"
                      [class.border-sky-400/50]="activeIndex() === $index"
                      [class.bg-[#171921]]="activeIndex() !== $index"
                      [class.border-white/[0.06]]="activeIndex() !== $index"
                    >
                      <div class="text-[11px] font-mono tabular-nums text-zinc-500">
                        Slide 0{{ $index + 1 }} · {{ s.layout }}
                      </div>
                      <div class="text-xs font-medium text-zinc-100 mt-0.5 line-clamp-2">
                        {{ s.title }}
                      </div>
                    </button>
                  </div>
                }
              </div>

              <button
                type="button"
                (click)="addSlide()"
                class="w-full flex items-center justify-center gap-1 py-2 rounded-xl bg-[#1a1d26] hover:bg-[#232734] border border-white/[0.08] text-xs text-zinc-200 transition-colors"
              >
                <mat-icon class="!text-[15px] !w-[15px] !h-[15px] leading-[15px]">add</mat-icon>
                <span>Add Slide</span>
              </button>
            </div>

            <!-- Active Slide Stage + Inline Editing & Notes -->
            <div class="flex flex-col overflow-y-auto p-4 md:p-6 space-y-4">
              @if (currentSlide(); as slide) {
                <div
                  class="w-full max-w-4xl mx-auto aspect-video rounded-2xl border p-8 md:p-12 flex flex-col justify-between shadow-2xl transition-colors"
                  [class.bg-[#141720]]="deckTheme() === 'obsidian'"
                  [class.border-white/[0.1]]="deckTheme() === 'obsidian'"
                  [class.text-white]="deckTheme() === 'obsidian'"
                  [class.bg-white]="deckTheme() === 'light'"
                  [class.border-slate-200]="deckTheme() === 'light'"
                  [class.text-slate-900]="deckTheme() === 'light'"
                  [class.bg-[#0b1f1a]]="deckTheme() === 'emerald'"
                  [class.border-emerald-400/20]="deckTheme() === 'emerald'"
                  [class.text-emerald-50]="deckTheme() === 'emerald'"
                  [class.bg-[#0f172a]]="deckTheme() === 'cobalt'"
                  [class.border-sky-400/20]="deckTheme() === 'cobalt'"
                  [class.text-slate-50]="deckTheme() === 'cobalt'"
                >
                  <div class="flex items-center justify-between text-xs opacity-65 font-mono tabular-nums">
                    <input
                      type="text"
                      aria-label="Slide kicker"
                      [value]="slide.kicker || deck.deckTitle"
                      (input)="updateSlideField('kicker', $event)"
                      class="bg-transparent focus:outline-none focus:bg-current/5 rounded px-1 -mx-1"
                    />
                    <span>0{{ activeIndex() + 1 }} / 0{{ deck.slides.length }}</span>
                  </div>

                  <div class="my-auto space-y-4">
                    <div>
                      <input
                        type="text"
                        aria-label="Slide title"
                        [value]="slide.title"
                        (input)="updateSlideField('title', $event)"
                        class="w-full font-display text-2xl md:text-4xl font-bold tracking-tight bg-transparent focus:outline-none focus:bg-current/5 rounded px-1 -mx-1"
                      />
                      <input
                        type="text"
                        aria-label="Slide subtitle"
                        [value]="slide.subtitle"
                        (input)="updateSlideField('subtitle', $event)"
                        placeholder="Add subtitle..."
                        class="w-full text-sm md:text-base opacity-80 mt-2 bg-transparent focus:outline-none focus:bg-current/5 rounded px-1 -mx-1"
                      />
                    </div>

                    @if (slide.metrics?.length) {
                      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                        @for (m of slide.metrics; track $index; let mIdx = $index) {
                          <div class="rounded-xl p-4 border border-current/15 bg-current/[0.04]">
                            <input
                              type="text"
                              [value]="m.label"
                              (input)="updateSlideMetric(mIdx, 'label', $event)"
                              class="w-full text-xs opacity-70 bg-transparent focus:outline-none"
                            />
                            <input
                              type="text"
                              [value]="m.value"
                              (input)="updateSlideMetric(mIdx, 'value', $event)"
                              class="w-full font-display text-2xl md:text-3xl font-bold tabular-nums mt-1 bg-transparent focus:outline-none"
                            />
                          </div>
                        }
                      </div>
                    }

                    @if (slide.layout === 'split' && (slide.leftPoints?.length || slide.rightPoints?.length)) {
                      <div class="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2">
                        <div class="rounded-xl p-4 border border-current/15 bg-current/[0.03] space-y-2">
                          <div class="font-display font-semibold text-sm">{{ slide.leftTitle }}</div>
                          <ul class="list-disc pl-4 space-y-1.5 text-xs md:text-sm opacity-85">
                            @for (pt of slide.leftPoints; track $index) {
                              <li>{{ pt }}</li>
                            }
                          </ul>
                        </div>
                        <div class="rounded-xl p-4 border border-current/15 bg-current/[0.03] space-y-2">
                          <div class="font-display font-semibold text-sm">{{ slide.rightTitle }}</div>
                          <ul class="list-disc pl-4 space-y-1.5 text-xs md:text-sm opacity-85">
                            @for (pt of slide.rightPoints; track $index) {
                              <li>{{ pt }}</li>
                            }
                          </ul>
                        </div>
                      </div>
                    } @else if (slide.bullets.length) {
                      <ul class="space-y-1.5 text-sm md:text-base opacity-90 list-disc pl-5">
                        @for (b of slide.bullets; track $index; let bIdx = $index) {
                          <li>
                            <input
                              type="text"
                              [value]="b"
                              (input)="updateSlideBullet(bIdx, $event)"
                              class="w-full bg-transparent focus:outline-none focus:bg-current/5 rounded px-1"
                            />
                          </li>
                        }
                      </ul>
                    }
                  </div>

                  <div class="text-[11px] opacity-50 flex items-center justify-between">
                    <span>Click any text on slide to edit inline</span>
                    <span>AI Studio Presentation</span>
                  </div>
                </div>

                <!-- Navigation & Editable Presenter Notes -->
                <div class="max-w-4xl mx-auto w-full flex flex-col gap-3">
                  <div class="flex items-center justify-between">
                    <div class="flex items-center gap-2">
                      <button
                        type="button"
                        (click)="prevSlide()"
                        [disabled]="activeIndex() === 0"
                        class="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#1a1c24] border border-white/[0.08] text-xs text-zinc-200 disabled:opacity-40"
                      >
                        <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">arrow_back</mat-icon>
                        <span>Previous</span>
                      </button>

                      <button
                        type="button"
                        (click)="addSlideBullet()"
                        class="px-2.5 py-1.5 rounded-lg bg-[#1a1c24] border border-white/[0.08] text-xs text-zinc-300 hover:text-white"
                      >
                        + Bullet
                      </button>

                      @if (deck.slides.length > 1) {
                        <button
                          type="button"
                          (click)="deleteCurrentSlide()"
                          class="px-2.5 py-1.5 rounded-lg bg-[#1a1c24] border border-white/[0.08] text-xs text-rose-400 hover:text-rose-300"
                        >
                          Delete Slide
                        </button>
                      }
                    </div>

                    <span class="text-xs font-mono tabular-nums text-zinc-400">
                      Slide {{ activeIndex() + 1 }} of {{ deck.slides.length }}
                    </span>

                    <button
                      type="button"
                      (click)="nextSlide()"
                      [disabled]="activeIndex() >= deck.slides.length - 1"
                      class="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#1a1c24] border border-white/[0.08] text-xs text-zinc-200 disabled:opacity-40"
                    >
                      <span>Next</span>
                      <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">arrow_forward</mat-icon>
                    </button>
                  </div>

                  <div class="rounded-xl bg-[#15171f] border border-white/[0.07] p-4">
                    <div class="text-xs font-medium text-zinc-400 mb-1">Speaker Notes (Editable)</div>
                    <textarea
                      rows="2"
                      aria-label="Speaker Notes"
                      [value]="slide.speakerNotes"
                      (input)="updateSlideField('speakerNotes', $event)"
                      class="w-full bg-transparent text-xs text-zinc-200 leading-relaxed resize-y focus:outline-none"
                    ></textarea>
                  </div>
                </div>
              }
            </div>
          </div>
        } @else {
          <div class="h-full flex flex-col items-center justify-center p-8 text-center">
            <div class="w-12 h-12 rounded-2xl bg-[#1a1c24] border border-white/[0.08] flex items-center justify-center mb-4">
              <mat-icon class="!text-[26px] !w-[26px] !h-[26px] leading-[26px] text-amber-400">
                slideshow
              </mat-icon>
            </div>
            <h2 class="font-display text-xl font-semibold text-white">AI Slides Deck Studio</h2>
            <p class="text-sm text-zinc-400 max-w-md mt-1.5">
              Create and edit presentation decks with AI prompts or click directly on any slide element to edit inline, then present fullscreen or export.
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

      <!-- Fullscreen Present Overlay -->
      @if (presenting() && currentSlide(); as slide) {
        <div class="fixed inset-0 z-50 bg-[#090a0e] flex flex-col justify-between p-6 md:p-14">
          <div class="flex items-center justify-between text-xs text-zinc-400">
            <span>{{ state.slidesArtifact()?.deckTitle }}</span>
            <button
              type="button"
              (click)="presenting.set(false)"
              class="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">close</mat-icon>
              <span>Exit</span>
            </button>
          </div>

          <div class="max-w-5xl mx-auto w-full my-auto space-y-6">
            <div class="text-xs font-mono text-sky-400">{{ slide.kicker }}</div>
            <h2 class="font-display text-4xl md:text-5xl font-bold text-white tracking-tight">
              {{ slide.title }}
            </h2>
            @if (slide.subtitle) {
              <p class="text-lg text-zinc-300 max-w-3xl">{{ slide.subtitle }}</p>
            }
            @if (slide.metrics?.length) {
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-4">
                @for (m of slide.metrics; track m.label) {
                  <div class="rounded-xl p-5 border border-white/10 bg-white/[0.04]">
                    <div class="text-xs text-zinc-400">{{ m.label }}</div>
                    <div class="font-display text-3xl font-bold text-white tabular-nums mt-1">
                      {{ m.value }}
                    </div>
                  </div>
                }
              </div>
            } @else if (slide.bullets.length) {
              <ul class="space-y-3 text-lg text-zinc-200 list-disc pl-6">
                @for (b of slide.bullets; track $index) {
                  <li>{{ b }}</li>
                }
              </ul>
            }
          </div>

          <div class="flex items-center justify-between text-xs text-zinc-400">
            <button type="button" (click)="prevSlide()" class="px-3 py-1.5 rounded-lg bg-white/10 text-white">
              Previous
            </button>
            <span class="font-mono tabular-nums">
              {{ activeIndex() + 1 }} / {{ state.slidesArtifact()?.slides?.length }}
            </span>
            <button type="button" (click)="nextSlide()" class="px-3 py-1.5 rounded-lg bg-white/10 text-white">
              Next
            </button>
          </div>
        </div>
      }
    </div>
  `,
})
export class SlidesStudioComponent {
  readonly state = inject(StudioStateService);
  private readonly api = inject(StudioApiService);

  readonly prompt = signal('');
  readonly loading = signal(false);
  readonly activeIndex = signal(0);
  readonly deckTheme = signal<'obsidian' | 'light' | 'emerald' | 'cobalt'>('obsidian');
  readonly presenting = signal(false);

  Boolean = Boolean;

  readonly currentSlide = computed(() => {
    const slides = this.state.slidesArtifact()?.slides ?? [];
    return slides[this.activeIndex()] ?? null;
  });

  readonly samplePrompts = [
    'Series A investor pitch deck for an autonomous warehouse robotics startup',
    'Interactive university lecture on Neural Networks and Attention Mechanisms',
    '2026 Product Roadmap & Go-to-Market strategy deck for a B2B SaaS platform',
    'Sustainable Urban Architecture case studies and solar city design showcase',
  ];

  onPromptInput(e: Event) {
    this.prompt.set((e.target as HTMLInputElement).value);
  }

  onThemeChange(e: Event) {
    this.deckTheme.set((e.target as HTMLSelectElement).value as 'obsidian' | 'light' | 'emerald' | 'cobalt');
  }

  onKeyNav(e: KeyboardEvent) {
    if (!this.presenting()) return;
    if (e.key === 'ArrowRight') this.nextSlide();
    if (e.key === 'ArrowLeft') this.prevSlide();
    if (e.key === 'Escape') this.presenting.set(false);
  }

  updateSlideField(field: 'kicker' | 'title' | 'subtitle' | 'speakerNotes', e: Event) {
    const val = (e.target as HTMLInputElement | HTMLTextAreaElement).value;
    const idx = this.activeIndex();
    this.state.slidesArtifact.update((deck) =>
      deck
        ? {
            ...deck,
            slides: deck.slides.map((s, i) => (i === idx ? {...s, [field]: val} : s)),
          }
        : deck,
    );
  }

  updateSlideMetric(mIdx: number, field: 'label' | 'value', e: Event) {
    const val = (e.target as HTMLInputElement).value;
    const idx = this.activeIndex();
    this.state.slidesArtifact.update((deck) =>
      deck
        ? {
            ...deck,
            slides: deck.slides.map((s, i) =>
              i === idx && s.metrics
                ? {
                    ...s,
                    metrics: s.metrics.map((m, mi) => (mi === mIdx ? {...m, [field]: val} : m)),
                  }
                : s,
            ),
          }
        : deck,
    );
  }

  updateSlideBullet(bIdx: number, e: Event) {
    const val = (e.target as HTMLInputElement).value;
    const idx = this.activeIndex();
    this.state.slidesArtifact.update((deck) =>
      deck
        ? {
            ...deck,
            slides: deck.slides.map((s, i) =>
              i === idx
                ? {...s, bullets: s.bullets.map((b, bi) => (bi === bIdx ? val : b))}
                : s,
            ),
          }
        : deck,
    );
  }

  addSlideBullet() {
    const idx = this.activeIndex();
    this.state.slidesArtifact.update((deck) =>
      deck
        ? {
            ...deck,
            slides: deck.slides.map((s, i) =>
              i === idx ? {...s, bullets: [...s.bullets, 'New key point']} : s,
            ),
          }
        : deck,
    );
  }

  addSlide() {
    this.state.slidesArtifact.update((deck) => {
      if (!deck) return deck;
      const next = [
        ...deck.slides,
        {
          layout: 'bullets',
          kicker: deck.deckTitle,
          title: 'New Slide Title',
          subtitle: 'Supporting subtitle',
          bullets: ['First key takeaway', 'Second key takeaway'],
          speakerNotes: 'Add presenter notes here.',
        },
      ];
      this.activeIndex.set(next.length - 1);
      return {...deck, slides: next};
    });
  }

  deleteCurrentSlide() {
    const idx = this.activeIndex();
    this.state.slidesArtifact.update((deck) => {
      if (!deck || deck.slides.length <= 1) return deck;
      const next = deck.slides.filter((_, i) => i !== idx);
      this.activeIndex.set(Math.max(0, idx - 1));
      return {...deck, slides: next};
    });
  }

  prevSlide() {
    this.activeIndex.update((i) => Math.max(0, i - 1));
  }

  nextSlide() {
    const max = (this.state.slidesArtifact()?.slides.length ?? 1) - 1;
    this.activeIndex.update((i) => Math.min(max, i + 1));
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
      const existingData = editExisting ? this.state.slidesArtifact() ?? undefined : undefined;
      const res = await this.api.generateSlides({
        prompt: text,
        slideCount: 7,
        modelProfile: this.state.selectedModel().backendProfile,
        existingData,
      });
      if (!editExisting) this.activeIndex.set(0);
      this.state.slidesArtifact.set(res);
      this.state.saveProject({
        mode: 'slides',
        title: res.deckTitle,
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

  exportDeckHtml(deck: SlidesArtifact) {
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${deck.deckTitle}</title>
<style>body{font-family:system-ui,sans-serif;background:#0f172a;color:#f8fafc;margin:0;padding:32px}
.slide{max-width:900px;margin:0 auto 32px;background:#1e293b;border-radius:16px;padding:48px;page-break-after:always}
h1,h2{margin:0 0 12px}ul{line-height:1.8}</style></head><body>
${deck.slides.map((s) => `<section class="slide"><small>${s.kicker}</small><h2>${s.title}</h2><p>${s.subtitle}</p><ul>${s.bullets.map((b) => `<li>${b}</li>`).join('')}</ul></section>`).join('')}
</body></html>`;
    const slug = (deck.deckTitle || 'deck').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    downloadTextFile(`${slug}.html`, html, 'text/html');
  }
}
