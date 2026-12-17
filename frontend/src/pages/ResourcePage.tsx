import { StudentHighlights, FinanceSummary } from '../shared/StudentHighlights';
import { ageText } from './Overview';
import { ApplicationDialog } from './ApplicationDialog';
import * as Dropdown from '@radix-ui/react-dropdown-menu';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { StudentList } from '../shared/StudentList';
import { useRecord } from '../shared/useRecord';
import { guard } from '../shared/Drafts';
import { queryString } from '../shared/api';
import { useRef, useEffect } from 'react';
import { SlidersHorizontal, Ellipsis, ChevronRight } from 'lucide-react';
import { DateInput } from '../shared/DateInput';
import { zonedToUtc } from '../shared/time';
import { useState } from 'react';
import { StudentFiles } from './StudentFiles';
import { useMutation, useQueries, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Search,
  Download,
  Pencil,
  Trash2,
  Snowflake,
  RotateCcw,
  CreditCard,
  UserPlus,
  Power,
  ArrowRight,
} from 'lucide-react';
import { toast } from 'sonner';
import { allPages, save, useList } from '../shared/api';
import {
  modules,
  statuses,
  labels,
  day,
  money,
  localDate,
  type FieldDef,
  type Row,
  type User,
} from '../shared/config';
import { Button, Modal, Form, Table, QueryState, Empty, Pagination, Value } from '../shared/ui';

export function useRelations(fields: FieldDef[]) {
  const refs = fields.filter((f) => f.resource);
  const results = useQueries({
    queries: refs.map((f) => ({
      queryKey: ['lookup', f.resource],
      queryFn: async ({ signal }) => (await allPages(f.resource!, {}, signal)).items,
    })),
  });
  return Object.fromEntries(refs.map((f, i) => [f.key, results[i].data || []])) as Record<string, Row[]>;
}
export function ResourcePage({
  resource,
  user,
  filters = {},
  embedded = false,
  related,
  contextRow,
}: {
  contextRow?: Row;
  related?: React.ReactNode;
  resource: string;
  user: User;
  filters?: Row;
  embedded?: boolean;
}) {
  const location = useLocation(),
    navigate = useNavigate();
  const [showFilters, setShowFilters] = useState(false);
  const config = modules[resource];
  const cache = useQueryClient();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string>((!embedded && location.state?.status) || '');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState('created_at');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [method, setMethod] = useState('');
  const [groupFilter, setGroupFilter] = useState('');
  const [coachFilter, setCoachFilter] = useState('');
  const [editor, setEditor] = useState<Row | null | undefined>(undefined);
  const [detail, setDetail] = useRecord(resource, embedded);
  const operation = useRef<string | null>(null);
  const debtOnly =
    resource === 'subscriptions' && !embedded && new URLSearchParams(location.search).get('debt') === '1';

  const [action, setAction] = useState<{
    title: string;
    path: string;
    fields: FieldDef[];
    initial?: Row;
    method?: string;
    fixed?: Row;
    submitText?: string;
    description?: string;
  } | null>(null);
  useEffect(() => {
    if (editor === undefined && !action) operation.current = null;
  }, [editor, action]);
  const params = {
    student_id:
      !embedded && user.role === 'PARENT' && ['payments', 'subscriptions'].includes(resource)
        ? new URLSearchParams(location.search).get('student_id') || ''
        : '',
    debt: debtOnly ? '1' : '',
    q: search,
    page,
    status,
    sort,
    method,
    ...(from ? { from: zonedToUtc(from + 'T00:00') } : {}),
    ...(to
      ? { to: zonedToUtc(localDate(new Date(new Date(to + 'T12:00:00').getTime() + 86400000)) + 'T00:00') }
      : {}),
    order: sort === 'created_at' ? 'desc' : 'asc',
    ...(groupFilter ? { group_id: groupFilter } : {}),
    ...(coachFilter ? { coach_id: coachFilter } : {}),
    ...filters,
  };
  const query = useList(resource, params);
  const refFields = config.fields.filter(
    (f) =>
      !f.resource ||
      user.role === 'ADMIN' ||
      (f.resource !== 'users' && !(user.role === 'ACCOUNTANT' && ['coaches', 'halls'].includes(f.resource))),
  );
  const lookups = useRelations([
    ...refFields,

    ...(resource === 'students' && user.role !== 'ACCOUNTANT'
      ? [
          { key: 'group_filter', label: 'Группа', resource: 'groups' },
          { key: 'coach_filter', label: 'Тренер', resource: 'coaches' },
        ]
      : []),
  ]);
  const canWrite =
    user.role === 'ADMIN' ||
    (user.role === 'ACCOUNTANT' && ['payments', 'subscriptions'].includes(resource)) ||
    (user.role === 'COACH' && resource === 'achievements') ||
    (user.role === 'PARENT' && ['appeals', 'participants'].includes(resource));
  const creatable =
    canWrite && (!config.readOnly || ['payments', 'subscriptions', 'users'].includes(resource));
  useEffect(() => {
    if (embedded || !location.state) return;
    const { openId, create, status } = location.state;
    const target = new URLSearchParams(location.search);
    if (openId) target.set('record', openId);
    navigate({ pathname: location.pathname, search: target.toString() }, { replace: true, state: null });
    if (status) setStatus(status);
    if (create && creatable) setEditor(null);
  }, [location.key]);
  const mutation = useMutation({
    mutationFn: ({ path, data, method = 'POST' }: { path: string; data: Row; method?: string }) =>
      save(path, data, method),
    onSuccess: async () => {
      await cache.invalidateQueries();
      setEditor(undefined);
      setAction(null);
      setDetail(null);
      toast.success('Изменения сохранены');
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const submit = (data: Row) => {
    if (contextRow && filters.student_id) data.student_id = filters.student_id;
    if (resource === 'payments') data.idempotency_key = operation.current ??= crypto.randomUUID();
    if (resource === 'appeals' && !editor?.id) data.user_id = user.id;
    mutation.mutate({
      path: `/${resource}${editor?.id ? '/' + editor.id : ''}`,
      data,
      method: editor?.id ? 'PATCH' : 'POST',
    });
  };
  const perform = (
    title: string,
    path: string,
    fields: FieldDef[] = [],
    initial: Row = {},
    method = 'POST',
    description?: string,
    submitText?: string,
  ) =>
    setAction({
      title,
      path,
      fields,
      initial,
      method,
      description: [
        detail && resource === 'subscriptions'
          ? [!contextRow && studentName(detail), tariff(detail)?.name].filter(Boolean).join(' · ')
          : null,
        description,
      ]
        .filter(Boolean)
        .join(' · '),
      submitText,
    });
  const studentName = (row: Row) => lookups.student_id?.find((s) => s.id === row.student_id)?.name;
  const tariff = (row: Row) => lookups.type_id?.find((t) => t.id === row.type_id);
  const pay = (row: Row) =>
    setAction({
      title: 'Принять оплату',
      path: '/payments',
      fields: modules.payments.fields.filter((f) => !['student_id', 'subscription_id'].includes(f.key)),
      fixed: { student_id: row.student_id, subscription_id: row.id, idempotency_key: crypto.randomUUID() },
      initial: { amount: row.debt },
      description: [
        contextRow?.id === row.student_id ? null : studentName(row),
        tariff(row)?.name,
        'К оплате ' + money(row.debt),
      ]
        .filter(Boolean)
        .join(' · '),
      submitText: 'Принять оплату',
    });
  const enrollment = () => {
    const ids = new Set(
      query.data?.items
        .filter((item) => ['active', 'waiting'].includes(item.status))
        .map((item) => item.group_id),
    );
    const options = (lookups.group_id || [])
      .filter((g) => g.status === 'active' && !ids.has(g.id))
      .map(
        (g) =>
          [g.id, g.name + ' · ' + (g.free_places ? 'мест — ' + g.free_places : 'лист ожидания')] as [
            string,
            string,
          ],
      );
    if (!options.length) {
      toast.info('Нет других активных групп для записи');
      return;
    }
    perform('Записать в группу', '/groups/enroll', [
      {
        key: 'group_id',
        label: 'Группа',
        required: true,
        options: [['', 'Выберите группу'], ...options],
      },
      { key: 'waitlist', label: 'Добавить в лист ожидания', type: 'checkbox' },
    ]);
  };
  const submitAction = (data: Row) => {
    if (!action) return;
    if (action.path.endsWith('/refund')) data.idempotency_key = operation.current ??= crypto.randomUUID();
    if (action.path === '/groups/enroll') {
      mutation.mutate({
        path: '/groups/' + data.group_id + '/enroll',
        data: { student_id: filters.student_id, waitlist: data.waitlist },
      });
    } else mutation.mutate({ path: action.path, data: { ...data, ...action.fixed }, method: action.method });
  };

  const extraActions = (row: Row) => (
    <>
      {resource === 'subscriptions' && canWrite && (
        <>
          {Number(row.debt) > 0 && (
            <Button onClick={() => pay(row)}>
              <CreditCard size={16} />
              Принять оплату
            </Button>
          )}
          {row.status === 'active' && tariff(row)?.kind === 'family' && (
            <button
              className="icon-button"
              aria-label="Добавить ребёнка в семейный абонемент"
              title="Добавить ребёнка в семейный абонемент"
              onClick={() =>
                perform('Семейный абонемент', `/subscriptions/${row.id}/members`, [
                  { key: 'student_id', label: 'Ребёнок', resource: 'students', required: true },
                ])
              }
            >
              <UserPlus size={16} />
            </button>
          )}
          {tariff(row)?.status === 'active' && row.status !== 'cancelled' && (
            <button
              className="icon-button"
              title="Продлить абонемент"
              aria-label="Продлить абонемент"
              onClick={() =>
                perform(
                  'Продлить абонемент',
                  `/subscriptions/${row.id}/renew`,
                  [],
                  {},
                  'POST',
                  'Новый абонемент начнётся после окончания текущего. Стоимость берётся из действующего тарифа.',
                )
              }
            >
              <RotateCcw size={16} />
            </button>
          )}
          {['active', 'upcoming'].includes(row.effective_status) && row.freeze_limit > 0 && (
            <button
              className="icon-button"
              title="Заморозить"
              aria-label="Заморозить"
              onClick={() =>
                perform(
                  'Заморозить абонемент',
                  `/subscriptions/${row.id}/freeze`,
                  [
                    { key: 'starts_on', label: 'Начало', type: 'date', required: true },
                    { key: 'ends_on', label: 'Окончание', type: 'date', required: true },
                  ],
                  { starts_on: row.starts_on > localDate() ? row.starts_on : localDate() },
                )
              }
            >
              <Snowflake size={16} />
            </button>
          )}
          {row.effective_status === 'frozen' && (
            <button
              className="text-button"
              onClick={() => perform('Возобновить абонемент', `/subscriptions/${row.id}/resume`)}
            >
              Возобновить
            </button>
          )}
          {row.status === 'active' && (
            <button
              className="icon-button danger-text"
              title="Завершить абонемент"
              aria-label="Завершить абонемент"
              onClick={() =>
                perform(
                  'Завершить абонемент?',
                  `/subscriptions/${row.id}/cancel`,
                  [],
                  {},
                  'POST',
                  'Занятия по нему больше не списываются. Возврат средств оформляется отдельно в финансах.',
                )
              }
            >
              <Power size={16} />
            </button>
          )}
        </>
      )}
      {resource === 'payments' && canWrite && (
        <button
          className="text-button"
          onClick={() =>
            perform(
              'Оформить возврат',
              `/payments/${row.id}/refund`,
              [
                { key: 'amount', label: 'Сумма, ₽', type: 'number', required: true, min: 0.01 },
                { key: 'reason', label: 'Основание возврата', type: 'textarea', required: true },
              ],
              {},
              'POST',
              [studentName(row), day(row.created_at), 'Платёж ' + money(row.amount)]
                .filter(Boolean)
                .join(' · '),
              'Оформить возврат',
            )
          }
        >
          Возврат
        </button>
      )}
      {resource === 'users' && canWrite && (
        <button
          className="icon-button"
          title={row.active ? 'Отключить доступ' : 'Включить доступ'}
          aria-label={row.active ? 'Отключить доступ' : 'Включить доступ'}
          disabled={row.id === user.id}
          onClick={() =>
            perform(row.active ? 'Отключить доступ?' : 'Включить доступ?', `/users/${row.id}/toggle`)
          }
        >
          <Power size={16} />
        </button>
      )}
      {resource === 'memberships' && user.role === 'ADMIN' && row.status === 'waiting' && (
        <button
          className="text-button"
          onClick={() =>
            perform('Зачислить из листа ожидания', `/groups/${row.group_id}/enroll`, [], {
              student_id: row.student_id,
            })
          }
        >
          Зачислить
        </button>
      )}
      {resource === 'memberships' && user.role === 'ADMIN' && ['active', 'waiting'].includes(row.status) && (
        <button
          className="icon-button danger-text"
          title="Убрать из группы"
          aria-label="Убрать из группы"
          onClick={() =>
            perform(
              'Убрать ученика из группы?',
              `/groups/${row.group_id}/remove/${row.student_id}`,
              [],
              {},
              'POST',
              [studentName(row), lookups.group_id?.find((g) => g.id === row.group_id)?.name]
                .filter(Boolean)
                .join(' · '),
              'Убрать',
            )
          }
        >
          <Trash2 size={16} />
        </button>
      )}
    </>
  );
  const filterCount = [status, from, to, method, groupFilter, coachFilter, sort === 'name'].filter(
    Boolean,
  ).length;
  const statusOptions =
    resource === 'applications'
      ? ['new', 'processing', 'contacted', 'trial', 'enrolled', 'rejected', 'closed'].map((x) => [
          x,
          statuses[x],
        ])
      : config.fields.find((f) => f.key === 'status')?.options;
  const hasFilter =
    !contextRow &&
    (!!statusOptions || config.columns.includes('name') || ['payments', 'refunds'].includes(resource));
  const canSearch = (!contextRow || !!filters.group_id) && !['audit', 'freezes'].includes(resource);
  const reset = () => {
    setSearch('');
    setStatus('');
    setPage(1);
    setSort('created_at');
    setGroupFilter('');
    setCoachFilter('');
    setFrom('');
    setTo('');
    setMethod('');
  };
  const displayTitle =
    user.role === 'PARENT' && resource === 'students'
      ? 'Мои дети'
      : resource === 'payments'
        ? 'Поступления'
        : config.title;
  const placeholder =
    (
      {
        students: 'Имя или телефон родителя',
        applications: 'Ребёнок, родитель или телефон',
        parents: 'Имя, телефон или почта',
        groups: 'Название группы',
        payments: 'Имя ученика',
        subscriptions: 'Имя ученика',
        users: 'Имя или почта',
        coaches: 'Имя или телефон',
        news: 'Заголовок новости',
      } as Row
    )[resource] || 'Поиск';
  const canEdit = user.role === 'ADMIN' && !config.readOnly && resource !== 'appeals';
  const menu = (row: Row) => (
    <Dropdown.Root modal={false}>
      <Dropdown.Trigger
        className="icon-button"
        aria-label={'Действия · ' + (row.name || row.title || config.title)}
        title="Действия"
      >
        <Ellipsis size={21} />
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content className="dropdown-content" sideOffset={4} align="end">
          <Dropdown.Item onSelect={() => setEditor(row)}>
            <Pencil size={16} />
            Редактировать
          </Dropdown.Item>
          <Dropdown.Item
            className="danger-text"
            onSelect={() =>
              perform(
                'Удалить запись?',
                `/${resource}/${row.id}`,
                [],
                {},
                'DELETE',
                [row.name || row.title || row.child_name || studentName(row), 'Действие нельзя отменить.']
                  .filter(Boolean)
                  .join(' · '),
              )
            }
          >
            <Trash2 size={16} />
            Удалить
          </Dropdown.Item>
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
  const rowActions = (row: Row) =>
    canEdit ? (
      menu(row)
    ) : resource === 'subscriptions' ? (
      canWrite && Number(row.debt) > 0 ? (
        <button className="text-button" onClick={() => pay(row)}>
          Принять оплату
        </button>
      ) : (
        <button
          className="icon-button"
          title="Абонемент"
          aria-label="Открыть абонемент"
          onClick={() => setDetail(row)}
        >
          <ChevronRight size={18} />
        </button>
      )
    ) : (
      extraActions(row)
    );
  const hasActions =
    canEdit ||
    (canWrite && resource === 'subscriptions' && query.data?.items.some((r) => Number(r.debt) > 0)) ||
    (canWrite && ['payments', 'users', 'memberships'].includes(resource));
  const inline = !!contextRow;
  const inStep = inline && (editor !== undefined || !!action || !!detail);
  const columns = config.columns.filter(
    (k) => !(inline && k in filters) && !(user.role === 'COACH' && k === 'price'),
  );
  const student =
    resource === 'students' && detail ? query.data?.items.find((r) => r.id === detail.id) || detail : null;
  const canJoin =
    resource === 'memberships' &&
    filters.student_id &&
    user.role === 'ADMIN' &&
    contextRow?.status === 'active';
  return (
    <section className={embedded ? 'embedded' : 'page resource-page'}>
      {!embedded && (
        <div className="page-heading">
          <div className="list-heading">
            <h1>
              {displayTitle} {query.data && <span className="record-count">{query.data.total}</span>}
            </h1>
            {related}
            {params.student_id && !embedded && (
              <Link className="text-link" to={'/' + resource}>
                Все дети
              </Link>
            )}
            {resource === 'payments' && user.role === 'PARENT' && (
              <Link className="text-link" to="/appeals" state={{ create: true }}>
                Уточнить оплату в школе
              </Link>
            )}
            {resource === 'subscriptions' && ['ADMIN', 'ACCOUNTANT'].includes(user.role) && (
              <Link
                className="text-link"
                to={debtOnly ? '/subscriptions' : '/subscriptions?debt=1'}
                onClick={() => setPage(1)}
              >
                {debtOnly ? 'Все абонементы' : 'Только с долгом'}
              </Link>
            )}
          </div>
          <div className="heading-actions">
            {creatable && (
              <Button onClick={() => setEditor(null)}>
                <Plus size={18} />
                Добавить {config.singular}
              </Button>
            )}
          </div>
        </div>
      )}
      {!embedded && resource === 'payments' && user.role !== 'PARENT' && <FinanceSummary />}
      {!inStep && (
        <>
          {canJoin && (
            <div className="embedded-actions">
              <Button variant="secondary" disabled={query.isPending} onClick={enrollment}>
                <UserPlus size={16} />
                Записать в группу
              </Button>
            </div>
          )}
          {embedded && creatable && (
            <div className="embedded-actions">
              <Button variant="secondary" onClick={() => setEditor(null)}>
                <Plus size={16} />
                Добавить {config.singular}
              </Button>
            </div>
          )}
          <div className="panel">
            {(canSearch || hasFilter || resource === 'refunds') && (
              <div className="toolbar list-tools">
                {canSearch && (
                  <div className="search-field">
                    <Search size={18} />
                    <input
                      type="search"
                      aria-label={`Поиск: ${config.title}`}
                      value={search}
                      onChange={(e) => {
                        setSearch(e.target.value);
                        setPage(1);
                      }}
                      placeholder={placeholder}
                    />
                  </div>
                )}
                {hasFilter && (
                  <Button
                    variant={showFilters || filterCount ? 'secondary' : 'ghost'}
                    aria-expanded={showFilters}
                    onClick={() => setShowFilters(!showFilters)}
                  >
                    <SlidersHorizontal size={17} />
                    Фильтры{filterCount > 0 ? ' · ' + filterCount : ''}
                  </Button>
                )}
                {!embedded &&
                  ['students', 'groups', 'payments', 'refunds', 'subscriptions', 'applications'].includes(
                    resource,
                  ) &&
                  ['ADMIN', 'ACCOUNTANT'].includes(user.role) &&
                  !(user.role === 'ACCOUNTANT' && ['students', 'groups'].includes(resource)) && (
                    <a
                      className="button ghost export"
                      aria-label="Экспорт CSV"
                      title="Скачать отфильтрованные записи в CSV"
                      href={`/api/v1/exports/${resource}?${queryString({ ...params, page: undefined })}`}
                    >
                      <Download size={17} />
                      <span>Экспорт</span>
                    </a>
                  )}
              </div>
            )}
            {showFilters && (
              <div className="toolbar filter-bar">
                {statusOptions && (
                  <select
                    aria-label="Фильтр по статусу"
                    value={status}
                    onChange={(e) => {
                      setStatus(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="">Все статусы</option>
                    {statusOptions.map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                )}
                {resource === 'students' && user.role !== 'ACCOUNTANT' && (
                  <>
                    <select
                      aria-label="Фильтр по группе"
                      value={groupFilter}
                      onChange={(e) => {
                        setGroupFilter(e.target.value);
                        setPage(1);
                      }}
                    >
                      <option value="">Все группы</option>
                      {lookups.group_filter?.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Фильтр по тренеру"
                      value={coachFilter}
                      onChange={(e) => {
                        setCoachFilter(e.target.value);
                        setPage(1);
                      }}
                    >
                      <option value="">Все тренеры</option>
                      {lookups.coach_filter?.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </>
                )}
                {['payments', 'refunds'].includes(resource) && (
                  <>
                    <label>
                      С{' '}
                      <DateInput
                        label="Платежи с"
                        value={from}
                        onValueChange={(value) => {
                          setFrom(value);
                          setPage(1);
                        }}
                      />
                    </label>
                    <label>
                      По{' '}
                      <DateInput
                        label="Платежи по"
                        value={to}
                        onValueChange={(value) => {
                          setTo(value);
                          setPage(1);
                        }}
                      />
                    </label>
                    {['payments', 'refunds'].includes(resource) && (
                      <select
                        aria-label="Способ оплаты"
                        value={method}
                        onChange={(e) => {
                          setMethod(e.target.value);
                          setPage(1);
                        }}
                      >
                        <option value="">Все способы оплаты</option>
                        {['cash', 'transfer', 'terminal'].map((x) => (
                          <option key={x} value={x}>
                            {statuses[x]}
                          </option>
                        ))}
                      </select>
                    )}
                  </>
                )}
                {config.columns.includes('name') && (
                  <select
                    aria-label="Сортировка"
                    value={sort}
                    onChange={(e) => {
                      setSort(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="created_at">Сначала новые</option>
                    <option value="name">По алфавиту</option>
                  </select>
                )}
                <Button variant="ghost" onClick={reset}>
                  Сбросить
                </Button>
              </div>
            )}
            <QueryState query={query}>
              {query.data?.items.length ? (
                resource === 'students' ? (
                  <StudentList rows={query.data.items} onOpen={setDetail} actions={rowActions} />
                ) : (
                  <Table
                    rows={query.data.items}
                    columns={columns}
                    lookups={lookups}
                    onOpen={setDetail}
                    actions={hasActions ? rowActions : undefined}
                  />
                )
              ) : search || filterCount ? (
                <Empty
                  title="Ничего не найдено"
                  description="Попробуйте другой запрос или уберите фильтры."
                  action={
                    <Button variant="secondary" onClick={reset}>
                      Сбросить поиск и фильтры
                    </Button>
                  }
                />
              ) : (
                <Empty
                  title="Записей пока нет"
                  description={
                    creatable
                      ? 'Нажмите «Добавить ' + config.singular + '», чтобы создать первую запись.'
                      : 'Здесь появятся записи школы.'
                  }
                />
              )}
            </QueryState>
            {(page > 1 || (query.data?.total || 0) > 20) && (
              <Pagination page={page} total={query.data?.total || 0} onChange={setPage} />
            )}
          </div>
        </>
      )}
      <Modal
        inline={inline}
        compact={config.fields.length <= 5}
        open={editor !== undefined}
        onClose={() => setEditor(undefined)}
        title={`${editor ? 'Редактировать' : 'Добавить'} ${config.singular}`}
      >
        <Form
          key={editor?.id || 'new'}
          fields={config.fields.filter(
            (f) =>
              !(inline && f.key in filters) &&
              !(
                user.role === 'PARENT' &&
                resource === 'participants' &&
                ['status', 'result'].includes(f.key)
              ),
          )}
          initial={{
            ...(resource === 'subscriptions' ? { starts_on: localDate() } : {}),
            ...filters,
            ...editor,
          }}
          loading={mutation.isPending}
          onSubmit={submit}
          onCancel={inline ? undefined : () => setEditor(undefined)}
        />
      </Modal>
      <Modal
        inline={inline}
        compact
        open={!!action}
        onClose={() => setAction(null)}
        title={action?.title || ''}
        description={action?.description || (action?.fields.length ? undefined : 'Подтвердите действие.')}
      >
        {action &&
          (action.fields.length ? (
            <Form
              key={action.path}
              fields={action.fields}
              initial={action.initial}
              loading={mutation.isPending}
              onSubmit={submitAction}
              submitText={action.submitText}
              onCancel={inline ? undefined : () => setAction(null)}
            />
          ) : (
            <div className="form-actions">
              {!inline && (
                <Button variant="secondary" onClick={() => setAction(null)}>
                  Отмена
                </Button>
              )}
              <Button
                loading={mutation.isPending}
                onClick={() =>
                  mutation.mutate({ path: action.path, data: action.initial || {}, method: action.method })
                }
              >
                {action.submitText || (action.method === 'DELETE' ? 'Удалить' : 'Подтвердить')}
              </Button>
            </div>
          ))}
      </Modal>
      {detail && resource === 'applications' && user.role === 'ADMIN' && (
        <ApplicationDialog row={detail} lookups={lookups} onClose={() => setDetail(null)} />
      )}
      <Modal
        inline={inline}
        badge={student?.status}
        leading={
          student ? (
            <span className="avatar large student-portrait" aria-hidden="true">
              {student.name
                .split(' ')
                .slice(0, 2)
                .map((x: string) => x[0])
                .join('')}
            </span>
          ) : undefined
        }
        compact={!['students', 'groups'].includes(resource)}
        open={!!detail && !action && resource !== 'applications'}
        onClose={() => setDetail(null)}
        title={
          detail?.name ||
          detail?.title ||
          detail?.child_name ||
          (inline ? undefined : lookups.student_id?.find((x) => x.id === detail?.student_id)?.name) ||
          config.title
        }
        description={
          student
            ? [
                student.age != null ? ageText(student.age) : null,
                student.group_names,
                student.enrolled_on ? 'В школе с ' + day(student.enrolled_on) : null,
              ]
                .filter(Boolean)
                .join(' · ')
            : detail?.effective_status
              ? statuses[detail.effective_status]
              : detail?.status
                ? statuses[detail.status]
                : undefined
        }
      >
        {detail && (
          <RecordDetail
            row={student || detail}
            resource={resource}
            user={user}
            lookups={lookups}
            hidden={inline ? Object.keys(filters) : []}
            onEnroll={() => {
              setDetail(null);
              perform(
                'Добавить ученика в группу',
                `/groups/${detail.id}/enroll`,
                [
                  { key: 'student_id', label: 'Ученик', resource: 'students', required: true },
                  { key: 'waitlist', label: 'Добавить в лист ожидания', type: 'checkbox' },
                  { key: 'transfer_from', label: 'Перевести из группы (необязательно)', resource: 'groups' },
                ],
                {},
                'POST',
                detail.name,
              );
            }}
          />
        )}
        {detail && resource === 'appeals' && user.role === 'ADMIN' && (
          <div className="quick-actions">
            {detail.student_id && <Link to={'/students?record=' + detail.student_id}>Карточка ребёнка</Link>}
            {detail.group_id && <Link to={'/groups?record=' + detail.group_id}>Открыть группу</Link>}
            <Button
              onClick={() =>
                perform(
                  'Ответить на обращение',
                  '/appeals/' + detail.id,
                  [
                    {
                      key: 'status',
                      label: 'Статус',
                      options: [
                        ['processing', 'В работе'],
                        ['closed', 'Рассмотрено'],
                        ['rejected', 'Отказ'],
                      ],
                    },
                    { key: 'result', label: 'Ответ родителю', type: 'textarea', required: true },
                  ],
                  { status: 'processing', result: detail.result },
                  'PATCH',
                )
              }
            >
              Ответить родителю
            </Button>
          </div>
        )}
        {detail && canWrite && ['subscriptions', 'payments'].includes(resource) && (
          <div className="detail-actions">{extraActions(detail)}</div>
        )}
      </Modal>
    </section>
  );
}
function RecordDetail({
  row,
  resource,
  user,
  lookups,
  onEnroll,
  hidden,
}: {
  hidden: string[];
  row: Row;
  resource: string;
  user: User;
  lookups: Record<string, Row[]>;
  onEnroll: () => void;
}) {
  const [tab, setTab] = useState('general');
  const config = modules[resource];
  const studentTabs = [
    ['general', 'Обзор'],
    ['parent-links', 'Родители'],
    ['memberships', 'Группы'],
    ['subscriptions', 'Абонементы'],
    ['attendance', 'Посещаемость'],
    ['achievements', 'Достижения'],
    ['participants', 'Соревнования'],
    ['files', 'Документы'],
    ['audit', 'История'],
  ].filter(
    ([key]) =>
      !(user.role === 'COACH' && key === 'subscriptions') && !(user.role !== 'ADMIN' && key === 'audit'),
  );
  const tabs =
    resource === 'students'
      ? studentTabs.filter(
          ([k]) =>
            user.role !== 'ACCOUNTANT' ||
            ['general', 'memberships', 'parent-links', 'subscriptions'].includes(k),
        )
      : resource === 'groups'
        ? [
            ['general', 'О группе'],
            ['memberships', 'Состав'],
          ]
        : [['general', 'Информация']];
  const mainTabs = tabs.slice(0, 4);
  const more = tabs.slice(4);
  return (
    <>
      {tabs.length > 1 && (
        <div className="tabs record-tabs">
          {mainTabs.map(([key, label]) => (
            <button
              key={key}
              aria-pressed={tab === key}
              className={tab === key ? 'selected' : ''}
              onClick={() => guard(() => setTab(key))}
            >
              {label}
            </button>
          ))}
          {!!more.length && (
            <select
              aria-label="Ещё разделы"
              className="more-tabs"
              value={more.some(([k]) => k === tab) ? tab : ''}
              onChange={(e) => {
                const key = e.target.value;
                guard(() => setTab(key));
              }}
            >
              <option disabled value="">
                Ещё
              </option>
              {more.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          )}
          <select
            aria-label="Раздел карточки"
            className="mobile-tabs"
            value={tab}
            onChange={(e) => {
              const key = e.target.value;
              guard(() => setTab(key));
            }}
          >
            {tabs.map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>
      )}
      {tab === 'general' ? (
        <>
          {resource === 'students' && user.role !== 'PARENT' && (
            <div className="quick-actions">
              {user.role === 'ADMIN' && (
                <Button variant="secondary" onClick={() => setTab('memberships')}>
                  Группы ученика
                </Button>
              )}
              {['ADMIN', 'ACCOUNTANT'].includes(user.role) && (
                <Button variant="secondary" onClick={() => setTab('subscriptions')}>
                  Оформить или оплатить
                </Button>
              )}
              {user.role === 'COACH' && (
                <Button variant="secondary" onClick={() => setTab('achievements')}>
                  Достижения ученика
                </Button>
              )}
            </div>
          )}
          {resource === 'students' && <StudentHighlights row={row} role={user.role} />}
          {resource === 'coaches' && (
            <Link className="text-link coach-sessions" to="/schedule" state={{ coach: row.id }}>
              Расписание тренера <ArrowRight size={16} />
            </Link>
          )}
          <dl className="details">
            {[
              ...config.fields,
              ...config.columns
                .filter((k) => !config.fields.some((f) => f.key === k))
                .map((key) => ({ key, label: labels[key] || key }) as FieldDef),
            ]
              .filter(
                (f) =>
                  !['name', 'title', 'status', 'effective_status', ...hidden].includes(f.key) &&
                  !(
                    f.key === 'student_id' &&
                    !hidden.length &&
                    lookups.student_id?.some((s) => s.id === row.student_id)
                  ) &&
                  !(
                    resource === 'students' &&
                    (['medical_until', 'age', 'group_names', 'enrolled_on'].includes(f.key) ||
                      row[f.key] === 'unspecified')
                  ),
              )
              .filter(
                (f) =>
                  f.type !== 'password' && (row[f.key] != null || f.key === 'remaining') && row[f.key] !== '',
              )
              .map((f) => (
                <div key={f.key}>
                  <dt>{f.label}</dt>
                  <dd>
                    <Value value={row[f.key]} column={f.key} lookups={lookups} />
                  </dd>
                </div>
              ))}
          </dl>
          {resource === 'groups' && row.status === 'active' && user.role === 'ADMIN' && (
            <Button onClick={onEnroll}>
              <UserPlus size={17} />
              Добавить ученика
            </Button>
          )}
          {resource === 'students' && row.medical_until && (
            <p className={row.medical_until >= localDate() ? 'note positive' : 'note'}>
              Медицинский допуск {row.medical_until >= localDate() ? 'действует до' : 'истёк'}{' '}
              {day(row.medical_until)}.
            </p>
          )}
        </>
      ) : tab === 'files' ? (
        <StudentFiles studentId={row.id} user={user} />
      ) : (
        <>
          {resource === 'groups' &&
            tab === 'memberships' &&
            row.status === 'active' &&
            user.role === 'ADMIN' && (
              <div className="embedded-actions">
                <Button onClick={onEnroll}>
                  <UserPlus size={17} />
                  Добавить ученика
                </Button>
              </div>
            )}
          <ResourcePage
            key={tab}
            contextRow={row}
            resource={tab}
            user={user}
            filters={
              tab === 'audit'
                ? { entity_id: row.id }
                : { [resource === 'groups' ? 'group_id' : 'student_id']: row.id }
            }
            embedded
          />
        </>
      )}
    </>
  );
}
