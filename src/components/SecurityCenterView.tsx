import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Download,
  EyeOff,
  FileWarning,
  KeyRound,
  Lock,
  MousePointerClick,
  RefreshCw,
  Server,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
} from 'lucide-react';
import {
  AiSecurityAnalysisResult,
  Batch,
  SecurityConfig,
  SecurityEventItem,
  ServerAuditReport,
  Unit,
  Vendor,
} from '../types/huntara';
import { api } from '../services/api';

interface SecurityCenterViewProps {
  units: Unit[];
  vendors: Vendor[];
  batches: Batch[];
  securityConfig: SecurityConfig;
  blockedAttempts: number;
  securityEvents: SecurityEventItem[];
  onUpdateSecurityConfig: (next: Partial<SecurityConfig>) => void;
  onClearSecurityEvents: () => void;
  onLogSecurityEvent: (
    event: Omit<SecurityEventItem, 'id' | 'timestamp'>
  ) => void;
  onNotify: (msg: string, type: 'success' | 'error' | 'info') => void;
}

const FOCUS_PRESETS = [
  {
    id: 'full',
    label: 'Audit Menyeluruh',
    prompt:
      'Lakukan audit keamanan siber menyeluruh terhadap sistem SIM-HUNTARA BNPB NTT, privasi data penerima BNBA, integritas pencairan keuangan, dan proteksi browser klien.',
  },
  {
    id: 'finance',
    label: 'Keamanan Pencairan & Vendor',
    prompt:
      'Analisis potensi risiko keamanan dan integritas pada proses pencairan termin batch, kelengkapan rekening vendor, serta kepatuhan foto dokumentasi 100%.',
  },
  {
    id: 'privacy',
    label: 'Privasi NIK, KK & Dokumen',
    prompt:
      'Evaluasi tingkat perlindungan data pribadi penerima manfaat (NIK, KK, foto lapangan) serta efektivitas penguncian klik kanan dan masking data.',
  },
  {
    id: 'infra',
    label: 'Ketahanan API & Server',
    prompt:
      'Nilai kekuatan proteksi server HTTP headers, rate limiting API, validasi upload file, serta pencegahan SSRF pada integrasi Google Apps Script.',
  },
];

export const SecurityCenterView: React.FC<SecurityCenterViewProps> = ({
  units,
  vendors,
  batches,
  securityConfig,
  blockedAttempts,
  securityEvents,
  onUpdateSecurityConfig,
  onClearSecurityEvents,
  onLogSecurityEvent,
  onNotify,
}) => {
  const [auditReport, setAuditReport] = useState<ServerAuditReport | null>(null);
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);

  const [focusPrompt, setFocusPrompt] = useState(FOCUS_PRESETS[0].prompt);
  const [aiResult, setAiResult] = useState<AiSecurityAnalysisResult | null>(null);
  const [isAnalyzingAi, setIsAnalyzingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const clientLocalMetrics = useMemo(() => {
    const activeUnits = units.filter((u) => !u.batal);
    const seenNik = new Set<string>();
    let duplicateNikCount = 0;
    let missingNikCount = 0;
    let completedWithoutPhotoCount = 0;

    for (const u of activeUnits) {
      const nik = String(u.nik || '').trim();
      if (!nik || nik === '-') {
        missingNikCount += 1;
      } else if (seenNik.has(nik)) {
        duplicateNikCount += 1;
      } else {
        seenNik.add(nik);
      }
      if (
        Number(u.progres) === 100 &&
        !(u.foto100_1 || u.foto100_samping || u.foto100_2 || u.foto100_3)
      ) {
        completedWithoutPhotoCount += 1;
      }
    }

    const vendorsMissingBankCount = vendors.filter(
      (v) => !v.noRekening || v.noRekening.trim() === '-' || v.noRekening.trim().length < 4
    ).length;

    return {
      totalUnits: units.length,
      activeUnits: activeUnits.length,
      duplicateNikCount,
      missingNikCount,
      completedWithoutPhotoCount,
      vendorsMissingBankCount,
      totalBatches: batches.length,
    };
  }, [units, vendors, batches]);

  const handleRunAudit = useCallback(
    async (silent = false) => {
      setIsAuditing(true);
      setAuditError(null);
      try {
        const report = await api.runSecurityAudit();
        setAuditReport(report);
        if (!silent) {
          onLogSecurityEvent({
            source: 'SERVER',
            type: 'AUDIT_SCAN',
            severity: 'INFO',
            message: `Pemindaian keamanan server selesai (Skor ${report.score}/100).`,
          });
          onNotify(`Audit keamanan selesai: skor ${report.score}/100.`, 'success');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal menjalankan audit keamanan';
        setAuditError(msg);
        if (!silent) onNotify(msg, 'error');
      } finally {
        setIsAuditing(false);
      }
    },
    [onLogSecurityEvent, onNotify]
  );

  useEffect(() => {
    handleRunAudit(true);
  }, [handleRunAudit]);

  const handleRunAiAnalysis = async () => {
    setIsAnalyzingAi(true);
    setAiError(null);
    try {
      const result = await api.analyzeSecurityWithAi({
        focusPrompt,
        clientTelemetry: {
          ...securityConfig,
          blockedAttempts,
        },
      });
      setAiResult(result);
      onLogSecurityEvent({
        source: 'AI',
        type: 'AI_ANALYSIS',
        severity:
          result.tingkatRisiko === 'KRITIS' || result.tingkatRisiko === 'TINGGI'
            ? 'CRITICAL'
            : result.tingkatRisiko === 'SEDANG'
              ? 'WARNING'
              : 'INFO',
        message: `Analisis Keamanan AI selesai (${result.model} · Risiko ${result.tingkatRisiko} · Skor ${result.skorKeamanan}/100).`,
      });
      onNotify('Analisis keamanan AI berhasil diselesaikan.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menjalankan analisis AI';
      setAiError(msg);
      onNotify(msg, 'error');
    } finally {
      setIsAnalyzingAi(false);
    }
  };

  const handleDownloadSecurityReport = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      aplikasi: 'SIM-HUNTARA BNPB Prov. NTT',
      securityConfig,
      blockedAttempts,
      auditReport,
      aiAnalysis: aiResult,
      recentEvents: securityEvents.slice(0, 50),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `LAPORAN_CYBER_SECURITY_HUNTARA_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    onNotify('Laporan audit keamanan JSON berhasil diunduh.', 'success');
  };

  const effectiveScore = useMemo(() => {
    const serverBase = auditReport?.score ?? 90;
    let clientBonus = 0;
    if (!securityConfig.blockRightClick) clientBonus -= 5;
    if (!securityConfig.blockDevShortcuts) clientBonus -= 4;
    if (!securityConfig.protectImageDrag) clientBonus -= 2;
    return Math.max(35, Math.min(100, serverBase + clientBonus));
  }, [auditReport, securityConfig]);

  const totalAnomalies =
    (auditReport?.dataMetrics.duplicateNikCount ?? clientLocalMetrics.duplicateNikCount) +
    (auditReport?.dataMetrics.missingNikCount ?? clientLocalMetrics.missingNikCount) +
    (auditReport?.dataMetrics.completedWithoutPhotoCount ?? clientLocalMetrics.completedWithoutPhotoCount) +
    (auditReport?.dataMetrics.vendorsMissingBankCount ?? clientLocalMetrics.vendorsMissingBankCount);

  const riskToneMap: Record<string, string> = {
    RENDAH: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    SEDANG: 'bg-amber-50 text-amber-700 border-amber-200',
    TINGGI: 'bg-orange-50 text-orange-700 border-orange-200',
    KRITIS: 'bg-rose-50 text-rose-700 border-rose-200',
  };

  const checkStatusStyle: Record<string, { badge: string; iconWrap: string }> = {
    AMAN: {
      badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      iconWrap: 'bg-emerald-100 text-emerald-700',
    },
    PERINGATAN: {
      badge: 'bg-amber-50 text-amber-700 border-amber-200',
      iconWrap: 'bg-amber-100 text-amber-700',
    },
    RISIKO: {
      badge: 'bg-rose-50 text-rose-700 border-rose-200',
      iconWrap: 'bg-rose-100 text-rose-700',
    },
  };

  return (
    <div className="space-y-6">
      {/* Cyber Security Hero Header */}
      <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-slate-950 p-6 text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-12 w-72 h-72 rounded-full bg-emerald-500/15 blur-3xl huntara-bg-orb-a"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-12 w-80 h-80 rounded-full bg-cyan-500/15 blur-3xl huntara-bg-orb-b"
        />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-7 h-7 text-emerald-400" />
            </div>
            <div>
              <div className="text-xs font-semibold tracking-wide text-emerald-400 uppercase">
                Pusat Pertahanan &amp; Audit Siber SIM-HUNTARA NTT
              </div>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white mt-0.5">
                Cyber Security &amp; Analisis Keamanan AI
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
                Perlindungan berlapis mencakup penguncian klik kanan, proteksi shortcut inspeksi, HTTP security headers,
                rate limiter API, validasi upload &amp; SSRF, serta analisis keamanan cerdas berbasis AI.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => handleRunAudit(false)}
              disabled={isAuditing}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-slate-800 border border-slate-700 rounded-lg hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 ${isAuditing ? 'animate-spin' : ''}`} />
              <span>{isAuditing ? 'Memindai...' : 'Pindai Sistem'}</span>
            </button>

            <button
              type="button"
              onClick={handleRunAiAnalysis}
              disabled={isAnalyzingAi}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-500 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <Sparkles className={`w-3.5 h-3.5 ${isAnalyzingAi ? 'animate-spin' : ''}`} />
              <span>{isAnalyzingAi ? 'Menganalisis AI...' : 'Analisis Keamanan AI'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadSecurityReport}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-slate-200 bg-slate-900 border border-slate-700 rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-amber-400" />
              <span>Ekspor Audit</span>
            </button>
          </div>
        </div>
      </div>

      {/* 4 Cyber KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-emerald-200/90 rounded-xl p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <MousePointerClick className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-500">Proteksi Klik Kanan</div>
            <div className="text-base font-bold text-slate-900 mt-0.5">
              {securityConfig.blockRightClick ? 'TERKUNCI (NON-AKTIF)' : 'TERBUKA'}
            </div>
            <div className="text-[11px] font-mono text-emerald-700 tabular-nums">
              {blockedAttempts} percobaan diblokir
            </div>
          </div>
        </div>

        <div className="bg-white border border-sky-200/90 rounded-xl p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-500">Skor Ketahanan Sistem</div>
            <div className="text-xl font-bold font-mono text-slate-900 tabular-nums mt-0.5">
              {effectiveScore}
              <span className="text-xs font-semibold text-slate-400"> / 100</span>
            </div>
            <div className="text-[11px] text-sky-700 font-medium">
              {auditReport ? `${auditReport.checks.filter((c) => c.status === 'AMAN').length}/${auditReport.checks.length} kontrol aman` : 'Siap dipindai'}
            </div>
          </div>
        </div>

        <div className="bg-white border border-amber-200/90 rounded-xl p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <FileWarning className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-500">Anomali Data &amp; Dokumen</div>
            <div className="text-xl font-bold font-mono text-slate-900 tabular-nums mt-0.5">
              {totalAnomalies} <span className="text-xs font-semibold text-slate-500">temuan</span>
            </div>
            <div className="text-[11px] text-amber-700 font-medium">
              NIK ganda/kosong, foto 100% &amp; bank
            </div>
          </div>
        </div>

        <div className="bg-white border border-violet-200/90 rounded-xl p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center shrink-0">
            <Server className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-500">Firewall API &amp; Headers</div>
            <div className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
              {auditReport?.activeHeaders.length ?? 5} Security Headers
            </div>
            <div className="text-[11px] font-mono text-violet-700">
              Rate limit 120 req/mnt · SSRF Guard
            </div>
          </div>
        </div>
      </div>

      {/* Main 2-Column Workspace: AI Security Analyst + Client Lock Controls */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Gemini AI Security Analyst (7 cols) */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 bg-gradient-to-r from-emerald-50/70 via-white to-cyan-50/60 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <Cpu className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Analisis Keamanan Pintar (Tanpa API Key)</h3>
                <p className="text-xs text-slate-500">
                  Mesin heuristik siber lokal — menganalisis server, privasi NIK, dan integritas pencairan tanpa API eksternal
                </p>
              </div>
            </div>
          </div>

          <div className="p-5 space-y-4">
            <div className="flex flex-wrap gap-2">
              {FOCUS_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setFocusPrompt(preset.prompt)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                    focusPrompt === preset.prompt
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={focusPrompt}
                onChange={(e) => setFocusPrompt(e.target.value)}
                placeholder="Masukkan fokus analisis keamanan atau pertanyaan audit..."
                className="flex-1 px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
              />
              <button
                type="button"
                onClick={handleRunAiAnalysis}
                disabled={isAnalyzingAi}
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <Sparkles className={`w-4 h-4 ${isAnalyzingAi ? 'animate-spin' : ''}`} />
                <span>{isAnalyzingAi ? 'Menganalisis...' : 'Jalankan Analisis AI'}</span>
              </button>
            </div>

            {aiError && (
              <div className="p-4 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">Analisis AI Tidak Dapat Dijalankan</div>
                  <p className="mt-0.5">{aiError}</p>
                </div>
              </div>
            )}

            {!aiResult && !isAnalyzingAi && !aiError && (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center space-y-2">
                <Shield className="w-8 h-8 text-emerald-600 mx-auto" />
                <div className="text-sm font-bold text-slate-800">Siap Menganalisis Postur Keamanan Sistem</div>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Klik tombol &ldquo;Jalankan Analisis AI&rdquo; untuk mendapatkan evaluasi tingkat risiko, deteksi potensi celah
                  data BNBA/pencairan, dan rekomendasi mitigasi prioritas.
                </p>
              </div>
            )}

            {isAnalyzingAi && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-6 flex items-center gap-3.5 text-xs text-emerald-900">
                <RefreshCw className="w-5 h-5 text-emerald-600 animate-spin shrink-0" />
                <div>
                  <div className="font-bold text-sm">Analis Keamanan AI sedang memproses telemetri...</div>
                  <div className="text-emerald-700 mt-0.5">
                    Memeriksa integritas {clientLocalMetrics.activeUnits} unit aktif, {clientLocalMetrics.totalBatches} batch pencairan,
                    serta kebijakan pertahanan server &amp; klien.
                  </div>
                </div>
              </div>
            )}

            {aiResult && !isAnalyzingAi && (
              <div className="space-y-4 huntara-detail-reveal">
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2.5 py-1 text-xs font-bold rounded-md border ${
                          riskToneMap[aiResult.tingkatRisiko] || riskToneMap.RENDAH
                        }`}
                      >
                        RISIKO {aiResult.tingkatRisiko}
                      </span>
                      <span className="text-xs font-mono font-semibold text-slate-500">
                        Model: {aiResult.model}
                      </span>
                    </div>
                    <div className="text-sm font-bold font-mono tabular-nums text-slate-900">
                      Skor AI: <span className="text-emerald-700">{aiResult.skorKeamanan}/100</span>
                    </div>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">{aiResult.ringkasanEksekutif}</p>
                </div>

                {aiResult.temuanUtama.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                      Temuan &amp; Evaluasi Keamanan
                    </div>
                    {aiResult.temuanUtama.map((item, idx) => (
                      <div key={idx} className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs font-bold text-slate-900">{item.judul}</div>
                          <span
                            className={`px-2 py-0.5 text-[11px] font-bold rounded border ${
                              riskToneMap[String(item.tingkat || '').toUpperCase()] || riskToneMap.RENDAH
                            }`}
                          >
                            {item.tingkat} · {item.kategori}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">{item.deskripsi}</p>
                        <div className="text-xs text-emerald-800 bg-emerald-50/70 border border-emerald-100 rounded-md px-2.5 py-1.5">
                          <strong>Mitigasi:</strong> {item.mitigasi}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="rounded-lg border border-indigo-100 bg-indigo-50/50 p-3.5 space-y-2">
                    <div className="text-xs font-bold text-indigo-900 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-indigo-600" />
                      <span>Rekomendasi Prioritas</span>
                    </div>
                    <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
                      {aiResult.rekomendasiPrioritas.map((rec, i) => (
                        <li key={i}>{rec}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-lg border border-cyan-100 bg-cyan-50/50 p-3.5 space-y-2">
                    <div className="text-xs font-bold text-cyan-900 flex items-center gap-1.5">
                      <Lock className="w-4 h-4 text-cyan-600" />
                      <span>Evaluasi Privasi Data &amp; NIK</span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">{aiResult.catatanPrivasiData}</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right: Client Hardening Controls & Right-Click Lock Test (5 cols) */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 bg-gradient-to-r from-orange-50/70 via-white to-amber-50/50 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-600 text-white flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Proteksi Browser &amp; Anti Klik Kanan</h3>
              <p className="text-xs text-slate-500">Kebijakan pengamanan klien aktif di seluruh halaman aplikasi</p>
            </div>
          </div>

          <div className="p-5 space-y-3.5">
            <label className="flex items-start justify-between gap-3 p-3.5 rounded-xl border border-slate-200 hover:border-orange-200 bg-slate-50/50 cursor-pointer">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                  <MousePointerClick className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">Nonaktifkan Klik Kanan (Global)</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Memblokir menu konteks klik kanan pada seluruh halaman, foto dokumentasi, dan berkas BNBA.
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={securityConfig.blockRightClick}
                onChange={(e) => onUpdateSecurityConfig({ blockRightClick: e.target.checked })}
                className="mt-1 h-4 w-4 accent-emerald-600 rounded cursor-pointer shrink-0"
              />
            </label>

            <label className="flex items-start justify-between gap-3 p-3.5 rounded-xl border border-slate-200 hover:border-orange-200 bg-slate-50/50 cursor-pointer">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center shrink-0 mt-0.5">
                  <Terminal className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">Blokir Shortcut Inspect &amp; View Source</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Mencegah tombol F12, Ctrl+U, serta Ctrl+Shift+I / J / C di browser pengguna.
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={securityConfig.blockDevShortcuts}
                onChange={(e) => onUpdateSecurityConfig({ blockDevShortcuts: e.target.checked })}
                className="mt-1 h-4 w-4 accent-sky-600 rounded cursor-pointer shrink-0"
              />
            </label>

            <label className="flex items-start justify-between gap-3 p-3.5 rounded-xl border border-slate-200 hover:border-orange-200 bg-slate-50/50 cursor-pointer">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-violet-100 text-violet-700 flex items-center justify-center shrink-0 mt-0.5">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">Proteksi Drag Aset Foto &amp; Logo</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Mencegah seret-lepas langsung gambar dokumentasi dan stempel perusahaan keluar jendela.
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={securityConfig.protectImageDrag}
                onChange={(e) => onUpdateSecurityConfig({ protectImageDrag: e.target.checked })}
                className="mt-1 h-4 w-4 accent-violet-600 rounded cursor-pointer shrink-0"
              />
            </label>

            <label className="flex items-start justify-between gap-3 p-3.5 rounded-xl border border-slate-200 hover:border-orange-200 bg-slate-50/50 cursor-pointer">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
                  <EyeOff className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">Penyamaran NIK Saat Tampil Ringkas</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Menandai kebijakan privasi perlindungan digit NIK/KK pada tampilan daftar publik.
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={securityConfig.maskSensitiveNik}
                onChange={(e) => onUpdateSecurityConfig({ maskSensitiveNik: e.target.checked })}
                className="mt-1 h-4 w-4 accent-amber-600 rounded cursor-pointer shrink-0"
              />
            </label>

            {/* Right-Click Live Test Zone */}
            <div className="rounded-xl border border-dashed border-emerald-300 bg-emerald-50/60 p-4 text-center space-y-1.5">
              <div className="text-xs font-bold text-emerald-900 flex items-center justify-center gap-1.5">
                <MousePointerClick className="w-4 h-4 text-emerald-700" />
                <span>Zona Uji Proteksi Klik Kanan</span>
              </div>
              <p className="text-[11px] text-emerald-800">
                Coba klik kanan di area kotak ini atau di mana saja pada aplikasi. Status:{' '}
                <strong className="font-mono">
                  {securityConfig.blockRightClick ? 'DIBLOKIR AKTIF' : 'NON-AKTIF'}
                </strong>{' '}
                · Total dicegah: <strong className="font-mono tabular-nums">{blockedAttempts}x</strong>
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Bottom 2 Columns: Server & Data Hygiene Audit + Live Security Event Log */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Server Audit Checks (7 cols) */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Hasil Audit Infrastruktur &amp; Integritas Data BNBA</h3>
                <p className="text-[11px] text-slate-500">
                  {auditReport
                    ? `Terakhir dipindai: ${new Date(auditReport.scannedAt).toLocaleString('id-ID')}`
                    : 'Memuat hasil pemindaian server...'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleRunAudit(false)}
              disabled={isAuditing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isAuditing ? 'animate-spin' : ''}`} />
              <span>Segarkan Audit</span>
            </button>
          </div>

          <div className="p-5 space-y-3">
            {auditError && (
              <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>{auditError}</span>
              </div>
            )}

            {(auditReport?.checks || []).map((chk) => {
              const st = checkStatusStyle[chk.status] || checkStatusStyle.AMAN;
              return (
                <div
                  key={chk.id}
                  className="rounded-lg border border-slate-200 p-3.5 flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className={`w-8 h-8 rounded-lg ${st.iconWrap} flex items-center justify-center shrink-0 mt-0.5`}>
                      {chk.status === 'AMAN' ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        <AlertTriangle className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900">{chk.title}</div>
                      <div className="text-xs text-slate-600 mt-0.5">{chk.detail}</div>
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 text-[11px] font-bold rounded border shrink-0 ${st.badge}`}>
                    {chk.status}
                  </span>
                </div>
              );
            })}

            {auditReport && (
              <div className="pt-2 border-t border-slate-100">
                <div className="text-[11px] font-semibold text-slate-500 mb-2">
                  HTTP Security Headers Aktif di Server:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {auditReport.activeHeaders.map((h) => (
                    <span
                      key={h}
                      className="px-2 py-1 text-[11px] font-mono bg-slate-100 text-slate-700 rounded border border-slate-200"
                    >
                      {h}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Live Security Event Log (5 cols) */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-slate-900 text-emerald-400 flex items-center justify-center shrink-0">
                <Activity className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Monitor Aktivitas Keamanan</h3>
                <p className="text-[11px] text-slate-500">Catatan kejadian &amp; pemblokiran real-time</p>
              </div>
            </div>
            {securityEvents.length > 0 && (
              <button
                type="button"
                onClick={onClearSecurityEvents}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:text-rose-700 hover:bg-rose-50 rounded-md cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Bersihkan</span>
              </button>
            )}
          </div>

          <div className="p-4 max-h-[380px] overflow-y-auto space-y-2">
            {securityEvents.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                Belum ada kejadian keamanan tercatat pada sesi ini.
              </div>
            ) : (
              securityEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-2.5 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        ev.severity === 'CRITICAL'
                          ? 'bg-rose-100 text-rose-700'
                          : ev.severity === 'WARNING'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {ev.source} · {ev.type}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400 tabular-nums">{ev.timestamp}</span>
                  </div>
                  <div className="text-slate-700">{ev.message}</div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
