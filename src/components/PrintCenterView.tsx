import React, { useMemo } from 'react';
import { Printer } from 'lucide-react';
import { AppSettings, Batch, PrintConfig, PrintDocType, Unit, Vendor } from '../types/huntara';
import { formatNumberDot, formatRupiah, getTodayIndonesian, hitungKeuangan } from '../utils/formatters';

interface PrintCenterViewProps {
  units: Unit[];
  batches: Batch[];
  vendors: Vendor[];
  settings: AppSettings;
  printConfig: PrintConfig;
  onUpdateConfig: (partial: Partial<PrintConfig>) => void;
}

export const PrintCenterView: React.FC<PrintCenterViewProps> = ({
  units,
  batches,
  vendors,
  settings,
  printConfig,
  onUpdateConfig,
}) => {
  const activeBatch = useMemo(
    () => batches.find((b) => b.id === printConfig.batchId) || batches[0] || null,
    [batches, printConfig.batchId]
  );

  const vendor = useMemo(() => {
    const vId =
      printConfig.mode === 'BATCH' && activeBatch ? activeBatch.vendorId : printConfig.vendorId;
    return vendors.find((v) => v.id === vId) || vendors[0];
  }, [vendors, printConfig.mode, printConfig.vendorId, activeBatch]);

  const targetUnits = useMemo(() => {
    if (printConfig.mode === 'UNIT' && printConfig.singleUnitId) {
      return units.filter((u) => u.id === printConfig.singleUnitId);
    }
    if (printConfig.mode === 'BATCH' && activeBatch) {
      const set = new Set(activeBatch.unitIds);
      return units.filter((u) => set.has(u.id));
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
  }, [printConfig, activeBatch, units, vendor]);

  const desaList = useMemo(
    () => Array.from(new Set(units.filter((u) => u.vendorId === vendor?.id).map((u) => u.desa))).sort(),
    [units, vendor]
  );

  const meta = {
    noInvoice: printConfig.overrideNoInvoice || activeBatch?.noInvoice || `${vendor?.kodeSurat || 'EMKA'}00011126`,
    tglInvoice: printConfig.overrideTglInvoice || activeBatch?.tglInvoice || getTodayIndonesian(),
    noSpp: printConfig.overrideNoSpp || activeBatch?.noSpp || `001/${vendor?.kodeSurat || 'EMKA'}/XI/2026`,
    tglSpp: printConfig.overrideTglSpp || activeBatch?.tglSpp || getTodayIndonesian(),
    noSps: printConfig.overrideNoSps || activeBatch?.noSps || `01/${vendor?.kodeSurat || 'EMKA'}/SPS/XI/2026`,
    tglSps: printConfig.overrideTglSps || activeBatch?.tglSps || getTodayIndonesian(),
    tglCover: printConfig.overrideTglCover || activeBatch?.tglCoverDokumentasi || getTodayIndonesian(),
  };

  const fin = useMemo(
    () => hitungKeuangan(targetUnits.length, vendor, printConfig.taxMode),
    [targetUnits.length, vendor, printConfig.taxMode]
  );

  const desaNames = Array.from(new Set(targetUnits.map((u) => u.desa).filter(Boolean))).join(', ') || 'Marapokot';
  const kecNames = Array.from(new Set(targetUnits.map((u) => u.kecamatan).filter(Boolean))).join(', ') || 'Aesesa';
  const fullLokasi = `Desa ${desaNames}, Kec. ${kecNames}, ${vendor?.kabupaten || 'Kabupaten Nagekeo'}, ${
    vendor?.provinsi || 'Provinsi Nusa Tenggara Timur'
  }`;

  const showInvoice = printConfig.docType === 'FULL_PACKAGE' || printConfig.docType === 'INVOICE';
  const showSpp = printConfig.docType === 'FULL_PACKAGE' || printConfig.docType === 'SPP';
  const showSps = printConfig.docType === 'FULL_PACKAGE' || printConfig.docType === 'SPS';
  const showPemeriksaan = printConfig.docType === 'FULL_PACKAGE' || printConfig.docType === 'PEMERIKSAAN';
  const showBnba = printConfig.docType === 'FULL_PACKAGE' || printConfig.docType === 'BNBA_LIST';
  const showDocs = printConfig.docType === 'FULL_PACKAGE' || printConfig.docType === 'DOKUMENTASI';
  const showDenah = printConfig.docType === 'DENAH_ONLY';

  const renderKopSurat = () => (
    <div className="border-b-4 border-double border-slate-900 pb-3 mb-5 flex items-center justify-between gap-4">
      <div className="w-16 h-16 flex items-center justify-center shrink-0">
        {vendor?.logoUrl ? (
          <img
            src={vendor.logoUrl}
            alt={vendor.nama}
            referrerPolicy="no-referrer"
            className="max-h-16 max-w-16 object-contain"
          />
        ) : null}
      </div>
      <div className="text-center flex-1">
        <div className="text-base font-extrabold tracking-wide uppercase text-slate-900">{vendor?.nama}</div>
        <div className="text-xs font-bold tracking-widest uppercase text-slate-700">{vendor?.subJudul}</div>
        <div className="text-[9pt] text-slate-600 mt-0.5">{vendor?.alamat}</div>
        {vendor?.telepon && <div className="text-[8.5pt] text-slate-600">Telp/WA: {vendor.telepon}</div>}
      </div>
      <div className="w-16 h-16 flex items-center justify-center shrink-0">
        <img src="/assets/logo-bnpb.png" alt="Logo BNPB" className="max-h-14 max-w-14 object-contain" />
      </div>
    </div>
  );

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
              Format A4 siap cetak untuk Invoice/Kuitansi, SPP, SPS, Lampiran BNBA, dan Dokumentasi 12 Foto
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
              <option value="DOKUMENTASI">Laporan Progres &amp; 12 Foto</option>
              <option value="INVOICE">Invoice / Kuitansi Tagihan</option>
              <option value="SPP">Surat Permohonan Pembayaran (SPP)</option>
              <option value="SPS">Surat Pemberitahuan Selesai (SPS)</option>
              <option value="PEMERIKSAAN">Permohonan Pemeriksaan</option>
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
      </div>

      {/* Print Preview Sheets */}
      <div className="print-only-container">
        {targetUnits.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-sm text-slate-500">
            Tidak ada unit yang dipilih untuk dicetak. Pilih Batch, Desa, atau Unit BNBA di panel atas.
          </div>
        ) : (
          <>
            {/* 1. INVOICE / KUITANSI */}
            {showInvoice && (
              <div className="print-sheet">
                {renderKopSurat()}
                <div className="text-center mb-5">
                  <div className="text-base font-bold underline uppercase">KUITANSI / INVOICE TAGIHAN</div>
                  <div className="text-xs font-mono mt-0.5">Nomor: {meta.noInvoice}</div>
                </div>

                <table className="w-full text-[10pt] mb-4 border-collapse">
                  <tbody>
                    <tr>
                      <td className="py-1 w-44 align-top font-semibold">Sudah Terima Dari</td>
                      <td className="py-1 w-4 align-top">:</td>
                      <td className="py-1 font-bold">
                        {settings.kepadaYth} ({settings.cqPejabat})
                      </td>
                    </tr>
                    <tr>
                      <td className="py-1 align-top font-semibold">Banyaknya Uang</td>
                      <td className="py-1 align-top">:</td>
                      <td className="py-1 italic font-semibold bg-slate-100 px-2">
                        === {fin.terbilangNetto} ===
                      </td>
                    </tr>
                    <tr>
                      <td className="py-1 align-top font-semibold">Untuk Pembayaran</td>
                      <td className="py-1 align-top">:</td>
                      <td className="py-1">
                        {settings.namaPaketDefault} sebanyak <strong>{fin.qty} ({fin.terbilangQty}) Unit</strong>{' '}
                        berlokasi di {fullLokasi}.
                      </td>
                    </tr>
                  </tbody>
                </table>

                <table className="w-full border-collapse border border-slate-900 text-[9.5pt] mb-5">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-900 py-2 px-3 text-left">Uraian Rincian Tagihan</th>
                      <th className="border border-slate-900 py-2 px-3 text-center w-24">Volume</th>
                      <th className="border border-slate-900 py-2 px-3 text-right w-36">Harga Satuan</th>
                      <th className="border border-slate-900 py-2 px-3 text-right w-40">Jumlah (Rp)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-slate-900 py-2 px-3">
                        Pembangunan Huntara Type Single/Insitu (100% Selesai)
                      </td>
                      <td className="border border-slate-900 py-2 px-3 text-center font-mono tabular-nums">
                        {fin.qty} Unit
                      </td>
                      <td className="border border-slate-900 py-2 px-3 text-right font-mono tabular-nums">
                        {formatNumberDot(fin.hargaSatuan)}
                      </td>
                      <td className="border border-slate-900 py-2 px-3 text-right font-mono font-bold tabular-nums">
                        {formatNumberDot(fin.totalBruto)}
                      </td>
                    </tr>
                    {printConfig.showInvoiceTaxNumbers && (
                      <>
                        <tr>
                          <td colSpan={3} className="border border-slate-900 py-1.5 px-3 text-right">
                            Dasar Pengenaan Pajak (DPP)
                          </td>
                          <td className="border border-slate-900 py-1.5 px-3 text-right font-mono tabular-nums">
                            {formatNumberDot(fin.dpp)}
                          </td>
                        </tr>
                        <tr>
                          <td colSpan={3} className="border border-slate-900 py-1.5 px-3 text-right">
                            Potongan PPN ({fin.ppnPersen}%)
                          </td>
                          <td className="border border-slate-900 py-1.5 px-3 text-right font-mono tabular-nums">
                            ({formatNumberDot(fin.ppn)})
                          </td>
                        </tr>
                        <tr>
                          <td colSpan={3} className="border border-slate-900 py-1.5 px-3 text-right">
                            Potongan PPh Final ({fin.pphPersen}%)
                          </td>
                          <td className="border border-slate-900 py-1.5 px-3 text-right font-mono tabular-nums">
                            ({formatNumberDot(fin.pph)})
                          </td>
                        </tr>
                      </>
                    )}
                    <tr className="bg-slate-100 font-bold">
                      <td colSpan={3} className="border border-slate-900 py-2 px-3 text-right">
                        JUMLAH YANG DITERIMA (NETTO)
                      </td>
                      <td className="border border-slate-900 py-2 px-3 text-right font-mono tabular-nums">
                        {formatRupiah(fin.netto)}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <div className="border border-slate-400 p-3 text-[9.5pt] mb-4">
                  <div className="font-bold">Transfer Pembayaran ke Rekening:</div>
                  <div>
                    Bank: <strong>{vendor?.namaBank}</strong> · No. Rekening:{' '}
                    <strong className="font-mono">{vendor?.noRekening}</strong> · a.n.{' '}
                    <strong>{vendor?.atasNamaRekening}</strong>
                  </div>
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
                  <div>{settings.satkeruraian}</div>
                  <div>di — {settings.alamatTujuanSurat}</div>
                </div>

                <div className="space-y-3 text-[10pt] text-justify leading-relaxed">
                  <p>Dengan hormat,</p>
                  <p>
                    Sehubungan dengan telah selesainya pelaksanaan fisik 100% {settings.namaPaketDefault} sebanyak{' '}
                    <strong>{fin.qty} ({fin.terbilangQty}) Unit</strong> yang berlokasi di {fullLokasi}, bersama ini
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

            {/* 3. SPS & PERMOHONAN PEMERIKSAAN */}
            {(showSps || showPemeriksaan) && (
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
                        <td>Perihal</td>
                        <td>:</td>
                        <td className="font-bold">
                          {showPemeriksaan && !showSps
                            ? 'Permohonan Pemeriksaan Hasil Pekerjaan Huntara'
                            : 'Surat Pemberitahuan Selesai Pekerjaan (100%)'}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                  <div>
                    {vendor?.kotaTtd}, {meta.tglSps}
                  </div>
                </div>
                <div className="mb-5 text-[10pt]">
                  <div>Kepada Yth. {settings.kepadaYth}</div>
                  <div className="font-bold">{settings.cqPejabat}</div>
                  <div>di — {settings.alamatTujuanSurat}</div>
                </div>
                <div className="space-y-3 text-[10pt] text-justify leading-relaxed">
                  <p>Dengan hormat,</p>
                  <p>
                    Dengan ini kami beritahukan bahwa {settings.namaPaketDefault} sebanyak{' '}
                    <strong>{fin.qty} ({fin.terbilangQty}) Unit</strong> yang berlokasi di {fullLokasi} telah selesai
                    dikerjakan 100% sesuai spesifikasi teknis dan Rencana Anggaran Biaya (RAB).
                  </p>
                  <p>
                    Sehubungan dengan hal tersebut, kami memohon kepada Tim Teknis / PPK BNPB untuk dapat melakukan
                    pemeriksaan lapangan serta serah terima hasil pekerjaan sesuai daftar BNBA terlampir.
                  </p>
                </div>
                {renderTtdBlock('right')}
              </div>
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
                      <th className="border border-slate-900 py-1.5 px-2 w-10">No</th>
                      <th className="border border-slate-900 py-1.5 px-2 w-16">BNBA</th>
                      <th className="border border-slate-900 py-1.5 px-2 text-left">Nama Penerima</th>
                      <th className="border border-slate-900 py-1.5 px-2 text-left">Desa / RT</th>
                      <th className="border border-slate-900 py-1.5 px-2 text-center w-20">Progres</th>
                      <th className="border border-slate-900 py-1.5 px-2 text-left">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {targetUnits.map((u, idx) => (
                      <tr key={u.id}>
                        <td className="border border-slate-900 py-1 px-2 text-center font-mono">{idx + 1}</td>
                        <td className="border border-slate-900 py-1 px-2 text-center font-mono">#{u.noBnba}</td>
                        <td className="border border-slate-900 py-1 px-2 font-semibold">{u.nama}</td>
                        <td className="border border-slate-900 py-1 px-2">
                          Desa {u.desa}, RT {u.rt || '-'}
                        </td>
                        <td className="border border-slate-900 py-1 px-2 text-center font-mono font-bold">
                          {u.progres}%
                        </td>
                        <td className="border border-slate-900 py-1 px-2 text-[8pt]">
                          {u.perubahanDenah ? u.keteranganDenah || 'Perubahan Denah' : 'Sesuai Standar'}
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

                  {/* Page 2: Dokumentasi Foto 0%, 50%, 100% (Depan, Samping, Dalam, MCK) */}
                  <div className="print-sheet">
                    <div className="text-sm font-bold uppercase border-b border-slate-800 pb-2 mb-3 flex justify-between">
                      <span>DOKUMENTASI FOTO PROGRES — #{u.noBnba} {u.nama}</span>
                      <span className="font-mono text-xs">Desa {u.desa}, Kec. {u.kecamatan}</span>
                    </div>

                    <table className="w-full border-collapse border border-slate-700 text-[8.5pt]">
                      <thead>
                        <tr className="bg-slate-100">
                          <th className="border border-slate-700 py-1.5 px-2 w-24">Sudut</th>
                          <th className="border border-slate-700 py-1.5 px-2">Progres 0%</th>
                          <th className="border border-slate-700 py-1.5 px-2">Progres 50%</th>
                          <th className="border border-slate-700 py-1.5 px-2">Progres 100%</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[
                          { label: 'Tampak Depan', k0: u.foto0, k50: u.foto50, k100: u.foto100_1 },
                          {
                            label: 'Tampak Samping',
                            k0: u.foto0_samping || u.foto0,
                            k50: u.foto50_samping || u.foto50,
                            k100: u.foto100_samping || u.foto100_1,
                          },
                          {
                            label: 'Bagian Dalam',
                            k0: u.foto0_dalam || u.foto0,
                            k50: u.foto50_dalam || u.foto50,
                            k100: u.foto100_2,
                          },
                          {
                            label: 'MCK / Sanitasi',
                            k0: u.foto0_mck || u.foto0,
                            k50: u.foto50_mck || u.foto50,
                            k100: u.foto100_3,
                          },
                        ].map((row) => (
                          <tr key={row.label}>
                            <td className="border border-slate-700 p-2 font-semibold bg-slate-50">{row.label}</td>
                            {[row.k0, row.k50, row.k100].map((src, idx) => (
                              <td key={idx} className="border border-slate-700 p-1.5 text-center align-middle">
                                {src ? (
                                  <img
                                    src={src}
                                    alt={`${row.label} ${u.nama}`}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-36 object-cover rounded"
                                  />
                                ) : (
                                  <div className="h-36 flex items-center justify-center bg-slate-50 text-slate-400 text-[8pt]">
                                    Belum ada foto
                                  </div>
                                )}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </React.Fragment>
              ))}

            {/* 6. SURAT PERNYATAAN DENAH */}
            {showDenah &&
              targetUnits.map((u) => (
                <div key={u.id} className="print-sheet">
                  {renderKopSurat()}
                  <div className="text-center font-bold underline text-sm uppercase mb-5">
                    SURAT PERNYATAAN PERUBAHAN DENAH HUNTARA
                  </div>
                  <p className="text-[10pt] mb-3">Saya yang bertanda tangan di bawah ini:</p>
                  <table className="text-[10pt] mb-4">
                    <tbody>
                      <tr>
                        <td className="w-40 py-1">Nama Penerima</td>
                        <td className="w-4">:</td>
                        <td className="font-bold">{u.nama}</td>
                      </tr>
                      <tr>
                        <td className="py-1">No. BNBA / Unit</td>
                        <td>:</td>
                        <td className="font-mono">
                          #{u.noBnba} ({u.id})
                        </td>
                      </tr>
                      <tr>
                        <td className="py-1">Alamat</td>
                        <td>:</td>
                        <td>
                          RT {u.rt || '-'}, Desa {u.desa}, Kec. {u.kecamatan}, {u.kabupaten}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                  <p className="text-[10pt] leading-relaxed text-justify mb-4">
                    Menyatakan bahwa pada pembangunan Hunian Sementara (HUNTARA) milik saya terdapat penyesuaian/perubahan
                    tata letak denah sesuai permintaan keluarga sebagai berikut:{' '}
                    <strong>{u.keteranganDenah || 'Penyesuaian posisi sanitasi/dapur sesuai kondisi lahan'}</strong>.
                  </p>
                  <p className="text-[10pt] leading-relaxed text-justify">
                    Demikian surat pernyataan ini dibuat dengan penuh kesadaran tanpa paksaan dari pihak manapun.
                  </p>
                  <div className="mt-12 flex justify-between text-[10pt]">
                    <div className="text-center w-56">
                      <div>Mengetahui,</div>
                      <div className="font-bold">Pelaksana ({vendor?.nama})</div>
                      <div className="h-16" />
                      <div className="font-bold underline">{vendor?.direktur}</div>
                    </div>
                    <div className="text-center w-56">
                      <div>
                        {u.desa}, {meta.tglCover}
                      </div>
                      <div className="font-bold">Pemilik / Penerima Manfaat</div>
                      <div className="h-16" />
                      <div className="font-bold underline">{u.nama}</div>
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
