import { NextRequest, NextResponse } from "next/server";
import { requireStockRole, stockErrorResponse } from "@/lib/server/stockAccess";
import { isCustomerOutOfStock } from "@/lib/customerAvailability";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function authorize(request: NextRequest) {
  const context = await requireStockRole(request, ["staff", "manager"]);
  if (context.role !== "manager") {
    const { data, error } = await context.admin.from("staff_task_permissions")
      .select("stage").eq("staff_id", context.staffId)
      .in("stage", ["confirmation", "picking"]).limit(1);
    if (error) throw error;
    if (!data?.length) throw new Error("FORBIDDEN");
  }
  return context.admin;
}

function validSku(sku: unknown): sku is string {
  return typeof sku === "string" && /^[0-9]{9}$/.test(sku);
}

// Some legacy products are stored without their leading zeroes.
function catalogueSkuKey(sku: string): string {
  return sku.replace(/^0+/, "") || "0";
}

const headers = { "Cache-Control": "private, no-store" };
const invalidSku = () => NextResponse.json({ error: "กรุณากรอกรหัสสินค้า 9 หลัก" }, { status: 400, headers });
const notFound = () => NextResponse.json({ error: "ไม่พบรหัสสินค้า" }, { status: 404, headers });

export async function GET(request: NextRequest) {
  try {
    const admin = await authorize(request);
    const sku = request.nextUrl.searchParams.get("sku");
    if (sku === null) return NextResponse.json({ allowed: true }, { headers });
    if (!validSku(sku)) return invalidSku();
    const { data, error } = await admin.from("products")
      .select("sku, product_name, is_customer_out_of_stock, customer_out_of_stock_until")
      .eq("catalogue_sku_key", catalogueSkuKey(sku)).maybeSingle();
    if (error) throw error;
    if (!data) return notFound();
    const outOfStock = isCustomerOutOfStock(data);
    return NextResponse.json({
      sku, productName: data.product_name,
      outOfStock, until: outOfStock ? data.customer_out_of_stock_until : null,
    }, { headers });
  } catch (error) { return stockErrorResponse(error); }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await authorize(request);
    const body = await request.json().catch(() => null);
    if (!validSku(body?.sku)) return invalidSku();
    if (typeof body.outOfStock !== "boolean") {
      return NextResponse.json({ error: "สถานะสินค้าไม่ถูกต้อง" }, { status: 400, headers });
    }
    const { data: product, error: findError } = await admin.from("products")
      .select("id").eq("catalogue_sku_key", catalogueSkuKey(body.sku)).maybeSingle();
    if (findError) throw findError;
    if (!product) return notFound();
    const { data, error } = await admin.rpc("set_product_customer_out_of_stock", {
      p_product_id: product.id, p_out_of_stock: body.outOfStock,
    });
    if (error) throw error;
    if (!data?.success) throw new Error("AVAILABILITY_WRITE_FAILED");
    return NextResponse.json({
      sku: body.sku, productName: data.product_name,
      outOfStock: data.is_out_of_stock, until: data.out_of_stock_until ?? null,
    }, { headers });
  } catch (error) { return stockErrorResponse(error); }
}
