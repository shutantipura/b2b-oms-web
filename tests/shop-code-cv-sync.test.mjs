import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = p => readFileSync(new URL("../"+p,import.meta.url),"utf8");
const sql = read("sql/shop_code_matches_linked_cv_20261230.sql");
const shops = read("app/customers/shops/page.tsx");
const api = read("app/api/customer-registry/shops/route.ts");
const detail = read("app/customers/[customerCode]/page.tsx");

test("A CV assignment sets the OMS code while preserving the UUID and existing billing mirrors",()=>{
  assert.match(sql,/NEW.customer_code := v_number/);
  assert.match(sql,/c.customer_code IS DISTINCT FROM cv.cv_number/);
  assert.match(sql,/UPDATE public.customers c SET cv_account_id=c.cv_account_id/);
  assert.match(sql,/NEW.has_no_cv := \(v_status IS DISTINCT FROM 'approved'\)/);
  assert.match(sql,/NEW.active_cv_number := CASE WHEN NEW.has_no_cv THEN null ELSE v_number END/);
  assert.match(sql,/NEW.cv_card_storage_path := v_card/);
  assert.doesNotMatch(sql,/SET\s+id\s*=|DELETE FROM public.customers/i);
});
test("No-CV codes remain stable unless a CV link is removed; direct code edits are rejected",()=>{
  assert.match(sql,/IF TG_OP = 'UPDATE' AND OLD.cv_account_id IS NOT NULL THEN/);
  assert.match(sql,/NEW.customer_code := 'SHOP-' \|\| upper\(replace\(NEW.id::text, '-', ''\)\)/);
  assert.match(sql,/NEW.customer_code IS DISTINCT FROM OLD.customer_code/);
  assert.match(sql,/AFTER UPDATE OF cv_number ON public.cv_accounts/);
  assert.match(sql,/A shop may only link an approved active CV account/);
});
test("The UI prevents selecting another shop's CV and explains uniqueness errors",()=>{
  assert.match(shops,/other.cv_account_id===cv.id\|\|other.customer_code===cv.cv_number/);
  assert.match(shops,/disabled=\{usedByAnotherShop\}/);
  assert.match(api,/error\?\.code==="23505"/);
  assert.match(api,/status:409/);
  assert.match(detail,/รหัสร้าน OMS ตรงกับเลข CV ที่เชื่อมไว้/);
  assert.doesNotMatch(detail,/customer_code:\s*nextCustomerCode|customerCodeInput/);
});
