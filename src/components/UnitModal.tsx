import React, { useState } from 'react';
import { MapPin, Save, X } from 'lucide-react';
import { AppSettings, Unit, Vendor } from '../types/huntara';
import { getBrowserGpsString } from '../utils/watermark';

interface UnitModalProps {
  unit: Unit | null;
  vendors: Vendor[];
  defaultVendorId: string;
  settings: AppSettings;
  nextBnbaNumber: number;
  onClose: () => void;
  onSave: (savedUnit: Unit, isNew: boolean, syncToSheet: boolean) => Promise<void>;
}

export const UnitModal: React.FC<UnitModalProps> = ({
  unit,
  vendors,
  defaultVendorId,
  settings,
  nextBnbaNumber,
  onClose,
  onSave,
}) => {
  const isNew = !unit;
  const fallbackVendor = vendors.find((v) => v.id === defaultVendorId) || vendors[0];

  const [form, setForm] = useState<Unit>(
    unit || {
      id: `unit-${Date.now().toString(36)}`,
      vendorId: fallbackVendor?.id || 'vendor-emka-utama',
      noBnba: nextBnbaNumber,
      noInsitu: String(nextBnbaNumber).padStart(2, '0'),
      nama: '',
      nik: '',
      noKk: '',
      rt: '001',
      desa: 'Marapokot',
      kecamatan: 'Aesesa',
      kabupaten: fallbackVendor?.kabupaten || 'Kabupaten Nagekeo',
      provinsi: fallbackVendor?.provinsi || 'Nusa Tenggara Timur',
      noHp: '',
      koordinatGps: '',
      progres: 0,
      check0: true,
      check50: [false, false, false, false],
      check100: [false, false, false, false, false, false],
      foto0: '',
      foto50: '',
      foto100_1: '',
      foto100_2: '',
      foto100_3: '',
      perubahanDenah: false,
      keteranganDenah: '',
      alasanPerubahan: '',
      batal: false,
      alasanBatal: '',
      statusTagihan: 'BELUM_DITAGIHKAN',
    }
  );
  const [syncToSheet, setSyncToSheet] = useState(true);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nama.trim()) return;
    setSaving(true);
    try {
      await onSave(form, isNew, syncToSheet);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleFetchGps = async () => {
    try {
      const gps = await getBrowserGpsString();
      setForm((prev) => ({ ...prev, koordinatGps: gps }));
    } catch {
      // ignore silently
    }
  };

  const toggleCheck50 = (idx: number) => {
    const arr = [...(form.check50 || [false, false, false, false])];
    arr[idx] = !arr[idx];
    const all50 = arr.every(Boolean);
    setForm((prev) => ({
      ...prev,
      check50: arr,
      progres: all50 && prev.progres < 50 ? 50 : prev.progres,
    }));
  };

  const toggleCheck100 = (idx: number) => {
    const arr = [...(form.check100 || [false, false, false, false, false, false])];
    arr[idx] = !arr[idx];
    const all100 = arr.every(Boolean);
    setForm((prev) => ({
      ...prev,
      check100: arr,
      progres: all100 ? 100 : prev.progres,
    }));
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl"
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {isNew ? 'Tambah Penerima Manfaat BNBA Baru' : `Edit Unit #${form.noBnba} — ${form.nama}`}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">ID Unit: {form.id}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">ID Unit (Kunci Google Sheet)</label>
              <input
                type="text"
                required
                disabled={!isNew}
                value={form.id}
                onChange={(e) => setForm({ ...form, id: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg disabled:opacity-70"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nomor BNBA</label>
              <input
                type="number"
                required
                value={form.noBnba}
                onChange={(e) => setForm({ ...form, noBnba: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nomor Insitu / Blok</label>
              <input
                type="text"
                value={form.noInsitu}
                onChange={(e) => setForm({ ...form, noInsitu: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Penerima Manfaat *</label>
              <input
                type="text"
                required
                value={form.nama}
                onChange={(e) => setForm({ ...form, nama: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kontraktor Pelaksana</label>
              <select
                value={form.vendorId}
                onChange={(e) => setForm({ ...form, vendorId: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
              >
                {vendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.nama}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">NIK</label>
              <input
                type="text"
                value={form.nik}
                onChange={(e) => setForm({ ...form, nik: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">No. KK</label>
              <input
                type="text"
                value={form.noKk}
                onChange={(e) => setForm({ ...form, noKk: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">RT</label>
              <input
                type="text"
                value={form.rt}
                onChange={(e) => setForm({ ...form, rt: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Desa / Kelurahan</label>
              <input
                type="text"
                value={form.desa}
                onChange={(e) => setForm({ ...form, desa: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kecamatan</label>
              <input
                type="text"
                value={form.kecamatan}
                onChange={(e) => setForm({ ...form, kecamatan: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Progres Fisik (%)</label>
              <select
                value={form.progres}
                onChange={(e) => setForm({ ...form, progres: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm font-mono font-semibold bg-white border border-slate-200 rounded-lg"
              >
                <option value={0}>0% (Awal)</option>
                <option value={50}>50% (Struktur)</option>
                <option value={100}>100% (Selesai)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Koordinat GPS Lokasi</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={form.koordinatGps || ''}
                onChange={(e) => setForm({ ...form, koordinatGps: e.target.value })}
                placeholder={`8°40'12.4"S 121°19'38.1"E`}
                className="flex-1 px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg"
              />
              <button
                type="button"
                onClick={handleFetchGps}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Ambil GPS</span>
              </button>
            </div>
          </div>

          {/* Checklists */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-xl">
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-800">Checklist Tahap 50%</div>
              {(settings.pekerjaan50 || []).map((label, idx) => (
                <label key={idx} className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(form.check50?.[idx])}
                    onChange={() => toggleCheck50(idx)}
                    className="mt-0.5 rounded border-slate-300 text-orange-600"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-800">Checklist Tahap 100%</div>
              {(settings.pekerjaan100 || []).map((label, idx) => (
                <label key={idx} className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(form.check100?.[idx])}
                    onChange={() => toggleCheck100(idx)}
                    className="mt-0.5 rounded border-slate-300 text-emerald-600"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Denah & Batal */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 border border-slate-200 rounded-xl space-y-2">
              <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.perubahanDenah)}
                  onChange={(e) => setForm({ ...form, perubahanDenah: e.target.checked })}
                  className="rounded border-slate-300 text-orange-600"
                />
                <span>Ada Perubahan Denah / Permintaan Pemilik</span>
              </label>
              <textarea
                rows={2}
                value={form.keteranganDenah || ''}
                onChange={(e) => setForm({ ...form, keteranganDenah: e.target.value })}
                placeholder="Contoh: Pemilik rumah ingin membangun closet di luar huntara..."
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>

            <div className="p-4 border border-slate-200 rounded-xl space-y-2">
              <label className="flex items-center gap-2 text-xs font-bold text-red-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.batal)}
                  onChange={(e) => setForm({ ...form, batal: e.target.checked })}
                  className="rounded border-slate-300 text-red-600"
                />
                <span>Tandai Unit Dibatalkan (Tidak Dibangun)</span>
              </label>
              <textarea
                rows={2}
                value={form.alasanBatal || ''}
                onChange={(e) => setForm({ ...form, alasanBatal: e.target.value })}
                placeholder="Alasan pembatalan jika unit batal..."
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>
          </div>
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={syncToSheet}
              onChange={(e) => setSyncToSheet(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600"
            />
            <span>Sekaligus sinkronkan ke Google Spreadsheet</span>
          </label>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-orange-600 rounded-lg hover:bg-orange-700 cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Menyimpan...' : 'Simpan Data Unit'}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
