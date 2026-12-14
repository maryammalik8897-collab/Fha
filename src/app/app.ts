import {ChangeDetectionStrategy, Component, computed, inject, signal} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import {AppBuilderStudioComponent} from './components/app-builder-studio';
import {DocsStudioComponent} from './components/docs-studio';
import {ImageStudioComponent} from './components/image-studio';
import {ModelSelectorComponent} from './components/model-selector';
import {PdfStudioComponent} from './components/pdf-studio';
import {PlaygroundChatComponent} from './components/playground-chat';
import {SheetsStudioComponent} from './components/sheets-studio';
import {SlidesStudioComponent} from './components/slides-studio';
import {SoundStudioComponent} from './components/sound-studio';
import {StudioSidebarComponent} from './components/studio-sidebar';
import {VideoStudioComponent} from './components/video-studio';
import {VoiceStudioComponent} from './components/voice-studio';
import {AttachmentFile, GalleryTemplate, StudioMode} from './models/studio.types';
import {StudioApiService} from './services/studio-api';
import {StudioStateService} from './services/studio-state';
import {extractApiError} from './utils/studio-helpers';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatIconModule,
    StudioSidebarComponent,
    ModelSelectorComponent,
    PlaygroundChatComponent,
    AppBuilderStudioComponent,
    ImageStudioComponent,
    VideoStudioComponent,
    VoiceStudioComponent,
    PdfStudioComponent,
    SlidesStudioComponent,
    SheetsStudioComponent,
    DocsStudioComponent,
    SoundStudioComponent,
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  readonly state = inject(StudioStateService);
  private readonly api = inject(StudioApiService);

  readonly hubPrompt = signal('');
  readonly hubAttachments = signal<AttachmentFile[]>([]);
  readonly hubTab = signal<'templates' | 'projects'>('templates');
  readonly surprising = signal(false);
  readonly launching = signal(false);
  readonly hubListening = signal(false);

  private hubRecognition: {stop: () => void} | null = null;

  readonly quickModes: {
    mode: 'app' | 'image' | 'video' | 'voices' | 'sound' | 'pdf' | 'slides' | 'sheets' | 'docs';
    label: string;
    icon: string;
    colorClass: string;
  }[] = [
    {mode: 'app', label: 'Build web app', icon: 'code', colorClass: 'text-emerald-400'},
    {mode: 'image', label: 'Generate image', icon: 'image', colorClass: 'text-sky-400'},
    {mode: 'video', label: 'Create video', icon: 'movie', colorClass: 'text-indigo-400'},
    {mode: 'voices', label: 'All-voices audio', icon: 'graphic_eq', colorClass: 'text-cyan-400'},
    {mode: 'sound', label: 'Sound creator', icon: 'music_note', colorClass: 'text-emerald-300'},
    {mode: 'pdf', label: 'PDF report', icon: 'picture_as_pdf', colorClass: 'text-rose-400'},
    {mode: 'slides', label: 'Slides deck', icon: 'slideshow', colorClass: 'text-amber-400'},
    {mode: 'sheets', label: 'Sheets data', icon: 'table_chart', colorClass: 'text-emerald-400'},
    {mode: 'docs', label: 'Smart doc', icon: 'article', colorClass: 'text-sky-300'},
  ];

  readonly activeLabel = computed(() => {
    const map: Record<StudioMode, string> = {
      hub: 'New Studio',
      chat: 'Playground',
      app: 'App Builder',
      image: 'Image Studio',
      video: 'Video Studio',
      voices: 'Voice Studio',
      sound: 'Sound Creator',
      pdf: 'PDF Reports',
      slides: 'Slides Deck',
      sheets: 'Sheets Data',
      docs: 'Docs Writer',
      history: 'History',
      projects: 'My Projects',
      gallery: 'Gallery',
    };
    return map[this.state.activeMode()] ?? 'Workspace';
  });

  goHome() {
    this.state.errorBanner.set(null);
    this.state.activeMode.set('hub');
  }

  onHubPromptInput(e: Event) {
    this.hubPrompt.set((e.target as HTMLTextAreaElement).value);
  }

  onHubEnter(e: Event) {
    const ke = e as KeyboardEvent;
    if (!ke.shiftKey) {
      ke.preventDefault();
      this.launchFromHub();
    }
  }

  onHubModeChange(e: Event) {
    const val = (e.target as HTMLSelectElement).value as typeof this.state.hubTargetMode extends () => infer T
      ? T
      : never;
    this.state.hubTargetMode.set(val);
  }

  selectQuickMode(
    mode: 'app' | 'image' | 'video' | 'voices' | 'sound' | 'pdf' | 'slides' | 'sheets' | 'docs',
  ) {
    this.state.hubTargetMode.set(mode);
    if (!this.hubPrompt().trim()) {
      this.state.activeMode.set(mode);
    }
  }

  onHubFileSelected(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      this.hubAttachments.update((list) => [
        ...list,
        {
          name: file.name,
          mimeType: file.type || 'image/png',
          data: base64,
          previewUrl: result,
        },
      ]);
      input.value = '';
    };
    reader.readAsDataURL(file);
  }

  removeHubAttachment(idx: number) {
    this.hubAttachments.update((list) => list.filter((_, i) => i !== idx));
  }

  async surpriseMe() {
    if (this.surprising()) return;
    this.surprising.set(true);
    this.state.errorBanner.set(null);
    try {
      const res = await this.api.surprise(this.state.hubTargetMode());
      if (res.prompt) this.hubPrompt.set(res.prompt);
    } catch (err) {
      this.state.errorBanner.set(extractApiError(err));
    } finally {
      this.surprising.set(false);
    }
  }

  toggleHubVoice() {
    if (typeof window === 'undefined') return;
    if (this.hubListening() && this.hubRecognition) {
      this.hubRecognition.stop();
      this.hubListening.set(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: {results: ArrayLike<ArrayLike<{transcript: string}>>}) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: {results: ArrayLike<ArrayLike<{transcript: string}>>}) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };

    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechCtor) {
      this.state.activeMode.set('voices');
      return;
    }

    const rec = new SpeechCtor();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.onresult = (e) => {
      const transcript = e.results[0]?.[0]?.transcript ?? '';
      if (transcript) {
        this.hubPrompt.update((p) => (p ? `${p} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => this.hubListening.set(false);
    rec.onend = () => this.hubListening.set(false);
    this.hubRecognition = rec;
    this.hubListening.set(true);
    rec.start();
  }

  async runTemplate(tpl: GalleryTemplate) {
    this.state.hubTargetMode.set(tpl.mode);
    this.hubPrompt.set(tpl.prompt);
    await this.launchFromHub();
  }

  async launchFromHub() {
    const prompt = this.hubPrompt().trim();
    const target = this.state.hubTargetMode();
    if (!prompt || this.launching()) return;

    this.state.errorBanner.set(null);
    this.launching.set(true);
    const modelProfile = this.state.selectedModel().backendProfile;
    const attachments = this.hubAttachments();

    try {
      switch (target) {
        case 'chat': {
          this.state.activeMode.set('chat');
          const userMsg = {
            id: `msg_${Date.now()}_u`,
            role: 'user' as const,
            text: prompt,
            attachments,
            createdAt: new Date().toISOString(),
          };
          const updated = [...this.state.chatMessages(), userMsg];
          this.state.persistChat(updated);
          const res = await this.api.chat({
            history: [
              {
                role: 'user',
                text: prompt,
                attachments: attachments.map((a) => ({mimeType: a.mimeType, data: a.data})),
              },
            ],
            modelProfile,
          });
          this.state.persistChat([
            ...updated,
            {
              id: `msg_${Date.now()}_m`,
              role: 'model',
              text: res.text,
              sources: res.sources,
              modelUsed: res.modelUsed,
              durationMs: res.durationMs,
              createdAt: new Date().toISOString(),
            },
          ]);
          break;
        }
        case 'app': {
          const res = await this.api.buildApp({
            prompt,
            modelProfile,
            attachments: attachments.map((a) => ({mimeType: a.mimeType, data: a.data})),
          });
          this.state.appArtifact.set(res);
          this.state.saveProject({
            mode: 'app',
            title: res.title,
            prompt,
            modelUsed: res.modelUsed || this.state.selectedModel().name,
            payload: res,
          });
          this.state.activeMode.set('app');
          break;
        }
        case 'image': {
          const res = await this.api.generateImage({
            prompt,
            aspectRatio: '16:9',
            style: 'Editorial Vector Art',
            modelProfile,
          });
          this.state.imageArtifact.set(res);
          this.state.saveProject({
            mode: 'image',
            title: res.title,
            prompt,
            modelUsed: res.modelUsed || this.state.selectedModel().name,
            payload: res,
          });
          this.state.activeMode.set('image');
          break;
        }
        case 'video': {
          const res = await this.api.generateVideo({
            prompt,
            aspectRatio: '16:9',
            modelProfile,
          });
          this.state.videoArtifact.set(res);
          this.state.saveProject({
            mode: 'video',
            title: res.title,
            prompt,
            modelUsed: res.modelUsed || this.state.selectedModel().name,
            payload: res,
          });
          this.state.activeMode.set('video');
          break;
        }
        case 'pdf': {
          const res = await this.api.generatePdf({prompt, modelProfile});
          this.state.pdfArtifact.set(res);
          this.state.saveProject({
            mode: 'pdf',
            title: res.title,
            prompt,
            modelUsed: res.modelUsed || this.state.selectedModel().name,
            payload: res,
          });
          this.state.activeMode.set('pdf');
          break;
        }
        case 'slides': {
          const res = await this.api.generateSlides({prompt, slideCount: 7, modelProfile});
          this.state.slidesArtifact.set(res);
          this.state.saveProject({
            mode: 'slides',
            title: res.deckTitle,
            prompt,
            modelUsed: res.modelUsed || this.state.selectedModel().name,
            payload: res,
          });
          this.state.activeMode.set('slides');
          break;
        }
        case 'sheets': {
          const res = await this.api.generateSheets({prompt, modelProfile});
          this.state.sheetsArtifact.set(res);
          this.state.saveProject({
            mode: 'sheets',
            title: res.sheetTitle,
            prompt,
            modelUsed: res.modelUsed || this.state.selectedModel().name,
            payload: res,
          });
          this.state.activeMode.set('sheets');
          break;
        }
        case 'docs': {
          const res = await this.api.generateDoc({prompt, modelProfile});
          this.state.docArtifact.set(res);
          this.state.saveProject({
            mode: 'docs',
            title: res.title,
            prompt,
            modelUsed: res.modelUsed || this.state.selectedModel().name,
            payload: res,
          });
          this.state.activeMode.set('docs');
          break;
        }
        case 'voices': {
          this.state.activeMode.set('voices');
          break;
        }
        case 'sound': {
          const res = await this.api.generateSound({
            prompt,
            category: 'SFX',
            modelProfile,
          });
          this.state.soundArtifact.set(res);
          this.state.saveProject({
            mode: 'sound',
            title: res.title,
            prompt,
            modelUsed: res.modelUsed || this.state.selectedModel().name,
            payload: res,
          });
          this.state.activeMode.set('sound');
          break;
        }
      }
      this.hubPrompt.set('');
      this.hubAttachments.set([]);
    } catch (err) {
      this.state.errorBanner.set(extractApiError(err));
    } finally {
      this.launching.set(false);
    }
  }
}
