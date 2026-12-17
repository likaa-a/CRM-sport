import { range, Trend } from '../shared/Insights';
import { Overview } from './Overview';
import { DateInput } from '../shared/DateInput';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Users, Layers, CalendarDays, Activity, Inbox, Wallet, ArrowUpRight } from 'lucide-react';
import { api } from '../shared/api';
import { money, localDate, type User, type Row } from '../shared/config';
import { Empty, QueryState } from '../shared/ui';
import { useRelations } from './ResourcePage';

export function Dashboard({ user, analytics = false }: { user: User; analytics?: boolean }) {
  const [start, setStart] = useState(localDate().slice(0, 7) + '-01');
  const [end, setEnd] = useState(localDate());
  const [period, setPeriod] = useState(1);
  const [month, setMonth] = useState(localDate().slice(0, 7));
  const dates = analytics ? { start, end } : range(month, period, localDate());
  const query = useQuery({
    queryKey: ['analytics', dates.start, dates.end],
    placeholderData: (prior) => prior,
    enabled: start <= end,
    queryFn: () => api(`/analytics?start=${dates.start}&end=${dates.end}`),
  });
  const data = query.data;
  const lookups = useRelations(
    analytics || user.role === 'ACCOUNTANT'
      ? []
      : [
          { key: 'group_id', label: 'Группа', resource: 'groups' },
          { key: 'coach_id', label: 'Тренер', resource: 'coaches' },
          { key: 'hall_id', label: 'Зал', resource: 'halls' },
        ],
  );
  if (!analytics)
    return (
      <Overview
        user={user}
        query={query}
        lookups={lookups}
        month={month}
        setMonth={setMonth}
        period={period}
        setPeriod={setPeriod}
      />
    );

  const cards = [
    {
      label: 'Всего учеников',
      value: data?.students,
      icon: Users,
      note: `${data?.new_students || 0} новых за период`,
    },
    { label: 'Активные группы', value: data?.groups, icon: Layers, note: 'На сегодня' },
    { label: 'Тренировки сегодня', value: data?.today_sessions, icon: CalendarDays, note: 'По расписанию' },
    {
      label: 'Посещаемость',
      value: data?.attendance === null ? '—' : `${data?.attendance || 0}%`,
      icon: Activity,
      note: 'По отмеченным занятиям',
    },
    { label: 'Получено заявок', value: data?.new_applications, icon: Inbox, note: 'За выбранный период' },
    {
      label: 'Выручка',
      value: money(data?.revenue),
      icon: Wallet,
      note: `${Number(data?.revenue_change) >= 0 ? '+' : ''}${money(data?.revenue_change)} к прошлому периоду`,
    },
  ].filter((_, i) => !(user.role === 'ACCOUNTANT' && [2, 3, 4].includes(i)));
  return (
    <section className="page dashboard">
      <div className="page-heading">
        <div>
          <h1>Аналитика</h1>
        </div>
        <div className="period-picker">
          <label>
            Период{' '}
            <DateInput
              label="Начало периода"
              value={start}
              onValueChange={(value) => value && setStart(value)}
            />
          </label>
          <span>—</span>
          <label>
            <span className="sr-only">Конец периода</span>
            <DateInput label="Конец периода" value={end} onValueChange={(value) => value && setEnd(value)} />
          </label>
        </div>
      </div>
      {start > end ? (
        <p role="alert" className="form-error">
          Начало периода должно быть раньше окончания.
        </p>
      ) : (
        <QueryState query={query}>
          {data && (
            <>
              <div className="metric-grid">
                {cards.map(({ label, value, icon: Icon, note }) => (
                  <div className="metric" key={label}>
                    <div className="metric-top">
                      <span>{label}</span>
                      <Icon size={19} />
                    </div>
                    <strong>{value ?? 0}</strong>
                    <small>{note}</small>
                  </div>
                ))}
              </div>
              <div className="dashboard-main">
                <Trend data={data} finance />
                <section className="panel occupancy-panel">
                  <div className="panel-heading">
                    <h2>Заполняемость групп</h2>
                    <Link to="/groups" className="icon-button" aria-label="Все группы">
                      <ArrowUpRight size={19} />
                    </Link>
                  </div>
                  {data.occupancy.length ? (
                    <div className="occupancy-list">
                      {data.occupancy.slice(0, 5).map((g: Row) => (
                        <div key={g.id}>
                          <div>
                            <strong>{g.name}</strong>
                            <span>
                              {g.count} <small>/ {g.capacity}</small>
                            </span>
                          </div>
                          <div className="progress">
                            <span style={{ width: `${Math.min(100, (g.count / g.capacity) * 100)}%` }} />
                          </div>
                          <small>{Math.max(0, g.capacity - g.count)} свободных мест</small>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <Empty
                      title="Групп пока нет"
                      description="Создайте группу, чтобы видеть её заполненность."
                    />
                  )}
                </section>
              </div>
              {analytics && (
                <div className="dashboard-main">
                  {user.role === 'ADMIN' && <Trend data={data} />}
                  <section className="panel">
                    {user.role === 'ADMIN' ? (
                      <>
                        <div className="panel-heading">
                          <h2>Воронка заявок</h2>
                        </div>
                        <div className="funnel">
                          {data.funnel.map((x: Row) => (
                            <div key={x.name}>
                              <span>{x.name}</span>
                              <strong>{x.value}</strong>
                            </div>
                          ))}
                        </div>
                        <p className="panel-note">По текущим статусам заявок, созданных за период.</p>
                      </>
                    ) : (
                      <div className="panel-heading">
                        <h2>Абонементы и долги</h2>
                      </div>
                    )}
                    <dl className="summary-list">
                      <div>
                        <dt>Продано абонементов</dt>
                        <dd>{data.sold_subscriptions}</dd>
                      </div>
                      <div>
                        <dt>Ученики в архиве</dt>
                        <dd>{data.archived_students}</dd>
                      </div>
                      <div>
                        <dt>Задолженность</dt>
                        <dd>{money(data.debt)}</dd>
                      </div>
                    </dl>
                  </section>
                </div>
              )}
            </>
          )}
        </QueryState>
      )}
    </section>
  );
}
