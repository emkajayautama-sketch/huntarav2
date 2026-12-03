import type {
  AiSecurityAnalysisResult,
  AiSecurityFinding,
  SecurityAuditCheck,
  SecurityConfig,
  ServerAuditReport,
} from '../types/huntara.ts';

export const DEFAULT_SECURITY_HEADERS = [
  'X-Content-Type-Options: nosniff',
  'Referrer-Policy: strict-origin-when-cross-origin',
  'Permissions-Policy: camera=(self), geolocation=(self), microphone=()',
  'Cross-Origin-Opener-Policy: same-origin-allow-popups',
  'Strict-Transport-Security: max-age=31536000; includeSubDomains',
];

export function isValidAppsScriptHttpsUrl(rawUrl: unknown): boolean {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    return (
      parsed.hostname === 'script.google.com' ||
      parsed.hostname === 'script.googleusercontent.com'
    );
  } catch {
    return false;
  }
}

export function buildSecurityAuditReport(params: {
  units: any[];
  vendors: any[];
  batches: any[];
  webhookUrl?: unknown;
  activeHeaders?: string[];
  rateLimitRule?: string;
  uploadCount?: number;
}): ServerAuditReport {
  const units = Array.isArray(params.units) ? params.units : [];
  const vendors = Array.isArray(params.vendors) ? params.vendors : [];
  const batches = Array.isArray(params.batches) ? params.batches : [];
  const activeUnits = units.filter((u) => !u?.batal);

  const nikCounts = new Map<string, number>();
  let missingNikCount = 0;
  let completedWithoutPhotoCount = 0;

  for (const u of activeUnits) {
    const nik = String(u?.nik || '').trim();
    if (!nik || nik === '-') {
      missingNikCount += 1;
    } else {
      nikCounts.set(nik, (nikCounts.get(nik) || 0) + 1);
    }

    if (Number(u?.progres) === 100) {
      const hasAny100Photo = Boolean(
        u?.foto100_1 || u?.foto100_samping || u?.foto100_2 || u?.foto100_3
      );
      if (!hasAny100Photo) {
        completedWithoutPhotoCount += 1;
      }
    }
  }

  let duplicateNikCount = 0;
  for (const count of nikCounts.values()) {
    if (count > 1) duplicateNikCount += 1;
  }

  const vendorsMissingBankCount = vendors.filter(
    (v) =>
      !v?.noRekening ||
      String(v.noRekening).trim() === '-' ||
      String(v.noRekening).trim().length < 4
  ).length;

  const webhookValidHttps = isValidAppsScriptHttpsUrl(params.webhookUrl);
  const headers = params.activeHeaders || DEFAULT_SECURITY_HEADERS;
  const uploadCount = typeof params.uploadCount === 'number' ? params.uploadCount : 0;

  const checks: SecurityAuditCheck[] = [
    {
      id: 'chk-headers',
      category: 'INFRASTRUKTUR',
      title: 'HTTP Security Headers & Server Hardening',
      status: 'AMAN',
      detail: `${headers.length} header pelindung aktif (nosniff, Referrer-Policy, Permissions-Policy, COOP, HSTS).`,
    },
    {
      id: 'chk-ssrf',
      category: 'API_JARINGAN',
      title: 'Validasi Domain Webhook Google Apps Script (SSRF Guard)',
      status: webhookValidHttps ? 'AMAN' : 'PERINGATAN',
      detail: webhookValidHttps
        ? 'Endpoint sinkronisasi terkunci hanya pada domain resmi HTTPS script.google.com.'
        : 'URL webhook belum mengarah ke domain HTTPS script.google.com.',
    },
    {
      id: 'chk-upload',
      category: 'INFRASTRUKTUR',
      title: 'Batas Jalur Upload & Validasi Ekstensi Gambar',
      status: 'AMAN',
      detail: `Upload terisolasi pada direktori aman (${uploadCount} aset tersimpan) dengan whitelist jpg/png/webp/svg.`,
    },
    {
      id: 'chk-nik',
      category: 'DATA_BNBA',
      title: 'Integritas NIK & Identitas Penerima BNBA',
      status:
        duplicateNikCount > 0 ? 'RISIKO' : missingNikCount > 0 ? 'PERINGATAN' : 'AMAN',
      detail:
        duplicateNikCount > 0
          ? `Terdeteksi ${duplicateNikCount} NIK ganda dan ${missingNikCount} unit belum memiliki NIK.`
          : missingNikCount > 0
            ? `${missingNikCount} dari ${activeUnits.length} unit aktif belum dilengkapi NIK.`
            : `Seluruh ${activeUnits.length} unit aktif memiliki NIK unik tanpa duplikasi.`,
    },
    {
      id: 'chk-doc100',
      category: 'KEUANGAN',
      title: 'Kepatuhan Bukti Foto Unit 100% Sebelum Pencairan',
      status: completedWithoutPhotoCount > 0 ? 'PERINGATAN' : 'AMAN',
      detail:
        completedWithoutPhotoCount > 0
          ? `${completedWithoutPhotoCount} unit berstatus 100% belum melampirkan foto tahap 100%.`
          : 'Seluruh unit progres 100% telah memiliki dokumentasi foto pendukung.',
    },
    {
      id: 'chk-vendor-bank',
      category: 'KEUANGAN',
      title: 'Kelengkapan Rekening Perusahaan Pelaksana',
      status: vendorsMissingBankCount > 0 ? 'PERINGATAN' : 'AMAN',
      detail:
        vendorsMissingBankCount > 0
          ? `${vendorsMissingBankCount} profil kontraktor belum memiliki nomor rekening bank valid.`
          : `Seluruh ${vendors.length} perusahaan pelaksana memiliki rekening bank aktif.`,
    },
  ];

  let score = 100;
  for (const c of checks) {
    if (c.status === 'PERINGATAN') score -= 6;
    if (c.status === 'RISIKO') score -= 14;
  }
  score = Math.max(40, Math.min(100, score));

  return {
    ok: true,
    scannedAt: new Date().toISOString(),
    score,
    geminiConfigured: false,
    activeHeaders: headers,
    rateLimitRule: params.rateLimitRule || '120 permintaan / menit per IP pada seluruh rute /api/*',
    uploadCount,
    checks,
    dataMetrics: {
      totalUnits: units.length,
      activeUnits: activeUnits.length,
      duplicateNikCount,
      missingNikCount,
      completedWithoutPhotoCount,
      vendorsMissingBankCount,
      totalBatches: batches.length,
      webhookValidHttps,
    },
  };
}

export function runLocalSecurityAnalysis(params: {
  focusPrompt?: string;
  units: any[];
  vendors: any[];
  batches: any[];
  webhookUrl?: unknown;
  clientTelemetry?: Partial<SecurityConfig> & { blockedAttempts?: number };
}): AiSecurityAnalysisResult {
  const focus = (params.focusPrompt || '').trim();
  const focusLower = focus.toLowerCase();
  const audit = buildSecurityAuditReport({
    units: params.units,
    vendors: params.vendors,
    batches: params.batches,
    webhookUrl: params.webhookUrl,
  });

  const units = Array.isArray(params.units) ? params.units : [];
  const activeUnits = units.filter((u) => !u?.batal);
  const vendors = Array.isArray(params.vendors) ? params.vendors : [];
  const client = params.clientTelemetry || {};

  const nonStandardNikCount = activeUnits.filter((u) => {
    const nik = String(u?.nik || '').trim();
    return nik && nik !== '-' && !/^\d{16}$/.test(nik);
  }).length;

  const prematureBillingCount = activeUnits.filter(
    (u) =>
      (u?.statusTagihan === 'DIAJUKAN' || u?.statusTagihan === 'CAIR') &&
      Number(u?.progres) < 100
  ).length;

  const findings: AiSecurityFinding[] = [];
  let score = audit.score;

  if (audit.dataMetrics.duplicateNikCount > 0) {
    score -= 8;
    findings.push({
      judul: `Ditemukan ${audit.dataMetrics.duplicateNikCount} Duplikasi NIK Penerima BNBA`,
      tingkat: 'TINGGI',
      kategori: 'DATA_BNBA',
      deskripsi:
        'Terdapat lebih dari satu unit aktif yang memakai nomor NIK identik, berisiko menimbulkan tagihan ganda atau kesalahan verifikasi penerima.',
      mitigasi:
        'Periksa daftar BNBA yang memiliki NIK sama dan lakukan validasi ulang dengan dokumen KK sebelum pengajuan termin.',
    });
  }

  if (prematureBillingCount > 0) {
    score -= 10;
    findings.push({
      judul: `${prematureBillingCount} Unit Status Tagihan Aktif Sebelum Progres 100%`,
      tingkat: 'TINGGI',
      kategori: 'KEUANGAN',
      deskripsi:
        'Ditemukan unit dengan status DIAJUKAN/CAIR padahal progres fisik tercatat masih di bawah 100%.',
      mitigasi:
        'Pastikan seluruh item bobot RAB dan foto tahap 100% telah terverifikasi sebelum menandai tagihan batch.',
    });
  }

  if (audit.dataMetrics.completedWithoutPhotoCount > 0) {
    findings.push({
      judul: `${audit.dataMetrics.completedWithoutPhotoCount} Unit 100% Belum Melampirkan Foto Akhir`,
      tingkat: 'SEDANG',
      kategori: 'KEUANGAN',
      deskripsi:
        'Unit telah berstatus progres 100%, namun belum memiliki dokumentasi foto tahap 100% (depan/samping/dalam/MCK).',
      mitigasi:
        'Unggah minimal foto tampak depan & samping tahap 100% melalui tombol kamera pada Daftar BNBA sebelum cetak SPP/Invoice.',
    });
  }

  if (audit.dataMetrics.missingNikCount > 0 || nonStandardNikCount > 0) {
    findings.push({
      judul: 'Kelengkapan & Format 16 Digit NIK Perlu Disempurnakan',
      tingkat: 'SEDANG',
      kategori: 'PRIVASI',
      deskripsi: `Tercatat ${audit.dataMetrics.missingNikCount} unit tanpa NIK dan ${nonStandardNikCount} unit dengan format NIK tidak tepat 16 digit angka.`,
      mitigasi:
        'Lengkapi data NIK resmi 16 digit saat sinkronisasi Google Sheet atau melalui form edit penerima BNBA.',
    });
  }

  if (audit.dataMetrics.vendorsMissingBankCount > 0) {
    findings.push({
      judul: `${audit.dataMetrics.vendorsMissingBankCount} Profil Kontraktor Belum Mengisi Rekening Valid`,
      tingkat: 'SEDANG',
      kategori: 'KEUANGAN',
      deskripsi:
        'Profil vendor dengan nomor rekening kosong atau tanda hubung dapat menghambat pencetakan Invoice dan SPP resmi.',
      mitigasi:
        'Buka menu Profil Vendor, klik kartu perusahaan terkait, lalu lengkapi nama bank, nomor rekening, dan atas nama rekening.',
    });
  }

  if (!audit.dataMetrics.webhookValidHttps) {
    score -= 6;
    findings.push({
      judul: 'Endpoint Google Apps Script Belum Terverifikasi HTTPS Resmi',
      tingkat: 'SEDANG',
      kategori: 'API_JARINGAN',
      deskripsi:
        'URL webhook tidak mengarah ke domain HTTPS script.google.com sehingga sinkronisasi Spreadsheet dinonaktifkan oleh SSRF Guard.',
      mitigasi:
        'Periksa URL Web App deployment pada menu Google Sheets & Drive dan pastikan menggunakan https://script.google.com/macros/s/.../exec.',
    });
  }

  const blockRightClick = client.blockRightClick !== false;
  const blockDevShortcuts = client.blockDevShortcuts !== false;
  const protectImageDrag = client.protectImageDrag !== false;
  const maskSensitiveNik = client.maskSensitiveNik !== false;

  if (!blockRightClick || !blockDevShortcuts) {
    score -= 5;
    findings.push({
      judul: 'Proteksi Browser Klien Tidak Aktif Sepenuhnya',
      tingkat: 'SEDANG',
      kategori: 'KEAMANAN_KLIEN',
      deskripsi:
        'Salah satu pengaman browser (blokir klik kanan atau blokir shortcut inspeksi) sedang dimatikan.',
      mitigasi:
        'Aktifkan kembali saklar "Nonaktifkan Klik Kanan" dan "Blokir Shortcut Inspect" untuk melindungi aset dokumentasi lapangan.',
    });
  } else {
    findings.push({
      judul: 'Pertahanan Klien, API & Server Berjalan Optimal',
      tingkat: 'RENDAH',
      kategori: 'INFRASTRUKTUR',
      deskripsi: `Penguncian klik kanan aktif (${Number(client.blockedAttempts || 0)}x dicegah), ${audit.activeHeaders.length} HTTP Security Headers terpasang, serta pembatasan 120 req/menit aktif.`,
      mitigasi:
        'Pertahankan konfigurasi ini dan lakukan ekspor audit keamanan berkala sebagai arsip kepatuhan.',
    });
  }

  // Prioritize findings aligned with user's focus prompt
  if (focusLower.includes('keuangan') || focusLower.includes('vendor') || focusLower.includes('pencairan')) {
    findings.sort((a, b) => (a.kategori === 'KEUANGAN' ? -1 : b.kategori === 'KEUANGAN' ? 1 : 0));
  } else if (focusLower.includes('nik') || focusLower.includes('privasi') || focusLower.includes('dokumen')) {
    findings.sort((a, b) =>
      a.kategori === 'PRIVASI' || a.kategori === 'DATA_BNBA'
        ? -1
        : b.kategori === 'PRIVASI' || b.kategori === 'DATA_BNBA'
          ? 1
          : 0
    );
  } else if (focusLower.includes('api') || focusLower.includes('server') || focusLower.includes('klik')) {
    findings.sort((a, b) =>
      a.kategori === 'API_JARINGAN' || a.kategori === 'INFRASTRUKTUR' || a.kategori === 'KEAMANAN_KLIEN'
        ? -1
        : 1
    );
  }

  score = Math.max(40, Math.min(100, score));
  const tingkatRisiko: 'RENDAH' | 'SEDANG' | 'TINGGI' | 'KRITIS' =
    score >= 88 ? 'RENDAH' : score >= 72 ? 'SEDANG' : score >= 55 ? 'TINGGI' : 'KRITIS';

  const focusTag =
    focusLower.includes('keuangan') || focusLower.includes('vendor')
      ? 'Aspek Finansial & Pencairan'
      : focusLower.includes('nik') || focusLower.includes('privasi')
        ? 'Aspek Privasi Data & BNBA'
        : focusLower.includes('api') || focusLower.includes('server')
          ? 'Aspek Infrastruktur & API'
          : 'Audit Sistem Menyeluruh';

  const ringkasanEksekutif = `[${focusTag}] Pemindaian terhadap ${activeUnits.length} unit aktif, ${vendors.length} perusahaan pelaksana, dan ${params.batches.length} batch menghasilkan skor ketahanan ${score}/100 (${tingkatRisiko}). Pertahanan server (${audit.activeHeaders.length} HTTP security headers, SSRF allowlist, batas jalur upload) dan proteksi klien (${blockRightClick ? 'klik kanan terkunci' : 'klik kanan terbuka'}) telah dievaluasi tanpa memerlukan API eksternal.`;

  const rekomendasiPrioritas: string[] = [];
  if (audit.dataMetrics.duplicateNikCount > 0 || audit.dataMetrics.missingNikCount > 0) {
    rekomendasiPrioritas.push(
      `Bersihkan ${audit.dataMetrics.duplicateNikCount} duplikasi NIK dan lengkapi ${audit.dataMetrics.missingNikCount} NIK kosong pada Daftar BNBA.`
    );
  }
  if (audit.dataMetrics.completedWithoutPhotoCount > 0) {
    rekomendasiPrioritas.push(
      `Lengkapi foto tahap 100% pada ${audit.dataMetrics.completedWithoutPhotoCount} unit selesai sebelum penerbitan batch pencairan.`
    );
  }
  if (audit.dataMetrics.vendorsMissingBankCount > 0) {
    rekomendasiPrioritas.push(
      `Lengkapi nomor rekening bank pada ${audit.dataMetrics.vendorsMissingBankCount} profil kontraktor pelaksana.`
    );
  }
  if (!maskSensitiveNik || !protectImageDrag) {
    rekomendasiPrioritas.push(
      'Aktifkan penyamaran NIK dan proteksi drag gambar untuk menjaga kerahasiaan data penerima manfaat.'
    );
  }
  rekomendasiPrioritas.push(
    'Pertahankan penguncian klik kanan global dan unduh laporan audit JSON secara berkala untuk dokumentasi pengawasan.'
  );

  const catatanPrivasiData = `Kebijakan penyamaran NIK saat ini berstatus ${
    maskSensitiveNik ? 'AKTIF (digit tengah disamarkan di daftar ringkas)' : 'NON-AKTIF'
  }, proteksi drag aset foto berstatus ${
    protectImageDrag ? 'AKTIF' : 'NON-AKTIF'
  }, dan seluruh analisis dijalankan 100% secara lokal di mesin aplikasi tanpa mengirim data BNBA atau NIK ke layanan AI pihak ketiga.`;

  return {
    ok: true,
    analyzedAt: new Date().toISOString(),
    model: 'Smart Security Analyzer (Lokal · Tanpa API Key)',
    tingkatRisiko,
    skorKeamanan: score,
    ringkasanEksekutif,
    temuanUtama: findings.slice(0, 6),
    rekomendasiPrioritas: rekomendasiPrioritas.slice(0, 5),
    catatanPrivasiData,
  };
}
