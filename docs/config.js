// Where the page finds the program behind it. This address never changes:
// always update the existing deployment, never make a new one.
window.ONE_TON = {
  api: 'https://script.google.com/macros/s/AKfycbwc4fukEa6Jh_hT4Qhl1_Bt3mZvgFsDJb1kU7FMVnyzrSAeZZrEqOAxVerIdW_zchk/exec',
  organizerEmail: 'daonetonclub@gmail.com',
  // OFFLINE (7 December 2026): the school asked us to take the site down
  // until student names are handled privately (decision 35). While true,
  // every page shows only the notice below and asks the server for nothing.
  offline: false
};

if (window.ONE_TON.offline) {
  document.body.classList.add('offline');
  var notice = document.createElement('section');
  notice.className = 'offline-notice';
  notice.innerHTML = '<h1 class="screen-title">The One Ton Can Drive</h1>' +
    '<p>This site is offline for a few days while we make a change to keep student information private.</p>' +
    '<p>The drive still starts January 19. Questions? Email the One Ton Club at daonetonclub@gmail.com.</p>';
  var main = document.querySelector('main');
  if (main) main.appendChild(notice);
}

// Every request goes as a plain address (GET with the details in the query).
// A POST body can be dropped when the browser is signed into Google and
// follows Google's extra redirects; the program then sees an empty request
// ("Unknown action"). The address survives those redirects.
window.ONE_TON.call = function (params) {
  if (window.ONE_TON.offline) return new Promise(function () {});   // never asks the server
  var query = Object.keys(params).map(function (k) {
    return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]);
  }).join('&');
  return fetch(window.ONE_TON.api + '?' + query, { method: 'GET', redirect: 'follow', cache: 'no-store' })
    .then(function (res) { return res.json(); });
};
