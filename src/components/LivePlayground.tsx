import { useRef, useState } from "react";
import {
  ExternalLink,
  Loader2,
  MapPin,
  Mic,
  Play,
  Send,
  Square,
  Upload,
  Volume2,
} from "lucide-react";
import type { GeneratedApiRecord } from "../types";

interface LivePlaygroundProps {
  activeApi: GeneratedApiRecord | undefined;
  onApiUsed: () => void;
}

type PlaygroundTab = "text" | "tts" | "stt" | "gps";

interface GpsPlace {
  title: string;
  uri: string;
  snippets: string[];
}

export function LivePlayground({
  activeApi,
  onApiUsed,
}: LivePlaygroundProps) {
  const [tab, setTab] = useState<PlaygroundTab>("text");

  // Text state
  const [prompt, setPrompt] = useState(
    "Explique em 3 tópicos como economizar cota de API usando cache semântico e fallback automático."
  );
  const [textResult, setTextResult] = useState<string>("");
  const [textMeta, setTextMeta] = useState<string>("");
  const [textLoading, setTextLoading] = useState(false);

  // TTS state
  const [ttsText, setTtsText] = useState(
    "Olá! Sua API customizada HydrogenForge está operando com voz gratuita de alta definição."
  );
  const [voice, setVoice] = useState<"Kore" | "Puck" | "Charon" | "Fenrir" | "Zephyr">("Kore");
  const [ttsAudioUrl, setTtsAudioUrl] = useState<string>("");
  const [ttsMeta, setTtsMeta] = useState<string>("");
  const [ttsLoading, setTtsLoading] = useState(false);

  // STT state
  const [recording, setRecording] = useState(false);
  const [sttText, setSttText] = useState("");
  const [sttMeta, setSttMeta] = useState("");
  const [sttLoading, setSttLoading] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  // GPS state
  const [gpsQuery, setGpsQuery] = useState(
    "Quais são os 3 melhores cafés ou restaurantes próximos a estas coordenadas?"
  );
  const [latitude, setLatitude] = useState("-23.55052");
  const [longitude, setLongitude] = useState("-46.633308");
  const [gpsText, setGpsText] = useState("");
  const [gpsPlaces, setGpsPlaces] = useState<GpsPlace[]>([]);
  const [gpsMeta, setGpsMeta] = useState("");
  const [gpsLoading, setGpsLoading] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string>("");

  const apiKey = activeApi?.apiKey || "";

  const runTextTest = async () => {
    if (!apiKey) return;
    setErrorMsg("");
    setTextLoading(true);
    try {
      const res = await fetch("/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: activeApi?.customModel,
          messages: [{ role: "user", content: prompt }],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error?.message || "Erro ao consultar texto.");
      }
      setTextResult(data.text || "");
      setTextMeta(
        `Modelo: ${data.upstreamModel} · Cache: ${
          data.cacheHit ? "HIT (0 cota)" : "MISS"
        }${data.fallbackTriggered ? " · Fallback acionado" : ""}`
      );
      onApiUsed();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Falha na requisição.");
    } finally {
      setTextLoading(false);
    }
  };

  const runTtsTest = async () => {
    if (!apiKey) return;
    setErrorMsg("");
    setTtsLoading(true);
    try {
      const res = await fetch("/api/v1/audio/speech", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          text: ttsText,
          voice,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error?.message || "Erro ao sintetizar áudio.");
      }
      setTtsAudioUrl(`data:${data.mimeType || "audio/wav"};base64,${data.audioBase64}`);
      setTtsMeta(
        `Modelo: ${data.modelUsed} · Voz: ${voice} · Cache: ${
          data.cacheHit ? "HIT (0 cota)" : "MISS"
        }`
      );
      onApiUsed();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Falha no áudio TTS.");
    } finally {
      setTtsLoading(false);
    }
  };

  const transcribeBlob = async (blob: Blob, mimeType: string) => {
    if (!apiKey) return;
    setErrorMsg("");
    setSttLoading(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(String(reader.result || ""));
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });

      const res = await fetch("/api/v1/audio/transcriptions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          audioBase64: base64,
          mimeType,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error?.message || "Erro ao transcrever áudio.");
      }
      setSttText(data.text || "");
      setSttMeta(
        `Modelo: ${data.modelUsed} · Cache: ${data.cacheHit ? "HIT" : "MISS"}`
      );
      onApiUsed();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "Falha na transcrição."
      );
    } finally {
      setSttLoading(false);
    }
  };

  const toggleRecording = async () => {
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }

    setErrorMsg("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const mimeType = recorder.mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: mimeType });
        void transcribeBlob(blob, mimeType);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setErrorMsg(
        "Não foi possível acessar o microfone. Você também pode enviar um arquivo de áudio."
      );
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void transcribeBlob(file, file.type || "audio/mp3");
  };

  const detectBrowserGps = () => {
    if (!navigator.geolocation) {
      setErrorMsg("Geolocalização não suportada neste navegador.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
      },
      () => {
        setErrorMsg("Permissão de localização negada; ajuste as coordenadas manualmente.");
      }
    );
  };

  const runGpsTest = async () => {
    if (!apiKey) return;
    setErrorMsg("");
    setGpsLoading(true);
    try {
      const res = await fetch("/api/v1/gps/grounding", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          query: gpsQuery,
          latitude: Number(latitude),
          longitude: Number(longitude),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error?.message || "Erro na consulta GPS.");
      }
      setGpsText(data.text || "");
      setGpsPlaces(Array.isArray(data.places) ? data.places : []);
      setGpsMeta(
        `Modelo: ${data.modelUsed} + Google Maps · Cache: ${
          data.cacheHit ? "HIT (0 cota)" : "MISS"
        }`
      );
      onApiUsed();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Falha na busca GPS.");
    } finally {
      setGpsLoading(false);
    }
  };

  return (
    <section
      id="playground"
      className="bg-white border border-slate-200 rounded-xl p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            04. Playground Ao Vivo (Texto, Áudio TTS, Transcrição e GPS)
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Teste sua API gerada diretamente nos endpoints{" "}
            <code className="text-xs font-mono bg-slate-100 px-1.5 py-0.5 rounded">
              /api/v1/*
            </code>{" "}
            usando a chave selecionada:{" "}
            <span className="font-medium text-slate-900">
              {activeApi?.name || "—"}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: "text", label: "Texto (Hydrogen)" },
              { id: "tts", label: "Áudio TTS" },
              { id: "stt", label: "Transcrição" },
              { id: "gps", label: "GPS & Maps" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setErrorMsg("");
              }}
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
      </div>

      {errorMsg && (
        <div className="mt-4 px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg">
          {errorMsg}
        </div>
      )}

      {/* TEXT TAB */}
      {tab === "text" && (
        <div className="mt-5 space-y-4">
          <textarea
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            placeholder="Digite seu prompt para testar /api/v1/chat/completions..."
          />
          <div className="flex items-center justify-between gap-4">
            <span className="text-xs font-mono text-slate-500">
              POST /api/v1/chat/completions
            </span>
            <button
              type="button"
              disabled={textLoading || !apiKey}
              onClick={runTextTest}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {textLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              Executar Texto
            </button>
          </div>
          {textResult && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
              <div className="text-[11px] font-mono text-slate-500">
                {textMeta}
              </div>
              <div className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                {textResult}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TTS TAB */}
      {tab === "tts" && (
        <div className="mt-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Texto para Síntese de Voz
              </label>
              <input
                type="text"
                value={ttsText}
                onChange={(e) => setTtsText(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Voz Gratuita
              </label>
              <select
                value={voice}
                onChange={(e) =>
                  setVoice(
                    e.target.value as
                      | "Kore"
                      | "Puck"
                      | "Charon"
                      | "Fenrir"
                      | "Zephyr"
                  )
                }
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="Kore">Kore</option>
                <option value="Puck">Puck</option>
                <option value="Charon">Charon</option>
                <option value="Fenrir">Fenrir</option>
                <option value="Zephyr">Zephyr</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4">
            <span className="text-xs font-mono text-slate-500">
              POST /api/v1/audio/speech (WAV 24kHz)
            </span>
            <button
              type="button"
              disabled={ttsLoading || !apiKey}
              onClick={runTtsTest}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {ttsLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
              Gerar Áudio WAV
            </button>
          </div>

          {ttsAudioUrl && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
              <div className="text-[11px] font-mono text-slate-500">
                {ttsMeta}
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <audio controls src={ttsAudioUrl} className="max-w-full" />
                <a
                  href={ttsAudioUrl}
                  download="hydrogen-tts.wav"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100"
                >
                  <Play className="w-3 h-3" />
                  Baixar .WAV
                </a>
              </div>
            </div>
          )}
        </div>
      )}

      {/* STT TAB */}
      {tab === "stt" && (
        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={sttLoading || !apiKey}
              onClick={toggleRecording}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                recording
                  ? "bg-red-600 hover:bg-red-700 text-white"
                  : "bg-blue-600 hover:bg-blue-700 text-white"
              }`}
            >
              {recording ? (
                <>
                  <Square className="w-3.5 h-3.5" />
                  Parar Gravação e Transcrever
                </>
              ) : (
                <>
                  <Mic className="w-3.5 h-3.5" />
                  Gravar Microfone
                </>
              )}
            </button>

            <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0">
              <Upload className="w-3.5 h-3.5" />
              Enviar Arquivo (.mp3, .wav, .webm)
              <input
                type="file"
                accept="audio/*"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>

            {sttLoading && (
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Transcrevendo áudio via gemini-3.5-transcribe...
              </span>
            )}
          </div>

          {sttText && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
              <div className="text-[11px] font-mono text-slate-500">
                {sttMeta}
              </div>
              <div className="text-sm text-slate-800 whitespace-pre-wrap">
                {sttText}
              </div>
            </div>
          )}
        </div>
      )}

      {/* GPS TAB */}
      {tab === "gps" && (
        <div className="mt-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Latitude
              </label>
              <input
                type="text"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Longitude
              </label>
              <input
                type="text"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex items-end">
              <button
                type="button"
                onClick={detectBrowserGps}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5" />
                Usar Meu GPS Atual
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
            <span>Coordenadas rápidas:</span>
            <button
              type="button"
              onClick={() => {
                setLatitude("-23.55052");
                setLongitude("-46.633308");
              }}
              className="hover:text-blue-600 underline cursor-pointer"
            >
              São Paulo
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => {
                setLatitude("-22.906847");
                setLongitude("-43.172896");
              }}
              className="hover:text-blue-600 underline cursor-pointer"
            >
              Rio de Janeiro
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => {
                setLatitude("-15.797515");
                setLongitude("-47.891887");
              }}
              className="hover:text-blue-600 underline cursor-pointer"
            >
              Brasília
            </button>
          </div>

          <input
            type="text"
            value={gpsQuery}
            onChange={(e) => setGpsQuery(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            placeholder="Descreva sua consulta geográfica..."
          />

          <div className="flex items-center justify-between gap-4">
            <span className="text-xs font-mono text-slate-500">
              POST /api/v1/gps/grounding
            </span>
            <button
              type="button"
              disabled={gpsLoading || !apiKey}
              onClick={runGpsTest}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {gpsLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <MapPin className="w-3.5 h-3.5" />
              )}
              Consultar GPS &amp; Maps
            </button>
          </div>

          {(gpsText || gpsPlaces.length > 0) && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
              <div className="text-[11px] font-mono text-slate-500">
                {gpsMeta}
              </div>
              {gpsText && (
                <div className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                  {gpsText}
                </div>
              )}
              {gpsPlaces.length > 0 && (
                <div className="pt-3 border-t border-slate-200 space-y-2">
                  <div className="text-xs font-semibold text-slate-900">
                    Locais Encontrados no Google Maps:
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {gpsPlaces.map((place, idx) => (
                      <a
                        key={`${place.uri}-${idx}`}
                        href={place.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-3 bg-white border border-slate-200 hover:border-blue-500 rounded-lg flex items-start justify-between gap-2 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-blue-700 truncate">
                            {place.title}
                          </div>
                          {place.snippets[0] && (
                            <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                              {place.snippets[0]}
                            </p>
                          )}
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
