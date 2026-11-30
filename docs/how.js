// How it works: fills in the bins and the food bank from the Config tab.
// The page keeps its "coming soon" text if they aren't set or the server is slow.

(function () {
  var $ = function (id) { return document.getElementById(id); };

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  window.ONE_TON.call({ action: 'leaderboard' })
    .then(function (data) {
      if (!data.ok) return;
      if (data.foodBank) {
        var note = $('food-bank');
        note.innerHTML = '';
        note.appendChild(el('strong', '', 'Where it goes: '));
        note.appendChild(document.createTextNode('every can goes to '));
        var name = el(data.foodBankUrl ? 'a' : 'span', '', data.foodBank);
        if (data.foodBankUrl) { name.href = data.foodBankUrl; name.target = '_blank'; name.rel = 'noopener'; }
        note.appendChild(name);
        note.appendChild(document.createTextNode(', which gets food to families in our area.'));
      }
      var bins = data.bins || [];
      if (!bins.length) return;
      var list = $('bin-list');
      list.innerHTML = '';
      bins.forEach(function (b) {
        var row = el('div', 'bin-row');
        row.appendChild(el('span', 'pin', '📍'));
        var text = el('div');
        text.appendChild(el('div', 'place', b.place));
        if (b.detail) text.appendChild(el('div', 'detail', b.detail));
        row.appendChild(text);
        list.appendChild(row);
      });
    })
    .catch(function () { /* keep the "coming soon" text */ });
})();
