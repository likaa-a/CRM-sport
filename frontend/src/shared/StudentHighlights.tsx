import { useState } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { CalendarDays, Medal, Tickets, Wallet } from 'lucide-react';
import { api, useList } from './api';
import { day, money, localDate, type Row } from './config';
import { organizationTime } from './time';
import { Ring, Trend } from './Insights';
import { QueryState } from './ui';

export function StudentHighlights({
  row,
  compact = false,
  role = 'PARENT',
}: {
  row: Row;
  compact?: boolean;
  role?: string;
}) {
  const student_id = row.id;
  const sport = role !== 'ACCOUNTANT';
  const prefs = { student_id, page_size: 20 };
  const attendance = useList('attendance', prefs, sport);
  const awards = useList('achievements', { student_id, page_size: 1 }, sport);
  const groups = useList('memberships', { student_id, status: 'active', page_size: 200 }, sport && !compact);
  const subs = useList('subscriptions', prefs, !compact && role !== 'COACH');
  const [now] = useState(() => new Date().toISOString());
  const upcoming = useQueries({
    queries: (groups.data?.items || []).map((m) => ({
      queryKey: ['nextTraining', m.group_id, now],
      queryFn: () =>
        api(
          '/schedule?' +
            new URLSearchParams({
              group_id: m.group_id,
              status: 'scheduled',
              from: now,
              sort: 'starts_at',
              order: 'asc',
              page_size: '1',
            }),
        ),
    })),
  });
  const next = upcoming
    .flatMap((q) => q.data?.items || [])
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0];
  const active = subs.data?.items.find((s) => ['active', 'frozen'].includes(s.effective_status));
  const recent = attendance.data?.items || [];
  const pct = recent.length
    ? Math.round((100 * recent.filter((x) => ['present', 'late'].includes(x.status)).length) / recent.length)
    : null;
  return (
    <div className="student-highlights">
      {!compact && sport && (
        <div>
          <CalendarDays />
          <span>
            Ближайшее занятие
            <strong>
              {next
                ? day(next.starts_at) + ' · ' + organizationTime(next.starts_at)
                : groups.isPending || upcoming.some((q) => q.isPending)
                  ? '…'
                  : 'Нет в расписании'}
            </strong>
          </span>
        </div>
      )}
      {!compact && role !== 'COACH' && (
        <div>
          <Tickets />
          <span>
            Абонемент
            <strong>{active ? 'До ' + day(active.ends_on) : subs.isPending ? '…' : 'Нет активного'}</strong>
          </span>
        </div>
      )}
      {sport && (
        <>
          <div>
            {pct != null ? <Ring label="Посещаемость" value={pct} /> : <CalendarDays />}
            <span>
              Посещаемость
              <strong>
                {pct == null
                  ? 'Нет отметок'
                  : recent.length === 20
                    ? 'Последние 20 отметок'
                    : 'Всего отметок · ' + recent.length}
              </strong>
            </span>
          </div>
          <div>
            <Medal />
            <span>
              Достижения<strong>{awards.data?.total ?? '—'}</strong>
            </span>
          </div>
        </>
      )}
    </div>
  );
}

export function FinanceSummary() {
  const end = localDate(),
    start = end.slice(0, 7) + '-01';
  const stats = useQuery({
    queryKey: ['analytics', start, end],
    queryFn: () => api('/analytics?start=' + start + '&end=' + end),
  });
  return (
    <QueryState query={stats}>
      {stats.data && (
        <div className="payment-report">
          <div className="panel balances">
            <Wallet />
            <div>
              Выручка за текущий месяц<strong>{money(stats.data.revenue)}</strong>
            </div>
            <div>
              Задолженность<strong>{money(stats.data.debt)}</strong>
            </div>
          </div>
          <Trend data={stats.data} finance />
        </div>
      )}
    </QueryState>
  );
}
