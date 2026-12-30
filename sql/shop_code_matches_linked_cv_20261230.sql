-- CV-linked shops use the CV number as the OMS code. The UUID remains the
-- immutable identity referenced by orders, special prices and LINE access.
-- No-CV shops retain their existing code until a CV is linked.
BEGIN;

LOCK TABLE public.cv_accounts, public.customers IN SHARE ROW EXCLUSIVE MODE;

CREATE OR REPLACE FUNCTION public.enforce_shop_cv_integrity()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $cv_code_integrity$
DECLARE v_status text; v_number text; v_card text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.customer_code IS DISTINCT FROM OLD.customer_code THEN
    RAISE EXCEPTION 'Shop code is managed automatically through the linked CV account';
  END IF;

  IF NEW.cv_account_id IS NULL THEN
    IF TG_OP = 'UPDATE' AND OLD.cv_account_id IS NOT NULL THEN
      -- Release the old CV number on unlink. A UUID-derived placeholder
      -- is stable and cannot overlap with a 10-digit CV number.
      NEW.customer_code := 'SHOP-' || upper(replace(NEW.id::text, '-', ''));
    END IF;
    NEW.has_no_cv := true;
    NEW.active_cv_number := null;
    NEW.cv_card_storage_path := null;
  ELSE
    SELECT status,cv_number,cv_card_storage_path INTO v_status,v_number,v_card
      FROM public.cv_accounts WHERE id=NEW.cv_account_id FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'CV account not found';
    END IF;
    IF TG_OP = 'INSERT' THEN
      IF v_status IS DISTINCT FROM 'approved' THEN
        RAISE EXCEPTION 'A shop may only link an approved active CV account';
      END IF;
    ELSIF NEW.cv_account_id IS DISTINCT FROM OLD.cv_account_id THEN
      IF v_status IS DISTINCT FROM 'approved' THEN
        RAISE EXCEPTION 'A shop may only link an approved active CV account';
      END IF;
    END IF;
    -- customers_customer_code_key already guarantees one shop per CV number.
    NEW.customer_code := v_number;
    NEW.has_no_cv := (v_status IS DISTINCT FROM 'approved');
    NEW.active_cv_number := CASE WHEN NEW.has_no_cv THEN null ELSE v_number END;
    -- Keep the legacy billing mirror and CV Card available as before.
    NEW.cv_card_storage_path := v_card;
  END IF;
  RETURN NEW;
END $cv_code_integrity$;
REVOKE ALL ON FUNCTION public.enforce_shop_cv_integrity() FROM PUBLIC,anon,authenticated;

-- If a CV number is administratively corrected in the future, refresh the
-- linked shop in the same transaction. Existing CV status and photo workflows
-- already refresh the shop through enforce_shop_cv_integrity().
CREATE OR REPLACE FUNCTION public.sync_shop_code_on_cv_number_change()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER
SET search_path = ''
AS $cv_number_change$
BEGIN
  UPDATE public.customers SET cv_account_id=cv_account_id WHERE cv_account_id=NEW.id;
  RETURN NEW;
END $cv_number_change$;
REVOKE ALL ON FUNCTION public.sync_shop_code_on_cv_number_change() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER sync_shop_code_on_cv_number_change_trg
AFTER UPDATE OF cv_number ON public.cv_accounts
FOR EACH ROW WHEN (OLD.cv_number IS DISTINCT FROM NEW.cv_number)
EXECUTE FUNCTION public.sync_shop_code_on_cv_number_change();

-- Backfill only shops with a mismatch; their UUIDs and all foreign keys remain unchanged.
UPDATE public.customers c SET cv_account_id=c.cv_account_id
FROM public.cv_accounts cv
WHERE c.cv_account_id=cv.id AND c.customer_code IS DISTINCT FROM cv.cv_number;

DO $verify_cv_codes$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.customers c JOIN public.cv_accounts cv ON cv.id=c.cv_account_id
    WHERE c.customer_code IS DISTINCT FROM cv.cv_number
  ) THEN RAISE EXCEPTION 'Linked shop code must equal CV number'; END IF;
END $verify_cv_codes$;
COMMIT;
