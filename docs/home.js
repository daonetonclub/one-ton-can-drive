// The home page. The date pill comes from the Sheet. The server can take a
// few seconds to wake up, so the last dates seen are remembered on this
// device and shown at once; on a first visit the pill fades in when ready.
// The tagline is fixed text, so nothing jumps in later.

(function () {
  var $ = function (id) { return document.getElementById(id); };
  var STORE_KEY = 'oneTon.homeDates';

  function shortDate(day) {
    var p = day.split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]))
      .toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  function showDates(start, end) {
    $('eyebrow').textContent = 'Durham Academy · ' + shortDate(start) + ' to ' + shortDate(end);
    $('eyebrow').classList.remove('pending');
  }

  try {
    var saved = JSON.parse(localStorage.getItem(STORE_KEY));
    if (saved && saved.start && saved.end) showDates(saved.start, saved.end);
  } catch (e) { /* nothing remembered yet */ }

  window.ONE_TON.call({ action: 'leaderboard' })
    .then(function (data) {
      if (!data.ok) return;
      var start = data.launchDay || data.startDay;   // the announced start, not the practice one
      if (!start || !data.endDay) return;
      showDates(start, data.endDay);
      try { localStorage.setItem(STORE_KEY, JSON.stringify({ start: start, end: data.endDay })); } catch (e) { /* private mode */ }
    })
    .catch(function () { $('eyebrow').textContent = 'Durham Academy'; $('eyebrow').classList.remove('pending'); });
})();
