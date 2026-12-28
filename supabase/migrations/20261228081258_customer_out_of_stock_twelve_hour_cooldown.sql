-- Orderability cooldown: automatically reopen the SKU after twelve hours.
-- Existing product/price permissions remain unchanged; the task API uses the
-- service role only after validating an active manager or authorized task staff.
alter table public.products
  add column if not exists customer_out_of_stock_until timestamptz;

comment on column public.products.customer_out_of_stock_until is
  'Server-side expiry of a temporary customer ordering block; NULL when available.';

update public.products
set customer_out_of_stock_until = now() + interval '12 hours'
where is_customer_out_of_stock and customer_out_of_stock_until is null;

create index if not exists products_customer_oos_until_idx
  on public.products (customer_out_of_stock_until)
  where is_customer_out_of_stock;

create or replace function public.set_product_customer_out_of_stock(
  p_product_id uuid, p_out_of_stock boolean
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_sku text;
  v_name text;
  v_out_of_stock boolean;
  v_until timestamptz;
begin
  -- Existing manager callers remain compatible. The service role is used by
  -- the task API; ordinary staff cannot invoke this privileged write directly.
  if current_user <> 'service_role' and not public.can_read_product_costs() then
    raise exception 'Manager access required';
  end if;
  if p_product_id is null or p_out_of_stock is null then
    raise exception 'Product and availability state are required';
  end if;

  update public.products p
     set is_customer_out_of_stock = p_out_of_stock,
         customer_out_of_stock_until = case
           when not p_out_of_stock then null
           when p.is_customer_out_of_stock and p.customer_out_of_stock_until > now()
             then p.customer_out_of_stock_until
           else now() + interval '12 hours'
         end,
         catalogue_updated_at = now(),
         updated_at = now()
   where p.id = p_product_id
   returning p.sku, p.product_name, p.is_customer_out_of_stock, p.customer_out_of_stock_until
        into v_sku, v_name, v_out_of_stock, v_until;

  if not found then raise exception 'Product not found'; end if;

  return jsonb_build_object(
    'success', true, 'product_id', p_product_id, 'sku', v_sku,
    'product_name', v_name, 'is_out_of_stock', v_out_of_stock,
    'out_of_stock_until', v_until
  );
end;
$function$;

revoke all on function public.set_product_customer_out_of_stock(uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.set_product_customer_out_of_stock(uuid, boolean)
  to authenticated, service_role;

-- Catalog and checkout use the exact timestamp; this also clears the legacy
-- flag for any older clients and preserves a consistent physical DB state.
select cron.schedule('b2b-customer-stock-expiry', '* * * * *', $job$
  update public.products
     set is_customer_out_of_stock = false,
         customer_out_of_stock_until = null,
         catalogue_updated_at = now(),
         updated_at = now()
   where is_customer_out_of_stock
     and customer_out_of_stock_until <= now()
$job$);
