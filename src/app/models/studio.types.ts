export type StudioMode =
  | 'hub'
  | 'chat'
  | 'app'
  | 'image'
  | 'video'
  | 'pdf'
  | 'slides'
  | 'sheets'
  | 'docs'
  | 'voices'
  | 'sound'
  | 'history'
  | 'projects'
  | 'gallery';

export type ModelProfileId =
  | 'hydrogen-default'
  | 'neon'
  | 'carbon'
  | 'argon'
  | 'hydrogen-deep'
  | 'hydrogen-fast'
  | 'hydrogen-search'
  | 'flash-lite'
  | 'flash-latest'
  | 'flash-lite-latest';

export interface ModelOption {
  id: ModelProfileId;
  name: string;
  subtitle: string;
  tierLabel: string;
  isPaid?: boolean;
  backendProfile: string;
  tooltip: string;
}

export interface VoiceOption {
  id: 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
  name: string;
  tone: string;
  styleHint: string;
}

export interface AttachmentFile {
  name: string;
  mimeType: string;
  data: string; // base64 without prefix
  previewUrl?: string;
}

export interface ChatSource {
  uri: string;
  title: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  attachments?: AttachmentFile[];
  sources?: ChatSource[];
  modelUsed?: string;
  durationMs?: number;
  audioUrl?: string;
  createdAt: string;
}

export interface AppArtifact {
  title: string;
  summary: string;
  features: string[];
  htmlCode: string;
  modelUsed?: string;
  durationMs?: number;
}

export interface ImageArtifact {
  title: string;
  style: string;
  caption: string;
  palette: string[];
  width: number;
  height: number;
  svgMarkup: string;
  modelUsed?: string;
  durationMs?: number;
}

export interface VideoScene {
  title: string;
  durationSec: number;
  narration: string;
  overlayTitle: string;
  overlaySubtitle: string;
  bgTop: string;
  bgBottom: string;
  accentColor: string;
  secondaryColor: string;
  motionType: 'cosmos' | 'waves' | 'city' | 'geometric' | 'pulse' | 'aurora' | string;
  particleStyle: 'stars' | 'embers' | 'rain' | 'nodes' | 'bokeh' | string;
  cameraMove: 'zoom-in' | 'pan-right' | 'orbit' | 'drift' | string;
}

export interface VideoArtifact {
  title: string;
  summary: string;
  aspectRatio: string;
  scenes: VideoScene[];
  modelUsed?: string;
  durationMs?: number;
}

export interface PdfMetric {
  label: string;
  value: string;
  note: string;
}

export interface PdfSection {
  heading: string;
  body: string;
  bullets: string[];
  tableHeaders?: string[];
  tableRows?: string[][];
}

export interface PdfArtifact {
  title: string;
  subtitle: string;
  category: string;
  author: string;
  date: string;
  executiveSummary: string;
  metrics: PdfMetric[];
  sections: PdfSection[];
  conclusion: string;
  modelUsed?: string;
  durationMs?: number;
}

export interface SlideItem {
  layout: 'title' | 'metrics' | 'split' | 'timeline' | 'bullets' | 'closing' | string;
  kicker: string;
  title: string;
  subtitle: string;
  bullets: string[];
  metrics?: {label: string; value: string}[];
  leftTitle?: string;
  leftPoints?: string[];
  rightTitle?: string;
  rightPoints?: string[];
  speakerNotes: string;
}

export interface SlidesArtifact {
  deckTitle: string;
  subtitle: string;
  slides: SlideItem[];
  modelUsed?: string;
  durationMs?: number;
}

export interface SheetColumn {
  name: string;
  type: 'text' | 'number' | 'currency' | 'percent' | 'formula' | string;
}

export interface SheetsArtifact {
  sheetTitle: string;
  description: string;
  columns: SheetColumn[];
  rows: string[][];
  summaryCards: {label: string; formula: string}[];
  modelUsed?: string;
  durationMs?: number;
}

export interface DocSection {
  heading: string;
  content: string;
}

export interface DocArtifact {
  title: string;
  docType: string;
  summary: string;
  sections: DocSection[];
  actionItems: string[];
  modelUsed?: string;
  durationMs?: number;
}

export interface SoundLayer {
  name: string;
  waveform: 'sine' | 'triangle' | 'sawtooth' | 'square' | 'noise' | string;
  startSec: number;
  endSec: number;
  startFreq: number;
  endFreq: number;
  gain: number;
  attackSec: number;
  decaySec: number;
  filterType: 'lowpass' | 'highpass' | 'bandpass' | 'none' | string;
  filterFreq: number;
  notes?: number[];
}

export interface SoundArtifact {
  title: string;
  category: string;
  description: string;
  durationSec: number;
  bpm: number;
  layers: SoundLayer[];
  modelUsed?: string;
  durationMs?: number;
}

export interface SavedProject {
  id: string;
  mode: Exclude<StudioMode, 'hub' | 'history' | 'projects' | 'gallery'>;
  title: string;
  prompt: string;
  createdAt: string;
  modelUsed: string;
  payload: unknown;
}

export interface GalleryTemplate {
  id: string;
  mode: 'app' | 'image' | 'video' | 'pdf' | 'slides' | 'sheets' | 'docs' | 'voices' | 'sound';
  title: string;
  subtitle: string;
  prompt: string;
  tag: string;
}

export const MODEL_OPTIONS: ModelOption[] = [
  {
    id: 'hydrogen-default',
    name: 'Gemini 4 Hydrogen (default)',
    subtitle: 'Balanced reasoning · High intelligence',
    tierLabel: 'Free',
    backendProfile: 'hydrogen-default',
    tooltip: 'This free model will be used for chat and all studio tools.',
  },
  {
    id: 'neon',
    name: 'Gemini 4 Neon',
    subtitle: 'Complex reasoning · Coding, STEM & engineering',
    tierLabel: 'Paid',
    isPaid: true,
    backendProfile: 'neon',
    tooltip: 'Flagship Gemini 4 Neon model (requires billing-enabled API key).',
  },
  {
    id: 'carbon',
    name: 'Gemini 4 Carbon',
    subtitle: 'Deepest reasoning · Architecture & debugging',
    tierLabel: 'Paid',
    isPaid: true,
    backendProfile: 'carbon',
    tooltip: 'Maximum depth reasoning model (requires billing-enabled API key).',
  },
  {
    id: 'argon',
    name: 'Gemini 4 Argon',
    subtitle: 'Versatile · High intelligence & efficient scale',
    tierLabel: 'Paid',
    isPaid: true,
    backendProfile: 'argon',
    tooltip: 'Gemini 4 Argon model (requires billing-enabled API key).',
  },
  {
    id: 'hydrogen-deep',
    name: 'Gemini 4 Hydrogen Deep Think',
    subtitle: 'Maximum reasoning depth · XHIGH thinking',
    tierLabel: 'Free',
    backendProfile: 'hydrogen-deep',
    tooltip: 'Uses XHIGH thinking depth for complex engineering & analysis.',
  },
  {
    id: 'hydrogen-fast',
    name: 'Gemini 4 Hydrogen Fast',
    subtitle: 'Low-latency drafts & quick iterations',
    tierLabel: 'Free',
    backendProfile: 'hydrogen-fast',
    tooltip: 'Minimized latency for rapid drafting and UI builds.',
  },
  {
    id: 'hydrogen-search',
    name: 'Gemini 4 Web Search',
    subtitle: 'Real-time Google Search grounded answers',
    tierLabel: 'Free',
    backendProfile: 'hydrogen-search',
    tooltip: 'Grounds responses with live web citations.',
  },
  {
    id: 'flash-lite',
    name: 'Gemini 3.5 Flash Lite',
    subtitle: 'Ultra-fast lightweight processing',
    tierLabel: 'Free',
    backendProfile: 'flash-lite',
    tooltip: 'High-throughput lightweight model.',
  },
  {
    id: 'flash-latest',
    name: 'Gemini Flash Latest',
    subtitle: 'Current Hydrogen Flash release',
    tierLabel: 'Free',
    backendProfile: 'hydrogen-default',
    tooltip: 'Tracks the latest free-tier Gemini Flash channel.',
  },
  {
    id: 'flash-lite-latest',
    name: 'Gemini Flash-Lite Latest',
    subtitle: 'Current Flash-Lite release',
    tierLabel: 'Free',
    backendProfile: 'flash-lite',
    tooltip: 'Tracks the latest free-tier Flash-Lite channel.',
  },
];

export const GEMINI_VOICES: VoiceOption[] = [
  {
    id: 'Kore',
    name: 'Kore',
    tone: 'Clear · Warm · Articulated',
    styleHint: 'Professional narrator, calm clarity, studio-grade diction',
  },
  {
    id: 'Puck',
    name: 'Puck',
    tone: 'Energetic · Bright · Expressive',
    styleHint: 'Upbeat podcast host, conversational warmth and curiosity',
  },
  {
    id: 'Charon',
    name: 'Charon',
    tone: 'Deep · Grounded · Authoritative',
    styleHint: 'Documentary voiceover, composed and resonant cadence',
  },
  {
    id: 'Fenrir',
    name: 'Fenrir',
    tone: 'Bold · Crisp · Dynamic',
    styleHint: 'High-impact presenter, sharp pacing for trailers and briefs',
  },
  {
    id: 'Zephyr',
    name: 'Zephyr',
    tone: 'Airy · Gentle · Smooth',
    styleHint: 'Relaxed storytelling, mindful guide and soft-spoken explainer',
  },
];
