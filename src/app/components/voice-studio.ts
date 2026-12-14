import {isPlatformBrowser} from '@angular/common';
import {ChangeDetectionStrategy, Component, PLATFORM_ID, inject, signal} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import {GEMINI_VOICES} from '../models/studio.types';
import {StudioApiService} from '../services/studio-api';
import {StudioStateService} from '../services/studio-state';
import {extractApiError} from '../utils/studio-helpers';

@Component({
  selector: 'app-voice-studio',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="h-full flex flex-col max-w-5xl mx-auto w-full px-4 md:px-6 py-5 overflow-y-auto space-y-6">
      <!-- Header & Mode Tabs -->
      <div class="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.06] pb-4">
        <div>
          <h2 class="font-display text-xl font-semibold text-white">All-Voices Audio & Speech Studio</h2>
          <p class="text-xs text-zinc-400 mt-0.5">
            Synthesize single-speaker narration, dual-speaker podcasts, custom voice designs, and transcribe audio using free Gemini speech models.
          </p>
        </div>

        <div class="flex items-center p-1 rounded-xl bg-[#181a22] border border-white/[0.08]">
          <button
            type="button"
            (click)="activeTab.set('single')"
            class="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap"
            [class.bg-white/[0.12]]="activeTab() === 'single'"
            [class.text-white]="activeTab() === 'single'"
            [class.text-zinc-400]="activeTab() !== 'single'"
          >
            All 5 Voices TTS
          </button>
          <button
            type="button"
            (click)="activeTab.set('podcast')"
            class="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap"
            [class.bg-white/[0.12]]="activeTab() === 'podcast'"
            [class.text-white]="activeTab() === 'podcast'"
            [class.text-zinc-400]="activeTab() !== 'podcast'"
          >
            Dual-Speaker Podcast
          </button>
          <button
            type="button"
            (click)="activeTab.set('transcribe')"
            class="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap"
            [class.bg-white/[0.12]]="activeTab() === 'transcribe'"
            [class.text-white]="activeTab() === 'transcribe'"
            [class.text-zinc-400]="activeTab() !== 'transcribe'"
          >
            Audio Transcribe
          </button>
        </div>
      </div>

      <!-- TAB 1: Single Speaker All 5 Voices -->
      @if (activeTab() === 'single') {
        <div class="grid grid-cols-1 lg:grid-cols-[290px_1fr] gap-6">
          <!-- Voice Roster -->
          <div class="space-y-2.5">
            <div class="text-xs font-medium text-zinc-400">Select Gemini Voice</div>
            @for (v of voices; track v.id) {
              <button
                type="button"
                (click)="selectVoice(v.id)"
                class="w-full text-left p-3 rounded-xl border transition-colors"
                [class.bg-white/[0.08]]="state.selectedVoice() === v.id"
                [class.border-sky-400/50]="state.selectedVoice() === v.id"
                [class.bg-[#15171f]]="state.selectedVoice() !== v.id"
                [class.border-white/[0.07]]="state.selectedVoice() !== v.id"
              >
                <div class="flex items-center justify-between">
                  <span class="font-display font-semibold text-sm text-white">{{ v.name }}</span>
                  @if (state.selectedVoice() === v.id) {
                    <mat-icon class="!text-[16px] !w-4 !h-4 leading-4 text-sky-400">graphic_eq</mat-icon>
                  }
                </div>
                <div class="text-[11.5px] text-zinc-400 mt-0.5">{{ v.tone }}</div>
              </button>
            }
          </div>

          <!-- Synthesis Composer -->
          <div class="rounded-2xl bg-[#15171f] border border-white/[0.08] p-5 space-y-4">
            <div class="space-y-1.5">
              <label for="voiceStyleInput" class="block text-xs font-medium text-zinc-300">
                Voice Design & Delivery Style
              </label>
              <input
                id="voiceStyleInput"
                type="text"
                [value]="voiceStyle()"
                (input)="onStyleInput($event)"
                placeholder="e.g., Warm documentary narrator, excited tech host, calm mindfulness guide"
                class="w-full bg-[#1b1e27] border border-white/[0.09] rounded-xl px-3.5 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-sky-400/50"
              />
            </div>

            <div class="space-y-1.5">
              <label for="voiceTextInput" class="block text-xs font-medium text-zinc-300">
                Script to Speak
              </label>
              <textarea
                id="voiceTextInput"
                rows="5"
                [value]="speechText()"
                (input)="onSpeechTextInput($event)"
                placeholder="Type or paste any text. Tip: Enable Expressive Mode to use cues like <breath> or <laugh>."
                class="w-full bg-[#1b1e27] border border-white/[0.09] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-sky-400/50"
              ></textarea>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-3">
              <label class="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  [checked]="expressiveMode()"
                  (change)="onExpressiveToggle($event)"
                  class="rounded accent-sky-400"
                />
                <span>Expressive Flagship TTS (supports &lt;breath&gt;, &lt;laugh&gt;)</span>
              </label>

              <button
                type="button"
                (click)="synthesizeSingle()"
                [disabled]="loadingSingle() || !speechText().trim()"
                class="flex items-center gap-2 px-4 py-2 rounded-xl bg-white text-zinc-950 font-medium text-xs hover:bg-zinc-200 disabled:opacity-40 transition-colors"
              >
                <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">
                  {{ loadingSingle() ? 'hourglass_top' : 'play_circle' }}
                </mat-icon>
                <span>{{ loadingSingle() ? 'Synthesizing...' : 'Generate Speech' }}</span>
              </button>
            </div>

            @if (singleAudioUrl(); as url) {
              <div class="pt-3 border-t border-white/[0.07] space-y-2">
                <div class="flex items-center justify-between text-xs text-zinc-400">
                  <span>Generated with {{ state.selectedVoice() }} · 24kHz WAV</span>
                  <a
                    [href]="url"
                    [download]="'gemini-' + state.selectedVoice().toLowerCase() + '.wav'"
                    class="text-sky-400 hover:text-sky-300 underline"
                  >
                    Download WAV
                  </a>
                </div>
                <audio controls [src]="url" class="w-full h-10"></audio>
              </div>
            }
          </div>
        </div>
      }

      <!-- TAB 2: Dual-Speaker Podcast -->
      @if (activeTab() === 'podcast') {
        <div class="rounded-2xl bg-[#15171f] border border-white/[0.08] p-5 space-y-5">
          <div class="flex flex-wrap items-center gap-3">
            <input
              type="text"
              [value]="podcastTopic()"
              (input)="onPodcastTopicInput($event)"
              placeholder="Enter a topic to auto-write a 2-speaker podcast script..."
              class="flex-1 min-w-[220px] bg-[#1b1e27] border border-white/[0.09] rounded-xl px-3.5 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-sky-400/50"
            />
            <button
              type="button"
              (click)="writeScript()"
              [disabled]="writingScript() || !podcastTopic().trim()"
              class="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#222633] hover:bg-[#2a2f3f] border border-white/[0.1] text-xs font-medium text-white disabled:opacity-40 transition-colors whitespace-nowrap"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">edit_note</mat-icon>
              <span>{{ writingScript() ? 'Writing...' : 'Auto-Write Script' }}</span>
            </button>
          </div>

          <!-- Speaker Configs -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div class="p-3.5 rounded-xl bg-[#191c25] border border-white/[0.06] space-y-2">
              <div class="text-xs font-semibold text-sky-300">Speaker 1 (Alex)</div>
              <select
                aria-label="Speaker 1 voice"
                [value]="voiceA()"
                (change)="onVoiceAChange($event)"
                class="w-full bg-[#12141b] border border-white/[0.08] rounded-lg px-2.5 py-1.5 text-xs text-white"
              >
                @for (v of voices; track v.id) {
                  <option [value]="v.id">{{ v.name }} ({{ v.tone }})</option>
                }
              </select>
            </div>
            <div class="p-3.5 rounded-xl bg-[#191c25] border border-white/[0.06] space-y-2">
              <div class="text-xs font-semibold text-emerald-300">Speaker 2 (Sam)</div>
              <select
                aria-label="Speaker 2 voice"
                [value]="voiceB()"
                (change)="onVoiceBChange($event)"
                class="w-full bg-[#12141b] border border-white/[0.08] rounded-lg px-2.5 py-1.5 text-xs text-white"
              >
                @for (v of voices; track v.id) {
                  <option [value]="v.id">{{ v.name }} ({{ v.tone }})</option>
                }
              </select>
            </div>
          </div>

          <!-- Dialogue Lines -->
          <div class="space-y-2.5">
            @for (line of podcastLines(); track $index) {
              <div class="flex items-start gap-2.5">
                <span
                  class="px-2.5 py-2 rounded-lg text-xs font-semibold w-16 text-center shrink-0 bg-[#1d202b] text-zinc-200"
                >
                  {{ line.speaker }}
                </span>
                <input
                  type="text"
                  [value]="line.text"
                  (input)="updateLineText($index, $event)"
                  class="flex-1 bg-[#1b1e27] border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-sky-400/50"
                />
              </div>
            }
          </div>

          <div class="flex items-center justify-between pt-2">
            <button
              type="button"
              (click)="addDialogueLine()"
              class="text-xs text-zinc-400 hover:text-white flex items-center gap-1"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">add</mat-icon>
              <span>Add turn</span>
            </button>

            <button
              type="button"
              (click)="synthesizePodcast()"
              [disabled]="loadingPodcast()"
              class="flex items-center gap-2 px-4 py-2 rounded-xl bg-white text-zinc-950 font-medium text-xs hover:bg-zinc-200 disabled:opacity-40 transition-colors"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">podcasts</mat-icon>
              <span>{{ loadingPodcast() ? 'Producing Audio...' : 'Synthesize Podcast WAV' }}</span>
            </button>
          </div>

          @if (podcastAudioUrl(); as pUrl) {
            <div class="pt-3 border-t border-white/[0.07] space-y-2">
              <div class="flex items-center justify-between text-xs text-zinc-400">
                <span>Dual-Speaker Studio Master · WAV</span>
                <a [href]="pUrl" download="prism-podcast.wav" class="text-sky-400 hover:text-sky-300 underline">
                  Download WAV
                </a>
              </div>
              <audio controls [src]="pUrl" class="w-full h-10"></audio>
            </div>
          }
        </div>
      }

      <!-- TAB 3: Audio Transcription -->
      @if (activeTab() === 'transcribe') {
        <div class="rounded-2xl bg-[#15171f] border border-white/[0.08] p-5 space-y-4">
          <div class="flex flex-wrap items-center gap-3">
            <label
              class="cursor-pointer flex items-center gap-2 px-4 py-2 rounded-xl bg-[#222633] hover:bg-[#2b3040] border border-white/[0.1] text-xs font-medium text-white transition-colors"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">upload_file</mat-icon>
              <span>Upload Audio File (.mp3, .wav, .webm)</span>
              <input type="file" accept="audio/*" class="hidden" (change)="onAudioFileSelected($event)" />
            </label>

            <button
              type="button"
              (click)="toggleMicRecording()"
              class="flex items-center gap-2 px-4 py-2 rounded-xl border text-xs font-medium transition-colors"
              [class.bg-rose-500/20]="recordingMic()"
              [class.border-rose-400/50]="recordingMic()"
              [class.text-rose-200]="recordingMic()"
              [class.bg-[#1d202b]]="!recordingMic()"
              [class.border-white/[0.1]]="!recordingMic()"
              [class.text-zinc-200]="!recordingMic()"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4 leading-4">
                {{ recordingMic() ? 'stop' : 'mic' }}
              </mat-icon>
              <span>{{ recordingMic() ? 'Stop & Transcribe' : 'Record Microphone' }}</span>
            </button>
          </div>

          @if (transcribing()) {
            <div class="flex items-center gap-2 text-xs text-zinc-400 py-4">
              <mat-icon class="!text-[18px] !w-[18px] !h-[18px] leading-[18px] animate-spin text-sky-400">
                progress_activity
              </mat-icon>
              <span>Transcribing with Gemini 3.5 Transcribe...</span>
            </div>
          }

          @if (transcriptText()) {
            <div class="space-y-2">
              <div class="text-xs font-medium text-zinc-400">Transcript Output</div>
              <div class="p-4 rounded-xl bg-[#111319] border border-white/[0.07] text-sm text-zinc-200 whitespace-pre-wrap leading-relaxed">
                {{ transcriptText() }}
              </div>
            </div>
          }
        </div>
      }
    </div>
  `,
})
export class VoiceStudioComponent {
  readonly state = inject(StudioStateService);
  private readonly api = inject(StudioApiService);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly voices = GEMINI_VOICES;
  readonly activeTab = signal<'single' | 'podcast' | 'transcribe'>('single');

  // Single speaker state
  readonly voiceStyle = signal('Clear, warm, natural studio narrator');
  readonly speechText = signal(
    'Welcome to Prism Studio. Every Gemini voice and workspace engine is unlocked and ready for your next big idea.',
  );
  readonly expressiveMode = signal(false);
  readonly loadingSingle = signal(false);
  readonly singleAudioUrl = signal<string | null>(null);

  // Dual speaker podcast state
  readonly podcastTopic = signal('Why free multimodal AI studios unlock creativity for everyone');
  readonly voiceA = signal<'Puck' | 'Kore' | 'Charon' | 'Fenrir' | 'Zephyr'>('Puck');
  readonly voiceB = signal<'Puck' | 'Kore' | 'Charon' | 'Fenrir' | 'Zephyr'>('Kore');
  readonly writingScript = signal(false);
  readonly loadingPodcast = signal(false);
  readonly podcastAudioUrl = signal<string | null>(null);
  readonly podcastLines = signal<{speaker: string; text: string}[]>([
    {speaker: 'Alex', text: 'Welcome back! <breath> Today we are exploring how all-in-one AI workspaces save hours.'},
    {speaker: 'Sam', text: 'That is right, |yeah| going from a prompt to slides, spreadsheets, and audio in seconds changes everything.'},
  ]);

  // Transcribe state
  readonly recordingMic = signal(false);
  readonly transcribing = signal(false);
  readonly transcriptText = signal('');
  private mediaRecorder: MediaRecorder | null = null;
  private micChunks: BlobPart[] = [];

  selectVoice(id: (typeof GEMINI_VOICES)[number]['id']) {
    this.state.selectedVoice.set(id);
    this.voiceStyle.set(this.state.selectedVoiceInfo().styleHint);
  }

  onStyleInput(e: Event) {
    this.voiceStyle.set((e.target as HTMLInputElement).value);
  }

  onSpeechTextInput(e: Event) {
    this.speechText.set((e.target as HTMLTextAreaElement).value);
  }

  onExpressiveToggle(e: Event) {
    this.expressiveMode.set((e.target as HTMLInputElement).checked);
  }

  onPodcastTopicInput(e: Event) {
    this.podcastTopic.set((e.target as HTMLInputElement).value);
  }

  onVoiceAChange(e: Event) {
    this.voiceA.set((e.target as HTMLSelectElement).value as (typeof GEMINI_VOICES)[number]['id']);
  }

  onVoiceBChange(e: Event) {
    this.voiceB.set((e.target as HTMLSelectElement).value as (typeof GEMINI_VOICES)[number]['id']);
  }

  updateLineText(idx: number, e: Event) {
    const val = (e.target as HTMLInputElement).value;
    this.podcastLines.update((lines) => lines.map((l, i) => (i === idx ? {...l, text: val} : l)));
  }

  addDialogueLine() {
    this.podcastLines.update((lines) => [
      ...lines,
      {speaker: lines.length % 2 === 0 ? 'Alex' : 'Sam', text: ''},
    ]);
  }

  async synthesizeSingle() {
    if (!this.speechText().trim() || this.loadingSingle()) return;
    this.state.errorBanner.set(null);
    this.loadingSingle.set(true);
    try {
      const res = await this.api.synthesizeSpeech({
        text: this.speechText(),
        voiceName: this.state.selectedVoice(),
        style: this.voiceStyle(),
        useExpressiveModel: this.expressiveMode(),
      });
      this.singleAudioUrl.set(res.audioDataUrl);
    } catch (err) {
      this.state.errorBanner.set(extractApiError(err));
    } finally {
      this.loadingSingle.set(false);
    }
  }

  async writeScript() {
    if (!this.podcastTopic().trim() || this.writingScript()) return;
    this.state.errorBanner.set(null);
    this.writingScript.set(true);
    try {
      const res = await this.api.generatePodcastScript({
        topic: this.podcastTopic(),
        speakerA: 'Alex',
        speakerB: 'Sam',
      });
      if (res.lines?.length) {
        this.podcastLines.set(res.lines);
      }
    } catch (err) {
      this.state.errorBanner.set(extractApiError(err));
    } finally {
      this.writingScript.set(false);
    }
  }

  async synthesizePodcast() {
    if (this.loadingPodcast()) return;
    this.state.errorBanner.set(null);
    this.loadingPodcast.set(true);
    try {
      const res = await this.api.synthesizePodcast({
        speakerA: 'Alex',
        voiceA: this.voiceA(),
        styleA: 'Warm enthusiastic host',
        speakerB: 'Sam',
        voiceB: this.voiceB(),
        styleB: 'Insightful co-host',
        lines: this.podcastLines(),
      });
      this.podcastAudioUrl.set(res.audioDataUrl);
    } catch (err) {
      this.state.errorBanner.set(extractApiError(err));
    } finally {
      this.loadingPodcast.set(false);
    }
  }

  onAudioFileSelected(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      await this.runTranscription(base64, file.type || 'audio/mp3');
      input.value = '';
    };
    reader.readAsDataURL(file);
  }

  async toggleMicRecording() {
    if (!this.isBrowser) return;
    if (this.recordingMic() && this.mediaRecorder) {
      this.mediaRecorder.stop();
      this.recordingMic.set(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      this.micChunks = [];
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) this.micChunks.push(ev.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(this.micChunks, {type: rec.mimeType || 'audio/webm'});
        const reader = new FileReader();
        reader.onload = async () => {
          const dataUrl = String(reader.result || '');
          const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
          await this.runTranscription(base64, blob.type || 'audio/webm');
        };
        reader.readAsDataURL(blob);
      };
      this.mediaRecorder = rec;
      this.recordingMic.set(true);
      rec.start();
    } catch {
      this.state.errorBanner.set('Microphone permission is required to record audio.');
    }
  }

  private async runTranscription(audioBase64: string, mimeType: string) {
    this.state.errorBanner.set(null);
    this.transcribing.set(true);
    try {
      const res = await this.api.transcribeAudio({audioBase64, mimeType});
      this.transcriptText.set(res.transcript);
    } catch (err) {
      this.state.errorBanner.set(extractApiError(err));
    } finally {
      this.transcribing.set(false);
    }
  }
}
