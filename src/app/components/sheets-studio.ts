import {ChangeDetectionStrategy, Component, computed, inject, signal} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import {StudioApiService} from '../services/studio-api';
import {StudioStateService} from '../services/studio-state';
import {
  downloadCsv,
  evaluateFormula,
  extractApiError,
  indexToColLetter,
} from '../utils/studio-helpers';

@Component({
  selector: 'app-sheets-studio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="h-full flex flex-col">
      <!-- Top Prompt Bar -->
      <div class="px-4 md:px-6 py-3 border-b border-white/[0.06] bg-[#13151b] flex flex-wrap items-center gap-3">
        <!-- Quick Doc Workspace Switcher -->
        <div class="flex items-center p-1 rounded-lg bg-[#191b23] border border-white/[0.07] shrink-0">
          <button type="button" (click)="state.activeMode.set('pdf')" class="px-2.5 py-1 rounded-md text-xs font-medium text-zinc-400 hover:text-white">PDF</button>
          <button type="button" (click)="state.activeMode.set('slides')" class="px-2.5 py-1 rounded-md text-xs font-medium text-zinc-400 hover:text-white">Slides</button>
          <button type="button" (click)="state.activeMode.set('sheets')" class="px-2.5 py-1 rounded-md text-xs font-medium bg-white/[0.12] text-white">Sheets</button>
          <button type="button" (click)="state.activeMode.set('docs')" class="px-2.5 py-1 rounded-md text-xs font-medium text-zinc-400 hover:text-white">Docs</button>
        </div>

        <input
          type="text"
          [value]="prompt()"
          (input)="onPromptInput($event)"
          (keydown.enter)="runPrompt(Boolean(state.sheetsArtifact()))"
          [placeholder]="state.sheetsArtifact() ? 'Describe an AI edit (e.g., Add a 10% tax column, add 3 more rows)...' : 'Describe a financial model, budget, inventory table, or KPI tracker...'"
          class="flex-1 min-w-[220px] bg-[#1b1e27] border border-white/[0.09] rounded-xl px-3.5 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-sky-400/50"
        />

        @if (state.sheetsArtifact()) {
          <button
            type="button"
            (click)="runPrompt(true)"
            [disabled]="loading() || !prompt().trim()"
            class="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-zinc-950 font-medium text-xs hover:bg-zinc-200 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">auto_fix_high</mat-icon>
            <span>{{ loading() ? 'Editing...' : 'Edit Sheet with AI' }}</span>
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
              {{ loading() ? 'hourglass_top' : 'table_chart' }}
            </mat-icon>
            <span>{{ loading() ? 'Modeling...' : 'Generate Sheet' }}</span>
          </button>
        }

        @if (state.sheetsArtifact(); as sheet) {
          <button
            type="button"
            (click)="addEmptyRow()"
            class="flex items-center gap-1 px-3 py-2 rounded-xl bg-[#1a1c24] hover:bg-[#232632] border border-white/[0.08] text-xs text-zinc-200 transition-colors whitespace-nowrap"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">add</mat-icon>
            <span>Row</span>
          </button>

          <button
            type="button"
            (click)="addEmptyColumn()"
            class="flex items-center gap-1 px-3 py-2 rounded-xl bg-[#1a1c24] hover:bg-[#232632] border border-white/[0.08] text-xs text-zinc-200 transition-colors whitespace-nowrap"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">add</mat-icon>
            <span>Column</span>
          </button>

          <button
            type="button"
            (click)="exportCsv(sheet)"
            class="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-xs font-medium text-emerald-200 transition-colors whitespace-nowrap"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">download</mat-icon>
            <span>Export CSV</span>
          </button>
        }
      </div>

      <!-- Main Grid Area -->
      <div class="flex-1 overflow-y-auto p-4 md:p-6">
        @if (loading()) {
          <div class="h-full min-h-[380px] flex flex-col items-center justify-center text-center">
            <mat-icon class="!text-[34px] !w-[34px] !h-[34px] leading-[34px] animate-spin text-emerald-400 mb-3">
              progress_activity
            </mat-icon>
            <div class="font-display text-lg font-semibold text-white">Updating live formula spreadsheet...</div>
            <p class="text-xs text-zinc-400 mt-1">
              Generating columns, rows, and SUM/AVERAGE formulas with {{ state.selectedModel().name }}.
            </p>
          </div>
        } @else if (state.sheetsArtifact(); as sheet) {
          <div class="max-w-6xl mx-auto space-y-5">
            <!-- Editable Header -->
            <div>
              <input
                type="text"
                aria-label="Spreadsheet Title"
                [value]="sheet.sheetTitle"
                (input)="updateSheetMeta('sheetTitle', $event)"
                class="w-full font-display text-xl font-semibold text-white bg-transparent focus:outline-none focus:bg-white/[0.03] rounded px-1 -mx-1"
              />
              <input
                type="text"
                aria-label="Spreadsheet Description"
                [value]="sheet.description"
                (input)="updateSheetMeta('description', $event)"
                class="w-full text-xs text-zinc-400 mt-0.5 bg-transparent focus:outline-none focus:bg-white/[0.03] rounded px-1 -mx-1"
              />
            </div>

            @if (sheet.summaryCards.length) {
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                @for (card of sheet.summaryCards; track card.label) {
                  <div class="rounded-xl bg-[#15171f] border border-white/[0.08] p-4">
                    <div class="text-xs text-zinc-400">{{ card.label }}</div>
                    <div class="font-mono text-xl font-semibold text-white tabular-nums mt-1">
                      {{ evalCell(card.formula) }}
                    </div>
                  </div>
                }
              </div>
            }

            <!-- Formula Bar -->
            <div class="flex items-center gap-2 rounded-xl bg-[#15171f] border border-white/[0.08] px-3 py-2">
              <span class="text-xs font-mono font-semibold text-emerald-400 px-1.5">
                fx {{ selectedCellRef() }}
              </span>
              <input
                type="text"
                [value]="selectedCellRaw()"
                (input)="updateSelectedCell($event)"
                placeholder="Click any cell to edit value or formula (e.g. =SUM(D2:D8) or =B2*C2)"
                class="flex-1 bg-transparent text-xs font-mono text-white placeholder-zinc-500 focus:outline-none"
              />
            </div>

            <!-- Interactive Data Grid -->
            <div class="rounded-xl border border-white/[0.08] overflow-x-auto bg-[#12141a]">
              <table class="w-full text-left border-collapse text-xs">
                <thead>
                  <tr class="bg-[#181a23] border-b border-white/[0.08]">
                    <th class="w-10 px-2.5 py-2.5 text-center font-mono text-zinc-500 border-r border-white/[0.06]">
                      #
                    </th>
                    @for (col of sheet.columns; track $index; let cIdx = $index) {
                      <th class="px-3 py-2 font-semibold text-zinc-200 border-r border-white/[0.06] whitespace-nowrap">
                        <div class="flex items-center gap-1.5">
                          <span class="font-mono text-zinc-500">{{ colLetter(cIdx) }}</span>
                          <input
                            type="text"
                            [value]="col.name"
                            (input)="updateColumnName(cIdx, $event)"
                            class="bg-transparent text-zinc-200 font-semibold focus:outline-none focus:bg-white/[0.05] rounded px-1 min-w-[80px]"
                          />
                        </div>
                      </th>
                    }
                    <th class="w-10 px-2 py-2.5 border-r border-white/[0.06]"></th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of sheet.rows; track $index; let rIdx = $index) {
                    <tr class="border-b border-white/[0.05] hover:bg-white/[0.03]">
                      <td class="px-2.5 py-2 text-center font-mono tabular-nums text-zinc-500 border-r border-white/[0.06] bg-[#151720]">
                        {{ rIdx + 2 }}
                      </td>
                      @for (cell of row; track $index; let cIdx = $index) {
                        <td
                          class="border-r border-white/[0.06] p-0 min-w-[110px]"
                          [class.ring-1]="selectedPos()?.row === rIdx && selectedPos()?.col === cIdx"
                          [class.ring-sky-400]="selectedPos()?.row === rIdx && selectedPos()?.col === cIdx"
                        >
                          <button
                            type="button"
                            (click)="selectCell(rIdx, cIdx)"
                            class="w-full h-full px-3 py-2 text-left font-mono tabular-nums transition-colors"
                            [class.text-emerald-300]="cell.startsWith('=')"
                            [class.text-zinc-200]="!cell.startsWith('=')"
                          >
                            {{ evalCell(cell) }}
                          </button>
                        </td>
                      }
                      <td class="px-2 py-1 text-center">
                        @if (sheet.rows.length > 1) {
                          <button
                            type="button"
                            (click)="removeRow(rIdx)"
                            title="Delete row"
                            aria-label="Delete row"
                            class="text-zinc-500 hover:text-rose-400 p-1"
                          >
                            <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-3.5">close</mat-icon>
                          </button>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        } @else {
          <div class="h-full min-h-[380px] flex flex-col items-center justify-center text-center">
            <div class="w-12 h-12 rounded-2xl bg-[#1a1c24] border border-white/[0.08] flex items-center justify-center mb-4">
              <mat-icon class="!text-[26px] !w-[26px] !h-[26px] leading-[26px] text-emerald-400">
                table_chart
              </mat-icon>
            </div>
            <h2 class="font-display text-xl font-semibold text-white">AI Sheets &amp; Live Formula Grid</h2>
            <p class="text-sm text-zinc-400 max-w-md mt-1.5">
              Create and edit spreadsheets with AI prompts, edit any cell or column live with formulas (=SUM, =AVERAGE, =B2*C2), and export CSV.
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
export class SheetsStudioComponent {
  readonly state = inject(StudioStateService);
  private readonly api = inject(StudioApiService);

  readonly prompt = signal('');
  readonly loading = signal(false);
  readonly selectedPos = signal<{row: number; col: number} | null>(null);

  Boolean = Boolean;

  readonly selectedCellRef = computed(() => {
    const pos = this.selectedPos();
    if (!pos) return '—';
    return `${indexToColLetter(pos.col)}${pos.row + 2}`;
  });

  readonly selectedCellRaw = computed(() => {
    const pos = this.selectedPos();
    const sheet = this.state.sheetsArtifact();
    if (!pos || !sheet) return '';
    return sheet.rows[pos.row]?.[pos.col] ?? '';
  });

  readonly samplePrompts = [
    'Monthly SaaS operating expenses, unit costs, and annual burn forecast with SUM and AVERAGE formulas',
    'E-commerce product catalog profit margin calculator with cost, price, units sold, and revenue formulas',
    'Personal monthly budget tracker comparing planned vs actual spending across 10 categories',
    'Engineering sprint capacity and story points velocity sheet across 8 team members',
  ];

  colLetter(idx: number) {
    return indexToColLetter(idx);
  }

  evalCell(raw: string): string {
    const rows = this.state.sheetsArtifact()?.rows ?? [];
    return evaluateFormula(raw, rows);
  }

  onPromptInput(e: Event) {
    this.prompt.set((e.target as HTMLInputElement).value);
  }

  updateSheetMeta(field: 'sheetTitle' | 'description', e: Event) {
    const val = (e.target as HTMLInputElement).value;
    this.state.sheetsArtifact.update((sheet) => (sheet ? {...sheet, [field]: val} : sheet));
  }

  updateColumnName(colIdx: number, e: Event) {
    const val = (e.target as HTMLInputElement).value;
    this.state.sheetsArtifact.update((sheet) =>
      sheet
        ? {
            ...sheet,
            columns: sheet.columns.map((c, i) => (i === colIdx ? {...c, name: val} : c)),
          }
        : sheet,
    );
  }

  selectCell(row: number, col: number) {
    this.selectedPos.set({row, col});
  }

  updateSelectedCell(e: Event) {
    const pos = this.selectedPos();
    const val = (e.target as HTMLInputElement).value;
    if (!pos) return;
    this.state.sheetsArtifact.update((sheet) => {
      if (!sheet) return sheet;
      const nextRows = sheet.rows.map((r, rIdx) =>
        rIdx === pos.row ? r.map((c, cIdx) => (cIdx === pos.col ? val : c)) : r,
      );
      return {...sheet, rows: nextRows};
    });
  }

  addEmptyRow() {
    this.state.sheetsArtifact.update((sheet) => {
      if (!sheet) return sheet;
      const empty = sheet.columns.map(() => '0');
      return {...sheet, rows: [...sheet.rows, empty]};
    });
  }

  addEmptyColumn() {
    this.state.sheetsArtifact.update((sheet) => {
      if (!sheet) return sheet;
      return {
        ...sheet,
        columns: [...sheet.columns, {name: `Column ${sheet.columns.length + 1}`, type: 'number'}],
        rows: sheet.rows.map((r) => [...r, '0']),
      };
    });
  }

  removeRow(rowIdx: number) {
    this.state.sheetsArtifact.update((sheet) =>
      sheet && sheet.rows.length > 1
        ? {...sheet, rows: sheet.rows.filter((_, i) => i !== rowIdx)}
        : sheet,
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
      const existingData = editExisting ? this.state.sheetsArtifact() ?? undefined : undefined;
      const res = await this.api.generateSheets({
        prompt: text,
        modelProfile: this.state.selectedModel().backendProfile,
        existingData,
      });
      this.selectedPos.set({row: 0, col: 0});
      this.state.sheetsArtifact.set(res);
      this.state.saveProject({
        mode: 'sheets',
        title: res.sheetTitle,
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

  exportCsv(sheet: {sheetTitle: string; columns: {name: string}[]; rows: string[][]}) {
    const headers = sheet.columns.map((c) => c.name);
    const evaluatedRows = sheet.rows.map((r) => r.map((cell) => evaluateFormula(cell, sheet.rows)));
    const slug = (sheet.sheetTitle || 'sheet').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    downloadCsv(`${slug}.csv`, headers, evaluatedRows);
  }
}
