import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { makeCustomerSalesWorkbook } from "@/lib/server/customerSalesWorkbook";
import { requireSalesRole, SalesAuthorizationError } from "@/lib/server/salesAuth";
import {
  bangkokSalesDate, customerSalesBounds, buildCustomerSalesMatrix,
  type BillingEvent, type GroupMember, type SalesCustomer, type SalesOrder,
} from "@/lib/customerSalesReport";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PAGE_SIZE = 500;
const BATCH_SIZE = 100;

function batches(ids: string[]) {
  const result: string[][] = [];
  for (let offset = 0; offset < ids.length; offset += BATCH_SIZE)
    result.push(ids.slice(offset, offset + BATCH_SIZE));
  return result;
}

async function readAll<T>(
  read: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>,
): Promise<T[]> {
  const records: T[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await read(offset, offset + PAGE_SIZE - 1);
    if (error) throw error;
    if (!Array.isArray(data)) throw new Error("Missing sales report data");
    records.push(...data as T[]);
    if (data.length < PAGE_SIZE) return records;
  }
}

async function loadSalesData(admin: SupabaseClient, startAt: string, endBefore: string) {
  const events = await readAll<BillingEvent>((from, to) =>
    admin.from("order_history").select("order_id,created_at")
      .eq("action", "billing_completed").gte("created_at", startAt).lt("created_at", endBefore)
      .order("created_at").order("id").range(from, to));
  const orders: SalesOrder[] = [];
  const members: GroupMember[] = [];
  for (const ids of batches([...new Set(events.map(e => e.order_id))])) {
    const { data, error } = await admin.from("orders")
      .select("id,customer_id,status,group_root_order_id,final_amount").in("id", ids)
      .eq("status", "completed").not("final_amount", "is", null);
    if (error) throw error;
    orders.push(...(data ?? []) as SalesOrder[]);
  }
  const roots = orders.filter(o => o.group_root_order_id === null || o.group_root_order_id === o.id);
  for (const ids of batches(roots.map(o => o.id))) {
    // An in-range retry is not a new sale if the first billing event was earlier.
    // Query prior events separately rather than scanning the entire order history.
    const [earlier, group] = await Promise.all([
      readAll<BillingEvent>((from, to) => admin.from("order_history")
        .select("order_id,created_at").eq("action", "billing_completed")
        .in("order_id", ids).lt("created_at", startAt).order("id").range(from, to)),
      readAll<GroupMember>((from, to) => admin.from("orders")
        .select("group_root_order_id,status").in("group_root_order_id", ids)
        .neq("status", "completed").order("id").range(from, to)),
    ]);
    events.push(...earlier);
    members.push(...group);
  }
  const customers = await readAll<SalesCustomer>((from, to) =>
    admin.from("customers").select("id,customer_code,customer_name,is_test_customer")
      .order("id").range(from, to));
  return { events, roots, members, customers };
}

export async function GET(request: NextRequest) {
  try {
    const { admin } = await requireSalesRole(request, ["manager"]);
    const start = request.nextUrl.searchParams.get("start") ?? "";
    const end = request.nextUrl.searchParams.get("end") ?? "";
    const includeTest = request.nextUrl.searchParams.get("includeTest") === "true";
    let bounds: ReturnType<typeof customerSalesBounds>;
    try {
      bounds = customerSalesBounds(start, end);
      if (end > bangkokSalesDate()) throw new Error("Future date");
    } catch {
      return NextResponse.json({ error: "กรุณาเลือกช่วงวันที่ไม่เกิน 366 วัน และไม่เกินวันนี้" },
        { status: 400, headers: { "Cache-Control": "no-store" } });
    }
    const { dates, startAt, endBefore } = bounds;
    const { events, roots, members, customers } = await loadSalesData(admin, startAt, endBefore);
    const matrix = buildCustomerSalesMatrix(dates, customers, roots, events, members, includeTest);
    const buffer = makeCustomerSalesWorkbook(dates, matrix, start, end, includeTest);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="customer_sales_${start}_${end}.xlsx"`,
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof SalesAuthorizationError)
      return NextResponse.json({ error: error.message },
        { status: error.status, headers: { "Cache-Control": "no-store" } });
    console.error("Customer sales export failed", error);
    return NextResponse.json({ error: "ไม่สามารถส่งออกรายงานได้ กรุณาลองใหม่" },
      { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
