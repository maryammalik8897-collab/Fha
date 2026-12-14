import {HttpClient} from '@angular/common/http';
import {Injectable, inject} from '@angular/core';
import {firstValueFrom} from 'rxjs';
import {
  AppArtifact,
  ChatSource,
  DocArtifact,
  ImageArtifact,
  PdfArtifact,
  SheetsArtifact,
  SlidesArtifact,
  SoundArtifact,
  VideoArtifact,
} from '../models/studio.types';

@Injectable({providedIn: 'root'})
export class StudioApiService {
  private readonly http = inject(HttpClient);

  async chat(payload: {
    history: {
      role: 'user' | 'model';
      text: string;
      attachments?: {mimeType: string; data: string}[];
    }[];
    modelProfile: string;
    useSearch?: boolean;
    systemInstruction?: string;
  }): Promise<{
    text: string;
    sources: ChatSource[];
    modelUsed: string;
    durationMs: number;
  }> {
    return firstValueFrom(
      this.http.post<{
        text: string;
        sources: ChatSource[];
        modelUsed: string;
        durationMs: number;
      }>('/api/chat', payload),
    );
  }

  async streamChat(
    payload: {
      history: {
        role: 'user' | 'model';
        text: string;
        attachments?: {mimeType: string; data: string}[];
      }[];
      modelProfile: string;
      useSearch?: boolean;
      systemInstruction?: string;
    },
    onDelta: (chunk: string) => void,
  ): Promise<{sources: ChatSource[]; modelUsed: string; durationMs: number}> {
    const resp = await fetch('/api/chat/stream', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload),
    });
    if (!resp.ok || !resp.body) {
      const errJson = await resp.json().catch(() => ({}));
      throw new Error(errJson.error || 'Streaming chat failed.');
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finalMeta = {sources: [] as ChatSource[], modelUsed: 'Gemini 4 Hydrogen', durationMs: 0};

    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, {stream: true});
      const events = buffer.split('\n\n');
      buffer = events.pop() ?? '';
      for (const ev of events) {
        const line = ev.trim();
        if (!line.startsWith('data:')) continue;
        const json = JSON.parse(line.slice(5).trim()) as {
          type: 'delta' | 'done' | 'error';
          text?: string;
          sources?: ChatSource[];
          modelUsed?: string;
          durationMs?: number;
          error?: string;
        };
        if (json.type === 'delta' && json.text) {
          onDelta(json.text);
        } else if (json.type === 'done') {
          finalMeta = {
            sources: json.sources ?? [],
            modelUsed: json.modelUsed ?? finalMeta.modelUsed,
            durationMs: json.durationMs ?? 0,
          };
        } else if (json.type === 'error') {
          throw new Error(json.error || 'Streaming error.');
        }
      }
    }
    return finalMeta;
  }

  async surprise(mode: string): Promise<{prompt: string}> {
    return firstValueFrom(this.http.post<{prompt: string}>('/api/surprise', {mode}));
  }

  async buildApp(payload: {
    prompt: string;
    existingHtml?: string;
    modelProfile: string;
    attachments?: {mimeType: string; data: string}[];
  }): Promise<AppArtifact> {
    return firstValueFrom(this.http.post<AppArtifact>('/api/build-app', payload));
  }

  async generateImage(payload: {
    prompt: string;
    aspectRatio: string;
    style: string;
    modelProfile: string;
    existingSvg?: string;
    referenceImage?: {mimeType: string; data: string};
  }): Promise<ImageArtifact> {
    return firstValueFrom(this.http.post<ImageArtifact>('/api/generate-image', payload));
  }

  async generateVideo(payload: {
    prompt: string;
    aspectRatio: string;
    modelProfile: string;
    existingData?: VideoArtifact;
  }): Promise<VideoArtifact> {
    return firstValueFrom(this.http.post<VideoArtifact>('/api/generate-video', payload));
  }

  async generateSound(payload: {
    prompt: string;
    category: string;
    modelProfile: string;
    existingData?: SoundArtifact;
  }): Promise<SoundArtifact> {
    return firstValueFrom(this.http.post<SoundArtifact>('/api/generate-sound', payload));
  }

  async generatePdf(payload: {
    prompt: string;
    modelProfile: string;
    existingData?: PdfArtifact;
  }): Promise<PdfArtifact> {
    return firstValueFrom(this.http.post<PdfArtifact>('/api/generate-pdf', payload));
  }

  async generateSlides(payload: {
    prompt: string;
    slideCount: number;
    modelProfile: string;
    existingData?: SlidesArtifact;
  }): Promise<SlidesArtifact> {
    return firstValueFrom(this.http.post<SlidesArtifact>('/api/generate-slides', payload));
  }

  async generateSheets(payload: {
    prompt: string;
    modelProfile: string;
    existingData?: SheetsArtifact;
  }): Promise<SheetsArtifact> {
    return firstValueFrom(this.http.post<SheetsArtifact>('/api/generate-sheets', payload));
  }

  async generateDoc(payload: {prompt: string; modelProfile: string}): Promise<DocArtifact> {
    return firstValueFrom(this.http.post<DocArtifact>('/api/generate-doc', payload));
  }

  async transformDoc(payload: {
    doc: DocArtifact;
    action: string;
    modelProfile: string;
  }): Promise<DocArtifact> {
    return firstValueFrom(this.http.post<DocArtifact>('/api/transform-doc', payload));
  }

  async synthesizeSpeech(payload: {
    text: string;
    voiceName: string;
    style?: string;
    useExpressiveModel?: boolean;
  }): Promise<{
    audioDataUrl: string;
    voiceName: string;
    modelUsed: string;
    durationMs: number;
  }> {
    return firstValueFrom(
      this.http.post<{
        audioDataUrl: string;
        voiceName: string;
        modelUsed: string;
        durationMs: number;
      }>('/api/tts', payload),
    );
  }

  async generatePodcastScript(payload: {
    topic: string;
    speakerA: string;
    speakerB: string;
  }): Promise<{lines: {speaker: string; text: string}[]; durationMs: number}> {
    return firstValueFrom(
      this.http.post<{lines: {speaker: string; text: string}[]; durationMs: number}>(
        '/api/tts-script',
        payload,
      ),
    );
  }

  async synthesizePodcast(payload: {
    speakerA: string;
    voiceA: string;
    styleA: string;
    speakerB: string;
    voiceB: string;
    styleB: string;
    lines: {speaker: string; text: string}[];
  }): Promise<{audioDataUrl: string; modelUsed: string; durationMs: number}> {
    return firstValueFrom(
      this.http.post<{audioDataUrl: string; modelUsed: string; durationMs: number}>(
        '/api/tts-podcast',
        payload,
      ),
    );
  }

  async transcribeAudio(payload: {
    audioBase64: string;
    mimeType: string;
    instruction?: string;
  }): Promise<{transcript: string; modelUsed: string; durationMs: number}> {
    return firstValueFrom(
      this.http.post<{transcript: string; modelUsed: string; durationMs: number}>(
        '/api/transcribe',
        payload,
      ),
    );
  }
}
