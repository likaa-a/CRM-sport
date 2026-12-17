import { useQuery } from '@tanstack/react-query';
import type { Row } from './config';
export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}
export async function api<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const csrf =
    document.cookie
      .split('; ')
      .find((x) => x.startsWith('sektsiya_csrf='))
      ?.split('=')
      .slice(1)
      .join('=') || '';
  const response = await fetch('/api/v1' + path, {
    ...options,
    credentials: 'include',
    headers: {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      'X-CSRF-Token': decodeURIComponent(csrf),
      ...options.headers,
    },
  }).catch(() => {
    throw new ApiError('Связь прервалась. Проверьте подключение и повторите попытку.', 0);
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new ApiError(
      data.error?.message || 'Не удалось связаться с сервером. Повторите попытку.',
      response.status,
    );
  }
  return response.json();
}
export const save = (path: string, data: any, method = 'POST') =>
  api(path, { method, body: JSON.stringify(data) });
export function useList(resource: string, params: Record<string, any> = {}, enabled = true) {
  const query = queryString(params);
  return useQuery<{ items: Row[]; total: number; page: number; page_size: number }>({
    queryKey: [resource, params],
    queryFn: () => api(`/${resource}?${query}`),
    enabled,
  });
}
export function useLookup(resource: string, enabled = true) {
  return useQuery<Row[]>({
    queryKey: ['lookup', resource],
    enabled,
    queryFn: async ({ signal }) => (await allPages(resource, {}, signal)).items,
  });
}

export function queryString(params: Record<string, unknown>) {
  return new URLSearchParams(
    Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== '' && v !== null)
      .map(([k, v]) => [k, String(v)]),
  ).toString();
}

export async function allPages(resource: string, params: Record<string, unknown>, signal?: AbortSignal) {
  const items: Row[] = [];
  for (let page = 1; ; page++) {
    const result = await api<{ items: Row[]; total: number }>(
      '/' + resource + '?' + queryString({ ...params, page_size: 200, page }),
      { signal },
    );
    items.push(...result.items);
    if (items.length >= result.total || !result.items.length) return { items, total: items.length };
  }
}

export function useAll(resource: string, params: Record<string, unknown> = {}) {
  return useQuery({
    queryKey: [resource, 'all', params],
    queryFn: ({ signal }) => allPages(resource, params, signal),
  });
}
