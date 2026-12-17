import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { StudentHighlights } from '../shared/StudentHighlights';
import { ageText } from './Overview';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CalendarDays, Wallet, MessageSquare, UserRoundPlus } from 'lucide-react';
import { api, useList, save } from '../shared/api';
import { money, day, type Row, type User } from '../shared/config';
import { organizationTime } from '../shared/time';
import { Badge, Empty, QueryState, Modal, Form, Button } from '../shared/ui';
import { useRelations } from './ResourcePage';
export function ParentDashboard({ user, slug }: { user: User; slug: string }) {
  const children = useList('students', { page_size: 100 });
  const subscriptions = useList('subscriptions', { page_size: 100 });
  const members = useList('subscription-members', { page_size: 100 });
  const notifications = useList('notifications', { page_size: 10 });
  const stats = useQuery({ queryKey: ['parent-dashboard'], queryFn: () => api('/analytics') });
  const groups = useRelations([{ key: 'group_id', label: 'Группа', resource: 'groups' }]);
  return (
    <section className="page">
      <div className="page-heading">
        <div>
          <h1>Добрый день, {user.name.split(' ')[0]}!</h1>
        </div>
        {children.data?.items.length ? (
          <GroupRequest students={children.data.items} slug={slug} userId={user.id} />
        ) : (
          <Link className="button secondary" to={`/school/${slug}`}>
            Записаться на пробное
          </Link>
        )}
      </div>
      <QueryState query={children}>
        <QueryState query={subscriptions}>
          <QueryState query={members}>
            <div className="children-grid">
              {children.data?.items.map((child) => {
                const sub = subscriptions.data?.items.find(
                  (x) =>
                    (x.student_id === child.id ||
                      members.data?.items.some(
                        (m) => m.subscription_id === x.id && m.student_id === child.id,
                      )) &&
                    ['active', 'frozen'].includes(x.effective_status),
                );
                return (
                  <article className="panel child-card" key={child.id}>
                    <div className="child-heading">
                      <span className="avatar large">
                        {child.name
                          .split(' ')
                          .map((x: string) => x[0])
                          .slice(0, 2)
                          .join('')}
                      </span>
                      <div>
                        <h2>{child.name}</h2>
                        <p>
                          {ageText(child.age)} · {child.group_names || 'Группа пока не назначена'}
                        </p>
                        <span>
                          {child.coach_names} {child.enrolled_on && ' · с ' + day(child.enrolled_on)}
                        </span>
                      </div>
                    </div>
                    <StudentHighlights row={child} compact />
                    <div className="child-subscription">
                      <TicketsText />
                      <div>
                        <strong>{sub ? `До ${day(sub.ends_on)}` : 'Абонемент пока не оформлен'}</strong>
                        <p>
                          {sub
                            ? sub.remaining === null
                              ? 'Без ограничения занятий'
                              : `Осталось занятий: ${sub.remaining}`
                            : 'Свяжитесь с администратором школы'}
                        </p>
                      </div>
                      {sub && <Badge value={sub.effective_status} />}
                    </div>
                    <Link to="/students" state={{ openId: child.id }} className="text-link">
                      Карточка ребёнка <ArrowRight size={16} />
                    </Link>
                  </article>
                );
              })}
            </div>
            {!children.data?.items.length && (
              <div className="panel">
                <Empty
                  title="Добавим вашу семью"
                  description="Попросите администратора связать вашу учётную запись с карточками детей."
                />
              </div>
            )}
          </QueryState>
        </QueryState>
      </QueryState>
      <QueryState query={stats}>
        <div className="dashboard-bottom">
          <section className="panel">
            <div className="panel-heading">
              <h2>Ближайшие тренировки</h2>
              <Link to="/schedule" className="text-link">
                Расписание <ArrowRight size={15} />
              </Link>
            </div>
            <div className="upcoming-list">
              {stats.data?.upcoming.length ? (
                stats.data.upcoming.map((s: Row) => (
                  <Link key={s.id} to="/schedule" state={{ session: s }} className="upcoming-row">
                    <CalendarDays size={22} />
                    <div>
                      <strong>{groups.group_id.find((g) => g.id === s.group_id)?.name}</strong>
                      <span>{day(s.starts_at)}</span>
                    </div>
                    <strong>{organizationTime(s.starts_at)}</strong>
                  </Link>
                ))
              ) : (
                <Empty
                  title="Тренировки пока не запланированы"
                  description="Расписание появится после назначения занятий."
                />
              )}
            </div>
          </section>
          <section className="panel finance-summary">
            <h2>Оплаты и абонементы</h2>
            <p>Задолженность по абонементам</p>
            <strong>{stats.data ? money(stats.data.debt) : '—'}</strong>
            <Link className="button secondary" to="/payments">
              <Wallet size={17} />
              История оплат
            </Link>
            <Link className="text-link" to="/subscriptions">
              Мои абонементы <ArrowRight size={16} />
            </Link>
          </section>
        </div>
      </QueryState>
      <QueryState query={notifications}>
        <div className="panel">
          <div className="panel-heading">
            <h2>Уведомления</h2>
            <Link to="/appeals" state={{ create: true }} className="text-link">
              <MessageSquare size={17} />
              Связаться со школой
            </Link>
          </div>
          {notifications.data?.items.slice(0, 4).map((n) => (
            <div className="notification-row" key={n.id}>
              <div>
                <h3>{n.title}</h3>
                <p>{n.body}</p>
              </div>
              <small>{day(n.created_at)}</small>
            </div>
          ))}
          {!notifications.data?.items.length && (
            <Empty title="Новых сообщений нет" description="Здесь будут новости и изменения расписания." />
          )}
        </div>
      </QueryState>
    </section>
  );
}
function TicketsText() {
  return <CalendarDays size={22} />;
}

function GroupRequest({ students, slug, userId }: { students: Row[]; slug: string; userId: string }) {
  const [open, setOpen] = useState(false);
  const cache = useQueryClient();
  const school = useQuery({
    queryKey: ['public', slug],
    queryFn: () => api('/public/' + slug),
    enabled: open,
  });
  const groups: Row[] = school.data?.groups || [];
  const mutation = useMutation({
    mutationFn: ({ child, group, comment }: Row) =>
      save('/appeals', {
        user_id: userId,
        subject: 'Запись в группу · ' + groups.find((g) => g.id === group)?.name,
        body: [students.find((s) => s.id === child)?.name, comment].filter(Boolean).join('\n'),
      }),
    onSuccess: () => {
      cache.invalidateQueries({ queryKey: ['appeals'] });
      setOpen(false);
      toast.success('Запрос отправлен в школу. Он доступен в разделе «Обращения».');
    },
  });
  return (
    <>
      <Button
        variant="secondary"
        onClick={() => {
          mutation.reset();
          setOpen(true);
        }}
      >
        <UserRoundPlus size={18} />
        Записаться в новую группу
      </Button>
      <Modal
        compact
        open={open}
        onClose={() => setOpen(false)}
        title="Запись в новую группу"
        description={[
          students.length === 1 ? students[0].name : null,
          'Администратор получит обращение и проверит свободные места.',
        ]
          .filter(Boolean)
          .join(' · ')}
      >
        <QueryState query={school}>
          {mutation.isError && (
            <p className="form-error" role="alert">
              {mutation.error.message}
            </p>
          )}
          {groups.length ? (
            <Form
              fields={[
                ...(students.length === 1
                  ? []
                  : [
                      {
                        key: 'child',
                        label: 'Ребёнок',
                        required: true,
                        options: students.map((s) => [s.id, s.name] as [string, string]),
                      },
                    ]),
                {
                  key: 'group',
                  label: 'Группа',
                  required: true,
                  options: [
                    ['', 'Выберите группу'],
                    ...groups.map((g) => [g.id, g.name] as [string, string]),
                  ],
                },
                { key: 'comment', label: 'Комментарий', type: 'textarea' },
              ]}
              initial={{ child: students[0].id }}
              onSubmit={(data) => mutation.mutate({ child: students[0].id, ...data })}
              submitText="Отправить"
              loading={mutation.isPending}
              onCancel={() => setOpen(false)}
            />
          ) : (
            <Empty title="Нет открытых групп" description="Уточните сроки набора у администратора." />
          )}
        </QueryState>
      </Modal>
    </>
  );
}
