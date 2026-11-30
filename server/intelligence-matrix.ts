import { FREE_MODELS } from "./gemini.ts";

export type BackupModality = "text" | "audio-tts" | "audio-transcribe" | "gps";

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
  voiceName?: "Puck" | "Charon" | "Kore" | "Fenrir" | "Zephyr";
  cacheTtlSeconds: number;
  zeroQuotaStrategy: string;
}

const DOMAINS = [
  "Atendimento & Suporte",
  "E-commerce & Vendas",
  "Logística & Rotas GPS",
  "Mobilidade & Entregas",
  "Educação & Tutoria",
  "Saúde & Triagem",
  "Jurídico & Compliance",
  "Engenharia de Software",
  "Finanças & Fiscal",
  "Agronegócio & Clima",
  "Imobiliário & Bairros",
  "Turismo & Guias Locais",
  "Mídia & Podcast",
  "Marketing & Redação",
  "Cibersegurança",
  "Recursos Humanos",
  "Tradução & Idiomas",
  "Acessibilidade & Voz",
  "Indústria & Manutenção",
  "Varejo Alimentício",
  "Eventos & Agenda",
  "Automação Residencial",
  "Jornalismo & Síntese",
  "Pesquisa Científica",
  "Energia & Sustentabilidade",
  "Seguros & Sinistros",
  "Hotelaria & Reservas",
  "Esportes & Treino",
  "Design & Produto",
  "Arquitetura & Obras",
  "Governo & Cidadania",
  "Produtividade Executiva",
] as const;

const OPERATIONS: Array<{
  suffix: string;
  modality: BackupModality;
  upstreamModel: string;
  fallbackModel: string;
  aliasPrefix: string;
  voice?: "Puck" | "Charon" | "Kore" | "Fenrir" | "Zephyr";
  strategy: string;
  promptTemplate: (domain: string, variant: string) => string;
}> = [
  {
    suffix: "Assistente Conversacional",
    modality: "text",
    upstreamModel: FREE_MODELS.TEXT_PRIMARY,
    fallbackModel: FREE_MODELS.TEXT_FALLBACK,
    aliasPrefix: "hydro-text",
    strategy: "Cache semântico + fallback automático Hydrogen -> Flash Lite",
    promptTemplate: (d, v) =>
      `Você é um especialista em ${d} (${v}). Responda de forma objetiva, prática e estruturada em português.`,
  },
  {
    suffix: "Sintetizador de Voz (TTS)",
    modality: "audio-tts",
    upstreamModel: FREE_MODELS.AUDIO_TTS_LITE,
    fallbackModel: FREE_MODELS.AUDIO_TTS_PRO,
    aliasPrefix: "hydro-voice",
    voice: "Kore",
    strategy: "Cache de áudio WAV + pré-aquecimento de frases frequentes",
    promptTemplate: (d, v) =>
      `Narração clara, natural e profissional voltada para ${d} no formato ${v}.`,
  },
  {
    suffix: "Transcritor de Áudio",
    modality: "audio-transcribe",
    upstreamModel: FREE_MODELS.AUDIO_TRANSCRIBE,
    fallbackModel: FREE_MODELS.TEXT_PRIMARY,
    aliasPrefix: "hydro-stt",
    strategy: "Transcrição direta por hash de áudio para economia de cota",
    promptTemplate: (d, v) =>
      `Transcreva o áudio com vocabulário técnico de ${d} (${v}), mantendo pontuação exata.`,
  },
  {
    suffix: "Roteador GPS & Locais",
    modality: "gps",
    upstreamModel: FREE_MODELS.GPS_GROUNDING,
    fallbackModel: FREE_MODELS.TEXT_FALLBACK,
    aliasPrefix: "hydro-gps",
    strategy: "Grounding geográfico por célula de coordenada com cache regional",
    promptTemplate: (d, v) =>
      `Atue como guia geográfico de ${d} (${v}). Utilize as coordenadas GPS fornecidas para listar locais reais e rotas úteis.`,
  },
  {
    suffix: "Extrator JSON Estruturado",
    modality: "text",
    upstreamModel: FREE_MODELS.TEXT_PRIMARY,
    fallbackModel: FREE_MODELS.TEXT_FALLBACK,
    aliasPrefix: "hydro-json",
    strategy: "Thinking LOW + cache determinístico por payload",
    promptTemplate: (d, v) =>
      `Extraia entidades, métricas e ações principais no contexto de ${d} (${v}) em formato estruturado.`,
  },
  {
    suffix: "Locutor Dinâmico Multi-Estilo",
    modality: "audio-tts",
    upstreamModel: FREE_MODELS.AUDIO_TTS_PRO,
    fallbackModel: FREE_MODELS.AUDIO_TTS_LITE,
    aliasPrefix: "hydro-studio-tts",
    voice: "Puck",
    strategy: "Roteamento inteligente entre Flash TTS e Lite TTS",
    promptTemplate: (d, v) =>
      `Apresentação expressiva e envolvente para ${d} (${v}) com ritmo conversacional.`,
  },
  {
    suffix: "Auditoria de Áudio & Ata",
    modality: "audio-transcribe",
    upstreamModel: FREE_MODELS.AUDIO_TRANSCRIBE,
    fallbackModel: FREE_MODELS.TEXT_PRIMARY,
    aliasPrefix: "hydro-audit-stt",
    strategy: "Deduplicação de blocos de áudio + resumo automático",
    promptTemplate: (d, v) =>
      `Transcreva e destaque decisões críticas encontradas no áudio de ${d} (${v}).`,
  },
  {
    suffix: "Radar de Proximidade GPS",
    modality: "gps",
    upstreamModel: FREE_MODELS.GPS_GROUNDING,
    fallbackModel: FREE_MODELS.TEXT_FALLBACK,
    aliasPrefix: "hydro-radar-gps",
    strategy: "Grounding Maps com cache de raio de 1 km",
    promptTemplate: (d, v) =>
      `Localize pontos de interesse essenciais para ${d} (${v}) próximos às coordenadas do usuário.`,
  },
];

const VARIANTS = [
  "Operação Padrão",
  "Alta Velocidade",
  "Modo Econômico",
  "Atendimento Expresso",
  "Análise Profunda",
  "Fluxo Omnichannel",
  "Integração Webhook",
  "Microserviço Vercel",
  "Automação Noturna",
  "Triagem Instantânea",
  "Resposta Executiva",
  "Modo Acessibilidade",
  "Suporte Regional",
  "Pipeline Batch",
  "Assistente Móvel",
  "Verificação em Campo",
  "Sincronização Cloud",
  "Roteamento Híbrido",
  "Auditoria Contínua",
  "Escala Global",
] as const;

const VOICES: Array<"Puck" | "Charon" | "Kore" | "Fenrir" | "Zephyr"> = [
  "Kore",
  "Puck",
  "Charon",
  "Fenrir",
  "Zephyr",
];

// 32 domains * 8 operations * 20 variants = 5,120 intelligence backup profiles
export const TOTAL_INTELLIGENCE_PROFILES =
  DOMAINS.length * OPERATIONS.length * VARIANTS.length; // 5120

let cachedMatrix: IntelligenceBackupProfile[] | null = null;

export function getIntelligenceMatrix(): IntelligenceBackupProfile[] {
  if (cachedMatrix) return cachedMatrix;

  const list: IntelligenceBackupProfile[] = [];
  let idx = 1;

  for (let dIdx = 0; dIdx < DOMAINS.length; dIdx++) {
    const domain = DOMAINS[dIdx];
    for (let oIdx = 0; oIdx < OPERATIONS.length; oIdx++) {
      const op = OPERATIONS[oIdx];
      for (let vIdx = 0; vIdx < VARIANTS.length; vIdx++) {
        const variant = VARIANTS[vIdx];
        const code = `BKP-${String(idx).padStart(4, "0")}`;
        const slugDomain = domain
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/(^-|-$)/g, "");
        const customModelAlias = `${op.aliasPrefix}-${slugDomain}-${vIdx + 1}`;

        list.push({
          id: `intel-${idx}`,
          index: idx,
          code,
          title: `${op.suffix} — ${domain} (${variant})`,
          domain,
          modality: op.modality,
          upstreamModel: op.upstreamModel,
          fallbackModel: op.fallbackModel,
          customModelAlias,
          systemPrompt: op.promptTemplate(domain, variant),
          ...(op.modality === "audio-tts"
            ? { voiceName: VOICES[(idx + oIdx) % VOICES.length] }
            : {}),
          cacheTtlSeconds: op.modality === "gps" ? 900 : 3600,
          zeroQuotaStrategy: op.strategy,
        });
        idx++;
      }
    }
  }

  cachedMatrix = list;
  return list;
}

export function getProfileById(
  idOrAlias: string
): IntelligenceBackupProfile | undefined {
  const matrix = getIntelligenceMatrix();
  return matrix.find(
    (p) => p.id === idOrAlias || p.customModelAlias === idOrAlias || p.code === idOrAlias
  );
}

export function queryIntelligenceMatrix(params: {
  q?: string;
  modality?: string;
  domain?: string;
  page?: number;
  limit?: number;
}) {
  const matrix = getIntelligenceMatrix();
  const query = (params.q ?? "").trim().toLowerCase();
  const modality = (params.modality ?? "all").trim();
  const domain = (params.domain ?? "all").trim();

  const filtered = matrix.filter((item) => {
    if (modality !== "all" && item.modality !== modality) return false;
    if (domain !== "all" && item.domain !== domain) return false;
    if (query) {
      return (
        item.title.toLowerCase().includes(query) ||
        item.code.toLowerCase().includes(query) ||
        item.customModelAlias.toLowerCase().includes(query) ||
        item.upstreamModel.toLowerCase().includes(query) ||
        item.domain.toLowerCase().includes(query)
      );
    }
    return true;
  });

  const limit = Math.min(Math.max(Number(params.limit) || 24, 1), 100);
  const page = Math.max(Number(params.page) || 1, 1);
  const start = (page - 1) * limit;
  const items = filtered.slice(start, start + limit);

  return {
    totalCatalog: matrix.length,
    totalFiltered: filtered.length,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(filtered.length / limit)),
    domains: [...DOMAINS],
    breakdown: {
      text: matrix.filter((m) => m.modality === "text").length,
      audioTts: matrix.filter((m) => m.modality === "audio-tts").length,
      audioTranscribe: matrix.filter((m) => m.modality === "audio-transcribe")
        .length,
      gps: matrix.filter((m) => m.modality === "gps").length,
    },
    items,
  };
}

export function buildFullBackupBundle(baseUrl: string) {
  const matrix = getIntelligenceMatrix();
  return {
    schemaVersion: "2026.11-hydrogen-forge",
    exportedAt: new Date().toISOString(),
    totalProfiles: matrix.length,
    freeModels: FREE_MODELS,
    customGatewayEndpoints: {
      baseUrl: `${baseUrl}/api/v1`,
      text: `${baseUrl}/api/v1/chat/completions`,
      audioTts: `${baseUrl}/api/v1/audio/speech`,
      audioTranscribe: `${baseUrl}/api/v1/audio/transcriptions`,
      gpsGrounding: `${baseUrl}/api/v1/gps/grounding`,
      models: `${baseUrl}/api/v1/models`,
    },
    profiles: matrix,
  };
}
