import { useEffect, useRef, useState } from 'react';
import { CalendarDays } from 'lucide-react';

export function calendarValue(text: string, withTime = false): string | null {
  const parts = text.match(
    withTime ? /^(\d{2})\.(\d{2})\.(\d{4})[ T](\d{2}):(\d{2})$/ : /^(\d{2})\.(\d{2})\.(\d{4})$/,
  );
  const iso = parts
    ? `${parts[3]}-${parts[2]}-${parts[1]}${withTime ? 'T' + parts[4] + ':' + parts[5] : ''}`
    : text;
  if (!(withTime ? /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/ : /^\d{4}-\d{2}-\d{2}$/).test(iso)) return null;
  const date = new Date(iso.slice(0, 10) + 'T12:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== iso.slice(0, 10)) return null;
  if (withTime && (Number(iso.slice(11, 13)) > 23 || Number(iso.slice(14, 16)) > 59)) return null;
  return iso;
}
function display(value: string, withTime: boolean) {
  const iso = calendarValue(value, withTime);
  return iso
    ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}${withTime ? ' ' + iso.slice(11, 16) : ''}`
    : value;
}
export function DateInput({
  value,
  onValueChange,
  label,
  id,
  min,
  max,
  withTime = false,
  invalid = false,
  onInvalidChange,
}: {
  value: string;
  onValueChange: (value: string) => void;
  label: string;
  id?: string;
  min?: string;
  max?: string;
  withTime?: boolean;
  invalid?: boolean;
  onInvalidChange?: (value: string) => void;
}) {
  const [draft, setDraft] = useState(display(value, withTime));
  const [error, setError] = useState('');
  const picker = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setDraft(display(value, withTime));
  }, [value, withTime]);
  function change(text: string) {
    setDraft(text);
    const iso = calendarValue(text, withTime);
    const message =
      text && !iso
        ? `Введите ${withTime ? 'ДД.ММ.ГГГГ ЧЧ:ММ' : 'ДД.ММ.ГГГГ'}`
        : iso && ((min && iso < min) || (max && iso > max))
          ? 'Дата вне выбранного периода'
          : '';
    setError(message);
    if (!message) onValueChange(iso || '');
    else onInvalidChange?.(text);
  }
  return (
    <span className={`date-control ${withTime ? 'with-time' : ''}`}>
      <input
        id={id}
        aria-label={label}
        aria-invalid={invalid || !!error}
        title={error || undefined}
        type="text"
        inputMode="text"
        value={draft}
        placeholder={withTime ? 'ДД.ММ.ГГГГ ЧЧ:ММ' : 'ДД.ММ.ГГГГ'}
        onChange={(e) => change(e.target.value)}
        onBlur={() => {
          const iso = calendarValue(draft, withTime);
          if (iso) setDraft(display(iso, withTime));
          else if (!draft && value) setDraft(display(value, withTime));
        }}
      />
      <span className="date-calendar">
        <CalendarDays size={16} />
        <input
          ref={picker}
          aria-label="Выбрать дату в календаре"
          title={label}
          type={withTime ? 'datetime-local' : 'date'}
          value={calendarValue(value, withTime) || ''}
          min={min}
          max={max}
          onChange={(e) => change(e.target.value)}
        />
      </span>
      {error && (
        <span className="date-input-error" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}
