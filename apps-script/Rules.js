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
// Big donations wait for a check (decision 43): 25 or more cans count only
// once an organizer ticks "reviewed" in the Donations tab. Smaller ones count
// at once, even when flagged for rapid entries.
function countsNow(cans, reviewed) {
  return Number(cans) < FLAG_CANS || reviewed === true;
}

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

// Which email a donation gets (decision 42): 'first' for someone's first
// donation, 'again' for later ones when Config email_every_donation is TRUE,
// or '' for none. The first_email switch still decides who is covered.
function emailKind(setting, person, every) {
  if (!setting || !person || !/@/.test(String(person.email || ''))) return '';
  if (!(setting.all || setting.ids.indexOf(String(person.id).toUpperCase()) !== -1)) return '';
  if (shouldFirstEmail(setting, person)) return 'first';
  return every ? 'again' : '';
}

// What the email says: only the name, the cans and who to contact. No button,
// no link, nothing else (PLAN.md section 2). Don't add to it without the
// technology office knowing.
var CLUB_EMAIL = 'daonetonclub@gmail.com';
var LEADERBOARD_URL = 'https://daonetonclub.github.io/one-ton-can-drive/leaderboard.html';

function escapeHtml(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function firstEmailMessage(name, cans, kind) {
  var again = kind === 'again';
  var count = cans + (cans === 1 ? ' can' : ' cans');
  var mailto = 'mailto:' + CLUB_EMAIL + '?subject=' + encodeURIComponent("That wasn't me") +
    '&body=' + encodeURIComponent('Name on the donation: ' + name + '\nCans: ' + cans + '\n');
  var n = escapeHtml(name);
  // Plain text for email apps that don't show formatting. The formatted
  // version uses the site's colours and fonts (Fraunces, DM Sans) with inline
  // styles, since email apps ignore style sheets. Apps that don't load web
  // fonts (Gmail, Outlook on the web) fall back to Georgia and Arial.
  var serif = "font-family:'Fraunces',Georgia,'Times New Roman',serif;";
  var sans = "font-family:'DM Sans',Arial,Helvetica,sans-serif;";
  var html =
    '<link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,500;0,9..144,600;1,9..144,500' +
    '&family=DM+Sans:wght@400;600&display=swap" rel="stylesheet">' +
    '<div style="background:#F8F5EC;padding:24px 12px;' + sans + '">' +
    '<div style="max-width:480px;margin:0 auto;background:#ffffff;border:1.5px solid #D6CFB8;border-radius:14px;' +
    'box-shadow:0 2px 0 #D6CFB8;overflow:hidden;">' +
    '<div style="background:#2A4C31;padding:14px 24px;color:#F8F5EC;' + serif + 'font-size:18px;font-weight:600;">' +
    'One Ton Can Drive</div>' +
    '<div style="padding:26px 24px 24px;color:#1B2A1F;font-size:16px;line-height:1.5;">' +
    '<p style="margin:0 0 14px;' + serif + 'font-size:28px;font-weight:600;letter-spacing:-0.5px;line-height:1.15;color:#2A4C31;">' +
    (again ? 'Thanks for your <em style="color:#A07C22;font-weight:500;">donation</em></p>'
           : 'Your first <em style="color:#A07C22;font-weight:500;">donation</em></p>') +
    '<p style="margin:0 0 22px;color:#35463A;">' + (again ? 'You just logged' : 'You\'ve logged') + ' <strong style="color:#1B2A1F;">' + count +
    '</strong> under the name <strong style="color:#1B2A1F;">' + n + '</strong>.</p>' +
    '<p style="margin:0 0 24px;"><a href="' + LEADERBOARD_URL + '" style="display:inline-block;background:#2A4C31;' +
    'border:1.5px solid #1B3320;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:600;' + sans + '">' +
    'See the leaderboard \u2192</a></p>' +
    '<p style="margin:0;padding-top:16px;border-top:1px solid #EDE7D6;font-size:14px;color:#6E7A6F;">' +
    'Wasn\'t you? <a href="' + mailto + '" style="color:#A07C22;font-weight:600;">Email the One Ton Club</a> at ' + CLUB_EMAIL + '.</p>' +
    '</div></div></div>';
  return {
    subject: again ? 'One Ton Can Drive: you logged ' + count : 'One Ton Can Drive: your first donation',
    body: (again ? 'You just logged ' : "You've logged ") + count + ' under the name ' + name + '.\n\n' +
      'See the leaderboard: ' + LEADERBOARD_URL + '\n\n' +
      "Wasn't you? Email the One Ton Club at " + CLUB_EMAIL + '.',
    htmlBody: html
  };
}

// ---- Who can see names (decision 37) ----
// The donation page only gets names with the club code that is built into
// the QR address on the bin signs, and only one advisory (or the faculty
// list) at a time. No reply ever holds the whole roster.

// Is this the club code from Config access_code? A blank code never matches.
function codeOk(expected, given) {
  var want = String(expected == null ? '' : expected).trim();
  return want !== '' && String(given == null ? '' : given).trim() === want;
}

// The grade and advisory buttons: which advisories each grade has, and
// whether there is a faculty list. No names.
function rosterGroups(roster) {
  var seen = {}, groups = [], faculty = false;
  roster.forEach(function (p) {
    if (p.type === 'faculty') { faculty = true; return; }
    if (p.type !== 'student' || p.grade === '' || !p.advisory) return;
    var key = p.grade + '|' + p.advisory;
    if (!seen[key]) { seen[key] = true; groups.push({ grade: p.grade, advisory: p.advisory }); }
  });
  groups.sort(function (a, b) { return a.grade - b.grade || (a.advisory < b.advisory ? -1 : a.advisory > b.advisory ? 1 : 0); });
  return { groups: groups, faculty: faculty };
}

// One advisory's students, or the faculty list: id, full name, grade and
// advisory only. Never emails.
function rosterSlice(roster, grade, advisory) {
  var wantFaculty = advisory === 'faculty';
  return roster.filter(function (p) {
    return wantFaculty ? p.type === 'faculty'
      : p.type === 'student' && String(p.grade) === String(grade) && p.advisory === advisory;
  }).map(function (p) { return { id: p.id, name: p.name, grade: p.grade, advisory: p.type === 'faculty' ? '' : p.advisory }; })
    .sort(function (a, b) { return a.name < b.name ? -1 : a.name > b.name ? 1 : 0; });
}

// Find me on a phone that has the club code: search everyone by name, so a
// student can find themselves before donating. At least 2 letters, at most
// 10 results, never emails.
function searchRoster(roster, query) {
  var q = String(query || '').trim().toLowerCase();
  if (q.length < 2) return [];
  return roster.filter(function (p) {
    return (p.type === 'student' || p.type === 'faculty') && p.name.toLowerCase().indexOf(q) !== -1;
  }).sort(function (a, b) { return a.name < b.name ? -1 : a.name > b.name ? 1 : 0; }).slice(0, 10)
    .map(function (p) { return { id: p.id, name: p.name, grade: p.grade, advisory: p.type === 'faculty' ? '' : p.advisory, type: p.type }; });
}

if (typeof module !== 'undefined') {
  module.exports = { checkCans: checkCans, checkOpen: checkOpen, flagReason: flagReason,
    codeOk: codeOk, searchRoster: searchRoster, rosterGroups: rosterGroups, rosterSlice: rosterSlice,
    parseFirstEmail: parseFirstEmail, shouldFirstEmail: shouldFirstEmail, emailKind: emailKind, firstEmailMessage: firstEmailMessage,
    countsNow: countsNow, MAX_CANS: MAX_CANS, FLAG_CANS: FLAG_CANS };
}
