// Drives the real app through its main flows. Start the app first, then: npm run test:e2e
import { readFileSync } from 'node:fs';
import { launch, onboard, open, OUT, PHONE, shot, signIn, URL, verifyPhone } from './kit.mjs';

const only = process.argv[2];
// The website version keeps no backup, and a static host answers app addresses with its 404 page, which holds the app.
const demo = process.env.E2E_DEMO === '1';
const browser = await launch();
const email = `mira${Date.now()}@dearday.test`;
const { page, problems, ctx } = await open(browser);
let failed = 0;
const step = async (name, fn) => {
  if (only && !['sign in', 'fill'].includes(name) && !name.includes(only)) return;
  try { await fn(); console.log(`ok    ${name}`); } catch (e) {
    failed++;
    console.log(`FAIL  ${name}\n      ${e.message.split('\n').slice(0, 6).join('\n      ')}`);
    await shot(page, `fail-${name.replace(/\W+/g, '-')}`);
    for (let i = 0; i < 3; i++) await page.keyboard.press('Escape');
  }
  const real = problems.splice(0).filter((p) => !p.includes('402') && !(demo && p.includes('404'))); // 402 is the declined practice payment
  if (real.length) { console.log('      page errors:', real.join('\n      ')); failed++; }
};
const btn = (name, root = page) => root.getByRole('button', { name, exact: typeof name === 'string' });
const sheet = () => page.getByRole('dialog').last();
const go = (path) => page.goto(URL + path);
const see = (text) => page.getByText(text).first().waitFor();
const expect = (ok, what) => { if (!ok) throw new Error(what); };
const drag = async (from, to, steps = 8) => { await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move(...to, { steps }); await page.mouse.up(); };
// Dates follow the day the checks run, in the browser's time zone, so the calendar checks never go stale.
const isoIn = (days) => { const d = new Date(Date.now() + days * 86_400_000); return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d); };
const longIn = (days) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(Date.now() + days * 86_400_000));
const picture = { name: 'beach.png', mimeType: 'image/png', buffer: readFileSync('public/icon-512.png') };

await step('sign in', async () => { await signIn(page, email); await verifyPhone(page); await onboard(page); await page.getByRole('heading', { name: /Mira/ }).waitFor(); });

await step('write a diary page', async () => {
  await page.getByRole('link', { name: 'Write' }).first().click();
  await page.getByLabel('Title').fill('The long way home');
  await page.getByLabel('Diary page').click();
  await page.keyboard.type('Walked by the lake after work. The tea stall was open and it smelled of ginger.');
  await btn('Good').click();
  await page.getByLabel('Add a tag').fill('walks'); await page.keyboard.press('Enter');
  await btn('Stickers').click(); await sheet().getByRole('button', { name: /sun/i }).first().click();
  await page.waitForTimeout(400);
  if (await page.getByRole('dialog').count()) await page.keyboard.press('Escape');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), btn('Photos').click()]);
  await chooser.setFiles(picture);
  await page.waitForTimeout(1500);
  await shot(page, '10-editor');
  await page.reload();
  expect(await page.getByLabel('Title').inputValue() === 'The long way home', 'the draft did not survive a reload');
  await btn('Done').click();
  await see('The tea stall was open');
  await page.waitForTimeout(500); await shot(page, '11-entry');
});
await step('voice and music', async () => {
  await go('/diary/new');
  await page.getByLabel('Title').fill('A song for today');
  await btn('Music').click();
  await sheet().getByLabel(/link/i).first().fill('https://open.spotify.com/track/abc');
  await page.waitForTimeout(300); await shot(page, '12-music');
  await sheet().getByRole('button').last().click();
  await btn('Voice').click(); await page.waitForTimeout(500); await shot(page, '13-voice');
  const start = sheet().getByRole('button', { name: /start|record/i }).first();
  if (await start.count()) await start.click();
  await page.waitForTimeout(2200); await shot(page, '14-voice2');
  await sheet().getByRole('button', { name: /stop|finish/i }).first().click();
  await page.waitForTimeout(800); await shot(page, '15-voice3');
  const keep = page.getByRole('button', { name: /keep|add recording|save/i }).last();
  if (await page.getByRole('dialog').count()) await keep.click();
  await page.waitForTimeout(600);
  await btn('Done').click(); await page.waitForTimeout(800); await shot(page, '16-attachments');
});
await step('search and shelves', async () => {
  await go('/diary'); await page.waitForTimeout(700); await shot(page, '17-diary');
  await page.getByRole('tab', { name: 'Timeline' }).click(); await page.waitForTimeout(300); await shot(page, '18-timeline');
  await page.getByLabel('Search your diary').fill('ginger'); await see('The long way home');
  await page.getByLabel('Search your diary').fill('zebra'); await see('No pages match');
  await page.getByLabel('Search your diary').fill('');
  await page.getByRole('tab', { name: 'By date' }).click(); await page.waitForTimeout(300); await shot(page, '19-bydate');
});
await step('turn pages', async () => {
  await go('/diary'); await btn(/My diary/).first().click(); await page.waitForURL(/diary\/./); await page.waitForTimeout(3200);
  const label = () => page.getByText(/^(Page \d+ of \d+|First page)$/).first().textContent();
  await page.keyboard.press('Home'); await page.waitForTimeout(1100); const first = await label();
  await btn(/Next page/).click(); await page.waitForTimeout(1100); const next = await label();
  expect(first !== next, 'the next button did not turn the page');
  await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(1100); expect((await label()) === first, 'the left key did not turn back');
  const c = await page.locator('.corner-lift.r').boundingBox(); const x = c.x + c.width - 10, y = c.y + c.height - 10;
  await drag([x, y], [x - 700, y - 40], 14); await page.waitForTimeout(1100); expect((await label()) === next, 'dragging a corner did not turn the page');
  await shot(page, '19-book');
});
await step('events', async () => {
  await go('/calendar');
  await btn('Event').first().click();
  await btn('Add event', sheet()).click(); await page.waitForTimeout(200);
  expect(await sheet().getByLabel('Event name').getAttribute('aria-invalid') === 'true', 'an empty event was accepted');
  await sheet().getByLabel('Event name').fill('Pottery class');
  await sheet().getByLabel('Repeat').first().selectOption('weekly');
  await sheet().getByLabel('Remind me').selectOption({ index: 1 });
  await sheet().getByRole('button', { name: 'Add a sticker' }).click(); await page.waitForTimeout(300);
  await sheet().getByRole('button', { name: /cake/i }).first().click(); await page.waitForTimeout(300);
  await shot(page, '20-event-sheet');
  await btn('Add event', sheet()).click();
  await page.getByRole('gridcell', { name: new RegExp(`${longIn(7)}. 1 event,`) }).waitFor();
  await page.waitForTimeout(400); await shot(page, '21-calendar');
});
await step('edit one of a series', async () => {
  await go(`/calendar?date=${isoIn(7)}`);
  await page.getByRole('complementary').getByText('Pottery class').click();
  await btn('Edit').click();
  await sheet().getByLabel('Event name').fill('Pottery show');
  await btn('Save changes', sheet()).click();
  await page.getByText('Only this one').waitFor(); await shot(page, '22-scope');
  await page.getByText('Only this one').click();
  await page.getByRole('heading', { name: 'Pottery show' }).waitFor(); await page.waitForTimeout(300); await shot(page, '23-event');
  await go('/calendar?view=list'); await see('Pottery show'); await see('Pottery class'); await page.waitForTimeout(300); await shot(page, '24-list');
  await go('/calendar?view=week'); await page.waitForTimeout(600); await shot(page, '25-week');
});
await step('link a page to an event', async () => {
  await go(`/calendar?date=${isoIn(0)}`);
  await page.getByRole('complementary').getByText('Pottery class').click();
  await page.getByText('Write about it').click();
  await page.waitForURL(/edit/); await see('Pottery class');
  expect(await page.getByLabel('Title').inputValue() === 'Pottery class', 'the event name was not carried over');
  await page.getByLabel('Diary page').click(); await page.keyboard.type('Made a wonky bowl.');
  await btn('Done').click(); await see('Made a wonky bowl.');
  await page.waitForTimeout(400); await shot(page, '26-linked');
});
await step('tasks, routines and reminders', async () => {
  await go('/plan'); await btn('Task').click();
  await sheet().getByLabel('What needs doing?').fill('Return library book');
  await sheet().getByText('High', { exact: true }).click();
  await btn('Add', sheet()).click(); await see('Return library book');
  await page.getByRole('tab', { name: 'Routines' }).click(); await btn('Add a routine').click();
  await sheet().getByLabel('What do you do?').fill('Water the plants'); await btn('Add', sheet()).click(); await see('Water the plants');
  await page.getByRole('tab', { name: 'Reminders' }).click(); await btn('Add a reminder').click();
  await sheet().getByLabel('Remind me to').fill('Call Nani'); await btn('Add reminder', sheet()).click(); await see('Call Nani');
  await page.waitForTimeout(400); await shot(page, '27-reminders');
  await page.getByRole('tab', { name: 'To do' }).click();
  await page.getByRole('checkbox', { name: /Return library book/ }).click(); await page.waitForTimeout(900);
  await page.getByRole('tab', { name: 'Done' }).click(); await see('Return library book');
});
await step('home', async () => { await go('/'); await btn('Calm').first().click(); await page.waitForTimeout(800); await shot(page, '28-home', true); });

await step('notebook', async () => {
  await go('/create/notebook');
  await btn('Write a note').click();
  await page.getByLabel('Note title').fill('Weekend in Coorg');
  await page.getByLabel('Note text').fill('Coffee estate walk\nPack a raincoat');
  await page.getByLabel('New checklist item').fill('Book train'); await page.keyboard.press('Enter');
  await page.getByRole('checkbox', { name: 'Book train' }).click(); await page.waitForTimeout(700); await shot(page, '30-notebook');
  await page.reload(); await see('Weekend in Coorg');
});
await step('copy an idea', async () => {
  await go('/create/notebook'); await page.getByText('Weekend in Coorg').first().click();
  await btn('Copy to diary, calendar or tasks').click(); await btn('A task', sheet()).click();
  expect(await sheet().getByLabel('What needs doing?').inputValue() === 'Weekend in Coorg', 'the idea was not carried over');
  await btn('Add', sheet()).click(); await see('Task added.');
  await go('/plan'); await see('Weekend in Coorg');
});
await step('canvas', async () => {
  await go('/create'); await btn(/New canvas/).click();
  await sheet().getByLabel('Name').fill('Room ideas'); await btn('Create', sheet()).click();
  const s = page.getByTestId('surface'); await s.waitFor(); const r = await s.boundingBox();
  const at = (x, y) => [r.x + r.width * x, r.y + r.height * y];
  await btn('Note').click(); await page.waitForTimeout(300); await shot(page, '31-canvas-note');
  await page.keyboard.type('Reading corner'); await page.keyboard.press('Escape');
  await btn('Pen').click(); await drag(at(0.2, 0.25), at(0.35, 0.4), 20); await drag(at(0.2, 0.4), at(0.35, 0.25), 20);
  await btn('Select').click(); await page.waitForTimeout(900); await shot(page, '32-canvas');
  await page.reload(); await see('Reading corner'); await btn('Undo').waitFor();
});
await step('mind map', async () => {
  await go('/create'); await btn(/New mind map/).click();
  await sheet().getByLabel('Central topic').fill('A calmer year'); await btn('Create', sheet()).click();
  await see('A calmer year');
  for (const t of ['Sleep', 'Friends', 'Garden']) { await page.locator('[id^=mind-]').first().click(); await page.keyboard.press('Control+Enter'); await page.waitForTimeout(200); await page.keyboard.type(t); await page.keyboard.press('Enter'); await page.waitForTimeout(150); }
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await btn('Tidy').click(); await page.waitForTimeout(900); await shot(page, '33-mindmap'); await see('Garden');
});
await step('moodboard', async () => {
  await go('/create'); await btn(/New moodboard/).click(); await page.waitForTimeout(300); await shot(page, '34-moodboard-new');
  await sheet().getByLabel('Name').fill('Goa trip'); await sheet().getByRole('radio').last().click().catch(() => {});
  await btn('Create', sheet()).click(); await page.getByTestId('surface').waitFor(); await page.waitForTimeout(900); await shot(page, '35-moodboard');
  await go('/create'); await see('Goa trip'); await page.waitForTimeout(500); await shot(page, '36-create');
});
await step('sticker maker', async () => {
  await go('/create/stickers/new'); await page.waitForTimeout(500); await shot(page, '40-maker');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), btn('Photo').click()]);
  await chooser.setFiles(picture); await page.waitForTimeout(900); await shot(page, '41-cut');
  if (await page.getByRole('dialog').count()) await sheet().getByRole('button').last().click();
  await page.waitForTimeout(500);
  await btn('Words').click(); await sheet().getByLabel('Words').fill('Hello'); await btn('Add', sheet()).click();
  await page.waitForTimeout(400); await shot(page, '42-maker');
  await btn('Save sticker').first().click(); await page.waitForTimeout(600); await shot(page, '43-save');
  if (await page.getByRole('dialog').count()) { await sheet().getByLabel('Name').fill('My little book'); await sheet().getByRole('button').last().click(); }
  await page.waitForURL(/create\/stickers$/); await page.waitForTimeout(700);
  expect(await btn(/My little book/).count(), 'the sticker was not saved'); await shot(page, '44-my-stickers', true);
});
await step('shop', async () => {
  await go('/shop'); await btn(/Monsoon Days/).click(); await page.waitForTimeout(400); await shot(page, '45-pack');
  await btn(/Buy|₹89/, sheet()).last().click(); await page.waitForTimeout(400); await shot(page, '46-pay');
  await btn('Decline payment').click(); await page.waitForTimeout(700); await shot(page, '47-declined');
  await go('/shop'); await btn(/Monsoon Days/).click(); await btn(/Buy|₹89/, sheet()).last().click(); await btn('Approve payment').click();
  await page.waitForTimeout(1200); await shot(page, '48-bought');
  await go('/shop'); await page.waitForTimeout(500); await shot(page, '49-shop');
  expect((await page.locator('main').innerText()).match(/Yours|Owned|purchased/i), 'the pack does not show as owned');
  await btn('Restore purchases').click(); await page.waitForTimeout(700);
});
await step('memories', async () => {
  await go('/memories'); await btn('Keep a memory').first().click();
  await sheet().getByLabel('What happened?').fill('Learned to swim'); await sheet().getByLabel('When').fill('2025-12-15');
  await sheet().getByRole('button').last().click(); await see('Learned to swim'); await see('A year ago'); await page.waitForTimeout(400); await shot(page, '50-memories');
  for (const t of ['recap', 'photos', 'voice', 'moods', 'collections']) { await go(`/memories?tab=${t}`); await page.waitForTimeout(500); await shot(page, `51-${t}`, true); }
});
await step('my space', async () => {
  for (const t of ['profile', 'appearance', 'stickers', 'storage', 'notifications', 'privacy']) { await go(`/space/${t}`); await page.waitForTimeout(600); await shot(page, `60-${t}`, true); }
  await go('/space/appearance'); await page.getByRole('radio', { name: 'Dark and elegant' }).click(); await page.waitForTimeout(500);
  await go('/'); await page.waitForTimeout(600); await shot(page, '61-home-dark');
  await go('/calendar'); await page.waitForTimeout(600); await shot(page, '62-calendar-dark');
  await go('/space/appearance'); await page.getByRole('radio', { name: 'Marigold' }).click(); await page.waitForTimeout(500);
});
await step('writing prompts and word count', async () => {
  await go('/diary/new');
  const card = page.getByTestId('prompt-card'); await card.waitFor();
  const first = await card.innerText();
  await btn('Another question', card).click();
  expect((await card.innerText()) !== first, 'another question did not change the question');
  const question = (await card.locator('p').nth(1).innerText()).trim();
  await btn('Write about this', card).click();
  await page.locator('.ink blockquote').getByText(question).waitFor();
  await page.keyboard.type('It was the quiet walk home.');
  await page.getByTestId('word-count').waitFor();
  expect(/\d+ words/.test(await page.getByTestId('word-count').innerText()), 'no word count');
  expect(!(await card.isVisible()), 'the prompt stayed after writing');
  await page.waitForTimeout(400); await shot(page, '80-prompt-written');
  await btn('Done').click(); await see('It was the quiet walk home.');
  await go('/diary/new?prompt=0'); await page.locator('.ink blockquote').waitFor();
  await page.getByLabel('Title').fill('A start'); await page.locator('.ink').click(); await page.keyboard.press('End'); await page.keyboard.type('A start.'); await btn('Done').click(); await see('A start.');
});
await step('print a page', async () => {
  await go('/diary'); await page.getByText('Pottery class').first().click(); await page.waitForTimeout(900);
  await page.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; }; });
  await page.waitForTimeout(1200);
  await page.locator('.bk-slot:not([data-off])', { hasText: 'Made a wonky bowl' }).getByRole('button', { name: 'More' }).click();
  await page.getByRole('menuitem', { name: 'Print or save as PDF' }).click();
  await page.getByTestId('print-sheet').waitFor({ state: 'attached' });
  await page.waitForFunction(() => window.__printed === 1);
  const text = await page.getByTestId('print-sheet').evaluate((el) => el.textContent);
  expect(text.includes('Pottery class') && text.includes('wonky bowl'), 'the printed sheet is missing the page');
  await page.pdf({ path: `${OUT}/81-print.pdf`, format: 'A4' }); // What the browser's print window sends to paper or PDF.
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await page.getByTestId('print-sheet').waitFor({ state: 'detached' });
});
await step('lock with a PIN', async () => {
  await go('/space/privacy');
  await btn('Set a PIN').click();
  await sheet().getByLabel('New PIN', { exact: true }).fill('2468'); await sheet().getByLabel('New PIN again').fill('1357');
  await btn('Save PIN', sheet()).click(); await sheet().getByText('The two PINs are different').waitFor();
  await sheet().getByLabel('New PIN again').fill('2468'); await btn('Save PIN', sheet()).click();
  await btn('Lock now').click();
  await page.getByText('Enter your PIN').waitFor(); await shot(page, '82-locked');
  expect(!(await page.getByText('The long way home').count()), 'a page shows behind the lock');
  await page.getByLabel('PIN').fill('1111'); await btn('Unlock').click(); await page.getByText('That PIN is not right').waitFor();
  await page.getByLabel('PIN').fill('2468'); await btn('Unlock').click(); await page.getByRole('heading', { name: 'Privacy and security' }).waitFor();
  await page.reload(); await page.getByText('Enter your PIN').waitFor();
  await page.getByLabel('PIN').fill('2468'); await btn('Unlock').click();
  await btn('Turn off').click(); await sheet().getByLabel('Current PIN').fill('2468'); await btn('Turn off the lock', sheet()).click();
  await btn('Set a PIN').waitFor();
});
await step('templates, text export and printing a diary', async () => {
  await go('/diary/new');
  await page.getByTestId('templates').getByRole('button', { name: 'Three good things' }).click();
  await page.locator('.ink h3').getByText('I am grateful for').waitFor();
  expect(await page.getByLabel('Title').inputValue() === 'Three good things', 'the template did not set the title');
  await page.keyboard.type('Warm bread');
  expect(!(await page.getByTestId('templates').count()), 'the templates stayed after choosing one');
  await page.waitForTimeout(400); await shot(page, '83-template');
  await btn('Done').click(); await see('Warm bread');
  await go('/space/storage');
  const [file] = await Promise.all([page.waitForEvent('download'), btn('Save pages as text').click()]);
  const text = readFileSync(await file.path(), 'utf8');
  expect(text.includes('The long way home') && text.includes('Warm bread') && text.includes('Mood: Good'), 'the text file is missing pages');
  await go('/diary');
  await page.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; }; });
  await page.getByRole('button', { name: 'Options for My diary' }).click();
  await page.getByRole('menuitem', { name: 'Print or save as PDF' }).click();
  await page.waitForFunction(() => window.__printed === 1, null, { timeout: 15000 });
  const sheetText = await page.getByTestId('print-sheet').evaluate((el) => el.textContent);
  expect(sheetText.includes('kept by') && sheetText.includes('The long way home') && sheetText.includes('Warm bread'), 'the printed diary is missing pages');
  await page.pdf({ path: `${OUT}/84-print-diary.pdf`, format: 'A4' });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await page.getByTestId('print-sheet').waitFor({ state: 'detached' });
  await go('/space/notifications');
  await page.getByRole('switch', { name: 'Remind me', exact: true }).click();
  await page.getByRole('switch', { name: 'Remind me to write' }).click();
  await page.getByLabel('Writing reminder at').waitFor();
  await page.getByRole('switch', { name: 'Remind me', exact: true }).click();
});
await step('focus mode, shortcuts and writing habit', async () => {
  await go('/diary/new');
  await btn('Focus mode').click();
  expect(!(await page.getByRole('toolbar', { name: 'Text style' }).count()), 'the toolbar stayed in focus mode');
  expect(!(await page.getByRole('complementary', { name: 'About this page' }).count()), 'the page details stayed in focus mode');
  await page.getByLabel('Title').fill('Quiet evening'); await page.getByLabel('Diary page').click(); await page.keyboard.type('Only the page and me.');
  await page.waitForTimeout(400); await shot(page, '85-focus');
  await page.keyboard.press('Escape'); await page.getByRole('toolbar', { name: 'Text style' }).waitFor();
  await page.getByLabel('Diary page').click(); await page.keyboard.press('Control+Enter');
  await page.waitForURL((u) => !u.pathname.endsWith('/edit')); await see('Only the page and me.');
  await go('/memories?tab=recap'); await page.getByTestId('habit').waitFor();
  expect(/days you wrote/.test(await page.getByTestId('habit').innerText()), 'no writing habit');
  await page.waitForTimeout(300); await shot(page, '86-habit');
});
if (!demo) await step('second device', async () => {
  await go('/'); await page.getByText('Saved on this PC').first().waitFor({ timeout: 20000 });
  const two = await open(browser, PHONE);
  try {
    await signIn(two.page, email);
    await two.page.getByRole('heading', { name: /Mira/ }).waitFor({ timeout: 15000 });
    await two.page.getByText('Pottery show').first().waitFor({ timeout: 15000 });
    await two.page.waitForTimeout(1500);
    for (const [n, r] of [['home', '/'], ['diary', '/diary'], ['calendar', '/calendar'], ['plan', '/plan'], ['create', '/create'], ['memories', '/memories'], ['shop', '/shop'], ['space', '/space'], ['appearance', '/space/appearance'], ['maker', '/create/stickers/new'], ['notebook', '/create/notebook']]) {
      await two.page.goto(URL + r); await two.page.waitForTimeout(900); await shot(two.page, `70-phone-${n}`);
      const over = await two.page.evaluate(() => document.documentElement.scrollWidth) - PHONE.viewport.width;
      if (over > 0) { failed++; console.log(`      ${r} is ${over}px too wide on a phone`); }
    }
    await two.page.goto(URL + '/diary?view=timeline'); await two.page.getByText('The long way home').first().click(); await two.page.waitForTimeout(800); await shot(two.page, '71-phone-entry');
    await two.page.getByRole('link', { name: 'Edit' }).click(); await two.page.waitForTimeout(900); await shot(two.page, '72-phone-editor');
    await two.page.goto(URL + '/create'); await two.page.getByText('Goa trip').first().click(); await two.page.waitForTimeout(900); await shot(two.page, '73-phone-board');
    await two.page.goto(URL + '/create'); await two.page.getByText('A calmer year').first().click(); await two.page.waitForTimeout(900); await shot(two.page, '74-phone-mindmap');
    await two.page.goto(URL + '/calendar'); await two.page.getByRole('button', { name: /^(Add )?Event/ }).first().click(); await two.page.waitForTimeout(700); await shot(two.page, '75-phone-event');
    if (two.problems.length) { failed++; console.log('      phone errors:', two.problems.join('\n      ')); }
  } catch (e) { await shot(two.page, 'fail-phone'); throw e; } finally { await two.ctx.close(); }
});
await browser.close();
console.log(failed ? `\n${failed} problem(s)` : '\nEverything passed');
process.exit(failed ? 1 : 0);
