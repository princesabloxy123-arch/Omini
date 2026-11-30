import { useState } from "react";
import { Check, Copy, Terminal } from "lucide-react";
import type { GeneratedApiRecord } from "../types";

interface VercelSetupGuideProps {
  activeApi: GeneratedApiRecord | undefined;
  v1Url: string;
}

type CodeTab = "env" | "text" | "tts" | "stt" | "gps" | "vercelJson";

export function VercelSetupGuide({ activeApi, v1Url }: VercelSetupGuideProps) {
  const [tab, setTab] = useState<CodeTab>("env");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const modelAlias = activeApi?.customModel || "hydro-gemini-4-omni";
  const apiKey = activeApi?.apiKey || "hydro_live_gere_uma_chave_acima";

  const envBlock = `# Cole em Vercel > Settings > Environment Variables (ou .env.local)
CUSTOM_API_URL=${v1Url}
CUSTOM_API_MODEL=${modelAlias}
CUSTOM_API_KEY=${apiKey}

# Endpoints especializados por operação (opcionais para microserviços)
CUSTOM_TEXT_ENDPOINT=${v1Url}/chat/completions
CUSTOM_AUDIO_TTS_ENDPOINT=${v1Url}/audio/speech
CUSTOM_AUDIO_STT_ENDPOINT=${v1Url}/audio/transcriptions
CUSTOM_GPS_ENDPOINT=${v1Url}/gps/grounding`;

  const textSnippet = `// app/api/ai/text/route.ts (Vercel Next.js Route Handler)
export async function POST(req: Request) {
  const { prompt } = await req.json();

  const res = await fetch(\`\${process.env.CUSTOM_API_URL}/chat/completions\`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: \`Bearer \${process.env.CUSTOM_API_KEY}\`,
    },
    body: JSON.stringify({
      model: process.env.CUSTOM_API_MODEL,
      messages: [{ role: "user", content: prompt }],
    }),
  });

  const data = await res.json();
  return Response.json(data);
}`;

  const ttsSnippet = `// app/api/ai/tts/route.ts (Síntese de Áudio WAV gratuita)
export async function POST(req: Request) {
  const { text, voice = "Kore" } = await req.json();

  const res = await fetch(\`\${process.env.CUSTOM_API_URL}/audio/speech\`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: \`Bearer \${process.env.CUSTOM_API_KEY}\`,
    },
    body: JSON.stringify({
      model: "gemini-3.8-flash-lite-tts",
      text,
      voice,
    }),
  });

  const data = await res.json();
  return Response.json(data); // { audioBase64, mimeType: "audio/wav" }
}`;

  const sttSnippet = `// app/api/ai/transcribe/route.ts (Transcrição de Áudio)
export async function POST(req: Request) {
  const { audioBase64, mimeType = "audio/webm" } = await req.json();

  const res = await fetch(\`\${process.env.CUSTOM_API_URL}/audio/transcriptions\`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: \`Bearer \${process.env.CUSTOM_API_KEY}\`,
    },
    body: JSON.stringify({
      audioBase64,
      mimeType,
    }),
  });

  const data = await res.json();
  return Response.json(data); // { text, modelUsed: "gemini-3.5-transcribe" }
}`;

  const gpsSnippet = `// app/api/ai/gps/route.ts (Busca Geográfica & Google Maps Grounding)
export async function POST(req: Request) {
  const { query, latitude, longitude } = await req.json();

  const res = await fetch(\`\${process.env.CUSTOM_API_URL}/gps/grounding\`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: \`Bearer \${process.env.CUSTOM_API_KEY}\`,
    },
    body: JSON.stringify({
      query,
      latitude,
      longitude,
    }),
  });

  const data = await res.json();
  return Response.json(data); // { text, places: [{ title, uri, snippets }] }
}`;

  const vercelJsonSnippet = `{
  "headers": [
    {
      "source": "/api/(.*)",
      "headers": [
        { "key": "Access-Control-Allow-Origin", "value": "*" },
        { "key": "Access-Control-Allow-Methods", "value": "GET,POST,OPTIONS" },
        { "key": "Access-Control-Allow-Headers", "value": "Content-Type, Authorization, x-api-key" }
      ]
    }
  ]
}`;

  const codeMap: Record<CodeTab, string> = {
    env: envBlock,
    text: textSnippet,
    tts: ttsSnippet,
    stt: sttSnippet,
    gps: gpsSnippet,
    vercelJson: vercelJsonSnippet,
  };

  const copyContent = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      // ignore
    }
  };

  const tabs: Array<{ id: CodeTab; label: string }> = [
    { id: "env", label: "Variáveis Vercel (.env)" },
    { id: "text", label: "Texto / Chat" },
    { id: "tts", label: "Áudio TTS" },
    { id: "stt", label: "Transcrição" },
    { id: "gps", label: "GPS & Maps" },
    { id: "vercelJson", label: "vercel.json" },
  ];

  return (
    <section
      id="vercel"
      className="bg-white border border-slate-200 rounded-xl p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            02. Instruções de API Custom para Salvar na Vercel
          </h2>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Configure os 3 campos principais no painel da Vercel (
            <span className="font-medium text-slate-800">
              Project Settings &gt; Environment Variables
            </span>
            ) para conectar seu projeto diretamente a este gateway com cache
            anti-cota e fallback automático.
          </p>
        </div>

        <div className="text-xs text-slate-500">
          API ativa:{" "}
          <span className="font-medium text-slate-900">
            {activeApi?.name || "Nenhuma selecionada"}
          </span>
        </div>
      </div>

      {/* 3-Step Checklist */}
      <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
          <div className="text-xs font-semibold text-slate-900">
            1. Salve CUSTOM_API_URL
          </div>
          <p className="text-xs text-slate-600 mt-1">
            Aponta suas chamadas da Vercel para o gateway unificado sem expor
            chaves internas no frontend.
          </p>
          <div className="mt-2.5 flex items-center justify-between gap-2 bg-white border border-slate-200 rounded px-2.5 py-1.5">
            <code className="text-[11px] font-mono text-slate-800 truncate">
              {v1Url}
            </code>
            <button
              type="button"
              onClick={() => copyContent(v1Url, "step-url")}
              className="text-slate-500 hover:text-blue-600 shrink-0 cursor-pointer"
              aria-label="Copiar URL"
            >
              {copiedId === "step-url" ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
          <div className="text-xs font-semibold text-slate-900">
            2. Salve CUSTOM_API_MODEL
          </div>
          <p className="text-xs text-slate-600 mt-1">
            Define o perfil do motor (roteia automaticamente entre{" "}
            <code className="font-mono">gemini-4-hydrogen</code> e{" "}
            <code className="font-mono">gemini-3.1-flash-lite</code>).
          </p>
          <div className="mt-2.5 flex items-center justify-between gap-2 bg-white border border-slate-200 rounded px-2.5 py-1.5">
            <code className="text-[11px] font-mono text-slate-800 truncate">
              {modelAlias}
            </code>
            <button
              type="button"
              onClick={() => copyContent(modelAlias, "step-model")}
              className="text-slate-500 hover:text-blue-600 shrink-0 cursor-pointer"
              aria-label="Copiar Modelo"
            >
              {copiedId === "step-model" ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
          <div className="text-xs font-semibold text-slate-900">
            3. Salve CUSTOM_API_KEY
          </div>
          <p className="text-xs text-slate-600 mt-1">
            Chave gerada automaticamente pela nossa plataforma. Use em{" "}
            <code className="font-mono">Authorization: Bearer</code>.
          </p>
          <div className="mt-2.5 flex items-center justify-between gap-2 bg-white border border-slate-200 rounded px-2.5 py-1.5">
            <code className="text-[11px] font-mono text-slate-800 truncate">
              {apiKey}
            </code>
            <button
              type="button"
              onClick={() => copyContent(apiKey, "step-key")}
              className="text-slate-500 hover:text-blue-600 shrink-0 cursor-pointer"
              aria-label="Copiar Chave"
            >
              {copiedId === "step-key" ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Tabs + Dark Terminal Block */}
      <div className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === item.id
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => copyContent(codeMap[tab], "code-block")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedId === "code-block" ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                Copiado
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copiar Bloco
              </>
            )}
          </button>
        </div>

        <div className="bg-slate-950 text-slate-100 rounded-xl border border-slate-800 overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-800 flex items-center gap-2 text-xs text-slate-400">
            <Terminal className="w-3.5 h-3.5" />
            <span className="font-mono">
              {tabs.find((t) => t.id === tab)?.label}
            </span>
          </div>
          <pre className="p-4 text-xs font-mono leading-relaxed overflow-x-auto text-slate-100">
            <code>{codeMap[tab]}</code>
          </pre>
        </div>
      </div>

      {/* Honest Quota Protection & Vercel Hosting Note */}
      <div className="mt-4 p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600 leading-relaxed space-y-1.5">
        <div>
          <strong className="text-slate-900">
            Proteção Anti-Cota do Gateway:
          </strong>{" "}
          Todas as chamadas enviadas para{" "}
          <code className="font-mono text-slate-800">{v1Url}</code> passam pelo
          nosso motor de cache (requisições repetidas de texto, áudio ou
          coordenadas GPS retornam com{" "}
          <code className="font-mono text-slate-800">X-Cache: HIT</code> sem
          consumir cota) e contam com fallback automático entre{" "}
          <code className="font-mono text-slate-800">gemini-4-hydrogen</code> e{" "}
          <code className="font-mono text-slate-800">gemini-3.1-flash-lite</code>.
        </div>
        <div>
          <strong className="text-slate-900">
            Publicando este painel na Vercel:
          </strong>{" "}
          O repositório já inclui{" "}
          <code className="font-mono text-slate-800">vercel.json</code> e a
          função serverless{" "}
          <code className="font-mono text-slate-800">api/index.ts</code>. Ao
          publicar na Vercel, adicione a variável{" "}
          <code className="font-mono text-slate-800">GEMINI_API_KEY</code> nas
          Environment Variables do projeto para que o Playground e os endpoints{" "}
          <code className="font-mono text-slate-800">/api/v1/*</code> executem
          as gerações em produção.
        </div>
      </div>
    </section>
  );
}
