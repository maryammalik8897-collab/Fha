import {Injectable, computed, inject, signal} from '@angular/core';
import {
  AppArtifact,
  ChatMessage,
  DocArtifact,
  GEMINI_VOICES,
  GalleryTemplate,
  ImageArtifact,
  MODEL_OPTIONS,
  ModelProfileId,
  PdfArtifact,
  SavedProject,
  SheetsArtifact,
  SlidesArtifact,
  SoundArtifact,
  StudioMode,
  VideoArtifact,
  VoiceOption,
} from '../models/studio.types';
import {PLATFORM_ID} from '@angular/core';
import {isPlatformBrowser} from '@angular/common';

const STORAGE_PROJECTS_KEY = 'prism_studio_projects_v1';
const STORAGE_CHAT_KEY = 'prism_studio_chat_v1';

@Injectable({providedIn: 'root'})
export class StudioStateService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  readonly activeMode = signal<StudioMode>('hub');
  readonly selectedModelId = signal<ModelProfileId>('hydrogen-default');
  readonly selectedVoice = signal<VoiceOption['id']>('Kore');
  readonly sidebarOpen = signal<boolean>(true);
  readonly modelMenuOpen = signal<boolean>(false);
  readonly isGenerating = signal<boolean>(false);
  readonly errorBanner = signal<string | null>(null);

  // Composer prompt & mode on hub
  readonly hubTargetMode = signal<
    'chat' | 'app' | 'image' | 'video' | 'pdf' | 'slides' | 'sheets' | 'docs' | 'voices' | 'sound'
  >('app');

  // Active artifacts per studio
  readonly chatMessages = signal<ChatMessage[]>([]);
  readonly appArtifact = signal<AppArtifact | null>(null);
  readonly imageArtifact = signal<ImageArtifact | null>(null);
  readonly videoArtifact = signal<VideoArtifact | null>(null);
  readonly pdfArtifact = signal<PdfArtifact | null>(null);
  readonly slidesArtifact = signal<SlidesArtifact | null>(null);
  readonly sheetsArtifact = signal<SheetsArtifact | null>(null);
  readonly docArtifact = signal<DocArtifact | null>(null);
  readonly soundArtifact = signal<SoundArtifact | null>(null);

  // Saved projects history
  readonly savedProjects = signal<SavedProject[]>([]);

  readonly selectedModel = computed(
    () => MODEL_OPTIONS.find((m) => m.id === this.selectedModelId()) ?? MODEL_OPTIONS[0],
  );

  readonly selectedVoiceInfo = computed(
    () => GEMINI_VOICES.find((v) => v.id === this.selectedVoice()) ?? GEMINI_VOICES[0],
  );

  readonly featuredTemplates: GalleryTemplate[] = [
    {
      id: 'tpl-app-synth',
      mode: 'app',
      title: 'Interactive Habit & Focus Timer App',
      subtitle: 'Pomodoro timer, task queue, and daily streak analytics',
      prompt:
        'Build a dark minimalist Pomodoro focus timer and daily habit tracker web app with customizable work/break intervals, task checklist, and session statistics.',
      tag: 'App Builder',
    },
    {
      id: 'tpl-img-orbit',
      mode: 'image',
      title: 'Orbital Observatory Vector Poster',
      subtitle: 'Layered geometric illustration with gradients and starfield',
      prompt:
        'A retro-modern orbital space observatory floating above a glowing blue crescent planet with subtle stars, clean geometric rings, and warm amber solar panels.',
      tag: 'Image Studio',
    },
    {
      id: 'tpl-vid-ocean',
      mode: 'video',
      title: 'Deep Ocean Bioluminescence Reel',
      subtitle: '5-scene animated motion sequence with narration',
      prompt:
        'Create a 5-scene cinematic explainer video exploring bioluminescent deep sea ecosystems from twilight waters down to glowing abyssal reefs.',
      tag: 'Video Studio',
    },
    {
      id: 'tpl-pdf-q4',
      mode: 'pdf',
      title: '2026 Renewable Microgrid Brief',
      subtitle: 'Executive A4 PDF report with metrics and comparison table',
      prompt:
        'Write an executive engineering PDF report analyzing solar + battery microgrid deployment costs, payback timelines, and resilience metrics for mid-size campuses.',
      tag: 'PDF Studio',
    },
    {
      id: 'tpl-slides-launch',
      mode: 'slides',
      title: 'Product Launch Keynote Deck',
      subtitle: '7-slide deck with metrics, comparison, and roadmap',
      prompt:
        'Design a 7-slide launch keynote deck for an AI-assisted sustainable architecture platform covering problem, market sizing, product pillars, pricing, and Q1-Q4 roadmap.',
      tag: 'Slides Deck',
    },
    {
      id: 'tpl-sheets-budget',
      mode: 'sheets',
      title: 'SaaS Monthly Budget & Runway Model',
      subtitle: 'Live formulas with SUM, AVERAGE, and margin calculations',
      prompt:
        'Create a 10-row startup monthly operating budget and revenue forecast spreadsheet with unit price, quantity, subtotal formulas, and total burn summary.',
      tag: 'Sheets Data',
    },
    {
      id: 'tpl-docs-prd',
      mode: 'docs',
      title: 'Mobile Checkout Redesign PRD',
      subtitle: 'Structured product requirements document with action items',
      prompt:
        'Draft a comprehensive Product Requirements Document (PRD) for redesigning a 1-tap mobile checkout flow with biometric confirmation and error recovery.',
      tag: 'Docs Writer',
    },
    {
      id: 'tpl-voice-podcast',
      mode: 'voices',
      title: 'Dual-Speaker Tech Briefing',
      subtitle: 'Multi-voice podcast synthesis with Kore & Puck',
      prompt:
        'How open-weight and ultra-fast multimodal models are transforming everyday creative software in 2026.',
      tag: 'Voice Studio',
    },
    {
      id: 'tpl-sound-synth',
      mode: 'sound',
      title: 'Cinematic Sci-Fi & Ambient Sound',
      subtitle: 'Multi-layer Web Audio synthesis with instant WAV download',
      prompt:
        'Cinematic sci-fi spaceship hyperdrive power-up sweep with sub-bass rumble and bright crystal chime',
      tag: 'Sound Creator',
    },
  ];

  constructor() {
    this.loadPersisted();
  }

  private loadPersisted() {
    if (!this.isBrowser) return;
    try {
      const rawProjects = localStorage.getItem(STORAGE_PROJECTS_KEY);
      if (rawProjects) {
        const parsed = JSON.parse(rawProjects) as SavedProject[];
        if (Array.isArray(parsed)) {
          this.savedProjects.set(parsed);
        }
      }
      const rawChat = localStorage.getItem(STORAGE_CHAT_KEY);
      if (rawChat) {
        const parsedChat = JSON.parse(rawChat) as ChatMessage[];
        if (Array.isArray(parsedChat)) {
          this.chatMessages.set(parsedChat);
        }
      }
    } catch {
      // Ignore corrupt local storage
    }
  }

  saveProject(project: Omit<SavedProject, 'id' | 'createdAt'>) {
    const entry: SavedProject = {
      ...project,
      id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
    };
    this.savedProjects.update((prev) => {
      const next = [entry, ...prev].slice(0, 40);
      if (this.isBrowser) {
        try {
          localStorage.setItem(STORAGE_PROJECTS_KEY, JSON.stringify(next));
        } catch {
          // Storage quota exceeded — trim older entries
          localStorage.setItem(STORAGE_PROJECTS_KEY, JSON.stringify(next.slice(0, 12)));
        }
      }
      return next;
    });
  }

  deleteProject(id: string) {
    this.savedProjects.update((prev) => {
      const next = prev.filter((p) => p.id !== id);
      if (this.isBrowser) {
        localStorage.setItem(STORAGE_PROJECTS_KEY, JSON.stringify(next));
      }
      return next;
    });
  }

  persistChat(messages: ChatMessage[]) {
    this.chatMessages.set(messages);
    if (this.isBrowser) {
      try {
        // Store text-only summary if attachments are large
        const compact = messages.slice(-30).map((m) => ({
          ...m,
          audioUrl: undefined,
          attachments: m.attachments?.map((a) => ({name: a.name, mimeType: a.mimeType, data: ''})),
        }));
        localStorage.setItem(STORAGE_CHAT_KEY, JSON.stringify(compact));
      } catch {
        // Ignore
      }
    }
  }

  clearChat() {
    this.chatMessages.set([]);
    if (this.isBrowser) {
      localStorage.removeItem(STORAGE_CHAT_KEY);
    }
  }

  openSavedProject(proj: SavedProject) {
    this.errorBanner.set(null);
    switch (proj.mode) {
      case 'app':
        this.appArtifact.set(proj.payload as AppArtifact);
        this.activeMode.set('app');
        break;
      case 'image':
        this.imageArtifact.set(proj.payload as ImageArtifact);
        this.activeMode.set('image');
        break;
      case 'video':
        this.videoArtifact.set(proj.payload as VideoArtifact);
        this.activeMode.set('video');
        break;
      case 'pdf':
        this.pdfArtifact.set(proj.payload as PdfArtifact);
        this.activeMode.set('pdf');
        break;
      case 'slides':
        this.slidesArtifact.set(proj.payload as SlidesArtifact);
        this.activeMode.set('slides');
        break;
      case 'sheets':
        this.sheetsArtifact.set(proj.payload as SheetsArtifact);
        this.activeMode.set('sheets');
        break;
      case 'docs':
        this.docArtifact.set(proj.payload as DocArtifact);
        this.activeMode.set('docs');
        break;
      case 'sound':
        this.soundArtifact.set(proj.payload as SoundArtifact);
        this.activeMode.set('sound');
        break;
      default:
        this.activeMode.set(proj.mode);
    }
  }
}
