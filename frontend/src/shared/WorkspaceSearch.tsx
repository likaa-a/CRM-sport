import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpRight, Search } from 'lucide-react';
import { useList } from './api';
import { Modal } from './ui';
import type { Row } from './config';

export function WorkspaceSearch({ links }: { links: { path: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [term, setTerm] = useState('');
  const navigate = useNavigate();
  const location = useLocation();
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.code === 'KeyK' && !document.querySelector('[role=dialog]')) {
        e.preventDefault();
        setOpen(true);
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);
  useEffect(() => {
    const t = setTimeout(() => setTerm(value.trim()), 220);
    return () => clearTimeout(t);
  }, [value]);
  const active = open && term.length >= 2;
  const students = useList('students', { q: term, page_size: 5 }, active);
  const groups = useList('groups', { q: term, page_size: 4 }, active);
  const close = () => {
    setOpen(false);
    setValue('');
    setTerm('');
  };
  const options = links.filter((l) => l.label.toLowerCase().includes(value.trim().toLowerCase())).slice(0, 6);
  const loading = active && (students.isPending || groups.isPending);
  const failed = active && (students.isError || groups.isError);
  const ready = active && term === value.trim();
  const records = (list: Row[] | undefined, path: string, title: string) =>
    ready &&
    !!list?.length && (
      <section>
        <h3>{title}</h3>
        {list.map((x) => (
          <button key={x.id} onClick={() => go(path, x.id)}>
            <span>
              {x.name}
              <small>{x.group_names || x.age_category || ''}</small>
            </span>
            <ArrowUpRight size={16} />
          </button>
        ))}
      </section>
    );
  function go(path: string, id?: string) {
    close();
    navigate(path, { state: id ? { openId: id } : null, replace: location.pathname === path && !id });
  }
  return (
    <>
      <button
        className="search-trigger"
        onClick={() => setOpen(true)}
        title="Поиск по системе"
        aria-keyshortcuts="Control+k Meta+k"
      >
        <Search size={18} />
        <span>Поиск по системе</span>
        <kbd>Ctrl K</kbd>
      </button>
      <Modal open={open} title="Поиск по школе" onClose={close}>
        <div className="school-search">
          <label className="search-field">
            <Search size={18} />
            <input
              autoFocus
              type="search"
              value={value}
              aria-label="Найти ученика, группу или раздел"
              placeholder="Имя, телефон родителя или раздел"
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !loading && term === value.trim())
                  e.currentTarget.closest('.school-search')?.querySelector('button')?.click();
              }}
            />
          </label>
          {loading && <p role="status">Ищем…</p>}
          {failed && <p role="alert">Часть записей не удалось загрузить.</p>}
          {records(students.data?.items, '/students', 'Ученики')}
          {records(groups.data?.items, '/groups', 'Группы')}
          {!!options.length && (
            <section>
              <h3>Разделы</h3>
              {options.map((l) => (
                <button key={l.path} onClick={() => go(l.path)}>
                  {l.label}
                  <ArrowUpRight size={16} />
                </button>
              ))}
            </section>
          )}
          {!options.length &&
            !loading &&
            !failed &&
            term === value.trim() &&
            (!ready || (!students.data?.total && !groups.data?.total)) && (
              <p>
                {active
                  ? 'Ничего не найдено. Проверьте написание.'
                  : 'Введите ещё одну букву для поиска по школе.'}
              </p>
            )}
        </div>
      </Modal>
    </>
  );
}
