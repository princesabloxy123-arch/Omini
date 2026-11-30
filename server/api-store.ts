import crypto from "crypto";
import fs from "fs";
import path from "path";
import { FREE_MODELS } from "./gemini.ts";
import { getProfileById, type BackupModality } from "./intelligence-matrix.ts";

export interface GeneratedApiRecord {
  id: string;
  name: string;
  apiKey: string;
  customModel: string;
  baseTextModel: string;
  baseAudioTtsModel: string;
  baseAudioTranscribeModel: string;
  baseGpsModel: string;
  modalities: BackupModality[];
  systemInstruction: string;
  profileCode: string;
  pinned: boolean;
  createdAt: string;
  requestCount: number;
  cacheHits: number;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const DATA_DIR = path.resolve(process.cwd(), ".data");
const STORE_FILE = path.resolve(DATA_DIR, "generated-apis.json");

function ensureStoreDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function generateSecureApiKey(): string {
  const randomPart = crypto.randomBytes(20).toString("hex");
  return `hydro_live_${randomPart}`;
}

function createDefaultPinnedApi(): GeneratedApiRecord {
  return {
    id: `api_${crypto.randomBytes(6).toString("hex")}`,
    name: "API Omni Gratuita (Texto + Áudio + GPS)",
    apiKey: generateSecureApiKey(),
    customModel: "hydro-gemini-4-omni",
    baseTextModel: FREE_MODELS.TEXT_PRIMARY,
    baseAudioTtsModel: FREE_MODELS.AUDIO_TTS_LITE,
    baseAudioTranscribeModel: FREE_MODELS.AUDIO_TRANSCRIBE,
    baseGpsModel: FREE_MODELS.GPS_GROUNDING,
    modalities: ["text", "audio-tts", "audio-transcribe", "gps"],
    systemInstruction:
      "Assistente completo multi-operação (Texto, Áudio e GPS) operando com roteamento gratuito Hydrogen e proteção de cache anti-cota.",
    profileCode: "BKP-0001",
    pinned: true,
    createdAt: new Date().toISOString(),
    requestCount: 0,
    cacheHits: 0,
  };
}

let apisMemory: GeneratedApiRecord[] | null = null;
const responseCache = new Map<string, CacheEntry<unknown>>();
const MAX_CACHE_ENTRIES = 1500;

function loadApis(): GeneratedApiRecord[] {
  if (apisMemory) return apisMemory;
  ensureStoreDir();
  if (fs.existsSync(STORE_FILE)) {
    try {
      const raw = fs.readFileSync(STORE_FILE, "utf8");
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        apisMemory = parsed;
        return apisMemory;
      }
    } catch {
      // fallback to fresh default store
    }
  }
  const initial = [createDefaultPinnedApi()];
  apisMemory = initial;
  persistApis(initial);
  return initial;
}

function persistApis(records: GeneratedApiRecord[]) {
  ensureStoreDir();
  if (!STORE_FILE.startsWith(DATA_DIR + path.sep)) {
    throw new Error("Caminho de armazenamento inválido.");
  }
  fs.writeFileSync(STORE_FILE, JSON.stringify(records, null, 2), "utf8");
}

export function listGeneratedApis(): GeneratedApiRecord[] {
  return [...loadApis()].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export function createGeneratedApi(input: {
  name?: string;
  customModel?: string;
  profileId?: string;
  modalities?: BackupModality[];
  systemInstruction?: string;
  pinned?: boolean;
}): GeneratedApiRecord {
  const records = loadApis();
  const profile = input.profileId ? getProfileById(input.profileId) : undefined;

  const cleanName =
    (input.name || "").trim() ||
    (profile
      ? profile.title.split("—")[0].trim()
      : `API Customizada #${records.length + 1}`);

  const cleanModel =
    (input.customModel || "").trim().toLowerCase().replace(/[^a-z0-9._-]+/g, "-") ||
    profile?.customModelAlias ||
    `hydro-custom-${crypto.randomBytes(3).toString("hex")}`;

  const modalities: BackupModality[] =
    Array.isArray(input.modalities) && input.modalities.length > 0
      ? input.modalities
      : ["text", "audio-tts", "audio-transcribe", "gps"];

  const record: GeneratedApiRecord = {
    id: `api_${crypto.randomBytes(6).toString("hex")}`,
    name: cleanName,
    apiKey: generateSecureApiKey(),
    customModel: cleanModel,
    baseTextModel: FREE_MODELS.TEXT_PRIMARY,
    baseAudioTtsModel:
      profile?.upstreamModel === FREE_MODELS.AUDIO_TTS_PRO
        ? FREE_MODELS.AUDIO_TTS_PRO
        : FREE_MODELS.AUDIO_TTS_LITE,
    baseAudioTranscribeModel: FREE_MODELS.AUDIO_TRANSCRIBE,
    baseGpsModel: FREE_MODELS.GPS_GROUNDING,
    modalities,
    systemInstruction:
      (input.systemInstruction || "").trim() ||
      profile?.systemPrompt ||
      "Assistente multi-operação gratuito com suporte a Texto, Áudio e GPS.",
    profileCode: profile?.code || "BKP-0001",
    pinned: input.pinned !== false,
    createdAt: new Date().toISOString(),
    requestCount: 0,
    cacheHits: 0,
  };

  records.unshift(record);
  persistApis(records);
  return record;
}

export function togglePinApi(id: string): GeneratedApiRecord | null {
  const records = loadApis();
  const target = records.find((r) => r.id === id);
  if (!target) return null;
  target.pinned = !target.pinned;
  persistApis(records);
  return target;
}

export function rotateApiKey(id: string): GeneratedApiRecord | null {
  const records = loadApis();
  const target = records.find((r) => r.id === id);
  if (!target) return null;
  target.apiKey = generateSecureApiKey();
  persistApis(records);
  return target;
}

export function deleteGeneratedApi(id: string): boolean {
  const records = loadApis();
  const idx = records.findIndex((r) => r.id === id);
  if (idx === -1) return false;
  records.splice(idx, 1);
  if (records.length === 0) {
    records.push(createDefaultPinnedApi());
  }
  persistApis(records);
  return true;
}

export function findApiByKey(apiKey: string): GeneratedApiRecord | undefined {
  return loadApis().find((r) => r.apiKey === apiKey);
}

export function recordApiUsage(id: string, wasCacheHit: boolean) {
  const records = loadApis();
  const target = records.find((r) => r.id === id);
  if (!target) return;
  target.requestCount += 1;
  if (wasCacheHit) {
    target.cacheHits += 1;
  }
  persistApis(records);
}

export function getCachedResult<T>(cacheKey: string): T | null {
  const entry = responseCache.get(cacheKey);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    responseCache.delete(cacheKey);
    return null;
  }
  return entry.value as T;
}

export function setCachedResult<T>(
  cacheKey: string,
  value: T,
  ttlSeconds = 1800
): void {
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = responseCache.keys().next().value;
    if (firstKey) responseCache.delete(firstKey);
  }
  responseCache.set(cacheKey, {
    value,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
}

export function getGatewayStats() {
  const records = loadApis();
  const totalRequests = records.reduce((sum, r) => sum + r.requestCount, 0);
  const totalCacheHits = records.reduce((sum, r) => sum + r.cacheHits, 0);
  return {
    totalGeneratedApis: records.length,
    pinnedApisCount: records.filter((r) => r.pinned).length,
    totalRequests,
    totalCacheHits,
    activeCacheEntries: responseCache.size,
  };
}
