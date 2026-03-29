import type { SearchEngineId } from "./types";

interface SearchEngineDefinition {
  id: SearchEngineId;
  title: string;
  summary: string;
  host: string;
  buildUrl: (query: string) => string;
}

export const SEARCH_ENGINE_DEFINITIONS: SearchEngineDefinition[] = [
  {
    id: "google",
    title: "Google",
    summary: "Broad web results with strong general relevance.",
    host: "google.com",
    buildUrl: (query) => `https://www.google.com/search?q=${encodeURIComponent(query)}`
  },
  {
    id: "bing",
    title: "Bing",
    summary: "Good default for Microsoft-heavy workplace environments.",
    host: "bing.com",
    buildUrl: (query) => `https://www.bing.com/search?q=${encodeURIComponent(query)}`
  },
  {
    id: "duckduckgo",
    title: "DuckDuckGo",
    summary: "Simple results with a lower-profile search experience.",
    host: "duckduckgo.com",
    buildUrl: (query) => `https://duckduckgo.com/?q=${encodeURIComponent(query)}`
  },
  {
    id: "brave",
    title: "Brave",
    summary: "Independent web search with a clean results page.",
    host: "search.brave.com",
    buildUrl: (query) => `https://search.brave.com/search?q=${encodeURIComponent(query)}`
  }
];

const SEARCH_ENGINE_BY_ID = new Map<SearchEngineId, SearchEngineDefinition>(
  SEARCH_ENGINE_DEFINITIONS.map((engine) => [engine.id, engine])
);

export function isSearchEngineId(value: string): value is SearchEngineId {
  return SEARCH_ENGINE_BY_ID.has(value as SearchEngineId);
}

export function coerceSearchEngineIds(rawValue: unknown): SearchEngineId[] {
  if (!Array.isArray(rawValue)) {
    return [];
  }

  const uniqueIds = new Set<SearchEngineId>();

  rawValue.forEach((candidate) => {
    if (typeof candidate === "string" && isSearchEngineId(candidate)) {
      uniqueIds.add(candidate);
    }
  });

  return SEARCH_ENGINE_DEFINITIONS.map((engine) => engine.id).filter((id) => uniqueIds.has(id));
}

export function getSearchEngineDefinition(engineId: SearchEngineId): SearchEngineDefinition {
  return SEARCH_ENGINE_BY_ID.get(engineId) || SEARCH_ENGINE_DEFINITIONS[0];
}

export function listSearchEngineDefinitions(engineIds: SearchEngineId[]): SearchEngineDefinition[] {
  const orderedIds = engineIds.length
    ? engineIds
    : [];

  return orderedIds
    .map((engineId) => SEARCH_ENGINE_BY_ID.get(engineId))
    .filter(Boolean) as SearchEngineDefinition[];
}

export function buildSearchEngineUrl(engineId: SearchEngineId, query: string): string {
  const normalizedQuery = query.trim();

  if (!normalizedQuery) {
    throw new Error("Enter a search query first.");
  }

  return getSearchEngineDefinition(engineId).buildUrl(normalizedQuery);
}
