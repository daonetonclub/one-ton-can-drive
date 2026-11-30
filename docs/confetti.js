// A confetti burst in the site's colours, for "You're in.": two cannons from
// the bottom corners and a pop in the middle, about 2.5 seconds, then the
// canvas is removed. Skipped when the phone asks for
// reduced motion. Never blocks taps (pointer-events: none).

(function () {
  var COLOURS = ['#2A4C31', '#A07C22', '#D9B44A', '#7FA184', '#C8553D', '#E8EFE6'];
  var LIFE = 2500;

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
    var power = Math.max(h, 500) / 40;
    for (var i = 0; i < 180; i++) {
      var from = i % 3;                 // 0 left cannon, 1 right cannon, 2 middle pop
      var x = from === 0 ? 0 : from === 1 ? w : w / 2;
      var y = from === 2 ? h * 0.3 : h;
      var vx = from === 0 ? 2 + Math.random() * 7 : from === 1 ? -2 - Math.random() * 7 : (Math.random() - 0.5) * 14;
      var vy = from === 2 ? -Math.random() * 10 - 3 : -power * (0.7 + Math.random() * 0.5);
      pieces.push({
        x: x, y: y, vx: vx, vy: vy,
        size: 7 + Math.random() * 7, turn: Math.random() * Math.PI, spin: (Math.random() - 0.5) * 0.35,
        colour: COLOURS[i % COLOURS.length]
      });
    }

    var start = null;
    function frame(t) {
      if (start === null) start = t;
      var age = t - start;
      ctx.clearRect(0, 0, w, h);
      pieces.forEach(function (p) {
        p.vy += 0.32;                 // gravity
        p.vx *= 0.985; p.vy = Math.min(p.vy, 6);   // drift down like paper
        p.x += p.vx; p.y += p.vy; p.turn += p.spin;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, (LIFE - age) / 700));   // fade in the last 0.7 s
        ctx.translate(p.x, p.y);
        ctx.rotate(p.turn);
        ctx.fillStyle = p.colour;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      });
      if (age < LIFE) requestAnimationFrame(frame);
      else canvas.remove();
    }
    requestAnimationFrame(frame);
  };
})();
