// Turning the registrar's export into Roster rows (Phase 5). Pure: no Sheets
// calls, so tests/import.test.js can check it with made-up rows. Real student
// data never goes into this file or the tests.
//
// Expected columns (any order): Preferred Name, Last Name, Current Grade,
// Advisor ("Last, First") and Email 1.

var REGISTRAR_COLUMNS = { first: 'preferred name', last: 'last name', grade: 'current grade',
                          advisor: 'advisor', email: 'email 1' };

// rows: the import tab's values, header row first.
// Returns { rows: Roster rows, problems: [text], counts: { students, advisories, byGrade } }.
// Problems never include names or emails, only row numbers.
function rosterFromRegistrar(rows) {
  var header = (rows[0] || []).map(function (h) { return String(h).trim().toLowerCase(); });
  var col = {};
  var problems = [];
  Object.keys(REGISTRAR_COLUMNS).forEach(function (k) {
    col[k] = header.indexOf(REGISTRAR_COLUMNS[k]);
    if (col[k] === -1) problems.push('Missing column: ' + REGISTRAR_COLUMNS[k]);
  });
  if (problems.length) return { rows: [], problems: problems, counts: null };

  var people = [];
  var seenEmails = {};
  rows.slice(1).forEach(function (row, i) {
    var line = i + 2;
    var cell = function (k) { return String(row[col[k]] == null ? '' : row[col[k]]).trim(); };
    var first = cell('first'), last = cell('last'), email = cell('email').toLowerCase();
    if (!first && !last && !email) return;                       // blank line
    var grade = Number((cell('grade').match(/\d+/) || [])[0]);
    var advisor = cell('advisor');
    if (!first || !last) problems.push('Row ' + line + ': missing a name');
    if (!/^[^@\s]+@[^@\s]+$/.test(email)) problems.push('Row ' + line + ': missing or odd email');
    else if (seenEmails[email]) problems.push('Row ' + line + ': same email as row ' + seenEmails[email]);
    else seenEmails[email] = line;
    if ([9, 10, 11, 12].indexOf(grade) === -1) problems.push('Row ' + line + ': grade is not 9 to 12');
    if (!advisor) problems.push('Row ' + line + ': missing advisor');
    var parts = advisor.split(',');
    people.push({ first: first, last: last, email: email, grade: grade,
                  advisorLast: parts[0].trim(), advisorFirst: (parts[1] || '').trim(), advisor: advisor });
  });

  // Advisory name: advisor's last name, plus a first initial only when two
  // advisors share that last name (decision 25).
  var advisorsByLast = {};
  people.forEach(function (p) {
    advisorsByLast[p.advisorLast] = advisorsByLast[p.advisorLast] || {};
    advisorsByLast[p.advisorLast][p.advisor] = true;
  });
  var advisoryName = function (p) {
    var shared = Object.keys(advisorsByLast[p.advisorLast]).length > 1;
    return shared && p.advisorFirst ? p.advisorLast + ' ' + p.advisorFirst.charAt(0) + '.' : p.advisorLast;
  };

  // IDs in last-name order, so the same file always gives the same IDs.
  var key = function (s) { return s.toLowerCase(); };
  people.sort(function (a, b) {
    return key(a.last).localeCompare(key(b.last)) || key(a.first).localeCompare(key(b.first)) ||
      a.email.localeCompare(b.email);
  });

  var byGrade = {};
  var advisories = {};
  var out = people.map(function (p, i) {
    var advisory = advisoryName(p);
    byGrade[p.grade] = (byGrade[p.grade] || 0) + 1;
    advisories[advisory] = true;
    return ['S' + String(i + 1).padStart(3, '0'), p.first + ' ' + p.last, p.grade, advisory, p.email, 'student', ''];
  });
  return { rows: out, problems: problems,
           counts: { students: out.length, advisories: Object.keys(advisories).length, byGrade: byGrade } };
}

// Faculty and staff (decision 27): names only, one per row under a "Name"
// header. IDs F001... in last-name order; no grade, advisory or email.
function facultyFromNames(rows) {
  var header = (rows[0] || []).map(function (h) { return String(h).trim().toLowerCase(); });
  var col = header.indexOf('name');
  if (col === -1) return { rows: [], problems: ['Missing column: name'], counts: null };
  var problems = [];
  var seen = {};
  var names = [];
  rows.slice(1).forEach(function (row, i) {
    var name = String(row[col] == null ? '' : row[col]).trim().replace(/\s+/g, ' ');
    if (!name) return;
    if (name.split(' ').length < 2) problems.push('Row ' + (i + 2) + ': needs a first and last name');
    else if (seen[name.toLowerCase()]) problems.push('Row ' + (i + 2) + ': same name as row ' + seen[name.toLowerCase()]);
    else { seen[name.toLowerCase()] = i + 2; names.push(name); }
  });
  var last = function (n) { return n.split(' ').pop().toLowerCase(); };
  names.sort(function (a, b) { return last(a).localeCompare(last(b)) || a.toLowerCase().localeCompare(b.toLowerCase()); });
  return { rows: names.map(function (n, i) { return ['F' + String(i + 1).padStart(3, '0'), n, '', '', '', 'faculty', '']; }),
           problems: problems, counts: { faculty: names.length } };
}

// Faculty emails (for the first-donation email): a file with "name" and
// "email" columns, matched to the Roster's faculty rows by name. Only fills
// blank email cells; never changes an email that is already there. The
// results name people, never their addresses.
function facultyEmailMatches(rosterRows, fileRows) {
  var norm = function (n) { return String(n == null ? '' : n).toLowerCase().replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim(); };
  var header = (fileRows[0] || []).map(function (h) { return String(h).trim().toLowerCase(); });
  var nameCol = header.indexOf('name'), emailCol = header.indexOf('email');
  if (nameCol === -1 || emailCol === -1) return { updates: [], problems: ['The tab needs a "name" and an "email" column in row 1'] };
  var faculty = {};
  rosterRows.forEach(function (row, i) {
    if (String(row[5]).trim().toLowerCase() === 'faculty') faculty[norm(row[1])] = { index: i, name: String(row[1]), email: String(row[4] || '').trim() };
  });
  var r = { updates: [], alreadyHad: [], notOnRoster: [], notSchool: [], problems: [], stillBlank: [] };
  var given = {};
  fileRows.slice(1).forEach(function (row, i) {
    var name = String(row[nameCol] == null ? '' : row[nameCol]).trim(), email = String(row[emailCol] == null ? '' : row[emailCol]).trim().toLowerCase();
    if (!name && !email) return;
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(email)) { r.problems.push('Row ' + (i + 2) + ' (' + name + '): not an email address'); return; }
    var f = faculty[norm(name)];
    if (!f) { r.notOnRoster.push(name); return; }
    if (given[norm(name)]) { r.problems.push('Row ' + (i + 2) + ' (' + name + '): listed twice'); return; }
    given[norm(name)] = true;
    if (!/@da\.org$/.test(email)) r.notSchool.push(f.name);
    if (f.email) { r.alreadyHad.push(f.name); return; }
    r.updates.push({ index: f.index, email: email });
  });
  Object.keys(faculty).forEach(function (k) { if (!faculty[k].email && !given[k]) r.stillBlank.push(faculty[k].name); });
  return r;
}

// Advisors (decision 44): each student advisory is the advisor's last name,
// with a first initial when two advisors share one ("Smith A."). Match each
// advisory to exactly one faculty member; anything unclear is left for Ben.
function advisorMatches(rosterRows) {
  var norm = function (s) { return String(s == null ? '' : s).toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim(); };
  var faculty = [], advisories = {};
  rosterRows.forEach(function (row, i) {
    var type = String(row[5]).trim().toLowerCase();
    if (type === 'faculty') faculty.push({ index: i, name: String(row[1]).trim(), advisory: String(row[3] || '').trim() });
    else if (type === 'student' && String(row[3]).trim()) advisories[String(row[3]).trim()] = true;
  });
  var r = { updates: [], already: [], unclear: [], none: [] };
  Object.keys(advisories).sort().forEach(function (adv) {
    if (faculty.some(function (f) { return f.advisory === adv; })) { r.already.push(adv); return; }
    var m = /^(.*?)\s+([A-Za-z])\.?$/.exec(adv);
    var last = norm(m && m[1].length > 1 ? m[1] : adv), initial = m && m[1].length > 1 ? m[2].toLowerCase() : '';
    var hits = faculty.filter(function (f) {
      var n = norm(f.name), parts = n.split(' ');
      var endsWith = n === last || n.slice(-(last.length + 1)) === ' ' + last;
      return endsWith && (!initial || parts[0].charAt(0) === initial);
    });
    // Prefer a plain last name over a longer one that merely ends the same way
    // ("Smith" over "Garcia Smith").
    if (hits.length > 1) {
      var exact = hits.filter(function (f) { var p = norm(f.name).split(' '); return p.length === 2 || norm(p.slice(1).join(' ')) === last; });
      if (exact.length === 1) hits = exact;
    }
    if (hits.length === 1 && !hits[0].advisory) r.updates.push({ index: hits[0].index, advisory: adv, name: hits[0].name });
    else if (hits.length === 0) r.none.push(adv);
    else r.unclear.push(adv + ' (' + hits.map(function (f) { return f.name + (f.advisory ? ', already ' + f.advisory : ''); }).join('; ') + ')');
  });
  return r;
}

if (typeof module !== 'undefined') {
  module.exports = { rosterFromRegistrar: rosterFromRegistrar, facultyFromNames: facultyFromNames, facultyEmailMatches: facultyEmailMatches,
    advisorMatches: advisorMatches };
}
