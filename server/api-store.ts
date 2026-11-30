import crypto from "crypto";
import fs from "fs";
import os from "os";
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

interface SignedKeyPayload {
  id: string;
  m: string;
  pc: string;
  mod: BackupModality[];
  tts: string;
}

const IS_VERCEL = Boolean(process.env.VERCEL || process.env.NOW_REGION);
const DATA_DIR = IS_VERCEL
  ? path.resolve(os.tmpdir(), "hydrogenforge-data")
  : path.resolve(process.cwd(), ".data");
const STORE_FILE = path.resolve(DATA_DIR, "generated-apis.json");

function getSigningSecret(): string {
  return (
    process.env.API_SIGNING_SECRET ||
    process.env.GEMINI_API_KEY ||
    "hydrogenforge-stateless-gateway-key"
  );
}

function signKeyPayload(payload: SignedKeyPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(encoded)
    .digest("base64url")
    .slice(0, 16);
  return `hydro_live_${encoded}.${sig}`;
}

function verifyStatelessApiKey(apiKey: string): GeneratedApiRecord | null {
  if (!apiKey.startsWith("hydro_live_")) return null;
  const body = apiKey.slice("hydro_live_".length);
  const dotIdx = body.lastIndexOf(".");
  if (dotIdx <= 0) return null;

  const encoded = body.slice(0, dotIdx);
  const sig = body.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(encoded)
    .digest("base64url")
    .slice(0, 16);

  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as Partial<SignedKeyPayload>;
    if (!parsed.id || !parsed.m) return null;
    const profile = parsed.pc ? getProfileById(parsed.pc) : undefined;
    return {
      id: parsed.id,
      name: profile ? profile.title.split("—")[0].trim() : "API Customizada",
      apiKey,
      customModel: parsed.m,
      baseTextModel: FREE_MODELS.TEXT_PRIMARY,
      baseAudioTtsModel:
        parsed.tts === FREE_MODELS.AUDIO_TTS_PRO
          ? FREE_MODELS.AUDIO_TTS_PRO
          : FREE_MODELS.AUDIO_TTS_LITE,
      baseAudioTranscribeModel: FREE_MODELS.AUDIO_TRANSCRIBE,
      baseGpsModel: FREE_MODELS.GPS_GROUNDING,
      modalities:
        Array.isArray(parsed.mod) && parsed.mod.length > 0
          ? parsed.mod
          : ["text", "audio-tts", "audio-transcribe", "gps"],
      systemInstruction:
        profile?.systemPrompt ||
        "Assistente multi-operação gratuito com suporte a Texto, Áudio e GPS.",
      profileCode: parsed.pc || "BKP-0001",
      pinned: true,
      createdAt: new Date().toISOString(),
      requestCount: 0,
      cacheHits: 0,
    };
  } catch {
    return null;
  }
}

function generateSecureApiKey(payload: SignedKeyPayload): string {
  return signKeyPayload(payload);
}

function createDefaultPinnedApi(): GeneratedApiRecord {
  const id = `api_${crypto.randomBytes(6).toString("hex")}`;
  const customModel = "hydro-gemini-4-omni";
  const modalities: BackupModality[] = [
    "text",
    "audio-tts",
    "audio-transcribe",
    "gps",
  ];
  return {
    id,
    name: "API Omni Gratuita (Texto + Áudio + GPS)",
    apiKey: generateSecureApiKey({
      id,
      m: customModel,
      pc: "BKP-0001",
      mod: modalities,
      tts: FREE_MODELS.AUDIO_TTS_LITE,
    }),
    customModel,
    baseTextModel: FREE_MODELS.TEXT_PRIMARY,
    baseAudioTtsModel: FREE_MODELS.AUDIO_TTS_LITE,
    baseAudioTranscribeModel: FREE_MODELS.AUDIO_TRANSCRIBE,
    baseGpsModel: FREE_MODELS.GPS_GROUNDING,
    modalities,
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

function safeEnsureDir() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    return true;
  } catch {
    return false;
  }
}

function loadApis(): GeneratedApiRecord[] {
  if (apisMemory) return apisMemory;
  try {
    if (safeEnsureDir() && fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, "utf8");
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        apisMemory = parsed;
        return apisMemory;
      }
    }
  } catch {
    // ignore read errors on ephemeral/read-only runtimes
  }
  const initial = [createDefaultPinnedApi()];
  apisMemory = initial;
  persistApis(initial);
  return initial;
}

function persistApis(records: GeneratedApiRecord[]) {
  apisMemory = records;
  try {
    if (!safeEnsureDir()) return;
    if (!STORE_FILE.startsWith(DATA_DIR + path.sep)) return;
    fs.writeFileSync(STORE_FILE, JSON.stringify(records, null, 2), "utf8");
  } catch {
    // Vercel serverless filesystem may be read-only outside /tmp or ephemeral; memory + HMAC keeps working
  }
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
    (input.customModel || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, "-") ||
    profile?.customModelAlias ||
    `hydro-custom-${crypto.randomBytes(3).toString("hex")}`;

  const modalities: BackupModality[] =
    Array.isArray(input.modalities) && input.modalities.length > 0
      ? input.modalities
      : ["text", "audio-tts", "audio-transcribe", "gps"];

  const id = `api_${crypto.randomBytes(6).toString("hex")}`;
  const ttsModel =
    profile?.upstreamModel === FREE_MODELS.AUDIO_TTS_PRO
      ? FREE_MODELS.AUDIO_TTS_PRO
      : FREE_MODELS.AUDIO_TTS_LITE;
  const profileCode = profile?.code || "BKP-0001";

  const record: GeneratedApiRecord = {
    id,
    name: cleanName,
    apiKey: generateSecureApiKey({
      id,
      m: cleanModel,
      pc: profileCode,
      mod: modalities,
      tts: ttsModel,
    }),
    customModel: cleanModel,
    baseTextModel: FREE_MODELS.TEXT_PRIMARY,
    baseAudioTtsModel: ttsModel,
    baseAudioTranscribeModel: FREE_MODELS.AUDIO_TRANSCRIBE,
    baseGpsModel: FREE_MODELS.GPS_GROUNDING,
    modalities,
    systemInstruction:
      (input.systemInstruction || "").trim() ||
      profile?.systemPrompt ||
      "Assistente multi-operação gratuito com suporte a Texto, Áudio e GPS.",
    profileCode,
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
  target.apiKey = generateSecureApiKey({
    id: target.id,
    m: target.customModel,
    pc: target.profileCode,
    mod: target.modalities,
    tts: target.baseAudioTtsModel,
  });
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
  const existing = loadApis().find((r) => r.apiKey === apiKey);
  if (existing) return existing;

  const verified = verifyStatelessApiKey(apiKey);
  if (verified) {
    const records = loadApis();
    records.unshift(verified);
    persistApis(records);
    return verified;
  }
  return undefined;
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
