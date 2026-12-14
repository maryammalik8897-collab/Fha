import {isPlatformBrowser} from '@angular/common';
import {ChangeDetectionStrategy, Component, PLATFORM_ID, inject, signal} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import {PdfArtifact} from '../models/studio.types';
import {StudioApiService} from '../services/studio-api';
import {StudioStateService} from '../services/studio-state';
import {downloadTextFile, extractApiError} from '../utils/studio-helpers';

@Component({
  selector: 'app-pdf-studio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="h-full flex flex-col">
      <!-- Document Workspace Switcher + Prompt Controls -->
      <div class="no-print px-4 md:px-6 py-3 border-b border-white/[0.06] bg-[#13151b] flex flex-wrap items-center gap-3">
        <!-- Quick Doc Workspace Switcher -->
        <div class="flex items-center p-1 rounded-lg bg-[#191b23] border border-white/[0.07] shrink-0">
          <button type="button" (click)="state.activeMode.set('pdf')" class="px-2.5 py-1 rounded-md text-xs font-medium bg-white/[0.12] text-white">PDF</button>
          <button type="button" (click)="state.activeMode.set('slides')" class="px-2.5 py-1 rounded-md text-xs font-medium text-zinc-400 hover:text-white">Slides</button>
          <button type="button" (click)="state.activeMode.set('sheets')" class="px-2.5 py-1 rounded-md text-xs font-medium text-zinc-400 hover:text-white">Sheets</button>
          <button type="button" (click)="state.activeMode.set('docs')" class="px-2.5 py-1 rounded-md text-xs font-medium text-zinc-400 hover:text-white">Docs</button>
        </div>

        <input
          type="text"
          [value]="prompt()"
          (input)="onPromptInput($event)"
          (keydown.enter)="runPrompt(Boolean(state.pdfArtifact()))"
          [placeholder]="state.pdfArtifact() ? 'Describe any AI edit (e.g., Add Q4 forecast table, make tone formal)...' : 'Describe a PDF report, research brief, or proposal...'"
          class="flex-1 min-w-[220px] bg-[#1b1e27] border border-white/[0.09] rounded-xl px-3.5 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-sky-400/50"
        />

        @if (state.pdfArtifact()) {
          <button
            type="button"
            (click)="runPrompt(true)"
            [disabled]="loading() || !prompt().trim()"
            class="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-zinc-950 font-medium text-xs hover:bg-zinc-200 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">auto_fix_high</mat-icon>
            <span>{{ loading() ? 'Editing...' : 'Edit PDF with AI' }}</span>
          </button>
          <button
            type="button"
            (click)="runPrompt(false)"
            [disabled]="loading() || !prompt().trim()"
            class="flex items-center gap-1 px-3 py-2 rounded-xl bg-[#1a1c24] hover:bg-[#232632] border border-white/[0.08] text-xs text-zinc-200 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            <span>New</span>
          </button>
        } @else {
          <button
            type="button"
            (click)="runPrompt(false)"
            [disabled]="loading() || !prompt().trim()"
            class="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-zinc-950 font-medium text-xs hover:bg-zinc-200 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">
              {{ loading() ? 'hourglass_top' : 'picture_as_pdf' }}
            </mat-icon>
            <span>{{ loading() ? 'Formatting PDF...' : 'Generate PDF' }}</span>
          </button>
        }

        @if (state.pdfArtifact(); as pdf) {
          <button
            type="button"
            (click)="listenSummary(pdf)"
            [disabled]="synthesizing()"
            class="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1a1c24] hover:bg-[#232632] border border-white/[0.08] text-xs text-zinc-200 transition-colors whitespace-nowrap"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">volume_up</mat-icon>
            <span>{{ synthesizing() ? 'Audio...' : 'Listen' }}</span>
          </button>

          <button
            type="button"
            (click)="exportHtml(pdf)"
            class="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1a1c24] hover:bg-[#232632] border border-white/[0.08] text-xs text-zinc-200 transition-colors whitespace-nowrap"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">code</mat-icon>
            <span>Export HTML</span>
          </button>

          <button
            type="button"
            (click)="printPdf()"
            class="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-xs font-medium text-emerald-200 transition-colors whitespace-nowrap"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">print</mat-icon>
            <span>Save / Print PDF</span>
          </button>
        }
      </div>

      <!-- Document Viewport -->
      <div class="flex-1 overflow-y-auto p-4 md:p-8 bg-[#0c0d11]">
        @if (audioUrl(); as src) {
          <div class="no-print max-w-[820px] mx-auto mb-4">
            <audio controls [src]="src" class="w-full h-9 rounded-lg"></audio>
          </div>
        }

        @if (loading()) {
          <div class="h-full min-h-[380px] flex flex-col items-center justify-center text-center">
            <mat-icon class="!text-[34px] !w-[34px] !h-[34px] leading-[34px] animate-spin text-sky-400 mb-3">
              progress_activity
            </mat-icon>
            <div class="font-display text-lg font-semibold text-white">
              Updating publication-grade PDF report...
            </div>
            <p class="text-xs text-zinc-400 mt-1">
              Structuring executive metrics, tables, and analysis with {{ state.selectedModel().name }}.
            </p>
          </div>
        } @else if (state.pdfArtifact(); as pdf) {
          <div class="no-print max-w-[820px] mx-auto mb-3 flex items-center justify-between text-xs text-zinc-400">
            <span>Click any heading, paragraph, or summary directly on the page to edit inline.</span>
            <button
              type="button"
              (click)="addSection()"
              class="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1a1c24] hover:bg-[#242834] text-zinc-200"
            >
              <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-3.5">add</mat-icon>
              <span>Add Section</span>
            </button>
          </div>

          <article class="print-only-container max-w-[820px] mx-auto bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-200 p-8 md:p-12 space-y-8">
            <!-- Editable Cover Header -->
            <header class="border-b border-slate-200 pb-6 space-y-2">
              <div class="text-xs font-medium text-slate-500 flex items-center gap-2">
                <span>{{ pdf.category }}</span>
                <span aria-hidden="true">·</span>
                <span>{{ pdf.date }}</span>
                <span aria-hidden="true">·</span>
                <span>{{ pdf.author }}</span>
              </div>
              <input
                type="text"
                aria-label="PDF Title"
                [value]="pdf.title"
                (input)="updateField('title', $event)"
                class="w-full font-display text-3xl font-bold text-slate-900 tracking-tight bg-transparent focus:outline-none focus:bg-slate-50 rounded px-1 -mx-1"
              />
              <input
                type="text"
                aria-label="PDF Subtitle"
                [value]="pdf.subtitle"
                (input)="updateField('subtitle', $event)"
                class="w-full text-base text-slate-600 bg-transparent focus:outline-none focus:bg-slate-50 rounded px-1 -mx-1"
              />
            </header>

            <!-- Editable Executive Summary -->
            <section class="space-y-2">
              <h2 class="font-display text-sm font-semibold uppercase tracking-wider text-slate-500">
                Executive Summary
              </h2>
              <textarea
                rows="3"
                aria-label="Executive Summary"
                [value]="pdf.executiveSummary"
                (input)="updateField('executiveSummary', $event)"
                class="w-full text-[15px] text-slate-700 leading-relaxed bg-transparent resize-y focus:outline-none focus:bg-slate-50 rounded p-1 -m-1"
              ></textarea>
            </section>

            <!-- Key Metrics Grid -->
            @if (pdf.metrics.length) {
              <section class="grid grid-cols-1 sm:grid-cols-3 gap-4">
                @for (m of pdf.metrics; track $index; let mIdx = $index) {
                  <div class="rounded-lg bg-slate-50 border border-slate-200 p-4">
                    <input
                      type="text"
                      [value]="m.label"
                      (input)="updateMetric(mIdx, 'label', $event)"
                      class="w-full text-xs text-slate-500 bg-transparent focus:outline-none"
                    />
                    <input
                      type="text"
                      [value]="m.value"
                      (input)="updateMetric(mIdx, 'value', $event)"
                      class="w-full font-display text-2xl font-bold text-slate-900 tabular-nums mt-1 bg-transparent focus:outline-none"
                    />
                    <input
                      type="text"
                      [value]="m.note"
                      (input)="updateMetric(mIdx, 'note', $event)"
                      class="w-full text-xs text-slate-600 mt-1 bg-transparent focus:outline-none"
                    />
                  </div>
                }
              </section>
            }

            <!-- Editable Report Sections -->
            @for (sec of pdf.sections; track $index; let idx = $index) {
              <section class="space-y-3 group">
                <div class="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    [value]="sec.heading"
                    (input)="updateSection(idx, 'heading', $event)"
                    class="flex-1 font-display text-lg font-bold text-slate-900 bg-transparent focus:outline-none focus:bg-slate-50 rounded px-1 -mx-1"
                  />
                  <button
                    type="button"
                    (click)="removeSection(idx)"
                    title="Remove section"
                    class="no-print opacity-0 group-hover:opacity-100 text-xs text-rose-500 hover:text-rose-700 px-2 py-0.5 transition-opacity"
                  >
                    Remove
                  </button>
                </div>
                <textarea
                  rows="4"
                  [value]="sec.body"
                  (input)="updateSection(idx, 'body', $event)"
                  class="w-full text-[14.5px] text-slate-700 leading-relaxed bg-transparent resize-y focus:outline-none focus:bg-slate-50 rounded p-1 -m-1"
                ></textarea>

                <div class="space-y-2">
                  @if (sec.bullets.length) {
                    <ul class="list-disc pl-5 space-y-1.5 text-[14px] text-slate-700">
                      @for (b of sec.bullets; track $index; let bIdx = $index) {
                        <li>
                          <input
                            type="text"
                            [value]="b"
                            (input)="updateBullet(idx, bIdx, $event)"
                            class="w-full bg-transparent focus:outline-none focus:bg-slate-50 rounded px-1"
                          />
                        </li>
                      }
                    </ul>
                  }
                  <button
                    type="button"
                    (click)="addBullet(idx)"
                    class="no-print text-xs text-slate-500 hover:text-slate-800"
                  >
                    + Add bullet
                  </button>
                </div>

                @if (sec.tableHeaders?.length && sec.tableRows?.length) {
                  <div class="overflow-x-auto pt-2">
                    <table class="w-full text-left border-collapse border border-slate-200 text-xs">
                      <thead>
                        <tr class="bg-slate-100">
                          @for (th of sec.tableHeaders; track $index) {
                            <th class="border border-slate-200 px-3 py-2 font-semibold text-slate-800">
                              {{ th }}
                            </th>
                          }
                        </tr>
                      </thead>
                      <tbody>
                        @for (row of sec.tableRows; track $index; let rIdx = $index) {
                          <tr class="even:bg-slate-50/60">
                            @for (cell of row; track $index; let cIdx = $index) {
                              <td class="border border-slate-200 p-1 text-slate-700 tabular-nums">
                                <input
                                  type="text"
                                  [value]="cell"
                                  (input)="updateTableCell(idx, rIdx, cIdx, $event)"
                                  class="w-full bg-transparent px-2 py-1 focus:outline-none focus:bg-slate-100 rounded"
                                />
                              </td>
                            }
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                }
              </section>
            }

            <!-- Editable Conclusion -->
            <footer class="pt-6 border-t border-slate-200 space-y-2">
              <h2 class="font-display text-base font-bold text-slate-900">Conclusion &amp; Next Steps</h2>
              <textarea
                rows="3"
                aria-label="Conclusion"
                [value]="pdf.conclusion"
                (input)="updateField('conclusion', $event)"
                class="w-full text-[14.5px] text-slate-700 leading-relaxed bg-transparent resize-y focus:outline-none focus:bg-slate-50 rounded p-1 -m-1"
              ></textarea>
            </footer>
          </article>
        } @else {
          <div class="h-full min-h-[380px] flex flex-col items-center justify-center text-center">
            <div class="w-12 h-12 rounded-2xl bg-[#1a1c24] border border-white/[0.08] flex items-center justify-center mb-4">
              <mat-icon class="!text-[26px] !w-[26px] !h-[26px] leading-[26px] text-rose-400">
                picture_as_pdf
              </mat-icon>
            </div>
            <h2 class="font-display text-xl font-semibold text-white">PDF Document Studio</h2>
            <p class="text-sm text-zinc-400 max-w-md mt-1.5">
              Create and edit paginated A4 PDF reports with AI prompts or click anywhere on the document to edit text inline, then export as PDF or HTML.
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
export class PdfStudioComponent {
  readonly state = inject(StudioStateService);
  private readonly api = inject(StudioApiService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly prompt = signal('');
  readonly loading = signal(false);
  readonly synthesizing = signal(false);
  readonly audioUrl = signal<string | null>(null);

  readonly samplePrompts = [
    'Q4 2026 Cloud Infrastructure Cost Optimization & FinOps Audit Report with savings breakdown table',
    'Clinical Telehealth Expansion Feasibility Brief with patient adoption metrics and compliance checklist',
    'Annual Renewable Solar Microgrid Investment Proposal for a 500-employee campus',
    'Modern Cybersecurity Zero-Trust Migration Whitepaper with phase timeline table',
  ];

  Boolean = Boolean;

  onPromptInput(e: Event) {
    this.prompt.set((e.target as HTMLInputElement).value);
  }

  updateField(field: 'title' | 'subtitle' | 'executiveSummary' | 'conclusion', e: Event) {
    const val = (e.target as HTMLInputElement | HTMLTextAreaElement).value;
    this.state.pdfArtifact.update((pdf) => (pdf ? {...pdf, [field]: val} : pdf));
  }

  updateMetric(idx: number, field: 'label' | 'value' | 'note', e: Event) {
    const val = (e.target as HTMLInputElement).value;
    this.state.pdfArtifact.update((pdf) =>
      pdf
        ? {
            ...pdf,
            metrics: pdf.metrics.map((m, i) => (i === idx ? {...m, [field]: val} : m)),
          }
        : pdf,
    );
  }

  updateSection(idx: number, field: 'heading' | 'body', e: Event) {
    const val = (e.target as HTMLInputElement | HTMLTextAreaElement).value;
    this.state.pdfArtifact.update((pdf) =>
      pdf
        ? {
            ...pdf,
            sections: pdf.sections.map((s, i) => (i === idx ? {...s, [field]: val} : s)),
          }
        : pdf,
    );
  }

  updateBullet(secIdx: number, bulletIdx: number, e: Event) {
    const val = (e.target as HTMLInputElement).value;
    this.state.pdfArtifact.update((pdf) =>
      pdf
        ? {
            ...pdf,
            sections: pdf.sections.map((s, i) =>
              i === secIdx
                ? {...s, bullets: s.bullets.map((b, bi) => (bi === bulletIdx ? val : b))}
                : s,
            ),
          }
        : pdf,
    );
  }

  addBullet(secIdx: number) {
    this.state.pdfArtifact.update((pdf) =>
      pdf
        ? {
            ...pdf,
            sections: pdf.sections.map((s, i) =>
              i === secIdx ? {...s, bullets: [...s.bullets, 'New bullet point']} : s,
            ),
          }
        : pdf,
    );
  }

  updateTableCell(secIdx: number, rowIdx: number, colIdx: number, e: Event) {
    const val = (e.target as HTMLInputElement).value;
    this.state.pdfArtifact.update((pdf) =>
      pdf
        ? {
            ...pdf,
            sections: pdf.sections.map((s, i) =>
              i === secIdx && s.tableRows
                ? {
                    ...s,
                    tableRows: s.tableRows.map((r, ri) =>
                      ri === rowIdx ? r.map((c, ci) => (ci === colIdx ? val : c)) : r,
                    ),
                  }
                : s,
            ),
          }
        : pdf,
    );
  }

  addSection() {
    this.state.pdfArtifact.update((pdf) =>
      pdf
        ? {
            ...pdf,
            sections: [
              ...pdf.sections,
              {heading: 'New Section', body: 'Add section details here...', bullets: ['Key point']},
            ],
          }
        : pdf,
    );
  }

  removeSection(idx: number) {
    this.state.pdfArtifact.update((pdf) =>
      pdf ? {...pdf, sections: pdf.sections.filter((_, i) => i !== idx)} : pdf,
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
    this.audioUrl.set(null);
    this.loading.set(true);
    try {
      const existingData = editExisting ? this.state.pdfArtifact() ?? undefined : undefined;
      const res = await this.api.generatePdf({
        prompt: text,
        modelProfile: this.state.selectedModel().backendProfile,
        existingData,
      });
      this.state.pdfArtifact.set(res);
      this.state.saveProject({
        mode: 'pdf',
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

  printPdf() {
    if (this.isBrowser) {
      window.print();
    }
  }

  exportHtml(pdf: PdfArtifact) {
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${pdf.title}</title>
<style>body{font-family:system-ui,sans-serif;max-width:800px;margin:40px auto;padding:0 24px;color:#0f172a;line-height:1.6}
table{width:100%;border-collapse:collapse;margin:16px 0}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left}th{background:#f1f5f9}</style>
</head><body><h1>${pdf.title}</h1><p><em>${pdf.subtitle}</em></p>
<p>${pdf.executiveSummary}</p>
${pdf.sections.map((s) => `<h2>${s.heading}</h2><p>${s.body}</p><ul>${s.bullets.map((b) => `<li>${b}</li>`).join('')}</ul>`).join('')}
<h3>Conclusion</h3><p>${pdf.conclusion}</p></body></html>`;
    const slug = (pdf.title || 'report').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    downloadTextFile(`${slug}.html`, html, 'text/html');
  }

  async listenSummary(pdf: PdfArtifact) {
    if (this.synthesizing()) return;
    this.synthesizing.set(true);
    try {
      const res = await this.api.synthesizeSpeech({
        text: `${pdf.title}. ${pdf.executiveSummary}`,
        voiceName: this.state.selectedVoice(),
        style: 'Executive briefing narrator',
      });
      this.audioUrl.set(res.audioDataUrl);
    } catch (err) {
      this.state.errorBanner.set(extractApiError(err));
    } finally {
      this.synthesizing.set(false);
    }
  }
}
