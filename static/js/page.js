// Page behaviour: light/dark theme (follows the system until the reader picks one), themed media swap (every element with
// class "themed" declares data-light / data-dark sources), autoplay nudges for mobile browsers, BibTeX copy.
(function () {
  var root = document.documentElement;
  var KEY = 'sfr-theme';
  var btn = document.getElementById('theme-toggle');
  var icon = document.getElementById('theme-icon');
  function osDark() { return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches; }
  function stored() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function theme() { return root.getAttribute('data-theme') || 'light'; }

  function swapVideo(el, src) {
    var pos = el.currentTime;
    if (el._seek) { el.removeEventListener('loadedmetadata', el._seek); el._seek = null; }
    el.setAttribute('src', src);
    el.load();
    if (el.hasAttribute('autoplay')) el.play().catch(function () {});
    var seek = function () {
      el.removeEventListener('loadedmetadata', seek);
      if (el._seek === seek) el._seek = null;
      if (el.getAttribute('src') !== src) return;
      if (pos && isFinite(el.duration) && el.duration > 0) el.currentTime = pos % el.duration;
      if (el.hasAttribute('autoplay')) el.play().catch(function () {});
    };
    el._seek = seek;
    el.addEventListener('loadedmetadata', seek);
  }

  function apply(t) {
    root.setAttribute('data-theme', t);
    if (icon) icon.className = (t === 'dark') ? 'fas fa-sun' : 'fas fa-moon';
    document.querySelectorAll('.themed').forEach(function (el) {
      var src = el.getAttribute('data-' + t);
      if (!src || el.getAttribute('src') === src) return;
      if (el.tagName === 'VIDEO') swapVideo(el, src); else el.setAttribute('src', src);
    });
    window.dispatchEvent(new CustomEvent('sfr-theme', { detail: t }));
  }
  // Fetch the other theme's images once the page has loaded, so the light/dark switch does not flash (as on the 4DPS
  // page). Images only: themed figures and the Related Work clip posters. Videos are never prefetched.
  window.addEventListener('load', function () {
    setTimeout(function () {
      var seen = {};
      var get = function (s) { if (s && !seen[s]) { seen[s] = 1; var im = new Image(); im.src = s; } };
      document.querySelectorAll('img.themed').forEach(function (el) {
        ['light', 'dark'].forEach(function (t) { var s = el.getAttribute('data-' + t); if (s !== el.getAttribute('src')) get(s); });
      });
      document.querySelectorAll('video[data-light-poster]').forEach(function (el) {
        ['light', 'dark'].forEach(function (t) { var s = el.getAttribute('data-' + t + '-poster'); if (s !== el.getAttribute('poster')) get(s); });
      });
    }, 800);
  });
  window.sfrTheme = theme;
  window.sfrApplyThemed = function () { apply(theme()); };
  apply(stored() || (osDark() ? 'dark' : 'light'));
  if (btn) btn.addEventListener('click', function () {
    var next = (theme() === 'dark') ? 'light' : 'dark';
    try { localStorage.setItem(KEY, next); } catch (e) {}
    apply(next);
  });
  if (window.matchMedia) window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () {
    if (!stored()) apply(osDark() ? 'dark' : 'light');
  });

  // iOS pauses or never starts autoplay clips that are off screen, and Low Power Mode blocks autoplay until a gesture:
  // nudge every autoplay clip as it enters the viewport, and once on the first touch.
  var clips = Array.prototype.slice.call(document.querySelectorAll('video[autoplay]'));
  function nudge(v) { if (v.paused) v.play().catch(function () {}); }
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) nudge(e.target); });
    }, { threshold: 0.1 });
    clips.forEach(function (v) { io.observe(v); });
  }
  var unlock = function () { clips.forEach(nudge); };
  document.addEventListener('touchend', unlock, { once: true, passive: true });
  document.addEventListener('pointerdown', unlock, { once: true, passive: true });

  var copy = document.getElementById('bib-copy'), bib = document.getElementById('bibtex');
  if (copy && bib) copy.addEventListener('click', function () {
    var txt = bib.innerText;
    var done = function () { copy.textContent = 'Copied'; setTimeout(function () { copy.textContent = 'Copy'; }, 1500); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(txt).then(done, function () {});
    else { var r = document.createRange(); r.selectNodeContents(bib); var s = getSelection(); s.removeAllRanges(); s.addRange(r); try { document.execCommand('copy'); done(); } catch (e) {} }
  });
})();

(function () {
  document.querySelectorAll(".ds-toggle").forEach((box) => {
    const btns = box.querySelectorAll(".ds-btn"), panes = box.querySelectorAll(".ds-pane");
    btns.forEach((b) => b.addEventListener("click", () => {
      btns.forEach((x) => { const on = x === b; x.classList.toggle("is-on", on); x.setAttribute("aria-pressed", on ? "true" : "false"); });
      panes.forEach((p) => { p.hidden = p.dataset.ds !== b.dataset.ds; });
    }));
  });
})();
