import { Drafts } from './shared/Drafts';
import { configureTimezone } from './shared/time';
import * as Dialog from '@radix-ui/react-dialog';
import { WorkspaceSearch } from './shared/WorkspaceSearch';
import { useEffect, useState } from 'react';
import {
  createBrowserRouter,
  RouterProvider,
  Routes,
  Route,
  NavLink,
  Link,
  Navigate,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { QueryClient, QueryClientProvider, useQuery, useMutation } from '@tanstack/react-query';
import * as Dropdown from '@radix-ui/react-dropdown-menu';
import { Toaster, toast } from 'sonner';
import {
  LayoutDashboard,
  Inbox,
  Users,
  Layers,
  CalendarDays,
  ClipboardCheck,
  Dumbbell,
  Tickets,
  Wallet,
  Trophy,
  Medal,
  Newspaper,
  ChartNoAxesCombined,
  UserRoundCog,
  Settings,
  Bell,
  X,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronDown,
  LogOut,
  UserRound,
  ArrowUpRight,
  MessageSquare,
} from 'lucide-react';
import { api, save, useList, ApiError } from './shared/api';
import { modules, statuses, type User, type Role } from './shared/config';
import { LiquidBackground } from './shared/LiquidBackground';
import { CircleHelp } from 'lucide-react';
import { QueryState, Modal } from './shared/ui';
import { Brand, LoginPage } from './pages/Auth';
import { ResourcePage } from './pages/ResourcePage';
import { ParentDashboard } from './pages/ParentDashboard';
import { Dashboard } from './pages/Dashboard';
import { SchedulePage } from './pages/SchedulePage';
import { SettingsPage, ProfilePage, NotificationsPage } from './pages/Settings';
import { PublicSchool } from './pages/PublicSchool';

const all: Role[] = ['ADMIN', 'COACH', 'ACCOUNTANT', 'PARENT'];
const navigation = [
  { path: '/', label: 'Главная', icon: LayoutDashboard, roles: all },
  { path: '/applications', label: 'Заявки', icon: Inbox, roles: ['ADMIN'] },
  { path: '/students', label: 'Ученики', icon: Users, roles: all },
  { path: '/groups', label: 'Группы', icon: Layers, roles: all },
  { path: '/schedule', label: 'Расписание', icon: CalendarDays, roles: ['ADMIN', 'COACH', 'PARENT'] },
  { path: '/attendance', label: 'Посещаемость', icon: ClipboardCheck, roles: ['ADMIN', 'COACH', 'PARENT'] },
  { path: '/coaches', label: 'Тренеры', icon: Dumbbell, roles: ['ADMIN', 'COACH', 'PARENT'] },
  { path: '/subscriptions', label: 'Абонементы', icon: Tickets, roles: ['ADMIN', 'ACCOUNTANT', 'PARENT'] },
  { path: '/payments', label: 'Финансы', icon: Wallet, roles: ['ADMIN', 'ACCOUNTANT', 'PARENT'] },
  { path: '/competitions', label: 'Соревнования', icon: Trophy, roles: ['ADMIN', 'COACH', 'PARENT'] },
  { path: '/achievements', label: 'Достижения', icon: Medal, roles: ['ADMIN', 'COACH', 'PARENT'] },
  { path: '/news', label: 'Новости', icon: Newspaper, roles: ['ADMIN', 'COACH', 'PARENT'] },
  { path: '/analytics', label: 'Аналитика', icon: ChartNoAxesCombined, roles: ['ADMIN', 'ACCOUNTANT'] },
  { path: '/users', label: 'Сотрудники и доступы', icon: UserRoundCog, roles: ['ADMIN'] },
  { path: '/appeals', label: 'Обращения', icon: MessageSquare, roles: ['ADMIN', 'PARENT'] },
  { path: '/settings', label: 'Настройки', icon: Settings, roles: ['ADMIN'] },
];
function Workspace() {
  const me = useQuery<User>({ queryKey: ['me'], queryFn: () => api('/auth/me'), retry: false });
  const location = useLocation();
  const navigate = useNavigate();
  const [help, setHelp] = useState(false);
  const [collapsed, setCollapsed] = useState(
    () => window.matchMedia('(min-width:768px) and (max-width:1023px)').matches,
  );
  const [mobile, setMobile] = useState(false);
  const school = useQuery({ queryKey: ['settings'], queryFn: () => api('/settings'), enabled: !!me.data });
  const notifications = useList('notifications', { page_size: 100 }, !!me.data);
  const logout = useMutation({
    mutationFn: () => save('/auth/logout', {}),
    onSuccess: () => window.location.assign('/login'),
    onError: (e: Error) => toast.error(e.message),
  });
  useEffect(() => {
    setMobile(false);
    window.scrollTo(0, 0);
  }, [location.pathname]);
  useEffect(() => {
    const media = window.matchMedia('(min-width:768px)');
    function onChange() {
      if (media.matches) setMobile(false);
    }
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  if (me.error instanceof ApiError && me.error.status === 401) return <Navigate to="/login" replace />;
  if (!me.data)
    return (
      <QueryState query={me}>
        <span />
      </QueryState>
    );
  if (!school.data)
    return (
      <QueryState query={school}>
        <span />
      </QueryState>
    );
  configureTimezone(school.data.timezone);
  const user = me.data;
  const initials = user.name
    .split(' ')
    .slice(0, 2)
    .map((x) => x[0])
    .join('');
  const nav = navigation
    .filter((n) => n.roles.includes(user.role))
    .map((n) => ({
      ...n,
      label:
        user.role === 'PARENT' && n.path === '/students'
          ? 'Мои дети'
          : user.role === 'PARENT' && n.path === '/payments'
            ? 'Оплата'
            : n.label,
    }));
  const modulePath = location.pathname.split('/')[1];
  const parentPaths: Record<string, string> = {
    parents: '/students',
    'parent-links': '/students',
    'subscription-types': '/subscriptions',
    refunds: '/payments',
    participants: '/competitions',
  };
  const permitted =
    nav.some((n) => n.path === (parentPaths[modulePath] || location.pathname)) ||
    ['profile', 'notifications'].includes(modulePath);
  const sections = [
    ['/', '/applications'],
    ['/schedule', '/attendance', '/students', '/groups', '/coaches'],
    ['/subscriptions', '/payments', '/analytics'],
    ['/competitions', '/achievements', '/news', '/appeals'],
    ['/users', '/settings'],
  ];
  const shortcuts: Record<Role, string[]> = {
    ADMIN: ['/', '/schedule', '/students', '/applications'],
    COACH: ['/', '/schedule', '/attendance', '/groups'],
    PARENT: ['/', '/schedule', '/students', '/payments'],
    ACCOUNTANT: ['/', '/payments', '/subscriptions', '/analytics'],
  };
  const close = () => setMobile(false);
  const side = (drawer: boolean) => (
    <>
      <div className="side-head">
        <Link to="/" className="brand-link" aria-label="Секция, главная" onClick={close}>
          <Brand />
        </Link>
        {drawer ? (
          <Dialog.Close className="icon-button" aria-label="Закрыть меню">
            <X size={20} />
          </Dialog.Close>
        ) : (
          !collapsed && (
            <button
              className="icon-button"
              title="Свернуть меню"
              aria-label="Свернуть меню"
              onClick={() => setCollapsed(true)}
            >
              <PanelLeftClose size={18} />
            </button>
          )
        )}
      </div>
      {collapsed && !drawer && (
        <button
          className="icon-button expand-menu"
          title="Развернуть меню"
          aria-label="Развернуть меню"
          onClick={() => setCollapsed(false)}
        >
          <PanelLeftOpen size={18} />
        </button>
      )}
      <nav aria-label="Разделы школы">
        {sections.map((paths, i) => {
          const items = paths.flatMap((p) => nav.filter((n) => n.path === p));
          return (
            items.length > 0 && (
              <div className="nav-group" key={i}>
                <strong className="nav-label">
                  {['Рабочий стол', 'Учебный процесс', 'Финансы', 'Спортивная жизнь', 'Управление'][i]}
                </strong>
                {items.map(({ path, label, icon: Icon }) => (
                  <NavLink
                    end
                    key={path}
                    to={path}
                    aria-label={label}
                    title={label}
                    className={({ isActive }) =>
                      isActive || parentPaths[modulePath] === path ? 'active' : ''
                    }
                    onClick={close}
                  >
                    <Icon size={19} />
                    <span>{label}</span>
                  </NavLink>
                ))}
              </div>
            )
          );
        })}
      </nav>
      <Link
        to={'/school/' + school.data.slug}
        target="_blank"
        className="school-public"
        title="Страница школы"
        aria-label="Страница школы"
      >
        <ArrowUpRight size={18} />
        <span>Страница школы</span>
      </Link>
      <div className="side-profile">
        <Link to="/profile" onClick={close} title="Мой профиль">
          <UserRound size={18} />
          <span>
            {user.name}
            <small>{statuses[user.role]}</small>
          </span>
        </Link>
        <button className="icon-button" title="Выйти" aria-label="Выйти" onClick={() => logout.mutate()}>
          <LogOut size={17} />
        </button>
      </div>
    </>
  );
  return (
    <div className={'app-shell' + (collapsed ? ' collapsed' : '')}>
      <LiquidBackground />
      <Modal
        open={help}
        onClose={() => setHelp(false)}
        title="Помощь"
        compact
        description="Быстрые действия в Секции"
      >
        <div className="help-topics">
          <p>Нажмите Ctrl + K, чтобы найти ученика, группу или раздел. Escape закрывает текущее окно.</p>
          {[
            [
              '/applications',
              'Зачисление',
              'Откройте заявку по имени ребёнка и выберите «Зачислить ученика».',
            ],
            [
              '/attendance',
              'Посещаемость',
              'Выберите день и занятие. Сначала отметьте исключения, затем нажмите «Остальные присутствовали».',
            ],
            [
              '/subscriptions',
              'Абонементы',
              user.role === 'PARENT'
                ? 'Проверьте остаток занятий и дату окончания абонемента.'
                : 'Для частичной оплаты нажмите «Принять оплату» и укажите полученную сумму.',
            ],
            ['/appeals', 'Обращения', 'Здесь хранится переписка со школой и запросы на запись в группы.'],
          ]
            .filter(([path]) => nav.some((n) => n.path === path))
            .map(([path, title, body]) => (
              <Link key={path} to={path} onClick={() => setHelp(false)}>
                <strong>
                  {title}
                  <ArrowUpRight size={16} />
                </strong>
                {body}
              </Link>
            ))}
        </div>
      </Modal>
      <aside className="sidebar">{side(false)}</aside>
      <div className="workspace">
        <header className="topbar">
          <WorkspaceSearch links={nav} />
          <div className="school-title">
            <span>{school.data.name}</span>
            {school.data.slug === 'demo' && <small title="Все имена и записи вымышлены">Демо</small>}
          </div>
          <div className="topbar-right">
            <Link
              to="/notifications"
              className="icon-button notification-bell"
              aria-label="Уведомления"
              title="Уведомления"
            >
              <Bell size={20} />
              {notifications.data?.items.some((x) => !x.read) && <i />}
            </Link>
            <button className="icon-button" aria-label="Помощь" title="Помощь" onClick={() => setHelp(true)}>
              <CircleHelp size={20} />
            </button>
            <Dropdown.Root>
              <Dropdown.Trigger
                className="profile-trigger"
                aria-label={initials + ' · Профиль, ' + user.name}
                title="Меню профиля"
              >
                <span className="avatar">{initials}</span>
                <ChevronDown size={15} />
              </Dropdown.Trigger>
              <Dropdown.Portal>
                <Dropdown.Content className="dropdown-content" align="end" sideOffset={9}>
                  <Dropdown.Label className="profile-name">
                    <strong>{user.name}</strong>
                    <small>{statuses[user.role]}</small>
                  </Dropdown.Label>
                  <Dropdown.Item onSelect={() => navigate('/profile')}>
                    <UserRound size={16} />
                    Мой профиль
                  </Dropdown.Item>
                  <Dropdown.Item onSelect={() => logout.mutate()}>
                    <LogOut size={16} />
                    Выйти
                  </Dropdown.Item>
                </Dropdown.Content>
              </Dropdown.Portal>
            </Dropdown.Root>
          </div>
        </header>
        <main>
          {!permitted ? (
            <div className="page">
              <h1>Раздел недоступен</h1>
              <p>Ваша роль не имеет доступа к этому разделу.</p>
              <Link to="/" className="button secondary">
                На главную
              </Link>
            </div>
          ) : (
            <Routes>
              <Route
                index
                element={
                  user.role === 'PARENT' ? (
                    <ParentDashboard user={user} slug={school.data.slug} />
                  ) : (
                    <Dashboard user={user} />
                  )
                }
              />
              <Route path="analytics" element={<Dashboard user={user} analytics />} />
              <Route
                path="schedule"
                element={<SchedulePage user={user} timezone={school.data?.timezone} />}
              />
              <Route
                path="attendance"
                element={
                  <SchedulePage
                    key="attendance"
                    user={user}
                    attendanceMode
                    timezone={school.data?.timezone}
                  />
                }
              />
              <Route path="settings" element={<SettingsPage user={user} />} />
              <Route path="profile" element={<ProfilePage user={user} />} />
              <Route path="notifications" element={<NotificationsPage />} />
              {Object.keys(modules)
                .filter((x) => x !== 'attendance')
                .map((resource) => (
                  <Route
                    path={resource}
                    key={resource}
                    element={
                      <ResourcePage
                        key={resource}
                        resource={resource}
                        user={user}
                        related={<RelatedNavigation resource={resource} user={user} />}
                      />
                    }
                  />
                ))}
            </Routes>
          )}
        </main>
        <nav className="quick-nav" aria-label="Быстрый доступ">
          {shortcuts[user.role].map((path) => {
            const entry = nav.find((n) => n.path === path)!;
            const Icon = entry.icon;
            return (
              <NavLink end key={path} to={path}>
                <Icon size={20} />
                {path === '/attendance' ? 'Отметки' : entry.label}
              </NavLink>
            );
          })}
          <Dialog.Root open={mobile} onOpenChange={setMobile}>
            <Dialog.Trigger aria-label={user.role === 'PARENT' ? 'Ещё разделы' : 'Открыть меню'}>
              <Menu size={21} />
              {user.role === 'PARENT' ? 'Ещё' : 'Меню'}
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="mobile-backdrop" />
              <Dialog.Content className="sidebar mobile-drawer" aria-describedby={undefined}>
                <Dialog.Title className="sr-only">Меню</Dialog.Title>
                {side(true)}
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </nav>
      </div>
    </div>
  );
}
function RelatedNavigation({ resource, user }: { resource: string; user: User }) {
  let links: string[][] = [];
  if (['students', 'parents'].includes(resource) && user.role === 'ADMIN')
    links = [
      ['students', 'Ученики'],
      ['parents', 'Родители'],
    ];
  if (['subscriptions', 'subscription-types'].includes(resource))
    links = [
      ['subscriptions', 'Абонементы'],
      ['subscription-types', 'Тарифы'],
    ];
  if (['payments', 'refunds'].includes(resource))
    links = [
      ['payments', 'Поступления'],
      ['refunds', 'Возвраты'],
      ['subscriptions', 'Абонементы'],
    ];
  if (['competitions', 'participants'].includes(resource))
    links = [
      ['competitions', 'Соревнования'],
      ['participants', 'Участники'],
    ];
  return links.length ? (
    <div className="subnavigation">
      {links
        .filter(([path]) => path !== resource)
        .map(([path, label]) => (
          <Link key={path} to={'/' + path}>
            {label}
            <ArrowUpRight size={15} />
          </Link>
        ))}
    </div>
  ) : null;
}
const client = new QueryClient({
  defaultOptions: { queries: { staleTime: 30000, retry: 1, refetchOnWindowFocus: false } },
});
const router = createBrowserRouter([
  {
    path: '*',
    element: (
      <>
        <Drafts />
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/demo" element={<LoginPage />} />
          <Route path="/register" element={<LoginPage />} />
          <Route path="/forgot-password" element={<LoginPage mode="forgot" />} />
          <Route path="/reset-password" element={<LoginPage mode="reset" />} />
          <Route path="/school/:slug" element={<PublicSchool />} />
          <Route path="/*" element={<Workspace />} />
        </Routes>
      </>
    ),
  },
]);
export default function App() {
  return (
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
      <Toaster position="top-right" richColors closeButton />
    </QueryClientProvider>
  );
}
