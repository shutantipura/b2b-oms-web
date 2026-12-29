import Link from "next/link";

type Tab = "shops" | "cv-accounts" | "line-accounts";
const tabs: Array<{id: Tab; label: string}> = [
  { id: "shops", label: "ร้านค้า" },
  { id: "cv-accounts", label: "บัญชี CV" },
  { id: "line-accounts", label: "บัญชี LINE" },
];

export default function CustomerRegistryTabs({ active, isManager }: { active: Tab; isManager: boolean }) {
  const visible = tabs.filter(tab => tab.id !== "line-accounts" || isManager);
  return <nav aria-label="จัดการลูกค้า" className={`grid ${isManager ? "grid-cols-3" : "grid-cols-2"} gap-1 rounded-xl border border-[#D6E8E0] bg-white p-1`}>
    {visible.map(tab => <Link key={tab.id} href={`/customers/${tab.id}`}
      aria-current={active === tab.id ? "page" : undefined}
      className={`rounded-lg px-2 py-2.5 text-center text-sm font-black ${active === tab.id ? "bg-[#02B0AF] text-white" : "text-[#008F8D] hover:bg-[#EAF8F5]"}`}>
      {tab.label}
    </Link>)}
  </nav>;
}
