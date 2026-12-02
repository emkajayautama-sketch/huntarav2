import React, { useMemo } from 'react';
import {
  BarChart3,
  Building2,
  Camera,
  CheckCircle2,
  CloudDownload,
  CreditCard,
  FileSpreadsheet,
  FolderOpen,
  Hammer,
  Home,
  Layers,
  MapPin,
  PieChart,
  Receipt,
  RefreshCw,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { ActiveTab, Batch, Unit, Vendor } from '../types/huntara';
import { formatRupiah, hitungKeuangan } from '../utils/formatters';
import { DashboardBannerSection } from './DashboardBannerSection';
import { DonutChart, StackedBarChart } from './DashboardCharts';

interface DashboardViewProps {
  units: Unit[];
  batches: Batch[];
  vendors: Vendor[];
  selectedVendorId: string;
  webhookUrl: string;
  lastSheetSync: string | null;
  isPullingSheets: boolean;
  onPullSheets: () => void;
  onSwitchTab: (tab: ActiveTab) => void;
  onFilterByDesa: (kecamatan: string, desa: string) => void;
  onQuickDemo100: () => void;
}

const FOCUS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2';

const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : 0);

const progressTone = (v: number) =>
  v === 100 ? 'bg-emerald-600' : v >= 50 ? 'bg-amber-500' : 'bg-slate-400';

interface Segment {
  label: string;
  value: number;
  tone: string;
}

const SegmentedBar: React.FC<{
  title: string;
  total: number;
  icon: React.ReactNode;
  segments: Segment[];
}> = ({ title, total, icon, segments }) => (
  <div>
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        {icon}
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      </div>
      <span className="text-xs tabular-nums text-slate-500">{total} unit aktif</span>
    </div>
    <div
      className="mt-2.5 flex h-2.5 overflow-hidden rounded-full bg-slate-100"
      role="img"
      aria-label={`${title}: ${segments.map((s) => `${s.label} ${s.value}`).join(', ')}`}
    >
      {segments.map(
        (s) =>
          s.value > 0 && (
            <div
              key={s.label}
              className={s.tone}
              style={{ width: `${total > 0 ? (s.value / total) * 100 : 0}%` }}
            />
          )
      )}
    </div>
    <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-4">
      {segments.map((s) => (
        <li key={s.label} className="flex items-start gap-2">
          <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${s.tone}`} aria-hidden="true" />
          <div className="min-w-0">
            <div className="text-xs leading-tight text-slate-500">{s.label}</div>
            <div className="mt-0.5 text-sm font-semibold tabular-nums text-slate-900">{s.value}</div>
          </div>
        </li>
      ))}
    </ul>
  </div>
);

const MetricCard: React.FC<{
  label: string;
  value: React.ReactNode;
  note: React.ReactNode;
  icon: React.ReactNode;
  iconBg: string;
}> = ({ label, value, note, icon, iconBg }) => (
  <div className="flex items-start gap-3.5 rounded-lg border border-slate-200 bg-white p-4">
    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${iconBg}`}>
      {icon}
    </div>
    <div className="min-w-0">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="mt-0.5 text-2xl font-semibold tabular-nums text-slate-900">{value}</div>
      <div className="mt-0.5 text-xs tabular-nums text-slate-500">{note}</div>
    </div>
  </div>
);

const AdminRow: React.FC<{
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
}> = ({ icon, label, value }) => (
  <div className="flex items-center justify-between gap-4 py-2.5">
    <dt className="flex items-center gap-2 text-slate-600">
      {icon}
      <span>{label}</span>
    </dt>
    <dd className="text-right font-semibold tabular-nums text-slate-900">{value}</dd>
  </div>
);

export const DashboardView: React.FC<DashboardViewProps> = ({
  units,
  batches,
  vendors,
  selectedVendorId,
  webhookUrl,
  lastSheetSync,
  isPullingSheets,
  onPullSheets,
  onSwitchTab,
  onFilterByDesa,
  onQuickDemo100,
}) => {
  const activeVendor = useMemo(
    () => (selectedVendorId === 'ALL' ? vendors[0] : vendors.find((v) => v.id === selectedVendorId)) || vendors[0],
    [selectedVendorId, vendors]
  );

  const stats = useMemo(() => {
    const active = units.filter((u) => !u.batal);
    const batal = units.filter((u) => u.batal);
    const p100 = active.filter((u) => Number(u.progres) === 100);
    const p50 = active.filter((u) => Number(u.progres) >= 50 && Number(u.progres) < 100);
    const p0 = active.filter((u) => Number(u.progres) < 50);
    const siapTagih = p100.filter((u) => u.statusTagihan === 'BELUM_DITAGIHKAN');
    const sudahDiajukan = active.filter((u) => u.statusTagihan === 'DIAJUKAN');
    const sudahCair = active.filter((u) => u.statusTagihan === 'CAIR');
    const withPhotos = active.filter(
      (u) => Boolean(u.foto0 || u.foto50 || u.foto100_1 || u.foto100_2 || u.foto100_3)
    );
    const withDriveFolder = active.filter((u) => Boolean(u.folderDriveUrl));

    const totalProgresAvg =
      active.length > 0
        ? Math.round(active.reduce((acc, u) => acc + (Number(u.progres) || 0), 0) / active.length)
        : 0;

    return {
      total: units.length,
      activeCount: active.length,
      batalCount: batal.length,
      p100Count: p100.length,
      p50Count: p50.length,
      p0Count: p0.length,
      siapTagihCount: siapTagih.length,
      sudahDiajukanCount: sudahDiajukan.length,
      sudahCairCount: sudahCair.length,
      belumSelesaiCount: Math.max(0, active.length - sudahCair.length - sudahDiajukan.length - siapTagih.length),
      withPhotosCount: withPhotos.length,
      withDriveFolderCount: withDriveFolder.length,
      totalProgresAvg,
      estimasiSiapTagih: hitungKeuangan(siapTagih.length, activeVendor),
      estimasiTotalKontrak: hitungKeuangan(active.length, activeVendor),
    };
  }, [units, activeVendor]);

  const desaBreakdown = useMemo(() => {
    const map = new Map<
      string,
      {
        kecamatan: string;
        desa: string;
        total: number;
        batal: number;
        p0: number;
        p50: number;
        p100: number;
        siapTagih: number;
        avgProgres: number;
      }
    >();

    for (const u of units) {
      const kec = u.kecamatan || 'Lainnya';
      const desa = u.desa || 'Umum';
      const key = `${kec}::${desa}`;
      const existing = map.get(key) || {
        kecamatan: kec,
        desa,
        total: 0,
        batal: 0,
        p0: 0,
        p50: 0,
        p100: 0,
        siapTagih: 0,
        avgProgres: 0,
      };

      if (u.batal) {
        existing.batal += 1;
      } else {
        existing.total += 1;
        const prog = Number(u.progres) || 0;
        if (prog === 100) {
          existing.p100 += 1;
          if (u.statusTagihan === 'BELUM_DITAGIHKAN') existing.siapTagih += 1;
        } else if (prog >= 50) {
          existing.p50 += 1;
        } else {
          existing.p0 += 1;
        }
        existing.avgProgres += prog;
      }
      map.set(key, existing);
    }

    return Array.from(map.values())
      .map((row) => ({
        ...row,
        avgProgres: row.total > 0 ? Math.round(row.avgProgres / row.total) : 0,
      }))
      .sort((a, b) => a.kecamatan.localeCompare(b.kecamatan) || a.desa.localeCompare(b.desa));
  }, [units]);

  const hargaSatuan = activeVendor?.hargaSatuan || 33998000;

  return (
    <div className="space-y-6">
      {/* Header Simpel */}
      <header className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Program Percepatan Huntara BNPB · Provinsi Nusa Tenggara Timur
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            {selectedVendorId === 'ALL'
              ? 'Konsolidasi Seluruh Kontraktor Pelaksana'
              : activeVendor?.nama || 'Kontraktor Pelaksana'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onPullSheets}
            disabled={isPullingSheets}
            className={`inline-flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS}`}
          >
            <RefreshCw className={`h-4 w-4 text-emerald-600 ${isPullingSheets ? 'animate-spin' : ''}`} />
            <span>{isPullingSheets ? 'Menarik data...' : 'Tarik Google Sheet'}</span>
          </button>
          <button
            type="button"
            onClick={() => onSwitchTab('batches')}
            className={`inline-flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-md bg-orange-600 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-orange-700 ${FOCUS}`}
          >
            <Receipt className="h-4 w-4" />
            <span>Ajukan Pencairan ({stats.siapTagihCount})</span>
          </button>
        </div>
      </header>

      {/* Text berjalan data proyek + Banner 6 gambar mode slide */}
      <DashboardBannerSection
        vendorLabel={
          selectedVendorId === 'ALL' ? 'Konsolidasi Seluruh Kontraktor' : activeVendor?.nama || 'Kontraktor Pelaksana'
        }
        stats={{
          activeCount: stats.activeCount,
          batalCount: stats.batalCount,
          p0Count: stats.p0Count,
          p50Count: stats.p50Count,
          p100Count: stats.p100Count,
          siapTagihCount: stats.siapTagihCount,
          sudahDiajukanCount: stats.sudahDiajukanCount,
          sudahCairCount: stats.sudahCairCount,
          withPhotosCount: stats.withPhotosCount,
          withDriveFolderCount: stats.withDriveFolderCount,
          totalProgresAvg: stats.totalProgresAvg,
          nettoSiapTagih: stats.estimasiSiapTagih.netto,
          brutoTotalKontrak: stats.estimasiTotalKontrak.totalBruto,
          batchCount: batches.length,
          desaCount: desaBreakdown.length,
        }}
        desaHighlights={desaBreakdown}
        lastSheetSync={lastSheetSync}
        onSwitchTab={onSwitchTab}
        onScrollToDesaTable={() => {
          document.getElementById('rekap-progres-desa')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }}
      />

      {/* 4 Indikator Utama dengan Hiasan Icon Berbeda Warna */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Total BNBA Aktif"
          value={stats.activeCount}
          note={stats.batalCount > 0 ? `${stats.batalCount} unit batal` : 'Semua unit aktif'}
          icon={<Home className="h-5 w-5" />}
          iconBg="bg-orange-50 text-orange-600"
        />
        <MetricCard
          label="Rata-rata Fisik"
          value={`${stats.totalProgresAvg}%`}
          note={`${stats.p100Count} unit selesai (${pct(stats.p100Count, stats.activeCount)}%)`}
          icon={<TrendingUp className="h-5 w-5" />}
          iconBg="bg-emerald-50 text-emerald-600"
        />
        <MetricCard
          label="Dokumentasi Foto"
          value={stats.withPhotosCount}
          note={`dari ${stats.activeCount} unit aktif`}
          icon={<Camera className="h-5 w-5" />}
          iconBg="bg-sky-50 text-sky-600"
        />
        <MetricCard
          label="Folder Drive Terhubung"
          value={stats.withDriveFolderCount}
          note={`dari ${stats.activeCount} unit aktif`}
          icon={<FolderOpen className="h-5 w-5" />}
          iconBg="bg-amber-50 text-amber-600"
        />
      </div>

      {/* Grafik Donut & Grafik Batang Realisasi */}
      <section aria-label="Grafik donat dan batang progres wilayah" className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <DonutChart
          title="Grafik Donat Progres Fisik"
          subtitle="Sebaran tahapan unit aktif"
          icon={
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-orange-600">
              <PieChart className="h-4 w-4" aria-hidden="true" />
            </span>
          }
          centerValue={`${stats.totalProgresAvg}%`}
          centerLabel="Rata-rata"
          slices={[
            {
              id: 'p100',
              label: 'Selesai 100%',
              value: stats.p100Count,
              color: '#059669',
              dotClass: 'bg-emerald-600',
            },
            {
              id: 'p50',
              label: 'Struktur 50%',
              value: stats.p50Count,
              color: '#f59e0b',
              dotClass: 'bg-amber-500',
            },
            {
              id: 'p0',
              label: 'Tahap Awal',
              value: stats.p0Count,
              color: '#cbd5e1',
              dotClass: 'bg-slate-300',
            },
          ]}
          onSelectSlice={() => onSwitchTab('units')}
        />

        <DonutChart
          title="Grafik Donat Status Tagihan"
          subtitle="Kesiapan pencairan BNBA"
          icon={
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <CreditCard className="h-4 w-4" aria-hidden="true" />
            </span>
          }
          centerValue={stats.siapTagihCount}
          centerLabel="Siap Tagih"
          slices={[
            {
              id: 'cair',
              label: 'Sudah Cair',
              value: stats.sudahCairCount,
              color: '#059669',
              dotClass: 'bg-emerald-600',
            },
            {
              id: 'diajukan',
              label: 'Diajukan Batch',
              value: stats.sudahDiajukanCount,
              color: '#0284c7',
              dotClass: 'bg-sky-600',
            },
            {
              id: 'siap',
              label: 'Siap Tagih',
              value: stats.siapTagihCount,
              color: '#ea580c',
              dotClass: 'bg-orange-600',
            },
            {
              id: 'belum',
              label: 'Belum Selesai',
              value: stats.belumSelesaiCount,
              color: '#cbd5e1',
              dotClass: 'bg-slate-300',
            },
          ]}
          onSelectSlice={() => onSwitchTab('batches')}
        />

        <StackedBarChart
          title="Grafik Batang per Desa"
          subtitle="Klik batang untuk lihat BNBA desa"
          icon={
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
              <BarChart3 className="h-4 w-4" aria-hidden="true" />
            </span>
          }
          data={desaBreakdown.slice(0, 7).map((row) => ({
            id: `${row.kecamatan}::${row.desa}`,
            label: row.desa,
            subLabel: row.kecamatan,
            total: row.total,
            p100: row.p100,
            p50: row.p50,
            p0: row.p0,
            avgProgres: row.avgProgres,
          }))}
          onSelectBar={(bar) => onFilterByDesa(bar.subLabel || 'ALL', bar.label)}
        />
      </section>

      {/* Ringkasan Progres & Potensi Tagih */}
      <section
        aria-label="Ringkasan progres dan penagihan"
        className="grid grid-cols-1 gap-6 rounded-lg border border-slate-200 bg-white p-6 lg:grid-cols-3"
      >
        <div className="space-y-6 lg:col-span-2">
          <SegmentedBar
            title="Progres Fisik Lapangan"
            total={stats.activeCount}
            icon={
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-amber-50 text-amber-600">
                <Hammer className="h-4 w-4" aria-hidden="true" />
              </span>
            }
            segments={[
              { label: 'Selesai 100%', value: stats.p100Count, tone: 'bg-emerald-600' },
              { label: 'Struktur (50–99%)', value: stats.p50Count, tone: 'bg-amber-500' },
              { label: 'Awal (<50%)', value: stats.p0Count, tone: 'bg-slate-300' },
            ]}
          />
          <SegmentedBar
            title="Status Penagihan Termin"
            total={stats.activeCount}
            icon={
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-50 text-emerald-600">
                <CreditCard className="h-4 w-4" aria-hidden="true" />
              </span>
            }
            segments={[
              { label: 'Sudah cair', value: stats.sudahCairCount, tone: 'bg-emerald-600' },
              { label: 'Diajukan', value: stats.sudahDiajukanCount, tone: 'bg-sky-600' },
              { label: 'Siap tagih', value: stats.siapTagihCount, tone: 'bg-orange-500' },
              { label: 'Belum selesai', value: stats.belumSelesaiCount, tone: 'bg-slate-300' },
            ]}
          />
        </div>

        <div className="flex flex-col justify-between rounded-lg bg-slate-900 p-5 text-white">
          <div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-slate-300">Potensi Tagih Netto</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-md bg-orange-500/20 text-orange-400">
                <Wallet className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <div className="mt-2 break-words text-2xl font-semibold tabular-nums">
              {formatRupiah(stats.estimasiSiapTagih.netto)}
            </div>
            <div className="mt-0.5 text-xs text-slate-400">dari {stats.siapTagihCount} unit siap ditagih</div>
          </div>

          <dl className="mt-5 space-y-2 border-t border-white/10 pt-4 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-400">Bruto siap tagih</dt>
              <dd className="tabular-nums">{formatRupiah(stats.estimasiSiapTagih.totalBruto)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-400">Bruto kontrak aktif</dt>
              <dd className="tabular-nums">{formatRupiah(stats.estimasiTotalKontrak.totalBruto)}</dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Tabel Wilayah Ringkas + Panel Aksi Kanan */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <section
          id="rekap-progres-desa"
          className="overflow-hidden rounded-lg border border-slate-200 bg-white xl:col-span-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
                <MapPin className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-slate-900">Progres per Desa</h2>
                <p className="text-xs text-slate-500">Klik desa untuk membuka daftar penerima BNBA</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSwitchTab('units')}
              className={`shrink-0 cursor-pointer whitespace-nowrap rounded text-sm font-medium text-orange-700 hover:text-orange-800 hover:underline ${FOCUS}`}
            >
              Lihat semua BNBA
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th scope="col" className="px-6 py-2.5">
                    Desa &amp; Kecamatan
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right">
                    Aktif
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right">
                    Selesai
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right">
                    Siap Tagih
                  </th>
                  <th scope="col" className="w-44 px-6 py-2.5">
                    Capaian Fisik
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {desaBreakdown.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-12 text-center text-sm text-slate-500">
                      Belum ada data unit BNBA untuk vendor ini.
                    </td>
                  </tr>
                ) : (
                  desaBreakdown.map((row) => (
                    <tr
                      key={`${row.kecamatan}-${row.desa}`}
                      tabIndex={0}
                      onClick={() => onFilterByDesa(row.kecamatan, row.desa)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onFilterByDesa(row.kecamatan, row.desa);
                        }
                      }}
                      className="cursor-pointer transition-colors hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-500"
                    >
                      <td className="px-6 py-3">
                        <div className="font-medium text-slate-900">{row.desa}</div>
                        <div className="text-xs text-slate-500">
                          Kec. {row.kecamatan}
                          {row.batal > 0 ? ` · ${row.batal} batal` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-slate-900">{row.total}</td>
                      <td className="px-3 py-3 text-right tabular-nums font-medium text-emerald-700">
                        {row.p100}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums font-medium text-orange-700">
                        {row.siapTagih}
                      </td>
                      <td className="px-6 py-3">
                        <div className="flex items-center gap-2.5">
                          <div
                            className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100"
                            role="progressbar"
                            aria-valuenow={row.avgProgres}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-label={`Capaian fisik desa ${row.desa}`}
                          >
                            <div
                              className={`h-full rounded-full ${progressTone(row.avgProgres)}`}
                              style={{ width: `${row.avgProgres}%` }}
                            />
                          </div>
                          <span className="w-9 text-right text-xs tabular-nums text-slate-700">
                            {row.avgProgres}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {desaBreakdown.length > 0 && (
                <tfoot>
                  <tr className="border-t border-slate-200 bg-slate-50 text-sm font-semibold text-slate-900">
                    <th scope="row" className="px-6 py-3 text-left">
                      Total ({desaBreakdown.length} desa)
                    </th>
                    <td className="px-3 py-3 text-right tabular-nums">{stats.activeCount}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-emerald-700">{stats.p100Count}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-orange-700">{stats.siapTagihCount}</td>
                    <td className="px-6 py-3 text-right text-xs tabular-nums text-slate-700">
                      Rata-rata {stats.totalProgresAvg}%
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </section>

        {/* Kolom Kanan Ringkas */}
        <div className="space-y-6">
          <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-slate-900">Google Spreadsheet</h2>
                <p className="text-xs text-slate-500">
                  {webhookUrl ? 'Endpoint terhubung' : 'Belum dikonfigurasi'} ·{' '}
                  {lastSheetSync ? lastSheetSync : 'belum ditarik'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={onPullSheets}
                disabled={isPullingSheets}
                className={`inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS}`}
              >
                <CloudDownload className="h-4 w-4" />
                <span>{isPullingSheets ? 'Mengambil data...' : 'Tarik Data Terbaru'}</span>
              </button>
              <button
                type="button"
                onClick={() => onSwitchTab('sheets')}
                className={`inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 ${FOCUS}`}
              >
                <FolderOpen className="h-4 w-4 text-amber-600" />
                <span>Pengaturan Sheet &amp; Drive</span>
              </button>
            </div>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <Receipt className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="text-base font-semibold text-slate-900">Administrasi &amp; Batch</h2>
            </div>

            <dl className="mt-3 divide-y divide-slate-100 text-sm">
              <AdminRow
                icon={<Building2 className="h-4 w-4 text-slate-400" />}
                label="Harga satuan"
                value={formatRupiah(hargaSatuan)}
              />
              <AdminRow
                icon={<Layers className="h-4 w-4 text-sky-500" />}
                label="Batch terbit"
                value={`${batches.length} batch`}
              />
              <AdminRow
                icon={<CheckCircle2 className="h-4 w-4 text-emerald-500" />}
                label="Diajukan / cair"
                value={`${stats.sudahDiajukanCount + stats.sudahCairCount} unit`}
              />
            </dl>

            <div className="mt-4 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={onQuickDemo100}
                className={`w-full cursor-pointer rounded-md border border-dashed border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-600 transition-colors hover:border-slate-400 hover:bg-slate-50 ${FOCUS}`}
              >
                Simulasi Demo: Set 12 Unit 100%
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};