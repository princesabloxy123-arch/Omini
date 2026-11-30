import { useState } from "react";
import { KeyRound, Loader2 } from "lucide-react";
import type { BackupModality } from "../types";

interface ApiGeneratorFormProps {
  onCreateApi: (payload: {
    name: string;
    customModel: string;
    modalities: BackupModality[];
    systemInstruction: string;
    pinned: boolean;
  }) => Promise<void>;
  creating: boolean;
}

const ALL_MODALITIES: Array<{
  id: BackupModality;
  label: string;
  model: string;
}> = [
  { id: "text", label: "Texto & Raciocínio", model: "gemini-4-hydrogen" },
  {
    id: "audio-tts",
    label: "Áudio Síntese (TTS)",
    model: "gemini-3.8-flash-lite-tts",
  },
  {
    id: "audio-transcribe",
    label: "Transcrição de Áudio",
    model: "gemini-3.5-transcribe",
  },
  { id: "gps", label: "GPS & Rotas Maps", model: "googleMaps + hydrogen" },
];

export function ApiGeneratorForm({
  onCreateApi,
  creating,
}: ApiGeneratorFormProps) {
  const [name, setName] = useState("API Custom Vercel Multi-Modelo");
  const [customModel, setCustomModel] = useState("hydro-gemini-4-omni");
  const [modalities, setModalities] = useState<BackupModality[]>([
    "text",
    "audio-tts",
    "audio-transcribe",
    "gps",
  ]);
  const [systemInstruction, setSystemInstruction] = useState(
    "Assistente inteligente multi-operação (Texto, Áudio e GPS) operando com modelos gratuitos Gemini Hydrogen e cache anti-cota."
  );

  const toggleModality = (id: BackupModality) => {
    setModalities((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev;
        return prev.filter((item) => item !== id);
      }
      return [...prev, id];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onCreateApi({
      name,
      customModel,
      modalities,
      systemInstruction,
      pinned: true,
    });
  };

  return (
    <section
      id="gerador"
      className="bg-white border border-slate-200 rounded-xl p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            01. Gerador Automático de API Customizada
          </h2>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Gere instantaneamente uma chave{" "}
            <code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded">
              hydro_live_...
            </code>{" "}
            e um modelo unificado com operações de Texto, Áudio e GPS já fixados
            na tela para salvar na Vercel.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="api-name"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Nome da API
            </label>
            <input
              id="api-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: API Produção Vercel"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
          </div>

          <div>
            <label
              htmlFor="custom-model-alias"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Valor de CUSTOM_API_MODEL
            </label>
            <input
              id="custom-model-alias"
              type="text"
              required
              value={customModel}
              onChange={(e) => setCustomModel(e.target.value)}
              placeholder="hydro-gemini-4-omni"
              className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium text-slate-700 mb-2">
            Modelos de Operação Incluídos no Gateway (Camada Gratuita)
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {ALL_MODALITIES.map((item) => {
              const selected = modalities.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleModality(item.id)}
                  className={`text-left px-3.5 py-3 rounded-lg border transition-colors cursor-pointer ${
                    selected
                      ? "bg-blue-50/70 border-blue-600 text-slate-900"
                      : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <div className="text-xs font-semibold">{item.label}</div>
                  <div className="text-[11px] font-mono text-slate-500 mt-0.5 truncate">
                    {item.model}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label
            htmlFor="system-instruction"
            className="block text-xs font-medium text-slate-700 mb-1.5"
          >
            Instrução Base do Motor (System Instruction)
          </label>
          <textarea
            id="system-instruction"
            rows={2}
            value={systemInstruction}
            onChange={(e) => setSystemInstruction(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <p className="text-xs text-slate-500">
            A chave será gerada automaticamente no servidor e fixada no topo da
            tela.
          </p>
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {creating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <KeyRound className="w-4 h-4" />
            )}
            Gerar API & Fixar na Tela
          </button>
        </div>
      </form>
    </section>
  );
}
