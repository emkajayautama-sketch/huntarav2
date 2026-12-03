import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  Building2,
  CreditCard,
  Edit3,
  FileCode2,
  FileSignature,
  Landmark,
  Layers,
  MapPin,
  Percent,
  Phone,
  Plus,
  Save,
  Upload,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';
import { AppSettings, RabItem, Vendor } from '../types/huntara';
import { formatRupiah } from '../utils/formatters';
import { api } from '../services/api';
import { PhotoSlideBanner, SlideBannerItem } from './PhotoSlideBanner';

interface VendorsViewProps {
  vendors: Vendor[];
  settings: AppSettings;
  onSaveVendor: (vendor: Vendor, isNew: boolean) => Promise<void>;
  onSaveRabItems: (items: RabItem[]) => Promise<void>;
  onNotify: (msg: string, type: 'success' | 'error' | 'info') => void;
}

interface VendorTheme {
  cardBorder: string;
  cardHover: string;
  stackBackBg: string;
  stackMidBg: string;
  orbA: string;
  orbB: string;
  logoFrame: string;
  logoFallbackIcon: string;
  accentBar: string;
  paperWrap: string;
  paperBackSheet: string;
  paperMidSheet: string;
  paperFrontSheet: string;
  paperLineTone: string;
  detailDivider: string;
  editButton: string;
  iconTilePrimary: string;
}

const VENDOR_THEMES: VendorTheme[] = [
  {
    cardBorder: 'border-orange-200/90',
    cardHover: 'hover:border-orange-300 hover:shadow-md hover:shadow-orange-950/5',
    stackBackBg: 'bg-orange-100/70 border-orange-200/80',
    stackMidBg: 'bg-amber-50/90 border-orange-200/90',
    orbA: 'bg-orange-200/45',
    orbB: 'bg-amber-200/40',
    logoFrame: 'border-orange-200 bg-white/95',
    logoFallbackIcon: 'text-orange-600',
    accentBar: 'bg-orange-500',
    paperWrap: 'bg-orange-100/80 group-hover:bg-orange-200/80 border-orange-200/90',
    paperBackSheet: 'bg-orange-300 border-orange-400/70',
    paperMidSheet: 'bg-amber-200 border-orange-300',
    paperFrontSheet: 'bg-white border-orange-400',
    paperLineTone: 'bg-orange-500',
    detailDivider: 'border-orange-100',
    editButton: 'bg-orange-600 hover:bg-orange-700 text-white',
    iconTilePrimary: 'bg-orange-100 text-orange-700',
  },
  {
    cardBorder: 'border-sky-200/90',
    cardHover: 'hover:border-sky-300 hover:shadow-md hover:shadow-sky-950/5',
    stackBackBg: 'bg-sky-100/70 border-sky-200/80',
    stackMidBg: 'bg-cyan-50/90 border-sky-200/90',
    orbA: 'bg-sky-200/45',
    orbB: 'bg-cyan-200/40',
    logoFrame: 'border-sky-200 bg-white/95',
    logoFallbackIcon: 'text-sky-600',
    accentBar: 'bg-sky-500',
    paperWrap: 'bg-sky-100/80 group-hover:bg-sky-200/80 border-sky-200/90',
    paperBackSheet: 'bg-sky-300 border-sky-400/70',
    paperMidSheet: 'bg-cyan-200 border-sky-300',
    paperFrontSheet: 'bg-white border-sky-400',
    paperLineTone: 'bg-sky-500',
    detailDivider: 'border-sky-100',
    editButton: 'bg-sky-600 hover:bg-sky-700 text-white',
    iconTilePrimary: 'bg-sky-100 text-sky-700',
  },
  {
    cardBorder: 'border-emerald-200/90',
    cardHover: 'hover:border-emerald-300 hover:shadow-md hover:shadow-emerald-950/5',
    stackBackBg: 'bg-emerald-100/70 border-emerald-200/80',
    stackMidBg: 'bg-teal-50/90 border-emerald-200/90',
    orbA: 'bg-emerald-200/45',
    orbB: 'bg-teal-200/40',
    logoFrame: 'border-emerald-200 bg-white/95',
    logoFallbackIcon: 'text-emerald-600',
    accentBar: 'bg-emerald-500',
    paperWrap: 'bg-emerald-100/80 group-hover:bg-emerald-200/80 border-emerald-200/90',
    paperBackSheet: 'bg-emerald-300 border-emerald-400/70',
    paperMidSheet: 'bg-teal-200 border-emerald-300',
    paperFrontSheet: 'bg-white border-emerald-400',
    paperLineTone: 'bg-emerald-500',
    detailDivider: 'border-emerald-100',
    editButton: 'bg-emerald-600 hover:bg-emerald-700 text-white',
    iconTilePrimary: 'bg-emerald-100 text-emerald-700',
  },
  {
    cardBorder: 'border-violet-200/90',
    cardHover: 'hover:border-violet-300 hover:shadow-md hover:shadow-violet-950/5',
    stackBackBg: 'bg-violet-100/70 border-violet-200/80',
    stackMidBg: 'bg-indigo-50/90 border-violet-200/90',
    orbA: 'bg-violet-200/45',
    orbB: 'bg-indigo-200/40',
    logoFrame: 'border-violet-200 bg-white/95',
    logoFallbackIcon: 'text-violet-600',
    accentBar: 'bg-violet-500',
    paperWrap: 'bg-violet-100/80 group-hover:bg-violet-200/80 border-violet-200/90',
    paperBackSheet: 'bg-violet-300 border-violet-400/70',
    paperMidSheet: 'bg-indigo-200 border-violet-300',
    paperFrontSheet: 'bg-white border-violet-400',
    paperLineTone: 'bg-violet-500',
    detailDivider: 'border-violet-100',
    editButton: 'bg-violet-600 hover:bg-violet-700 text-white',
    iconTilePrimary: 'bg-violet-100 text-violet-700',
  },
  {
    cardBorder: 'border-amber-200/90',
    cardHover: 'hover:border-amber-300 hover:shadow-md hover:shadow-amber-950/5',
    stackBackBg: 'bg-amber-100/70 border-amber-200/80',
    stackMidBg: 'bg-yellow-50/90 border-amber-200/90',
    orbA: 'bg-amber-200/45',
    orbB: 'bg-yellow-200/40',
    logoFrame: 'border-amber-200 bg-white/95',
    logoFallbackIcon: 'text-amber-600',
    accentBar: 'bg-amber-500',
    paperWrap: 'bg-amber-100/80 group-hover:bg-amber-200/80 border-amber-200/90',
    paperBackSheet: 'bg-amber-300 border-amber-400/70',
    paperMidSheet: 'bg-yellow-200 border-amber-300',
    paperFrontSheet: 'bg-white border-amber-400',
    paperLineTone: 'bg-amber-500',
    detailDivider: 'border-amber-100',
    editButton: 'bg-amber-600 hover:bg-amber-700 text-white',
    iconTilePrimary: 'bg-amber-100 text-amber-700',
  },
  {
    cardBorder: 'border-teal-200/90',
    cardHover: 'hover:border-teal-300 hover:shadow-md hover:shadow-teal-950/5',
    stackBackBg: 'bg-teal-100/70 border-teal-200/80',
    stackMidBg: 'bg-emerald-50/90 border-teal-200/90',
    orbA: 'bg-teal-200/45',
    orbB: 'bg-emerald-200/40',
    logoFrame: 'border-teal-200 bg-white/95',
    logoFallbackIcon: 'text-teal-600',
    accentBar: 'bg-teal-500',
    paperWrap: 'bg-teal-100/80 group-hover:bg-teal-200/80 border-teal-200/90',
    paperBackSheet: 'bg-teal-300 border-teal-400/70',
    paperMidSheet: 'bg-emerald-200 border-teal-300',
    paperFrontSheet: 'bg-white border-teal-400',
    paperLineTone: 'bg-teal-500',
    detailDivider: 'border-teal-100',
    editButton: 'bg-teal-600 hover:bg-teal-700 text-white',
    iconTilePrimary: 'bg-teal-100 text-teal-700',
  },
];

const StackedPaperIcon: React.FC<{ expanded: boolean; theme: VendorTheme }> = ({ expanded, theme }) => (
  <div
    className={`relative w-11 h-11 rounded-xl border ${theme.paperWrap} flex items-center justify-center shrink-0 transition-colors duration-300`}
    aria-hidden="true"
  >
    <div className={`relative w-6 h-7 ${expanded ? 'huntara-paper-bob-active' : ''}`}>
      {/* Bottom stacked sheet */}
      <span
        className={`absolute inset-0 rounded-[4px] border ${theme.paperBackSheet} transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          expanded
            ? '-translate-x-2 -translate-y-1 -rotate-12 scale-105'
            : 'translate-x-1 translate-y-1 rotate-6 group-hover:translate-x-1.5 group-hover:rotate-12'
        }`}
      />
      {/* Middle stacked sheet */}
      <span
        className={`absolute inset-0 rounded-[4px] border ${theme.paperMidSheet} transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          expanded
            ? 'translate-x-2 -translate-y-0.5 rotate-12 scale-105'
            : 'translate-x-0.5 translate-y-0.5 rotate-3 group-hover:translate-x-1 group-hover:-rotate-6'
        }`}
      />
      {/* Top front paper sheet with ruled lines */}
      <span
        className={`absolute inset-0 rounded-[4px] border ${theme.paperFrontSheet} shadow-xs flex flex-col justify-center gap-[3px] px-1 transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          expanded
            ? '-translate-y-1.5 scale-110 rotate-0'
            : 'translate-x-0 translate-y-0 group-hover:-translate-y-0.5'
        }`}
      >
        <span className={`block h-[2px] w-full rounded-full ${theme.paperLineTone} opacity-85`} />
        <span className="block h-[2px] w-3/4 rounded-full bg-slate-300" />
        <span className="block h-[2px] w-4/5 rounded-full bg-slate-300" />
      </span>
    </div>
  </div>
);

export const VendorsView: React.FC<VendorsViewProps> = ({
  vendors,
  settings,
  onSaveVendor,
  onSaveRabItems,
  onNotify,
}) => {
  const [editingVendor, setEditingVendor] = useState<Vendor | null>(null);
  const [isNewVendor, setIsNewVendor] = useState(false);
  const [showRabModal, setShowRabModal] = useState(false);
  const [rabDraft, setRabDraft] = useState<RabItem[]>(settings.itemRab || []);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [brokenLogos, setBrokenLogos] = useState<Record<string, boolean>>({});

  const toggleVendorCard = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const kpiStats = useMemo(() => {
    const totalVendors = vendors.length;
    const avgHarga =
      totalVendors > 0
        ? Math.round(vendors.reduce((acc, v) => acc + (Number(v.hargaSatuan) || 0), 0) / totalVendors)
        : 0;
    const avgPpn =
      totalVendors > 0
        ? (vendors.reduce((acc, v) => acc + (Number(v.ppnPersen) || 0), 0) / totalVendors).toFixed(1)
        : '0';
    const avgPph =
      totalVendors > 0
        ? (vendors.reduce((acc, v) => acc + (Number(v.pphPersen) || 0), 0) / totalVendors).toFixed(2)
        : '0';
    const bankReadyCount = vendors.filter((v) => v.noRekening && v.noRekening.trim() !== '-' && v.noRekening.trim().length > 2).length;
    const rabItems = settings.itemRab || [];
    const rabTotalBobot = rabItems.reduce((acc, item) => acc + (Number(item.bobot) || 0), 0);
    return {
      totalVendors,
      avgHarga,
      avgPpn,
      avgPph,
      bankReadyCount,
      rabCount: rabItems.length,
      rabTotalBobot: Number(rabTotalBobot.toFixed(1)),
    };
  }, [vendors, settings.itemRab]);

  const openNewVendor = () => {
    setIsNewVendor(true);
    setEditingVendor({
      id: `vendor-${Date.now().toString(36)}`,
      nama: '',
      subJudul: 'KONTRAKTOR - LEVERANSIR',
      direktur: '',
      jabatan: 'Direktur',
      alamat: '',
      telepon: '',
      kotaTtd: 'Mbay',
      kodeSurat: 'VND',
      kabupaten: 'Kabupaten Nagekeo',
      provinsi: 'Provinsi Nusa Tenggara Timur',
      namaBank: 'Bank BRI',
      noRekening: '',
      atasNamaRekening: '',
      hargaSatuan: 33998000,
      ppnPersen: 11,
      pphPersen: 1.5,
      logoUrl: '/assets/logo-emka.svg',
      ttdStempelUrl: '',
    });
  };

  const scrollToVendorGrid = () => {
    document.getElementById('vendor-profiles-grid')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const vendorSlides: SlideBannerItem[] = useMemo(
    () => [
      {
        id: 'vendor-slide-1',
        number: '01',
        tabLabel: 'Profil CV',
        kicker: `Profil Mitra Pelaksana · ${kpiStats.totalVendors} Perusahaan Terdaftar`,
        title: 'Identitas Resmi Perusahaan & Kontraktor Pelaksana Huntara',
        subtitle:
          'Kelola logo perusahaan, tanda tangan direktur, wilayah kerja kabupaten, serta kode surat resmi untuk seluruh paket pencairan.',
        statPrimary: `${kpiStats.totalVendors} perusahaan aktif`,
        statSecondary: `${kpiStats.bankReadyCount} rekening siap pencairan`,
        imageSrc: '/src/assets/images/huntara_slide_unit_selesai_1796134497884.jpg',
        imageAlt: 'Jajaran unit Huntara karya kontraktor pelaksana di Nusa Tenggara Timur',
        ctaLabel: 'Lihat Profil CV',
        onAction: scrollToVendorGrid,
      },
      {
        id: 'vendor-slide-2',
        number: '02',
        tabLabel: 'Tarif Satuan',
        kicker: 'Standar Harga Satuan & Struktur Pajak Kontrak',
        title: 'Penetapan Harga Satuan Unit, PPN, dan PPh Terkalibrasi',
        subtitle:
          'Setiap perusahaan memiliki nilai kontrak per unit serta persentase PPN dan PPh yang terhubung otomatis ke kalkulator tagihan.',
        statPrimary: formatRupiah(kpiStats.avgHarga),
        statSecondary: `Rata-rata PPN ${kpiStats.avgPpn}% · PPh ${kpiStats.avgPph}%`,
        imageSrc: '/src/assets/images/huntara_slide_struktur_rangka_1796134499021.jpg',
        imageAlt: 'Struktur baja ringan dan konstruksi Huntara sesuai RAB kontrak',
        ctaLabel: 'Tambah Perusahaan',
        onAction: openNewVendor,
      },
      {
        id: 'vendor-slide-3',
        number: '03',
        tabLabel: 'Master RAB',
        kicker: 'Rincian Bobot Pekerjaan Konstruksi Huntara',
        title: `Master Bobot RAB ${kpiStats.rabCount} Komponen Pekerjaan`,
        subtitle:
          'Atur bobot persentase tiap uraian pekerjaan untuk tahap progres 50% hingga serah terima fisik 100% di lapangan.',
        statPrimary: `${kpiStats.rabCount} uraian RAB`,
        statSecondary: `Total bobot terkalibrasi ${kpiStats.rabTotalBobot}%`,
        imageSrc: '/src/assets/images/huntara_slide_lahan_awal_1796134496547.jpg',
        imageAlt: 'Tahap pengukuran awal dan pekerjaan pondasi sesuai rincian RAB Huntara',
        ctaLabel: 'Edit Bobot RAB',
        onAction: () => {
          setRabDraft(settings.itemRab || []);
          setShowRabModal(true);
        },
      },
      {
        id: 'vendor-slide-4',
        number: '04',
        tabLabel: 'Rekening',
        kicker: 'Integrasi Rekening Bank & Penomoran Surat Otomatis',
        title: 'Data Rekening Perusahaan untuk Dokumen Invoice, SPP & SPS',
        subtitle:
          'Pastikan nomor rekening bank, nama pemilik rekening, dan kota tanda tangan terverifikasi sebelum menerbitkan berkas tagihan.',
        statPrimary: `${kpiStats.bankReadyCount}/${kpiStats.totalVendors} rekening terisi`,
        statSecondary: 'Siap cetak kuitansi & invoice A4',
        imageSrc: '/src/assets/images/huntara_slide_verifikasi_lapangan_1796134499292.jpg',
        imageAlt: 'Verifikasi administrasi dan pemeriksaan dokumentasi lapangan Huntara',
        ctaLabel: 'Buka Daftar CV',
        onAction: () => {
          const allExpanded: Record<string, boolean> = {};
          vendors.forEach((v) => {
            allExpanded[v.id] = true;
          });
          setExpandedIds(allExpanded);
          scrollToVendorGrid();
        },
      },
      {
        id: 'vendor-slide-5',
        number: '05',
        tabLabel: 'Wilayah NTT',
        kicker: 'Sebaran Tugas Kontraktor Wilayah Nagekeo & Sekitarnya',
        title: 'Koordinasi Pelaksanaan Lapangan Lintas Desa & Kecamatan',
        subtitle:
          'Setiap perusahaan pelaksana terhubung dengan unit BNBA binaan, rekapitulasi desa, serta folder arsip dokumentasi Google Drive.',
        statPrimary: 'Provinsi NTT',
        statSecondary: `${kpiStats.totalVendors} mitra pelaksana aktif`,
        imageSrc: '/src/assets/images/huntara_slide_kawasan_desa_1796134498688.jpg',
        imageAlt: 'Kawasan hunian sementara desa yang telah dibangun di Provinsi NTT',
        ctaLabel: 'Lihat Kartu CV',
        onAction: scrollToVendorGrid,
      },
      {
        id: 'vendor-slide-6',
        number: '06',
        tabLabel: 'Logo & TTD',
        kicker: 'Kelengkapan Identitas Kop Surat & Stempel Digital',
        title: 'Unggah Logo Perusahaan & Stempel Digital untuk Berkas Resmi',
        subtitle:
          'Logo dan tanda tangan digital langsung tampil otomatis pada kop surat Invoice, Surat Permintaan Pembayaran, dan Kuitansi A4.',
        statPrimary: `${vendors.filter((v) => Boolean(v.logoUrl)).length}/${kpiStats.totalVendors} logo aktif`,
        statSecondary: 'Dukungan upload aset instan',
        imageSrc: '/src/assets/images/huntara_slide_siap_huni_1796134499428.jpg',
        imageAlt: 'Hunian sementara siap huni setelah selesai serah terima konstruksi',
        ctaLabel: 'Tambah Mitra Baru',
        onAction: openNewVendor,
      },
    ],
    [kpiStats, settings.itemRab, vendors]
  );

  const handleUploadAsset = async (
    file: File | undefined,
    field: 'logoUrl' | 'ttdStempelUrl' | 'logoProvinsiUrl' | 'logoKabupatenUrl',
    prefix: string
  ) => {
    if (!file || !editingVendor) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
      const dataUrl = String(e.target?.result || '');
      try {
        const res = await api.uploadImage(dataUrl, prefix);
        setEditingVendor({ ...editingVendor, [field]: res.url });
        onNotify('Gambar berhasil diunggah ke server.', 'success');
      } catch {
        setEditingVendor({ ...editingVendor, [field]: dataUrl });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveVendorForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVendor || !editingVendor.nama.trim()) return;
    await onSaveVendor(editingVendor, isNewVendor);
    setEditingVendor(null);
  };

  const handleSaveRab = async () => {
    await onSaveRabItems(rabDraft);
    setShowRabModal(false);
  };

  return (
    <div className="space-y-6">
      {/* 6-Slide Professional Banner */}
      <PhotoSlideBanner
        slides={vendorSlides}
        ariaLabel="Banner 6 slide profil perusahaan dan standar RAB Huntara"
        heightClass="h-[260px] sm:h-[300px] lg:h-[330px]"
      />

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="relative overflow-hidden bg-white border border-orange-200/80 rounded-xl p-4 flex items-center gap-3.5">
          <div className="pointer-events-none absolute -right-6 -top-6 w-24 h-24 rounded-full bg-orange-100/60 blur-xl huntara-bg-orb-a" />
          <div className="relative w-11 h-11 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div className="relative min-w-0">
            <div className="text-xs font-medium text-slate-500">Total Kontraktor</div>
            <div className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">
              {kpiStats.totalVendors} <span className="text-xs font-semibold text-slate-500">Perusahaan</span>
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden bg-white border border-emerald-200/80 rounded-xl p-4 flex items-center gap-3.5">
          <div className="pointer-events-none absolute -right-6 -top-6 w-24 h-24 rounded-full bg-emerald-100/60 blur-xl huntara-bg-orb-b" />
          <div className="relative w-11 h-11 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
          <div className="relative min-w-0">
            <div className="text-xs font-medium text-slate-500">Rata-rata Harga Unit</div>
            <div className="text-lg font-bold font-mono text-slate-900 tabular-nums mt-0.5 truncate">
              {formatRupiah(kpiStats.avgHarga)}
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden bg-white border border-indigo-200/80 rounded-xl p-4 flex items-center gap-3.5">
          <div className="pointer-events-none absolute -right-6 -top-6 w-24 h-24 rounded-full bg-indigo-100/60 blur-xl huntara-bg-orb-a" />
          <div className="relative w-11 h-11 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <div className="relative min-w-0">
            <div className="text-xs font-medium text-slate-500">Komponen Master RAB</div>
            <div className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">
              {kpiStats.rabCount} <span className="text-xs font-semibold text-indigo-600">Item · {kpiStats.rabTotalBobot}%</span>
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden bg-white border border-sky-200/80 rounded-xl p-4 flex items-center gap-3.5">
          <div className="pointer-events-none absolute -right-6 -top-6 w-24 h-24 rounded-full bg-sky-100/60 blur-xl huntara-bg-orb-b" />
          <div className="relative w-11 h-11 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center shrink-0">
            <Landmark className="w-5 h-5" />
          </div>
          <div className="relative min-w-0">
            <div className="text-xs font-medium text-slate-500">Rekening &amp; Tarif Pajak</div>
            <div className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
              {kpiStats.bankReadyCount}/{kpiStats.totalVendors} Rekening{' '}
              <span className="block text-[11px] font-mono font-semibold text-sky-700">
                PPN {kpiStats.avgPpn}% · PPh {kpiStats.avgPph}%
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Section Header & Actions */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-orange-50 border border-orange-200/80 flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5 text-orange-600" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Profil Perusahaan &amp; Kontraktor Pelaksana</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Klik kartu perusahaan atau ikon tumpukan kertas untuk membuka detail lengkap dengan animasi
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setRabDraft(settings.itemRab || []);
              setShowRabModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5 text-indigo-600" />
            <span>Edit Bobot Master RAB</span>
          </button>
          <button
            type="button"
            onClick={openNewVendor}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-orange-600 rounded-lg hover:bg-orange-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Perusahaan</span>
          </button>
        </div>
      </div>

      {/* Stacked-Paper Vendor Cards with Animated Backgrounds */}
      <div id="vendor-profiles-grid" className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 items-start pb-2">
        {vendors.map((v, idx) => {
          const theme = VENDOR_THEMES[idx % VENDOR_THEMES.length];
          const isExpanded = Boolean(expandedIds[v.id]);
          const hasLogo = Boolean(v.logoUrl) && !brokenLogos[v.id];

          return (
            <div key={v.id} className="relative group/stack">
              {/* Stacked Paper Layer 2 (deepest sheet) */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 rounded-xl border ${theme.stackBackBg} transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  isExpanded
                    ? 'translate-x-2.5 translate-y-2.5 rotate-1'
                    : 'translate-x-1.5 translate-y-1.5 group-hover/stack:translate-x-2 group-hover/stack:translate-y-2'
                }`}
              />
              {/* Stacked Paper Layer 1 (middle sheet) */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 rounded-xl border ${theme.stackMidBg} transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  isExpanded
                    ? 'translate-x-1 translate-y-1 -rotate-1'
                    : 'translate-x-0.5 translate-y-0.5 group-hover/stack:translate-x-1 group-hover/stack:translate-y-1'
                }`}
              />

              {/* Main Foreground Card with Animated Background */}
              <div
                className={`relative overflow-hidden bg-white border ${theme.cardBorder} ${theme.cardHover} rounded-xl transition-all duration-300`}
              >
                {/* Animated Ambient Background Layer */}
                <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
                  <div
                    className={`absolute -top-10 -left-8 w-44 h-44 rounded-full blur-2xl ${theme.orbA} huntara-bg-orb-a`}
                  />
                  <div
                    className={`absolute -bottom-12 -right-8 w-48 h-48 rounded-full blur-2xl ${theme.orbB} huntara-bg-orb-b`}
                  />
                </div>

                <div className={`relative z-10 h-1.5 w-full ${theme.accentBar}`} />

                {/* Collapsed Default View: ONLY Logo + CV Name + Animated Stacked Paper Icon */}
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => toggleVendorCard(v.id)}
                  className="group relative z-10 w-full p-5 flex items-center justify-between gap-3.5 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-500"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={`w-14 h-14 rounded-xl border ${theme.logoFrame} flex items-center justify-center overflow-hidden shrink-0 shadow-xs transition-transform duration-300 group-hover:scale-105`}
                    >
                      {hasLogo ? (
                        <img
                          src={v.logoUrl}
                          alt={v.nama}
                          referrerPolicy="no-referrer"
                          onError={() => setBrokenLogos((prev) => ({ ...prev, [v.id]: true }))}
                          className="w-full h-full object-contain p-1.5"
                        />
                      ) : (
                        <Building2 className={`w-6 h-6 ${theme.logoFallbackIcon}`} />
                      )}
                    </div>

                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-slate-900 tracking-tight leading-snug truncate">
                        {v.nama}
                      </h3>
                    </div>
                  </div>

                  <StackedPaperIcon expanded={isExpanded} theme={theme} />
                </button>

                {/* Expanded Detail View */}
                {isExpanded && (
                  <div
                    className={`relative z-10 px-5 pb-5 pt-4 border-t ${theme.detailDivider} bg-white/80 backdrop-blur-[2px] space-y-4 huntara-detail-reveal`}
                  >
                    <div className="grid grid-cols-1 gap-2.5 text-xs">
                      <div className="flex items-start gap-2.5">
                        <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 mt-0.5">
                          <Briefcase className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-slate-400">Bidang Usaha &amp; Kode Surat</div>
                          <div className="font-semibold text-slate-800">
                            {v.subJudul || '-'} · <span className="font-mono text-indigo-700">{v.kodeSurat || '-'}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-start gap-2.5">
                        <div className={`w-7 h-7 rounded-lg ${theme.iconTilePrimary} flex items-center justify-center shrink-0 mt-0.5`}>
                          <UserCheck className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-slate-400">{v.jabatan || 'Direktur'}</div>
                          <div className="font-bold text-slate-900">{v.direktur || '-'}</div>
                        </div>
                      </div>

                      <div className="flex items-start gap-2.5">
                        <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 mt-0.5">
                          <MapPin className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-slate-400">Wilayah &amp; Alamat</div>
                          <div className="font-medium text-slate-800">
                            {v.kabupaten}, {v.provinsi}
                          </div>
                          {v.alamat && <div className="text-[11px] text-slate-500 mt-0.5">{v.alamat}</div>}
                        </div>
                      </div>

                      <div className="flex items-start gap-2.5">
                        <div className="w-7 h-7 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center shrink-0 mt-0.5">
                          <Landmark className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-slate-400">Rekening Pencairan</div>
                          <div className="font-semibold text-slate-800 flex flex-wrap items-center gap-1.5">
                            <span>{v.namaBank || '-'}</span>
                            <span className="text-slate-300">·</span>
                            <span className="font-mono font-bold text-slate-900 inline-flex items-center gap-1">
                              <CreditCard className="w-3 h-3 text-sky-600" />
                              {v.noRekening || '-'}
                            </span>
                          </div>
                          {v.atasNamaRekening && (
                            <div className="text-[11px] text-slate-500 mt-0.5">a.n. {v.atasNamaRekening}</div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-0.5">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                            <FileSignature className="w-3.5 h-3.5" />
                          </div>
                          <div>
                            <div className="text-[11px] text-slate-400">Kota TTD</div>
                            <div className="font-semibold text-slate-800">{v.kotaTtd || '-'}</div>
                          </div>
                        </div>

                        {v.telepon && (
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-lg bg-cyan-50 text-cyan-600 flex items-center justify-center shrink-0">
                              <Phone className="w-3.5 h-3.5" />
                            </div>
                            <div>
                              <div className="text-[11px] text-slate-400">Telepon</div>
                              <div className="font-mono font-semibold text-slate-800">{v.telepon}</div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-slate-100">
                      <div className="rounded-lg bg-emerald-50/80 border border-emerald-100 p-2.5 flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                          <Wallet className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[11px] text-emerald-800/80 font-medium">Harga Satuan Unit</div>
                          <div className="text-xs font-mono font-bold text-slate-900 tabular-nums truncate">
                            {formatRupiah(v.hargaSatuan)}
                          </div>
                        </div>
                      </div>

                      <div className="rounded-lg bg-violet-50/80 border border-violet-100 p-2.5 flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-violet-100 text-violet-700 flex items-center justify-center shrink-0">
                          <Percent className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 font-mono text-xs tabular-nums">
                          <div className="font-semibold text-slate-800">PPN {v.ppnPersen}%</div>
                          <div className="font-semibold text-slate-600">PPh {v.pphPersen}%</div>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 font-mono">
                        <FileCode2 className="w-3.5 h-3.5" />
                        <span>{v.id}</span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setIsNewVendor(false);
                          setEditingVendor(v);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${theme.editButton}`}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit Profil &amp; Logo</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Edit Vendor Modal */}
      {editingVendor && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
          onClick={() => setEditingVendor(null)}
        >
          <form
            onSubmit={handleSaveVendorForm}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {isNewVendor ? 'Tambah Perusahaan Kontraktor' : `Edit ${editingVendor.nama}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditingVendor(null)}
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Perusahaan *</label>
                  <input
                    type="text"
                    required
                    value={editingVendor.nama}
                    onChange={(e) => setEditingVendor({ ...editingVendor, nama: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Direktur / Pimpinan</label>
                  <input
                    type="text"
                    value={editingVendor.direktur}
                    onChange={(e) => setEditingVendor({ ...editingVendor, direktur: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kota Tanda Tangan</label>
                  <input
                    type="text"
                    value={editingVendor.kotaTtd}
                    onChange={(e) => setEditingVendor({ ...editingVendor, kotaTtd: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kode Surat</label>
                  <input
                    type="text"
                    value={editingVendor.kodeSurat}
                    onChange={(e) => setEditingVendor({ ...editingVendor, kodeSurat: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kabupaten</label>
                  <input
                    type="text"
                    value={editingVendor.kabupaten}
                    onChange={(e) => setEditingVendor({ ...editingVendor, kabupaten: e.target.value })}
                    placeholder="Kabupaten Nagekeo"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Provinsi</label>
                  <input
                    type="text"
                    value={editingVendor.provinsi}
                    onChange={(e) => setEditingVendor({ ...editingVendor, provinsi: e.target.value })}
                    placeholder="Provinsi Nusa Tenggara Timur"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Alamat Lengkap</label>
                <input
                  type="text"
                  value={editingVendor.alamat}
                  onChange={(e) => setEditingVendor({ ...editingVendor, alamat: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Bank</label>
                  <input
                    type="text"
                    value={editingVendor.namaBank}
                    onChange={(e) => setEditingVendor({ ...editingVendor, namaBank: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nomor Rekening</label>
                  <input
                    type="text"
                    value={editingVendor.noRekening}
                    onChange={(e) => setEditingVendor({ ...editingVendor, noRekening: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Atas Nama Rekening</label>
                  <input
                    type="text"
                    value={editingVendor.atasNamaRekening}
                    onChange={(e) => setEditingVendor({ ...editingVendor, atasNamaRekening: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Harga Satuan (Rp)</label>
                  <input
                    type="number"
                    value={editingVendor.hargaSatuan}
                    onChange={(e) => setEditingVendor({ ...editingVendor, hargaSatuan: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">PPN (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={editingVendor.ppnPersen}
                    onChange={(e) => setEditingVendor({ ...editingVendor, ppnPersen: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">PPh (%)</label>
                  <input
                    type="number"
                    step="0.05"
                    value={editingVendor.pphPersen}
                    onChange={(e) => setEditingVendor({ ...editingVendor, pphPersen: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="p-3 border border-slate-200 rounded-lg space-y-2">
                  <div className="text-xs font-semibold text-slate-700">Logo Provinsi</div>
                  <div className="flex items-center gap-3">
                    <img
                      src={editingVendor.logoProvinsiUrl || '/uploads/prov_1795136786734_8ac849.png'}
                      alt="Logo Provinsi"
                      className="w-10 h-10 object-contain rounded border border-slate-200 bg-white p-0.5"
                    />
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Logo Prov</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleUploadAsset(e.target.files?.[0], 'logoProvinsiUrl', 'prov')}
                      />
                    </label>
                  </div>
                </div>
                <div className="p-3 border border-slate-200 rounded-lg space-y-2">
                  <div className="text-xs font-semibold text-slate-700">Logo Kabupaten</div>
                  <div className="flex items-center gap-3">
                    <img
                      src={editingVendor.logoKabupatenUrl || '/uploads/kab_1795136802239_3d3a4d.png'}
                      alt="Logo Kabupaten"
                      className="w-10 h-10 object-contain rounded border border-slate-200 bg-white p-0.5"
                    />
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Logo Kab</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleUploadAsset(e.target.files?.[0], 'logoKabupatenUrl', 'kab')}
                      />
                    </label>
                  </div>
                </div>
                <div className="p-3 border border-slate-200 rounded-lg space-y-2">
                  <div className="text-xs font-semibold text-slate-700">Logo Perusahaan / Vendor</div>
                  <div className="flex items-center gap-3">
                    {editingVendor.logoUrl && (
                      <img
                        src={editingVendor.logoUrl}
                        alt="Logo Perusahaan"
                        className="w-10 h-10 object-contain rounded border border-slate-200 bg-white p-0.5"
                      />
                    )}
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Logo</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleUploadAsset(e.target.files?.[0], 'logoUrl', 'logo')}
                      />
                    </label>
                  </div>
                </div>
                <div className="p-3 border border-slate-200 rounded-lg space-y-2">
                  <div className="text-xs font-semibold text-slate-700">TTD &amp; Stempel Digital</div>
                  <div className="flex items-center gap-3">
                    {editingVendor.ttdStempelUrl && (
                      <img
                        src={editingVendor.ttdStempelUrl}
                        alt="TTD & Stempel"
                        className="w-10 h-10 object-contain rounded border border-slate-200 bg-white p-0.5"
                      />
                    )}
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload TTD/Stempel</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleUploadAsset(e.target.files?.[0], 'ttdStempelUrl', 'ttd')}
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingVendor(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-orange-600 rounded-lg hover:bg-orange-700 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Simpan Perusahaan</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Master RAB Modal */}
      {showRabModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
          onClick={() => setShowRabModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Pengaturan Master Bobot RAB Pekerjaan Huntara</h3>
              <button
                type="button"
                onClick={() => setShowRabModal(false)}
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2 px-2 w-10">No</th>
                    <th className="py-2 px-2 text-left">Uraian Pekerjaan</th>
                    <th className="py-2 px-2 text-right w-20">Bobot %</th>
                    <th className="py-2 px-2 text-right w-20">Tahap 50%</th>
                    <th className="py-2 px-2 text-right w-20">Tahap 100%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rabDraft.map((item, idx) => (
                    <tr key={item.no}>
                      <td className="py-2 px-2 text-center font-mono">{item.no}</td>
                      <td className="py-2 px-2">
                        <input
                          type="text"
                          value={item.uraian}
                          onChange={(e) => {
                            const next = [...rabDraft];
                            next[idx] = { ...item, uraian: e.target.value };
                            setRabDraft(next);
                          }}
                          className="w-full px-2 py-1 border border-slate-200 rounded"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="number"
                          step="0.01"
                          value={item.bobot}
                          onChange={(e) => {
                            const next = [...rabDraft];
                            next[idx] = { ...item, bobot: Number(e.target.value) };
                            setRabDraft(next);
                          }}
                          className="w-full px-2 py-1 text-right font-mono border border-slate-200 rounded"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="number"
                          step="0.01"
                          value={item.p50}
                          onChange={(e) => {
                            const next = [...rabDraft];
                            next[idx] = { ...item, p50: Number(e.target.value) };
                            setRabDraft(next);
                          }}
                          className="w-full px-2 py-1 text-right font-mono border border-slate-200 rounded"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="number"
                          step="0.01"
                          value={item.p100}
                          onChange={(e) => {
                            const next = [...rabDraft];
                            next[idx] = { ...item, p100: Number(e.target.value) };
                            setRabDraft(next);
                          }}
                          className="w-full px-2 py-1 text-right font-mono border border-slate-200 rounded"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRabModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveRab}
                className="px-4 py-2 text-xs font-semibold text-white bg-orange-600 rounded-lg hover:bg-orange-700 cursor-pointer"
              >
                Simpan Master RAB
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
