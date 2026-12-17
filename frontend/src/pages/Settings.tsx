import { guard } from '../shared/Drafts';
import { useLocation } from 'react-router-dom';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Monitor, LogOut, ExternalLink, Bell, CheckCheck } from 'lucide-react';
import { toast } from 'sonner';
import { api, save, useList } from '../shared/api';
import { day, type Row, type User, type FieldDef } from '../shared/config';
import { Form, QueryState, Button, Empty, Modal, Badge } from '../shared/ui';
import { ResourcePage } from './ResourcePage';

export function SettingsPage({ user }: { user: User }) {
  const [tab, setTab] = useState(
    new URLSearchParams(useLocation().search).get('tab') === 'halls' ? 'halls' : 'school',
  );
  const query = useQuery({ queryKey: ['settings'], queryFn: () => api('/settings') });
  const cache = useQueryClient();
  const mutation = useMutation({
    mutationFn: (data: Row) => save('/settings', data, 'PATCH'),
    onSuccess: () => {
      cache.invalidateQueries();
      toast.success('Настройки сохранены');
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const fields: FieldDef[] = [
    { key: 'name', label: 'Название школы', required: true },
    { key: 'timezone', label: 'Часовой пояс школы', required: true },
    { key: 'phone', label: 'Телефон', type: 'tel' },
    { key: 'email', label: 'Электронная почта', type: 'email' },
    { key: 'address', label: 'Адрес' },
    { key: 'description', label: 'Описание школы', type: 'textarea' },
  ];
  return (
    <section className="page">
      <div className="page-heading">
        <div>
          <h1>Настройки</h1>
        </div>
      </div>
      <div className="tabs">
        {[
          ['school', 'Школа'],
          ['branches', 'Филиалы'],
          ['halls', 'Залы'],
          ['directions', 'Направления'],
          ['integration', 'Интеграции'],
        ].map(([k, l]) => (
          <button className={tab === k ? 'selected' : ''} onClick={() => guard(() => setTab(k))} key={k}>
            {l}
          </button>
        ))}
      </div>
      {['branches', 'halls', 'directions'].includes(tab) ? (
        <ResourcePage key={tab} resource={tab} user={user} embedded />
      ) : (
        <QueryState query={query}>
          {query.data &&
            (tab === 'school' ? (
              <div className="panel settings-panel">
                <h2>Информация об организации</h2>
                <Form
                  key={query.data.updated_at}
                  fields={fields}
                  initial={query.data}
                  loading={mutation.isPending}
                  onSubmit={(data) => mutation.mutate(data)}
                />
                <div className="public-link">
                  <div>
                    <strong>Публичная страница школы</strong>
                    <p>Поделитесь ссылкой, чтобы принимать заявки</p>
                  </div>
                  <Link className="button secondary" to={`/school/${query.data.slug}`} target="_blank">
                    <ExternalLink size={16} />
                    Открыть страницу
                  </Link>
                </div>
              </div>
            ) : (
              <div className="panel settings-panel">
                <h2>Подключение сервисов</h2>
                <p className="muted">Для подключения сервисов обратитесь к администратору сервера.</p>
                {[
                  ['MAX Bot API', 'max'],
                  ['DaData', 'dadata'],
                  ['Яндекс Карты', 'yandex_maps'],
                  ['Почта для восстановления доступа', 'smtp'],
                ].map(([label, key]) => (
                  <div className="integration-row" key={key}>
                    <strong>{label}</strong>
                    <Badge value={query.data.integrations[key] ? 'Настроен' : 'Не подключён'} />
                  </div>
                ))}
                <p className="note">Уведомления внутри «Секции» работают без подключения сервисов.</p>
              </div>
            ))}
        </QueryState>
      )}
    </section>
  );
}
export function ProfilePage({ user }: { user: User }) {
  const query = useQuery<Row[]>({ queryKey: ['sessions'], queryFn: () => api('/auth/sessions') });
  const [revoke, setRevoke] = useState<Row | null>(null);
  const cache = useQueryClient();
  const change = useMutation({
    mutationFn: (data: Row) => save('/auth/password', data),
    onSuccess: () => {
      window.location.assign('/login');
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const removal = useMutation({
    mutationFn: (id: string) => api('/auth/sessions/' + id, { method: 'DELETE' }),
    onSuccess: () => {
      cache.invalidateQueries();
      setRevoke(null);
      toast.success('Сессия завершена');
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <section className="page">
      <div className="page-heading">
        <div>
          <h1>Мой профиль</h1>
          <p>
            {user.name} · {user.email}
          </p>
        </div>
      </div>
      <div className="profile-grid">
        <div className="panel settings-panel">
          <h2>Изменить пароль</h2>
          <p className="muted">После изменения все сессии будут завершены.</p>
          <Form
            fields={[
              { key: 'current_password', label: 'Текущий пароль', type: 'password', required: true },
              { key: 'password', label: 'Новый пароль', type: 'password', required: true },
            ]}
            onSubmit={(data) => change.mutate(data)}
            loading={change.isPending}
          />
        </div>
        <div className="panel settings-panel">
          <h2>Активные сессии</h2>
          <QueryState query={query}>
            {query.data?.map((s) => (
              <div className="session-row" key={s.id}>
                <Monitor size={20} />
                <div>
                  <strong>{s.current ? 'Это устройство' : 'Другое устройство'}</strong>
                  <span>{s.user_agent.slice(0, 85)}</span>
                  <small>До {day(s.expires_at)}</small>
                </div>
                <button
                  className="icon-button"
                  aria-label="Завершить сессию"
                  title="Завершить сессию"
                  onClick={() => setRevoke(s)}
                >
                  <LogOut size={17} />
                </button>
              </div>
            ))}
          </QueryState>
        </div>
      </div>
      <Modal
        open={!!revoke}
        onClose={() => setRevoke(null)}
        title="Завершить сессию?"
        description="Для доступа на этом устройстве потребуется снова ввести пароль."
      >
        <div className="form-actions">
          <Button variant="secondary" onClick={() => setRevoke(null)}>
            Отмена
          </Button>
          <Button loading={removal.isPending} onClick={() => removal.mutate(revoke!.id)}>
            Завершить
          </Button>
        </div>
      </Modal>
    </section>
  );
}
export function NotificationsPage() {
  const query = useList('notifications', { page_size: 100 });
  const cache = useQueryClient();
  const mutation = useMutation({
    mutationFn: (id: string) => save(`/notifications/${id}/read`, {}),
    onSuccess: () => cache.invalidateQueries(),
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <section className="page">
      <div className="page-heading">
        <div>
          <h1>Уведомления</h1>
          <p>Изменения расписания и важное для вас</p>
        </div>
      </div>
      <div className="panel">
        <QueryState query={query}>
          {query.data?.items.length ? (
            query.data.items.map((n) => (
              <article className={`notification-row ${n.read ? 'read' : ''}`} key={n.id}>
                <Bell size={20} />
                <div>
                  <h3>{n.title}</h3>
                  <p>{n.body}</p>
                  <small>{day(n.created_at)}</small>
                </div>
                {!n.read && (
                  <Button variant="ghost" loading={mutation.isPending} onClick={() => mutation.mutate(n.id)}>
                    <CheckCheck size={18} />
                    Отметить прочитанным
                  </Button>
                )}
              </article>
            ))
          ) : (
            <Empty title="Всё спокойно" description="Новые уведомления появятся здесь." />
          )}
        </QueryState>
      </div>
    </section>
  );
}
