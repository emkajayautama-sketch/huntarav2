import seedDatabase from '../data/seedDatabase.json';
import { DatabaseState, GoogleSheetRow, UserAccount } from '../types/huntara';
import {
  cleanWebhookUrl,
  DEFAULT_DRIVE_FOLDER_ID,
  DEFAULT_SPREADSHEET_URL,
  DEFAULT_WEBHOOK_URL,
  extractDriveFolderId,
} from '../utils/formatters';
import { buildSecurityAuditReport, runLocalSecurityAnalysis } from '../utils/securityAnalyzer';

const LEGACY_WEBHOOK_PREFIXES = [
  'https://script.google.com/macros/s/AKfycbwhI05jYqoebN8Ogw0Krl8dnQ6vAz44ydmT0WsayroyUtN6T8MX62FZz_bNHPzjJH_q',
  'https://script.google.com/macros/s/AKfycbxIcw0QqHMNsVe4wr0P3SFhkAis5V2_ASD6vZiwKFGZALUCKs3wmbWJvuh-ZkIPzUPG',
  'https://script.google.com/macros/s/AKfycbz6xzraKdr5G9DtrN6FC0GQgTyA9_Pbtf9uvnsLrMIKeP1QW5NXvwPY6Ayn4uiHjeH7',
];

const LOCAL_DB_STORAGE_KEY = 'sim_huntara_db_v1';

// Kept strictly in JS memory (never written to localStorage/sessionStorage)
let inMemoryAuthToken: string | null = null;
const staticFailTracker = new Map<string, { count: number; firstAttemptAt: number; lockedUntil: number }>();

export class ApiHttpError extends Error {
  status: number;
  retryAfterSeconds?: number;
  remainingAttempts?: number;
  locked?: boolean;
  botBlocked?: boolean;
  unauthorized?: boolean;

  constructor(
    message: string,
    status: number,
    meta?: {
      retryAfterSeconds?: number;
      remainingAttempts?: number;
      locked?: boolean;
      botBlocked?: boolean;
      unauthorized?: boolean;
    }
  ) {
    super(message);
    this.name = 'ApiHttpError';
    this.status = status;
    this.retryAfterSeconds = meta?.retryAfterSeconds;
    this.remainingAttempts = meta?.remainingAttempts;
    this.locked = meta?.locked;
    this.botBlocked = meta?.botBlocked;
    this.unauthorized = meta?.unauthorized;
  }
}

export interface LoginResponse {
  ok: boolean;
  token: string;
  expiresAt?: number;
  user: UserAccount;
}

export interface SheetPullResponse {
  status: 'success' | 'error';
  total?: number;
  spreadsheetUrl?: string;
  spreadsheetName?: string;
  data?: GoogleSheetRow[];
  message?: string;
}

export interface SheetPhotoUploadResponse {
  status: 'success' | 'error';
  message?: string;
  fileUrl?: string;
  directThumbnailUrl?: string;
  folderUrl?: string;
  spreadsheetUrl?: string;
  unitId?: string;
  slotKey?: string;
  sheetUpdated?: boolean;
  sheetVerified?: boolean;
  matchedRow?: number;
  columnHeader?: string;
  warning?: string;
  latestSheetRows?: GoogleSheetRow[];
  unverifiedCors?: boolean;
}

export interface SheetSyncUnitResponse {
  status: 'success' | 'error';
  message?: string;
  sheetUpdated?: boolean;
  matchedRow?: number;
  spreadsheetUrl?: string;
  unverifiedCors?: boolean;
}

export interface SheetConnectionTestResponse {
  ok: boolean;
  status: 'success' | 'error';
  webhookUrl: string;
  targetFolderId: string;
  getOk: boolean;
  totalRows: number;
  spreadsheetName?: string;
  spreadsheetUrl?: string;
  getError?: string;
  postOk: boolean;
  driveOk: boolean;
  driveFolderName?: string;
  needsScriptUpdate?: boolean;
  driveAccessDenied?: boolean;
  message: string;
}

function stripUserCredentials(user: UserAccount): UserAccount {
  const { passwordHash: _ph, clientVerifier: _cv, ...safe } = user;
  return safe;
}

function stripUsersList(users: UserAccount[]): UserAccount[] {
  return Array.isArray(users) ? users.map(stripUserCredentials) : [];
}

function getBundledSeed(): DatabaseState {
  return JSON.parse(JSON.stringify(seedDatabase)) as DatabaseState;
}

function readLocalDb(): DatabaseState {
  const seed = getBundledSeed();
  try {
    const raw = localStorage.getItem(LOCAL_DB_STORAGE_KEY);
    if (!raw) {
      return {
        ...seed,
        users: stripUsersList(seed.users),
      };
    }
    const parsed = JSON.parse(raw) as Partial<DatabaseState>;
    const mergedSettings = { ...seed.settings, ...(parsed.settings || {}) };
    if (
      !mergedSettings.webhookUrl ||
      LEGACY_WEBHOOK_PREFIXES.some((prefix) => String(mergedSettings.webhookUrl).startsWith(prefix))
    ) {
      mergedSettings.webhookUrl = DEFAULT_WEBHOOK_URL;
    }
    if (!mergedSettings.targetDriveFolderId || mergedSettings.targetDriveFolderId === '18xvP9x6zhZZCZjjbmQNgyA5N4ZXIC9vj') {
      mergedSettings.targetDriveFolderId = DEFAULT_DRIVE_FOLDER_ID;
    }
    if (!mergedSettings.spreadsheetId) {
      mergedSettings.spreadsheetId = DEFAULT_SPREADSHEET_URL;
    }
    return {
      settings: mergedSettings,
      vendors: Array.isArray(parsed.vendors) && parsed.vendors.length > 0 ? parsed.vendors : seed.vendors,
      units: Array.isArray(parsed.units) && parsed.units.length > 0 ? parsed.units : seed.units,
      batches: Array.isArray(parsed.batches) ? parsed.batches : seed.batches,
      users: stripUsersList(
        Array.isArray(parsed.users) && parsed.users.length > 0 ? parsed.users : seed.users
      ),
    };
  } catch {
    return {
      ...seed,
      users: stripUsersList(seed.users),
    };
  }
}

function writeLocalDb(partial: Partial<DatabaseState>): DatabaseState {
  const current = readLocalDb();
  const next: DatabaseState = {
    settings: partial.settings ? { ...current.settings, ...partial.settings } : current.settings,
    vendors: Array.isArray(partial.vendors) ? partial.vendors : current.vendors,
    units: Array.isArray(partial.units) ? partial.units : current.units,
    batches: Array.isArray(partial.batches) ? partial.batches : current.batches,
    users: stripUsersList(Array.isArray(partial.users) ? partial.users : current.users),
  };
  try {
    localStorage.setItem(LOCAL_DB_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota exceeded
  }
  return next;
}

async function sha256HexBrowser(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const digest = await window.crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function constantTimeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function verifyStaticClientPassword(plain: string, verifier?: string): Promise<boolean> {
  if (!verifier || !verifier.startsWith('sha256$')) return false;
  const parts = verifier.split('$');
  if (parts.length !== 3) return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const computed = await sha256HexBrowser(`${salt}:${plain}`);
  return constantTimeHexEqual(computed, expectedHex);
}

async function tryJsonFetch<T>(url: string, init?: RequestInit): Promise<T | null> {
  try {
    const headers = new Headers(init?.headers || {});
    if (inMemoryAuthToken && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${inMemoryAuthToken}`);
    }
    const res = await fetch(url, { ...init, headers });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return null;
    }
    const json = await res.json();
    if (!res.ok) {
      throw new ApiHttpError(
        json?.message || json?.error || `HTTP ${res.status}`,
        res.status,
        {
          retryAfterSeconds: typeof json?.retryAfterSeconds === 'number' ? json.retryAfterSeconds : undefined,
          remainingAttempts: typeof json?.remainingAttempts === 'number' ? json.remainingAttempts : undefined,
          locked: Boolean(json?.locked),
          botBlocked: Boolean(json?.botBlocked),
          unauthorized: Boolean(json?.unauthorized),
        }
      );
    }
    return json as T;
  } catch (err) {
    if (err instanceof SyntaxError) {
      return null;
    }
    throw err;
  }
}

export const api = {
  getSessionToken(): string | null {
    return inMemoryAuthToken;
  },

  async login(username: string, password: string, honeypot = ''): Promise<LoginResponse> {
    if (honeypot.trim().length > 0) {
      throw new ApiHttpError(
        'Permintaan login otomatis diblokir oleh verifikasi keamanan formulir.',
        400,
        { botBlocked: true }
      );
    }

    try {
      const serverRes = await tryJsonFetch<LoginResponse>('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, honeypot }),
      });
      if (serverRes?.ok && serverRes.token && serverRes.user) {
        inMemoryAuthToken = serverRes.token;
        return {
          ...serverRes,
          user: stripUserCredentials(serverRes.user),
        };
      }
    } catch (err) {
      if (err instanceof ApiHttpError) {
        throw err;
      }
      // Static-host fallback only if backend is unreachable
    }

    const now = Date.now();
    const userLower = username.trim().toLowerCase();
    const lockRecord = staticFailTracker.get(userLower);
    if (lockRecord && lockRecord.lockedUntil > now) {
      const retryAfterSeconds = Math.max(1, Math.ceil((lockRecord.lockedUntil - now) / 1000));
      throw new ApiHttpError(
        `Akun sementara dikunci karena salah password berulang. Coba lagi dalam ${retryAfterSeconds} detik.`,
        429,
        { locked: true, retryAfterSeconds }
      );
    }

    const seed = getBundledSeed();
    const matched = seed.users.find(
      (u) =>
        u.username.trim().toLowerCase() === userLower ||
        u.email.trim().toLowerCase() === userLower
    );
    const verified = matched ? await verifyStaticClientPassword(password, matched.clientVerifier) : false;

    if (!matched || !verified) {
      const curFail =
        !lockRecord || now - lockRecord.firstAttemptAt > 10 * 60_000
          ? { count: 1, firstAttemptAt: now, lockedUntil: 0 }
          : { ...lockRecord, count: lockRecord.count + 1 };

      if (curFail.count >= 5) {
        curFail.lockedUntil = now + 5 * 60_000;
        staticFailTracker.set(userLower, curFail);
        throw new ApiHttpError(
          'Batas 5 kali percobaan terlewati. Login dikunci selama 5 menit untuk keamanan.',
          429,
          { locked: true, retryAfterSeconds: 300 }
        );
      }

      staticFailTracker.set(userLower, curFail);
      const remainingAttempts = Math.max(1, 5 - curFail.count);
      throw new ApiHttpError(
        `Username atau password tidak sesuai. Sisa percobaan: ${remainingAttempts}x.`,
        401,
        { remainingAttempts }
      );
    }

    staticFailTracker.delete(userLower);
    const tokenBytes = new Uint8Array(24);
    window.crypto.getRandomValues(tokenBytes);
    const localToken = `local.${Array.from(tokenBytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
    inMemoryAuthToken = localToken;

    return {
      ok: true,
      token: localToken,
      expiresAt: now + 8 * 60 * 60 * 1000,
      user: stripUserCredentials(matched),
    };
  },

  async logout(): Promise<void> {
    const activeToken = inMemoryAuthToken;
    inMemoryAuthToken = null;
    if (!activeToken) return;
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${activeToken}` },
      });
    } catch {
      // Ignore network errors on logout
    }
  },

  async loadState(): Promise<DatabaseState> {
    try {
      const serverDb = await tryJsonFetch<DatabaseState>('/api/state');
      if (serverDb && Array.isArray(serverDb.units)) {
        const sanitized: DatabaseState = {
          ...serverDb,
          users: stripUsersList(serverDb.users),
        };
        writeLocalDb(sanitized);
        return sanitized;
      }
    } catch (err) {
      if (err instanceof ApiHttpError && err.unauthorized) {
        inMemoryAuthToken = null;
        throw err;
      }
      // Static host fallback
    }
    return readLocalDb();
  },

  async saveState(payload: Partial<DatabaseState>): Promise<{ ok: boolean; savedAt?: string }> {
    writeLocalDb(payload);
    try {
      const serverRes = await tryJsonFetch<{ ok: boolean; savedAt?: string }>('/api/save-state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (serverRes) return serverRes;
    } catch {
      // Static host fallback
    }
    return { ok: true, savedAt: new Date().toISOString() };
  },

  async uploadImage(dataUrl: string, prefix = 'img'): Promise<{ ok: boolean; url: string }> {
    try {
      const serverRes = await tryJsonFetch<{ ok: boolean; url: string }>('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl, prefix }),
      });
      if (serverRes?.url) return serverRes;
    } catch {
      // Static host fallback
    }
    return { ok: true, url: dataUrl };
  },

  async pullGoogleSheets(webhookUrl?: string, spreadsheetId?: string): Promise<SheetPullResponse> {
    const effectiveUrl = cleanWebhookUrl(webhookUrl || '') || DEFAULT_WEBHOOK_URL;
    const params = new URLSearchParams({ webhookUrl: effectiveUrl });
    if (spreadsheetId && spreadsheetId.trim()) {
      params.set('spreadsheetId', spreadsheetId.trim());
    }
    const qs = `?${params.toString()}`;
    const isLocalToken = Boolean(inMemoryAuthToken?.startsWith('local.'));
    if (!isLocalToken) {
      try {
        const proxyRes = await tryJsonFetch<SheetPullResponse>(`/api/sheets/pull${qs}`);
        if (proxyRes) {
          if (proxyRes.status === 'error') throw new Error(proxyRes.message || 'Apps Script error');
          return proxyRes;
        }
      } catch (err) {
        if (err instanceof ApiHttpError && !err.unauthorized) {
          throw err;
        }
        // Fallback to direct Apps Script call below if backend proxy is unavailable
      }
    }

    const directUrl = spreadsheetId?.trim()
      ? `${effectiveUrl}${effectiveUrl.includes('?') ? '&' : '?'}spreadsheetId=${encodeURIComponent(spreadsheetId.trim())}`
      : effectiveUrl;
    const directRes = await fetch(directUrl, { method: 'GET' });
    const text = await directRes.text();
    let json: SheetPullResponse;
    try {
      json = JSON.parse(text) as SheetPullResponse;
    } catch {
      throw new Error(
        'Respon Google Apps Script bukan JSON valid. Pastikan Web App di-deploy dengan akses "Anyone".'
      );
    }
    if (json.status === 'error') {
      throw new Error(json.message || 'Gagal menarik data dari Google Spreadsheet');
    }
    return json;
  },

  async testGoogleSheetsConnection(payload: {
    webhookUrl?: string;
    targetFolderId?: string;
    spreadsheetId?: string;
  }): Promise<SheetConnectionTestResponse> {
    const effectiveUrl = cleanWebhookUrl(payload.webhookUrl || '') || DEFAULT_WEBHOOK_URL;
    const effectiveFolderId = extractDriveFolderId(payload.targetFolderId || '') || DEFAULT_DRIVE_FOLDER_ID;
    const isLocalToken = Boolean(inMemoryAuthToken?.startsWith('local.'));

    if (!isLocalToken) {
      try {
        const res = await tryJsonFetch<SheetConnectionTestResponse>('/api/sheets/test', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            webhookUrl: effectiveUrl,
            targetFolderId: effectiveFolderId,
            spreadsheetId: payload.spreadsheetId || '',
          }),
        });
        if (res) return res;
      } catch (err) {
        if (err instanceof ApiHttpError && !err.unauthorized) {
          throw err;
        }
        // Fallback to direct browser Apps Script check below when backend proxy is unavailable
      }
    }

    const endsWithDev = /\/dev(?:\?|$)/i.test(effectiveUrl);
    const endsWithExec = /\/exec(?:\?|$)/i.test(effectiveUrl);
    if (endsWithDev || !endsWithExec) {
      return {
        ok: false,
        status: 'error',
        webhookUrl: effectiveUrl,
        targetFolderId: effectiveFolderId,
        getOk: false,
        totalRows: 0,
        postOk: false,
        driveOk: false,
        message: endsWithDev
          ? 'URL Webhook berakhiran /dev (khusus editor). Gunakan URL Deployment produksi yang berakhiran /exec.'
          : 'URL Webhook Google Apps Script tidak berakhiran /exec. Periksa kembali hasil salin URL Web App.',
      };
    }

    let getOk = false;
    let totalRows = 0;
    let spreadsheetName = '';
    let spreadsheetUrl = '';
    let getError = '';

    try {
      const directGetUrl = payload.spreadsheetId?.trim()
        ? `${effectiveUrl}${effectiveUrl.includes('?') ? '&' : '?'}spreadsheetId=${encodeURIComponent(payload.spreadsheetId.trim())}`
        : effectiveUrl;
      const getRes = await fetch(directGetUrl, { method: 'GET' });
      const getText = await getRes.text();
      try {
        const getJson = JSON.parse(getText) as SheetPullResponse;
        if (getRes.ok && getJson.status === 'success') {
          getOk = true;
          totalRows = Array.isArray(getJson.data) ? getJson.data.length : Number(getJson.total || 0);
          spreadsheetName = String(getJson.spreadsheetName || '');
          spreadsheetUrl = String(getJson.spreadsheetUrl || '');
        } else {
          getError = getJson.message || `HTTP ${getRes.status}`;
        }
      } catch {
        getError = 'Respon doGet bukan JSON (pastikan akses Web App diset "Siapa saja / Anyone").';
      }
    } catch (err) {
      getError = err instanceof Error ? err.message : 'Gagal menghubungi doGet langsung dari browser.';
    }

    let postOk = false;
    let driveOk = false;
    let driveFolderName = '';
    let postMessage = '';
    let needsScriptUpdate = false;

    try {
      const postRes = await fetch(effectiveUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'test_connection',
          targetFolderId: effectiveFolderId,
          spreadsheetId: payload.spreadsheetId || '',
        }),
      });
      const postText = await postRes.text();
      try {
        const postJson = JSON.parse(postText) as {
          status?: string;
          driveOk?: boolean;
          driveFolderName?: string;
          message?: string;
          driveError?: string;
        };
        if (postJson.status === 'success') {
          postOk = true;
          driveOk = postJson.driveOk !== false;
          driveFolderName = String(postJson.driveFolderName || '');
          postMessage = String(postJson.message || 'Koneksi Spreadsheet & Google Drive aktif!');
        } else if (String(postJson.message || '').includes('Action tidak dikenal')) {
          postOk = true;
          needsScriptUpdate = true;
          postMessage =
            'Endpoint aktif (versi Apps Script lama v2.1). Perbarui kode ke v2.2 untuk cek izin DriveApp otomatis.';
        } else {
          postMessage = String(postJson.message || postJson.driveError || 'Gagal uji koneksi doPost.');
        }
      } catch {
        postMessage = 'Respon doPost bukan JSON. Pastikan akses Web App "Siapa saja (Anyone)".';
      }
    } catch {
      postMessage = getOk
        ? 'Pembacaan Sheet (doGet) dari browser berhasil, namun uji tulis Apps Script langsung diblokir CORS browser. Gunakan tombol "Sign in with Google" di atas untuk koneksi langsung tanpa Apps Script.'
        : 'Uji koneksi langsung browser gagal menghubungi Apps Script. Gunakan tombol "Sign in with Google" di atas atau pastikan halaman dimuat dari server aplikasi.';
    }

    const driveAccessDenied = /access denied:\s*driveapp/i.test(`${getError} ${postMessage}`);
    const ok = getOk && postOk && (driveOk || needsScriptUpdate);
    return {
      ok,
      status: ok ? 'success' : 'error',
      webhookUrl: effectiveUrl,
      targetFolderId: effectiveFolderId,
      getOk,
      totalRows,
      spreadsheetName,
      spreadsheetUrl,
      getError: getError || undefined,
      postOk,
      driveOk,
      driveFolderName: driveFolderName || undefined,
      needsScriptUpdate,
      driveAccessDenied,
      message: driveAccessDenied
        ? "Google Apps Script menolak akses DriveApp (Access denied: DriveApp). Klik tombol 'Sign in with Google' di atas, atau ubah Apps Script 'Jalankan sebagai' menjadi 'Saya (Me)'."
        : postMessage || getError || 'Pengujian koneksi selesai.',
    };
  },

  async uploadPhotoToGoogleSheet(payload: {
    webhookUrl?: string;
    targetFolderId?: string;
    spreadsheetId?: string;
    unitId: string;
    noBnba?: number;
    slotKey: string;
    dataUrl: string;
    recipientName: string;
    desa: string;
    kecamatan: string;
    vendorName?: string;
    progressPercent: number;
  }): Promise<SheetPhotoUploadResponse> {
    const effectiveUrl = cleanWebhookUrl(payload.webhookUrl || '') || DEFAULT_WEBHOOK_URL;
    const effectiveFolderId = extractDriveFolderId(payload.targetFolderId || '') || DEFAULT_DRIVE_FOLDER_ID;
    const isLocalToken = Boolean(inMemoryAuthToken?.startsWith('local.'));

    if (!isLocalToken) {
      try {
        const proxyRes = await tryJsonFetch<SheetPhotoUploadResponse>('/api/sheets/upload-photo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...payload,
            webhookUrl: effectiveUrl,
            targetFolderId: effectiveFolderId,
          }),
        });
        if (proxyRes) {
          if (proxyRes.status === 'error') throw new Error(proxyRes.message || 'Gagal upload foto');
          return proxyRes;
        }
      } catch (err) {
        if (err instanceof ApiHttpError && !err.unauthorized) {
          throw err;
        }
        // Fallback to direct Apps Script call below only if backend proxy is unavailable
      }
    }

    const bodyStr = JSON.stringify({
      action: 'upload_photo',
      targetFolderId: effectiveFolderId,
      spreadsheetId: payload.spreadsheetId || '',
      unitId: payload.unitId,
      noBnba: payload.noBnba,
      slotKey: payload.slotKey,
      dataUrl: payload.dataUrl,
      recipientName: payload.recipientName,
      desa: payload.desa,
      kecamatan: payload.kecamatan,
      vendorName: payload.vendorName || '',
      progressPercent: payload.progressPercent,
    });

    try {
      const directRes = await fetch(effectiveUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: bodyStr,
      });
      const json = (await directRes.json()) as SheetPhotoUploadResponse;
      if (json.status === 'error') throw new Error(json.message || 'Gagal upload foto');
      return json;
    } catch (err) {
      if (err instanceof Error && !/fetch|network|cors|json/i.test(err.message)) {
        throw err;
      }
      await fetch(effectiveUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: bodyStr,
      });
      return {
        status: 'success',
        unverifiedCors: true,
        sheetVerified: false,
        message: 'Permintaan terkirim melalui mode browser (CORS). Klik "Tarik Google Sheet" untuk memastikan link masuk ke baris unit.',
      };
    }
  },

  async syncUnitToGoogleSheet(payload: {
    webhookUrl?: string;
    spreadsheetId?: string;
    unitId: string;
    noBnba?: number;
    recipientName?: string;
    desa?: string;
    kecamatan?: string;
    vendorName?: string;
    progressPercent: number;
    statusTagihan: string;
    perubahanDenah?: boolean;
    keteranganDenah?: string;
    folderDriveUrl?: string;
    photos?: Record<string, string>;
  }): Promise<SheetSyncUnitResponse> {
    const effectiveUrl = cleanWebhookUrl(payload.webhookUrl || '') || DEFAULT_WEBHOOK_URL;
    const isLocalToken = Boolean(inMemoryAuthToken?.startsWith('local.'));

    if (!isLocalToken) {
      try {
        const proxyRes = await tryJsonFetch<SheetSyncUnitResponse>('/api/sheets/sync-unit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...payload,
            webhookUrl: effectiveUrl,
          }),
        });
        if (proxyRes) {
          if (proxyRes.status === 'error') throw new Error(proxyRes.message || 'Gagal sinkronisasi unit');
          return proxyRes;
        }
      } catch (err) {
        if (err instanceof ApiHttpError && !err.unauthorized) {
          throw err;
        }
        // Fallback to direct Apps Script call below only if backend proxy is unavailable
      }
    }

    const bodyStr = JSON.stringify({
      action: 'sync_unit',
      spreadsheetId: payload.spreadsheetId || '',
      unitId: payload.unitId,
      noBnba: payload.noBnba,
      recipientName: payload.recipientName || '',
      desa: payload.desa || '',
      kecamatan: payload.kecamatan || '',
      vendorName: payload.vendorName || '',
      progressPercent: payload.progressPercent,
      statusTagihan: payload.statusTagihan,
      perubahanDenah: payload.perubahanDenah,
      keteranganDenah: payload.keteranganDenah,
      folderDriveUrl: payload.folderDriveUrl || '',
      photos: payload.photos,
    });

    try {
      const directRes = await fetch(effectiveUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: bodyStr,
      });
      const json = (await directRes.json()) as SheetSyncUnitResponse;
      if (json.status === 'error') throw new Error(json.message || 'Gagal sinkronisasi unit');
      return json;
    } catch {
      await fetch(effectiveUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: bodyStr,
      });
      return {
        status: 'success',
        unverifiedCors: true,
        message: 'Unit terkirim melalui mode browser (CORS).',
      };
    }
  },

  async runSecurityAudit() {
    try {
      const res = await tryJsonFetch<import('../types/huntara').ServerAuditReport>('/api/security/audit');
      if (res) return res;
    } catch {
      // Static host fallback
    }
    const localDb = readLocalDb();
    return buildSecurityAuditReport({
      units: localDb.units,
      vendors: localDb.vendors,
      batches: localDb.batches,
      webhookUrl: localDb.settings.webhookUrl,
    });
  },

  async analyzeSecurityWithAi(payload: {
    focusPrompt: string;
    clientTelemetry: import('../types/huntara').SecurityConfig & { blockedAttempts: number };
  }) {
    try {
      const res = await tryJsonFetch<import('../types/huntara').AiSecurityAnalysisResult>(
        '/api/security/ai-analyze',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      if (res) return res;
    } catch {
      // Static host fallback
    }
    const localDb = readLocalDb();
    return runLocalSecurityAnalysis({
      focusPrompt: payload.focusPrompt,
      units: localDb.units,
      vendors: localDb.vendors,
      batches: localDb.batches,
      webhookUrl: localDb.settings.webhookUrl,
      clientTelemetry: payload.clientTelemetry,
    });
  },
};
