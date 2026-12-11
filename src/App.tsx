import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  CreditCard,
  FileSpreadsheet,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Printer,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  User,
  X,
} from 'lucide-react';
import {
  ActiveTab,
  AppSettings,
  Batch,
  DatabaseState,
  DOC_SLOTS,
  DocSlotKey,
  GoogleSheetRow,
  PrintConfig,
  RabItem,
  SecurityConfig,
  SecurityEventItem,
  Unit,
  UserAccount,
  Vendor,
} from './types/huntara';
import { api, ApiHttpError, LoginResponse } from './services/api';
import {
  getGoogleAccessToken,
  GoogleAccountInfo,
  googleSignIn,
  googleSignOut,
  initGoogleAuth,
  onGoogleTokenExpired,
  pullGoogleSheetsDirect,
  syncUnitDirectToSheet,
  uploadPhotoToDriveDirect,
  uploadSlotDirectToDriveAndSheet,
  upsertUnitInGoogleSheetDirect,
} from './services/googleWorkspace';
import {
  DEFAULT_DRIVE_FOLDER_ID,
  DEFAULT_SPREADSHEET_URL,
  DEFAULT_WEBHOOK_URL,
  getTodayIndonesian,
  normalizeDriveImageUrl,
  parseSheetProgressPercent,
} from './utils/formatters';
import { DashboardView } from './components/DashboardView';
import { UnitsView } from './components/UnitsView';
import { GoogleSheetsView } from './components/GoogleSheetsView';
import { BatchesView } from './components/BatchesView';
import { PrintCenterView } from './components/PrintCenterView';
import { VendorsView } from './components/VendorsView';
import { SecurityCenterView } from './components/SecurityCenterView';
import { QuickPhotoModal } from './components/QuickPhotoModal';
import { UnitModal } from './components/UnitModal';
import { AuthModal } from './components/AuthModal';
import { LoginView } from './components/LoginView';
import { WorkspaceConfirmModal, WorkspaceConfirmRequest } from './components/WorkspaceConfirmModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';

interface ToastState {
  id: number;
  message: string;
  type: 'success' | 'error' | 'info';
}

export default function App() {
  const [db, setDb] = useState<DatabaseState | null>(null);
  const dbRef = useRef<DatabaseState | null>(null);
  useEffect(() => {
    dbRef.current = db;
  }, [db]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );
  const [fieldModeOverride, setFieldModeOverride] = useState<boolean | null>(null);
  const isFieldMode = fieldModeOverride ?? isMobileViewport;
  const [activeTab, setActiveTab] = useState<ActiveTab>(() =>
    typeof window !== 'undefined' && window.innerWidth < 1024 ? 'units' : 'dashboard'
  );
  const [selectedVendorId, setSelectedVendorId] = useState<string>('vendor-emka-utama');
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleResize = () => setIsMobileViewport(window.innerWidth < 1024);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Filters passed from Dashboard click -> UnitsView
  const [unitsInitKec, setUnitsInitKec] = useState<string>('ALL');
  const [unitsInitDesa, setUnitsInitDesa] = useState<string>('ALL');

  // Google Sheets & Workspace OAuth state
  const [sheetRows, setSheetRows] = useState<GoogleSheetRow[]>([]);
  const [lastSheetSync, setLastSheetSync] = useState<string | null>(null);
  const [isPullingSheets, setIsPullingSheets] = useState(false);
  const [googleUser, setGoogleUser] = useState<GoogleAccountInfo | null>(null);
  const [googleConnected, setGoogleConnected] = useState(false);
  const [isGoogleSigningIn, setIsGoogleSigningIn] = useState(false);
  const [googleAuthError, setGoogleAuthError] = useState<string | null>(null);
  const [workspaceConfirm, setWorkspaceConfirm] = useState<{
    request: WorkspaceConfirmRequest;
    resolve: (confirmed: boolean) => void;
  } | null>(null);

  // Modals
  const [quickPhotoUnitId, setQuickPhotoUnitId] = useState<string | null>(null);
  const [editingUnit, setEditingUnit] = useState<{ open: boolean; unit: Unit | null }>({
    open: false,
    unit: null,
  });
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const [securityConfig, setSecurityConfig] = useState<SecurityConfig>(() => {
    try {
      const saved = localStorage.getItem('sim_huntara_security_cfg_v1');
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<SecurityConfig>;
        return {
          blockRightClick: parsed.blockRightClick ?? true,
          blockDevShortcuts: parsed.blockDevShortcuts ?? true,
          protectImageDrag: parsed.protectImageDrag ?? true,
          maskSensitiveNik: parsed.maskSensitiveNik ?? true,
        };
      }
    } catch {
      // Ignore storage access failure
    }
    return {
      blockRightClick: true,
      blockDevShortcuts: true,
      protectImageDrag: true,
      maskSensitiveNik: true,
    };
  });
  const [blockedAttempts, setBlockedAttempts] = useState(0);
  const [securityEvents, setSecurityEvents] = useState<SecurityEventItem[]>(() => [
    {
      id: `sec-init-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString('id-ID'),
      source: 'CLIENT',
      type: 'POLICY_UPDATE',
      severity: 'INFO',
      message: 'Proteksi klik kanan global, pengaman shortcut, dan firewall API aktif otomatis.',
    },
  ]);
  const lastBlockToastRef = useRef<number>(0);

  const [printConfig, setPrintConfig] = useState<PrintConfig>({
    mode: 'DESA',
    batchId: '',
    vendorId: 'vendor-emka-utama',
    kecamatan: 'ALL',
    desa: 'ALL',
    singleUnitId: '',
    docType: 'DOKUMENTASI',
    taxMode: 'DPP',
    showInvoiceTaxNumbers: true,
    overrideNoInvoice: '',
    overrideTglInvoice: '',
    overrideNoSpp: '',
    overrideTglSpp: '',
    overrideNoSps: '',
    overrideTglSps: '',
    overrideNoPemeriksaan: '',
    overrideTglPemeriksaan: '',
    overrideTglCover: '',
  });

  const notify = useCallback((message: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now();
    setToast({ id, message, type });
    window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 4500);
  }, []);

  const requestWorkspaceConfirmation = useCallback(
    (request: WorkspaceConfirmRequest): Promise<boolean> => {
      return new Promise((resolve) => {
        setWorkspaceConfirm({ request, resolve });
      });
    },
    []
  );

  useEffect(() => {
    const unsubAuth = initGoogleAuth(
      (user) => {
        setGoogleUser(user);
        setGoogleConnected(true);
        setGoogleAuthError(null);
      },
      (user) => {
        setGoogleUser(user);
        setGoogleConnected(false);
      }
    );
    const unsubExpired = onGoogleTokenExpired(() => {
      setGoogleConnected(false);
      notify('Sesi Google OAuth berakhir. Silakan Sign in with Google kembali.', 'info');
    });
    return () => {
      unsubAuth();
      unsubExpired();
    };
  }, [notify]);

  const handleGoogleSignIn = useCallback(async () => {
    setIsGoogleSigningIn(true);
    setGoogleAuthError(null);
    try {
      const res = await googleSignIn();
      setGoogleUser(res.user);
      setGoogleConnected(true);
      setGoogleAuthError(null);
      notify(
        `Terhubung ke Google Drive & Sheets sebagai ${res.user.email || res.user.displayName || 'Akun Google'}!`,
        'success'
      );
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user') {
        notify('Login Google dibatalkan.', 'info');
      } else {
        const msg = err instanceof Error ? err.message : 'Gagal masuk dengan akun Google';
        setGoogleAuthError(msg);
        notify(msg, 'error');
      }
    } finally {
      setIsGoogleSigningIn(false);
    }
  }, [notify]);

  const handleGoogleSignOut = useCallback(async () => {
    try {
      await googleSignOut();
      setGoogleUser(null);
      setGoogleConnected(false);
      setGoogleAuthError(null);
      notify('Koneksi akun Google ditutup.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal keluar dari akun Google', 'error');
    }
  }, [notify]);

  const logSecurityEvent = useCallback(
    (event: Omit<SecurityEventItem, 'id' | 'timestamp'>) => {
      const item: SecurityEventItem = {
        ...event,
        id: `sec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toLocaleTimeString('id-ID'),
      };
      setSecurityEvents((prev) => [item, ...prev].slice(0, 60));
    },
    []
  );

  const updateSecurityConfig = useCallback(
    (partial: Partial<SecurityConfig>) => {
      setSecurityConfig((prev) => {
        const next = { ...prev, ...partial };
        try {
          localStorage.setItem('sim_huntara_security_cfg_v1', JSON.stringify(next));
        } catch {
          // Ignore storage error
        }
        return next;
      });
      logSecurityEvent({
        source: 'CLIENT',
        type: 'POLICY_UPDATE',
        severity: 'INFO',
        message: 'Kebijakan proteksi browser diperbarui oleh pengguna.',
      });
    },
    [logSecurityEvent]
  );

  useEffect(() => {
    const handleContextMenu = (e: MouseEvent) => {
      if (!securityConfig.blockRightClick) return;
      e.preventDefault();
      e.stopPropagation();
      setBlockedAttempts((c) => c + 1);
      logSecurityEvent({
        source: 'CLIENT',
        type: 'CONTEXT_MENU_BLOCKED',
        severity: 'WARNING',
        message: 'Percobaan klik kanan (context menu) diblokir oleh kebijakan keamanan.',
      });
      const now = Date.now();
      if (now - lastBlockToastRef.current > 2200) {
        lastBlockToastRef.current = now;
        notify('Klik kanan dinonaktifkan oleh Kebijakan Keamanan Siber SIM-HUNTARA.', 'info');
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (!securityConfig.blockDevShortcuts) return;
      const rawKey = typeof e.key === 'string' ? e.key : '';
      if (!rawKey) return;
      const key = rawKey.toUpperCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;
      const isF12 = rawKey === 'F12';
      const isViewSource = ctrlOrMeta && key === 'U';
      const isDevTools = ctrlOrMeta && e.shiftKey && ['I', 'J', 'C'].includes(key);

      if (isF12 || isViewSource || isDevTools) {
        e.preventDefault();
        e.stopPropagation();
        setBlockedAttempts((c) => c + 1);
        logSecurityEvent({
          source: 'CLIENT',
          type: 'SHORTCUT_BLOCKED',
          severity: 'WARNING',
          message: `Shortcut inspeksi (${isF12 ? 'F12' : ctrlOrMeta && key === 'U' ? 'Ctrl+U' : `Ctrl+Shift+${key}`}) diblokir.`,
        });
        const now = Date.now();
        if (now - lastBlockToastRef.current > 2200) {
          lastBlockToastRef.current = now;
          notify('Shortcut inspeksi halaman dinonaktifkan oleh kebijakan keamanan.', 'info');
        }
      }
    };

    const handleDragStart = (e: DragEvent) => {
      if (!securityConfig.protectImageDrag) return;
      const target = e.target as HTMLElement | null;
      if (target && target.tagName === 'IMG') {
        e.preventDefault();
      }
    };

    window.addEventListener('contextmenu', handleContextMenu, { capture: true });
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    window.addEventListener('dragstart', handleDragStart, { capture: true });
    return () => {
      window.removeEventListener('contextmenu', handleContextMenu, { capture: true });
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
      window.removeEventListener('dragstart', handleDragStart, { capture: true });
    };
  }, [securityConfig, logSecurityEvent, notify]);

  const loadAppDatabase = useCallback(
    async (user: UserAccount) => {
      setLoading(true);
      setLoadError(null);
      try {
        const data = await api.loadState();
        if (!data.settings.webhookUrl) {
          data.settings.webhookUrl = DEFAULT_WEBHOOK_URL;
        }
        if (!data.settings.targetDriveFolderId) {
          data.settings.targetDriveFolderId = DEFAULT_DRIVE_FOLDER_ID;
        }
        if (!data.settings.spreadsheetId) {
          data.settings.spreadsheetId = DEFAULT_SPREADSHEET_URL;
        }
        dbRef.current = data;
        setDb(data);
        if (user.role === 'vendor' && user.vendorId) {
          setSelectedVendorId(user.vendorId);
          setPrintConfig((prev) => ({
            ...prev,
            vendorId: user.vendorId,
            batchId: data.batches[0]?.id || '',
            singleUnitId: data.units[0]?.id || '',
          }));
        } else if (data.vendors.length > 0) {
          setSelectedVendorId(data.vendors[0].id);
          setPrintConfig((prev) => ({
            ...prev,
            vendorId: data.vendors[0].id,
            batchId: data.batches[0]?.id || '',
            singleUnitId: data.units[0]?.id || '',
          }));
        }
      } catch (err) {
        if (err instanceof ApiHttpError && err.unauthorized) {
          setSessionToken(null);
          setCurrentUser(null);
          setDb(null);
          notify('Sesi berakhir. Silakan login kembali.', 'error');
        } else {
          setLoadError(err instanceof Error ? err.message : 'Gagal memuat aplikasi');
        }
      } finally {
        setLoading(false);
      }
    },
    [notify]
  );

  const handleLoginSuccess = useCallback(
    (result: LoginResponse) => {
      setSessionToken(result.token);
      setCurrentUser(result.user);
      setActiveTab('dashboard');
      logSecurityEvent({
        source: 'SERVER',
        type: 'LOGIN_SUCCESS',
        severity: 'INFO',
        message: `Otentikasi berhasil untuk ${result.user.nama} (${result.user.username}).`,
      });
      notify(`Selamat datang, ${result.user.nama}!`, 'success');
      void loadAppDatabase(result.user);
    },
    [loadAppDatabase, logSecurityEvent, notify]
  );

  const handleLogout = useCallback(
    async (reason?: string) => {
      await api.logout();
      setSessionToken(null);
      setCurrentUser(null);
      setDb(null);
      setShowAuthModal(false);
      setMobileMenuOpen(false);
      logSecurityEvent({
        source: 'CLIENT',
        type: 'LOGOUT',
        severity: 'INFO',
        message: reason || 'Sesi pengguna dikunci dan keluar ke gerbang login.',
      });
      notify(reason || 'Sesi dikunci. Silakan masuk kembali untuk mengakses data.', 'info');
    },
    [logSecurityEvent, notify]
  );

  // Automatic idle session lock after 30 minutes of inactivity
  useEffect(() => {
    if (!sessionToken) return;
    const IDLE_TIMEOUT_MS = 30 * 60 * 1000;
    let timer = window.setTimeout(() => {
      void handleLogout('Sesi dikunci otomatis karena tidak ada aktivitas selama 30 menit.');
    }, IDLE_TIMEOUT_MS);

    let lastReset = Date.now();
    const resetTimer = () => {
      const now = Date.now();
      if (now - lastReset < 10_000) return;
      lastReset = now;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void handleLogout('Sesi dikunci otomatis karena tidak ada aktivitas selama 30 menit.');
      }, IDLE_TIMEOUT_MS);
    };

    const events: Array<keyof WindowEventMap> = ['mousemove', 'keydown', 'click', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    return () => {
      window.clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [sessionToken, handleLogout]);

  const persistState = useCallback(
    async (nextDb: DatabaseState, toastMsg?: string) => {
      dbRef.current = nextDb;
      setDb(nextDb);
      try {
        await api.saveState({
          settings: nextDb.settings,
          vendors: nextDb.vendors,
          units: nextDb.units,
          batches: nextDb.batches,
          users: nextDb.users,
        });
        if (toastMsg) notify(toastMsg, 'success');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Gagal menyimpan perubahan', 'error');
      }
    },
    [notify]
  );

  const scopedUnits = useMemo(() => {
    if (!db) return [];
    if (currentUser?.role === 'vendor' && currentUser.vendorId) {
      return db.units.filter((u) => u.vendorId === currentUser.vendorId);
    }
    if (selectedVendorId === 'ALL') return db.units;
    return db.units.filter((u) => u.vendorId === selectedVendorId);
  }, [db, currentUser, selectedVendorId]);

  const scopedBatches = useMemo(() => {
    if (!db) return [];
    if (currentUser?.role === 'vendor' && currentUser.vendorId) {
      return db.batches.filter((b) => b.vendorId === currentUser.vendorId);
    }
    if (selectedVendorId === 'ALL') return db.batches;
    return db.batches.filter((b) => b.vendorId === selectedVendorId);
  }, [db, currentUser, selectedVendorId]);

  const handlePullGoogleSheets = useCallback(async () => {
    const currentDb = dbRef.current || db;
    if (!currentDb) return;
    const webhookUrl = currentDb.settings.webhookUrl || DEFAULT_WEBHOOK_URL;
    const googleToken = getGoogleAccessToken();

    setIsPullingSheets(true);
    try {
      const res = googleToken
        ? await pullGoogleSheetsDirect(currentDb.settings.spreadsheetId, googleToken)
        : await api.pullGoogleSheets(webhookUrl, currentDb.settings.spreadsheetId);
      const rows = Array.isArray(res.data) ? res.data : [];
      setSheetRows(rows);

      let updatedCount = 0;
      const latestDb = dbRef.current || currentDb;
      const nextUnits = latestDb.units.map((u) => {
        const uIdNorm = u.id.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
        const uNameNorm = u.nama.trim().toLowerCase().replace(/\s+/g, ' ');
        const matched = rows.find((r) => {
          const rIdNorm = String(r.ID_UNIT || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
          if (uIdNorm && rIdNorm && rIdNorm === uIdNorm) return true;
          if (u.noBnba > 0 && Number(r.NO_BNBA) === u.noBnba) return true;
          const rNameNorm = String(r.NAMA_PENERIMA || '').trim().toLowerCase().replace(/\s+/g, ' ');
          if (uNameNorm && rNameNorm && rNameNorm === uNameNorm) return true;
          return false;
        });
        if (!matched) return u;

        let changed = false;
        const nextUnit: Unit = { ...u };

        for (const slot of DOC_SLOTS) {
          const sheetVal = matched[slot.sheetHeader];
          const normalized = normalizeDriveImageUrl(sheetVal);
          if (
            normalized &&
            normalized !== nextUnit[slot.key] &&
            !String(nextUnit[slot.key] || '').startsWith('data:image/')
          ) {
            nextUnit[slot.key] = normalized;
            changed = true;
          }
        }

        const parsedProg = parseSheetProgressPercent(matched.PROGRES_PERSEN);
        if (parsedProg !== null && parsedProg > (nextUnit.progres || 0)) {
          nextUnit.progres = parsedProg;
          changed = true;
        }

        if (matched.FOLDER_GOOGLE_DRIVE && typeof matched.FOLDER_GOOGLE_DRIVE === 'string') {
          const folderUrl = matched.FOLDER_GOOGLE_DRIVE.trim();
          if (folderUrl && folderUrl !== nextUnit.folderDriveUrl) {
            nextUnit.folderDriveUrl = folderUrl;
            changed = true;
          }
        }

        if (matched.TANGGAL_UPDATE && typeof matched.TANGGAL_UPDATE === 'string') {
          nextUnit.tanggalUpdateSheet = matched.TANGGAL_UPDATE;
        }

        if (changed) updatedCount++;
        return nextUnit;
      });

      const syncTime = `${getTodayIndonesian()} ${new Date().toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      })}`;
      setLastSheetSync(syncTime);

      const nextSettings: AppSettings = {
        ...latestDb.settings,
        spreadsheetId: res.spreadsheetUrl || latestDb.settings.spreadsheetId || '',
        spreadsheetName: res.spreadsheetName || latestDb.settings.spreadsheetName || '',
      };

      if (updatedCount > 0 || res.spreadsheetUrl) {
        await persistState(
          { ...latestDb, settings: nextSettings, units: nextUnits },
          updatedCount > 0
            ? `Berhasil menarik ${rows.length} baris Google Sheet dan memperbarui ${updatedCount} unit!`
            : `Terhubung ke Google Sheet (${rows.length} baris). Data lokal sudah sinkron.`
        );
      } else {
        notify(`Terhubung ke Google Sheet (${rows.length} baris). Data lokal sudah sinkron.`, 'success');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menarik data dari Google Spreadsheet', 'error');
    } finally {
      setIsPullingSheets(false);
    }
  }, [db, notify, persistState]);

  const handleUploadSlotToGoogleSheet = async (
    unit: Unit,
    slotKey: DocSlotKey,
    dataUrl: string
  ): Promise<{ ok: boolean; sheetVerified: boolean; cancelled?: boolean; errorMessage?: string }> => {
    const initialDb = dbRef.current || db;
    if (!initialDb) return { ok: false, sheetVerified: false, errorMessage: 'Database belum dimuat.' };
    const vendorName = initialDb.vendors.find((v) => v.id === unit.vendorId)?.nama || '';
    const googleToken = getGoogleAccessToken();
    const slotMeta = DOC_SLOTS.find((s) => s.key === slotKey);
    const targetFolderId = initialDb.settings.targetDriveFolderId || DEFAULT_DRIVE_FOLDER_ID;
    const spreadsheetLabel =
      initialDb.settings.spreadsheetName || initialDb.settings.spreadsheetId || DEFAULT_SPREADSHEET_URL;

    if (googleToken) {
      const confirmed = await requestWorkspaceConfirmation({
        title: `Unggah Foto ${slotMeta?.label || slotKey} ke Google Drive & Sheet?`,
        description: `Foto untuk Unit #${unit.noBnba} (${unit.nama}) akan diunggah ke Google Drive dan link foto akan disimpan pada kolom ${slotMeta?.sheetHeader || slotKey} di Google Spreadsheet.`,
        targetDriveFolderId: targetFolderId,
        targetSpreadsheetLabel: spreadsheetLabel,
        affectedItems: [`#${unit.noBnba} ${unit.nama} — ${slotMeta?.label || slotKey} (${slotMeta?.sheetHeader || slotKey})`],
        confirmLabel: 'Kirim ke Drive & Sheet',
      });
      if (!confirmed) {
        return { ok: false, sheetVerified: false, cancelled: true };
      }
    }

    try {
      const res = googleToken
        ? await uploadSlotDirectToDriveAndSheet(
            {
              targetFolderId,
              spreadsheetId: initialDb.settings.spreadsheetId,
              unitId: unit.id,
              noBnba: unit.noBnba,
              slotKey,
              dataUrl,
              recipientName: unit.nama,
              desa: unit.desa,
              kecamatan: unit.kecamatan,
              vendorName,
              progressPercent: unit.progres,
              statusTagihan: unit.statusTagihan,
            },
            googleToken
          )
        : await api.uploadPhotoToGoogleSheet({
            webhookUrl: initialDb.settings.webhookUrl || DEFAULT_WEBHOOK_URL,
            targetFolderId,
            spreadsheetId: initialDb.settings.spreadsheetId,
            unitId: unit.id,
            noBnba: unit.noBnba,
            slotKey,
            dataUrl,
            recipientName: unit.nama,
            desa: unit.desa,
            kecamatan: unit.kecamatan,
            vendorName,
            progressPercent: unit.progres,
          });

      const resolvedPhotoUrl = res.directThumbnailUrl || res.fileUrl || '';
      const latestDb = dbRef.current || initialDb;
      const nextUnits = latestDb.units.map((u) => {
        if (u.id !== unit.id) return u;
        return {
          ...u,
          progres: Math.max(Number(u.progres) || 0, Number(unit.progres) || 0),
          koordinatGps: unit.koordinatGps || u.koordinatGps,
          [slotKey]: resolvedPhotoUrl || u[slotKey] || unit[slotKey],
          folderDriveUrl: res.folderUrl || u.folderDriveUrl,
          tanggalUpdateSheet: new Date().toISOString().slice(0, 10),
        };
      });
      await persistState({
        ...latestDb,
        settings: res.spreadsheetUrl
          ? { ...latestDb.settings, spreadsheetId: res.spreadsheetUrl }
          : latestDb.settings,
        units: nextUnits,
      });

      if (Array.isArray(res.latestSheetRows)) {
        setSheetRows(res.latestSheetRows);
        setLastSheetSync(
          `${getTodayIndonesian()} ${new Date().toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
          })}`
        );
      }

      if (res.sheetVerified === false || res.unverifiedCors) {
        const warnMsg =
          res.warning ||
          res.message ||
          'Foto masuk ke folder Drive, namun link belum tercatat di Google Sheet. Periksa/update Kode Apps Script.';
        notify(warnMsg, 'error');
        return { ok: true, sheetVerified: false, errorMessage: warnMsg };
      }

      notify('Foto tersimpan ke Google Drive & link terdaftar di Google Spreadsheet!', 'success');
      return { ok: true, sheetVerified: true };
    } catch (err) {
      const errDetail = err instanceof Error ? err.message : 'Network error';
      notify(
        `Foto tersimpan lokal, namun gagal kirim ke Google Drive/Sheet: ${errDetail}`,
        'error'
      );
      return { ok: false, sheetVerified: false, errorMessage: errDetail };
    }
  };

  const handleSyncLocalSlotsToGoogleSheet = async (
    unit: Unit,
    slotKeys: DocSlotKey[]
  ): Promise<{ okCount: number; sheetVerifiedCount: number; cancelled?: boolean; errorMessage?: string }> => {
    const initialDb = dbRef.current || db;
    if (!initialDb) return { okCount: 0, sheetVerifiedCount: 0, errorMessage: 'Database belum dimuat.' };
    const latestUnit = initialDb.units.find((u) => u.id === unit.id) || unit;
    const pendingEntries = slotKeys
      .map((slotKey) => {
        const val = latestUnit[slotKey];
        const meta = DOC_SLOTS.find((s) => s.key === slotKey);
        return { slotKey, val, meta };
      })
      .filter((item): item is { slotKey: DocSlotKey; val: string; meta: (typeof DOC_SLOTS)[number] | undefined } =>
        typeof item.val === 'string' && item.val.startsWith('data:image/')
      );

    if (pendingEntries.length === 0) {
      return { okCount: 0, sheetVerifiedCount: 0 };
    }

    const googleToken = getGoogleAccessToken();
    const targetFolderId = initialDb.settings.targetDriveFolderId || DEFAULT_DRIVE_FOLDER_ID;
    const spreadsheetLabel =
      initialDb.settings.spreadsheetName || initialDb.settings.spreadsheetId || DEFAULT_SPREADSHEET_URL;
    const vendorName = initialDb.vendors.find((v) => v.id === latestUnit.vendorId)?.nama || '';

    if (googleToken) {
      const confirmed = await requestWorkspaceConfirmation({
        title: `Kirim ${pendingEntries.length} Foto ke Google Drive & Sheet?`,
        description: `Aplikasi akan mengunggah ${pendingEntries.length} foto dokumentasi untuk Unit #${latestUnit.noBnba} (${latestUnit.nama}) ke Google Drive dan memperbarui link foto di Google Spreadsheet.`,
        targetDriveFolderId: targetFolderId,
        targetSpreadsheetLabel: spreadsheetLabel,
        affectedItems: pendingEntries.map(
          (e) => `${e.meta?.label || e.slotKey} → kolom ${e.meta?.sheetHeader || e.slotKey}`
        ),
        confirmLabel: `Kirim ${pendingEntries.length} Foto`,
      });
      if (!confirmed) {
        return { okCount: 0, sheetVerifiedCount: 0, cancelled: true };
      }

      let uploadedCount = 0;
      let latestFolderUrl = latestUnit.folderDriveUrl || '';
      const slotUpdates: Array<{ slotKey: DocSlotKey; value: string }> = [];
      let lastErr: string | undefined;

      for (const entry of pendingEntries) {
        try {
          const driveRes = await uploadPhotoToDriveDirect(
            {
              targetFolderId,
              unitId: latestUnit.id,
              recipientName: latestUnit.nama,
              desa: latestUnit.desa,
              slotKey: entry.slotKey,
              dataUrl: entry.val,
            },
            googleToken
          );
          uploadedCount++;
          latestFolderUrl = driveRes.folderUrl || latestFolderUrl;
          slotUpdates.push({
            slotKey: entry.slotKey,
            value: driveRes.directThumbnailUrl || driveRes.fileUrl,
          });
        } catch (err) {
          lastErr = err instanceof Error ? err.message : 'Gagal upload foto ke Drive';
        }
      }

      if (slotUpdates.length === 0) {
        return {
          okCount: 0,
          sheetVerifiedCount: 0,
          errorMessage: lastErr || 'Gagal mengunggah foto ke Google Drive.',
        };
      }

      try {
        const sheetRes = await upsertUnitInGoogleSheetDirect(
          {
            spreadsheetId: initialDb.settings.spreadsheetId,
            unitId: latestUnit.id,
            noBnba: latestUnit.noBnba,
            recipientName: latestUnit.nama,
            desa: latestUnit.desa,
            kecamatan: latestUnit.kecamatan,
            vendorName,
            progressPercent: latestUnit.progres,
            statusTagihan: latestUnit.statusTagihan,
            folderDriveUrl: latestFolderUrl,
            slotUpdates,
          },
          googleToken
        );

        const latestDb = dbRef.current || initialDb;
        const nextUnits = latestDb.units.map((u) => {
          if (u.id !== latestUnit.id) return u;
          const updatedCopy: Unit = {
            ...u,
            folderDriveUrl: latestFolderUrl || u.folderDriveUrl,
            tanggalUpdateSheet: new Date().toISOString().slice(0, 10),
          };
          for (const su of slotUpdates) {
            updatedCopy[su.slotKey] = su.value;
          }
          return updatedCopy;
        });

        await persistState({
          ...latestDb,
          settings: {
            ...latestDb.settings,
            spreadsheetId: sheetRes.spreadsheetUrl || latestDb.settings.spreadsheetId,
            spreadsheetName: sheetRes.spreadsheetName || latestDb.settings.spreadsheetName,
          },
          units: nextUnits,
        });

        setSheetRows(sheetRes.latestSheetRows);
        setLastSheetSync(
          `${getTodayIndonesian()} ${new Date().toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
          })}`
        );

        return {
          okCount: uploadedCount,
          sheetVerifiedCount: uploadedCount,
          errorMessage: lastErr,
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal menulis link ke Google Spreadsheet';
        return {
          okCount: uploadedCount,
          sheetVerifiedCount: 0,
          errorMessage: msg,
        };
      }
    }

    // Fallback: Apps Script path (one by one)
    let okCount = 0;
    let sheetVerifiedCount = 0;
    let lastErr: string | undefined;
    for (const entry of pendingEntries) {
      const curUnit = (dbRef.current || initialDb).units.find((u) => u.id === latestUnit.id) || latestUnit;
      const res = await handleUploadSlotToGoogleSheet(curUnit, entry.slotKey, entry.val);
      if (res.ok) {
        okCount++;
        if (res.sheetVerified) sheetVerifiedCount++;
        else if (res.errorMessage) lastErr = res.errorMessage;
      } else if (res.errorMessage) {
        lastErr = res.errorMessage;
      }
    }
    return { okCount, sheetVerifiedCount, errorMessage: lastErr };
  };

  const buildUnitSyncPayload = (currentDb: DatabaseState, unit: Unit) => {
    const vendorName = currentDb.vendors.find((v) => v.id === unit.vendorId)?.nama || '';
    const photos: Record<string, string> = {};
    for (const slot of DOC_SLOTS) {
      const val = unit[slot.key];
      if (typeof val === 'string' && /^https?:\/\//i.test(val.trim())) {
        photos[slot.key] = val.trim();
      }
    }
    return {
      webhookUrl: currentDb.settings.webhookUrl || DEFAULT_WEBHOOK_URL,
      spreadsheetId: currentDb.settings.spreadsheetId,
      unitId: unit.id,
      noBnba: unit.noBnba,
      recipientName: unit.nama,
      desa: unit.desa,
      kecamatan: unit.kecamatan,
      vendorName,
      progressPercent: unit.progres,
      statusTagihan: unit.statusTagihan,
      perubahanDenah: unit.perubahanDenah,
      keteranganDenah: unit.keteranganDenah,
      folderDriveUrl: unit.folderDriveUrl,
      photos,
    };
  };

  const uploadPendingLocalPhotosDirectForUnit = async (
    currentDb: DatabaseState,
    unit: Unit,
    googleToken: string
  ): Promise<Unit> => {
    const targetFolderId = currentDb.settings.targetDriveFolderId || DEFAULT_DRIVE_FOLDER_ID;
    let updatedUnit: Unit = { ...unit };
    for (const slot of DOC_SLOTS) {
      const val = updatedUnit[slot.key];
      if (typeof val === 'string' && val.startsWith('data:image/')) {
        const driveRes = await uploadPhotoToDriveDirect(
          {
            targetFolderId,
            unitId: updatedUnit.id,
            recipientName: updatedUnit.nama,
            desa: updatedUnit.desa,
            slotKey: slot.key,
            dataUrl: val,
          },
          googleToken
        );
        updatedUnit = {
          ...updatedUnit,
          [slot.key]: driveRes.directThumbnailUrl || driveRes.fileUrl,
          folderDriveUrl: driveRes.folderUrl || updatedUnit.folderDriveUrl,
        };
      }
    }
    return updatedUnit;
  };

  const uploadPendingLocalPhotosForUnit = async (unit: Unit): Promise<Unit> => {
    let latestUnit = unit;
    for (const slot of DOC_SLOTS) {
      const val = latestUnit[slot.key];
      if (typeof val === 'string' && val.startsWith('data:image/')) {
        const res = await handleUploadSlotToGoogleSheet(latestUnit, slot.key, val);
        if (res.ok) {
          const refreshed = (dbRef.current || db)?.units.find((u) => u.id === latestUnit.id);
          if (refreshed) latestUnit = refreshed;
        }
      }
    }
    return latestUnit;
  };

  const handleSyncSingleUnitToSheet = async (unit: Unit) => {
    const currentDb = dbRef.current || db;
    if (!currentDb) return;
    const googleToken = getGoogleAccessToken();

    if (googleToken) {
      const pendingCount = DOC_SLOTS.filter((s) => {
        const val = unit[s.key];
        return typeof val === 'string' && val.startsWith('data:image/');
      }).length;

      const confirmed = await requestWorkspaceConfirmation({
        title: `Sinkronkan Unit #${unit.noBnba} ke Google Spreadsheet?`,
        description:
          pendingCount > 0
            ? `Akan mengunggah ${pendingCount} foto lokal ke Google Drive dan memperbarui baris data Unit #${unit.noBnba} (${unit.nama}) di Google Spreadsheet.`
            : `Akan memperbarui data progres (${unit.progres}%), status tagihan, dan link foto untuk Unit #${unit.noBnba} (${unit.nama}) di Google Spreadsheet.`,
        targetDriveFolderId:
          pendingCount > 0 ? currentDb.settings.targetDriveFolderId || DEFAULT_DRIVE_FOLDER_ID : undefined,
        targetSpreadsheetLabel:
          currentDb.settings.spreadsheetName || currentDb.settings.spreadsheetId || DEFAULT_SPREADSHEET_URL,
        affectedItems: [
          `#${unit.noBnba} ${unit.nama} (${unit.desa}) · Progres ${unit.progres}%`,
          ...(pendingCount > 0 ? [`${pendingCount} foto lokal akan diunggah ke Drive`] : []),
        ],
        confirmLabel: 'Sinkronkan Unit',
      });
      if (!confirmed) {
        notify('Sinkronisasi unit ke Google Sheet dibatalkan.', 'info');
        return;
      }

      try {
        const syncedUnit = await uploadPendingLocalPhotosDirectForUnit(currentDb, unit, googleToken);
        const latestDb = dbRef.current || currentDb;
        const sheetRes = await syncUnitDirectToSheet(buildUnitSyncPayload(latestDb, syncedUnit), googleToken);
        const nextUnits = latestDb.units.map((u) => (u.id === syncedUnit.id ? syncedUnit : u));
        await persistState({
          ...latestDb,
          settings: sheetRes.spreadsheetUrl
            ? { ...latestDb.settings, spreadsheetId: sheetRes.spreadsheetUrl }
            : latestDb.settings,
          units: nextUnits,
        });
        if (Array.isArray(sheetRes.latestSheetRows)) {
          setSheetRows(sheetRes.latestSheetRows);
          setLastSheetSync(
            `${getTodayIndonesian()} ${new Date().toLocaleTimeString('id-ID', {
              hour: '2-digit',
              minute: '2-digit',
            })}`
          );
        }
        notify(`Unit #${syncedUnit.noBnba} (${syncedUnit.nama}) berhasil disinkronkan ke Google Spreadsheet.`, 'success');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Gagal sinkron ke Google Sheet', 'error');
      }
      return;
    }

    try {
      const syncedUnit = await uploadPendingLocalPhotosForUnit(unit);
      const latestDb = dbRef.current || currentDb;
      await api.syncUnitToGoogleSheet(buildUnitSyncPayload(latestDb, syncedUnit));
      notify(`Unit #${syncedUnit.noBnba} (${syncedUnit.nama}) berhasil disinkronkan ke Google Spreadsheet.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal sinkron ke Google Sheet', 'error');
    }
  };

  const handlePushUnitsToSheets = async (targetUnits: Unit[]) => {
    const currentDb = dbRef.current || db;
    if (!currentDb || targetUnits.length === 0) return;
    const googleToken = getGoogleAccessToken();

    if (googleToken) {
      const pendingPhotosTotal = targetUnits.reduce(
        (sum, u) =>
          sum +
          DOC_SLOTS.filter((s) => typeof u[s.key] === 'string' && String(u[s.key]).startsWith('data:image/'))
            .length,
        0
      );

      const confirmed = await requestWorkspaceConfirmation({
        title: `Dorong ${targetUnits.length} Unit Lokal ke Google Spreadsheet?`,
        description: `Tindakan ini akan memperbarui baris data ${targetUnits.length} unit aktif di Google Spreadsheet${
          pendingPhotosTotal > 0 ? ` sekaligus mengunggah ${pendingPhotosTotal} foto lokal ke Google Drive` : ''
        }.`,
        targetDriveFolderId:
          pendingPhotosTotal > 0
            ? currentDb.settings.targetDriveFolderId || DEFAULT_DRIVE_FOLDER_ID
            : undefined,
        targetSpreadsheetLabel:
          currentDb.settings.spreadsheetName || currentDb.settings.spreadsheetId || DEFAULT_SPREADSHEET_URL,
        affectedItems: targetUnits.map(
          (u) => `#${u.noBnba} ${u.nama} (${u.desa}) · ${u.progres}% · ${u.statusTagihan}`
        ),
        confirmLabel: `Perbarui ${targetUnits.length} Unit di Sheet`,
      });
      if (!confirmed) {
        notify('Sinkronisasi massal ke Google Sheet dibatalkan.', 'info');
        return;
      }

      let ok = 0;
      let failed = 0;
      let latestUnitsMap = new Map((dbRef.current || currentDb).units.map((u) => [u.id, u]));
      let latestSheetRowsResult: GoogleSheetRow[] | undefined;

      for (const u of targetUnits) {
        try {
          const syncedUnit = await uploadPendingLocalPhotosDirectForUnit(currentDb, u, googleToken);
          const latestDb = dbRef.current || currentDb;
          const res = await syncUnitDirectToSheet(buildUnitSyncPayload(latestDb, syncedUnit), googleToken);
          latestUnitsMap.set(syncedUnit.id, syncedUnit);
          if (Array.isArray(res.latestSheetRows)) {
            latestSheetRowsResult = res.latestSheetRows;
          }
          ok++;
        } catch {
          failed++;
        }
      }

      const finalDb = dbRef.current || currentDb;
      await persistState({
        ...finalDb,
        units: finalDb.units.map((u) => latestUnitsMap.get(u.id) || u),
      });
      if (latestSheetRowsResult) {
        setSheetRows(latestSheetRowsResult);
        setLastSheetSync(
          `${getTodayIndonesian()} ${new Date().toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
          })}`
        );
      }

      notify(
        failed > 0
          ? `Sinkronisasi selesai: ${ok}/${targetUnits.length} unit berhasil, ${failed} unit gagal.`
          : `Berhasil menyinkronkan ${ok}/${targetUnits.length} unit ke Google Spreadsheet.`,
        failed > 0 && ok === 0 ? 'error' : 'success'
      );
      return;
    }

    let ok = 0;
    let failed = 0;
    for (const u of targetUnits) {
      try {
        const syncedUnit = await uploadPendingLocalPhotosForUnit(u);
        const latestDb = dbRef.current || currentDb;
        await api.syncUnitToGoogleSheet(buildUnitSyncPayload(latestDb, syncedUnit));
        ok++;
      } catch {
        failed++;
      }
    }
    notify(
      failed > 0
        ? `Sinkronisasi selesai: ${ok}/${targetUnits.length} unit berhasil, ${failed} unit gagal.`
        : `Berhasil menyinkronkan ${ok}/${targetUnits.length} unit ke Google Spreadsheet.`,
      failed > 0 && ok === 0 ? 'error' : 'success'
    );
  };

  const handleUpdateUnit = async (updated: Unit, msg?: string) => {
    const currentDb = dbRef.current || db;
    if (!currentDb) return;
    const nextUnits = currentDb.units.map((u) => (u.id === updated.id ? updated : u));
    await persistState({ ...currentDb, units: nextUnits }, msg);
  };

  const handleSaveUnitModal = async (saved: Unit, isNew: boolean, syncToSheet: boolean) => {
    if (!db) return;
    const nextUnits = isNew
      ? [...db.units, saved]
      : db.units.map((u) => (u.id === saved.id ? saved : u));
    await persistState({ ...db, units: nextUnits }, `Data unit #${saved.noBnba} ${saved.nama} disimpan`);
    if (syncToSheet) {
      await handleSyncSingleUnitToSheet(saved);
    }
  };

  const handleQuickSetProgress = async (unitId: string, progres: number) => {
    if (!db) return;
    const target = db.units.find((u) => u.id === unitId);
    if (!target) return;
    const updated: Unit = { ...target, progres };
    const nextUnits = db.units.map((u) => (u.id === unitId ? updated : u));
    await persistState(
      { ...db, units: nextUnits },
      `Progres #${target.noBnba} ${target.nama} diubah ke ${progres}%`
    );
  };

  const handleQuickDemo100 = async () => {
    if (!db) return;
    let count = 0;
    const nextUnits = db.units.map((u) => {
      if (
        !u.batal &&
        (selectedVendorId === 'ALL' || u.vendorId === selectedVendorId) &&
        u.progres < 100 &&
        count < 12
      ) {
        count++;
        return { ...u, progres: 100 };
      }
      return u;
    });
    if (count === 0) {
      notify('Semua unit aktif pada vendor ini sudah mencapai 100%.', 'info');
      return;
    }
    await persistState({ ...db, units: nextUnits }, `Simulasi: ${count} unit diatur ke progres 100% siap tagih.`);
  };

  const handleCreateBatch = async (batch: Batch) => {
    if (!db) return;
    const idSet = new Set(batch.unitIds);
    const nextUnits = db.units.map((u) =>
      idSet.has(u.id) ? { ...u, batchId: batch.id, statusTagihan: 'DIAJUKAN' as const } : u
    );
    await persistState(
      { ...db, batches: [batch, ...db.batches], units: nextUnits },
      `Batch ${batch.namaBatch} (${batch.jumlahUnit} unit) berhasil diterbitkan!`
    );
  };

  const handleUpdateBatchStatus = async (batchId: string, status: Batch['status']) => {
    if (!db) return;
    const target = db.batches.find((b) => b.id === batchId);
    if (!target) return;
    const idSet = new Set(target.unitIds);
    const unitStatus = status === 'CAIR' ? ('CAIR' as const) : ('DIAJUKAN' as const);
    const nextBatches = db.batches.map((b) => (b.id === batchId ? { ...b, status } : b));
    const nextUnits = db.units.map((u) => (idSet.has(u.id) ? { ...u, statusTagihan: unitStatus } : u));
    await persistState({ ...db, batches: nextBatches, units: nextUnits }, `Status batch diperbarui ke ${status}.`);
  };

  const handleUpdateBatch = async (updated: Batch) => {
    if (!db) return;
    const nextBatches = db.batches.map((b) => (b.id === updated.id ? updated : b));
    await persistState(
      { ...db, batches: nextBatches },
      `Nomor dan tanggal surat untuk ${updated.namaBatch} berhasil diperbarui.`
    );
  };

  const handleDeleteBatch = async (batchId: string) => {
    if (!db) return;
    const target = db.batches.find((b) => b.id === batchId);
    if (!target) return;
    const idSet = new Set(target.unitIds);
    const nextBatches = db.batches.filter((b) => b.id !== batchId);
    const nextUnits = db.units.map((u) =>
      idSet.has(u.id) ? { ...u, batchId: null, statusTagihan: 'BELUM_DITAGIHKAN' as const } : u
    );
    await persistState({ ...db, batches: nextBatches, units: nextUnits }, 'Batch dihapus & unit kembali siap tagih.');
  };

  const handleSaveVendor = async (vendor: Vendor, isNew: boolean) => {
    if (!db) return;
    const nextVendors = isNew
      ? [...db.vendors, vendor]
      : db.vendors.map((v) => (v.id === vendor.id ? vendor : v));
    await persistState({ ...db, vendors: nextVendors }, `Profil ${vendor.nama} berhasil disimpan.`);
  };

  const handleSaveRabItems = async (items: RabItem[]) => {
    if (!db) return;
    const nextSettings: AppSettings = { ...db.settings, itemRab: items };
    await persistState({ ...db, settings: nextSettings }, 'Bobot Master RAB berhasil diperbarui.');
  };

  const handleSaveSheetsConfig = async (cfg: {
    webhookUrl: string;
    targetDriveFolderId: string;
    spreadsheetUrl?: string;
  }) => {
    if (!db) return;
    const nextSettings: AppSettings = {
      ...db.settings,
      webhookUrl: cfg.webhookUrl,
      targetDriveFolderId: cfg.targetDriveFolderId,
      spreadsheetId: cfg.spreadsheetUrl || db.settings.spreadsheetId || '',
    };
    await persistState({ ...db, settings: nextSettings }, 'Pengaturan Google Drive & Sheets disimpan.');
  };

  const handleBulkImportLines = async (vendorId: string, text: string) => {
    if (!db) return;
    const lines = text
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    let maxBnba = db.units.reduce((m, u) => Math.max(m, u.noBnba || 0), 0);
    const added: Unit[] = lines.map((line, i) => {
      const [nama, rt, desa, kecamatan, nik] = line.split('|').map((s) => (s || '').trim());
      maxBnba += 1;
      return {
        id: `unit-${Date.now().toString(36)}-${i}`,
        vendorId,
        noBnba: maxBnba,
        noInsitu: String(maxBnba).padStart(2, '0'),
        nama: nama || `Penerima #${maxBnba}`,
        nik: nik || '',
        noKk: '',
        rt: rt || '001',
        desa: desa || 'Marapokot',
        kecamatan: kecamatan || 'Aesesa',
        kabupaten: 'Kabupaten Nagekeo',
        provinsi: 'Nusa Tenggara Timur',
        progres: 0,
        check0: true,
        check50: [false, false, false, false],
        check100: [false, false, false, false, false, false],
        foto0: '',
        foto50: '',
        foto100_1: '',
        foto100_2: '',
        foto100_3: '',
        statusTagihan: 'BELUM_DITAGIHKAN',
      };
    });
    await persistState({ ...db, units: [...db.units, ...added] }, `Menambahkan ${added.length} penerima BNBA baru.`);
  };

  const navItems: Array<{ id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'dashboard', label: 'Dashboard Progres', icon: LayoutDashboard },
    { id: 'units', label: 'Daftar BNBA', icon: Home },
    { id: 'sheets', label: 'Google Sheets & Drive', icon: FileSpreadsheet },
    { id: 'batches', label: 'Pencairan Batch', icon: CreditCard },
    { id: 'print', label: 'Pusat Cetak PDF', icon: Printer },
    { id: 'vendors', label: 'Profil Vendor', icon: Building2 },
    { id: 'security', label: 'Cyber Security & AI', icon: ShieldCheck },
  ];

  const pageMeta: Record<ActiveTab, { title: string; breadcrumb: string }> = {
    dashboard: { title: 'Dashboard Pemantauan Progres Wilayah', breadcrumb: 'SIM-HUNTARA NTT / Dashboard' },
    units: { title: 'Daftar Penerima Manfaat (BNBA)', breadcrumb: 'SIM-HUNTARA NTT / Daftar BNBA' },
    sheets: { title: 'Sinkronisasi Google Spreadsheet & Drive', breadcrumb: 'SIM-HUNTARA NTT / Google Sheets' },
    batches: { title: 'Pengajuan Pencairan Dana Termin', breadcrumb: 'SIM-HUNTARA NTT / Pencairan Batch' },
    print: { title: 'Pusat Dokumen & Cetak Resmi A4', breadcrumb: 'SIM-HUNTARA NTT / Pusat Cetak' },
    vendors: { title: 'Profil Kontraktor & Master RAB', breadcrumb: 'SIM-HUNTARA NTT / Profil Vendor' },
    security: { title: 'Pusat Cyber Security & Analisis Keamanan AI', breadcrumb: 'SIM-HUNTARA NTT / Cyber Security' },
  };

  const visibleNavItems = useMemo(
    () =>
      isFieldMode
        ? navItems.filter((item) => item.id === 'units' || item.id === 'sheets')
        : navItems,
    [isFieldMode]
  );

  if (!sessionToken || !currentUser) {
    return (
      <>
        <LoginView
          onLoginSuccess={handleLoginSuccess}
          onLogSecurityEvent={logSecurityEvent}
          blockedAttempts={blockedAttempts}
          securityConfig={securityConfig}
        />
        <OfflineIndicator />
        {toast && (
          <div
            className={`no-print fixed bottom-5 right-5 z-50 max-w-md px-4 py-3 rounded-xl border shadow-lg flex items-center gap-2.5 text-xs font-semibold ${
              toast.type === 'success'
                ? 'bg-emerald-900 text-white border-emerald-700'
                : toast.type === 'error'
                  ? 'bg-red-900 text-white border-red-700'
                  : 'bg-slate-900 text-white border-slate-700'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toast.message}</span>
          </div>
        )}
      </>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-sm w-full text-center space-y-3">
          <RefreshCw className="w-6 h-6 text-orange-600 animate-spin mx-auto" />
          <div className="text-sm font-semibold text-slate-900">Memuat Database SIM-HUNTARA NTT...</div>
        </div>
      </div>
    );
  }

  if (loadError || !db) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-red-200 rounded-xl p-8 max-w-md w-full text-center space-y-4">
          <div className="text-sm font-bold text-red-700">Gagal Memuat Aplikasi</div>
          <p className="text-xs text-slate-600">{loadError || 'Database tidak tersedia'}</p>
          <button
            type="button"
            onClick={() => void handleLogout('Kembali ke halaman login.')}
            className="px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            Kembali ke Login
          </button>
        </div>
      </div>
    );
  }

  const activeQuickPhotoUnit = quickPhotoUnitId ? db.units.find((u) => u.id === quickPhotoUnitId) || null : null;
  const maxBnba = db.units.reduce((m, u) => Math.max(m, u.noBnba || 0), 0);

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Sidebar Desktop */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-slate-900 text-slate-100 border-r border-slate-800">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-800">
          <img src="/assets/logo-bnpb.png" alt="BNPB" className="w-8 h-8 object-contain shrink-0" />
          <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap">
            SIM-HUNTARA NTT
          </span>
        </div>

        <div className="p-4 border-b border-slate-800">
          <label className="block text-[11px] font-medium text-slate-400 mb-1.5">Kontraktor Pelaksana</label>
          <select
            value={currentUser?.role === 'vendor' ? currentUser.vendorId : selectedVendorId}
            disabled={currentUser?.role === 'vendor'}
            onChange={(e) => {
              setSelectedVendorId(e.target.value);
              if (e.target.value !== 'ALL') {
                setPrintConfig((p) => ({ ...p, vendorId: e.target.value }));
              }
            }}
            className="w-full px-2.5 py-2 text-xs font-medium bg-slate-800 text-white border border-slate-700 rounded-lg focus:outline-none disabled:opacity-70"
          >
            {currentUser?.role !== 'vendor' && <option value="ALL">Semua Kontraktor</option>}
            {db.vendors.map((v) => (
              <option key={v.id} value={v.id}>
                {v.nama}
              </option>
            ))}
          </select>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-orange-600 text-white font-semibold'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-2">
          <PWAInstallButton variant="sidebar" />
          <button
            type="button"
            onClick={() => setShowAuthModal(true)}
            className="w-full flex items-center gap-3 px-3 py-2 text-left rounded-lg bg-slate-800/70 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <div className="w-8 h-8 rounded-lg bg-slate-700 flex items-center justify-center text-xs font-bold text-white shrink-0">
              {currentUser?.nama?.charAt(0) || 'A'}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-white truncate">{currentUser?.nama || 'Admin'}</div>
              <div className="text-[11px] text-slate-400 truncate">{currentUser?.perusahaan}</div>
            </div>
            <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-red-300 bg-red-950/40 hover:bg-red-900/50 border border-red-800/40 rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Kunci / Keluar</span>
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-900/60 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-72 h-full bg-slate-900 text-white p-4 flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <span className="font-display font-bold text-base">SIM-HUNTARA NTT</span>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-1.5 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="space-y-1 flex-1 overflow-y-auto">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg ${
                      activeTab === item.id ? 'bg-orange-600 text-white' : 'text-slate-300'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
              <div className="pt-3 mt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    const next = !isFieldMode;
                    setFieldModeOverride(next);
                    if (next && activeTab !== 'units' && activeTab !== 'sheets') {
                      setActiveTab('units');
                    }
                    setMobileMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold text-orange-300 bg-slate-800/80 hover:bg-slate-800 rounded-lg"
                >
                  <Smartphone className="w-4 h-4 shrink-0" />
                  <span>{isFieldMode ? 'Buka Mode Lengkap (Kantor)' : 'Aktifkan Mode Lapangan HP'}</span>
                </button>
              </div>
            </nav>
            <div className="pt-3 border-t border-slate-800 space-y-2">
              <PWAInstallButton variant="sidebar" />
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShowAuthModal(true);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-left rounded-lg bg-slate-800/80 text-slate-200"
              >
                <User className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="truncate font-semibold">{currentUser?.nama}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-red-300 bg-red-950/40 border border-red-800/40 rounded-lg"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Kunci / Keluar</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="no-print sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-lg shrink-0"
              aria-label="Buka menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-slate-500 truncate flex items-center gap-1.5">
                <span className="truncate">{pageMeta[activeTab].breadcrumb}</span>
                {isFieldMode && (
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-orange-100 text-orange-800 font-semibold text-[10px] shrink-0">
                    Mode Lapangan
                  </span>
                )}
              </div>
              <div className="text-sm sm:text-base font-bold text-slate-900 truncate">
                {pageMeta[activeTab].title}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="compact" />
            <button
              type="button"
              onClick={handlePullGoogleSheets}
              disabled={isPullingSheets}
              className={`${
                isFieldMode ? 'inline-flex' : 'hidden sm:inline-flex'
              } items-center gap-1.5 px-2.5 sm:px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isPullingSheets ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Tarik Google Sheet</span>
              <span className="sm:hidden">Tarik Sheet</span>
            </button>
            {!isFieldMode && (
              <button
                type="button"
                onClick={() => setActiveTab('batches')}
                className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs font-semibold text-white bg-orange-600 rounded-lg hover:bg-orange-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Ajukan Pencairan</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleLogout()}
              title="Kunci sesi dan keluar"
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-red-50 hover:text-red-700 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </header>

        <main className={`flex-1 p-3 sm:p-6 max-w-[1440px] w-full mx-auto ${isFieldMode ? 'pb-20 lg:pb-6' : ''}`}>
          {activeTab === 'dashboard' && (
            <DashboardView
              units={scopedUnits}
              batches={scopedBatches}
              vendors={db.vendors}
              selectedVendorId={selectedVendorId}
              webhookUrl={db.settings.webhookUrl}
              lastSheetSync={lastSheetSync}
              isPullingSheets={isPullingSheets}
              onPullSheets={handlePullGoogleSheets}
              onSwitchTab={setActiveTab}
              onFilterByDesa={(kec, desa) => {
                setUnitsInitKec(kec);
                setUnitsInitDesa(desa);
                setActiveTab('units');
              }}
              onQuickDemo100={handleQuickDemo100}
            />
          )}

          {activeTab === 'units' && (
            <UnitsView
              units={scopedUnits}
              vendors={db.vendors}
              selectedVendorId={selectedVendorId}
              initialFilterKecamatan={unitsInitKec}
              initialFilterDesa={unitsInitDesa}
              maskSensitiveNik={securityConfig.maskSensitiveNik}
              fieldMode={isFieldMode}
              onOpenQuickPhoto={(id) => setQuickPhotoUnitId(id)}
              onOpenEditUnit={(u) => setEditingUnit({ open: true, unit: u })}
              onQuickSetProgress={handleQuickSetProgress}
              onSyncSingleUnitToSheet={handleSyncSingleUnitToSheet}
              onPrintSingleUnit={(unitId) => {
                setPrintConfig((p) => ({
                  ...p,
                  mode: 'UNIT',
                  singleUnitId: unitId,
                  docType: 'DOKUMENTASI',
                }));
                setActiveTab('print');
              }}
              onBulkImportLines={handleBulkImportLines}
            />
          )}

          {activeTab === 'sheets' && (
            <GoogleSheetsView
              webhookUrl={db.settings.webhookUrl}
              targetDriveFolderId={db.settings.targetDriveFolderId || DEFAULT_DRIVE_FOLDER_ID}
              spreadsheetUrl={db.settings.spreadsheetId}
              sheetRows={sheetRows}
              units={scopedUnits}
              lastSheetSync={lastSheetSync}
              isPulling={isPullingSheets}
              googleUser={googleUser}
              googleConnected={googleConnected}
              isGoogleSigningIn={isGoogleSigningIn}
              googleAuthError={googleAuthError}
              onGoogleSignIn={handleGoogleSignIn}
              onGoogleSignOut={handleGoogleSignOut}
              onSaveConfig={handleSaveSheetsConfig}
              onPullFromSheets={handlePullGoogleSheets}
              onPushUnitsToSheets={handlePushUnitsToSheets}
              onNotify={notify}
            />
          )}

          {activeTab === 'batches' && (
            <BatchesView
              units={scopedUnits}
              batches={scopedBatches}
              vendors={db.vendors}
              selectedVendorId={selectedVendorId}
              settings={db.settings}
              onCreateBatch={handleCreateBatch}
              onUpdateBatchStatus={handleUpdateBatchStatus}
              onUpdateBatch={handleUpdateBatch}
              onDeleteBatch={handleDeleteBatch}
              onOpenPrintForBatch={(batchId) => {
                setPrintConfig((p) => ({
                  ...p,
                  mode: 'BATCH',
                  batchId,
                  docType: 'FULL_PACKAGE',
                }));
                setActiveTab('print');
              }}
              onNotify={notify}
            />
          )}

          {activeTab === 'print' && (
            <PrintCenterView
              units={db.units}
              batches={db.batches}
              vendors={db.vendors}
              settings={db.settings}
              printConfig={printConfig}
              onUpdateConfig={(partial) => setPrintConfig((prev) => ({ ...prev, ...partial }))}
            />
          )}

          {activeTab === 'vendors' && (
            <VendorsView
              vendors={db.vendors}
              settings={db.settings}
              onSaveVendor={handleSaveVendor}
              onSaveRabItems={handleSaveRabItems}
              onNotify={notify}
            />
          )}

          {activeTab === 'security' && (
            <SecurityCenterView
              units={scopedUnits}
              vendors={db.vendors}
              batches={scopedBatches}
              securityConfig={securityConfig}
              blockedAttempts={blockedAttempts}
              securityEvents={securityEvents}
              onUpdateSecurityConfig={updateSecurityConfig}
              onClearSecurityEvents={() => setSecurityEvents([])}
              onLogSecurityEvent={logSecurityEvent}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      {activeQuickPhotoUnit && (
        <QuickPhotoModal
          unit={activeQuickPhotoUnit}
          onClose={() => setQuickPhotoUnitId(null)}
          onUpdateUnit={handleUpdateUnit}
          onUploadSlotToGoogleSheet={handleUploadSlotToGoogleSheet}
          onSyncLocalSlotsToGoogleSheet={handleSyncLocalSlotsToGoogleSheet}
          googleUser={googleUser}
          googleConnected={googleConnected}
          isGoogleSigningIn={isGoogleSigningIn}
          googleAuthError={googleAuthError}
          onGoogleSignIn={handleGoogleSignIn}
          onOpenSheetsSettings={() => {
            setQuickPhotoUnitId(null);
            setActiveTab('sheets');
          }}
          onNotify={notify}
        />
      )}

      {editingUnit.open && (
        <UnitModal
          unit={editingUnit.unit}
          vendors={db.vendors}
          defaultVendorId={selectedVendorId === 'ALL' ? db.vendors[0]?.id : selectedVendorId}
          settings={db.settings}
          nextBnbaNumber={maxBnba + 1}
          onClose={() => setEditingUnit({ open: false, unit: null })}
          onSave={handleSaveUnitModal}
        />
      )}

      {showAuthModal && (
        <AuthModal
          currentUser={currentUser}
          onLoginSuccess={handleLoginSuccess}
          onLogout={() => void handleLogout()}
          onClose={() => setShowAuthModal(false)}
        />
      )}

      {workspaceConfirm && (
        <WorkspaceConfirmModal
          request={workspaceConfirm.request}
          onConfirm={() => {
            const { resolve } = workspaceConfirm;
            setWorkspaceConfirm(null);
            resolve(true);
          }}
          onCancel={() => {
            const { resolve } = workspaceConfirm;
            setWorkspaceConfirm(null);
            resolve(false);
          }}
        />
      )}

      {/* Mobile Field Mode Bottom Bar */}
      {isFieldMode && (
        <nav className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 grid grid-cols-3 h-16 px-1">
          <button
            type="button"
            onClick={() => setActiveTab('units')}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer ${
              activeTab === 'units' ? 'text-orange-600' : 'text-slate-600'
            }`}
          >
            <Home className="w-4 h-4" />
            <span>BNBA &amp; Foto</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('sheets')}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer ${
              activeTab === 'sheets' ? 'text-orange-600' : 'text-slate-600'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Google Sheet</span>
          </button>
          <button
            type="button"
            onClick={() => setFieldModeOverride(false)}
            className="flex flex-col items-center justify-center gap-1 text-[11px] font-semibold text-slate-600 cursor-pointer"
          >
            <LayoutDashboard className="w-4 h-4" />
            <span>Mode Lengkap</span>
          </button>
        </nav>
      )}

      <OfflineIndicator />

      {/* Toast Notification */}
      {toast && (
        <div
          className={`no-print fixed bottom-20 lg:bottom-5 right-5 z-50 max-w-md px-4 py-3 rounded-xl border shadow-lg flex items-center gap-2.5 text-xs font-semibold ${
            toast.type === 'success'
              ? 'bg-emerald-900 text-white border-emerald-700'
              : toast.type === 'error'
                ? 'bg-red-900 text-white border-red-700'
                : 'bg-slate-900 text-white border-slate-700'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
