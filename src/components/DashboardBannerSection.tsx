import React, { useMemo, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { ActiveTab } from '../types/huntara';
import { formatRupiah } from '../utils/formatters';
import { PhotoSlideBanner, SlideBannerItem } from './PhotoSlideBanner';

export interface DashboardBannerStats {
  activeCount: number;
  batalCount: number;
  p0Count: number;
  p50Count: number;
  p100Count: number;
  siapTagihCount: number;
  sudahDiajukanCount: number;
  sudahCairCount: number;
  withPhotosCount: number;
  withDriveFolderCount: number;
  totalProgresAvg: number;
  nettoSiapTagih: number;
  brutoTotalKontrak: number;
  batchCount: number;
  desaCount: number;
}

export interface DesaSummaryChip {
  desa: string;
  kecamatan: string;
  total: number;
  p100: number;
  avgProgres: number;
}

interface DashboardBannerSectionProps {
  vendorLabel: string;
  stats: DashboardBannerStats;
  desaHighlights: DesaSummaryChip[];
  lastSheetSync: string | null;
  onSwitchTab: (tab: ActiveTab) => void;
  onScrollToDesaTable: () => void;
}

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2';

export const DashboardBannerSection: React.FC<DashboardBannerSectionProps> = ({
  vendorLabel,
  stats,
  desaHighlights,
  lastSheetSync,
  onSwitchTab,
  onScrollToDesaTable,
}) => {
  const [isTickerPaused, setIsTickerPaused] = useState(false);

  const completionPct =
    stats.activeCount > 0 ? Math.round((stats.p100Count / stats.activeCount) * 100) : 0;

  const slides: SlideBannerItem[] = useMemo(
    () => [
      {
        id: 'lahan-awal',
        number: '01',
        tabLabel: 'Tahap Awal',
        kicker: `Tahap 01 · Persiapan Lahan & Pengukuran Tapak · ${vendorLabel}`,
        title: 'Pemetaan Lahan dan Penentuan Titik BNBA Awal',
        subtitle:
          'Pematokan kavling serta verifikasi batas tapak hunian sementara di lapangan sebelum pekerjaan pondasi dimulai.',
        statPrimary: `${stats.p0Count} unit tahap awal`,
        statSecondary: `${stats.activeCount} unit BNBA aktif (${stats.batalCount} batal)`,
        imageSrc: '/src/assets/images/huntara_slide_lahan_awal_1796134496547.jpg',
        imageAlt: 'Persiapan lahan dan pengukuran tapak konstruksi Huntara di Nusa Tenggara Timur',
        ctaLabel: 'Lihat Daftar BNBA',
        onAction: () => onSwitchTab('units'),
      },
      {
        id: 'struktur-rangka',
        number: '02',
        tabLabel: 'Struktur 50%',
        kicker: `Tahap 02 · Pondasi & Rangka Baja Ringan · ${vendorLabel}`,
        title: 'Pemasangan Pondasi dan Struktur Rangka Huntara',
        subtitle:
          'Perakitan rangka baja ringan galvanis dan sloof beton sesuai standar ketahanan konstruksi darurat BNPB.',
        statPrimary: `${stats.p50Count} unit tahap struktur`,
        statSecondary: `Rata-rata progres wilayah ${stats.totalProgresAvg}%`,
        imageSrc: '/src/assets/images/huntara_slide_struktur_rangka_1796134499021.jpg',
        imageAlt: 'Pekerjaan perakitan rangka baja ringan dan pondasi beton Huntara NTT',
        ctaLabel: 'Pantau Progres Fisik',
        onAction: () => onSwitchTab('units'),
      },
      {
        id: 'unit-selesai',
        number: '03',
        tabLabel: 'Selesai 100%',
        kicker: `Tahap 03 · Penyelesaian Fisik 100% · ${vendorLabel}`,
        title: 'Unit Hunian Sementara Selesai dan Layak Huni',
        subtitle:
          'Pemasangan dinding, atap zincalume, bukaan ventilasi, serta finishing teras siap diperiksa tim pengawas.',
        statPrimary: `${stats.p100Count} unit selesai 100%`,
        statSecondary: `${completionPct}% dari seluruh unit aktif`,
        imageSrc: '/src/assets/images/huntara_slide_unit_selesai_1796134497884.jpg',
        imageAlt: 'Deretan unit Huntara yang telah rampung 100 persen di Provinsi NTT',
        ctaLabel: 'Ajukan Pencairan',
        onAction: () => onSwitchTab('batches'),
      },
      {
        id: 'verifikasi-lapangan',
        number: '04',
        tabLabel: 'Dokumentasi',
        kicker: `Tahap 04 · Geotagging & Sinkronisasi Cloud · ${vendorLabel}`,
        title: 'Verifikasi 12 Slot Foto Lapangan ke Google Drive',
        subtitle:
          'Setiap progres 0%, 50%, dan 100% tercatat otomatis lengkap dengan koordinat GPS dan stempel waktu resmi.',
        statPrimary: `${stats.withPhotosCount}/${stats.activeCount} unit berfoto`,
        statSecondary: `${stats.withDriveFolderCount} folder Drive terhubung`,
        imageSrc: '/src/assets/images/huntara_slide_verifikasi_lapangan_1796134499292.jpg',
        imageAlt: 'Petugas teknik melakukan verifikasi dan dokumentasi foto Huntara di lapangan',
        ctaLabel: 'Sinkron Google Sheet',
        onAction: () => onSwitchTab('sheets'),
      },
      {
        id: 'kawasan-desa',
        number: '05',
        tabLabel: 'Wilayah NTT',
        kicker: `Tahap 05 · Konsolidasi Sebaran Desa · ${vendorLabel}`,
        title: `Sebaran Realisasi pada ${stats.desaCount} Desa di Provinsi NTT`,
        subtitle:
          'Rekapitulasi capaian pembangunan per desa dan kecamatan terhubung langsung dengan daftar penerima manfaat.',
        statPrimary: `${stats.desaCount} desa terdokumentasi`,
        statSecondary: `${stats.sudahDiajukanCount + stats.sudahCairCount} unit diajukan/cair`,
        imageSrc: '/src/assets/images/huntara_slide_kawasan_desa_1796134498688.jpg',
        imageAlt: 'Kawasan permukiman desa Huntara dengan jalan rabat beton dan prasarana lingkungan',
        ctaLabel: 'Lihat Rekap Desa',
        onAction: onScrollToDesaTable,
      },
      {
        id: 'siap-huni',
        number: '06',
        tabLabel: 'Pencairan',
        kicker: `Tahap 06 · Termin Penagihan & Serah Terima · ${vendorLabel}`,
        title: 'Kesiapan Berkas Tagihan Termin dan Serah Terima Warga',
        subtitle:
          'Pengelompokan batch BNBA yang telah selesai 100% beserta kelengkapan cetak SPP, SPS, Invoice, dan Kuitansi A4.',
        statPrimary: `${stats.siapTagihCount} unit siap ditagih`,
        statSecondary: `Potensi netto ${formatRupiah(stats.nettoSiapTagih)}`,
        imageSrc: '/src/assets/images/huntara_slide_siap_huni_1796134499428.jpg',
        imageAlt: 'Unit Huntara siap huni dalam suasana pagi yang tertata di Nusa Tenggara Timur',
        ctaLabel: 'Kelola Batch Termin',
        onAction: () => onSwitchTab('batches'),
      },
    ],
    [vendorLabel, stats, completionPct, onSwitchTab, onScrollToDesaTable]
  );

  const tickerItems = useMemo(() => {
    const items: Array<{ label: string; value: string; tone?: string }> = [
      {
        label: 'Total BNBA Aktif',
        value: `${stats.activeCount} unit (${stats.batalCount} batal)`,
      },
      {
        label: 'Rata-rata Fisik',
        value: `${stats.totalProgresAvg}%`,
        tone: 'text-orange-700',
      },
      {
        label: 'Selesai 100%',
        value: `${stats.p100Count} unit (${completionPct}%)`,
        tone: 'text-emerald-700',
      },
      {
        label: 'Tahap Struktur 50%',
        value: `${stats.p50Count} unit`,
        tone: 'text-amber-700',
      },
      {
        label: 'Tahap Awal 0%',
        value: `${stats.p0Count} unit`,
      },
      {
        label: 'Siap Tagih Termin',
        value: `${stats.siapTagihCount} unit · Netto ${formatRupiah(stats.nettoSiapTagih)}`,
        tone: 'text-orange-700',
      },
      {
        label: 'Nilai Kontrak Aktif',
        value: `Bruto ${formatRupiah(stats.brutoTotalKontrak)}`,
      },
      {
        label: 'Dokumentasi Foto',
        value: `${stats.withPhotosCount}/${stats.activeCount} unit · ${stats.withDriveFolderCount} folder Drive`,
      },
      {
        label: 'Batch Pencairan',
        value: `${stats.batchCount} batch (${stats.sudahDiajukanCount} diajukan · ${stats.sudahCairCount} cair)`,
      },
      {
        label: 'Sinkron Sheet',
        value: lastSheetSync ? lastSheetSync : 'Menunggu sinkronisasi sesi ini',
      },
    ];

    for (const d of desaHighlights.slice(0, 6)) {
      items.push({
        label: `Desa ${d.desa}`,
        value: `${d.p100}/${d.total} selesai (${d.avgProgres}%)`,
      });
    }

    return items;
  }, [stats, completionPct, lastSheetSync, desaHighlights]);

  return (
    <div className="space-y-4">
      {/* Running Data Ticker (Text Berjalan Data Proyek Real-Time) */}
      <div
        className="huntara-marquee-group flex h-10 items-center overflow-hidden rounded-lg border border-slate-200 bg-white"
        data-paused={isTickerPaused ? 'true' : 'false'}
        aria-label="Informasi data progres proyek berjalan"
      >
        <div className="flex h-full shrink-0 items-center border-r border-slate-200 bg-slate-900 px-3.5 text-xs font-semibold whitespace-nowrap text-white">
          Data Realisasi BNBA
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
                {tickerItems.map((item, idx) => (
                  <div
                    key={`${dupIdx}-${idx}`}
                    className="flex shrink-0 items-center gap-2 border-r border-slate-200 px-4 whitespace-nowrap"
                  >
                    <span className="text-slate-500">{item.label}</span>
                    <span className={`font-semibold tabular-nums ${item.tone || 'text-slate-900'}`}>
                      {item.value}
                    </span>
                  </div>
                ))}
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

      {/* 6-Slide Professional Hero Banner */}
      <PhotoSlideBanner slides={slides} />
    </div>
  );
};
