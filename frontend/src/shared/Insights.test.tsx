import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Occupancy, periods, range, Segments, Trend } from './Insights';

it('Период отчёта ограничен датой школы и учитывает границы года и високосный февраль', () => {
  expect(range('2026-01', 0, '2026-01-03')).toEqual({ start: '2025-12-28', end: '2026-01-03' });
  expect(range('2024-02', 1, '2024-03-10')).toEqual({ start: '2024-02-01', end: '2024-02-29' });
  expect(range('2026-03', 2, '2026-03-04')).toEqual({ start: '2026-01-01', end: '2026-03-04' });
});

it('Переключатель сообщает активный период и передаёт выбор', () => {
  const onChange = vi.fn();
  render(<Segments name="Период" labels={periods} active={1} onChange={onChange} />);
  expect(screen.getByRole('button', { name: 'Месяц', pressed: true })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Год' }));
  expect(onChange).toHaveBeenCalledWith(2);
});

it('Дни без отметок не выглядят как нулевая явка', () => {
  render(<Trend data={{ series: [{ date: '2026-12-10', marked: 0, attendance: 0 }] }} />);
  expect(screen.getByText('Пока нет отметок')).toBeVisible();
});

it('Диаграмма суммирует места во всех группах и содержит текстовое значение', () => {
  render(
    <Occupancy
      rows={[
        { capacity: 10, count: 5 },
        { capacity: 30, count: 25 },
      ]}
    />,
  );
  expect(screen.getByRole('img', { name: 'Занято 75%' })).toBeVisible();
  expect(screen.getByText('10')).toBeVisible();
});
