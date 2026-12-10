// Donation checks: the cans limits, the drive dates and the review flag.

const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../apps-script/Rules.js');

test('cans: 1 to 50 accepted', () => {
  assert.deepEqual(R.checkCans('1'), { ok: true, cans: 1 });
  assert.deepEqual(R.checkCans(50), { ok: true, cans: 50 });
  assert.deepEqual(R.checkCans(' 20 '), { ok: true, cans: 20 });
});

test('cans: 51 is refused with the "log the rest separately" message', () => {
  const r = R.checkCans(51);
  assert.equal(r.ok, false);
  assert.equal(r.error, 'too_many');
  assert.match(r.message, /Log 50 now and the rest as a second entry/);
});

test('cans: empty, zero, decimals, negatives and text are refused, never guessed', () => {
  assert.equal(R.checkCans('').error, 'empty');
  assert.equal(R.checkCans(undefined).error, 'empty');
  for (const bad of ['0', '2.5', '-3', 'ten', '1e2']) assert.equal(R.checkCans(bad).ok, false, bad);
});

test('drive dates: refused before the start and after the end, open on both edges', () => {
  assert.equal(R.checkOpen('2027-01-18', '2027-01-19', '2027-03-04').error, 'not_started');
  assert.equal(R.checkOpen('2027-01-19', '2027-01-19', '2027-03-04').ok, true);
  assert.equal(R.checkOpen('2027-03-04', '2027-01-19', '2027-03-04').ok, true);
  assert.equal(R.checkOpen('2027-03-05', '2027-01-19', '2027-03-04').error, 'ended');
});

test('flag: 25+ cans, or a third entry within ten minutes', () => {
  const now = 10 * 60000 * 10;
  assert.equal(R.flagReason(24, now, []), '');
  assert.equal(R.flagReason(25, now, []), '25+ cans');
  assert.equal(R.flagReason(2, now, [now - 60000]), '');
  assert.equal(R.flagReason(2, now, [now - 60000, now - 120000]), 'rapid entries');
  assert.equal(R.flagReason(2, now, [now - 11 * 60000, now - 12 * 60000]), '');
});

test('first_email switch: TRUE, FALSE, blank, or a list of ids for testing', () => {
  assert.deepEqual(R.parseFirstEmail(true), { all: true, ids: [] });
  assert.deepEqual(R.parseFirstEmail('TRUE'), { all: true, ids: [] });
  assert.deepEqual(R.parseFirstEmail(false), { all: false, ids: [] });
  assert.deepEqual(R.parseFirstEmail(''), { all: false, ids: [] });
  assert.deepEqual(R.parseFirstEmail(' f012, S045 '), { all: false, ids: ['F012', 'S045'] });
});

test('first email goes once, only to people the switch covers who have an email', () => {
  const p = { id: 'F012', email: 'teacher@example.com', firstEmailed: '' };
  assert.equal(R.shouldFirstEmail(R.parseFirstEmail('F012'), p), true);
  assert.equal(R.shouldFirstEmail(R.parseFirstEmail('F013'), p), false, 'not on the test list');
  assert.equal(R.shouldFirstEmail(R.parseFirstEmail(false), p), false, 'switch off');
  assert.equal(R.shouldFirstEmail(R.parseFirstEmail(true), p), true);
  assert.equal(R.shouldFirstEmail(R.parseFirstEmail(true), { ...p, email: '' }), false, 'no email in the Roster');
  assert.equal(R.shouldFirstEmail(R.parseFirstEmail(true), { ...p, firstEmailed: new Date() }), false, 'already emailed');
});

test('first email: the name, the cans, a leaderboard link and who to contact', () => {
  const m = R.firstEmailMessage('Avery Testwell', 5);
  assert.equal(m.subject, 'One Ton Can Drive: your first donation');
  assert.match(m.body, /^You've logged 5 cans under the name Avery Testwell\./);
  assert.match(m.body, /Wasn't you\? Email the One Ton Club at daonetonclub@gmail\.com\.$/);
  assert.match(R.firstEmailMessage('Avery Testwell', 1).body, /logged 1 can under/);
  // Only two links: the leaderboard and an email to the club. No confirm button.
  const links = [...m.htmlBody.matchAll(/<a href="([^"]+)"/g)].map(x => x[1]);
  assert.equal(links.length, 2);
  assert.equal(links[0], 'https://daonetonclub.github.io/one-ton-can-drive/leaderboard.html');
  assert.match(links[1], /^mailto:daonetonclub@gmail\.com\?/);
  assert.doesNotMatch(m.htmlBody + m.body, /confirm|script\.google/i);
  assert.match(R.firstEmailMessage('<b>x</b>', 2).htmlBody, /&lt;b&gt;x&lt;\/b&gt;/, 'names are escaped');
});

test('email after every donation: first, again, or none (decision 42)', () => {
  const p = { id: 'S001', email: 'a@da.org', firstEmailed: '' };
  const on = R.parseFirstEmail(true);
  assert.equal(R.emailKind(on, p, true), 'first');
  assert.equal(R.emailKind(on, p, false), 'first');
  assert.equal(R.emailKind(on, { ...p, firstEmailed: new Date() }, true), 'again');
  assert.equal(R.emailKind(on, { ...p, firstEmailed: new Date() }, false), '', 'every-donation switch off');
  assert.equal(R.emailKind(R.parseFirstEmail(false), { ...p, firstEmailed: new Date() }, true), '', 'not covered');
  assert.equal(R.emailKind(R.parseFirstEmail('S002'), p, true), '', 'not on the test list');
  assert.equal(R.emailKind(on, { ...p, email: '' }, true), '', 'no email');
  const m = R.firstEmailMessage('Avery Testwell', 6, 'again');
  assert.equal(m.subject, 'One Ton Can Drive: you logged 6 cans');
  assert.match(m.body, /^You just logged 6 cans under the name Avery Testwell\./);
  assert.match(m.htmlBody, /Thanks for your/);
  assert.doesNotMatch(m.htmlBody, /Your first/);
  assert.equal(R.firstEmailMessage('Avery Testwell', 6).subject, 'One Ton Can Drive: your first donation', 'first email unchanged');
});

test('big donations wait for "reviewed" (decision 43)', () => {
  assert.equal(R.countsNow(24, false), true);
  assert.equal(R.countsNow(25, false), false);
  assert.equal(R.countsNow(50, ''), false);
  assert.equal(R.countsNow(25, true), true);
  assert.equal(R.countsNow(3, false), true, 'small ones count even if flagged for rapid entries');
});
