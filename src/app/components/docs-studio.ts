import {isPlatformBrowser} from '@angular/common';
import {ChangeDetectionStrategy, Component, PLATFORM_ID, computed, inject, signal} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import {DocArtifact} from '../models/studio.types';
import {StudioApiService} from '../services/studio-api';
import {StudioStateService} from '../services/studio-state';
import {downloadTextFile, extractApiError} from '../utils/studio-helpers';

@Component({
  selector: 'app-docs-studio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="h-full flex flex-col">
      <!-- Top Prompt & Actions -->
      <div class="no-print px-4 md:px-6 py-3 border-b border-white/[0.06] bg-[#13151b] flex flex-wrap items-center gap-3">
        <!-- Quick Doc Workspace Switcher -->
        <div class="flex items-center p-1 rounded-lg bg-[#191b23] border border-white/[0.07] shrink-0">
          <button type="button" (click)="state.activeMode.set('pdf')" class="px-2.5 py-1 rounded-md text-xs font-medium text-zinc-400 hover:text-white">PDF</button>
          <button type="button" (click)="state.activeMode.set('slides')" class="px-2.5 py-1 rounded-md text-xs font-medium text-zinc-400 hover:text-white">Slides</button>
          <button type="button" (click)="state.activeMode.set('sheets')" class="px-2.5 py-1 rounded-md text-xs font-medium text-zinc-400 hover:text-white">Sheets</button>
          <button type="button" (click)="state.activeMode.set('docs')" class="px-2.5 py-1 rounded-md text-xs font-medium bg-white/[0.12] text-white">Docs</button>
        </div>

        <input
          type="text"
          [value]="prompt()"
          (input)="onPromptInput($event)"
          (keydown.enter)="state.docArtifact() ? transformDoc(prompt()) : generateDoc()"
          [placeholder]="state.docArtifact() ? 'Describe an AI edit (e.g., Translate to French, add rollout timeline)...' : 'Describe a PRD, article, SOP, essay, or technical specification...'"
          class="flex-1 min-w-[220px] bg-[#1b1e27] border border-white/[0.09] rounded-xl px-3.5 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-sky-400/50"
        />

        @if (state.docArtifact()) {
          <button
            type="button"
            (click)="transformDoc(prompt())"
            [disabled]="transforming() || loading() || !prompt().trim()"
            class="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-zinc-950 font-medium text-xs hover:bg-zinc-200 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">auto_fix_high</mat-icon>
            <span>{{ transforming() ? 'Editing...' : 'Edit Doc with AI' }}</span>
          </button>
          <button
            type="button"
            (click)="generateDoc()"
            [disabled]="loading() || !prompt().trim()"
            class="px-3 py-2 rounded-xl bg-[#1a1c24] hover:bg-[#232632] border border-white/[0.08] text-xs text-zinc-200 disabled:opacity-40 transition-colors"
          >
            New
          </button>
        } @else {
          <button
            type="button"
            (click)="generateDoc()"
            [disabled]="loading() || !prompt().trim()"
            class="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-zinc-950 font-medium text-xs hover:bg-zinc-200 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">
              {{ loading() ? 'hourglass_top' : 'article' }}
            </mat-icon>
            <span>{{ loading() ? 'Writing...' : 'Write Document' }}</span>
          </button>
        }

        @if (state.docArtifact(); as doc) {
          <button
            type="button"
            (click)="listenDoc(doc)"
            [disabled]="synthesizing()"
            class="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1a1c24] hover:bg-[#232632] border border-white/[0.08] text-xs text-zinc-200 transition-colors whitespace-nowrap"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">volume_up</mat-icon>
            <span>{{ synthesizing() ? 'Audio...' : 'Listen' }}</span>
          </button>

          <button
            type="button"
            (click)="exportMarkdown(doc)"
            class="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1a1c24] hover:bg-[#232632] border border-white/[0.08] text-xs text-zinc-200 transition-colors whitespace-nowrap"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">download</mat-icon>
            <span>Export .MD</span>
          </button>

          <button
            type="button"
            (click)="printDoc()"
            class="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-xs font-medium text-emerald-200 transition-colors whitespace-nowrap"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">print</mat-icon>
            <span>Print PDF</span>
          </button>
        }
      </div>

      <!-- Document Body -->
      <div class="flex-1 overflow-hidden">
        @if (loading() || transforming()) {
          <div class="h-full flex flex-col items-center justify-center p-8 text-center">
            <mat-icon class="!text-[34px] !w-[34px] !h-[34px] leading-[34px] animate-spin text-sky-400 mb-3">
              progress_activity
            </mat-icon>
            <div class="font-display text-lg font-semibold text-white">
              {{ transforming() ? 'Applying AI edits...' : 'Drafting structured document...' }}
            </div>
            <p class="text-xs text-zinc-400 mt-1">
              Writing clear, well-organized prose with {{ state.selectedModel().name }}.
            </p>
          </div>
        } @else if (state.docArtifact(); as doc) {
          <div class="h-full grid grid-cols-1 lg:grid-cols-[240px_1fr] overflow-hidden">
            <!-- Outline & AI Transform Tools -->
            <aside class="no-print border-r border-white/[0.06] bg-[#121318] p-4 overflow-y-auto space-y-5 hidden lg:block">
              <div>
                <div class="text-[11px] font-medium text-zinc-500 uppercase tracking-wider mb-2">
                  Document Stats
                </div>
                <div class="text-xs text-zinc-300 font-mono tabular-nums space-y-1">
                  <div>{{ wordCount() }} words</div>
                  <div>{{ readMinutes() }} min read</div>
                </div>
              </div>

              <div>
                <div class="text-[11px] font-medium text-zinc-500 uppercase tracking-wider mb-2">
                  Outline
                </div>
                <ul class="space-y-1.5 text-xs text-zinc-300">
                  @for (s of doc.sections; track $index; let i = $index) {
                    <li class="truncate">0{{ i + 1 }}. {{ s.heading }}</li>
                  }
                </ul>
              </div>

              <div class="pt-3 border-t border-white/[0.06] space-y-2">
                <div class="text-[11px] font-medium text-zinc-500 uppercase tracking-wider">
                  AI Rewrite Tools
                </div>
                @for (act of rewriteActions; track act.label) {
                  <button
                    type="button"
                    (click)="transformDoc(act.instruction)"
                    [disabled]="transforming()"
                    class="w-full text-left px-3 py-2 rounded-lg bg-[#191b23] hover:bg-[#222530] border border-white/[0.06] text-xs text-zinc-200 disabled:opacity-40 transition-colors"
                  >
                    {{ act.label }}
                  </button>
                }
                <button
                  type="button"
                  (click)="addSection()"
                  class="w-full text-left px-3 py-2 rounded-lg bg-[#191b23] hover:bg-[#222530] border border-white/[0.06] text-xs text-sky-300 transition-colors"
                >
                  + Add Blank Section
                </button>
              </div>
            </aside>

            <!-- Editable Reader Canvas -->
            <div class="overflow-y-auto p-4 md:p-8 bg-[#0e1015]">
              @if (audioUrl(); as src) {
                <div class="no-print max-w-3xl mx-auto mb-4">
                  <audio controls [src]="src" class="w-full h-9"></audio>
                </div>
              }

              <article class="print-only-container max-w-3xl mx-auto rounded-2xl bg-[#15171f] border border-white/[0.08] p-6 md:p-10 space-y-7">
                <header class="border-b border-white/[0.08] pb-5 space-y-2">
                  <input
                    type="text"
                    aria-label="Document Type"
                    [value]="doc.docType"
                    (input)="updateDocMeta('docType', $event)"
                    class="text-xs text-zinc-400 bg-transparent focus:outline-none focus:bg-white/[0.03] rounded px-1 -mx-1"
                  />
                  <input
                    type="text"
                    aria-label="Document Title"
                    [value]="doc.title"
                    (input)="updateDocMeta('title', $event)"
                    class="w-full font-display text-2xl md:text-3xl font-bold text-white tracking-tight bg-transparent focus:outline-none focus:bg-white/[0.03] rounded px-1 -mx-1"
                  />
                  <textarea
                    rows="2"
                    aria-label="Document Summary"
                    [value]="doc.summary"
                    (input)="updateDocMeta('summary', $event)"
                    class="w-full text-sm text-zinc-300 leading-relaxed bg-transparent resize-y focus:outline-none focus:bg-white/[0.03] rounded p-1 -m-1"
                  ></textarea>
                </header>

                @for (sec of doc.sections; track $index; let sIdx = $index) {
                  <section class="space-y-2">
                    <input
                      type="text"
                      [value]="sec.heading"
                      (input)="updateSectionHeading(sIdx, $event)"
                      class="w-full font-display text-lg font-semibold text-white bg-transparent focus:outline-none focus:bg-white/[0.03] rounded px-1 -mx-1"
                    />
                    <textarea
                      [rows]="calcRows(sec.content)"
                      [value]="sec.content"
                      (input)="updateSectionContent(sIdx, $event)"
                      class="w-full bg-transparent text-[14.5px] text-zinc-200 leading-relaxed resize-y focus:outline-none focus:bg-white/[0.02] rounded-lg p-1 -m-1"
                    ></textarea>
                  </section>
                }

                @if (doc.actionItems.length) {
                  <section class="pt-5 border-t border-white/[0.08] space-y-2">
                    <h3 class="font-display text-sm font-semibold text-emerald-300">Action Items</h3>
                    <ul class="list-disc pl-5 space-y-1.5 text-sm text-zinc-300">
                      @for (item of doc.actionItems; track $index; let aIdx = $index) {
                        <li>
                          <input
                            type="text"
                            [value]="item"
                            (input)="updateActionItem(aIdx, $event)"
                            class="w-full bg-transparent focus:outline-none focus:bg-white/[0.03] rounded px-1"
                          />
                        </li>
                      }
                    </ul>
                  </section>
                }
              </article>
            </div>
          </div>
        } @else {
          <div class="h-full flex flex-col items-center justify-center p-8 text-center">
            <div class="w-12 h-12 rounded-2xl bg-[#1a1c24] border border-white/[0.08] flex items-center justify-center mb-4">
              <mat-icon class="!text-[26px] !w-[26px] !h-[26px] leading-[26px] text-sky-400">
                article
              </mat-icon>
            </div>
            <h2 class="font-display text-xl font-semibold text-white">AI Docs &amp; Smart Editor</h2>
            <p class="text-sm text-zinc-400 max-w-md mt-1.5">
              Draft PRDs, specs, articles, and SOPs with live inline editing, custom AI rewrite prompts, Gemini voice narration, and Markdown/PDF export.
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
export class DocsStudioComponent {
  readonly state = inject(StudioStateService);
  private readonly api = inject(StudioApiService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly prompt = signal('');
  readonly loading = signal(false);
  readonly transforming = signal(false);
  readonly synthesizing = signal(false);
  readonly audioUrl = signal<string | null>(null);

  readonly wordCount = computed(() => {
    const doc = this.state.docArtifact();
    if (!doc) return 0;
    const text = [doc.title, doc.summary, ...doc.sections.map((s) => `${s.heading} ${s.content}`)].join(' ');
    return text.trim().split(/\s+/).filter(Boolean).length;
  });

  readonly readMinutes = computed(() => Math.max(1, Math.ceil(this.wordCount() / 200)));

  readonly rewriteActions = [
    {label: 'Polish & elevate clarity', instruction: 'Polish the prose for executive clarity and crisp flow.'},
    {label: 'Expand with deeper detail', instruction: 'Expand each section with concrete technical examples and detail.'},
    {label: 'Make concise & scannable', instruction: 'Condense each section by 35% while keeping all key insights.'},
  ];

  readonly samplePrompts = [
    'Write a Product Requirements Document (PRD) for an AI-assisted customer support triage system',
    'Write a developer onboarding handbook and API design guide for a modern TypeScript monorepo',
    'Draft a clear remote-work security & incident response Standard Operating Procedure (SOP)',
    'Write an in-depth editorial essay on human-centered design in voice and multimodal interfaces',
  ];

  calcRows(text: string): number {
    const lines = Math.ceil((text?.length || 120) / 78) + (text?.split('\n').length || 1) - 1;
    return Math.min(18, Math.max(3, lines));
  }

  onPromptInput(e: Event) {
    this.prompt.set((e.target as HTMLInputElement).value);
  }

  updateDocMeta(field: 'title' | 'docType' | 'summary', e: Event) {
    const val = (e.target as HTMLInputElement | HTMLTextAreaElement).value;
    this.state.docArtifact.update((doc) => (doc ? {...doc, [field]: val} : doc));
  }

  updateSectionHeading(idx: number, e: Event) {
    const val = (e.target as HTMLInputElement).value;
    this.state.docArtifact.update((doc) =>
      doc
        ? {
            ...doc,
            sections: doc.sections.map((s, i) => (i === idx ? {...s, heading: val} : s)),
          }
        : doc,
    );
  }

  updateSectionContent(idx: number, e: Event) {
    const val = (e.target as HTMLTextAreaElement).value;
    this.state.docArtifact.update((doc) =>
      doc
        ? {
            ...doc,
            sections: doc.sections.map((s, i) => (i === idx ? {...s, content: val} : s)),
          }
        : doc,
    );
  }

  updateActionItem(idx: number, e: Event) {
    const val = (e.target as HTMLInputElement).value;
    this.state.docArtifact.update((doc) =>
      doc
        ? {
            ...doc,
            actionItems: doc.actionItems.map((a, i) => (i === idx ? val : a)),
          }
        : doc,
    );
  }

  addSection() {
    this.state.docArtifact.update((doc) =>
      doc
        ? {
            ...doc,
            sections: [...doc.sections, {heading: 'New Section', content: 'Write content here...'}],
          }
        : doc,
    );
  }

  async quickGenerate(text: string) {
    this.prompt.set(text);
    await this.generateDoc();
  }

  async generateDoc() {
    const text = this.prompt().trim();
    if (!text || this.loading()) return;
    this.state.errorBanner.set(null);
    this.audioUrl.set(null);
    this.loading.set(true);
    try {
      const res = await this.api.generateDoc({
        prompt: text,
        modelProfile: this.state.selectedModel().backendProfile,
      });
      this.state.docArtifact.set(res);
      this.state.saveProject({
        mode: 'docs',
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

  async transformDoc(instruction: string) {
    const doc = this.state.docArtifact();
    if (!doc || !instruction.trim() || this.transforming()) return;
    this.transforming.set(true);
    this.state.errorBanner.set(null);
    try {
      const res = await this.api.transformDoc({
        doc,
        action: instruction.trim(),
        modelProfile: this.state.selectedModel().backendProfile,
      });
      this.state.docArtifact.set(res);
      this.prompt.set('');
    } catch (err) {
      this.state.errorBanner.set(extractApiError(err));
    } finally {
      this.transforming.set(false);
    }
  }

  exportMarkdown(doc: DocArtifact) {
    const md = `# ${doc.title}\n\n*${doc.docType}*\n\n${doc.summary}\n\n${doc.sections.map((s) => `## ${s.heading}\n\n${s.content}`).join('\n\n')}\n\n## Action Items\n${doc.actionItems.map((a) => `- ${a}`).join('\n')}\n`;
    const slug = (doc.title || 'document').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    downloadTextFile(`${slug}.md`, md, 'text/markdown');
  }

  printDoc() {
    if (this.isBrowser) window.print();
  }

  async listenDoc(doc: DocArtifact) {
    if (this.synthesizing()) return;
    this.synthesizing.set(true);
    try {
      const text = `${doc.title}. ${doc.summary} ${doc.sections[0]?.content ?? ''}`.slice(0, 1200);
      const res = await this.api.synthesizeSpeech({
        text,
        voiceName: this.state.selectedVoice(),
        style: this.state.selectedVoiceInfo().styleHint,
      });
      this.audioUrl.set(res.audioDataUrl);
    } catch (err) {
      this.state.errorBanner.set(extractApiError(err));
    } finally {
      this.synthesizing.set(false);
    }
  }
}
