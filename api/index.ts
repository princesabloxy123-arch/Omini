import express from "express";
import type { NextFunction, Request, Response } from "express";
import { registerApiRoutes } from "../server/app.ts";

const app = express();

// Reconstruct original /api/* path when Vercel rewrites /api/(.*) -> /api/index?__path=$1
app.use((req: Request, _res: Response, next: NextFunction) => {
  try {
    const urlObj = new URL(req.url || "/", "http://localhost");
    const rewrittenPath = urlObj.searchParams.get("__path");
    if (rewrittenPath !== null) {
      urlObj.searchParams.delete("__path");
      const qs = urlObj.searchParams.toString();
      req.url = `/api/${rewrittenPath}${qs ? `?${qs}` : ""}`;
    }
  } catch {
    // keep original req.url
  }
  next();
});

registerApiRoutes(app);

export default app;
