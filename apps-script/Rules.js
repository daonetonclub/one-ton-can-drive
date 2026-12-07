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
var CLUB_EMAIL = 'daonetonclub@gmail.com';
var LEADERBOARD_URL = 'https://daonetonclub.github.io/one-ton-can-drive/leaderboard.html';

function escapeHtml(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function firstEmailMessage(name, cans) {
  var count = cans + (cans === 1 ? ' can' : ' cans');
  var mailto = 'mailto:' + CLUB_EMAIL + '?subject=' + encodeURIComponent("That wasn't me") +
    '&body=' + encodeURIComponent('Name on the donation: ' + name + '\nCans: ' + cans + '\n');
  var n = escapeHtml(name);
  // Plain text for email apps that don't show formatting; the formatted
  // version uses inline styles only, since email apps ignore style sheets.
  var html =
    '<div style="background:#F8F5EC;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;">' +
    '<div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #E3DCC8;border-radius:12px;overflow:hidden;">' +
    '<div style="background:#2A4C31;padding:16px 24px;color:#ffffff;font-family:Georgia,serif;font-size:20px;font-weight:bold;">' +
    'The One Ton <span style="color:#E2C26A;">Can Drive</span></div>' +
    '<div style="padding:24px;color:#1B2A1F;font-size:16px;line-height:1.5;">' +
    '<p style="margin:0 0 16px;font-family:Georgia,serif;font-size:22px;color:#2A4C31;">Your first donation</p>' +
    '<p style="margin:0 0 20px;">You\'ve logged <strong>' + count + '</strong> under the name <strong>' + n + '</strong>.</p>' +
    '<p style="margin:0 0 24px;"><a href="' + LEADERBOARD_URL + '" style="display:inline-block;background:#2A4C31;color:#ffffff;' +
    'text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:bold;">See the leaderboard</a></p>' +
    '<p style="margin:0;padding-top:16px;border-top:1px solid #EEE8D8;font-size:14px;color:#6E7A6F;">' +
    'Wasn\'t you? <a href="' + mailto + '" style="color:#A07C22;">Email the One Ton Club</a> at ' + CLUB_EMAIL + '.</p>' +
    '</div></div></div>';
  return {
    subject: 'One Ton Can Drive: your first donation',
    body: "You've logged " + count + ' under the name ' + name + '.\n\n' +
      'See the leaderboard: ' + LEADERBOARD_URL + '\n\n' +
      "Wasn't you? Email the One Ton Club at " + CLUB_EMAIL + '.',
    htmlBody: html
  };
}

if (typeof module !== 'undefined') {
  module.exports = { checkCans: checkCans, checkOpen: checkOpen, flagReason: flagReason,
    parseFirstEmail: parseFirstEmail, shouldFirstEmail: shouldFirstEmail, firstEmailMessage: firstEmailMessage,
    MAX_CANS: MAX_CANS, FLAG_CANS: FLAG_CANS };
}
