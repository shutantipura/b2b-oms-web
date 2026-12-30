import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../app/login/page.tsx", import.meta.url), "utf8");

test("Manager home navigation prioritizes everyday work while grouping employee and device management", () => {
  const match = source.match(/const MANAGER_NAVIGATION: NavigationItem\[\] = \[([\s\S]*?)\n\];/);
  assert.ok(match, "Manager navigation must be defined");
  const hrefs = [...match[1].matchAll(/href: "([^"]+)"/g)].map(item => item[1]);
  assert.deepEqual(hrefs, [
    "/tasks", // Main daily-work CTA, excluded from shortcut cards
    "/orders",
    "/miniapp?portal=customer",
    "/customers",
    "/staff",
    "/catalog",
    "/stock-management",
    "/kpi",
    "/salesman/reviews",
  ]);
  assert.match(source, /isManager \? "grid grid-cols-2 gap-3" : shortcuts.length/);
  assert.match(source, /const STAFF_NAVIGATION = MANAGER_NAVIGATION.slice\(0, 2\)/);
  assert.match(source, /navigation.filter\(\(item\) => item.href === "\/orders"\)/);
  assert.match(source, /oms-dashboard-tile group relative flex min-h-\[130px\]/);
  assert.match(source, /index === 0 \? "h-1.5 w-9 rounded-full bg-\[#FDBC16\]"/);
});
