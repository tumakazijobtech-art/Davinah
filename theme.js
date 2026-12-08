/* Light / dark theme switcher.
   Load in <head> (no defer) so the saved theme applies before first paint. */
(function () {
  var KEY = 'planner-theme';
  var root = document.documentElement;
  var meta = null;
  var LIGHT_COLOR = '#5b3a78', DARK_COLOR = '#141218';

  function stored() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }
  function systemPrefersDark() {
    return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches;
  }
  function current() { return root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; }

  function apply(theme) {
    root.setAttribute('data-theme', theme);
    if (!meta) meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? DARK_COLOR : LIGHT_COLOR);
    var label = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
    document.querySelectorAll('[data-theme-toggle]').forEach(function (b) {
      b.setAttribute('aria-label', label);
      b.setAttribute('title', label);
      b.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
    });
  }

  // Apply immediately (before body renders) to avoid a light flash
  apply(stored() || (systemPrefersDark() ? 'dark' : 'light'));

  function makeButton(extraClass) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'theme-toggle' + (extraClass ? ' ' + extraClass : '');
    b.setAttribute('data-theme-toggle', '');
    b.innerHTML =
      '<svg class="i ti-moon" aria-hidden="true"><use href="#i-moon"/></svg>' +
      '<svg class="i ti-sun" aria-hidden="true"><use href="#i-sun"/></svg>';
    return b;
  }

  function mount() {
    var tr = document.querySelector('.topright');
    if (tr && !tr.querySelector('[data-theme-toggle]')) tr.insertBefore(makeButton(), tr.firstChild);
    var login = document.getElementById('login');
    if (login && !login.querySelector('[data-theme-toggle]')) login.appendChild(makeButton('floating'));
    apply(current());
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();

  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('[data-theme-toggle]');
    if (!btn) return;
    var next = current() === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(KEY, next); } catch (err) {}
    apply(next);
  });

  // Follow the OS setting until the user picks one manually
  if (window.matchMedia) {
    var mq = matchMedia('(prefers-color-scheme: dark)');
    var onChange = function (e) { if (!stored()) apply(e.matches ? 'dark' : 'light'); };
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else if (mq.addListener) mq.addListener(onChange);
  }
})();