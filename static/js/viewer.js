// 3D geometry viewer. Clouds are loaded lazily as static/clouds/<name>.js (a script tag, so the page also works from file://).
// World frame of the data: the radar frame (z up), mapped to three.js y-up as (x, z, -y).
(function () {
  const T = window.THREE;
  const D = window.SFR_DATA;
  const ERR = ["#1b3a6b", "#2f7fb5", "#9ac7d6", "#f2b06b", "#d4522a", "#8c1d18"];   // distance to LiDAR, 0-25 cm
  const GREY = ["#3d3f46", "#8d9099", "#d4d6dc"];                                      // LiDAR ramp by height
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const ramp = (stops, t, out, k) => {
    t = Math.min(1, Math.max(0, t)); const n = stops.length - 1, f = t * n, i = Math.min(n - 1, Math.floor(f)), u = f - i;
    const a = stops[i], b = stops[i + 1]; out[k] = a[0] + (b[0] - a[0]) * u; out[k + 1] = a[1] + (b[1] - a[1]) * u; out[k + 2] = a[2] + (b[2] - a[2]) * u;
  };
  const ERRS = ERR.map(hex), GREYS = GREY.map(hex);
  const pending = {}, store = {};
  window.SFR = window.SFR || {};
  window.SFR.cloud = function (key, meta, b64) {
    const bin = atob(b64), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const out = {};
    for (const m of Object.keys(meta.clouds)) {
      const c = meta.clouds[m], n = c.n_shown;
      const dv = new DataView(u8.buffer, c.offset, c.bytes);
      const pos = new Float32Array(3 * n), col = new Float32Array(3 * n);
      // radar frame (x, y, z; z up) -> three.js y-up frame (x, z, -y)
      const SLOT = [0, 2, 1], SIGN = [1, -1, 1];
      for (let ax = 0; ax < 3; ax++) {
        let acc = 0;
        for (let i = 0; i < n; i++) { acc = (acc + dv.getInt16(2 * (ax * n + i), true)) << 16 >> 16; pos[3 * i + SLOT[ax]] = SIGN[ax] * (c.lo[ax] + acc * meta.qpos); }
      }
      for (let i = 0; i < n; i++) {
        if (c.has_d) ramp(ERRS, dv.getUint8(6 * n + i) * meta.qd / 0.25, col, 3 * i);
        else ramp(GREYS, 1 - (pos[3 * i + 1] - meta.z[0]) / (meta.z[1] - meta.z[0]), col, 3 * i);
      }
      out[m] = { pos, col, n };
    }
    store[key] = { meta, clouds: out }; window.SFR._store = store;
    (pending[key] || []).forEach((f) => f(store[key])); delete pending[key];
  };
  function load(key, file) {
    return new Promise((res, rej) => {
      if (store[key]) return res(store[key]);
      (pending[key] = pending[key] || []).push(res);
      if (pending[key].length > 1) return;
      const s = document.createElement("script"); s.src = file; s.onerror = () => rej(new Error("missing " + file));
      document.head.appendChild(s);
    });
  }

  const root = document.getElementById("geo");
  if (!root) return;
  const sel = document.getElementById("geo-seq"), grid = document.getElementById("geo-grid"), chips = document.getElementById("geo-methods");
  const sizeIn = document.getElementById("geo-size"), resetBtn = document.getElementById("geo-reset"), syncIn = document.getElementById("geo-sync");
  const numsEl = document.getElementById("geo-nums");
  const M = D.methods;                     // [{key, label}], in display order
  let active = D.default_methods.slice(), panes = [], current = null, renderer = null, glOk = true;
  try { renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false }); } catch (e) { glOk = false; }
  // Linked (default): ONE camera and ONE OrbitControls over the whole grid, so every pane shows exactly the same view.
  // Unlinked: each pane gets its own camera + controls, starting from the shared view.
  // OrbitControls defaults with damping; three.js y-up frame (radar (x, y, z) -> (x, z, -y)).
  let shared = null;                         // {cam, ctl} when linked
  const newCam = () => new T.PerspectiveCamera(30, 4 / 3, 0.05, 200);
  const newCtl = (cam, el) => { const c = new T.OrbitControls(cam, el); c.enableDamping = true; c.addEventListener("change", markDirty); return c; };
  let dirty = true;
  let demoBase = null, demoT0 = 0;   // demo sway state (see demo())
  function markDirty() { dirty = true; }

  M.forEach((m) => {
    const l = document.createElement("label"); l.className = "chip";
    l.innerHTML = `<input type="checkbox" ${active.includes(m.key) ? "checked" : ""}> ${m.label}`;
    l.querySelector("input").addEventListener("change", (e) => {
      active = M.map((x) => x.key).filter((k) => k === m.key ? e.target.checked : active.includes(k)); build(false);
    });
    chips.appendChild(l);
  });
  D.geo_seqs.forEach((s) => { const o = document.createElement("option"); o.value = s.name; o.textContent = `${s.dataset}: ${s.name}`; sel.appendChild(o); });
  sel.addEventListener("change", () => show(sel.value));
  sizeIn.addEventListener("input", () => { panes.forEach((p) => { p.mat.size = +sizeIn.value; }); markDirty(); });
  resetBtn.addEventListener("click", () => { if (!current) return; if (shared) resetCam(shared.cam, shared.ctl); panes.forEach((p) => { if (p.ctl) resetCam(p.cam, p.ctl); }); markDirty(); });
  syncIn.addEventListener("change", () => build(false));
  new MutationObserver(markDirty).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", markDirty);
  addEventListener("resize", markDirty);

  function bg() { return getComputedStyle(document.documentElement).getPropertyValue("--tile-bg").trim() || "#f5f5f7"; }
  function resetCam(cam, ctl) {
    const c = current.meta.camera, a = c.azimuth_deg * Math.PI / 180, e = c.elevation_deg * Math.PI / 180;
    const Y = (x, y, z) => [x, z, -y];                       // radar frame -> three.js y-up frame
    const t = c.target, eye = [t[0] + c.distance * Math.cos(e) * Math.cos(a), t[1] + c.distance * Math.cos(e) * Math.sin(a), t[2] + c.distance * Math.sin(e)];
    cam.fov = c.fov_deg; cam.position.set(...Y(...eye)); ctl.target.set(...Y(...t));
    cam.updateProjectionMatrix();
    ctl.enableDamping = false; ctl.update(); ctl.enableDamping = true;   // no inertia carried over from before the reset
  }
  function viewOf() {                        // the view to start new controls from: the shared one, else the first pane's
    if (shared) return { pos: shared.cam.position.clone(), tgt: shared.ctl.target.clone() };
    if (panes.length && panes[0].ctl) return { pos: panes[0].cam.position.clone(), tgt: panes[0].ctl.target.clone() };
    return null;
  }
  function build(fresh) {
    const keep = fresh ? null : viewOf();
    panes.forEach((p) => { if (p.ctl) p.ctl.dispose(); p.geo.dispose(); p.mat.dispose(); });
    if (shared) { shared.ctl.dispose(); shared = null; }
    grid.innerHTML = ""; panes = []; demoBase = null;
    grid.className = "viewer-grid" + (active.length === 1 ? " one" : "");
    if (!current) return;
    const linked = syncIn.checked;
    const place = (cam, ctl) => {
      if (keep) { cam.fov = current.meta.camera.fov_deg; cam.position.copy(keep.pos); ctl.target.copy(keep.tgt); cam.updateProjectionMatrix(); ctl.enableDamping = false; ctl.update(); ctl.enableDamping = true; }
      else resetCam(cam, ctl);
    };
    if (linked && active.length) { const cam = newCam(); shared = { cam, ctl: newCtl(cam, grid) }; place(cam, shared.ctl); }
    active.forEach((k) => {
      const div = document.createElement("div"); div.className = "pane";
      const cv = document.createElement("canvas"); div.appendChild(cv);
      const tag = document.createElement("div"); tag.className = "tag"; tag.textContent = M.find((x) => x.key === k).label; div.appendChild(tag);
      grid.appendChild(div);
      const scene = new T.Scene(), c = current.clouds[k];
      const geo = new T.BufferGeometry();
      geo.setAttribute("position", new T.BufferAttribute(c.pos, 3)); geo.setAttribute("color", new T.BufferAttribute(c.col, 3));
      const mat = new T.PointsMaterial({ size: +sizeIn.value, sizeAttenuation: false, vertexColors: true });
      scene.add(new T.Points(geo, mat));
      const p = { k, div, cv, scene, geo, mat, cam: null, ctl: null };
      if (!linked) { p.cam = newCam(); p.ctl = newCtl(p.cam, cv); place(p.cam, p.ctl); }
      panes.push(p);
    });
    tune(); markDirty();
  }
  // The shared controls sit on the whole grid; OrbitControls scales rotation and panning by its element's height, so scale
  // them back to one pane's height: a drag then turns the view as much as on a single canvas.
  function tune() {
    if (!shared || !panes.length) return;
    const ph = panes[0].div.clientHeight, gh = grid.clientHeight;
    if (ph > 0 && gh > 0) { shared.ctl.rotateSpeed = gh / ph; shared.ctl.panSpeed = gh / ph; }
  }
  addEventListener("resize", tune);
  // Until the reader's first gesture (viewer_hint.js clears window.sfrViewerDemo), every camera sways around its
  // starting view: orbit +-20 deg, zoom +-8 %, a small pan. Skipped for readers who ask for reduced motion.
  const demoOn = () => window.sfrViewerDemo !== false && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  function demo() {
    if (!demoOn() || !panes.length) { demoBase = null; return; }
    const rigs = shared ? [shared] : panes.filter((p) => p.ctl).map((p) => ({ cam: p.cam, ctl: p.ctl }));
    if (!rigs.length) return;
    if (!demoBase) { demoBase = rigs.map((r) => ({ pos: r.cam.position.clone(), tgt: r.ctl.target.clone() })); demoT0 = performance.now(); }
    const t = (performance.now() - demoT0) / 1000, w = 2 * Math.PI / 7;
    const ang = 0.35 * Math.sin(w * t), zoom = 1 + 0.08 * Math.sin(w * t * 0.5 + Math.PI / 2) - 0.08, pan = 0.03 * Math.sin(w * t * 0.75);
    rigs.forEach((r, i) => {
      const b = demoBase[i]; if (!b) return;
      const off = b.pos.clone().sub(b.tgt), d = off.length();
      off.applyAxisAngle(new T.Vector3(0, 1, 0), ang).multiplyScalar(zoom);
      const side = new T.Vector3().crossVectors(off, new T.Vector3(0, 1, 0)).normalize().multiplyScalar(pan * d);
      const tgt = b.tgt.clone().add(side);
      r.ctl.target.copy(tgt); r.cam.position.copy(tgt.clone().add(off)); r.cam.lookAt(tgt);
    });
    dirty = true;
  }
  function frame() {
    requestAnimationFrame(frame);
    if (!renderer || !panes.length) return;
    if (shared) shared.ctl.update(); else panes.forEach((p) => p.ctl.update());   // damping emits "change" -> dirty
    demo();
    if (!dirty) return;
    dirty = false;
    const col = new T.Color(bg());
    panes.forEach((p) => {                   // every pane, on screen or not, so none is ever left blank
      const r = p.div.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      const cam = shared ? shared.cam : p.cam;
      const w = Math.round(r.width), h = Math.round(r.height), dpr = Math.min(devicePixelRatio, 2);
      if (renderer.domElement.width !== w * dpr || renderer.domElement.height !== h * dpr) { renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); }
      if (Math.abs(cam.aspect - w / h) > 1e-6) { cam.aspect = w / h; cam.updateProjectionMatrix(); }
      p.scene.background = col; renderer.render(p.scene, cam);
      if (p.cv.width !== w * dpr || p.cv.height !== h * dpr) { p.cv.width = w * dpr; p.cv.height = h * dpr; }
      p.cv.getContext("2d").drawImage(renderer.domElement, 0, 0);
    });
  }
  function fmt(n) { return n.toLocaleString("en-US"); }
  async function show(name) {
    const s = D.geo_seqs.find((x) => x.name === name);
    grid.innerHTML = `<div class="pane"><div class="msg">Loading ${name} …</div></div>`;
    try { current = await load(name, s.cloud); } catch (e) { grid.innerHTML = `<div class="pane"><div class="msg">${e.message}</div></div>`; return; }
    if (sel.value !== name) return;
    if (glOk) build(true);
    else grid.innerHTML = `<div class="pane"><div class="msg">This browser cannot create a WebGL context, so the 3D viewer is unavailable. The point counts and numbers below still apply.</div></div>`;
    if (numsEl) numsEl.innerHTML = s.nums_html || "";
  }
  // read-only camera state for automated checks (tools/shoot.py, tools/stress_test.py)
  window.SFR_DEBUG_CAM = () => panes.map((p) => { const cam = shared ? shared.cam : p.cam, ctl = shared ? shared.ctl : p.ctl;
    const s = new T.Spherical().setFromVector3(cam.position.clone().sub(ctl.target)); return [p.k, +(90 - s.phi * 180 / Math.PI).toFixed(1), +(s.theta * 180 / Math.PI).toFixed(1)]; });
  if (glOk) frame();
  // Load the first cloud (up to a few MB) only when the viewer comes near the viewport, as on the 3DPS / 4DPS pages:
  // an IntersectionObserver with a generous margin, disconnected after the first hit; loads at once without
  // IntersectionObserver, and falls back to a geometry check on scroll/resize in case the callback never fires.
  grid.innerHTML = `<div class="pane"><div class="msg">Loading &hellip;</div></div>`;
  let started = false;
  const MARGIN = 600;
  const go = () => {
    if (started) return;
    started = true;
    removeEventListener("scroll", near); removeEventListener("resize", near);
    if (io) io.disconnect();
    show(sel.value || D.geo_seqs[0].name);
  };
  const near = () => {
    const r = root.getBoundingClientRect(), vh = innerHeight || document.documentElement.clientHeight || 0;
    if (r.top < vh + MARGIN && r.bottom > -MARGIN) go();
  };
  const io = ("IntersectionObserver" in window)
    ? new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) go(); }, { rootMargin: `${MARGIN}px` })
    : null;
  if (io) { io.observe(root); addEventListener("scroll", near, { passive: true }); addEventListener("resize", near); near(); }
  else go();
})();
