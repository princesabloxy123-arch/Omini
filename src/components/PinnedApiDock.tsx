import { useState } from "react";
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Pin,
  PinOff,
  RefreshCw,
  Trash2,
} from "lucide-react";
import type { GeneratedApiRecord } from "../types";

interface PinnedApiDockProps {
  apis: GeneratedApiRecord[];
  v1Url: string;
  activeApiId: string;
  onSelectApi: (id: string) => void;
  onTogglePin: (id: string) => void;
  onRotateKey: (id: string) => void;
  onDeleteApi: (id: string) => void;
  onJumpToVercel: (id: string) => void;
  onJumpToPlayground: (id: string) => void;
}

const MODALITY_LABELS: Record<string, string> = {
  text: "Texto",
  "audio-tts": "Áudio TTS",
  "audio-transcribe": "Transcrição",
  gps: "GPS Maps",
};

export function PinnedApiDock({
  apis,
  v1Url,
  activeApiId,
  onSelectApi,
  onTogglePin,
  onRotateKey,
  onDeleteApi,
  onJumpToVercel,
  onJumpToPlayground,
}: PinnedApiDockProps) {
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});

  const pinnedApis = apis.filter((a) => a.pinned);
  const unpinnedApis = apis.filter((a) => !a.pinned);

  const copyText = async (value: string, token: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedToken(token);
      setTimeout(() => {
        setCopiedToken((prev) => (prev === token ? null : prev));
      }, 1800);
    } catch {
      // clipboard fallback ignored
    }
  };

  const toggleReveal = (id: string) => {
    setRevealedKeys((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const maskKey = (key: string) => {
    if (key.length <= 18) return key;
    return `${key.slice(0, 14)}••••••••••••${key.slice(-6)}`;
  };

  return (
    <section
      aria-label="APIs Fixadas na Tela"
      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
    >
      <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <Pin className="w-4 h-4 text-blue-600 shrink-0" />
            <h2 className="text-base font-semibold text-slate-900">
              APIs Fixadas na Tela
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {pinnedApis.length} fixada{pinnedApis.length === 1 ? "" : "s"} ·{" "}
            {apis.length} total gerada{apis.length === 1 ? "" : "s"} ·
            Persistência automática ativa
          </p>
        </div>

        <div className="text-xs text-slate-500 font-mono truncate max-w-md">
          Gateway: {v1Url}
        </div>
      </div>

      {pinnedApis.length === 0 ? (
        <div className="px-6 py-8 text-center">
          <p className="text-sm text-slate-600">
            Nenhuma API fixada no momento. Gere uma nova API abaixo ou fixe uma
            API existente para mantê-la sempre visível.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200">
          {pinnedApis.map((api) => {
            const isActive = api.id === activeApiId;
            const isRevealed = Boolean(revealedKeys[api.id]);

            return (
              <div
                key={api.id}
                className={`px-6 py-5 transition-colors ${
                  isActive ? "bg-blue-50/40" : "bg-white hover:bg-slate-50/60"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectApi(api.id)}
                        className="text-left text-base font-semibold text-slate-900 hover:text-blue-700 transition-colors cursor-pointer"
                      >
                        {api.name}
                      </button>
                      <span className="text-xs text-slate-400">·</span>
                      <span className="text-xs font-mono text-slate-600 tabular-nums">
                        {api.profileCode}
                      </span>
                      {isActive && (
                        <>
                          <span className="text-xs text-slate-400">·</span>
                          <span className="text-xs font-medium text-blue-700">
                            Selecionada
                          </span>
                        </>
                      )}
                    </div>

                    <p className="text-xs text-slate-500 mt-1">
                      {api.modalities
                        .map((m) => MODALITY_LABELS[m] || m)
                        .join(" · ")}{" "}
                      · <span className="tabular-nums">{api.requestCount}</span>{" "}
                      chamadas ·{" "}
                      <span className="tabular-nums">{api.cacheHits}</span>{" "}
                      cache hits sem cota
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onJumpToVercel(api.id)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Env Vercel
                    </button>
                    <button
                      type="button"
                      onClick={() => onJumpToPlayground(api.id)}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Testar API
                    </button>
                    <button
                      type="button"
                      onClick={() => onTogglePin(api.id)}
                      title="Desafixar da tela"
                      className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                    >
                      <PinOff className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteApi(api.id)}
                      title="Excluir API"
                      className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* 3 Core Vercel Custom Credentials Grid */}
                <div className="mt-4 grid grid-cols-1 lg:grid-cols-3 gap-3">
                  {/* CUSTOM_API_URL */}
                  <div className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-2 min-w-0">
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-slate-500">
                        CUSTOM_API_URL
                      </div>
                      <div className="text-xs font-mono text-slate-900 truncate mt-0.5">
                        {v1Url}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(v1Url, `url-${api.id}`)}
                      className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-white rounded-md transition-colors shrink-0 cursor-pointer"
                      aria-label="Copiar CUSTOM_API_URL"
                    >
                      {copiedToken === `url-${api.id}` ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  {/* CUSTOM_API_MODEL */}
                  <div className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-2 min-w-0">
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-slate-500">
                        CUSTOM_API_MODEL
                      </div>
                      <div className="text-xs font-mono text-slate-900 truncate mt-0.5">
                        {api.customModel}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        copyText(api.customModel, `model-${api.id}`)
                      }
                      className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-white rounded-md transition-colors shrink-0 cursor-pointer"
                      aria-label="Copiar CUSTOM_API_MODEL"
                    >
                      {copiedToken === `model-${api.id}` ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  {/* CUSTOM_API_KEY */}
                  <div className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-2 min-w-0">
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-slate-500">
                        CUSTOM_API_KEY
                      </div>
                      <div className="text-xs font-mono text-slate-900 truncate mt-0.5">
                        {isRevealed ? api.apiKey : maskKey(api.apiKey)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleReveal(api.id)}
                        className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-white rounded-md transition-colors cursor-pointer"
                        aria-label={isRevealed ? "Ocultar chave" : "Mostrar chave"}
                      >
                        {isRevealed ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRotateKey(api.id)}
                        className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-white rounded-md transition-colors cursor-pointer"
                        title="Gerar nova chave automática"
                        aria-label="Rotacionar chave"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => copyText(api.apiKey, `key-${api.id}`)}
                        className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-white rounded-md transition-colors cursor-pointer"
                        aria-label="Copiar CUSTOM_API_KEY"
                      >
                        {copiedToken === `key-${api.id}` ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {unpinnedApis.length > 0 && (
        <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-slate-600">
            Outras APIs salvas ({unpinnedApis.length}):
          </span>
          <div className="flex flex-wrap items-center gap-3">
            {unpinnedApis.map((api) => (
              <button
                key={api.id}
                type="button"
                onClick={() => onTogglePin(api.id)}
                className="text-xs font-medium text-blue-700 hover:underline flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Pin className="w-3 h-3" />
                Fixar {api.name}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
