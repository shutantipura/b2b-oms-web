import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  customerSalesDates, customerSalesBounds, bangkokSalesDate, buildCustomerSalesMatrix,
} from "../lib/customerSalesReport.ts";

test("inclusive date range follows Bangkok midnight, even at month rollover", () => {
  const bounds = customerSalesBounds("2026-11-30", "2026-12-01");
  assert.deepEqual(bounds, {
    dates: ["2026-11-30", "2026-12-01"],
    startAt: "2026-11-29T17:00:00.000Z",
    endBefore: "2026-12-01T17:00:00.000Z",
  });
  assert.equal(bangkokSalesDate("2026-11-30T16:59:59Z"), "2026-11-30");
  assert.equal(bangkokSalesDate("2026-11-30T17:00:00Z"), "2026-12-01");
  for (const [start, end] of [
    ["2026-02-30", "2026-03-01"], ["2026-12-02", "2026-12-01"],
    ["2025-01-01", "2026-01-03"], ["2026-1-01", "2026-01-02"],
  ]) assert.throws(() => customerSalesDates(start, end));
  assert.equal(customerSalesDates("2024-01-01", "2024-12-31").length, 366);
});

test("daily sales uses the first completed bill, one root per group, in exact satang", () => {
  const dates = ["2026-12-01", "2026-12-02", "2026-12-03"];
  const customers = [
    { id: "a", customer_code: "00001", customer_name: "ร้าน A", is_test_customer: false },
    { id: "b", customer_code: "00002", customer_name: "ร้าน A", is_test_customer: false },
    { id: "zero", customer_code: "00003", customer_name: "ร้าน B", is_test_customer: false },
    { id: "test", customer_code: "T", customer_name: "Test", is_test_customer: true },
  ];
  const order = (id, customer_id, final_amount, opts = {}) => ({
    id, customer_id, final_amount, status: "completed", group_root_order_id: null, ...opts,
  });
  const root = order("root", "a", "100.10", { group_root_order_id: "root" });
  const orders = [
    root, root, order("child", "a", 100.10, { group_root_order_id: "root" }),
    order("two", "a", "20.20"), order("other", "b", "15.35"),
    order("test", "test", 7), order("pending", "a", 500, { status: "awaiting_payment" }),
    order("cancelled", "a", 500, { status: "cancelled" }),
    order("missing", "a", null), order("no-bill", "a", 500),
    order("blocked", "a", 500, { group_root_order_id: "blocked" }),
    order("prior", "a", 500),
  ];
  const event = (order_id, created_at = "2026-12-01T17:00:00Z") => ({ order_id, created_at });
  const events = [
    event("root", "2026-12-02T17:00:00Z"), event("root", "2026-11-30T17:00:00Z"),
    event("child"), event("two", "2026-11-30T19:00:00Z"), event("other"),
    event("test"), event("pending"), event("cancelled"), event("missing"),
    event("blocked"), event("prior"), event("prior", "2026-11-30T16:59:59Z"),
  ];
  const members = [{ group_root_order_id: "blocked", status: "cancelled" }];
  const matrix = buildCustomerSalesMatrix(dates, customers, orders, events, members);
  assert.deepEqual(matrix.rows.map(r => [r.customerCode, r.dailySales, r.totalSales]), [
    ["00001", [120.30, 0, 0], 120.30], ["00002", [0, 15.35, 0], 15.35],
    ["00003", [0, 0, 0], 0],
  ]);
  assert.deepEqual(matrix.dailyTotals, [120.30, 15.35, 0]);
  assert.equal(matrix.grandTotal, 135.65);
  assert.equal(buildCustomerSalesMatrix(dates, customers, orders, events, members, true).grandTotal, 142.65);
  assert.deepEqual(buildCustomerSalesMatrix(dates, customers, [], [], []).dailyTotals, [0, 0, 0]);
});

test("server enforces manager authorization, paginates, and exports Excel from KPI", () => {
  const route = readFileSync(new URL("../app/api/admin/customer-sales/route.ts", import.meta.url), "utf8");
  const page = readFileSync(new URL("../app/kpi/page.tsx", import.meta.url), "utf8");
  const component = readFileSync(new URL("../app/kpi/CustomerSalesExport.tsx", import.meta.url), "utf8");
  assert.ok(route.indexOf('requireSalesRole(request, ["manager"])') < route.indexOf("await loadSalesData(admin"));
  assert.match(route, /\.lt\("created_at", startAt\)/);
  assert.match(route, /\.range\(from, to\)/);
  assert.match(route, /makeCustomerSalesWorkbook/);
  assert.match(route, /Cache-Control": "private, no-store/);
  assert.match(page, /<CustomerSalesExport \/>/);
  assert.match(component, /Authorization: "Bearer "/);
});

test("Excel contains real numeric sales, preserved customer codes and daily/period totals", async () => {
  const XLSX = await import("xlsx");
  const { makeCustomerSalesWorkbook } = await import("../lib/server/customerSalesWorkbook.ts");
  const dates = ["2026-12-01", "2026-12-02"];
  const matrix = {
    rows: [{ customerId: "a", customerCode: "00001", customerName: "ร้าน A",
      dailySales: [12.35, 0], totalSales: 12.35 }],
    dailyTotals: [12.35, 0], grandTotal: 12.35,
  };
  const workbook = XLSX.read(makeCustomerSalesWorkbook(dates, matrix, dates[0], dates[1], false), { type: "array" });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  assert.deepEqual(XLSX.utils.sheet_to_json(sheet, { header: 1 }), [
    ["รหัสลูกค้า", "ชื่อลูกค้า", ...dates, "รวม (บาท)"],
    ["00001", "ร้าน A", 12.35, 0, 12.35],
    ["", "รวมทั้งหมด", 12.35, 0, 12.35],
  ]);
  assert.equal(sheet.A2.t, "s");
  assert.equal(sheet.C2.t, "n");
  assert.equal(sheet.D2.t, "n");
});
