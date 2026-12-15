import qs from 'query-string';

export type SearchQuery = ReturnType<typeof qs.parse>;

/** 页面跳转会导致整页重载，因此按 search 字符串缓存解析结果 */
let cachedSearch: string | undefined;
let cachedQuery: SearchQuery = {};

export function getSearchObj(): SearchQuery {
  const search =
    typeof window !== 'undefined' && window.location.search
      ? window.location.search
      : '';

  if (search === cachedSearch) {
    return cachedQuery;
  }

  cachedSearch = search;
  cachedQuery = qs.parse(search);
  return cachedQuery;
}
