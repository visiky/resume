export type ResumeMode = 'edit' | 'read';

export type ResumeQuery = {
  mode: ResumeMode;
  data?: string;
};

function params(value: string, prefix: string) {
  return new URLSearchParams(
    value.startsWith(prefix) ? value.slice(1) : value
  );
}

export function parseQuery(search: string, hash = ''): ResumeQuery {
  const searchParams = params(search, '?');
  const hashParams = params(hash, '#');
  const data = hashParams.get('data') ?? searchParams.get('data') ?? undefined;
  const mode = searchParams.get('mode') ?? hashParams.get('mode');
  return {
    mode: mode === 'read' ? 'read' : data && !mode ? 'read' : 'edit',
    data,
  };
}

export function getWindowQuery(): ResumeQuery {
  if (typeof window === 'undefined') {
    return { mode: 'edit' };
  }
  return parseQuery(window.location.search, window.location.hash);
}

export function setQueryParam(key: string, value: string | undefined) {
  const url = new URL(window.location.href);
  const hashParams = params(url.hash, '#');
  const target = hashParams.has('data') ? hashParams : url.searchParams;
  if (value === undefined || value === '') {
    target.delete(key);
  } else {
    target.set(key, value);
  }
  if (target === hashParams) {
    if (!hashParams.has('data')) hashParams.delete('mode');
    url.hash = hashParams.toString();
  }
  url.searchParams.delete('lang');
  url.searchParams.delete('template');
  window.history.replaceState({}, '', url.toString());
}
