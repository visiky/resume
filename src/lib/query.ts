export type ResumeMode = 'edit' | 'read';

export type ResumeQuery = {
  mode: ResumeMode;
};

function params(value: string, prefix: string) {
  return new URLSearchParams(
    value.startsWith(prefix) ? value.slice(1) : value
  );
}

export function parseQuery(search: string): ResumeQuery {
  const searchParams = params(search, '?');
  const mode = searchParams.get('mode');
  return {
    mode: mode === 'read' ? 'read' : 'edit',
  };
}

export function getWindowQuery(): ResumeQuery {
  if (typeof window === 'undefined') {
    return { mode: 'edit' };
  }
  return parseQuery(window.location.search);
}

export function setQueryParam(key: string, value: string | undefined) {
  const url = new URL(window.location.href);
  if (value === undefined || value === '') {
    url.searchParams.delete(key);
  } else {
    url.searchParams.set(key, value);
  }
  url.searchParams.delete('lang');
  url.searchParams.delete('template');
  window.history.replaceState({}, '', url.toString());
}
