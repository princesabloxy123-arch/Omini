import { useEffect, useState } from "react";
import { Download, KeyRound, Search } from "lucide-react";
import type {
  BackupModality,
  IntelligenceBackupProfile,
  MatrixResponse,
} from "../types";

interface IntelligenceMatrixExplorerProps {
  onGenerateFromProfile: (profile: IntelligenceBackupProfile) => Promise<void>;
  creating: boolean;
}

const MODALITY_FILTERS: Array<{ id: string; label: string }> = [
  { id: "all", label: "Todos (5.120)" },
  { id: "text", label: "Texto" },
  { id: "audio-tts", label: "Áudio TTS" },
  { id: "audio-transcribe", label: "Transcrição" },
  { id: "gps", label: "GPS Maps" },
];

const MODALITY_TEXT: Record<BackupModality, string> = {
  text: "Texto",
  "audio-tts": "Áudio TTS",
  "audio-transcribe": "Transcrição",
  gps: "GPS Maps",
};

export function IntelligenceMatrixExplorer({
  onGenerateFromProfile,
  creating,
}: IntelligenceMatrixExplorerProps) {
  const [query, setQuery] = useState("");
  const [modality, setModality] = useState("all");
  const [domain, setDomain] = useState("all");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<MatrixResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [creatingProfileId, setCreatingProfileId] = useState<string | null>(
    null
  );

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          q: query,
          modality,
          domain,
          page: String(page),
          limit: "15",
        });
        const res = await fetch(`/api/platform/matrix?${params.toString()}`);
        if (!res.ok) return;
        const json = (await res.json()) as MatrixResponse;
        if (!cancelled) {
          setData(json);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 140);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, modality, domain, page]);

  const handleUseProfile = async (profile: IntelligenceBackupProfile) => {
    setCreatingProfileId(profile.id);
    try {
      await onGenerateFromProfile(profile);
    } finally {
      setCreatingProfileId(null);
    }
  };

  return (
    <section
      id="motor"
      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
    >
      <div className="p-6 border-b border-slate-200 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            03. Motor de Backup de Inteligência Gratuita (5.120 Perfis)
          </h2>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Estrutura completa com{" "}
            <span className="font-mono font-medium text-slate-900 tabular-nums">
              {data?.totalCatalog?.toLocaleString("pt-BR") ?? "5.120"}
            </span>{" "}
            perfis operacionais mapeados para os modelos gratuitos Gemini &amp;
            Hydrogen. Selecione qualquer backup para gerar uma API instantânea.
          </p>
        </div>

        <a
          href="/api/platform/backup/export"
          download="hydrogenforge-5120-backup.json"
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          Baixar Backup Completo (.JSON)
        </a>
      </div>

      {/* Filters Toolbar */}
      <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {MODALITY_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setModality(f.id);
                setPage(1);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                modality === f.id
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 flex-1 justify-end min-w-[260px]">
          <select
            aria-label="Filtrar por domínio"
            value={domain}
            onChange={(e) => {
              setDomain(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">Todos os 32 Domínios</option>
            {(data?.domains ?? []).map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <div className="relative flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar código, modelo ou vertical..."
              className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>
      </div>

      {/* High-density Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 bg-slate-50/50">
              <th className="py-3 px-4 whitespace-nowrap">Código</th>
              <th className="py-3 px-4">Operação &amp; Domínio</th>
              <th className="py-3 px-4 whitespace-nowrap">Tipo</th>
              <th className="py-3 px-4">Alias Custom Model</th>
              <th className="py-3 px-4">Modelo Base / Fallback</th>
              <th className="py-3 px-4 text-right whitespace-nowrap">Ação</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-xs">
            {loading && !data ? (
              Array.from({ length: 6 }).map((_, idx) => (
                <tr key={idx}>
                  <td colSpan={6} className="py-3.5 px-4">
                    <div className="h-4 bg-slate-100 rounded w-full" />
                  </td>
                </tr>
              ))
            ) : (data?.items ?? []).length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="py-10 px-4 text-center text-sm text-slate-500"
                >
                  Nenhum backup encontrado com os filtros selecionados.
                </td>
              </tr>
            ) : (
              (data?.items ?? []).map((item) => (
                <tr
                  key={item.id}
                  className="hover:bg-slate-50/80 transition-colors"
                >
                  <td className="py-3 px-4 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                    {item.code}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">
                      {item.title}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {item.zeroQuotaStrategy}
                    </div>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap text-slate-700 font-medium">
                    {MODALITY_TEXT[item.modality]}
                  </td>
                  <td className="py-3 px-4 font-mono text-[11px] text-slate-700 max-w-[210px] truncate">
                    {item.customModelAlias}
                  </td>
                  <td className="py-3 px-4 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                    {item.upstreamModel} · {item.fallbackModel}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      disabled={creating || creatingProfileId === item.id}
                      onClick={() => handleUseProfile(item)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <KeyRound className="w-3 h-3" />
                      {creatingProfileId === item.id
                        ? "Gerando..."
                        : "Gerar API"}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {data && (
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
          <div className="tabular-nums">
            Exibindo {data.items.length} de{" "}
            {data.totalFiltered.toLocaleString("pt-BR")} resultados (Página{" "}
            {data.page} de {data.totalPages.toLocaleString("pt-BR")})
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 bg-white border border-slate-300 rounded-md hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
            >
              Anterior
            </button>
            <button
              type="button"
              disabled={page >= data.totalPages}
              onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
              className="px-3 py-1.5 bg-white border border-slate-300 rounded-md hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
            >
              Próxima
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
