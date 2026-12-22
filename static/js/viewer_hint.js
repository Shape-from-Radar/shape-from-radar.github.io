// 3D viewer hint: a translucent card over every pane ("Drag to rotate", zoom, pan) until the reader first touches,
// drags or scrolls inside the viewer. The card ignores the pointer, so that first gesture already moves the view.
(function () {
  var grid = document.getElementById('geo-grid');
  if (!grid) return;
  var done = false;
  var touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  var ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" ' +
    'stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 4v5h-5"/><path d="M12 8v4l2.5 2.5"/></svg>';
  var TEXT = touch ? '<b>Drag</b> to rotate<br><b>Pinch</b> to zoom<br><b>Two fingers</b> to pan'
                   : '<b>Drag</b> to rotate<br><b>Scroll</b> to zoom<br><b>Right-drag</b> to pan';
  function add() {
    if (done) return;
    grid.querySelectorAll('.pane').forEach(function (p) {
      if (p.querySelector('.pane-hint') || !p.querySelector('canvas')) return;   // not on the loading / message pane
      var h = document.createElement('div'); h.className = 'pane-hint';
      h.innerHTML = '<div class="pane-hint-card">' + ICON + '<span>' + TEXT + '</span></div>';
      p.appendChild(h);
    });
  }
  function dismiss() {
    if (done) return;
    done = true;
    window.sfrViewerDemo = false;   // viewer.js stops the sway; the view stays where the sway left it
    grid.querySelectorAll('.pane-hint').forEach(function (h) {
      h.classList.add('is-gone');
      setTimeout(function () { if (h.parentNode) h.parentNode.removeChild(h); }, 400);
    });
  }
  new MutationObserver(add).observe(grid, { childList: true });
  add();
  ['pointerdown', 'wheel', 'touchstart'].forEach(function (ev) { grid.addEventListener(ev, dismiss, { passive: true }); });
  var reset = document.getElementById('geo-reset');
  if (reset) reset.addEventListener('click', dismiss);
})();
