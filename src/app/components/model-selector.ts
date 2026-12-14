import {ChangeDetectionStrategy, Component, inject, signal} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import {MODEL_OPTIONS, ModelOption} from '../models/studio.types';
import {StudioStateService} from '../services/studio-state';

@Component({
  selector: 'app-model-selector',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  host: {
    '(document:keydown.escape)': 'closeMenu()',
  },
  template: `
    <div class="relative">
      <button
        type="button"
        (click)="toggleMenu()"
        [attr.aria-expanded]="state.modelMenuOpen()"
        aria-haspopup="listbox"
        class="flex items-center justify-between gap-3 px-3.5 py-1.5 rounded-xl bg-[#1c1d22] hover:bg-[#23252c] border border-white/[0.1] text-[13px] font-medium text-zinc-100 transition-colors min-w-[230px] max-w-[300px]"
      >
        <span class="truncate">{{ state.selectedModel().name }}</span>
        <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-[18px] text-zinc-400 shrink-0">
          {{ state.modelMenuOpen() ? 'keyboard_arrow_up' : 'keyboard_arrow_down' }}
        </mat-icon>
      </button>

      @if (state.modelMenuOpen()) {
        <button
          type="button"
          aria-label="Close model menu"
          (click)="closeMenu()"
          class="fixed inset-0 z-30 bg-transparent cursor-default"
        ></button>

        <div
          role="listbox"
          aria-label="Select Gemini model"
          class="absolute right-0 mt-2 w-[360px] max-w-[calc(100vw-2rem)] z-40 rounded-xl bg-[#1b1c20] border border-white/[0.12] shadow-2xl py-1.5 overflow-visible"
        >
          @for (model of models; track model.id) {
            <div class="relative">
              <button
                type="button"
                role="option"
                [attr.aria-selected]="state.selectedModelId() === model.id"
                (mouseenter)="hoveredModel.set(model)"
                (mouseleave)="hoveredModel.set(null)"
                (click)="chooseModel(model)"
                class="w-full text-left px-3.5 py-2.5 flex items-start justify-between gap-3 transition-colors"
                [class.bg-white/[0.09]]="state.selectedModelId() === model.id"
                [class.hover:bg-white/[0.06]]="state.selectedModelId() !== model.id"
              >
                <div class="min-w-0">
                  <div class="text-[13.5px] font-semibold text-white leading-snug truncate flex items-center gap-2">
                    <span class="truncate">{{ model.name }}</span>
                    @if (model.isPaid) {
                      <span class="inline-flex items-center gap-1 text-[11px] font-medium text-sky-300 shrink-0">
                        <span class="w-1.5 h-1.5 rounded-full bg-sky-400"></span>
                        Paid
                      </span>
                    }
                  </div>
                  <div class="text-[11.5px] text-zinc-400 mt-0.5 truncate">
                    {{ model.subtitle }} · {{ model.tierLabel }}
                  </div>
                </div>
                @if (state.selectedModelId() === model.id) {
                  <mat-icon class="!text-[17px] !w-[17px] !h-[17px] leading-[17px] text-emerald-400 shrink-0 mt-0.5">
                    check
                  </mat-icon>
                }
              </button>

              @if (hoveredModel()?.id === model.id) {
                <div
                  class="hidden md:block absolute right-full mr-2 top-1/2 -translate-y-1/2 w-56 rounded-lg bg-[#24262d] border border-white/[0.12] px-3 py-2 text-xs text-zinc-200 shadow-xl pointer-events-none z-50"
                >
                  {{ model.tooltip }}
                </div>
              }
            </div>
          }
        </div>
      }
    </div>
  `,
})
export class ModelSelectorComponent {
  readonly state = inject(StudioStateService);
  readonly models = MODEL_OPTIONS;
  readonly hoveredModel = signal<ModelOption | null>(null);

  toggleMenu() {
    this.state.modelMenuOpen.update((v) => !v);
  }

  closeMenu() {
    this.state.modelMenuOpen.set(false);
    this.hoveredModel.set(null);
  }

  chooseModel(model: ModelOption) {
    this.state.selectedModelId.set(model.id);
    this.closeMenu();
  }
}
