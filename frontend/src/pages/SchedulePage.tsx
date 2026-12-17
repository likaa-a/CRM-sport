import { useRecord } from '../shared/useRecord';
import { guard } from '../shared/Drafts';
import { Segments } from '../shared/Insights';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ListFilter } from 'lucide-react';
import { DateInput } from '../shared/DateInput';
import { useLocation, useNavigate } from 'react-router-dom';
import { zonedToUtc, zonedLocal } from '../shared/time';
import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Plus, MapPin, Check, X, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { save, useAll, useLookup } from '../shared/api';
import { day, localDate, statuses, type Row, type User, type FieldDef } from '../shared/config';
import { Badge, Button, Modal, Form, Empty, QueryState } from '../shared/ui';
import { useRelations } from './ResourcePage';

const fields: FieldDef[] = [
  { key: 'group_id', label: 'Группа', resource: 'groups', required: true },
  { key: 'coach_id', label: 'Тренер', resource: 'coaches', required: true },
  { key: 'hall_id', label: 'Зал', resource: 'halls', required: true },
  { key: 'starts_at', label: 'Начало занятия', type: 'datetime-local', required: true },
  { key: 'ends_at', label: 'Окончание занятия', type: 'datetime-local', required: true },
  { key: 'repeat_weeks', label: 'Повторять недель', type: 'number', min: 1, default: 1 },
  { key: 'note', label: 'Примечание', type: 'textarea' },
];
export function SchedulePage({
  user,
  attendanceMode = false,
  timezone = 'Europe/Moscow',
}: {
  user: User;
  attendanceMode?: boolean;
  timezone?: string;
}) {
  const location = useLocation(),
    navigate = useNavigate();
  const [showFilters, setShowFilters] = useState(false);
  const [date, setDate] = useState(localDate());
  const [view, setView] = useState<'day' | 'week' | 'month'>(attendanceMode ? 'day' : 'week');
  const [group, setGroup] = useState('');
  const [coach, setCoach] = useState('');
  const [hall, setHall] = useState('');
  const [direction, setDirection] = useState('');
  const [editor, setEditor] = useState<Row | null | undefined>(undefined);
  const [selected, setSelected] = useRecord('schedule');
  const [prefill, setPrefill] = useState<Row>({});
  useEffect(() => {
    if (selected) setDate(zonedLocal(selected.starts_at).slice(0, 10));
  }, [selected?.id]);
  function createSlot(ds: string, h = 16, copy?: Row) {
    const at = new Date(ds + 'T00:00:00');
    at.setHours(h + 1);
    const defaults = lookups.group_id.find((g) => g.id === group);
    setPrefill(
      copy
        ? { ...copy, id: undefined, recurring_id: undefined }
        : {
            starts_at: ds + 'T' + String(h).padStart(2, '0') + ':00',
            ends_at: localDate(at) + 'T' + String(at.getHours()).padStart(2, '0') + ':00',
            group_id: group,
            coach_id: coach || defaults?.coach_id,
            hall_id: hall || defaults?.hall_id,
          },
    );
    setEditor(null);
  }
  const [cancel, setCancel] = useState<Row | null>(null);
  const cache = useQueryClient();
  useEffect(() => {
    const state = location.state;
    if (!state) return;
    if (state.coach) {
      setCoach(state.coach);
      setShowFilters(true);
    }
    if (state.session) {
      setDate(zonedLocal(state.session.starts_at).slice(0, 10));
      setView('day');
      navigate(
        { pathname: location.pathname, search: '?record=' + state.session.id },
        { replace: true, state: null },
      );
      return;
    }
    if (state.day) {
      setDate(localDate());
      setView('day');
    }
    if (!attendanceMode && state.create && user.role === 'ADMIN') createSlot(date);
    navigate(location.pathname, { replace: true, state: null });
  }, [location.key]);
  const begin = new Date(date + 'T00:00:00');
  if (view === 'week') begin.setDate(begin.getDate() - ((begin.getDay() + 6) % 7));
  if (view === 'month') begin.setDate(1);
  const end = new Date(begin);
  end.setDate(end.getDate() + (view === 'day' ? 1 : view === 'week' ? 7 : 32));
  if (view === 'month') end.setDate(1);
  const query = useAll('schedule', {
    from: zonedToUtc(localDate(begin) + 'T00:00', timezone),
    to: zonedToUtc(localDate(end) + 'T00:00', timezone),
    student_id: user.role === 'PARENT' ? new URLSearchParams(location.search).get('student_id') || '' : '',
    group_id: group,
    coach_id: coach,
    hall_id: hall,
    sort: 'starts_at',
    order: 'asc',
  });
  const lookups = useRelations([
    ...fields,
    { key: 'direction_id', label: 'Направление', resource: 'directions' },
  ]);
  const mutation = useMutation({
    mutationFn: ({ path, data, method = 'POST' }: { path: string; data: Row; method?: string }) =>
      save(path, data, method),
    onSuccess: () => {
      cache.invalidateQueries();
      setEditor(undefined);
      setCancel(null);
      toast.success('Расписание обновлено');
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const dates: Date[] = [];
  for (let d = new Date(begin); d < end; d.setDate(d.getDate() + 1)) dates.push(new Date(d));
  const items =
    query.data?.items
      .filter((x) => !attendanceMode || x.status !== 'cancelled')
      .filter(
        (x) => !direction || lookups.group_id.find((g) => g.id === x.group_id)?.direction_id === direction,
      ) || [];
  const firstHour = Math.min(10, ...items.map((x) => Number(zonedLocal(x.starts_at).slice(11, 13))));
  const lastHour = Math.max(
    firstHour + 7,
    ...items.map((x) => Number(zonedLocal(x.starts_at).slice(11, 13))),
  );
  const hours = Array.from({ length: lastHour - firstHour + 1 }, (_, i) => i + firstHour);
  const color = (id: string) =>
    ['matcha', 'cherry', 'neutral'][
      Math.max(
        0,
        lookups.group_id.findIndex((g) => g.id === id),
      ) % 3
    ];
  const views = ['day', 'week', 'month'] as const;
  const move = (amount: number) => {
    const next = new Date(date + 'T12:00:00');
    if (view === 'month') {
      next.setDate(1);
      next.setMonth(next.getMonth() + amount);
    } else next.setDate(next.getDate() + amount * (view === 'week' ? 7 : 1));
    setDate(localDate(next));
  };
  const time = (value: string) =>
    new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone: timezone }).format(
      new Date(value),
    );
  return (
    <section className="page">
      <div className="page-heading">
        <div>
          {user.role === 'PARENT' && new URLSearchParams(location.search).has('student_id') && (
            <Link className="text-link" to="/schedule">
              Показать всех детей
            </Link>
          )}
          <h1>{attendanceMode ? 'Посещаемость' : 'Расписание тренировок'}</h1>
          {attendanceMode ? (
            <p>Выберите тренировку, чтобы отметить учеников</p>
          ) : (
            <p>
              План занятий{' '}
              {group
                ? 'группы «' + (lookups.group_id.find((g) => g.id === group)?.name || '') + '»'
                : 'для всех групп'}
            </p>
          )}
        </div>
        {!attendanceMode && user.role === 'ADMIN' && (
          <Button onClick={() => createSlot(date)}>
            <Plus size={18} />
            Добавить тренировку
          </Button>
        )}
      </div>
      <div className={attendanceMode ? 'journal' : 'calendar-layout'}>
        <div className="panel calendar-panel">
          <div className="calendar-toolbar">
            <div className="date-nav">
              <button className="icon-button" aria-label="Предыдущий период" onClick={() => move(-1)}>
                <ChevronLeft size={18} />
              </button>
              <DateInput
                label="Дата календаря"
                value={date}
                onValueChange={(value) => value && setDate(value)}
              />
              <button className="icon-button" aria-label="Следующий период" onClick={() => move(1)}>
                <ChevronRight size={18} />
              </button>
              <Button variant="ghost" onClick={() => setDate(localDate())}>
                Сегодня
              </Button>
            </div>
            {!attendanceMode && (
              <Segments
                name="Вид расписания"
                labels={['День', 'Неделя', 'Месяц']}
                active={views.indexOf(view)}
                onChange={(i) => setView(views[i])}
              />
            )}
            <Button variant="ghost" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}>
              <ListFilter size={17} />
              Фильтры
              {[group, coach, hall, direction].filter(Boolean).length
                ? ' (' + [group, coach, hall, direction].filter(Boolean).length + ')'
                : ''}
            </Button>
          </div>
          {showFilters && (
            <div className="toolbar">
              {[
                ['group_id', 'Все группы', group, setGroup],
                ['coach_id', 'Все тренеры', coach, setCoach],
                ['hall_id', 'Все залы', hall, setHall],
                ['direction_id', 'Все направления', direction, setDirection],
              ].map(([key, label, value, setter]: any) => (
                <select key={key} aria-label={label} value={value} onChange={(e) => setter(e.target.value)}>
                  <option value="">{label}</option>
                  {lookups[key]?.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </select>
              ))}
              <Button
                variant="ghost"
                onClick={() => {
                  setCoach('');
                  setGroup('');
                  setHall('');
                  setDirection('');
                }}
              >
                Сбросить
              </Button>
            </div>
          )}
          <QueryState query={query}>
            <div
              className={`calendar-grid ${view}`}
              style={{ '--rows': hours.length } as React.CSSProperties}
            >
              {view === 'week' && (
                <div className="hour-rail" aria-hidden="true">
                  <span />
                  {hours.map((h) => (
                    <span key={h}>{String(h).padStart(2, '0')}:00</span>
                  ))}
                </div>
              )}
              {dates.map((d) => {
                const ds = localDate(d);
                const training = items.filter((x) => zonedLocal(x.starts_at).slice(0, 10) === ds);
                return (
                  <div
                    style={
                      view === 'month' && d.getDate() === 1
                        ? ({ '--start-day': ((d.getDay() + 6) % 7) + 1 } as React.CSSProperties)
                        : undefined
                    }
                    className={`calendar-day ${ds === localDate() ? 'today' : ''}`}
                    key={ds}
                  >
                    <div className="calendar-day-title">
                      <span>{new Intl.DateTimeFormat('ru-RU', { weekday: 'short' }).format(d)}</span>
                      <strong>{d.getDate()}</strong>
                      <small>{new Intl.DateTimeFormat('ru-RU', { month: 'short' }).format(d)}</small>
                    </div>
                    {(view === 'week' ? hours : [-1]).map((h) => {
                      const slot =
                        h === -1
                          ? training
                          : training.filter((x) => Number(zonedLocal(x.starts_at).slice(11, 13)) === h);
                      return (
                        <div key={h} className="hour-slot">
                          {!slot.length && !attendanceMode && user.role === 'ADMIN' && (
                            <button
                              className="slot-add"
                              aria-label={'Создать тренировку ' + day(ds) + (h >= 0 ? ' в ' + h + ':00' : '')}
                              onClick={() => createSlot(ds, h < 0 ? 16 : h)}
                            >
                              <Plus size={16} />
                            </button>
                          )}
                          {slot.map((x) => (
                            <div
                              className={`training-card ${color(x.group_id)} ${x.status === 'cancelled' ? 'cancelled' : ''}`}
                              key={x.id}
                            >
                              <button
                                className="training-main"
                                title="Открыть занятие"
                                onClick={() => setSelected(x)}
                              >
                                <span className="training-time">
                                  {time(x.starts_at)} — {time(x.ends_at)}
                                </span>
                                <strong>
                                  {lookups.group_id.find((g) => g.id === x.group_id)?.name || 'Группа'}
                                </strong>
                                <span>{lookups.coach_id.find((c) => c.id === x.coach_id)?.name}</span>
                                <span className="training-place">
                                  <MapPin size={13} />
                                  {lookups.hall_id.find((h) => h.id === x.hall_id)?.name}
                                </span>
                                {x.status === 'cancelled' && <Badge value="cancelled" />}
                              </button>
                            </div>
                          ))}
                        </div>
                      );
                    })}
                    {training.length === 0 && (
                      <span className="no-training">
                        {attendanceMode
                          ? 'В этот день нет тренировок. Выберите другую дату.'
                          : view === 'day'
                            ? 'В этот день занятий нет. Выберите другую дату или откройте неделю.'
                            : 'Нет занятий'}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </QueryState>
        </div>
        {!attendanceMode && (
          <aside className="panel group-picker">
            <div className="panel-heading">
              <h2>
                Группы <span className="record-count">{lookups.group_id.length}</span>
              </h2>
              {group && (
                <button className="text-button" onClick={() => setGroup('')}>
                  Все
                </button>
              )}
            </div>
            {lookups.group_id.map((g) => (
              <button
                key={g.id}
                className={'group-pick ' + color(g.id)}
                role="switch"
                aria-checked={group === g.id}
                onClick={() => setGroup(group === g.id ? '' : g.id)}
              >
                <span>{g.name}</span>
                <small>{g.student_count} чел.</small>
              </button>
            ))}
            <Link to="/groups" className="text-link">
              {user.role === 'ADMIN' ? 'Управление группами' : 'Мои группы'}
              <ArrowUpRight size={16} />
            </Link>
          </aside>
        )}
      </div>
      <Modal
        open={editor !== undefined}
        onClose={() => setEditor(undefined)}
        title={editor ? 'Перенести тренировку' : 'Новая тренировка'}
        description={
          editor
            ? 'Проверьте изменения. После подтверждения участники получат уведомление.'
            : 'Время занятий указано по часовому поясу школы.'
        }
      >
        <Form
          key={editor?.id || 'new'}
          fields={
            editor
              ? [
                  ...fields.filter((x) => x.key !== 'repeat_weeks'),
                  ...(editor.recurring_id
                    ? [
                        {
                          key: 'scope',
                          label: 'Применить изменения',
                          default: 'one',
                          options: [
                            ['one', 'Только это занятие'],
                            ['future', 'Это и последующие'],
                            ['all', 'Вся серия'],
                          ] as [string, string][],
                        },
                      ]
                    : []),
                ]
              : fields
          }
          initial={editor || prefill}
          onSubmit={({ scope, ...data }) =>
            mutation.mutate({
              path: '/schedule' + (editor ? '/' + editor.id + '?scope=' + (scope || 'one') : ''),
              data,
              method: editor ? 'PATCH' : 'POST',
            })
          }
          loading={mutation.isPending}
          submitText={editor ? 'Подтвердить перенос' : 'Создать тренировку'}
          onCancel={() => setEditor(undefined)}
        />
      </Modal>
      <Modal
        open={!!cancel}
        onClose={() => setCancel(null)}
        title="Отменить тренировку?"
        description={
          cancel
            ? [
                lookups.group_id.find((g) => g.id === cancel.group_id)?.name,
                day(cancel.starts_at),
                time(cancel.starts_at),
              ].join(' · ') + '. Родители и тренер получат уведомление.'
            : undefined
        }
      >
        <div className="form-actions">
          <Button variant="secondary" onClick={() => setCancel(null)}>
            Назад
          </Button>
          <Button
            loading={mutation.isPending}
            onClick={() => mutation.mutate({ path: `/schedule/${cancel!.id}/cancel`, data: {} })}
          >
            Отменить тренировку
          </Button>
        </div>
      </Modal>
      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={lookups.group_id.find((g) => g.id === selected?.group_id)?.name || 'Тренировка'}
        description={
          selected ? `${day(selected.starts_at)} · ${time(selected.starts_at)}–${time(selected.ends_at)}` : ''
        }
      >
        {selected && (
          <>
            <div className="session-summary">
              <span>
                {[
                  lookups.coach_id.find((c) => c.id === selected.coach_id)?.name,
                  lookups.hall_id.find((h) => h.id === selected.hall_id)?.name,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
              {!attendanceMode && user.role === 'ADMIN' && selected.status !== 'cancelled' && (
                <div>
                  <Button
                    variant="ghost"
                    onClick={() =>
                      guard(() => {
                        setEditor(selected);
                        setSelected(null);
                      })
                    }
                  >
                    <Pencil size={15} />
                    Перенести
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() =>
                      guard(() => {
                        createSlot(date, 16, selected);
                        setSelected(null);
                      })
                    }
                  >
                    Копировать
                  </Button>
                  <Button
                    variant="ghost"
                    className="cancel-lesson"
                    onClick={() =>
                      guard(() => {
                        setCancel(selected);
                        setSelected(null);
                      })
                    }
                  >
                    <X size={15} />
                    Отменить тренировку
                  </Button>
                </div>
              )}
            </div>
            <AttendanceEditor key={selected.id} session={selected} user={user} />
          </>
        )}
      </Modal>
    </section>
  );
}
function AttendanceEditor({ session, user }: { session: Row; user: User }) {
  const members = useAll('memberships', { group_id: session.group_id, status: 'active' });
  const students = useLookup('students');
  const attendance = useAll('attendance', { session_id: session.id });
  const [marks, setMarks] = useState<Record<string, { status: string; comment: string }>>({});
  const cache = useQueryClient();
  const canMark =
    ['ADMIN', 'COACH'].includes(user.role) &&
    session.status !== 'cancelled' &&
    new Date(session.starts_at) <= new Date();
  const [comments, setComments] = useState<string[]>([]);
  const current = (id: string) =>
    marks[id] || attendance.data?.items.find((x) => x.student_id === id) || { status: '', comment: '' };
  const roster = members.data?.items || [];
  const unmarked = roster.filter((x) => !current(x.student_id).status);
  const hasDraft = Object.values(marks).some((m) => !!m.comment && !m.status);
  const mutation = useMutation({
    mutationFn: () =>
      save(
        `/attendance/${session.id}`,
        {
          marks: Object.entries(marks)
            .filter(([, v]) => v.status)
            .map(([student_id, value]) => ({ student_id, ...value })),
        },
        'PUT',
      ),
    onSuccess: () => {
      return cache.invalidateQueries().then(() => {
        setMarks({});
        toast.success('Посещаемость сохранена');
      });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <div data-unsaved={Object.keys(marks).length > 0}>
      <QueryState query={members}>
        <QueryState query={attendance}>
          <QueryState query={students}>
            {session.status === 'cancelled' ? (
              <p className="note">Занятие отменено</p>
            ) : (
              user.role !== 'PARENT' &&
              new Date(session.starts_at) > new Date() && (
                <p className="note">Посещаемость можно отметить после начала занятия.</p>
              )
            )}
            {canMark && !!members.data?.items.length && (
              <div className="attendance-toolbar">
                <strong aria-live="polite">
                  Отмечено {roster.length - unmarked.length} из {roster.length}
                </strong>
                {!!unmarked.length && (
                  <Button
                    variant="secondary"
                    disabled={mutation.isPending}
                    onClick={() =>
                      setMarks({
                        ...marks,
                        ...Object.fromEntries(
                          unmarked.map((x) => [
                            x.student_id,
                            { status: 'present', comment: current(x.student_id).comment },
                          ]),
                        ),
                      })
                    }
                  >
                    <Check size={17} />
                    {unmarked.length === roster.length ? 'Все присутствовали' : 'Остальные присутствовали'}
                  </Button>
                )}
              </div>
            )}
            <fieldset
              disabled={mutation.isPending}
              className={canMark ? 'attendance-list' : 'attendance-list roster'}
            >
              {members.data?.items.map((member) => {
                const value = current(member.student_id);
                return (
                  <div className="attendance-row" key={member.id}>
                    <strong>
                      {students.data?.find((s) => s.id === member.student_id)?.name || 'Ученик'}
                    </strong>
                    {canMark ? (
                      <>
                        <div className="attendance-statuses">
                          {['present', 'absent', 'late', 'excused'].map((status) => (
                            <button
                              aria-pressed={value.status === status}
                              className={value.status === status ? 'selected ' + status : ''}
                              key={status}
                              onClick={() =>
                                setMarks({
                                  ...marks,
                                  [member.student_id]: { status, comment: value.comment },
                                })
                              }
                            >
                              {statuses[status]}
                            </button>
                          ))}
                        </div>
                        {value.comment || comments.includes(member.student_id) ? (
                          <input
                            aria-label={`Комментарий: ${students.data?.find((s) => s.id === member.student_id)?.name || 'ученик'}`}
                            placeholder="Комментарий (необязательно)"
                            value={value.comment}
                            onChange={(e) =>
                              setMarks({
                                ...marks,
                                [member.student_id]: { status: value.status, comment: e.target.value },
                              })
                            }
                          />
                        ) : (
                          <button
                            className="text-button add-comment"
                            onClick={() => setComments([...comments, member.student_id])}
                          >
                            + Комментарий
                          </button>
                        )}
                      </>
                    ) : value.status ? (
                      <Badge value={value.status} />
                    ) : null}
                  </div>
                );
              })}
              {!members.data?.items.length && (
                <Empty
                  title="В группе нет учеников"
                  description="Администратор может добавить учеников в разделе «Группы»."
                />
              )}
            </fieldset>
            {hasDraft && (
              <p role="status" className="note">
                Выберите статус для каждого ученика с комментарием.
              </p>
            )}
            {canMark && !!members.data?.items.length && (
              <div className="form-actions">
                <Button
                  disabled={hasDraft || !Object.values(marks).some((x) => x.status)}
                  loading={mutation.isPending}
                  onClick={() => mutation.mutate()}
                >
                  Сохранить посещаемость
                </Button>
              </div>
            )}
          </QueryState>
        </QueryState>
      </QueryState>
    </div>
  );
}
