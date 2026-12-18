const DAY_MS = 86_400_000;
export const MAX_CUSTOMER_SALES_DAYS = 366;

export function bangkokSalesDate(value: Date | string = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date(value));
}

function parseDay(value: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("Invalid report date");
  const ms = Date.parse(value + "T00:00:00Z");
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== value)
    throw new Error("Invalid report date");
  return ms;
}

export function customerSalesDates(start: string, end: string): string[] {
  const first = parseDay(start);
  const last = parseDay(end);
  const count = (last - first) / DAY_MS + 1;
  if (count < 1 || count > MAX_CUSTOMER_SALES_DAYS)
    throw new Error("Invalid report date range (maximum 366 days)");
  return Array.from({ length: count }, (_, i) =>
    new Date(first + i * DAY_MS).toISOString().slice(0, 10));
}

export function customerSalesBounds(start: string, end: string) {
  const dates = customerSalesDates(start, end);
  const following = new Date(parseDay(end) + DAY_MS).toISOString().slice(0, 10);
  return {
    dates,
    startAt: new Date(start + "T00:00:00+07:00").toISOString(),
    endBefore: new Date(following + "T00:00:00+07:00").toISOString(),
  };
}

export type SalesCustomer = {
  id: string;
  customer_code: string;
  customer_name: string;
  is_test_customer: boolean;
};
export type SalesOrder = {
  id: string;
  customer_id: string;
  status: string;
  group_root_order_id: string | null;
  final_amount: number | string | null;
};
export type BillingEvent = { order_id: string; created_at: string };
export type GroupMember = { group_root_order_id: string | null; status: string };
export type CustomerSalesRow = {
  customerId: string;
  customerCode: string;
  customerName: string;
  dailySales: number[];
  totalSales: number;
};

export function buildCustomerSalesMatrix(
  dates: string[], customers: SalesCustomer[], orders: SalesOrder[],
  events: BillingEvent[], members: GroupMember[], includeTest = false,
) {
  const dayIndex = new Map(dates.map((day, i) => [day, i]));
  const firstBilling = new Map<string, number>();
  for (const event of events) {
    const ms = Date.parse(event.created_at);
    if (!Number.isFinite(ms)) throw new Error("Invalid billing timestamp");
    const current = firstBilling.get(event.order_id);
    if (current === undefined || ms < current) firstBilling.set(event.order_id, ms);
  }
  const blocked = new Set(members.filter(m => m.status !== "completed")
    .map(m => m.group_root_order_id));
  // Group by internal shop ID, not name or CV code. Accumulate integer satang.
  const allCustomers = new Map(customers.map(c => [c.id, c]));
  const centsByCustomer = new Map(customers.filter(c => includeTest || !c.is_test_customer)
    .map(c => [c.id, new Array<number>(dates.length).fill(0)]));
  for (const order of new Map(orders.map(o => [o.id, o])).values()) {
    if (order.status !== "completed" || order.final_amount === null ||
        (order.group_root_order_id && order.group_root_order_id !== order.id) ||
        blocked.has(order.id)) continue;
    const billedAt = firstBilling.get(order.id);
    if (billedAt === undefined) continue;
    const index = dayIndex.get(bangkokSalesDate(new Date(billedAt)));
    if (index === undefined) continue;
    if (!allCustomers.has(order.customer_id)) throw new Error("Missing billed customer");
    const values = centsByCustomer.get(order.customer_id);
    if (!values) continue; // Test customer omitted.
    const cents = Math.round(Number(order.final_amount) * 100);
    if (!Number.isSafeInteger(cents)) throw new Error("Invalid final bill amount");
    values[index] += cents;
  }
  const dailyTotals = new Array<number>(dates.length).fill(0);
  const rows: CustomerSalesRow[] = [];
  for (const [id, values] of centsByCustomer) {
    const customer = allCustomers.get(id)!;
    values.forEach((value, i) => { dailyTotals[i] += value; });
    rows.push({
      customerId: id, customerCode: customer.customer_code, customerName: customer.customer_name,
      dailySales: values.map(v => v / 100),
      totalSales: values.reduce((sum, v) => sum + v, 0) / 100,
    });
  }
  rows.sort((a, b) => b.totalSales - a.totalSales ||
    a.customerName.localeCompare(b.customerName, "th") ||
    a.customerCode.localeCompare(b.customerCode));
  return { rows, dailyTotals: dailyTotals.map(v => v / 100),
    grandTotal: dailyTotals.reduce((sum, v) => sum + v, 0) / 100 };
}
