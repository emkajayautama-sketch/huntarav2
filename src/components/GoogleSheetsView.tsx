import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudDownload,
  CloudUpload,
  Copy,
  Database,
  ExternalLink,
  HardDrive,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Server,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { api, SheetConnectionTestResponse } from '../services/api';
import {
  getGoogleAccessToken,
  GoogleAccountInfo,
  testGoogleWorkspaceDirect,
} from '../services/googleWorkspace';
import { GoogleSheetRow, Unit } from '../types/huntara';
import { GoogleSignInButton } from './GoogleSignInButton';
import {
  cleanWebhookUrl,
  DEFAULT_DRIVE_FOLDER_ID,
  DEFAULT_SPREADSHEET_URL,
  DEFAULT_WEBHOOK_URL,
  extractDriveFolderId,
  GOOGLE_APPS_SCRIPT_CODE,
  parseSheetProgressPercent,
} from '../utils/formatters';
import { PhotoSlideBanner, SlideBannerItem } from './PhotoSlideBanner';
import slideImg1 from '../assets/images/huntara_slide_unit_selesai_1796134497884.jpg';
import slideImg2 from '../assets/images/huntara_slide_struktur_rangka_1796134499021.jpg';
import slideImg3 from '../assets/images/huntara_slide_lahan_awal_1796134496547.jpg';
import slideImg4 from '../assets/images/huntara_slide_verifikasi_lapangan_1796134499292.jpg';
import slideImg5 from '../assets/images/huntara_slide_siap_huni_1796134499428.jpg';

interface GoogleSheetsViewProps {
  webhookUrl: string;
  targetDriveFolderId: string;
  spreadsheetUrl?: string;
  sheetRows: GoogleSheetRow[];
  units: Unit[];
  lastSheetSync: string | null;
  isPulling: boolean;
  googleUser: GoogleAccountInfo | null;
  googleConnected: boolean;
  isGoogleSigningIn: boolean;
  googleAuthError?: string | null;
  onGoogleSignIn: () => Promise<void>;
  onGoogleSignOut: () => Promise<void>;
  onSaveConfig: (cfg: { webhookUrl: string; targetDriveFolderId: string; spreadsheetUrl?: string }) => Promise<void>;
  onPullFromSheets: () => Promise<void>;
  onPushUnitsToSheets: (targetUnits: Unit[]) => Promise<void>;
  onNotify: (msg: string, type: 'success' | 'error' | 'info') => void;
}

export const GoogleSheetsView: React.FC<GoogleSheetsViewProps> = ({
  webhookUrl,
  targetDriveFolderId,
  spreadsheetUrl,
  sheetRows,
  units,
  lastSheetSync,
  isPulling,
  googleUser,
  googleConnected,
  isGoogleSigningIn,
  googleAuthError,
  onGoogleSignIn,
  onGoogleSignOut,
  onSaveConfig,
  onPullFromSheets,
  onPushUnitsToSheets,
  onNotify,
}) => {
  const [folderInput, setFolderInput] = useState(
    `https://drive.google.com/drive/folders/${targetDriveFolderId || DEFAULT_DRIVE_FOLDER_ID}`
  );
  const [urlInput, setUrlInput] = useState(webhookUrl || DEFAULT_WEBHOOK_URL);
  const [sheetLinkInput, setSheetLinkInput] = useState(spreadsheetUrl || DEFAULT_SPREADSHEET_URL);
  const [search, setSearch] = useState('');
  const [activeSubTab, setActiveSubTab] = useState<'settings' | 'explorer' | 'script'>('settings');
  const [isPushingAll, setIsPushingAll] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<SheetConnectionTestResponse | null>(null);

  useEffect(() => {
    setFolderInput(`https://drive.google.com/drive/folders/${targetDriveFolderId || DEFAULT_DRIVE_FOLDER_ID}`);
  }, [targetDriveFolderId]);

  useEffect(() => {
    setUrlInput(webhookUrl || DEFAULT_WEBHOOK_URL);
  }, [webhookUrl]);

  useEffect(() => {
    setSheetLinkInput(spreadsheetUrl || DEFAULT_SPREADSHEET_URL);
  }, [spreadsheetUrl]);

  const normalizedFolderId = extractDriveFolderId(folderInput) || DEFAULT_DRIVE_FOLDER_ID;
  const cleanedUrlInput = cleanWebhookUrl(urlInput);

  const runConnectionTest = async (
    testUrl = cleanedUrlInput,
    testFolderId = normalizedFolderId,
    testSheetUrl = sheetLinkInput.trim()
  ) => {
    setIsTesting(true);
    try {
      const googleToken = getGoogleAccessToken();
      const res =
        googleConnected && googleToken
          ? await testGoogleWorkspaceDirect(
              {
                targetFolderId: testFolderId,
                spreadsheetId: testSheetUrl,
              },
              googleToken
            )
          : await api.testGoogleSheetsConnection({
              webhookUrl: testUrl,
              targetFolderId: testFolderId,
              spreadsheetId: testSheetUrl,
            });
      setTestResult(res);
      if (res.ok) {
        onNotify(res.message, 'success');
      } else {
        onNotify(res.message, 'error');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menguji koneksi server.';
      setTestResult({
        ok: false,
        status: 'error',
        webhookUrl: testUrl,
        targetFolderId: testFolderId,
        getOk: false,
        totalRows: 0,
        postOk: false,
        driveOk: false,
        driveAccessDenied: /access denied:\s*driveapp/i.test(msg),
        message: msg,
      });
      onNotify(msg, 'error');
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = cleanWebhookUrl(urlInput);
    setUrlInput(cleaned);
    await onSaveConfig({
      webhookUrl: cleaned,
      targetDriveFolderId: normalizedFolderId,
      spreadsheetUrl: sheetLinkInput.trim(),
    });
    await runConnectionTest(cleaned, normalizedFolderId, sheetLinkInput.trim());
  };

  const handleResetDefaultWebhook = async () => {
    setUrlInput(DEFAULT_WEBHOOK_URL);
    await onSaveConfig({
      webhookUrl: DEFAULT_WEBHOOK_URL,
      targetDriveFolderId: normalizedFolderId,
      spreadsheetUrl: sheetLinkInput.trim(),
    });
    await runConnectionTest(DEFAULT_WEBHOOK_URL, normalizedFolderId, sheetLinkInput.trim());
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_CODE);
      onNotify('Kode Google Apps Script lengkap berhasil disalin ke clipboard.', 'success');
    } catch {
      onNotify('Gagal menyalin otomatis. Silakan blok & salin manual.', 'error');
    }
  };

  const handlePushAll = async () => {
    const activeUnits = units.filter((u) => !u.batal);
    if (activeUnits.length === 0) return;
    setIsPushingAll(true);
    try {
      await onPushUnitsToSheets(activeUnits);
    } finally {
      setIsPushingAll(false);
    }
  };

  const filteredRows = sheetRows.filter((r) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      String(r.ID_UNIT || '').toLowerCase().includes(q) ||
      String(r.NAMA_PENERIMA || '').toLowerCase().includes(q) ||
      String(r.DESA || '').toLowerCase().includes(q) ||
      String(r.KECAMATAN || '').toLowerCase().includes(q)
    );
  });

  const countRowPhotos = (r: GoogleSheetRow) => {
    const keys = [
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
    ];
    return keys.filter((k) => {
      const v = r[k];
      return typeof v === 'string' && v.trim() !== '' && v !== 'Lihat Foto';
    }).length;
  };

  const serverSlides: SlideBannerItem[] = useMemo(
    () => [
      {
        id: 'srv-slide-1',
        number: '01',
        tabLabel: 'Status Server',
        kicker: 'Pusat Kontrol Server & Database · SIM-HUNTARA BNPB',
        title: 'Koneksi Webhook Apps Script Aktif & Terverifikasi',
        subtitle:
          'Menghubungkan aplikasi langsung ke Google Spreadsheet tanpa memerlukan Firebase maupun Google Cloud Console yang rumit.',
        statPrimary: `${sheetRows.length} baris data sinkron`,
        statSecondary: 'Endpoint HTTPS Exec aktif',
        imageSrc: slideImg1,
        imageAlt: 'Status server dan database Google Spreadsheet Huntara',
        ctaLabel: 'Kelola Pengaturan',
        onAction: () => setActiveSubTab('settings'),
      },
      {
        id: 'srv-slide-2',
        number: '02',
        tabLabel: 'Google Drive',
        kicker: 'Penyimpanan Arsip Foto Lapangan 0% - 100%',
        title: `Penyimpanan Folder Drive ID: ${normalizedFolderId.slice(0, 12)}...`,
        subtitle:
          'Setiap unggahan foto progres, tampak depan, samping, dalam, dan MCK langsung masuk ke folder arsip resmi.',
        statPrimary: '12 slot foto per unit',
        statSecondary: 'Akses aman browser & Apps Script',
        imageSrc: slideImg2,
        imageAlt: 'Penyimpanan Google Drive arsip dokumentasi Huntara',
        ctaLabel: 'Buka Folder Drive',
        onAction: () => window.open(`https://drive.google.com/drive/folders/${normalizedFolderId}`, '_blank'),
      },
      {
        id: 'srv-slide-3',
        number: '03',
        tabLabel: 'Live Database',
        kicker: 'Pratinjau Tabel & Sinkronisasi Baris BNBA',
        title: 'Manajemen Data Warga & Status Tagihan Termin',
        subtitle:
          'Tarik data terbaru dari Google Spreadsheet atau dorong pembaruan progres lokal ke cloud dalam satu klik.',
        statPrimary: `${units.length} unit terdaftar`,
        statSecondary: lastSheetSync ? `Sinkron: ${lastSheetSync}` : 'Belum ditarik',
        imageSrc: slideImg3,
        imageAlt: 'Pratinjau live database spreadsheet',
        ctaLabel: 'Lihat Tabel Live',
        onAction: () => setActiveSubTab('explorer'),
      },
      {
        id: 'srv-slide-4',
        number: '04',
        tabLabel: 'Apps Script',
        kicker: 'Backend Otomasi Google Workspace Tanpa Biaya',
        title: 'Kode Script Integrasi DoGet & DoPost Lengkap',
        subtitle:
          'Salin kode Apps Script siap pakai untuk mengelola spreadsheet otomatis, folder drive, dan pencatatan riwayat.',
        statPrimary: '1 skrip terstandarisasi',
        statSecondary: 'Dukungan penuh multi-vendor',
        imageSrc: slideImg4,
        imageAlt: 'Kode Apps Script backend server',
        ctaLabel: 'Lihat Kode Script',
        onAction: () => setActiveSubTab('script'),
      },
      {
        id: 'srv-slide-5',
        number: '05',
        tabLabel: 'Keamanan',
        kicker: 'Firewall API, Rate Limiting & Header Keamanan',
        title: 'Keamanan Data & Privasi Penerima Bantuan BNPB',
        subtitle:
          'Dilindungi pembatasan 120 req/menit per IP, enkripsi sesi token, dan pemeriksaan integritas NIK otomatis.',
        statPrimary: '100% aman & terisolasi',
        statSecondary: 'Zero-data leak policy',
        imageSrc: slideImg5,
        imageAlt: 'Keamanan server dan database SIM-HUNTARA',
        ctaLabel: 'Tarik & Sinkronkan',
        onAction: onPullFromSheets,
      },
    ],
    [sheetRows.length, normalizedFolderId, units.length, lastSheetSync, onPullFromSheets]
  );

  return (
    <div className="space-y-6">
      {/* Photo Slide Banner for Server & Database Center */}
      <PhotoSlideBanner
        slides={serverSlides}
        ariaLabel="Galeri slide pusat server dan database SIM-HUNTARA BNPB"
      />

      {/* 4 Distinct Color-Coded KPI Cards with Stacked-Paper backing layers */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Server Status (Emerald Stack) */}
        <div className="relative group/stack">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-xl bg-emerald-100/70 border border-emerald-200 translate-x-1.5 translate-y-1.5 group-hover/stack:translate-x-2 group-hover/stack:translate-y-2 transition-transform"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-xl bg-teal-50 border border-emerald-100 translate-x-0.5 translate-y-0.5 group-hover/stack:translate-x-1 group-hover/stack:translate-y-1 transition-transform"
          />
          <div className="relative bg-white border border-emerald-200 rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="p-2.5 bg-emerald-100 text-emerald-700 rounded-xl">
                <Server className="w-5 h-5" />
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                <span>Online</span>
              </span>
            </div>
            <div className="text-xs text-slate-500 font-medium">Status Server &amp; Endpoint</div>
            <div className="text-base font-bold text-slate-900 mt-0.5 truncate">
              {googleConnected ? 'Google OAuth Langsung' : 'Apps Script Aktif'}
            </div>
            <div className="text-[11px] text-emerald-700 font-medium mt-2 pt-2 border-t border-emerald-100 flex items-center justify-between">
              <span>{googleConnected ? 'Drive & Sheets API v3/v4' : 'Latency: < 240ms'}</span>
              <span className="font-mono">{googleConnected ? 'OAuth 2.0' : 'HTTPS Exec'}</span>
            </div>
          </div>
        </div>

        {/* Card 2: Google Drive Storage (Sky / Blue Stack) */}
        <div className="relative group/stack">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-xl bg-sky-100/70 border border-sky-200 translate-x-1.5 translate-y-1.5 group-hover/stack:translate-x-2 group-hover/stack:translate-y-2 transition-transform"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-xl bg-cyan-50 border border-sky-100 translate-x-0.5 translate-y-0.5 group-hover/stack:translate-x-1 group-hover/stack:translate-y-1 transition-transform"
          />
          <div className="relative bg-white border border-sky-200 rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="p-2.5 bg-sky-100 text-sky-700 rounded-xl">
                <HardDrive className="w-5 h-5" />
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-100 text-sky-800 text-[11px] font-bold">
                Google Drive
              </span>
            </div>
            <div className="text-xs text-slate-500 font-medium">Folder Arsip Foto</div>
            <div className="text-xs font-mono font-bold text-slate-900 mt-0.5 truncate" title={normalizedFolderId}>
              {normalizedFolderId}
            </div>
            <div className="text-[11px] text-sky-700 font-medium mt-2 pt-2 border-t border-sky-100 flex items-center justify-between">
              <span>12 Slot Foto / Unit</span>
              <span className="font-mono">Auto-Sync</span>
            </div>
          </div>
        </div>

        {/* Card 3: Live Spreadsheet Rows (Violet Stack) */}
        <div className="relative group/stack">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-xl bg-violet-100/70 border border-violet-200 translate-x-1.5 translate-y-1.5 group-hover/stack:translate-x-2 group-hover/stack:translate-y-2 transition-transform"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-xl bg-indigo-50 border border-violet-100 translate-x-0.5 translate-y-0.5 group-hover/stack:translate-x-1 group-hover/stack:translate-y-1 transition-transform"
          />
          <div className="relative bg-white border border-violet-200 rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="p-2.5 bg-violet-100 text-violet-700 rounded-xl">
                <Database className="w-5 h-5" />
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-violet-100 text-violet-800 text-[11px] font-bold">
                Database Live
              </span>
            </div>
            <div className="text-xs text-slate-500 font-medium">Total Baris Spreadsheet</div>
            <div className="text-xl font-bold text-slate-900 mt-0.5 font-mono tabular-nums">
              {sheetRows.length} <span className="text-xs font-sans font-normal text-slate-500">baris</span>
            </div>
            <div className="text-[11px] text-violet-700 font-medium mt-2 pt-2 border-t border-violet-100 flex items-center justify-between">
              <span>Terakhir Tarik</span>
              <span className="font-mono">{lastSheetSync || 'Belum ditarik'}</span>
            </div>
          </div>
        </div>

        {/* Card 4: Security & API Firewall (Amber / Orange Stack) */}
        <div className="relative group/stack">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-xl bg-orange-100/70 border border-orange-200 translate-x-1.5 translate-y-1.5 group-hover/stack:translate-x-2 group-hover/stack:translate-y-2 transition-transform"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-xl bg-amber-50 border border-orange-100 translate-x-0.5 translate-y-0.5 group-hover/stack:translate-x-1 group-hover/stack:translate-y-1 transition-transform"
          />
          <div className="relative bg-white border border-orange-200 rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="p-2.5 bg-orange-100 text-orange-700 rounded-xl">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-100 text-orange-800 text-[11px] font-bold">
                Protected
              </span>
            </div>
            <div className="text-xs text-slate-500 font-medium">Proteksi API &amp; Webhook</div>
            <div className="text-base font-bold text-slate-900 mt-0.5">Rate Limit 120/min</div>
            <div className="text-[11px] text-orange-700 font-medium mt-2 pt-2 border-t border-orange-100 flex items-center justify-between">
              <span>{googleConnected ? 'Google OAuth Aktif' : 'Mode Webhook / OAuth'}</span>
              <span className="font-mono">Bearer Token</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Control Panel Card with Stacked Paper Styling */}
      <div className="relative group/mainstack">
        {/* Stacked Paper Backing Sheet 2 */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-2xl bg-amber-100/60 border border-orange-200/80 translate-x-2 translate-y-2"
        />
        {/* Stacked Paper Backing Sheet 1 */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-2xl bg-orange-50 border border-orange-200/90 translate-x-1 translate-y-1"
        />

        <div className="relative bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6 shadow-md">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="p-3 bg-slate-900 text-orange-400 rounded-xl shadow-sm shrink-0">
                <Server className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Pusat Pengaturan Server &amp; Database Google Sheets
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Konfigurasi endpoint Apps Script, folder ID Google Drive, dan sinkronisasi data penerima manfaat BNBA.
                </p>
              </div>
            </div>

            {/* Color-Coded Sub Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-xl self-start">
              <button
                type="button"
                onClick={() => setActiveSubTab('settings')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  activeSubTab === 'settings'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Server className="w-3.5 h-3.5 text-orange-400" />
                <span>Pengaturan Server</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSubTab('explorer')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  activeSubTab === 'explorer'
                    ? 'bg-emerald-700 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Database className="w-3.5 h-3.5 text-emerald-300" />
                <span>Pratinjau Database ({sheetRows.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSubTab('script')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  activeSubTab === 'script'
                    ? 'bg-purple-700 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Terminal className="w-3.5 h-3.5 text-purple-300" />
                <span>Kode Apps Script</span>
              </button>
            </div>
          </div>

          {activeSubTab === 'settings' && (
            <div className="space-y-5 pt-4 border-t border-slate-100">
              {/* Direct Google Workspace OAuth Card */}
              <div
                className={`rounded-xl border p-4 space-y-3 ${
                  googleConnected
                    ? 'bg-emerald-50/80 border-emerald-200'
                    : 'bg-sky-50/80 border-sky-200'
                }`}
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          googleConnected
                            ? 'bg-emerald-600 text-white'
                            : 'bg-sky-700 text-white'
                        }`}
                      >
                        {googleConnected ? 'Terhubung Langsung (Direkomendasikan)' : 'Koneksi Langsung Google Drive & Sheets'}
                      </span>
                      {googleConnected && googleUser?.email && (
                        <span className="text-xs font-mono font-semibold text-emerald-900">
                          {googleUser.email}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      {googleConnected
                        ? 'Akun Google Anda aktif. Upload foto dokumentasi dan penyimpanan link ke Google Spreadsheet berjalan langsung melalui Google Drive API & Google Sheets API tanpa error Apps Script DriveApp.'
                        : 'Masuk dengan akun Google Anda agar foto langsung terunggah ke Google Drive dan link foto langsung tercatat ke Google Spreadsheet (mengatasi error "Exception: Access denied: DriveApp").'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {googleConnected ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void runConnectionTest()}
                          disabled={isTesting}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-900 bg-white border border-emerald-300 rounded-xl hover:bg-emerald-100 cursor-pointer disabled:opacity-60"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isTesting ? 'animate-spin' : ''}`} />
                          <span>Uji Drive &amp; Sheet Langsung</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void onGoogleSignOut()}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 bg-white border border-red-200 rounded-xl hover:bg-red-50 cursor-pointer"
                        >
                          <span>Keluar Google</span>
                        </button>
                      </>
                    ) : (
                      <GoogleSignInButton
                        onClick={() => void onGoogleSignIn()}
                        loading={isGoogleSigningIn}
                      />
                    )}
                  </div>
                </div>

                {googleAuthError && !googleConnected && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="font-bold">Info Login Google ({typeof window !== 'undefined' ? window.location.hostname : ''})</div>
                      <p className="text-red-800 leading-relaxed">{googleAuthError}</p>
                    </div>
                  </div>
                )}
              </div>

              <form onSubmit={handleSave} className="space-y-4">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-sky-500 shrink-0" />
                      <span>Folder Google Drive Tujuan Foto</span>
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        required
                        value={folderInput}
                        onChange={(e) => setFolderInput(e.target.value)}
                        className="flex-1 px-3.5 py-2.5 text-xs font-mono bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                      />
                      <a
                        href={`https://drive.google.com/drive/folders/${normalizedFolderId}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 rounded-xl hover:bg-sky-100 whitespace-nowrap shrink-0 transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Buka Drive</span>
                      </a>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
                      <span>Link Google Spreadsheet (Opsional Pintasan)</span>
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="url"
                        value={sheetLinkInput}
                        onChange={(e) => setSheetLinkInput(e.target.value)}
                        placeholder="https://docs.google.com/spreadsheets/d/..."
                        className="flex-1 px-3.5 py-2.5 text-xs font-mono bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                      />
                      {(sheetLinkInput || spreadsheetUrl) && (
                        <a
                          href={sheetLinkInput || spreadsheetUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl hover:bg-emerald-100 whitespace-nowrap shrink-0 transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Buka Sheet</span>
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-orange-500 shrink-0" />
                    <span>URL Web App Google Apps Script (Exec Endpoint)</span>
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="url"
                      required
                      value={urlInput}
                      onChange={(e) => setUrlInput(e.target.value)}
                      placeholder="https://script.google.com/macros/s/.../exec"
                      className="flex-1 px-4 py-2.5 text-xs font-mono bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                    />
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="submit"
                        disabled={isTesting}
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-slate-900 rounded-xl hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer transition-colors shadow-sm disabled:opacity-60"
                      >
                        <Save className="w-4 h-4 text-orange-400" />
                        <span>Simpan &amp; Uji Koneksi</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void runConnectionTest()}
                        disabled={isTesting}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 rounded-xl hover:bg-sky-100 whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-60"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isTesting ? 'animate-spin' : ''}`} />
                        <span>{isTesting ? 'Menguji...' : 'Uji Koneksi'}</span>
                      </button>
                      {cleanedUrlInput !== DEFAULT_WEBHOOK_URL && (
                        <button
                          type="button"
                          onClick={() => void handleResetDefaultWebhook()}
                          disabled={isTesting}
                          title="Kembalikan URL Web App Apps Script bawaan yang sudah aktif"
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-300 rounded-xl hover:bg-slate-200 whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-60"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reset Endpoint Bawaan</span>
                        </button>
                      )}
                    </div>
                  </div>
                  {cleanedUrlInput && (!cleanedUrlInput.endsWith('/exec') || cleanedUrlInput !== urlInput) && (
                    <p className="mt-1.5 text-[11px] text-amber-700 font-medium">
                      {!cleanedUrlInput.endsWith('/exec')
                        ? 'Perhatian: URL Web App Apps Script wajib berakhiran /exec (bukan /dev dan tanpa karakter tambahan di akhir).'
                        : 'Karakter ekstra/spasi di pinggir URL akan otomatis dibersihkan saat disimpan.'}
                    </p>
                  )}
                </div>
              </form>

              {testResult && (
                <div
                  className={`rounded-xl border p-4 text-xs space-y-2.5 ${
                    testResult.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-200 text-red-900'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold flex items-center gap-2">
                      {testResult.ok ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                      )}
                      <span>{testResult.message}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                      <span
                        className={`px-2 py-0.5 rounded border ${
                          testResult.getOk
                            ? 'bg-white/80 border-emerald-300 text-emerald-800'
                            : 'bg-white/80 border-red-300 text-red-800'
                        }`}
                      >
                        Sheet (doGet): {testResult.getOk ? `OK (${testResult.totalRows} baris)` : 'GAGAL'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded border ${
                          testResult.driveOk
                            ? 'bg-white/80 border-emerald-300 text-emerald-800'
                            : testResult.needsScriptUpdate
                              ? 'bg-amber-50 border-amber-300 text-amber-800'
                              : 'bg-white/80 border-red-300 text-red-800'
                        }`}
                      >
                        Drive (DriveApp):{' '}
                        {testResult.driveOk
                          ? `OK (${testResult.driveFolderName || 'Siap'})`
                          : testResult.needsScriptUpdate
                            ? 'Perlu v2.2'
                            : 'DITOLAK'}
                      </span>
                    </div>
                  </div>

                  {testResult.driveAccessDenied && (
                    <div className="bg-white/90 border border-red-200 rounded-lg p-3 space-y-2 text-slate-800">
                      <div className="font-bold text-red-800">
                        Cara Mengatasi &ldquo;Exception: Access denied: DriveApp&rdquo; (1 Menit):
                      </div>
                      <ol className="list-decimal pl-4 space-y-1 text-[11px] leading-relaxed">
                        <li>
                          Buka tab <strong>Kode Apps Script</strong> di atas, salin kode terbaru <strong>v2.2</strong>, lalu tempel ke Google Spreadsheet &gt; <strong>Ekstensi &gt; Apps Script</strong>.
                        </li>
                        <li>
                          Di toolbar editor Apps Script, pilih fungsi{' '}
                          <code className="px-1 py-0.5 bg-slate-100 rounded font-mono">otorisasiDriveDanSheet</code> lalu klik{' '}
                          <strong>Jalankan (Run)</strong> 1x untuk menyetujui izin akses Google Drive &amp; Spreadsheet.
                        </li>
                        <li>
                          Klik <strong>Terapkan &gt; Kelola penerapan &gt; Edit (ikon pensil)</strong>: pilih{' '}
                          <strong>Versi baru</strong>, pastikan <em>Jalankan sebagai</em> = <strong>Saya (Me)</strong> dan{' '}
                          <em>Yang memiliki akses</em> = <strong>Siapa saja (Anyone)</strong>, lalu klik <strong>Terapkan</strong>.
                        </li>
                      </ol>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {!googleConnected && (
                          <GoogleSignInButton
                            onClick={() => void onGoogleSignIn()}
                            loading={isGoogleSigningIn}
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => setActiveSubTab('script')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-700 text-white text-[11px] font-semibold hover:bg-purple-800 cursor-pointer"
                        >
                          <Terminal className="w-3.5 h-3.5" />
                          <span>Buka &amp; Salin Kode v2.2</span>
                        </button>
                        {cleanedUrlInput !== DEFAULT_WEBHOOK_URL && (
                          <button
                            type="button"
                            onClick={() => void handleResetDefaultWebhook()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 text-white text-[11px] font-semibold hover:bg-slate-900 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Pakai Endpoint Bawaan Yang Sudah Aktif</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100">
                <div className="text-xs text-slate-500">
                  Sinkron terakhir: <strong>{lastSheetSync || 'Belum ditarik'}</strong> · Baris database terbaca:{' '}
                  <strong className="font-mono tabular-nums">{sheetRows.length}</strong>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onPullFromSheets}
                    disabled={isPulling}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-700 rounded-xl hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 shadow-sm"
                  >
                    <CloudDownload className={`w-4 h-4 ${isPulling ? 'animate-spin' : ''}`} />
                    <span>{isPulling ? 'Menarik Data...' : 'Tarik & Sinkronkan dari Google Sheet'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePushAll}
                    disabled={isPushingAll}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-800 bg-slate-100 border border-slate-300 rounded-xl hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 shadow-sm"
                  >
                    <CloudUpload className={`w-4 h-4 ${isPushingAll ? 'animate-bounce' : ''}`} />
                    <span>{isPushingAll ? 'Mengirim ke Sheet...' : 'Dorong Progres Lokal ke Sheet'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {activeSubTab === 'explorer' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Database className="w-4 h-4 text-emerald-600" />
                <span>Pratinjau Live Database Spreadsheet (doGet)</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Data langsung dari Google Spreadsheet Anda — foto &amp; link Drive tersinkron berdasarkan ID_UNIT
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari di Spreadsheet..."
                className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 text-xs font-semibold text-slate-700">
                  <th className="py-3 px-4">ID_UNIT</th>
                  <th className="py-3 px-3">BNBA</th>
                  <th className="py-3 px-3">NAMA_PENERIMA</th>
                  <th className="py-3 px-3">DESA / KEC</th>
                  <th className="py-3 px-3 text-right">PROGRES</th>
                  <th className="py-3 px-3">STATUS_TAGIHAN</th>
                  <th className="py-3 px-3 text-right">FOTO</th>
                  <th className="py-3 px-4 text-right">DRIVE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {sheetRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-16 text-center text-slate-500">
                      <div className="max-w-md mx-auto space-y-2">
                        <Database className="w-8 h-8 text-slate-400 mx-auto" />
                        <div className="font-semibold text-slate-800">Belum ada data ditarik dari Google Spreadsheet</div>
                        <p className="text-xs text-slate-500">
                          Klik tombol <strong>Tarik &amp; Sinkronkan dari Google Sheet</strong> di panel atas untuk memuat data live.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-500">
                      Tidak ada baris Spreadsheet yang cocok dengan kata kunci &ldquo;{search}&rdquo;.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row, i) => {
                    const photoCount = countRowPhotos(row);
                    const matchedLocal = units.find((u) => u.id === row.ID_UNIT);
                    return (
                      <tr key={`${row.ID_UNIT || i}`} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4 font-mono text-slate-800">
                          <div className="flex items-center gap-1.5">
                            <span>{String(row.ID_UNIT || '-')}</span>
                            {matchedLocal && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums font-semibold">{String(row.NO_BNBA || '-')}</td>
                        <td className="py-3 px-3 font-semibold text-slate-900">
                          {String(row.NAMA_PENERIMA || '-')}
                        </td>
                        <td className="py-3 px-3 text-slate-600">
                          {String(row.DESA || '-')} · {String(row.KECAMATAN || '-')}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                          {`${parseSheetProgressPercent(row.PROGRES_PERSEN) ?? 0}%`}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold ${
                              String(row.STATUS_TAGIHAN || '').includes('CAIR')
                                ? 'bg-emerald-100 text-emerald-800'
                                : String(row.STATUS_TAGIHAN || '').includes('DIAJUKAN')
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {String(row.STATUS_TAGIHAN || 'BELUM_DITAGIHKAN')}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-medium">{photoCount}/12</td>
                        <td className="py-3 px-4 text-right">
                          {row.FOLDER_GOOGLE_DRIVE ? (
                            <a
                              href={String(row.FOLDER_GOOGLE_DRIVE)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-emerald-700 font-semibold hover:underline"
                            >
                              <span>Buka</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeSubTab === 'script' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-purple-100 text-purple-700 rounded-xl shrink-0">
                <Terminal className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Kode Google Apps Script (Folder ID: {targetDriveFolderId || DEFAULT_DRIVE_FOLDER_ID})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Cukup tempel sekali di Google Spreadsheet &gt; Ekstensi &gt; Apps Script, tanpa perlu Firebase atau
                  Google Cloud Console.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleCopyScript}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-purple-700 rounded-xl hover:bg-purple-800 cursor-pointer transition-colors shadow-sm"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Salin Kode Script Lengkap</span>
            </button>
          </div>

          <ol className="list-decimal pl-5 text-xs text-slate-700 space-y-1.5 leading-relaxed pt-2">
            <li>
              Buka Google Spreadsheet Anda (impor CSV <span className="font-mono">DATABASE_SIM_HUNTARA_NTT</span> jika
              belum ada).
            </li>
            <li>
              Klik menu <strong>Ekstensi &gt; Apps Script</strong>, hapus kode lama, lalu tempel kode lengkap <strong>v2.2</strong> di bawah.
            </li>
            <li>
              <strong>Wajib 1x saja:</strong> Di dropdown fungsi editor Apps Script, pilih{' '}
              <code className="px-1 py-0.5 bg-slate-100 rounded font-mono">otorisasiDriveDanSheet</code> lalu klik{' '}
              <strong>Jalankan (Run)</strong> dan setujui izin akses Google Drive &amp; Spreadsheet agar tidak muncul error{' '}
              <em>Access denied: DriveApp</em>.
            </li>
            <li>
              Jika baru pertama kali: klik <strong>Terapkan (Deploy) &gt; Penerapan Baru &gt; Aplikasi Web</strong>. Jika memperbarui script yang sudah ada: klik <strong>Terapkan &gt; Kelola penerapan &gt; ikon Edit (pensil) &gt; pilih &ldquo;Versi baru&rdquo; &gt; Terapkan</strong> agar URL <code>/exec</code> tetap sama.
            </li>
            <li>
              Atur <em>Jalankan sebagai</em>: <strong>Saya (Me)</strong> (jangan pilih <em>Pengguna yang mengakses</em>) dan <em>Yang memiliki akses</em>:{' '}
              <strong>Siapa saja (Anyone)</strong>, lalu salin URL <code>/exec</code> ke kolom pengaturan server di atas.
            </li>
          </ol>

          <pre className="p-4 bg-slate-900 text-slate-100 rounded-xl text-[11px] font-mono overflow-x-auto max-h-96 leading-relaxed shadow-inner">
            {GOOGLE_APPS_SCRIPT_CODE}
          </pre>
        </div>
      )}
    </div>
  );
};
