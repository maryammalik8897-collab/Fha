import {ChangeDetectionStrategy, Component, computed, inject, signal} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import {DomSanitizer} from '@angular/platform-browser';
import {StudioApiService} from '../services/studio-api';
import {StudioStateService} from '../services/studio-state';
import {downloadTextFile, extractApiError} from '../utils/studio-helpers';

@Component({
  selector: 'app-builder-studio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="h-full flex flex-col">
      <!-- Top Prompt & Controls Bar -->
      <div class="px-4 md:px-6 py-3 border-b border-white/[0.06] bg-[#13151b] flex flex-wrap items-center justify-between gap-3">
        <div class="flex-1 min-w-[240px] flex items-center gap-2">
          <label
            class="cursor-pointer w-9 h-9 rounded-xl bg-[#1b1e27] hover:bg-[#232734] border border-white/[0.09] flex items-center justify-center text-zinc-300 shrink-0"
            title="Attach UI sketch or screenshot"
          >
            <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-[18px]">add_photo_alternate</mat-icon>
            <input type="file" accept="image/*" class="hidden" (change)="onAttachmentSelected($event)" />
          </label>
          @if (attachedImage(); as att) {
            <div class="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#222531] text-xs text-zinc-200 shrink-0">
              <span class="truncate max-w-[90px]">{{ att.name }}</span>
              <button type="button" (click)="attachedImage.set(null)" class="text-zinc-400 hover:text-white">
                <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-3.5">close</mat-icon>
              </button>
            </div>
          }
          <input
            type="text"
            [value]="prompt()"
            (input)="onPromptInput($event)"
            (keydown.enter)="generateApp()"
            [placeholder]="state.appArtifact() ? 'Describe an update or new feature to add...' : 'Describe any web app you want to build...'"
            class="flex-1 bg-[#1b1e27] border border-white/[0.09] rounded-xl px-3.5 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-sky-400/50"
          />
          <button
            type="button"
            (click)="generateApp()"
            [disabled]="loading() || !prompt().trim()"
            class="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-zinc-950 font-medium text-xs hover:bg-zinc-200 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">
              {{ loading() ? 'hourglass_top' : 'bolt' }}
            </mat-icon>
            <span>{{ loading() ? 'Building...' : state.appArtifact() ? 'Update App' : 'Build App' }}</span>
          </button>
        </div>

        @if (state.appArtifact(); as app) {
          <div class="flex items-center gap-2">
            <!-- View Mode Toggle -->
            <div class="flex items-center p-1 rounded-lg bg-[#1a1c24] border border-white/[0.07]">
              <button
                type="button"
                (click)="viewMode.set('preview')"
                class="px-2.5 py-1 rounded-md text-xs font-medium transition-colors"
                [class.bg-white/[0.12]]="viewMode() === 'preview'"
                [class.text-white]="viewMode() === 'preview'"
                [class.text-zinc-400]="viewMode() !== 'preview'"
              >
                Preview
              </button>
              <button
                type="button"
                (click)="viewMode.set('split')"
                class="hidden lg:inline-block px-2.5 py-1 rounded-md text-xs font-medium transition-colors"
                [class.bg-white/[0.12]]="viewMode() === 'split'"
                [class.text-white]="viewMode() === 'split'"
                [class.text-zinc-400]="viewMode() !== 'split'"
              >
                Split
              </button>
              <button
                type="button"
                (click)="viewMode.set('code')"
                class="px-2.5 py-1 rounded-md text-xs font-medium transition-colors"
                [class.bg-white/[0.12]]="viewMode() === 'code'"
                [class.text-white]="viewMode() === 'code'"
                [class.text-zinc-400]="viewMode() !== 'code'"
              >
                Code
              </button>
            </div>

            <!-- Viewport Width Toggle -->
            <div class="hidden sm:flex items-center p-1 rounded-lg bg-[#1a1c24] border border-white/[0.07]">
              <button
                type="button"
                (click)="deviceSize.set('desktop')"
                title="Desktop viewport"
                class="p-1 rounded-md transition-colors"
                [class.bg-white/[0.12]]="deviceSize() === 'desktop'"
                [class.text-white]="deviceSize() === 'desktop'"
                [class.text-zinc-400]="deviceSize() !== 'desktop'"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">desktop_windows</mat-icon>
              </button>
              <button
                type="button"
                (click)="deviceSize.set('mobile')"
                title="Mobile viewport"
                class="p-1 rounded-md transition-colors"
                [class.bg-white/[0.12]]="deviceSize() === 'mobile'"
                [class.text-white]="deviceSize() === 'mobile'"
                [class.text-zinc-400]="deviceSize() !== 'mobile'"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">smartphone</mat-icon>
              </button>
            </div>

            <button
              type="button"
              (click)="copyCode(app.htmlCode)"
              class="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1a1c24] hover:bg-[#232632] border border-white/[0.08] text-xs text-zinc-200 transition-colors whitespace-nowrap"
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px] leading-[15px]">
                {{ copied() ? 'check' : 'content_copy' }}
              </mat-icon>
              <span>{{ copied() ? 'Copied' : 'Copy HTML' }}</span>
            </button>

            <button
              type="button"
              (click)="downloadHtml(app.title, app.htmlCode)"
              class="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-xs text-emerald-200 transition-colors whitespace-nowrap"
            >
              <mat-icon class="!text-[15px] !w-[15px] !h-[15px] leading-[15px]">download</mat-icon>
              <span>Export HTML</span>
            </button>
          </div>
        }
      </div>

      <!-- Main Workspace -->
      <div class="flex-1 overflow-hidden flex flex-col">
        @if (loading()) {
          <div class="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <mat-icon class="!text-[34px] !w-[34px] !h-[34px] leading-[34px] animate-spin text-sky-400 mb-3">
              progress_activity
            </mat-icon>
            <div class="font-display text-lg font-semibold text-white">
              Engineering your application...
            </div>
            <p class="text-xs text-zinc-400 mt-1 max-w-md">
              {{ state.selectedModel().name }} is writing layout, styling, and interactive JavaScript logic.
            </p>
          </div>
        } @else if (state.appArtifact(); as app) {
          <div class="px-4 md:px-6 py-2 bg-[#111319] border-b border-white/[0.05] flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
            <div class="flex items-center gap-2 min-w-0">
              <span class="font-semibold text-zinc-100 truncate">{{ app.title }}</span>
              <span aria-hidden="true">·</span>
              <span class="truncate">{{ app.summary }}</span>
            </div>
            <div class="flex items-center gap-2 shrink-0 font-mono tabular-nums">
              <span>{{ app.modelUsed || state.selectedModel().name }}</span>
              @if (app.durationMs) {
                <span aria-hidden="true">·</span>
                <span>{{ (app.durationMs / 1000).toFixed(2) }}s</span>
              }
            </div>
          </div>

          <div class="flex-1 overflow-hidden grid" [class.lg:grid-cols-2]="viewMode() === 'split'" [class.grid-cols-1]="viewMode() !== 'split'">
            @if (viewMode() === 'preview' || viewMode() === 'split') {
              <div class="h-full bg-[#0b0c10] flex items-center justify-center p-3 overflow-auto">
                <iframe
                  title="Live App Preview"
                  [srcdoc]="safeSrcdoc()"
                  sandbox="allow-scripts allow-forms allow-modals"
                  class="bg-white rounded-xl border border-white/[0.1] shadow-xl transition-all duration-200 h-full"
                  [class.w-full]="deviceSize() === 'desktop'"
                  [class.w-[390px]]="deviceSize() === 'mobile'"
                ></iframe>
              </div>
            }

            @if (viewMode() === 'code' || viewMode() === 'split') {
              <div class="h-full bg-[#12141a] border-l border-white/[0.06] flex flex-col">
                <div class="px-3 py-1.5 text-[11px] text-zinc-400 border-b border-white/[0.06] flex items-center justify-between">
                  <span>Live HTML / CSS / JS Editor</span>
                  <span>Edits update preview automatically</span>
                </div>
                <textarea
                  aria-label="Editable application HTML code"
                  [value]="app.htmlCode"
                  (input)="onCodeInput($event)"
                  spellcheck="false"
                  class="flex-1 w-full bg-transparent p-4 text-xs font-mono text-sky-100/90 leading-relaxed resize-none focus:outline-none"
                ></textarea>
              </div>
            }
          </div>
        } @else {
          <div class="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <div class="w-12 h-12 rounded-2xl bg-[#1a1c24] border border-white/[0.08] flex items-center justify-center mb-4">
              <mat-icon class="!text-[26px] !w-[26px] !h-[26px] leading-[26px] text-emerald-400">
                code
              </mat-icon>
            </div>
            <h2 class="font-display text-xl font-semibold text-white">App Builder Studio</h2>
            <p class="text-sm text-zinc-400 max-w-md mt-1.5">
              Generate complete, interactive web apps, dashboards, calculators, or mini-games and test them live in an isolated sandbox.
            </p>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-6 max-w-xl w-full">
              @for (sample of samplePrompts; track sample) {
                <button
                  type="button"
                  (click)="quickBuild(sample)"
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
export class AppBuilderStudioComponent {
  readonly state = inject(StudioStateService);
  private readonly api = inject(StudioApiService);
  private readonly sanitizer = inject(DomSanitizer);

  readonly prompt = signal('');
  readonly loading = signal(false);
  readonly viewMode = signal<'preview' | 'split' | 'code'>('preview');
  readonly deviceSize = signal<'desktop' | 'mobile'>('desktop');
  readonly copied = signal(false);
  readonly attachedImage = signal<{name: string; mimeType: string; data: string} | null>(null);

  readonly safeSrcdoc = computed(() => {
    const code = this.state.appArtifact()?.htmlCode ?? '';
    return this.sanitizer.bypassSecurityTrustHtml(code);
  });

  readonly samplePrompts = [
    'Build an interactive Kanban project board with drag-free move buttons, priority filters, and local persistence.',
    'Build a personal finance compound interest & retirement simulator with live interactive sliders and visual SVG chart.',
    'Build a clean minimalist music drum machine & step sequencer using Web Audio API.',
    'Build an invoice & receipt generator with itemized rows, tax calculation, and print-ready layout.',
  ];

  onPromptInput(event: Event) {
    this.prompt.set((event.target as HTMLInputElement).value);
  }

  onCodeInput(event: Event) {
    const code = (event.target as HTMLTextAreaElement).value;
    this.state.appArtifact.update((app) => (app ? {...app, htmlCode: code} : app));
  }

  onAttachmentSelected(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      this.attachedImage.set({
        name: file.name,
        mimeType: file.type || 'image/png',
        data: base64,
      });
      input.value = '';
    };
    reader.readAsDataURL(file);
  }

  async quickBuild(text: string) {
    this.prompt.set(text);
    await this.generateApp();
  }

  async generateApp() {
    const text = this.prompt().trim();
    if (!text || this.loading()) return;

    this.state.errorBanner.set(null);
    this.loading.set(true);
    try {
      const existing = this.state.appArtifact()?.htmlCode;
      const att = this.attachedImage();
      const result = await this.api.buildApp({
        prompt: text,
        existingHtml: existing,
        modelProfile: this.state.selectedModel().backendProfile,
        attachments: att ? [{mimeType: att.mimeType, data: att.data}] : undefined,
      });
      this.state.appArtifact.set(result);
      this.state.saveProject({
        mode: 'app',
        title: result.title,
        prompt: text,
        modelUsed: result.modelUsed || this.state.selectedModel().name,
        payload: result,
      });
      this.prompt.set('');
      this.attachedImage.set(null);
    } catch (err) {
      this.state.errorBanner.set(extractApiError(err));
    } finally {
      this.loading.set(false);
    }
  }

  copyCode(code: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(code);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 1600);
    }
  }

  downloadHtml(title: string, htmlCode: string) {
    const slug = (title || 'prism-app').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    downloadTextFile(`${slug}.html`, htmlCode, 'text/html');
  }
}
