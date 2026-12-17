const STORAGE_KEY = "mark_my_markers_inventory_v1";
const PALETTES_KEY = "mark_my_markers_palettes_v1";

const SAMPLE_MARKERS = [
  { id: "m1", brand: "Ohuhu", code: "R29", name: "Lipstick Red", type: "Alcohol", hex: "#E63946", status: "Full" },
  { id: "m2", brand: "Ohuhu", code: "YR07", name: "Cadmium Orange", type: "Alcohol", hex: "#F77F00", status: "Full" },
  { id: "m3", brand: "Ohuhu", code: "Y04", name: "Acorn Yellow", type: "Alcohol", hex: "#FCBF49", status: "Low" },
  { id: "m4", brand: "Copic", code: "G14", name: "Apple Green", type: "Alcohol", hex: "#52B788", status: "Full" },
  { id: "m5", brand: "Copic", code: "BG15", name: "Aqua", type: "Alcohol", hex: "#2A9D8F", status: "Full" },
  { id: "m6", brand: "Copic", code: "B24", name: "Sky", type: "Alcohol", hex: "#3A86FF", status: "Full" },
  { id: "m7", brand: "Ohuhu", code: "V06", name: "Vivid Purple", type: "Alcohol", hex: "#8338EC", status: "Full" },
  { id: "m8", brand: "Posca", code: "PC-5M", name: "Coral Pink", type: "Acrylic Paint", hex: "#FF758F", status: "Full" },
  { id: "m9", brand: "Posca", code: "PC-3M", name: "Mint Green", type: "Acrylic Paint", hex: "#95D5B2", status: "Low" },
  { id: "m10", brand: "Copic", code: "E33", name: "Sand", type: "Alcohol", hex: "#DDB892", status: "Full" }
];

let markers = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null") || [...SAMPLE_MARKERS];
let savedPalettes = JSON.parse(localStorage.getItem(PALETTES_KEY) || "[]");
let currentPalette = [];

// DOM Elements
const markerForm = document.getElementById("markerForm");
const hexPicker = document.getElementById("hexPicker");
const hexText = document.getElementById("hexText");
const markerGrid = document.getElementById("markerGrid");
const markerCount = document.getElementById("markerCount");
const searchInput = document.getElementById("searchInput");
const brandFilter = document.getElementById("brandFilter");
const baseMarkerSelect = document.getElementById("baseMarkerSelect");
const harmonySelect = document.getElementById("harmonySelect");
const activePaletteEl = document.getElementById("activePalette");
const savedPalettesList = document.getElementById("savedPalettesList");
const savedCount = document.getElementById("savedCount");

// Sync color picker &amp; hex text
hexPicker.addEventListener("input", () =&gt; {
  hexText.value = hexPicker.value.toUpperCase();
});
hexText.addEventListener("input", () =&gt; {
  if (/^#[0-9A-Fa-f]{6}$/.test(hexText.value)) {
    hexPicker.value = hexText.value;
  }
});

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(markers));
  localStorage.setItem(PALETTES_KEY, JSON.stringify(savedPalettes));
}

// Color math helpers (Hex -&gt; RGB -&gt; HSL &amp; Lab-like perceptual distance)
function hexToRgb(hex) {
  const clean = hex.replace("#", "");
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16)
  };
}

function rgbToHsl({ r, g, b }) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0, l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l &gt; 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g &lt; b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h *= 60;
  }
  return { h, s: s * 100, l: l * 100 };
}

function hslToHex(h, s, l) {
  h = ((h % 360) + 360) % 360;
  s /= 100; l /= 100;
  const k = n =&gt; (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = n =&gt; l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const toHex = x =&gt; Math.round(x * 255).toString(16).padStart(2, "0");
  return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`.toUpperCase();
}

function colorDistance(hexA, hexB) {
  const a = hexToRgb(hexA), b = hexToRgb(hexB);
  const rMean = (a.r + b.r) / 2;
  const dr = a.r - b.r, dg = a.g - b.g, db = a.b - b.b;
  return Math.sqrt(
    (2 + rMean / 256) * dr * dr +
    4 * dg * dg +
    (2 + (255 - rMean) / 256) * db * db
  );
}

function contrastColor(hex) {
  const { r, g, b } = hexToRgb(hex);
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq &gt;= 140 ? "#111827" : "#FFFFFF";
}

function findClosestOwnedMarker(targetHex, excludeIds) {
  let best = null;
  let bestDist = Infinity;
  for (const m of markers) {
    if (excludeIds.has(m.id)) continue;
    const d = colorDistance(targetHex, m.hex);
    if (d &lt; bestDist) {
      bestDist = d;
      best = m;
    }
  }
  return best;
}

function generatePalette() {
  if (markers.length === 0) {
    activePaletteEl.innerHTML = "&lt;p class='hint'&gt;Add at least one marker to generate palettes.&lt;/p&gt;";
    return;
  }

  const rule = harmonySelect.value;
  if (rule === "random") {
    const shuffled = [...markers].sort(() =&gt; Math.random() - 0.5);
    currentPalette = shuffled.slice(0, Math.min(4, shuffled.length));
    renderActivePalette();
    return;
  }

  const base = markers.find(m =&gt; m.id === baseMarkerSelect.value) || markers[0];
  const baseHsl = rgbToHsl(hexToRgb(base.hex));
  let targetHexes = [];

  if (rule === "analogous") {
    targetHexes = [-30, 30, 60].map(deg =&gt; hslToHex(baseHsl.h + deg, baseHsl.s, baseHsl.l));
  } else if (rule === "complementary") {
    targetHexes = [
      hslToHex(baseHsl.h + 180, baseHsl.s, baseHsl.l),
      hslToHex(baseHsl.h, baseHsl.s, Math.min(85, baseHsl.l + 18)),
      hslToHex(baseHsl.h + 180, baseHsl.s, Math.max(20, baseHsl.l - 18))
    ];
  } else if (rule === "split-complementary") {
    targetHexes = [150, 210].map(deg =&gt; hslToHex(baseHsl.h + deg, baseHsl.s, baseHsl.l));
  } else if (rule === "triadic") {
    targetHexes = [120, 240].map(deg =&gt; hslToHex(baseHsl.h + deg, baseHsl.s, baseHsl.l));
  } else if (rule === "monochromatic") {
    targetHexes = [28, 52, 76].map(lightness =&gt; hslToHex(baseHsl.h, baseHsl.s, lightness));
  }

  const used = new Set([base.id]);
  const chosen = [base];
  for (const hex of targetHexes) {
    const match = findClosestOwnedMarker(hex, used);
    if (match) {
      used.add(match.id);
      chosen.push(match);
    }
  }
  currentPalette = chosen;
  renderActivePalette();
}

function renderActivePalette() {
  activePaletteEl.innerHTML = currentPalette.map(m =&gt; `
    &lt;div class="palette-swatch"&gt;
      &lt;div class="palette-color" style="background:${m.hex}"&gt;&lt;/div&gt;
      &lt;div class="palette-info"&gt;
        &lt;strong&gt;${m.brand} ${m.code}&lt;/strong&gt;
        &lt;span&gt;${m.name}&lt;/span&gt;&lt;br/&gt;
        &lt;code&gt;${m.hex}&lt;/code&gt;
      &lt;/div&gt;
    &lt;/div&gt;
  `).join("");
}

function renderInventory() {
  const query = searchInput.value.trim().toLowerCase();
  const brand = brandFilter.value;

  const brands = [...new Set(markers.map(m =&gt; m.brand))].sort();
  brandFilter.innerHTML = `&lt;option value="ALL"&gt;All Brands&lt;/option&gt;` +
    brands.map(b =&gt; `&lt;option value="${b}" ${b === brand ? "selected" : ""}&gt;${b}&lt;/option&gt;`).join("");

  const prevBase = baseMarkerSelect.value;
  baseMarkerSelect.innerHTML = markers.map(m =&gt;
    `&lt;option value="${m.id}" ${m.id === prevBase ? "selected" : ""}&gt;${m.brand} ${m.code} — ${m.name}&lt;/option&gt;`
  ).join("");

  const filtered = markers.filter(m =&gt; {
    const matchesBrand = brand === "ALL" || m.brand === brand;
    const matchesText = !query ||
      m.brand.toLowerCase().includes(query) ||
      m.code.toLowerCase().includes(query) ||
      m.name.toLowerCase().includes(query);
    return matchesBrand &amp;&amp; matchesText;
  });

  markerCount.textContent = markers.length;
  markerGrid.innerHTML = filtered.map(m =&gt; `
    &lt;article class="marker-card"&gt;
      &lt;div class="swatch-cap" style="background:${m.hex}; color:${contrastColor(m.hex)}"&gt;
        &lt;span&gt;${m.code}&lt;/span&gt;
        &lt;span&gt;${m.hex}&lt;/span&gt;
      &lt;/div&gt;
      &lt;div class="marker-body"&gt;
        &lt;div class="marker-title"&gt;${m.name}&lt;/div&gt;        &lt;div class="marker-meta"&gt;${m.brand} · ${m.type}&lt;/div&gt;        &lt;div class="marker-footer"&gt;
          &lt;span class="badge ${m.status}" data-cycle="${m.id}" title="Click to cycle status" style="cursor:pointer"&gt;${m.status}&lt;/span&gt;
          &lt;button class="icon-btn" data-delete="${m.id}" title="Remove marker"&gt;✕&lt;/button&gt;
        &lt;/div&gt;
      &lt;/div&gt;
    &lt;/article&gt;
  `).join("");
}

function renderSavedPalettes() {
  savedCount.textContent = savedPalettes.length;
  savedPalettesList.innerHTML = savedPalettes.map((p, idx) =&gt; `
    &lt;div class="saved-item"&gt;
      &lt;div&gt;
        &lt;strong&gt;${p.label}&lt;/strong&gt;
        &lt;div class="marker-meta"&gt;${p.markers.map(m =&gt; `${m.brand} ${m.code}").join(", ")}&lt;/div&gt;      &lt;/div&gt;
      &lt;div class="mini-strip"&gt;
        ${p.markers.map(m =&gt; `&lt;span style="background:${m.hex}" title="${m.brand} ${m.code}"&gt;&lt;/span&gt;`).join("")}
      &lt;/div&gt;
      &lt;button class="icon-btn" data-del-palette="${idx}"&gt;✕&lt;/button&gt;
    &lt;/div&gt;
  `).join("");
}

// Event Listeners
markerForm.addEventListener("submit", e =&gt; {
  e.preventDefault();
  const newMarker = {
    id: "m_" + Date.now(),
    brand: document.getElementById("brandInput").value.trim(),
    code: document.getElementById("codeInput").value.trim().toUpperCase(),
    name: document.getElementById("nameInput").value.trim(),
    type: document.getElementById("typeInput").value,
    hex: hexText.value.trim().toUpperCase(),
    status: document.getElementById("statusInput").value
  };
  markers.unshift(newMarker);
  persist();
  markerForm.reset();
  hexPicker.value = "#E63946";
  hexText.value = "#E63946";
  renderInventory();
  generatePalette();
});

markerGrid.addEventListener("click", e =&gt; {
  const delId = e.target.getAttribute("data-delete");
  if (delId) {
    markers = markers.filter(m =&gt; m.id !== delId);
    persist();
    renderInventory();
    return;
  }
  const cycleId = e.target.getAttribute("data-cycle");
  if (cycleId) {
    const order = ["Full", "Low", "Dry"];
    const target = markers.find(m =&gt; m.id === cycleId);
    if (target) {
      target.status = order[(order.indexOf(target.status) + 1) % order.length];
      persist();
      renderInventory();
    }
  }
});

searchInput.addEventListener("input", renderInventory);
brandFilter.addEventListener("change", renderInventory);
document.getElementById("generatePaletteBtn").addEventListener("click", generatePalette);

document.getElementById("savePaletteBtn").addEventListener("click", () =&gt; {
  if (!currentPalette.length) return;
  const label = `${harmonySelect.options[harmonySelect.selectedIndex].text.split(" ")[0]} (${currentPalette[0].code})`;
  savedPalettes.unshift({ label, markers: currentPalette });
  persist();
  renderSavedPalettes();
});

savedPalettesList.addEventListener("click", e =&gt; {
  const idx = e.target.getAttribute("data-del-palette");
  if (idx !== null) {
    savedPalettes.splice(Number(idx), 1);
    persist();
    renderSavedPalettes();
  }
});

document.getElementById("loadSampleBtn").addEventListener("click", () =&gt; {
  markers = [...SAMPLE_MARKERS];
  persist();
  renderInventory();
  generatePalette();
});

document.getElementById("exportJsonBtn").addEventListener("click", () =&gt; {
  const blob = new Blob([JSON.stringify({ markers, savedPalettes }, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "mark-my-markers-backup.json";
  a.click();
});

document.getElementById("importJsonInput").addEventListener("change", e =&gt; {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () =&gt; {
    try {
      const parsed = JSON.parse(reader.result);
      if (Array.isArray(parsed.markers)) markers = parsed.markers;
      if (Array.isArray(parsed.savedPalettes)) savedPalettes = parsed.savedPalettes;
      persist();
      renderInventory();
      renderSavedPalettes();
      generatePalette();
    } catch {
      alert("Invalid JSON backup file.");
    }
  };
  reader.readAsText(file);
});

// Initialize
renderInventory();
renderSavedPalettes();
generatePalette();
