export type CustomerAvailability = {
  is_customer_out_of_stock: boolean;
  customer_out_of_stock_until: string | null;
};

// A flag from a legacy record without an expiry remains blocked until migrated.
export function isCustomerOutOfStock(product: CustomerAvailability, now = Date.now()): boolean {
  if (!product.is_customer_out_of_stock) return false;
  if (!product.customer_out_of_stock_until) return true;
  const until = Date.parse(product.customer_out_of_stock_until);
  return !Number.isFinite(until) || until > now;
}
