// How it works: fills in the bins, the food bank and the most wanted cans from the Config tab.
// The page keeps its "coming soon" text if they aren't set or the server never answers.

(function () {
  var $ = function (id) { return document.getElementById(id); };

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  // The server can take a few seconds to wake up. So the last bins and food
  // bank seen are remembered on this device and shown at once; on a first
  // visit those two boxes fade in when the answer comes, instead of showing
  // "coming soon" and then jumping to the real text.
  var STORE_KEY = 'oneTon.how';
  var foodBox = $('food-bank'), binBox = $('bin-list');
  var placeholderFood = foodBox.innerHTML, placeholderBins = binBox.innerHTML;
  var boxes = [foodBox.parentNode, binBox, $('wanted')];

  function reveal() { boxes.forEach(function (b) { b.classList.remove('pending'); }); }

  // v: { foodBank, foodBankUrl, bins, wanted }
  function draw(v) {
    var wanted = v.wanted || [];
    $('wanted').hidden = !wanted.length;
    $('wanted-intro').textContent = 'All cans are welcome. These help ' + (v.foodBank || 'the food bank') + ' the most:';
    $('wanted-list').innerHTML = '';
    // Lines that say what NOT to bring ("No glass jars", "Please skip: ...")
    // get their own look, so they don't read like wanted items.
    wanted.forEach(function (w) {
      $('wanted-list').appendChild(el('li', /^(no |please skip|skip\b|don'?t |do not )/i.test(w) ? 'skip' : '', w));
    });

    if (v.foodBank) {
      foodBox.innerHTML = '';
      foodBox.appendChild(el('strong', '', 'Where it goes: '));
      foodBox.appendChild(document.createTextNode('every can goes to '));
      var name = el(v.foodBankUrl ? 'a' : 'span', '', v.foodBank);
      if (v.foodBankUrl) { name.href = v.foodBankUrl; name.target = '_blank'; name.rel = 'noopener'; }
      foodBox.appendChild(name);
      foodBox.appendChild(document.createTextNode(', which gets food to families in our area.'));
    } else {
      foodBox.innerHTML = placeholderFood;
    }
    var bins = v.bins || [];
    if (!bins.length) { binBox.innerHTML = placeholderBins; return; }
    binBox.innerHTML = '';
    bins.forEach(function (b) {
      var row = el('div', 'bin-row');
      row.appendChild(el('span', 'pin', '📍'));
      var text = el('div');
      text.appendChild(el('div', 'place', b.place));
      if (b.detail) text.appendChild(el('div', 'detail', b.detail));
      row.appendChild(text);
      binBox.appendChild(row);
    });
  }

  var saved = null;
  try { saved = JSON.parse(localStorage.getItem(STORE_KEY)); } catch (e) { /* nothing remembered yet */ }
  if (saved) { draw(saved); reveal(); }
  // If the server never answers, show the "coming soon" text after a while.
  setTimeout(reveal, 8000);

  window.ONE_TON.call({ action: 'leaderboard' })
    .then(function (data) {
      if (!data.ok) return;
      var v = { foodBank: data.foodBank || '', foodBankUrl: data.foodBankUrl || '', bins: data.bins || [], wanted: data.wantedCans || [] };
      if (!saved || JSON.stringify(saved) !== JSON.stringify(v)) draw(v);
      try { localStorage.setItem(STORE_KEY, JSON.stringify(v)); } catch (e) { /* private mode */ }
    })
    .catch(function () { /* keep the "coming soon" text */ })
    .then(reveal);
})();
