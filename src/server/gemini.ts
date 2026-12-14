import {GoogleGenAI, ThinkingLevel, Type, type Content, type Part} from '@google/genai';

export type ModelProfileId =
  | 'hydrogen-default'
  | 'hydrogen-deep'
  | 'hydrogen-fast'
  | 'neon'
  | 'carbon'
  | 'argon'
  | 'flash-lite'
  | 'hydrogen-search';

export interface ModelConfigResolved {
  model:
    | 'gemini-4-hydrogen'
    | 'gemini-4-neon'
    | 'gemini-4-carbon'
    | 'gemini-4-argon'
    | 'gemini-3.5-flash-lite';
  thinkingLevel?: ThinkingLevel;
  useSearch?: boolean;
  label: string;
}

let cachedAi: GoogleGenAI | null = null;
let cachedTtsAi: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your API key in Settings > Secrets.',
    );
  }
  if (!cachedAi) {
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAi;
}

export function getTtsGeminiClient(): GoogleGenAI {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your API key in Settings > Secrets.',
    );
  }
  if (!cachedTtsAi) {
    cachedTtsAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedTtsAi;
}

export function resolveModelProfile(profileId?: string): ModelConfigResolved {
  switch (profileId) {
    case 'neon':
      return {
        model: 'gemini-4-neon',
        thinkingLevel: ThinkingLevel.MEDIUM,
        label: 'Gemini 4 Neon',
      };
    case 'carbon':
      return {
        model: 'gemini-4-carbon',
        thinkingLevel: ThinkingLevel.MEDIUM,
        label: 'Gemini 4 Carbon',
      };
    case 'argon':
      return {
        model: 'gemini-4-argon',
        thinkingLevel: ThinkingLevel.MEDIUM,
        label: 'Gemini 4 Argon',
      };
    case 'hydrogen-deep':
      return {
        model: 'gemini-4-hydrogen',
        thinkingLevel: ThinkingLevel.XHIGH,
        label: 'Gemini 4 Hydrogen Deep Think',
      };
    case 'hydrogen-fast':
      return {
        model: 'gemini-4-hydrogen',
        thinkingLevel: ThinkingLevel.LOW,
        label: 'Gemini 4 Hydrogen Fast',
      };
    case 'flash-lite':
      return {
        model: 'gemini-3.5-flash-lite',
        label: 'Gemini 3.5 Flash Lite',
      };
    case 'hydrogen-search':
      return {
        model: 'gemini-4-hydrogen',
        thinkingLevel: ThinkingLevel.LOW,
        useSearch: true,
        label: 'Gemini 4 Web Grounded',
      };
    case 'hydrogen-default':
    default:
      return {
        model: 'gemini-4-hydrogen',
        thinkingLevel: ThinkingLevel.LOW,
        label: 'Gemini 4 Hydrogen (Default)',
      };
  }
}

export function buildThinkingConfig(resolved: ModelConfigResolved) {
  if (resolved.model !== 'gemini-3.5-flash-lite' && resolved.thinkingLevel) {
    return {thinkingLevel: resolved.thinkingLevel};
  }
  return undefined;
}

export function parseJsonSafe<T>(raw: string | undefined, fallbackError: string): T {
  const text = (raw ?? '').trim();
  if (!text) {
    throw new Error(fallbackError);
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    // Strip markdown fences if model wrapped output
    const cleaned = text
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    return JSON.parse(cleaned) as T;
  }
}

export function extractApiErrorMessage(err: unknown): string {
  if (err instanceof Error) {
    const msg = err.message || 'Unexpected AI generation error.';
    if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
      return 'Invalid or missing Gemini API key. Check your key in Settings > Secrets.';
    }
    if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
      return 'Quota exceeded or paid API key required for Neon/Carbon/Argon. Switch to Gemini 4 Hydrogen (Free) or configure a billing-enabled key in Settings > Secrets.';
    }
    return msg;
  }
  return 'Unexpected error while communicating with Gemini.';
}

export interface ChatTurnInput {
  role: 'user' | 'model';
  text: string;
  attachments?: {mimeType: string; data: string}[];
}

export function toGeminiContents(history: ChatTurnInput[]): Content[] {
  return history.map((turn) => {
    const parts: Part[] = [];
    if (turn.attachments && turn.attachments.length > 0) {
      for (const att of turn.attachments) {
        parts.push({
          inlineData: {
            mimeType: att.mimeType,
            data: att.data,
          },
        });
      }
    }
    if (turn.text) {
      parts.push({text: turn.text});
    }
    return {
      role: turn.role,
      parts,
    };
  });
}

export const APP_BUILDER_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: {type: Type.STRING, description: 'Short descriptive name of the built web application.'},
    summary: {type: Type.STRING, description: 'Concise 1-sentence summary of what the app does.'},
    features: {
      type: Type.ARRAY,
      items: {type: Type.STRING},
      description: '3 to 5 key interactive capabilities implemented in the app.',
    },
    htmlCode: {
      type: Type.STRING,
      description:
        'Complete, self-contained HTML5 document starting with <!DOCTYPE html> with embedded CSS and JavaScript that runs cleanly inside a sandboxed iframe.',
    },
  },
  required: ['title', 'summary', 'features', 'htmlCode'],
};

export const IMAGE_VECTOR_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: {type: Type.STRING, description: 'Title of the generated artwork.'},
    style: {type: Type.STRING, description: 'Art style used.'},
    caption: {type: Type.STRING, description: 'Short visual description.'},
    palette: {
      type: Type.ARRAY,
      items: {type: Type.STRING},
      description: '4 to 6 hex color codes used in the artwork.',
    },
    width: {type: Type.INTEGER},
    height: {type: Type.INTEGER},
    svgMarkup: {
      type: Type.STRING,
      description:
        'Complete valid <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 W H"> markup with rich defs, linearGradient/radialGradient, filters, layered vector paths, shapes, and crisp composition.',
    },
  },
  required: ['title', 'style', 'caption', 'palette', 'width', 'height', 'svgMarkup'],
};

export const VIDEO_STORYBOARD_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: {type: Type.STRING},
    summary: {type: Type.STRING},
    aspectRatio: {type: Type.STRING, description: '16:9 or 9:16'},
    scenes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: {type: Type.STRING},
          durationSec: {type: Type.NUMBER, description: 'Duration in seconds between 3 and 7.'},
          narration: {type: Type.STRING, description: 'Short voiceover line for this scene.'},
          overlayTitle: {type: Type.STRING, description: 'Short bold headline displayed on screen.'},
          overlaySubtitle: {type: Type.STRING, description: 'Short supporting caption.'},
          bgTop: {type: Type.STRING, description: 'Top sky/backdrop hex color.'},
          bgBottom: {type: Type.STRING, description: 'Bottom horizon/backdrop hex color.'},
          accentColor: {type: Type.STRING, description: 'Primary glowing accent hex color.'},
          secondaryColor: {type: Type.STRING, description: 'Secondary contrast hex color.'},
          motionType: {
            type: Type.STRING,
            description: 'One of: cosmos, waves, city, geometric, pulse, aurora',
          },
          particleStyle: {
            type: Type.STRING,
            description: 'One of: stars, embers, rain, nodes, bokeh',
          },
          cameraMove: {
            type: Type.STRING,
            description: 'One of: zoom-in, pan-right, orbit, drift',
          },
        },
        required: [
          'title',
          'durationSec',
          'narration',
          'overlayTitle',
          'overlaySubtitle',
          'bgTop',
          'bgBottom',
          'accentColor',
          'secondaryColor',
          'motionType',
          'particleStyle',
          'cameraMove',
        ],
      },
    },
  },
  required: ['title', 'summary', 'aspectRatio', 'scenes'],
};

export const PDF_REPORT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: {type: Type.STRING},
    subtitle: {type: Type.STRING},
    category: {type: Type.STRING},
    author: {type: Type.STRING},
    date: {type: Type.STRING},
    executiveSummary: {type: Type.STRING},
    metrics: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          label: {type: Type.STRING},
          value: {type: Type.STRING},
          note: {type: Type.STRING},
        },
        required: ['label', 'value', 'note'],
      },
    },
    sections: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          heading: {type: Type.STRING},
          body: {type: Type.STRING},
          bullets: {type: Type.ARRAY, items: {type: Type.STRING}},
          tableHeaders: {type: Type.ARRAY, items: {type: Type.STRING}},
          tableRows: {
            type: Type.ARRAY,
            items: {type: Type.ARRAY, items: {type: Type.STRING}},
          },
        },
        required: ['heading', 'body', 'bullets'],
      },
    },
    conclusion: {type: Type.STRING},
  },
  required: [
    'title',
    'subtitle',
    'category',
    'author',
    'date',
    'executiveSummary',
    'metrics',
    'sections',
    'conclusion',
  ],
};

export const SLIDES_DECK_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    deckTitle: {type: Type.STRING},
    subtitle: {type: Type.STRING},
    slides: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          layout: {
            type: Type.STRING,
            description: 'One of: title, metrics, split, timeline, bullets, closing',
          },
          kicker: {type: Type.STRING},
          title: {type: Type.STRING},
          subtitle: {type: Type.STRING},
          bullets: {type: Type.ARRAY, items: {type: Type.STRING}},
          metrics: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                label: {type: Type.STRING},
                value: {type: Type.STRING},
              },
              required: ['label', 'value'],
            },
          },
          leftTitle: {type: Type.STRING},
          leftPoints: {type: Type.ARRAY, items: {type: Type.STRING}},
          rightTitle: {type: Type.STRING},
          rightPoints: {type: Type.ARRAY, items: {type: Type.STRING}},
          speakerNotes: {type: Type.STRING},
        },
        required: ['layout', 'kicker', 'title', 'subtitle', 'bullets', 'speakerNotes'],
      },
    },
  },
  required: ['deckTitle', 'subtitle', 'slides'],
};

export const SHEETS_DATA_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    sheetTitle: {type: Type.STRING},
    description: {type: Type.STRING},
    columns: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: {type: Type.STRING},
          type: {type: Type.STRING, description: 'One of: text, number, currency, percent, formula'},
        },
        required: ['name', 'type'],
      },
    },
    rows: {
      type: Type.ARRAY,
      items: {
        type: Type.ARRAY,
        items: {type: Type.STRING},
      },
      description:
        'Each row is an array of string values matching columns length. Formula cells start with = like =B2*C2 or =SUM(D2:D8).',
    },
    summaryCards: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          label: {type: Type.STRING},
          formula: {type: Type.STRING, description: 'Formula or static text like =SUM(D2:D8)'},
        },
        required: ['label', 'formula'],
      },
    },
  },
  required: ['sheetTitle', 'description', 'columns', 'rows', 'summaryCards'],
};

export const DOC_CONTENT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: {type: Type.STRING},
    docType: {type: Type.STRING},
    summary: {type: Type.STRING},
    sections: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          heading: {type: Type.STRING},
          content: {type: Type.STRING, description: 'Detailed well-written paragraphs.'},
        },
        required: ['heading', 'content'],
      },
    },
    actionItems: {
      type: Type.ARRAY,
      items: {type: Type.STRING},
    },
  },
  required: ['title', 'docType', 'summary', 'sections', 'actionItems'],
};

export const SOUND_SYNTH_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: {type: Type.STRING},
    category: {
      type: Type.STRING,
      description: 'One of: SFX, Ambient, Music Loop, Sci-Fi, UI Chime, Cinematic',
    },
    description: {type: Type.STRING},
    durationSec: {type: Type.NUMBER, description: 'Total duration between 1.5 and 12 seconds.'},
    bpm: {type: Type.NUMBER, description: 'Tempo in BPM (e.g. 90 to 140).'},
    layers: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: {type: Type.STRING},
          waveform: {
            type: Type.STRING,
            description: 'One of: sine, triangle, sawtooth, square, noise',
          },
          startSec: {type: Type.NUMBER},
          endSec: {type: Type.NUMBER},
          startFreq: {type: Type.NUMBER, description: 'Hz frequency e.g. 60 to 2400'},
          endFreq: {type: Type.NUMBER, description: 'Hz frequency e.g. 60 to 2400'},
          gain: {type: Type.NUMBER, description: 'Volume between 0.05 and 0.6'},
          attackSec: {type: Type.NUMBER},
          decaySec: {type: Type.NUMBER},
          filterType: {
            type: Type.STRING,
            description: 'One of: lowpass, highpass, bandpass, none',
          },
          filterFreq: {type: Type.NUMBER, description: 'Cutoff frequency in Hz e.g. 200 to 8000'},
          notes: {
            type: Type.ARRAY,
            items: {type: Type.NUMBER},
            description: 'Optional sequence of frequencies in Hz for arpeggio/melody steps.',
          },
        },
        required: [
          'name',
          'waveform',
          'startSec',
          'endSec',
          'startFreq',
          'endFreq',
          'gain',
          'attackSec',
          'decaySec',
          'filterType',
          'filterFreq',
        ],
      },
    },
  },
  required: ['title', 'category', 'description', 'durationSec', 'bpm', 'layers'],
};

