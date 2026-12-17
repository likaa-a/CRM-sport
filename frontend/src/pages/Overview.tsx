import { Workday } from '../shared/Workday';
import { Trend, Occupancy, MonthPicker, Segments, periods } from '../shared/Insights';
import { Trophy, Dumbbell, ArrowUp, ArrowDown } from 'lucide-react';
import { localDate } from '../shared/config';
import * as Dropdown from '@radix-ui/react-dropdown-menu';
import { Link, useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Plus,
  ArrowRight,
  UserPlus,
  Wallet,
  Tickets,
  Users,
  Layers,
  MapPin,
  Activity,
  ChartNoAxesCombined,
} from 'lucide-react';
import { useList, useLookup } from '../shared/api';
import { day, money, type Row, type User } from '../shared/config';
import { organizationTime, zonedLocal, organizationTimezone } from '../shared/time';
import { Empty, QueryState } from '../shared/ui';

const actions = [
  { path: '/students', label: 'Ученика', icon: UserPlus },
  { path: '/schedule', label: 'Тренировку', icon: CalendarDays },
  { path: '/groups', label: 'Группу', icon: Layers },
  { path: '/payments', label: 'Оплату', icon: Wallet },
  { path: '/subscriptions', label: 'Абонемент', icon: Tickets },
];
function AddMenu({ user }: { user: User }) {
  const navigate = useNavigate();
  if (user.role === 'COACH')
    return (
      <Link className="button primary" to="/attendance">
        Отметить посещаемость
      </Link>
    );
  return (
    <Dropdown.Root>
      <Dropdown.Trigger className="button primary">
        <Plus size={18} />
        Добавить
        <ChevronDown size={16} />
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content className="dropdown-content" align="end" sideOffset={6}>
          {actions
            .filter((x) => user.role === 'ADMIN' || ['/subscriptions', '/payments'].includes(x.path))
            .map(({ path, label, icon: Icon }) => (
              <Dropdown.Item key={path} onSelect={() => navigate(path, { state: { create: true } })}>
                <Icon size={18} />
                {label}
              </Dropdown.Item>
            ))}
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}

function prettyDate(date: string) {
  return new Intl.DateTimeFormat('ru-RU', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: organizationTimezone(),
  }).format(new Date(date));
}
export function Overview({
  user,
  query,
  lookups,
  month,
  setMonth,
  period,
  setPeriod,
}: {
  month: string;
  setMonth: (x: string) => void;
  period: number;
  setPeriod: (x: number) => void;
  user: User;
  query: any;
  lookups: Record<string, Row[]>;
}) {
  const admin = user.role === 'ADMIN',
    finance = user.role === 'ACCOUNTANT';
  const waiting = useList('applications', { status: 'new', page_size: 5 }, admin);
  const data = query.data;
  const competitions = useList('competitions', { page_size: 1 }, admin);
  const delta = Number(data?.revenue_change);
  const revenue = {
    label: 'Выручка',
    value: money(data?.revenue),
    icon: Wallet,
    to: '/payments',
    note: delta ? money(Math.abs(delta)) : null,
    growth: delta,
  };
  const stats = finance
    ? [
        revenue,
        { label: 'Задолженность', value: money(data?.debt), icon: Tickets, to: '/subscriptions?debt=1' },
        {
          label: 'Продано абонементов',
          value: data?.sold_subscriptions,
          icon: ChartNoAxesCombined,
          to: '/analytics',
        },
      ]
    : [
        {
          label: 'Всего учеников',
          value: data?.students,
          icon: Users,
          to: '/students',
          note: data?.new_students
            ? data.new_students +
              (new Intl.PluralRules('ru-RU').select(data.new_students) === 'one' ? ' новый' : ' новых')
            : null,
          growth: data?.new_students,
        },
        { label: 'Активные группы', value: data?.groups, icon: Layers, to: '/groups' },
        ...(admin
          ? [{ label: 'Тренеры', value: lookups.coach_id.length, icon: Dumbbell, to: '/coaches' }]
          : [
              {
                label: 'Занятия сегодня',
                value: data?.today_sessions,
                icon: CalendarDays,
                to: '/schedule',
                state: { day: true },
              },
            ]),
        {
          label: 'Посещаемость',
          value: data?.attendance == null ? '—' : data.attendance.toLocaleString('ru-RU') + '%',
          icon: Activity,
          to: '/attendance',
        },
        ...(admin
          ? [
              {
                label: 'Соревнования',
                value: competitions.data?.total ?? '—',
                icon: Trophy,
                to: '/competitions',
              },
              revenue,
            ]
          : []),
      ];
  const groupByDate = new Map<string, Row[]>();
  for (const item of data?.upcoming || []) {
    const date = zonedLocal(item.starts_at).slice(0, 10);
    groupByDate.set(date, [...(groupByDate.get(date) || []), item]);
  }
  return (
    <section className="page overview">
      <div className="page-heading">
        <div>
          <h1>Добрый день, {user.name.split(' ')[0]}!</h1>
          <p className="current-day">
            {finance ? 'Финансовые показатели' : admin ? 'Обзор спортивной школы' : 'Обзор ваших групп'}
            {data ? ' · ' + day(data.start) + ' – ' + day(data.end) : ''}
          </p>
        </div>
        <div className="report-actions">
          <MonthPicker month={month} today={localDate()} onChange={setMonth} />
          <AddMenu user={user} />
        </div>
      </div>
      <Workday role={user.role} />
      <QueryState query={query}>
        {data && (
          <>
            <div className={'stat-strip ' + (finance ? 'three' : admin ? 'six' : 'four')}>
              {stats.map(({ icon: Icon, ...item }) => (
                <Link
                  key={item.label}
                  className="metric"
                  to={item.to}
                  state={'state' in item ? item.state : null}
                >
                  <Icon size={22} />
                  <strong>{item.value}</strong>
                  <span>{item.label}</span>
                  {'note' in item && item.note && (
                    <small
                      className={item.growth < 0 ? 'negative' : 'positive'}
                      title={
                        item.to === '/payments' ? 'Изменение к предыдущему периоду' : 'Зачислено за период'
                      }
                    >
                      {item.growth < 0 ? <ArrowDown size={13} /> : <ArrowUp size={13} />}
                      {item.note}
                    </small>
                  )}
                </Link>
              ))}
            </div>
            <div className="insight-grid">
              <Trend
                data={data}
                finance={finance}
                controls={
                  <Segments name="Период отчёта" labels={periods} active={period} onChange={setPeriod} />
                }
              />
              <Occupancy rows={data.occupancy} />
            </div>
            <div className="day-board">
              {admin && (
                <section className="panel agenda">
                  <div className="panel-heading">
                    <h2>Ближайшие тренировки</h2>
                    <Link className="text-link" to="/schedule">
                      Расписание <ArrowRight size={16} />
                    </Link>
                  </div>
                  {groupByDate.size ? (
                    [...groupByDate].map(([date, sessions]) => (
                      <div key={date}>
                        <h3>
                          {date === data.today ? (
                            <Link to="/schedule" state={{ day: true }}>
                              Сегодня · {data.today_sessions} по расписанию
                            </Link>
                          ) : (
                            prettyDate(sessions[0].starts_at)
                          )}
                        </h3>
                        {sessions.map((s) => (
                          <Link key={s.id} className="agenda-line" to="/schedule" state={{ session: s }}>
                            <div className="lesson-time">
                              <strong>{organizationTime(s.starts_at)}</strong>
                              <span>{organizationTime(s.ends_at)}</span>
                            </div>
                            <div className="lesson-name">
                              <strong>
                                {lookups.group_id.find((g) => g.id === s.group_id)?.name || 'Тренировка'}
                              </strong>
                              <span>{lookups.coach_id.find((c) => c.id === s.coach_id)?.name}</span>
                            </div>
                            <span className="lesson-hall">
                              <MapPin size={15} />
                              {lookups.hall_id.find((h) => h.id === s.hall_id)?.name || 'Зал не указан'}
                            </span>
                            <ChevronRight size={16} />
                          </Link>
                        ))}
                      </div>
                    ))
                  ) : (
                    <Empty
                      title="Ближайших тренировок нет"
                      description={
                        admin ? 'Добавьте тренировку в расписание.' : 'Здесь появятся назначенные занятия.'
                      }
                    />
                  )}
                </section>
              )}
              {finance && (
                <section className="panel">
                  <div className="panel-heading">
                    <h2>Последние оплаты</h2>
                    <Link className="text-link" to="/payments">
                      Все оплаты <ArrowRight size={16} />
                    </Link>
                  </div>
                  <LatestPayments />
                </section>
              )}
              <div className="day-aside">
                {admin && (
                  <section className="panel inbox-panel">
                    <div className="panel-heading">
                      <h2>
                        Новые заявки <span className="record-count">{waiting.data?.total}</span>
                      </h2>
                      <Link className="text-link" to="/applications">
                        Все заявки <ArrowRight size={16} />
                      </Link>
                    </div>
                    <QueryState query={waiting}>
                      {waiting.data?.items.length ? (
                        waiting.data.items.map((a) => (
                          <Link
                            className="inbox-line"
                            key={a.id}
                            to="/applications"
                            state={{ openId: a.id, status: 'new' }}
                          >
                            <span className="avatar">{a.child_name[0]}</span>
                            <span>
                              <strong>
                                {a.child_name}, {ageText(a.child_age)}
                              </strong>
                              <small>{a.parent_name}</small>
                            </span>
                            <ChevronRight size={17} />
                          </Link>
                        ))
                      ) : (
                        <Empty
                          title="Все заявки обработаны"
                          description="Здесь появятся новые записи с сайта школы."
                        />
                      )}
                    </QueryState>
                  </section>
                )}
                {!finance && data.competitions.length > 0 && (
                  <section className="panel events-panel">
                    <div className="panel-heading">
                      <h2>Соревнования</h2>
                      <Link to="/competitions" className="text-link">
                        Все <ArrowRight size={16} />
                      </Link>
                    </div>
                    {data.competitions.map((c: Row) => (
                      <Link key={c.id} className="inbox-line" to="/competitions" state={{ openId: c.id }}>
                        <CalendarDays size={20} />
                        <span>
                          <strong>{c.name}</strong>
                          <small>
                            {day(c.date)} · {c.location}
                          </small>
                        </span>
                        <ChevronRight size={17} />
                      </Link>
                    ))}
                  </section>
                )}
                {finance && (
                  <section className="panel finance-summary">
                    <h2>Отчёты</h2>
                    <Link className="text-link" to="/analytics">
                      Выручка и задолженность <ArrowRight size={16} />
                    </Link>
                    <Link className="text-link" to="/refunds">
                      Возвраты <ArrowRight size={16} />
                    </Link>
                  </section>
                )}
                {user.role === 'COACH' && (
                  <Link className="panel inbox-line" to="/groups">
                    <Layers size={20} />
                    Мои группы
                    <ChevronRight size={17} />
                  </Link>
                )}
              </div>
            </div>
            {admin && (
              <div className="overview-more">
                <Link to="/analytics" className="text-link">
                  <ChartNoAxesCombined size={18} />
                  Отчёты и графики
                </Link>
                <details>
                  <summary>Последние действия</summary>
                  {data.recent_actions.map((x: Row) => (
                    <div key={x.id}>
                      <span>
                        {(
                          {
                            login: 'Вход в систему',
                            create: 'Создана запись',
                            update: 'Обновлена запись',
                            demo_created: 'Создана демонстрационная школа',
                            mark: 'Сохранена посещаемость',
                            payment: 'Зарегистрирована оплата',
                            purchase: 'Оформлен абонемент',
                            enroll: 'Ученик добавлен в группу',
                          } as Row
                        )[x.action] || 'Изменение в школе'}
                      </span>
                      <time>
                        {day(x.created_at)} · {organizationTime(x.created_at)}
                      </time>
                    </div>
                  ))}
                </details>
              </div>
            )}
          </>
        )}
      </QueryState>
    </section>
  );
}
export function ageText(n: number) {
  const form = new Intl.PluralRules('ru-RU').select(n);
  return n + ' ' + (form === 'one' ? 'год' : form === 'few' ? 'года' : 'лет');
}
function LatestPayments() {
  const payments = useList('payments', { page_size: 6 });
  const students = useLookup('students');
  return (
    <QueryState query={payments}>
      <QueryState query={students}>
        {payments.data?.items.length ? (
          payments.data.items.map((p) => (
            <Link className="inbox-line" key={p.id} to="/payments" state={{ openId: p.id }}>
              <span>
                <strong>{students.data?.find((s) => s.id === p.student_id)?.name || 'Оплата'}</strong>
                <small>{day(p.created_at)}</small>
              </span>
              <strong>{money(p.amount)}</strong>
              <ChevronRight size={17} />
            </Link>
          ))
        ) : (
          <Empty title="Оплат пока нет" description="Здесь появятся поступления." />
        )}
      </QueryState>
    </QueryState>
  );
}
