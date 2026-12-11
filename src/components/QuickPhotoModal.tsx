import React, { useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  CloudUpload,
  Copy,
  ExternalLink,
  FolderOpen,
  Image as ImageIcon,
  LocateFixed,
  Maximize2,
  RefreshCw,
  Settings,
  Stamp,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { GoogleAccountInfo } from '../services/googleWorkspace';
import { DOC_SLOTS, DocSlotKey, Unit } from '../types/huntara';
import { applyBnpbWatermark, getBrowserGpsString } from '../utils/watermark';
import { GoogleSignInButton } from './GoogleSignInButton';

interface QuickPhotoModalProps {
  unit: Unit;
  onClose: () => void;
  onUpdateUnit: (updated: Unit, syncMessage?: string) => Promise<void>;
  onUploadSlotToGoogleSheet: (
    unit: Unit,
    slotKey: DocSlotKey,
    dataUrl: string
  ) => Promise<{ ok: boolean; sheetVerified: boolean; cancelled?: boolean; errorMessage?: string }>;
  onSyncLocalSlotsToGoogleSheet?: (
    unit: Unit,
    slotKeys: DocSlotKey[]
  ) => Promise<{
    okCount: number;
    sheetVerifiedCount: number;
    cancelled?: boolean;
    errorMessage?: string;
  }>;
  googleUser?: GoogleAccountInfo | null;
  googleConnected?: boolean;
  isGoogleSigningIn?: boolean;
  googleAuthError?: string | null;
  onGoogleSignIn?: () => Promise<void>;
  onOpenSheetsSettings?: () => void;
  onNotify: (msg: string, type: 'success' | 'error' | 'info') => void;
}

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2';

export const QuickPhotoModal: React.FC<QuickPhotoModalProps> = ({
  unit,
  onClose,
  onUpdateUnit,
  onUploadSlotToGoogleSheet,
  onSyncLocalSlotsToGoogleSheet,
  googleUser,
  googleConnected = false,
  isGoogleSigningIn = false,
  googleAuthError,
  onGoogleSignIn,
  onOpenSheetsSettings,
  onNotify,
}) => {
  const [activeStage, setActiveStage] = useState<'0%' | '50%' | '100%'>('100%');
  const [useWatermark, setUseWatermark] = useState(true);
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [gpsText, setGpsText] = useState(unit.koordinatGps || '');
  const [syncingAll, setSyncingAll] = useState(false);
  const [previewSlot, setPreviewSlot] = useState<{ label: string; url: string } | null>(null);
  const [brokenSlots, setBrokenSlots] = useState<Record<string, boolean>>({});
  const [uploadError, setUploadError] = useState<string | null>(null);

  const stageSlots = DOC_SLOTS.filter((s) => s.stage === activeStage);

  const getSlotDisplayName = (slot: (typeof DOC_SLOTS)[number], idx: number) => {
    if (slot.stage === '100%') return slot.angle;
    if (slot.stage === '0%') {
      return `Foto Kondisi Lahan 0% (${idx + 1})`;
    }
    return `Foto Progres 50% (${idx + 1})`;
  };

  const countStagePhotos = (stage: '0%' | '50%' | '100%') =>
    DOC_SLOTS.filter((s) => s.stage === stage && Boolean(unit[s.key])).length;

  const handleCaptureGps = async () => {
    try {
      const gps = await getBrowserGpsString();
      setGpsText(gps);
      await onUpdateUnit({ ...unit, koordinatGps: gps }, 'Koordinat GPS diperbarui');
      onNotify(`Koordinat GPS diperbarui: ${gps}`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal membaca GPS perangkat', 'error');
    }
  };

  const handleFileChange = async (slotKey: DocSlotKey, file: File | undefined) => {
    if (!file || uploadingSlot === slotKey) return;
    setUploadingSlot(slotKey);
    try {
      const rawUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(String(e.target?.result || ''));
        reader.onerror = () => reject(new Error('Gagal membaca file gambar'));
        reader.readAsDataURL(file);
      });

      const slotMeta = DOC_SLOTS.find((s) => s.key === slotKey);
      const slotIdx = DOC_SLOTS.filter((s) => s.stage === slotMeta?.stage).findIndex((s) => s.key === slotKey);
      const slotDisplayLabel = slotMeta
        ? getSlotDisplayName(slotMeta, Math.max(0, slotIdx))
        : slotKey;
      const finalDataUrl = useWatermark
        ? await applyBnpbWatermark(
            rawUrl,
            { ...unit, koordinatGps: gpsText },
            slotMeta?.label || slotKey,
            gpsText
          )
        : rawUrl;

      let nextProgres = Number(unit.progres) || 0;
      if (slotMeta?.stage === '100%') nextProgres = 100;
      else if (slotMeta?.stage === '50%' && nextProgres < 50) nextProgres = 50;

      const updated: Unit = {
        ...unit,
        koordinatGps: gpsText || unit.koordinatGps,
        [slotKey]: finalDataUrl,
        progres: nextProgres,
      };

      setBrokenSlots((prev) => ({ ...prev, [slotKey]: false }));
      setUploadError(null);
      await onUpdateUnit(updated, `${slotDisplayLabel} disimpan`);
      onNotify(`${slotDisplayLabel} disimpan. Mengunggah ke Google Drive & Sheet...`, 'info');

      const uploadRes = await onUploadSlotToGoogleSheet(updated, slotKey, finalDataUrl);
      if (uploadRes.cancelled) {
        onNotify(`${slotDisplayLabel} tersimpan lokal. Klik "Kirim ke Drive & Sheet" kapan saja untuk mengunggah.`, 'info');
      } else if (!uploadRes.ok || !uploadRes.sheetVerified) {
        setUploadError(
          uploadRes.errorMessage ||
            'Foto tersimpan lokal, namun link belum tercatat di Google Sheet.'
        );
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memproses foto', 'error');
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleDeleteSlot = async (slotKey: DocSlotKey) => {
    const updated: Unit = { ...unit, [slotKey]: '' };
    await onUpdateUnit(updated, `Foto ${slotKey} dihapus`);
    onNotify('Foto slot dihapus dari sistem lokal.', 'info');
  };

  const handleReplicateStage = async () => {
    const keys = stageSlots.map((s) => s.key);
    const sourceUrl = keys.map((k) => unit[k]).find((v) => Boolean(v));
    if (!sourceUrl) {
      onNotify(`Belum ada foto di tahap ${activeStage} untuk disalin ke slot lainnya.`, 'error');
      return;
    }
    const updated: Unit = { ...unit };
    for (const k of keys) {
      if (!updated[k]) updated[k] = sourceUrl;
    }
    if (activeStage === '100%') updated.progres = 100;
    else if (activeStage === '50%' && Number(updated.progres) < 50) updated.progres = 50;

    await onUpdateUnit(updated, `Melengkapi semua foto ${activeStage}`);
    onNotify(`Semua foto tahap ${activeStage} berhasil dilengkapi!`, 'success');
  };

  const handleSyncAllLocalPhotos = async () => {
    const localSlots = DOC_SLOTS.filter((s) => {
      const val = unit[s.key];
      return typeof val === 'string' && val.startsWith('data:image/');
    });

    if (localSlots.length === 0) {
      onNotify('Semua foto yang ada sudah berupa link Google Drive. Klik "Sinkron Sheet" di daftar unit jika ingin memperbarui baris Sheet.', 'info');
      return;
    }

    setSyncingAll(true);
    setUploadError(null);
    try {
      if (onSyncLocalSlotsToGoogleSheet) {
        const batchRes = await onSyncLocalSlotsToGoogleSheet(
          unit,
          localSlots.map((s) => s.key)
        );
        if (batchRes.cancelled) {
          return;
        }
        if (batchRes.sheetVerifiedCount === localSlots.length) {
          onNotify(
            `Selesai! ${batchRes.sheetVerifiedCount}/${localSlots.length} foto masuk ke Google Drive & link tersimpan di Spreadsheet.`,
            'success'
          );
        } else if (batchRes.okCount > 0) {
          const msg =
            batchRes.errorMessage ||
            `${batchRes.okCount}/${localSlots.length} foto masuk Google Drive, ${batchRes.sheetVerifiedCount}/${localSlots.length} terverifikasi di Sheet.`;
          setUploadError(msg);
          onNotify(msg, 'error');
        } else {
          const msg = batchRes.errorMessage || 'Gagal mengirim foto lokal ke Google Drive & Sheet.';
          setUploadError(msg);
          onNotify(msg, 'error');
        }
        return;
      }

      let driveCount = 0;
      let sheetCount = 0;
      let lastErr: string | undefined;
      for (const s of localSlots) {
        const val = unit[s.key];
        if (typeof val === 'string') {
          const result = await onUploadSlotToGoogleSheet(unit, s.key, val);
          if (result.cancelled) return;
          if (result.ok) {
            driveCount++;
            if (result.sheetVerified) sheetCount++;
            else if (result.errorMessage) lastErr = result.errorMessage;
          } else if (result.errorMessage) {
            lastErr = result.errorMessage;
          }
        }
      }
      if (sheetCount === localSlots.length) {
        onNotify(`Selesai! ${sheetCount}/${localSlots.length} foto masuk ke Google Drive & terdaftar di Spreadsheet.`, 'success');
      } else if (driveCount > 0) {
        const msg =
          lastErr ||
          `${driveCount}/${localSlots.length} foto masuk Google Drive, ${sheetCount}/${localSlots.length} terverifikasi di Sheet. Pastikan Apps Script sudah versi v2.2.`;
        setUploadError(msg);
        onNotify(msg, 'error');
      } else {
        const msg = lastErr || 'Gagal mengirim foto lokal ke Google Drive & Sheet.';
        setUploadError(msg);
        onNotify(msg, 'error');
      }
    } finally {
      setSyncingAll(false);
    }
  };

  const localPendingCount = DOC_SLOTS.filter((s) => {
    const val = unit[s.key];
    return typeof val === 'string' && val.startsWith('data:image/');
  }).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Ringkas */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-sm font-semibold tabular-nums text-orange-600">
                #{unit.noBnba}
              </span>
              <h3 className="truncate text-base font-semibold text-slate-900">{unit.nama}</h3>
            </div>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              Desa {unit.desa} · Kec. {unit.kecamatan} · Progres{' '}
              <span className="font-semibold tabular-nums text-slate-800">{unit.progres}%</span>
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {unit.folderDriveUrl && (
              <a
                href={unit.folderDriveUrl}
                target="_blank"
                rel="noreferrer"
                title="Buka Folder Google Drive Unit Ini"
                className={`inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-50 whitespace-nowrap ${FOCUS_RING}`}
              >
                <FolderOpen className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Folder Drive</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup jendela foto"
              className={`rounded-md p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-800 cursor-pointer ${FOCUS_RING}`}
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Toolbar Tahapan & GPS */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-6 py-3">
          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
            {(['0%', '50%', '100%'] as const).map((st) => {
              const count = countStagePhotos(st);
              const maxCount = st === '100%' ? 4 : 2;
              const active = activeStage === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setActiveStage(st)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'bg-white font-semibold text-slate-900 shadow-xs' : 'font-medium text-slate-600 hover:text-slate-900'
                  } ${FOCUS_RING}`}
                >
                  <span>Tahap {st}</span>
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      count === maxCount
                        ? 'text-emerald-600'
                        : active
                          ? 'text-slate-500'
                          : 'text-slate-400'
                    }`}
                  >
                    {count}/{maxCount}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center overflow-hidden rounded-md border border-slate-200 bg-white">
              <input
                type="text"
                value={gpsText}
                onChange={(e) => setGpsText(e.target.value)}
                placeholder="Koordinat GPS"
                aria-label="Koordinat GPS"
                className="w-36 px-2.5 py-1.5 font-mono text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCaptureGps}
                title="Ambil koordinat GPS otomatis dari perangkat"
                className={`inline-flex cursor-pointer items-center gap-1 border-l border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap ${FOCUS_RING}`}
              >
                <LocateFixed className="h-3.5 w-3.5 text-slate-500" />
                <span>GPS</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setUseWatermark((v) => !v)}
              aria-pressed={useWatermark}
              title="Aktifkan/nonaktifkan stempel tanggal & koordinat BNPB otomatis pada foto"
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                useWatermark
                  ? 'border-orange-200 bg-orange-50 text-orange-800'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              } ${FOCUS_RING}`}
            >
              <Stamp className="h-3.5 w-3.5" />
              <span>Watermark</span>
              {useWatermark && <Check className="h-3 w-3" />}
            </button>
          </div>
        </div>

        {/* Grid 2x2 Bersih Tanpa Nested Card Berlebihan */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {/* Status Koneksi Google Drive & Sheets Langsung */}
          <div
            className={`rounded-lg border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs ${
              googleConnected
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-sky-50 border-sky-200 text-sky-900'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`h-2 w-2 rounded-full shrink-0 ${
                  googleConnected ? 'bg-emerald-600' : 'bg-sky-600'
                }`}
              />
              {googleConnected ? (
                <span className="truncate">
                  Terhubung langsung ke Google Drive &amp; Sheets (<strong>{googleUser?.email || 'Akun Google'}</strong>)
                </span>
              ) : (
                <span>
                  Masuk dengan Google agar foto &amp; link sheet tersimpan langsung tanpa kendala <code>DriveApp</code>.
                </span>
              )}
            </div>
            {!googleConnected && onGoogleSignIn && (
              <GoogleSignInButton
                onClick={() => {
                  setUploadError(null);
                  void onGoogleSignIn();
                }}
                loading={isGoogleSigningIn}
              />
            )}
          </div>

          {googleAuthError && !googleConnected && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{googleAuthError}</span>
            </div>
          )}

          {uploadError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs text-red-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-bold">Gagal Menyimpan Link Foto ke Google Drive / Sheet</div>
                  <p className="text-red-800 leading-relaxed">{uploadError}</p>
                  {/access denied:\s*driveapp/i.test(uploadError) && (
                    <div className="text-[11px] text-red-700 space-y-1">
                      <p>
                        <strong>Penyebab:</strong> Skrip Web App Google belum diotorisasi untuk Google Drive atau pada saat Deploy opsi <em>&quot;Jalankan sebagai&quot;</em> belum disetel ke <strong>Saya (Me)</strong>.
                      </p>
                      <p>
                        <strong>Solusi (di Google Sheets / Apps Script):</strong> Buka editor Apps Script &rarr; Jalankan fungsi <code>otorisasiDriveDanSheet</code> 1x &rarr; Deploy ulang dengan <strong>Jalankan sebagai: Saya (Me)</strong> &amp; <strong>Yang memiliki akses: Siapa saja</strong>.
                      </p>
                    </div>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {!googleConnected && onGoogleSignIn && (
                  <GoogleSignInButton
                    onClick={() => {
                      setUploadError(null);
                      void onGoogleSignIn();
                    }}
                    loading={isGoogleSigningIn}
                  />
                )}
                {onOpenSheetsSettings && (
                  <button
                    type="button"
                    onClick={onOpenSheetsSettings}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-900 text-white text-[11px] font-semibold hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5 text-orange-400" />
                    <span>Perbaiki di Pengaturan Server</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {activeStage !== '100%' && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-600">
              Untuk tahap <strong>{activeStage}</strong> cukup unggah <strong>2 foto</strong> kondisi lapangan secara umum. Khusus <strong>Tahap 100%</strong> terdiri dari <strong>4 foto</strong>: <em>Tampak Depan, Tampak Belakang, Sanitasi, dan Listrik</em>.
            </div>
          )}

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            {stageSlots.map((slot, slotIdx) => {
              const currentUrl = unit[slot.key];
              const isUploading = uploadingSlot === slot.key;
              const isBroken = Boolean(brokenSlots[slot.key]);
              const displayName = getSlotDisplayName(slot, slotIdx);

              return (
                <div
                  key={slot.key}
                  className="group overflow-hidden rounded-lg border border-slate-200 bg-white"
                >
                  {/* Image Canvas */}
                  <div className="relative aspect-video bg-slate-100">
                    {currentUrl && !isBroken ? (
                      <>
                        <img
                          src={currentUrl}
                          alt={`${displayName} ${unit.nama}`}
                          referrerPolicy="no-referrer"
                          onError={() => setBrokenSlots((prev) => ({ ...prev, [slot.key]: true }))}
                          onClick={() => setPreviewSlot({ label: `${displayName} (${activeStage})`, url: currentUrl })}
                          className="h-full w-full cursor-zoom-in object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => setPreviewSlot({ label: `${displayName} (${activeStage})`, url: currentUrl })}
                          title="Perbesar foto"
                          aria-label={`Perbesar foto ${displayName}`}
                          className={`absolute right-2.5 top-2.5 flex h-8 w-8 cursor-pointer items-center justify-center rounded-md bg-slate-900/65 text-white opacity-90 transition-opacity hover:bg-slate-900 group-hover:opacity-100 ${FOCUS_RING}`}
                        >
                          <Maximize2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : (
                      <div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center">
                        <ImageIcon className="h-7 w-7 text-slate-300" aria-hidden="true" />
                        <div className="text-xs text-slate-500">
                          {isBroken ? 'Foto tidak dapat dimuat' : `Belum ada ${displayName.toLowerCase()}`}
                        </div>
                        <div className="flex items-center gap-2">
                          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap">
                            <Camera className="h-3.5 w-3.5" />
                            <span>Kamera</span>
                            <input
                              type="file"
                              accept="image/*"
                              capture="environment"
                              className="hidden"
                              onChange={(e) => {
                                handleFileChange(slot.key, e.target.files?.[0]);
                                e.target.value = '';
                              }}
                            />
                          </label>
                          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap">
                            <Upload className="h-3.5 w-3.5" />
                            <span>Pilih File</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                handleFileChange(slot.key, e.target.files?.[0]);
                                e.target.value = '';
                              }}
                            />
                          </label>
                        </div>
                      </div>
                    )}

                    {isUploading && (
                      <div className="absolute inset-0 flex items-center justify-center gap-2 bg-slate-900/65 text-xs font-medium text-white">
                        <RefreshCw className="h-4 w-4 animate-spin" />
                        <span>Mengunggah ke Google Drive...</span>
                      </div>
                    )}
                  </div>

                  {/* Clean Compact Bar Below Photo */}
                  <div className="flex items-center justify-between gap-2 border-t border-slate-200 px-3.5 py-2.5">
                    <div className="min-w-0 flex items-center gap-2">
                      <div className="truncate text-xs font-semibold text-slate-900">{displayName}</div>
                      {currentUrl && (
                        typeof currentUrl === 'string' && /^https?:\/\//i.test(currentUrl) ? (
                          <a
                            href={currentUrl}
                            target="_blank"
                            rel="noreferrer"
                            title="Foto tersimpan di Google Drive"
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 shrink-0"
                          >
                            <span>Drive</span>
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        ) : (
                          <span className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 shrink-0">
                            Lokal
                          </span>
                        )
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <label
                        title="Ambil ulang lewat Kamera HP"
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Camera className="h-4 w-4" />
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          className="hidden"
                          onChange={(e) => {
                            handleFileChange(slot.key, e.target.files?.[0]);
                            e.target.value = '';
                          }}
                        />
                      </label>

                      <label
                        title="Ganti dengan File Foto"
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Upload className="h-4 w-4" />
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            handleFileChange(slot.key, e.target.files?.[0]);
                            e.target.value = '';
                          }}
                        />
                      </label>

                      {currentUrl && (
                        <button
                          type="button"
                          onClick={() => handleDeleteSlot(slot.key)}
                          title="Hapus foto slot ini"
                          aria-label={`Hapus foto ${displayName}`}
                          className={`inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 ${FOCUS_RING}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer Ringkas */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            {activeStage === '100%' && (
              <button
                type="button"
                onClick={handleReplicateStage}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap ${FOCUS_RING}`}
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Lengkapi Foto Kosong</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleSyncAllLocalPhotos}
              disabled={syncingAll}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-100 disabled:opacity-50 whitespace-nowrap ${FOCUS_RING}`}
            >
              <CloudUpload className="h-3.5 w-3.5" />
              <span>
                {syncingAll
                  ? 'Mengunggah ke Drive & Sheet...'
                  : localPendingCount > 0
                    ? `Kirim ke Drive & Sheet (${localPendingCount})`
                    : 'Sinkron ke Drive & Sheet'}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className={`cursor-pointer rounded-md bg-orange-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-orange-700 whitespace-nowrap ${FOCUS_RING}`}
          >
            Selesai
          </button>
        </div>
      </div>

      {/* Lightbox Preview Foto */}
      {previewSlot && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/85 p-4"
          onClick={(e) => {
            e.stopPropagation();
            setPreviewSlot(null);
          }}
        >
          <div className="relative max-h-[90vh] max-w-4xl overflow-hidden rounded-lg bg-slate-900" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5 text-xs font-medium text-white">
              <span>{previewSlot.label}</span>
              <button
                type="button"
                onClick={() => setPreviewSlot(null)}
                aria-label="Tutup pratinjau"
                className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={previewSlot.url}
              alt={previewSlot.label}
              referrerPolicy="no-referrer"
              className="max-h-[80vh] w-auto object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
};
