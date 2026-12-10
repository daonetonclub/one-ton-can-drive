// The donation page: grade -> advisory -> name -> cans -> done.
// Rules live in PLAN.md section 2. The server checks everything again, so
// nothing here is the only line of defence.

(function () {
  var API = window.ONE_TON.api;
  var ORGANIZER = window.ONE_TON.organizerEmail;
  var STORE_KEY = 'oneTon.me';
  var MAX_CANS = 50;
  var CONFIRM_AT = 20;
  var DIDNT_SAVE = "That didn't save. Your cans were not counted yet. Try again.";

  var CODE_KEY = 'oneTon.code';
  var groups = [];      // [{ grade, advisory }]: the buttons, no names
  var hasFaculty = false;
  var names = [];       // the one advisory (or faculty list) on screen now
  var namesFor = '';    // which list names holds
  var picked = { grade: null, advisory: null };
  var me = null;        // { id, name, grade, advisory }
  var pending = null;   // { code, cans, personId } kept across retries
  var saving = false;
  var lastDone = null;

  var $ = function (id) { return document.getElementById(id); };

  // ---- Talking to the server ----

  // All requests go through ONE_TON.call in config.js (plain GET addresses).
  function api(params) { return window.ONE_TON.call(params); }

  // ---- Remembering who you are (this phone only) ----

  function loadMe() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)); } catch (e) { return null; }
  }
  function saveMe(person) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(person)); } catch (e) { /* private mode: just don't remember */ }
  }
  function forgetMe() {
    try { localStorage.removeItem(STORE_KEY); } catch (e) { /* nothing to forget */ }
  }

  // ---- The club code (decision 37) ----
  // The QR address on the bin signs ends in #c=<code>. The page keeps the code
  // on this phone, then takes it out of the address bar so it isn't shared by
  // accident. The server only sends names to requests that carry it.
  function loadCode() {
    var m = /[#&]c=([^&]+)/.exec(location.hash);
    if (m) {
      var code = decodeURIComponent(m[1]);
      try { localStorage.setItem(CODE_KEY, code); } catch (e) { /* private mode: still works this visit */ }
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* old browser */ }
      return code;
    }
    // Logging cans needs a scan every visit (Ben, 10 December): the phone still
    // remembers who you are, and keeps the code only so Find me can find you
    // before you donate, but the donation page never unlocks from memory.
    return '';
  }
  function forgetCode() {
    try { localStorage.removeItem(CODE_KEY); } catch (e) { /* nothing to forget */ }
  }
  var clubCode = '';

  function showScan() {
    $('closed-title').textContent = 'Scan the QR code on a One Ton bin.';
    $('closed-text').textContent = 'Every bin has a sign with a QR code. Scan it with your phone camera to log your cans.';
    show('closed');
  }

  // A reply saying the code is wrong or missing: forget it and ask for a scan.
  function badCode(r) {
    if (!r || r.error !== 'code') return false;
    forgetCode();
    showScan();
    return true;
  }

  // ---- Screens ----

  // Which of the four progress dots each screen lights up (mockup step bar).
  var STEP = { grade: 1, advisory: 2, staff: 2, name: 3, cans: 4 };

  function show(name) {
    document.querySelectorAll('.screen').forEach(function (s) { s.hidden = s.id !== 'screen-' + name; });
    var step = STEP[name];
    $('flow-head').hidden = !step;
    if (step) {
      document.querySelectorAll('#steps .step-dot').forEach(function (dot, i) {
        dot.className = 'step-dot' + (i + 1 < step ? ' done' : i + 1 === step ? ' active' : '');
      });
      var badge = name === 'grade' ? '' : name === 'staff' ? 'Faculty'
        : name === 'cans' && me ? (me.grade ? 'Grade ' + me.grade : 'Faculty')
        : picked.grade ? 'Grade ' + picked.grade : '';
      $('grade-badge').textContent = badge;
      $('grade-badge').hidden = !badge;
    }
    window.scrollTo(0, 0);
  }

  function button(label, onClick, extra) {
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    if (extra) {
      var span = document.createElement('span');
      span.textContent = extra;
      b.appendChild(span);
    }
    b.addEventListener('click', onClick);
    return b;
  }


  function unique(list) {
    return list.filter(function (v, i) { return v !== '' && list.indexOf(v) === i; });
  }

  var GRADE_NAMES = { 9: 'Freshman', 10: 'Sophomore', 11: 'Junior', 12: 'Senior' };

  function showGrades() {
    var list = $('grade-list');
    list.innerHTML = '';
    var grades = unique(groups.map(function (g) { return g.grade; })).sort(function (a, b) { return a - b; });
    grades.forEach(function (g) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'grade-btn';
      b.innerHTML = '<div class="num"></div><div class="lbl"></div>';
      b.querySelector('.num').textContent = String(g);
      b.querySelector('.lbl').textContent = GRADE_NAMES[g] || '';
      b.addEventListener('click', function () { picked.grade = g; showAdvisories(); });
      list.appendChild(b);
    });
    show('grade');
  }

  function showAdvisories() {
    var list = $('advisory-list');
    list.innerHTML = '';
    unique(groups.filter(function (g) { return g.grade === picked.grade; })
      .map(function (g) { return g.advisory; })).sort()
      .forEach(function (a) {
        list.appendChild(button(a, function () { picked.advisory = a; showNames(); }));
      });
    show('advisory');
  }

  // Fetch one list of names (an advisory, or 'faculty'), then draw it.
  function loadNames(advisory, draw, listId, searchId) {
    var key = picked.grade + '|' + advisory;
    // Anything typed in the search box while the names were loading still counts.
    var typedSoFar = function () { return $(searchId).value; };
    if (namesFor === key) { draw(typedSoFar()); return; }
    names = [];
    namesFor = '';
    $(listId).innerHTML = '<div class="loading" role="status"><span class="spinner" aria-hidden="true"></span><span>Loading names…</span></div>';
    api({ action: 'roster', code: clubCode, grade: advisory === 'faculty' ? '' : picked.grade, advisory: advisory })
      .then(function (r) {
        if (badCode(r)) return;
        if (!r.ok) throw new Error('not ok');
        names = r.people || [];
        namesFor = key;
        draw(typedSoFar());
      })
      .catch(function () { show('error'); });
  }

  function showNames() {
    $('name-search').value = '';
    show('name');
    loadNames(picked.advisory, drawNames, 'name-list', 'name-search');
  }

  function drawNames(search) {
    var list = $('name-list');
    list.innerHTML = '';
    var q = search.trim().toLowerCase();
    names.filter(function (p) {
      return !q || p.name.toLowerCase().indexOf(q) !== -1;
    }).sort(function (a, b) { return a.name.localeCompare(b.name); })
      .forEach(function (p) {
        list.appendChild(button(p.name, function () { choose(p, false); }));
      });
  }

  // Faculty and staff: one list with a search box. They count toward the ton
  // but only on the faculty board.
  function showStaff() {
    $('staff-search').value = '';
    picked.grade = null;
    show('staff');
    loadNames('faculty', drawStaff, 'staff-list', 'staff-search');
  }

  function drawStaff(search) {
    var list = $('staff-list');
    list.innerHTML = '';
    var q = search.trim().toLowerCase();
    names.filter(function (p) {
      return !q || p.name.toLowerCase().indexOf(q) !== -1;
    }).sort(function (a, b) { return a.name.localeCompare(b.name); })
      .forEach(function (p) {
        list.appendChild(button(p.name, function () { choose(p, false); }));
      });
  }

  function choose(person, remembered) {
    me = { id: person.id, name: person.name, grade: person.grade, advisory: person.advisory };
    pending = null;
    $('cans-first').textContent = me.name.split(' ')[0];
    $('cans-who').textContent = me.name + (me.advisory ? ' · ' + me.advisory + ' advisory' : ' · Faculty and staff');
    $('cans').value = '';
    hideMessage();
    $('confirm').hidden = true;
    $('remembered').hidden = !remembered;
    show('cans');
  }

  // ---- The cans box ----
  // Never rewritten while typing (a box that rewrites itself feels broken).
  // Tidied only when you leave it.

  function tidyCans() {
    var box = $('cans');
    // Only tidy spaces and leading zeros. Letters are left in place so the
    // check can say "whole number" instead of quietly emptying the box.
    if (/^[\d\s]*$/.test(box.value)) box.value = box.value.replace(/\s/g, '').replace(/^0+(?=\d)/, '');
  }

  function currentCans() {
    var n = parseInt($('cans').value.replace(/[^0-9]/g, ''), 10);
    return isNaN(n) ? 0 : n;
  }

  function setCans(n) {
    $('cans').value = n > 0 ? String(n) : '';
    hideMessage();
    $('confirm').hidden = true;
  }

  function showMessage(text) {
    var m = $('cans-message');
    m.textContent = text;
    m.hidden = false;
  }
  function hideMessage() { $('cans-message').hidden = true; }

  // Checks before saving. Returns the number of cans, or null if blocked.
  function checkedCans() {
    var text = $('cans').value.trim();
    if (text === '') { showMessage('How many cans?'); return null; }
    if (!/^\d+$/.test(text)) { showMessage('Please enter a whole number of cans.'); return null; }
    var n = Number(text);
    if (n < 1) { showMessage('Please enter at least 1 can.'); return null; }
    if (n > MAX_CANS) { showMessage('50 is the most you can log at once. Log 50 now and the rest as a second entry.'); return null; }
    return n;
  }

  function submit() {
    if (saving) return;
    hideMessage();
    var raw = $('cans').value.trim();
    if (raw && /[^0-9\s]/.test(raw)) { showMessage('Please enter a whole number of cans.'); return; }
    tidyCans();
    var n = checkedCans();
    if (n === null) return;
    if (n >= CONFIRM_AT) {
      $('confirm-text').textContent = n + ' cans, nice. Just checking, is that right?';
      $('confirm').hidden = false;
      $('submit').hidden = true;
      return;
    }
    save(n);
  }

  function newCode() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
  }

  function save(n) {
    if (saving) return;
    saving = true;
    $('submit').disabled = true;
    // A spinner on the button, so it's obvious the tap worked while the
    // server saves (a few seconds).
    $('submit').innerHTML = '<span class="spinner small" aria-hidden="true"></span> Counting your cans…';
    $('submit').classList.add('busy');
    // A retry of the same cans for the same person reuses the code, so if the
    // first try did reach the Sheet, the server won't log it again.
    if (!pending || pending.cans !== n || pending.personId !== me.id) {
      pending = { code: newCode(), cans: n, personId: me.id };
    }
    api({ action: 'donate', person: me.id, cans: n, request: pending.code, code: clubCode })
      .then(function (r) {
        if (badCode(r)) return;
        if (r.ok) {
          pending = null;
          saveMe(me);
          showDone(r);
        } else if (r.error === 'not_started' || r.error === 'ended') {
          checkOpen();
        } else if (r.error === 'unknown_person') {
          forgetMe();
          me = null;
          showGrades();
        } else if (r.error === 'busy' || r.error === 'server' || r.error === 'bad_request') {
          showMessage(DIDNT_SAVE);
        } else {
          pending = null;
          showMessage(r.message || DIDNT_SAVE);
        }
      })
      .catch(function () { showMessage(DIDNT_SAVE); })
      .then(function () {
        saving = false;
        $('submit').disabled = false;
        $('submit').textContent = 'Count my cans';
        $('submit').classList.remove('busy');
        $('submit').hidden = false;
        $('confirm').hidden = true;
      });
  }

  // ---- Done ----

  function showDone(r) {
    lastDone = { cans: r.cans, name: r.name, at: new Date() };
    var name = /\.$/.test(r.name) ? r.name : r.name + '.';
    $('done-summary').textContent = r.held
      ? r.cans + ' cans logged for ' + name + " They'll count on the leaderboard once the club checks them."
      : r.cans + (r.cans === 1 ? ' can' : ' cans') + ' counted for ' + name + " You're already on the leaderboard.";
    var facts = [];
    if (r.held) facts.push('Big donations are checked by the club first, usually within a day or two.');
    else if (r.before && r.after) {
      var board = me && !me.advisory ? ' on the faculty board' : '';
      if (r.before.total === 0) facts.push("You're on the board at #" + r.after.rank + board + '.');
      else if (r.after.rank < r.before.rank) facts.push('You moved from #' + r.before.rank + ' to #' + r.after.rank + board + '.');
      else facts.push("You're at #" + r.after.rank + board + '.');
    }
    if (!r.held && r.passed > 0) facts.push('You passed ' + r.passed + (r.passed === 1 ? ' person.' : ' people.'));
    if (r.advisory && !r.held) {
      var lb = Math.round(r.advisory.total * (r.poundsPerCan || 1));
      facts.push(r.advisory.name + ' advisory is #' + r.advisory.rank + ' with ' + lb + (lb === 1 ? ' lb. ' : ' lbs. ') +
        r.advisory.donors + ' of ' + r.advisory.size + ' have donated.');
    }
    var list = $('done-facts');
    list.innerHTML = '';
    facts.forEach(function (f) {
      var li = document.createElement('li');
      li.textContent = f;
      list.appendChild(li);
    });
    contactOn($('report'), 'Something wrong with my entry',
      'Name: ' + r.name + '\nCans: ' + r.cans + '\nTime: ' + lastDone.at.toLocaleString() + '\n\nWhat went wrong:\n');
    $('done-email').hidden = !r.emailed;
    show('done');
    if (window.ONE_TON.confetti) window.ONE_TON.confetti();
  }

  // ---- Emailing the club ----
  // A plain mailto link does nothing on computers without a mail app (the
  // school uses Outlook on the web), so show the address with Copy and
  // Open in Outlook buttons, plus the mail-app link.
  function contactOn(link, subject, body) {
    link.href = '#';
    link.onclick = function (e) {
      e.preventDefault();
      var q = '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
      $('contact-mailto').href = 'mailto:' + ORGANIZER + q;
      $('contact-outlook').href = 'https://outlook.office.com/mail/deeplink/compose?to=' +
        encodeURIComponent(ORGANIZER) + '&subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
      $('contact-address').textContent = ORGANIZER;
      $('contact-copied').hidden = true;
      $('contact').hidden = false;
    };
  }

  // ---- Is the drive open? ----

  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function longDate(day) {
    var parts = day.split('-');
    var d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  }

  // Returns true if the form should show.
  function applyStatus(status) {
    var today = todayKey();
    if (status.startDay && today < status.startDay) {
      $('closed-title').textContent = 'The drive starts ' + longDate(status.startDay) + '.';
      $('closed-text').textContent = 'See you then!';
      show('closed');
      return false;
    }
    if (status.endDay && today > status.endDay) {
      $('closed-title').textContent = 'The drive is over. Thank you!';
      $('closed-text').textContent = 'We collected ' + status.totalLb + ' lb.';
      show('closed');
      return false;
    }
    return true;
  }

  function checkOpen() {
    return api({ action: 'leaderboard' }).then(applyStatus);
  }

  // ---- Start ----

  function start() {
    document.querySelectorAll('.not-listed').forEach(function (a) {
      contactOn(a, "I'm not on the One Ton list", 'My name, grade and advisory:\n');
    });
    clubCode = loadCode();
    if (!clubCode) { showScan(); return; }
    Promise.all([api({ action: 'groups', code: clubCode }), api({ action: 'leaderboard' })])
      .then(function (replies) {
        if (badCode(replies[0])) return;
        if (!replies[0].ok) throw new Error('not ok');
        groups = replies[0].groups || [];
        hasFaculty = !!replies[0].faculty;
        // No staff on the roster yet: hide the faculty button until there are.
        document.querySelector('.faculty-link').hidden = !hasFaculty;
        if (!applyStatus(replies[1])) return;
        // A remembered person goes straight to the cans. The server checks
        // the id again when saving and says if it's no longer on the roster.
        var remembered = loadMe();
        if (remembered && remembered.id) choose(remembered, true);
        else showGrades();
      })
      .catch(function () { show('error'); });
  }

  // ---- Wiring ----

  document.addEventListener('click', function (e) {
    var target = e.target.closest('[data-action]');
    if (!target) return;
    switch (target.getAttribute('data-action')) {
      case 'reload': location.reload(); break;
      case 'back-to-grade': showGrades(); break;
      case 'staff': showStaff(); break;
      case 'back-to-advisory': showAdvisories(); break;
      case 'minus': tidyCans(); setCans(Math.max(currentCans() - 1, 1)); break;
      case 'plus': tidyCans(); setCans(Math.min(currentCans() + 1, MAX_CANS)); break;
      case 'submit': submit(); break;
      case 'confirm-yes':
        $('confirm').hidden = true;
        $('submit').hidden = false;
        save(currentCans());
        break;
      case 'confirm-fix':
        $('confirm').hidden = true;
        $('submit').hidden = false;
        $('cans').focus();
        $('cans').select();
        break;
      case 'not-me': forgetMe(); me = null; showGrades(); break;
      case 'log-more': choose(me, true); break;
      case 'contact-close': $('contact').hidden = true; break;
      case 'contact-copy':
        (navigator.clipboard ? navigator.clipboard.writeText(ORGANIZER) : Promise.reject())
          .then(function () { $('contact-copied').hidden = false; })
          .catch(function () { $('contact-copied').hidden = true; });
        break;
    }
  });

  [1, 5, 10, 15, 20].forEach(function (n) {
    $('quick').appendChild(button(String(n), function () { setCans(n); }));
  });
  $('cans').addEventListener('blur', tidyCans);
  $('cans').addEventListener('input', function () { hideMessage(); $('confirm').hidden = true; $('submit').hidden = false; });
  $('cans').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
  $('name-search').addEventListener('input', function (e) { drawNames(e.target.value); });
  $('staff-search').addEventListener('input', function (e) { drawStaff(e.target.value); });

  start();
})();
