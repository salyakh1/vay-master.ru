/** Бытовая фраза клиента → слово, которое есть в названии услуги. */
export const PROBLEM_EXAMPLES: ReadonlyArray<{ label: string; q: string }> = [
  { label: 'Течёт кран', q: 'смеситель' },
  { label: 'Не холодит кондиционер', q: 'кондиционер' },
  { label: 'Засор', q: 'канализац' },
  { label: 'Нет света', q: 'розетк' },
  { label: 'Стиралка не работает', q: 'стиральн' },
  { label: 'Переобуть машину', q: 'шиномонтаж' },
  { label: 'Нужен эвакуатор', q: 'эвакуатор' },
  { label: 'Нужен экскаватор', q: 'экскаватор' },
]

const EXTRA: ReadonlyArray<[string, string]> = [
  ['течет кран', 'смеситель'],
  ['течёт кран', 'смеситель'],
  ['капает кран', 'смеситель'],
  ['кран', 'смеситель'],
  ['кондер', 'кондиционер'],
  ['кондиционер', 'кондиционер'],
  ['сплит', 'сплит'],
  ['стиралк', 'стиральн'],
  ['розет', 'розетк'],
  ['переобу', 'шиномонтаж'],
  ['шиномонтаж', 'шиномонтаж'],
  ['эвакуатор', 'эвакуатор'],
  ['экскаватор', 'экскаватор'],
  ['засор', 'канализац'],
]

function norm(value: string): string {
  return value.trim().toLowerCase().replace(/ё/g, 'е')
}

/** Текст из строки проблемы. Если фраза знакомая, вернёт слово каталога. */
export function catalogQueryForProblem(text: string): string {
  const raw = text.trim()
  const n = norm(raw)
  if (!n) return ''

  const examples = [...PROBLEM_EXAMPLES].sort((a, b) => b.label.length - a.label.length)
  for (const item of examples) {
    const label = norm(item.label)
    if (n === label || n.includes(label)) return item.q
  }

  const extras = [...EXTRA].sort((a, b) => b[0].length - a[0].length)
  for (const [phrase, q] of extras) {
    if (n.includes(norm(phrase))) return q
  }

  return raw
}
