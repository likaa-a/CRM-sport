import type { ReactNode } from 'react';
import type { Row } from './config';
import { Badge } from './ui';
import { ageText } from '../pages/Overview';

export function StudentList({
  rows,
  onOpen,
  actions,
}: {
  rows: Row[];
  onOpen: (row: Row) => void;
  actions: (row: Row) => ReactNode;
}) {
  return (
    <div className="student-list">
      <div className="student-head">
        <span>Ученик</span>
        <span>Группа и тренер</span>
        <span>Родители</span>
        <span>Статус</span>
      </div>
      {rows.map((row) => (
        <article className="student-line" key={row.id}>
          <div className="student-identity">
            <span className="avatar" aria-hidden="true">
              {row.name
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((x: string) => x[0])
                .join('')}
            </span>
            <div>
              <button className="text-button record-name" onClick={() => onOpen(row)}>
                {row.name}
              </button>
              <small>{ageText(row.age)}</small>
            </div>
          </div>
          <div className="student-class">
            {row.group_names || 'Без группы'}
            <small>{row.coach_names}</small>
          </div>
          <div className="student-contacts">
            {row.parent_names || 'Нет контактов'}
            {row.parent_phone
              ?.split(', ')
              .filter(Boolean)
              .map((phone: string, i: number) => (
                <a key={i} href={'tel:' + phone.replace(/[^+0-9]/g, '')}>
                  {phone}
                </a>
              ))}
          </div>
          <Badge value={row.status} />
          <div className="student-actions">{actions(row)}</div>
        </article>
      ))}
    </div>
  );
}
