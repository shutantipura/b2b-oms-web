"use client";

import { useEffect, useId, useState } from "react";
import { supabase } from "@/lib/supabase";

type Product = {
  sku: string;
  productName: string;
  outOfStock: boolean;
  until: string | null;
};

const endpoint = "/api/stock/customer-availability";

async function requestAvailability(sku?: string, outOfStock?: boolean) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("กรุณาเข้าสู่ระบบ");
  const headers: Record<string, string> = { Authorization: "Bearer " + token };
  const writing = outOfStock !== undefined;
  if (writing) headers["Content-Type"] = "application/json";
  const response = await fetch(endpoint + (!writing && sku ? "?sku=" + encodeURIComponent(sku) : ""), {
    method: writing ? "POST" : "GET", headers, cache: "no-store",
    ...(writing ? { body: JSON.stringify({ sku, outOfStock }) } : {}),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "ไม่สามารถดำเนินการได้");
  return result;
}

const expiryFormatter = new Intl.DateTimeFormat("th-TH", {
  timeZone: "Asia/Bangkok", day: "numeric", month: "short",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

export default function OutOfStockControl({ className = "" }: { className?: string }) {
  const id = useId();
  const [allowed, setAllowed] = useState(false);
  const [sku, setSku] = useState("");
  const [product, setProduct] = useState<Product | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const valid = /^[0-9]{9}$/.test(sku);

  useEffect(() => {
    let active = true;
    requestAvailability().then(result => { if (active) setAllowed(result.allowed === true); })
      .catch(() => { if (active) setAllowed(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!product?.outOfStock || !product.until) return;
    const until = Date.parse(product.until);
    if (!Number.isFinite(until)) return;
    const timer = window.setTimeout(() => {
      setProduct(current => current?.sku === product.sku && current.until === product.until
        ? { ...current, outOfStock: false, until: null } : current);
    }, Math.max(0, until - Date.now()));
    return () => window.clearTimeout(timer);
  }, [product]);

  async function search() {
    if (!valid || busy) return;
    setBusy(true);
    setProduct(null);
    setMessage("");
    try { setProduct(await requestAvailability(sku)); }
    catch (error) { setMessage(error instanceof Error ? error.message : "ค้นหาไม่สำเร็จ"); }
    finally { setBusy(false); }
  }

  async function changeAvailability() {
    if (!product || busy) return;
    const next = !product.outOfStock;
    setBusy(true);
    setMessage("");
    try { setProduct(await requestAvailability(product.sku, next)); }
    catch (error) { setMessage(error instanceof Error ? error.message : "บันทึกไม่สำเร็จ"); }
    finally { setBusy(false); }
  }

  if (!allowed) return null;

  return (
    <div className={`rounded-xl border border-[#DDEAEA] bg-white px-3 py-2.5 ${className}`}>
      <form onSubmit={event => { event.preventDefault(); void search(); }}
        className="flex flex-wrap items-center gap-2">
        <label htmlFor={id} className="text-xs font-bold text-[#17453F]">
          สินค้าหมด · 12 ชม.
        </label>
        <input id={id} aria-label="รหัสสินค้า 9 หลัก" type="text" inputMode="numeric"
          autoComplete="off" maxLength={9} value={sku} disabled={busy}
          placeholder="รหัส 9 หลัก"
          onChange={event => { setSku(event.target.value.replace(/[^0-9]/g, "").slice(0, 9)); setProduct(null); setMessage(""); }}
          className="min-h-9 w-32 rounded-lg border border-[#BBD9D2] bg-white px-2 text-sm tabular-nums outline-none focus:border-[#02B0AF]" />
        <button type="submit" disabled={!valid || busy}
          className="min-h-9 rounded-lg bg-[#007F80] px-3 text-xs font-bold text-white disabled:opacity-50">
          ค้นหา
        </button>
        {busy && <span role="status" className="text-xs text-gray-500">กำลังดำเนินการ...</span>}
      </form>
      {product && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#E4EEEE] pt-2">
          <div className="min-w-0 text-xs">
            <p className="font-bold text-[#17453F]">{product.productName} · {product.sku}</p>
            <p role="status" className={product.outOfStock ? "text-amber-800" : "text-[#007E75]"}>
              {product.outOfStock ? "สินค้าหมด" + (product.until ? " · ถึง " + expiryFormatter.format(new Date(product.until)) : "") : "พร้อมให้สั่งซื้อ"}
            </p>
          </div>
          <button type="button" disabled={busy} onClick={() => void changeAvailability()}
            className={`min-h-9 rounded-lg px-3 text-xs font-bold disabled:opacity-50 ${product.outOfStock
              ? "border border-[#BBD9D2] bg-[#E6F8F2] text-[#007E75]"
              : "bg-[#FFF0D6] text-[#986100]"}`}>
            {product.outOfStock ? "เปิดขายอีกครั้ง" : "ปิดรับออเดอร์ 12 ชม."}
          </button>
        </div>
      )}
      {message && <p role="alert" className="mt-1 text-xs text-red-700">{message}</p>}
    </div>
  );
}
