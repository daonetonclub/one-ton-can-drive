// Browser tests for the donation page (docs/). The real page runs in headless
// Chrome; the server behind it is pretended here, so no rows reach the Sheet.

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const R = require('../apps-script/Rules.js');

const DOCS = path.join(__dirname, '..', 'docs');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

function day(offset) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

const ROSTER = [
  { id: 'S001', name: 'Avery T.', grade: 9, advisory: 'Maple' },
  { id: 'S002', name: 'Jordan M.', grade: 9, advisory: 'Maple' },
  { id: 'S003', name: 'Riley S.', grade: 9, advisory: 'Birch' },
  { id: 'S005', name: 'Morgan F.', grade: 10, advisory: 'Cedar' },
  { id: 'F001', name: 'Pat T.', grade: '', advisory: '' },
  { id: 'F002', name: 'Lee S.', grade: '', advisory: '' }
];

// The club code built into the QR address in these tests (decision 37).
const CODE = 'TESTCODE';
const typed = () => ROSTER.map(p => Object.assign({ type: p.grade === '' ? 'faculty' : 'student' }, p));

// A pretend server. Each test can change how it answers. It asks for the club
// code and hands out one advisory at a time, like the real one.
function fakeServer(options) {
  const o = Object.assign({ startDay: day(-1), endDay: day(30), failSaves: 0, delay: 0 }, options);
  const state = { saves: [], codes: [] };
  async function handle(route) {
    // The pages send everything as GET addresses (docs/config.js), never a POST body.
    assert.equal(route.request().method(), 'GET');
    const body = Object.fromEntries(new URL(route.request().url()).searchParams);
    if (body.cans !== undefined) body.cans = Number(body.cans);
    let reply;
    const badCode = { ok: false, error: 'code', message: 'Scan the QR code on a One Ton bin to log cans.' };
    state.asked = (state.asked || []).concat(body.action);
    if (body.action === 'groups') reply = R.codeOk(CODE, body.code) ? Object.assign({ ok: true }, R.rosterGroups(typed())) : badCode;
    else if (body.action === 'roster') reply = R.codeOk(CODE, body.code) ? { ok: true, people: R.rosterSlice(typed(), body.grade, body.advisory) } : badCode;
    else if (body.action === 'donate' && !R.codeOk(CODE, body.code)) reply = badCode;
    else if (body.action === 'leaderboard') reply = { ok: true, startDay: o.startDay, endDay: o.endDay, totalLb: 1840, poundsPerCan: 1,
                                                    bins: o.bins || [], foodBank: o.foodBank || '', contests: [] };
    else if (body.action === 'donate') {
      state.saves.push(body);
      if (o.delay) await new Promise(r => setTimeout(r, o.delay));
      if (o.failSaves > 0) { o.failSaves -= 1; return route.abort('failed'); }
      state.codes.push(body.request);
      const person = ROSTER.find(p => p.id === body.person);
      reply = { ok: true, cans: body.cans, poundsPerCan: 1, name: person.name,
                before: { rank: 4, total: 3 }, after: { rank: 2, total: 3 + body.cans }, passed: 2,
                advisory: person.advisory ? { name: person.advisory, rank: 1, total: 12, donors: 2, size: 2 } : null,
                emailed: !!o.emailed, held: Number(body.cans) >= 25 };
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(reply) });
  }
  return { state, handle };
}

let server;
let browser;
let base;

test.before(async () => {
  server = http.createServer((req, res) => {
    const file = path.join(DOCS, req.url.split('?')[0] === '/' ? 'index.html' : decodeURIComponent(req.url.split('?')[0]));
    if (!file.startsWith(DOCS) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'text/plain' });
    // The tests run the site as it works when it's online; one test below
    // checks the offline notice with the real file.
    let body = fs.readFileSync(file);
    if (path.basename(file) === 'config.js') body = global.KEEP_OFFLINE ? String(body).replace('offline: false', 'offline: true') : String(body).replace('offline: true', 'offline: false');
    res.end(body);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = 'http://127.0.0.1:' + server.address().port + '/';
  browser = await chromium.launch();
});

test.after(async () => {
  await browser.close();
  server.close();
});

async function open(options) {
  const fake = fakeServer(options);
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.route('https://script.google.com/**', fake.handle);
  await page.route('https://fonts.googleapis.com/**', r => r.abort());
  await page.route('https://fonts.gstatic.com/**', r => r.abort());
  await page.goto(base + 'donate.html?scan=' + Date.now() + '#c=' + CODE);
  return { page, fake, context };
}

async function pickAvery(page) {
  await page.getByRole('button', { name: /^9/ }).click();
  await page.getByRole('button', { name: 'Maple' }).click();
  await page.getByRole('button', { name: 'Avery T.' }).click();
  await page.locator('#screen-cans').waitFor();
}

const visible = (page, sel) => page.locator(sel).isVisible();

test('grade, advisory, name lead to the cans screen; faculty are not in the student list', async () => {
  const { page, context } = await open();
  await page.locator('#screen-grade').waitFor();
  const grades = await page.locator('#grade-list button').allTextContents();
  assert.deepEqual(grades.map(g => g.replace(/\D+$/, '')), ['9', '10']);
  await pickAvery(page);
  assert.match(await page.locator('#cans-who').textContent(), /Avery T\./);
  await context.close();
});

test('name search narrows the advisory list', async () => {
  const { page, context } = await open();
  await page.getByRole('button', { name: /^9/ }).click();
  await page.getByRole('button', { name: 'Maple' }).click();
  await page.fill('#name-search', 'jor');
  assert.deepEqual(await page.locator('#name-list button').allTextContents(), ['Jordan M.']);
  await context.close();
});

test('cans box: empty is blocked, never logged as 1', async () => {
  const { page, fake, context } = await open();
  await pickAvery(page);
  await page.click('#submit');
  assert.equal(await page.locator('#cans-message').textContent(), 'How many cans?');
  assert.equal(fake.state.saves.length, 0);
  await context.close();
});

test('cans box: typing is never rewritten while typing', async () => {
  const { page, context } = await open();
  await pickAvery(page);
  await page.click('#cans');
  await page.keyboard.type('12');
  assert.equal(await page.inputValue('#cans'), '12');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  assert.equal(await page.inputValue('#cans'), '', 'an emptied box stays empty, not 1');
  await page.keyboard.type('7');
  assert.equal(await page.inputValue('#cans'), '7');
  await context.close();
});

test('cans box: + and − and the quick buttons', async () => {
  const { page, context } = await open();
  await pickAvery(page);
  await page.getByRole('button', { name: '15', exact: true }).click();
  assert.equal(await page.inputValue('#cans'), '15');
  await page.click('[data-action=plus]');
  assert.equal(await page.inputValue('#cans'), '16');
  await page.click('[data-action=minus]');
  await page.click('[data-action=minus]');
  assert.equal(await page.inputValue('#cans'), '14');
  await context.close();
});

test('cans box: 51 is refused with the "log the rest" message', async () => {
  const { page, fake, context } = await open();
  await pickAvery(page);
  await page.fill('#cans', '51');
  await page.click('#submit');
  assert.match(await page.locator('#cans-message').textContent(), /Log 50 now and the rest as a second entry/);
  assert.equal(fake.state.saves.length, 0);
  await context.close();
});

test('20 cans asks "just checking"; "Let me fix it" goes back without saving', async () => {
  const { page, fake, context } = await open();
  await pickAvery(page);
  await page.fill('#cans', '20');
  await page.click('#submit');
  assert.equal(await page.locator('#confirm-text').textContent(), '20 cans, nice. Just checking, is that right?');
  assert.equal(await visible(page, '#submit'), false, 'only Yes and Let me fix it while checking');
  await page.click('[data-action=confirm-fix]');
  assert.equal(await visible(page, '#confirm'), false);
  assert.equal(await visible(page, '#submit'), true);
  assert.equal(fake.state.saves.length, 0);
  await page.fill('#cans', '20');
  await page.click('#submit');
  await page.click('[data-action=confirm-yes]');
  await page.locator('#screen-done').waitFor();
  assert.equal(fake.state.saves.length, 1);
  assert.equal(fake.state.saves[0].cans, 20);
  await context.close();
});

test('a double tap sends exactly one save', async () => {
  const { page, fake, context } = await open({ delay: 400 });
  await pickAvery(page);
  await page.fill('#cans', '5');
  await page.click('#submit');
  await page.click('#submit', { force: true });
  await page.locator('#screen-done').waitFor();
  assert.equal(fake.state.saves.length, 1);
  await context.close();
});

test('a failed save says so, keeps the number, and the retry reuses the same code', async () => {
  const { page, fake, context } = await open({ failSaves: 1 });
  await pickAvery(page);
  await page.fill('#cans', '6');
  await page.click('#submit');
  await page.locator('#cans-message').waitFor();
  assert.equal(await page.locator('#cans-message').textContent(), "That didn't save. Your cans were not counted yet. Try again.");
  assert.equal(await page.inputValue('#cans'), '6');
  await page.click('#submit');
  await page.locator('#screen-done').waitFor();
  assert.equal(fake.state.saves.length, 2);
  assert.equal(fake.state.saves[0].request, fake.state.saves[1].request);
  await context.close();
});

test('done screen shows what the donation did', async () => {
  const { page, context } = await open();
  await pickAvery(page);
  await page.fill('#cans', '4');
  await page.click('#submit');
  await page.locator('#screen-done').waitFor();
  const text = await page.locator('#screen-done').innerText();
  assert.match(text, /4 cans counted for Avery T\. You're already on the leaderboard\./);
  assert.match(text, /Your place/i);
  assert.match(text, /You moved from #4 to #2\./);
  assert.match(text, /You passed 2 people\./);
  assert.match(text, /Maple advisory is #1 with 12 lbs\. 2 of 2 have donated\./);
  await page.click('#report');
  assert.equal(await page.locator('#contact').isVisible(), true);
  assert.equal(await page.locator('#contact-address').textContent(), 'daonetonclub@gmail.com');
  assert.match(await page.getAttribute('#contact-mailto', 'href'), /^mailto:daonetonclub@gmail\.com\?subject=Something/);
  assert.match(await page.getAttribute('#contact-outlook', 'href'), /^https:\/\/outlook\.office\.com\/mail\/deeplink\/compose\?to=/);
  await page.click('[data-action=contact-close]');
  assert.equal(await page.locator('#contact').isVisible(), false);
  await context.close();
});

test('the phone remembers you; "Not you?" starts over', async () => {
  const { page, context } = await open();
  await pickAvery(page);
  await page.fill('#cans', '3');
  await page.click('#submit');
  await page.locator('#screen-done').waitFor();
  await page.goto(base + 'donate.html?scan=' + Date.now() + '#c=' + CODE);           // next time: scan again
  await page.locator('#screen-cans').waitFor();
  assert.match(await page.locator('#cans-who').textContent(), /Avery T\./);
  assert.equal(await visible(page, '#remembered'), true);
  await page.click('[data-action=not-me]');
  await page.locator('#screen-grade').waitFor();
  await page.goto(base + 'donate.html?scan=' + Date.now() + '#c=' + CODE);
  await page.locator('#screen-grade').waitFor();
  await context.close();
});

test('before the start and after the end, the form is replaced', async () => {
  let { page, context } = await open({ startDay: day(2), endDay: day(40) });
  await page.locator('#screen-closed').waitFor();
  assert.match(await page.locator('#closed-title').textContent(), /^The drive starts /);
  assert.equal(await page.locator('#closed-text').textContent(), 'See you then!');
  await context.close();
  ({ page, context } = await open({ startDay: day(-40), endDay: day(-1) }));
  await page.locator('#screen-closed').waitFor();
  assert.equal(await page.locator('#closed-title').textContent(), 'The drive is over. Thank you!');
  assert.equal(await page.locator('#closed-text').textContent(), 'We collected 1840 lb.');
  await context.close();
});

test('the page never shows an email address', async () => {
  const { page, context } = await open();
  for (const screen of ['#screen-grade']) {
    await page.locator(screen).waitFor();
    assert.doesNotMatch(await page.locator('body').innerText(), /@/);
  }
  await pickAvery(page);
  await page.fill('#cans', '2');
  await page.click('#submit');
  await page.locator('#screen-done').waitFor();
  assert.doesNotMatch(await page.locator('body').innerText(), /@/);
  await context.close();
});

// Faculty and staff path

test('faculty link leads to the staff list, with search', async () => {
  const { page, context } = await open();
  await page.locator('#screen-grade').waitFor();
  await page.click('[data-action=staff]');
  await page.locator('#screen-staff').waitFor();
  assert.deepEqual(await page.locator('#staff-list button').allTextContents(), ['Lee S.', 'Pat T.']);
  await page.fill('#staff-search', 'pat');
  assert.deepEqual(await page.locator('#staff-list button').allTextContents(), ['Pat T.']);
  await context.close();
});

test('a staff donation shows the faculty rank and no advisory, and is remembered', async () => {
  const { page, fake, context } = await open();
  await page.locator('#screen-grade').waitFor();
  await page.click('[data-action=staff]');
  await page.getByRole('button', { name: 'Pat T.' }).click();
  assert.equal(await page.locator('#cans-who').textContent(), 'Pat T. · Faculty and staff');
  await page.fill('#cans', '8');
  await page.click('#submit');
  await page.locator('#screen-done').waitFor();
  assert.equal(fake.state.saves[0].person, 'F001');
  const text = await page.locator('#screen-done').innerText();
  assert.match(text, /You moved from #4 to #2 on the faculty board\./);
  assert.doesNotMatch(text, /advisory/);
  await page.goto(base + 'donate.html?scan=' + Date.now() + '#c=' + CODE);
  await page.locator('#screen-cans').waitFor();
  assert.equal(await page.locator('#cans-who').textContent(), 'Pat T. · Faculty and staff');
  await context.close();
});

// Mockup layout (progress bar, grade chip, greeting) and the home page

test('the progress bar and grade chip follow the steps', async () => {
  const { page, context } = await open();
  await page.locator('#screen-grade').waitFor();
  const dots = () => page.locator('#steps .step-dot').evaluateAll(d => d.map(x => x.className.replace('step-dot', '').trim() || '-'));
  assert.deepEqual(await dots(), ['active', '-', '-', '-']);
  assert.equal(await page.locator('#grade-badge').isVisible(), false);
  await page.getByRole('button', { name: /^9/ }).click();
  assert.deepEqual(await dots(), ['done', 'active', '-', '-']);
  assert.equal(await page.locator('#grade-badge').textContent(), 'Grade 9');
  await page.getByRole('button', { name: 'Maple' }).click();
  assert.deepEqual(await dots(), ['done', 'done', 'active', '-']);
  await page.getByRole('button', { name: 'Avery T.' }).click();
  assert.deepEqual(await dots(), ['done', 'done', 'done', 'active']);
  assert.equal(await page.locator('#cans-first').textContent(), 'Avery');
  await page.fill('#cans', '2');
  await page.click('#submit');
  await page.locator('#screen-done').waitFor();
  assert.equal(await page.locator('#flow-head').isVisible(), false, 'no step bar on the done screen');
  await context.close();
});

test('the home page links to donating and the leaderboard, with the drive dates', async () => {
  const fake = fakeServer({ startDay: '2027-01-19', endDay: '2027-03-04' });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.route('https://script.google.com/**', fake.handle);
  await page.route('https://fonts.googleapis.com/**', r => r.abort());
  await page.route('https://fonts.gstatic.com/**', r => r.abort());
  await page.goto(base);
  await page.locator('#eyebrow', { hasText: 'Jan 19' }).waitFor();
  assert.equal(await page.locator('#eyebrow').textContent(), 'Durham Academy · Jan 19 to Mar 4');
  assert.equal(await page.getAttribute('.card-donate', 'href'), 'donate.html');
  assert.equal(await page.getAttribute('.card-leaderboard', 'href'), 'leaderboard.html');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await context.close();
});

test('no donation screen scrolls sideways at phone width', async () => {
  const { page, context } = await open();
  await page.setViewportSize({ width: 360, height: 780 });
  await page.locator('#screen-grade').waitFor();
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  assert.equal(await fits(), true, 'grade');
  await pickAvery(page);
  assert.equal(await fits(), true, 'cans');
  await context.close();
});

// How it works page

async function openHow(options) {
  const fake = fakeServer(options);
  const context = await browser.newContext({ viewport: { width: 360, height: 780 } });
  const page = await context.newPage();
  await page.route('https://script.google.com/**', fake.handle);
  await page.route('https://fonts.googleapis.com/**', r => r.abort());
  await page.route('https://fonts.gstatic.com/**', r => r.abort());
  await page.goto(base + 'how.html');
  return { page, context };
}

test('How it works: four steps, and "coming soon" until bins and the food bank are set', async () => {
  const { page, context } = await openHow();
  assert.deepEqual(await page.locator('.howto-step h4').allTextContents(),
    ['Bring cans to school', 'Scan the QR code', 'Log what you brought', 'Watch the ton fill up']);
  const steps = await page.locator('.howto-step p').allTextContents();
  assert.match(steps[0], /^Canned food only\./);
  assert.doesNotMatch(steps.join(' '), /non-perishable/);
  assert.match(steps[3], /every contest running on the day you log them\.$/);
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.bin-tbd').textContent(), 'Bin locations are coming soon.');
  assert.match(await page.locator('#food-bank').textContent(), /we will post the name here once we do/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await context.close();
});

test('How it works: bins and the food bank from the Sheet', async () => {
  const { page, context } = await openHow({ bins: [{ place: 'Library entrance', detail: 'by the front desk' }, { place: 'Gym lobby', detail: '' }],
                                            foodBank: 'Test Food Bank' });
  await page.locator('.bin-row').first().waitFor();
  assert.deepEqual(await page.locator('.bin-row .place').allTextContents(), ['Library entrance', 'Gym lobby']);
  assert.deepEqual(await page.locator('.bin-row .detail').allTextContents(), ['by the front desk']);
  assert.equal(await page.locator('#food-bank').textContent(), 'Where it goes: every can goes to Test Food Bank, which gets food to families in our area.');
  await context.close();
});

test('every page links to How it works, and the home page says "New here?"', async () => {
  for (const file of ['index.html', 'donate.html', 'leaderboard.html', 'how.html']) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.route('https://script.google.com/**', r => r.abort());
    await page.goto(base + file);
    assert.equal(await page.locator('.site-nav a[href="how.html"]').count(), 1, file);
    if (file === 'index.html') assert.equal(await page.locator('.howto-link').getAttribute('href'), 'how.html');
    await context.close();
  }
});

test('a garbled reply to a save says "try again", and the retry reuses the same code', async () => {
  const { page, fake, context } = await open();
  let first = true;
  await page.route('https://script.google.com/**', async route => {
    const q = Object.fromEntries(new URL(route.request().url()).searchParams);
    if (q.action === 'donate' && first) {
      first = false;
      fake.state.saves.push(q);
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'bad_request', message: 'Unknown action.' }) });
    }
    return fake.handle(route);
  });
  await pickAvery(page);
  await page.fill('#cans', '2');
  await page.click('#submit');
  await page.locator('#cans-message').waitFor();
  assert.equal(await page.locator('#cans-message').textContent(), "That didn't save. Your cans were not counted yet. Try again.");
  await page.click('#submit');
  await page.locator('#screen-done').waitFor();
  assert.equal(fake.state.saves.length, 2);
  assert.equal(fake.state.saves[0].request, fake.state.saves[1].request, 'same one-time code, so no second row');
  await context.close();
});

test('done screen wording for a single can', async () => {
  const { page, context } = await open();
  await pickAvery(page);
  await page.click('.cans-helper button >> text="1"');
  await page.click('#submit');
  await page.locator('#screen-done').waitFor();
  assert.equal(await page.locator('#done-summary').textContent(), "1 can counted for Avery T. You're already on the leaderboard.");
  await context.close();
});

test('a spinner shows while names load and while a save is in progress', async () => {
  const { page, fake, context } = await open({ delay: 800 });
  await pickAvery(page);
  await page.fill('#cans', '3');
  await page.click('#submit');
  await page.locator('#submit .spinner').waitFor();
  assert.equal(await page.locator('#submit').textContent(), ' Counting your cans…');
  assert.equal(await page.locator('#submit').isDisabled(), true);
  await page.locator('#screen-done').waitFor();
  assert.equal(fake.state.saves.length, 1);
  await context.close();
  const c2 = await browser.newContext();
  const p2 = await c2.newPage();
  await p2.route('https://script.google.com/**', () => {});   // never answers
  await p2.goto(base + 'donate.html#c=' + CODE);
  assert.equal(await p2.locator('#screen-loading .spinner').isVisible(), true);
  await c2.close();
});

test('typing letters says "whole number", not "How many cans?"', async () => {
  const { page, fake, context } = await open();
  await pickAvery(page);
  await page.fill('#cans', 'abc');
  await page.click('#submit');
  assert.equal(await page.locator('#cans-message').textContent(), 'Please enter a whole number of cans.');
  assert.equal(fake.state.saves.length, 0);
  await context.close();
});

test('tapping Yes on "Just checking" shows the spinner right away', async () => {
  const { page, context } = await open({ delay: 800 });
  await pickAvery(page);
  await page.fill('#cans', '22');
  await page.click('#submit');
  await page.click('[data-action=confirm-yes]');
  assert.equal(await page.locator('#confirm').isVisible(), false);
  await page.locator('#submit .spinner').waitFor();
  await page.locator('#screen-done').waitFor();
  await context.close();
});

test('"Not on the list?" offers Copy and Open in Outlook', async () => {
  const { page, context } = await open();
  await page.getByRole('button', { name: /^9/ }).click();
  await page.getByRole('button', { name: 'Maple' }).click();
  await page.locator('#screen-name .not-listed').click();
  assert.equal(await page.locator('#contact').isVisible(), true);
  assert.match(await page.getAttribute('#contact-mailto', 'href'), /subject=I'm%20not%20on%20the%20One%20Ton%20list|subject=I%27m%20not/);
  await context.close();
});

test('the I teach here button is a white card like the grade buttons', async () => {
  const fake = fakeServer();
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.route('https://script.google.com/**', async route => {
    const q = Object.fromEntries(new URL(route.request().url()).searchParams);
    return fake.handle(route);
  });
  await page.goto(base + 'donate.html?scan=' + Date.now() + '#c=' + CODE);
  await page.locator('#screen-grade').waitFor();
  const style = await page.locator('.faculty-link').evaluate(e => [getComputedStyle(e).backgroundColor, getComputedStyle(e).borderTopStyle]);
  assert.deepEqual(style, ['rgb(255, 255, 255)', 'solid']);
  await context.close();
});

test('every page has the can icon', async () => {
  for (const file of ['index.html', 'donate.html', 'leaderboard.html', 'how.html']) {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.route('https://script.google.com/**', r => r.abort());
    await page.goto(base + file);
    assert.match(await page.getAttribute('link[rel=icon]', 'href'), /^favicon\.svg/, file);
    await context.close();
  }
  assert.ok(fs.existsSync(path.join(DOCS, 'favicon.svg')) && fs.existsSync(path.join(DOCS, 'apple-touch-icon.png')));
});

test('the home page shows the announced launch date, not the practice start', async () => {
  const fake = fakeServer({ startDay: '2026-11-07', endDay: '2027-03-04' });
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.route('https://script.google.com/**', async route => {
    const q = Object.fromEntries(new URL(route.request().url()).searchParams);
    if (q.action === 'leaderboard') return route.fulfill({ contentType: 'application/json',
      body: JSON.stringify({ ok: true, startDay: '2026-11-07', launchDay: '2027-01-19', endDay: '2027-03-04', contests: [] }) });
    return fake.handle(route);
  });
  await page.goto(base);
  await page.locator('#eyebrow', { hasText: 'Jan 19' }).waitFor();
  assert.equal(await page.locator('#eyebrow').textContent(), 'Durham Academy · Jan 19 to Mar 4');
  await context.close();
});

test('How it works remembers the bins and food bank, so they show at once next time', async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  let hang = false;
  await page.route('https://script.google.com/**', route => {
    if (hang) return;                         // the server never answers on the second visit
    return route.fulfill({ contentType: 'application/json',
      body: JSON.stringify({ ok: true, foodBank: 'Test Food Bank', bins: [{ place: 'Gym lobby', detail: '' }], contests: [] }) });
  });
  await page.goto(base + 'how.html');
  await page.locator('.bin-row').first().waitFor();
  hang = true;
  await page.goto(base + 'how.html');
  assert.deepEqual(await page.locator('.bin-row .place').allTextContents(), ['Gym lobby']);
  assert.match(await page.locator('#food-bank').textContent(), /Test Food Bank/);
  assert.equal(await page.locator('#bin-list').evaluate(e => e.classList.contains('pending')), false, 'shown, not faded out');
  await context.close();
});

test('How it works on a first visit: no "coming soon" flash before the answer', async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  let answer;
  await page.route('https://script.google.com/**', route => { answer = route; });
  await page.goto(base + 'how.html');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#bin-list').evaluate(e => e.classList.contains('pending')), true, 'hidden while waiting');
  await answer.fulfill({ contentType: 'application/json',
    body: JSON.stringify({ ok: true, foodBank: 'Test Food Bank', bins: [{ place: 'Gym lobby', detail: '' }], contests: [] }) });
  await page.locator('#bin-list:not(.pending) .bin-row').waitFor();
  await context.close();
});

test('How it works: the most wanted cans come from the Sheet, and hide when blank', async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.route('https://script.google.com/**', route => route.fulfill({ contentType: 'application/json',
    body: JSON.stringify({ ok: true, foodBank: 'Test Food Bank', bins: [], wantedCans: ['Tuna or chicken', 'No glass', 'Please skip: expired cans'], contests: [] }) }));
  await page.goto(base + 'how.html');
  await page.locator('#wanted-list li').first().waitFor();
  assert.equal(await page.locator('#wanted-intro').textContent(), 'All cans are welcome. These help Test Food Bank the most:');
  assert.deepEqual(await page.locator('#wanted-list li').allTextContents(), ['Tuna or chicken', 'No glass', 'Please skip: expired cans']);
  assert.deepEqual(await page.locator('#wanted-list li.skip').allTextContents(), ['No glass', 'Please skip: expired cans'], 'skip lines look different');
  await context.close();
  const { page: p2, context: c2 } = await openHow();
  await p2.waitForTimeout(300);
  assert.equal(await p2.locator('#wanted').isVisible(), false);
  await c2.close();
});

test('How it works mentions gift cards for prizes', async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.route('https://script.google.com/**', r => r.abort());
  await page.goto(base + 'how.html');
  assert.equal(await page.locator('.box-note.gift').innerText().then(t => t.replace(/\s+/g, ' ').trim()),
    '🎁 Want to help with prizes? We welcome gift card donations. Give them to Profe Soletro, or email the One Ton Club at daonetonclub@gmail.com.');
  await context.close();
});

test('the food bank name links to its website when the Sheet has one', async () => {
  const fake = fakeServer({ foodBank: 'Test Food Bank' });
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.route('https://script.google.com/**', async route => {
    const q = Object.fromEntries(new URL(route.request().url()).searchParams);
    if (q.action === 'leaderboard') return route.fulfill({ contentType: 'application/json',
      body: JSON.stringify({ ok: true, foodBank: 'Test Food Bank', foodBankUrl: 'https://example.org/', bins: [], contests: [] }) });
    return fake.handle(route);
  });
  await page.goto(base + 'how.html');
  await page.locator('#food-bank a').waitFor();
  assert.equal(await page.locator('#food-bank a').textContent(), 'Test Food Bank');
  assert.equal(await page.getAttribute('#food-bank a', 'href'), 'https://example.org/');
  await context.close();
});

test('a teacher logging cans sees a Faculty chip', async () => {
  const { page, context } = await open();
  await page.locator('#screen-grade').waitFor();
  await page.click('[data-action=staff]');
  assert.equal(await page.locator('#grade-badge').textContent(), 'Faculty');
  await page.getByRole('button', { name: 'Pat T.' }).click();
  assert.equal(await page.locator('#grade-badge').textContent(), 'Faculty');
  await context.close();
});

test('the home page remembers the dates, so they show at once next time', async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  let answered = false;
  await page.route('https://script.google.com/**', async route => {
    if (answered) return;   // second visit: the server never answers
    answered = true;
    route.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, launchDay: '2027-01-19', startDay: '2026-11-07', endDay: '2027-03-04', contests: [] }) });
  });
  await page.goto(base);
  await page.locator('#eyebrow', { hasText: 'Jan 19' }).waitFor();
  await page.reload();
  assert.equal(await page.locator('#eyebrow').textContent(), 'Durham Academy · Jan 19 to Mar 4');
  assert.equal(await page.locator('#eyebrow').evaluate(e => e.classList.contains('pending')), false);
  assert.equal(await page.locator('#tagline').textContent(), 'One school. One goal. One ton of cans.');
  const bg = await page.locator('.howto-link').evaluate(e => getComputedStyle(e).backgroundColor);
  assert.equal(bg, 'rgb(255, 255, 255)');
  await context.close();
});

test('home mini tracker: pounds, bar, countdown before launch; opens the leaderboard', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const later = new Date(); later.setDate(later.getDate() + 10);
  const launch = later.getFullYear() + '-' + String(later.getMonth() + 1).padStart(2, '0') + '-' + String(later.getDate()).padStart(2, '0');
  await page.route('https://script.google.com/**', r => r.fulfill({ contentType: 'application/json',
    body: JSON.stringify({ ok: true, startDay: '2026-11-07', launchDay: launch, endDay: '2027-03-04', totalLb: 1240, goalLb: 2000,
                           milestones: [500, 1000, 1500, 2000], contests: [] }) }));
  await page.goto(base);
  await page.locator('#mini:not([hidden])').waitFor();
  assert.equal(await page.locator('#mini-figures').textContent(), '1,240 lbs of 2,000 lbs');
  assert.match(await page.locator('#mini-pct').textContent(), /^Starts [A-Z][a-z]{2} \d{1,2} · 10 days to go$/);
  assert.equal(await page.locator('#mini-marks .ton-tick').count(), 4);
  assert.equal(await page.getAttribute('#mini', 'href'), 'leaderboard.html');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  await context.close();
});

test('done screen mentions the school email only when the first email was sent', async () => {
  let { page, context } = await open();
  await pickAvery(page);
  await page.fill('#cans', '2');
  await page.click('#submit');
  await page.locator('#screen-done').waitFor();
  assert.equal(await page.locator('#done-email').isVisible(), false);
  await context.close();
  const fake = fakeServer({ emailed: true });
  const ctx2 = await browser.newContext();
  const p2 = await ctx2.newPage();
  await p2.route('https://script.google.com/**', fake.handle);
  await p2.goto(base + 'donate.html#c=' + CODE);
  await pickAvery(p2);
  await p2.fill('#cans', '2');
  await p2.click('#submit');
  await p2.locator('#screen-done').waitFor();
  assert.equal(await p2.locator('#done-email').textContent(), 'We also sent a short note to your school email.');
  await ctx2.close();
});

test('without the club code, the donation page asks you to scan a bin and gets no names', async () => {
  const fake = fakeServer();
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.route('https://script.google.com/**', fake.handle);
  await page.goto(base + 'donate.html');
  await page.locator('#screen-closed').waitFor();
  assert.equal(await page.locator('#closed-title').textContent(), 'Scan the QR code on a One Ton bin.');
  assert.equal((fake.state.asked || []).filter(a => a === 'roster' || a === 'groups').length, 0, 'asks for no names');
  await context.close();
});

test('a wrong club code is forgotten and you are asked to scan a bin', async () => {
  const fake = fakeServer();
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.route('https://script.google.com/**', fake.handle);
  await page.goto(base + 'donate.html#c=WRONG');
  await page.locator('#screen-closed').waitFor();
  assert.equal(await page.locator('#closed-title').textContent(), 'Scan the QR code on a One Ton bin.');
  assert.equal(await page.evaluate(() => localStorage.getItem('oneTon.code')), null);
  await context.close();
});

test('the code leaves the address bar, and logging cans needs a fresh scan every visit', async () => {
  const { page, context } = await open();
  await pickAvery(page);
  assert.equal(new URL(page.url()).hash, '', 'not left in the address bar');
  assert.equal(await page.evaluate(() => localStorage.getItem('oneTon.code')), CODE, 'kept for Find me');
  await page.fill('#cans', '2');
  await page.click('#submit');
  await page.locator('#screen-done').waitFor();
  await page.click('[data-action=log-more]');                 // "Log more cans" still works this visit
  await page.locator('#screen-cans').waitFor();
  await page.goto(base + 'donate.html');                     // later, e.g. from home: no scan
  await page.locator('#screen-closed').waitFor();
  assert.match(await page.locator('#screen-closed').innerText(), /Scan the QR code on a One Ton bin/);
  await page.reload();                                       // reloading doesn't unlock it either
  await page.locator('#screen-closed').waitFor();
  await page.goto(base + 'donate.html?scan=' + Date.now() + '#c=' + CODE);           // scanning at a bin: straight to cans
  await page.locator('#screen-cans').waitFor();
  assert.match(await page.locator('#cans-who').textContent(), /Avery T\./);
  await context.close();
});

test('names come one advisory at a time, never the whole roster', async () => {
  const { page, fake, context } = await open();
  await pickAvery(page);
  assert.equal(fake.state.asked.filter(a => a === 'roster').length, 1);
  await context.close();
  const lists = [R.rosterSlice(typed(), 9, 'Maple'), R.rosterSlice(typed(), '', 'faculty'), R.rosterSlice(typed(), 9, '')];
  assert.deepEqual(lists.map(l => l.map(p => p.id)), [['S001', 'S002'], ['F002', 'F001'], []]);
  assert.equal(R.codeOk('', ''), false, 'a blank code in Config never opens the list');
  assert.deepEqual(R.rosterGroups(typed()).groups, [{ grade: 9, advisory: 'Birch' }, { grade: 9, advisory: 'Maple' }, { grade: 10, advisory: 'Cedar' }]);
});

test('while the site is offline, every page shows only the notice and asks the server for nothing', async () => {
  global.KEEP_OFFLINE = true;
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    let asked = 0;
    await page.route('https://script.google.com/**', r => { asked += 1; return r.abort(); });
    for (const file of ['index.html', 'donate.html', 'leaderboard.html', 'how.html']) {
      await page.goto(base + file);
      await page.locator('.offline-notice').waitFor();
      assert.match(await page.locator('.offline-notice').innerText(), /offline for a few days/, file);
      assert.equal(await page.locator('main > :not(.offline-notice)').evaluateAll(els => els.filter(e => e.offsetParent).length), 0, file);
    }
    assert.equal(asked, 0);
    await context.close();
  } finally {
    global.KEEP_OFFLINE = false;
  }
});

test('confetti bursts on "You\'re in." and is cleaned up; none with reduced motion', async () => {
  let { page, context } = await open();
  await pickAvery(page);
  await page.fill('#cans', '2');
  await page.click('#submit');
  await page.locator('#screen-done').waitFor();
  assert.equal(await page.locator('canvas.confetti').count(), 1);
  await page.waitForTimeout(3200);
  assert.equal(await page.locator('canvas.confetti').count(), 0);
  await context.close();
  const fake = fakeServer();
  const ctx2 = await browser.newContext({ reducedMotion: 'reduce' });
  const p2 = await ctx2.newPage();
  await p2.route('https://script.google.com/**', fake.handle);
  await p2.goto(base + 'donate.html#c=' + CODE);
  await pickAvery(p2);
  await p2.fill('#cans', '2');
  await p2.click('#submit');
  await p2.locator('#screen-done').waitFor();
  assert.equal(await p2.locator('canvas.confetti').count(), 0);
  await ctx2.close();
});

test('a big donation (25+) says it counts once the club checks it, with no rank change (decision 43)', async () => {
  const { page, context } = await open();
  await pickAvery(page);
  await page.fill('#cans', '30');
  await page.click('#submit');
  await page.click('[data-action=confirm-yes]');
  await page.locator('#screen-done').waitFor();
  assert.equal(await page.locator('#done-summary').textContent(),
    "30 cans logged for Avery T. They'll count on the leaderboard once the club checks them.");
  const facts = await page.locator('#done-facts').innerText();
  assert.match(facts, /checked by the club first/);
  assert.doesNotMatch(facts, /moved|passed|advisory is/);
  await context.close();
});
