import { GoogleGenAI, ThinkingLevel } from "@google/genai";

let cachedClient: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error(
      "GEMINI_API_KEY não configurada no servidor. Configure a chave em Settings > Secrets."
    );
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return cachedClient;
}

export const FREE_MODELS = {
  TEXT_PRIMARY: "gemini-4-hydrogen",
  TEXT_FALLBACK: "gemini-3.1-flash-lite",
  AUDIO_TTS_LITE: "gemini-3.8-flash-lite-tts",
  AUDIO_TTS_PRO: "gemini-3.8-flash-tts",
  AUDIO_TRANSCRIBE: "gemini-3.5-transcribe",
  GPS_GROUNDING: "gemini-4-hydrogen",
  EMBEDDING: "gemini-embedding-2",
} as const;

export type FreeModelName = (typeof FREE_MODELS)[keyof typeof FREE_MODELS];

async function withBackoff<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes("429") ||
        msg.includes("RESOURCE_EXHAUSTED") ||
        msg.includes("503") ||
        msg.includes("UNAVAILABLE");
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 400 * Math.pow(2, attempt)));
    }
  }
  throw lastErr;
}

export interface TextGenerationInput {
  prompt: string;
  systemInstruction?: string;
  preferredModel?: string;
  fastMode?: boolean;
}

export interface TextGenerationResult {
  text: string;
  modelUsed: string;
  fallbackTriggered: boolean;
}

export async function generateFreeText(
  input: TextGenerationInput
): Promise<TextGenerationResult> {
  const ai = getGeminiClient();
  const primaryModel =
    input.preferredModel === FREE_MODELS.TEXT_FALLBACK
      ? FREE_MODELS.TEXT_FALLBACK
      : FREE_MODELS.TEXT_PRIMARY;

  const config: {
    systemInstruction?: string;
    thinkingConfig?: { thinkingLevel: ThinkingLevel };
  } = {};

  if (input.systemInstruction) {
    config.systemInstruction = input.systemInstruction;
  }
  if (input.fastMode && primaryModel === FREE_MODELS.TEXT_PRIMARY) {
    config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
  }

  try {
    const response = await withBackoff(() =>
      ai.models.generateContent({
        model: primaryModel,
        contents: input.prompt,
        config,
      })
    );
    return {
      text: response.text ?? "",
      modelUsed: primaryModel,
      fallbackTriggered: false,
    };
  } catch (err) {
    if (primaryModel !== FREE_MODELS.TEXT_FALLBACK) {
      const fallbackConfig = input.systemInstruction
        ? { systemInstruction: input.systemInstruction }
        : undefined;
      const fallbackResponse = await withBackoff(() =>
        ai.models.generateContent({
          model: FREE_MODELS.TEXT_FALLBACK,
          contents: input.prompt,
          config: fallbackConfig,
        })
      );
      return {
        text: fallbackResponse.text ?? "",
        modelUsed: FREE_MODELS.TEXT_FALLBACK,
        fallbackTriggered: true,
      };
    }
    throw err;
  }
}

export interface TtsInput {
  text: string;
  voiceName?: "Puck" | "Charon" | "Kore" | "Fenrir" | "Zephyr";
  style?: string;
  model?: string;
}

export interface TtsResult {
  audioBase64: string;
  mimeType: string;
  modelUsed: string;
}

export async function generateFreeSpeech(input: TtsInput): Promise<TtsResult> {
  const ai = getGeminiClient();
  const model =
    input.model === FREE_MODELS.AUDIO_TTS_PRO
      ? FREE_MODELS.AUDIO_TTS_PRO
      : FREE_MODELS.AUDIO_TTS_LITE;
  const voiceName = input.voiceName ?? "Kore";

  const response = await withBackoff(() =>
    ai.models.generateContent({
      model,
      contents: [
        {
          role: "user",
          parts: [
            {
              text: input.text,
              ...(input.style ? { speechMetadata: { style: input.style } } : {}),
            },
          ],
        },
      ],
      config: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        },
      },
    })
  );

  const inline = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
  if (!inline?.data) {
    throw new Error("O modelo de áudio não retornou dados WAV.");
  }

  return {
    audioBase64: inline.data,
    mimeType: inline.mimeType || "audio/wav",
    modelUsed: model,
  };
}

export interface TranscribeInput {
  audioBase64: string;
  mimeType: string;
  instruction?: string;
}

export interface TranscribeResult {
  text: string;
  modelUsed: string;
}

export async function transcribeFreeAudio(
  input: TranscribeInput
): Promise<TranscribeResult> {
  const ai = getGeminiClient();
  const cleanBase64 = input.audioBase64.includes(",")
    ? input.audioBase64.split(",")[1]
    : input.audioBase64;

  const response = await withBackoff(() =>
    ai.models.generateContent({
      model: FREE_MODELS.AUDIO_TRANSCRIBE,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: input.mimeType || "audio/webm",
              data: cleanBase64,
            },
          },
          {
            text:
              input.instruction ||
              "Transcreva este áudio com fidelidade mantendo a pontuação natural no idioma falado.",
          },
        ],
      },
    })
  );

  return {
    text: response.text ?? "",
    modelUsed: FREE_MODELS.AUDIO_TRANSCRIBE,
  };
}

export interface GpsGroundingInput {
  query: string;
  latitude: number;
  longitude: number;
  systemInstruction?: string;
}

export interface GpsPlaceLink {
  title: string;
  uri: string;
  snippets: string[];
}

export interface GpsGroundingResult {
  text: string;
  places: GpsPlaceLink[];
  coordinates: { latitude: number; longitude: number };
  modelUsed: string;
}

export async function generateFreeGpsGrounding(
  input: GpsGroundingInput
): Promise<GpsGroundingResult> {
  const ai = getGeminiClient();

  const response = await withBackoff(() =>
    ai.models.generateContent({
      model: FREE_MODELS.GPS_GROUNDING,
      contents: input.query,
      config: {
        ...(input.systemInstruction
          ? { systemInstruction: input.systemInstruction }
          : {}),
        tools: [{ googleMaps: {} }],
        toolConfig: {
          retrievalConfig: {
            latLng: {
              latitude: input.latitude,
              longitude: input.longitude,
            },
          },
        },
      },
    })
  );

  const chunks =
    response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const places: GpsPlaceLink[] = [];

  for (const chunk of chunks) {
    const mapsData = (
      chunk as {
        maps?: {
          uri?: string;
          title?: string;
          placeAnswerSources?: {
            reviewSnippets?: Array<{ content?: string }>;
          };
        };
      }
    ).maps;
    if (mapsData?.uri) {
      const snippets = (mapsData.placeAnswerSources?.reviewSnippets ?? [])
        .map((s) => s.content)
        .filter((s): s is string => Boolean(s));
      places.push({
        title: mapsData.title || "Local no Google Maps",
        uri: mapsData.uri,
        snippets,
      });
    }
  }

  return {
    text: response.text ?? "",
    places,
    coordinates: {
      latitude: input.latitude,
      longitude: input.longitude,
    },
    modelUsed: FREE_MODELS.GPS_GROUNDING,
  };
}
