import Link from "next/link";

type Tab = "employee" | "unassigned" | "devices";

const tabs: Array<{ id: Tab; href: string; label: string }> = [
  { id: "employee", href: "/staff", label: "พนักงาน" },
  { id: "unassigned", href: "/staff/line-pending", label: "รออนุมัติ LINE" },
  { id: "devices", href: "/staff/devices", label: "อุปกรณ์หน้าร้าน" },
];

export default function StaffRegistryTabs({ active, pendingCount = 0 }: { active: Tab; pendingCount?: number }) {
  return <nav aria-label="จัดการพนักงานและอุปกรณ์" className="grid grid-cols-3 gap-1 rounded-xl border border-[#D6E8E0] bg-white p-1">
    {tabs.map(tab => <Link key={tab.id} href={tab.href} aria-current={active === tab.id ? "page" : undefined}
      className={`flex min-h-10 items-center justify-center gap-1 rounded-lg px-1.5 py-2 text-center text-xs font-black sm:text-sm ${active === tab.id ? "bg-[#02B0AF] text-white" : "text-[#008F8D] hover:bg-[#EAF8F5]"}`}>
      {tab.label}{tab.id === "unassigned" && pendingCount > 0 && ` (${pendingCount})`}
    </Link>)}
  </nav>;
}
