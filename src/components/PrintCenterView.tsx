import React, { useEffect, useMemo, useState } from 'react';
import { Printer, RotateCcw } from 'lucide-react';
import { AppSettings, Batch, PrintConfig, PrintDocType, RabItem, Unit, Vendor } from '../types/huntara';
import { formatNumberDot, formatRupiah, getTodayIndonesian, hitungKeuangan, terbilangAngka } from '../utils/formatters';

interface PrintCenterViewProps {
  units: Unit[];
  batches: Batch[];
  vendors: Vendor[];
  settings: AppSettings;
  printConfig: PrintConfig;
  onUpdateConfig: (partial: Partial<PrintConfig>) => void;
}

type ChecklistStatus = 'ADA' | 'TIDAK_ADA' | null;

interface ChecklistEntry {
  status: ChecklistStatus;
  keterangan: string;
}

const LAMPIRAN_STORAGE_KEY = 'sim_huntara_lampiran_pemeriksaan_v1';

const toRoman = (num: number): string => {
  const romans: Array<[number, string]> = [
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let n = num;
  let out = '';
  for (const [val, sym] of romans) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out || String(num);
};

const getSubItemsForRab = (item: RabItem): Array<{ sub: string; text: string }> => {
  const title = (item.uraian || '').toUpperCase();
  if (title.includes('PERSIAPAN')) {
    return [
      { sub: 'a', text: 'Pengukuran & Pemasangan Bouwplank' },
      { sub: 'b', text: 'Galian Tanah' },
    ];
  }
  if (title.includes('LANTAI')) {
    return [{ sub: 'a', text: 'Cor Beton Lantai Mutu K-175' }];
  }
  if (title.includes('RANGKA DINDING')) {
    return [{ sub: 'a', text: 'Pemasangan Rangka Dinding Baja Ringan C75' }];
  }
  if (title.includes('DINDING')) {
    return [
      { sub: 'a', text: 'Pemasangan Dinding Partisi GRC 3.5mm' },
      { sub: 'b', text: 'Pengecatan Dinding Baru' },
    ];
  }
  if (title.includes('ATAP')) {
    return [
      { sub: 'a', text: 'Pemasangan Rangka Atap Baja Ringan C75' },
      { sub: 'b', text: 'Pemasangan Reng Atap' },
      { sub: 'c', text: 'Pemasangan Atap Spandek' },
      { sub: 'd', text: 'Pemasangan Listplank Kalsiplank' },
    ];
  }
  if (title.includes('PINTU') || title.includes('JENDELA')) {
    return [
      { sub: 'a', text: 'Pemasangan Pintu Utama (uk. 80x200)' },
      { sub: 'b', text: 'Pemasangan Pintu Kamar Mandi (uk. 70x200)' },
      { sub: 'c', text: 'Pemasangan Jendela' },
    ];
  }
  if (title.includes('KANOPI')) {
    return [
      { sub: 'a', text: 'Pemasangan Rangka Kanopi Baja Ringan C75' },
      { sub: 'b', text: 'Pemasangan Reng Atap Kanopi' },
      { sub: 'c', text: 'Pemasangan Atap Spandek Kanopi' },
    ];
  }
  if (title.includes('SANITASI')) {
    return [
      { sub: 'a', text: 'Pemasangan Closet Jongkok' },
      { sub: 'b', text: 'Pemasangan Kran Air Bersih' },
      { sub: 'c', text: 'Pekerjaan Septictank Buis Beton' },
    ];
  }
  if (title.includes('LISTRIK')) {
    return [
      { sub: 'a', text: 'Instalasi Listrik (Kabel NYM)' },
      { sub: 'b', text: 'Lampu LED' },
      { sub: 'c', text: 'Saklar' },
      { sub: 'd', text: 'Stop Kontak' },
      { sub: 'e', text: 'MCB' },
    ];
  }
  const parts = (item.keterangan || item.uraian || '')
    .split(/[,&]/)
    .map((s) => s.trim())
    .filter(Boolean);
  const letters = 'abcdefghijklmnopqrstuvwxyz';
  if (parts.length > 0) {
    return parts.map((text, idx) => ({ sub: letters[idx] || String(idx + 1), text }));
  }
  return [{ sub: 'a', text: item.uraian }];
};

export const PrintCenterView: React.FC<PrintCenterViewProps> = ({
  units,
  batches,
  vendors,
  settings,
  printConfig,
  onUpdateConfig,
}) => {
  const [checklistMap, setChecklistMap] = useState<Record<string, ChecklistEntry>>(() => {
    try {
      const saved = localStorage.getItem(LAMPIRAN_STORAGE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(LAMPIRAN_STORAGE_KEY, JSON.stringify(checklistMap));
    } catch {
      // ignore storage quota errors
    }
  }, [checklistMap]);

  const toggleChecklistStatus = (key: string, nextStatus: 'ADA' | 'TIDAK_ADA') => {
    setChecklistMap((prev) => {
      const current = prev[key] || { status: null, keterangan: '' };
      const toggled: ChecklistStatus = current.status === nextStatus ? null : nextStatus;
      return {
        ...prev,
        [key]: { ...current, status: toggled },
      };
    });
  };

  const updateChecklistKeterangan = (key: string, keterangan: string) => {
    setChecklistMap((prev) => {
      const current = prev[key] || { status: null, keterangan: '' };
      return {
        ...prev,
        [key]: { ...current, keterangan },
      };
    });
  };

  const rabChecklistSections = useMemo(() => {
    const sourceRab: RabItem[] =
      settings.itemRab && settings.itemRab.length > 0
        ? settings.itemRab
        : [
            { no: 1, uraian: 'PEKERJAAN PERSIAPAN', bobot: 4.79, p0: 0, p50: 4.79, p100: 4.79, keterangan: 'Pengukuran, bouwplank & galian tanah' },
            { no: 2, uraian: 'PEKERJAAN LANTAI', bobot: 2.64, p0: 0, p50: 2.64, p100: 2.64, keterangan: 'Cor beton lantai mutu K-175' },
            { no: 3, uraian: 'PEKERJAAN RANGKA DINDING', bobot: 29.78, p0: 0, p50: 29.78, p100: 29.78, keterangan: 'Rangka dinding baja ringan C75' },
            { no: 4, uraian: 'PEKERJAAN DINDING', bobot: 24.32, p0: 0, p50: 12.79, p100: 24.32, keterangan: 'Partisi GRC 3.5mm & pengecatan tembok' },
            { no: 5, uraian: 'PEKERJAAN ATAP', bobot: 21.94, p0: 0, p50: 0, p100: 21.94, keterangan: 'Rangka atap C75, spandek & lisplank' },
            { no: 6, uraian: 'PEKERJAAN PINTU DAN JENDELA', bobot: 6.97, p0: 0, p50: 0, p100: 6.97, keterangan: 'Pintu uk. 80*200, 70*200 & jendela' },
            { no: 7, uraian: 'PEKERJAAN KANOPI', bobot: 1.1, p0: 0, p50: 0, p100: 1.1, keterangan: 'Rangka kanopi & atap spandek' },
            { no: 8, uraian: 'PEKERJAAN SANITASI', bobot: 3.55, p0: 0, p50: 0, p100: 3.55, keterangan: 'Closet jongkok, kran & septictank' },
            { no: 9, uraian: 'PEKERJAAN LISTRIK', bobot: 4.91, p0: 0, p50: 0, p100: 4.91, keterangan: 'Kabel NYM, lampu LED, saklar & MCB' },
          ];

    return sourceRab.map((item, idx) => ({
      roman: toRoman(item.no || idx + 1),
      title: item.uraian,
      items: getSubItemsForRab(item),
    }));
  }, [settings.itemRab]);

  const activeBatch = useMemo(
    () => batches.find((b) => b.id === printConfig.batchId) || batches[0] || null,
    [batches, printConfig.batchId]
  );

  const vendor = useMemo(() => {
    const vId =
      printConfig.mode === 'BATCH' && activeBatch ? activeBatch.vendorId : printConfig.vendorId;
    return vendors.find((v) => v.id === vId) || vendors[0];
  }, [vendors, printConfig.mode, printConfig.vendorId, activeBatch]);

  const desaList = useMemo(
    () => Array.from(new Set(units.filter((u) => !u.batal && u.vendorId === vendor?.id).map((u) => u.desa))).sort(),
    [units, vendor]
  );

  const desaUnitCounts = useMemo(() => {
    const map: Record<string, Unit[]> = {};
    units
      .filter((u) => !u.batal && u.vendorId === vendor?.id)
      .sort((a, b) => (b.progres || 0) - (a.progres || 0) || (Number(a.noBnba) || 0) - (Number(b.noBnba) || 0))
      .forEach((u) => {
        if (!map[u.desa]) map[u.desa] = [];
        map[u.desa].push(u);
      });
    return map;
  }, [units, vendor]);

  const targetUnits = useMemo(() => {
    if (printConfig.mode === 'UNIT' && printConfig.singleUnitId) {
      return units.filter((u) => u.id === printConfig.singleUnitId);
    }
    if (printConfig.mode === 'BATCH' && activeBatch) {
      const set = new Set(activeBatch.unitIds);
      return units.filter((u) => set.has(u.id));
    }
    if (printConfig.mode === 'CUSTOM_DESA') {
      const counts = printConfig.customDesaCounts || {};
      const selected: Unit[] = [];
      desaList.forEach((d) => {
        const qty = Math.max(0, Math.floor(Number(counts[d]) || 0));
        if (qty > 0 && desaUnitCounts[d]) {
          selected.push(...desaUnitCounts[d].slice(0, qty));
        }
      });
      return selected;
    }
    if (printConfig.mode === 'DESA') {
      return units.filter(
        (u) =>
          !u.batal &&
          u.vendorId === vendor?.id &&
          (printConfig.desa === 'ALL' || u.desa === printConfig.desa)
      );
    }
    return units.filter((u) => !u.batal && u.vendorId === vendor?.id).slice(0, 15);
  }, [printConfig, activeBatch, units, vendor, desaList, desaUnitCounts]);

  const desaBreakdown = useMemo(() => {
    if (printConfig.mode === 'CUSTOM_DESA') {
      const counts = printConfig.customDesaCounts || {};
      return desaList
        .map((d) => ({ desa: d, count: Math.max(0, Math.floor(Number(counts[d]) || 0)) }))
        .filter((item) => item.count > 0);
    }
    const grouped: Record<string, number> = {};
    targetUnits.forEach((u) => {
      const d = u.desa || 'Lainnya';
      grouped[d] = (grouped[d] || 0) + 1;
    });
    return Object.entries(grouped).map(([desa, count]) => ({ desa, count }));
  }, [printConfig.mode, printConfig.customDesaCounts, desaList, targetUnits]);

  const suratQty = useMemo(() => {
    if (printConfig.mode === 'CUSTOM_DESA') {
      const sum = desaBreakdown.reduce((acc, item) => acc + item.count, 0);
      if (sum > 0) return sum;
    }
    return targetUnits.length;
  }, [printConfig.mode, desaBreakdown, targetUnits.length]);

  const meta = {
    noInvoice: printConfig.overrideNoInvoice || activeBatch?.noInvoice || `${vendor?.kodeSurat || 'EMKA'}00011126`,
    tglInvoice: printConfig.overrideTglInvoice || activeBatch?.tglInvoice || getTodayIndonesian(),
    noSpp: printConfig.overrideNoSpp || activeBatch?.noSpp || `001/${vendor?.kodeSurat || 'EMKA'}/XI/2026`,
    tglSpp: printConfig.overrideTglSpp || activeBatch?.tglSpp || getTodayIndonesian(),
    noSps: printConfig.overrideNoSps || activeBatch?.noSps || `01/${vendor?.kodeSurat || 'EMKA'}/SPS/XI/2026`,
    tglSps: printConfig.overrideTglSps || activeBatch?.tglSps || getTodayIndonesian(),
    noPemeriksaan: printConfig.overrideNoPemeriksaan || activeBatch?.noPemeriksaan || activeBatch?.noSps || `01/${vendor?.kodeSurat || 'EMKA'}/PEMERIKSAAN/XI/2026`,
    tglPemeriksaan: printConfig.overrideTglPemeriksaan || activeBatch?.tglPemeriksaan || activeBatch?.tglSps || getTodayIndonesian(),
    tglCover: printConfig.overrideTglCover || activeBatch?.tglCoverDokumentasi || getTodayIndonesian(),
  };

  const fin = useMemo(
    () => hitungKeuangan(suratQty, vendor, printConfig.taxMode),
    [suratQty, vendor, printConfig.taxMode]
  );

  const desaNames = Array.from(new Set(desaBreakdown.map((item) => item.desa))).join(', ') || 'Marapokot';
  const kecNames = Array.from(new Set(targetUnits.map((u) => u.kecamatan).filter(Boolean))).join(', ') || 'Aesesa';

  const kecamatanGroups = useMemo(() => {
    const map: Record<string, { kecamatan: string; desas: string[]; units: Unit[] }> = {};
    targetUnits.forEach((u) => {
      const kec = (u.kecamatan || 'Aesesa').trim();
      if (!map[kec]) {
        map[kec] = { kecamatan: kec, desas: [], units: [] };
      }
      map[kec].units.push(u);
      if (u.desa && !map[kec].desas.includes(u.desa)) {
        map[kec].desas.push(u.desa);
      }
    });
    return Object.values(map);
  }, [targetUnits]);
  const kabName = vendor?.kabupaten || 'Kabupaten Nagekeo';
  const provName = vendor?.provinsi || 'Provinsi Nusa Tenggara Timur';
  const fullLokasi = `Desa ${desaNames}, Kec. ${kecNames}, ${kabName}, ${provName}`;

  const lokasiDenganRincian = useMemo(() => {
    if (desaBreakdown.length <= 1) {
      return fullLokasi;
    }
    const items = desaBreakdown.map((item) => `Desa ${item.desa} (${item.count} Unit)`);
    const joined =
      items.length === 2
        ? `${items[0]} dan ${items[1]}`
        : `${items.slice(0, -1).join(', ')}, dan ${items[items.length - 1]}`;
    return `Kec. ${kecNames}, ${kabName}, ${provName} dengan rincian: ${joined}`;
  }, [desaBreakdown, fullLokasi, kecNames, kabName, provName]);

  const rawSatker = (settings.satkeruraian || '').trim();
  const satkerText =
    rawSatker ===
    'DANA SIAP PAKAI PEMBANGUNAN HUNIAN SEMENTARA, DTH, INFRASTRUKTUR DARURAT DAN OPERASI PENDUKUNG PERCEPATAN PENANGANAN DARURAT BENCANA'
      ? `${rawSatker} DI PROV. MALUKU`
      : rawSatker;

  const showCover = printConfig.docType === 'FULL_PACKAGE' || printConfig.docType === 'COVER';
  const showPapanNama = printConfig.docType === 'FULL_PACKAGE' || printConfig.docType === 'PAPAN_NAMA';
  const showInvoice = printConfig.docType === 'FULL_PACKAGE' || printConfig.docType === 'INVOICE';
  const showSpp = printConfig.docType === 'FULL_PACKAGE' || printConfig.docType === 'SPP';
  const showSps = printConfig.docType === 'FULL_PACKAGE' || printConfig.docType === 'SPS';
  const showPemeriksaan = printConfig.docType === 'FULL_PACKAGE' || printConfig.docType === 'PEMERIKSAAN';
  const showLampiranPemeriksaan = printConfig.docType === 'FULL_PACKAGE' || printConfig.docType === 'LAMPIRAN_PEMERIKSAAN';
  const showBnba = printConfig.docType === 'FULL_PACKAGE' || printConfig.docType === 'BNBA_LIST';
  const showDocs = printConfig.docType === 'FULL_PACKAGE' || printConfig.docType === 'DOKUMENTASI';
  const showDenah = printConfig.docType === 'DENAH_ONLY';

  const renderKopSurat = () => {
    const provLogo = vendor?.logoProvinsiUrl || '/uploads/prov_1795136786734_8ac849.png';
    const kabLogo = vendor?.logoKabupatenUrl || '/uploads/kab_1795136802239_3d3a4d.png';
    const vendorLogo = vendor?.logoUrl || (vendor?.id === 'vendor-emka-utama' ? '/assets/logo-emka-real_0.png' : '');

    return (
      <div className="border-b-4 border-double border-slate-900 pb-3 mb-5 flex items-center justify-between gap-2">
        {/* Kiri: 1. Logo BNPB, 2. Logo Provinsi */}
        <div className="flex items-center justify-start gap-2 shrink-0 w-[112px]">
          <div className="w-[52px] h-[52px] flex items-center justify-center shrink-0">
            <img
              src="/assets/logo-bnpb.png"
              alt="Logo BNPB"
              className="max-h-[52px] max-w-[52px] object-contain"
            />
          </div>
          <div className="w-[52px] h-[52px] flex items-center justify-center shrink-0">
            <img
              src={provLogo}
              alt="Logo Provinsi NTT"
              referrerPolicy="no-referrer"
              onError={(e) => {
                const target = e.currentTarget;
                if (!target.dataset.fallback) {
                  target.dataset.fallback = '1';
                  target.src = '/assets/logo-provinsi.svg';
                }
              }}
              className="max-h-[52px] max-w-[52px] object-contain"
            />
          </div>
        </div>

        {/* Tengah: Teks Resmi Berurutan */}
        <div className="text-center flex-1 min-w-0 px-1">
          <div className="text-[9pt] font-extrabold tracking-tight uppercase text-slate-900 leading-tight whitespace-nowrap">
            BADAN NASIONAL PENANGGULANGAN BENCANA
          </div>
          <div className="text-[9.5pt] font-bold tracking-wide uppercase text-slate-800 leading-tight mt-0.5">
            {vendor?.kabupaten || 'KABUPATEN NAGEKEO'}
          </div>
          <div className="text-[9.5pt] font-bold tracking-wide uppercase text-slate-800 leading-tight">
            {vendor?.provinsi || 'PROVINSI NUSA TENGGARA TIMUR'}
          </div>
          <div className="text-[10pt] font-extrabold tracking-wide uppercase text-slate-900 leading-tight mt-1">
            PELAKSANA : {vendor?.nama}
          </div>
          {vendor?.subJudul && (
            <div className="text-[8pt] font-bold tracking-widest uppercase text-slate-700 leading-tight mt-0.5">
              {vendor.subJudul}
            </div>
          )}
          <div className="text-[8pt] text-slate-600 leading-tight mt-0.5">
            {vendor?.alamat}
            {vendor?.telepon ? ` · Telp/WA: ${vendor.telepon}` : ''}
          </div>
        </div>

        {/* Kanan: 3. Logo Kabupaten, 4. Logo Perusahaan / Vendor */}
        <div className="flex items-center justify-end gap-2 shrink-0 w-[112px]">
          <div className="w-[52px] h-[52px] flex items-center justify-center shrink-0">
            <img
              src={kabLogo}
              alt="Logo Kabupaten Nagekeo"
              referrerPolicy="no-referrer"
              onError={(e) => {
                const target = e.currentTarget;
                if (!target.dataset.fallback) {
                  target.dataset.fallback = '1';
                  target.src = '/assets/logo-kabupaten.svg';
                }
              }}
              className="max-h-[52px] max-w-[52px] object-contain"
            />
          </div>
          <div className="w-[52px] h-[52px] flex items-center justify-center shrink-0">
            {vendorLogo ? (
              <img
                src={vendorLogo}
                alt={vendor?.nama || 'Logo Perusahaan'}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  const target = e.currentTarget;
                  if (vendor?.id === 'vendor-emka-utama' && !target.dataset.fallback) {
                    target.dataset.fallback = '1';
                    target.src = '/assets/logo-emka-real_0.png';
                  }
                }}
                className="max-h-[52px] max-w-[52px] object-contain"
              />
            ) : null}
          </div>
        </div>
      </div>
    );
  };

  const renderTtdBlock = (align: 'left' | 'right' | 'center' = 'right') => (
    <div
      className={`mt-8 flex ${
        align === 'right' ? 'justify-end' : align === 'center' ? 'justify-center' : 'justify-start'
      }`}
    >
      <div className="w-64 text-center text-[10pt]">
        <div>
          {vendor?.kotaTtd || 'Mauponggo'}, {meta.tglInvoice}
        </div>
        <div className="font-bold mt-0.5">{vendor?.nama}</div>
        <div className="h-20 flex items-center justify-center my-1">
          {vendor?.ttdStempelUrl ? (
            <img
              src={vendor.ttdStempelUrl}
              alt="TTD & Stempel"
              referrerPolicy="no-referrer"
              className="max-h-20 object-contain"
            />
          ) : (
            <span className="text-[8pt] text-slate-400 italic">[Stempel &amp; Tanda Tangan]</span>
          )}
        </div>
        <div className="font-bold underline uppercase">{vendor?.direktur}</div>
        <div>{vendor?.jabatan || 'Direktur'}</div>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Control Panel (hidden during print) */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Pusat Dokumen Resmi &amp; Cetak PDF</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Format A4 siap cetak untuk Cover Laporan, Papan Nama Pemilik Rumah, Invoice/Kuitansi, SPP, SPS, Lampiran BNBA, dan Dokumentasi 12 Foto
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-orange-600 rounded-lg hover:bg-orange-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak / Simpan PDF</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Sumber Data Unit</label>
            <select
              value={printConfig.mode}
              onChange={(e) => onUpdateConfig({ mode: e.target.value as PrintConfig['mode'] })}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
            >
              <option value="DESA">Berdasarkan Desa / Vendor</option>
              <option value="CUSTOM_DESA">Jumlah Acak per Desa</option>
              <option value="BATCH">Berdasarkan Batch Pencairan</option>
              <option value="UNIT">Unit BNBA Tunggal</option>
            </select>
          </div>

          {printConfig.mode === 'BATCH' ? (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Pilih Batch</label>
              <select
                value={printConfig.batchId}
                onChange={(e) => onUpdateConfig({ batchId: e.target.value })}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
              >
                {batches.length === 0 && <option value="">Belum ada batch terbit</option>}
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.namaBatch} ({b.jumlahUnit} unit)
                  </option>
                ))}
              </select>
            </div>
          ) : printConfig.mode === 'UNIT' ? (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Pilih Unit BNBA</label>
              <select
                value={printConfig.singleUnitId}
                onChange={(e) => onUpdateConfig({ singleUnitId: e.target.value })}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
              >
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    #{u.noBnba} - {u.nama} ({u.desa})
                  </option>
                ))}
              </select>
            </div>
          ) : printConfig.mode === 'CUSTOM_DESA' ? (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Total Unit Terpilih</label>
              <div className="w-full px-3 py-2 text-xs bg-orange-50 border border-orange-200 text-orange-900 font-semibold rounded-lg">
                {suratQty} Unit ({desaBreakdown.length} Desa)
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Filter Desa</label>
              <select
                value={printConfig.desa}
                onChange={(e) => onUpdateConfig({ desa: e.target.value })}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
              >
                <option value="ALL">Semua Desa ({vendor?.nama})</option>
                {desaList.map((d) => (
                  <option key={d} value={d}>
                    Desa {d}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Jenis Dokumen</label>
            <select
              value={printConfig.docType}
              onChange={(e) => onUpdateConfig({ docType: e.target.value as PrintDocType })}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
            >
              <option value="COVER">Cover Laporan Dokumentasi (A4)</option>
              <option value="PAPAN_NAMA">Papan Nama Pemilik Rumah (A4)</option>
              <option value="DOKUMENTASI">Laporan Progres &amp; 12 Foto</option>
              <option value="INVOICE">Invoice / Kuitansi Tagihan</option>
              <option value="SPP">Surat Permohonan Pembayaran (SPP)</option>
              <option value="SPS">Surat Pemberitahuan Selesai (SPS)</option>
              <option value="PEMERIKSAAN">Permohonan Pemeriksaan</option>
              <option value="LAMPIRAN_PEMERIKSAAN">Lampiran Daftar Kelengkapan Pemeriksaan Fisik (A4)</option>
              <option value="BNBA_LIST">Lampiran Daftar BNBA</option>
              <option value="DENAH_ONLY">Surat Pernyataan Denah</option>
              <option value="FULL_PACKAGE">Paket Lengkap Semua Dokumen</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Perhitungan Pajak</label>
            <select
              value={printConfig.taxMode}
              onChange={(e) => onUpdateConfig({ taxMode: e.target.value as 'DPP' | 'DIRECT' })}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
            >
              <option value="DPP">DPP (100/111) + PPN + PPh</option>
              <option value="DIRECT">Langsung dari Nilai Bruto</option>
            </select>
          </div>
        </div>

        {/* Kustomisasi / Override Nomor & Tanggal Surat */}
        <div className="pt-3 border-t border-slate-100">
          <details className="group">
            <summary className="text-xs font-semibold text-slate-700 cursor-pointer select-none hover:text-orange-600">
              ▼ Atur Kustom Nomor &amp; Tanggal Surat (Permohonan Pemeriksaan, Invoice, SPP, SPS)
            </summary>
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">No. Permohonan Pemeriksaan</label>
                <input
                  type="text"
                  value={printConfig.overrideNoPemeriksaan ?? ''}
                  onChange={(e) => onUpdateConfig({ overrideNoPemeriksaan: e.target.value })}
                  placeholder={activeBatch?.noPemeriksaan || `01/.../PEMERIKSAAN/XI/2026`}
                  className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Tgl Permohonan Pemeriksaan</label>
                <input
                  type="text"
                  value={printConfig.overrideTglPemeriksaan ?? ''}
                  onChange={(e) => onUpdateConfig({ overrideTglPemeriksaan: e.target.value })}
                  placeholder={activeBatch?.tglPemeriksaan || getTodayIndonesian()}
                  className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">No. Invoice / Kuitansi</label>
                <input
                  type="text"
                  value={printConfig.overrideNoInvoice ?? ''}
                  onChange={(e) => onUpdateConfig({ overrideNoInvoice: e.target.value })}
                  placeholder={meta.noInvoice}
                  className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">No. SPS (Selesai Pekerjaan)</label>
                <input
                  type="text"
                  value={printConfig.overrideNoSps ?? ''}
                  onChange={(e) => onUpdateConfig({ overrideNoSps: e.target.value })}
                  placeholder={meta.noSps}
                  className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded"
                />
              </div>
            </div>
          </details>
        </div>

        {printConfig.mode === 'CUSTOM_DESA' && (
          <div className="pt-3 border-t border-slate-100 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-700">
                Atur Jumlah Unit Acak per Desa (contoh: Marapokot 6, Tonggurambang 1, Anakoli 2, dst.)
              </div>
              <button
                type="button"
                onClick={() => onUpdateConfig({ customDesaCounts: {} })}
                className="text-xs text-slate-600 hover:text-slate-900 underline cursor-pointer"
              >
                Reset ke 0
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
              {desaList.map((d) => {
                const maxAvail = desaUnitCounts[d]?.length || 0;
                const val = printConfig.customDesaCounts?.[d] ?? 0;
                return (
                  <div key={d} className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2">
                    <label className="block text-[11px] font-semibold text-slate-700 truncate" title={d}>
                      {d} <span className="text-slate-400 font-normal">({maxAvail})</span>
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={val}
                      onChange={(e) => {
                        const nextVal = Math.max(0, Math.floor(Number(e.target.value) || 0));
                        onUpdateConfig({
                          customDesaCounts: {
                            ...(printConfig.customDesaCounts || {}),
                            [d]: nextVal,
                          },
                        });
                      }}
                      className="mt-1 w-full px-2 py-1 text-xs font-mono bg-white border border-slate-200 rounded"
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Print Preview Sheets */}
      <div className="print-only-container">
        {suratQty === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-sm text-slate-500">
            {printConfig.mode === 'CUSTOM_DESA'
              ? 'Masukkan jumlah unit minimal pada salah satu desa di panel atas.'
              : 'Tidak ada unit yang dipilih untuk dicetak. Pilih Batch, Desa, atau Unit BNBA di panel atas.'}
          </div>
        ) : (
          <>
            {/* 0. COVER LAPORAN DOKUMENTASI PROGRES PEKERJAAN (A4) - Per Kecamatan */}
            {showCover &&
              kecamatanGroups.map((group) => {
                const groupDesaNames = group.desas.join(', ') || desaNames;
                return (
                  <div
                    key={`cover-${group.kecamatan}`}
                    className="print-sheet p-8 flex flex-col justify-between items-center text-center min-h-[275mm] box-border select-none bg-white"
                  >
                    <div className="w-full h-full flex flex-col justify-between relative px-2 py-2">
                      {/* Kop Surat Seragam */}
                      {renderKopSurat()}

                      {/* Banner Judul Utama */}
                      <div className="w-full my-4">
                        <div className="bg-[#1e4b8a] text-white py-3.5 px-6 rounded-xl shadow-md">
                          <div className="text-[13pt] font-black tracking-widest uppercase leading-snug">
                            BERKAS PENCAIRAN PEKERJAAN
                          </div>
                          <div className="text-[11pt] font-bold tracking-wider uppercase mt-0.5 text-orange-200">
                            &amp; FOTO DOKUMENTASI PROGRES PEKERJAAN
                          </div>
                        </div>
                      </div>

                      {/* Gambar Rumah Huntara Asli dalam Frame Melingkar Elegan */}
                      <div className="w-full flex flex-col items-center justify-center my-3">
                        <div className="w-56 h-56 sm:w-64 sm:h-64 rounded-full border-[5px] border-[#1e4b8a] overflow-hidden shadow-xl bg-slate-50 flex items-center justify-center p-3 relative ring-4 ring-orange-100">
                          <img
                            src="/assets/aistudio/image_7ca1f735.png"
                            alt="Desain Huntara Asli"
                            className="w-full h-full object-cover rounded-full"
                            referrerPolicy="no-referrer"
                          />
                        </div>
                      </div>

                      {/* Kartu Informasi Terstruktur (Pekerjaan, Lokasi, Pelaksana) */}
                      <div className="w-full space-y-3 my-3">
                        {/* Badge Pekerjaan */}
                        <div className="border-2 border-[#1e4b8a] rounded-xl p-3 bg-slate-50 text-left">
                          <div className="text-[9.5pt] font-black text-[#1e4b8a] uppercase tracking-wider mb-0.5">
                            PEKERJAAN :
                          </div>
                          <div className="text-[11pt] font-extrabold text-slate-900 uppercase leading-snug">
                            {(settings.namaPaketDefault || 'PEKERJAAN PEMBANGUNAN HUNIAN TYPE SINGLE IN-SITU').toUpperCase()}
                          </div>
                        </div>

                        {/* Badge Lokasi */}
                        <div className="border-2 border-[#1e4b8a] rounded-xl p-3 bg-slate-50 text-left">
                          <div className="text-[9.5pt] font-black text-[#1e4b8a] uppercase tracking-wider mb-0.5">
                            LOKASI PEKERJAAN :
                          </div>
                          <div className="text-[10pt] font-bold text-slate-900 uppercase leading-snug">
                            DESA {groupDesaNames.toUpperCase()} KEC. {group.kecamatan.toUpperCase()}, {(vendor?.kabupaten || 'KABUPATEN NAGEKEO').toUpperCase()}, {(vendor?.provinsi || 'PROVINSI NUSA TENGGARA TIMUR').toUpperCase()}
                          </div>
                        </div>

                        {/* Badge Pelaksana */}
                        <div className="border-2 border-[#1e4b8a] rounded-xl p-3 bg-slate-50 text-left">
                          <div className="text-[9.5pt] font-black text-[#1e4b8a] uppercase tracking-wider mb-0.5">
                            PELAKSANA :
                          </div>
                          <div className="text-[12pt] font-black text-slate-900 uppercase tracking-wide">
                            {(vendor?.nama || 'CV. EM KA UTAMA').toUpperCase()}
                          </div>
                        </div>
                      </div>

                      {/* Footer Dokumen */}
                      <div className="w-full pt-3 border-t border-slate-200 text-center">
                        <div className="text-[9pt] font-bold text-slate-600 tracking-widest uppercase">
                          DOKUMEN PENCAIRAN &middot; LAPORAN PROGRES FISIK 100% &middot; TAHUN ANGGARAN 2026
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}

            {/* 1. INVOICE / KUITANSI */}
            {showInvoice && (
              <div className="print-sheet print-kuitansi font-extralight">
                {/* Header Box sesuai format Kuitansi */}
                <div className="border border-slate-900 grid grid-cols-12 mb-4">
                  <div className="col-span-7 border-r border-slate-900 p-3 flex items-center gap-3">
                    {(vendor?.logoUrl || vendor?.id === 'vendor-emka-utama') && (
                      <img
                        src={vendor?.logoUrl || '/assets/logo-emka-real_0.png'}
                        alt={vendor?.nama || 'Logo Perusahaan'}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          const target = e.currentTarget;
                          if (vendor?.id === 'vendor-emka-utama' && !target.dataset.fallback) {
                            target.dataset.fallback = '1';
                            target.src = '/assets/logo-emka-real_0.png';
                          }
                        }}
                        className="w-14 h-14 object-contain shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="text-[11pt] font-bold uppercase text-slate-900 leading-tight">
                        {vendor?.nama}
                      </div>
                      <div className="text-[8.5pt] font-extralight text-slate-800 leading-snug mt-0.5">
                        {vendor?.alamat}
                      </div>
                      {vendor?.telepon && (
                        <div className="text-[8.5pt] font-extralight text-slate-800 leading-snug">
                          {vendor.telepon}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="col-span-5 flex flex-col">
                    <div className="bg-slate-900 text-white px-3 py-1.5 text-[15pt] font-normal tracking-wide uppercase leading-none">
                      KUITANSI
                    </div>
                    <div className="px-3 py-2 text-[8.5pt] font-extralight flex-1 flex flex-col justify-center space-y-1">
                      <div className="flex">
                        <span className="w-28 text-slate-800">Tanggal</span>
                        <span className="w-3">:</span>
                        <span className="text-slate-900">{meta.tglInvoice}</span>
                      </div>
                      <div className="flex">
                        <span className="w-28 text-slate-800">Kuitansi No</span>
                        <span className="w-3">:</span>
                        <span className="text-slate-900">{meta.noInvoice}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* DITAGIHKAN KEPADA */}
                <div className="bg-slate-900 text-white px-2.5 py-1 text-[8.5pt] font-normal uppercase tracking-wider">
                  DITAGIHKAN KEPADA
                </div>
                <div className="text-[8.5pt] font-extralight mb-4">
                  <div className="grid grid-cols-12 border-b border-slate-900 py-1.5 gap-3">
                    <div className="col-span-5">
                      <div className="text-slate-700">Nama Instansi</div>
                      <div className="text-slate-900">{settings.kepadaYth}</div>
                    </div>
                    <div className="col-span-7">
                      <div className="text-slate-700">Pejabat Penanggung Jawab</div>
                      <div className="text-slate-900">
                        <div>{settings.cqPejabat}</div>
                        {satkerText && <div>{satkerText}</div>}
                      </div>
                    </div>
                  </div>
                  <div className="border-b border-slate-900 py-1.5">
                    <div className="text-slate-700">Alamat</div>
                    <div className="text-slate-900">{settings.alamatTujuanSurat}</div>
                  </div>
                  <div className="grid grid-cols-12 border-b border-slate-900 py-1.5 gap-2">
                    <div className="col-span-8">
                      <span className="text-slate-700">No. Telp :</span>{' '}
                      <span className="text-slate-900">-</span>
                    </div>
                    <div className="col-span-4">
                      <span className="text-slate-700">E-mail :</span>{' '}
                      <span className="text-slate-900">-</span>
                    </div>
                  </div>
                </div>

                {/* Tabel Item Pekerjaan */}
                <table className="w-full border-collapse border border-slate-900 text-[8.5pt] font-extralight mb-4">
                  <thead>
                    <tr className="bg-slate-900 text-white">
                      <th className="border border-slate-900 py-1.5 px-2 w-10 text-center font-normal">No.</th>
                      <th className="border border-slate-900 py-1.5 px-2.5 text-left font-normal">Keterangan</th>
                      <th className="border border-slate-900 py-1.5 px-2 w-16 text-center font-normal">Unit</th>
                      <th className="border border-slate-900 py-1.5 px-2 w-14 text-center font-normal">Qty</th>
                      <th className="border border-slate-900 py-1.5 px-2.5 w-28 text-right font-normal">Harga / Unit</th>
                      <th className="border border-slate-900 py-1.5 px-2.5 w-32 text-right font-normal">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-slate-900 py-2 px-2 text-center align-top">1.</td>
                      <td className="border border-slate-900 py-2 px-2.5 align-top">
                        <div className="text-slate-900">
                          {settings.namaPaketDefault} (100% Selesai)
                        </div>
                        <div className="text-[8pt] text-slate-700 mt-0.5">{lokasiDenganRincian}</div>
                      </td>
                      <td className="border border-slate-900 py-2 px-2 text-center align-top">Unit</td>
                      <td className="border border-slate-900 py-2 px-2 text-center tabular-nums align-top">
                        {fin.qty}
                      </td>
                      <td className="border border-slate-900 py-2 px-2.5 text-right tabular-nums align-top">
                        {formatNumberDot(fin.hargaSatuan)}
                      </td>
                      <td className="border border-slate-900 py-2 px-2.5 text-right tabular-nums align-top">
                        {formatNumberDot(fin.totalBruto)}
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* Catatan Rekening (Kiri) + Ringkasan Sub Total / PPn / PPh / Total / Dibulatkan (Kanan) */}
                <div className="grid grid-cols-12 gap-5 items-start mb-4 font-extralight">
                  <div className="col-span-7">
                    <div className="border border-slate-400 p-3 text-[8.5pt] leading-relaxed">
                      <div className="font-normal text-slate-900">Transfer Pembayaran ke Rekening:</div>
                      <div className="mt-1 text-slate-900">
                        Bank: <span className="font-normal">{vendor?.namaBank}</span> · No. Rekening:{' '}
                        <span className="font-normal">{vendor?.noRekening}</span> · a.n.{' '}
                        <span className="font-normal">{vendor?.atasNamaRekening}</span>
                      </div>
                    </div>
                  </div>
                  <div className="col-span-5">
                    <table className="w-full border-collapse text-[8.5pt]">
                      <tbody>
                        <tr className="border-t-2 border-b border-slate-900">
                          <td className="py-1 text-slate-900">Sub Total</td>
                          <td className="py-1 text-right tabular-nums">
                            {formatNumberDot(fin.totalBruto)}
                          </td>
                        </tr>
                        <tr className="border-b border-slate-900">
                          <td className="py-1 text-slate-900">PPn ({fin.ppnPersen}%)</td>
                          <td className="py-1 text-right tabular-nums">
                            {printConfig.showInvoiceTaxNumbers ? `(${formatNumberDot(fin.ppn)})` : ''}
                          </td>
                        </tr>
                        <tr className="border-b border-slate-900">
                          <td className="py-1 text-slate-900">
                            PPh ({String(fin.pphPersen).replace('.', ',')}%)
                          </td>
                          <td className="py-1 text-right tabular-nums">
                            {printConfig.showInvoiceTaxNumbers ? `(${formatNumberDot(fin.pph)})` : ''}
                          </td>
                        </tr>
                        <tr className="border-b border-slate-900">
                          <td className="py-1 text-slate-900">Total</td>
                          <td className="py-1 text-right tabular-nums">
                            {formatNumberDot(printConfig.showInvoiceTaxNumbers ? fin.netto : fin.totalBruto)}
                          </td>
                        </tr>
                        <tr className="border-b-2 border-slate-900">
                          <td className="py-1 text-slate-900">Dibulatkan</td>
                          <td className="py-1 text-right tabular-nums">
                            {formatRupiah(printConfig.showInvoiceTaxNumbers ? fin.netto : fin.totalBruto)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Bar Hitam Terbilang */}
                <div className="bg-slate-900 text-white px-3 py-1.5 text-[9pt] font-normal mb-6">
                  Terbilang : {printConfig.showInvoiceTaxNumbers ? fin.terbilangNetto : fin.terbilangBruto}
                </div>

                {renderTtdBlock('right')}
              </div>
            )}

            {/* 2. SPP */}
            {showSpp && (
              <div className="print-sheet">
                {renderKopSurat()}
                <div className="flex justify-between text-[10pt] mb-5">
                  <table className="border-collapse">
                    <tbody>
                      <tr>
                        <td className="w-24">Nomor</td>
                        <td className="w-4">:</td>
                        <td className="font-mono font-bold">{meta.noSpp}</td>
                      </tr>
                      <tr>
                        <td>Lampiran</td>
                        <td>:</td>
                        <td>1 (Satu) Berkas</td>
                      </tr>
                      <tr>
                        <td className="align-top">Perihal</td>
                        <td className="align-top">:</td>
                        <td className="font-bold">Permohonan Pembayaran Pekerjaan Huntara ({fin.qty} Unit)</td>
                      </tr>
                    </tbody>
                  </table>
                  <div className="text-right">
                    {vendor?.kotaTtd}, {meta.tglSpp}
                  </div>
                </div>

                <div className="mb-5 text-[10pt]">
                  <div>Kepada Yth.</div>
                  <div className="font-bold">{settings.kepadaYth}</div>
                  <div className="font-bold">{settings.cqPejabat}</div>
                  {satkerText && <div>{satkerText}</div>}
                  <div>di — {settings.alamatTujuanSurat}</div>
                </div>

                <div className="space-y-3 text-[10pt] text-justify leading-relaxed">
                  <p>Dengan hormat,</p>
                  <p>
                    Sehubungan dengan telah selesainya pelaksanaan fisik 100% {settings.namaPaketDefault} sebanyak{' '}
                    <strong>{fin.qty} ({fin.terbilangQty}) Unit</strong> yang berlokasi di {lokasiDenganRincian}, bersama ini
                    kami mengajukan permohonan pembayaran pekerjaan sebesar{' '}
                    <strong>
                      {formatRupiah(fin.totalBruto)} (Bruto) / {formatRupiah(fin.netto)} (Netto setelah pajak)
                    </strong>
                    .
                  </p>
                  <p>
                    Sebagai bahan kelengkapan administrasi pencairan, bersama ini kami lampirkan Kuitansi/Invoice,
                    Surat Pemberitahuan Selesai Pekerjaan, Daftar Penerima BNBA, serta Laporan Dokumentasi Progres
                    Fisik (0%, 50%, 100%).
                  </p>
                  <p>
                    Pembayaran dapat ditransfer ke rekening <strong>{vendor?.namaBank}</strong> Nomor Rekening{' '}
                    <strong className="font-mono">{vendor?.noRekening}</strong> atas nama{' '}
                    <strong>{vendor?.atasNamaRekening}</strong>.
                  </p>
                  <p>Demikian permohonan ini kami sampaikan, atas perhatian dan kerjasamanya kami ucapkan terima kasih.</p>
                </div>

                {renderTtdBlock('right')}
              </div>
            )}

            {/* 3A. SURAT PEMBERITAHUAN SELESAI PEKERJAAN (SPS) */}
            {showSps && (
              <div className="print-sheet">
                {renderKopSurat()}
                <div className="flex justify-between text-[10pt] mb-5">
                  <table>
                    <tbody>
                      <tr>
                        <td className="w-24">Nomor</td>
                        <td className="w-4">:</td>
                        <td className="font-mono font-bold">{meta.noSps}</td>
                      </tr>
                      <tr>
                        <td>Lampiran</td>
                        <td>:</td>
                        <td>1 (Satu) Berkas</td>
                      </tr>
                      <tr>
                        <td>Perihal</td>
                        <td>:</td>
                        <td className="font-bold">Surat Pemberitahuan Selesai Pekerjaan (100%)</td>
                      </tr>
                    </tbody>
                  </table>
                  <div>
                    {vendor?.kotaTtd}, {meta.tglSps}
                  </div>
                </div>
                <div className="mb-5 text-[10pt]">
                  <div>Kepada Yth.</div>
                  <div className="font-bold">{settings.kepadaYth}</div>
                  <div className="font-bold">{settings.cqPejabat}</div>
                  {satkerText && <div>{satkerText}</div>}
                  <div>di — {settings.alamatTujuanSurat}</div>
                </div>
                <div className="space-y-3 text-[10pt] text-justify leading-relaxed">
                  <p>Dengan hormat,</p>
                  <p>
                    Sehubungan dengan pelaksanaan paket{' '}
                    <strong>
                      {settings.namaPaketDefault} sebanyak {suratQty} ({terbilangAngka(suratQty)}) Unit
                    </strong>{' '}
                    yang berlokasi di {lokasiDenganRincian}, bersama ini kami memberitahukan bahwa pelaksanaan fisik di
                    lapangan telah mencapai progres <strong>100% (selesai seluruhnya)</strong> sesuai volume, gambar,
                    dan spesifikasi teknis pekerjaan.
                  </p>
                  <p>
                    Sebagai bahan verifikasi dan kelengkapan administrasi, bersama surat ini turut kami lampirkan
                    daftar penerima manfaat (BNBA) serta dokumentasi progres pekerjaan di lapangan.
                  </p>
                  <p>
                    Demikian surat pemberitahuan selesai pekerjaan ini kami sampaikan, atas perhatian dan kerja samanya
                    kami ucapkan terima kasih.
                  </p>
                </div>
                {renderTtdBlock('right')}
              </div>
            )}

            {/* 3B. PERMOHONAN PEMERIKSAAN HASIL PEKERJAAN */}
            {showPemeriksaan && (
              <div className="print-sheet">
                {renderKopSurat()}
                <div className="flex justify-between text-[10pt] mb-5">
                  <table>
                    <tbody>
                      <tr>
                        <td className="w-24">Nomor</td>
                        <td className="w-4">:</td>
                        <td className="font-mono font-bold">{meta.noPemeriksaan}</td>
                      </tr>
                      <tr>
                        <td>Lampiran</td>
                        <td>:</td>
                        <td>1 (Satu) Berkas</td>
                      </tr>
                      <tr>
                        <td>Perihal</td>
                        <td>:</td>
                        <td className="font-bold">Permohonan Pemeriksaan Hasil Pekerjaan Huntara</td>
                      </tr>
                    </tbody>
                  </table>
                  <div>
                    {vendor?.kotaTtd}, {meta.tglPemeriksaan}
                  </div>
                </div>
                <div className="mb-5 text-[10pt]">
                  <div>Kepada Yth.</div>
                  <div className="font-bold">{settings.kepadaYth}</div>
                  <div className="font-bold">{settings.cqPejabat}</div>
                  {satkerText && <div>{satkerText}</div>}
                  <div>di — {settings.alamatTujuanSurat}</div>
                </div>
                <div className="space-y-3 text-[10pt] text-justify leading-relaxed">
                  <p>Dengan hormat,</p>
                  <p>
                    Sehubungan dengan telah selesainya pelaksanaan fisik paket{' '}
                    <strong>
                      {settings.namaPaketDefault} sebanyak {suratQty} ({terbilangAngka(suratQty)}) Unit
                    </strong>{' '}
                    yang berlokasi di {lokasiDenganRincian} dengan progres mencapai <strong>100%</strong> sesuai volume,
                    gambar, dan spesifikasi teknis pekerjaan, maka dengan ini kami mengajukan permohonan untuk dilakukan
                    pemeriksaan hasil pekerjaan di lapangan oleh Tim Teknis / PPK sesuai daftar penerima manfaat (BNBA)
                    terlampir.
                  </p>
                  <p>
                    Demikian surat permohonan pemeriksaan ini kami sampaikan, atas perhatian dan kerja samanya kami
                    ucapkan terima kasih.
                  </p>
                </div>
                {renderTtdBlock('right')}
              </div>
            )}

            {/* 3C. LAMPIRAN DAFTAR KELENGKAPAN BERITA ACARA PEMERIKSAAN FISIK */}
            {showLampiranPemeriksaan && (
              <>
                <div className="no-print max-w-[210mm] mx-auto mb-3 bg-sky-50 border border-sky-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-sky-900">
                  <div>
                    <strong>Ceklis Pemeriksaan Manual (Sesuai RAB):</strong> Klik kolom <strong>ADA</strong> /{' '}
                    <strong>TIDAK ADA</strong> untuk mencentang manual, dan ketik langsung pada kolom{' '}
                    <strong>KETERANGAN</strong>. Biarkan kosong jika ingin diisi tulis tangan setelah dicetak.
                  </div>
                  <button
                    type="button"
                    onClick={() => setChecklistMap({})}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-sky-300 text-sky-800 font-semibold hover:bg-sky-100 cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Kosongkan Semua</span>
                  </button>
                </div>
                {targetUnits.map((u) => (
                  <div key={`lamp-pem-${u.id}`} className="print-sheet">
                    {renderKopSurat()}
                    <div className="text-center font-bold text-[10pt] uppercase leading-snug mb-3">
                      <div className="text-[8.5pt] font-semibold tracking-wider text-slate-700 mb-0.5">
                        LAMPIRAN BERITA ACARA PEMERIKSAAN
                      </div>
                      <div className="text-[10.5pt] font-black">
                        DAFTAR KELENGKAPAN BERITA ACARA PEMERIKSAAN FISIK
                      </div>
                      <div className="text-[8.5pt] font-bold text-slate-800">
                        DALAM RANGKA PENANGANAN DARURAT BENCANA ALAM GEMPA BUMI
                      </div>
                      <div className="text-[8.5pt] font-bold text-slate-800">
                        DI WILAYAH {(vendor?.kabupaten || 'KABUPATEN NAGEKEO').toUpperCase()}{' '}
                        {(vendor?.provinsi || 'PROVINSI NUSA TENGGARA TIMUR').toUpperCase()} TAHUN 2026
                      </div>
                    </div>

                    <div className="text-[9pt] space-y-0.5 mb-2.5 border-b border-slate-900 pb-2">
                      <div className="grid grid-cols-12">
                        <span className="col-span-3 font-semibold text-slate-700">Penyedia Jasa</span>
                        <span className="col-span-1">:</span>
                        <span className="col-span-8 font-bold">{vendor?.nama}</span>
                      </div>
                      <div className="grid grid-cols-12">
                        <span className="col-span-3 font-semibold text-slate-700">Nama Pekerjaan</span>
                        <span className="col-span-1">:</span>
                        <span className="col-span-8 font-bold">{settings.namaPaketDefault}</span>
                      </div>
                      <div className="grid grid-cols-12">
                        <span className="col-span-3 font-semibold text-slate-700">Lokasi Pekerjaan</span>
                        <span className="col-span-1">:</span>
                        <span className="col-span-8 font-bold">
                          Desa {u.desa}, Kec. {u.kecamatan || 'Aesesa'}, {vendor?.kabupaten || 'Kab. Nagekeo'}
                        </span>
                      </div>
                      <div className="grid grid-cols-12">
                        <span className="col-span-3 font-semibold text-slate-700">Nama Penerima</span>
                        <span className="col-span-1">:</span>
                        <span className="col-span-8 font-black uppercase">
                          #{u.noBnba} — {u.nama}
                        </span>
                      </div>
                    </div>

                    <table className="w-full text-[8.5pt] border-collapse border border-slate-900 mb-3">
                      <thead>
                        <tr className="bg-slate-100 text-center font-bold">
                          <th className="border border-slate-900 py-1 px-1.5 w-9">NO</th>
                          <th className="border border-slate-900 py-1 px-2.5 text-left">URAIAN (SESUAI RAB)</th>
                          <th className="border border-slate-900 py-1 px-1.5 w-14">ADA</th>
                          <th className="border border-slate-900 py-1 px-1.5 w-16">TIDAK ADA</th>
                          <th className="border border-slate-900 py-1 px-2.5 w-44">KETERANGAN</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rabChecklistSections.map((sec) => (
                          <React.Fragment key={sec.roman}>
                            <tr className="bg-slate-50 font-bold">
                              <td className="border border-slate-900 py-0.5 px-1.5 text-center">{sec.roman}</td>
                              <td colSpan={4} className="border border-slate-900 py-0.5 px-2.5 uppercase">
                                {sec.title}
                              </td>
                            </tr>
                            {sec.items.map((it) => {
                              const cellKey = `${u.id}::${sec.roman}::${it.sub}`;
                              const entry = checklistMap[cellKey] || { status: null, keterangan: '' };
                              return (
                                <tr key={it.sub}>
                                  <td className="border border-slate-900 py-0.5 px-1.5 text-center font-mono"></td>
                                  <td className="border border-slate-900 py-0.5 px-2.5 pl-5">
                                    {it.sub}. {it.text}
                                  </td>
                                  <td
                                    onClick={() => toggleChecklistStatus(cellKey, 'ADA')}
                                    title="Klik untuk centang ADA / hapus centang"
                                    className="border border-slate-900 py-0.5 px-1.5 text-center font-bold text-slate-900 cursor-pointer select-none hover:bg-emerald-50 print:hover:bg-transparent transition-colors"
                                  >
                                    {entry.status === 'ADA' ? '✓' : ''}
                                  </td>
                                  <td
                                    onClick={() => toggleChecklistStatus(cellKey, 'TIDAK_ADA')}
                                    title="Klik untuk centang TIDAK ADA / hapus centang"
                                    className="border border-slate-900 py-0.5 px-1.5 text-center font-bold text-slate-900 cursor-pointer select-none hover:bg-rose-50 print:hover:bg-transparent transition-colors"
                                  >
                                    {entry.status === 'TIDAK_ADA' ? '✓' : ''}
                                  </td>
                                  <td className="border border-slate-900 py-0.5 px-1.5 align-middle">
                                    <input
                                      type="text"
                                      value={entry.keterangan}
                                      onChange={(e) => updateChecklistKeterangan(cellKey, e.target.value)}
                                      placeholder="Isi keterangan..."
                                      className="w-full bg-transparent border-0 outline-none text-[8pt] text-slate-900 placeholder:text-slate-300 print:placeholder:text-transparent focus:bg-amber-50/60 px-1 rounded"
                                    />
                                  </td>
                                </tr>
                              );
                            })}
                          </React.Fragment>
                        ))}
                      </tbody>
                    </table>

                    <div className="text-[8.5pt] text-center mb-2.5 font-semibold">
                      Hari .........., Tanggal .........., Bulan .........., Tahun 2026
                    </div>

                    <div className="grid grid-cols-3 gap-3 text-[8pt] mt-2">
                      <div>
                        <div className="font-bold text-center">Tim Penyedia Jasa</div>
                        <div className="text-slate-600 text-center text-[7.5pt] mb-2">{vendor?.nama}</div>
                        <div className="space-y-3 px-2">
                          <div>1. .........................................</div>
                          <div>2. .........................................</div>
                        </div>
                      </div>
                      <div>
                        <div className="font-bold text-center">Tim Pemerintah Daerah</div>
                        <div className="text-slate-600 text-center text-[7.5pt] mb-2">
                          {vendor?.kabupaten || 'Kabupaten Nagekeo'}
                        </div>
                        <div className="space-y-3 px-2">
                          <div>1. .........................................</div>
                          <div>2. .........................................</div>
                          <div>3. .........................................</div>
                        </div>
                      </div>
                      <div>
                        <div className="font-bold text-center">Tim BNPB</div>
                        <div className="text-slate-600 text-center text-[7.5pt] mb-2">
                          Badan Nasional Penanggulangan Bencana
                        </div>
                        <div className="space-y-3 px-2">
                          <div>1. .........................................</div>
                          <div>2. .........................................</div>
                          <div>3. .........................................</div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 pt-2 border-t border-slate-300 text-[7.5pt] text-slate-700 leading-snug">
                      <span className="font-bold">Note :</span> Laporan Rekapitulasi Ini Berdasarkan Hasil
                      Pemeriksaan Lapangan, Hasil Pemeriksaan Terlampir.
                    </div>
                  </div>
                ))}
              </>
            )}

            {/* 4. LAMPIRAN DAFTAR BNBA */}
            {showBnba && (
              <div className="print-sheet">
                {renderKopSurat()}
                <div className="text-center mb-4">
                  <div className="text-sm font-bold uppercase underline">
                    DAFTAR PENERIMA MANFAAT HUNTARA (BNBA)
                  </div>
                  <div className="text-xs text-slate-700 mt-0.5">{fullLokasi}</div>
                </div>
                <table className="w-full border-collapse border border-slate-900 text-[9pt]">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-900 py-1.5 px-2 w-12 text-center">No</th>
                      <th className="border border-slate-900 py-1.5 px-2 text-left">Nama Penerima</th>
                      <th className="border border-slate-900 py-1.5 px-2 text-left">Desa/Kelurahan/RT</th>
                      <th className="border border-slate-900 py-1.5 px-2 text-center w-24">Progres</th>
                    </tr>
                  </thead>
                  <tbody>
                    {targetUnits.map((u, idx) => (
                      <tr key={u.id}>
                        <td className="border border-slate-900 py-1 px-2 text-center font-mono">{idx + 1}</td>
                        <td className="border border-slate-900 py-1 px-2 font-semibold">{u.nama}</td>
                        <td className="border border-slate-900 py-1 px-2">
                          {String(u.desa || '-').replace(/^Desa\s+/i, '')}, RT {u.rt || '-'}
                        </td>
                        <td className="border border-slate-900 py-1 px-2 text-center font-mono font-bold">
                          {u.progres}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {renderTtdBlock('right')}
              </div>
            )}

            {/* 5. LAPORAN PROGRES & DOKUMENTASI 12 FOTO PER UNIT */}
            {showDocs &&
              targetUnits.map((u) => (
                <React.Fragment key={u.id}>
                  {/* Page 1: Identitas & Bobot RAB */}
                  <div className="print-sheet">
                    {renderKopSurat()}
                    <div className="text-center mb-4">
                      <div className="text-sm font-bold uppercase">
                        LAPORAN PROGRES FISIK PEKERJAAN HUNTARA (0% — 50% — 100%)
                      </div>
                      <div className="text-xs text-slate-600 mt-0.5">
                        Unit ID: <span className="font-mono">{u.id}</span> · No. BNBA: #{u.noBnba}
                      </div>
                    </div>

                    <table className="w-full border border-slate-800 text-[9.5pt] mb-4">
                      <tbody>
                        <tr>
                          <td className="border border-slate-300 py-1.5 px-3 font-semibold w-44">Nama Penerima</td>
                          <td className="border border-slate-300 py-1.5 px-3 font-bold">{u.nama}</td>
                          <td className="border border-slate-300 py-1.5 px-3 font-semibold w-32">Desa / RT</td>
                          <td className="border border-slate-300 py-1.5 px-3">
                            {u.desa} / RT {u.rt || '-'}
                          </td>
                        </tr>
                        <tr>
                          <td className="border border-slate-300 py-1.5 px-3 font-semibold">Kecamatan</td>
                          <td className="border border-slate-300 py-1.5 px-3">{u.kecamatan}</td>
                          <td className="border border-slate-300 py-1.5 px-3 font-semibold">Progres Fisik</td>
                          <td className="border border-slate-300 py-1.5 px-3 font-mono font-bold">{u.progres}%</td>
                        </tr>
                      </tbody>
                    </table>

                    <table className="w-full border-collapse border border-slate-800 text-[8.8pt]">
                      <thead>
                        <tr className="bg-slate-100">
                          <th className="border border-slate-800 py-1.5 px-2 w-8">No</th>
                          <th className="border border-slate-800 py-1.5 px-2 text-left">Uraian Item Pekerjaan</th>
                          <th className="border border-slate-800 py-1.5 px-2 text-right w-16">Bobot</th>
                          <th className="border border-slate-800 py-1.5 px-2 text-right w-14">0%</th>
                          <th className="border border-slate-800 py-1.5 px-2 text-right w-14">50%</th>
                          <th className="border border-slate-800 py-1.5 px-2 text-right w-14">100%</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(settings.itemRab || []).map((item) => (
                          <tr key={item.no}>
                            <td className="border border-slate-800 py-1.5 px-2 text-center font-mono">{item.no}</td>
                            <td className="border border-slate-800 py-1.5 px-2">
                              <div className="font-semibold">{item.uraian}</div>
                              <div className="text-[8pt] text-slate-600">{item.keterangan}</div>
                            </td>
                            <td className="border border-slate-800 py-1.5 px-2 text-right font-mono">
                              {item.bobot.toFixed(2)}%
                            </td>
                            <td className="border border-slate-800 py-1.5 px-2 text-right font-mono">
                              {item.p0.toFixed(2)}%
                            </td>
                            <td className="border border-slate-800 py-1.5 px-2 text-right font-mono">
                              {item.p50.toFixed(2)}%
                            </td>
                            <td className="border border-slate-800 py-1.5 px-2 text-right font-mono">
                              {item.p100.toFixed(2)}%
                            </td>
                          </tr>
                        ))}
                        <tr className="bg-slate-100 font-bold">
                          <td colSpan={2} className="border border-slate-800 py-1.5 px-2 text-center">
                            TOTAL BOBOT PROGRES FISIK
                          </td>
                          <td className="border border-slate-800 py-1.5 px-2 text-right font-mono">100.00%</td>
                          <td className="border border-slate-800 py-1.5 px-2 text-right font-mono">0.00%</td>
                          <td className="border border-slate-800 py-1.5 px-2 text-right font-mono">50.00%</td>
                          <td className="border border-slate-800 py-1.5 px-2 text-right font-mono">100.00%</td>
                        </tr>
                      </tbody>
                    </table>

                    {renderTtdBlock('right')}
                  </div>

                  {/* Page 2: Dokumentasi Foto 0% (2 Foto), 50% (2 Foto), dan 100% (4 Foto) */}
                  <div className="print-sheet print-sheet-foto">
                    <div className="text-sm font-bold uppercase border-b-2 border-slate-900 pb-1.5 mb-2.5 flex justify-between items-center">
                      <span>DOKUMENTASI FOTO PROGRES — #{u.noBnba} {u.nama}</span>
                      <span className="font-mono text-xs">Desa {u.desa}, Kec. {u.kecamatan}</span>
                    </div>

                    {(() => {
                      const photos0Raw = Array.from(
                        new Set([u.foto0, u.foto0_samping, u.foto0_dalam, u.foto0_mck].filter(Boolean) as string[])
                      );
                      const slots0 = [
                        { label: 'Foto 1', src: photos0Raw[0] || '' },
                        { label: 'Foto 2', src: photos0Raw[1] || '' },
                      ];

                      const photos50Raw = Array.from(
                        new Set([u.foto50, u.foto50_samping, u.foto50_dalam, u.foto50_mck].filter(Boolean) as string[])
                      );
                      const slots50 = [
                        { label: 'Foto 1', src: photos50Raw[0] || '' },
                        { label: 'Foto 2', src: photos50Raw[1] || '' },
                      ];

                      const slots100 = [
                        { label: 'Tampak Depan', src: u.foto100_1 },
                        { label: 'Tampak Belakang', src: u.foto100_samping },
                        { label: 'Sanitasi', src: u.foto100_3 },
                        { label: 'Listrik', src: u.foto100_2 },
                      ];

                      return (
                        <div className="space-y-2.5 w-full">
                          {/* Bagian 1: Progres 0% (2 Foto) */}
                          <div className="border border-slate-800 rounded overflow-hidden w-full">
                            <div className="bg-slate-100 border-b border-slate-800 px-3 py-1 text-[8.5pt] font-bold uppercase text-center">
                              Progres 0% — Kondisi Lahan Awal (2 Foto)
                            </div>
                            <table className="w-full table-fixed border-collapse text-[8pt]">
                              <tbody>
                                <tr>
                                  {slots0.map((cell, cIdx) => (
                                    <td
                                      key={cell.label}
                                      className={`w-1/2 p-1 align-top ${cIdx === 0 ? 'border-r border-slate-700' : ''}`}
                                    >
                                      {cell.src ? (
                                        <img
                                          src={cell.src}
                                          alt={`0% ${cell.label} ${u.nama}`}
                                          referrerPolicy="no-referrer"
                                          className="w-full h-[47mm] object-cover rounded-xs"
                                        />
                                      ) : (
                                        <div className="h-[47mm] flex items-center justify-center bg-slate-50 text-slate-400 text-[8pt] rounded-xs">
                                          Belum ada foto 0% ({cell.label.toLowerCase()})
                                        </div>
                                      )}
                                    </td>
                                  ))}
                                </tr>
                              </tbody>
                            </table>
                          </div>

                          {/* Bagian 2: Progres 50% (2 Foto) */}
                          <div className="border border-slate-800 rounded overflow-hidden w-full">
                            <div className="bg-slate-100 border-b border-slate-800 px-3 py-1 text-[8.5pt] font-bold uppercase text-center">
                              Progres 50% — Pekerjaan Struktur / Rangka (2 Foto)
                            </div>
                            <table className="w-full table-fixed border-collapse text-[8pt]">
                              <tbody>
                                <tr>
                                  {slots50.map((cell, cIdx) => (
                                    <td
                                      key={cell.label}
                                      className={`w-1/2 p-1 align-top ${cIdx === 0 ? 'border-r border-slate-700' : ''}`}
                                    >
                                      {cell.src ? (
                                        <img
                                          src={cell.src}
                                          alt={`50% ${cell.label} ${u.nama}`}
                                          referrerPolicy="no-referrer"
                                          className="w-full h-[47mm] object-cover rounded-xs"
                                        />
                                      ) : (
                                        <div className="h-[47mm] flex items-center justify-center bg-slate-50 text-slate-400 text-[8pt] rounded-xs">
                                          Belum ada foto 50% ({cell.label.toLowerCase()})
                                        </div>
                                      )}
                                    </td>
                                  ))}
                                </tr>
                              </tbody>
                            </table>
                          </div>

                          {/* Bagian 3: Progres 100% (4 Foto: Tampak Depan, Tampak Belakang, Sanitasi, Listrik) */}
                          <div className="border border-slate-800 rounded overflow-hidden w-full">
                            <div className="bg-slate-100 border-b border-slate-800 px-3 py-1 text-[8.5pt] font-bold uppercase text-center">
                              Progres 100% — Bangunan Selesai (4 Foto)
                            </div>
                            <table className="w-full table-fixed border-collapse text-[8.5pt]">
                              <tbody>
                                {[
                                  [slots100[0], slots100[1]],
                                  [slots100[2], slots100[3]],
                                ].map((pair, rIdx) => (
                                  <tr key={rIdx} className={rIdx === 0 ? 'border-b border-slate-700' : ''}>
                                    {pair.map((cell, cIdx) => (
                                      <td
                                        key={cell.label}
                                        className={`w-1/2 p-1 align-top ${cIdx === 0 ? 'border-r border-slate-700' : ''}`}
                                      >
                                        <div className="text-[8pt] font-bold text-slate-800 uppercase mb-1 text-center bg-slate-50 py-0.5 border border-slate-200 rounded-xs">
                                          {cell.label}
                                        </div>
                                        {cell.src ? (
                                          <img
                                            src={cell.src}
                                            alt={`100% ${cell.label} ${u.nama}`}
                                            referrerPolicy="no-referrer"
                                            className="w-full h-[45mm] object-cover rounded-xs"
                                          />
                                        ) : (
                                          <div className="h-[45mm] flex items-center justify-center bg-slate-50 text-slate-400 text-[8pt] rounded-xs">
                                            Belum ada foto {cell.label.toLowerCase()}
                                          </div>
                                        )}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>

                          {u.koordinatGps && (
                            <div className="text-[8pt] text-slate-600 font-mono text-right">
                              Koordinat GPS Lokasi: {u.koordinatGps}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                </React.Fragment>
              ))}

            {/* 6. SURAT PERNYATAAN DENAH */}
            {showDenah &&
              targetUnits.map((u) => (
                <div key={u.id} className="print-sheet">
                  <div className="text-center font-bold text-[11.5pt] uppercase leading-snug mb-7 mt-2">
                    <div>SURAT PERNYATAAN PERUBAHAN DENAH BANGUNAN HUNIAN</div>
                    <div>SEMENTARA (HUNTARA)</div>
                  </div>
                  <p className="text-[10pt] mb-4">Saya yang bertanda tangan di bawah ini:</p>
                  <table className="w-full text-[10pt] mb-5 border-collapse">
                    <tbody>
                      <tr>
                        <td className="w-44 py-1.5 align-top">Nama</td>
                        <td className="w-4 py-1.5 align-top">:</td>
                        <td className="py-1.5 font-bold">{u.nama}</td>
                      </tr>
                      <tr>
                        <td className="py-1.5 align-top">Tempat/Tanggal Lahir</td>
                        <td className="py-1.5 align-top">:</td>
                        <td className="py-1.5 tracking-wider">
                          ....................................................................................
                        </td>
                      </tr>
                      <tr>
                        <td className="py-1.5 align-top">NIK</td>
                        <td className="py-1.5 align-top">:</td>
                        <td className="py-1.5 tracking-wider">
                          ....................................................................................
                        </td>
                      </tr>
                      <tr>
                        <td className="py-1.5 align-top">Alamat</td>
                        <td className="py-1.5 align-top">:</td>
                        <td className="py-1.5 tracking-wider">
                          ....................................................................................
                        </td>
                      </tr>
                      <tr>
                        <td className="py-1.5 align-top">No. HP</td>
                        <td className="py-1.5 align-top">:</td>
                        <td className="py-1.5 tracking-wider">
                          ....................................................................................
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  <div className="text-[10pt] leading-relaxed text-justify space-y-2 mb-5">
                    <p>
                      Dengan ini menyatakan bahwa saya adalah warga terdampak bencana di Desa/Kelurahan{' '}
                      {u.desa || '...............'}, Kecamatan {u.kecamatan || '...............'},{' '}
                      {u.kabupaten || vendor?.kabupaten || 'Kabupaten Nagekeo'}.
                    </p>
                    <p>
                      Sehubungan dengan pembangunan Hunian Sementara (Huntara) oleh Pemerintah, bersama ini saya
                      menyatakan alasan perubahan pada denah rumah:
                    </p>
                  </div>

                  <div className="space-y-4 mb-6">
                    {[1, 2, 3, 4].map((num) => (
                      <div key={num} className="flex items-start gap-3">
                        <span className="w-5 pt-1 text-[10pt] shrink-0">{num}.</span>
                        <div className="flex-1 space-y-5 pt-3">
                          <div className="border-b border-slate-900" />
                          <div className="border-b border-slate-900" />
                        </div>
                      </div>
                    ))}
                  </div>

                  <p className="text-[10pt] leading-relaxed text-justify mb-10">
                    Pernyataan ini saya buat dengan sebenarnya, tanpa adanya paksaan dari pihak manapun, untuk
                    dipergunakan sebagaimana mestinya.
                  </p>

                  <div className="mt-10 flex justify-between text-[10pt]">
                    <div className="text-center w-64">
                      <div>Mengetahui,</div>
                      <div>Kepala Desa / Lurah {u.desa || '...............'}</div>
                      <div className="h-20" />
                      <div>( ....................................... )</div>
                    </div>
                    <div className="text-center w-64">
                      <div>
                        {u.desa || '...............'}, .......................... {new Date().getFullYear()}
                      </div>
                      <div>Yang Menyatakan,</div>
                      <div className="h-20" />
                      <div className="font-bold">( {u.nama} )</div>
                    </div>
                  </div>
                </div>
              ))}

            {/* 7. PAPAN NAMA PEMILIK RUMAH (A4) */}
            {showPapanNama &&
              targetUnits.map((u) => (
                <div
                  key={`papan-${u.id}`}
                  className="print-sheet p-6 flex flex-col justify-center"
                >
                  <div className="w-full h-full min-h-[258mm] border-[6px] border-[#1e4b8a] rounded-[32px] p-8 flex flex-col justify-between select-none">
                    {/* Bagian Atas: Logo & Teks Resmi BNPB */}
                    <div className="text-center pt-2">
                      <div className="w-28 h-28 mx-auto flex items-center justify-center">
                        <img
                          src="/assets/logo-bnpb.png"
                          alt="Logo BNPB"
                          className="max-h-28 max-w-28 object-contain"
                          onError={(e) => {
                            const target = e.currentTarget;
                            if (!target.dataset.fallback) {
                              target.dataset.fallback = '1';
                              target.src = '/assets/logo-bnpb.png';
                            }
                          }}
                        />
                      </div>
                      <div className="text-4xl sm:text-5xl font-black text-[#1e4b8a] tracking-[0.25em] mt-3">
                        B N P B
                      </div>
                      <div className="text-xl sm:text-2xl font-black text-slate-900 tracking-wide uppercase mt-4">
                        SUMBER BANTUAN
                      </div>
                      <div className="text-xl sm:text-2xl font-black text-slate-900 tracking-wide uppercase mt-1">
                        DANA SIAP PAKAI BNPB
                      </div>
                    </div>

                    {/* Bagian Tengah: Tabel Identitas Penerima Manfaat */}
                    <div className="w-full max-w-xl mx-auto my-6 px-4">
                      <table className="w-full text-lg sm:text-xl border-collapse">
                        <tbody>
                          <tr className="border-b border-transparent">
                            <td className="py-2.5 font-bold text-slate-800 w-48 sm:w-56 align-top whitespace-nowrap">
                              Nama Pemilik
                            </td>
                            <td className="py-2.5 font-bold text-slate-900 w-6 text-center align-top">
                              :
                            </td>
                            <td className="py-2.5 font-black text-slate-900 uppercase align-top">
                              {u.nama}
                            </td>
                          </tr>
                          <tr className="border-b border-transparent">
                            <td className="py-2.5 font-bold text-slate-800 w-48 sm:w-56 align-top whitespace-nowrap">
                              Desa / Kelurahan
                            </td>
                            <td className="py-2.5 font-bold text-slate-900 w-6 text-center align-top">
                              :
                            </td>
                            <td className="py-2.5 font-black text-slate-900 uppercase align-top">
                              {u.desa}
                            </td>
                          </tr>
                          <tr className="border-b border-transparent">
                            <td className="py-2.5 font-bold text-slate-800 w-48 sm:w-56 align-top whitespace-nowrap">
                              Kecamatan
                            </td>
                            <td className="py-2.5 font-bold text-slate-900 w-6 text-center align-top">
                              :
                            </td>
                            <td className="py-2.5 font-black text-slate-900 uppercase align-top">
                              {(u.kecamatan || kecNames).toUpperCase()}
                            </td>
                          </tr>
                          <tr className="border-b border-transparent">
                            <td className="py-2.5 font-bold text-slate-800 w-48 sm:w-56 align-top whitespace-nowrap">
                              Kabupaten
                            </td>
                            <td className="py-2.5 font-bold text-slate-900 w-6 text-center align-top">
                              :
                            </td>
                            <td className="py-2.5 font-black text-slate-900 uppercase align-top">
                              {(u.kabupaten || vendor?.kabupaten || 'NAGEKEO')
                                .replace(/^kabupaten\s+/i, '')
                                .toUpperCase()}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    {/* Bagian Bawah: Garis Pembatas & Pelaksana Perusahaan */}
                    <div className="w-full pb-3">
                      <div className="border-t-2 border-[#1e4b8a] w-full mb-6" />
                      <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-wider text-center uppercase">
                        {vendor?.nama || 'CV. EM KA UTAMA'}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
          </>
        )}
      </div>
    </div>
  );
};
