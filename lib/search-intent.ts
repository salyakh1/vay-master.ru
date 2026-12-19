import { applySearchSynonym, normalizeSearchText } from '@/lib/search-text'

export type SearchDomain = 'home' | 'auto' | 'yard'

export type ClimateIntent = {
  domain?: SearchDomain
  conflict: boolean
  clarify: boolean
  install: boolean
  preferred?: SearchDomain
  aboutClimate: boolean
}

const HOME_WORDS = /^(дом|дома|доме|домой|домашн[а-я]*|квартир[а-я]*|офис[а-я]*|сплит[а-я]*|бытов[а-я]*|комнат[а-я]*)$/
const AUTO_WORDS = /^(авто|автомобил[а-я]*|машин[аеуы]|автокондиционер[а-я]*|автоклимат)$/
const INSTALL_WORDS = /^(монтаж[а-я]*|установ[а-я]*|поставить|устновка)$/
const CLIMATE_WORDS = /^(кондиционер[а-я]*|кондер|сплит[а-я]*|климат)$/

function wordsOf(raw: string): string[] {
  const normalized = normalizeSearchText(raw)
  if (!normalized) return []
  return normalized.split(' ').filter(Boolean).map((word) => applySearchSynonym(word))
}

function hasWord(words: string[], re: RegExp): boolean {
  return words.some((word) => re.test(word))
}

function negatedAuto(normalized: string): boolean {
  return (
    normalized.includes('не в машине') ||
    normalized.includes('не машине') ||
    normalized.includes('не авто') ||
    normalized.includes('не в автомобиле')
  )
}

function negatedHome(normalized: string): boolean {
  return normalized.includes('не дома') || normalized.includes('не в квартире') || normalized.includes('не дома а')
}

/** Кондиционер в стиральной машине — это ремонт техники, не климат салона. */
export function isApplianceMachinePhrase(raw: string): boolean {
  const normalized = normalizeSearchText(raw)
  return (
    normalized.includes('стиральн') &&
    (normalized.includes('машин') || normalized.includes('кондиционер'))
  )
}

export function climateIntent(raw: string, selected?: SearchDomain): ClimateIntent {
  const normalized = normalizeSearchText(raw)
  const words = wordsOf(raw)
  const aboutClimate =
    !isApplianceMachinePhrase(raw) &&
    (hasWord(words, CLIMATE_WORDS) || normalized.includes('кондиционер') || normalized.includes('сплит'))

  if (!aboutClimate) {
    return { conflict: false, clarify: false, install: false, aboutClimate: false, domain: selected }
  }

  let home = hasWord(words, HOME_WORDS) || normalized.includes('сплит систем')
  let auto = hasWord(words, AUTO_WORDS)
  if (negatedAuto(normalized)) {
    auto = false
    home = true
  }
  if (negatedHome(normalized) && !negatedAuto(normalized)) {
    home = false
  }

  const install = hasWord(words, INSTALL_WORDS)
  const conflict = (home && auto) || (home && selected === 'auto') || (auto && selected === 'home')
  const domain = conflict ? undefined : home ? 'home' : auto ? 'auto' : selected
  return {
    domain,
    conflict,
    clarify: !domain,
    install,
    preferred: conflict ? undefined : domain ?? (install ? 'home' : undefined),
    aboutClimate: true,
  }
}

export function detectDomain(raw: string, selected?: SearchDomain): SearchDomain | undefined {
  const climate = climateIntent(raw, selected)
  if (climate.aboutClimate) return climate.domain
  if (selected) return selected

  const normalized = normalizeSearchText(raw)
  const words = wordsOf(raw)
  const auto =
    hasWord(words, AUTO_WORDS) ||
    words.some((word) => word.startsWith('авто')) ||
    normalized.includes('автоэлектрик')
  const yard =
    normalized.includes('тротуар') ||
    normalized.includes('брусчат') ||
    normalized.includes('двор') ||
    normalized.includes('участк')
  const home =
    hasWord(words, HOME_WORDS) ||
    normalized.includes('отоплен') ||
    normalized.includes('ванн') ||
    normalized.includes('квартир') ||
    normalized.includes('кафель')

  if (auto && !home && !yard) return 'auto'
  if (yard && !auto) return 'yard'
  if (home && !auto) return 'home'
  return undefined
}

export function needsClimateClarify(raw: string, selected?: SearchDomain): boolean {
  const climate = climateIntent(raw, selected)
  return climate.aboutClimate && climate.clarify
}
