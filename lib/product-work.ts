import type { Product, ProductCategory, ProductSubcategory } from '@/types/db'
import { EMPTY_SELECTION, validOrderIds, type Category, type Selection } from './order-catalog'
import { productKey } from './product-search'

type Path = [string, string]
type Rule = { label: string; paths: Path[] }
const rules = new Map<string, Rule>()
function link(parent: string, children: string, label: string, ...paths: Path[]) {
  for (const child of children.split(' ')) rules.set(parent + '/' + child, { label, paths })
}
const finish = 'Отделка и ремонт',
  build = 'Строительные мастера',
  auto = 'Автосервис',
  garden = 'Благоустройство'
link(
  'flooring',
  'flooring-laminate',
  'Уложить ламинат',
  [finish, 'Ламинат'],
  [finish, 'Ламинат и паркет'],
  ['Отделка', 'Полы'],
)
link('flooring', 'flooring-parquet', 'Уложить паркет', [finish, 'Ламинат и паркет'], ['Отделка', 'Полы'])
link('flooring', 'flooring-linoleum', 'Уложить линолеум', [finish, 'Линолеум'], ['Отделка', 'Полы'])
link(
  'finishing-materials',
  'finishing-wallpaper',
  'Поклеить обои',
  [finish, 'Обои и покраска'],
  ['Отделка', 'Стены'],
)
link(
  'finishing-materials',
  'finishing-ceilings',
  'Смонтировать потолок',
  [finish, 'Потолки'],
  ['Отделка', 'Потолки'],
)
link(
  'building-mixes',
  'building-mixes-screed',
  'Сделать стяжку пола',
  [finish, 'Стяжка пола'],
  ['Отделка', 'Полы'],
)
link(
  'building-mixes',
  'building-mixes-plaster building-mixes-putty',
  'Подготовить стены к отделке',
  [finish, 'Штукатурка и шпаклёвка'],
  ['Отделка', 'Штукатурка'],
)
link(
  'tile-stone',
  'tile-ceramic tile-porcelain tile-mosaic',
  'Уложить плитку',
  [finish, 'Плитка и камень'],
  [finish, 'Кладка (плитка, кафель, камень)'],
  ['Отделка', 'Плитка'],
)
link(
  'masonry-blocks-jbi',
  'masonry-ceramic-brick masonry-silicate-brick masonry-brick-general',
  'Выполнить кладку кирпича',
  [build, 'Кладка кирпича'],
)
link(
  'masonry-blocks-jbi',
  'masonry-aerated-block masonry-foam-block masonry-ceramic-block masonry-peplo-block masonry-slag-block',
  'Выполнить кладку блоков',
  [build, 'Кладка блока'],
)
link(
  'roofing-gutters',
  'roofing-gutters-slate roofing-gutters-metal-tiles roofing-gutters-shingles roofing-gutters-membranes',
  'Смонтировать кровлю',
  [build, 'Кровельные работы'],
  ['Кровля', 'Кровельное покрытие'],
)
link(
  'roofing-gutters',
  'roofing-gutters-pipes roofing-gutters-funnels-gutters',
  'Установить водосточную систему',
  [build, 'Водосточная система'],
  [build, 'Кровельные работы'],
)
link(
  'windows-doors-hardware',
  'windows-pvc windows-aluminum',
  'Установить окна',
  [finish, 'Окна и двери'],
  ['Окна и двери', 'Окна'],
)
link(
  'windows-doors-hardware',
  'doors-entry doors-interior',
  'Установить двери',
  [finish, 'Окна и двери'],
  ['Окна и двери', 'Двери'],
)
link(
  'windows-doors-hardware',
  'windows-sills windows-slopes',
  'Установить откосы или подоконники',
  [finish, 'Откосы и подоконники'],
  ['Окна и двери', 'Откосы'],
)
link(
  'plumbing-water-supply',
  'plumbing-faucets',
  'Установить смеситель',
  [finish, 'Сантехника'],
  ['Сантехника', 'Приборы'],
)
link(
  'plumbing-water-supply',
  'plumbing-toilets plumbing-toilets-standalone plumbing-baths-showers plumbing-washbasins',
  'Установить сантехнику',
  [finish, 'Сантехника'],
  ['Сантехника', 'Приборы'],
)
link('plumbing-water-supply', 'plumbing-filters', 'Установить фильтр для воды', [
  'Водоснабжение и привоз воды',
  'Водоподготовка и фильтры',
])
link(
  'electrical-lighting',
  'electrical-outlets electrical-switches electrical-lighting-fixtures',
  'Выполнить электромонтаж',
  [finish, 'Электромонтаж'],
  ['Электрика', 'Розетки и свет'],
)
link(
  'electrical-lighting',
  'electrical-cable electrical-panels-breakers electrical-rcd',
  'Выполнить электромонтаж',
  [finish, 'Электромонтаж'],
  ['Электрика', 'Кабель и щит'],
)
link(
  'heating-boilers',
  'heating-boilers-devices',
  'Установить котёл',
  [finish, 'Отопление'],
  ['Отопление', 'Котлы'],
)
link(
  'heating-boilers',
  'heating-radiators',
  'Установить радиаторы отопления',
  [finish, 'Отопление'],
  ['Отопление', 'Радиаторы'],
)
link(
  'heating-boilers',
  'heating-floor',
  'Смонтировать тёплый пол',
  [finish, 'Отопление'],
  ['Отопление', 'Тёплый пол'],
)
link(
  'ventilation-ac',
  'ventilation-home-ac ventilation-splits ventilation-multisplit',
  'Установить домашний кондиционер',
  ['Кондиционеры и вентиляция дома', 'Домашний кондиционер'],
  [finish, 'Домашние кондиционеры'],
)
link('ventilation-ac', 'ventilation-ducts ventilation-recuperators', 'Смонтировать вентиляцию', [
  'Кондиционеры и вентиляция дома',
  'Вентиляция помещения',
])
link('landscaping-outdoor', 'landscape-pavers landscape-bruschatka', 'Уложить брусчатку', [
  garden,
  'Мощение и брусчатка',
])
link('landscaping-outdoor', 'landscape-irrigation', 'Смонтировать систему полива', [
  garden,
  'Полив и автополив',
])
link('landscaping-outdoor', 'landscape-drainage', 'Сделать дренаж', [garden, 'Дренаж и ливнёвка'])
link('landscaping-outdoor', 'landscape-lawn', 'Озеленить участок', [garden, 'Участок и озеленение'])
link('low-voltage-smart-home', 'smart-home-cameras', 'Установить видеонаблюдение', [
  'Охрана и безопасность',
  'Охрана и видеонаблюдение',
])
link(
  'auto-parts-suspension-brakes',
  'auto-wheels-tires',
  'Выполнить шиномонтаж',
  [auto, 'Шиномонтаж'],
  [auto, 'Колёса'],
)
link(
  'auto-parts-suspension-brakes',
  'auto-brake-discs auto-brake-pads auto-calipers',
  'Заменить детали тормозной системы',
  [auto, 'Тормозная система'],
  [auto, 'Ходовая и тормоза'],
)
link(
  'auto-parts-suspension-brakes',
  'auto-shocks auto-arms auto-stabilizers auto-cv-joints',
  'Отремонтировать ходовую часть',
  [auto, 'Ходовая часть'],
  [auto, 'Ходовая и тормоза'],
)
link(
  'auto-electronics',
  'auto-starters auto-alternators auto-wiring auto-alarms auto-ecu',
  'Выполнить работы по автоэлектрике',
  [auto, 'Автоэлектрик'],
  [auto, 'Электрика автомобиля'],
)
link(
  'auto-parts-engine-gearbox',
  'auto-manual-gearbox auto-auto-gearbox',
  'Отремонтировать коробку передач',
  [auto, 'Ремонт КПП'],
  [auto, 'Коробка передач'],
)
link(
  'auto-parts-engine-gearbox',
  'auto-engine-parts auto-timing',
  'Выполнить работы с двигателем',
  [auto, 'Двигатель и моторист'],
  [auto, 'Двигатель автомобиля'],
)

link(
  'auto-climate',
  'auto-climate-compressors',
  'Проверить и отремонтировать автокондиционер',
  ['Автосервис', 'Кондиционер и климат'],
  ['Автосервис', 'Автокондиционер'],
)
link(
  'auto-climate',
  'auto-climate-condensers',
  'Проверить и отремонтировать автокондиционер',
  ['Автосервис', 'Кондиционер и климат'],
  ['Автосервис', 'Автокондиционер'],
)
link(
  'auto-climate',
  'auto-climate-evaporators',
  'Проверить и отремонтировать автокондиционер',
  ['Автосервис', 'Кондиционер и климат'],
  ['Автосервис', 'Автокондиционер'],
)
link(
  'auto-climate',
  'auto-climate-lines',
  'Проверить и отремонтировать автокондиционер',
  ['Автосервис', 'Кондиционер и климат'],
  ['Автосервис', 'Автокондиционер'],
)
link(
  'auto-climate',
  'auto-climate-dryers',
  'Проверить и отремонтировать автокондиционер',
  ['Автосервис', 'Кондиционер и климат'],
  ['Автосервис', 'Автокондиционер'],
)
link('auto-body-paint', 'auto-body-paint-enamels', 'Выполнить кузовные работы', [
  'Автосервис',
  'Кузовной ремонт',
])
link('auto-body-paint', 'auto-body-paint-primers', 'Выполнить кузовные работы', [
  'Автосервис',
  'Кузовной ремонт',
])
link('auto-body-paint', 'auto-body-paint-putty', 'Выполнить кузовные работы', [
  'Автосервис',
  'Кузовной ремонт',
])
link('auto-body-paint', 'auto-body-paint-lacquers', 'Выполнить кузовные работы', [
  'Автосервис',
  'Кузовной ремонт',
])
link('roofing-gutters', 'roofing-gutters-snow-guards', 'Установить элементы кровли', [
  'Строительные мастера',
  'Кровельные работы',
])
link('roofing-gutters', 'roofing-gutters-eaves', 'Установить элементы кровли', [
  'Строительные мастера',
  'Кровельные работы',
])
link('roofing-gutters', 'roofing-gutters-passages-aerators', 'Установить элементы кровли', [
  'Строительные мастера',
  'Кровельные работы',
])
link('electrical-lighting', 'electrical-meters', 'Выполнить электромонтаж', [
  'Отделка и ремонт',
  'Электромонтаж',
])
link('heating-boilers', 'heating-pumps', 'Смонтировать систему отопления', ['Отделка и ремонт', 'Отопление'])
link('heating-boilers', 'heating-manifolds', 'Смонтировать систему отопления', [
  'Отделка и ремонт',
  'Отопление',
])
link('heating-boilers', 'heating-automation', 'Смонтировать систему отопления', [
  'Отделка и ремонт',
  'Отопление',
])
link('heating-boilers', 'heating-valves', 'Смонтировать систему отопления', ['Отделка и ремонт', 'Отопление'])
link('heating-boilers', 'heating-pipes', 'Смонтировать систему отопления', ['Отделка и ремонт', 'Отопление'])
link('heating-boilers', 'heating-fittings', 'Смонтировать систему отопления', [
  'Отделка и ремонт',
  'Отопление',
])
link('plumbing-water-supply', 'plumbing-traps', 'Установить сантехнику', ['Отделка и ремонт', 'Сантехника'])
link('plumbing-water-supply', 'plumbing-pipes', 'Установить сантехнику', ['Отделка и ремонт', 'Сантехника'])
link('plumbing-water-supply', 'plumbing-fittings', 'Установить сантехнику', [
  'Отделка и ремонт',
  'Сантехника',
])
link('plumbing-water-supply', 'plumbing-valves', 'Установить сантехнику', ['Отделка и ремонт', 'Сантехника'])
link('tile-stone', 'tile-adhesive', 'Выполнить плиточные работы', ['Отделка и ремонт', 'Плитка и камень'])
link('building-mixes', 'building-mixes-tile-adhesive', 'Выполнить плиточные работы', [
  'Отделка и ремонт',
  'Плитка и камень',
])
link('tile-stone', 'tile-grout', 'Выполнить плиточные работы', ['Отделка и ремонт', 'Плитка и камень'])
link('building-mixes', 'building-mixes-grout', 'Выполнить плиточные работы', [
  'Отделка и ремонт',
  'Плитка и камень',
])
link('landscaping-outdoor', 'landscape-paths', 'Благоустроить участок', [
  'Благоустройство',
  'Участок и озеленение',
])
link('ventilation-ac', 'ventilation-grilles', 'Смонтировать вентиляцию', [
  'Кондиционеры и вентиляция дома',
  'Вентиляция помещения',
])
link('ventilation-ac', 'ventilation-fans', 'Смонтировать вентиляцию', [
  'Кондиционеры и вентиляция дома',
  'Вентиляция помещения',
])
link('finishing-materials', 'finishing-paints', 'Покрасить стены', ['Отделка и ремонт', 'Обои и покраска'])
link('furniture-kitchen-hardware', 'furniture-bedroom', 'Собрать мебель', [
  'Мастер на час',
  'Сборка мебели и техники',
])
link('furniture-kitchen-hardware', 'furniture-kitchen', 'Собрать мебель', [
  'Мастер на час',
  'Сборка мебели и техники',
])
link('furniture-kitchen-hardware', 'furniture-sofas-armchairs', 'Собрать мебель', [
  'Мастер на час',
  'Сборка мебели и техники',
])
link('furniture-kitchen-hardware', 'furniture-office', 'Собрать мебель', [
  'Мастер на час',
  'Сборка мебели и техники',
])

export function workRule(
  parent?: Pick<ProductCategory, 'id' | 'slug'>,
  child?: Pick<ProductSubcategory, 'category_id' | 'slug'>,
) {
  if (!parent?.id || child?.category_id !== parent.id) return
  return rules.get(parent.slug + '/' + child.slug)
}
export function catalogRule(
  products: Product[],
  cats: ProductCategory[],
  subs: ProductSubcategory[],
  selected: string[],
  query: string,
  total: number,
) {
  if (!products.length || selected.length > 1) return
  const first = products[0]
  const child = subs.find((s) => s.id === first.subcategory_id)
  if (!child || products.some((p) => p.subcategory_id !== child.id || p.category_id !== child.category_id))
    return
  if (
    selected.length
      ? selected[0] !== child.id
      : !query.trim() || productKey(query) !== productKey(child.name) || products.length !== total
  )
    return
  return workRule(
    cats.find((c) => c.id === first.category_id),
    child,
  )
}
export function workSelection(tree: Category[], rule?: Rule): Selection {
  for (const [parent, child] of rule?.paths || []) {
    const pairs = tree
      .filter((c) => productKey(c.name) === productKey(parent))
      .flatMap((c) =>
        c.children
          .filter((s) => productKey(s.name) === productKey(child))
          .map((s) => ({ categoryId: c.id, subcategoryId: s.id })),
      )
    if (pairs.length > 1) return EMPTY_SELECTION
    if (pairs.length === 1) return pairs[0]
  }
  return EMPTY_SELECTION
}
export function workLinks(value: Selection, title: string, city?: string, productId?: string) {
  const query = new URLSearchParams()
  if (validOrderIds(value.categoryId, value.subcategoryId)) {
    query.set('category', value.categoryId)
    query.set('subcategory', value.subcategoryId)
  }
  const orders = '/orders?from=products&' + query
  const search = new URLSearchParams(query)
  if (city?.trim()) search.set('city', city.trim())
  query.set('from', 'products')
  if (title && query.has('subcategory')) query.set('title', title)
  if (productId) query.set('productId', productId)
  return { search: '/search' + (search.size ? '?' + search : ''), create: '/orders/new?' + query, orders }
}
