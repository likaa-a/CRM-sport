import { afterEach, expect, it, vi } from 'vitest';
import { allPages, queryString } from './api';

afterEach(() => vi.unstubAllGlobals());
it('загружает весь период и сохраняет фильтры на второй странице', async () => {
  const fetcher = vi.fn(async (path: string) => {
    const url = new URL(path, 'http://localhost');
    const page = Number(url.searchParams.get('page'));
    expect(url.searchParams.get('group_id')).toBe('team');
    expect(url.searchParams.get('from')).toBe('2026-01-01');
    return Response.json({
      items: Array.from({ length: page === 1 ? 200 : 3 }, (_, i) => ({ id: 200 * (page - 1) + i })),
      total: 203,
    });
  });
  vi.stubGlobal('fetch', fetcher);
  const result = await allPages('schedule', { group_id: 'team', from: '2026-01-01' });
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(result.items.at(-1)?.id).toBe(202);
  expect(result.total).toBe(203);
});
it('не выдаёт частичное расписание при отказе сети', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({ total: 2, items: [{}] }))
      .mockRejectedValueOnce(new Error()),
  );
  await expect(allPages('schedule', {})).rejects.toThrow('Связь прервалась');
});
it('передаёт экспорт без номера страницы и пустых фильтров', () => {
  expect(queryString({ q: 'A + B', page: undefined, from: '', method: 'cash' })).toBe(
    'q=A+%2B+B&method=cash',
  );
});
