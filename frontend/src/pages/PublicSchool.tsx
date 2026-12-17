import { LiquidBackground } from '../shared/LiquidBackground';
import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { ArrowUpRight, ArrowRight, MapPin, Phone } from 'lucide-react';
import { api, save } from '../shared/api';
import { money, day, type Row, type FieldDef } from '../shared/config';
import { Brand } from './Auth';
import { SchoolMap } from '../shared/maps';
import { Button, Form, Modal, QueryState } from '../shared/ui';

export function PublicSchool() {
  const { slug } = useParams();
  const query = useQuery({ queryKey: ['public', slug], queryFn: () => api(`/public/${slug}`) });
  const [open, setOpen] = useState(false);
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState('');
  const [selection, setSelection] = useState<Row>({});
  function begin(group?: Row) {
    mutation.reset();
    setConsent(false);
    setSelection(group ? { group_id: group.id, direction_id: group.direction_id || '' } : {});
    setOpen(true);
  }
  const mutation = useMutation({
    mutationFn: (data: Row) => save(`/public/${slug}/applications`, { ...data, consent, website }),
  });
  const data = query.data;
  const fields: FieldDef[] = [
    { key: 'parent_name', label: 'Ваше имя', required: true },
    { key: 'phone', label: 'Телефон', type: 'tel', required: true },
    { key: 'email', label: 'Электронная почта', type: 'email' },
    { key: 'child_name', label: 'Имя ребёнка', required: true },
    { key: 'child_age', label: 'Возраст ребёнка', type: 'number', min: 2, required: true },
    {
      key: 'direction_id',
      label: 'Направление',
      options: [['', 'Выберите направление'], ...(data?.directions || []).map((x: Row) => [x.id, x.name])],
    },
    {
      key: 'group_id',
      label: 'Группа',
      options: [['', 'Помогите подобрать'], ...(data?.groups || []).map((x: Row) => [x.id, x.name])],
    },
    { key: 'comment', label: 'Комментарий', type: 'textarea' },
  ];
  return (
    <div className="public-page">
      <LiquidBackground />
      <header>
        <Brand />
        <nav>
          <a href="#directions">Направления</a>
          <a href="#coaches">Тренеры</a>
          <a href="#contacts">Контакты</a>
        </nav>
        <Link to="/login" className="button secondary">
          Личный кабинет <ArrowUpRight size={17} />
        </Link>
      </header>
      <QueryState query={query}>
        {data && (
          <>
            <section className="school-hero">
              <div>
                <h1>{data.organization.name}</h1>
                <p>
                  {data.organization.description ||
                    'Тренировки, новые друзья и первые победы. Найдите своё направление и начните с пробного занятия.'}
                </p>
                <Button onClick={() => begin()}>
                  Записаться на пробное <ArrowRight size={18} />
                </Button>
                {slug === 'demo' && <small className="demo-public-note">Демоверсия · данные вымышлены</small>}
              </div>
              <div className="school-art" aria-hidden="true">
                <LiquidBackground hero />
              </div>
            </section>
            <section id="directions" className="public-section">
              <h2>Найдите свой спорт</h2>
              <div className="direction-list">
                {data.directions.map((d: Row) => (
                  <div key={d.id}>
                    <h3>{d.name}</h3>
                    <p>{d.description}</p>
                    {data.groups
                      .filter((g: Row) => g.direction_id === d.id)
                      .map((g: Row) => (
                        <div className="public-group" key={g.id}>
                          <strong>{g.name}</strong>
                          <span>
                            {g.age_category} · {g.level}
                          </span>
                          <span>{money(g.price)}</span>
                          <button className="text-button" onClick={() => begin(g)}>
                            Записаться <ArrowUpRight size={16} />
                          </button>
                        </div>
                      ))}
                  </div>
                ))}
              </div>
            </section>
            <section id="coaches" className="public-section">
              <h2>Тренеры</h2>
              <div className="coach-list">
                {data.coaches.map((c: Row) => (
                  <article key={c.id}>
                    <div className="avatar large">
                      {c.name
                        .split(' ')
                        .map((x: string) => x[0])
                        .slice(0, 2)
                        .join('')}
                    </div>
                    <h3>{c.name}</h3>
                    <p>{c.specialization}</p>
                    <span>{c.qualification}</span>
                  </article>
                ))}
              </div>
            </section>
            <section className="public-section">
              <h2>Ближайшие тренировки</h2>
              <div className="public-schedule">
                {data.schedule.slice(0, 12).map((s: Row) => (
                  <div key={s.id}>
                    <span>{day(s.starts_at)}</span>
                    <strong>{data.groups.find((g: Row) => g.id === s.group_id)?.name}</strong>
                    <span>
                      {new Intl.DateTimeFormat('ru-RU', {
                        hour: '2-digit',
                        minute: '2-digit',
                        timeZone: data.organization.timezone,
                      }).format(new Date(s.starts_at))}
                    </span>
                  </div>
                ))}
                {!data.schedule.length && <p>Расписание уточняется. Оставьте заявку, и мы подберём время.</p>}
              </div>
            </section>
            {data.news.length > 0 && (
              <section className="public-section">
                <h2>Новости школы</h2>
                {data.news.map((n: Row) => (
                  <article className="public-news" key={n.id}>
                    <span>{day(n.publish_at)}</span>
                    <h3>{n.title}</h3>
                    <p>{n.body}</p>
                  </article>
                ))}
              </section>
            )}
            {data.maps_key && (
              <section className="public-section">
                <SchoolMap apiKey={data.maps_key} address={data.organization.address} />
              </section>
            )}
            <footer id="contacts">
              <Brand />
              <div>
                <h2>Контакты</h2>
                <p>
                  <MapPin size={17} />
                  {data.organization.address || 'Адрес уточняйте у администратора'}
                </p>
                <p>
                  <Phone size={17} />
                  <a href={'tel:' + data.organization.phone}>{data.organization.phone}</a>
                </p>
                {data.organization.address && (
                  <a
                    className="text-link"
                    href={`https://yandex.ru/maps/?text=${encodeURIComponent(data.organization.address)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Открыть в Яндекс Картах <ArrowUpRight size={16} />
                  </a>
                )}
              </div>
              <Button onClick={() => begin()}>
                Записаться на пробное занятие <ArrowRight size={18} />
              </Button>
            </footer>
          </>
        )}
      </QueryState>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={mutation.isSuccess ? 'До встречи на тренировке!' : 'Запись на пробное занятие'}
        description={
          mutation.isSuccess
            ? mutation.data.message
            : 'Оставьте контакты — администратор подберёт подходящую группу.'
        }
      >
        {!mutation.isSuccess && (
          <>
            <label className="consent">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              Согласен на обработку указанных данных школой для связи и организации пробного занятия.
            </label>
            <div className="honeypot" aria-hidden="true">
              <input
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                aria-label="Сайт"
              />
            </div>
            {mutation.isError && (
              <p className="form-error" role="alert">
                {mutation.error.message}
              </p>
            )}
            <Form
              fields={fields}
              initial={selection}
              onSubmit={(values) => {
                if (!consent) return;
                mutation.mutate({
                  ...values,
                  group_id: values.group_id || null,
                  direction_id: values.direction_id || null,
                });
              }}
              loading={mutation.isPending}
              submitText="Отправить заявку"
              disabled={!consent}
            />
          </>
        )}
      </Modal>
    </div>
  );
}
