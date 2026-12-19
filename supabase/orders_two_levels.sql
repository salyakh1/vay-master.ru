-- VAY-MASTER. Apply in staging before deploying the new order form.
-- Prerequisites: orders, profiles, categories, subcategories, profile_subcategories,
-- notifications, geocoding, master_location_notifications, payment_sessions (if paid).
BEGIN;

-- Fail before changing the schema if the notification prerequisites are missing.
DO $$
BEGIN
  IF to_regprocedure('public.calculate_distance_km(double precision,double precision,double precision,double precision)') IS NULL THEN
    RAISE EXCEPTION 'Требуется функция расчёта расстояния из master_location_notifications.sql';
  END IF;
  PERFORM p.master_lat,p.master_lng,p.service_radius_km,ps.profile_id,ps.subcategory_id,
          n.user_id,n.order_id,n.type,o.lat,o.lng,o.city
    FROM public.profiles p, public.profile_subcategories ps, public.notifications n, public.orders o
    WHERE false;
END $$;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS category_id uuid REFERENCES public.categories(id),
  ADD COLUMN IF NOT EXISTS subcategory_id uuid REFERENCES public.subcategories(id),
  ADD COLUMN IF NOT EXISTS subcategory_name text;

CREATE INDEX IF NOT EXISTS orders_by_subcategory_time ON public.orders(subcategory_id, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_by_category_time ON public.orders(category_id, created_at DESC);

-- Preserve old orders, including old image arrays. Validate new writes only.
CREATE OR REPLACE FUNCTION public.check_order_path_and_photos()
RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  root_name text;
  child_name text;
  previous_payment boolean := false;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.images IS DISTINCT FROM OLD.images AND coalesce(cardinality(NEW.images),0) > 3 THEN
      RAISE EXCEPTION 'Допускается до 3 фотографий';
    END IF;
    IF NEW.category_id IS NOT DISTINCT FROM OLD.category_id AND
       NEW.subcategory_id IS NOT DISTINCT FROM OLD.subcategory_id AND
       NEW.category IS NOT DISTINCT FROM OLD.category AND
       NEW.subcategory_name IS NOT DISTINCT FROM OLD.subcategory_name AND
       (to_jsonb(NEW)->>'service_id') IS NOT DISTINCT FROM (to_jsonb(OLD)->>'service_id') THEN
      RETURN NEW;
    END IF;
  END IF;

  -- Old paid drafts in progress retain their original terms and photos.
  -- The webhook supplies the old payment session UUID as the order UUID.
  IF TG_OP = 'INSERT' AND current_user = 'service_role' AND
     NEW.category_id IS NULL AND NEW.subcategory_id IS NULL AND
     to_regclass('public.payment_sessions') IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.payment_sessions s
      WHERE s.id=NEW.id AND s.user_id=NEW.client_id AND s.status='processing'
        AND s.kind='order_publication' AND s.created_order_id IS NULL
        AND NOT (s.payload ?| ARRAY['category_id','subcategory_id'])
        AND s.payload->>'title'=NEW.title AND s.payload->>'category'=NEW.category
    ) INTO previous_payment;
    IF previous_payment THEN RETURN NEW; END IF;
  END IF;

  IF TG_OP='INSERT' AND coalesce(cardinality(NEW.images),0)>3 THEN
    RAISE EXCEPTION 'Допускается до 3 фотографий';
  END IF;
  IF (to_jsonb(NEW)->>'service_id') IS NOT NULL THEN
    RAISE EXCEPTION 'Допускаются только категория и подкатегория';
  END IF;
  SELECT c.name, s.name INTO root_name, child_name FROM public.subcategories s
    JOIN public.categories c ON c.id = s.category_id
    WHERE c.id=NEW.category_id AND s.id=NEW.subcategory_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Выберите подкатегорию указанной категории'; END IF;
  NEW.category := root_name;
  NEW.subcategory_name := child_name;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS orders_check_path_photos ON public.orders;
CREATE TRIGGER orders_check_path_photos BEFORE INSERT OR UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.check_order_path_and_photos();

-- One recipient per matching profile. Keep existing area and author exclusions.
CREATE OR REPLACE FUNCTION public.notify_masters_on_new_order()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.status NOT IN ('open','new') THEN RETURN NEW; END IF;
  INSERT INTO public.notifications(user_id,type,order_id,title,message)
    SELECT DISTINCT p.id,'new_order_match',NEW.id,'Новый заказ по вашему направлению',
           '«'|| NEW.title ||'» · '||concat_ws(' → ', NEW.category, NEW.subcategory_name)
           || CASE WHEN nullif(NEW.city,'') IS NULL THEN '' ELSE ' · '||NEW.city END
      FROM public.profile_subcategories ps
      JOIN public.profiles p ON p.id=ps.profile_id
      JOIN public.subcategories s ON s.id=ps.subcategory_id
      JOIN public.categories c ON c.id=s.category_id
     WHERE p.role='master' AND p.id<>NEW.client_id
       AND (s.id=NEW.subcategory_id OR (NEW.subcategory_id IS NULL AND c.name=NEW.category))
       AND (p.master_lat IS NULL OR p.master_lng IS NULL OR NEW.lat IS NULL OR NEW.lng IS NULL OR
           public.calculate_distance_km(p.master_lat,p.master_lng,NEW.lat,NEW.lng)<=coalesce(p.service_radius_km,50))
  ON CONFLICT (user_id,order_id,type) DO NOTHING;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trigger_notify_masters_on_new_order ON public.orders;
CREATE TRIGGER trigger_notify_masters_on_new_order AFTER INSERT ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.notify_masters_on_new_order();

NOTIFY pgrst, 'reload schema';
COMMIT;
