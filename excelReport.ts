import ExcelJS from 'exceljs';
import type { ServiceOrder } from '../types';
import {
  detectSheetJenis,
  normalizeHeaderName,
  parseDateTextToIso,
  type ParsedWorkbookResult,
  type SheetJenis,
} from './excelParser';
import {
  formatIsoForKpktFilename,
  formatIsoForTdPdFilename,
  isDadakanSO,
  isFilledValue,
  normalizeJenis,
  normalizeStatus,
} from './format';

export type TemplateCategory = 'TDPD' | 'KPKT';

export interface TemplateMatchSummary {
  matchedCount: number;
  inTemplateOnlyCount: number;
  inDashboardOnlyCount: number;
  dadakanToAddCount: number;
  expectedJenis: SheetJenis[];
  foundJenis: SheetJenis[];
}

export interface ReportSheetSummary {
  sheetName: string;
  jenis: SheetJenis;
  filledCount: number;
  selesaiCount: number;
  gagalCount: number;
  unfinishedCount: number;
  dadakanAddedCount: number;
}

export interface GeneratedReportResult {
  blob: Blob;
  fileName: string;
  perSheet: ReportSheetSummary[];
  totalFilled: number;
  totalSelesai: number;
  totalGagal: number;
  totalUnfinished: number;
  totalDadakanAdded: number;
}

function makeMatchKey(jenis: string, idPlg: string): string {
  return `${normalizeJenis(jenis)}::${String(idPlg ?? '').trim()}`;
}

export function validateTemplateAgainstDashboard(
  parsed: ParsedWorkbookResult,
  dashboardOrders: ServiceOrder[],
  category: TemplateCategory
): TemplateMatchSummary {
  const expectedJenis: SheetJenis[] =
    category === 'TDPD' ? ['TD', 'PD'] : ['KPKT'];

  const foundJenis = Array.from(
    new Set(parsed.sheets.map((s) => s.jenis))
  ).filter((j): j is SheetJenis => expectedJenis.includes(j));

  const templateKeys = new Set<string>();
  for (const row of parsed.rows) {
    if (expectedJenis.includes(row.jenis)) {
      templateKeys.add(makeMatchKey(row.jenis, row.id_plg));
    }
  }

  const dashboardAllKeys = new Set<string>();
  const dashboardRegularKeys = new Set<string>();
  const dadakanEligibleKeys = new Set<string>();

  for (const so of dashboardOrders) {
    const j = normalizeJenis(so.Jenis) as SheetJenis;
    if (!expectedJenis.includes(j) || !so.ID_PLG) continue;
    const key = makeMatchKey(j, so.ID_PLG);
    dashboardAllKeys.add(key);

    if (isDadakanSO(so)) {
      const status = normalizeStatus(so.Status);
      if (status === 'Selesai' || status === 'Gagal') {
        dadakanEligibleKeys.add(key);
      }
    } else {
      dashboardRegularKeys.add(key);
    }
  }

  let matchedCount = 0;
  let inTemplateOnlyCount = 0;
  for (const key of templateKeys) {
    if (dashboardAllKeys.has(key)) matchedCount += 1;
    else inTemplateOnlyCount += 1;
  }

  // SO dadakan tidak dihitung sebagai "SO di dashboard tidak ada di template"
  let inDashboardOnlyCount = 0;
  for (const key of dashboardRegularKeys) {
    if (!templateKeys.has(key)) inDashboardOnlyCount += 1;
  }

  let dadakanToAddCount = 0;
  if (category === 'KPKT') {
    for (const key of dadakanEligibleKeys) {
      if (!templateKeys.has(key)) dadakanToAddCount += 1;
    }
  }

  return {
    matchedCount,
    inTemplateOnlyCount,
    inDashboardOnlyCount,
    dadakanToAddCount,
    expectedJenis,
    foundJenis,
  };
}

function extractExcelJsCellText(cell: ExcelJS.Cell): string {
  const val = cell.value;
  if (val === null || val === undefined) return '';
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number') {
    const text = cell.text;
    if (text && text.trim() !== '') return text.trim();
    return String(val);
  }
  if (typeof val === 'object') {
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map((part) => part.text).join('').trim();
    }
    if ('text' in val && typeof val.text === 'string') {
      return val.text.trim();
    }
    if ('result' in val && val.result !== undefined && val.result !== null) {
      return String(val.result).trim();
    }
  }
  return String(cell.text ?? val).trim();
}

function parseIsoToUtcDate(raw: string | undefined | null): Date | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;

  const iso = parseDateTextToIso(trimmed) ?? trimmed;
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (!Number.isFinite(y) || !Number.isFinite(mo) || !Number.isFinite(d)) {
    return null;
  }
  return new Date(Date.UTC(y, mo - 1, d));
}

function setTextIfNotEmpty(cell: ExcelJS.Cell, value: string | undefined | null): void {
  if (!isFilledValue(value)) return;
  cell.value = String(value).trim();
}

function setNumberIfNotEmpty(
  cell: ExcelJS.Cell,
  value: string | number | undefined | null
): void {
  if (!isFilledValue(value)) return;
  const str = String(value).trim();
  const num = Number(str.replace(',', '.'));
  if (Number.isFinite(num)) {
    cell.value = num;
  } else {
    cell.value = str;
  }
}

function setExcelDateIfNotEmpty(
  cell: ExcelJS.Cell,
  value: string | undefined | null
): void {
  if (!isFilledValue(value)) return;
  const dt = parseIsoToUtcDate(value);
  if (dt) {
    cell.value = dt;
    cell.numFmt = 'dd/mm/yyyy';
  } else {
    cell.value = String(value).trim();
  }
}

function setPlainTextForceFormat(
  cell: ExcelJS.Cell,
  value: string | undefined | null
): void {
  if (!isFilledValue(value)) return;
  cell.value = String(value).trim();
  cell.numFmt = '@';
}

function formatDadakanKeterangan(keterangan: string | undefined | null): string {
  const trimmed = String(keterangan ?? '').trim();
  if (!trimmed) return 'SO DADAKAN';
  if (/^SO\s+DADAKAN\b/i.test(trimmed)) return trimmed;
  return `SO DADAKAN - ${trimmed}`;
}

function copyRowStyling(
  sourceRow: ExcelJS.Row,
  targetRow: ExcelJS.Row,
  maxCol: number
): void {
  if (sourceRow.height) {
    targetRow.height = sourceRow.height;
  }
  for (let c = 1; c <= maxCol; c += 1) {
    const srcCell = sourceRow.getCell(c);
    const dstCell = targetRow.getCell(c);
    dstCell.value = null;
    if (srcCell.style) {
      dstCell.style = JSON.parse(JSON.stringify(srcCell.style));
    }
  }
}

function hasNonEmptyRowsBelow(
  worksheet: ExcelJS.Worksheet,
  rowNumber: number
): boolean {
  for (let r = rowNumber + 1; r <= worksheet.rowCount; r += 1) {
    const row = worksheet.getRow(r);
    let hasValue = false;
    row.eachCell({ includeEmpty: false }, (cell) => {
      if (extractExcelJsCellText(cell) !== '') {
        hasValue = true;
      }
    });
    if (hasValue) return true;
  }
  return false;
}

function extendAutoFilterAndPrintArea(
  worksheet: ExcelJS.Worksheet,
  newLastRow: number
): void {
  // Perluas autofilter bila ada
  const af = worksheet.autoFilter;
  if (typeof af === 'string') {
    const m = af.match(/^(\$?[A-Z]+\$?\d+:\$?[A-Z]+\$?)(\d+)$/i);
    if (m && Number(m[2]) < newLastRow) {
      worksheet.autoFilter = `${m[1]}${newLastRow}`;
    }
  } else if (af && typeof af === 'object') {
    const toVal = af.to;
    if (typeof toVal === 'string') {
      const m = toVal.match(/^(\$?[A-Z]+\$?)(\d+)$/i);
      if (m && Number(m[2]) < newLastRow) {
        worksheet.autoFilter = { ...af, to: `${m[1]}${newLastRow}` };
      }
    } else if (toVal && typeof toVal === 'object' && 'row' in toVal) {
      if (toVal.row < newLastRow) {
        worksheet.autoFilter = {
          ...af,
          to: { ...toVal, row: newLastRow },
        };
      }
    }
  }

  // Perluas area cetak (printArea) bila ada
  if (worksheet.pageSetup && worksheet.pageSetup.printArea) {
    const updated = worksheet.pageSetup.printArea.replace(
      /(\$?[A-Z]+\$?\d+:\$?[A-Z]+\$?)(\d+)/gi,
      (_full, prefix: string, endRowStr: string) => {
        const endRow = Number(endRowStr);
        if (Number.isFinite(endRow) && endRow < newLastRow) {
          return `${prefix}${newLastRow}`;
        }
        return `${prefix}${endRowStr}`;
      }
    );
    worksheet.pageSetup.printArea = updated;
  }
}

export async function generateExcelReportFromTemplate(params: {
  templateBuffer: ArrayBuffer;
  category: TemplateCategory;
  tanggalLaporan: string;
  orders: ServiceOrder[];
}): Promise<GeneratedReportResult> {
  const { templateBuffer, category, tanggalLaporan, orders } = params;
  const allowedJenis: SheetJenis[] =
    category === 'TDPD' ? ['TD', 'PD'] : ['KPKT'];

  // Indeks data dashboard berdasarkan (Jenis, ID_PLG)
  const orderMap = new Map<string, ServiceOrder>();
  for (const so of orders) {
    const jenis = normalizeJenis(so.Jenis) as SheetJenis;
    if (!allowedJenis.includes(jenis) || !so.ID_PLG) continue;
    orderMap.set(makeMatchKey(jenis, so.ID_PLG), so);
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(templateBuffer);

  const perSheet: ReportSheetSummary[] = [];
  let totalFilled = 0;
  let totalSelesai = 0;
  let totalGagal = 0;
  let totalUnfinished = 0;
  let totalDadakanAdded = 0;

  // Catat kunci SO dadakan yang sudah diproses agar tidak ganda jika ada beberapa sheet KPKT
  const handledDadakanKeys = new Set<string>();

  for (const worksheet of workbook.worksheets) {
    const jenis = detectSheetJenis(worksheet.name);
    if (!jenis || !allowedJenis.includes(jenis)) {
      // Biarkan sheet lain (mis. KETERANGAN) tidak disentuh sama sekali
      continue;
    }

    // Cari baris header dalam 10 baris teratas (1-based di ExcelJS)
    let headerRowNumber = -1;
    const headerCols = new Map<string, number>();

    const maxHeaderScan = Math.min(10, worksheet.rowCount);
    for (let r = 1; r <= maxHeaderScan; r += 1) {
      const row = worksheet.getRow(r);
      let hasNo = false;
      let hasIdPlg = false;
      const candidate = new Map<string, number>();

      row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
        const headerText = normalizeHeaderName(extractExcelJsCellText(cell));
        if (!headerText) return;
        if (headerText === 'NO' || headerText === 'NO.') hasNo = true;
        if (headerText === 'ID PLG') hasIdPlg = true;
        if (!candidate.has(headerText)) {
          candidate.set(headerText, colNumber);
        }
      });

      if (hasNo && hasIdPlg) {
        headerRowNumber = r;
        candidate.forEach((col, name) => headerCols.set(name, col));
        break;
      }
    }

    if (headerRowNumber === -1) continue;

    const noCol = headerCols.get('NO') ?? headerCols.get('NO.');
    const idPlgCol = headerCols.get('ID PLG');
    if (!idPlgCol) continue;

    const cycleCol = headerCols.get('CYCLE');
    const namaCol = headerCols.get('NAMA') ?? headerCols.get('NAMA PELANGGAN');
    const alamatCol = headerCols.get('ALAMAT');
    const picCol = headerCols.get('PIC');
    const tanggalPaymentCol = headerCols.get('TANGGAL PAYMENT');
    const standMeterCol = headerCols.get('STAND METER');
    const segelTdCol = headerCols.get('SEGEL DINAS/TD');
    const segelKpktCol = headerCols.get('SEGEL TD/KPKT');
    const pelaksanaCol = headerCols.get('PELAKSANA');
    const keteranganCol = headerCols.get('KETERANGAN');
    const tanggalPdCol = headerCols.get('TANGGAL PD');
    const tanggalPelaksanaanCol = headerCols.get('TANGGAL PELAKSANAAN');

    let filledCount = 0;
    let selesaiCount = 0;
    let gagalCount = 0;
    let unfinishedCount = 0;
    let dadakanAddedCount = 0;

    let lastDataRowNumber = headerRowNumber;
    let lastNoNumber = 0;
    const existingTemplateIdPlgs = new Set<string>();

    for (let r = headerRowNumber + 1; r <= worksheet.rowCount; r += 1) {
      const row = worksheet.getRow(r);
      const idPlg = extractExcelJsCellText(row.getCell(idPlgCol));
      if (!idPlg) continue;

      lastDataRowNumber = r;
      existingTemplateIdPlgs.add(idPlg);

      if (noCol) {
        const noRaw = extractExcelJsCellText(row.getCell(noCol));
        const noParsed = Number(noRaw);
        if (Number.isFinite(noParsed) && noParsed > lastNoNumber) {
          lastNoNumber = Math.floor(noParsed);
        }
      }

      const key = makeMatchKey(jenis, idPlg);
      const so = orderMap.get(key);
      if (!so) continue;

      if (isDadakanSO(so)) {
        handledDadakanKeys.add(key);
      }

      const status = normalizeStatus(so.Status);
      if (status !== 'Selesai' && status !== 'Gagal') {
        unfinishedCount += 1;
        continue;
      }

      const pelaksanaUpper = String(so.Petugas_Nama ?? '')
        .trim()
        .toUpperCase();

      if (jenis === 'TD') {
        if (standMeterCol) {
          setNumberIfNotEmpty(row.getCell(standMeterCol), so.Stand_Meter);
        }
        if (segelTdCol) {
          setTextIfNotEmpty(row.getCell(segelTdCol), so.Segel);
        }
        if (pelaksanaCol) {
          setTextIfNotEmpty(row.getCell(pelaksanaCol), pelaksanaUpper);
        }
        if (keteranganCol) {
          setTextIfNotEmpty(row.getCell(keteranganCol), so.Keterangan);
        }
      } else if (jenis === 'PD') {
        if (tanggalPdCol) {
          setExcelDateIfNotEmpty(row.getCell(tanggalPdCol), so.Tanggal_PD);
        }
        if (standMeterCol) {
          setNumberIfNotEmpty(row.getCell(standMeterCol), so.Stand_Meter);
        }
        if (keteranganCol) {
          setTextIfNotEmpty(row.getCell(keteranganCol), so.Keterangan);
        }
      } else if (jenis === 'KPKT') {
        if (tanggalPelaksanaanCol) {
          setExcelDateIfNotEmpty(
            row.getCell(tanggalPelaksanaanCol),
            so.Tanggal_Pelaksanaan
          );
        }
        if (pelaksanaCol) {
          setTextIfNotEmpty(row.getCell(pelaksanaCol), pelaksanaUpper);
        }
        if (standMeterCol) {
          setNumberIfNotEmpty(row.getCell(standMeterCol), so.Stand_Meter);
        }
        if (segelKpktCol) {
          setTextIfNotEmpty(row.getCell(segelKpktCol), so.Segel);
        }
        if (keteranganCol) {
          const ketText = isDadakanSO(so)
            ? formatDadakanKeterangan(so.Keterangan)
            : so.Keterangan;
          setTextIfNotEmpty(row.getCell(keteranganCol), ketText);
        }
        // Kolom TANGGAL PAYMENT pada baris template eksisting tidak disentuh
      }

      filledCount += 1;
      if (status === 'Selesai') selesaiCount += 1;
      else if (status === 'Gagal') gagalCount += 1;
    }

    // Tambahkan SO Dadakan (KPKT, berstatus Selesai atau Gagal) yang belum ada di template
    if (jenis === 'KPKT') {
      const dadakanToAppend = orders.filter((so) => {
        if (normalizeJenis(so.Jenis) !== 'KPKT') return false;
        if (!isDadakanSO(so)) return false;
        const idPlg = String(so.ID_PLG ?? '').trim();
        if (!idPlg) return false;
        const key = makeMatchKey('KPKT', idPlg);
        if (existingTemplateIdPlgs.has(idPlg) || handledDadakanKeys.has(key)) {
          return false;
        }
        const status = normalizeStatus(so.Status);
        return status === 'Selesai' || status === 'Gagal';
      });

      if (dadakanToAppend.length > 0) {
        const styleSourceRowNumber =
          lastDataRowNumber > headerRowNumber
            ? lastDataRowNumber
            : headerRowNumber;
        const maxHeaderCol = Math.max(
          worksheet.columnCount,
          ...Array.from(headerCols.values())
        );
        const shouldSplice = hasNonEmptyRowsBelow(worksheet, lastDataRowNumber);

        for (const so of dadakanToAppend) {
          const idPlg = String(so.ID_PLG ?? '').trim();
          const key = makeMatchKey('KPKT', idPlg);
          handledDadakanKeys.add(key);

          const nextRowNum = lastDataRowNumber + 1;
          if (shouldSplice) {
            worksheet.spliceRows(nextRowNum, 0, []);
          }

          const styleSourceRow = worksheet.getRow(styleSourceRowNumber);
          const newRow = worksheet.getRow(nextRowNum);
          copyRowStyling(styleSourceRow, newRow, maxHeaderCol);

          const status = normalizeStatus(so.Status);
          const pelaksanaUpper = String(so.Petugas_Nama ?? '')
            .trim()
            .toUpperCase();

          if (noCol) {
            lastNoNumber += 1;
            newRow.getCell(noCol).value = lastNoNumber;
          }
          setPlainTextForceFormat(newRow.getCell(idPlgCol), idPlg);
          if (cycleCol) {
            setPlainTextForceFormat(newRow.getCell(cycleCol), so.Cycle);
          }
          if (namaCol) {
            setTextIfNotEmpty(newRow.getCell(namaCol), so.Nama);
          }
          if (alamatCol) {
            setTextIfNotEmpty(newRow.getCell(alamatCol), so.Alamat);
          }
          if (picCol) {
            setTextIfNotEmpty(newRow.getCell(picCol), so.PIC);
          }
          if (tanggalPelaksanaanCol) {
            setExcelDateIfNotEmpty(
              newRow.getCell(tanggalPelaksanaanCol),
              so.Tanggal_Pelaksanaan || so.Tanggal || tanggalLaporan
            );
          }
          if (pelaksanaCol) {
            setTextIfNotEmpty(newRow.getCell(pelaksanaCol), pelaksanaUpper);
          }
          if (standMeterCol) {
            setNumberIfNotEmpty(newRow.getCell(standMeterCol), so.Stand_Meter);
          }
          if (segelKpktCol) {
            setTextIfNotEmpty(newRow.getCell(segelKpktCol), so.Segel);
          }
          if (tanggalPaymentCol && isFilledValue(so.Tanggal_Payment)) {
            setExcelDateIfNotEmpty(
              newRow.getCell(tanggalPaymentCol),
              so.Tanggal_Payment
            );
          }
          if (keteranganCol) {
            setTextIfNotEmpty(
              newRow.getCell(keteranganCol),
              formatDadakanKeterangan(so.Keterangan)
            );
          }

          newRow.commit();

          lastDataRowNumber = nextRowNum;
          dadakanAddedCount += 1;
          filledCount += 1;
          if (status === 'Selesai') selesaiCount += 1;
          else if (status === 'Gagal') gagalCount += 1;
        }

        if (dadakanAddedCount > 0) {
          extendAutoFilterAndPrintArea(worksheet, lastDataRowNumber);
        }
      }
    }

    perSheet.push({
      sheetName: worksheet.name,
      jenis,
      filledCount,
      selesaiCount,
      gagalCount,
      unfinishedCount,
      dadakanAddedCount,
    });

    totalFilled += filledCount;
    totalSelesai += selesaiCount;
    totalGagal += gagalCount;
    totalUnfinished += unfinishedCount;
    totalDadakanAdded += dadakanAddedCount;
  }

  const outBuffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([outBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const fileName =
    category === 'TDPD'
      ? formatIsoForTdPdFilename(tanggalLaporan)
      : formatIsoForKpktFilename(tanggalLaporan);

  return {
    blob,
    fileName,
    perSheet,
    totalFilled,
    totalSelesai,
    totalGagal,
    totalUnfinished,
    totalDadakanAdded,
  };
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 5_000);
}
