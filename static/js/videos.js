// Radar-image players: one MP4 per sequence, one frame per rotation (or held-out view). Step, play, scrub, speed and a
// "Rotation k / n" read-out; the per-sequence numbers below the player follow the selection.
(function () {
  const D = window.SFR_DATA;
  document.querySelectorAll("[data-videos]").forEach((root) => {
    const list = D[root.dataset.videos];
    const sel = root.querySelector("select"), vid = root.querySelector("video"), out = root.querySelector(".readout");
    const play = root.querySelector(".play"), prev = root.querySelector(".prev"), next = root.querySelector(".next");
    const slider = root.querySelector("input[type=range]"), rate = root.querySelector(".rate"), nums = root.querySelector(".vnums");
    list.forEach((s) => { const o = document.createElement("option"); o.value = s.name; o.textContent = `${s.dataset}: ${s.name}`; sel.appendChild(o); });
    let cur = list[0];
    const idx = () => Math.min(cur.n - 1, Math.floor(vid.currentTime * cur.fps + 1e-3));
    const seek = (i) => { i = Math.max(0, Math.min(cur.n - 1, i)); vid.currentTime = (i + 0.5) / cur.fps; };
    const upd = () => { const i = idx(); out.textContent = `${cur.unit} ${i + 1} / ${cur.n}`; slider.value = i; };
    function load(s) {
      cur = s; vid.src = s.video; slider.max = s.n - 1; slider.value = 0; vid.playbackRate = +rate.value;
      if (nums) nums.innerHTML = s.nums_html || ""; upd();
    }
    sel.addEventListener("change", () => load(list.find((x) => x.name === sel.value)));
    play.addEventListener("click", () => { if (vid.paused) vid.play(); else vid.pause(); });
    // The read-out follows the shown frame: timeupdate fires only every ~250 ms, so while playing it is also refreshed
    // every animation frame, and once more when playback pauses (else it can lag one rotation at 2x).
    const tick = () => { upd(); if (!vid.paused && !vid.ended) requestAnimationFrame(tick); };
    vid.addEventListener("play", () => { play.textContent = "Pause"; requestAnimationFrame(tick); });
    vid.addEventListener("pause", () => { play.textContent = "Play"; upd(); });
    prev.addEventListener("click", () => { vid.pause(); seek(idx() - 1); });
    next.addEventListener("click", () => { vid.pause(); seek(idx() + 1); });
    slider.addEventListener("input", () => { vid.pause(); seek(+slider.value); });
    rate.addEventListener("change", () => { vid.playbackRate = +rate.value; });
    vid.addEventListener("timeupdate", upd); vid.addEventListener("seeked", upd);
    vid.addEventListener("loadedmetadata", () => { vid.playbackRate = +rate.value; upd(); });
    vid.addEventListener("error", () => { out.textContent = "This browser could not decode the video (H.264); please try another browser."; });
    load(cur);
  });
})();
