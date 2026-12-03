import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  buildSecurityAuditReport,
  DEFAULT_SECURITY_HEADERS,
  runLocalSecurityAnalysis,
} from './src/utils/securityAnalyzer.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, 'data');
const DB_PATH = path.join(DATA_DIR, 'database.json');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const UPLOADS_DIR = path.join(PUBLIC_DIR, 'uploads');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

interface DbSchema {
  settings: Record<string, unknown>;
  vendors: unknown[];
  units: unknown[];
  batches: unknown[];
  users: unknown[];
}

const EMBEDDED_WEBHOOK_URL =
  'https://script.google.com/macros/s/AKfycbw38lMkKGRhGpacS4YajfETX56nZcte4oGBR7xBOV-DIW1BjLzV6Xlb58N4wQxnX3d1/exec';
const EMBEDDED_SPREADSHEET_URL =
  'https://docs.google.com/spreadsheets/d/1DvFQ0Sgr3q9FJIgiMzIE8iUwMJvaGCKiQP799OJyNOk/edit';
const EMBEDDED_DRIVE_FOLDER_ID = '1wSk1Z2u4vO2JJSRq8rpw4YHuKp2SW52u';
const SESSION_SECRET_PATH = path.join(DATA_DIR, '.session-secret');

function getOrInitSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim()) {
    return process.env.SESSION_SECRET.trim();
  }
  try {
    if (fs.existsSync(SESSION_SECRET_PATH)) {
      const existing = fs.readFileSync(SESSION_SECRET_PATH, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SESSION_SECRET_PATH, generated, { encoding: 'utf8', mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

function getDefaultDb(): DbSchema {
  return {
    settings: {
      namaAplikasi: 'SIM-HUNTARA BNPB',
      subJudulAplikasi: 'Sistem Informasi Pemantauan Progres & Pencairan Hunian Sementara (Multi-Vendor)',
      namaPaketDefault: 'PEKERJAAN PEMBANGUNAN HUNTARA TYPE SINGLE/INSITU',
      kepadaYth: 'BAPAK KEPALA BADAN NASIONAL PENANGGULANGAN BENCANA',
      cqPejabat: 'Cq. PEJABAT PEMBUAT KOMITMEN',
      satkeruraian:
        'DANA SIAP PAKAI PEMBANGUNAN HUNIAN SEMENTARA, DTH, INFRASTRUKTUR DARURAT DAN OPERASI PENDUKUNG PERCEPATAN PENANGANAN DARURAT BENCANA DI PROV. MALUKU',
      alamatTujuanSurat: 'Graha BNPB Jl. Pramuka Kav. 38 Matraman - Jakarta Timur',
      minimalUnitTagihan: 10,
      targetDriveFolderId: EMBEDDED_DRIVE_FOLDER_ID,
      webhookUrl: EMBEDDED_WEBHOOK_URL,
      spreadsheetId: EMBEDDED_SPREADSHEET_URL,
      spreadsheetName: 'DATABASE_SIM_HUNTARA_NTT',
    },
    vendors: [],
    units: [],
    batches: [],
    users: [],
  };
}

function readDb(): DbSchema {
  try {
    if (!fs.existsSync(DB_PATH)) {
      const def = getDefaultDb();
      fs.writeFileSync(DB_PATH, JSON.stringify(def, null, 2), 'utf8');
      return def;
    }
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DbSchema>;
    const baseSettings = getDefaultDb().settings;
    const mergedSettings: Record<string, unknown> = {
      ...baseSettings,
      ...(parsed.settings || {}),
    };
    if (!isValidGasWebhookUrl(mergedSettings.webhookUrl)) {
      mergedSettings.webhookUrl = EMBEDDED_WEBHOOK_URL;
    }
    if (typeof mergedSettings.targetDriveFolderId !== 'string' || !mergedSettings.targetDriveFolderId.trim()) {
      mergedSettings.targetDriveFolderId = EMBEDDED_DRIVE_FOLDER_ID;
    }
    if (typeof mergedSettings.spreadsheetId !== 'string' || !mergedSettings.spreadsheetId.trim()) {
      mergedSettings.spreadsheetId = EMBEDDED_SPREADSHEET_URL;
    }
    return {
      settings: mergedSettings,
      vendors: Array.isArray(parsed.vendors) ? parsed.vendors : [],
      units: Array.isArray(parsed.units) ? parsed.units : [],
      batches: Array.isArray(parsed.batches) ? parsed.batches : [],
      users: Array.isArray(parsed.users) ? parsed.users : [],
    };
  } catch (err) {
    console.error('Error reading DB:', err);
    return getDefaultDb();
  }
}

function writeDb(data: DbSchema): void {
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
}

function getLanUrls(port: number): string[] {
  const nets = os.networkInterfaces();
  const urls: string[] = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        urls.push(`http://${net.address}:${port}`);
      }
    }
  }
  return urls;
}

function cleanGasWebhookUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== 'string') return '';
  return rawUrl.trim().replace(/^[<"'\s]+|[>"'\s]+$/g, '');
}

function isValidGasWebhookUrl(rawUrl: unknown): rawUrl is string {
  const cleaned = cleanGasWebhookUrl(rawUrl);
  if (!cleaned) return false;
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'https:') return false;
    return (
      parsed.hostname === 'script.google.com' ||
      parsed.hostname === 'script.googleusercontent.com'
    );
  } catch {
    return false;
  }
}

function resolveWebhookUrl(providedUrl?: unknown): string {
  if (isValidGasWebhookUrl(providedUrl)) {
    return cleanGasWebhookUrl(providedUrl);
  }
  const db = readDb();
  const saved = db.settings?.webhookUrl;
  if (isValidGasWebhookUrl(saved)) {
    return cleanGasWebhookUrl(saved);
  }
  return EMBEDDED_WEBHOOK_URL;
}

const ACTIVE_SECURITY_HEADERS = DEFAULT_SECURITY_HEADERS;

const SESSION_SECRET = getOrInitSessionSecret();
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_LOCKOUT_MS = 5 * 60 * 1000;

interface StoredUserRecord {
  id: string;
  username: string;
  email?: string;
  nama?: string;
  perusahaan?: string;
  jabatan?: string;
  vendorId?: string;
  role?: 'admin' | 'vendor';
  createdAt?: string;
  passwordHash?: string;
  clientVerifier?: string;
  password?: string;
  [key: string]: unknown;
}

interface AuthTokenPayload {
  jti: string;
  uid: string;
  username: string;
  role: 'admin' | 'vendor';
  iat: number;
  exp: number;
}

const revokedTokenDigests = new Set<string>();
const loginFailTracker = new Map<string, { count: number; firstAttemptAt: number; lockedUntil: number }>();
const ipFailTracker = new Map<string, { count: number; firstAttemptAt: number; lockedUntil: number }>();

function getTokenDigest(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function sanitizeUserForClient(raw: unknown): Record<string, unknown> {
  const user = (raw && typeof raw === 'object' ? raw : {}) as StoredUserRecord;
  const { password: _p, passwordHash: _ph, clientVerifier: _cv, ...safe } = user;
  return safe;
}

function sanitizeUsersForClient(users: unknown[]): Record<string, unknown>[] {
  return Array.isArray(users) ? users.map(sanitizeUserForClient) : [];
}

function verifyScryptPassword(plain: string, storedHash?: unknown): boolean {
  if (typeof storedHash !== 'string' || !storedHash.startsWith('scrypt$')) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(plain, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function signAuthToken(user: StoredUserRecord): { token: string; expiresAt: number } {
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  const payload: AuthTokenPayload = {
    jti: crypto.randomBytes(12).toString('hex'),
    uid: String(user.id || ''),
    username: String(user.username || ''),
    role: user.role === 'vendor' ? 'vendor' : 'admin',
    iat: now,
    exp: expiresAt,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return { token: `${encodedPayload}.${signature}`, expiresAt };
}

function verifyAuthToken(token: string): StoredUserRecord | null {
  if (!token || typeof token !== 'string') return null;
  if (revokedTokenDigests.has(getTokenDigest(token))) return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const encodedPayload = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!encodedPayload || !providedSig) return null;

  try {
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(encodedPayload)
      .digest('base64url');
    const a = Buffer.from(providedSig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    const parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as AuthTokenPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) return null;

    const db = readDb();
    const matched = (db.users as StoredUserRecord[]).find(
      (u) => String(u?.id || '') === parsed.uid && String(u?.username || '') === parsed.username
    );
    return matched || null;
  } catch {
    return null;
  }
}

function extractBearerToken(req: express.Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string') return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

function requireAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  const token = extractBearerToken(req);
  const user = token ? verifyAuthToken(token) : null;
  if (!user) {
    res.status(401).json({
      ok: false,
      unauthorized: true,
      error: 'Sesi otentikasi tidak valid atau telah berakhir. Silakan masuk kembali.',
    });
    return;
  }
  (req as express.Request & { authUser?: StoredUserRecord }).authUser = user;
  next();
}

const apiRateBuckets = new Map<string, { count: number; resetAt: number }>();

function rateLimitApi(req: express.Request, res: express.Response, next: express.NextFunction) {
  const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
  const now = Date.now();
  const windowMs = 60_000;
  const maxRequests = 120;
  const existing = apiRateBuckets.get(ip);

  if (!existing || now > existing.resetAt) {
    apiRateBuckets.set(ip, { count: 1, resetAt: now + windowMs });
    next();
    return;
  }

  existing.count += 1;
  if (existing.count > maxRequests) {
    res.status(429).json({
      ok: false,
      error: 'Terlalu banyak permintaan API dalam satu menit. Silakan tunggu beberapa detik.',
    });
    return;
  }
  next();
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(self), microphone=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    next();
  });

  app.use('/api', rateLimitApi);
  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ extended: true, limit: '50mb' }));

  // Serve uploaded & static assets cleanly
  app.use('/assets', express.static(path.join(PUBLIC_DIR, 'assets')));
  app.use('/uploads', express.static(UPLOADS_DIR));

  // API Auth: Login with salted scrypt verification, anti-bot honeypot, and brute-force lockout
  app.post('/api/auth/login', (req, res) => {
    const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
    const now = Date.now();
    const { username, password, honeypot } = req.body || {};

    if (typeof honeypot === 'string' && honeypot.trim().length > 0) {
      res.status(400).json({
        ok: false,
        botBlocked: true,
        error: 'Permintaan login otomatis diblokir oleh verifikasi keamanan formulir.',
      });
      return;
    }

    if (
      typeof username !== 'string' ||
      typeof password !== 'string' ||
      !username.trim() ||
      !password ||
      username.length > 128 ||
      password.length > 128
    ) {
      res.status(400).json({
        ok: false,
        error: 'Username dan password wajib diisi dengan format yang valid.',
      });
      return;
    }

    const usernameLower = username.trim().toLowerCase();
    const lockKey = `${ip}:${usernameLower}`;

    const ipRecord = ipFailTracker.get(ip);
    if (ipRecord && ipRecord.lockedUntil > now) {
      const retryAfterSeconds = Math.max(1, Math.ceil((ipRecord.lockedUntil - now) / 1000));
      res.status(429).json({
        ok: false,
        locked: true,
        retryAfterSeconds,
        error: `Terlalu banyak percobaan login dari jaringan ini. Coba lagi dalam ${retryAfterSeconds} detik.`,
      });
      return;
    }

    const userRecord = loginFailTracker.get(lockKey);
    if (userRecord && userRecord.lockedUntil > now) {
      const retryAfterSeconds = Math.max(1, Math.ceil((userRecord.lockedUntil - now) / 1000));
      res.status(429).json({
        ok: false,
        locked: true,
        retryAfterSeconds,
        error: `Akun sementara dikunci karena salah password berulang. Coba lagi dalam ${retryAfterSeconds} detik.`,
      });
      return;
    }

    const db = readDb();
    const matched = (db.users as StoredUserRecord[]).find(
      (u) =>
        String(u?.username || '').trim().toLowerCase() === usernameLower ||
        String(u?.email || '').trim().toLowerCase() === usernameLower
    );

    const passwordOk = matched ? verifyScryptPassword(password, matched.passwordHash) : false;

    if (!matched || !passwordOk) {
      const curUserFail =
        !userRecord || now - userRecord.firstAttemptAt > LOGIN_WINDOW_MS
          ? { count: 1, firstAttemptAt: now, lockedUntil: 0 }
          : { ...userRecord, count: userRecord.count + 1 };

      const curIpFail =
        !ipRecord || now - ipRecord.firstAttemptAt > LOGIN_WINDOW_MS
          ? { count: 1, firstAttemptAt: now, lockedUntil: 0 }
          : { ...ipRecord, count: ipRecord.count + 1 };

      if (curIpFail.count >= 15) {
        curIpFail.lockedUntil = now + LOGIN_LOCKOUT_MS;
      }
      ipFailTracker.set(ip, curIpFail);

      if (curUserFail.count >= LOGIN_MAX_ATTEMPTS) {
        curUserFail.lockedUntil = now + LOGIN_LOCKOUT_MS;
        loginFailTracker.set(lockKey, curUserFail);
        const retryAfterSeconds = Math.ceil(LOGIN_LOCKOUT_MS / 1000);
        res.status(429).json({
          ok: false,
          locked: true,
          retryAfterSeconds,
          error: `Batas ${LOGIN_MAX_ATTEMPTS} kali percobaan terlewati. Login dikunci selama 5 menit untuk keamanan.`,
        });
        return;
      }

      loginFailTracker.set(lockKey, curUserFail);
      const remainingAttempts = Math.max(1, LOGIN_MAX_ATTEMPTS - curUserFail.count);
      res.status(401).json({
        ok: false,
        remainingAttempts,
        error: `Username atau password tidak sesuai. Sisa percobaan: ${remainingAttempts}x.`,
      });
      return;
    }

    loginFailTracker.delete(lockKey);
    ipFailTracker.delete(ip);
    const { token, expiresAt } = signAuthToken(matched);

    res.json({
      ok: true,
      token,
      expiresAt,
      user: sanitizeUserForClient(matched),
    });
  });

  // API Auth: Logout & revoke active bearer token
  app.post('/api/auth/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      revokedTokenDigests.add(getTokenDigest(token));
    }
    res.json({ ok: true, message: 'Sesi telah dikunci dan token dicabut.' });
  });

  // API Auth: Verify current session token
  app.get('/api/auth/session', (req, res) => {
    const token = extractBearerToken(req);
    const user = token ? verifyAuthToken(token) : null;
    if (!user) {
      res.status(401).json({ ok: false, unauthorized: true, error: 'Sesi belum terotentikasi.' });
      return;
    }
    res.json({ ok: true, user: sanitizeUserForClient(user) });
  });

  // API: Load full application state (protected, credentials stripped)
  app.get('/api/state', requireAuth, (_req, res) => {
    const db = readDb();
    res.json({
      ...db,
      users: sanitizeUsersForClient(db.users),
      serverInfo: {
        port: PORT,
        localUrl: `http://localhost:${PORT}`,
        lanUrls: getLanUrls(PORT),
        timestamp: new Date().toISOString(),
      },
    });
  });

  // API: Save full state (protected, server-side password hashes preserved)
  app.post('/api/save-state', requireAuth, (req, res) => {
    try {
      const body = req.body || {};
      const db = readDb();
      if (body.settings && typeof body.settings === 'object') {
        const nextSettings = { ...body.settings } as Record<string, unknown>;
        if (typeof nextSettings.webhookUrl === 'string') {
          nextSettings.webhookUrl = cleanGasWebhookUrl(nextSettings.webhookUrl);
        }
        if (typeof nextSettings.targetDriveFolderId === 'string') {
          nextSettings.targetDriveFolderId =
            extractDriveFolderIdParam(nextSettings.targetDriveFolderId) || EMBEDDED_DRIVE_FOLDER_ID;
        }
        db.settings = nextSettings;
      }
      if (Array.isArray(body.vendors)) db.vendors = body.vendors;
      if (Array.isArray(body.units)) db.units = body.units;
      if (Array.isArray(body.batches)) db.batches = body.batches;
      if (Array.isArray(body.users)) {
        const existingUsers = db.users as StoredUserRecord[];
        db.users = body.users.map((incomingRaw: unknown) => {
          const incoming = (incomingRaw && typeof incomingRaw === 'object' ? incomingRaw : {}) as StoredUserRecord;
          const prev = existingUsers.find(
            (u) =>
              (incoming.id && u.id === incoming.id) ||
              (incoming.username && u.username.toLowerCase() === String(incoming.username).toLowerCase())
          );
          const { password: _dropPlain, passwordHash: _dropHash, clientVerifier: _dropVerifier, ...safeMeta } = incoming;
          if (prev) {
            return {
              ...prev,
              ...safeMeta,
              passwordHash: prev.passwordHash,
              clientVerifier: prev.clientVerifier,
            };
          }
          return safeMeta;
        });
      }
      writeDb(db);
      res.json({ ok: true, message: 'Data berhasil disimpan ke server.', savedAt: new Date().toISOString() });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Gagal menyimpan data' });
    }
  });

  // API: Upload local image file (kop surat, logo, stamp, foto)
  app.post('/api/upload', requireAuth, (req, res) => {
    try {
      const { dataUrl, prefix = 'img' } = req.body || {};
      if (!dataUrl || typeof dataUrl !== 'string') {
        res.status(400).json({ ok: false, error: 'dataUrl kosong' });
        return;
      }
      const match = dataUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
      if (!match) {
        res.status(400).json({ ok: false, error: 'Format gambar Base64 tidak valid' });
        return;
      }
      let ext = match[1].toLowerCase();
      if (ext === 'jpeg') ext = 'jpg';
      if (ext === 'svg+xml') ext = 'svg';
      const safeExt = ['jpg', 'png', 'webp', 'svg'].includes(ext) ? ext : 'jpg';
      const base64Data = match[2];
      const safePrefix = String(prefix).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40) || 'img';
      const filename = `${safePrefix}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.${safeExt}`;
      const baseUploadsDir = path.resolve(UPLOADS_DIR);
      const filePath = path.resolve(baseUploadsDir, filename);
      if (!filePath.startsWith(baseUploadsDir + path.sep)) {
        res.status(400).json({ ok: false, error: 'Jalur penyimpanan file tidak valid.' });
        return;
      }
      fs.writeFileSync(filePath, Buffer.from(base64Data, 'base64'));
      res.json({ ok: true, url: `/uploads/${filename}` });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Upload gagal' });
    }
  });

  // API: Merge data package from mobile / backup JSON
  app.post('/api/import-merge', requireAuth, (req, res) => {
    try {
      const incoming = req.body || {};
      const db = readDb();

      const mergeById = (target: any[], source: any[]) => {
        for (const item of source) {
          if (!item || !item.id) continue;
          const idx = target.findIndex((x) => x.id === item.id);
          if (idx >= 0) target[idx] = { ...target[idx], ...item };
          else target.push(item);
        }
      };

      if (Array.isArray(incoming.vendors)) mergeById(db.vendors as any[], incoming.vendors);
      if (Array.isArray(incoming.units)) mergeById(db.units as any[], incoming.units);
      if (Array.isArray(incoming.batches)) mergeById(db.batches as any[], incoming.batches);

      writeDb(db);
      res.json({
        ok: true,
        db: { ...db, users: sanitizeUsersForClient(db.users) },
      });
    } catch (err) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Gagal menggabungkan data' });
    }
  });

  const SLOT_TO_SHEET_HEADER: Record<string, string> = {
    foto0: "FOTO_0_DEPAN",
    foto0_samping: "FOTO_0_SAMPING",
    foto0_dalam: "FOTO_0_DALAM",
    foto0_mck: "FOTO_0_MCK",
    foto50: "FOTO_50_DEPAN",
    foto50_samping: "FOTO_50_SAMPING",
    foto50_dalam: "FOTO_50_DALAM",
    foto50_mck: "FOTO_50_MCK",
    foto100_1: "FOTO_100_DEPAN",
    foto100_samping: "FOTO_100_SAMPING",
    foto100_2: "FOTO_100_DALAM",
    foto100_3: "FOTO_100_MCK",
  };

  function extractDriveFileId(rawUrl: unknown): string {
    if (typeof rawUrl !== "string") return "";
    const m = rawUrl.match(/\/d\/([a-zA-Z0-9_-]+)/) || rawUrl.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    return m && m[1] ? m[1] : "";
  }

  function extractDriveFolderIdParam(raw: unknown): string {
    if (typeof raw !== "string") return "";
    const trimmed = raw.trim();
    if (!trimmed) return "";
    const m = trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/) || trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    return m && m[1] ? m[1] : trimmed;
  }

  function extractSpreadsheetIdParam(raw: unknown): string {
    if (typeof raw !== "string") return "";
    const trimmed = raw.trim();
    if (!trimmed) return "";
    const m = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
    return m && m[1] ? m[1] : trimmed;
  }

  async function fetchSheetRowsFromGas(webhookUrl: string, spreadsheetId?: string) {
    const targetUrl = spreadsheetId
      ? `${webhookUrl}${webhookUrl.includes("?") ? "&" : "?"}spreadsheetId=${encodeURIComponent(spreadsheetId)}`
      : webhookUrl;
    const response = await fetch(targetUrl, {
      method: "GET",
      redirect: "follow",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(30000),
    });
    const text = await response.text();
    const json = JSON.parse(text);
    return { response, json };
  }

  // API: Google Sheets Proxy — Pull rows via Apps Script doGet(e)
  app.get("/api/sheets/pull", requireAuth, async (req, res) => {
    const webhookUrl = resolveWebhookUrl(req.query.webhookUrl);
    if (!webhookUrl) {
      res.status(400).json({
        status: "error",
        message: "URL Webhook Google Apps Script tidak valid atau belum diatur (harus https://script.google.com/...).",
      });
      return;
    }

    const db = readDb();
    const spreadsheetId = extractSpreadsheetIdParam(req.query.spreadsheetId || db.settings?.spreadsheetId);

    try {
      let response: Response;
      let json: any;
      try {
        ({ response, json } = await fetchSheetRowsFromGas(webhookUrl, spreadsheetId));
      } catch (err) {
        if (err instanceof SyntaxError) {
          res.status(502).json({
            status: "error",
            message:
              "Respon Google Apps Script bukan JSON valid. Pastikan Web App di-deploy dengan akses \"Anyone\" (Siapa saja).",
          });
          return;
        }
        throw err;
      }

      if (!response.ok || json?.status === "error") {
        res.status(502).json({
          status: "error",
          message: json?.message || `Google Apps Script mengembalikan status HTTP ${response.status}`,
        });
        return;
      }

      if (typeof json?.spreadsheetUrl === "string" && json.spreadsheetUrl.trim()) {
        const latestDb = readDb();
        const nextSpreadsheetId = json.spreadsheetUrl.trim();
        const nextSpreadsheetName =
          typeof json?.spreadsheetName === "string" ? json.spreadsheetName : latestDb.settings.spreadsheetName;
        if (
          latestDb.settings.spreadsheetId !== nextSpreadsheetId ||
          latestDb.settings.spreadsheetName !== nextSpreadsheetName
        ) {
          latestDb.settings.spreadsheetId = nextSpreadsheetId;
          latestDb.settings.spreadsheetName = nextSpreadsheetName;
          writeDb(latestDb);
        }
      }

      res.json(json);
    } catch (err) {
      res.status(502).json({
        status: "error",
        message: `Gagal terhubung ke Google Sheets: ${err instanceof Error ? err.message : "Network error"}`,
      });
    }
  });

  // API: Google Sheets & Drive Diagnostic Test — Verify doGet + doPost + DriveApp permissions
  app.post("/api/sheets/test", requireAuth, async (req, res) => {
    const { webhookUrl: providedUrl, targetFolderId: providedFolderId, spreadsheetId: providedSheetId } =
      req.body || {};
    const cleanedProvided = cleanGasWebhookUrl(providedUrl);
    if (cleanedProvided && !isValidGasWebhookUrl(cleanedProvided)) {
      res.status(400).json({
        ok: false,
        status: "error",
        message: "URL Webhook harus menggunakan HTTPS script.google.com/macros/s/.../exec",
      });
      return;
    }

    const webhookUrl = resolveWebhookUrl(cleanedProvided);
    const db = readDb();
    const resolvedFolderId =
      extractDriveFolderIdParam(providedFolderId || db.settings?.targetDriveFolderId) ||
      EMBEDDED_DRIVE_FOLDER_ID;
    const resolvedSpreadsheetId = extractSpreadsheetIdParam(providedSheetId || db.settings?.spreadsheetId);

    const endsWithDev = /\/dev(?:\?|$)/i.test(webhookUrl);
    const endsWithExec = /\/exec(?:\?|$)/i.test(webhookUrl);
    if (endsWithDev || !endsWithExec) {
      res.status(400).json({
        ok: false,
        status: "error",
        message: endsWithDev
          ? "URL Webhook berakhiran /dev (khusus editor). Gunakan URL Deployment produksi yang berakhiran /exec."
          : "URL Webhook Google Apps Script tidak berakhiran /exec. Periksa kembali hasil salin URL Web App.",
      });
      return;
    }

    let getOk = false;
    let totalRows = 0;
    let spreadsheetName = "";
    let spreadsheetUrl = "";
    let getError = "";

    try {
      const pullRes = await fetchSheetRowsFromGas(webhookUrl, resolvedSpreadsheetId);
      if (pullRes.response.ok && pullRes.json?.status === "success") {
        getOk = true;
        totalRows = Array.isArray(pullRes.json?.data) ? pullRes.json.data.length : Number(pullRes.json?.total || 0);
        spreadsheetName = String(pullRes.json?.spreadsheetName || "");
        spreadsheetUrl = String(pullRes.json?.spreadsheetUrl || "");
      } else {
        getError = pullRes.json?.message || `HTTP ${pullRes.response.status}`;
      }
    } catch (err) {
      getError =
        err instanceof SyntaxError
          ? 'Respon doGet bukan JSON (pastikan akses Web App diset "Siapa saja / Anyone").'
          : err instanceof Error
            ? err.message
            : "Gagal menghubungi doGet";
    }

    let postOk = false;
    let driveOk = false;
    let driveFolderName = "";
    let postMessage = "";
    let needsScriptUpdate = false;

    try {
      const postRes = await fetch(webhookUrl, {
        method: "POST",
        redirect: "follow",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        signal: AbortSignal.timeout(25000),
        body: JSON.stringify({
          action: "test_connection",
          targetFolderId: resolvedFolderId,
          spreadsheetId: resolvedSpreadsheetId,
        }),
      });
      const text = await postRes.text();
      try {
        const json = JSON.parse(text);
        if (json?.status === "success") {
          postOk = true;
          driveOk = json?.driveOk !== false;
          driveFolderName = String(json?.driveFolderName || "");
          postMessage = String(json?.message || "Koneksi Spreadsheet & Google Drive aktif!");
        } else if (String(json?.message || "").includes("Action tidak dikenal")) {
          postOk = true;
          needsScriptUpdate = true;
          postMessage =
            "Endpoint aktif (versi Apps Script lama v2.1). Perbarui kode ke v2.2 untuk cek izin DriveApp otomatis.";
        } else {
          postMessage = String(json?.message || json?.driveError || "Gagal uji koneksi doPost.");
        }
      } catch {
        postMessage = 'Respon doPost bukan JSON. Pastikan akses Web App "Siapa saja (Anyone)".';
      }
    } catch (err) {
      postMessage = err instanceof Error ? err.message : "Gagal menghubungi doPost";
    }

    const driveAccessDenied = /access denied:\s*driveapp/i.test(`${getError} ${postMessage}`);
    res.json({
      ok: getOk && postOk && (driveOk || needsScriptUpdate),
      status: getOk && postOk && (driveOk || needsScriptUpdate) ? "success" : "error",
      webhookUrl,
      targetFolderId: resolvedFolderId,
      getOk,
      totalRows,
      spreadsheetName,
      spreadsheetUrl,
      getError,
      postOk,
      driveOk,
      driveFolderName,
      needsScriptUpdate,
      driveAccessDenied,
      message: driveAccessDenied
        ? "Google Apps Script menolak akses DriveApp (Access denied: DriveApp). Ubah 'Jalankan sebagai' menjadi 'Saya (Me)' dan jalankan fungsi otorisasiDriveDanSheet() 1x."
        : postMessage || getError || "Pengujian koneksi selesai.",
    });
  });

  // API: Google Sheets & Drive Proxy — Upload photo via Apps Script doPost(e)
  app.post("/api/sheets/upload-photo", requireAuth, async (req, res) => {
    const { webhookUrl: providedUrl, ...payload } = req.body || {};
    const webhookUrl = resolveWebhookUrl(providedUrl);
    if (!webhookUrl) {
      res.status(400).json({
        status: "error",
        message: "URL Webhook Google Apps Script tidak valid atau belum diatur.",
      });
      return;
    }

    if (!payload.unitId || !payload.slotKey || !payload.dataUrl) {
      res.status(400).json({
        status: "error",
        message: "Parameter wajib (unitId, slotKey, dataUrl) tidak lengkap.",
      });
      return;
    }

    const db = readDb();
    const resolvedFolderId =
      extractDriveFolderIdParam(payload.targetFolderId || db.settings?.targetDriveFolderId) ||
      EMBEDDED_DRIVE_FOLDER_ID;
    const resolvedSpreadsheetId = extractSpreadsheetIdParam(payload.spreadsheetId || db.settings?.spreadsheetId);

    try {
      const response = await fetch(webhookUrl, {
        method: "POST",
        redirect: "follow",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        signal: AbortSignal.timeout(45000),
        body: JSON.stringify({
          action: "upload_photo",
          targetFolderId: resolvedFolderId,
          spreadsheetId: resolvedSpreadsheetId,
          unitId: payload.unitId,
          noBnba: payload.noBnba,
          slotKey: payload.slotKey,
          dataUrl: payload.dataUrl,
          recipientName: payload.recipientName || "",
          desa: payload.desa || "",
          kecamatan: payload.kecamatan || "",
          vendorName: payload.vendorName || "",
          progressPercent: payload.progressPercent ?? 0,
        }),
      });

      const text = await response.text();
      let json: any;
      try {
        json = JSON.parse(text);
      } catch {
        res.status(502).json({
          status: "error",
          message: "Respon upload foto dari Google Apps Script tidak valid JSON.",
          rawSnippet: text.slice(0, 300),
        });
        return;
      }

      if (json?.status !== "success") {
        const rawErr = String(json?.message || "");
        if (/access denied:\s*driveapp/i.test(rawErr)) {
          res.status(502).json({
            ...json,
            errorCode: "DRIVE_APP_ACCESS_DENIED",
            message:
              "Exception: Access denied: DriveApp — Izin Google Drive di Apps Script belum aktif atau Deploy diset bukan 'Jalankan sebagai: Saya'. Buka menu Google Sheets & Drive > Kode Apps Script (v2.2) untuk panduan perbaikan 1 menit.",
          });
          return;
        }
        res.status(502).json(json);
        return;
      }

      if (typeof json?.spreadsheetUrl === "string" && json.spreadsheetUrl.trim()) {
        const latestDb = readDb();
        if (latestDb.settings.spreadsheetId !== json.spreadsheetUrl.trim()) {
          latestDb.settings.spreadsheetId = json.spreadsheetUrl.trim();
          writeDb(latestDb);
        }
      }

      // Post-upload verification against live Google Sheet row via doGet
      let sheetVerified = json.sheetUpdated === true;
      let latestSheetRows: any[] | undefined;
      let warning: string | undefined;

      try {
        const verifyPull = await fetchSheetRowsFromGas(webhookUrl, resolvedSpreadsheetId);
        if (verifyPull.json?.status === "success" && Array.isArray(verifyPull.json?.data)) {
          const rows: any[] = verifyPull.json.data;
          latestSheetRows = rows;
          const expectedHeader = SLOT_TO_SHEET_HEADER[String(payload.slotKey)] || "";
          const uploadedFileId =
            extractDriveFileId(json.directThumbnailUrl) || extractDriveFileId(json.fileUrl);
          const targetUnitNorm = String(payload.unitId || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
          const targetBnba = Number(payload.noBnba || 0);

          const matchedRow = rows.find((r: any) => {
            const rIdNorm = String(r.ID_UNIT || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
            if (targetUnitNorm && rIdNorm === targetUnitNorm) return true;
            if (targetBnba > 0 && Number(r.NO_BNBA) === targetBnba) return true;
            return false;
          });

          if (matchedRow && expectedHeader) {
            const cellVal = String(matchedRow[expectedHeader] || "").trim();
            const cellFileId = extractDriveFileId(cellVal);
            if (
              (uploadedFileId && cellFileId === uploadedFileId) ||
              (cellVal && (cellVal === json.directThumbnailUrl || cellVal === json.fileUrl))
            ) {
              sheetVerified = true;
            } else {
              sheetVerified = false;
              const wrongRow = uploadedFileId
                ? rows.find((r: any) => extractDriveFileId(String(r[expectedHeader] || "")) === uploadedFileId)
                : null;
              if (wrongRow) {
                warning = `Foto masuk ke Drive, tetapi Apps Script menulis link ke baris ${wrongRow.ID_UNIT || "lain"} bukan ${payload.unitId}. Salin & Deploy Versi Baru kode Apps Script v2.1 di menu Google Sheets & Drive.`;
              } else {
                warning = `Foto berhasil masuk ke Google Drive, namun link belum terdaftar di kolom ${expectedHeader} baris ${payload.unitId} pada Google Sheet. Pastikan Apps Script sudah di-update & Deploy Versi Baru (v2.1).`;
              }
            }
          } else if (!matchedRow) {
            sheetVerified = false;
            warning = `Foto berhasil masuk ke Google Drive, tetapi baris unit ${payload.unitId} belum ditemukan di Google Sheet. Update Apps Script ke v2.1 agar baris baru otomatis ditambahkan.`;
          }
        }
      } catch {
        // Keep Apps Script reported status if verification GET fails transiently
      }

      res.status(200).json({
        ...json,
        sheetVerified,
        warning,
        latestSheetRows,
      });
    } catch (err) {
      res.status(502).json({
        status: "error",
        message: `Gagal mengirim foto ke Google Drive/Spreadsheet: ${err instanceof Error ? err.message : "Network error"}`,
      });
    }
  });

  // API: Google Sheets Proxy — Sync unit metadata via Apps Script doPost(e)
  app.post("/api/sheets/sync-unit", requireAuth, async (req, res) => {
    const { webhookUrl: providedUrl, ...payload } = req.body || {};
    const webhookUrl = resolveWebhookUrl(providedUrl);
    if (!webhookUrl) {
      res.status(400).json({
        status: "error",
        message: "URL Webhook Google Apps Script tidak valid atau belum diatur.",
      });
      return;
    }

    if (!payload.unitId) {
      res.status(400).json({ status: "error", message: "unitId wajib diisi." });
      return;
    }

    const db = readDb();
    const resolvedSpreadsheetId = extractSpreadsheetIdParam(payload.spreadsheetId || db.settings?.spreadsheetId);

    try {
      const response = await fetch(webhookUrl, {
        method: "POST",
        redirect: "follow",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        signal: AbortSignal.timeout(30000),
        body: JSON.stringify({
          action: "sync_unit",
          spreadsheetId: resolvedSpreadsheetId,
          unitId: payload.unitId,
          noBnba: payload.noBnba,
          recipientName: payload.recipientName || "",
          desa: payload.desa || "",
          kecamatan: payload.kecamatan || "",
          vendorName: payload.vendorName || "",
          progressPercent: payload.progressPercent,
          statusTagihan: payload.statusTagihan,
          perubahanDenah: payload.perubahanDenah,
          keteranganDenah: payload.keteranganDenah,
          folderDriveUrl: payload.folderDriveUrl || "",
          photos: payload.photos,
        }),
      });

      const text = await response.text();
      let json: any;
      try {
        json = JSON.parse(text);
      } catch {
        res.status(502).json({
          status: "error",
          message: "Respon sync_unit dari Google Apps Script tidak valid JSON.",
          rawSnippet: text.slice(0, 300),
        });
        return;
      }

      res.status(json?.status === "success" ? 200 : 502).json(json);
    } catch (err) {
      res.status(502).json({
        status: "error",
        message: `Gagal sinkronisasi unit ke Google Sheets: ${err instanceof Error ? err.message : "Network error"}`,
      });
    }
  });

  // API: Cyber Security Audit — Inspect server posture & database hygiene
  app.get('/api/security/audit', requireAuth, (_req, res) => {
    try {
      const db = readDb();
      const uploadCount = fs.existsSync(UPLOADS_DIR) ? fs.readdirSync(UPLOADS_DIR).length : 0;
      const report = buildSecurityAuditReport({
        units: Array.isArray(db.units) ? db.units : [],
        vendors: Array.isArray(db.vendors) ? db.vendors : [],
        batches: Array.isArray(db.batches) ? db.batches : [],
        webhookUrl: db.settings?.webhookUrl,
        activeHeaders: ACTIVE_SECURITY_HEADERS,
        rateLimitRule: '120 permintaan / menit per IP pada seluruh rute /api/*',
        uploadCount,
      });
      res.json(report);
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal menjalankan audit keamanan server',
      });
    }
  });

  // API: Local Smart Security Analysis (Zero External API Key Needed)
  app.post('/api/security/ai-analyze', requireAuth, (req, res) => {
    try {
      const { focusPrompt, clientTelemetry } = req.body || {};
      const focus =
        typeof focusPrompt === 'string' && focusPrompt.trim()
          ? focusPrompt.trim().slice(0, 600)
          : '';
      const db = readDb();
      const result = runLocalSecurityAnalysis({
        focusPrompt: focus,
        units: Array.isArray(db.units) ? db.units : [],
        vendors: Array.isArray(db.vendors) ? db.vendors : [],
        batches: Array.isArray(db.batches) ? db.batches : [],
        webhookUrl: db.settings?.webhookUrl,
        clientTelemetry: clientTelemetry || {},
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal menjalankan analisis keamanan sistem',
      });
    }
  });

  // Vite middleware in development, static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SIM-HUNTARA BNPB NTT running at http://localhost:${PORT}`);
  });
}

startServer();
