import { useState } from 'react';
import { Link, useSearchParams, useLocation } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { LiquidBackground } from '../shared/LiquidBackground';
import { Eye, EyeOff, ArrowRight, UserRound, LockKeyhole, UsersRound } from 'lucide-react';
import { DemoAccounts, type DemoAccount } from './DemoAccounts';
import { api, save } from '../shared/api';
import { Button } from '../shared/ui';
import '../styles/demo.css';

const schema = z.object({
  email: z.email('Введите корректный адрес почты'),
  password: z.string().min(1, 'Введите пароль'),
  remember: z.boolean(),
});
export function Brand() {
  return (
    <span className="brand">
      <span className="brand-mark">
        <i />
        <i />
        <i />
      </span>
      <span>
        секция<span className="brand-dot">.</span>
      </span>
    </span>
  );
}
export function LoginPage({ mode = 'login' }: { mode?: 'login' | 'forgot' | 'reset' }) {
  const [show, setShow] = useState(false);
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [params] = useSearchParams();
  const cache = useQueryClient();
  const location = useLocation();
  const demoRoute = ['/demo', '/register'].includes(location.pathname);
  const demo = useQuery<DemoAccount[]>({
    queryKey: ['demo-accounts'],
    queryFn: () => api('/auth/demo-accounts'),
    enabled: mode === 'login' && ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname),
    retry: false,
    gcTime: 0,
    staleTime: 0,
  });
  const accounts = demo.data || [];
  const showDemo = demoRoute && mode === 'login' && accounts.length > 0;
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { email: '', password: '', remember: false } });
  const mutation = useMutation({
    mutationFn: (data: any) =>
      save(
        mode === 'login'
          ? '/auth/login'
          : mode === 'forgot'
            ? '/auth/forgot-password'
            : '/auth/reset-password',
        data,
      ),
    onSuccess: (data) => {
      if (mode === 'login') {
        cache.clear();
        window.location.assign('/');
      } else setMessage(data.message || 'Пароль изменён. Теперь вы можете войти.');
    },
  });
  return (
    <div className="auth-page">
      <LiquidBackground hero />
      <aside className="auth-brand">
        <Brand />
        <div className="auth-story">
          <h1>
            CRM-система
            <br />
            для управления
            <br />
            спортивной секцией
          </h1>
          <p>Развивай. Вовлекай. Побеждай.</p>
        </div>
      </aside>
      <main className="auth-main">
        <div className="auth-mobile-brand">
          <Brand />
        </div>
        <div className={showDemo ? 'auth-form demo-form' : 'auth-form'}>
          {demoRoute && demo.isFetching && !demo.data ? (
            <p role="status">Загружаем демо…</p>
          ) : showDemo ? (
            <>
              <h2>Демо без регистрации</h2>
              <p>Выберите роль в школе «Олимп». Все данные учебные.</p>
              {mutation.isError && (
                <p role="alert" className="form-error">
                  {mutation.error.message}
                </p>
              )}
              <DemoAccounts
                accounts={accounts}
                pending={mutation.isPending ? mutation.variables?.email : undefined}
                onLogin={({ email, password }) => mutation.mutate({ email, password, remember: false })}
              />
              <Link className="back-link" to="/login" onClick={() => mutation.reset()}>
                Войти в свой аккаунт
              </Link>
            </>
          ) : (
            <>
              {demoRoute && (
                <p role="status">
                  Демо сейчас недоступно. Для создания аккаунта обратитесь к администратору школы.
                </p>
              )}
              <h2>
                {mode === 'login'
                  ? 'Добро пожаловать!'
                  : mode === 'forgot'
                    ? 'Восстановить доступ'
                    : 'Новый пароль'}
              </h2>
              <p>
                {mode === 'login'
                  ? 'Войдите в систему, чтобы начать'
                  : mode === 'forgot'
                    ? 'Укажите почту вашей учётной записи'
                    : 'Придумайте пароль не короче 12 символов'}
              </p>
              {message ? (
                <div className="success-message" role="status">
                  <p>{message}</p>
                  <Link to="/login" className="button primary">
                    Перейти ко входу
                  </Link>
                </div>
              ) : mode === 'login' ? (
                <>
                  <form onSubmit={handleSubmit((data) => mutation.mutate(data))} noValidate>
                    <div className="field">
                      <label htmlFor="email">Электронная почта</label>
                      <div className="login-input">
                        <UserRound size={19} />{' '}
                        <input
                          id="email"
                          type="email"
                          autoComplete="username"
                          placeholder="name@example.ru"
                          {...register('email')}
                        />
                      </div>
                      {errors.email && <small className="field-error">{errors.email.message}</small>}
                    </div>
                    <div className="field">
                      <label htmlFor="password">Пароль</label>
                      <div className="password-field login-input">
                        <LockKeyhole size={18} />
                        <input
                          id="password"
                          type={show ? 'text' : 'password'}
                          autoComplete="current-password"
                          placeholder="Введите пароль"
                          {...register('password')}
                        />
                        <button
                          type="button"
                          className="icon-button"
                          aria-label={show ? 'Скрыть пароль' : 'Показать пароль'}
                          onClick={() => setShow(!show)}
                        >
                          {show ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                      </div>
                      {errors.password && <small className="field-error">{errors.password.message}</small>}
                    </div>
                    <div className="login-options">
                      <label>
                        <input type="checkbox" {...register('remember')} />
                        Запомнить меня
                      </label>
                      <Link to="/forgot-password">Забыли пароль?</Link>
                    </div>
                    {mutation.isError && (
                      <p role="alert" className="form-error">
                        {mutation.error.message}
                      </p>
                    )}
                    <Button type="submit" loading={mutation.isPending}>
                      Войти <ArrowRight size={18} />
                    </Button>
                  </form>{' '}
                  {accounts.length > 0 && (
                    <Link className="button secondary demo-link" to="/demo" onClick={() => mutation.reset()}>
                      <UsersRound size={18} /> Демо без регистрации
                    </Link>
                  )}
                </>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    mutation.mutate(
                      mode === 'forgot' ? { email } : { password, token: params.get('token') || '' },
                    );
                  }}
                >
                  <div className="field">
                    <label htmlFor="recovery">
                      {mode === 'forgot' ? 'Электронная почта' : 'Новый пароль'}
                    </label>
                    <input
                      id="recovery"
                      type={mode === 'forgot' ? 'email' : 'password'}
                      required
                      minLength={mode === 'reset' ? 12 : undefined}
                      value={mode === 'forgot' ? email : password}
                      onChange={(e) =>
                        mode === 'forgot' ? setEmail(e.target.value) : setPassword(e.target.value)
                      }
                    />
                  </div>
                  {mutation.isError && (
                    <p role="alert" className="form-error">
                      {mutation.error.message}
                    </p>
                  )}
                  <Button type="submit" loading={mutation.isPending}>
                    {mode === 'forgot' ? 'Отправить ссылку' : 'Сохранить пароль'}
                  </Button>
                  <Link to="/login" className="back-link">
                    Вернуться ко входу
                  </Link>
                </form>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
