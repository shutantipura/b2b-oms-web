import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = path => readFileSync(new URL("../"+path,import.meta.url),"utf8");
const home = read("app/login/page.tsx");
const tabs = read("components/StaffRegistryTabs.tsx");
const line = read("components/LineAccountEditor.tsx");
const devices = read("app/staff/devices/page.tsx");
const nav = read("components/OmsWorkspace.tsx");

test("Employees, LINE approvals and store devices share the compact staff tab bar",()=>{
  assert.match(tabs,/href: "\/staff",/);
  assert.match(tabs,/href: "\/staff\/line-pending",/);
  assert.match(tabs,/href: "\/staff\/devices",/);
  assert.match(tabs,/grid-cols-3/);
  assert.match(tabs,/aria-current=\{active === tab.id/);
  assert.match(line,/StaffRegistryTabs active=\{directory\} pendingCount=\{pendingCount\}/);
  assert.match(devices,/StaffRegistryTabs active="devices"/);
  assert.match(home,/href: "\/staff", description: "[^"]*อุปกรณ์หน้าร้าน/);
  assert.doesNotMatch(home,/href: "\/terminals"/);
});
test("Device bookmarks still work and legacy management routes belong to Staff",()=>{
  assert.match(read("app/terminals/page.tsx"),/redirect\("\/staff\/devices"\)/);
  assert.match(nav,/matchesRoute\(pathname, href\)/);
  assert.match(nav,/href === "\/staff" && \["\/line-access", "\/terminals", "\/device-accounts", "\/alarm-stations"\]/);
});
test("Device pairing, permissions, live status, reissue, activation and deactivation remain available",()=>{
  assert.match(devices,/managerRequest\("\/api\/admin\/terminals"\)/);
  assert.match(devices,/taskPermissions:stages/);
  assert.match(devices,/setInterval\(\(\)=>void refresh\(\),20000\)/);
  assert.match(devices,/reissueStaffId:staffId/);
  assert.match(devices,/activateStaffId:staffId/);
  assert.match(devices,/stationId:item.id/);
  assert.match(devices,/staffId:item.staffId/);
  assert.match(devices,/navigator.clipboard\?\.writeText\(code\)/);
  assert.match(devices,/15 นาที/);
  assert.match(devices,/Authorization:`Bearer \$\{session.access_token\}`/);
});
