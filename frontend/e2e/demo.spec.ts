import { test, expect } from '@playwright/test';

test('Демо открывает четыре кабинета с реальными правами', async ({page}) => {
  test.setTimeout(90000);
  const base = process.env.DEMO_TEST_URL || 'http://localhost:5173';
  await page.goto(base + '/login');
  const response = await page.request.get(base + '/api/v1/auth/demo-accounts');
  const enabled = (await response.json()).length > 0;
  const link = page.getByRole('link', {name:'Демо без регистрации'});
  if (!enabled && !process.env.DEMO_TEST_URL) {
    await expect(link).toHaveCount(0);
    await page.goto(base + '/register');
    await expect(page.getByText(/Демо сейчас недоступно/)).toBeVisible();
    return;
  }
  await link.click();
  const cards = page.locator('.demo-account');
  await expect(cards).toHaveCount(4);
  for (const width of [360,390,768,1440]) {
    await page.setViewportSize({width, height:850});
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await cards.locator('dd').evaluateAll(fields => fields.every(
      field => field.scrollWidth <= field.clientWidth && !!field.textContent?.trim()
    ))).toBe(true);
    if (process.env.DEMO_TEST_URL && [360,1440].includes(width)) {
      await page.screenshot({path:'../.local/ux-demo'+width+'.png',fullPage:true,
        mask:[cards.locator('dd:last-child')],maskColor:'#e8e2e5'});
    }
  }
  for (const [role, label] of [['ADMIN','Администратор'], ['COACH','Тренер'],
    ['ACCOUNTANT','Бухгалтер'], ['PARENT','Родитель']]) {
    await page.context().clearCookies();
    await page.goto(base + '/register');
    const card=cards.filter({has:page.getByRole('heading',{name:label,exact:true})});
    await expect(card.locator('dd').first()).toHaveText(role.toLowerCase()+'@demo.example.com');
    await card.getByRole('button').click();
    await expect(page.getByRole('heading',{name:/Добрый день/})).toBeVisible();
    const me=await page.request.get(base+'/api/v1/auth/me');
    expect((await me.json()).role).toBe(role);
  }
});