import "server-only";
import XlsxPopulate from "xlsx-populate";
import { APP_NAME } from "@/lib/config";

export type SheetData = { name: string; header: string[]; rows: (string | number | null | undefined)[][]; widths?: number[] };

/**
 * Builds a real Excel file that is LOCKED with a password (Excel asks for it before opening).
 * Every cell is stored as plain text, so phone numbers and dates show exactly as written,
 * and nothing in the file can run as a formula.
 * Row 1 of every sheet says who downloaded it and when.
 */
export async function lockedWorkbook(sheets: SheetData[], watermark: string, password: string | null) {
  const wb = await XlsxPopulate.fromBlankAsync();
  sheets.forEach((s, index) => {
    const sheet = index === 0 ? wb.sheet(0).name(s.name) : wb.addSheet(s.name);
    sheet.cell("A1").value(watermark).style({ bold: true, fontColor: "9A512B" });
    const data = [s.header, ...s.rows.map((r) => r.map((v) => (v === null || v === undefined ? "" : String(v))))];
    if (data.length && s.header.length) {
      sheet.range(3, 1, 2 + data.length, s.header.length).value(data);
      sheet.range(3, 1, 3, s.header.length).style({ bold: true });
    }
    s.header.forEach((h, i) => sheet.column(i + 1).width(s.widths?.[i] ?? Math.min(40, Math.max(12, h.length + 4))));
    try { sheet.freezePanes(0, 3); } catch { /* older Excel viewers */ }
  });
  // password = locked file (Microsoft Excel only). null = plain file (also opens in Google Sheets)
  return password ? wb.outputAsync({ password }) : wb.outputAsync();
}

export function stamp(name: string, mobile: string) {
  const now = new Date();
  const date = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Kolkata" }).format(now);
  const time = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }).format(now);
  return `CONFIDENTIAL · ${APP_NAME} · Downloaded by ${name} (+${mobile}) on ${date} ${time.toLowerCase()} · Do not share`;
}

export function fileDate() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}
