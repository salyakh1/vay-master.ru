-- Черновик. Не применять к рабочей БД без отдельного согласования.
-- Добавляет к заказу проверенные ID услуги и подкатегории.
-- Старые заказы остаются с текстовым category.

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS service_id UUID REFERENCES public.services(id),
  ADD COLUMN IF NOT EXISTS subcategory_id UUID REFERENCES public.subcategories(id),
  ADD COLUMN IF NOT EXISTS category_id UUID REFERENCES public.categories(id);

CREATE INDEX IF NOT EXISTS idx_orders_service_id ON public.orders(service_id);

-- Откат:
-- DROP INDEX IF EXISTS idx_orders_service_id;
-- ALTER TABLE public.orders DROP COLUMN IF EXISTS service_id;
-- ALTER TABLE public.orders DROP COLUMN IF EXISTS subcategory_id;
-- ALTER TABLE public.orders DROP COLUMN IF EXISTS category_id;

-- Проверка до:
-- SELECT column_name FROM information_schema.columns WHERE table_name = 'orders';
-- Проверка после:
-- SELECT id, category, service_id, subcategory_id, category_id FROM public.orders LIMIT 20;
