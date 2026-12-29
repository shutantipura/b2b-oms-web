import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = path=>readFileSync(new URL(path,import.meta.url),"utf8");
const ui=read("../components/LineAccountEditor.tsx");
const tabs=read("../components/CustomerRegistryTabs.tsx");
const nav=read("../components/OmsWorkspace.tsx");
const customer=read("../app/customers/line-accounts/page.tsx");
const pending=read("../app/staff/line-pending/page.tsx");
import { belongsToLineDirectory } from "../lib/lineAccountDirectory.ts";
const sql=read("../sql/unified_line_role_onboarding.sql");
const home=read("../app/login/page.tsx");
const staff=read("../app/staff/page.tsx");
const staffSession=read("../app/api/line/staff-session/route.ts");
const lineCustomer=read("../app/api/line/customer/route.ts");
const access=read("../lib/server/lineCustomerAccess.ts");

test("Customers and Staff use the same LINE editor with distinct directories and a single approval queue",()=>{
 assert.match(home, /href: "\/staff"/);
 assert.doesNotMatch(home, /href: "\/line-access"/);
 assert.doesNotMatch(nav, /\{ href: "\/line-access"/);
 assert.match(staff, /directory="employee"/);
 assert.match(customer, /directory="customer"/);
 assert.match(pending, /directory="unassigned"/);
 assert.match(tabs, /id: "line-accounts"/);
 assert.match(ui, /href="\/staff\/line-pending"/);
 assert.match(ui, /get_line_roles_admin/);
 assert.match(ui, /set_line_account_role/);
 assert.match(ui, /belongsToLineDirectory\(u.role,directory\)/);
 assert.doesNotMatch(ui, /set_line_staff_access|set_line_customer_access|set_line_all_customer_access/);
});
test("each saved role belongs to exactly one directory, including unassigned accounts",()=>{
 for (const [role,expected] of [[null,"unassigned"],["customer","customer"],["manager","employee"],["staff","employee"],["salesman","employee"],["accountant","employee"]]) {
   assert.deepEqual(["customer","employee","unassigned"].filter(directory=>belongsToLineDirectory(role,directory)),[expected]);
 }
});
test("legacy LINE access URLs redirect to their replacement directories",()=>{
 for(const [path,destination] of [
   ["../app/line-access/page.tsx","/staff/line-pending"],
   ["../app/staff-access/page.tsx","/staff"],
   ["../app/customer-line-access/page.tsx","/customers/line-accounts"],
 ]){
   assert.ok(read(path).includes('redirect("'+destination+'")'));
 }
});
test("the customer LINE tab and account shortcuts remain Manager-only",()=>{
 const shops=read("../app/customers/shops/page.tsx");
 const cv=read("../app/customers/cv-accounts/page.tsx");
 const api=read("../app/api/customer-registry/shops/route.ts");
 assert.match(shops,/active="shops" isManager=\{isManager\}/);
 assert.match(cv,/active="cv-accounts" isManager=\{isManager\}/);
 assert.match(tabs,/tab.id !== "line-accounts" \|\| isManager/);
 assert.match(api,/isManager: staff.account_type==="manager"/);
 assert.match(shops,/shop.lineAccounts.map\(account=>isManager\?/);
 assert.match(customer,/initialAccountId=\{accountId\}/);
 assert.match(ui,/focusedAccountId&&u.id!==focusedAccountId/);
 assert.match(ui,/\[initialAccountId\]:true/);
 assert.match(sql,/IF NOT public.is_current_manager\(\) THEN RAISE EXCEPTION 'Manager authorization required'/);
});
test("LINE activation/deactivation remains available without deleting history",()=>{
 assert.match(ui,/async function setLineActive/);
 assert.match(ui,/set_line_user_active_status/);
 assert.match(ui,/if\(!active&&user.role\)/);
 assert.match(ui,/ปิดใช้งานบัญชี LINE/);
 assert.match(ui,/เปิดใช้งานบัญชี LINE/);
});
test("one role selector, with staff records created automatically",()=>{
 for(const role of ["manager","salesman","staff","customer"]) {
   assert.ok(ui.includes('id:"'+role+'"'));
 }
 assert.match(ui,/type Role = "manager" \| "salesman" \| "staff" \| "customer"/);
 assert.match(sql,/line_users_assigned_role_check/);
 assert.match(sql,/CREATE OR REPLACE FUNCTION public.set_line_account_role/);
 assert.match(sql,/INSERT INTO public.staff\(staff_code,staff_name,account_type,is_active\)/);
 assert.match(sql,/ON CONFLICT\(line_user_id\) DO UPDATE/);
});
test("granular staff tasks are granted atomically, and revoked on role changes",()=>{
 for(const stage of ["confirmation","picking","billing","delivery","payment_verification"]){
   assert.ok(ui.includes('id: "'+stage+'"'));
 }
 assert.match(ui,/selectedRole==="staff"/);
 assert.match(sql,/DELETE FROM public.staff_task_permissions WHERE staff_id=target_staff_id/);
 assert.match(sql,/ELSIF p_role='staff' THEN/);
 assert.match(sql,/IF p_role='manager' THEN/);
 assert.match(sql,/UPDATE public.staff_line_users SET is_authorized=false/);
});
test("customer permissions remain individually selected",()=>{
 assert.match(ui,/selectedRole==="customer"/);
 assert.match(ui,/draft.customerCodes.includes/);
 assert.match(ui,/selectedRole==="manager"\|\|selectedRole==="salesman"/);
 assert.match(sql,/INSERT INTO public.customer_line_users\(line_user_id,customer_id,can_order\)/);
 assert.match(sql,/UPDATE public.customer_line_users SET can_order=false/);
 assert.match(access,/identity.assigned_role === "staff"/);
 assert.match(access,/identity.assigned_role !== "customer"/);
});
test("staff sessions and manager privileges require current LINE role",()=>{
 assert.match(sql,/CREATE OR REPLACE FUNCTION public.is_current_manager/);
 assert.match(sql,/lu.assigned_role='manager'/);
 assert.match(sql,/CREATE OR REPLACE FUNCTION public.current_staff_id/);
 assert.match(sql,/lu.assigned_role=s.account_type/);
 assert.match(sql,/previous_staff_id=mgr_id/);
 assert.match(sql,/Cannot revoke the last Manager/);
 assert.match(staffSession,/lineIdentity.assigned_role !== staff.account_type/);
 assert.match(lineCustomer,/lineUser.assigned_role === staff.account_type/);
 assert.match(sql,/REVOKE EXECUTE ON FUNCTION public.set_line_staff_access/);
});
test("all four named mixed accounts stay Managers with all task stages",()=>{
 assert.match(sql,/S001','S005','S006','S021/);
 assert.match(sql,/DO \$keep_four_managers\$/);
 assert.match(sql,/All four named Manager LINE accounts are required/);
 assert.match(sql,/UPDATE public\.staff SET account_type='manager'/);
 assert.match(sql,/ON CONFLICT DO NOTHING/);
 const block=sql.slice(sql.indexOf("DO $keep_four_managers$"),sql.indexOf("END $keep_four_managers$"));
 assert.doesNotMatch(block,/account_type='staff'/);
});
test("dedicated Android terminals and legacy non-LINE staff remain authorized",()=>{
 assert.match(sql,/CREATE OR REPLACE FUNCTION public\.current_staff_id/);
 assert.match(sql,/s\.account_type='staff' AND NOT EXISTS/);
 assert.match(sql,/SELECT 1 FROM public\.staff_line_users previous_link/);
 assert.match(sql,/slu\.is_authorized AND lu\.is_active/);
 assert.match(sql,/lu\.assigned_role=s\.account_type/);
});
test("legacy direct RPCs cannot bypass unified LINE permission rules",()=>{
 for(const func of [
   "link_staff_line_user(uuid,text,text)",
   "set_staff_line_authorization(uuid,boolean)",
   "authorize_customer_line_user(text,uuid)",
   "revoke_customer_line_user(text,uuid)",
   "set_line_user_internal_name(uuid,text)"
 ]){
   assert.ok(sql.includes("REVOKE EXECUTE ON FUNCTION public."+func+" FROM PUBLIC,anon,authenticated"));
 }
});
test("legacy shared staff accounts are split without deleting past task history",()=>{
 assert.match(sql,/One staff identity per authorized LINE account/);
 assert.match(sql,/new_staff,stage FROM public.staff_task_permissions/);
 assert.match(sql,/UPDATE public.staff_line_users SET staff_id=new_staff/);
 assert.doesNotMatch(sql,/DELETE FROM public.staff WHERE/);
});
