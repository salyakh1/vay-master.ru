/** Нормализация поискового текста: регистр, ё/е, дефисы, границы слов. */

const SYNONYMS: Record<string, string> = {
  кондер: 'кондиционер',
  кондёр: 'кондиционер',
  кондеринер: 'кондиционер',
  кондицанер: 'кондиционер',
  кафель: 'плитка',
  кафеля: 'плитка',
  кафелю: 'плитка',
  сплит: 'кондиционер',
  сплита: 'кондиционер',
  сплиту: 'кондиционер',
  сплитом: 'кондиционер',
  электрик: 'электромонтаж',
  электрика: 'электромонтаж',
  электрики: 'электромонтаж',
  электрике: 'электромонтаж',
  электрику: 'электромонтаж',
  электрикой: 'электромонтаж',
  батарея: 'радиатор',
  батареи: 'радиатор',
  батарею: 'радиатор',
}

const ENDINGS = [
  'иями',
  'ями',
  'ами',
  'ого',
  'ему',
  'ыми',
  'ими',
  'ов',
  'ев',
  'ей',
  'ой',
  'ий',
  'ый',
  'ая',
  'ое',
  'ые',
  'ую',
  'ом',
  'ем',
  'ам',
  'ям',
  'ах',
  'ях',
  'ия',
  'ие',
  'ию',
  'ью',
  'а',
  'я',
  'ы',
  'и',
  'у',
  'ю',
  'е',
  'о',
]

export function normalizeSearchText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[-–—/]+/g, ' ')
    .replace(/[^a-zа-я0-9\s]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function applySearchSynonym(word: string): string {
  return SYNONYMS[word] || word
}

export function tokenizeSearch(value: string): string[] {
  const normalized = normalizeSearchText(value)
  if (!normalized) return []
  return normalized.split(' ').filter(Boolean).map((word) => applySearchSynonym(word))
}

export function stemToken(word: string): string {
  const token = SYNONYMS[word] || word
  if (token.length < 5) return token
  for (const ending of ENDINGS) {
    if (token.length - ending.length >= 4 && token.endsWith(ending)) {
      return token.slice(0, -ending.length)
    }
  }
  return token
}

/** Совпадение целых слов или их форм. Подстрока внутри другого слова не считается. */
export function tokensMatch(queryToken: string, catalogToken: string): boolean {
  if (!queryToken || !catalogToken) return false
  if (queryToken === catalogToken) return true
  if (queryToken.includes('кондиционер') && catalogToken.includes('кондиционер')) return true
  const queryStem = stemToken(queryToken)
  const catalogStem = stemToken(catalogToken)
  if (queryStem === catalogStem) return true
  if (queryStem.length >= 5 && catalogStem.startsWith(queryStem)) return true
  if (catalogStem.length >= 5 && queryStem.startsWith(catalogStem)) return true
  return false
}

export function textHasToken(text: string, queryToken: string): boolean {
  return tokenizeSearch(text).some((token) => tokensMatch(queryToken, token))
}

export function matchedTokenCount(query: string, catalogText: string): number {
  const queryTokens = tokenizeSearch(query)
  const catalogTokens = tokenizeSearch(catalogText)
  if (queryTokens.length === 0 || catalogTokens.length === 0) return 0
  let matched = 0
  for (const queryToken of queryTokens) {
    if (catalogTokens.some((catalogToken) => tokensMatch(queryToken, catalogToken))) matched += 1
  }
  return matched
}
