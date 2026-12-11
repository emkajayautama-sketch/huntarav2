import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calculator,
  CheckCircle2,
  CheckSquare,
  Edit3,
  FileText,
  Layers,
  Plus,
  Printer,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { AppSettings, Batch, Unit, Vendor } from '../types/huntara';
import {
  formatRupiah,
  generateAutoKuitansiNo,
  getTodayIndonesian,
  hitungKeuangan,
} from '../utils/formatters';
import { PhotoSlideBanner, SlideBannerItem } from './PhotoSlideBanner';

interface BatchesViewProps {
  units: Unit[];
  batches: Batch[];
  vendors: Vendor[];
  selectedVendorId: string;
  settings: AppSettings;
  onCreateBatch: (batch: Batch) => Promise<void>;
  onUpdateBatchStatus: (batchId: string, status: Batch['status']) => Promise<void>;
  onUpdateBatch?: (batch: Batch) => Promise<void>;
  onDeleteBatch: (batchId: string) => Promise<void>;
  onOpenPrintForBatch: (batchId: string) => void;
  onNotify: (msg: string, type: 'success' | 'error' | 'info') => void;
}

type ModalStep = 'vendor' | 'units' | 'calc';

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2';

export const BatchesView: React.FC<BatchesViewProps> = ({
  units,
  batches,
  vendors,
  selectedVendorId,
  settings,
  onCreateBatch,
  onUpdateBatchStatus,
  onUpdateBatch,
  onDeleteBatch,
  onOpenPrintForBatch,
  onNotify,
}) => {
  const defaultVendor =
    (selectedVendorId === 'ALL' ? vendors[0] : vendors.find((v) => v.id === selectedVendorId)) || vendors[0];

  const [activeModal, setActiveModal] = useState<ModalStep | null>(null);
  const [vendorId, setVendorId] = useState(defaultVendor?.id || 'vendor-emka-utama');
  const [namaBatch, setNamaBatch] = useState(`Pencairan Gelondongan Tahap ${batches.length + 1}`);
  const [noInvoice, setNoInvoice] = useState(generateAutoKuitansiNo(defaultVendor, batches.length + 1));
  const [tglInvoice, setTglInvoice] = useState(getTodayIndonesian());
  const [noSpp, setNoSpp] = useState(`00${batches.length + 1}/${defaultVendor?.kodeSurat || 'EMKA'}/XI/2026`);
  const [tglSpp, setTglSpp] = useState(getTodayIndonesian());
  const [noSps, setNoSps] = useState(`0${batches.length + 1}/${defaultVendor?.kodeSurat || 'EMKA'}/SPS/XI/2026`);
  const [tglSps, setTglSps] = useState(getTodayIndonesian());
  const [noPemeriksaan, setNoPemeriksaan] = useState(
    `0${batches.length + 1}/${defaultVendor?.kodeSurat || 'EMKA'}/PEMERIKSAAN/XI/2026`
  );
  const [tglPemeriksaan, setTglPemeriksaan] = useState(getTodayIndonesian());
  const [tglCover, setTglCover] = useState(getTodayIndonesian());
  const [catatan, setCatatan] = useState('');

  const [editingBatch, setEditingBatch] = useState<Batch | null>(null);
  const [editFields, setEditFields] = useState({
    noInvoice: '',
    tglInvoice: '',
    noSpp: '',
    tglSpp: '',
    noSps: '',
    tglSps: '',
    noPemeriksaan: '',
    tglPemeriksaan: '',
    tglCoverDokumentasi: '',
    catatan: '',
  });

  const handleOpenEditBatch = (b: Batch) => {
    setEditingBatch(b);
    setEditFields({
      noInvoice: b.noInvoice || '',
      tglInvoice: b.tglInvoice || '',
      noSpp: b.noSpp || '',
      tglSpp: b.tglSpp || '',
      noSps: b.noSps || '',
      tglSps: b.tglSps || '',
      noPemeriksaan: b.noPemeriksaan || b.noSps || `01/${defaultVendor?.kodeSurat || 'EMKA'}/PEMERIKSAAN/XI/2026`,
      tglPemeriksaan: b.tglPemeriksaan || b.tglSps || getTodayIndonesian(),
      tglCoverDokumentasi: b.tglCoverDokumentasi || '',
      catatan: b.catatan || '',
    });
  };

  const handleSaveEditBatch = async () => {
    if (!editingBatch) return;
    if (onUpdateBatch) {
      await onUpdateBatch({
        ...editingBatch,
        ...editFields,
      });
      onNotify('Nomor dan tanggal surat batch berhasil diperbarui!', 'success');
    }
    setEditingBatch(null);
  };

  const [filterDesa, setFilterDesa] = useState('ALL');
  const [only100, setOnly100] = useState(true);
  const [allowUnderMin, setAllowUnderMin] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pickNumbersText, setPickNumbersText] = useState('');
  const [taxMode, setTaxMode] = useState<'DPP' | 'DIRECT'>('DPP');

  const activeVendor = useMemo(
    () => vendors.find((v) => v.id === vendorId) || vendors[0],
    [vendors, vendorId]
  );

  const vendorUnits = useMemo(
    () => units.filter((u) => !u.batal && u.vendorId === vendorId),
    [units, vendorId]
  );

  const eligibleUnits = useMemo(() => {
    return vendorUnits.filter((u) => {
      if (u.statusTagihan !== 'BELUM_DITAGIHKAN') return false;
      if (only100 && Number(u.progres) !== 100) return false;
      if (filterDesa !== 'ALL' && u.desa !== filterDesa) return false;
      return true;
    });
  }, [vendorUnits, only100, filterDesa]);

  const desaOptions = useMemo(
    () => Array.from(new Set(vendorUnits.map((u) => u.desa).filter(Boolean))).sort(),
    [vendorUnits]
  );

  const fin = useMemo(
    () => hitungKeuangan(selectedIds.length, activeVendor, taxMode),
    [selectedIds.length, activeVendor, taxMode]
  );

  const toggleUnit = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleQuickPick = (count: number) => {
    const picked = eligibleUnits.slice(0, count).map((u) => u.id);
    setSelectedIds(picked);
    onNotify(`Memilih ${picked.length} unit siap tagih.`, 'info');
  };

  const handlePickByBnbaRange = () => {
    const tokens = pickNumbersText.split(',').map((s) => s.trim()).filter(Boolean);
    const targetNums = new Set<number>();
    for (const tok of tokens) {
      if (tok.includes('-')) {
        const [a, b] = tok.split('-').map((n) => parseInt(n.trim(), 10));
        if (!isNaN(a) && !isNaN(b)) {
          for (let i = Math.min(a, b); i <= Math.max(a, b); i++) targetNums.add(i);
        }
      } else {
        const n = parseInt(tok, 10);
        if (!isNaN(n)) targetNums.add(n);
      }
    }
    const matched = eligibleUnits.filter((u) => targetNums.has(u.noBnba)).map((u) => u.id);
    setSelectedIds(matched);
    onNotify(`Berhasil memilih ${matched.length} unit sesuai nomor BNBA.`, 'info');
  };

  const minReq = settings.minimalUnitTagihan || 10;

  const handleIssueBatch = async () => {
    if (selectedIds.length === 0) {
      onNotify('Pilih minimal 1 unit warga BNBA terlebih dahulu.', 'error');
      return;
    }
    if (!allowUnderMin && selectedIds.length < minReq) {
      onNotify(
        `Minimal pengajuan standar adalah ${minReq} unit (saat ini ${selectedIds.length} unit). Centang opsi "Izinkan di bawah ${minReq} unit" jika tetap ingin menerbitkan.`,
        'error'
      );
      return;
    }

    const batch: Batch = {
      id: `batch-${Date.now().toString(36)}`,
      vendorId,
      namaBatch,
      unitIds: selectedIds,
      jumlahUnit: selectedIds.length,
      hargaSatuan: fin.hargaSatuan,
      totalBruto: fin.totalBruto,
      dpp: fin.dpp,
      ppn: fin.ppn,
      pph: fin.pph,
      netto: fin.netto,
      noInvoice,
      tglInvoice,
      noSpp,
      tglSpp,
      noSps,
      tglSps,
      noPemeriksaan,
      tglPemeriksaan,
      tglCoverDokumentasi: tglCover,
      catatan,
      status: 'DIAJUKAN',
      createdAt: new Date().toISOString(),
    };

    await onCreateBatch(batch);
    setSelectedIds([]);
    setActiveModal(null);
  };

  const menuCards = [
    {
      id: 'vendor' as const,
      stepNum: '01',
      title: 'Perusahaan & Nomor Surat',
      summary: activeVendor?.nama || 'Atur Kuitansi, SPP & SPS',
      icon: FileText,
      cardBg: 'bg-orange-50/70 border-orange-200 hover:border-orange-400 hover:bg-orange-50',
      activeRing: activeModal === 'vendor' ? 'ring-2 ring-orange-500 border-orange-500 bg-orange-50' : '',
      iconWrap: 'bg-orange-600 text-white',
      numText: 'text-orange-700',
      onClick: () => setActiveModal('vendor'),
    },
    {
      id: 'units' as const,
      stepNum: '02',
      title: `Pilih Warga BNBA (${selectedIds.length})`,
      summary: `${eligibleUnits.length} unit siap ditagih`,
      icon: Users,
      cardBg: 'bg-sky-50/70 border-sky-200 hover:border-sky-400 hover:bg-sky-50',
      activeRing: activeModal === 'units' ? 'ring-2 ring-sky-500 border-sky-500 bg-sky-50' : '',
      iconWrap: 'bg-sky-600 text-white',
      numText: 'text-sky-700',
      onClick: () => setActiveModal('units'),
    },
    {
      id: 'calc' as const,
      stepNum: '03',
      title: 'Kalkulator & Terbitkan',
      summary: selectedIds.length > 0 ? `Netto ${formatRupiah(fin.netto)}` : 'Hitung PPN, PPh & Netto',
      icon: Calculator,
      cardBg: 'bg-emerald-50/70 border-emerald-200 hover:border-emerald-400 hover:bg-emerald-50',
      activeRing: activeModal === 'calc' ? 'ring-2 ring-emerald-500 border-emerald-500 bg-emerald-50' : '',
      iconWrap: 'bg-emerald-600 text-white',
      numText: 'text-emerald-700',
      onClick: () => setActiveModal('calc'),
    },
    {
      id: 'list' as const,
      stepNum: '04',
      title: `Riwayat Batch (${batches.length})`,
      summary: 'Daftar pengajuan & cetak PDF',
      icon: CheckSquare,
      cardBg: 'bg-violet-50/70 border-violet-200 hover:border-violet-400 hover:bg-violet-50',
      activeRing: activeModal === null ? 'ring-2 ring-violet-500 border-violet-500 bg-violet-50' : '',
      iconWrap: 'bg-violet-600 text-white',
      numText: 'text-violet-700',
      onClick: () => {
        setActiveModal(null);
        document.getElementById('riwayat-batch-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      },
    },
  ];

  const modalTitleMap: Record<ModalStep, { title: string; subtitle: string; iconBg: string }> = {
    vendor: {
      title: '1. Perusahaan & Penomoran Surat',
      subtitle: 'Atur kontraktor, nama batch, nomor Invoice/Kuitansi, SPP, dan SPS',
      iconBg: 'bg-orange-50 text-orange-600',
    },
    units: {
      title: `2. Pilih Warga BNBA (${selectedIds.length} terpilih)`,
      subtitle: `Tersedia ${eligibleUnits.length} unit siap tagih untuk ${activeVendor?.nama || 'Kontraktor'}`,
      iconBg: 'bg-sky-50 text-sky-600',
    },
    calc: {
      title: '3. Kalkulator Tagihan & Terbitkan Batch',
      subtitle: `${activeVendor?.nama || 'Kontraktor'} · ${selectedIds.length} Unit BNBA terpilih`,
      iconBg: 'bg-emerald-50 text-emerald-600',
    },
  };

  const batchSlides: SlideBannerItem[] = useMemo(
    () => [
      {
        id: 'batch-slide-1',
        number: '01',
        tabLabel: 'Administrasi',
        kicker: `Tahap 01 · Penomoran Surat & Kontraktor · ${activeVendor?.nama || 'Kontraktor'}`,
        title: 'Lengkapi Nomor Invoice, SPP, dan SPS Pengajuan Termin',
        subtitle:
          'Siapkan penomoran surat resmi secara terstruktur sebelum mencetak paket penagihan dana BNPB.',
        statPrimary: noInvoice,
        statSecondary: `Harga satuan ${formatRupiah(activeVendor?.hargaSatuan || 33998000)}`,
        imageSrc: '/src/assets/images/huntara_slide_lahan_awal_1796134496547.jpg',
        imageAlt: 'Persiapan lahan dan perencanaan tapak proyek Huntara BNPB NTT',
        ctaLabel: 'Atur Surat & Vendor',
        onAction: () => setActiveModal('vendor'),
      },
      {
        id: 'batch-slide-2',
        number: '02',
        tabLabel: 'Seleksi BNBA',
        kicker: `Tahap 02 · Verifikasi Penerima Manfaat · ${activeVendor?.nama || 'Kontraktor'}`,
        title: 'Pilih Daftar Warga BNBA yang Telah Rampung 100%',
        subtitle:
          'Seleksi penerima manfaat berdasarkan desa atau rentang nomor BNBA untuk masuk ke dalam batch pencairan.',
        statPrimary: `${eligibleUnits.length} unit siap tagih`,
        statSecondary: `${selectedIds.length} unit terpilih saat ini`,
        imageSrc: '/src/assets/images/huntara_slide_struktur_rangka_1796134499021.jpg',
        imageAlt: 'Proses konstruksi struktur rangka baja ringan Huntara di NTT',
        ctaLabel: 'Pilih Warga BNBA',
        onAction: () => setActiveModal('units'),
      },
      {
        id: 'batch-slide-3',
        number: '03',
        tabLabel: 'Unit Selesai',
        kicker: `Tahap 03 · Realisasi Fisik 100% · ${activeVendor?.nama || 'Kontraktor'}`,
        title: 'Hitung Bruto, DPP, PPN, PPh, dan Netto Otomatis',
        subtitle:
          'Kalkulator perpajakan konstruksi menghitung nilai bersih pencairan dan terbilang rupiah secara akurat.',
        statPrimary: formatRupiah(fin.netto),
        statSecondary: selectedIds.length > 0 ? `${selectedIds.length} unit terpilih` : 'Pilih unit untuk estimasi',
        imageSrc: '/src/assets/images/huntara_slide_unit_selesai_1796134497884.jpg',
        imageAlt: 'Deretan rumah hunian sementara Huntara yang telah selesai dibangun di NTT',
        ctaLabel: 'Buka Kalkulator',
        onAction: () => setActiveModal('calc'),
      },
      {
        id: 'batch-slide-4',
        number: '04',
        tabLabel: 'Dokumentasi',
        kicker: `Tahap 04 · Kelengkapan Bukti Lapangan · ${activeVendor?.nama || 'Kontraktor'}`,
        title: 'Lampiran Foto Geotagging Siap Cetak per Batch',
        subtitle:
          'Setiap unit dalam batch otomatis terhubung ke laporan 12 slot foto dokumentasi lapangan tiga halaman.',
        statPrimary: `${vendorUnits.filter((u) => Number(u.progres) === 100).length} unit selesai`,
        statSecondary: `Dari ${vendorUnits.length} unit aktif kontraktor`,
        imageSrc: '/src/assets/images/huntara_slide_verifikasi_lapangan_1796134499292.jpg',
        imageAlt: 'Petugas lapangan mendokumentasikan unit Huntara dengan tablet di NTT',
        ctaLabel: 'Pilih Unit Terverifikasi',
        onAction: () => setActiveModal('units'),
      },
      {
        id: 'batch-slide-5',
        number: '05',
        tabLabel: 'Sebaran Desa',
        kicker: `Tahap 05 · Konsolidasi Kawasan · ${activeVendor?.nama || 'Kontraktor'}`,
        title: 'Pengajuan Termin Terintegrasi per Desa & Kecamatan',
        subtitle:
          'Kelompokkan daftar BNBA per wilayah desa agar proses verifikasi PPK dan pemeriksaan lapangan lebih cepat.',
        statPrimary: `${desaOptions.length} desa terdokumentasi`,
        statSecondary: `${batches.length} batch sudah diterbitkan`,
        imageSrc: '/src/assets/images/huntara_slide_kawasan_desa_1796134498688.jpg',
        imageAlt: 'Kawasan desa Huntara lengkap dengan akses jalan dan fasilitas warga di NTT',
        ctaLabel: 'Lihat Riwayat Batch',
        onAction: () => {
          setActiveModal(null);
          document.getElementById('riwayat-batch-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        },
      },
      {
        id: 'batch-slide-6',
        number: '06',
        tabLabel: 'Pencairan',
        kicker: `Tahap 06 · Paket Berkas Lengkap A4 · ${activeVendor?.nama || 'Kontraktor'}`,
        title: 'Terbitkan Batch & Cetak Paket Dokumen Resmi BNPB',
        subtitle:
          'Gabungan Invoice, Kuitansi, SPP, SPS, Daftar BNBA, dan Surat Pernyataan Denah siap dicetak menjadi PDF.',
        statPrimary: `${batches.filter((b) => b.status === 'CAIR').length} batch cair`,
        statSecondary: `${batches.length} total batch terbit`,
        imageSrc: '/src/assets/images/huntara_slide_siap_huni_1796134499428.jpg',
        imageAlt: 'Hunian sementara Huntara yang telah tertata rapi dan siap dihuni warga NTT',
        ctaLabel: 'Buat Batch Baru',
        onAction: () => setActiveModal('vendor'),
      },
    ],
    [activeVendor, noInvoice, eligibleUnits.length, selectedIds.length, fin.netto, vendorUnits, desaOptions.length, batches]
  );

  return (
    <div className="space-y-6">
      {/* Banner 6 Gambar Mode Slide */}
      <PhotoSlideBanner
        slides={batchSlides}
        ariaLabel="Galeri slide 6 tahapan pengajuan pencairan batch Huntara NTT"
        heightClass="h-[240px] sm:h-[280px] lg:h-[310px]"
      />

      {/* 4 Menu Flexbox Berbeda Warna */}
      <div
        className="flex flex-col gap-3 sm:flex-row sm:flex-wrap lg:flex-nowrap"
        role="navigation"
        aria-label="Tahapan Pengajuan Pencairan Batch"
      >
        {menuCards.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className={`flex flex-1 min-w-[200px] cursor-pointer items-center gap-3.5 rounded-xl border p-4 text-left transition-all ${item.cardBg} ${item.activeRing} ${FOCUS_RING}`}
            >
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg shadow-xs ${item.iconWrap}`}
                aria-hidden="true"
              >
                <Icon className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className={`font-mono text-[11px] font-semibold ${item.numText}`}>
                  Langkah {item.stepNum}
                </div>
                <div className="truncate text-sm font-semibold text-slate-900">{item.title}</div>
                <div className="mt-0.5 truncate text-xs text-slate-600 tabular-nums">{item.summary}</div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Daftar Riwayat Batch Pencairan Terbit (Selalu Rapi di Layar Utama) */}
      <section
        id="riwayat-batch-section"
        className="overflow-hidden rounded-xl border border-slate-200 bg-white"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">Riwayat Batch Pencairan Terbit</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Klik tombol menu di atas untuk mengisi form modal, atau klik Cetak Dokumen pada batch terbit
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveModal('vendor')}
            className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg bg-orange-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-orange-700 ${FOCUS_RING}`}
          >
            <Plus className="h-4 w-4" />
            <span>Buat Batch Baru</span>
          </button>
        </div>

        <div className="divide-y divide-slate-100">
          {batches.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                <CheckSquare className="h-6 w-6" aria-hidden="true" />
              </span>
              <p className="mt-3 text-sm font-medium text-slate-800">Belum ada batch pencairan diterbitkan</p>
              <p className="mt-1 text-xs text-slate-500">
                Pilih salah satu menu warna di atas atau klik Buat Batch Baru untuk membuka form pengajuan.
              </p>
              <button
                type="button"
                onClick={() => setActiveModal('vendor')}
                className={`mt-4 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 ${FOCUS_RING}`}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Mulai Pengajuan Batch</span>
              </button>
            </div>
          ) : (
            batches.map((b) => {
              const v = vendors.find((x) => x.id === b.vendorId);
              const isCair = b.status === 'CAIR';
              return (
                <div
                  key={b.id}
                  className="flex flex-col justify-between gap-4 p-5 transition-colors hover:bg-slate-50 md:flex-row md:items-center"
                >
                  <div className="flex items-start gap-3.5">
                    <span
                      className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                        isCair ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'
                      }`}
                      aria-hidden="true"
                    >
                      {isCair ? <CheckCircle2 className="h-5 w-5" /> : <Building2 className="h-5 w-5" />}
                    </span>
                    <div className="space-y-1">
                      <div className="text-sm font-bold text-slate-900">{b.namaBatch}</div>
                      <div className="text-xs text-slate-600">
                        {v?.nama || b.vendorId} · <span className="font-mono">{b.noInvoice}</span> ·{' '}
                        <strong className="font-mono tabular-nums">{b.jumlahUnit} unit</strong>
                      </div>
                      <div className="font-mono text-xs tabular-nums text-slate-500">
                        Bruto: {formatRupiah(b.totalBruto)} · Netto: {formatRupiah(b.netto)}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      value={b.status}
                      onChange={(e) => onUpdateBatchStatus(b.id, e.target.value as Batch['status'])}
                      className={`rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold ${FOCUS_RING}`}
                    >
                      <option value="DIAJUKAN">Diajukan</option>
                      <option value="VERIFIKASI">Verifikasi PPK</option>
                      <option value="CAIR">Sudah Cair</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => onOpenPrintForBatch(b.id)}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap ${FOCUS_RING}`}
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>Cetak Dokumen</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteBatch(b.id)}
                      title="Hapus Batch & kembalikan status unit"
                      aria-label={`Hapus ${b.namaBatch}`}
                      className={`cursor-pointer rounded-lg border border-slate-200 p-2 text-red-600 hover:bg-red-50 ${FOCUS_RING}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Form Input dalam Mode Modal (untuk Langkah 1, 2, dan 3) */}
      {activeModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Modal + Navigasi Langkah */}
            <div className="border-b border-slate-200 px-6 py-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${modalTitleMap[activeModal].iconBg}`}
                    aria-hidden="true"
                  >
                    {activeModal === 'vendor' ? (
                      <FileText className="h-5 w-5" />
                    ) : activeModal === 'units' ? (
                      <Users className="h-5 w-5" />
                    ) : (
                      <Calculator className="h-5 w-5" />
                    )}
                  </span>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      {modalTitleMap[activeModal].title}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {modalTitleMap[activeModal].subtitle}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  aria-label="Tutup form batch"
                  className={`cursor-pointer rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-800 ${FOCUS_RING}`}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Stepper Tab di dalam Modal */}
              <div className="mt-4 flex flex-wrap gap-2">
                {(
                  [
                    { id: 'vendor', label: '1. Perusahaan & Surat', activeCls: 'bg-orange-600 text-white' },
                    {
                      id: 'units',
                      label: `2. Pilih Warga (${selectedIds.length})`,
                      activeCls: 'bg-sky-600 text-white',
                    },
                    { id: 'calc', label: '3. Kalkulator & Terbitkan', activeCls: 'bg-emerald-600 text-white' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveModal(t.id)}
                    className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      activeModal === t.id
                        ? t.activeCls
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                    } ${FOCUS_RING}`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Isi Modal */}
            <div className="flex-1 overflow-y-auto p-6">
              {activeModal === 'vendor' && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Kontraktor Pelaksana
                    </label>
                    <select
                      value={vendorId}
                      onChange={(e) => {
                        const vId = e.target.value;
                        setVendorId(vId);
                        setSelectedIds([]);
                        const v = vendors.find((x) => x.id === vId);
                        if (v) setNoInvoice(generateAutoKuitansiNo(v, batches.length + 1));
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      {vendors.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.nama} — {formatRupiah(v.hargaSatuan)}/unit
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Nama Batch Pencairan
                    </label>
                    <input
                      type="text"
                      value={namaBatch}
                      onChange={(e) => setNamaBatch(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Nomor Kuitansi / Invoice
                    </label>
                    <input
                      type="text"
                      value={noInvoice}
                      onChange={(e) => setNoInvoice(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Tanggal Invoice</label>
                    <input
                      type="text"
                      value={tglInvoice}
                      onChange={(e) => setTglInvoice(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Nomor SPP (Permohonan Pembayaran)
                    </label>
                    <input
                      type="text"
                      value={noSpp}
                      onChange={(e) => setNoSpp(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Tanggal SPP</label>
                    <input
                      type="text"
                      value={tglSpp}
                      onChange={(e) => setTglSpp(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Nomor SPS (Selesai Pekerjaan)
                    </label>
                    <input
                      type="text"
                      value={noSps}
                      onChange={(e) => setNoSps(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Tanggal SPS</label>
                    <input
                      type="text"
                      value={tglSps}
                      onChange={(e) => setTglSps(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Nomor Permohonan Pemeriksaan
                    </label>
                    <input
                      type="text"
                      value={noPemeriksaan}
                      onChange={(e) => setNoPemeriksaan(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm"
                      placeholder="Contoh: 01/EMKA/PEMERIKSAAN/XI/2026"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Tanggal Permohonan Pemeriksaan
                    </label>
                    <input
                      type="text"
                      value={tglPemeriksaan}
                      onChange={(e) => setTglPemeriksaan(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Tanggal Cover Dokumentasi
                    </label>
                    <input
                      type="text"
                      value={tglCover}
                      onChange={(e) => setTglCover(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              )}

              {activeModal === 'units' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleQuickPick(10)}
                        className="cursor-pointer rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium hover:bg-slate-200"
                      >
                        Pilih 10 Unit
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedIds(eligibleUnits.map((u) => u.id))}
                        className="cursor-pointer rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium hover:bg-slate-200"
                      >
                        Pilih Semua ({eligibleUnits.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedIds([])}
                        className="cursor-pointer rounded-lg bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100"
                      >
                        Kosongkan
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={pickNumbersText}
                        onChange={(e) => setPickNumbersText(e.target.value)}
                        placeholder="Pilih No BNBA (mis: 1-10, 15)"
                        className="w-48 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs"
                      />
                      <button
                        type="button"
                        onClick={handlePickByBnbaRange}
                        className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Terapkan
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <select
                      value={filterDesa}
                      onChange={(e) => setFilterDesa(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
                    >
                      <option value="ALL">Semua Desa</option>
                      {desaOptions.map((d) => (
                        <option key={d} value={d}>
                          Desa {d}
                        </option>
                      ))}
                    </select>

                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={only100}
                        onChange={(e) => setOnly100(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      <span>Hanya unit 100% selesai</span>
                    </label>
                  </div>

                  <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
                    {eligibleUnits.length === 0 ? (
                      <div className="py-12 text-center text-sm text-slate-500">
                        Tidak ada unit yang memenuhi filter (pastikan progres unit sudah diset ke 100%).
                      </div>
                    ) : (
                      eligibleUnits.map((u) => {
                        const checked = selectedIds.includes(u.id);
                        return (
                          <label
                            key={u.id}
                            className={`flex cursor-pointer items-center justify-between px-4 py-3 hover:bg-slate-50 ${
                              checked ? 'bg-sky-50/60' : ''
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleUnit(u.id)}
                                className="rounded border-slate-300 text-sky-600"
                              />
                              <div>
                                <div className="text-sm font-semibold text-slate-900">
                                  <span className="mr-2 font-mono text-slate-500">#{u.noBnba}</span>
                                  {u.nama}
                                </div>
                                <div className="text-xs text-slate-500">
                                  Desa {u.desa}, RT {u.rt} · Kec. {u.kecamatan}
                                </div>
                              </div>
                            </div>
                            <span className="font-mono text-xs font-semibold tabular-nums text-emerald-700">
                              {u.progres}%
                            </span>
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {activeModal === 'calc' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs font-medium text-slate-600">Metode Perhitungan Pajak</span>
                    <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                      <button
                        type="button"
                        onClick={() => setTaxMode('DPP')}
                        className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium ${
                          taxMode === 'DPP' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                        }`}
                      >
                        DPP 100/111 (Standar)
                      </button>
                      <button
                        type="button"
                        onClick={() => setTaxMode('DIRECT')}
                        className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium ${
                          taxMode === 'DIRECT' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                        }`}
                      >
                        Langsung dari Bruto
                      </button>
                    </div>
                  </div>

                  <div className="overflow-hidden rounded-xl border border-slate-200">
                    <table className="w-full text-sm">
                      <tbody className="divide-y divide-slate-100">
                        <tr>
                          <td className="px-4 py-2.5 text-slate-600">Jumlah Unit &amp; Harga Satuan</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-900">
                            {fin.qty} unit × {formatRupiah(fin.hargaSatuan)}
                          </td>
                        </tr>
                        <tr className="bg-slate-50">
                          <td className="px-4 py-2.5 font-semibold text-slate-900">
                            Nilai Bruto Kontrak (Sub Total)
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums text-slate-900">
                            {formatRupiah(fin.totalBruto)}
                          </td>
                        </tr>
                        <tr>
                          <td className="px-4 py-2.5 text-slate-600">Dasar Pengenaan Pajak (DPP)</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                            {formatRupiah(fin.dpp)}
                          </td>
                        </tr>
                        <tr>
                          <td className="px-4 py-2.5 text-slate-600">Potongan PPN ({fin.ppnPersen}%)</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-red-700">
                            - {formatRupiah(fin.ppn)}
                          </td>
                        </tr>
                        <tr>
                          <td className="px-4 py-2.5 text-slate-600">
                            Potongan PPh Final ({fin.pphPersen}%)
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-red-700">
                            - {formatRupiah(fin.pph)}
                          </td>
                        </tr>
                        <tr className="bg-slate-900 text-white">
                          <td className="px-4 py-3 font-bold">Total Netto Diterima Rekening</td>
                          <td className="px-4 py-3 text-right font-mono text-base font-bold tabular-nums">
                            {formatRupiah(fin.netto)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
                    <strong>Terbilang Netto:</strong> <em>{fin.terbilangNetto}</em>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-end">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Catatan Tambahan Batch (Opsional)
                      </label>
                      <input
                        type="text"
                        value={catatan}
                        onChange={(e) => setCatatan(e.target.value)}
                        placeholder="Misal: Tahap I Desa Marapokot & Anakoli"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </div>

                    <label className="inline-flex cursor-pointer items-center gap-2 pb-2 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={allowUnderMin}
                        onChange={(e) => setAllowUnderMin(e.target.checked)}
                        className="rounded border-slate-300 text-emerald-600"
                      />
                      <span>Izinkan terbit di bawah batas minimal ({minReq} unit)</span>
                    </label>
                  </div>
                </div>
              )}
            </div>

            {/* Footer Modal */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
              <button
                type="button"
                onClick={() => {
                  if (activeModal === 'vendor') setActiveModal(null);
                  else if (activeModal === 'units') setActiveModal('vendor');
                  else setActiveModal('units');
                }}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 ${FOCUS_RING}`}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{activeModal === 'vendor' ? 'Tutup' : 'Kembali'}</span>
              </button>

              {activeModal === 'vendor' && (
                <button
                  type="button"
                  onClick={() => setActiveModal('units')}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-sky-600 px-5 py-2 text-xs font-semibold text-white hover:bg-sky-700 ${FOCUS_RING}`}
                >
                  <span>Lanjut: Pilih Warga BNBA</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}

              {activeModal === 'units' && (
                <button
                  type="button"
                  onClick={() => setActiveModal('calc')}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 ${FOCUS_RING}`}
                >
                  <span>Lanjut: Kalkulator ({selectedIds.length} Unit)</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}

              {activeModal === 'calc' && (
                <button
                  type="button"
                  onClick={handleIssueBatch}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-orange-600 px-5 py-2 text-xs font-semibold text-white hover:bg-orange-700 ${FOCUS_RING}`}
                >
                  <Plus className="h-4 w-4" />
                  <span>Terbitkan Batch Pencairan</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
