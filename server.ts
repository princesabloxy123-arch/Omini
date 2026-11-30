import "dotenv/config";
import crypto from "crypto";
import express from "express";
import type { NextFunction, Request, Response } from "express";
import fs from "fs";
import path from "path";
import { createServer as createViteServer } from "vite";
import {
  createGeneratedApi,
  deleteGeneratedApi,
  findApiByKey,
  getCachedResult,
  getGatewayStats,
  listGeneratedApis,
  recordApiUsage,
  rotateApiKey,
  setCachedResult,
  togglePinApi,
  type GeneratedApiRecord,
} from "./server/api-store.ts";
import {
  FREE_MODELS,
  generateFreeGpsGrounding,
  generateFreeSpeech,
  generateFreeText,
  transcribeFreeAudio,
} from "./server/gemini.ts";
import {
  buildFullBackupBundle,
  getProfileById,
  queryIntelligenceMatrix,
  TOTAL_INTELLIGENCE_PROFILES,
} from "./server/intelligence-matrix.ts";

interface GatewayRequest extends Request {
  customApi?: GeneratedApiRecord;
}

function resolvePublicBaseUrl(req: Request): string {
  const envUrl = process.env.APP_URL;
  if (envUrl && envUrl !== "MY_APP_URL" && envUrl.startsWith("http")) {
    return envUrl.replace(/\/$/, "");
  }
  const proto = (req.headers["x-forwarded-proto"] as string) || req.protocol || "https";
  const host = (req.headers["x-forwarded-host"] as string) || req.get("host") || "localhost:3000";
  return `${proto}://${host}`;
}

function hashCacheKey(namespace: string, payload: unknown): string {
  const digest = crypto
    .createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex");
  return `${namespace}:${digest}`;
}

function authenticateCustomApiKey(
  req: GatewayRequest,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization || "";
  const bearerKey = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const headerKey =
    typeof req.headers["x-api-key"] === "string"
      ? req.headers["x-api-key"].trim()
      : "";
  const key = bearerKey || headerKey;

  if (!key) {
    res.status(401).json({
      error: {
        message:
          "Chave de API ausente. Envie Authorization: Bearer <CUSTOM_API_KEY> ou x-api-key.",
        code: "MISSING_API_KEY",
      },
    });
    return;
  }

  const record = findApiByKey(key);
  if (!record) {
    res.status(401).json({
      error: {
        message: "CUSTOM_API_KEY inválida ou revogada.",
        code: "INVALID_API_KEY",
      },
    });
    return;
  }

  req.customApi = record;
  next();
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.set("trust proxy", true);
  app.use(express.json({ limit: "25mb" }));

  // External CORS for /api/v1/* so Vercel / external apps can invoke the generated API directly
  app.use("/api/v1", (req: Request, res: Response, next: NextFunction) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, x-api-key"
    );
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  });

  // =========================================================================
  // Platform Management Endpoints (/api/platform/*)
  // =========================================================================

  app.get("/api/platform/summary", (req: Request, res: Response) => {
    const baseUrl = resolvePublicBaseUrl(req);
    const stats = getGatewayStats();
    res.json({
      baseUrl,
      v1Url: `${baseUrl}/api/v1`,
      totalIntelligenceBackups: TOTAL_INTELLIGENCE_PROFILES,
      freeModels: FREE_MODELS,
      stats,
    });
  });

  app.get("/api/platform/apis", (_req: Request, res: Response) => {
    res.json({ apis: listGeneratedApis() });
  });

  app.post("/api/platform/apis", (req: Request, res: Response) => {
    const body = req.body || {};
    const created = createGeneratedApi({
      name: typeof body.name === "string" ? body.name : undefined,
      customModel:
        typeof body.customModel === "string" ? body.customModel : undefined,
      profileId: typeof body.profileId === "string" ? body.profileId : undefined,
      modalities: Array.isArray(body.modalities) ? body.modalities : undefined,
      systemInstruction:
        typeof body.systemInstruction === "string"
          ? body.systemInstruction
          : undefined,
      pinned: body.pinned !== false,
    });
    res.status(201).json({ api: created });
  });

  app.post("/api/platform/apis/:id/pin", (req: Request, res: Response) => {
    const updated = togglePinApi(String(req.params.id));
    if (!updated) {
      res.status(404).json({ error: "API não encontrada." });
      return;
    }
    res.json({ api: updated });
  });

  app.post("/api/platform/apis/:id/rotate", (req: Request, res: Response) => {
    const updated = rotateApiKey(String(req.params.id));
    if (!updated) {
      res.status(404).json({ error: "API não encontrada." });
      return;
    }
    res.json({ api: updated });
  });

  app.delete("/api/platform/apis/:id", (req: Request, res: Response) => {
    const ok = deleteGeneratedApi(String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: "API não encontrada." });
      return;
    }
    res.json({ deleted: true, apis: listGeneratedApis() });
  });

  app.get("/api/platform/matrix", (req: Request, res: Response) => {
    const result = queryIntelligenceMatrix({
      q: typeof req.query.q === "string" ? req.query.q : undefined,
      modality:
        typeof req.query.modality === "string" ? req.query.modality : undefined,
      domain: typeof req.query.domain === "string" ? req.query.domain : undefined,
      page: typeof req.query.page === "string" ? Number(req.query.page) : 1,
      limit: typeof req.query.limit === "string" ? Number(req.query.limit) : 24,
    });
    res.json(result);
  });

  app.get("/api/platform/backup/export", (req: Request, res: Response) => {
    const baseUrl = resolvePublicBaseUrl(req);
    const bundle = buildFullBackupBundle(baseUrl);
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="hydrogenforge-5120-backup.json"'
    );
    res.send(JSON.stringify(bundle));
  });

  // =========================================================================
  // Public Custom API Gateway (/api/v1/*)
  // =========================================================================

  app.get(
    "/api/v1/models",
    authenticateCustomApiKey,
    (req: GatewayRequest, res: Response) => {
      const apiRecord = req.customApi!;
      res.json({
        object: "list",
        custom_model: apiRecord.customModel,
        data: [
          {
            id: apiRecord.customModel,
            object: "model",
            owned_by: "hydrogenforge",
            modalities: apiRecord.modalities,
            upstream_routing: {
              text: apiRecord.baseTextModel,
              audio_tts: apiRecord.baseAudioTtsModel,
              audio_transcribe: apiRecord.baseAudioTranscribeModel,
              gps: apiRecord.baseGpsModel,
            },
          },
          { id: FREE_MODELS.TEXT_PRIMARY, object: "model", owned_by: "gemini-free" },
          { id: FREE_MODELS.TEXT_FALLBACK, object: "model", owned_by: "gemini-free" },
          { id: FREE_MODELS.AUDIO_TTS_LITE, object: "model", owned_by: "gemini-free" },
          { id: FREE_MODELS.AUDIO_TTS_PRO, object: "model", owned_by: "gemini-free" },
          { id: FREE_MODELS.AUDIO_TRANSCRIBE, object: "model", owned_by: "gemini-free" },
        ],
      });
    }
  );

  app.post(
    "/api/v1/chat/completions",
    authenticateCustomApiKey,
    async (req: GatewayRequest, res: Response) => {
      try {
        const apiRecord = req.customApi!;
        const body = req.body || {};

        let prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
        let systemFromMessages = "";

        if (!prompt && Array.isArray(body.messages)) {
          const systemMsgs = body.messages
            .filter(
              (m: { role?: string; content?: unknown }) =>
                m.role === "system" && typeof m.content === "string"
            )
            .map((m: { content: string }) => m.content);
          systemFromMessages = systemMsgs.join("\n");

          const conversation = body.messages
            .filter(
              (m: { role?: string; content?: unknown }) =>
                m.role !== "system" && typeof m.content === "string"
            )
            .map(
              (m: { role: string; content: string }) =>
                `${m.role === "assistant" ? "Assistente" : "Usuário"}: ${m.content}`
            )
            .join("\n");
          prompt = conversation.trim();
        }

        if (!prompt) {
          res.status(400).json({
            error: {
              message: "Envie 'prompt' ou 'messages' válidos no corpo JSON.",
              code: "EMPTY_PROMPT",
            },
          });
          return;
        }

        const requestedModel =
          typeof body.model === "string" ? body.model.trim() : apiRecord.customModel;
        const preset = getProfileById(requestedModel);
        const systemInstruction =
          [apiRecord.systemInstruction, preset?.systemPrompt, systemFromMessages]
            .filter(Boolean)
            .join("\n\n") || undefined;

        const cacheKey = hashCacheKey("text", {
          requestedModel,
          systemInstruction,
          prompt,
          fastMode: Boolean(body.fastMode),
        });

        const cached = getCachedResult<{
          text: string;
          modelUsed: string;
          fallbackTriggered: boolean;
        }>(cacheKey);

        if (cached) {
          recordApiUsage(apiRecord.id, true);
          res.setHeader("X-Cache", "HIT");
          res.json({
            id: `chatcmpl_${crypto.randomBytes(6).toString("hex")}`,
            object: "chat.completion",
            created: Math.floor(Date.now() / 1000),
            model: requestedModel,
            upstreamModel: cached.modelUsed,
            cacheHit: true,
            fallbackTriggered: cached.fallbackTriggered,
            text: cached.text,
            choices: [
              {
                index: 0,
                message: { role: "assistant", content: cached.text },
                finish_reason: "stop",
              },
            ],
          });
          return;
        }

        const result = await generateFreeText({
          prompt,
          systemInstruction,
          preferredModel:
            requestedModel === FREE_MODELS.TEXT_FALLBACK
              ? FREE_MODELS.TEXT_FALLBACK
              : apiRecord.baseTextModel,
          fastMode: Boolean(body.fastMode),
        });

        setCachedResult(cacheKey, result, preset?.cacheTtlSeconds ?? 1800);
        recordApiUsage(apiRecord.id, false);
        res.setHeader("X-Cache", "MISS");

        res.json({
          id: `chatcmpl_${crypto.randomBytes(6).toString("hex")}`,
          object: "chat.completion",
          created: Math.floor(Date.now() / 1000),
          model: requestedModel,
          upstreamModel: result.modelUsed,
          cacheHit: false,
          fallbackTriggered: result.fallbackTriggered,
          text: result.text,
          choices: [
            {
              index: 0,
              message: { role: "assistant", content: result.text },
              finish_reason: "stop",
            },
          ],
        });
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : "Erro ao processar geração de texto.";
        res.status(502).json({ error: { message, code: "UPSTREAM_ERROR" } });
      }
    }
  );

  app.post(
    "/api/v1/audio/speech",
    authenticateCustomApiKey,
    async (req: GatewayRequest, res: Response) => {
      try {
        const apiRecord = req.customApi!;
        const body = req.body || {};
        const text =
          typeof body.text === "string"
            ? body.text.trim()
            : typeof body.input === "string"
              ? body.input.trim()
              : "";

        if (!text) {
          res.status(400).json({
            error: {
              message: "Envie 'text' ou 'input' para sintetizar o áudio.",
              code: "EMPTY_TTS_TEXT",
            },
          });
          return;
        }

        const allowedVoices = ["Puck", "Charon", "Kore", "Fenrir", "Zephyr"];
        const voiceName = allowedVoices.includes(body.voice)
          ? (body.voice as "Puck" | "Charon" | "Kore" | "Fenrir" | "Zephyr")
          : "Kore";
        const style = typeof body.style === "string" ? body.style.trim() : undefined;
        const model =
          body.model === FREE_MODELS.AUDIO_TTS_PRO
            ? FREE_MODELS.AUDIO_TTS_PRO
            : apiRecord.baseAudioTtsModel;

        const cacheKey = hashCacheKey("tts", { text, voiceName, style, model });
        const cached = getCachedResult<{
          audioBase64: string;
          mimeType: string;
          modelUsed: string;
        }>(cacheKey);

        if (cached) {
          recordApiUsage(apiRecord.id, true);
          res.setHeader("X-Cache", "HIT");
          if (body.response_format === "wav") {
            const buf = Buffer.from(cached.audioBase64, "base64");
            res.setHeader("Content-Type", "audio/wav");
            res.send(buf);
            return;
          }
          res.json({ ...cached, cacheHit: true });
          return;
        }

        const result = await generateFreeSpeech({
          text,
          voiceName,
          style,
          model,
        });

        setCachedResult(cacheKey, result, 3600);
        recordApiUsage(apiRecord.id, false);
        res.setHeader("X-Cache", "MISS");

        if (body.response_format === "wav") {
          const buf = Buffer.from(result.audioBase64, "base64");
          res.setHeader("Content-Type", "audio/wav");
          res.send(buf);
          return;
        }

        res.json({ ...result, cacheHit: false });
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : "Erro ao sintetizar áudio.";
        res.status(502).json({ error: { message, code: "TTS_ERROR" } });
      }
    }
  );

  app.post(
    "/api/v1/audio/transcriptions",
    authenticateCustomApiKey,
    async (req: GatewayRequest, res: Response) => {
      try {
        const apiRecord = req.customApi!;
        const body = req.body || {};
        const audioBase64 =
          typeof body.audioBase64 === "string" ? body.audioBase64.trim() : "";
        const mimeType =
          typeof body.mimeType === "string" && body.mimeType.trim()
            ? body.mimeType.trim()
            : "audio/webm";
        const instruction =
          typeof body.instruction === "string" ? body.instruction.trim() : undefined;

        if (!audioBase64) {
          res.status(400).json({
            error: {
              message: "Envie 'audioBase64' com o conteúdo de áudio codificado.",
              code: "MISSING_AUDIO",
            },
          });
          return;
        }

        const cacheKey = hashCacheKey("stt", {
          audioHash: crypto.createHash("sha256").update(audioBase64).digest("hex"),
          mimeType,
          instruction,
        });

        const cached = getCachedResult<{ text: string; modelUsed: string }>(
          cacheKey
        );
        if (cached) {
          recordApiUsage(apiRecord.id, true);
          res.setHeader("X-Cache", "HIT");
          res.json({ ...cached, cacheHit: true });
          return;
        }

        const result = await transcribeFreeAudio({
          audioBase64,
          mimeType,
          instruction,
        });

        setCachedResult(cacheKey, result, 3600);
        recordApiUsage(apiRecord.id, false);
        res.setHeader("X-Cache", "MISS");
        res.json({ ...result, cacheHit: false });
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : "Erro ao transcrever áudio.";
        res.status(502).json({ error: { message, code: "STT_ERROR" } });
      }
    }
  );

  app.post(
    "/api/v1/gps/grounding",
    authenticateCustomApiKey,
    async (req: GatewayRequest, res: Response) => {
      try {
        const apiRecord = req.customApi!;
        const body = req.body || {};
        const query = typeof body.query === "string" ? body.query.trim() : "";
        const latitude = Number(body.latitude);
        const longitude = Number(body.longitude);

        if (!query) {
          res.status(400).json({
            error: {
              message: "Envie 'query' descrevendo a busca geográfica ou rota.",
              code: "EMPTY_GPS_QUERY",
            },
          });
          return;
        }
        if (
          !Number.isFinite(latitude) ||
          !Number.isFinite(longitude) ||
          latitude < -90 ||
          latitude > 90 ||
          longitude < -180 ||
          longitude > 180
        ) {
          res.status(400).json({
            error: {
              message:
                "Coordenadas inválidas. Envie 'latitude' (-90..90) e 'longitude' (-180..180).",
              code: "INVALID_COORDINATES",
            },
          });
          return;
        }

        const cacheKey = hashCacheKey("gps", {
          query,
          lat: Number(latitude.toFixed(3)),
          lng: Number(longitude.toFixed(3)),
        });

        const cached = getCachedResult<{
          text: string;
          places: Array<{ title: string; uri: string; snippets: string[] }>;
          coordinates: { latitude: number; longitude: number };
          modelUsed: string;
        }>(cacheKey);

        if (cached) {
          recordApiUsage(apiRecord.id, true);
          res.setHeader("X-Cache", "HIT");
          res.json({ ...cached, cacheHit: true });
          return;
        }

        const result = await generateFreeGpsGrounding({
          query,
          latitude,
          longitude,
          systemInstruction: apiRecord.systemInstruction,
        });

        setCachedResult(cacheKey, result, 900);
        recordApiUsage(apiRecord.id, false);
        res.setHeader("X-Cache", "MISS");
        res.json({ ...result, cacheHit: false });
      } catch (err: unknown) {
        const message =
          err instanceof Error
            ? err.message
            : "Erro ao consultar grounding GPS / Maps.";
        res.status(502).json({ error: { message, code: "GPS_ERROR" } });
      }
    }
  );

  // =========================================================================
  // Vite Middleware (Dev) or Static Assets (Prod)
  // =========================================================================
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build não encontrado.");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`HydrogenForge API server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
