// Pure checks for a donation. No Sheets calls, so the Node tests can run them.

var MAX_CANS = 50;          // hard cap per entry (PLAN.md section 2)
var FLAG_CANS = 25;         // silently flagged for review at this size
var RAPID_ENTRIES = 3;      // this many entries from one person...
var RAPID_MINUTES = 10;     // ...within this many minutes is flagged

// Cans must be a whole number from 1 to 50. Text, decimals, 0 and empty are
// refused rather than guessed at.
function checkCans(value) {
  var text = String(value == null ? '' : value).trim();
  if (text === '') return { ok: false, error: 'empty', message: 'How many cans?' };
  if (!/^\d+$/.test(text)) return { ok: false, error: 'bad_cans', message: 'Please enter a whole number of cans.' };
  var cans = Number(text);
  if (cans < 1) return { ok: false, error: 'bad_cans', message: 'Please enter at least 1 can.' };
  if (cans > MAX_CANS) {
    return { ok: false, error: 'too_many',
             message: '50 is the most you can log at once. Log 50 now and the rest as a second entry.' };
  }
  return { ok: true, cans: cans };
}

// Is today inside the drive? All three are "YYYY-MM-DD".
function checkOpen(today, startDay, endDay) {
  if (startDay && today < startDay) return { ok: false, error: 'not_started', message: 'The drive has not started yet.' };
  if (endDay && today > endDay) return { ok: false, error: 'ended', message: 'The drive is over. Thank you!' };
  return { ok: true };
}

// Why a new entry should be flagged, or "" if it shouldn't.
// recentTimes: this person's earlier entry times (ms) in the last few minutes.
function flagReason(cans, nowMs, recentTimes) {
  if (cans >= FLAG_CANS) return '25+ cans';
  var windowStart = nowMs - RAPID_MINUTES * 60000;
  var recent = recentTimes.filter(function (t) { return t >= windowStart; }).length;
  if (recent + 1 >= RAPID_ENTRIES) return 'rapid entries';
  return '';
}

// Config first_email: TRUE (everyone), FALSE or blank (no one), or a list of
// Roster ids such as "F012, S045" (only those people; used for testing).
function parseFirstEmail(value) {
  var text = String(value == null ? '' : value).trim();
  if (value === true || /^true$/i.test(text)) return { all: true, ids: [] };
  if (text === '' || /^false$/i.test(text)) return { all: false, ids: [] };
  return { all: false, ids: text.split(/[\s,]+/).filter(function (s) { return s; })
    .map(function (s) { return s.toUpperCase(); }) };
}

// The first-donation email goes once per person, ever: only if the switch
// covers them, they have an email in the Roster, and first_emailed is blank.
function shouldFirstEmail(setting, person) {
  if (!setting || !person || !/@/.test(String(person.email || ''))) return false;
  if (person.firstEmailed !== '' && person.firstEmailed !== undefined && person.firstEmailed !== null) return false;
  return setting.all || setting.ids.indexOf(String(person.id).toUpperCase()) !== -1;
}

// What the email says: only the name, the cans and who to contact. No button,
// no link, nothing else (PLAN.md section 2). Don't add to it without the
// technology office knowing.
function firstEmailMessage(name, cans) {
  return {
    subject: 'One Ton Can Drive: your first donation',
    body: "You've logged " + cans + (cans === 1 ? ' can' : ' cans') + ' under the name ' + name +
      ". If that wasn't you, email the One Ton Club at daonetonclub@gmail.com."
  };
}

if (typeof module !== 'undefined') {
  module.exports = { checkCans: checkCans, checkOpen: checkOpen, flagReason: flagReason,
    parseFirstEmail: parseFirstEmail, shouldFirstEmail: shouldFirstEmail, firstEmailMessage: firstEmailMessage,
    MAX_CANS: MAX_CANS, FLAG_CANS: FLAG_CANS };
}
