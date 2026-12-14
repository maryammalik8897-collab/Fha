import {ChangeDetectionStrategy, Component, inject} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import {StudioStateService} from '../services/studio-state';
import {StudioMode} from '../models/studio.types';

interface NavItem {
  mode: StudioMode;
  label: string;
  icon: string;
}

@Component({
  selector: 'app-studio-sidebar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <aside
      class="no-print h-full flex flex-col bg-[#131417] border-r border-white/[0.07] transition-all duration-200 select-none shrink-0"
      [class.w-64]="state.sidebarOpen()"
      [class.w-[68px]]="!state.sidebarOpen()"
    >
      <!-- Brand Header -->
      <div class="flex items-center justify-between px-3.5 py-3.5 border-b border-white/[0.06]">
        @if (state.sidebarOpen()) {
          <button
            type="button"
            (click)="selectMode('hub')"
            class="flex items-center gap-2.5 text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded-lg px-1 py-0.5"
          >
            <svg class="w-6 h-6 shrink-0" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <defs>
                <linearGradient id="prismGrad" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stop-color="#38bdf8" />
                  <stop offset="50%" stop-color="#34d399" />
                  <stop offset="100%" stop-color="#818cf8" />
                </linearGradient>
              </defs>
              <path
                d="M16 3L28 24H4L16 3Z"
                stroke="url(#prismGrad)"
                stroke-width="2.4"
                stroke-linejoin="round"
                fill="url(#prismGrad)"
                fill-opacity="0.18"
              />
              <path d="M16 9L22 21H10L16 9Z" fill="url(#prismGrad)" fill-opacity="0.7" />
            </svg>
            <span class="font-display font-semibold text-[15px] tracking-tight text-white whitespace-nowrap">
              AI Studio.com
            </span>
          </button>
        }
        <button
          type="button"
          (click)="toggleSidebar()"
          [attr.aria-label]="state.sidebarOpen() ? 'Collapse sidebar' : 'Expand sidebar'"
          class="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.07] transition-colors shrink-0"
        >
          <mat-icon class="!text-[20px] !w-5 !h-5 leading-5">
            {{ state.sidebarOpen() ? 'menu_open' : 'menu' }}
          </mat-icon>
        </button>
      </div>

      <!-- Navigation Lists -->
      <div class="flex-1 overflow-y-auto px-2.5 py-3 space-y-5">
        <!-- Explore -->
        <div>
          @if (state.sidebarOpen()) {
            <div class="px-2.5 pb-1.5 text-[11px] font-medium tracking-wider text-zinc-500">
              Explore
            </div>
          }
          <nav class="space-y-0.5" aria-label="Explore navigation">
            @for (item of exploreItems; track item.mode) {
              <button
                type="button"
                (click)="selectMode(item.mode)"
                [title]="item.label"
                class="w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-[13.5px] font-medium transition-colors whitespace-nowrap"
                [class.bg-white/[0.09]]="state.activeMode() === item.mode"
                [class.text-white]="state.activeMode() === item.mode"
                [class.text-zinc-400]="state.activeMode() !== item.mode"
                [class.hover:text-zinc-100]="state.activeMode() !== item.mode"
                [class.hover:bg-white/[0.05]]="state.activeMode() !== item.mode"
                [class.justify-center]="!state.sidebarOpen()"
              >
                <mat-icon class="!text-[19px] !w-[19px] !h-[19px] leading-[19px] shrink-0">
                  {{ item.icon }}
                </mat-icon>
                @if (state.sidebarOpen()) {
                  <span class="truncate">{{ item.label }}</span>
                }
              </button>
            }
          </nav>
        </div>

        <!-- Build & Create Studios -->
        <div>
          @if (state.sidebarOpen()) {
            <div class="px-2.5 pb-1.5 text-[11px] font-medium tracking-wider text-zinc-500">
              Create
            </div>
          }
          <nav class="space-y-0.5" aria-label="Creative studios navigation">
            @for (item of studioItems; track item.mode) {
              <button
                type="button"
                (click)="selectMode(item.mode)"
                [title]="item.label"
                class="w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-[13.5px] font-medium transition-colors whitespace-nowrap"
                [class.bg-white/[0.09]]="state.activeMode() === item.mode"
                [class.text-white]="state.activeMode() === item.mode"
                [class.text-zinc-400]="state.activeMode() !== item.mode"
                [class.hover:text-zinc-100]="state.activeMode() !== item.mode"
                [class.hover:bg-white/[0.05]]="state.activeMode() !== item.mode"
                [class.justify-center]="!state.sidebarOpen()"
              >
                <mat-icon class="!text-[19px] !w-[19px] !h-[19px] leading-[19px] shrink-0">
                  {{ item.icon }}
                </mat-icon>
                @if (state.sidebarOpen()) {
                  <span class="truncate">{{ item.label }}</span>
                }
              </button>
            }
          </nav>
        </div>

        <!-- Library -->
        <div>
          @if (state.sidebarOpen()) {
            <div class="px-2.5 pb-1.5 text-[11px] font-medium tracking-wider text-zinc-500">
              Library
            </div>
          }
          <nav class="space-y-0.5" aria-label="Library navigation">
            @for (item of libraryItems; track item.mode) {
              <button
                type="button"
                (click)="selectMode(item.mode)"
                [title]="item.label"
                class="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-[13.5px] font-medium transition-colors whitespace-nowrap"
                [class.bg-white/[0.09]]="state.activeMode() === item.mode"
                [class.text-white]="state.activeMode() === item.mode"
                [class.text-zinc-400]="state.activeMode() !== item.mode"
                [class.hover:text-zinc-100]="state.activeMode() !== item.mode"
                [class.hover:bg-white/[0.05]]="state.activeMode() !== item.mode"
                [class.justify-center]="!state.sidebarOpen()"
              >
                <span class="flex items-center gap-3 min-w-0">
                  <mat-icon class="!text-[19px] !w-[19px] !h-[19px] leading-[19px] shrink-0">
                    {{ item.icon }}
                  </mat-icon>
                  @if (state.sidebarOpen()) {
                    <span class="truncate">{{ item.label }}</span>
                  }
                </span>
                @if (state.sidebarOpen() && item.mode === 'projects' && state.savedProjects().length > 0) {
                  <span class="text-[11px] font-mono tabular-nums text-zinc-400">
                    {{ state.savedProjects().length }}
                  </span>
                }
              </button>
            }
          </nav>
        </div>
      </div>

      <!-- Bottom Free Tier & Profile Footer -->
      @if (state.sidebarOpen()) {
        <div class="p-3 border-t border-white/[0.06] space-y-2.5">
          <div class="rounded-xl bg-[#191b22] border border-emerald-500/20 px-3 py-2.5">
            <div class="text-xs font-semibold text-emerald-300">
              All Gemini Models Free
            </div>
            <div class="text-[11.5px] text-zinc-400 mt-0.5 leading-snug">
              Chat, apps, vector art, video, PDF, slides, sheets, docs & all 5 voices.
            </div>
          </div>
          <div class="flex items-center gap-2.5 px-1.5 py-1">
            <div
              class="w-7 h-7 rounded-full bg-sky-500/20 border border-sky-400/30 flex items-center justify-center text-[11px] font-semibold text-sky-300 shrink-0"
            >
              PS
            </div>
            <div class="min-w-0">
              <div class="text-xs font-medium text-zinc-200 truncate">Workspace Creator</div>
              <div class="text-[11px] text-zinc-500 truncate">Free Tier · Error-Free</div>
            </div>
          </div>
        </div>
      }
    </aside>
  `,
})
export class StudioSidebarComponent {
  readonly state = inject(StudioStateService);

  readonly exploreItems: NavItem[] = [
    {mode: 'hub', label: 'New studio', icon: 'add'},
    {mode: 'chat', label: 'Playground', icon: 'forum'},
    {mode: 'history', label: 'History', icon: 'history'},
  ];

  readonly studioItems: NavItem[] = [
    {mode: 'app', label: 'App builder', icon: 'code'},
    {mode: 'image', label: 'Image studio', icon: 'image'},
    {mode: 'video', label: 'Video studio', icon: 'movie'},
    {mode: 'sound', label: 'Sound creator', icon: 'music_note'},
    {mode: 'voices', label: 'Voice studio', icon: 'graphic_eq'},
    {mode: 'pdf', label: 'PDF reports', icon: 'picture_as_pdf'},
    {mode: 'slides', label: 'Slides deck', icon: 'slideshow'},
    {mode: 'sheets', label: 'Sheets data', icon: 'table_chart'},
    {mode: 'docs', label: 'Docs writer', icon: 'article'},
  ];

  readonly libraryItems: NavItem[] = [
    {mode: 'projects', label: 'My projects', icon: 'folder_open'},
    {mode: 'gallery', label: 'Gallery', icon: 'grid_view'},
  ];

  toggleSidebar() {
    this.state.sidebarOpen.update((v) => !v);
  }

  selectMode(mode: StudioMode) {
    this.state.errorBanner.set(null);
    this.state.activeMode.set(mode);
  }
}
