import { guard } from './Drafts';
import { DateInput, calendarValue } from './DateInput';
import { toast } from 'sonner';
import { zonedLocal, zonedToUtc, organizationTime } from './time';
import { useEffect, useId, type ReactNode, type ButtonHTMLAttributes } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X, LoaderCircle, Inbox, RotateCcw, ChevronLeft, ChevronRight } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useLookup } from './api';
import { localDate, labels, statuses, day, money, type Row, type FieldDef } from './config';

export function Button({
  children,
  variant = 'primary',
  loading = false,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: string; loading?: boolean }) {
  return (
    <button
      {...props}
      disabled={props.disabled || loading}
      className={`button ${variant} ${props.className || ''}`}
      aria-busy={loading}
    >
      {loading && <LoaderCircle size={17} className="spin" />}
      {children}
    </button>
  );
}
export function Badge({ value }: { value: any }) {
  return (
    <span
      className={`badge ${['active', 'present', 'approved', 'enrolled'].includes(value) ? 'success' : ['cancelled', 'absent', 'rejected', 'expired'].includes(value) ? 'danger' : ['new', 'waiting', 'frozen', 'trial'].includes(value) ? 'warning' : ''}`}
    >
      {statuses[value] || String(value ?? '—')}
    </span>
  );
}
export function Empty({
  title = 'Пока ничего нет',
  description = 'Добавьте первую запись — она появится здесь.',
  action,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <Inbox size={32} />
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}
export function QueryState({ query, children }: { query: any; children: ReactNode }) {
  if (query.isPending)
    return (
      <div className="skeletons" role="status" aria-label="Загрузка">
        <div />
        <div />
        <div />
      </div>
    );
  if (query.isError)
    return (
      <div className="error-state" role="alert">
        <h3>Не удалось загрузить данные</h3>
        <p>{query.error.message}</p>
        <Button variant="secondary" onClick={() => query.refetch()}>
          <RotateCcw size={16} />
          Повторить
        </Button>
      </div>
    );
  return <>{children}</>;
}
export function Modal({
  open,
  leading,
  badge,
  compact = false,
  inline = false,
  onClose,
  title,
  description,
  children,
}: {
  open: boolean;
  leading?: ReactNode;
  badge?: string;
  compact?: boolean;
  inline?: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  if (inline)
    return open ? (
      <section className="inline-step">
        <div className="dialog-heading">
          <div>
            <h3>{title}</h3>
            {description && <p>{description}</p>}
          </div>
          <Button variant="ghost" onClick={() => guard(onClose)}>
            <ChevronLeft size={16} />
            Назад
          </Button>
        </div>
        {children}
      </section>
    ) : null;
  return (
    <Dialog.Root open={open} onOpenChange={(v) => !v && guard(onClose)}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className={compact ? 'dialog-content compact-dialog' : 'dialog-content'}>
          <div className="dialog-heading">
            {leading}
            <div>
              <Dialog.Title>{title}</Dialog.Title>
              <Dialog.Description className={description ? undefined : 'sr-only'}>
                {description || title}
              </Dialog.Description>
            </div>
            {badge && <Badge value={badge} />}
            <Dialog.Close asChild>
              <button className="icon-button" aria-label="Закрыть">
                <X size={20} />
              </button>
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
function Lookup({
  field,
  register,
  defaultValue,
  id,
  studentId,
  onSelect,
}: {
  onSelect?: (row?: Row) => void;
  studentId?: string;
  field: FieldDef;
  register: any;
  defaultValue: any;
  id: string;
}) {
  const query = useLookup(field.resource!);
  const binding = register(field.key);
  const payment = field.resource === 'subscriptions';
  const options = query.data?.filter((x) =>
    payment
      ? x.student_id === studentId && (Number(x.debt) > 0 || x.id === defaultValue)
      : field.resource === 'subscription-types'
        ? x.status === 'active' || x.id === defaultValue
        : true,
  );
  const hint = query.isPending
    ? 'Загрузка…'
    : payment
      ? !studentId
        ? 'Сначала выберите ученика'
        : options?.length
          ? 'Без привязки к абонементу'
          : 'Нет неоплаченных абонементов'
      : 'Выберите из списка';
  return (
    <select
      id={id}
      aria-label={field.label}
      {...binding}
      onChange={(e) => {
        binding.onChange(e);
        onSelect?.(options?.find((x) => x.id === e.target.value));
      }}
      defaultValue={defaultValue || ''}
      disabled={query.isPending || (payment && !studentId)}
    >
      <option value="">{hint}</option>
      {options?.map((x) => (
        <option key={x.id} value={x.id}>
          {payment
            ? day(x.starts_on) + ' – ' + day(x.ends_on) + ' · ' + money(x.debt)
            : field.resource === 'subscription-types'
              ? x.name + ' · ' + money(x.price)
              : x.name ||
                x.title ||
                (x.starts_at ? day(x.starts_at) + ' · ' + organizationTime(x.starts_at) : null) ||
                `${day(x.starts_on || x.starts_at || x.created_at)}${x.price ? ' · ' + money(x.price) : ''}`}
        </option>
      ))}
    </select>
  );
}
export function Form({
  fields,
  initial = {},
  onSubmit,
  loading = false,
  disabled = false,
  submitText = 'Сохранить',
  onCancel,
}: {
  fields: FieldDef[];
  initial?: Row;
  disabled?: boolean;
  onSubmit: (data: Row) => void;
  loading?: boolean;
  submitText?: string;
  onCancel?: () => void;
}) {
  const uid = useId();
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const f of fields) {
    if (f.type === 'checkbox') shape[f.key] = z.boolean();
    else {
      let v = z.string();
      if (f.required) v = v.min(1, 'Заполните это поле');
      if (f.key === 'birth_date')
        shape[f.key] = v
          .refine((x) => !!calendarValue(x, false), 'Проверьте дату и время')
          .refine((x) => x <= localDate(), 'Укажите дату рождения не позднее сегодняшней');
      else if (f.type === 'date' || f.type === 'datetime-local')
        shape[f.key] = v.refine(
          (x) => (!x && !f.required) || !!calendarValue(x, f.type === 'datetime-local'),
          'Проверьте дату и время',
        );
      else if (f.type === 'number' && f.min != null)
        shape[f.key] = v.refine((x) => !x || Number(x) >= f.min!, 'Минимальное значение — ' + f.min);
      else if (f.type === 'email') shape[f.key] = z.union([z.email('Проверьте адрес почты'), z.literal('')]);
      else if (f.type === 'password') shape[f.key] = v.min(12, 'Не менее 12 символов');
      else shape[f.key] = v;
    }
  }
  const defaults: Row = Object.fromEntries(
    fields.map((f) => [
      f.key,
      f.type === 'checkbox'
        ? Boolean(initial[f.key] ?? f.default ?? false)
        : String(initial[f.key] ?? f.default ?? ''),
    ]),
  );
  for (const f of fields)
    if (f.type === 'datetime-local' && defaults[f.key]) {
      defaults[f.key] = /[Z]|[+-]\d{2}:\d{2}$/.test(defaults[f.key])
        ? zonedLocal(defaults[f.key])
        : defaults[f.key].slice(0, 16);
    }
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isDirty },
  } = useForm({ resolver: zodResolver(z.object(shape)), defaultValues: defaults });
  const studentId = watch('student_id');
  useEffect(() => {
    if (fields.some((f) => f.key === 'subscription_id') && studentId !== initial.student_id) {
      setValue('subscription_id', '');
      setValue('amount', '');
    }
  }, [studentId]);
  const submit = (values: Row) => {
    const data: Row = {};
    for (const f of fields) {
      let v = values[f.key];
      if (f.resource) v = v || null;
      if (f.type === 'number') v = v === '' ? null : Number(v);
      if (f.type === 'datetime-local') {
        try {
          v = v ? zonedToUtc(v) : null;
        } catch (e) {
          toast.error((e as Error).message);
          return;
        }
      }
      if (f.type === 'date' && v === '') v = null;
      if (v === null && !f.required && ['enrolled_on', 'publish_at'].includes(f.key)) continue;
      data[f.key] = v;
    }
    onSubmit(data);
  };
  const renderField = (f: FieldDef) => (
    <div className={`field ${f.type === 'textarea' ? 'wide' : ''}`} key={f.key}>
      <label htmlFor={uid + f.key}>
        {f.label}
        {f.required && <span aria-hidden="true"> *</span>}
      </label>
      {f.resource ? (
        <Lookup
          id={uid + f.key}
          field={f}
          studentId={studentId}
          onSelect={(x) => {
            if (f.key === 'subscription_id') setValue('amount', x?.debt ?? '', { shouldValidate: !!x });
            if (f.key === 'group_id' && fields.some((field) => field.key === 'starts_at')) {
              setValue('coach_id', x?.coach_id || '', { shouldValidate: !!x?.coach_id });
              setValue('hall_id', x?.hall_id || '', { shouldValidate: !!x?.hall_id });
            }
          }}
          register={register}
          defaultValue={defaults[f.key]}
        />
      ) : f.options ? (
        <select id={uid + f.key} aria-label={f.label} {...register(f.key)}>
          {f.options.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      ) : f.type === 'textarea' ? (
        <textarea id={uid + f.key} aria-label={f.label} rows={4} {...register(f.key)} />
      ) : f.type === 'date' || f.type === 'datetime-local' ? (
        <DateInput
          id={uid + f.key}
          label={f.label}
          value={String(watch(f.key) || '')}
          withTime={f.type === 'datetime-local'}
          invalid={!!errors[f.key]}
          onValueChange={(v) => setValue(f.key, v, { shouldValidate: true, shouldDirty: true })}
          onInvalidChange={(v) => setValue(f.key, v, { shouldValidate: true, shouldDirty: true })}
        />
      ) : (
        <input
          id={uid + f.key}
          aria-label={f.label}
          type={f.type || 'text'}
          min={f.min}
          step={f.type === 'number' ? 'any' : undefined}
          {...register(f.key)}
          placeholder={
            f.type === 'email' ? 'name@example.ru' : f.type === 'tel' ? '+7 (999) 123-45-67' : undefined
          }
          aria-invalid={!!errors[f.key]}
        />
      )}{' '}
      {errors[f.key] && (
        <small className="field-error" role="alert">
          {String(errors[f.key]?.message)}
        </small>
      )}
    </div>
  );
  const secondary = fields.filter(
    (f) =>
      !initial.id &&
      !f.required &&
      fields.length >= 8 &&
      [
        'gender',
        'address',
        'rank',
        'medical_issued',
        'medical_until',
        'description',
        'level',
        'age_category',
        'enrolled_on',
      ].includes(f.key),
  );
  return (
    <form data-unsaved={isDirty && !loading} onSubmit={handleSubmit(submit)} noValidate className="form">
      <div className="form-grid">{fields.filter((f) => !secondary.includes(f)).map(renderField)}</div>
      {secondary.length > 0 && (
        <details className="optional-fields" open={secondary.some((f) => errors[f.key]) || undefined}>
          <summary>
            {fields.some((f) => f.key === 'medical_until')
              ? 'Адрес, зачисление, разряд и допуск'
              : 'Возраст, уровень и описание'}
          </summary>
          <div className="form-grid">{secondary.map(renderField)}</div>
        </details>
      )}
      <div className="form-actions">
        {onCancel && (
          <Button variant="secondary" type="button" onClick={() => guard(onCancel)}>
            Отмена
          </Button>
        )}
        <Button type="submit" disabled={disabled} loading={loading}>
          {submitText}
        </Button>
      </div>
    </form>
  );
}
export function Value({
  value,
  column,
  lookups = {},
}: {
  value: any;
  column: string;
  lookups?: Record<string, Row[]>;
}) {
  if (column === 'remaining' && value === null) return <>Безлимит</>;
  if (value === null || value === undefined || value === '') return <>—</>;
  if (['phone', 'parent_phone'].includes(column) && typeof value === 'string' && !value.includes(','))
    return (
      <a href={'tel:' + value.replace(/[^+0-9]/g, '')} className="text-link">
        {value}
      </a>
    );
  if (column === 'session_id' && lookups[column]?.find((x) => x.id === value)?.starts_at) {
    const date = lookups[column].find((x) => x.id === value)!.starts_at;
    return (
      <>
        {day(date)} · {organizationTime(date)}
      </>
    );
  }
  if (column === 'status' || column === 'effective_status' || column === 'role')
    return <Badge value={value} />;
  if (['price', 'amount', 'debt'].includes(column)) return <>{money(value)}</>;
  if (
    column.endsWith('_at') ||
    column.endsWith('_on') ||
    ['date', 'birth_date', 'medical_until', 'medical_issued'].includes(column)
  )
    return <>{day(value)}</>;
  if (typeof value === 'boolean') return <>{value ? 'Да' : 'Нет'}</>;
  if (column.endsWith('_id')) {
    const row = lookups[column]?.find((x) => x.id === value);
    return (
      <>
        {row?.name ||
          row?.title ||
          (row ? day(row.starts_at || row.starts_on || row.created_at) : 'Связанная запись')}
      </>
    );
  }
  return <>{statuses[value] || String(value)}</>;
}
export function Table({
  rows,
  columns,
  lookups,
  actions,
  onOpen,
}: {
  rows: Row[];
  columns: string[];
  lookups?: Record<string, Row[]>;
  actions?: (row: Row) => ReactNode;
  onOpen?: (row: Row) => void;
}) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c}>{labels[c] || c}</th>
            ))}
            {actions && <th className="actions-col">Действия</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              {columns.map((c, i) => (
                <td key={c} data-label={labels[c] || c}>
                  {i === 0 && onOpen ? (
                    <button className="text-button record-name" onClick={() => onOpen(row)}>
                      {row.specialization != null && c === 'name' && (
                        <span className="avatar small coach-initials" aria-hidden="true">
                          {String(row.name)
                            .split(' ')
                            .slice(0, 2)
                            .map((s) => s[0])
                            .join('')}
                        </span>
                      )}
                      <Value value={row[c]} column={c} lookups={lookups} />
                    </button>
                  ) : (
                    <Value value={row[c]} column={c} lookups={lookups} />
                  )}
                </td>
              ))}
              {actions && (
                <td className="row-actions" data-label="Действия">
                  {actions(row)}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Pagination({
  page,
  total,
  pageSize = 20,
  onChange,
}: {
  page: number;
  total: number;
  pageSize?: number;
  onChange: (p: number) => void;
}) {
  return (
    <div className="pagination">
      <span>
        {total
          ? `${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, total)} из ${total}`
          : 'Нет записей'}
      </span>
      <div>
        <button
          className="icon-button"
          aria-label="Предыдущая страница"
          disabled={page === 1}
          onClick={() => onChange(page - 1)}
        >
          <ChevronLeft size={18} />
        </button>
        <span>{page}</span>
        <button
          className="icon-button"
          aria-label="Следующая страница"
          disabled={page * pageSize >= total}
          onClick={() => onChange(page + 1)}
        >
          <ChevronRight size={18} />
        </button>
      </div>
    </div>
  );
}
