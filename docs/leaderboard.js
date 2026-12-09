// The public leaderboard. Read-only. Every number comes from the server,
// which computes it from the Donations tab (PLAN.md section 3).

(function () {
  var API = window.ONE_TON.api;
  var STORE_KEY = 'oneTon.me';   // set by the donation page on this phone
  var REFRESH_MS = 2 * 60 * 1000;
  // ?tv=1 is the hallway screen: one big number, screenshotted for the
  // Learning Commons slideshow. It never claims to update live.
  var TV = /[?&]tv=1(&|$)/.test(location.search);
  var TV_MAX_ROWS = 8;

  var data = null;
  var trackerDrawn = false;
  var tab = 'grades';
  var route = [];       // drill-down path, e.g. [{ grade: 9 }, { advisory: 'Maple' }]

  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (n) { return Number(n).toLocaleString('en-US'); };

  function api(params) { return window.ONE_TON.call(params); }

  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function dayBefore(day) {
    var p = day.split('-');
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]) - 1);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function longDate(day) {
    var p = day.split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]))
      .toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  // Standard competition ranking within a sub-list (1, 2, 2, 4).
  function rerank(rows) {
    var sorted = rows.slice().sort(function (a, b) { return b.total - a.total || a.name.localeCompare(b.name, undefined, { numeric: true }); });
    var rank = 0;
    return sorted.map(function (r, i) {
      if (i === 0 || r.total !== sorted[i - 1].total) rank = i + 1;
      var copy = Object.assign({}, r);
      copy.rank = rank;
      return copy;
    });
  }

  // "Nov 8 · day 2 of 118", or when the drive starts or ended.
  // The start people see (Config launch_date), which can differ from the
  // start_date that accepts donations while the club is still practising.
  function launch() { return data.launchDay || data.startDay; }

  function dayStamp() {
    var today = todayKey();
    if (launch() && today < launch()) {
      var left = daysFrom(today, launch());
      return 'Starts ' + longDate(launch()) + ' · ' + left + (left === 1 ? ' day to go' : ' days to go');
    }
    if (data.endDay && today > data.endDay) return 'Final total · ended ' + longDate(data.endDay);
    var text = longDate(today);
    if (launch() && data.endDay) {
      text += ' · day ' + (daysFrom(launch(), today) + 1) + ' of ' + (daysFrom(launch(), data.endDay) + 1);
    }
    return text;
  }

  // ---- Tracker, pace line, "everyone brings five" ----

  function drawTracker() {
    var goal = data.goalLb || 1;
    $('total').textContent = fmt(data.totalLb);
    $('goal').textContent = fmt(data.totalLb) + ' lbs of ' + fmt(goal) + ' lbs';
    $('lb-date').textContent = dayStamp();

    // Shared with the home page and hallway screen (docs/tracker.js). The bar
    // grows from empty on the first draw only, not on the 2-minute refreshes.
    window.ONE_TON.drawTracker({ bar: $('bar'), fill: $('bar-fill'), ticks: $('marks'), pct: $('pct') },
      data, { animate: !trackerDrawn });
    trackerDrawn = true;

    var today = todayKey();
    var pace = $('pace');
    pace.classList.remove('behind');
    if (launch() && today < launch()) {
      pace.textContent = 'The drive starts ' + longDate(launch()) + '.';
    } else if (data.totalLb >= goal) {
      pace.textContent = 'We hit the ton!';
    } else {
      var text = fmt(data.pace.neededPerDay) + ' lb a day from here reaches ' + fmt(goal) + ' lb by ' +
        longDate(data.endDay) + '.';
      // On the first day there is no "yesterday" yet.
      if (!launch() || dayBefore(today) >= launch()) {
        text += ' Yesterday the school brought in ' + fmt(data.pace.yesterdayLb) + ' lb.';
        if (data.pace.behind) pace.classList.add('behind');
      }
      pace.textContent = text;
    }

    $('five').textContent = 'There are ' + fmt(data.peopleCount || data.studentCount) + ' of us. If everyone brings ' +
      (data.perPerson || data.perStudent) + ', we hit the ton.';
    $('disclosure').textContent = data.facultyLb > 0
      ? 'Includes ' + fmt(data.facultyLb) + ' lb from faculty and staff.' : '';
  }

  // ---- Contests box (from the mockup) ----
  // Running contests with their prize and top 3; then coming up and finished.

  function scopeLabel(c) {
    var grades = String(c.filter || 'all').toLowerCase() === 'all' ? '' : String(c.filter).split(',')
      .map(function (g) { return g.trim(); }).join(' and ');
    if (c.scope === 'faculty') return 'Faculty and staff';
    if (c.scope === 'grade') return grades ? 'Grades ' + grades : 'Grades';
    if (c.scope === 'advisory') return grades ? 'Grade ' + grades + ' advisories' : 'Advisories';
    return grades ? 'Grade ' + grades + ' students' : 'All students';
  }

  // "A", "A and B", "A, B and C"
  function listNames(names) {
    return names.length < 2 ? names.join('') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
  }

  function contestLabel(c, r) { return c.scope === 'grade' ? 'Grade ' + r.name : r.name; }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function drawRaceBox() {
    var box = $('race-box');
    box.innerHTML = '';
    var all = data.contests || [];
    var running = all.filter(function (c) { return c.status === 'running'; });
    var later = all.filter(function (c) { return c.status !== 'running'; });

    var head = el('div', 'race-head');
    head.appendChild(el('h3', '', '🔥 Live contests'));
    head.appendChild(el('span', 'race-sub', "Same donations, filtered by dates and who's in them"));
    box.appendChild(head);

    if (running.length) {
      var cols = el('div', 'race-cols');
      running.forEach(function (c) {
        var col = el('div', 'race-col');
        col.appendChild(el('h4', '', c.name));
        var meta = el('div', 'col-meta', scopeLabel(c) + ' · ' + longDate(c.startDay) + ' to ' + longDate(c.endDay) + ' · ');
        meta.appendChild(el('span', 'prize', c.prize ? c.prize : 'Prize: to be announced'));
        col.appendChild(meta);
        var top = (c.rows || []).filter(function (r) { return r.total > 0; }).slice(0, 3);
        if (!top.length) col.appendChild(el('div', 'race-empty', 'No donations yet. Be first.'));
        top.forEach(function (r) {
          var row = el('div', 'race-row' + (r.rank === 1 ? ' first' : ''));
          row.appendChild(el('span', 'r', medal(r.rank)));
          row.appendChild(el('span', 'nm', contestLabel(c, r)));
          row.appendChild(el('span', 'ct', fmt(r.lb) + ' lbs'));
          col.appendChild(row);
        });
        cols.appendChild(col);
      });
      box.appendChild(cols);
    } else {
      var empty = el('div', 'race-empty');
      empty.appendChild(el('strong', '', 'No contests announced yet.'));
      empty.appendChild(document.createElement('br'));
      empty.appendChild(document.createTextNode('When they are, they show up here on their own, and every can you already donated counts toward any contest whose dates include it.'));
      box.appendChild(empty);
    }

    if (later.length) {
      var chips = el('div', 'contest-chips');
      chips.appendChild(el('div', 'chips-label', 'Coming up & finished'));
      later.filter(function (c) { return c.status === 'upcoming'; }).forEach(function (c) {
        var chip = el('span', 'chip upcoming', '📅 ');
        chip.appendChild(el('b', '', c.name));
        chip.appendChild(document.createTextNode(' starts ' + longDate(c.startDay) + (c.prize ? ' · ' + c.prize : '')));
        chips.appendChild(chip);
      });
      later.filter(function (c) { return c.status === 'finished'; }).forEach(function (c) {
        var w = c.winners || [];
        var who = !w.length ? 'no winner'
          : 'won by ' + listNames(w.map(function (r) { return contestLabel(c, r); })) +
            ' (' + (w.length > 1 ? 'tied, ' : '') + fmt(w[0].lb) + ' lbs)';
        var chip = el('span', 'chip finished', '🏆 ');
        chip.appendChild(el('b', '', c.name));
        chip.appendChild(document.createTextNode(' ' + who));
        chips.appendChild(chip);
      });
      box.appendChild(chips);
    }
  }

  // ---- Tabs and boards ----

  function tabs() {
    var list = [
      { key: 'grades', label: 'Grades' },
      { key: 'advisories', label: 'Advisories' },
      { key: 'students', label: 'Top students' },
      { key: 'faculty', label: 'Faculty' },
      { key: 'findme', label: 'Find me' }
    ];
    (data.contests || []).forEach(function (c, i) {
      if (c.status === 'running') list.push({ key: 'contest' + i, label: c.name });
    });
    return list;
  }

  function drawTabs() {
    var nav = $('tabs');
    nav.innerHTML = '';
    var all = tabs();
    if (!all.some(function (t) { return t.key === tab; })) { tab = 'grades'; route = []; }
    all.forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(t.key === tab));
      b.textContent = t.label;
      b.addEventListener('click', function () {
        tab = t.key; route = [];
        if (cameFrom) { cameFrom = null; cardFor = null; }  // a tab tap starts fresh
        drawView(); drawTabs();
      });
      nav.appendChild(b);
    });
  }

  // 🥇 🥈 🥉 for places 1 to 3, then #4, #5... (decision 29). Ties share
  // a place, so they share a medal too.
  function medal(rank) { return ({ 1: '🥇', 2: '🥈', 3: '🥉' })[rank] || '#' + rank; }
  // Nobody with nothing logged gets a place or a medal: they show a dash.
  function place(rank, lb) { return lb > 0 ? medal(rank) : '–'; }

  function row(rank, name, meta, lb, onTap) {
    var li = document.createElement('li');
    var inner = document.createElement(onTap ? 'button' : 'div');
    inner.className = 'row';
    if (onTap) { inner.type = 'button'; inner.addEventListener('click', onTap); }
    inner.innerHTML = '<span class="rank"></span><span class="info"><span class="name"></span>' +
      '<span class="meta"></span></span><span class="lb"></span>';
    inner.querySelector('.rank').textContent = place(rank, lb);
    inner.querySelector('.name').textContent = name;
    inner.querySelector('.meta').textContent = meta || '';
    inner.querySelector('.lb').textContent = fmt(lb) + ' lb';
    if (onTap) inner.classList.add('tappable');
    li.appendChild(inner);
    return li;
  }

  function show(title, note, items, backLabel) {
    $('view-title').textContent = title;
    $('view-note').textContent = note || '';
    var back = $('back');
    back.hidden = !backLabel;
    back.textContent = backLabel ? '← ' + backLabel : '';
    var rows = $('rows');
    rows.innerHTML = '';
    if (!items.length) {
      var empty = document.createElement('li');
      empty.className = 'muted';
      empty.textContent = 'Nobody on this board yet.';
      rows.appendChild(empty);
    }
    items.forEach(function (li) { rows.appendChild(li); });
  }

  function participation(a) { return a.donors + ' of ' + a.size + ' have donated'; }

  function studentsOf(advisory) {
    return rerank(data.students.filter(function (s) { return s.advisory === advisory; }))
      .map(function (s) { return row(s.rank, s.name, '', s.lb, function () { openPerson(s.id); }); });
  }

  // Tapping a person opens their Find me card; "← Back" returns to the board
  // they came from (decision 30).
  var cameFrom = null;
  function openPerson(id) {
    cameFrom = { tab: tab, route: route.slice() };
    tab = 'findme';
    cardFor = id;
    drawTabs();
    drawView();
  }

  function advisoriesOf(grade) {
    return rerank(data.advisories.filter(function (a) { return a.grade === grade; }))
      .map(function (a) {
        return row(a.rank, a.name, participation(a), a.lb, function () { route.push({ advisory: a.name }); drawView(); });
      });
  }

  function drawView() {
    $('findme').hidden = tab !== 'findme';
    $('view').hidden = tab === 'findme';
    if (tab === 'findme') return drawFindMe();
    var last = route[route.length - 1];
    if (last && last.advisory) {
      var a = data.advisories.filter(function (x) { return x.name === last.advisory; })[0];
      var from = route.length > 1 ? 'Grade ' + route[0].grade : 'Advisories';
      return show(last.advisory + ' advisory', a ? participation(a) : '', studentsOf(last.advisory), from);
    }
    if (last && last.grade !== undefined) {
      return show('Grade ' + last.grade + ' advisories', '', advisoriesOf(last.grade), 'Grades');
    }
    if (tab === 'grades') {
      return show('Grades', 'Tap a grade to see its advisories.', data.grades.map(function (g) {
        return row(g.rank, 'Grade ' + g.name, '', g.lb, function () { route = [{ grade: Number(g.name) }]; drawView(); });
      }));
    }
    if (tab === 'advisories') {
      return show('Advisories', 'Tap an advisory to see its students.', data.advisories.map(function (a) {
        return row(a.rank, a.name, 'Grade ' + a.grade + ' · ' + participation(a), a.lb,
          function () { route = [{ advisory: a.name }]; drawView(); });
      }));
    }
    if (tab === 'students') {
      return show('Top students', 'Tied students share a place.', data.topStudents.map(function (s) {
        return row(s.rank, s.name, s.advisory + ' · Grade ' + s.grade, s.lb, function () { openPerson(s.id); });
      }));
    }
    if (tab === 'faculty') {
      return show('Faculty and staff', 'Counts toward the ton, but not toward the student races.',
        data.faculty.map(function (f) { return row(f.rank, f.name, '', f.lb, function () { openPerson(f.id); }); }));
    }
    var contest = data.contests[Number(tab.replace('contest', ''))];
    var note = (contest.description ? contest.description + ' ' : '') + 'Ends ' + longDate(contest.endDay) + '.';
    show(contest.name, note, contest.rows.map(function (r) {
      var name = contest.scope === 'grade' ? 'Grade ' + r.name : r.name;
      var meta = contest.scope === 'advisory' ? participation(r) : '';
      return row(r.rank, name, meta, r.lb, r.id ? function () { openPerson(r.id); } : null);
    }));
  }

  $('back').addEventListener('click', function () { route.pop(); drawView(); });

  // ---- Find me ----
  // Everyone is searchable, including people who haven't donated.

  var cardFor = null;   // id of the person whose card is open
  var askedFor = null;  // id the last card request was for

  function rememberedId() {
    try { var me = JSON.parse(localStorage.getItem(STORE_KEY)); return me && me.id; } catch (e) { return null; }
  }

  function drawFindMe() {
    if (cardFor === null && rememberedId()) cardFor = rememberedId();
    if (cardFor) return openCard(cardFor);
    $('card').hidden = true;
    $('findme-search').hidden = false;
    drawResults($('findme-input').value);
  }

  var searchTimer = null, searchFor = '';
  function clubCode() {
    try { return localStorage.getItem('oneTon.code') || ''; } catch (e) { return ''; }
  }

  function drawResults(search) {
    var list = $('findme-results');
    list.innerHTML = '';
    var q = search.trim().toLowerCase();
    searchFor = '';
    if (!q) return;
    var people = data.students.map(function (p) { return { id: p.id, name: p.name, meta: p.advisory + ' · Grade ' + p.grade }; })
      .concat((data.staff || []).map(function (p) { return { id: p.id, name: p.name, meta: 'Faculty and staff' }; }));
    var found = people.filter(function (p) { return p.name.toLowerCase().indexOf(q) !== -1; })
      .sort(function (a, b) { return a.name.localeCompare(b.name); }).slice(0, 30);
    // A phone that scanned a bin also searches everyone (decision 37), so a
    // student can find themselves before donating.
    var everyone = clubCode() && q.length >= 2;
    if (everyone) {
      searchFor = q;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(function () {
        api({ action: 'search', code: clubCode(), q: q }).then(function (r) {
          if (searchFor !== q) return;
          var have = {};
          found.forEach(function (p) { have[p.id] = true; });
          var more = (r.ok ? r.people || [] : []).filter(function (p) { return !have[p.id]; }).map(function (p) {
            return { id: p.id, name: p.name, meta: p.type === 'faculty' ? 'Faculty and staff' : p.advisory + ' · Grade ' + p.grade };
          });
          drawFound(found.concat(more).sort(function (x, y) { return x.name.localeCompare(y.name); }),
            'No one by that name. Try fewer letters.');
        }).catch(function () { if (searchFor === q) drawFound(found); });
      }, 300);
    }
    drawFound(found, everyone ? 'Searching…' : null);
  }

  function drawFound(found, emptyText) {
    var list = $('findme-results');
    list.innerHTML = '';
    if (!found.length) {
      var none = document.createElement('li');
      none.className = 'muted';
      none.textContent = emptyText || 'No one by that name has logged cans yet. Try fewer letters.';
      list.appendChild(none);
    }
    found.forEach(function (p) {
      var li = document.createElement('li');
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'row tappable';
      b.innerHTML = '<span class="info"><span class="name"></span><span class="meta"></span></span>';
      b.querySelector('.name').textContent = p.name;
      b.querySelector('.meta').textContent = p.meta;
      b.addEventListener('click', function () { cardFor = p.id; openCard(p.id); });
      li.appendChild(b);
      list.appendChild(li);
    });
  }

  function openCard(id) {
    $('findme-search').hidden = true;
    $('card').hidden = false;
    $('card-back').textContent = cameFrom ? '← Back' : id === rememberedId() ? 'Not you? Search again' : '← Search again';
    askedFor = id;
    $('card-name').innerHTML = '<span class="spinner small" aria-hidden="true"></span> Loading…';
    ['card-where', 'card-total', 'card-moveup'].forEach(function (k) { $(k).textContent = ''; });
    $('card-ranks').innerHTML = '';
    $('card-history').innerHTML = '';
    api({ action: 'person', person: id, code: clubCode() }).then(function (r) {
      if (askedFor !== id) return;           // a newer card was opened meanwhile
      if (!r.ok) { cardFor = null; return drawFindMe(); }
      drawCard(r);
    }).catch(function () { $('card-name').textContent = "We can't reach the leaderboard right now."; });
  }

  function addItem(list, text) {
    var li = document.createElement('li');
    li.textContent = text;
    list.appendChild(li);
  }

  function cansWord(n) { return n === 1 ? 'can' : 'cans'; }

  function drawCard(r) {
    $('card-name').textContent = r.name;
    $('card-where').textContent = r.type === 'faculty' ? 'Faculty and staff' : r.advisory + ' advisory · Grade ' + r.grade;
    $('card-total').textContent = fmt(r.totalLb) + ' lb so far';
    var ranks = $('card-ranks');
    if (!r.totalCans) {
      // Nothing logged yet: ranks would be a meaningless tie with everyone else.
      addItem(ranks, 'Not on the board yet.');
    } else if (r.type === 'faculty') {
      addItem(ranks, '#' + r.faculty.rank + ' of ' + r.faculty.of + ' on the faculty board');
    } else {
      addItem(ranks, '#' + r.advisoryRank.rank + ' of ' + r.advisoryRank.of + ' in ' + r.advisory + ' advisory');
      addItem(ranks, '#' + r.gradeRank.rank + ' of ' + r.gradeRank.of + ' in Grade ' + r.grade);
      addItem(ranks, '#' + r.school.rank + ' of ' + r.school.of + ' in the school');
    }
    var m = r.moveUp;
    if (!r.totalCans && !m) {
      $('card-moveup').textContent = 'Nobody has logged cans yet. Log yours to get on the board first.';
    } else if (!r.totalCans) {
      $('card-moveup').textContent = 'Log ' + m.cans + ' ' + cansWord(m.cans) + ' to get on the board at #' + m.rank + '.';
    } else if (!m) {
      $('card-moveup').textContent = "You're in first place.";
    } else {
      $('card-moveup').textContent = m.cans + ' more ' + cansWord(m.cans) + ' puts you at #' + m.rank +
        (m.passes > 0 ? ', past ' + m.passes + (m.passes === 1 ? ' person.' : ' people.') : '.');
    }
    var history = $('card-history');
    if (!r.history.length) addItem(history, 'Nothing logged yet.');
    r.history.slice().reverse().forEach(function (h) {
      addItem(history, longDate(h.day) + ': ' + h.cans + ' ' + cansWord(h.cans));
    });
  }

  $('findme-input').addEventListener('input', function (e) { drawResults(e.target.value); });
  $('card-back').addEventListener('click', function () {
    if (cameFrom) {
      tab = cameFrom.tab;
      route = cameFrom.route;
      cameFrom = null;
      cardFor = null;
      drawTabs();
      return drawView();
    }
    cardFor = '';               // '' means "searching", so the remembered person doesn't reopen
    $('card').hidden = true;
    $('findme-search').hidden = false;
    $('findme-input').focus();
    drawResults($('findme-input').value);
  });

  // ---- Hallway screen ----

  function daysFrom(fromDay, toDay) {
    var a = fromDay.split('-'), b = toDay.split('-');
    return Math.round((Date.UTC(+b[0], b[1] - 1, +b[2]) - Date.UTC(+a[0], a[1] - 1, +a[2])) / 86400000);
  }

  // One hallway column: white row cards like the mockup's, with a medal for
  // 1 to 3 and a round badge from 4 on, a meta line, and the pounds.
  function tvList(id, rows, label, meta) {
    var list = $(id);
    list.innerHTML = '';
    if (!rows.length) {
      var empty = document.createElement('li');
      empty.className = 'empty';
      empty.textContent = 'Nobody yet.';
      list.appendChild(empty);
    }
    // At most 8 rows so the screenshot always fits the TV (decision 22).
    var hidden = rows.slice(TV_MAX_ROWS);
    rows.slice(0, TV_MAX_ROWS).forEach(function (r) {
      var li = document.createElement('li');
      li.className = 'tv-row' + (r.rank === 1 ? ' first' : '');
      li.innerHTML = '<span class="badge"></span><span class="who"><span class="name"></span><span class="meta"></span></span>' +
        '<span class="count"><span class="lb"></span><span class="unit">lbs</span></span>';
      var badge = li.querySelector('.badge');
      badge.textContent = r.rank <= 3 ? medal(r.rank) : r.rank;
      if (r.rank <= 3) badge.classList.add('medal');
      li.querySelector('.name').textContent = label(r);
      li.querySelector('.meta').textContent = meta(r);
      li.querySelector('.lb').textContent = fmt(r.lb);
      list.appendChild(li);
    });
    if (hidden.length) {
      var more = document.createElement('li');
      more.className = 'more';
      var sameRank = hidden.every(function (r) { return r.rank === hidden[0].rank; });
      more.textContent = '+ ' + hidden.length + ' more ' + (sameRank ? 'tied at #' + hidden[0].rank : 'in the top 5');
      list.appendChild(more);
    }
  }

  function drawTv() {
    var goal = data.goalLb || 1;
    $('tv-total').textContent = fmt(data.totalLb);
    $('tv-goal').textContent = fmt(data.totalLb) + ' lbs of ' + fmt(goal) + ' lbs';
    window.ONE_TON.drawTracker({ bar: $('tv-bar'), fill: $('tv-fill'), ticks: $('tv-marks'), pct: $('tv-pct') }, data);

    // Short boards (decision 21): all grades, the top 5 advisories and the top 5
    // students, with everyone tied at #5 included. Names follow the switch.
    var top5 = function (rows) { return rows.filter(function (r) { return r.total > 0 && r.rank <= 5; }); };
    var people = function (n) { return n + (n === 1 ? ' student' : ' students'); };
    tvList('tv-students', top5(data.topStudents), function (s) { return s.name; },
      function (s) { return 'Grade ' + s.grade + ' · ' + s.advisory; });
    tvList('tv-advisories', top5(data.advisories), function (a) { return a.name; },
      function (a) { return 'Grade ' + a.grade + ' · ' + people(a.size); });
    tvList('tv-grades', data.grades.filter(function (g) { return g.total > 0; }), function (g) { return 'Grade ' + g.name; },
      function (g) { return people(g.size); });

    // A screenshot with no date makes people doubt the number.
    var today = todayKey();
    var stamp;
    if (launch() && today < launch()) {
      stamp = 'The drive starts ' + longDate(launch()) + '.';
    } else if (data.endDay && today > data.endDay) {
      stamp = 'Final total. The drive ended ' + longDate(data.endDay) + '.';
    } else {
      stamp = 'Standings as of ' + longDate(today);
      if (launch() && data.endDay) {
        stamp += ', day ' + (daysFrom(launch(), today) + 1) + ' of ' + (daysFrom(launch(), data.endDay) + 1);
      }
    }
    $('tv-stamp').textContent = stamp;
    $('loading').hidden = true;
    $('tv').hidden = false;
  }

  // ---- Loading and refreshing ----

  function load() {
    return api({ action: 'leaderboard' }).then(function (reply) {
      if (!reply.ok) throw new Error('not ok');
      data = reply;
      if (TV) return drawTv();
      $('loading').hidden = true;
      $('error').hidden = true;
      $('board').hidden = false;
      drawTracker();
      drawRaceBox();
      drawTabs();
      drawView();
      $('updated').textContent = 'Updated ' + new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) +
        '. Refreshes every 2 minutes.';
    }).catch(function () {
      if (!data) { $('loading').hidden = true; $('error').hidden = false; }
    });
  }

  if (TV) document.body.classList.add('tv');
  load();
  if (!TV) setInterval(load, REFRESH_MS);
})();
