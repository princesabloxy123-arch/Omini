export type BackupModality = "text" | "audio-tts" | "audio-transcribe" | "gps";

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

export interface PlatformSummary {
  baseUrl: string;
  v1Url: string;
  totalIntelligenceBackups: number;
  freeModels: {
    TEXT_PRIMARY: string;
    TEXT_FALLBACK: string;
    AUDIO_TTS_LITE: string;
    AUDIO_TTS_PRO: string;
    AUDIO_TRANSCRIBE: string;
    GPS_GROUNDING: string;
    EMBEDDING: string;
  };
  stats: {
    totalGeneratedApis: number;
    pinnedApisCount: number;
    totalRequests: number;
    totalCacheHits: number;
    activeCacheEntries: number;
  };
}

export interface IntelligenceBackupProfile {
  id: string;
  index: number;
  code: string;
  title: string;
  domain: string;
  modality: BackupModality;
  upstreamModel: string;
  fallbackModel: string;
  customModelAlias: string;
  systemPrompt: string;
  voiceName?: string;
  cacheTtlSeconds: number;
  zeroQuotaStrategy: string;
}

export interface MatrixResponse {
  totalCatalog: number;
  totalFiltered: number;
  page: number;
  limit: number;
  totalPages: number;
  domains: string[];
  breakdown: {
    text: number;
    audioTts: number;
    audioTranscribe: number;
    gps: number;
  };
  items: IntelligenceBackupProfile[];
}
