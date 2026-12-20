-- VAY-MASTER 03. Additive, never reseed the production catalog.
BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.product_categories, public.product_subcategories IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE vm03_parent(section text,slug text PRIMARY KEY,name text) ON COMMIT DROP;
INSERT INTO vm03_parent VALUES
('construction','concrete-site','Бетон и опалубка'),
('tools','access-equipment','Лестницы и подмости'),
('tools','site-machinery','Оборудование для стройплощадки'),
('tools','protective-gear','Спецодежда и средства защиты'),
('tools','measuring-lasers','Лазерные приборы и геодезия'),
('engineering','backup-power','Резервное питание и солнечная энергия'),
('engineering','stoves-sauna','Печи, камины и сауна'),
('auto','auto-climate','Автокондиционеры и климат-контроль'),
('auto','auto-body-paint','Автоэмали и кузовные материалы');
CREATE TEMP TABLE vm03_child(parent text,slug text PRIMARY KEY,name text) ON COMMIT DROP;
INSERT INTO vm03_child VALUES
('concrete-site','concrete-site-ready','Бетон товарный'),
('concrete-site','concrete-site-form','Щиты опалубки'),
('concrete-site','concrete-site-props','Стойки опалубки'),
('concrete-site','concrete-site-spacers','Фиксаторы арматуры'),
('concrete-site','concrete-site-additives','Добавки для бетона'),
('access-equipment','access-equipment-ladders','Приставные лестницы'),
('access-equipment','access-equipment-steps','Стремянки'),
('access-equipment','access-equipment-towers','Вышки-туры'),
('access-equipment','access-equipment-scaffolds','Строительные леса'),
('access-equipment','access-equipment-platforms','Рабочие платформы'),
('site-machinery','site-machinery-generators','Электрогенераторы'),
('site-machinery','site-machinery-plates','Виброплиты'),
('site-machinery','site-machinery-vibrators','Глубинные вибраторы'),
('site-machinery','site-machinery-pumps','Мотопомпы'),
('site-machinery','site-machinery-cutters','Штроборезы'),
('site-machinery','site-machinery-guns','Тепловые пушки'),
('protective-gear','protective-gear-helmets','Защитные каски'),
('protective-gear','protective-gear-gloves','Рабочие перчатки'),
('protective-gear','protective-gear-goggles','Защитные очки'),
('protective-gear','protective-gear-masks','Респираторы'),
('protective-gear','protective-gear-boots','Рабочая обувь'),
('protective-gear','protective-gear-harness','Страховочные привязи'),
('measuring-lasers','measuring-lasers-levels','Лазерные нивелиры'),
('measuring-lasers','measuring-lasers-range','Лазерные дальномеры'),
('measuring-lasers','measuring-lasers-optical','Оптические нивелиры'),
('measuring-lasers','measuring-lasers-stands','Штативы и рейки'),
('backup-power','backup-power-solar','Солнечные панели'),
('backup-power','backup-power-inverters','Инверторы питания'),
('backup-power','backup-power-ups','Источники бесперебойного питания'),
('backup-power','backup-power-battery','Стационарные аккумуляторы'),
('stoves-sauna','stoves-sauna-heaters','Печи для бани'),
('stoves-sauna','stoves-sauna-fireplaces','Каминные топки'),
('stoves-sauna','stoves-sauna-stones','Камни для сауны'),
('stoves-sauna','stoves-sauna-grates','Колосники и печные дверцы'),
('auto-climate','auto-climate-compressors','Компрессоры автокондиционеров'),
('auto-climate','auto-climate-condensers','Радиаторы автокондиционеров'),
('auto-climate','auto-climate-evaporators','Испарители автокондиционеров'),
('auto-climate','auto-climate-lines','Трубки автокондиционеров'),
('auto-climate','auto-climate-dryers','Осушители автокондиционеров'),
('auto-body-paint','auto-body-paint-enamels','Автоэмали'),
('auto-body-paint','auto-body-paint-primers','Автомобильные грунты'),
('auto-body-paint','auto-body-paint-putty','Кузовные шпатлёвки'),
('auto-body-paint','auto-body-paint-lacquers','Автомобильные лаки');
DO $$
BEGIN
 IF EXISTS (SELECT FROM vm03_parent a JOIN public.product_categories c ON a.slug=c.slug OR lower(trim(a.name))=lower(trim(c.name))
 WHERE (a.slug,a.name,a.section) IS DISTINCT FROM (c.slug,c.name,c.section)) THEN
 RAISE EXCEPTION 'Конфликт разделов каталога. Сверьте названия и коды'; END IF;
END $$;
INSERT INTO public.product_categories(section,slug,name)
 SELECT section,slug,name FROM vm03_parent ON CONFLICT(slug) DO NOTHING;
DO $$
BEGIN
 IF EXISTS (SELECT FROM vm03_child a JOIN public.product_categories c ON c.slug=a.parent
 JOIN public.product_subcategories s ON s.slug=a.slug OR (s.category_id=c.id AND lower(trim(a.name))=lower(trim(s.name)))
 WHERE (a.slug,a.name,c.id) IS DISTINCT FROM (s.slug,s.name,s.category_id)) THEN
 RAISE EXCEPTION 'Конфликт подкатегорий. Проверьте родительский раздел'; END IF;
END $$;
INSERT INTO public.product_subcategories(category_id,slug,name)
 SELECT c.id,a.slug,a.name FROM vm03_child a JOIN public.product_categories c ON c.slug=a.parent
 ON CONFLICT(slug) DO NOTHING;
COMMIT;
