// Registrar export -> Roster rows, checked with made-up people only.

const test = require('node:test');
const assert = require('node:assert/strict');
const { rosterFromRegistrar } = require('../apps-script/Import.js');

const HEADER = ['Preferred Name', 'Last Name', 'Current Grade', 'Advisor', 'Email 1'];
const rows = [
  HEADER,
  ['Zed', 'Young', 'Grade 9', 'Maple, Ann', 'zy@example.com'],
  ['Amy', 'Able', 'Grade 10', 'Oak, Bea', 'aa@example.com'],
  ['  Bo ', ' Ávila ', 'Grade 12', 'Pine, Cy', 'BA@example.com'],
  ['Cal', "O’Hare", 'Grade 11', 'Oak, Dee', 'co@example.com'],
  ['Mary Jo', 'Able', 'Grade 9', 'Maple, Ann', 'mja@example.com'],
  ['', '', '', '', '']
];

test('rows come out in the Roster format, IDs in last-name order', () => {
  const r = rosterFromRegistrar(rows);
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.rows.map(x => [x[0], x[1], x[2]]), [
    ['S001', 'Amy Able', 10], ['S002', 'Mary Jo Able', 9], ['S003', 'Bo Ávila', 12],
    ['S004', "Cal O’Hare", 11], ['S005', 'Zed Young', 9]
  ]);
  assert.deepEqual(r.rows[0].slice(4), ['aa@example.com', 'student', '']);
  assert.equal(r.rows[2][4], 'ba@example.com', 'emails are trimmed and lower-cased');
});

test('advisory is the last name, with an initial only when two advisors share it', () => {
  const r = rosterFromRegistrar(rows);
  const adv = Object.fromEntries(r.rows.map(x => [x[1], x[3]]));
  assert.equal(adv['Zed Young'], 'Maple');
  assert.equal(adv['Bo Ávila'], 'Pine');
  assert.equal(adv['Amy Able'], 'Oak B.');
  assert.equal(adv["Cal O’Hare"], 'Oak D.');
  assert.deepEqual(r.counts, { students: 5, advisories: 4, byGrade: { 9: 2, 10: 1, 11: 1, 12: 1 } });
});

test('the same file always gives the same IDs, whatever its row order', () => {
  const shuffled = [HEADER].concat(rows.slice(1).reverse());
  assert.deepEqual(rosterFromRegistrar(shuffled).rows, rosterFromRegistrar(rows).rows);
});

test('problems are reported by row number only, never names or emails', () => {
  const bad = rosterFromRegistrar([HEADER,
    ['Ann', 'Ames', 'Grade 13', 'Oak, Bea', 'aa@example.com'],
    ['Ben', '', 'Grade 9', '', 'not-an-email'],
    ['Cat', 'Cole', 'Grade 9', 'Oak, Bea', 'AA@example.com']]);
  assert.deepEqual(bad.problems, [
    'Row 2: grade is not 9 to 12',
    'Row 3: missing a name', 'Row 3: missing or odd email', 'Row 3: missing advisor',
    'Row 4: same email as row 2'
  ]);
  for (const p of bad.problems) assert.doesNotMatch(p, /Ann|Ben|Cat|@/);
});

test('a file without the expected columns is refused', () => {
  const r = rosterFromRegistrar([['Name', 'Grade'], ['Ann', '9']]);
  assert.equal(r.rows.length, 0);
  assert.match(r.problems[0], /^Missing column/);
});

const { facultyFromNames } = require('../apps-script/Import.js');

test('faculty: names only, F-IDs in last-name order, no email', () => {
  const r = facultyFromNames([['Name'], ['Pat  Teach'], ['Ann Mary Able'], [''], ['Lee Staff']]);
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.rows, [
    ['F001', 'Ann Mary Able', '', '', '', 'faculty', ''],
    ['F002', 'Lee Staff', '', '', '', 'faculty', ''],
    ['F003', 'Pat Teach', '', '', '', 'faculty', '']
  ]);
  assert.deepEqual(r.counts, { faculty: 3 });
});

test('faculty: one-word names and repeats are problems, by row number only', () => {
  const r = facultyFromNames([['Name'], ['Prince'], ['Lee Staff'], ['lee staff']]);
  assert.deepEqual(r.problems, ['Row 2: needs a first and last name', 'Row 4: same name as row 3']);
  assert.match(facultyFromNames([['Teacher'], ['A B']]).problems[0], /^Missing column/);
});

test('faculty emails: fills blanks by name, never overwrites, reports the rest by name only', () => {
  const { facultyEmailMatches } = require('../apps-script/Import.js');
  const roster = [
    ['S001', 'Ann Student', 9, 'Maple', 'ann@da.org', 'student', ''],
    ['F001', 'Pat Teach', '', '', '', 'faculty', ''],
    ['F002', "Lee O'Staff", '', '', 'keep@da.org', 'faculty', ''],
    ['F003', 'Kim Coach', '', '', '', 'faculty', ''],
    ['F004', 'Sam Nobody', '', '', '', 'faculty', ''],
  ];
  const file = [['name', 'email'], ['pat  teach', 'Pat.Teach@da.org'], ["Lee OStaff", 'new@da.org'],
    ['Kim Coach', 'kim@gmail.com'], ['Ann Student', 'x@da.org'], ['Someone Else', 'se@da.org'], ['', '']];
  const r = facultyEmailMatches(roster, file);
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.updates, [{ index: 1, email: 'pat.teach@da.org' }, { index: 3, email: 'kim@gmail.com' }]);
  assert.deepEqual(r.alreadyHad, ["Lee O'Staff"]);
  assert.deepEqual(r.notOnRoster, ['Ann Student', 'Someone Else']);
  assert.deepEqual(r.notSchool, ['Kim Coach']);
  assert.deepEqual(r.stillBlank, ['Sam Nobody']);
  assert.match(facultyEmailMatches(roster, [['name'], ['Pat Teach']]).problems[0], /email/);
  assert.equal(facultyEmailMatches(roster, [['name', 'email'], ['Pat Teach', 'nope']]).problems.length, 1);
  assert.equal(facultyEmailMatches(roster, [['name', 'email'], ['Pat Teach', 'a@da.org'], ['Pat Teach', 'b@da.org']]).problems.length, 1);
});

test('advisors: matched by last name, initials for shared names, unclear ones left for Ben', () => {
  const { advisorMatches } = require('../apps-script/Import.js');
  const S = (adv) => ['S', 'Kid ' + adv, 9, adv, '', 'student', ''];
  const F = (name, adv) => ['F', name, '', adv || '', '', 'faculty', ''];
  const r = advisorMatches([S('Maple'), S('Smith A.'), S('Smith B.'), S('Oak'), S('Elm'), S('Nobody'), S('de Pine'),
    F('Pat Maple'), F('Ann Smith'), F('Bo Smith'), F('Cy Oak', 'Oak'), F('Jo Elm'), F('Kay Elm'), F('Lu de Pine')]);
  assert.deepEqual(Object.fromEntries(r.updates.map(u => [u.advisory, u.name])),
    { 'Maple': 'Pat Maple', 'Smith A.': 'Ann Smith', 'Smith B.': 'Bo Smith', 'de Pine': 'Lu de Pine' });
  assert.deepEqual(r.already, ['Oak']);
  assert.deepEqual(r.none, ['Nobody']);
  assert.deepEqual(r.unclear, ['Elm (Jo Elm; Kay Elm)']);
  // A plain last name beats a longer one that only ends the same way.
  const r2 = advisorMatches([S('Smith'), F('Dee Smith'), F('Mia Garcia Smith')]);
  assert.deepEqual(r2.updates.map(u => u.name), ['Dee Smith']);
  // Two advisors named Fir: the first initial picks the right one.
  const r3 = advisorMatches([S('Fir A.'), S('Fir M.'), F('Ann Fir'), F('Max Fir')]);
  assert.deepEqual(Object.fromEntries(r3.updates.map(u => [u.advisory, u.name])), { 'Fir A.': 'Ann Fir', 'Fir M.': 'Max Fir' });
  // A plain "Fir" with two faculty named Fir is left for Ben to pick.
  assert.deepEqual(advisorMatches([S('Fir'), F('Ann Fir'), F('Max Fir')]).unclear, ['Fir (Ann Fir; Max Fir)']);
});
