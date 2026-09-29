declare module "xlsx-populate" {
  interface Style { [k: string]: unknown }
  interface Range { value(v: unknown[][]): Range; style(s: Style): Range }
  interface Cell { value(v?: unknown): Cell; style(s: Style): Cell }
  interface Column { width(w: number): Column }
  interface Sheet {
    name(n: string): Sheet;
    cell(ref: string | number, col?: number): Cell;
    range(a: number, b: number, c: number, d: number): Range;
    column(c: number | string): Column;
    freezePanes(x: number, y: number): Sheet;
  }
  interface Workbook {
    sheet(i: number | string): Sheet;
    addSheet(name: string): Sheet;
    outputAsync(opts?: { password?: string; type?: string }): Promise<Buffer>;
  }
  const XlsxPopulate: { fromBlankAsync(): Promise<Workbook> };
  export default XlsxPopulate;
}
