import * as XLSX from "xlsx";
import type { buildCustomerSalesMatrix } from "../customerSalesReport";

export function makeCustomerSalesWorkbook(
  dates: string[], matrix: ReturnType<typeof buildCustomerSalesMatrix>,
  start: string, end: string, includeTest: boolean,
) {
  const headers = ["รหัสลูกค้า", "ชื่อลูกค้า", ...dates, "รวม (บาท)"];
  const data: (string | number)[][] = [
    headers,
    ...matrix.rows.map(row => [
      row.customerCode, row.customerName, ...row.dailySales, row.totalSales,
    ]),
    ["", "รวมทั้งหมด", ...matrix.dailyTotals, matrix.grandTotal],
  ];
  const sheet = XLSX.utils.aoa_to_sheet(data);
  sheet["!cols"] = [{ wch: 20 }, { wch: 40 }, ...dates.map(() => ({ wch: 14 })), { wch: 18 }];
  sheet["!autofilter"] = { ref: XLSX.utils.encode_range({
    s: { r: 0, c: 0 }, e: { r: matrix.rows.length, c: headers.length - 1 },
  }) };
  for (let r = 1; r < data.length; r++) {
    const code = sheet[XLSX.utils.encode_cell({ r, c: 0 })];
    if (code) { code.t = "s"; code.z = "@"; }
    for (let c = 2; c < headers.length; c++) {
      const cell = sheet[XLSX.utils.encode_cell({ r, c })];
      if (cell) cell.z = "#,##0.00";
    }
  }
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "ยอดขายรายลูกค้า");
  const notes = XLSX.utils.aoa_to_sheet([
    ["ช่วงวันที่", start + " ถึง " + end],
    ["หน่วย", "บาท"],
    ["วันที่ขาย", "วันที่ออกบิลครั้งแรก (เวลาไทย)"],
    ["ยอดขาย", "ยอดบิลจริงของออร์เดอร์ Completed เท่านั้น; กลุ่ม /x นับหนึ่งบิลเมื่อทุกส่วนเสร็จ"],
    ["ลูกค้า", includeTest ? "ทุกร้าน รวมร้านทดสอบ" : "ทุกร้าน ไม่รวมร้านทดสอบ"],
    ["0.00", "ไม่มียอดขายตามเงื่อนไขในวันนั้น"],
  ]);
  notes["!cols"] = [{ wch: 22 }, { wch: 95 }];
  XLSX.utils.book_append_sheet(workbook, notes, "เงื่อนไขรายงาน");
  const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "buffer", compression: true });
  return new Uint8Array(buffer);
}
