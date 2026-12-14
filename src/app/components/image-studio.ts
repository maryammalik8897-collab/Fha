import {isPlatformBrowser} from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  PLATFORM_ID,
  effect,
  inject,
  signal,
} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import {DomSanitizer, SafeUrl} from '@angular/platform-browser';
import {StudioApiService} from '../services/studio-api';
import {StudioStateService} from '../services/studio-state';
import {downloadSvgAsPng, downloadTextFile, extractApiError} from '../utils/studio-helpers';

@Component({
  selector: 'app-image-studio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="h-full flex flex-col">
      <!-- Top Controls -->
      <div class="px-4 md:px-6 py-3 border-b border-white/[0.06] bg-[#13151b] flex flex-wrap items-center gap-2.5">
        <label
          class="cursor-pointer w-9 h-9 rounded-xl bg-[#1b1e27] hover:bg-[#232734] border border-white/[0.09] flex items-center justify-center text-zinc-300 shrink-0"
          title="Attach reference image"
        >
          <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-[18px]">add_photo_alternate</mat-icon>
          <input type="file" accept="image/*" class="hidden" (change)="onReferenceSelected($event)" />
        </label>

        @if (referenceImage(); as refImg) {
          <div class="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#222531] border border-white/[0.08] text-xs text-zinc-200">
            <span class="truncate max-w-[110px]">{{ refImg.name }}</span>
            <button type="button" (click)="referenceImage.set(null)" class="text-zinc-400 hover:text-white" aria-label="Remove reference image">
              <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-3.5">close</mat-icon>
            </button>
          </div>
        }

        <input
          type="text"
          [value]="prompt()"
          (input)="onPromptInput($event)"
          (keydown.enter)="generate(Boolean(state.imageArtifact()))"
          [placeholder]="state.imageArtifact() ? 'Describe an edit (e.g., Add golden sunset glow, add pine trees)...' : 'Describe an illustration, poster, brand icon, diagram, or scene...'"
          class="flex-1 min-w-[220px] bg-[#1b1e27] border border-white/[0.09] rounded-xl px-3.5 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-sky-400/50"
        />

        <select
          aria-label="Image aspect ratio"
          [value]="aspectRatio()"
          (change)="onRatioChange($event)"
          class="bg-[#1b1e27] border border-white/[0.09] rounded-xl px-3 py-2 text-xs text-zinc-200 focus:outline-none"
        >
          <option value="1:1">1:1 Square</option>
          <option value="16:9">16:9 Wide</option>
          <option value="4:3">4:3 Card</option>
          <option value="9:16">9:16 Portrait</option>
        </select>

        <select
          aria-label="Visual style"
          [value]="style()"
          (change)="onStyleChange($event)"
          class="bg-[#1b1e27] border border-white/[0.09] rounded-xl px-3 py-2 text-xs text-zinc-200 focus:outline-none"
        >
          @for (s of styles; track s) {
            <option [value]="s">{{ s }}</option>
          }
        </select>

        @if (state.imageArtifact()) {
          <button
            type="button"
            (click)="generate(true)"
            [disabled]="loading() || !prompt().trim()"
            class="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-zinc-950 font-medium text-xs hover:bg-zinc-200 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">auto_fix_high</mat-icon>
            <span>{{ loading() ? 'Editing...' : 'Edit Image with AI' }}</span>
          </button>
          <button
            type="button"
            (click)="generate(false)"
            [disabled]="loading() || !prompt().trim()"
            class="px-3 py-2 rounded-xl bg-[#1a1c24] hover:bg-[#232632] border border-white/[0.08] text-xs text-zinc-200 disabled:opacity-40 transition-colors"
          >
            New
          </button>
        } @else {
          <button
            type="button"
            (click)="generate(false)"
            [disabled]="loading() || !prompt().trim()"
            class="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-zinc-950 font-medium text-xs hover:bg-zinc-200 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">
              {{ loading() ? 'hourglass_top' : 'auto_fix_high' }}
            </mat-icon>
            <span>{{ loading() ? 'Rendering...' : 'Generate Image' }}</span>
          </button>
        }
      </div>

      <!-- Canvas Area -->
      <div class="flex-1 overflow-y-auto p-4 md:p-6">
        @if (loading()) {
          <div class="h-full min-h-[360px] flex flex-col items-center justify-center text-center">
            <mat-icon class="!text-[34px] !w-[34px] !h-[34px] leading-[34px] animate-spin text-sky-400 mb-3">
              progress_activity
            </mat-icon>
            <div class="font-display text-lg font-semibold text-white">
              Synthesizing high-resolution artwork...
            </div>
            <p class="text-xs text-zinc-400 mt-1">
              Generating layered gradients, lighting, and vector paths with {{ state.selectedModel().name }}.
            </p>
          </div>
        } @else if (state.imageArtifact(); as img) {
          <div class="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-6 items-start">
            <!-- Artwork Frame -->
            <div class="rounded-2xl bg-[#15171f] border border-white/[0.08] p-4 flex items-center justify-center min-h-[380px]">
              @if (svgPreviewUrl(); as url) {
                <img
                  [src]="url"
                  [alt]="img.title"
                  referrerpolicy="no-referrer"
                  class="max-h-[540px] w-auto max-w-full rounded-xl shadow-lg object-contain"
                />
              }
            </div>

            <!-- Inspector & Exports -->
            <div class="rounded-2xl bg-[#15171f] border border-white/[0.08] p-5 space-y-5">
              <div class="space-y-1.5">
                <div class="text-xs text-zinc-400">{{ img.style }}</div>
                <input
                  type="text"
                  aria-label="Image title"
                  [value]="img.title"
                  (input)="updateMeta('title', $event)"
                  class="w-full font-display text-lg font-semibold text-white bg-transparent focus:outline-none focus:bg-white/[0.04] rounded px-1 -mx-1"
                />
                <textarea
                  rows="2"
                  aria-label="Image caption"
                  [value]="img.caption"
                  (input)="updateMeta('caption', $event)"
                  class="w-full text-xs text-zinc-400 leading-relaxed bg-transparent resize-none focus:outline-none focus:bg-white/[0.04] rounded px-1 -mx-1"
                ></textarea>
              </div>

              <div class="text-xs text-zinc-400 flex items-center gap-2 font-mono tabular-nums">
                <span>{{ img.width }} × {{ img.height }} px</span>
                <span aria-hidden="true">·</span>
                <span>2x HD PNG Ready</span>
              </div>

              <div>
                <div class="text-xs font-medium text-zinc-300 mb-2">Live Color Palette (Click swatch to recolor)</div>
                <div class="grid grid-cols-2 gap-2">
                  @for (hex of img.palette; track $index; let pIdx = $index) {
                    <div class="flex items-center gap-1.5 p-1.5 rounded-lg bg-[#1c1f29] border border-white/[0.06]">
                      <input
                        type="color"
                        [value]="hex"
                        (input)="replacePaletteColor(pIdx, hex, $event)"
                        aria-label="Recolor artwork swatch"
                        class="w-5 h-5 rounded cursor-pointer bg-transparent border-0 p-0 shrink-0"
                      />
                      <button
                        type="button"
                        (click)="copyHex(hex)"
                        class="text-[11px] font-mono text-zinc-200 hover:text-white truncate text-left flex-1"
                      >
                        {{ copiedHex() === hex ? 'Copied' : hex }}
                      </button>
                    </div>
                  }
                </div>
              </div>

              <div class="pt-2 border-t border-white/[0.06] space-y-2">
                <button
                  type="button"
                  (click)="exportPng(img)"
                  class="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white text-zinc-950 font-medium text-xs hover:bg-zinc-200 transition-colors"
                >
                  <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">download</mat-icon>
                  <span>Download 2x HD PNG</span>
                </button>
                <button
                  type="button"
                  (click)="exportSvg(img)"
                  class="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1d202b] hover:bg-[#262a38] border border-white/[0.09] text-zinc-200 font-medium text-xs transition-colors"
                >
                  <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">code</mat-icon>
                  <span>Download Vector SVG</span>
                </button>
              </div>
            </div>
          </div>
        } @else {
          <div class="h-full min-h-[380px] flex flex-col items-center justify-center text-center">
            <div class="w-12 h-12 rounded-2xl bg-[#1a1c24] border border-white/[0.08] flex items-center justify-center mb-4">
              <mat-icon class="!text-[26px] !w-[26px] !h-[26px] leading-[26px] text-sky-400">
                image
              </mat-icon>
            </div>
            <h2 class="font-display text-xl font-semibold text-white">Free Vector & HD Image Studio</h2>
            <p class="text-sm text-zinc-400 max-w-md mt-1.5">
              Create crisp, scalable illustrations, product mockups, posters, and technical diagrams with instant 2x PNG and SVG downloads.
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
export class ImageStudioComponent implements OnDestroy {
  readonly state = inject(StudioStateService);
  private readonly api = inject(StudioApiService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly prompt = signal('');
  readonly aspectRatio = signal('16:9');
  readonly style = signal('Editorial Vector Art');
  readonly loading = signal(false);
  readonly copiedHex = signal<string | null>(null);
  readonly svgPreviewUrl = signal<SafeUrl | null>(null);
  readonly referenceImage = signal<{name: string; mimeType: string; data: string} | null>(null);

  Boolean = Boolean;

  private activeObjectUrl: string | null = null;

  readonly styles = [
    'Editorial Vector Art',
    'Isometric 3D Illustration',
    'Minimalist Geometric Poster',
    'Technical Architecture Diagram',
    'Modern Brand Emblem',
    'Atmospheric Landscape',
  ];

  readonly samplePrompts = [
    'Sunlit alpine observatory overlooking misty pine valleys at golden hour',
    'Isometric cutaway illustration of a solar-powered autonomous greenhouse',
    'Minimalist geometric Bauhaus poster of ocean waves and rising sun',
    'Clean technical architecture diagram of a global edge CDN network',
  ];

  constructor() {
    effect(() => {
      const artifact = this.state.imageArtifact();
      if (!this.isBrowser) return;
      this.revokeCurrentUrl();
      if (artifact?.svgMarkup) {
        const blob = new Blob([artifact.svgMarkup], {type: 'image/svg+xml;charset=utf-8'});
        const rawUrl = URL.createObjectURL(blob);
        this.activeObjectUrl = rawUrl;
        this.svgPreviewUrl.set(this.sanitizer.bypassSecurityTrustUrl(rawUrl));
      } else {
        this.svgPreviewUrl.set(null);
      }
    });
  }

  ngOnDestroy() {
    this.revokeCurrentUrl();
  }

  private revokeCurrentUrl() {
    if (this.activeObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }
  }

  onPromptInput(e: Event) {
    this.prompt.set((e.target as HTMLInputElement).value);
  }

  onRatioChange(e: Event) {
    this.aspectRatio.set((e.target as HTMLSelectElement).value);
  }

  onStyleChange(e: Event) {
    this.style.set((e.target as HTMLSelectElement).value);
  }

  onReferenceSelected(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      this.referenceImage.set({
        name: file.name,
        mimeType: file.type || 'image/png',
        data: base64,
      });
      input.value = '';
    };
    reader.readAsDataURL(file);
  }

  updateMeta(field: 'title' | 'caption', e: Event) {
    const val = (e.target as HTMLInputElement | HTMLTextAreaElement).value;
    this.state.imageArtifact.update((img) => (img ? {...img, [field]: val} : img));
  }

  replacePaletteColor(idx: number, oldHex: string, e: Event) {
    const newHex = (e.target as HTMLInputElement).value;
    this.state.imageArtifact.update((img) => {
      if (!img) return img;
      const nextPalette = img.palette.map((c, i) => (i === idx ? newHex : c));
      const nextSvg = img.svgMarkup.split(oldHex).join(newHex).split(oldHex.toUpperCase()).join(newHex);
      return {...img, palette: nextPalette, svgMarkup: nextSvg};
    });
  }

  async quickGenerate(text: string) {
    this.prompt.set(text);
    await this.generate(false);
  }

  async generate(editExisting = false) {
    const text = this.prompt().trim();
    if (!text || this.loading()) return;
    this.state.errorBanner.set(null);
    this.loading.set(true);
    try {
      const ref = this.referenceImage();
      const res = await this.api.generateImage({
        prompt: text,
        aspectRatio: this.aspectRatio(),
        style: this.style(),
        modelProfile: this.state.selectedModel().backendProfile,
        existingSvg: editExisting ? this.state.imageArtifact()?.svgMarkup : undefined,
        referenceImage: ref ? {mimeType: ref.mimeType, data: ref.data} : undefined,
      });
      this.state.imageArtifact.set(res);
      this.state.saveProject({
        mode: 'image',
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

  copyHex(hex: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(hex);
      this.copiedHex.set(hex);
      setTimeout(() => this.copiedHex.set(null), 1200);
    }
  }

  exportPng(img: {title: string; svgMarkup: string; width: number; height: number}) {
    const slug = (img.title || 'prism-image').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    downloadSvgAsPng(img.svgMarkup, img.width || 1024, img.height || 1024, `${slug}.png`);
  }

  exportSvg(img: {title: string; svgMarkup: string}) {
    const slug = (img.title || 'prism-image').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    downloadTextFile(`${slug}.svg`, img.svgMarkup, 'image/svg+xml');
  }
}
