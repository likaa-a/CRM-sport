import { useId, type ReactNode } from 'react';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from 'recharts';
import { day, money, type Row } from './config';
import { Empty } from './ui';
import { CalendarDays, ChevronDown } from 'lucide-react';

export const periods = ['Неделя', 'Месяц', 'Год'];
export function range(month: string, period: number, today: string) {
  const [year, m] = month.split('-').map(Number);
  const last = new Date(Date.UTC(year, m, 0)).toISOString().slice(0, 10);
  const end = last > today ? today : last;
  const start =
    period === 1
      ? month + '-01'
      : period === 2
        ? year + '-01-01'
        : new Date(Date.parse(end) - 6 * 86400000).toISOString().slice(0, 10);
  return { start, end };
}
export function MonthPicker({
  month,
  today,
  onChange,
}: {
  month: string;
  today: string;
  onChange: (x: string) => void;
}) {
  const [year, m] = today.slice(0, 7).split('-').map(Number);
  return (
    <label className="month-control">
      <CalendarDays size={17} />
      <select aria-label="Отчётный месяц" value={month} onChange={(e) => onChange(e.target.value)}>
        {Array.from({ length: 24 }, (_, i) => {
          const dt = new Date(Date.UTC(year, m - 1 - i, 1));
          const text = dt.toLocaleString('ru-RU', { month: 'long', timeZone: 'UTC' });
          return (
            <option key={i} value={dt.toISOString().slice(0, 7)}>
              {text[0].toUpperCase() + text.slice(1)} {dt.getUTCFullYear()}
            </option>
          );
        })}
      </select>
      <ChevronDown size={15} />
    </label>
  );
}
export function Segments({
  labels,
  active,
  onChange,
  name,
}: {
  labels: string[];
  active: number;
  onChange: (x: number) => void;
  name: string;
}) {
  return (
    <div role="group" aria-label={name} className="segmented slider">
      <span
        aria-hidden="true"
        style={{
          width: 'calc((100% - 8px) / ' + labels.length + ')',
          transform: 'translateX(' + active * 100 + '%)',
        }}
      />
      {labels.map((l, i) => (
        <button key={l} type="button" aria-pressed={i === active} onClick={() => onChange(i)}>
          {l}
        </button>
      ))}
    </div>
  );
}
export function Trend({
  data,
  finance = false,
  controls,
}: {
  data: Row;
  finance?: boolean;
  controls?: ReactNode;
}) {
  const id = 'fill' + useId().replace(/[^a-z0-9]/gi, '');
  const series: Row[] = data.series.map((d: Row) => ({
    date: d.date,
    value: finance ? Number(d.revenue) : d.marked === 0 ? null : d.attendance,
  }));
  const marked = series.filter((d) => d.value != null);
  const percent = (x: number) => x.toLocaleString('ru-RU') + '%';
  const format = (v: number) => (finance ? money(v) : percent(v));
  const min = finance ? 0 : Math.max(0, Math.floor((Math.min(...marked.map((d) => d.value)) - 8) / 10) * 10);
  return (
    <section className="panel trend">
      <div className="panel-heading">
        <h2>{finance ? 'Выручка' : 'Посещаемость'}</h2>
        {controls}
      </div>
      {marked.length ? (
        <div className="trend-body">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={series} margin={{ left: 0, right: 16, top: 10, bottom: 0 }}>
              <defs>
                <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="var(--secondary)" stopOpacity=".26" />
                  <stop offset="1" stopColor="var(--primary)" stopOpacity=".015" />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 5" />
              <XAxis
                dataKey="date"
                axisLine={false}
                tickLine={false}
                tickMargin={9}
                minTickGap={28}
                tick={{ fontSize: 12, fill: 'var(--muted)' }}
                tickFormatter={(d) => day(d).slice(0, 5)}
              />
              <YAxis
                width={finance ? 86 : 55}
                tickCount={5}
                axisLine={false}
                tickLine={false}
                tickMargin={9}
                tick={{ fontSize: 12, fill: 'var(--muted)' }}
                domain={finance ? ['auto', 'auto'] : [min, 100]}
                tickFormatter={format}
              />
              <Tooltip
                labelFormatter={(d) => day(d)}
                formatter={(v) => format(Number(v))}
                cursor={{ stroke: 'var(--secondary)', strokeDasharray: '3 4' }}
              />
              <Area
                dataKey="value"
                name={finance ? 'Выручка' : 'Посещаемость'}
                type="monotone"
                connectNulls
                stroke="var(--secondary)"
                strokeWidth={2.75}
                fill={'url(#' + id + ')'}
                dot={
                  marked.length < 42
                    ? { r: 4, fill: 'var(--secondary)', stroke: 'white', strokeWidth: 1.5 }
                    : false
                }
                activeDot={{ r: 6, fill: 'var(--primary)' }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <Empty title="Пока нет отметок" description="Здесь появится посещаемость за выбранный период." />
      )}
    </section>
  );
}
export function Ring({ value, label }: { value: number; label: string }) {
  const id = 'ring' + useId().replace(/[^a-z0-9]/gi, '');
  const pct = Math.min(100, Math.max(0, value));
  return (
    <div className="result-ring" role="img" aria-label={label + ' ' + pct + '%'}>
      <svg viewBox="0 0 110 110" aria-hidden="true">
        <defs>
          <linearGradient id={id} x1="0" y1="1" x2=".75" y2="0">
            <stop stopColor="var(--primary)" />
            <stop offset=".55" stopColor="var(--secondary)" />
            <stop offset="1" stopColor="#ce5479" />
          </linearGradient>
        </defs>
        <circle cx="55" cy="55" r="45" fill="none" stroke="var(--color-matcha)" strokeWidth="12" />
        {pct > 0 && (
          <circle
            cx="55"
            cy="55"
            r="45"
            fill="none"
            stroke={'url(#' + id + ')'}
            strokeLinecap="round"
            strokeWidth="12"
            pathLength="100"
            strokeDasharray={pct + ' 100'}
            transform="rotate(-90 55 55)"
          />
        )}
      </svg>
      <strong>{pct}%</strong>
    </div>
  );
}
export function Occupancy({ rows }: { rows: Row[] }) {
  const capacity = rows.reduce((a, r) => a + r.capacity, 0);
  const occupied = rows.reduce((a, r) => a + r.count, 0);
  return (
    <section className="panel fill-panel">
      <div className="panel-heading">
        <h2>Заполняемость</h2>
      </div>
      {capacity ? (
        <div className="fill-body">
          <Ring label="Занято" value={Math.round((occupied * 100) / capacity)} />
          <dl>
            <div>
              <dt>Занято</dt>
              <dd>{occupied}</dd>
            </div>
            <div>
              <dt>Свободно</dt>
              <dd>{Math.max(0, capacity - occupied)}</dd>
            </div>
          </dl>
        </div>
      ) : (
        <Empty
          title="Групп пока нет"
          description="После создания групп здесь появится число свободных мест."
        />
      )}
    </section>
  );
}
