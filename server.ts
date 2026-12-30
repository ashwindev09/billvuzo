import crypto from "crypto";
import fs from "fs";
import express from "express";
import type { Request, Response, NextFunction } from "express";
import path from "path";
import dotenv from "dotenv";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import { google } from "googleapis";
import { parseProxyHost, resolveSafePopupOrigin } from "./src/lib/auditHelpers.ts";
import {
  sanitizeSpreadsheetCell,
  sanitizeSpreadsheetTitle,
} from "./src/lib/validation.ts";
import {
  buildLlmsFullTxt,
  buildLlmsTxt,
  buildRobotsTxt,
  buildSitemapXml,
} from "./src/lib/seo.ts";

dotenv.config();

const OAUTH_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

function resolveForwardedProto(req: Request): string {
  return (req.get('x-forwarded-proto') || '').split(',')[0].trim() || req.protocol;
}

function resolveRequestBaseUrl(req?: Request): string {
  if (process.env.APP_URL) {
    try {
      return new URL(process.env.APP_URL.trim()).origin;
    } catch {
      // fall through
    }
  }
  if (req) {
    const fallback = resolveSafePopupOrigin(
      process.env.APP_URL,
      req.get('x-forwarded-host'),
      req.get('host'),
      resolveForwardedProto(req)
    );
    if (fallback) return fallback;
  }
  return '';
}

function resolveGoogleRedirectUri(req?: Request): string {
  const configured = process.env.GOOGLE_REDIRECT_URI?.trim();
  if (configured) return configured;
  const baseUrl = resolveRequestBaseUrl(req);
  return baseUrl ? `${baseUrl}/api/auth/google/callback` : '';
}

function createGoogleOAuthClient(req?: Request) {
  const redirectUri = resolveGoogleRedirectUri(req);
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    redirectUri
  );
}

function getAllowedOrigins(): string[] {
  const origins = ['http://localhost:3000', 'http://127.0.0.1:3000'];
  if (process.env.APP_URL) {
    try {
      origins.push(new URL(process.env.APP_URL).origin);
    } catch {
      // ignore invalid APP_URL
    }
  }
  return origins;
}

function isSameOriginRequest(req: Request): boolean {
  const origin = req.get('origin');
  const expectedHost = parseProxyHost(req.get('x-forwarded-host'), req.get('host'));
  const allowedOrigins = getAllowedOrigins();
  if (!origin) {
    const referer = req.get('referer');
    if (!referer) return true; // non-browser or same-origin request without Origin/Referer
    try {
      const refererUrl = new URL(referer);
      if (expectedHost && refererUrl.host === expectedHost) return true;
      return allowedOrigins.includes(refererUrl.origin);
    } catch {
      return false;
    }
  }
  try {
    const originHost = new URL(origin).host;
    if (expectedHost && originHost === expectedHost) return true;
    return allowedOrigins.includes(origin);
  } catch {
    return false;
  }
}

function isTimingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function serializeJsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function formatSafeServerError(error: unknown): {
  name?: string;
  message: string;
  code?: string | number;
  status?: number;
} {
  if (!error || typeof error !== 'object') {
    return { message: String(error ?? 'Unknown error') };
  }
  const err = error as {
    name?: unknown;
    message?: unknown;
    code?: unknown;
    status?: unknown;
    response?: { status?: unknown };
  };
  const numericStatus = Number(err.status ?? err.response?.status);
  return {
    name: typeof err.name === 'string' ? err.name : undefined,
    message: typeof err.message === 'string' ? err.message : 'Unexpected server error',
    code:
      typeof err.code === 'string' || typeof err.code === 'number'
        ? err.code
        : undefined,
    status: Number.isFinite(numericStatus) ? numericStatus : undefined,
  };
}

function createRateLimiter(maxRequests: number, windowMs: number) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  const MAX_TRACKED_KEYS = 5000;
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const existing = hits.get(key);
    if (!existing || existing.resetAt <= now) {
      if (hits.size >= MAX_TRACKED_KEYS) {
        for (const [k, v] of hits.entries()) {
          if (v.resetAt <= now) hits.delete(k);
        }
        if (hits.size >= MAX_TRACKED_KEYS) {
          const oldestKey = hits.keys().next().value;
          if (oldestKey !== undefined) hits.delete(oldestKey);
        }
      }
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (existing.count >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: 'Too many requests. Please wait a moment and try again.',
      });
    }
    existing.count += 1;
    return next();
  };
}

const isValidSpreadsheetId = (id: unknown): id is string =>
  typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id);

const isSafeHostHeader = (host: string): boolean =>
  Boolean(host) && !/[\s/<>"'`@\\\u0000-\u001f\u007f]/.test(host);

async function startServer() {
  const app = express();
  const PORT = 3000;
  app.set('trust proxy', 1);

  // Security and Utility Middlewares
  app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    frameguard: false,
  }));
  const allowedOrigins = getAllowedOrigins();
  app.use(cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true
  }));
  app.use(
    morgan("dev", {
      skip: (req, res) =>
        !req.originalUrl.startsWith("/api") && res.statusCode < 400,
    })
  );
  app.use(cookieParser());
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true, limit: "2mb" }));

  // API Routes
  const apiRouter = express.Router();

  apiRouter.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    });
  });

  const authRateLimiter = createRateLimiter(60, 60_000);
  const exportRateLimiter = createRateLimiter(30, 60_000);
  apiRouter.use(["/auth", "/export"], (_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Pragma", "no-cache");
    next();
  });

  // Google OAuth Routes
  apiRouter.get("/auth/google/url", authRateLimiter, (req, res) => {
    if (!isSameOriginRequest(req)) {
      return res.status(403).json({ error: "Cross-origin request rejected." });
    }
    if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
      return res.status(503).json({
        error: "Google Sheets OAuth credentials are not configured on this server.",
      });
    }
    const redirectUri = resolveGoogleRedirectUri(req);
    if (!redirectUri) {
      return res.status(500).json({
        error: "Unable to resolve a valid OAuth callback URL.",
      });
    }
    const state = crypto.randomBytes(24).toString('hex');
    res.cookie('google_oauth_state', state, {
      ...OAUTH_COOKIE_OPTIONS,
      maxAge: 10 * 60 * 1000,
    });

    const scopes = [
      'https://www.googleapis.com/auth/spreadsheets',
      'https://www.googleapis.com/auth/drive.file'
    ];

    const url = createGoogleOAuthClient(req).generateAuthUrl({
      access_type: 'offline',
      scope: scopes,
      prompt: 'consent',
      state,
    });

    res.json({ url });
  });

  const isValidGoogleTokens = (value: unknown): value is Record<string, unknown> => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    const obj = value as Record<string, unknown>;
    const hasAccess = typeof obj.access_token === "string" && obj.access_token.trim().length > 0;
    const hasRefresh = typeof obj.refresh_token === "string" && obj.refresh_token.trim().length > 0;
    return hasAccess || hasRefresh;
  };

  const parseGoogleTokensCookie = (raw: unknown): Record<string, unknown> | null => {
    if (typeof raw !== "string" || !raw.trim()) return null;
    try {
      const parsed = JSON.parse(raw);
      return isValidGoogleTokens(parsed) ? parsed : null;
    } catch {
      return null;
    }
  };

  apiRouter.get(["/auth/google/callback", "/auth/google/callback/"], authRateLimiter, async (req, res) => {
    const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
    const oauthError = typeof req.query.error === 'string' ? req.query.error.trim() : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const expectedState = req.cookies.google_oauth_state;
    res.clearCookie('google_oauth_state', OAUTH_COOKIE_OPTIONS);

    const safeOrigin = resolveSafePopupOrigin(
      process.env.APP_URL,
      req.get('x-forwarded-host'),
      req.get('host'),
      resolveForwardedProto(req)
    );
    const targetOrigin = serializeJsonForScript(safeOrigin);

    if (oauthError && !code) {
      if (
        typeof expectedState === 'string' &&
        expectedState &&
        (!state || !isTimingSafeEqualString(state, expectedState))
      ) {
        return res.status(403).send("Invalid OAuth state");
      }
      const userMessage =
        oauthError === 'access_denied'
          ? 'Google authorization was cancelled.'
          : 'Google authorization could not be completed.';
      res.type('html');
      return res.status(400).send(`
        <html>
          <body>
            <script>
              if (window.opener && ${targetOrigin}) {
                window.opener.postMessage({ type: 'GOOGLE_AUTH_ERROR', error: ${serializeJsonForScript(userMessage)} }, ${targetOrigin});
                window.close();
              }
            </script>
            <p>${userMessage}</p>
          </body>
        </html>
      `);
    }

    if (!code) {
      return res.status(400).send("No code provided");
    }
    if (
      !state ||
      typeof expectedState !== 'string' ||
      !expectedState ||
      !isTimingSafeEqualString(state, expectedState)
    ) {
      return res.status(403).send("Invalid OAuth state");
    }

    if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
      return res.status(503).send("Google OAuth is not configured on this server");
    }

    try {
      const { tokens } = await createGoogleOAuthClient(req).getToken(code);
      if (!isValidGoogleTokens(tokens)) {
        return res.status(502).send("Google did not return valid authorization tokens");
      }

      res.cookie('google_tokens', JSON.stringify(tokens), {
        ...OAUTH_COOKIE_OPTIONS,
        maxAge: 30 * 24 * 60 * 60 * 1000 // 30 days
      });

      res.type('html');
      res.send(`
        <html>
          <body>
            <script>
              if (window.opener && ${targetOrigin}) {
                window.opener.postMessage({ type: 'GOOGLE_AUTH_SUCCESS' }, ${targetOrigin});
                window.close();
              } else {
                window.location.href = '/';
              }
            </script>
            <p>Authentication successful. This window should close automatically.</p>
          </body>
        </html>
      `);
    } catch (error) {
      console.error("Google Auth Callback Error:", formatSafeServerError(error));
      res.status(500).send("Authentication failed");
    }
  });

  apiRouter.get("/auth/google/status", authRateLimiter, (req, res) => {
    const raw = req.cookies?.google_tokens;
    const tokens = parseGoogleTokensCookie(raw);
    if (raw && !tokens) {
      res.clearCookie("google_tokens", OAUTH_COOKIE_OPTIONS);
    }
    res.json({ isAuthenticated: Boolean(tokens) });
  });

  apiRouter.post("/auth/google/disconnect", authRateLimiter, (req, res) => {
    if (!isSameOriginRequest(req)) {
      return res.status(403).json({ error: "Cross-origin request rejected" });
    }
    res.clearCookie("google_tokens", OAUTH_COOKIE_OPTIONS);
    res.clearCookie("google_oauth_state", OAUTH_COOKIE_OPTIONS);
    res.json({ success: true, isAuthenticated: false });
  });

  apiRouter.post("/export/google-sheets", exportRateLimiter, async (req, res) => {
    if (!isSameOriginRequest(req)) {
      return res.status(403).json({ error: "Cross-origin request rejected" });
    }

    const tokensStr = req.cookies?.google_tokens;
    if (!tokensStr) {
      return res.status(401).json({ error: "Not authenticated with Google" });
    }

    const tokens = parseGoogleTokensCookie(tokensStr);
    if (!tokens) {
      res.clearCookie("google_tokens", OAUTH_COOKIE_OPTIONS);
      return res.status(401).json({ error: "Invalid session cookie. Please reconnect Google." });
    }

    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return res.status(400).json({ error: "Invalid request body" });
    }

    const { data, title } = req.body as { data?: unknown; title?: unknown };
    if (!data || !Array.isArray(data) || data.length === 0) {
      return res.status(400).json({ error: "No data provided" });
    }
    if (data.length > 5000) {
      return res.status(400).json({ error: "Export exceeds maximum of 5,000 rows" });
    }

    const forbiddenKeys = new Set(['__proto__', 'constructor', 'prototype']);
    const headerSet = new Set<string>();
    const validRows: Record<string, unknown>[] = [];
    for (const row of data) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) {
        return res.status(400).json({ error: "Invalid data rows" });
      }
      const record = row as Record<string, unknown>;
      validRows.push(record);
      for (const key of Object.keys(record)) {
        if (!forbiddenKeys.has(key) && headerSet.size < 50) {
          headerSet.add(key);
        }
      }
    }
    const headers = Array.from(headerSet);
    if (headers.length === 0) {
      return res.status(400).json({ error: "Invalid data rows" });
    }

    if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
      return res.status(503).json({
        error: "Google Sheets OAuth credentials are not configured on this server.",
      });
    }

    const safeTitle = sanitizeSpreadsheetTitle(title);

    try {
      const auth = createGoogleOAuthClient(req);
      let latestTokens: Record<string, unknown> = { ...tokens };
      auth.on('tokens', (refreshed) => {
        if (!refreshed || typeof refreshed !== 'object') return;
        latestTokens = {
          ...latestTokens,
          ...refreshed,
          refresh_token: refreshed.refresh_token || latestTokens.refresh_token,
        };
        if (!res.headersSent) {
          res.cookie('google_tokens', JSON.stringify(latestTokens), {
            ...OAUTH_COOKIE_OPTIONS,
            maxAge: 30 * 24 * 60 * 60 * 1000,
          });
        }
      });
      auth.setCredentials(tokens);

      const sheets = google.sheets({ version: 'v4', auth });

      const spreadsheet = await sheets.spreadsheets.create({
        requestBody: {
          properties: {
            title: safeTitle
          }
        }
      });

      const spreadsheetId = spreadsheet.data.spreadsheetId;
      if (!isValidSpreadsheetId(spreadsheetId)) throw new Error("Failed to create spreadsheet");

      const values = [
        headers.map((h) => sanitizeSpreadsheetCell(h)),
        ...validRows.map((row) =>
          headers.map((header) =>
            sanitizeSpreadsheetCell(
              Object.prototype.hasOwnProperty.call(row, header) ? row[header] : ''
            )
          )
        )
      ];

      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: 'Sheet1!A1',
        valueInputOption: 'RAW',
        requestBody: {
          values
        }
      });

      res.json({
        success: true,
        spreadsheetId,
        url: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`
      });
    } catch (error) {
      console.error("Google Sheets Export Error:", formatSafeServerError(error));
      if (res.headersSent) return;
      const errObj = error as { status?: number; code?: number | string; message?: string };
      const msg = String(errObj?.message || '');
      const numericStatus = Number(errObj?.status ?? errObj?.code);
      if (
        numericStatus === 401 ||
        /invalid_grant|invalid_credentials|No refresh token|Token has been expired/i.test(msg)
      ) {
        res.clearCookie("google_tokens", OAUTH_COOKIE_OPTIONS);
        return res.status(401).json({ error: "Google session expired. Reconnect Google Sheets." });
      }
      if (
        numericStatus === 403 ||
        /insufficientPermissions|ACCESS_TOKEN_SCOPE_INSUFFICIENT/i.test(msg)
      ) {
        return res.status(403).json({
          error: "Google Sheets permission denied. Disconnect and grant spreadsheet access again.",
        });
      }
      if (numericStatus === 429 || /rateLimitExceeded|quotaExceeded/i.test(msg)) {
        return res.status(429).json({
          error: "Google Sheets rate limit reached. Please wait a moment and try again.",
        });
      }
      if (
        ['ETIMEDOUT', 'ECONNRESET', 'ENOTFOUND', 'ECONNREFUSED'].includes(String(errObj?.code || '')) ||
        /timeout|network|socket hang up/i.test(msg)
      ) {
        return res.status(504).json({
          error: "Timed out communicating with Google Sheets. Please try again.",
        });
      }
      res.status(500).json({ error: "Failed to export to Google Sheets" });
    }
  });

  // Explicit 404 for unknown API endpoints (never fall through to SPA HTML)
  apiRouter.use((_req, res) => {
    res.status(404).json({ error: { message: "API endpoint not found" } });
  });

  // Mount API router
  app.use("/api", apiRouter);

  // Global Error Handler for API (never leak stack traces to clients)
  app.use((err: { status?: number; type?: string; message?: string; stack?: string }, req: Request, res: Response, next: NextFunction) => {
    if (!req.originalUrl.startsWith("/api")) {
      return next(err);
    }
    const status =
      err.type === 'entity.parse.failed'
        ? 400
        : err.type === 'entity.too.large'
          ? 413
          : err.status || 500;
    if (status >= 500) {
      console.error("API Error:", formatSafeServerError(err));
    }
    res.status(status).json({
      error: {
        message:
          status === 400
            ? "Invalid request body"
            : status === 413
              ? "Request body is too large"
              : status < 500
                ? (err.message || "Bad Request")
                : "Internal Server Error",
      }
    });
  });

  // Dynamic domain-aware SEO, AEO, and GEO crawler endpoints
  const resolveDynamicSeoOrigin = (req: Request): string => {
    const forwardedHost = parseProxyHost(req.get("x-forwarded-host"));
    const directHost = parseProxyHost(req.get("host"));
    const host = isSafeHostHeader(forwardedHost)
      ? forwardedHost
      : isSafeHostHeader(directHost)
        ? directHost
        : "";
    if (host) {
      const forwardedProto = (req.get("x-forwarded-proto") || "").split(",")[0].trim().toLowerCase();
      const proto = forwardedProto === "https" || forwardedProto === "http"
        ? forwardedProto
        : req.protocol === "https"
          ? "https"
          : host.startsWith("localhost") || host.startsWith("127.0.0.1")
            ? "http"
            : "https";
      try {
        return new URL(`${proto}://${host}`).origin;
      } catch {
        // fall back below
      }
    }
    return resolveRequestBaseUrl(req);
  };

  app.get("/robots.txt", (req, res) => {
    res.type("text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.send(buildRobotsTxt(resolveDynamicSeoOrigin(req)));
  });

  app.get("/sitemap.xml", (req, res) => {
    res.type("application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.send(buildSitemapXml(resolveDynamicSeoOrigin(req)));
  });

  app.get("/llms.txt", (req, res) => {
    res.type("text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.send(buildLlmsTxt(resolveDynamicSeoOrigin(req)));
  });

  app.get("/llms-full.txt", (req, res) => {
    res.type("text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.send(buildLlmsFullTxt(resolveDynamicSeoOrigin(req)));
  });

  // Serve favicon.ico cleanly instead of falling through to 404
  app.get("/favicon.ico", (_req, res) => {
    const prodIcon = path.join(process.cwd(), "dist", "billvuz-icon.png");
    const devIcon = path.join(process.cwd(), "public", "billvuz-icon.png");
    const iconPath = fs.existsSync(prodIcon) ? prodIcon : devIcon;
    if (fs.existsSync(iconPath)) {
      res.type("image/png");
      res.setHeader("Cache-Control", "public, max-age=86400");
      return res.sendFile(iconPath);
    }
    return res.status(204).end();
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      if (path.extname(req.path)) {
        return res.status(404).end();
      }
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
    console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
