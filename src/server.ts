import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import {join} from 'node:path';
import {
  APP_BUILDER_SCHEMA,
  DOC_CONTENT_SCHEMA,
  IMAGE_VECTOR_SCHEMA,
  PDF_REPORT_SCHEMA,
  SHEETS_DATA_SCHEMA,
  SLIDES_DECK_SCHEMA,
  SOUND_SYNTH_SCHEMA,
  VIDEO_STORYBOARD_SCHEMA,
  buildThinkingConfig,
  extractApiErrorMessage,
  getGeminiClient,
  getTtsGeminiClient,
  parseJsonSafe,
  resolveModelProfile,
  toGeminiContents,
  type ChatTurnInput,
} from './server/gemini';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine();

app.use(express.json({limit: '15mb'}));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ok: true, freeTierModels: ['gemini-4-hydrogen', 'gemini-3.5-flash-lite']});
});

// 1. Smart Multi-turn Chat (with optional Google Search grounding & attachments)
app.post('/api/chat', async (req, res) => {
  const startedAt = Date.now();
  try {
    const {history, modelProfile, useSearch, systemInstruction} = req.body as {
      history?: ChatTurnInput[];
      modelProfile?: string;
      useSearch?: boolean;
      systemInstruction?: string;
    };

    if (!Array.isArray(history) || history.length === 0) {
      res.status(400).json({error: 'Please enter a message to start chatting.'});
      return;
    }

    const resolved = resolveModelProfile(modelProfile);
    const ai = getGeminiClient();
    const enableSearch = Boolean(useSearch || resolved.useSearch);

    const thinkingConfig = buildThinkingConfig(resolved);
    const config: Record<string, unknown> = {
      systemInstruction:
        systemInstruction?.trim() ||
        'You are a highly intelligent, accurate, and clear AI assistant inside AI Studio.com. Format responses cleanly with Markdown headings, lists, and fenced code blocks where helpful.',
    };
    if (thinkingConfig) {
      config['thinkingConfig'] = thinkingConfig;
    }
    if (enableSearch) {
      config['tools'] = [{googleSearch: {}}];
    }

    const response = await ai.models.generateContent({
      model: resolved.model,
      contents: toGeminiContents(history),
      config,
    });

    const groundingChunks =
      response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const sources = groundingChunks
      .map((chunk) => chunk.web)
      .filter((w): w is {uri: string; title?: string} => Boolean(w?.uri))
      .map((w) => ({uri: w.uri, title: w.title || w.uri}));

    res.json({
      text: response.text ?? 'No response was generated.',
      sources,
      modelUsed: resolved.label,
      durationMs: Date.now() - startedAt,
    });
  } catch (err) {
    console.error('Chat error:', err);
    res.status(500).json({error: extractApiErrorMessage(err)});
  }
});

// 1b. Streaming Smart Chat (SSE for instant first-token latency)
app.post('/api/chat/stream', async (req, res) => {
  const startedAt = Date.now();
  try {
    const {history, modelProfile, useSearch, systemInstruction} = req.body as {
      history?: ChatTurnInput[];
      modelProfile?: string;
      useSearch?: boolean;
      systemInstruction?: string;
    };

    if (!Array.isArray(history) || history.length === 0) {
      res.status(400).json({error: 'Please enter a message to start chatting.'});
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const resolved = resolveModelProfile(modelProfile);
    const ai = getGeminiClient();
    const enableSearch = Boolean(useSearch || resolved.useSearch);
    const thinkingConfig = buildThinkingConfig(resolved);

    const config: Record<string, unknown> = {
      systemInstruction:
        systemInstruction?.trim() ||
        'You are a highly intelligent, accurate, and clear AI assistant inside AI Studio.com. Format responses cleanly with Markdown headings, lists, and fenced code blocks where helpful.',
    };
    if (thinkingConfig) {
      config['thinkingConfig'] = thinkingConfig;
    }
    if (enableSearch) {
      config['tools'] = [{googleSearch: {}}];
    }

    const stream = await ai.models.generateContentStream({
      model: resolved.model,
      contents: toGeminiContents(history),
      config,
    });

    const sourceMap = new Map<string, {uri: string; title: string}>();
    for await (const chunk of stream) {
      if (chunk.text) {
        res.write(`data: ${JSON.stringify({type: 'delta', text: chunk.text})}\n\n`);
      }
      const chunks = chunk.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      for (const gc of chunks) {
        if (gc.web?.uri) {
          sourceMap.set(gc.web.uri, {uri: gc.web.uri, title: gc.web.title || gc.web.uri});
        }
      }
    }

    res.write(
      `data: ${JSON.stringify({
        type: 'done',
        sources: Array.from(sourceMap.values()),
        modelUsed: resolved.label,
        durationMs: Date.now() - startedAt,
      })}\n\n`,
    );
    res.end();
  } catch (err) {
    console.error('Stream chat error:', err);
    if (!res.headersSent) {
      res.status(500).json({error: extractApiErrorMessage(err)});
    } else {
      res.write(`data: ${JSON.stringify({type: 'error', error: extractApiErrorMessage(err)})}\n\n`);
      res.end();
    }
  }
});

// 2. Surprise Me prompt generator
app.post('/api/surprise', async (req, res) => {
  try {
    const {mode} = req.body as {mode?: string};
    const ai = getGeminiClient();
    const targetMode = mode || 'app';
    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: `Generate 1 creative, specific, practical prompt for an AI ${targetMode} generator. Output only the raw prompt sentence (15-28 words), no quotes, no preamble.`,
    });
    res.json({prompt: (response.text ?? '').trim()});
  } catch (err) {
    console.error('Surprise error:', err);
    res.status(500).json({error: extractApiErrorMessage(err)});
  }
});

// 3. App Builder (generates or updates complete interactive HTML5 web app)
app.post('/api/build-app', async (req, res) => {
  const startedAt = Date.now();
  try {
    const {prompt, existingHtml, modelProfile, attachments} = req.body as {
      prompt?: string;
      existingHtml?: string;
      modelProfile?: string;
      attachments?: {mimeType: string; data: string}[];
    };

    if (!prompt?.trim()) {
      res.status(400).json({error: 'Please describe the app you want to build.'});
      return;
    }

    const resolved = resolveModelProfile(modelProfile);
    const ai = getGeminiClient();

    const parts: ({text: string} | {inlineData: {mimeType: string; data: string}})[] = [];
    if (attachments?.length) {
      for (const att of attachments) {
        parts.push({inlineData: {mimeType: att.mimeType, data: att.data}});
      }
    }

    const instruction = existingHtml
      ? `Update and improve the existing web application below based on the user request.\n\nUser request: ${prompt}\n\nExisting HTML:\n${existingHtml}`
      : `Build a complete, polished, interactive single-file HTML5 web application for: ${prompt}`;

    parts.push({
      text: `${instruction}

Requirements for htmlCode:
- Must be a full <!DOCTYPE html> document with clean CSS (can use inline <style> or Tailwind CDN https://cdn.tailwindcss.com) and interactive vanilla JavaScript.
- Must work immediately inside a sandboxed iframe with zero external API keys or broken external images (use inline SVG or CSS art instead of external image URLs).
- Must have real interactive state, responsive layout, high contrast typography, and clean visual polish.`,
    });

    const response = await ai.models.generateContent({
      model: resolved.model,
      contents: [{role: 'user', parts}],
      config: {
        systemInstruction:
          'You are a principal full-stack web engineer. Return valid JSON matching the requested schema.',
        responseMimeType: 'application/json',
        responseSchema: APP_BUILDER_SCHEMA,
        ...(buildThinkingConfig(resolved) ? {thinkingConfig: buildThinkingConfig(resolved)} : {}),
      },
    });

    const data = parseJsonSafe<{
      title: string;
      summary: string;
      features: string[];
      htmlCode: string;
    }>(response.text, 'Failed to generate application code.');

    res.json({...data, modelUsed: resolved.label, durationMs: Date.now() - startedAt});
  } catch (err) {
    console.error('Build app error:', err);
    res.status(500).json({error: extractApiErrorMessage(err)});
  }
});

// 4. Image Studio (Create or Edit layered vector SVG artwork, optional reference image)
app.post('/api/generate-image', async (req, res) => {
  const startedAt = Date.now();
  try {
    const {prompt, aspectRatio, style, modelProfile, existingSvg, referenceImage} = req.body as {
      prompt?: string;
      aspectRatio?: string;
      style?: string;
      modelProfile?: string;
      existingSvg?: string;
      referenceImage?: {mimeType: string; data: string};
    };

    if (!prompt?.trim()) {
      res.status(400).json({error: 'Please enter an image prompt or edit instruction.'});
      return;
    }

    const ratioMap: Record<string, {w: number; h: number}> = {
      '1:1': {w: 1024, h: 1024},
      '16:9': {w: 1280, h: 720},
      '4:3': {w: 1024, h: 768},
      '9:16': {w: 720, h: 1280},
    };
    const dims = ratioMap[aspectRatio ?? '1:1'] ?? ratioMap['1:1'];
    const resolved = resolveModelProfile(modelProfile);
    const ai = getGeminiClient();

    const parts: ({text: string} | {inlineData: {mimeType: string; data: string}})[] = [];
    if (referenceImage?.data) {
      parts.push({inlineData: {mimeType: referenceImage.mimeType, data: referenceImage.data}});
    }

    const instruction = existingSvg
      ? `Edit and enhance the existing SVG artwork below according to this request: "${prompt}".
Keep viewBox="0 0 ${dims.w} ${dims.h}" and preserve harmonious lighting and composition while applying all requested additions or modifications.

Existing SVG:
${existingSvg}`
      : `Create a museum-grade, richly layered SVG illustration for: "${prompt}".
Visual style: ${style || 'Editorial Vector Art'}.
Canvas dimensions: width=${dims.w}, height=${dims.h}, viewBox="0 0 ${dims.w} ${dims.h}".

Artwork quality rules:
- Use <defs> with multi-stop <linearGradient>, <radialGradient>, <filter> (glow, soft blur, drop-shadow), and clipPaths.
- Build depth with foreground, midground, atmospheric lighting, and rich geometric + organic Bezier paths.
- Ensure every element is strictly inside the viewBox="0 0 ${dims.w} ${dims.h}" with a full background rect.
- Never reference external URLs or <img> tags inside the SVG.`;

    parts.push({text: instruction});

    const response = await ai.models.generateContent({
      model: resolved.model,
      contents: [{role: 'user', parts}],
      config: {
        systemInstruction:
          'You are an award-winning vector illustrator and creative director. Produce crisp, detailed, valid SVG markup inside the JSON schema.',
        responseMimeType: 'application/json',
        responseSchema: IMAGE_VECTOR_SCHEMA,
        ...(buildThinkingConfig(resolved) ? {thinkingConfig: buildThinkingConfig(resolved)} : {}),
      },
    });

    const data = parseJsonSafe<{
      title: string;
      style: string;
      caption: string;
      palette: string[];
      width: number;
      height: number;
      svgMarkup: string;
    }>(response.text, 'Failed to generate vector artwork.');

    res.json({...data, modelUsed: resolved.label, durationMs: Date.now() - startedAt});
  } catch (err) {
    console.error('Image studio error:', err);
    res.status(500).json({error: extractApiErrorMessage(err)});
  }
});

// 5. Video & Motion Studio (Create or AI Edit multi-scene animated Canvas Video)
app.post('/api/generate-video', async (req, res) => {
  const startedAt = Date.now();
  try {
    const {prompt, aspectRatio, modelProfile, existingData} = req.body as {
      prompt?: string;
      aspectRatio?: string;
      modelProfile?: string;
      existingData?: Record<string, unknown>;
    };

    if (!prompt?.trim()) {
      res.status(400).json({error: 'Please enter a video concept or edit instruction.'});
      return;
    }

    const resolved = resolveModelProfile(modelProfile);
    const ai = getGeminiClient();

    const contentPrompt = existingData
      ? `Edit and update the existing animated video storyboard below according to this instruction: "${prompt}". Preserve valid hex colors, motionType, particleStyle, and cameraMove values.\n\nExisting Video JSON:\n${JSON.stringify(existingData)}`
      : `Direct a 4-to-5 scene animated motion video for: "${prompt}".
Aspect ratio: ${aspectRatio === '9:16' ? '9:16' : '16:9'}.
Make each scene visually distinct with harmonious cinematic gradients (hex colors), smooth motion types, particle atmosphere, crisp short title overlays, and clear voiceover narration lines.`;

    const response = await ai.models.generateContent({
      model: resolved.model,
      contents: contentPrompt,
      config: {
        systemInstruction:
          'You are a motion graphics director. Return structured JSON for a multi-scene animated video storyboard.',
        responseMimeType: 'application/json',
        responseSchema: VIDEO_STORYBOARD_SCHEMA,
        ...(buildThinkingConfig(resolved) ? {thinkingConfig: buildThinkingConfig(resolved)} : {}),
      },
    });

    const data = parseJsonSafe<{
      title: string;
      summary: string;
      aspectRatio: string;
      scenes: unknown[];
    }>(response.text, 'Failed to generate video storyboard.');

    res.json({...data, modelUsed: resolved.label, durationMs: Date.now() - startedAt});
  } catch (err) {
    console.error('Video studio error:', err);
    res.status(500).json({error: extractApiErrorMessage(err)});
  }
});

// 6. PDF Report Studio (Create or AI Edit)
app.post('/api/generate-pdf', async (req, res) => {
  const startedAt = Date.now();
  try {
    const {prompt, modelProfile, existingData} = req.body as {
      prompt?: string;
      modelProfile?: string;
      existingData?: Record<string, unknown>;
    };
    if (!prompt?.trim()) {
      res.status(400).json({error: 'Please describe the PDF document you want to generate or edit.'});
      return;
    }
    const resolved = resolveModelProfile(modelProfile);
    const ai = getGeminiClient();

    const contentPrompt = existingData
      ? `Update and edit the existing PDF report below according to this instruction: "${prompt}". Preserve unchanged sections while applying the requested changes cleanly.\n\nExisting PDF JSON:\n${JSON.stringify(existingData)}`
      : `Create a publication-ready, executive-grade structured PDF report for: "${prompt}". Include concrete metrics, well-researched prose sections, bullet points, and at least one structured data table.`;

    const response = await ai.models.generateContent({
      model: resolved.model,
      contents: contentPrompt,
      config: {
        systemInstruction:
          'You are an executive analyst and technical publisher. Return structured JSON for a multi-section A4 PDF report.',
        responseMimeType: 'application/json',
        responseSchema: PDF_REPORT_SCHEMA,
        ...(buildThinkingConfig(resolved) ? {thinkingConfig: buildThinkingConfig(resolved)} : {}),
      },
    });

    const data = parseJsonSafe<Record<string, unknown>>(
      response.text,
      'Failed to generate PDF report.',
    );
    res.json({...data, modelUsed: resolved.label, durationMs: Date.now() - startedAt});
  } catch (err) {
    console.error('PDF studio error:', err);
    res.status(500).json({error: extractApiErrorMessage(err)});
  }
});

// 7. Slides Deck Studio (Create or AI Edit)
app.post('/api/generate-slides', async (req, res) => {
  const startedAt = Date.now();
  try {
    const {prompt, slideCount, modelProfile, existingData} = req.body as {
      prompt?: string;
      slideCount?: number;
      modelProfile?: string;
      existingData?: Record<string, unknown>;
    };
    if (!prompt?.trim()) {
      res.status(400).json({error: 'Please describe your presentation topic or edit instruction.'});
      return;
    }
    const count = Math.min(Math.max(Number(slideCount) || 7, 4), 12);
    const resolved = resolveModelProfile(modelProfile);
    const ai = getGeminiClient();

    const contentPrompt = existingData
      ? `Edit and improve the existing presentation deck below according to this request: "${prompt}". Keep the JSON structure valid and coherent.\n\nExisting Deck JSON:\n${JSON.stringify(existingData)}`
      : `Create a compelling ${count}-slide presentation deck about: "${prompt}".
Vary the slide layouts across: "title" (slide 1), "metrics", "split" (with leftTitle/leftPoints and rightTitle/rightPoints), "timeline", "bullets", and "closing" (last slide). Keep slide text crisp, scannable, and include detailed speakerNotes for each slide.`;

    const response = await ai.models.generateContent({
      model: resolved.model,
      contents: contentPrompt,
      config: {
        systemInstruction:
          'You are a presentation strategist. Return structured JSON matching the slide deck schema.',
        responseMimeType: 'application/json',
        responseSchema: SLIDES_DECK_SCHEMA,
        ...(buildThinkingConfig(resolved) ? {thinkingConfig: buildThinkingConfig(resolved)} : {}),
      },
    });

    const data = parseJsonSafe<Record<string, unknown>>(
      response.text,
      'Failed to generate presentation deck.',
    );
    res.json({...data, modelUsed: resolved.label, durationMs: Date.now() - startedAt});
  } catch (err) {
    console.error('Slides studio error:', err);
    res.status(500).json({error: extractApiErrorMessage(err)});
  }
});

// 8. Sheets & Formulas Studio (Create or AI Edit)
app.post('/api/generate-sheets', async (req, res) => {
  const startedAt = Date.now();
  try {
    const {prompt, modelProfile, existingData} = req.body as {
      prompt?: string;
      modelProfile?: string;
      existingData?: Record<string, unknown>;
    };
    if (!prompt?.trim()) {
      res.status(400).json({error: 'Please describe the spreadsheet you want to create or edit.'});
      return;
    }
    const resolved = resolveModelProfile(modelProfile);
    const ai = getGeminiClient();

    const contentPrompt = existingData
      ? `Modify and update the existing spreadsheet below according to this request: "${prompt}". Keep formulas valid (=SUM, =AVERAGE, =B2*C2 using row 2 as first data row) and numeric strings unformatted.\n\nExisting Sheet JSON:\n${JSON.stringify(existingData)}`
      : `Generate a structured, realistic interactive spreadsheet with 8 to 12 rows for: "${prompt}".
Use spreadsheet formulas starting with "=" where appropriate (e.g. "=B2*C2", "=SUM(D2:D9)", "=AVERAGE(C2:C9)") using 1-based header row = row 1, first data row = row 2, columns A, B, C, D, etc.
For numeric cells without formulas, output plain numeric strings like "1250" or "0.18" so formulas evaluate cleanly.`;

    const response = await ai.models.generateContent({
      model: resolved.model,
      contents: contentPrompt,
      config: {
        systemInstruction:
          'You are a financial and data modeling analyst. Return structured JSON matching the spreadsheet schema.',
        responseMimeType: 'application/json',
        responseSchema: SHEETS_DATA_SCHEMA,
        ...(buildThinkingConfig(resolved) ? {thinkingConfig: buildThinkingConfig(resolved)} : {}),
      },
    });

    const data = parseJsonSafe<Record<string, unknown>>(
      response.text,
      'Failed to generate spreadsheet.',
    );
    res.json({...data, modelUsed: resolved.label, durationMs: Date.now() - startedAt});
  } catch (err) {
    console.error('Sheets studio error:', err);
    res.status(500).json({error: extractApiErrorMessage(err)});
  }
});

// 9. Docs Studio (Create & Transform)
app.post('/api/generate-doc', async (req, res) => {
  const startedAt = Date.now();
  try {
    const {prompt, modelProfile} = req.body as {prompt?: string; modelProfile?: string};
    if (!prompt?.trim()) {
      res.status(400).json({error: 'Please describe the document you want to write.'});
      return;
    }
    const resolved = resolveModelProfile(modelProfile);
    const ai = getGeminiClient();

    const response = await ai.models.generateContent({
      model: resolved.model,
      contents: `Write a thorough, well-structured professional document for: "${prompt}". Include a clear title, document type, concise summary, 4 to 6 rich prose sections, and actionable next steps.`,
      config: {
        systemInstruction:
          'You are a senior editor and subject-matter expert. Return structured JSON matching the document schema.',
        responseMimeType: 'application/json',
        responseSchema: DOC_CONTENT_SCHEMA,
        ...(buildThinkingConfig(resolved) ? {thinkingConfig: buildThinkingConfig(resolved)} : {}),
      },
    });

    const data = parseJsonSafe<Record<string, unknown>>(
      response.text,
      'Failed to generate document.',
    );
    res.json({...data, modelUsed: resolved.label, durationMs: Date.now() - startedAt});
  } catch (err) {
    console.error('Docs studio error:', err);
    res.status(500).json({error: extractApiErrorMessage(err)});
  }
});

app.post('/api/transform-doc', async (req, res) => {
  const startedAt = Date.now();
  try {
    const {doc, action, modelProfile} = req.body as {
      doc?: Record<string, unknown>;
      action?: string;
      modelProfile?: string;
    };
    if (!doc || !action) {
      res.status(400).json({error: 'Document and action are required.'});
      return;
    }
    const resolved = resolveModelProfile(modelProfile);
    const ai = getGeminiClient();

    const response = await ai.models.generateContent({
      model: resolved.model,
      contents: `Transform the following document using this instruction: "${action}". Keep the JSON structure intact and elevate clarity and depth.\n\nDocument JSON:\n${JSON.stringify(doc)}`,
      config: {
        systemInstruction: 'You are a senior editor. Return valid JSON matching the document schema.',
        responseMimeType: 'application/json',
        responseSchema: DOC_CONTENT_SCHEMA,
        ...(buildThinkingConfig(resolved) ? {thinkingConfig: buildThinkingConfig(resolved)} : {}),
      },
    });

    const data = parseJsonSafe<Record<string, unknown>>(
      response.text,
      'Failed to transform document.',
    );
    res.json({...data, modelUsed: resolved.label, durationMs: Date.now() - startedAt});
  } catch (err) {
    console.error('Transform doc error:', err);
    res.status(500).json({error: extractApiErrorMessage(err)});
  }
});

// 10. Voice Studio — Single-Speaker TTS (all Gemini voices + custom style)
app.post('/api/tts', async (req, res) => {
  const startedAt = Date.now();
  try {
    const {text, voiceName, style, useExpressiveModel} = req.body as {
      text?: string;
      voiceName?: string;
      style?: string;
      useExpressiveModel?: boolean;
    };

    if (!text?.trim()) {
      res.status(400).json({error: 'Please enter text to synthesize speech.'});
      return;
    }

    const allowedVoices = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];
    const selectedVoice = allowedVoices.includes(voiceName ?? '') ? voiceName! : 'Kore';
    const model = useExpressiveModel ? 'gemini-3.8-flash-tts' : 'gemini-3.8-flash-lite-tts';
    const ttsAi = getTtsGeminiClient();

    const partPayload: Record<string, unknown> = {text: text.trim()};
    if (style?.trim()) {
      partPayload['speechMetadata'] = {style: style.trim()};
    }

    const response = await ttsAi.models.generateContent({
      model,
      contents: [
        {
          role: 'user',
          parts: [partPayload as {text: string}],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {voiceName: selectedVoice},
          },
        },
      },
    });

    const base64Audio =
      response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      res.status(500).json({error: 'No audio data was returned by the speech model.'});
      return;
    }

    res.json({
      audioDataUrl: `data:audio/wav;base64,${base64Audio}`,
      voiceName: selectedVoice,
      modelUsed: model,
      durationMs: Date.now() - startedAt,
    });
  } catch (err) {
    console.error('TTS error:', err);
    res.status(500).json({error: extractApiErrorMessage(err)});
  }
});

// 11. Voice Studio — Generate Dual-Speaker Dialogue Script
app.post('/api/tts-script', async (req, res) => {
  const startedAt = Date.now();
  try {
    const {topic, speakerA, speakerB} = req.body as {
      topic?: string;
      speakerA?: string;
      speakerB?: string;
    };
    if (!topic?.trim()) {
      res.status(400).json({error: 'Please enter a podcast or dialogue topic.'});
      return;
    }
    const hostA = (speakerA || 'Alex').trim();
    const hostB = (speakerB || 'Sam').trim();
    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Write a natural, engaging 6-turn podcast dialogue between "${hostA}" and "${hostB}" about: "${topic}".
Include occasional natural cues like <breath>, <laugh>, |yeah|, or |mhm| where natural. Keep each turn concise (1-2 sentences).`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT' as never,
          properties: {
            lines: {
              type: 'ARRAY' as never,
              items: {
                type: 'OBJECT' as never,
                properties: {
                  speaker: {type: 'STRING' as never},
                  text: {type: 'STRING' as never},
                },
                required: ['speaker', 'text'],
              },
            },
          },
          required: ['lines'],
        },
      },
    });
    const data = parseJsonSafe<{lines: {speaker: string; text: string}[]}>(
      response.text,
      'Failed to write dialogue script.',
    );
    res.json({...data, durationMs: Date.now() - startedAt});
  } catch (err) {
    console.error('TTS script error:', err);
    res.status(500).json({error: extractApiErrorMessage(err)});
  }
});

// 12. Voice Studio — Multi-Speaker Podcast TTS (gemini-3.8-flash-tts)
app.post('/api/tts-podcast', async (req, res) => {
  const startedAt = Date.now();
  try {
    const {speakerA, voiceA, styleA, speakerB, voiceB, styleB, lines} = req.body as {
      speakerA?: string;
      voiceA?: string;
      styleA?: string;
      speakerB?: string;
      voiceB?: string;
      styleB?: string;
      lines?: {speaker: string; text: string}[];
    };

    if (!Array.isArray(lines) || lines.length === 0) {
      res.status(400).json({error: 'Please provide dialogue lines for the two speakers.'});
      return;
    }

    const allowedVoices = ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'];
    const nameA = (speakerA || 'Alex').trim();
    const nameB = (speakerB || 'Sam').trim();
    const vA = allowedVoices.includes(voiceA ?? '') ? voiceA! : 'Puck';
    const vB = allowedVoices.includes(voiceB ?? '') ? voiceB! : 'Kore';

    const parts = lines
      .filter((l) => l.text?.trim())
      .map((l) => {
        const isA = l.speaker.trim().toLowerCase() === nameA.toLowerCase();
        const speakerName = isA ? nameA : nameB;
        const speakerStyle = isA
          ? styleA?.trim() || 'Warm, articulate, engaging host'
          : styleB?.trim() || 'Curious, thoughtful co-host';
        return {
          text: `${speakerName}: ${l.text.trim()}`,
          speechMetadata: {
            speaker: speakerName,
            style: speakerStyle,
          },
        };
      });

    const ttsAi = getTtsGeminiClient();
    const response = await ttsAi.models.generateContent({
      model: 'gemini-3.8-flash-tts',
      contents: [{role: 'user', parts: parts as never}],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          multiSpeakerVoiceConfig: {
            speakerVoiceConfigs: [
              {
                speaker: nameA,
                voiceConfig: {prebuiltVoiceConfig: {voiceName: vA}},
              },
              {
                speaker: nameB,
                voiceConfig: {prebuiltVoiceConfig: {voiceName: vB}},
              },
            ],
          },
        },
      },
    });

    const base64Audio =
      response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      res.status(500).json({error: 'No multi-speaker audio returned.'});
      return;
    }

    res.json({
      audioDataUrl: `data:audio/wav;base64,${base64Audio}`,
      modelUsed: 'gemini-3.8-flash-tts',
      durationMs: Date.now() - startedAt,
    });
  } catch (err) {
    console.error('Podcast TTS error:', err);
    res.status(500).json({error: extractApiErrorMessage(err)});
  }
});

// 13. Audio Transcription (gemini-3.5-transcribe)
app.post('/api/transcribe', async (req, res) => {
  const startedAt = Date.now();
  try {
    const {audioBase64, mimeType, instruction} = req.body as {
      audioBase64?: string;
      mimeType?: string;
      instruction?: string;
    };
    if (!audioBase64 || !mimeType) {
      res.status(400).json({error: 'Audio data and MIME type are required.'});
      return;
    }
    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: {
        parts: [
          {inlineData: {mimeType, data: audioBase64}},
          {
            text:
              instruction?.trim() ||
              'Transcribe this audio accurately with proper punctuation and speaker breaks if multiple speakers are heard.',
          },
        ],
      },
    });
    res.json({
      transcript: response.text ?? '',
      modelUsed: 'gemini-3.5-transcribe',
      durationMs: Date.now() - startedAt,
    });
  } catch (err) {
    console.error('Transcribe error:', err);
    res.status(500).json({error: extractApiErrorMessage(err)});
  }
});

// 14. Sound & Music Creator (AI-synthesized multi-layer Web Audio patch + WAV export)
app.post('/api/generate-sound', async (req, res) => {
  const startedAt = Date.now();
  try {
    const {prompt, category, modelProfile, existingData} = req.body as {
      prompt?: string;
      category?: string;
      modelProfile?: string;
      existingData?: Record<string, unknown>;
    };

    if (!prompt?.trim()) {
      res.status(400).json({error: 'Please describe the sound or music loop you want to create.'});
      return;
    }

    const resolved = resolveModelProfile(modelProfile);
    const ai = getGeminiClient();

    const contentPrompt = existingData
      ? `Edit and update the existing Web Audio synthesizer patch below according to this request: "${prompt}". Keep all frequencies (Hz), gains (0.05 to 0.55), and layer timings valid.\n\nExisting Sound Patch JSON:\n${JSON.stringify(existingData)}`
      : `Design a rich, multi-layered Web Audio synthesizer sound patch for: "${prompt}".
Category: ${category || 'SFX'}.
Include 2 to 5 complementary synthesis layers (sub-bass, harmonic tone, noise sweep, or rhythmic arpeggio notes array in Hz) that blend musically or cinematically.`;

    const response = await ai.models.generateContent({
      model: resolved.model,
      contents: contentPrompt,
      config: {
        systemInstruction:
          'You are an expert audio synthesis engineer and sound designer. Return structured JSON for a playable Web Audio patch.',
        responseMimeType: 'application/json',
        responseSchema: SOUND_SYNTH_SCHEMA,
        ...(buildThinkingConfig(resolved) ? {thinkingConfig: buildThinkingConfig(resolved)} : {}),
      },
    });

    const data = parseJsonSafe<Record<string, unknown>>(
      response.text,
      'Failed to generate sound patch.',
    );
    res.json({...data, modelUsed: resolved.label, durationMs: Date.now() - startedAt});
  } catch (err) {
    console.error('Sound creator error:', err);
    res.status(500).json({error: extractApiErrorMessage(err)});
  }
});

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) =>
      response ? writeResponseToNodeResponse(response, res) : next(),
    )
    .catch(next);
});

if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }
    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

export const reqHandler = createNodeRequestHandler(app);
