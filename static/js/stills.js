// Fixed views of the sequences without an interactive 3D view, with wrap-around stepping.
(function () {
  const L = (window.SFR_DATA || {}).stills || [];
  const root = document.getElementById("stills");
  if (!root) return;
  if (!L.length) { const sec = document.getElementById("more-geometry"); if (sec) sec.remove(); return; }
  const sel = document.getElementById("still-seq"), img = document.getElementById("still-img"), nums = document.getElementById("still-nums");
  L.forEach((s) => { const o = document.createElement("option"); o.value = s.name; o.textContent = `${s.dataset}: ${s.name}`; sel.appendChild(o); });
  const show = (i) => { const s = L[(i + L.length) % L.length]; sel.value = s.name; img.src = s.file; img.alt = `Geometry of ${s.name}`; if (nums) nums.innerHTML = s.nums_html || ""; };
  const cur = () => L.findIndex((s) => s.name === sel.value);
  sel.addEventListener("change", () => show(cur()));
  document.getElementById("still-prev").addEventListener("click", () => show(cur() - 1));
  document.getElementById("still-next").addEventListener("click", () => show(cur() + 1));
  show(0);
})();
