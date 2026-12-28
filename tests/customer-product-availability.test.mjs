import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/20261112134000_customer_out_of_stock_control.sql", import.meta.url), "utf8");
const cooldown = readFileSync(new URL("../supabase/migrations/20261228081258_customer_out_of_stock_twelve_hour_cooldown.sql", import.meta.url), "utf8");
const control = readFileSync(new URL("../components/OutOfStockControl.tsx", import.meta.url), "utf8");
const api = readFileSync(new URL("../app/api/stock/customer-availability/route.ts", import.meta.url), "utf8");
import { isCustomerOutOfStock } from "../lib/customerAvailability.ts";
const catalogue = readFileSync(new URL("../app/api/line/catalog/route.ts", import.meta.url), "utf8");
const shop = readFileSync(new URL("../app/miniapp/shop/page.tsx", import.meta.url), "utf8");
const checkout = readFileSync(new URL("../app/api/line/checkout/route.ts", import.meta.url), "utf8");

test("stock label is optional and preserves existing SKU orderability on migration", () => {
  assert.match(migration, /add column if not exists is_customer_out_of_stock boolean not null default false/i);
  assert.match(migration, /create or replace function public\.set_product_customer_out_of_stock/);
  assert.match(migration, /if not public\.can_read_product_costs\(\)/);
  assert.match(migration, /set search_path = ''/);
  assert.match(migration, /revoke all on function public\.set_product_customer_out_of_stock/);
  assert.match(migration, /to authenticated/);
});

test("staff with picking or confirmation permission and managers can mark or restore a SKU", () => {
  assert.match(api, /requireStockRole\(request, \["staff", "manager"\]\)/);
  assert.match(api, /context\.role !== "manager"/);
  assert.match(api, /\.in\("stage", \["confirmation", "picking"\]\)/);
  assert.match(api, /throw new Error\("FORBIDDEN"\)/);
  assert.match(api, /set_product_customer_out_of_stock/);
  assert.match(api, /p_out_of_stock: body\.outOfStock/);
  assert.match(control, /เปิดขายอีกครั้ง/);
  assert.match(control, /ปิดรับออเดอร์ 12 ชม\./);
});

test("cooldown is persisted on the server and duplicate marking preserves its expiry", () => {
  assert.match(cooldown, /customer_out_of_stock_until timestamptz/);
  assert.match(cooldown, /security invoker/);
  assert.match(cooldown, /current_user <> 'service_role' and not public\.can_read_product_costs\(\)/);
  assert.match(cooldown, /when not p_out_of_stock then null/);
  assert.match(cooldown, /when p\.is_customer_out_of_stock and p\.customer_out_of_stock_until > now\(\)\s+then p\.customer_out_of_stock_until/);
  assert.match(cooldown, /now\(\) \+ interval '12 hours'/);
  assert.match(cooldown, /customer_out_of_stock_until <= now\(\)/);
  assert.match(cooldown, /to authenticated, service_role/);
});

test("effective availability reopens at the exact expiry without waiting for cron", () => {
  const until = "2026-12-28T20:00:00.000Z";
  const marked = { is_customer_out_of_stock: true, customer_out_of_stock_until: until };
  const expiry = Date.parse(until);
  assert.equal(isCustomerOutOfStock(marked, expiry - 1), true);
  assert.equal(isCustomerOutOfStock(marked, expiry), false);
  assert.equal(isCustomerOutOfStock(marked, expiry + 1), false);
  assert.equal(isCustomerOutOfStock({ ...marked, is_customer_out_of_stock: false }, expiry - 1), false);
  assert.equal(isCustomerOutOfStock({ ...marked, customer_out_of_stock_until: null }, expiry), true);
});

test("customer catalog includes status in search, favourites, and saved basket", () => {
  assert.match(catalogue, /const outOfStockIds = new Set<string>\(\)/);
  assert.match(catalogue, /\.select\("id, is_customer_out_of_stock, customer_out_of_stock_until"\)/);
  assert.match(catalogue, /allProductIds/);
  assert.match(catalogue, /isCustomerOutOfStock\(row\)/);
  assert.match(catalogue, /isOutOfStock: outOfStockIds\.has\(product\.id\)/);
  assert.match(catalogue, /const favourites =/);
  assert.match(catalogue, /const cartProducts =/);
});

test("unavailable items stay visible but are not added to the basket", () => {
  assert.match(shop, /สินค้าหมดชั่วคราว/);
  assert.match(shop, /product\.isOutOfStock \? \(/);
  assert.match(shop, /if \(product\.isOutOfStock && direction > 0\) return/);
  assert.match(shop, /const hasUnavailableCartItems = cartProducts\.some/);
  assert.match(shop, /disabled=\{cartProducts\.length === 0 \|\| hasUnavailableCartItems\}/);
  assert.match(shop, /delete nextCart\[product\.id\]/);
  assert.match(shop, /นำออกจากตะกร้า/);
});

test("checkout validates the live flag server-side, not just the customer card", () => {
  assert.match(checkout, /is_customer_out_of_stock/);
  assert.match(checkout, /products\.filter\(product => isCustomerOutOfStock\(product\)\)/);
  assert.match(checkout, /สินค้าหมดชั่วคราว กรุณากลับไปนำออกจากตะกร้า/);
  assert.match(checkout, /unavailableProduct \? 409 : 500/);
});

test("nine-digit stock input also resolves legacy SKUs stored without leading zeroes", () => {
  assert.match(api, /sku\.replace\(\/\^0\+\/, ""\) \|\| "0"/);
  assert.match(api, /\.eq\("catalogue_sku_key", catalogueSkuKey\(sku\)\)/);
  assert.match(api, /\.eq\("catalogue_sku_key", catalogueSkuKey\(body\.sku\)\)/);
  assert.match(api, /sku: body\.sku, productName:/);
});
