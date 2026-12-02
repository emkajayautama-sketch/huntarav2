import { Vendor } from '../types/huntara';

export function getTodayIndonesian(): string {
  const bulan = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];
  const d = new Date();
  return `${d.getDate()} ${bulan[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatDateToIndo(dateStr: string): string {
  if (!dateStr) return '';
  const parts = String(dateStr).split('-');
  if (parts.length === 3) {
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10) - 1;
    const d = parseInt(parts[2], 10);
    const bulan = [
      'Januari',
      'Februari',
      'Maret',
      'April',
      'Mei',
      'Juni',
      'Juli',
      'Agustus',
      'September',
      'Oktober',
      'November',
      'Desember',
    ];
    if (!isNaN(y) && !isNaN(m) && !isNaN(d) && bulan[m]) {
      return `${d} ${bulan[m]} ${y}`;
    }
  }
  return String(dateStr);
}

export function generateAutoKuitansiNo(vendor?: Partial<Vendor> | null, seqNum = 1): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yy = String(d.getFullYear()).slice(-2);
  const code = (vendor?.kodeSurat || 'EMKA').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  const seq = String(seqNum).padStart(4, '0');
  return `${code}${seq}${mm}${yy}`;
}

export function formatNumber(num: number): string {
  const n = Math.round(Number(num) || 0);
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function formatNumberDot(num: number): string {
  const n = Math.round(Number(num) || 0);
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function formatRupiah(num: number): string {
  return `Rp ${formatNumberDot(num)}`;
}

export function toTitleCase(str: string): string {
  if (!str) return '';
  const romanNumerals = new Set(['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']);
  const keepUpper = new Set(['RT', 'RW', 'KK', 'NIK', 'BNPB', 'SPK', 'SPP', 'SPS', 'BNBA', 'DSP', 'DTH', 'PPN', 'PPH']);
  return String(str).replace(/[A-Za-zÀ-ÿ0-9]+/g, (match) => {
    const upper = match.toUpperCase();
    if (romanNumerals.has(upper)) return upper;
    if (keepUpper.has(upper)) return upper;
    return match.charAt(0).toUpperCase() + match.slice(1).toLowerCase();
  });
}

function terbilangDasar(n: number): string {
  n = Math.floor(Math.abs(n));
  const angka = [
    '',
    'Satu',
    'Dua',
    'Tiga',
    'Empat',
    'Lima',
    'Enam',
    'Tujuh',
    'Delapan',
    'Sembilan',
    'Sepuluh',
    'Sebelas',
  ];
  if (n < 12) return angka[n];
  if (n < 20) return `${terbilangDasar(n - 10)} Belas`;
  if (n < 100) {
    return `${terbilangDasar(Math.floor(n / 10))} Puluh${n % 10 !== 0 ? ` ${terbilangDasar(n % 10)}` : ''}`;
  }
  if (n < 200) {
    return `Seratus${n - 100 !== 0 ? ` ${terbilangDasar(n - 100)}` : ''}`;
  }
  if (n < 1000) {
    return `${terbilangDasar(Math.floor(n / 100))} Ratus${n % 100 !== 0 ? ` ${terbilangDasar(n % 100)}` : ''}`;
  }
  if (n < 2000) {
    return `Seribu${n - 1000 !== 0 ? ` ${terbilangDasar(n - 1000)}` : ''}`;
  }
  if (n < 1000000) {
    return `${terbilangDasar(Math.floor(n / 1000))} Ribu${n % 1000 !== 0 ? ` ${terbilangDasar(n % 1000)}` : ''}`;
  }
  if (n < 1000000000) {
    return `${terbilangDasar(Math.floor(n / 1000000))} Juta${n % 1000000 !== 0 ? ` ${terbilangDasar(n % 1000000)}` : ''}`;
  }
  if (n < 1000000000000) {
    return `${terbilangDasar(Math.floor(n / 1000000000))} Miliar${
      n % 1000000000 !== 0 ? ` ${terbilangDasar(n % 1000000000)}` : ''
    }`;
  }
  return `${terbilangDasar(Math.floor(n / 1000000000000))} Triliun${
    n % 1000000000000 !== 0 ? ` ${terbilangDasar(n % 1000000000000)}` : ''
  }`;
}

export function terbilangAngka(n: number): string {
  if (!n || Number(n) === 0) return 'Nol';
  return terbilangDasar(n).replace(/\s+/g, ' ').trim();
}

export function terbilangRupiah(n: number): string {
  return `${terbilangAngka(n)} Rupiah`;
}

export interface FinancialBreakdown {
  qty: number;
  hargaSatuan: number;
  ppnPersen: number;
  pphPersen: number;
  totalBruto: number;
  dpp: number;
  ppn: number;
  pph: number;
  totalPotongan: number;
  netto: number;
  terbilangBruto: string;
  terbilangNetto: string;
  terbilangQty: string;
}

export function hitungKeuangan(
  jumlahUnit: number,
  vendor?: Partial<Vendor> | null,
  taxMode: 'DPP' | 'DIRECT' = 'DPP'
): FinancialBreakdown {
  const qty = Number(jumlahUnit) || 0;
  const hargaSatuan = Number(vendor?.hargaSatuan) || 33998000;
  const ppnPersen = Number(vendor?.ppnPersen ?? 11);
  const pphPersen = Number(vendor?.pphPersen ?? 1.5);

  const totalBruto = qty * hargaSatuan;
  const dpp = taxMode === 'DIRECT' ? totalBruto : totalBruto * (100 / (100 + ppnPersen));
  const ppnExact = dpp * (ppnPersen / 100);
  const pphExact = dpp * (pphPersen / 100);
  const ppn = Math.round(ppnExact);
  const pph = Math.round(pphExact);
  const netto = Math.round(totalBruto - ppnExact - pphExact);

  return {
    qty,
    hargaSatuan,
    ppnPersen,
    pphPersen,
    totalBruto,
    dpp,
    ppn,
    pph,
    totalPotongan: ppn + pph,
    netto,
    terbilangBruto: terbilangRupiah(totalBruto),
    terbilangNetto: terbilangRupiah(netto),
    terbilangQty: terbilangAngka(qty),
  };
}

export function normalizeDriveImageUrl(rawUrl: unknown): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const val = rawUrl.trim();
  if (!val || val === 'Lihat Foto') return '';
  if (val.startsWith('data:image/') || val.startsWith('/uploads/') || val.startsWith('/assets/')) {
    return val;
  }
  const driveMatch = val.match(/\/d\/([a-zA-Z0-9_-]+)/) || val.match(/id=([a-zA-Z0-9_-]+)/);
  if (driveMatch && driveMatch[1]) {
    return `https://lh3.googleusercontent.com/d/${driveMatch[1]}`;
  }
  return val;
}

export function extractDriveFolderId(input: string): string {
  const trimmed = (input || '').trim();
  if (!trimmed) return '';
  const match = trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/) || trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (match && match[1]) return match[1];
  return trimmed;
}

export function extractSpreadsheetId(input: string): string {
  const trimmed = (input || '').trim();
  if (!trimmed) return '';
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if (match && match[1]) return match[1];
  return trimmed;
}

export const DEFAULT_WEBHOOK_URL =
  'https://script.google.com/macros/s/AKfycbw38lMkKGRhGpacS4YajfETX56nZcte4oGBR7xBOV-DIW1BjLzV6Xlb58N4wQxnX3d1/exec';
export const DEFAULT_SPREADSHEET_URL =
  'https://docs.google.com/spreadsheets/d/1DvFQ0Sgr3q9FJIgiMzIE8iUwMJvaGCKiQP799OJyNOk/edit';
export const DEFAULT_DRIVE_FOLDER_ID = '1wSk1Z2u4vO2JJSRq8rpw4YHuKp2SW52u';

export function parseSheetProgressPercent(raw: unknown): number | null {
  if (raw === undefined || raw === null || raw === '') return null;
  if (typeof raw === 'number') {
    if (isNaN(raw)) return null;
    if (raw > 0 && raw <= 1) return Math.round(raw * 100);
    return Math.round(raw);
  }
  const str = String(raw).trim();
  if (!str) return null;
  const hasPct = str.includes('%');
  const num = parseFloat(str.replace('%', '').replace(',', '.'));
  if (isNaN(num)) return null;
  if (!hasPct && num > 0 && num <= 1) return Math.round(num * 100);
  return Math.round(num);
}

export const GOOGLE_APPS_SCRIPT_CODE = `/**
 * ==============================================================================
 * SISTEM INFORMASI MANAJEMEN HUNTARA BNPB - PROV. NTT
 * SCRIPT JEMBATAN WEBHOOK (GOOGLE APPS SCRIPT)
 * TARGET FOLDER DRIVE: https://drive.google.com/drive/folders/1wSk1Z2u4vO2JJSRq8rpw4YHuKp2SW52u
 * TANPA LOGIN GOOGLE / TANPA FIREBASE / TANPA GOOGLE CLOUD CONSOLE
 * ==============================================================================
 */

const MAIN_FOLDER_ID = "1wSk1Z2u4vO2JJSRq8rpw4YHuKp2SW52u";
const MAIN_FOLDER_NAME = "DOKUMENTASI_SIM_HUNTARA_BNPB_NTT";
const SHEET_NAME = "DATABASE_SIM_HUNTARA_NTT";

function getTargetRootFolder(overrideFolderId) {
  const folderId = overrideFolderId || MAIN_FOLDER_ID;
  try {
    if (folderId) {
      return DriveApp.getFolderById(folderId);
    }
  } catch (e) {}
  return getOrCreateFolder(DriveApp.getRootFolder(), MAIN_FOLDER_NAME);
}

function findColumnIndex(headers, possibleNames) {
  for (var i = 0; i < headers.length; i++) {
    var h = String(headers[i] || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
    for (var j = 0; j < possibleNames.length; j++) {
      var p = String(possibleNames[j] || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
      if (h === p) return i;
    }
  }
  return -1;
}

function doGet(e) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAME) || ss.getSheets()[0];
    const data = sheet.getDataRange().getValues();
    if (data.length === 0) {
      return ContentService.createTextOutput(JSON.stringify({ status: "success", total: 0, data: [] })).setMimeType(ContentService.MimeType.JSON);
    }
    const headers = data[0];
    const rows = [];

    const formulas = sheet.getDataRange().getFormulas();
    for (let i = 1; i < data.length; i++) {
      const row = {};
      for (let j = 0; j < headers.length; j++) {
        let val = data[i][j];
        const form = formulas[i] ? formulas[i][j] : "";
        if (form && typeof form === "string" && form.startsWith("=")) {
          const matchLink = form.match(/(https?:\\/\\/[^"';\\s)]+)/i);
          if (matchLink && matchLink[1]) {
            val = matchLink[1];
          }
        }
        row[headers[j]] = val;
      }
      rows.push(row);
    }

    return ContentService.createTextOutput(JSON.stringify({
      status: "success",
      spreadsheetUrl: ss.getUrl(),
      spreadsheetName: ss.getName(),
      total: rows.length,
      data: rows
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      status: "error",
      message: err.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

function doPost(e) {
  try {
    let payload;
    if (e.postData && e.postData.contents) {
      payload = JSON.parse(e.postData.contents);
    } else {
      payload = e.parameter;
    }

    const action = payload.action || "upload_photo";
    if (action === "upload_photo") {
      return handlePhotoUpload(payload);
    } else if (action === "sync_unit") {
      return handleUnitSync(payload);
    }

    return ContentService.createTextOutput(JSON.stringify({
      status: "error",
      message: "Action tidak dikenal"
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      status: "error",
      message: err.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

function handlePhotoUpload(payload) {
  const { unitId, slotKey, dataUrl, recipientName, desa, progressPercent, targetFolderId } = payload;
  if (!dataUrl) throw new Error("Data foto (dataUrl) kosong");

  const mainFolder = getTargetRootFolder(targetFolderId);
  const folderDesa = getOrCreateFolder(mainFolder, desa || "Umum");
  const folderUnit = getOrCreateFolder(
    folderDesa,
    unitId + "_" + String(recipientName || "Unit").replace(/[^a-zA-Z0-9 ]/g, "")
  );

  const match = dataUrl.match(/^data:image\\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!match) throw new Error("Format gambar Base64 tidak valid");

  const rawType = match[1].toLowerCase();
  const ext = rawType === "jpeg" ? "jpg" : rawType;
  const mimeType = ext === "jpg" ? "image/jpeg" : "image/" + ext;
  const decodedBlob = Utilities.newBlob(Utilities.base64Decode(match[2]), mimeType);

  const labelSlot = getSlotLabel(slotKey);
  const fileName = unitId + "_" + labelSlot + "_" + Utilities.formatDate(new Date(), "Asia/Makassar", "yyyyMMdd_HHmmss") + "." + ext;
  decodedBlob.setName(fileName);

  const file = folderUnit.createFile(decodedBlob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  const fileUrl = file.getUrl();
  const directThumbnailUrl = "https://lh3.googleusercontent.com/d/" + file.getId();
  const folderUrl = folderUnit.getUrl();

  const sheetUrl = updateSpreadsheetWithPhoto(unitId, slotKey, fileUrl, directThumbnailUrl, progressPercent, folderUrl);

  return ContentService.createTextOutput(JSON.stringify({
    status: "success",
    message: "Foto berhasil disimpan ke Google Drive & link masuk ke Spreadsheet!",
    fileUrl: fileUrl,
    directThumbnailUrl: directThumbnailUrl,
    folderUrl: folderUrl,
    spreadsheetUrl: sheetUrl,
    unitId: unitId,
    slotKey: slotKey
  })).setMimeType(ContentService.MimeType.JSON);
}

function updateSpreadsheetWithPhoto(unitId, slotKey, fileUrl, directThumbnailUrl, progressPercent, folderUrl) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAME) || ss.getSheets()[0];
  const data = sheet.getDataRange().getValues();
  if (data.length === 0) return ss.getUrl();

  const headers = data[0];

  var idColIdx = findColumnIndex(headers, ["id_unit", "idunit", "id"]);
  var bnbaColIdx = findColumnIndex(headers, ["no_bnba", "nobnba", "bnba", "no"]);
  var progressColIdx = findColumnIndex(headers, ["progres_persen", "progres", "progress", "progrespersen"]);
  var dateColIdx = findColumnIndex(headers, ["tanggal_update", "tgl_update", "tanggal", "tanggalupdate"]);
  var folderColIdx = findColumnIndex(headers, ["folder_google_drive", "folder_drive", "folder", "drivedir", "foldergoogledrive"]);
  var photoColIdx = findColumnIndex(headers, getSlotHeaderAliases(slotKey));

  if (idColIdx === -1) return ss.getUrl();

  // Automatically create missing header columns in row 1 if absent
  if (folderColIdx === -1 && folderUrl) {
    folderColIdx = headers.length;
    sheet.getRange(1, folderColIdx + 1).setValue("FOLDER_GOOGLE_DRIVE");
    headers.push("FOLDER_GOOGLE_DRIVE");
  }

  if (photoColIdx === -1) {
    photoColIdx = headers.length;
    var headerName = mapSlotToHeaderName(slotKey);
    sheet.getRange(1, photoColIdx + 1).setValue(headerName);
    headers.push(headerName);
  }

  if (progressColIdx === -1 && progressPercent !== undefined) {
    progressColIdx = headers.length;
    sheet.getRange(1, progressColIdx + 1).setValue("PROGRES_PERSEN");
    headers.push("PROGRES_PERSEN");
  }

  if (dateColIdx === -1) {
    dateColIdx = headers.length;
    sheet.getRange(1, dateColIdx + 1).setValue("TANGGAL_UPDATE");
    headers.push("TANGGAL_UPDATE");
  }

  var found = false;
  var targetId = String(unitId || "").trim().toLowerCase();
  var numericTarget = parseInt(targetId.replace(/\\D/g, ""), 10);

  for (let i = 1; i < data.length; i++) {
    var rowId = String(data[i][idColIdx] || "").trim().toLowerCase();
    var rowBnba = bnbaColIdx !== -1 ? parseInt(String(data[i][bnbaColIdx] || "").replace(/\\D/g, ""), 10) : NaN;

    var matchId = rowId && (rowId === targetId || rowId === "#" + targetId || rowId === targetId.replace("unit-", "") || rowId.replace(/[^a-z0-9]/g, "") === targetId.replace(/[^a-z0-9]/g, ""));
    var matchBnba = !isNaN(numericTarget) && !isNaN(rowBnba) && rowBnba === numericTarget;
    var matchRowIndex = (i === numericTarget) || (i === numericTarget - 1);

    if (matchId || matchBnba || matchRowIndex) {
      const rowNum = i + 1;
      if (photoColIdx !== -1) {
        sheet.getRange(rowNum, photoColIdx + 1).setValue(directThumbnailUrl || fileUrl);
      }
      if (progressColIdx !== -1 && progressPercent !== undefined && progressPercent !== null) {
        sheet.getRange(rowNum, progressColIdx + 1).setValue(progressPercent + "%");
      }
      if (dateColIdx !== -1) {
        sheet.getRange(rowNum, dateColIdx + 1).setValue(Utilities.formatDate(new Date(), "Asia/Makassar", "yyyy-MM-dd HH:mm:ss"));
      }
      if (folderColIdx !== -1 && folderUrl) {
        sheet.getRange(rowNum, folderColIdx + 1).setValue(folderUrl);
      }
      found = true;
      break;
    }
  }

  if (!found && !isNaN(numericTarget) && numericTarget > 0 && numericTarget < data.length) {
    var rowNum = numericTarget + 1;
    if (photoColIdx !== -1) sheet.getRange(rowNum, photoColIdx + 1).setValue(directThumbnailUrl || fileUrl);
    if (progressColIdx !== -1 && progressPercent !== undefined) sheet.getRange(rowNum, progressColIdx + 1).setValue(progressPercent + "%");
    if (dateColIdx !== -1) sheet.getRange(rowNum, dateColIdx + 1).setValue(Utilities.formatDate(new Date(), "Asia/Makassar", "yyyy-MM-dd HH:mm:ss"));
    if (folderColIdx !== -1 && folderUrl) sheet.getRange(rowNum, folderColIdx + 1).setValue(folderUrl);
  }

  return ss.getUrl();
}

function handleUnitSync(payload) {
  const { unitId, progressPercent, statusTagihan, perubahanDenah, keteranganDenah } = payload;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAME) || ss.getSheets()[0];
  const data = sheet.getDataRange().getValues();
  if (data.length === 0) return ContentService.createTextOutput(JSON.stringify({ status: "success" })).setMimeType(ContentService.MimeType.JSON);

  const headers = data[0];

  const idColIdx = findColumnIndex(headers, ["id_unit", "idunit", "id"]);
  const progressColIdx = findColumnIndex(headers, ["progres_persen", "progres", "progress"]);
  const statusColIdx = findColumnIndex(headers, ["status_tagihan", "statustagihan", "status"]);
  const denahColIdx = findColumnIndex(headers, ["perubahan_denah", "perubahandenah"]);
  const ketDenahColIdx = findColumnIndex(headers, ["keterangan_denah", "keterangandenah"]);
  const dateColIdx = findColumnIndex(headers, ["tanggal_update", "tgl_update", "tanggal"]);

  for (let i = 1; i < data.length; i++) {
    var rowId = String(data[i][idColIdx] || "").trim().toLowerCase();
    var targetId = String(unitId || "").trim().toLowerCase();
    if (rowId === targetId || rowId === "#" + targetId || rowId === targetId.replace("unit-", "")) {
      const rowNum = i + 1;
      if (progressColIdx !== -1 && progressPercent !== undefined) sheet.getRange(rowNum, progressColIdx + 1).setValue(progressPercent + "%");
      if (statusColIdx !== -1 && statusTagihan) sheet.getRange(rowNum, statusColIdx + 1).setValue(statusTagihan);
      if (denahColIdx !== -1 && perubahanDenah !== undefined) sheet.getRange(rowNum, denahColIdx + 1).setValue(perubahanDenah ? "YA" : "TIDAK");
      if (ketDenahColIdx !== -1 && keteranganDenah) sheet.getRange(rowNum, ketDenahColIdx + 1).setValue(keteranganDenah);
      if (dateColIdx !== -1) {
        sheet.getRange(rowNum, dateColIdx + 1).setValue(Utilities.formatDate(new Date(), "Asia/Makassar", "yyyy-MM-dd HH:mm:ss"));
      }
      break;
    }
  }

  return ContentService.createTextOutput(JSON.stringify({
    status: "success",
    message: "Data unit berhasil disinkronkan ke Spreadsheet!"
  })).setMimeType(ContentService.MimeType.JSON);
}

function getOrCreateFolder(parentFolder, folderName) {
  const folders = parentFolder.getFoldersByName(folderName);
  if (folders.hasNext()) return folders.next();
  return parentFolder.createFolder(folderName);
}

function mapSlotToHeaderName(slotKey) {
  const map = {
    foto0: "FOTO_0_DEPAN", foto0_samping: "FOTO_0_SAMPING", foto0_dalam: "FOTO_0_DALAM", foto0_mck: "FOTO_0_MCK",
    foto50: "FOTO_50_DEPAN", foto50_samping: "FOTO_50_SAMPING", foto50_dalam: "FOTO_50_DALAM", foto50_mck: "FOTO_50_MCK",
    foto100_1: "FOTO_100_DEPAN", foto100_samping: "FOTO_100_SAMPING", foto100_2: "FOTO_100_DALAM", foto100_3: "FOTO_100_MCK"
  };
  return map[slotKey] || ("FOTO_" + String(slotKey).toUpperCase());
}

function getSlotLabel(slotKey) {
  const map = {
    foto0: "0_Depan", foto0_samping: "0_Samping", foto0_dalam: "0_Dalam", foto0_mck: "0_MCK",
    foto50: "50_Depan", foto50_samping: "50_Samping", foto50_dalam: "50_Dalam", foto50_mck: "50_MCK",
    foto100_1: "100_Depan", foto100_samping: "100_Samping", foto100_2: "100_Dalam", foto100_3: "100_MCK"
  };
  return map[slotKey] || slotKey;
}

function getSlotHeaderAliases(slotKey) {
  const map = {
    foto0: ["foto_0_depan", "foto0_depan", "foto0", "foto_0"],
    foto0_samping: ["foto_0_samping", "foto0_samping", "foto0samping"],
    foto0_dalam: ["foto_0_dalam", "foto0_dalam", "foto0dalam"],
    foto0_mck: ["foto_0_mck", "foto0_mck", "foto0mck"],
    foto50: ["foto_50_depan", "foto50_depan", "foto50"],
    foto50_samping: ["foto_50_samping", "foto50_samping"],
    foto50_dalam: ["foto_50_dalam", "foto50_dalam"],
    foto50_mck: ["foto_50_mck", "foto50_mck"],
    foto100_1: ["foto_100_depan", "foto100_depan", "foto100_1", "foto100depan"],
    foto100_samping: ["foto_100_samping", "foto100_samping"],
    foto100_2: ["foto_100_dalam", "foto100_dalam", "foto100_2"],
    foto100_3: ["foto_100_mck", "foto100_mck", "foto100_3"]
  };
  return map[slotKey] || [slotKey, slotKey.toLowerCase()];
}`;
