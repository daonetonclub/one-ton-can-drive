// A short confetti burst in the site's colours, for "You're in." About 1.5
// seconds, then the canvas is removed. Skipped when the phone asks for
// reduced motion. Never blocks taps (pointer-events: none).

(function () {
  var COLOURS = ['#2A4C31', '#A07C22', '#F4ECD6', '#7FA184', '#E8EFE6'];

  window.ONE_TON.confetti = function () {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var canvas = document.createElement('canvas');
    canvas.className = 'confetti';
    canvas.setAttribute('aria-hidden', 'true');
    var w = canvas.width = window.innerWidth;
    var h = canvas.height = window.innerHeight;
    document.body.appendChild(canvas);
    var ctx = canvas.getContext('2d');

    var pieces = [];
    for (var i = 0; i < 90; i++) {
      pieces.push({
        x: w / 2, y: h * 0.32,
        vx: (Math.random() - 0.5) * 12, vy: -Math.random() * 11 - 4,
        size: 5 + Math.random() * 6, turn: Math.random() * Math.PI, spin: (Math.random() - 0.5) * 0.3,
        colour: COLOURS[i % COLOURS.length]
      });
    }

    var start = null;
    function frame(t) {
      if (start === null) start = t;
      var age = t - start;
      ctx.clearRect(0, 0, w, h);
      pieces.forEach(function (p) {
        p.vy += 0.35;                 // gravity
        p.vx *= 0.99;
        p.x += p.vx; p.y += p.vy; p.turn += p.spin;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - age / 1500);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.turn);
        ctx.fillStyle = p.colour;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      });
      if (age < 1500) requestAnimationFrame(frame);
      else canvas.remove();
    }
    requestAnimationFrame(frame);
  };
})();
