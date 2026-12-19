-- Единый каталог профессий. Один файл, других вставок в categories/subcategories/services нет.
-- Правило имени: услугу можно понять без родителя. Дом и автомобиль не делят одно слово.
-- Кондиционер дома — категория «Кондиционеры и вентиляция дома».
-- Кондиционер машины — подкатегория «Автокондиционер» внутри «Автосервис».
-- Выполнение стирает старое дерево и отметки мастеров на старых услугах.
-- Запустить один раз в Supabase SQL Editor после categories_subcategories_schema.sql.

DELETE FROM public.profile_services;
DELETE FROM public.profile_subcategories;
DELETE FROM public.services;
DELETE FROM public.subcategories;
DELETE FROM public.categories;

INSERT INTO public.categories (name, slug, sort_order) VALUES
('Электрика', 'elektrika', 1),
('Сантехника', 'santehnika', 2),
('Отопление', 'otoplenie', 3),
('Кондиционеры и вентиляция дома', 'kondicionery-dom', 4),
('Отделка', 'otdelka', 5),
('Окна и двери', 'okna-dveri', 6),
('Кровля', 'krovlya', 7),
('Мастер на час', 'master-na-chas', 8),
('Строительные работы', 'stroika', 9),
('Разнорабочие', 'raznorabochie', 10),
('Сварка', 'svarka', 11),
('Благоустройство участка', 'blagoustrojstvo', 12),
('Вода на участке', 'voda-uchastok', 13),
('Канализация участка', 'kanalizaciya-uchastok', 14),
('Вывоз мусора', 'vyvoz-musora', 15),
('Бани и сауны', 'bani', 16),
('Автосервис', 'autoservice', 17),
('Автоподбор', 'avtopodbor', 18),
('Автоперевозки', 'avtoperevozki', 19),
('Грузоперевозки', 'gruzoperevozki', 20),
('Грузчики', 'gruzchiki', 21),
('Спецтехника', 'spectehnika', 22),
('Клининг', 'klining', 23),
('Высотные работы', 'vysotnye-raboty', 24),
('Охрана', 'ohrana', 25),
('Художественная ковка', 'kovka', 26),
('Дизайн и проектирование', 'dizajn', 27),
('Ремонт бытовой и цифровой техники', 'remont-tehniki', 28);

-- Электрика
INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Кабель и щит', 'el-kabel', 1 FROM public.categories c WHERE c.slug = 'elektrika';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'elektrika' AND s.slug = 'el-kabel'
CROSS JOIN LATERAL (VALUES ('Прокладка кабеля в квартире','el-kabel-kv',1),('Прокладка кабеля в доме','el-kabel-dom',2),('Сборка электрощита','el-shchit',3),('Заземление','el-zazemlenie',4)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Розетки и свет', 'el-svet', 2 FROM public.categories c WHERE c.slug = 'elektrika';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'elektrika' AND s.slug = 'el-svet'
CROSS JOIN LATERAL (VALUES ('Замена розетки','el-rozetka',1),('Замена выключателя','el-vyklyuchatel',2),('Установка светильника','el-svetilnik',3),('Установка люстры','el-lyustra',4)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Подключение техники', 'el-tehnika', 3 FROM public.categories c WHERE c.slug = 'elektrika';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'elektrika' AND s.slug = 'el-tehnika'
CROSS JOIN LATERAL (VALUES ('Подключение электроплиты','el-plita',1),('Подключение варочной панели','el-panel',2),('Подключение духового шкафа','el-duhovka',3)) AS v(n, sl, ord);

-- Сантехника
INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Разводка в помещении', 'san-razvodka', 1 FROM public.categories c WHERE c.slug = 'santehnika';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'santehnika' AND s.slug = 'san-razvodka'
CROSS JOIN LATERAL (VALUES ('Разводка воды в квартире','san-voda-kv',1),('Разводка канализации в квартире','san-kan-kv',2),('Установка коллектора воды','san-kollektor',3)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Приборы', 'san-pribory', 2 FROM public.categories c WHERE c.slug = 'santehnika';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'santehnika' AND s.slug = 'san-pribory'
CROSS JOIN LATERAL (VALUES ('Установка унитаза','san-unitaz',1),('Установка раковины','san-rakovina',2),('Установка ванны','san-vanna',3),('Установка душевой кабины','san-dush',4),('Замена смесителя','san-smesitel',5),('Установка полотенцесушителя','san-polotencesushitel',6),('Установка фильтра питьевой воды','san-filtr-pitya',7)) AS v(n, sl, ord);

-- Отопление
INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Радиаторы', 'ot-radiatory', 1 FROM public.categories c WHERE c.slug = 'otoplenie';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'otoplenie' AND s.slug = 'ot-radiatory'
CROSS JOIN LATERAL (VALUES ('Монтаж радиатора отопления','ot-montazh-rad',1),('Замена радиатора отопления','ot-zamena-rad',2),('Промывка системы отопления','ot-promyvka',3)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Котлы', 'ot-kotly', 2 FROM public.categories c WHERE c.slug = 'otoplenie';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'otoplenie' AND s.slug = 'ot-kotly'
CROSS JOIN LATERAL (VALUES ('Установка газового котла','ot-gaz-kotel',1),('Установка электрического котла','ot-el-kotel',2),('Обвязка котельной','ot-kotelnaya',3)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Тёплый пол', 'ot-pol', 3 FROM public.categories c WHERE c.slug = 'otoplenie';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'otoplenie' AND s.slug = 'ot-pol'
CROSS JOIN LATERAL (VALUES ('Водяной тёплый пол','ot-pol-voda',1),('Электрический тёплый пол','ot-pol-elektro',2)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Бытовой газ', 'ot-gaz', 4 FROM public.categories c WHERE c.slug = 'otoplenie';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'otoplenie' AND s.slug = 'ot-gaz'
CROSS JOIN LATERAL (VALUES ('Подключение газовой плиты','ot-gaz-plita',1),('Подключение газовой колонки','ot-gaz-kolonka',2)) AS v(n, sl, ord);

-- Кондиционеры и вентиляция дома
INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Домашний кондиционер', 'dom-kond', 1 FROM public.categories c WHERE c.slug = 'kondicionery-dom';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'kondicionery-dom' AND s.slug = 'dom-kond'
CROSS JOIN LATERAL (VALUES ('Установка сплит-системы','dom-split',1),('Диагностика домашнего кондиционера','dom-diag',2),('Заправка домашнего кондиционера','dom-zapravka',3),('Чистка домашнего кондиционера','dom-chistka',4),('Ремонт домашнего кондиционера','dom-remont',5)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Наружный блок', 'dom-naruzhnyj', 2 FROM public.categories c WHERE c.slug = 'kondicionery-dom';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'kondicionery-dom' AND s.slug = 'dom-naruzhnyj'
CROSS JOIN LATERAL (VALUES ('Установка наружного блока на фасаде','dom-blok-fasad',1),('Установка наружного блока на высоте','dom-blok-vysota',2)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Вентиляция помещения', 'dom-vent', 3 FROM public.categories c WHERE c.slug = 'kondicionery-dom';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'kondicionery-dom' AND s.slug = 'dom-vent'
CROSS JOIN LATERAL (VALUES ('Монтаж кухонной вытяжки','dom-vytyazhka',1),('Монтаж приточной вентиляции','dom-pritochka',2),('Установка рекуператора','dom-rekuperator',3),('Чистка вентиляции в помещении','dom-chistka-vent',4)) AS v(n, sl, ord);

-- Отделка
INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Штукатурка', 'otd-shtuk', 1 FROM public.categories c WHERE c.slug = 'otdelka';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'otdelka' AND s.slug = 'otd-shtuk'
CROSS JOIN LATERAL (VALUES ('Штукатурка стен по маякам','otd-mayaki',1),('Декоративная штукатурка','otd-dekor',2),('Шпаклёвка стен','otd-shpaklevka',3)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Плитка', 'otd-plitka', 2 FROM public.categories c WHERE c.slug = 'otdelka';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'otdelka' AND s.slug = 'otd-plitka'
CROSS JOIN LATERAL (VALUES ('Укладка плитки на стену','otd-plitka-stena',1),('Укладка плитки на пол','otd-plitka-pol',2),('Укладка керамогранита','otd-keramogranit',3),('Укладка мозаики','otd-mozaika',4),('Затирка швов плитки','otd-zatirka',5),('Замена разбитой плитки','otd-zamena-plitki',6)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Полы', 'otd-poly', 3 FROM public.categories c WHERE c.slug = 'otdelka';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'otdelka' AND s.slug = 'otd-poly'
CROSS JOIN LATERAL (VALUES ('Полусухая стяжка пола','otd-styazhka',1),('Наливной пол','otd-nalivnoj',2),('Укладка ламината','otd-laminat',3),('Укладка линолеума','otd-linoleum',4)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Стены', 'otd-steny', 4 FROM public.categories c WHERE c.slug = 'otdelka';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'otdelka' AND s.slug = 'otd-steny'
CROSS JOIN LATERAL (VALUES ('Поклейка обоев','otd-oboi',1),('Покраска стен','otd-pokraska',2),('Монтаж перегородки из гипсокартона','otd-gkl-stena',3)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Потолки', 'otd-potolki', 5 FROM public.categories c WHERE c.slug = 'otdelka';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'otdelka' AND s.slug = 'otd-potolki'
CROSS JOIN LATERAL (VALUES ('Натяжной потолок','otd-natyazhnoj',1),('Потолок из гипсокартона','otd-gkl-potolok',2),('Покраска потолка','otd-pokraska-potolka',3)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Утепление', 'otd-uteplenie', 6 FROM public.categories c WHERE c.slug = 'otdelka';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'otdelka' AND s.slug = 'otd-uteplenie'
CROSS JOIN LATERAL (VALUES ('Утепление фасада','otd-fasad',1),('Утепление стен изнутри','otd-steny-vnutri',2)) AS v(n, sl, ord);

-- Окна и двери
INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Окна', 'ok-okna', 1 FROM public.categories c WHERE c.slug = 'okna-dveri';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'okna-dveri' AND s.slug = 'ok-okna'
CROSS JOIN LATERAL (VALUES ('Монтаж пластикового окна','ok-pvh',1),('Замена стеклопакета','ok-steklopaket',2),('Регулировка оконной фурнитуры','ok-furnitura',3),('Установка москитной сетки','ok-setka',4),('Остекление балкона','ok-balkon',5)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Двери', 'ok-dveri', 2 FROM public.categories c WHERE c.slug = 'okna-dveri';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'okna-dveri' AND s.slug = 'ok-dveri'
CROSS JOIN LATERAL (VALUES ('Монтаж входной двери','ok-vhod',1),('Монтаж межкомнатной двери','ok-mezhkom',2),('Замена дверного замка','ok-zamok',3)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Откосы', 'ok-otkosy', 3 FROM public.categories c WHERE c.slug = 'okna-dveri';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'okna-dveri' AND s.slug = 'ok-otkosy'
CROSS JOIN LATERAL (VALUES ('Пластиковые откосы','ok-otkos-plastik',1),('Штукатурные откосы','ok-otkos-shtuk',2),('Установка подоконника','ok-podokonnik',3)) AS v(n, sl, ord);

-- Кровля
INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Кровельное покрытие', 'kr-pokrytie', 1 FROM public.categories c WHERE c.slug = 'krovlya';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'krovlya' AND s.slug = 'kr-pokrytie'
CROSS JOIN LATERAL (VALUES ('Монтаж кровли','kr-montazh',1),('Ремонт кровли','kr-remont',2),('Укладка металлочерепицы','kr-metall',3),('Укладка мягкой кровли','kr-myagkaya',4),('Монтаж водосточной системы','kr-vodostok',5)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Крыша зимой', 'kr-zima', 2 FROM public.categories c WHERE c.slug = 'krovlya';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'krovlya' AND s.slug = 'kr-zima'
CROSS JOIN LATERAL (VALUES ('Уборка снега с крыши','kr-sneg',1),('Удаление сосулек','kr-sosulki',2),('Чистка водостоков на крыше','kr-vodostok-chistka',3)) AS v(n, sl, ord);

-- Мастер на час
INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Сборка', 'mch-sborka', 1 FROM public.categories c WHERE c.slug = 'master-na-chas';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'master-na-chas' AND s.slug = 'mch-sborka'
CROSS JOIN LATERAL (VALUES ('Сборка корпусной мебели','mch-mebel',1),('Сборка кухни','mch-kuhnya',2),('Навеска полок','mch-polki',3),('Навеска карниза','mch-karniz',4)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Мелкий ремонт', 'mch-melkij', 2 FROM public.categories c WHERE c.slug = 'master-na-chas';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'master-na-chas' AND s.slug = 'mch-melkij'
CROSS JOIN LATERAL (VALUES ('Ремонт дверного доводчика','mch-dovodchik',1),('Регулировка межкомнатной двери','mch-regulirovka-dveri',2),('Установка сушилки для белья','mch-sushilka',3)) AS v(n, sl, ord);

-- Строительные работы
INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Фундамент', 'st-fundament', 1 FROM public.categories c WHERE c.slug = 'stroika';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'stroika' AND s.slug = 'st-fundament'
CROSS JOIN LATERAL (VALUES ('Ленточный фундамент','st-lenta',1),('Фундаментная плита','st-plita',2),('Свайный фундамент','st-svai',3)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Кладка', 'st-kladka', 2 FROM public.categories c WHERE c.slug = 'stroika';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'stroika' AND s.slug = 'st-kladka'
CROSS JOIN LATERAL (VALUES ('Кладка кирпичных стен','st-kirpich',1),('Кладка газоблока','st-gazoblok',2),('Кладка пеноблока','st-penoblok',3),('Облицовка кирпичом','st-oblitsovka',4),('Кладка клинкера','st-klinker',5)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Бетон и проёмы', 'st-beton', 3 FROM public.categories c WHERE c.slug = 'stroika';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'stroika' AND s.slug = 'st-beton'
CROSS JOIN LATERAL (VALUES ('Монолитные работы','st-monolit',1),('Бетонная лестница','st-lestnica',2),('Алмазное бурение проёма','st-burenie',3),('Алмазная резка проёма','st-rezka',4)) AS v(n, sl, ord);

-- Разнорабочие
INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Подсобные работы', 'rz-podsob', 1 FROM public.categories c WHERE c.slug = 'raznorabochie';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'raznorabochie' AND s.slug = 'rz-podsob'
CROSS JOIN LATERAL (VALUES ('Подача материалов на объекте','rz-podacha',1),('Подготовка участка к работам','rz-podgotovka',2)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Демонтаж', 'rz-demontazh', 2 FROM public.categories c WHERE c.slug = 'raznorabochie';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'raznorabochie' AND s.slug = 'rz-demontazh'
CROSS JOIN LATERAL (VALUES ('Демонтаж перегородки','rz-peregorodka',1),('Демонтаж напольного покрытия','rz-pol',2),('Вынос мусора с объекта','rz-vynos',3)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Земля вручную', 'rz-zemlya', 3 FROM public.categories c WHERE c.slug = 'raznorabochie';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'raznorabochie' AND s.slug = 'rz-zemlya'
CROSS JOIN LATERAL (VALUES ('Копка траншеи вручную','rz-transheya',1),('Выравнивание участка вручную','rz-vyravnivanie',2)) AS v(n, sl, ord);

-- Сварка
INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Сварка металла', 'sv-metall', 1 FROM public.categories c WHERE c.slug = 'svarka';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'svarka' AND s.slug = 'sv-metall'
CROSS JOIN LATERAL (VALUES ('Электросварка','sv-elektro',1),('Аргонная сварка','sv-argon',2),('Сварка металлоконструкций','sv-konstrukcii',3),('Токарная обработка металла','sv-tokarka',4)) AS v(n, sl, ord);

-- Благоустройство участка
INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Озеленение', 'bl-ozelenenie', 1 FROM public.categories c WHERE c.slug = 'blagoustrojstvo';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'blagoustrojstvo' AND s.slug = 'bl-ozelenenie'
CROSS JOIN LATERAL (VALUES ('Укладка рулонного газона','bl-gazon',1),('Посадка растений','bl-posadka',2)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Вода на участке', 'bl-voda', 2 FROM public.categories c WHERE c.slug = 'blagoustrojstvo';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'blagoustrojstvo' AND s.slug = 'bl-voda'
CROSS JOIN LATERAL (VALUES ('Дренаж участка','bl-drenazh',1),('Ливневая канализация участка','bl-livnevka',2),('Монтаж автополива','bl-avtopoliv',3)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Дорожки', 'bl-dorozhki', 3 FROM public.categories c WHERE c.slug = 'blagoustrojstvo';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'blagoustrojstvo' AND s.slug = 'bl-dorozhki'
CROSS JOIN LATERAL (VALUES ('Укладка тротуарной плитки','bl-trotuar',1),('Укладка брусчатки','bl-bruschatka',2),('Отмостка вокруг дома','bl-otmostka',3)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Заборы', 'bl-zabory', 4 FROM public.categories c WHERE c.slug = 'blagoustrojstvo';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'blagoustrojstvo' AND s.slug = 'bl-zabory'
CROSS JOIN LATERAL (VALUES ('Забор из профнастила','bl-profnastil',1),('Забор из сетки-рабицы','bl-rabica',2),('Забор из металлического штакетника','bl-shtaketnik',3)) AS v(n, sl, ord);

-- Вода на участке
INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Скважина', 'vd-skvazhina', 1 FROM public.categories c WHERE c.slug = 'voda-uchastok';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'voda-uchastok' AND s.slug = 'vd-skvazhina'
CROSS JOIN LATERAL (VALUES ('Бурение скважины на воду','vd-burenie',1),('Обустройство скважины','vd-obustrojstvo',2),('Установка насоса в скважину','vd-nasos',3)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Колодец', 'vd-kolodec', 2 FROM public.categories c WHERE c.slug = 'voda-uchastok';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'voda-uchastok' AND s.slug = 'vd-kolodec'
CROSS JOIN LATERAL (VALUES ('Копка колодца','vd-kopka',1),('Чистка колодца','vd-chistka',2)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Привоз воды', 'vd-privoz', 3 FROM public.categories c WHERE c.slug = 'voda-uchastok';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'voda-uchastok' AND s.slug = 'vd-privoz'
CROSS JOIN LATERAL (VALUES ('Доставка технической воды','vd-teh',1),('Доставка питьевой воды','vd-pityevaya',2)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Очистка скважинной воды', 'vd-ochistka', 4 FROM public.categories c WHERE c.slug = 'voda-uchastok';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'voda-uchastok' AND s.slug = 'vd-ochistka'
CROSS JOIN LATERAL (VALUES ('Установка фильтра на скважину','vd-filtr',1)) AS v(n, sl, ord);

-- Канализация участка
INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Откачка', 'kn-otkachka', 1 FROM public.categories c WHERE c.slug = 'kanalizaciya-uchastok';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'kanalizaciya-uchastok' AND s.slug = 'kn-otkachka'
CROSS JOIN LATERAL (VALUES ('Откачка выгребной ямы','kn-yama',1),('Откачка септика','kn-septik-otkachka',2)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Септик', 'kn-septik', 2 FROM public.categories c WHERE c.slug = 'kanalizaciya-uchastok';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'kanalizaciya-uchastok' AND s.slug = 'kn-septik'
CROSS JOIN LATERAL (VALUES ('Обслуживание септика','kn-obsluzhivanie',1),('Ремонт септика','kn-remont',2)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Трубы', 'kn-truby', 3 FROM public.categories c WHERE c.slug = 'kanalizaciya-uchastok';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'kanalizaciya-uchastok' AND s.slug = 'kn-truby'
CROSS JOIN LATERAL (VALUES ('Прочистка канализационной трубы','kn-prochistka',1),('Гидродинамическая прочистка трубы','kn-gidro',2)) AS v(n, sl, ord);

-- Вывоз мусора
INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Вывоз', 'vm-vyvoz', 1 FROM public.categories c WHERE c.slug = 'vyvoz-musora';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'vyvoz-musora' AND s.slug = 'vm-vyvoz'
CROSS JOIN LATERAL (VALUES ('Вывоз строительного мусора контейнером','vm-stroj',1),('Вывоз крупногабаритного мусора','vm-kgm',2),('Контейнер для мусора 8 кубометров','vm-8m',3)) AS v(n, sl, ord);

-- Бани и сауны
INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Баня', 'bn-banya', 1 FROM public.categories c WHERE c.slug = 'bani';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'bani' AND s.slug = 'bn-banya'
CROSS JOIN LATERAL (VALUES ('Строительство бани','bn-stroika',1),('Отделка парной','bn-parnaya',2),('Установка печи в бане','bn-pech',3)) AS v(n, sl, ord);

-- Автосервис
INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Двигатель автомобиля', 'av-dvigatel', 1 FROM public.categories c WHERE c.slug = 'autoservice';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'autoservice' AND s.slug = 'av-dvigatel'
CROSS JOIN LATERAL (VALUES ('Капитальный ремонт двигателя автомобиля','av-kapremont',1),('Замена ремня ГРМ','av-grm',2),('Диагностика двигателя автомобиля','av-diag-dvig',3)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Кузов автомобиля', 'av-kuzov', 2 FROM public.categories c WHERE c.slug = 'autoservice';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'autoservice' AND s.slug = 'av-kuzov'
CROSS JOIN LATERAL (VALUES ('Рихтовка кузова','av-rihtovka',1),('Покраска кузова','av-pokraska',2),('Удаление вмятин без покраски','av-pdr',3)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Колёса', 'av-kolesa', 3 FROM public.categories c WHERE c.slug = 'autoservice';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'autoservice' AND s.slug = 'av-kolesa'
CROSS JOIN LATERAL (VALUES ('Шиномонтаж легкового автомобиля','av-shinomontazh',1),('Балансировка колёс','av-balans',2),('Ремонт прокола шины','av-prokol',3)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Электрика автомобиля', 'av-elektrika', 4 FROM public.categories c WHERE c.slug = 'autoservice';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'autoservice' AND s.slug = 'av-elektrika'
CROSS JOIN LATERAL (VALUES ('Диагностика электрики автомобиля','av-diag-el',1),('Ремонт проводки автомобиля','av-provodka',2),('Замена аккумулятора автомобиля','av-akb',3)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Коробка передач', 'av-kpp', 5 FROM public.categories c WHERE c.slug = 'autoservice';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'autoservice' AND s.slug = 'av-kpp'
CROSS JOIN LATERAL (VALUES ('Ремонт механической коробки передач','av-mkpp',1),('Ремонт автоматической коробки передач','av-akpp',2),('Замена сцепления','av-sceplenie',3)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Ходовая и тормоза', 'av-hodovaya', 6 FROM public.categories c WHERE c.slug = 'autoservice';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'autoservice' AND s.slug = 'av-hodovaya'
CROSS JOIN LATERAL (VALUES ('Замена амортизаторов автомобиля','av-amortizatory',1),('Сход-развал','av-shod',2),('Замена тормозных колодок','av-kolodki',3)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Автокондиционер', 'av-kondicioner', 7 FROM public.categories c WHERE c.slug = 'autoservice';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'autoservice' AND s.slug = 'av-kondicioner'
CROSS JOIN LATERAL (VALUES ('Диагностика автокондиционера','av-kond-diag',1),('Заправка автокондиционера','av-kond-zapravka',2),('Поиск утечки фреона в автомобиле','av-kond-freon',3),('Ремонт компрессора автокондиционера','av-kond-kompressor',4),('Чистка автокондиционера','av-kond-chistka',5),('Ремонт климат-контроля автомобиля','av-kond-klimat',6)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Детейлинг автомобиля', 'av-detejling', 8 FROM public.categories c WHERE c.slug = 'autoservice';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'autoservice' AND s.slug = 'av-detejling'
CROSS JOIN LATERAL (VALUES ('Полировка кузова автомобиля','av-polirovka',1),('Химчистка салона автомобиля','av-himchistka-salon',2)) AS v(n, sl, ord);

-- Автоподбор
INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Проверка перед покупкой', 'ap-proverka', 1 FROM public.categories c WHERE c.slug = 'avtopodbor';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'avtopodbor' AND s.slug = 'ap-proverka'
CROSS JOIN LATERAL (VALUES ('Подбор автомобиля с пробегом','ap-podbor',1),('Выездная проверка автомобиля','ap-vyezd',2),('Проверка автомобиля по базам','ap-bazy',3)) AS v(n, sl, ord);

-- Автоперевозки
INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Эвакуатор', 'apv-evakuator', 1 FROM public.categories c WHERE c.slug = 'avtoperevozki';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'avtoperevozki' AND s.slug = 'apv-evakuator'
CROSS JOIN LATERAL (VALUES ('Эвакуатор легкового автомобиля по городу','apv-gorod',1),('Эвакуатор легкового автомобиля между городами','apv-mezhgorod',2)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Перевозка автомобиля', 'apv-avto', 2 FROM public.categories c WHERE c.slug = 'avtoperevozki';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'avtoperevozki' AND s.slug = 'apv-avto'
CROSS JOIN LATERAL (VALUES ('Перевозка автомобиля автовозом','apv-avtovoz',1),('Перевозка мотоцикла','apv-moto',2)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Пассажиры', 'apv-passazhiry', 3 FROM public.categories c WHERE c.slug = 'avtoperevozki';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'avtoperevozki' AND s.slug = 'apv-passazhiry'
CROSS JOIN LATERAL (VALUES ('Трансфер по городу','apv-transfer',1),('Встреча в аэропорту','apv-aeroport',2)) AS v(n, sl, ord);

-- Грузоперевозки
INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Городской груз', 'gr-gorod', 1 FROM public.categories c WHERE c.slug = 'gruzoperevozki';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'gruzoperevozki' AND s.slug = 'gr-gorod'
CROSS JOIN LATERAL (VALUES ('Грузоперевозка по городу до 1,5 тонн','gr-15',1),('Грузоперевозка по городу до 5 тонн','gr-5',2),('Грузоперевозка по городу до 10 тонн','gr-10',3)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Длинномер', 'gr-dlinomer', 2 FROM public.categories c WHERE c.slug = 'gruzoperevozki';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'gruzoperevozki' AND s.slug = 'gr-dlinomer'
CROSS JOIN LATERAL (VALUES ('Перевозка груза длиной до 6 метров','gr-6m',1),('Перевозка груза длиной до 12 метров','gr-12m',2),('Перевозка негабаритного груза','gr-negabarit',3)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Стройматериалы', 'gr-stroj', 3 FROM public.categories c WHERE c.slug = 'gruzoperevozki';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'gruzoperevozki' AND s.slug = 'gr-stroj'
CROSS JOIN LATERAL (VALUES ('Перевозка кирпича и блоков','gr-kirpich',1),('Перевозка сыпучих материалов','gr-sypuchie',2),('Перевозка железобетонных изделий','gr-zhbi',3)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Квартирный переезд', 'gr-pereezd', 4 FROM public.categories c WHERE c.slug = 'gruzoperevozki';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'gruzoperevozki' AND s.slug = 'gr-pereezd'
CROSS JOIN LATERAL (VALUES ('Квартирный переезд по городу','gr-pereezd-gorod',1),('Квартирный переезд между городами','gr-pereezd-mezhgorod',2)) AS v(n, sl, ord);

-- Грузчики
INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Погрузка без машины', 'gz-pogruzka', 1 FROM public.categories c WHERE c.slug = 'gruzchiki';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'gruzchiki' AND s.slug = 'gz-pogruzka'
CROSS JOIN LATERAL (VALUES ('Погрузка и разгрузка вручную','gz-ruchnaya',1),('Грузчики почасово','gz-chas',2),('Такелаж тяжёлого предмета','gz-takelazh',3)) AS v(n, sl, ord);

-- Спецтехника
INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Экскаватор', 'sp-ekskavator', 1 FROM public.categories c WHERE c.slug = 'spectehnika';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'spectehnika' AND s.slug = 'sp-ekskavator'
CROSS JOIN LATERAL (VALUES ('Аренда экскаватора','sp-arenda-eks',1),('Копка котлована экскаватором','sp-kotlovan',2)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Кран и манипулятор', 'sp-kran', 2 FROM public.categories c WHERE c.slug = 'spectehnika';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'spectehnika' AND s.slug = 'sp-kran'
CROSS JOIN LATERAL (VALUES ('Аренда автокрана','sp-avtokran',1),('Аренда манипулятора','sp-manipulyator',2)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Самосвал', 'sp-samosval', 3 FROM public.categories c WHERE c.slug = 'spectehnika';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'spectehnika' AND s.slug = 'sp-samosval'
CROSS JOIN LATERAL (VALUES ('Аренда самосвала','sp-arenda-samosval',1),('Вывоз грунта самосвалом','sp-grunt',2)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Ямобур и бетон', 'sp-yamobur', 4 FROM public.categories c WHERE c.slug = 'spectehnika';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'spectehnika' AND s.slug = 'sp-yamobur'
CROSS JOIN LATERAL (VALUES ('Аренда ямобура','sp-yamobur',1),('Подача бетона бетононасосом','sp-betononasos',2)) AS v(n, sl, ord);

-- Клининг
INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Уборка помещения', 'kl-uborka', 1 FROM public.categories c WHERE c.slug = 'klining';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'klining' AND s.slug = 'kl-uborka'
CROSS JOIN LATERAL (VALUES ('Генеральная уборка квартиры','kl-general',1),('Уборка после ремонта','kl-posle-remonta',2),('Поддерживающая уборка квартиры','kl-podderzhka',3)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Химчистка в доме', 'kl-himchistka', 2 FROM public.categories c WHERE c.slug = 'klining';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'klining' AND s.slug = 'kl-himchistka'
CROSS JOIN LATERAL (VALUES ('Химчистка дивана','kl-divan',1),('Химчистка ковра','kl-kover',2)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Окна и санобработка', 'kl-okna', 3 FROM public.categories c WHERE c.slug = 'klining';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'klining' AND s.slug = 'kl-okna'
CROSS JOIN LATERAL (VALUES ('Мойка окон изнутри помещения','kl-okna-vnutri',1),('Дезинфекция помещения','kl-dezinfekciya',2),('Удаление плесени в помещении','kl-plesen',3)) AS v(n, sl, ord);

-- Высотные работы
INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Фасад', 'vs-fasad', 1 FROM public.categories c WHERE c.slug = 'vysotnye-raboty';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'vysotnye-raboty' AND s.slug = 'vs-fasad'
CROSS JOIN LATERAL (VALUES ('Мойка фасада','vs-mojka',1),('Герметизация межпанельных швов','vs-shvy',2),('Ремонт фасада на высоте','vs-remont',3)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Монтаж на фасаде', 'vs-montazh', 2 FROM public.categories c WHERE c.slug = 'vysotnye-raboty';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'vysotnye-raboty' AND s.slug = 'vs-montazh'
CROSS JOIN LATERAL (VALUES ('Монтаж вывески','vs-vyveska',1),('Монтаж телевизионной антенны','vs-antenna',2)) AS v(n, sl, ord);

-- Охрана
INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Наблюдение', 'oh-nablyudenie', 1 FROM public.categories c WHERE c.slug = 'ohrana';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'ohrana' AND s.slug = 'oh-nablyudenie'
CROSS JOIN LATERAL (VALUES ('Установка камеры видеонаблюдения','oh-kamera',1),('Установка домофона','oh-domofon',2)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Сигнализация', 'oh-signal', 2 FROM public.categories c WHERE c.slug = 'ohrana';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'ohrana' AND s.slug = 'oh-signal'
CROSS JOIN LATERAL (VALUES ('Установка охранной сигнализации','oh-ohrannaya',1),('Установка пожарной сигнализации','oh-pozharnaya',2)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Пост охраны', 'oh-post', 3 FROM public.categories c WHERE c.slug = 'ohrana';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'ohrana' AND s.slug = 'oh-post'
CROSS JOIN LATERAL (VALUES ('Физическая охрана объекта','oh-obekt',1),('Охрана мероприятия','oh-meropriyatie',2)) AS v(n, sl, ord);

-- Художественная ковка
INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Кованые изделия', 'kv-izdeliya', 1 FROM public.categories c WHERE c.slug = 'kovka';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'kovka' AND s.slug = 'kv-izdeliya'
CROSS JOIN LATERAL (VALUES ('Кованые ворота','kv-vorota',1),('Кованые перила','kv-perila',2),('Кованая оконная решётка','kv-reshetka',3)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Монтаж ковки', 'kv-montazh', 2 FROM public.categories c WHERE c.slug = 'kovka';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'kovka' AND s.slug = 'kv-montazh'
CROSS JOIN LATERAL (VALUES ('Монтаж кованых ворот','kv-montazh-vorot',1),('Монтаж кованых перил','kv-montazh-peril',2)) AS v(n, sl, ord);

-- Дизайн и проектирование
INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Проект', 'dz-proekt', 1 FROM public.categories c WHERE c.slug = 'dizajn';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'dizajn' AND s.slug = 'dz-proekt'
CROSS JOIN LATERAL (VALUES ('Проект дома','dz-dom',1),('Дизайн интерьера','dz-interier',2),('3D-визуализация интерьера','dz-3d',3)) AS v(n, sl, ord);

-- Ремонт бытовой и цифровой техники
INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Бытовая техника', 'rt-byt', 1 FROM public.categories c WHERE c.slug = 'remont-tehniki';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'remont-tehniki' AND s.slug = 'rt-byt'
CROSS JOIN LATERAL (VALUES ('Ремонт стиральной машины','rt-stiralka',1),('Ремонт холодильника','rt-holodilnik',2),('Ремонт посудомоечной машины','rt-posudomojka',3)) AS v(n, sl, ord);

INSERT INTO public.subcategories (category_id, name, slug, sort_order)
SELECT c.id, 'Цифровая техника', 'rt-cifra', 2 FROM public.categories c WHERE c.slug = 'remont-tehniki';
INSERT INTO public.services (subcategory_id, name, slug, sort_order)
SELECT s.id, v.n, v.sl, v.ord FROM public.subcategories s
JOIN public.categories c ON c.id = s.category_id AND c.slug = 'remont-tehniki' AND s.slug = 'rt-cifra'
CROSS JOIN LATERAL (VALUES ('Ремонт смартфона','rt-smartfon',1),('Ремонт ноутбука','rt-noutbuk',2),('Ремонт телевизора','rt-televizor',3)) AS v(n, sl, ord);

