// The web address the website talks to:
//   groups       -> getGroups(code): grades and advisories, no names
//   roster       -> getRoster(code, grade, advisory): one advisory, or the faculty list
//   leaderboard  -> getLeaderboard()
//   donate       -> submitDonation(personId, cans, requestId)
//   person       -> getPerson(personId), for Find me
// The browser sends POST bodies as text/plain and they are parsed here, because
// POSTing JSON to an Apps Script web app fails on CORS. GET works too, so a
// donation can be tested from a plain link.

var CACHE_KEY = 'leaderboard';
var CACHE_SECONDS = 300;
var REQUEST_SECONDS = 600;  // how long a one-time save code is remembered

function doGet(e) {
  return respond(route(e && e.parameter ? e.parameter : {}));
}

function doPost(e) {
  var body = {};
  try {
    body = JSON.parse(e && e.postData ? e.postData.contents : '{}');
  } catch (err) {
    return respond({ ok: false, error: 'bad_request', message: 'Could not read the request.' });
  }
  return respond(route(body));
}

function route(params) {
  try {
    // Offline unless Config site_offline is set to FALSE (decision 35): the
    // school asked for the site to be taken down until names are private.
    var offline = readConfigValue('site_offline');
    if (!(offline === false || String(offline).toUpperCase() === 'FALSE')) {
      return { ok: false, error: 'offline', message: 'The site is offline for a few days.' };
    }
    switch (params.action) {
      case 'groups': return getGroups(params.code);
      case 'roster': return getRoster(params.code, params.grade, params.advisory);
      case 'leaderboard': return getLeaderboard();
      case 'donate':
        if (!codeOk(readConfig().accessCode, params.code)) return BAD_CODE;
        return submitDonation(params.person, params.cans, params.request);
      case 'person': return getPerson(params.person, params.code);
      case 'search': return searchPeople(params.code, params.q);
      default: return { ok: false, error: 'bad_request', message: 'Unknown action.' };
    }
  } catch (err) {
    console.error(err);
    return { ok: false, error: 'server', message: 'Something went wrong. Try again.' };
  }
}

function respond(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

// Roster for the name picker: id, name, grade and advisory only. No emails,
// ever. Names follow the full-names switch.
var BAD_CODE = { ok: false, error: 'code', message: 'Scan the QR code on a One Ton bin to log cans.' };

// The grade and advisory buttons (no names). Needs the club code.
function getGroups(code) {
  if (!codeOk(readConfig().accessCode, code)) return BAD_CODE;
  var g = rosterGroups(readRoster());
  return { ok: true, groups: g.groups, faculty: g.faculty };
}

// One advisory's names, or the faculty list (advisory=faculty), with the
// club code. Full names here, so two people with the same first name and
// last initial can tell themselves apart. Never emails, never everyone.
function getRoster(code, grade, advisory) {
  if (!codeOk(readConfig().accessCode, code)) return BAD_CODE;
  return { ok: true, people: rosterSlice(readRoster(), grade, String(advisory || '')) };
}

// Find me: one person's ranks, history and move-up line. No emails.
function getPerson(personId, code) {
  var config = readConfig();
  var report = personReport(readDonations(), readRoster(), config, String(personId || '').trim());
  // Without the club code, only people who have logged cans can be looked
  // up, so stepping through ids can't list the roster. With it (a phone
  // that scanned a bin), anyone can be, so students can find themselves
  // before donating (decision 37).
  if (!report || (!(report.totalCans > 0) && !codeOk(config.accessCode, code))) {
    return { ok: false, error: 'unknown_person', message: 'We could not find that name.' };
  }
  return report;
}

// Find me search across everyone, only with the club code.
function searchPeople(code, query) {
  if (!codeOk(readConfig().accessCode, code)) return BAD_CODE;
  return { ok: true, people: searchRoster(readRoster(), query) };
}

// Where a person and their advisory stand, for the success screen.
function snapshot(donations, roster, person, config) {
  var scope = person.type === 'faculty' ? 'faculty' : 'student';
  var board = standings(donations, roster, scope, config.startDay, config.endDay, 'all');
  var me = findRow(board, 'id', person.id);
  var advisory = null;
  if (person.type === 'student' || person.advisory) {
    var advisories = standings(donations, roster, 'advisory', config.startDay, config.endDay, 'all');
    advisory = findRow(advisories, 'name', person.advisory);
  }
  return { board: board, me: me, advisory: advisory };
}

// requestId is a one-time code the page makes for each save. If the same code
// arrives again (a retry after a dropped connection), nothing new is written
// and the first answer is sent back, so the cans are never logged twice.
function submitDonation(personId, cansValue, requestId) {
  var config = readConfig();
  var open = checkOpen(dayKey(new Date()), config.startDay, config.endDay);
  if (!open.ok) return open;

  var check = checkCans(cansValue);
  if (!check.ok) return check;

  var roster = readRoster();
  var person = findRow(roster, 'id', String(personId || '').trim());
  if (!person || (person.type !== 'student' && person.type !== 'faculty')) {
    return { ok: false, error: 'unknown_person', message: 'We could not find that name. Pick it from the list again.' };
  }

  // The flag looks at this person's recent entries. It is a soft check, so it
  // is read before the lock.
  var now = new Date();
  var recent = readDonations(true)
    .filter(function (d) { return d.personId === person.id; })
    .map(function (d) { return d.timestamp; });
  var flag = flagReason(check.cans, now.getTime(), recent);

  // Only the write is locked, so a crowd at an assembly moves through quickly.
  var cache = CacheService.getScriptCache();
  var requestKey = /^[A-Za-z0-9-]{8,64}$/.test(String(requestId || '')) ? 'request:' + requestId : '';
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) {
    return { ok: false, error: 'busy', message: "That didn't save. Your cans were not counted yet. Try again." };
  }
  try {
    var seen = requestKey ? cache.get(requestKey) : null;
    if (seen) return seen === 'saved' ? { ok: true, cans: check.cans, duplicate: true } : JSON.parse(seen);
    var sheet = tab(TAB.donations);
    var row = nextDonationRow(sheet);
    sheet.getRange(row, 1, 1, DONATION_COLUMNS.length)
      .setValues([[now, person.id, person.name, check.cans, person.type, '', flag, false]]);
    reviewedCheckboxes(sheet, row, 1);
    SpreadsheetApp.flush();
    if (requestKey) cache.put(requestKey, 'saved', REQUEST_SECONDS);
  } finally {
    lock.releaseLock();
  }
  cache.remove(CACHE_KEY);

  // "After" is the log as it now stands. "Before" is exactly that log without
  // this donation, so the two numbers always compare the same moment.
  var held = !countsNow(check.cans, false);
  var afterLog = readDonations();
  var mine = -1;
  afterLog.forEach(function (d, i) {
    if (held || d.personId !== person.id || d.cans !== check.cans) return;
    if (mine === -1 || Math.abs(d.timestamp - now.getTime()) < Math.abs(afterLog[mine].timestamp - now.getTime())) mine = i;
  });
  var beforeLog = afterLog.filter(function (d, i) { return i !== mine; });
  var before = snapshot(beforeLog, roster, person, config);
  var after = snapshot(afterLog, roster, person, config);

  var result = {
    ok: true,
    cans: check.cans,
    held: held,
    poundsPerCan: config.poundsPerCan,
    name: displayName(person.name, config.fullNames),
    before: { rank: before.me.rank, total: before.me.total },
    after: { rank: after.me.rank, total: after.me.total },
    passed: countPassed(before.board, after.board, person.id),
    advisory: after.advisory
      ? { name: after.advisory.name, rank: after.advisory.rank, total: after.advisory.total,
          donors: after.advisory.donors, size: after.advisory.size }
      : null
  };
  result.emailed = sendDonationEmail(person, check.cans, config);
  if (requestKey) cache.put(requestKey, JSON.stringify(result), REQUEST_SECONDS);
  return result;
}

// The one-time first-donation email. first_emailed is set under the lock
// before sending, so two saves at the same moment can't send it twice. If
// Gmail refuses, the cell is cleared again so the next donation tries again.
function sendDonationEmail(person, cans, config) {
  var kind = emailKind(config.firstEmail, person, config.emailEvery);
  if (!kind) return false;
  // Gmail's daily limit: when it's used up, skip quietly. The cans still
  // count, and a first email stays owed, so it goes with their next donation.
  try { if (MailApp.getRemainingDailyQuota() < 1) return false; } catch (e) { return false; }
  if (kind === 'again') {
    try {
      var again = firstEmailMessage(person.name, cans, 'again');
      MailApp.sendEmail({ to: person.email, subject: again.subject, body: again.body, htmlBody: again.htmlBody, name: 'One Ton Club' });
      return true;
    } catch (e) { return false; }
  }
  var sheet = tab(TAB.roster);
  var cell = sheet.getRange(person.row, ROSTER_COLUMNS.indexOf('first_emailed') + 1);
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return false;
  try {
    // The row must still be this person, and still not emailed.
    if (String(sheet.getRange(person.row, 1).getValue()).trim() !== person.id || cell.getValue() !== '') return false;
    cell.setValue(new Date());
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  try {
    var message = firstEmailMessage(person.name, cans, 'first');
    MailApp.sendEmail({ to: person.email, subject: message.subject, body: message.body, htmlBody: message.htmlBody, name: 'One Ton Club' });
    return true;
  } catch (e) {
    cell.setValue('');
    return false;
  }
}

// Run once from the Apps Script editor so Google asks the club account for
// permission to send email. Sends nothing.
function allowEmail() {
  Logger.log('Emails left today: ' + MailApp.getRemainingDailyQuota());
}

// Every board, computed from the Donations tab and cached for five minutes.
// The math is in buildLeaderboard (Standings.js), so it can be tested offline.
function getLeaderboard() {
  var cache = CacheService.getScriptCache();
  var cached = cache.get(CACHE_KEY);
  if (cached) return JSON.parse(cached);

  var now = new Date();
  var result = buildLeaderboard(readDonations(), readRoster(), readConfig(), readContests(), dayKey(now));
  result.asOf = now.toISOString();
  cache.put(CACHE_KEY, JSON.stringify(result), CACHE_SECONDS);
  return result;
}

// Run from the Apps Script editor: type a Roster id between the quotes below,
// pick whyNoEmail in the menu, and click Run. The log says whether the
// first-donation email can go to that person, and if not, why. Changes nothing.
function whyNoEmail(id) {
  id = String(id || 'S000').trim().toUpperCase();
  var config = readConfig();
  var person = findRow(readRoster(), 'id', id);
  var lines = [];
  lines.push('Switch (Config first_email): ' + (config.firstEmail.all ? 'on for everyone' :
    config.firstEmail.ids.length ? 'only ' + config.firstEmail.ids.join(', ') : 'off'));
  if (!person) {
    lines.push('No Roster row has the id ' + id + '. Check the id in column A.');
  } else {
    lines.push('Person: row ' + person.row + ' (' + person.type + ')');
    lines.push('Covered by the switch: ' + (config.firstEmail.all || config.firstEmail.ids.indexOf(id) !== -1 ? 'yes' : 'NO'));
    lines.push('Has an email in the Roster: ' + (/@/.test(person.email) ? 'yes' : 'NO'));
    lines.push('first_emailed: ' + (person.firstEmailed === '' ? 'blank (an email can go)' :
      person.firstEmailed + ' (already emailed, so no more. Clear this cell to test again)'));
    lines.push('Email after every donation (Config email_every_donation): ' + (config.emailEvery ? 'on' : 'off'));
    var kind = emailKind(config.firstEmail, person, config.emailEvery);
    lines.push('Would the next donation send an email? ' + (kind === 'first' ? 'YES, the first-donation email' :
      kind === 'again' ? 'YES, the every-donation email' : 'NO'));
  }
  lines.push('Emails left today: ' + MailApp.getRemainingDailyQuota());
  Logger.log(lines.join('\n'));
}
