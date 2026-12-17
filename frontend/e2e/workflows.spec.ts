import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const access = JSON.parse(readFileSync(process.env.CRM_E2E_FILE || '../.local/e2e-access.json', 'utf8'));

async function login(page: Page, role: string) {
  await page.goto('/login');
  await page.getByLabel('Электронная почта').fill(access[role].email);
  await page.getByLabel('Пароль', { exact: true }).fill(access[role].password);
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(page.locator('h1')).toContainText('Добрый день');
}
async function create(page: Page, path: string, data: object) {
  const token = (await page.context().cookies()).find((x) => x.name === 'sektsiya_csrf')?.value || '';
  const result = await page.request.post('/api/v1/' + path, {
    data,
    headers: { 'X-CSRF-Token': decodeURIComponent(token) },
  });
  expect(result.ok(), path + ' ' + result.status()).toBeTruthy();
  return result.json();
}

test('Из заявки в карточку, группу и частичную оплату без повторного выбора ученика', async ({ page }) => {
  test.setTimeout(150000);
  const suffix = String(Date.now()).slice(-6);
  const name = 'Ученик ' + suffix;
  await login(page, 'ADMIN');
  const group = await create(page, 'groups', { name: 'Группа ' + suffix, capacity: 10 });
  const tariff = await create(page, 'subscription-types', {
    name: 'Пробный ' + suffix,
    kind: 'visits',
    price: '3200',
    duration_days: 30,
    visits: 5,
  });
  await create(page, 'public/' + access.slug + '/applications', {
    parent_name: 'Представитель',
    phone: '+79991112234',
    child_name: name,
    child_age: 9,
    consent: true,
  });
  await page.goto('/applications');
  const dialog = page.getByRole('dialog');
  const open = () => page.getByRole('button', { name, exact: true }).click();
  const click = (name: string) => dialog.getByRole('button', { name, exact: true }).click();
  await open();
  await expect(dialog.getByRole('link', { name: '+79991112234' })).toBeVisible();
  await dialog.getByLabel('Статус', { exact: true }).selectOption('trial');
  await expect(dialog.getByLabel('Пробная тренировка')).toBeVisible();
  await dialog.getByLabel('Статус', { exact: true }).selectOption('contacted');
  await expect(dialog.getByLabel('Пробная тренировка')).toBeHidden();
  await dialog.getByLabel('Комментарий').fill('Договорились');
  await click('Сохранить');
  await expect(dialog).toBeHidden();
  await open();
  await expect(dialog.getByLabel('Комментарий')).toHaveValue('Договорились');
  await click('Зачислить ученика');
  await dialog.getByLabel('Дата рождения ребёнка').fill('2017-02-15');
  await click('Зачислить');
  await expect(page).toHaveURL(/students[?]record=/);
  await expect(dialog.getByRole('heading', { name })).toBeVisible();
  await click('Группы');
  await click('Записать в группу');
  await expect(dialog).toHaveCount(1);
  await dialog.getByLabel('Группа', { exact: true }).selectOption(group.id);
  await click('Сохранить');
  await expect(dialog.getByText(group.name, { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 360, height: 810 });
  await dialog.getByLabel('Раздел карточки').selectOption('subscriptions');
  await click('Добавить абонемент');
  await expect(dialog.getByLabel('Ученик', { exact: true })).toHaveCount(0);
  await dialog.getByLabel('Тариф', { exact: true }).selectOption(tariff.id);
  await click('Сохранить');
  await click('Принять оплату');
  await expect(dialog).toHaveCount(1);
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBeTruthy();
  await expect(dialog.getByLabel('Сумма, ₽')).toHaveValue(/^3200(\.00)?$/);
  await dialog.getByLabel('Сумма, ₽').fill('1200');
  await click('Принять оплату');
  await expect(dialog.getByText(/2\s000\s₽/).first()).toBeVisible();
  await click('Принять оплату');
  await expect(dialog.getByLabel('Сумма, ₽')).toHaveValue(/^2000(\.00)?$/);
});

test('Обращение о записи из кабинета родителя', async ({ page }) => {
  await login(page, 'ADMIN');
  const suffix = String(Date.now()).slice(-6);
  const { items } = await (await page.request.get('/api/v1/parents')).json();
  let parent = items.find((x: any) => x.user_id === access.PARENT.id);
  if (!parent)
    parent = await create(page, 'parents', {
      name: 'Родитель ' + suffix,
      phone: '+79990000000',
      user_id: access.PARENT.id,
    });
  const child = await create(page, 'students', { name: 'Ребёнок ' + suffix, birth_date: '2016-10-05' });
  await create(page, 'parent-links', { student_id: child.id, parent_id: parent.id });
  const group = await create(page, 'groups', { name: 'Спорт ' + suffix, capacity: 10 });
  await page.context().clearCookies();
  await login(page, 'PARENT');
  await page.getByLabel('Выбрать ребёнка').selectOption(child.id);
  await page.getByRole('button', { name: 'Записаться в новую группу' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText(child.name);
  await dialog.getByLabel('Группа', { exact: true }).selectOption(group.id);

  await dialog.getByRole('button', { name: 'Отправить' }).click();
  await expect(dialog).toBeHidden();
  await page.goto('/appeals');
  await expect(page.getByText('Запись в группу · ' + group.name)).toBeVisible();
  await expect(page.getByText(child.name, { exact: true })).toBeVisible();
  await expect(page.locator('.row-actions')).toHaveCount(0);
});
test('В журнале массовая отметка сохраняет исключения', async ({ page }) => {
  await login(page, 'ADMIN');
  const suffix = String(Date.now()).slice(-6);
  const coach = await create(page, 'coaches', { name: 'Инструктор ' + suffix });
  const hall = await create(page, 'halls', { name: 'Площадка ' + suffix });
  const params = { coach_id: coach.id, hall_id: hall.id };
  const group = await create(page, 'groups', { name: 'Журнал ' + suffix, ...params });
  for (const name of ['Первый', 'Второй']) {
    const student = await create(page, 'students', { name: name + ' ' + suffix, birth_date: '2016-03-04' });
    await create(page, 'groups/' + group.id + '/enroll', { student_id: student.id });
  }
  const date = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  await create(page, 'schedule', {
    group_id: group.id,
    ...params,
    starts_at: date + 'T12:00:00+03:00',
    ends_at: date + 'T13:00:00+03:00',
  });
  await page.goto('/attendance');
  await page.getByLabel('Дата календаря').fill(date);
  await expect(page.getByText('Добавить тренировку')).toHaveCount(0);
  const lesson = page.getByRole('button', { name: new RegExp(group.name) });
  await lesson.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Перенести')).toHaveCount(0);
  const absent = dialog
    .locator('.attendance-row')
    .filter({ hasText: 'Первый ' + suffix })
    .getByText('Отсутствовал');
  await absent.click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Продолжить работу' }).click();
  await expect(absent).toHaveAttribute('aria-pressed', 'true');
  await dialog.getByText('Остальные присутствовали').click();
  await expect(dialog.getByText('Отмечено 2 из 2')).toBeVisible();
  await expect(absent).toHaveAttribute('aria-pressed', 'true');
  await dialog.getByText('Сохранить посещаемость').click();
  await expect(page.getByText('Посещаемость сохранена')).toBeVisible();
  await page.keyboard.press('Escape');
  await lesson.click();
  await expect(absent).toHaveAttribute('aria-pressed', 'true');
});

test('Повтор после потери ответа сервера не удваивает запись в кассе', async ({ page }) => {
  await login(page, 'ADMIN');
  const student = await create(page, 'students', { name: 'Оплата ' + Date.now(), birth_date: '2016-02-02' });
  await page.context().clearCookies();
  await login(page, 'ACCOUNTANT');
  await page.goto('/payments');
  await page.getByRole('button', { name: 'Добавить оплату' }).click();
  await page.getByLabel('Ученик', { exact: true }).selectOption(student.id);
  await page.getByLabel('Сумма, ₽').fill('105');
  const keys: string[] = [];
  await page.route('**/api/v1/payments', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    keys.push(route.request().postDataJSON().idempotency_key);
    const response = await route.fetch();
    expect(response.status()).toBe(201);
    if (keys.length === 1) await route.abort('failed');
    else await route.fulfill({ response });
  });
  const save = page.getByRole('dialog').getByRole('button', { name: 'Сохранить' });
  const before = (await (await page.request.get('/api/v1/payments')).json()).total;
  await save.click();
  await expect(page.getByText(/Связь прервалась/).first()).toBeVisible();
  await save.click();
  await expect(page.getByRole('dialog')).toBeHidden();
  expect(keys).toHaveLength(2);
  expect(keys[0]).toBeTruthy();
  expect(keys[1]).toEqual(keys[0]);
  expect((await (await page.request.get('/api/v1/payments')).json()).total).toBe(before + 1);
});

test('Прямая ссылка, подтверждение закрытия формы и возврат к списку', async ({ page }) => {
  await login(page, 'ADMIN');
  const name = 'Карточка ' + Date.now();
  const student = await create(page, 'students', { name, birth_date: '2016-05-07' });
  await page.goto('/students');
  await page.getByRole('button', { name, exact: true }).click();
  await expect(page).toHaveURL(new RegExp('record=' + student.id));
  await page.reload();
  await expect(page.getByRole('dialog')).toContainText(name);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Добавить ученика', exact: true }).click();
  await page.getByLabel('ФИО').fill('Черновик');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Продолжить работу' }).click();
  await expect(page.getByLabel('ФИО')).toHaveValue('Черновик');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Выйти без сохранения' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('Совпадение родителя требует явного выбора и не создаёт дубликат', async ({ page }) => {
  await login(page, 'ADMIN');
  const suffix = Date.now().toString().slice(-7);
  const parent = await create(page, 'parents', { name: 'Родитель ' + suffix, phone: '+7999' + suffix });
  const item = await create(page, 'public/' + access.slug + '/applications', {
    parent_name: 'Родитель',
    phone: '8 999 ' + suffix,
    child_name: 'Пример ' + suffix,
    child_age: 8,
    consent: true,
  });
  await page.goto('/applications?record=' + item.id);
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Зачислить ученика' }).click();
  await dialog.getByLabel('Родитель', { exact: true }).selectOption(parent.id);
  await dialog.getByLabel('Дата рождения ребёнка').fill('2018-12-01');
  await dialog.getByRole('button', { name: 'Зачислить', exact: true }).click();
  await expect(page).toHaveURL(/students[?]record=/);
  await expect(dialog.getByRole('heading', { name: 'Пример ' + suffix })).toBeVisible();
  const child = new URL(page.url()).searchParams.get('record');
  const links = await (await page.request.get('/api/v1/parent-links?student_id=' + child)).json();
  expect(links.items.map((x: { parent_id: string }) => x.parent_id)).toEqual([parent.id]);
});


test('Свободная ячейка, серия и мобильный журнал тренера', async ({ page }) => {
  await login(page, 'ADMIN');
  const suffix = Date.now().toString().slice(-6);
  const coaches = (await (await page.request.get('/api/v1/coaches')).json()).items;
  const coach = coaches.find((x: any) => x.user_id === access.COACH.id) ||
    await create(page, 'coaches', {name:'Тренер '+suffix, user_id:access.COACH.id});
  const hall = await create(page, 'halls', { name: 'Зал ' + suffix });
  const params = {coach_id:coach.id, hall_id:hall.id};
  const group = await create(page, 'groups', {name:'Спортсмены '+suffix, ...params});
  const student = await create(page, 'students', {name:'Участник '+suffix,birth_date:'2016-06-04'});
  await create(page, 'groups/'+group.id+'/enroll', {student_id:student.id});
  const starts = new Date(Date.now()-3*3600000);
  const lessons = await create(page, 'schedule', {
    ...params, group_id:group.id, starts_at:starts.toISOString(),
    ends_at:new Date(starts.getTime()+1800000).toISOString(),repeat_weeks:3,
  });
  await page.goto('/schedule');
  await page.locator('.slot-add').first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Начало занятия',{exact:true})).not.toHaveValue('');
  await page.keyboard.press('Escape');
  await page.goto('/schedule?record='+lessons[1].id);
  await dialog.getByRole('button',{name:'Перенести'}).click();
  await dialog.getByLabel('Применить изменения').selectOption('future');
  await dialog.getByLabel('Примечание').fill('Проверка серии');
  await dialog.getByRole('button',{name:'Подтвердить перенос'}).click();
  await expect(dialog).toBeHidden();
  expect((await (await page.request.get('/api/v1/schedule/'+lessons[2].id)).json()).note).toBe('Проверка серии');
  await page.context().clearCookies();
  await page.setViewportSize({width:360,height:810});
  await login(page,'COACH');
  await page.locator('.workday details').getByRole('link',{name:new RegExp(group.name)}).click();
  await dialog.getByRole('button',{name:'Все присутствовали'}).click();
  await dialog.getByText('Сохранить посещаемость').click();
  await expect(page.getByText('Посещаемость сохранена')).toBeVisible();
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBeTruthy();
});