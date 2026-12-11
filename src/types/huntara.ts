export type DocSlotKey =
  | 'foto0'
  | 'foto0_samping'
  | 'foto0_dalam'
  | 'foto0_mck'
  | 'foto50'
  | 'foto50_samping'
  | 'foto50_dalam'
  | 'foto50_mck'
  | 'foto100_1'
  | 'foto100_samping'
  | 'foto100_2'
  | 'foto100_3';

export interface DocSlotMeta {
  key: DocSlotKey;
  stage: '0%' | '50%' | '100%';
  angle: string;
  label: string;
  sheetHeader: string;
}

export const DOC_SLOTS: DocSlotMeta[] = [
  { key: 'foto0', stage: '0%', angle: 'Tampak Depan', label: '0% Depan', sheetHeader: 'FOTO_0_DEPAN' },
  { key: 'foto0_samping', stage: '0%', angle: 'Tampak Samping', label: '0% Samping', sheetHeader: 'FOTO_0_SAMPING' },
  { key: 'foto0_dalam', stage: '0%', angle: 'Bagian Dalam', label: '0% Dalam', sheetHeader: 'FOTO_0_DALAM' },
  { key: 'foto0_mck', stage: '0%', angle: 'MCK / Sanitasi', label: '0% MCK', sheetHeader: 'FOTO_0_MCK' },
  { key: 'foto50', stage: '50%', angle: 'Tampak Depan', label: '50% Depan', sheetHeader: 'FOTO_50_DEPAN' },
  { key: 'foto50_samping', stage: '50%', angle: 'Tampak Samping', label: '50% Samping', sheetHeader: 'FOTO_50_SAMPING' },
  { key: 'foto50_dalam', stage: '50%', angle: 'Bagian Dalam', label: '50% Dalam', sheetHeader: 'FOTO_50_DALAM' },
  { key: 'foto50_mck', stage: '50%', angle: 'MCK / Sanitasi', label: '50% MCK', sheetHeader: 'FOTO_50_MCK' },
  { key: 'foto100_1', stage: '100%', angle: 'Tampak Depan', label: '100% Depan', sheetHeader: 'FOTO_100_DEPAN' },
  { key: 'foto100_samping', stage: '100%', angle: 'Tampak Samping', label: '100% Samping', sheetHeader: 'FOTO_100_SAMPING' },
  { key: 'foto100_2', stage: '100%', angle: 'Bagian Dalam', label: '100% Dalam', sheetHeader: 'FOTO_100_DALAM' },
  { key: 'foto100_3', stage: '100%', angle: 'MCK / Sanitasi', label: '100% MCK', sheetHeader: 'FOTO_100_MCK' },
];

export interface RabItem {
  no: number;
  uraian: string;
  bobot: number;
  p0: number;
  p50: number;
  p100: number;
  keterangan: string;
}

export interface LockerPhoto {
  id: string;
  url: string;
  timestamp: string;
  dateStr: string;
  gps?: string;
}

export type StatusTagihan = 'BELUM_DITAGIHKAN' | 'DIAJUKAN' | 'CAIR';

export interface Unit {
  id: string;
  vendorId: string;
  noBnba: number;
  noInsitu: string;
  nama: string;
  nik: string;
  noKk: string;
  rt: string;
  desa: string;
  kecamatan: string;
  kabupaten: string;
  provinsi: string;
  tambahan?: boolean;
  batal?: boolean;
  alasanBatal?: string;
  ttl?: string;
  noHp?: string;
  koordinatGps?: string;
  progres: number;
  check0: boolean;
  check50: boolean[];
  check100: boolean[];
  foto0: string;
  foto0_samping?: string;
  foto0_dalam?: string;
  foto0_mck?: string;
  foto50: string;
  foto50_samping?: string;
  foto50_dalam?: string;
  foto50_mck?: string;
  foto100_1: string;
  foto100_samping?: string;
  foto100_2: string;
  foto100_3: string;
  perubahanDenah?: boolean;
  keteranganDenah?: string;
  alasanPerubahan?: string;
  tglPernyataan?: string;
  namaKepalaDesa?: string;
  jabatanKepalaDesa?: string;
  fotoSuratPernyataan?: string;
  batchId?: string | null;
  statusTagihan: StatusTagihan;
  folderDriveUrl?: string;
  tanggalUpdateSheet?: string;
  kantungFoto?: LockerPhoto[];
}

export interface Vendor {
  id: string;
  nama: string;
  subJudul: string;
  direktur: string;
  jabatan: string;
  alamat: string;
  telepon?: string;
  kotaTtd: string;
  kodeSurat: string;
  kabupaten: string;
  provinsi: string;
  namaBank: string;
  noRekening: string;
  atasNamaRekening: string;
  npwp?: string;
  hargaSatuan: number;
  ppnPersen: number;
  pphPersen: number;
  logoUrl?: string;
  kopSuratUrl?: string;
  ttdStempelUrl?: string;
  spesimenUrl?: string;
  logoProvinsiUrl?: string;
  logoKabupatenUrl?: string;
}

export interface Batch {
  id: string;
  vendorId: string;
  namaBatch: string;
  unitIds: string[];
  jumlahUnit: number;
  hargaSatuan: number;
  totalBruto: number;
  dpp: number;
  ppn: number;
  pph: number;
  netto: number;
  noInvoice: string;
  tglInvoice: string;
  noSpp: string;
  tglSpp: string;
  noSps: string;
  tglSps: string;
  noPemeriksaan?: string;
  tglPemeriksaan?: string;
  tglCoverDokumentasi: string;
  catatan?: string;
  status: 'DIAJUKAN' | 'VERIFIKASI' | 'CAIR';
  createdAt: string;
}

export interface UserAccount {
  id: string;
  username: string;
  email: string;
  passwordHash?: string;
  clientVerifier?: string;
  nama: string;
  perusahaan: string;
  jabatan: string;
  vendorId: string;
  role: 'admin' | 'vendor';
  createdAt?: string;
}

export interface AppSettings {
  namaAplikasi: string;
  subJudulAplikasi: string;
  namaPaketDefault: string;
  kepadaYth: string;
  cqPejabat: string;
  satkeruraian: string;
  alamatTujuanSurat: string;
  minimalUnitTagihan: number;
  pekerjaan0: string[];
  pekerjaan50: string[];
  pekerjaan100: string[];
  itemRab: RabItem[];
  webhookUrl: string;
  targetDriveFolderId?: string;
  spreadsheetId?: string;
  spreadsheetName?: string;
}

export interface DatabaseState {
  settings: AppSettings;
  vendors: Vendor[];
  units: Unit[];
  batches: Batch[];
  users: UserAccount[];
  serverInfo?: {
    port: number;
    localUrl: string;
    lanUrls: string[];
    timestamp: string;
  };
}

export interface GoogleSheetRow {
  ID_UNIT?: string;
  NO_BNBA?: string | number;
  NAMA_PENERIMA?: string;
  NIK?: string;
  NO_KK?: string;
  RT?: string;
  DESA?: string;
  KECAMATAN?: string;
  KABUPATEN?: string;
  VENDOR_PELAKSANA?: string;
  PROGRES_PERSEN?: string | number;
  STATUS_TAGIHAN?: string;
  FOTO_0_DEPAN?: string;
  FOTO_0_SAMPING?: string;
  FOTO_0_DALAM?: string;
  FOTO_0_MCK?: string;
  FOTO_50_DEPAN?: string;
  FOTO_50_SAMPING?: string;
  FOTO_50_DALAM?: string;
  FOTO_50_MCK?: string;
  FOTO_100_DEPAN?: string;
  FOTO_100_SAMPING?: string;
  FOTO_100_DALAM?: string;
  FOTO_100_MCK?: string;
  PERUBAHAN_DENAH?: string;
  KETERANGAN_DENAH?: string;
  TANGGAL_UPDATE?: string;
  FOLDER_GOOGLE_DRIVE?: string;
  [key: string]: unknown;
}

export type ActiveTab =
  | 'dashboard'
  | 'units'
  | 'sheets'
  | 'batches'
  | 'print'
  | 'vendors'
  | 'security';

export interface SecurityConfig {
  blockRightClick: boolean;
  blockDevShortcuts: boolean;
  protectImageDrag: boolean;
  maskSensitiveNik: boolean;
}

export interface SecurityEventItem {
  id: string;
  timestamp: string;
  source: 'CLIENT' | 'SERVER' | 'AI';
  type:
    | 'CONTEXT_MENU_BLOCKED'
    | 'SHORTCUT_BLOCKED'
    | 'AUDIT_SCAN'
    | 'AI_ANALYSIS'
    | 'RATE_LIMIT'
    | 'POLICY_UPDATE'
    | 'LOGIN_SUCCESS'
    | 'LOGIN_FAILED'
    | 'LOGIN_LOCKOUT'
    | 'LOGOUT'
    | 'BOT_HONEYPOT_BLOCKED';
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  message: string;
}

export interface SecurityAuditCheck {
  id: string;
  category: 'INFRASTRUKTUR' | 'API_JARINGAN' | 'DATA_BNBA' | 'KEUANGAN' | 'PRIVASI';
  title: string;
  status: 'AMAN' | 'PERINGATAN' | 'RISIKO';
  detail: string;
}

export interface ServerAuditReport {
  ok: boolean;
  scannedAt: string;
  score: number;
  geminiConfigured: boolean;
  activeHeaders: string[];
  rateLimitRule: string;
  uploadCount: number;
  checks: SecurityAuditCheck[];
  dataMetrics: {
    totalUnits: number;
    activeUnits: number;
    duplicateNikCount: number;
    missingNikCount: number;
    completedWithoutPhotoCount: number;
    vendorsMissingBankCount: number;
    totalBatches: number;
    webhookValidHttps: boolean;
  };
}

export interface AiSecurityFinding {
  judul: string;
  tingkat: 'RENDAH' | 'SEDANG' | 'TINGGI' | 'KRITIS';
  kategori: string;
  deskripsi: string;
  mitigasi: string;
}

export interface AiSecurityAnalysisResult {
  ok: boolean;
  analyzedAt: string;
  model: string;
  tingkatRisiko: 'RENDAH' | 'SEDANG' | 'TINGGI' | 'KRITIS';
  skorKeamanan: number;
  ringkasanEksekutif: string;
  temuanUtama: AiSecurityFinding[];
  rekomendasiPrioritas: string[];
  catatanPrivasiData: string;
}

export type PrintDocType =
  | 'FULL_PACKAGE'
  | 'COVER'
  | 'PAPAN_NAMA'
  | 'INVOICE'
  | 'SPP'
  | 'SPS'
  | 'PEMERIKSAAN'
  | 'LAMPIRAN_PEMERIKSAAN'
  | 'BNBA_LIST'
  | 'DOKUMENTASI'
  | 'DENAH_ONLY';

export interface PrintConfig {
  mode: 'BATCH' | 'DESA' | 'VENDOR' | 'UNIT' | 'CUSTOM_DESA';
  batchId: string;
  vendorId: string;
  kecamatan: string;
  desa: string;
  singleUnitId: string;
  customDesaCounts?: Record<string, number>;
  docType: PrintDocType;
  taxMode: 'DPP' | 'DIRECT';
  showInvoiceTaxNumbers: boolean;
  overrideNoInvoice: string;
  overrideTglInvoice: string;
  overrideNoSpp: string;
  overrideTglSpp: string;
  overrideNoSps: string;
  overrideTglSps: string;
  overrideNoPemeriksaan?: string;
  overrideTglPemeriksaan?: string;
  overrideTglCover: string;
}
