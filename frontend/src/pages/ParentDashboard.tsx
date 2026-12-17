import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { StudentHighlights } from '../shared/StudentHighlights';
import { ageText } from './Overview';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CalendarDays, Wallet, MessageSquare } from 'lucide-react';
import { api, useList, useAll, save } from '../shared/api';
import { money, day, type Row, type User } from '../shared/config';
import { organizationTime } from '../shared/time';
import { Badge, Empty, QueryState, Modal, Form, Button } from '../shared/ui';
import { useRelations } from './ResourcePage';
export function ParentDashboard({ user, slug }: { user: User; slug: string }) {
  const children = useAll('students');
  const [params, setParams] = useSearchParams();
  const selected = params.get('child');
  const child = children.data?.items.find((c) => c.id === selected) || children.data?.items[0];
  const student_id = child?.id;
  const subscriptions = useAll('subscriptions', { student_id });
  const members = useAll('subscription-members', { student_id });
  const notifications = useList('notifications', { page_size: 10 });
  const [now] = useState(() => new Date().toISOString());
  const stats = useList(
    'schedule',
    { student_id, from: now, sort: 'starts_at', order: 'asc', status: 'scheduled', page_size: 5 },
    !!student_id,
  );
  const groups = useRelations([
    { key: 'group_id', label: 'Группа', resource: 'groups' },
    { key: 'hall_id', label: 'Зал', resource: 'halls' },
    { key: 'coach_id', label: 'Тренер', resource: 'coaches' },
  ]);
  const [request, setRequest] = useState('');
  return (
    <section className="page">
      <div className="page-heading">
        <div>
          <h1>Добрый день, {user.name.split(' ')[0]}!</h1>
        </div>
        {children.data && children.data.items.length > 1 && (
          <label className="field">
            Ребёнок
            <select
              aria-label="Выбрать ребёнка"
              value={student_id}
              onChange={(e) => setParams({ child: e.target.value }, { replace: true })}
            >
              {children.data.items.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {child && (
        <FamilyRequest kind={request} setKind={setRequest} child={child} slug={slug} userId={user.id} />
      )}
      <QueryState query={children}>
        <QueryState query={subscriptions}>
          <QueryState query={members}>
            <div className="children-grid">
              {children.data?.items
                .filter((c) => c.id === student_id)
                .map((child) => {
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
      {child && (
        <>
          <div className="quick-actions">
            <button onClick={() => setRequest('enroll')}>Записаться в новую группу</button>
            <button onClick={() => setRequest('absence')}>Сообщить об отсутствии</button>
            <button onClick={() => setRequest('freeze')}>Запросить заморозку</button>
            <button onClick={() => setRequest('transfer')}>Перевод в группу</button>
          </div>
          <QueryState query={stats}>
            <div className="dashboard-bottom">
              <section className="panel">
                <div className="panel-heading">
                  <h2>Ближайшие тренировки</h2>
                  <Link to={'/schedule?student_id=' + student_id} className="text-link">
                    Расписание <ArrowRight size={15} />
                  </Link>
                </div>
                <div className="upcoming-list">
                  {stats.data?.items.length ? (
                    stats.data.items.map((s: Row) => (
                      <Link key={s.id} to="/schedule" state={{ session: s }} className="upcoming-row">
                        <CalendarDays size={22} />
                        <div>
                          <strong>{groups.group_id.find((g) => g.id === s.group_id)?.name}</strong>
                          <span>
                            {[
                              day(s.starts_at),
                              groups.coach_id.find((c) => c.id === s.coach_id)?.name,
                              groups.hall_id.find((h) => h.id === s.hall_id)?.name,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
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
                <strong>
                  {subscriptions.data
                    ? money(subscriptions.data.items.reduce((sum, x) => sum + Number(x.debt), 0))
                    : '—'}
                </strong>
                <p>Оплата через школу. Уточните способ оплаты у администратора.</p>
                <Button variant="secondary" onClick={() => setRequest('payment')}>
                  Уточнить оплату
                </Button>
                <Link className="text-link" to={'/payments?student_id=' + student_id}>
                  <Wallet size={17} />
                  История оплат
                </Link>
                <Link className="text-link" to={'/subscriptions?student_id=' + student_id}>
                  Мои абонементы <ArrowRight size={16} />
                </Link>
              </section>
            </div>
          </QueryState>
        </>
      )}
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

const topics: Record<string, string> = {
  enroll: 'Запись в группу',
  absence: 'Отсутствие',
  transfer: 'Перевод в группу',
  freeze: 'Заморозка абонемента',
  payment: 'Вопрос об оплате',
};
function FamilyRequest({
  kind,
  setKind,
  child,
  slug,
  userId,
}: {
  kind: string;
  setKind: (value: string) => void;
  child: Row;
  slug: string;
  userId: string;
}) {
  const needsGroup = ['enroll', 'transfer'].includes(kind);
  const needsDate = ['absence', 'freeze'].includes(kind);
  const school = useQuery({
    queryKey: ['public', slug],
    queryFn: () => api('/public/' + slug),
    enabled: needsGroup,
  });
  const groups: Row[] = school.data?.groups || [];
  const cache = useQueryClient();
  const close = () => {
    setKind('');
    mutation.reset();
  };
  const mutation = useMutation({
    mutationFn: ({ group_id, requested_on, comment }: Row) =>
      save('/appeals', {
        user_id: userId,
        kind,
        student_id: child.id,
        group_id,
        requested_on,
        subject: [topics[kind], groups.find((g) => g.id === group_id)?.name].filter(Boolean).join(' · '),
        body: [child.name, comment].filter(Boolean).join('\n'),
      }),
    onSuccess: () => {
      cache.invalidateQueries({ queryKey: ['appeals'] });
      close();
      toast.success('Заявка отправлена. Ответ появится в обращениях.');
    },
  });
  if (!kind) return null;
  const form = (
    <Form
      key={kind}
      fields={[
        ...(needsGroup
          ? [
              {
                key: 'group_id',
                label: 'Группа',
                required: true,
                options: [['', 'Выберите группу'], ...groups.map((g) => [g.id, g.name])] as [
                  string,
                  string,
                ][],
              },
            ]
          : []),
        ...(needsDate
          ? [
              {
                key: 'requested_on',
                label: kind === 'freeze' ? 'Начало заморозки' : 'Дата отсутствия',
                type: 'date',
                required: true,
              },
            ]
          : []),
        {
          key: 'comment',
          label: kind === 'freeze' ? 'Срок и комментарий' : 'Комментарий',
          type: 'textarea',
          required: kind === 'freeze',
        },
      ]}
      onSubmit={(data) => mutation.mutate(data)}
      submitText="Отправить"
      loading={mutation.isPending}
      onCancel={close}
    />
  );
  return (
    <Modal
      compact
      open
      title={topics[kind]}
      description={child.name + ' · Запрос рассмотрит администратор школы'}
      onClose={close}
    >
      {mutation.error && (
        <p className="form-error" role="alert">
          {mutation.error.message}
        </p>
      )}
      {needsGroup ? (
        <QueryState query={school}>
          {groups.length ? (
            form
          ) : (
            <Empty title="Нет открытых групп" description="Уточните сроки набора у администратора." />
          )}
        </QueryState>
      ) : (
        form
      )}
    </Modal>
  );
}
