import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const catalog = read("app/catalog/page.tsx");
const editor = read("app/catalog/ManualMasterPriceEditor.tsx");
const control = read("components/OutOfStockControl.tsx");
const queue = read("app/tasks/page.tsx");
const confirmation = read("app/tasks/confirmation/[orderNumber]/page.tsx");
const picking = read("app/tasks/picking/[orderNumber]/page.tsx");

test("Price Book keeps manual prices and Excel but no longer contains stock controls", () => {
  assert.match(catalog, /<ManualMasterPriceEditor/);
  assert.match(catalog, /<CatalogExportButton/);
  assert.doesNotMatch(catalog, /catalog-master-availability|Out of Stock|<OutOfStockControl/);
  assert.match(editor, /adjust_product_master_price/);
  assert.match(editor, /search_master_price_adjustments/);
  assert.doesNotMatch(editor, /set_product_customer_out_of_stock|is_customer_out_of_stock|Out of Stock/);
});

test("stock control is available in both task detail pages and the two task queue sections", () => {
  assert.match(picking, /<OutOfStockControl/);
  assert.match(confirmation, /<OutOfStockControl/);
  assert.match(queue, /group\.stage === "confirmation" \|\| group\.stage === "picking"/);
  assert.match(queue, /canWork \|\| currentStaff\?\.account_type === "manager"/);
  assert.match(queue, /<OutOfStockControl/);
});

test("stock control uses a compact nine-digit input and a separate explicit action after lookup", () => {
  assert.match(control, /maxLength=\{9\}/);
  assert.match(control, /inputMode="numeric"/);
  assert.match(control, /value=\{sku\}/);
  assert.match(control, /product\.productName/);
  assert.match(control, /expiryFormatter/);
  assert.match(control, /if \(!allowed\) return null/);
  assert.match(control, /เปิดขายอีกครั้ง/);
});
