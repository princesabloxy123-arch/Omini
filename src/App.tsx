import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Pin } from "lucide-react";
import { ApiGeneratorForm } from "./components/ApiGeneratorForm";
import { IntelligenceMatrixExplorer } from "./components/IntelligenceMatrixExplorer";
import { LivePlayground } from "./components/LivePlayground";
import { PinnedApiDock } from "./components/PinnedApiDock";
import { VercelSetupGuide } from "./components/VercelSetupGuide";
import type {
  BackupModality,
  GeneratedApiRecord,
  IntelligenceBackupProfile,
  PlatformSummary,
} from "./types";

const LOCAL_APIS_STORAGE_KEY = "hydrogenforge_saved_apis_v1";

function readLocalApis(): GeneratedApiRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_APIS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalApis(records: GeneratedApiRecord[]) {
  try {
    localStorage.setItem(LOCAL_APIS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // ignore storage quota errors
  }
}

function mergeApis(
  serverApis: GeneratedApiRecord[],
  localApis: GeneratedApiRecord[]
): GeneratedApiRecord[] {
  const byId = new Map<string, GeneratedApiRecord>();
  for (const item of localApis) {
    byId.set(item.id, item);
  }
  for (const item of serverApis) {
    const existing = byId.get(item.id);
    if (!existing) {
      // Avoid adding duplicate default seed if user already has saved APIs locally
      const hasSameDefault =
        localApis.length > 0 &&
        item.name === "API Omni Gratuita (Texto + Áudio + GPS)";
      if (!hasSameDefault) {
        byId.set(item.id, item);
      }
    } else {
      byId.set(item.id, {
        ...item,
        pinned: existing.pinned,
        requestCount: Math.max(item.requestCount, existing.requestCount),
        cacheHits: Math.max(item.cacheHits, existing.cacheHits),
      });
    }
  }
  return Array.from(byId.values()).sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export default function App() {
  const [summary, setSummary] = useState<PlatformSummary | null>(null);
  const [apis, setApis] = useState<GeneratedApiRecord[]>([]);
  const [activeApiId, setActiveApiId] = useState<string>("");
  const [creating, setCreating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [stickyCopied, setStickyCopied] = useState<string | null>(null);

  const v1Url =
    summary?.v1Url ||
    (typeof window !== "undefined"
      ? `${window.location.origin}/api/v1`
      : "/api/v1");

  const showToast = useCallback((message: string) => {
    setErrorBanner(null);
    setToast(message);
    setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3200);
  }, []);

  const refreshPlatform = useCallback(async () => {
    try {
      const [sumRes, apisRes] = await Promise.all([
        fetch("/api/platform/summary"),
        fetch("/api/platform/apis"),
      ]);
      if (sumRes.ok) {
        const sumData = (await sumRes.json()) as PlatformSummary;
        setSummary(sumData);
      }
      if (apisRes.ok) {
        const apisData = (await apisRes.json()) as {
          apis: GeneratedApiRecord[];
        };
        const merged = mergeApis(apisData.apis, readLocalApis());
        writeLocalApis(merged);
        setApis(merged);
        setActiveApiId((prev) => {
          if (prev && merged.some((a) => a.id === prev)) return prev;
          const firstPinned = merged.find((a) => a.pinned);
          return firstPinned?.id || merged[0]?.id || "";
        });
      }
    } catch {
      const localOnly = readLocalApis();
      if (localOnly.length > 0) {
        setApis(localOnly);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshPlatform();
  }, [refreshPlatform]);

  const activeApi =
    apis.find((a) => a.id === activeApiId) ||
    apis.find((a) => a.pinned) ||
    apis[0];

  const handleCreateApi = async (payload: {
    name?: string;
    customModel?: string;
    profileId?: string;
    modalities?: BackupModality[];
    systemInstruction?: string;
    pinned?: boolean;
  }) => {
    setCreating(true);
    setErrorBanner(null);
    try {
      const res = await fetch("/api/platform/apis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, pinned: true }),
      });
      const contentType = res.headers.get("content-type") || "";
      if (!res.ok || !contentType.includes("application/json")) {
        const errPayload = contentType.includes("application/json")
          ? await res.json().catch(() => null)
          : null;
        throw new Error(
          errPayload?.error ||
            `Falha ao gerar API no servidor (HTTP ${res.status}). Verifique se o arquivo vercel.json e a pasta api/ estão publicados no repositório.`
        );
      }
      const data = (await res.json()) as { api: GeneratedApiRecord };
      const updated = [
        data.api,
        ...readLocalApis().filter((a) => a.id !== data.api.id),
      ];
      writeLocalApis(updated);
      setApis(updated);
      setActiveApiId(data.api.id);
      await refreshPlatform();
      showToast(`API "${data.api.name}" gerada e fixada na tela.`);
    } catch (err: unknown) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : "Não foi possível gerar a API no momento."
      );
    } finally {
      setCreating(false);
    }
  };

  const handleQuickGenerate = () => {
    const nextNumber = apis.length + 1;
    void handleCreateApi({
      name: `API Vercel Gratuita #${nextNumber}`,
      customModel: `hydro-gemini-4-omni-${nextNumber}`,
      modalities: ["text", "audio-tts", "audio-transcribe", "gps"],
      pinned: true,
    });
  };

  const handleGenerateFromProfile = async (
    profile: IntelligenceBackupProfile
  ) => {
    await handleCreateApi({
      name: profile.title.split("(")[0].trim(),
      customModel: profile.customModelAlias,
      profileId: profile.id,
      modalities: ["text", "audio-tts", "audio-transcribe", "gps"],
      systemInstruction: profile.systemPrompt,
      pinned: true,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleTogglePin = async (id: string) => {
    const nextLocal = apis.map((a) =>
      a.id === id ? { ...a, pinned: !a.pinned } : a
    );
    writeLocalApis(nextLocal);
    setApis(nextLocal);
    await fetch(`/api/platform/apis/${id}/pin`, { method: "POST" }).catch(
      () => null
    );
    await refreshPlatform();
  };

  const handleRotateKey = async (id: string) => {
    setErrorBanner(null);
    try {
      const res = await fetch(`/api/platform/apis/${id}/rotate`, {
        method: "POST",
      });
      if (!res.ok) {
        // Fallback: generate fresh API with same config if serverless cold-started
        const current = apis.find((a) => a.id === id);
        if (current) {
          await handleCreateApi({
            name: current.name,
            customModel: current.customModel,
            modalities: current.modalities,
            systemInstruction: current.systemInstruction,
            pinned: current.pinned,
          });
          return;
        }
        throw new Error("Não foi possível rotacionar a chave.");
      }
      const data = (await res.json()) as { api: GeneratedApiRecord };
      const nextLocal = apis.map((a) => (a.id === id ? data.api : a));
      writeLocalApis(nextLocal);
      setApis(nextLocal);
      showToast("Nova chave automática gerada.");
    } catch (err: unknown) {
      setErrorBanner(
        err instanceof Error ? err.message : "Erro ao rotacionar chave."
      );
    }
  };

  const handleDeleteApi = async (id: string) => {
    const remaining = readLocalApis().filter((a) => a.id !== id);
    writeLocalApis(remaining);
    setApis(remaining);
    await fetch(`/api/platform/apis/${id}`, { method: "DELETE" }).catch(
      () => null
    );
    await refreshPlatform();
    showToast("API removida.");
  };

  const jumpToSection = (apiId: string, sectionId: string) => {
    setActiveApiId(apiId);
    const el = document.getElementById(sectionId);
    if (el) el.scrollIntoView({ behavior: "smooth" });
  };

  const copySticky = async (val: string, token: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setStickyCopied(token);
      setTimeout(() => {
        setStickyCopied((prev) => (prev === token ? null : prev));
      }, 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="bg-white border-b border-slate-200 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            HydrogenForge
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#gerador"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Gerador
            </a>
            <a
              href="#vercel"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Guia Vercel
            </a>
            <a
              href="#motor"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Motor 5.120+
            </a>
            <a
              href="#playground"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Playground
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              disabled={creating}
              onClick={handleQuickGenerate}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {creating ? "Gerando..." : "Gerar API Rápida"}
            </button>
          </div>
        </div>
      </header>

      {/* Fixed Sticky Active API Credential Bar (keeps active generated API always fixed on screen) */}
      {activeApi && (
        <div className="sticky top-0 z-30 bg-slate-900 text-slate-100 border-b border-slate-800 px-6 py-2.5">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <Pin className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span className="font-semibold text-white truncate max-w-[200px]">
                {activeApi.name}
              </span>
              <span className="text-slate-500 hidden sm:inline">·</span>
              <span className="font-mono text-slate-300 hidden sm:inline truncate max-w-[180px]">
                {activeApi.customModel}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => copySticky(v1Url, "sticky-url")}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 rounded text-[11px] font-mono text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {stickyCopied === "sticky-url" ? (
                  <Check className="w-3 h-3 text-emerald-400" />
                ) : (
                  <Copy className="w-3 h-3 text-slate-400" />
                )}
                Copiar URL
              </button>
              <button
                type="button"
                onClick={() =>
                  copySticky(activeApi.customModel, "sticky-model")
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 rounded text-[11px] font-mono text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {stickyCopied === "sticky-model" ? (
                  <Check className="w-3 h-3 text-emerald-400" />
                ) : (
                  <Copy className="w-3 h-3 text-slate-400" />
                )}
                Copiar Model
              </button>
              <button
                type="button"
                onClick={() => copySticky(activeApi.apiKey, "sticky-key")}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-600 hover:bg-blue-500 rounded text-[11px] font-mono text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {stickyCopied === "sticky-key" ? (
                  <Check className="w-3 h-3 text-white" />
                ) : (
                  <Copy className="w-3 h-3 text-blue-100" />
                )}
                Copiar Chave
              </button>
            </div>
          </div>
        </div>
      )}

      <main
        id="top"
        className="flex-1 max-w-7xl w-full mx-auto px-6 py-8 space-y-8"
      >
        {/* Error & Toast feedback */}
        {errorBanner && (
          <div
            role="alert"
            className="px-4 py-3 bg-red-50 border border-red-200 text-red-800 text-xs font-medium rounded-lg"
          >
            {errorBanner}
          </div>
        )}
        {toast && (
          <div
            role="status"
            className="px-4 py-3 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium rounded-lg"
          >
            {toast}
          </div>
        )}

        {/* Hero Introduction + 4-Column Metric Strip */}
        <section className="space-y-6">
          <div className="max-w-3xl">
            <h1
              className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 leading-tight"
              style={{ textWrap: "balance" }}
            >
              Plataforma Geradora de APIs Customizadas com Backup Gemini &amp;
              Hydrogen
            </h1>
            <p className="text-base text-slate-600 mt-3 leading-relaxed">
              Gere chaves automáticas e endpoints próprios unificando modelos
              gratuitos de Texto, Áudio (TTS e Transcrição) e GPS Google Maps,
              com mais de 5.120 perfis de inteligência salvos no motor e
              variáveis prontas para colar na Vercel.
            </p>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">
                Backups no Motor Interno
              </div>
              <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums font-mono">
                {summary?.totalIntelligenceBackups?.toLocaleString("pt-BR") ??
                  "5.120"}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                32 verticais · Exportação JSON
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">
                Operações por API Gerada
              </div>
              <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums font-mono">
                4
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Texto · Áudio TTS · Transcrição · GPS
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">
                APIs Fixadas na Tela
              </div>
              <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums font-mono">
                {loading
                  ? "—"
                  : apis.filter((a) => a.pinned).length.toLocaleString("pt-BR")}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Prontas para copiar na Vercel
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">
                Economia por Cache Anti-Cota
              </div>
              <div className="text-2xl font-bold text-slate-900 mt-1 tabular-nums font-mono">
                {summary?.stats?.totalCacheHits?.toLocaleString("pt-BR") ?? "0"}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Fallback automático ativo
              </div>
            </div>
          </div>
        </section>

        {/* Pinned APIs Section (Always prominent at top of workspace) */}
        <PinnedApiDock
          apis={apis}
          v1Url={v1Url}
          activeApiId={activeApi?.id || ""}
          onSelectApi={setActiveApiId}
          onTogglePin={handleTogglePin}
          onRotateKey={handleRotateKey}
          onDeleteApi={handleDeleteApi}
          onJumpToVercel={(id) => jumpToSection(id, "vercel")}
          onJumpToPlayground={(id) => jumpToSection(id, "playground")}
        />

        {/* 01. Generator Form */}
        <ApiGeneratorForm
          onCreateApi={handleCreateApi}
          creating={creating}
        />

        {/* 02. Vercel Custom API Setup Instructions */}
        <VercelSetupGuide activeApi={activeApi} v1Url={v1Url} />

        {/* 03. 5,120+ Intelligence Backup Engine */}
        <IntelligenceMatrixExplorer
          onGenerateFromProfile={handleGenerateFromProfile}
          creating={creating}
        />

        {/* 04. Live Multimodal Playground */}
        <LivePlayground
          activeApi={activeApi}
          onApiUsed={() => {
            void refreshPlatform();
          }}
        />
      </main>

      <footer className="border-t border-slate-200 bg-white px-6 py-5 mt-8">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>
            HydrogenForge API · Gateway Customizado de Texto, Áudio e GPS
          </span>
          <a
            href="/api/platform/backup/export"
            download="hydrogenforge-5120-backup.json"
            className="hover:text-slate-900 underline underline-offset-4"
          >
            Exportar Backup de 5.120 Perfis (.JSON)
          </a>
        </div>
      </footer>
    </div>
  );
}
