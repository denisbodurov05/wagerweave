export type PageQuery = Record<string, string | string[] | undefined>;

export function queryValue(query: PageQuery, key: string) {
  const value = query[key];
  return typeof value === 'string' ? value : '';
}

export function scopedHref(
  path: string,
  scope: { game?: string; operator?: string; playerReference?: string },
) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(scope)) {
    if (value) query.set(key, value);
  }
  return query.size ? `${path}?${query}` : path;
}
