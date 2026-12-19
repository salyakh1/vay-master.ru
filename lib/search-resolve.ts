import type { SupabaseClient } from '@supabase/supabase-js'
import { loadCatalogServices } from '@/lib/catalog-load'
import { matchCatalog, problemSearchQuery, type CatalogHit } from '@/lib/catalog-match'
import { climateIntent, type SearchDomain } from '@/lib/search-intent'
import { uniqueIds } from '@/lib/search-selection'

export type ResolvedCatalogSearch = {
  interpretedQuery: string
  clarify: boolean
  conflict: boolean
  domain?: SearchDomain
  hits: CatalogHit[]
  serviceIds: string[]
  subcategoryIds: string[]
  categoryIds: string[]
}

export function parseSearchDomain(value: string | null | undefined): SearchDomain | undefined {
  if (value === 'home' || value === 'auto' || value === 'yard') return value
  return undefined
}

export async function resolveCatalogSearch(
  client: SupabaseClient,
  rawQuery: string,
  selectedDomain?: SearchDomain,
  mode: 'suggest' | 'search' = 'search'
): Promise<ResolvedCatalogSearch> {
  const catalog = await loadCatalogServices(client)
  const interpretedQuery = problemSearchQuery(rawQuery)
  const climate = climateIntent(rawQuery, selectedDomain)
  const matched = matchCatalog(catalog, interpretedQuery, selectedDomain, mode)
  return {
    interpretedQuery,
    clarify: matched.clarify,
    conflict: climate.conflict,
    domain: matched.domain,
    hits: matched.hits,
    serviceIds: matched.serviceIds,
    subcategoryIds: matched.subcategoryIds,
    categoryIds: matched.categoryIds,
  }
}

export async function profileIdsForServices(client: SupabaseClient, serviceIds: string[]): Promise<string[]> {
  if (serviceIds.length === 0) return []
  const { data } = await client.from('profile_services').select('profile_id').in('service_id', serviceIds)
  return uniqueIds((data || []).map((row: { profile_id: string }) => row.profile_id))
}

export async function profileIdsForSubcategories(client: SupabaseClient, subcategoryIds: string[]): Promise<string[]> {
  if (subcategoryIds.length === 0) return []
  const { data } = await client.from('profile_subcategories').select('profile_id').in('subcategory_id', subcategoryIds)
  return uniqueIds((data || []).map((row: { profile_id: string }) => row.profile_id))
}

export async function profileIdsForCategory(client: SupabaseClient, categoryId: string): Promise<string[]> {
  const { data: subs } = await client.from('subcategories').select('id').eq('category_id', categoryId)
  return profileIdsForSubcategories(
    client,
    (subs || []).map((row: { id: string }) => row.id)
  )
}

export function clarifySuggestions(): CatalogHit[] {
  return [
    {
      id: 'clarify-home',
      type: 'clarify',
      name: 'Дома или в офисе',
      label: 'Дома или в офисе',
      path: 'Где нужен мастер?',
      domain: 'home',
      score: 100,
    },
    {
      id: 'clarify-auto',
      type: 'clarify',
      name: 'В автомобиле',
      label: 'В автомобиле',
      path: 'Где нужен мастер?',
      domain: 'auto',
      score: 99,
    },
  ]
}
