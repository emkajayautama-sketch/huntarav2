import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { DOC_SLOTS, DocSlotKey, GoogleSheetRow } from '../types/huntara';
import {
  DEFAULT_DRIVE_FOLDER_ID,
  DEFAULT_SPREADSHEET_URL,
  extractDriveFolderId,
  extractSpreadsheetId,
} from '../utils/formatters';
import type {
  SheetConnectionTestResponse,
  SheetPhotoUploadResponse,
  SheetPullResponse,
  SheetSyncUnitResponse,
} from './api';

export const SCOPES = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/spreadsheets',
] as const;

const PREFERRED_SHEET_NAME = 'DATABASE_SIM_HUNTARA_NTT';

const STANDARD_HEADERS = [
  'ID_UNIT',
  'NO_BNBA',
  'NAMA_PENERIMA',
  'NIK',
  'NO_KK',
  'RT',
  'DESA',
  'KECAMATAN',
  'KABUPATEN',
  'VENDOR_PELAKSANA',
  'PROGRES_PERSEN',
  'STATUS_TAGIHAN',
  'FOTO_0_DEPAN',
  'FOTO_0_SAMPING',
  'FOTO_0_DALAM',
  'FOTO_0_MCK',
  'FOTO_50_DEPAN',
  'FOTO_50_SAMPING',
  'FOTO_50_DALAM',
  'FOTO_50_MCK',
  'FOTO_100_DEPAN',
  'FOTO_100_SAMPING',
  'FOTO_100_DALAM',
  'FOTO_100_MCK',
  'PERUBAHAN_DENAH',
  'KETERANGAN_DENAH',
  'TANGGAL_UPDATE',
  'FOLDER_GOOGLE_DRIVE',
];

export interface GoogleAccountInfo {
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  authMode: 'firebase' | 'gis';
}

interface GisTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (resp: GisTokenResponse) => void;
            error_callback?: (err: { type?: string; message?: string }) => void;
          }) => GisTokenClient;
          revoke?: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({ prompt: 'select_account' });

// Strictly in-memory OAuth access token caching (never written to localStorage/sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;
let cachedGisUser: GoogleAccountInfo | null = null;
let firebaseOriginAuthorized: boolean | null = null;
let originCheckStarted = false;
const authExpiredListeners = new Set<() => void>();

function matchAuthorizedDomain(expected: string, currentUrl: string): boolean {
  try {
    const { protocol, hostname } = new URL(currentUrl);
    if (!/^https?:/i.test(protocol)) return false;
    if (/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(expected)) {
      return hostname === expected;
    }
    const escaped = expected.replace(/\./g, '\\.');
    const re = new RegExp(`^(.+\\.${escaped}|${escaped})$`, 'i');
    return re.test(hostname);
  } catch {
    return false;
  }
}

async function checkFirebaseOriginAuthorized(): Promise<boolean | null> {
  if (typeof window === 'undefined' || !firebaseConfig.apiKey) return null;
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/projects?key=${encodeURIComponent(firebaseConfig.apiKey)}`
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { authorizedDomains?: string[] };
    const domains = Array.isArray(data.authorizedDomains) ? data.authorizedDomains : [];
    const currentHref = window.location.href;
    const ok = domains.some((d) => matchAuthorizedDomain(d, currentHref));
    firebaseOriginAuthorized = ok;
    return ok;
  } catch {
    return null;
  }
}

function mapFirebaseUser(user: User): GoogleAccountInfo {
  return {
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
    authMode: 'firebase',
  };
}

async function loadGisScriptIfNeeded(): Promise<void> {
  if (typeof window === 'undefined') return;
  if (window.google?.accounts?.oauth2) return;
  await new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src*="accounts.google.com/gsi/client"]'
    );
    if (existing) {
      let attempts = 0;
      const timer = window.setInterval(() => {
        attempts++;
        if (window.google?.accounts?.oauth2) {
          window.clearInterval(timer);
          resolve();
        } else if (attempts > 40) {
          window.clearInterval(timer);
          reject(new Error('Google Identity Services belum siap.'));
        }
      }, 100);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Gagal memuat skrip Google Identity Services.'));
    document.head.appendChild(script);
  });
}

async function fetchDriveUserProfile(token: string): Promise<GoogleAccountInfo> {
  try {
    const res = await fetch(
      'https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress,photoLink)',
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (res.ok) {
      const json = (await res.json()) as {
        user?: { displayName?: string; emailAddress?: string; photoLink?: string };
      };
      return {
        email: json.user?.emailAddress || null,
        displayName: json.user?.displayName || 'Akun Google',
        photoURL: json.user?.photoLink || null,
        authMode: 'gis',
      };
    }
  } catch {
    // Ignore profile fetch failures
  }
  return {
    email: null,
    displayName: 'Akun Google',
    photoURL: null,
    authMode: 'gis',
  };
}

function requestGisAccessTokenSync(): Promise<{ user: GoogleAccountInfo; accessToken: string }> {
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2 || !firebaseConfig.oAuthClientId) {
    return Promise.reject(
      new Error(
        `Domain "${window.location.hostname}" belum diotorisasi pada Firebase Authentication (${firebaseConfig.projectId}).`
      )
    );
  }
  return new Promise((resolve, reject) => {
    try {
      const client = oauth2.initTokenClient({
        client_id: firebaseConfig.oAuthClientId,
        scope: SCOPES.join(' '),
        callback: async (resp) => {
          if (resp.error || !resp.access_token) {
            reject(
              new Error(
                resp.error_description ||
                  resp.error ||
                  'Izin akses Google Drive & Sheets tidak diberikan.'
              )
            );
            return;
          }
          cachedAccessToken = resp.access_token;
          const profile = await fetchDriveUserProfile(resp.access_token);
          cachedGisUser = profile;
          resolve({ user: profile, accessToken: resp.access_token });
        },
        error_callback: (err) => {
          if (err?.type === 'popup_closed') {
            reject(new Error('Login Google dibatalkan (popup ditutup).'));
          } else if (err?.type === 'popup_failed_to_open') {
            reject(
              new Error(
                'Popup login Google diblokir browser. Klik tombol "Sign in with Google" sekali lagi atau izinkan popup untuk situs ini.'
              )
            );
          } else {
            reject(new Error(err?.message || 'Gagal membuka jendela login Google.'));
          }
        },
      });
      client.requestAccessToken({ prompt: 'select_account' });
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Gagal memulai login Google OAuth.'));
    }
  });
}

export const onGoogleTokenExpired = (listener: () => void): (() => void) => {
  authExpiredListeners.add(listener);
  return () => {
    authExpiredListeners.delete(listener);
  };
};

const invalidateToken = () => {
  cachedAccessToken = null;
  cachedGisUser = null;
  authExpiredListeners.forEach((fn) => fn());
};

export const initGoogleAuth = (
  onAuthSuccess?: (user: GoogleAccountInfo, token: string) => void,
  onAuthFailure?: (user: GoogleAccountInfo | null) => void
) => {
  if (!originCheckStarted) {
    originCheckStarted = true;
    void checkFirebaseOriginAuthorized();
    void loadGisScriptIfNeeded().catch(() => {});
  }

  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(mapFirebaseUser(user), cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.(mapFirebaseUser(user));
      }
    } else if (cachedAccessToken && cachedGisUser) {
      onAuthSuccess?.(cachedGisUser, cachedAccessToken);
    } else {
      cachedAccessToken = null;
      cachedGisUser = null;
      onAuthFailure?.(null);
    }
  });
};

export const googleSignIn = async (): Promise<{ user: GoogleAccountInfo; accessToken: string }> => {
  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
  try {
    isSigningIn = true;

    // If we already know this hostname is not in Firebase Authorized Domains and GIS is loaded,
    // invoke GIS directly within the user's synchronous click gesture so popup isn't blocked.
    if (firebaseOriginAuthorized === false && window.google?.accounts?.oauth2) {
      return await requestGisAccessTokenSync();
    }

    try {
      const result = await signInWithPopup(auth, provider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (!credential?.accessToken) {
        throw new Error('Gagal mendapatkan token akses Google Drive & Sheets dari Firebase Auth.');
      }
      cachedAccessToken = credential.accessToken;
      cachedGisUser = null;
      return { user: mapFirebaseUser(result.user), accessToken: cachedAccessToken };
    } catch (fbErr) {
      const code = (fbErr as { code?: string })?.code || '';
      const msg = fbErr instanceof Error ? fbErr.message : '';
      const isUnauthorizedDomain =
        code === 'auth/unauthorized-domain' || /unauthorized-domain/i.test(msg);
      const isOperationNotAllowed =
        code === 'auth/operation-not-allowed' || /operation-not-allowed/i.test(msg);

      if (isUnauthorizedDomain || isOperationNotAllowed) {
        if (isUnauthorizedDomain) {
          firebaseOriginAuthorized = false;
        }
        try {
          if (!window.google?.accounts?.oauth2) {
            await loadGisScriptIfNeeded();
          }
          return await requestGisAccessTokenSync();
        } catch (gisErr) {
          const gisMsg = gisErr instanceof Error ? gisErr.message : '';
          throw new Error(
            gisMsg ||
              `Domain "${currentHost}" belum diotorisasi di Firebase (${firebaseConfig.projectId}). Tambahkan "${currentHost}" ke Firebase Authentication > Authorized domains.`
          );
        }
      }
      throw fbErr;
    }
  } finally {
    isSigningIn = false;
  }
};

export const googleSignOut = async (): Promise<void> => {
  const tokenToRevoke = cachedAccessToken;
  const wasGis = Boolean(cachedGisUser);
  cachedAccessToken = null;
  cachedGisUser = null;
  if (wasGis && tokenToRevoke && window.google?.accounts?.oauth2?.revoke) {
    try {
      window.google.accounts.oauth2.revoke(tokenToRevoke);
    } catch {
      // Ignore revoke error
    }
  }
  await auth.signOut();
};

export const getGoogleAccessToken = (): string | null => cachedAccessToken;

export const getCurrentGoogleUser = (): GoogleAccountInfo | null => {
  if (cachedGisUser) return cachedGisUser;
  return auth.currentUser ? mapFirebaseUser(auth.currentUser) : null;
};

async function googleApiFetch(
  url: string,
  token: string,
  init?: RequestInit
): Promise<Response> {
  const headers = new Headers(init?.headers || {});
  headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    invalidateToken();
    throw new Error(
      'Sesi Google OAuth telah berakhir atau dicabut. Silakan klik "Sign in with Google" kembali.'
    );
  }
  return res;
}

async function parseGoogleJson<T>(res: Response, fallbackMsg: string): Promise<T> {
  const text = await res.text();
  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    if (!res.ok) throw new Error(`${fallbackMsg} (HTTP ${res.status})`);
    throw new Error('Respon Google API bukan JSON yang valid.');
  }
  if (!res.ok) {
    const errObj = parsed?.error as { message?: string; status?: string } | undefined;
    const detail = errObj?.message || (parsed?.message as string) || `${fallbackMsg} (HTTP ${res.status})`;
    throw new Error(detail);
  }
  return parsed as T;
}

function escapeDriveQueryValue(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function columnIndexToA1(idx: number): string {
  let col = '';
  let n = idx;
  while (n >= 0) {
    col = String.fromCharCode((n % 26) + 65) + col;
    n = Math.floor(n / 26) - 1;
  }
  return col;
}

function quoteSheetTitle(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
}

function normalizeHeaderKey(val: unknown): string {
  return String(val ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function findColumnIndex(headers: string[], possibleNames: string[]): number {
  for (let i = 0; i < headers.length; i++) {
    const h = normalizeHeaderKey(headers[i]);
    if (!h) continue;
    for (const candidate of possibleNames) {
      if (h === normalizeHeaderKey(candidate)) return i;
    }
  }
  return -1;
}

function mapSlotToHeaderName(slotKey: string): string {
  const meta = DOC_SLOTS.find((s) => s.key === slotKey);
  if (meta) return meta.sheetHeader;
  return `FOTO_${slotKey.toUpperCase()}`;
}

function getSlotLabel(slotKey: string): string {
  const map: Record<string, string> = {
    foto0: '0_Depan',
    foto0_samping: '0_Samping',
    foto0_dalam: '0_Dalam',
    foto0_mck: '0_MCK',
    foto50: '50_Depan',
    foto50_samping: '50_Samping',
    foto50_dalam: '50_Dalam',
    foto50_mck: '50_MCK',
    foto100_1: '100_Depan',
    foto100_samping: '100_Samping',
    foto100_2: '100_Dalam',
    foto100_3: '100_MCK',
  };
  return map[slotKey] || slotKey;
}

function getSlotHeaderAliases(slotKey: string): string[] {
  const map: Record<string, string[]> = {
    foto0: ['foto_0_depan', 'foto0_depan', 'foto0', 'foto_0'],
    foto0_samping: ['foto_0_samping', 'foto0_samping', 'foto0samping'],
    foto0_dalam: ['foto_0_dalam', 'foto0_dalam', 'foto0dalam'],
    foto0_mck: ['foto_0_mck', 'foto0_mck', 'foto0mck'],
    foto50: ['foto_50_depan', 'foto50_depan', 'foto50'],
    foto50_samping: ['foto_50_samping', 'foto50_samping'],
    foto50_dalam: ['foto_50_dalam', 'foto50_dalam'],
    foto50_mck: ['foto_50_mck', 'foto50_mck'],
    foto100_1: ['foto_100_depan', 'foto100_depan', 'foto100_1', 'foto100depan'],
    foto100_samping: ['foto_100_samping', 'foto100_samping'],
    foto100_2: ['foto_100_dalam', 'foto100_dalam', 'foto100_2'],
    foto100_3: ['foto_100_mck', 'foto100_mck', 'foto100_3'],
  };
  return map[slotKey] || [slotKey, mapSlotToHeaderName(slotKey).toLowerCase()];
}

function findTargetRowIndex(
  rows: unknown[][],
  idColIdx: number,
  bnbaColIdx: number,
  namaColIdx: number,
  unitId: string,
  noBnba?: number,
  recipientName?: string
): number {
  const targetId = String(unitId || '').trim().toLowerCase();
  const targetIdNorm = targetId.replace(/[^a-z0-9]/g, '');
  let targetBnba = parseInt(String(noBnba || '').replace(/\D/g, ''), 10);
  if (Number.isNaN(targetBnba) && /^emka[-_]?\d+$/i.test(targetId)) {
    targetBnba = parseInt(targetId.replace(/\D/g, ''), 10);
  }
  const targetName = String(recipientName || '').trim().toLowerCase().replace(/\s+/g, ' ');

  if (idColIdx !== -1 && targetId) {
    for (let i = 1; i < rows.length; i++) {
      const rowId = String(rows[i]?.[idColIdx] ?? '').trim().toLowerCase();
      if (!rowId) continue;
      const rowIdNorm = rowId.replace(/[^a-z0-9]/g, '');
      if (
        rowId === targetId ||
        rowId === `#${targetId}` ||
        rowId === targetId.replace(/^unit-/, '') ||
        (targetIdNorm && rowIdNorm === targetIdNorm)
      ) {
        return i;
      }
    }
  }

  if (bnbaColIdx !== -1 && !Number.isNaN(targetBnba) && targetBnba > 0) {
    for (let j = 1; j < rows.length; j++) {
      const rowBnba = parseInt(String(rows[j]?.[bnbaColIdx] ?? '').replace(/\D/g, ''), 10);
      if (!Number.isNaN(rowBnba) && rowBnba === targetBnba) {
        return j;
      }
    }
  }

  if (namaColIdx !== -1 && targetName) {
    for (let k = 1; k < rows.length; k++) {
      const rowName = String(rows[k]?.[namaColIdx] ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
      if (rowName && rowName === targetName) {
        return k;
      }
    }
  }

  return -1;
}

function formatMakassarTimestamp(): string {
  const now = new Date();
  const utc = now.getTime() + now.getTimezoneOffset() * 60_000;
  const wita = new Date(utc + 8 * 3600_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${wita.getFullYear()}-${pad(wita.getMonth() + 1)}-${pad(wita.getDate())} ${pad(
    wita.getHours()
  )}:${pad(wita.getMinutes())}:${pad(wita.getSeconds())}`;
}

function formatFileTimestamp(): string {
  const now = new Date();
  const utc = now.getTime() + now.getTimezoneOffset() * 60_000;
  const wita = new Date(utc + 8 * 3600_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${wita.getFullYear()}${pad(wita.getMonth() + 1)}${pad(wita.getDate())}_${pad(
    wita.getHours()
  )}${pad(wita.getMinutes())}${pad(wita.getSeconds())}`;
}

function extractUrlFromCell(raw: unknown): unknown {
  if (typeof raw === 'string' && raw.startsWith('=')) {
    const matchLink = raw.match(/(https?:\/\/[^"';\s)]+)/i);
    if (matchLink?.[1]) return matchLink[1];
  }
  return raw;
}

function valuesMatrixToRows(matrix: unknown[][]): GoogleSheetRow[] {
  if (!Array.isArray(matrix) || matrix.length <= 1) return [];
  const headers = matrix[0].map((h) => String(h ?? '').trim());
  const rows: GoogleSheetRow[] = [];
  for (let i = 1; i < matrix.length; i++) {
    const line = matrix[i] || [];
    const hasContent = line.some((cell) => String(cell ?? '').trim() !== '');
    if (!hasContent) continue;
    const obj: GoogleSheetRow = {};
    for (let c = 0; c < headers.length; c++) {
      const key = headers[c];
      if (!key) continue;
      obj[key] = extractUrlFromCell(line[c] ?? '');
    }
    rows.push(obj);
  }
  return rows;
}

interface SpreadsheetMeta {
  spreadsheetId: string;
  spreadsheetName: string;
  spreadsheetUrl: string;
  sheetTitle: string;
}

export async function resolveSpreadsheetMeta(
  spreadsheetInput: string | undefined,
  token: string
): Promise<SpreadsheetMeta> {
  const spreadsheetId =
    extractSpreadsheetId(spreadsheetInput || '') || extractSpreadsheetId(DEFAULT_SPREADSHEET_URL);
  if (!spreadsheetId) {
    throw new Error('ID Google Spreadsheet belum diisi.');
  }
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}?fields=properties.title,spreadsheetUrl,sheets.properties`;
  const res = await googleApiFetch(url, token);
  const meta = await parseGoogleJson<{
    properties?: { title?: string };
    spreadsheetUrl?: string;
    sheets?: Array<{ properties?: { title?: string; sheetId?: number } }>;
  }>(res, 'Gagal membuka metadata Google Spreadsheet');

  const sheets = Array.isArray(meta.sheets) ? meta.sheets : [];
  if (sheets.length === 0) {
    throw new Error('Spreadsheet tidak memiliki tab sheet.');
  }
  const preferred = sheets.find(
    (s) => String(s.properties?.title || '').trim().toUpperCase() === PREFERRED_SHEET_NAME
  );
  const sheetTitle = preferred?.properties?.title || sheets[0].properties?.title || '';
  if (!sheetTitle) {
    throw new Error('Nama tab Google Spreadsheet tidak ditemukan.');
  }

  return {
    spreadsheetId,
    spreadsheetName: meta.properties?.title || 'SIM-HUNTARA NTT',
    spreadsheetUrl: meta.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    sheetTitle,
  };
}

export async function verifyDriveFolderAccess(
  folderInput: string | undefined,
  token: string
): Promise<{ id: string; name: string; webViewLink: string }> {
  const folderId = extractDriveFolderId(folderInput || '') || DEFAULT_DRIVE_FOLDER_ID;
  const res = await googleApiFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      folderId
    )}?fields=id,name,mimeType,webViewLink&supportsAllDrives=true`,
    token
  );
  const data = await parseGoogleJson<{
    id: string;
    name: string;
    mimeType?: string;
    webViewLink?: string;
  }>(
    res,
    `Folder Google Drive (${folderId}) tidak dapat diakses oleh akun Google yang sedang login`
  );
  if (data.mimeType && data.mimeType !== 'application/vnd.google-apps.folder') {
    throw new Error(`ID Drive (${folderId}) bukan merupakan folder Google Drive.`);
  }
  return {
    id: data.id,
    name: data.name,
    webViewLink: data.webViewLink || `https://drive.google.com/drive/folders/${data.id}`,
  };
}

async function findOrCreateDriveFolder(
  parentId: string,
  folderName: string,
  token: string
): Promise<{ id: string; name: string; webViewLink: string }> {
  const cleanName = folderName.trim() || 'Umum';
  const q = `name = '${escapeDriveQueryValue(
    cleanName
  )}' and '${escapeDriveQueryValue(
    parentId
  )}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;

  const searchRes = await googleApiFetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
      q
    )}&fields=files(id,name,webViewLink)&pageSize=5&supportsAllDrives=true&includeItemsFromAllDrives=true`,
    token
  );
  const searchJson = await parseGoogleJson<{
    files?: Array<{ id: string; name: string; webViewLink?: string }>;
  }>(searchRes, `Gagal memeriksa folder "${cleanName}" di Google Drive`);

  if (searchJson.files && searchJson.files.length > 0) {
    const existing = searchJson.files[0];
    return {
      id: existing.id,
      name: existing.name,
      webViewLink: existing.webViewLink || `https://drive.google.com/drive/folders/${existing.id}`,
    };
  }

  const createRes = await googleApiFetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink&supportsAllDrives=true',
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: cleanName,
        mimeType: 'application/vnd.google-apps.folder',
        parents: [parentId],
      }),
    }
  );
  const created = await parseGoogleJson<{ id: string; name: string; webViewLink?: string }>(
    createRes,
    `Gagal membuat folder "${cleanName}" di Google Drive`
  );

  return {
    id: created.id,
    name: created.name,
    webViewLink: created.webViewLink || `https://drive.google.com/drive/folders/${created.id}`,
  };
}

export async function uploadPhotoToDriveDirect(
  params: {
    targetFolderId?: string;
    unitId: string;
    recipientName: string;
    desa: string;
    slotKey: DocSlotKey | string;
    dataUrl: string;
  },
  token: string
): Promise<{
  fileId: string;
  fileUrl: string;
  directThumbnailUrl: string;
  folderUrl: string;
}> {
  const rootFolder = await verifyDriveFolderAccess(params.targetFolderId, token);
  const desaFolder = await findOrCreateDriveFolder(rootFolder.id, params.desa || 'Umum', token);
  const sanitizedRecipient = String(params.recipientName || 'Unit').replace(/[^a-zA-Z0-9 ]/g, '').trim();
  const unitFolderName = `${params.unitId}_${sanitizedRecipient || 'Unit'}`;
  const unitFolder = await findOrCreateDriveFolder(desaFolder.id, unitFolderName, token);

  const match = params.dataUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!match) {
    throw new Error('Format gambar Base64 tidak valid untuk diunggah ke Google Drive.');
  }

  const rawType = match[1].toLowerCase();
  const ext = rawType === 'jpeg' ? 'jpg' : rawType;
  const mimeType = ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
  const binaryStr = window.atob(match[2]);
  const bytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }

  const fileName = `${params.unitId}_${getSlotLabel(params.slotKey)}_${formatFileTimestamp()}.${ext}`;
  const boundary = `huntara_boundary_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const metadataPart = JSON.stringify({
    name: fileName,
    parents: [unitFolder.id],
  });

  const multipartBody = new Blob(
    [
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadataPart}\r\n`,
      `--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`,
      bytes,
      `\r\n--${boundary}--`,
    ],
    { type: `multipart/related; boundary=${boundary}` }
  );

  const uploadRes = await googleApiFetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink,thumbnailLink&supportsAllDrives=true',
    token,
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );

  const uploaded = await parseGoogleJson<{
    id: string;
    name: string;
    webViewLink?: string;
  }>(uploadRes, 'Gagal mengunggah file foto ke Google Drive');

  // Best-effort share as anyone with link viewer so thumbnail previews & PDF print work seamlessly
  try {
    await googleApiFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        uploaded.id
      )}/permissions?supportsAllDrives=true`,
      token,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'reader', type: 'anyone' }),
      }
    );
  } catch {
    // Ignore if domain sharing policy blocks public permissions
  }

  return {
    fileId: uploaded.id,
    fileUrl: uploaded.webViewLink || `https://drive.google.com/file/d/${uploaded.id}/view`,
    directThumbnailUrl: `https://lh3.googleusercontent.com/d/${uploaded.id}`,
    folderUrl: unitFolder.webViewLink || `https://drive.google.com/drive/folders/${unitFolder.id}`,
  };
}

export async function pullGoogleSheetsDirect(
  spreadsheetInput: string | undefined,
  token: string
): Promise<SheetPullResponse> {
  const meta = await resolveSpreadsheetMeta(spreadsheetInput, token);
  const range = `${quoteSheetTitle(meta.sheetTitle)}!A1:AZ`;
  const res = await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      meta.spreadsheetId
    )}/values/${encodeURIComponent(range)}?valueRenderOption=FORMULA`,
    token
  );
  const json = await parseGoogleJson<{ values?: unknown[][] }>(
    res,
    'Gagal membaca isi Google Spreadsheet'
  );
  const rows = valuesMatrixToRows(json.values || []);
  return {
    status: 'success',
    total: rows.length,
    spreadsheetUrl: meta.spreadsheetUrl,
    spreadsheetName: meta.spreadsheetName,
    data: rows,
  };
}

export async function upsertUnitInGoogleSheetDirect(
  params: {
    spreadsheetId?: string;
    unitId: string;
    noBnba?: number;
    recipientName?: string;
    desa?: string;
    kecamatan?: string;
    vendorName?: string;
    progressPercent?: number;
    statusTagihan?: string;
    perubahanDenah?: boolean;
    keteranganDenah?: string;
    folderDriveUrl?: string;
    slotUpdates?: Array<{ slotKey: string; value: string }>;
  },
  token: string
): Promise<{
  spreadsheetUrl: string;
  spreadsheetName: string;
  sheetTitle: string;
  matchedRow: number;
  createdNewRow: boolean;
  columnHeader?: string;
  latestSheetRows: GoogleSheetRow[];
}> {
  const meta = await resolveSpreadsheetMeta(params.spreadsheetId, token);
  const quoted = quoteSheetTitle(meta.sheetTitle);

  const readRes = await googleApiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      meta.spreadsheetId
    )}/values/${encodeURIComponent(`${quoted}!A1:AZ`)}?valueRenderOption=FORMULA`,
    token
  );
  const readJson = await parseGoogleJson<{ values?: unknown[][] }>(
    readRes,
    'Gagal membaca data Google Spreadsheet'
  );

  let matrix: unknown[][] = Array.isArray(readJson.values) ? readJson.values.map((r) => [...r]) : [];
  if (matrix.length === 0 || !Array.isArray(matrix[0]) || matrix[0].length === 0) {
    await googleApiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        meta.spreadsheetId
      )}/values/${encodeURIComponent(`${quoted}!A1`)}?valueInputOption=USER_ENTERED`,
      token,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: [STANDARD_HEADERS] }),
      }
    );
    matrix = [[...STANDARD_HEADERS]];
  }

  const headers = matrix[0].map((h) => String(h ?? '').trim());
  let headersChanged = false;

  const ensureCol = (aliases: string[], canonical: string): number => {
    let idx = findColumnIndex(headers, aliases);
    if (idx === -1) {
      idx = headers.length;
      headers.push(canonical);
      headersChanged = true;
    }
    return idx;
  };

  const idColIdx = ensureCol(['id_unit', 'idunit', 'id'], 'ID_UNIT');
  const bnbaColIdx = ensureCol(['no_bnba', 'nobnba', 'bnba', 'no'], 'NO_BNBA');
  const namaColIdx = ensureCol(['nama_penerima', 'namapenerima', 'nama'], 'NAMA_PENERIMA');
  const desaColIdx = findColumnIndex(headers, ['desa']);
  const kecColIdx = findColumnIndex(headers, ['kecamatan']);
  const vendorColIdx = findColumnIndex(headers, ['vendor_pelaksana', 'vendor']);
  const progressColIdx = ensureCol(['progres_persen', 'progres', 'progress', 'progrespersen'], 'PROGRES_PERSEN');
  const statusColIdx = ensureCol(['status_tagihan', 'statustagihan', 'status'], 'STATUS_TAGIHAN');
  const denahColIdx = findColumnIndex(headers, ['perubahan_denah', 'perubahandenah']);
  const ketDenahColIdx = findColumnIndex(headers, ['keterangan_denah', 'keterangandenah']);
  const folderColIdx = ensureCol(
    ['folder_google_drive', 'folder_drive', 'folder', 'drivedir', 'foldergoogledrive'],
    'FOLDER_GOOGLE_DRIVE'
  );
  const dateColIdx = ensureCol(
    ['tanggal_update', 'tgl_update', 'tanggal', 'tanggalupdate'],
    'TANGGAL_UPDATE'
  );

  const slotColEntries: Array<{ colIdx: number; value: string; headerName: string }> = [];
  for (const su of params.slotUpdates || []) {
    if (!su.value) continue;
    const canonical = mapSlotToHeaderName(su.slotKey);
    const colIdx = ensureCol(getSlotHeaderAliases(su.slotKey), canonical);
    slotColEntries.push({ colIdx, value: su.value, headerName: headers[colIdx] });
  }

  if (headersChanged) {
    const lastCol = columnIndexToA1(headers.length - 1);
    const headerRes = await googleApiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        meta.spreadsheetId
      )}/values/${encodeURIComponent(`${quoted}!A1:${lastCol}1`)}?valueInputOption=USER_ENTERED`,
      token,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: [headers] }),
      }
    );
    await parseGoogleJson(headerRes, 'Gagal memperbarui header kolom Spreadsheet');
    matrix[0] = [...headers];
  }

  const targetIdx = findTargetRowIndex(
    matrix,
    idColIdx,
    bnbaColIdx,
    namaColIdx,
    params.unitId,
    params.noBnba,
    params.recipientName
  );

  const createdNewRow = targetIdx === -1;
  const rowValues: unknown[] = createdNewRow
    ? new Array(headers.length).fill('')
    : [...(matrix[targetIdx] || [])];
  while (rowValues.length < headers.length) rowValues.push('');

  if (createdNewRow) {
    rowValues[idColIdx] = params.unitId;
    if (bnbaColIdx !== -1 && params.noBnba) rowValues[bnbaColIdx] = params.noBnba;
    if (namaColIdx !== -1 && params.recipientName) rowValues[namaColIdx] = params.recipientName;
    if (desaColIdx !== -1 && params.desa) rowValues[desaColIdx] = params.desa;
    if (kecColIdx !== -1 && params.kecamatan) rowValues[kecColIdx] = params.kecamatan;
    if (vendorColIdx !== -1 && params.vendorName) rowValues[vendorColIdx] = params.vendorName;
    if (statusColIdx !== -1) rowValues[statusColIdx] = params.statusTagihan || 'BELUM_DITAGIHKAN';
  }

  if (progressColIdx !== -1 && params.progressPercent !== undefined && params.progressPercent !== null) {
    rowValues[progressColIdx] = `${params.progressPercent}%`;
  }
  if (statusColIdx !== -1 && params.statusTagihan) {
    rowValues[statusColIdx] = params.statusTagihan;
  }
  if (denahColIdx !== -1 && params.perubahanDenah !== undefined) {
    rowValues[denahColIdx] = params.perubahanDenah ? 'YA' : 'TIDAK';
  }
  if (ketDenahColIdx !== -1 && params.keteranganDenah) {
    rowValues[ketDenahColIdx] = params.keteranganDenah;
  }
  if (folderColIdx !== -1 && params.folderDriveUrl) {
    rowValues[folderColIdx] = params.folderDriveUrl;
  }
  if (dateColIdx !== -1) {
    rowValues[dateColIdx] = formatMakassarTimestamp();
  }
  for (const entry of slotColEntries) {
    rowValues[entry.colIdx] = entry.value;
  }

  let matchedRow: number;
  if (createdNewRow) {
    const appendRes = await googleApiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        meta.spreadsheetId
      )}/values/${encodeURIComponent(
        `${quoted}!A1`
      )}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
      token,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: [rowValues] }),
      }
    );
    await parseGoogleJson(appendRes, 'Gagal menambahkan baris baru ke Google Spreadsheet');
    matrix.push(rowValues);
    matchedRow = matrix.length;
  } else {
    matchedRow = targetIdx + 1;
    const lastCol = columnIndexToA1(headers.length - 1);
    const updateRes = await googleApiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        meta.spreadsheetId
      )}/values/${encodeURIComponent(
        `${quoted}!A${matchedRow}:${lastCol}${matchedRow}`
      )}?valueInputOption=USER_ENTERED`,
      token,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: [rowValues] }),
      }
    );
    await parseGoogleJson(updateRes, 'Gagal memperbarui baris pada Google Spreadsheet');
    matrix[targetIdx] = rowValues;
  }

  return {
    spreadsheetUrl: meta.spreadsheetUrl,
    spreadsheetName: meta.spreadsheetName,
    sheetTitle: meta.sheetTitle,
    matchedRow,
    createdNewRow,
    columnHeader: slotColEntries[slotColEntries.length - 1]?.headerName,
    latestSheetRows: valuesMatrixToRows(matrix),
  };
}

export async function uploadSlotDirectToDriveAndSheet(
  payload: {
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
    statusTagihan?: string;
  },
  token: string
): Promise<SheetPhotoUploadResponse> {
  const driveResult = await uploadPhotoToDriveDirect(
    {
      targetFolderId: payload.targetFolderId,
      unitId: payload.unitId,
      recipientName: payload.recipientName,
      desa: payload.desa,
      slotKey: payload.slotKey,
      dataUrl: payload.dataUrl,
    },
    token
  );

  const linkToStore = driveResult.directThumbnailUrl || driveResult.fileUrl;
  const sheetResult = await upsertUnitInGoogleSheetDirect(
    {
      spreadsheetId: payload.spreadsheetId,
      unitId: payload.unitId,
      noBnba: payload.noBnba,
      recipientName: payload.recipientName,
      desa: payload.desa,
      kecamatan: payload.kecamatan,
      vendorName: payload.vendorName,
      progressPercent: payload.progressPercent,
      statusTagihan: payload.statusTagihan,
      folderDriveUrl: driveResult.folderUrl,
      slotUpdates: [{ slotKey: payload.slotKey, value: linkToStore }],
    },
    token
  );

  return {
    status: 'success',
    message: `Foto tersimpan langsung ke Google Drive & link masuk ke baris #${sheetResult.matchedRow} (${sheetResult.columnHeader || payload.slotKey})!`,
    fileUrl: driveResult.fileUrl,
    directThumbnailUrl: driveResult.directThumbnailUrl,
    folderUrl: driveResult.folderUrl,
    spreadsheetUrl: sheetResult.spreadsheetUrl,
    unitId: payload.unitId,
    slotKey: payload.slotKey,
    sheetUpdated: true,
    sheetVerified: true,
    matchedRow: sheetResult.matchedRow,
    columnHeader: sheetResult.columnHeader,
    latestSheetRows: sheetResult.latestSheetRows,
  };
}

export async function syncUnitDirectToSheet(
  payload: {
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
  },
  token: string
): Promise<SheetSyncUnitResponse & { latestSheetRows?: GoogleSheetRow[] }> {
  const slotUpdates = Object.entries(payload.photos || {})
    .filter(([, url]) => typeof url === 'string' && /^https?:\/\//i.test(url.trim()))
    .map(([slotKey, url]) => ({ slotKey, value: url.trim() }));

  const sheetResult = await upsertUnitInGoogleSheetDirect(
    {
      spreadsheetId: payload.spreadsheetId,
      unitId: payload.unitId,
      noBnba: payload.noBnba,
      recipientName: payload.recipientName,
      desa: payload.desa,
      kecamatan: payload.kecamatan,
      vendorName: payload.vendorName,
      progressPercent: payload.progressPercent,
      statusTagihan: payload.statusTagihan,
      perubahanDenah: payload.perubahanDenah,
      keteranganDenah: payload.keteranganDenah,
      folderDriveUrl: payload.folderDriveUrl,
      slotUpdates,
    },
    token
  );

  return {
    status: 'success',
    message: `Unit berhasil disinkronkan langsung ke Google Spreadsheet (baris #${sheetResult.matchedRow})!`,
    sheetUpdated: true,
    matchedRow: sheetResult.matchedRow,
    spreadsheetUrl: sheetResult.spreadsheetUrl,
    latestSheetRows: sheetResult.latestSheetRows,
  };
}

export async function testGoogleWorkspaceDirect(
  params: { targetFolderId?: string; spreadsheetId?: string },
  token: string
): Promise<SheetConnectionTestResponse> {
  const folderId = extractDriveFolderId(params.targetFolderId || '') || DEFAULT_DRIVE_FOLDER_ID;
  let getOk = false;
  let totalRows = 0;
  let spreadsheetName = '';
  let spreadsheetUrl = '';
  let getError = '';
  let driveOk = false;
  let driveFolderName = '';
  let driveError = '';

  try {
    const pull = await pullGoogleSheetsDirect(params.spreadsheetId, token);
    getOk = true;
    totalRows = pull.total || 0;
    spreadsheetName = pull.spreadsheetName || '';
    spreadsheetUrl = pull.spreadsheetUrl || '';
  } catch (err) {
    getError = err instanceof Error ? err.message : 'Gagal membaca Spreadsheet';
  }

  try {
    const folder = await verifyDriveFolderAccess(folderId, token);
    driveOk = true;
    driveFolderName = folder.name;
  } catch (err) {
    driveError = err instanceof Error ? err.message : 'Gagal mengakses Folder Drive';
  }

  const ok = getOk && driveOk;
  return {
    ok,
    status: ok ? 'success' : 'error',
    webhookUrl: 'Google Workspace OAuth API (Langsung)',
    targetFolderId: folderId,
    getOk,
    totalRows,
    spreadsheetName,
    spreadsheetUrl,
    getError: getError || undefined,
    postOk: driveOk,
    driveOk,
    driveFolderName: driveFolderName || undefined,
    driveAccessDenied: /access denied|permission|forbidden|403/i.test(driveError),
    message: ok
      ? `Koneksi Google OAuth Langsung OK! Spreadsheet "${spreadsheetName}" (${totalRows} baris) & Folder Drive "${driveFolderName}" siap digunakan.`
      : [getError, driveError].filter(Boolean).join(' | '),
  };
}
