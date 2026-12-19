-- Устарело. Каталог профессий задаётся только в categories_subcategories_seed.sql.
-- Этот файл больше не добавляет подкатегории: повторный запуск разъезжался со списком.
DO $$ BEGIN
  RAISE EXCEPTION 'Каталог задаётся только в categories_subcategories_seed.sql';
END $$;
