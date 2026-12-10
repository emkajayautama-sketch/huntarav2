import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Building2,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  CloudUpload,
  CreditCard,
  Edit3,
  ExternalLink,
  FileCheck2,
  FolderOpen,
  Hammer,
  HardHat,
  Hash,
  Home,
  IdCard,
  Image as ImageIcon,
  MapPin,
  Pause,
  PieChart,
  Play,
  Plus,
  Printer,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Upload,
  User,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { DOC_SLOTS, Unit, Vendor } from '../types/huntara';
import { DonutChart, MiniProgressDonut, StackedBarChart } from './DashboardCharts';

interface UnitsViewProps {
  units: Unit[];
  vendors: Vendor[];
  selectedVendorId: string;
  initialFilterKecamatan?: string;
  initialFilterDesa?: string;
  maskSensitiveNik?: boolean;
  fieldMode?: boolean;
  onOpenQuickPhoto: (unitId: string) => void;
  onOpenEditUnit: (unit: Unit | null) => void;
  onQuickSetProgress: (unitId: string, progres: number) => void;
  onSyncSingleUnitToSheet: (unit: Unit) => Promise<void>;
  onPrintSingleUnit: (unitId: string) => void;
  onBulkImportLines: (vendorId: string, text: string) => Promise<void>;
}

function formatMaskedNik(nik: string, mask?: boolean): string {
  const cleaned = nik.trim();
  if (!mask || cleaned.length < 8) return cleaned;
  return `${cleaned.slice(0, 4)}${'*'.repeat(Math.max(4, cleaned.length - 8))}${cleaned.slice(-4)}`;
}

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2';

const RECIPIENT_ICON_PALETTES = [
  { bg: 'bg-orange-50 border-orange-200/70', text: 'text-orange-600' },
  { bg: 'bg-sky-50 border-sky-200/70', text: 'text-sky-600' },
  { bg: 'bg-emerald-50 border-emerald-200/70', text: 'text-emerald-600' },
  { bg: 'bg-violet-50 border-violet-200/70', text: 'text-violet-600' },
  { bg: 'bg-amber-50 border-amber-200/70', text: 'text-amber-600' },
  { bg: 'bg-rose-50 border-rose-200/70', text: 'text-rose-600' },
  { bg: 'bg-teal-50 border-teal-200/70', text: 'text-teal-600' },
  { bg: 'bg-indigo-50 border-indigo-200/70', text: 'text-indigo-600' },
] as const;

const RECIPIENT_ICONS = [User, Home, HardHat, UserCheck] as const;

function getRecipientBadgeStyle(unit: Unit, index: number) {
  const seed = (Number(unit.noBnba) || index + 1) - 1;
  const palette = RECIPIENT_ICON_PALETTES[Math.abs(seed) % RECIPIENT_ICON_PALETTES.length];
  const Icon = RECIPIENT_ICONS[Math.abs(seed) % RECIPIENT_ICONS.length];
  return { palette, Icon };
}

export const UnitsView: React.FC<UnitsViewProps> = ({
  units,
  vendors,
  selectedVendorId,
  initialFilterKecamatan = 'ALL',
  initialFilterDesa = 'ALL',
  maskSensitiveNik = false,
  fieldMode = false,
  onOpenQuickPhoto,
  onOpenEditUnit,
  onQuickSetProgress,
  onSyncSingleUnitToSheet,
  onPrintSingleUnit,
  onBulkImportLines,
}) => {
  const [search, setSearch] = useState('');
  const [kecamatan, setKecamatan] = useState(initialFilterKecamatan);
  const [desa, setDesa] = useState(initialFilterDesa);
  const [progresFilter, setProgresFilter] = useState<'ALL' | '0' | '50' | '100'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'BELUM_DITAGIHKAN' | 'DIAJUKAN' | 'CAIR'>('ALL');
  const [batalFilter, setBatalFilter] = useState<'AKTIF' | 'ALL' | 'BATAL'>('AKTIF');
  const [expandedUnitId, setExpandedUnitId] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(
    initialFilterKecamatan !== 'ALL' || initialFilterDesa !== 'ALL'
  );
  const [syncingUnitId, setSyncingUnitId] = useState<string | null>(null);
  const [isTickerPaused, setIsTickerPaused] = useState(false);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkVendorId, setBulkVendorId] = useState(
    (selectedVendorId !== 'ALL' ? selectedVendorId : vendors[0]?.id) || ''
  );
  const [bulkText, setBulkText] = useState('');

  const kecamatanList = useMemo(
    () => Array.from(new Set(units.map((u) => u.kecamatan).filter(Boolean))).sort(),
    [units]
  );

  const desaList = useMemo(() => {
    const base = kecamatan === 'ALL' ? units : units.filter((u) => u.kecamatan === kecamatan);
    return Array.from(new Set(base.map((u) => u.desa).filter(Boolean))).sort();
  }, [units, kecamatan]);

  const filteredUnits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return units.filter((u) => {
      if (batalFilter === 'AKTIF' && u.batal) return false;
      if (batalFilter === 'BATAL' && !u.batal) return false;
      if (kecamatan !== 'ALL' && u.kecamatan !== kecamatan) return false;
      if (desa !== 'ALL' && u.desa !== desa) return false;
      if (progresFilter === '0' && Number(u.progres) >= 50) return false;
      if (progresFilter === '50' && (Number(u.progres) < 50 || Number(u.progres) >= 100)) return false;
      if (progresFilter === '100' && Number(u.progres) !== 100) return false;
      if (statusFilter !== 'ALL' && u.statusTagihan !== statusFilter) return false;
      if (q) {
        const hay = `${u.id} ${u.noBnba} ${u.nama} ${u.nik} ${u.desa} ${u.kecamatan} ${u.rt}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [units, batalFilter, kecamatan, desa, progresFilter, statusFilter, search]);

  const bnbaSummary = useMemo(() => {
    const active = filteredUnits.filter((u) => !u.batal);
    const p100 = active.filter((u) => Number(u.progres) === 100).length;
    const p50 = active.filter((u) => Number(u.progres) >= 50 && Number(u.progres) < 100).length;
    const p0 = active.filter((u) => Number(u.progres) < 50).length;
    const siapTagih = active.filter(
      (u) => Number(u.progres) === 100 && u.statusTagihan === 'BELUM_DITAGIHKAN'
    ).length;
    const diajukan = active.filter((u) => u.statusTagihan === 'DIAJUKAN').length;
    const cair = active.filter((u) => u.statusTagihan === 'CAIR').length;

    let withPhotos = 0;
    let totalSlots = 0;
    const desaMap = new Map<
      string,
      { desa: string; kecamatan: string; total: number; p100: number; p50: number; p0: number; sumProg: number }
    >();

    for (const u of active) {
      const filled = DOC_SLOTS.filter((s) => Boolean(u[s.key])).length;
      if (filled > 0) withPhotos += 1;
      totalSlots += filled;
      const d = u.desa || 'Umum';
      const entry = desaMap.get(d) || {
        desa: d,
        kecamatan: u.kecamatan || '',
        total: 0,
        p100: 0,
        p50: 0,
        p0: 0,
        sumProg: 0,
      };
      entry.total += 1;
      const pr = Number(u.progres) || 0;
      entry.sumProg += pr;
      if (pr === 100) entry.p100 += 1;
      else if (pr >= 50) entry.p50 += 1;
      else entry.p0 += 1;
      desaMap.set(d, entry);
    }

    const avgProgres =
      active.length > 0
        ? Math.round(active.reduce((sum, u) => sum + (Number(u.progres) || 0), 0) / active.length)
        : 0;

    const desaBars = Array.from(desaMap.values())
      .map((item) => ({
        id: item.desa,
        label: item.desa,
        subLabel: item.kecamatan,
        total: item.total,
        p100: item.p100,
        p50: item.p50,
        p0: item.p0,
        avgProgres: item.total > 0 ? Math.round(item.sumProg / item.total) : 0,
      }))
      .slice(0, 7);

    return {
      totalFiltered: filteredUnits.length,
      activeCount: active.length,
      p100,
      p50,
      p0,
      siapTagih,
      diajukan,
      cair,
      withPhotos,
      totalSlots,
      avgProgres,
      desaEntries: Array.from(desaMap.entries()).map(([k, v]) => [k, v.total] as [string, number]).slice(0, 6),
      desaBars,
    };
  }, [filteredUnits]);

  const tickerItems = useMemo(() => {
    const items: Array<{
      label: string;
      value: string;
      icon: React.ComponentType<{ className?: string }>;
      iconColor: string;
      valueColor?: string;
    }> = [
      {
        label: 'Penerima BNBA',
        value: `${bnbaSummary.totalFiltered} dari ${units.length} unit`,
        icon: Users,
        iconColor: 'text-orange-600',
      },
      {
        label: 'Rata-rata Progres',
        value: `${bnbaSummary.avgProgres}%`,
        icon: Hammer,
        iconColor: 'text-amber-600',
        valueColor: 'text-amber-700',
      },
      {
        label: 'Selesai 100%',
        value: `${bnbaSummary.p100} unit`,
        icon: CheckCircle2,
        iconColor: 'text-emerald-600',
        valueColor: 'text-emerald-700',
      },
      {
        label: 'Tahap 50%',
        value: `${bnbaSummary.p50} unit · Awal 0%: ${bnbaSummary.p0} unit`,
        icon: Clock,
        iconColor: 'text-indigo-600',
      },
      {
        label: 'Dokumentasi Foto',
        value: `${bnbaSummary.withPhotos} unit (${bnbaSummary.totalSlots} foto tersimpan)`,
        icon: Camera,
        iconColor: 'text-sky-600',
        valueColor: 'text-sky-700',
      },
      {
        label: 'Siap Tagih',
        value: `${bnbaSummary.siapTagih} unit`,
        icon: FileCheck2,
        iconColor: 'text-violet-600',
        valueColor: 'text-violet-700',
      },
      {
        label: 'Diajukan / Cair',
        value: `${bnbaSummary.diajukan} diajukan · ${bnbaSummary.cair} cair`,
        icon: CreditCard,
        iconColor: 'text-teal-600',
      },
    ];

    const desaColors = ['text-rose-600', 'text-sky-600', 'text-emerald-600', 'text-amber-600', 'text-violet-600', 'text-indigo-600'];
    bnbaSummary.desaEntries.forEach(([d, count], idx) => {
      items.push({
        label: `Desa ${d}`,
        value: `${count} unit aktif`,
        icon: MapPin,
        iconColor: desaColors[idx % desaColors.length],
      });
    });

    return items;
  }, [bnbaSummary, units.length]);

  const getVendorName = (vendorId: string) =>
    vendors.find((v) => v.id === vendorId)?.nama || vendorId;

  const countPhotosForStage = (u: Unit, stage: '0%' | '50%' | '100%') => {
    const keys = DOC_SLOTS.filter((s) => s.stage === stage).map((s) => s.key);
    return keys.filter((k) => Boolean(u[k])).length;
  };

  const handleSyncClick = async (u: Unit) => {
    setSyncingUnitId(u.id);
    try {
      await onSyncSingleUnitToSheet(u);
    } finally {
      setSyncingUnitId(null);
    }
  };

  const toggleExpand = (unitId: string) => {
    setExpandedUnitId((prev) => (prev === unitId ? null : unitId));
  };

  const hasActiveFilter =
    kecamatan !== 'ALL' ||
    desa !== 'ALL' ||
    progresFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    batalFilter !== 'AKTIF' ||
    Boolean(search);

  const renderStatusText = (u: Unit, prog: number) => {
    if (u.batal) {
      return { label: 'Dibatalkan', color: 'text-red-600', iconColor: 'text-red-500' };
    }
    if (u.statusTagihan === 'CAIR') {
      return { label: 'Sudah Cair', color: 'text-emerald-700', iconColor: 'text-emerald-600' };
    }
    if (u.statusTagihan === 'DIAJUKAN') {
      return { label: 'Diajukan Batch', color: 'text-amber-700', iconColor: 'text-amber-600' };
    }
    if (prog === 100) {
      return { label: 'Siap Ditagihkan', color: 'text-orange-700', iconColor: 'text-orange-600' };
    }
    return { label: 'Dalam Pengerjaan', color: 'text-slate-600', iconColor: 'text-slate-400' };
  };

  return (
    <div className="space-y-4">
      {/* Text Berjalan Penjelasan Data BNBA dengan Icon Berbeda Warna */}
      <div
        className="huntara-marquee-group flex h-10 items-center overflow-hidden rounded-lg border border-slate-200 bg-white"
        data-paused={isTickerPaused ? 'true' : 'false'}
        aria-label="Ringkasan data daftar penerima BNBA berjalan"
      >
        <div className="flex h-full shrink-0 items-center gap-2 border-r border-slate-200 bg-slate-900 px-3.5 text-xs font-semibold whitespace-nowrap text-white">
          <Users className="h-3.5 w-3.5 text-orange-400" aria-hidden="true" />
          <span>Info Data BNBA</span>
        </div>

        <div className="relative flex-1 overflow-hidden">
          <div
            className="pointer-events-none absolute inset-y-0 left-0 z-10 w-6 bg-gradient-to-r from-white to-transparent"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute inset-y-0 right-0 z-10 w-6 bg-gradient-to-l from-white to-transparent"
            aria-hidden="true"
          />

          <div className="huntara-marquee-track items-center py-1 text-xs">
            {[0, 1].map((dupIdx) => (
              <div key={dupIdx} className="flex shrink-0 items-center" aria-hidden={dupIdx === 1}>
                {tickerItems.map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={`${dupIdx}-${idx}`}
                      className="flex shrink-0 items-center gap-2 border-r border-slate-200 px-4 whitespace-nowrap"
                    >
                      <Icon className={`h-3.5 w-3.5 shrink-0 ${item.iconColor}`} aria-hidden="true" />
                      <span className="text-slate-500">{item.label}:</span>
                      <span className={`font-semibold tabular-nums ${item.valueColor || 'text-slate-900'}`}>
                        {item.value}
                      </span>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsTickerPaused((p) => !p)}
          aria-label={isTickerPaused ? 'Jalankan teks data berjalan' : 'Jeda teks data berjalan'}
          title={isTickerPaused ? 'Jalankan teks berjalan' : 'Jeda teks berjalan'}
          className={`flex h-full w-10 shrink-0 cursor-pointer items-center justify-center border-l border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 ${FOCUS_RING}`}
        >
          {isTickerPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* Header & Pencarian Ringkas */}
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Daftar Penerima Manfaat (BNBA)</h2>
            <p className="mt-0.5 text-xs tabular-nums text-slate-500">
              {filteredUnits.length} dari {units.length} unit
              {selectedVendorId !== 'ALL' ? ` · ${getVendorName(selectedVendorId)}` : ''} · Klik nama untuk
              melihat detail lengkap
            </p>
          </div>

          <div className={`flex flex-wrap items-center gap-2 shrink-0 ${fieldMode ? 'hidden sm:flex' : ''}`}>
            <button
              type="button"
              onClick={() => {
                setBulkVendorId((selectedVendorId !== 'ALL' ? selectedVendorId : vendors[0]?.id) || '');
                setShowBulkModal(true);
              }}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 ${FOCUS_RING}`}
            >
              <Upload className="h-3.5 w-3.5 text-sky-600" />
              <span>Import BNBA</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenEditUnit(null)}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md bg-orange-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-orange-700 ${FOCUS_RING}`}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah Penerima</span>
            </button>
          </div>
        </div>

        {/* Bar Pencarian + Tombol Filter Tambahan */}
        <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama penerima, nomor BNBA, atau desa..."
              className="w-full rounded-md border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/20"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              aria-expanded={showFilters}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-md border px-3.5 py-2 text-xs font-medium transition-colors ${
                showFilters || hasActiveFilter
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              } ${FOCUS_RING}`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Filter</span>
            </button>

            {hasActiveFilter && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setKecamatan('ALL');
                  setDesa('ALL');
                  setProgresFilter('ALL');
                  setStatusFilter('ALL');
                  setBatalFilter('AKTIF');
                }}
                className={`shrink-0 cursor-pointer whitespace-nowrap px-2 py-2 text-xs font-medium text-slate-500 hover:text-slate-900 hover:underline ${FOCUS_RING}`}
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Filter Lanjutan */}
        {showFilters && (
          <div className="mt-3 grid grid-cols-1 gap-2.5 border-t border-slate-100 pt-3 sm:grid-cols-2 lg:grid-cols-5">
            <select
              value={kecamatan}
              onChange={(e) => {
                setKecamatan(e.target.value);
                setDesa('ALL');
              }}
              className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 focus:border-orange-500 focus:outline-none"
            >
              <option value="ALL">Semua Kecamatan</option>
              {kecamatanList.map((k) => (
                <option key={k} value={k}>
                  Kec. {k}
                </option>
              ))}
            </select>

            <select
              value={desa}
              onChange={(e) => setDesa(e.target.value)}
              className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 focus:border-orange-500 focus:outline-none"
            >
              <option value="ALL">Semua Desa</option>
              {desaList.map((d) => (
                <option key={d} value={d}>
                  Desa {d}
                </option>
              ))}
            </select>

            <select
              value={progresFilter}
              onChange={(e) => setProgresFilter(e.target.value as 'ALL' | '0' | '50' | '100')}
              className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 focus:border-orange-500 focus:outline-none"
            >
              <option value="ALL">Semua Progres</option>
              <option value="0">0% (Awal)</option>
              <option value="50">50% (Struktur)</option>
              <option value="100">100% (Selesai)</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'ALL' | 'BELUM_DITAGIHKAN' | 'DIAJUKAN' | 'CAIR')
              }
              className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 focus:border-orange-500 focus:outline-none"
            >
              <option value="ALL">Semua Tagihan</option>
              <option value="BELUM_DITAGIHKAN">Belum Ditagihkan</option>
              <option value="DIAJUKAN">Sudah Diajukan</option>
              <option value="CAIR">Sudah Cair</option>
            </select>

            <select
              value={batalFilter}
              onChange={(e) => setBatalFilter(e.target.value as 'AKTIF' | 'ALL' | 'BATAL')}
              className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 focus:border-orange-500 focus:outline-none"
            >
              <option value="AKTIF">Hanya Unit Aktif</option>
              <option value="ALL">Aktif &amp; Batal</option>
              <option value="BATAL">Hanya Unit Batal</option>
            </select>
          </div>
        )}
      </div>

      {/* Ringkasan Grafik Donat & Batang untuk Daftar Nama BNBA */}
      {!fieldMode && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <DonutChart
            title="Grafik Donat Progres BNBA"
            subtitle="Klik warna untuk saring tahap"
            icon={
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-orange-600">
                <PieChart className="h-4 w-4" aria-hidden="true" />
              </span>
            }
            centerValue={`${bnbaSummary.avgProgres}%`}
            centerLabel="Rata-rata"
            size={128}
            strokeWidth={18}
            slices={[
              {
                id: '100',
                label: 'Selesai 100%',
                value: bnbaSummary.p100,
                color: '#059669',
                dotClass: 'bg-emerald-600',
              },
              {
                id: '50',
                label: 'Struktur 50%',
                value: bnbaSummary.p50,
                color: '#f59e0b',
                dotClass: 'bg-amber-500',
              },
              {
                id: '0',
                label: 'Tahap Awal',
                value: bnbaSummary.p0,
                color: '#cbd5e1',
                dotClass: 'bg-slate-300',
              },
            ]}
            onSelectSlice={(id) => {
              if (id === '0' || id === '50' || id === '100') {
                setProgresFilter((prev) => (prev === id ? 'ALL' : id));
              }
            }}
          />

          <StackedBarChart
            title="Grafik Batang Sebaran Desa"
            subtitle="Klik batang untuk saring desa"
            icon={
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
                <BarChart3 className="h-4 w-4" aria-hidden="true" />
              </span>
            }
            data={bnbaSummary.desaBars}
            onSelectBar={(bar) => setDesa((prev) => (prev === bar.label ? 'ALL' : bar.label))}
          />
        </div>
      )}

      {/* Tabel Ultra-Simpel: Hanya Nama (dengan Icon Berbeda Warna) & Mini Grafik Donut/Batang Progres */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th scope="col" className="px-5 py-2.5">
                  Nama Penerima BNBA
                </th>
                <th scope="col" className="w-44 px-5 py-2.5 text-right">
                  Grafik &amp; Progres
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredUnits.length === 0 ? (
                <tr>
                  <td colSpan={2} className="px-6 py-12 text-center text-sm text-slate-500">
                    Tidak ada penerima BNBA yang cocok dengan filter saat ini.
                  </td>
                </tr>
              ) : (
                filteredUnits.map((u, idx) => {
                  const c0 = countPhotosForStage(u, '0%');
                  const c50 = countPhotosForStage(u, '50%');
                  const c100 = countPhotosForStage(u, '100%');
                  const totalPhotos = c0 + c50 + c100;
                  const prog = Number(u.progres) || 0;
                  const isExpanded = expandedUnitId === u.id;
                  const { palette, Icon: RecipientIcon } = getRecipientBadgeStyle(u, idx);
                  const statusMeta = renderStatusText(u, prog);

                  return (
                    <React.Fragment key={u.id}>
                      {/* Baris Simpel: Nama (+ Icon Berbeda Warna) + Mini Donut & Mini Batang Progres */}
                      <tr
                        tabIndex={0}
                        aria-expanded={isExpanded}
                        onClick={() => toggleExpand(u.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            toggleExpand(u.id);
                          }
                        }}
                        className={`cursor-pointer transition-colors ${
                          isExpanded ? 'bg-slate-50' : 'hover:bg-slate-50/75'
                        } ${u.batal ? 'opacity-60' : ''} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-500`}
                      >
                        <td className="px-4 sm:px-5 py-3 align-middle">
                          <div className="flex items-center gap-3">
                            <span
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${palette.bg} ${palette.text}`}
                              aria-hidden="true"
                            >
                              <RecipientIcon className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <div className="truncate font-medium text-slate-900">{u.nama}</div>
                              {fieldMode && (
                                <div className="truncate text-[11px] text-slate-500">
                                  #{u.noBnba} · Desa {u.desa} · {totalPhotos}/12 foto
                                </div>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="px-4 sm:px-5 py-3 align-middle">
                          <div className="flex items-center justify-end gap-2 sm:gap-3">
                            {fieldMode && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenQuickPhoto(u.id);
                                }}
                                className={`inline-flex items-center gap-1 rounded-lg bg-sky-600 hover:bg-sky-700 px-2.5 py-1.5 text-[11px] font-semibold text-white shrink-0 cursor-pointer ${FOCUS_RING}`}
                              >
                                <Camera className="h-3.5 w-3.5" />
                                <span>Foto</span>
                              </button>
                            )}

                            {/* Mini Grafik Batang 3 Tahap (0%, 50%, 100%) */}
                            <div
                              className="hidden h-6 items-end gap-1 sm:flex"
                              title={`Fisik ${prog}% · Foto ${totalPhotos}/12`}
                              aria-hidden="true"
                            >
                              <span
                                className={`w-1.5 rounded-t-xs ${
                                  prog >= 0 && (c0 > 0 || prog > 0) ? 'bg-sky-500' : 'bg-slate-200'
                                }`}
                                style={{ height: '8px' }}
                              />
                              <span
                                className={`w-1.5 rounded-t-xs ${
                                  prog >= 50 || c50 > 0 ? 'bg-amber-500' : 'bg-slate-200'
                                }`}
                                style={{ height: '14px' }}
                              />
                              <span
                                className={`w-1.5 rounded-t-xs ${
                                  prog === 100 ? 'bg-emerald-600' : c100 > 0 ? 'bg-emerald-400' : 'bg-slate-200'
                                }`}
                                style={{ height: '20px' }}
                              />
                            </div>

                            {/* Mini Grafik Donut Progres */}
                            <MiniProgressDonut percent={prog} size={28} />

                            <span className="w-9 text-right font-mono text-xs font-semibold tabular-nums text-slate-800">
                              {prog}%
                            </span>

                            {isExpanded ? (
                              <ChevronDown className="h-4 w-4 shrink-0 text-orange-600" aria-hidden="true" />
                            ) : (
                              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                            )}
                          </div>
                        </td>
                      </tr>

                      {/* Detail Lengkap dengan Icon Berbeda Warna Saat Dibuka */}
                      {isExpanded && (
                        <tr className="bg-slate-50/80">
                          <td colSpan={2} className="border-t border-slate-200 px-5 py-5 sm:px-6">
                            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                              {/* Kolom 1: Identitas & Lokasi */}
                              <div className="space-y-3 lg:col-span-4">
                                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                                  <span className={`flex h-6 w-6 items-center justify-center rounded-md border ${palette.bg} ${palette.text}`}>
                                    <IdCard className="h-3.5 w-3.5" aria-hidden="true" />
                                  </span>
                                  <span>Identitas &amp; Lokasi Penerima</span>
                                </div>

                                <dl className="space-y-2 text-xs">
                                  <div className="flex items-center gap-2.5">
                                    <Hash className="h-3.5 w-3.5 shrink-0 text-orange-600" aria-hidden="true" />
                                    <div className="font-mono text-slate-800">
                                      BNBA #{u.noBnba} · {u.id}
                                    </div>
                                  </div>

                                  <div className="flex items-start gap-2.5">
                                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-600" aria-hidden="true" />
                                    <div className="text-slate-700">
                                      Desa {u.desa}, RT {u.rt || '-'} · Kec. {u.kecamatan}
                                      {u.kabupaten ? `, ${u.kabupaten}` : ''}
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2.5">
                                    <Building2 className="h-3.5 w-3.5 shrink-0 text-sky-600" aria-hidden="true" />
                                    <div className="text-slate-600">
                                      {getVendorName(u.vendorId)}
                                      {u.nik ? (
                                        <span className="ml-2 font-mono">
                                          · NIK {formatMaskedNik(u.nik, maskSensitiveNik)}
                                        </span>
                                      ) : null}
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2.5">
                                    <CreditCard className={`h-3.5 w-3.5 shrink-0 ${statusMeta.iconColor}`} aria-hidden="true" />
                                    <span className={`font-medium ${statusMeta.color}`}>{statusMeta.label}</span>
                                    {u.tanggalUpdateSheet && (
                                      <span className="font-mono text-[11px] text-slate-400">
                                        · {u.tanggalUpdateSheet}
                                      </span>
                                    )}
                                  </div>

                                  {u.perubahanDenah && (
                                    <div className="flex items-start gap-2.5 text-amber-800">
                                      <FileCheck2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
                                      <span>
                                        Perubahan Denah{u.keteranganDenah ? `: ${u.keteranganDenah}` : ''}
                                      </span>
                                    </div>
                                  )}

                                  {u.folderDriveUrl && (
                                    <div className="pt-1">
                                      <a
                                        href={u.folderDriveUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className={`inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 hover:underline ${FOCUS_RING}`}
                                      >
                                        <FolderOpen className="h-3.5 w-3.5 text-amber-600" />
                                        <span>Buka Folder Google Drive</span>
                                        <ExternalLink className="h-3 w-3" />
                                      </a>
                                    </div>
                                  )}
                                </dl>
                              </div>

                              {/* Kolom 2: Progres & 12 Slot Foto */}
                              <div className="space-y-3 border-t border-slate-200 pt-4 lg:col-span-4 lg:border-t-0 lg:border-l lg:pl-6 lg:pt-0">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-sky-50 text-sky-600">
                                      <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                                    </span>
                                    <span>Tahapan Fisik &amp; Foto ({totalPhotos}/12)</span>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5">
                                  {[0, 50, 100].map((val) => (
                                    <button
                                      key={val}
                                      type="button"
                                      onClick={() => onQuickSetProgress(u.id, val)}
                                      className={`flex-1 cursor-pointer rounded-md border py-1.5 font-mono text-xs font-medium tabular-nums transition-colors ${
                                        prog === val
                                          ? 'border-slate-900 bg-slate-900 text-white'
                                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                                      } ${FOCUS_RING}`}
                                    >
                                      {val}%
                                    </button>
                                  ))}
                                </div>

                                <div className="grid grid-cols-3 gap-2 text-xs">
                                  <div className="rounded-md border border-slate-200 bg-white px-2.5 py-2">
                                    <div className="text-[11px] text-slate-500">Tahap 0%</div>
                                    <div className="mt-0.5 flex items-center gap-1 font-mono font-semibold tabular-nums text-slate-900">
                                      <ImageIcon className="h-3 w-3 text-slate-500" aria-hidden="true" />
                                      <span>{c0}/4</span>
                                    </div>
                                  </div>
                                  <div className="rounded-md border border-slate-200 bg-white px-2.5 py-2">
                                    <div className="text-[11px] text-slate-500">Tahap 50%</div>
                                    <div className="mt-0.5 flex items-center gap-1 font-mono font-semibold tabular-nums text-amber-700">
                                      <ImageIcon className="h-3 w-3 text-amber-500" aria-hidden="true" />
                                      <span>{c50}/4</span>
                                    </div>
                                  </div>
                                  <div className="rounded-md border border-slate-200 bg-white px-2.5 py-2">
                                    <div className="text-[11px] text-slate-500">Tahap 100%</div>
                                    <div className="mt-0.5 flex items-center gap-1 font-mono font-semibold tabular-nums text-emerald-700">
                                      <ImageIcon className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                                      <span>{c100}/4</span>
                                    </div>
                                  </div>
                                </div>
                              </div>

                              {/* Kolom 3: Aksi Berbasis Icon Berbeda Warna */}
                              <div className="space-y-3 border-t border-slate-200 pt-4 lg:col-span-4 lg:border-t-0 lg:border-l lg:pl-6 lg:pt-0">
                                <div className="text-xs font-semibold text-slate-900">Aksi Unit</div>
                                <div className="grid grid-cols-2 gap-2">
                                  <button
                                    type="button"
                                    onClick={() => onOpenQuickPhoto(u.id)}
                                    className={`inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md bg-sky-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-700 ${FOCUS_RING}`}
                                  >
                                    <Camera className="h-3.5 w-3.5 shrink-0" />
                                    <span>Upload Foto</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleSyncClick(u)}
                                    disabled={syncingUnitId === u.id}
                                    className={`inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-100 disabled:opacity-50 ${FOCUS_RING}`}
                                  >
                                    {syncingUnitId === u.id ? (
                                      <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin" />
                                    ) : (
                                      <CloudUpload className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                                    )}
                                    <span>Sinkron Sheet</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => onPrintSingleUnit(u.id)}
                                    className={`inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 ${FOCUS_RING}`}
                                  >
                                    <Printer className="h-3.5 w-3.5 shrink-0 text-violet-600" />
                                    <span>Cetak PDF</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => onOpenEditUnit(u)}
                                    className={`inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 ${FOCUS_RING}`}
                                  >
                                    <Edit3 className="h-3.5 w-3.5 shrink-0 text-orange-600" />
                                    <span>Edit BNBA</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Import BNBA Massal */}
      {showBulkModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
          onClick={() => setShowBulkModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-xl overflow-hidden shadow-xl"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Import Daftar Penerima BNBA Massal</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Format per baris: <span className="font-mono">Nama | RT | Desa | Kecamatan | NIK</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Kontraktor Pelaksana</label>
                <select
                  value={bulkVendorId}
                  onChange={(e) => setBulkVendorId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                >
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.nama}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Daftar Data Warga</label>
                <textarea
                  rows={5}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  placeholder="Contoh:&#10;Yohanes Nuka | 002 | Marapokot | Aesesa | 5316010101800001"
                  className="w-full px-3 py-2 font-mono text-xs border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!bulkText.trim() || !bulkVendorId) return;
                  await onBulkImportLines(bulkVendorId, bulkText);
                  setBulkText('');
                  setShowBulkModal(false);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-orange-600 rounded-lg hover:bg-orange-700 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import Sekarang</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
