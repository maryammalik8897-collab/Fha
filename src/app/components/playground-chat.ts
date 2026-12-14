import {ChangeDetectionStrategy, Component, inject, signal} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import {AttachmentFile, ChatMessage, GEMINI_VOICES} from '../models/studio.types';
import {StudioApiService} from '../services/studio-api';
import {StudioStateService} from '../services/studio-state';
import {extractApiError, parseMarkdownBlocks} from '../utils/studio-helpers';

@Component({
  selector: 'app-playground-chat',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="h-full flex flex-col max-w-4xl mx-auto w-full px-4 md:px-6">
      <!-- Toolbar -->
      <div class="flex flex-wrap items-center justify-between gap-3 py-3 border-b border-white/[0.06]">
        <div class="flex items-center gap-3">
          <button
            type="button"
            (click)="useWebSearch.set(!useWebSearch())"
            class="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap"
            [class.bg-sky-500/15]="useWebSearch()"
            [class.border-sky-400/40]="useWebSearch()"
            [class.text-sky-200]="useWebSearch()"
            [class.bg-[#1a1c23]]="!useWebSearch()"
            [class.border-white/[0.08]]="!useWebSearch()"
            [class.text-zinc-300]="!useWebSearch()"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">travel_explore</mat-icon>
            <span>Web Search {{ useWebSearch() ? 'On' : 'Off' }}</span>
          </button>

          <div class="flex items-center gap-1.5 text-xs text-zinc-400">
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">record_voice_over</mat-icon>
            <label for="chatVoiceSelect" class="sr-only">Speech Voice</label>
            <select
              id="chatVoiceSelect"
              [value]="state.selectedVoice()"
              (change)="onVoiceChange($event)"
              class="bg-[#1a1c23] border border-white/[0.08] rounded-lg px-2.5 py-1 text-xs text-zinc-200 focus:outline-none focus:border-sky-400/50"
            >
              @for (v of voices; track v.id) {
                <option [value]="v.id">{{ v.name }} Voice</option>
              }
            </select>
          </div>
        </div>

        @if (state.chatMessages().length > 0) {
          <button
            type="button"
            (click)="clearChat()"
            class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors whitespace-nowrap"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">delete_sweep</mat-icon>
            <span>Clear chat</span>
          </button>
        }
      </div>

      <!-- Messages Viewport -->
      <div class="flex-1 overflow-y-auto py-5 space-y-6">
        @if (state.chatMessages().length === 0) {
          <div class="h-full flex flex-col items-center justify-center text-center py-12 px-4">
            <div class="w-12 h-12 rounded-2xl bg-[#1a1c24] border border-white/[0.08] flex items-center justify-center mb-4">
              <mat-icon class="!text-[26px] !w-[26px] !h-[26px] leading-[26px] text-sky-400">
                forum
              </mat-icon>
            </div>
            <h2 class="font-display text-xl font-semibold text-white">
              Smart Multimodal Playground
            </h2>
            <p class="text-sm text-zinc-400 max-w-md mt-1.5 leading-relaxed">
              Ask complex questions, analyze uploaded images, enable live Web Search grounding, and hear any answer read aloud with all 5 Gemini voices.
            </p>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-6 w-full max-w-xl">
              @for (starter of starterPrompts; track starter) {
                <button
                  type="button"
                  (click)="sendText(starter)"
                  class="text-left px-3.5 py-2.5 rounded-xl bg-[#171920] hover:bg-[#1e212b] border border-white/[0.07] text-xs text-zinc-300 transition-colors"
                >
                  {{ starter }}
                </button>
              }
            </div>
          </div>
        } @else {
          @for (msg of state.chatMessages(); track msg.id) {
            <div class="flex flex-col" [class.items-end]="msg.role === 'user'">
              @if (msg.role === 'user') {
                <div class="max-w-[85%] rounded-2xl bg-[#222530] border border-white/[0.08] px-4 py-3 text-sm text-zinc-100 space-y-2">
                  @if (msg.attachments?.length) {
                    <div class="flex flex-wrap gap-2">
                      @for (att of msg.attachments; track att.name) {
                        @if (att.previewUrl) {
                          <img
                            [src]="att.previewUrl"
                            [alt]="att.name"
                            referrerpolicy="no-referrer"
                            class="w-24 h-24 object-cover rounded-lg border border-white/10"
                          />
                        } @else {
                          <div class="text-xs font-mono text-zinc-300 bg-black/30 px-2.5 py-1 rounded">
                            {{ att.name }}
                          </div>
                        }
                      }
                    </div>
                  }
                  <div class="whitespace-pre-wrap leading-relaxed">{{ msg.text }}</div>
                </div>
              } @else {
                <div class="w-full max-w-3xl space-y-3">
                  <div class="flex items-center justify-between gap-2 text-xs text-zinc-400">
                    <div class="flex items-center gap-2">
                      <span class="font-medium text-zinc-200">
                        {{ msg.modelUsed || 'Gemini 4 Hydrogen' }}
                      </span>
                      @if (msg.durationMs) {
                        <span aria-hidden="true">·</span>
                        <span class="font-mono tabular-nums">{{ (msg.durationMs / 1000).toFixed(2) }}s</span>
                      }
                    </div>
                    <div class="flex items-center gap-1.5">
                      <button
                        type="button"
                        (click)="readAloud(msg)"
                        [disabled]="speakingMessageId() === msg.id"
                        class="flex items-center gap-1 px-2 py-1 rounded-md hover:bg-white/[0.07] text-zinc-400 hover:text-white transition-colors"
                      >
                        <mat-icon class="!text-[15px] !w-[15px] !h-[15px] leading-[15px]">
                          {{ speakingMessageId() === msg.id ? 'hourglass_top' : 'volume_up' }}
                        </mat-icon>
                        <span>{{ speakingMessageId() === msg.id ? 'Synthesizing...' : 'Listen' }}</span>
                      </button>
                      <button
                        type="button"
                        (click)="copyText(msg.text, msg.id)"
                        class="flex items-center gap-1 px-2 py-1 rounded-md hover:bg-white/[0.07] text-zinc-400 hover:text-white transition-colors"
                      >
                        <mat-icon class="!text-[15px] !w-[15px] !h-[15px] leading-[15px]">
                          {{ copiedId() === msg.id ? 'check' : 'content_copy' }}
                        </mat-icon>
                        <span>{{ copiedId() === msg.id ? 'Copied' : 'Copy' }}</span>
                      </button>
                    </div>
                  </div>

                  @if (msg.audioUrl) {
                    <audio controls [src]="msg.audioUrl" class="w-full h-9 rounded-lg"></audio>
                  }

                  <div class="space-y-3 text-[14.5px] text-zinc-200 leading-relaxed">
                    @for (block of parseBlocks(msg.text); track $index) {
                      @if (block.type === 'heading') {
                        <h3 class="font-display font-semibold text-white pt-1"
                            [class.text-lg]="block.level === 1"
                            [class.text-base]="block.level !== 1">
                          {{ block.text }}
                        </h3>
                      } @else if (block.type === 'paragraph') {
                        <p class="text-zinc-200">{{ block.text }}</p>
                      } @else if (block.type === 'list') {
                        <ul class="list-disc pl-5 space-y-1 text-zinc-300">
                          @for (item of block.items; track $index) {
                            <li>{{ item }}</li>
                          }
                        </ul>
                      } @else if (block.type === 'code') {
                        <div class="rounded-xl bg-[#15171e] border border-white/[0.08] overflow-hidden">
                          <div class="flex items-center justify-between px-3 py-1.5 border-b border-white/[0.06] text-[11px] font-mono text-zinc-400">
                            <span>{{ block.language }}</span>
                            <button
                              type="button"
                              (click)="copyText(block.text || '', msg.id + $index)"
                              class="hover:text-white transition-colors"
                            >
                              Copy code
                            </button>
                          </div>
                          <pre class="p-3.5 overflow-x-auto text-xs font-mono text-sky-100 leading-relaxed"><code>{{ block.text }}</code></pre>
                        </div>
                      }
                    }
                  </div>

                  @if (msg.sources?.length) {
                    <div class="pt-2 border-t border-white/[0.06]">
                      <div class="text-[11px] font-medium text-zinc-400 mb-1.5">Web Sources</div>
                      <div class="flex flex-wrap gap-x-4 gap-y-1">
                        @for (src of msg.sources; track src.uri) {
                          <a
                            [href]="src.uri"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="text-xs text-sky-400 hover:text-sky-300 underline underline-offset-2 truncate max-w-xs"
                          >
                            {{ src.title }}
                          </a>
                        }
                      </div>
                    </div>
                  }
                </div>
              }
            </div>
          }
        }

        @if (sending()) {
          <div class="flex items-center gap-2.5 text-sm text-zinc-400">
            <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-[18px] animate-spin text-sky-400">
              progress_activity
            </mat-icon>
            <span>Thinking with {{ state.selectedModel().name }}...</span>
          </div>
        }
      </div>

      <!-- Prompt Input Dock -->
      <div class="pb-4 pt-2">
        @if (pendingAttachments().length > 0) {
          <div class="flex flex-wrap gap-2 mb-2">
            @for (att of pendingAttachments(); track att.name; let i = $index) {
              <div class="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#1b1d25] border border-white/10 text-xs text-zinc-200">
                <span class="truncate max-w-[160px]">{{ att.name }}</span>
                <button type="button" (click)="removeAttachment(i)" class="text-zinc-400 hover:text-white">
                  <mat-icon class="!text-[14px] !w-3.5 !h-3.5 leading-3.5">close</mat-icon>
                </button>
              </div>
            }
          </div>
        }

        <div class="rounded-2xl bg-[#181a21] border border-white/[0.1] p-3 focus-within:border-sky-400/50 transition-colors">
          <textarea
            rows="2"
            [value]="draft()"
            (input)="onDraftInput($event)"
            (keydown.enter)="onEnterKey($event)"
            placeholder="Ask anything, paste code, or attach an image..."
            class="w-full bg-transparent text-sm text-white placeholder-zinc-500 resize-none focus:outline-none"
          ></textarea>
          <div class="flex items-center justify-between pt-2">
            <div class="flex items-center gap-1.5">
              <label
                class="cursor-pointer p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.07] transition-colors"
                title="Attach image or file"
              >
                <mat-icon class="!text-[19px] !w-[19px] !h-[19px] leading-[19px]">add</mat-icon>
                <input type="file" accept="image/*,audio/*" class="hidden" (change)="onFileSelected($event)" />
              </label>
              <button
                type="button"
                (click)="toggleDictation()"
                [title]="listening() ? 'Stop voice dictation' : 'Voice dictation'"
                class="p-1.5 rounded-lg transition-colors"
                [class.text-rose-400]="listening()"
                [class.bg-rose-500/15]="listening()"
                [class.text-zinc-400]="!listening()"
                [class.hover:text-white]="!listening()"
                [class.hover:bg-white/[0.07]]="!listening()"
              >
                <mat-icon class="!text-[19px] !w-[19px] !h-[19px] leading-[19px]">
                  {{ listening() ? 'mic_off' : 'mic' }}
                </mat-icon>
              </button>
            </div>

            <button
              type="button"
              (click)="sendCurrent()"
              [disabled]="sending() || (!draft().trim() && pendingAttachments().length === 0)"
              class="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white text-zinc-950 font-medium text-xs hover:bg-zinc-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <span>Send</span>
              <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">arrow_upward</mat-icon>
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class PlaygroundChatComponent {
  readonly state = inject(StudioStateService);
  private readonly api = inject(StudioApiService);

  readonly voices = GEMINI_VOICES;
  readonly draft = signal('');
  readonly sending = signal(false);
  readonly useWebSearch = signal(false);
  readonly pendingAttachments = signal<AttachmentFile[]>([]);
  readonly copiedId = signal<string | null>(null);
  readonly speakingMessageId = signal<string | null>(null);
  readonly listening = signal(false);

  private recognition: {stop: () => void} | null = null;

  readonly starterPrompts = [
    'Design a scalable database schema and API architecture for a real-time collaborative whiteboard.',
    'Explain quantum error correction in clear steps with a concrete Python simulation example.',
    'Compare solar microgrids vs. utility grid tie-ins in 2026 using current web search data.',
    'Write a clean TypeScript rate-limiter utility using the token bucket algorithm with unit tests.',
  ];

  parseBlocks(text: string) {
    return parseMarkdownBlocks(text);
  }

  onDraftInput(event: Event) {
    this.draft.set((event.target as HTMLTextAreaElement).value);
  }

  onEnterKey(event: Event) {
    const ke = event as KeyboardEvent;
    if (!ke.shiftKey) {
      ke.preventDefault();
      this.sendCurrent();
    }
  }

  onVoiceChange(event: Event) {
    const val = (event.target as HTMLSelectElement).value as (typeof GEMINI_VOICES)[number]['id'];
    this.state.selectedVoice.set(val);
  }

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      const base64 = commaIdx >= 0 ? result.slice(commaIdx + 1) : result;
      this.pendingAttachments.update((list) => [
        ...list,
        {
          name: file.name,
          mimeType: file.type || 'application/octet-stream',
          data: base64,
          previewUrl: file.type.startsWith('image/') ? result : undefined,
        },
      ]);
      input.value = '';
    };
    reader.readAsDataURL(file);
  }

  removeAttachment(idx: number) {
    this.pendingAttachments.update((list) => list.filter((_, i) => i !== idx));
  }

  clearChat() {
    this.state.clearChat();
  }

  async sendText(text: string) {
    this.draft.set(text);
    await this.sendCurrent();
  }

  async sendCurrent() {
    const text = this.draft().trim();
    const attachments = this.pendingAttachments();
    if ((!text && attachments.length === 0) || this.sending()) return;

    this.state.errorBanner.set(null);
    const userMsg: ChatMessage = {
      id: `msg_${Date.now()}_u`,
      role: 'user',
      text: text || 'Analyze the attached media.',
      attachments,
      createdAt: new Date().toISOString(),
    };

    const updated = [...this.state.chatMessages(), userMsg];
    const modelMsgId = `msg_${Date.now()}_m`;
    const initialModelMsg: ChatMessage = {
      id: modelMsgId,
      role: 'model',
      text: '',
      modelUsed: this.state.selectedModel().name,
      createdAt: new Date().toISOString(),
    };
    this.state.chatMessages.set([...updated, initialModelMsg]);
    this.draft.set('');
    this.pendingAttachments.set([]);
    this.sending.set(true);

    try {
      const historyPayload = updated.slice(-12).map((m) => ({
        role: m.role,
        text: m.text,
        attachments: m.attachments
          ?.filter((a) => Boolean(a.data))
          .map((a) => ({mimeType: a.mimeType, data: a.data})),
      }));

      let fullText = '';
      const meta = await this.api.streamChat(
        {
          history: historyPayload,
          modelProfile: this.state.selectedModel().backendProfile,
          useSearch: this.useWebSearch(),
        },
        (delta) => {
          fullText += delta;
          this.state.chatMessages.update((list) =>
            list.map((m) => (m.id === modelMsgId ? {...m, text: fullText} : m)),
          );
        },
      );

      const finalMessages = this.state.chatMessages().map((m) =>
        m.id === modelMsgId
          ? {
              ...m,
              text: fullText || 'No response generated.',
              sources: meta.sources,
              modelUsed: meta.modelUsed,
              durationMs: meta.durationMs,
            }
          : m,
      );
      this.state.persistChat(finalMessages);
    } catch (err) {
      this.state.chatMessages.set(updated);
      this.state.errorBanner.set(extractApiError(err));
    } finally {
      this.sending.set(false);
    }
  }

  async readAloud(msg: ChatMessage) {
    if (this.speakingMessageId()) return;
    this.speakingMessageId.set(msg.id);
    try {
      const cleanText = msg.text.replace(/```[\s\S]*?```/g, 'Code snippet omitted.').slice(0, 1200);
      const res = await this.api.synthesizeSpeech({
        text: cleanText,
        voiceName: this.state.selectedVoice(),
        style: this.state.selectedVoiceInfo().styleHint,
      });
      this.state.chatMessages.update((list) =>
        list.map((m) => (m.id === msg.id ? {...m, audioUrl: res.audioDataUrl} : m)),
      );
    } catch (err) {
      this.state.errorBanner.set(extractApiError(err));
    } finally {
      this.speakingMessageId.set(null);
    }
  }

  copyText(text: string, id: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      this.copiedId.set(id);
      setTimeout(() => this.copiedId.set(null), 1600);
    }
  }

  toggleDictation() {
    if (typeof window === 'undefined') return;
    if (this.listening() && this.recognition) {
      this.recognition.stop();
      this.listening.set(false);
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
      this.state.errorBanner.set(
        'Live browser speech dictation is unavailable here. Use Voice Studio > Audio Transcriber to record or upload audio.',
      );
      return;
    }

    const rec = new SpeechCtor();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.onresult = (e) => {
      const transcript = e.results[0]?.[0]?.transcript ?? '';
      if (transcript) {
        this.draft.update((d) => (d ? `${d} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => this.listening.set(false);
    rec.onend = () => this.listening.set(false);
    this.recognition = rec;
    this.listening.set(true);
    rec.start();
  }
}
