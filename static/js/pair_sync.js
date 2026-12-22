// Plays the two tiles of a .seq-pair in turn: the left one, then the right one, then the left again. The waiting tile is
// faded. Playback runs only while the pair is on screen, and restarts the active tile after a theme switch.
(function () {
  document.querySelectorAll('.seq-pair').forEach(function (box) {
    var v = Array.prototype.slice.call(box.querySelectorAll('video'));
    if (v.length !== 2) return;
    var active = 0, visible = false;
    function mark() { v.forEach(function (x, i) { x.classList.toggle('is-waiting', i !== active); }); }
    function play(i) {
      active = i; mark();
      var x = v[i]; x.muted = true;
      try { if (x.readyState >= 1) x.currentTime = 0; } catch (e) {}
      var p = x.play(); if (p && p.catch) p.catch(function () {});
    }
    v.forEach(function (x, i) {
      x.loop = false;
      x.addEventListener('ended', function () { if (visible) play(1 - i); });
    });
    mark();
    window.addEventListener('sfr-theme', function () { if (visible) setTimeout(function () { play(active); }, 50); });
    if (!('IntersectionObserver' in window)) { visible = true; play(0); return; }
    new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        visible = e.isIntersecting;
        if (visible) play(active); else v.forEach(function (x) { x.pause(); });
      });
    }, { threshold: 0.3 }).observe(box);
    ['touchstart', 'click'].forEach(function (ev) {
      window.addEventListener(ev, function () { if (visible && v[active].paused) play(active); }, { once: true, passive: true });
    });
  });
})();
