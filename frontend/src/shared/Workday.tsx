import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarCheck, Check, ChevronRight } from 'lucide-react';
import { api } from './api';
import { day, type Row, type Role } from './config';
import { Modal, QueryState } from './ui';

const setupSteps = [
  ['halls', 'Добавьте зал', '/settings?tab=halls'],
  ['coaches', 'Создайте карточку тренера', '/coaches'],
  ['groups', 'Создайте группу', '/groups'],
  ['students', 'Добавьте первого ученика', '/students'],
  ['schedule', 'Запланируйте тренировку', '/schedule'],
];
const types: Record<string, string[]> = {
  applications: ['Новые заявки', 'applications'],
  debts: ['Абонементы с долгом', 'subscriptions'],
  expires: ['Истекают абонементы', 'subscriptions'],
  pending: ['Ждут отметок', 'attendance'],
  medical: ['Истекают допуски', 'students'],
  places: ['Свободные места', 'groups'],
  waiting: ['Лист ожидания', 'groups'],
};
function Lesson({ lesson }: { lesson: Row }) {
  return (
    <Link className="task-line" to={'/attendance?record=' + lesson.id}>
      <CalendarCheck size={18} />
      <span>
        <strong>
          {lesson.label} · {lesson.time}
        </strong>
        <small>
          {day(lesson.date)} · {lesson.hall} · Учеников {lesson.count}
        </small>
      </span>
      <ChevronRight size={16} />
    </Link>
  );
}
export function Workday({ role }: { role: Role }) {
  const query = useQuery({
    queryKey: ['workday'],
    queryFn: () => api('/workday'),
    enabled: role !== 'ACCOUNTANT',
    refetchInterval: 60000,
  });
  const [selected, select] = useState('');
  const data = query.data;
  if (role === 'ACCOUNTANT')
    return (
      <nav className="quick-actions" aria-label="Финансовые операции">
        <Link to="/payments">Поступления</Link>
        <Link to="/subscriptions?debt=1">Задолженности</Link>
        <Link to="/refunds">Возвраты</Link>
        <Link to="/subscriptions">Абонементы</Link>
      </nav>
    );
  if (!data) return <QueryState query={query}>{null}</QueryState>;
  if (role === 'COACH') {
    const next = data.next;
    return (
      <section className="panel workday">
        <h2>Ближайшее занятие</h2>
        {next ? <Lesson lesson={next} /> : <p>Новых занятий пока нет</p>}
        {data.today.some((x: Row) => x.id !== next?.id) && <h3>Занятия сегодня</h3>}
        {data.today
          .filter((x: Row) => x.id !== next?.id)
          .map((x: Row) => (
            <Lesson lesson={x} key={x.id} />
          ))}
        {!data.today.length && <p>Сегодня тренировок нет</p>}
        {data.pending.length > 0 && (
          <details open>
            <summary>Незавершённые журналы · {data.pending.length}</summary>
            {data.pending.map((x: Row) => (
              <Lesson key={x.id} lesson={x} />
            ))}
          </details>
        )}
      </section>
    );
  }
  const step = setupSteps.findIndex(([key]) => !data.setup[key]);
  const list: Row[] = data.tasks[selected] || [];
  return (
    <>
      {step >= 0 && (
        <section className="panel workday">
          <h2>
            Настройка школы · {step + 1} из {setupSteps.length}
          </h2>
          <div className="setup">
            {setupSteps.map(([key, label, to], i) => (
              <Link
                key={key}
                className={i === step ? 'current-step' : ''}
                to={to}
                state={{ create: !data.setup[key] && key !== 'halls' }}
              >
                {data.setup[key] ? <Check size={16} /> : i + 1} {label}
              </Link>
            ))}
          </div>
        </section>
      )}
      {Object.values(data.tasks as Record<string, Row[]>).some((rows) => rows.length > 0) && (
        <section className="panel workday">
          <h2>Требует внимания</h2>
          <div className="task-grid">
            {Object.entries(types).map(([key, [label]]) => {
              const rows: Row[] = data.tasks[key];
              const count = key === 'places' ? rows.reduce((s, r) => s + r.count, 0) : rows.length;
              return (
                <button key={key} onClick={() => select(key)} disabled={!count}>
                  <span>
                    {label}
                    {['expires', 'medical'].includes(key) && <small>В течение 7 дней</small>}
                  </span>
                  <strong>{count}</strong>
                  {count > 0 && <ChevronRight size={14} />}
                </button>
              );
            })}
          </div>
        </section>
      )}
      <Modal
        compact
        open={!!selected}
        title={types[selected]?.[0] || ''}
        onClose={() => select('')}
        description={selected === 'pending' ? 'За 30 дней, включая неполные журналы' : undefined}
      >
        {list.map((item, i) =>
          selected === 'pending' ? (
            <Lesson lesson={item} key={item.id} />
          ) : (
            <Link className="task-line" key={i} to={'/' + types[selected][1] + '?record=' + item.id}>
              <span>{item.label}</span>
              <ArrowRight size={16} />
            </Link>
          ),
        )}
      </Modal>
    </>
  );
}
