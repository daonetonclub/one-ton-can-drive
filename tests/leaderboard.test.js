// The whole leaderboard, checked against hand-worked answers.
// Every number below was worked out by hand from the data set.

const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../apps-script/Standings.js');

const P = (id, name, grade, advisory, type) => ({ id, name, grade, advisory, type: type || 'student', email: id + '@example.com' });
const roster = [
  P('s01', 'Ann Able', 9, 'Maple'), P('s02', 'Bo Baker', 9, 'Maple'),
  P('s03', 'Cy Carter', 9, 'Birch'), P('s04', 'Di Dunn', 9, 'Birch'),
  P('s05', 'Ed Ellis', 10, 'Cedar'), P('s06', 'Flo Fox', 10, 'Cedar'), P('s07', 'Gus Gray', 10, 'Cedar'),
  P('s13', 'Mo Moss', 10, 'Pine'),
  P('s08', 'Hal Hart', 11, 'Oak'), P('s09', 'Ivy Ives', 11, 'Oak'), P('s14', 'Ned Nash', 11, 'Oak'),
  P('s10', 'Jo Jones', 12, 'Elm'), P('s11', 'Kit King', 12, 'Elm'), P('s12', 'Lu Lane', 12, 'Elm'),
  P('t01', 'Pat Teach', '', '', 'faculty'), P('t02', 'Sam Staff', '', '', 'faculty')
];
const G = (personId, cans, day, source) => ({ personId, cans, day, source: source || 'student', timestamp: 0 });
const donations = [
  G('s01', 10, '2027-01-20'), G('s02', 4, '2027-01-21'), G('s02', 3, '2027-02-02'),
  G('s03', 7, '2027-02-02'), G('s05', 5, '2027-02-02'), G('s06', 4, '2027-01-25'),
  G('s07', 3, '2027-01-26'), G('s08', 3, '2027-01-27'), G('s09', 2, '2027-01-28'),
  G('s14', 2, '2027-01-29'), G('s10', 1, '2027-01-30'), G('s11', 1, '2027-01-30'),
  G('s12', 1, '2027-01-31'),
  G('t01', 12, '2027-01-22', 'faculty'),
  G('', 30, '2027-02-01', 'pool'),
  G('s01', 50, '2027-01-18')            // before the drive: must count nowhere
];
const config = { startDay: '2027-01-19', endDay: '2027-03-04', goalLb: 2000,
                 milestones: [500, 1000, 1500, 2000], poundsPerCan: 1, fullNames: false };
const contests = [
  { name: 'Week 2', startDay: '2027-01-25', endDay: '2027-01-31', scope: 'student', filter: 'all', description: '' },
  { name: 'Nines vs tens', startDay: '2027-02-01', endDay: '2027-02-05', scope: 'grade', filter: '9,10', description: '' },
  { name: 'Later', startDay: '2027-02-10', endDay: '2027-02-20', scope: 'advisory', filter: 'all', description: '' }
];
const TODAY = '2027-02-03';
const lb = S.buildLeaderboard(donations, roster, config, contests, TODAY);
const pairs = (rows, key) => rows.map(r => [r[key || 'name'], r.total, r.rank]);

test('school total, faculty and pool lines (the January 18 donation counts nowhere)', () => {
  assert.equal(lb.totalLb, 58);      // 46 student + 12 faculty
  assert.equal(lb.facultyLb, 12);
  assert.equal(lb.poolLb, 30);       // shown, but never in the total
});

test('grade board', () => {
  assert.deepEqual(pairs(lb.grades), [['9', 24, 1], ['10', 12, 2], ['11', 7, 3], ['12', 3, 4]]);
});

test('advisory board, with ties and "x of y have donated"', () => {
  assert.deepEqual(lb.advisories.map(a => [a.name, a.total, a.rank, a.donors, a.size]), [
    ['Maple', 17, 1, 2, 2], ['Cedar', 12, 2, 3, 3], ['Birch', 7, 3, 1, 2],
    ['Oak', 7, 3, 3, 3], ['Elm', 3, 5, 3, 3], ['Pine', 0, 6, 0, 1]
  ]);
});

test('top students: ties share a place, and all three tied at #10 are shown', () => {
  assert.deepEqual(pairs(lb.topStudents), [
    ['Ann A.', 10, 1], ['Bo B.', 7, 2], ['Cy C.', 7, 2], ['Ed E.', 5, 4], ['Flo F.', 4, 5],
    ['Gus G.', 3, 6], ['Hal H.', 3, 6], ['Ivy I.', 2, 8], ['Ned N.', 2, 8],
    ['Jo J.', 1, 10], ['Kit K.', 1, 10], ['Lu L.', 1, 10]
  ]);
});

test('the public reply lists only students who have logged cans, never the whole roster', () => {
  assert.equal(lb.students.length, 12);
  assert.equal(lb.students.filter(s => s.total === 0).length, 0);
  assert.equal(lb.studentCount, 14, 'the count still includes everyone');
});

test('faculty board is separate and never counts on student boards', () => {
  assert.deepEqual(pairs(lb.faculty), [['Pat T.', 12, 1]]);
  assert.equal(lb.topStudents.find(r => r.id === 't01'), undefined);
});

test('pace line and everyone-brings-five', () => {
  // 1,942 lb left over 30 days (Feb 3 to Mar 4) = 64.7, rounded up.
  // Yesterday (Feb 2): 3 + 7 + 5 = 15.
  assert.deepEqual(lb.pace, { neededPerDay: 65, yesterdayLb: 15, daysLeft: 30, behind: true });
  assert.equal(lb.studentCount, 14);
  assert.equal(lb.perStudent, 143);  // 2,000 / 14, rounded up
});

test('contest boards: running contests count only donations inside their dates', () => {
  const running = lb.contests.filter(c => c.status === 'running');
  assert.deepEqual(running.map(c => c.name), ['Nines vs tens']);
  assert.deepEqual(pairs(running[0].rows), [['9', 10, 1], ['10', 5, 2]]);
  const week2 = S.buildLeaderboard(donations, roster, config, contests, '2027-01-28').contests.find(c => c.name === 'Week 2');
  assert.equal(week2.status, 'running');
  assert.deepEqual(pairs(week2.rows), [
    ['Flo F.', 4, 1], ['Gus G.', 3, 2], ['Hal H.', 3, 2], ['Ivy I.', 2, 4], ['Ned N.', 2, 4],
    ['Jo J.', 1, 6], ['Kit K.', 1, 6], ['Lu L.', 1, 6]
  ]);
});

test('contest status on the day before, the first day, the last day and the day after', () => {
  const statusOn = day => S.buildLeaderboard(donations, roster, config, contests, day).contests.find(c => c.name === 'Week 2').status;
  assert.equal(statusOn('2027-01-24'), 'upcoming');
  assert.equal(statusOn('2027-01-25'), 'running');
  assert.equal(statusOn('2027-01-31'), 'running');
  assert.equal(statusOn('2027-02-01'), 'finished');
});

test('finished contests name their winner; upcoming ones carry their start and prize', () => {
  const withPrize = contests.map(c => c.name === 'Later' ? Object.assign({}, c, { prize: 'Pizza at the game' }) : c);
  const all = S.buildLeaderboard(donations, roster, config, withPrize, TODAY).contests;
  const week2 = all.find(c => c.name === 'Week 2');
  assert.equal(week2.status, 'finished');
  assert.deepEqual(week2.winners.map(w => [w.name, w.lb]), [['Flo F.', 4]]);
  assert.equal(week2.rows, undefined, 'finished contests send only the winner');
  assert.equal(week2.prize, '', 'a blank prize stays blank; the page says "to be announced"');
  const later = all.find(c => c.name === 'Later');
  assert.deepEqual([later.status, later.startDay, later.prize, later.winners, later.rows], ['upcoming', '2027-02-10', 'Pizza at the game', undefined, undefined]);
});

test('a tie for first gives several winners; a contest with no donations has none', () => {
  const tie = { name: 'Tie', startDay: '2027-01-26', endDay: '2027-01-27', scope: 'student', filter: 'all', description: '' };
  const empty = { name: 'Empty', startDay: '2027-02-15', endDay: '2027-02-16', scope: 'advisory', filter: 'all', description: '' };
  const all = S.buildLeaderboard(donations, roster, config, [tie, empty], '2027-03-01').contests;
  assert.deepEqual(all[0].winners.map(w => w.name), ['Gus G.', 'Hal H.']);
  assert.deepEqual(all[1].winners, []);
});

test('name switch off: no full name and no email anywhere in the reply', () => {
  const json = JSON.stringify(lb);
  for (const p of roster) assert.equal(json.includes(p.name), false, p.name);
  assert.doesNotMatch(json, /@/);
});

test('name switch on: full names', () => {
  const on = S.buildLeaderboard(donations, roster, Object.assign({}, config, { fullNames: true }), contests, TODAY);
  assert.equal(on.topStudents[0].name, 'Ann Able');
  assert.doesNotMatch(JSON.stringify(on), /@/);
});

test('pounds per can changes pounds, not ranks', () => {
  const heavy = S.buildLeaderboard(donations, roster, Object.assign({}, config, { poundsPerCan: 0.85 }), contests, TODAY);
  assert.equal(heavy.totalLb, 49);   // 58 x 0.85 = 49.3
  assert.deepEqual(heavy.grades.map(g => g.rank), [1, 2, 3, 4]);
});

test('bins come from the Config cell, one per line, with an optional detail', () => {
  assert.deepEqual(S.parseBins('Library entrance - by the front desk\n\n  Gym lobby  \r\nCafeteria - near the doors - left side\n'), [
    { place: 'Library entrance', detail: 'by the front desk' },
    { place: 'Gym lobby', detail: '' },
    { place: 'Cafeteria', detail: 'near the doors - left side' }
  ]);
  assert.deepEqual(S.parseBins(''), []);
  assert.deepEqual(S.parseLines('Tuna or chicken\n\n  No glass  \r\n'), ['Tuna or chicken', 'No glass']);
  assert.deepEqual(S.parseLines(undefined), []);
  const withBins = S.buildLeaderboard(donations, roster, Object.assign({}, config, { binLocations: 'Gym lobby', foodBank: 'Test Food Bank' }), [], TODAY);
  assert.deepEqual([withBins.bins, withBins.foodBank], [[{ place: 'Gym lobby', detail: '' }], 'Test Food Bank']);
  assert.deepEqual([lb.bins, lb.foodBank], [[], '']);
});

test('a contest whose end date is before its start date is skipped', () => {
  const typo = { name: 'Typo', startDay: '2027-02-10', endDay: '2027-02-01', scope: 'student', filter: 'all', description: '' };
  const ok = { name: 'Fine', startDay: '2027-02-01', endDay: '2027-02-01', scope: 'student', filter: 'all', description: '' };
  const out = S.buildLeaderboard(donations, roster, config, [typo, ok], '2027-02-01').contests;
  assert.deepEqual(out.map(c => [c.name, c.status]), [['Fine', 'running']]);
});

test('the launch date people see falls back to the start date', () => {
  assert.equal(lb.launchDay, '2027-01-19');
  const withLaunch = S.buildLeaderboard(donations, roster, Object.assign({}, config, { launchDay: '2027-01-25' }), [], TODAY);
  assert.equal(withLaunch.launchDay, '2027-01-25');
  assert.equal(withLaunch.startDay, '2027-01-19', 'accepting donations still follows start_date');
});

test('the food bank link is passed on only if it is an https address', () => {
  const ok = S.buildLeaderboard(donations, roster, Object.assign({}, config, { foodBank: 'X', foodBankUrl: 'https://example.org/' }), [], TODAY);
  const bad = S.buildLeaderboard(donations, roster, Object.assign({}, config, { foodBank: 'X', foodBankUrl: 'javascript:alert(1)' }), [], TODAY);
  assert.equal(ok.foodBankUrl, 'https://example.org/');
  assert.equal(bad.foodBankUrl, '');
});

test('"There are N of us" counts students plus faculty and staff', () => {
  const people = [
    { id: 'S1', name: 'A B', grade: 9, advisory: 'X', type: 'student' },
    { id: 'S2', name: 'C D', grade: 9, advisory: 'X', type: 'student' },
    { id: 'S3', name: 'E F', grade: 10, advisory: 'Y', type: 'student' },
    { id: 'F1', name: 'G H', grade: '', advisory: '', type: 'faculty' },
  ];
  const r = S.buildLeaderboard([], people, config, [], TODAY);
  assert.equal(r.studentCount, 3);
  assert.equal(r.peopleCount, 4);
  assert.equal(r.perPerson, Math.ceil(config.goalLb / config.poundsPerCan / 4));
});

test("an advisor's cans count for their advisory and its grade, not in 'N of M have donated' (decision 44)", () => {
  const people = [
    { id: 'S1', name: 'A B', grade: 9, advisory: 'Maple', type: 'student' },
    { id: 'S2', name: 'C D', grade: 9, advisory: 'Maple', type: 'student' },
    { id: 'S3', name: 'E F', grade: 10, advisory: 'Oak', type: 'student' },
    { id: 'F1', name: 'Pat Maple', grade: '', advisory: 'Maple', type: 'faculty' },
    { id: 'F2', name: 'Sam Staff', grade: '', advisory: '', type: 'faculty' },
    { id: 'F3', name: 'Lee Typo', grade: '', advisory: 'Mapel', type: 'faculty' },
  ];
  const d = (id, cans, source) => ({ personId: id, cans, source, day: '2027-01-20', timestamp: 1 });
  const log = [d('S1', 4, 'student'), d('S3', 6, 'student'), d('F1', 5, 'faculty'), d('F2', 9, 'faculty'), d('F3', 7, 'faculty')];
  const adv = S.standings(log, people, 'advisory', '', '', 'all');
  const maple = adv.find(r => r.name === 'Maple');
  assert.equal(maple.total, 9, 'Maple: 4 from a student plus 5 from its advisor');
  assert.equal(maple.donors, 1, 'the advisor is not counted as a donor');
  assert.equal(maple.size, 2);
  assert.equal(adv.find(r => r.name === 'Oak').total, 6);
  const grades = S.standings(log, people, 'grade', '', '', 'all');
  assert.equal(grades.find(r => r.name === '9').total, 9);
  assert.equal(grades.find(r => r.name === '10').total, 6);
  assert.equal(S.standings(log, people, 'grade', '', '', '10').find(r => r.name === '9'), undefined, 'grade filter still applies');
  assert.equal(S.standings(log, people, 'school', '', '', 'all').tonCans, 31, 'every can counted once in the ton');
  const fac = S.standings(log, people, 'faculty', '', '', 'all');
  assert.equal(fac.find(r => r.id === 'F1').total, 5, 'still on the faculty board');
  assert.equal(fac.find(r => r.id === 'F1').advisory, '', 'faculty rows never look like students');
  assert.equal(S.standings(log, people, 'student', '', '', 'all').length, 3, 'never on the student board');
});
