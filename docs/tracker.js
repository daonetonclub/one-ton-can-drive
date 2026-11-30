// The One Ton tracker bar, shared by the home page, the leaderboard and the
// hallway screen: green-to-gold bar, milestone marks with a star once
// reached, and "% to the ton". The first time a page draws it, the bar grows
// from empty and reached stars pop in; later redraws just move it.

(function () {
  var fmt = function (n) { return Number(n).toLocaleString('en-US'); };
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // els: { bar, fill, ticks, pct } (pct optional). data: { totalLb, goalLb, milestones }.
  // opts.animate: grow from empty this time.
  window.ONE_TON.drawTracker = function (els, data, opts) {
    var goal = data.goalLb || 1;
    var total = data.totalLb || 0;
    var scale = Math.max(goal, total);          // past the goal, the scale grows
    var target = (100 * total / scale) + '%';
    var animate = opts && opts.animate && !reduceMotion;

    els.bar.classList.toggle('over', total > goal);
    els.ticks.innerHTML = '';
    var ticks = (data.milestones || []).map(function (m) {
      var tick = document.createElement('span');
      tick.className = 'ton-tick';
      tick.style.left = (100 * m / scale) + '%';
      tick.innerHTML = '<span class="mark"></span><span class="lab"></span>';
      tick.querySelector('.lab').textContent = fmt(m);
      els.ticks.appendChild(tick);
      return { el: tick, reached: total >= m, at: m / scale };
    });

    if (animate) {
      els.fill.style.transition = 'none';
      els.fill.style.width = '0%';
      void els.fill.offsetWidth;                // start from empty
      els.fill.style.transition = '';
      ticks.forEach(function (t) {
        if (t.reached) t.el.style.transitionDelay = (t.at * 0.9).toFixed(2) + 's';
      });
      requestAnimationFrame(function () {
        els.fill.style.width = target;
        ticks.forEach(function (t) { if (t.reached) t.el.classList.add('reached'); });
      });
    } else {
      els.fill.style.width = target;
      ticks.forEach(function (t) { if (t.reached) t.el.classList.add('reached'); });
    }

    if (els.pct) {
      var next = (data.milestones || []).filter(function (m) { return m > total; })[0];
      els.pct.textContent = Math.floor(100 * total / goal) + '% to the ton' + (next ? ' · next milestone ' + fmt(next) + ' lb' : '');
    }
  };
})();
