// The home page: the date pill and the mini tracker come from the Sheet.
// The server can take a few seconds to wake up, so the last values seen are
// remembered on this device and shown at once; on a first visit they fade in.
// The tagline is fixed text, so nothing jumps in later.

(function () {
  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (n) { return Number(n).toLocaleString('en-US'); };
  var STORE_KEY = 'oneTon.home';
  var drawnOnce = false;

  function shortDate(day) {
    var p = day.split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]))
      .toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function daysUntil(day) {
    var a = todayKey().split('-'), b = day.split('-');
    return Math.round((Date.UTC(+b[0], b[1] - 1, +b[2]) - Date.UTC(+a[0], a[1] - 1, +a[2])) / 86400000);
  }

  // v: { start, end, totalLb, goalLb, milestones }
  function draw(v) {
    if (v.start && v.end) {
      $('eyebrow').textContent = 'Durham Academy · ' + shortDate(v.start) + ' to ' + shortDate(v.end);
      $('eyebrow').classList.remove('pending');
    }
    if (typeof v.totalLb !== 'number' || !v.goalLb) return;
    $('mini').hidden = false;
    $('mini-figures').textContent = fmt(v.totalLb) + ' lbs of ' + fmt(v.goalLb) + ' lbs';
    window.ONE_TON.drawTracker({ bar: $('mini-bar'), fill: $('mini-fill'), ticks: $('mini-marks'), pct: $('mini-pct') },
      v, { animate: !drawnOnce });
    drawnOnce = true;
    if (v.start && todayKey() < v.start) {
      var left = daysUntil(v.start);
      $('mini-pct').textContent = 'Starts ' + shortDate(v.start) + ' · ' + left + (left === 1 ? ' day to go' : ' days to go');
    }
  }

  var saved = null;
  try { saved = JSON.parse(localStorage.getItem(STORE_KEY)); } catch (e) { /* nothing remembered yet */ }
  if (saved) draw(saved);

  window.ONE_TON.call({ action: 'leaderboard' })
    .then(function (data) {
      if (!data.ok) return;
      var v = { start: data.launchDay || data.startDay, end: data.endDay,   // the announced start, not the practice one
                totalLb: data.totalLb, goalLb: data.goalLb, milestones: data.milestones };
      var changed = !saved || JSON.stringify(saved) !== JSON.stringify(v);
      if (changed) draw(v);
      try { localStorage.setItem(STORE_KEY, JSON.stringify(v)); } catch (e) { /* private mode */ }
    })
    .catch(function () {
      if (!saved) { $('eyebrow').textContent = 'Durham Academy'; $('eyebrow').classList.remove('pending'); }
    });
})();
