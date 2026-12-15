import * as XLSX from 'xlsx';
import type { ImportRow } from '../types';
import { getTodayWibIso, parseCoordinate } from './format';

export type SheetJenis = 'TD' | 'PD' | 'KPKT';

export interface DuplicateWarning {
  sheetName: string;
  jenis: SheetJenis;
  idPlg: string;
  count: number;
}

export interface ParsedSheetInfo {
  sheetName: string;
  jenis: SheetJenis;
  headerRowIndex: number; // 0-based
  /** true jika sheet berformat hasil Profiling Collection (header ID_PLG, tanpa kolom NO) */
  profiling: boolean;
  rowCount: number;
  skippedCount: number;
  idPlgList: string[];
}

export interface ParsedWorkbookResult {
  fileName: string;
  rows: ImportRow[];
  sheets: ParsedSheetInfo[];
  ignoredSheets: string[];
  skippedRows: number;
  withoutCoordsCount: number;
  duplicates: DuplicateWarning[];
  detectedDate: string | null;
  detectedDateSource: 'cell' | 'detail' | 'filename' | null;
  /** true jika minimal satu sheet berformat hasil Profiling Collection */
  isProfiling: boolean;
}

/** Penanda header khas file hasil Profiling Collection (sheet SO_FOTD / SO_FOPD / SO_KPKT) */
const PROFILING_MARKERS = new Set([
  'PRIORITAS',
  'PIC PELANGGAN',
  'SISA TAGIHAN',
  'KECAMATAN',
]);

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1,
  januari: 1,
  january: 1,
  feb: 2,
  februari: 2,
  february: 2,
  peb: 2,
  pebruari: 2,
  mar: 3,
  maret: 3,
  march: 3,
  apr: 4,
  april: 4,
  mei: 5,
  may: 5,
  jun: 6,
  juni: 6,
  june: 6,
  jul: 7,
  juli: 7,
  july: 7,
  agu: 8,
  agt: 8,
  agustus: 8,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  okt: 10,
  oktober: 10,
  oct: 10,
  october: 10,
  nov: 11,
  nop: 11,
  november: 11,
  nopember: 11,
  des: 12,
  desember: 12,
  dec: 12,
  december: 12,
};

export function detectSheetJenis(sheetName: string): SheetJenis | null {
  const upper = sheetName.trim().toUpperCase();
  if (upper.includes('KPKT')) return 'KPKT';
  if (upper.includes('PD')) return 'PD';
  if (upper.includes('TD')) return 'TD';
  return null;
}

export function normalizeHeaderName(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, ' ');
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function buildValidIso(year: number, month: number, day: number): string | null {
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function parseDateTextToIso(
  text: string,
  fallbackYear?: number
): string | null {
  const cleaned = text.trim();
  if (!cleaned) return null;

  // YYYY-MM-DD atau YYYY/MM/DD
  const isoMatch = cleaned.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (isoMatch) {
    return buildValidIso(
      Number(isoMatch[1]),
      Number(isoMatch[2]),
      Number(isoMatch[3])
    );
  }

  // YYYYMMDD (contoh: Laporan_Profiling_Pelanggan_Cycle01_20261125)
  const compactMatch = cleaned.match(/(?:^|[^0-9])(20\d{2})(\d{2})(\d{2})(?:[^0-9]|$)/);
  if (compactMatch) {
    const iso = buildValidIso(
      Number(compactMatch[1]),
      Number(compactMatch[2]),
      Number(compactMatch[3])
    );
    if (iso) return iso;
  }

  // dd/mm/yyyy atau dd-mm-yyyy atau dd_mm_yyyy
  const dmyMatch = cleaned.match(/\b(\d{1,2})[-/._](\d{1,2})[-/._](20\d{2})\b/);
  if (dmyMatch) {
    return buildValidIso(
      Number(dmyMatch[3]),
      Number(dmyMatch[2]),
      Number(dmyMatch[1])
    );
  }

  // dd[sep]NamaBulan[sep]yyyy (contoh: 25November_2026, 25 Nov 2026, 25-Nov-2026)
  const dayMonthYearMatch = cleaned.match(
    /(?:^|[^0-9])(\d{1,2})[\s_-]*([A-Za-z]{3,12})[\s_-]*(20\d{2})(?:[^0-9]|$)/
  );
  if (dayMonthYearMatch) {
    const monthNum = MONTH_NAME_MAP[dayMonthYearMatch[2].toLowerCase()];
    if (monthNum) {
      return buildValidIso(
        Number(dayMonthYearMatch[3]),
        monthNum,
        Number(dayMonthYearMatch[1])
      );
    }
  }

  // tgl_25_Nov atau 25_Nov (tanpa tahun -> pakai tahun WIB sekarang)
  const dayMonthOnlyMatch = cleaned.match(
    /(?:^|[^0-9])(\d{1,2})[\s_-]*([A-Za-z]{3,12})(?:[^A-Za-z0-9]|$)/
  );
  if (dayMonthOnlyMatch) {
    const monthNum = MONTH_NAME_MAP[dayMonthOnlyMatch[2].toLowerCase()];
    if (monthNum) {
      const yr = fallbackYear ?? Number(getTodayWibIso().slice(0, 4));
      return buildValidIso(yr, monthNum, Number(dayMonthOnlyMatch[1]));
    }
  }

  return null;
}

export function extractDateFromFilename(fileName: string): string | null {
  const withoutExt = fileName.replace(/\.[^.]+$/, '');
  return parseDateTextToIso(withoutExt);
}

function getCellRawText(cell: XLSX.CellObject | undefined): string {
  if (!cell) return '';
  if (cell.t === 's') {
    return String(cell.v ?? '').trim();
  }
  if (cell.t === 'n') {
    if (cell.w !== undefined && cell.w !== '') {
      return String(cell.w).trim();
    }
    return String(cell.v ?? '').trim();
  }
  if (cell.t === 'b') {
    return cell.v ? 'TRUE' : 'FALSE';
  }
  if (cell.w !== undefined && cell.w !== '') {
    return String(cell.w).trim();
  }
  return String(cell.v ?? '').trim();
}

function getCellCoordText(cell: XLSX.CellObject | undefined): string {
  if (!cell) return '';
  if (cell.t === 'n' && typeof cell.v === 'number' && Number.isFinite(cell.v)) {
    return String(cell.v);
  }
  const raw = getCellRawText(cell).replace(/\s+/g, '');
  if (!raw) return '';
  // Ganti koma desimal dengan titik (mis. -6,1723 -> -6.1723)
  return raw.replace(',', '.');
}

function getCellDateIso(cell: XLSX.CellObject | undefined): string {
  if (!cell) return '';

  // Nilai serial tanggal Excel tanpa pengaruh zona waktu
  if (cell.t === 'n' && typeof cell.v === 'number' && cell.v > 20000 && cell.v < 90000) {
    const parsed = XLSX.SSF.parse_date_code(cell.v);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      const iso = buildValidIso(parsed.y, parsed.m, parsed.d);
      if (iso) return iso;
    }
  }

  const text = getCellRawText(cell);
  if (!text) return '';

  const fromText = parseDateTextToIso(text);
  return fromText ?? text;
}

function getCellNumberString(cell: XLSX.CellObject | undefined): string {
  if (!cell) return '';
  if (cell.t === 'n' && typeof cell.v === 'number' && Number.isFinite(cell.v)) {
    return String(cell.v);
  }
  return getCellRawText(cell);
}

type ImportFieldKey = Exclude<keyof ImportRow, 'jenis'>;

export function mapHeaderToField(normalizedHeader: string): ImportFieldKey | null {
  switch (normalizedHeader) {
    case 'ID PLG':
      return 'id_plg';
    case 'CYCLE':
      return 'cycle';
    case 'NAMA':
      return 'nama';
    case 'ALAMAT':
      return 'alamat';
    case 'PIC':
    case 'PIC PELANGGAN':
      return 'pic';
    case 'KECAMATAN':
      return 'kecamatan';
    case 'SISA TAGIHAN':
      return 'sisa_tagihan';
    case 'PRIORITAS':
      return 'prioritas';
    case 'ZONA FOTD':
      return 'zona';
    case 'JML BILL':
      return 'jml_bill';
    case 'PERIODE':
      return 'periode';
    case 'SERI METER':
      return 'seri_meter';
    case 'TANGGAL PAYMENT':
      return 'tanggal_payment';
    case 'STAND METER':
      return 'stand_meter';
    case 'SEGEL DINAS/TD':
    case 'SEGEL TD/KPKT':
      return 'segel';
    case 'TANGGAL PD':
      return 'tanggal_pd';
    case 'TANGGAL PELAKSANAAN':
      return 'tanggal_pelaksanaan';
    case 'KETERANGAN':
      return 'keterangan';
    case 'PELAKSANA':
      return 'pelaksana';
    case 'LAT_Y':
    case 'LATITUDE':
    case 'LAT':
      return 'lat';
    case 'LONG_X':
    case 'LONGITUDE':
    case 'LNG':
    case 'LONG':
      return 'lng';
    default:
      return null;
  }
}

export function extractTanggalCellFromSheet(
  ws: XLSX.WorkSheet
): string | null {
  const ref = ws['!ref'];
  if (!ref) return null;
  const range = XLSX.utils.decode_range(ref);
  const maxRow = Math.min(range.e.r, 10);
  const maxCol = Math.min(range.e.c, 20);

  for (let r = range.s.r; r <= maxRow; r += 1) {
    for (let c = range.s.c; c <= maxCol; c += 1) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })] as
        | XLSX.CellObject
        | undefined;
      if (!cell) continue;
      const text = getCellRawText(cell);
      if (!text) continue;
      if (/TANGGAL/i.test(text)) {
        const dmyMatch = text.match(
          /TANGGAL\s*[:=]?\s*(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2})/i
        );
        if (dmyMatch) {
          const iso = buildValidIso(
            Number(dmyMatch[3]),
            Number(dmyMatch[2]),
            Number(dmyMatch[1])
          );
          if (iso) return iso;
        }
        const general = parseDateTextToIso(text);
        if (general) return general;
      }
    }
  }
  return null;
}

/**
 * File hasil Profiling Collection punya sheet "Detail" dengan kolom "TGL DATA"
 * (tanggal proses, format dd/mm/yyyy). Dipakai sebagai tanggal SO bila ada.
 */
function extractTglDataFromDetail(wb: XLSX.WorkBook): string | null {
  const name = wb.SheetNames.find((n) => n.trim().toUpperCase() === 'DETAIL');
  if (!name) return null;
  const ws = wb.Sheets[name];
  if (!ws || !ws['!ref']) return null;
  const range = XLSX.utils.decode_range(ws['!ref']);
  const lastCol = Math.min(range.e.c, 80);
  for (let c = range.s.c; c <= lastCol; c += 1) {
    const head = normalizeHeaderName(
      getCellRawText(
        ws[XLSX.utils.encode_cell({ r: range.s.r, c })] as XLSX.CellObject | undefined
      )
    ).replace(/_/g, ' ');
    if (head !== 'TGL DATA') continue;
    const lastRow = Math.min(range.e.r, range.s.r + 5);
    for (let r = range.s.r + 1; r <= lastRow; r += 1) {
      const iso = getCellDateIso(
        ws[XLSX.utils.encode_cell({ r, c })] as XLSX.CellObject | undefined
      );
      if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
    }
  }
  return null;
}

export function parseExcelWorkbook(
  buffer: ArrayBuffer,
  fileName: string
): ParsedWorkbookResult {
  const wb = XLSX.read(buffer, {
    type: 'array',
    raw: false,
    cellDates: false,
    cellNF: true,
    cellText: true,
  });

  const rows: ImportRow[] = [];
  const sheets: ParsedSheetInfo[] = [];
  const ignoredSheets: string[] = [];
  const duplicates: DuplicateWarning[] = [];
  let skippedRows = 0;
  let withoutCoordsCount = 0;
  let detectedDateFromKpktCell: string | null = null;

  for (const sheetName of wb.SheetNames) {
    const jenis = detectSheetJenis(sheetName);
    if (!jenis) {
      ignoredSheets.push(sheetName);
      continue;
    }

    const ws = wb.Sheets[sheetName];
    if (!ws || !ws['!ref']) {
      ignoredSheets.push(sheetName);
      continue;
    }

    if (jenis === 'KPKT' && !detectedDateFromKpktCell) {
      detectedDateFromKpktCell = extractTanggalCellFromSheet(ws);
    }

    const range = XLSX.utils.decode_range(ws['!ref']);
    const headerScanEnd = Math.min(range.e.r, range.s.r + 9);

    let headerRowIndex = -1;
    let isProfilingSheet = false;
    let colMap = new Map<ImportFieldKey, number>();

    for (let r = range.s.r; r <= headerScanEnd; r += 1) {
      let hasNo = false;
      let hasIdPlg = false;
      let hasProfilingMarker = false;
      const candidateMap = new Map<ImportFieldKey, number>();

      for (let c = range.s.c; c <= range.e.c; c += 1) {
        const cell = ws[XLSX.utils.encode_cell({ r, c })] as
          | XLSX.CellObject
          | undefined;
        const text = normalizeHeaderName(getCellRawText(cell));
        if (!text) continue;
        // Header hasil Profiling memakai underscore (ID_PLG, PIC_PELANGGAN, dst)
        const spaced = text.replace(/_/g, ' ');
        if (text === 'NO' || text === 'NO.') hasNo = true;
        if (spaced === 'ID PLG') hasIdPlg = true;
        if (PROFILING_MARKERS.has(spaced)) hasProfilingMarker = true;

        const field = mapHeaderToField(text) ?? mapHeaderToField(spaced);
        if (field && !candidateMap.has(field)) {
          candidateMap.set(field, c);
        }
      }

      if (hasIdPlg && (hasNo || hasProfilingMarker)) {
        headerRowIndex = r;
        isProfilingSheet = hasProfilingMarker && !hasNo;
        // Di file Profiling, KETERANGAN adalah catatan perencanaan, BUKAN hasil
        // pekerjaan. Jangan dipakai sebagai keterangan hasil (yang membuat SO
        // otomatis dianggap Gagal di server).
        const ket = candidateMap.get('keterangan');
        if (isProfilingSheet && ket !== undefined) {
          candidateMap.delete('keterangan');
          candidateMap.set('catatan_so', ket);
        }
        colMap = candidateMap;
        break;
      }
    }

    if (headerRowIndex === -1) {
      ignoredSheets.push(sheetName);
      continue;
    }

    const idCounts = new Map<string, number>();
    const sheetIdPlgList: string[] = [];
    let sheetRowCount = 0;
    let sheetSkippedCount = 0;

    for (let r = headerRowIndex + 1; r <= range.e.r; r += 1) {
      // Cek apakah seluruh baris benar-benar kosong
      let hasAnyContent = false;
      for (let c = range.s.c; c <= range.e.c; c += 1) {
        const cell = ws[XLSX.utils.encode_cell({ r, c })] as
          | XLSX.CellObject
          | undefined;
        if (cell && getCellRawText(cell) !== '') {
          hasAnyContent = true;
          break;
        }
      }
      if (!hasAnyContent) continue;

      const getCell = (field: ImportFieldKey): XLSX.CellObject | undefined => {
        const colIdx = colMap.get(field);
        if (colIdx === undefined) return undefined;
        return ws[XLSX.utils.encode_cell({ r, c: colIdx })] as
          | XLSX.CellObject
          | undefined;
      };

      const idPlg = getCellRawText(getCell('id_plg'));
      if (!idPlg) {
        sheetSkippedCount += 1;
        skippedRows += 1;
        continue;
      }

      const latStr = getCellCoordText(getCell('lat'));
      const lngStr = getCellCoordText(getCell('lng'));

      const parsedLat = parseCoordinate(latStr);
      const parsedLng = parseCoordinate(lngStr);
      if (
        parsedLat === null ||
        parsedLng === null ||
        parsedLat < -90 ||
        parsedLat > 90 ||
        parsedLng < -180 ||
        parsedLng > 180
      ) {
        withoutCoordsCount += 1;
      }

      const row: ImportRow = {
        jenis,
        id_plg: idPlg,
        cycle: getCellRawText(getCell('cycle')),
        nama: getCellRawText(getCell('nama')),
        alamat: getCellRawText(getCell('alamat')),
        pic: getCellRawText(getCell('pic')),
        jml_bill: getCellNumberString(getCell('jml_bill')),
        periode: getCellRawText(getCell('periode')),
        seri_meter: getCellRawText(getCell('seri_meter')),
        tanggal_payment: getCellDateIso(getCell('tanggal_payment')),
        stand_meter: getCellRawText(getCell('stand_meter')),
        segel: getCellRawText(getCell('segel')),
        tanggal_pd: getCellDateIso(getCell('tanggal_pd')),
        tanggal_pelaksanaan: getCellDateIso(getCell('tanggal_pelaksanaan')),
        keterangan: getCellRawText(getCell('keterangan')),
        pelaksana: getCellRawText(getCell('pelaksana')),
        lat: latStr,
        lng: lngStr,
        kecamatan: getCellRawText(getCell('kecamatan')),
        sisa_tagihan: getCellNumberString(getCell('sisa_tagihan')),
        prioritas: getCellNumberString(getCell('prioritas')),
        zona: getCellRawText(getCell('zona')),
        catatan_so: getCellRawText(getCell('catatan_so')),
      };

      rows.push(row);
      sheetRowCount += 1;
      sheetIdPlgList.push(idPlg);
      idCounts.set(idPlg, (idCounts.get(idPlg) ?? 0) + 1);
    }

    for (const [idPlg, count] of idCounts.entries()) {
      if (count > 1) {
        duplicates.push({ sheetName, jenis, idPlg, count });
      }
    }

    sheets.push({
      sheetName,
      jenis,
      headerRowIndex,
      profiling: isProfilingSheet,
      rowCount: sheetRowCount,
      skippedCount: sheetSkippedCount,
      idPlgList: sheetIdPlgList,
    });
  }

  let detectedDate: string | null = null;
  let detectedDateSource: 'cell' | 'detail' | 'filename' | null = null;
  const detailDate = extractTglDataFromDetail(wb);
  if (detectedDateFromKpktCell) {
    detectedDate = detectedDateFromKpktCell;
    detectedDateSource = 'cell';
  } else if (detailDate && sheets.some((s) => s.profiling)) {
    detectedDate = detailDate;
    detectedDateSource = 'detail';
  } else {
    const fromName = extractDateFromFilename(fileName);
    if (fromName) {
      detectedDate = fromName;
      detectedDateSource = 'filename';
    }
  }

  return {
    fileName,
    rows,
    sheets,
    ignoredSheets,
    skippedRows,
    withoutCoordsCount,
    duplicates,
    detectedDate,
    detectedDateSource,
    isProfiling: sheets.some((s) => s.profiling),
  };
}
