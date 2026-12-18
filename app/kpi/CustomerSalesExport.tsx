"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { bangkokSalesDate, customerSalesDates } from "@/lib/customerSalesReport";

export default function CustomerSalesExport() {
  const [today] = useState(() => bangkokSalesDate());
  const [start, setStart] = useState(() => today.slice(0, 8) + "01");
  const [end, setEnd] = useState(today);
  const [includeTest, setIncludeTest] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  let valid = false;
  try { valid = customerSalesDates(start, end).length > 0 && end <= today; } catch { /* Invalid range. */ }

  async function download() {
    if (!valid || exporting) return;
    setExporting(true);
    setError("");
    setSuccess("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error("กรุณาเข้าสู่ระบบอีกครั้ง");
      const params = new URLSearchParams({ start, end, includeTest: String(includeTest) });
      const response = await fetch("/api/admin/customer-sales?" + params.toString(), {
        headers: { Authorization: "Bearer " + session.access_token },
        cache: "no-store",
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error || "ไม่สามารถส่งออก Excel ได้");
      }
      if (!response.headers.get("content-type")?.includes("spreadsheetml.sheet"))
        throw new Error("รูปแบบไฟล์ไม่ถูกต้อง");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `customer_sales_${start}_${end}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
      setSuccess("จัดทำไฟล์ Excel แล้ว");
    } catch (err) {
      setError(err instanceof Error ? err.message : "ไม่สามารถส่งออก Excel ได้");
    } finally {
      setExporting(false);
    }
  }

  const fieldClass = "block h-10 w-full min-w-0 rounded-xl border border-[#C7DDD6] bg-white px-2 text-sm text-[#17453F] [color-scheme:light]";
  return (
    <section aria-label="ส่งออกยอดขายรายลูกค้า" className="mt-3 rounded-xl border border-[#C7DDD6] bg-white p-3 sm:p-4">
      <h4 className="text-sm font-extrabold text-[#17453F]">ยอดขายรายวันแยกตามลูกค้า</h4>
      <p className="mt-1 text-xs leading-5 text-[#52786F]">Excel · ลูกค้าเป็นแถว วันที่เป็นคอลัมน์ พร้อมยอดรวม (บาท)</p>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-end">
        <label className="min-w-0 text-xs font-bold text-[#52786F]">
          ตั้งแต่วันที่
          <input type="date" value={start} max={today} disabled={exporting}
            onChange={e => { setStart(e.target.value); setSuccess(""); setError(""); }}
            className={"mt-1 " + fieldClass} />
        </label>
        <label className="min-w-0 text-xs font-bold text-[#52786F]">
          ถึงวันที่
          <input type="date" value={end} max={today} disabled={exporting}
            onChange={e => { setEnd(e.target.value); setSuccess(""); setError(""); }}
            className={"mt-1 " + fieldClass} />
        </label>
        <button type="button" onClick={() => void download()} disabled={!valid || exporting}
          className="col-span-2 min-h-10 rounded-xl bg-[#007F80] px-4 py-2 text-sm font-extrabold text-white hover:bg-[#006B6D] disabled:cursor-not-allowed disabled:opacity-50">
          {exporting ? "กำลังจัดทำ Excel..." : "ดาวน์โหลด Excel"}
        </button>
      </div>
      <label className="mt-3 flex items-center gap-2 text-xs text-[#52786F]">
        <input type="checkbox" checked={includeTest} disabled={exporting}
          onChange={e => { setIncludeTest(e.target.checked); setSuccess(""); setError(""); }}
          className="h-4 w-4 accent-[#007F80]" />
        รวมลูกค้าทดสอบ (เพื่อเทียบกับ KPI)
      </label>
      {!valid && <p role="alert" className="mt-2 text-xs text-red-700">กรุณาเลือกช่วงวันที่ไม่เกิน 366 วัน และไม่เกินวันนี้</p>}
      {error && <p role="alert" className="mt-2 text-xs font-bold text-red-700">{error}</p>}
      {success && <p role="status" className="mt-2 text-xs font-bold text-[#007F80]">{success}</p>}
    </section>
  );
}
