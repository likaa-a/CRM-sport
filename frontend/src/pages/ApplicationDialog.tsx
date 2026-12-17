import { ageText } from './Overview';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { api, save, useList, useLookup } from '../shared/api';
import { day, statuses, type Row } from '../shared/config';
import { organizationTime } from '../shared/time';
import { Button, Form, Modal, QueryState, Value } from '../shared/ui';

const stages = ['new', 'processing', 'contacted', 'trial', 'rejected', 'closed'];

export function ApplicationDialog({
  row,
  lookups,
  onClose,
}: {
  row: Row;
  lookups: Record<string, Row[]>;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const cache = useQueryClient();
  const [enroll, setEnroll] = useState(false);
  const matches = useQuery<Row[]>({
    queryKey: ['parent-matches', row.id],
    enabled: enroll,
    queryFn: () => api('/applications/' + row.id + '/parent-matches'),
  });
  const [status, setStatus] = useState(row.status);
  const [owner, setOwner] = useState(row.owner_id || '');
  const [trial, setTrial] = useState(row.trial_session_id || '');
  const [comment, setComment] = useState(row.comment || '');
  const [showHistory, setShowHistory] = useState(false);
  const history = useList('application-history', { application_id: row.id, page_size: 200 }, showHistory);
  const admins = useLookup('users', !row.student_id);
  const schedule = useLookup('schedule', status === 'trial' && !row.student_id);
  const groupName = (id: string) => lookups.group_id?.find((g) => g.id === id)?.name;
  const sessions = (schedule.data || [])
    .filter(
      (s) =>
        s.id === row.trial_session_id ||
        (s.status !== 'cancelled' &&
          new Date(s.starts_at) > new Date() &&
          (!row.group_id || s.group_id === row.group_id)),
    )
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const openStudent = (id: string) => navigate('/students', { state: { openId: id } });
  const dirty =
    status !== row.status ||
    owner !== (row.owner_id || '') ||
    comment !== (row.comment || '') ||
    (status === 'trial' && trial !== (row.trial_session_id || ''));
  const mutation = useMutation({
    mutationFn: (data: Row) =>
      enroll
        ? save('/applications/' + row.id + '/convert', data)
        : save(
            '/applications/' + row.id,
            {
              status,
              owner_id: owner || null,
              comment,
              trial_session_id: status === 'trial' ? trial : null,
            },
            'PATCH',
          ),
    onSuccess: async (result) => {
      await cache.invalidateQueries();
      toast.success(enroll ? 'Ученик зачислен' : 'Заявка обновлена');
      if (enroll) navigate('/students?record=' + result.id, { replace: true });
      else onClose();
    },
  });
  const close = () => {
    if (!mutation.isPending) onClose();
  };
  return (
    <Modal
      open
      onClose={close}
      compact
      title={enroll ? 'Зачислить ученика' : row.child_name}
      description={enroll ? row.child_name : 'Заявка от ' + day(row.created_at)}
    >
      <div className="case-summary">
        <strong>{row.parent_name}</strong>
        <Value value={row.phone} column="phone" />
        {row.email && (
          <a className="text-link" href={'mailto:' + row.email}>
            {row.email}
          </a>
        )}
        <span>
          {[
            row.child_age != null ? ageText(row.child_age) : null,
            lookups.direction_id?.find((d) => d.id === row.direction_id)?.name,
            groupName(row.group_id),
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </div>
      {mutation.error && (
        <p className="form-error" role="alert">
          {mutation.error.message}
        </p>
      )}
      {enroll ? (
        <>
          <QueryState query={matches}>
            <p className="task-hint">
              {matches.data?.length
                ? 'Совпадает телефон или почта. Проверьте, кому можно открыть доступ к ребёнку.'
                : 'Создадим карточки ученика и родителя.'}
              {row.group_id && ' Ученик будет зачислен в выбранную группу.'}
            </p>
            <Form
              fields={[
                ...(matches.data?.length
                  ? [
                      {
                        key: 'choice',
                        label: 'Родитель',
                        required: true,
                        options: [
                          ['', 'Выберите карточку'],
                          ...matches.data.map((p) => [
                            p.id,
                            [p.name, p.phone, p.email].filter(Boolean).join(' · '),
                          ]),
                          ['new', 'Это другой человек, создать карточку'],
                        ] as [string, string][],
                      },
                    ]
                  : []),
                { key: 'birth_date', label: 'Дата рождения ребёнка', type: 'date', required: true },
              ]}
              onSubmit={({ choice, birth_date }) =>
                mutation.mutate({
                  birth_date,
                  parent_id: choice && choice !== 'new' ? choice : null,
                  create_new_parent: choice === 'new',
                })
              }
              loading={mutation.isPending}
              submitText="Зачислить"
              onCancel={() => {
                mutation.reset();
                setEnroll(false);
              }}
            />
          </QueryState>
        </>
      ) : (
        <>
          {row.student_id ? (
            <>
              {comment && <p className="task-hint">{comment}</p>}
              <Button onClick={() => openStudent(row.student_id)}>
                Открыть карточку ученика <ArrowRight size={16} />
              </Button>
            </>
          ) : (
            <form
              data-unsaved={dirty && !mutation.isPending && !mutation.isSuccess}
              className="form"
              onSubmit={(e) => {
                e.preventDefault();
                if (dirty && !mutation.isPending) mutation.mutate({});
              }}
            >
              <div className="form-grid">
                <label className="field">
                  Статус
                  <select aria-label="Статус" value={status} onChange={(e) => setStatus(e.target.value)}>
                    {stages.map((s) => (
                      <option key={s} value={s}>
                        {statuses[s]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Ответственный
                  <select
                    aria-label="Ответственный"
                    disabled={!admins.data}
                    value={owner}
                    onChange={(e) => setOwner(e.target.value)}
                  >
                    <option value="">Не назначен</option>
                    {admins.data
                      ?.filter((a) => a.role === 'ADMIN' && (a.active || a.id === row.owner_id))
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                  </select>
                </label>
                {status === 'trial' && (
                  <label className="field wide">
                    Пробная тренировка
                    <select
                      aria-label="Пробная тренировка"
                      value={trial}
                      required
                      onChange={(e) => setTrial(e.target.value)}
                    >
                      <option value="">
                        {schedule.isPending
                          ? 'Загрузка…'
                          : sessions.length
                            ? 'Выберите тренировку'
                            : 'Нет доступных тренировок'}
                      </option>
                      {sessions.map((s) => (
                        <option key={s.id} value={s.id}>
                          {day(s.starts_at)} · {organizationTime(s.starts_at)} · {groupName(s.group_id)}
                          {s.status === 'cancelled' ? ' (отменена)' : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="field wide">
                  Комментарий
                  <textarea
                    rows={3}
                    value={comment}
                    maxLength={2000}
                    onChange={(e) => setComment(e.target.value)}
                  />
                </label>
              </div>
              <div className="form-actions">
                {dirty ? (
                  <Button type="submit" disabled={status === 'trial' && !trial} loading={mutation.isPending}>
                    Сохранить
                  </Button>
                ) : ['closed', 'rejected'].includes(status) ? (
                  <Button type="button" variant="secondary" onClick={() => setStatus('processing')}>
                    Вернуть в работу
                  </Button>
                ) : (
                  <Button
                    type="button"
                    onClick={() => {
                      mutation.reset();
                      setEnroll(true);
                    }}
                  >
                    <UserPlus size={16} />
                    Зачислить ученика
                  </Button>
                )}
              </div>
            </form>
          )}
          <details className="optional-fields" onToggle={(e) => setShowHistory(e.currentTarget.open)}>
            <summary>История заявки</summary>
            {showHistory && (
              <QueryState query={history}>
                {!history.data?.items.length && <p>Изменений пока нет</p>}
                {history.data?.items.map((h) => (
                  <p className="case-event" key={h.id}>
                    <strong>
                      {day(h.created_at)} · {statuses[h.status]}
                    </strong>
                    {h.comment}
                  </p>
                ))}
              </QueryState>
            )}
          </details>
        </>
      )}
    </Modal>
  );
}
