// The monitor: draws the characters and, now and then, fails like a real one.
window.CRT = (() => {
  // Colours of the Commodore 64 (Pepto palette), on its black background.
  const COLORS = {
    n: "#959595",   // light gray, the normal text
    w: "#ffffff",   // white
    d: "#70a4b2",   // cyan
    g: "#9ad284",   // light green
    h: "#588d43",   // green
    a: "#b8c76f",   // yellow
    r: "#9a6759",   // light red
    b: "#6c5eb5",   // light blue
  };
  const BARS = { "inv g": ["#000000", "#9ad284"], "inv r": ["#ffffff", "#68372b"] };

  // Part of the square that stays inside the curved glass (from the overlay).
  const SAFE = { left: 0.063, top: 0.155, width: 0.874, height: 0.692 };
  const GLASS = { top: 0.12, bottom: 0.88 };
  const CELL_RATIO = 2.1;           // height / width of one character
  const FONT_RATIO = 1600 / 1400;   // font size / height of one character

  const out = document.getElementById("screen");
  const layer = () => document.createElement("canvas").getContext("2d");
  const view = out.getContext("2d");
  const page = layer();     // the text with its glow
  const scene = layer();    // the text plus the cursor: what the "cable" carries
  const red = layer(), cyan = layer(), blue = layer();
  const all = [view, page, scene, red, cyan, blue];

  let cols, rows, grid, cursor, size, cell;
  let blink = true, fault = null;

  function resize() {
    const css = Math.min(innerWidth, innerHeight);
    size = Math.max(64, Math.round(css * Math.min(2, devicePixelRatio || 1)));
    for (const c of all) { c.canvas.width = size; c.canvas.height = size; }
    const h = Math.max(6, Math.floor(Math.min((size * SAFE.width * CELL_RATIO) / cols, (size * SAFE.height) / rows)));
    const w = h / CELL_RATIO;
    cell = {
      w, h,
      x: Math.round(size * (SAFE.left + SAFE.width / 2) - (w * cols) / 2),
      y: Math.round(size * (SAFE.top + SAFE.height / 2) - (h * rows) / 2),
    };
    if (grid) render(grid);
  }

  function write(c, text, x, y, color) {
    c.font = `${cell.h * FONT_RATIO}px VGA`;
    c.textBaseline = "alphabetic";
    c.fontKerning = "none";
    c.textRendering = "geometricPrecision";
    c.fillStyle = color;
    c.fillText(text, cell.x + x * cell.w, cell.y + y * cell.h + (cell.h * 1100) / 1400);
  }

  function render(next) {
    grid = next;
    cursor = null;
    const text = scene;
    text.globalCompositeOperation = "source-over";
    text.clearRect(0, 0, size, size);
    grid.forEach((row, y) => {
      for (let x = 0; x < cols; ) {
        const color = row[x][1];
        let end = x + 1;
        while (end < cols && row[end][1] === color) end++;
        if (color === "cur") cursor = [x, y];
        else {
          const [front, back] = BARS[color] || [COLORS[color]];
          if (back) {
            text.fillStyle = back;
            text.fillRect(cell.x + x * cell.w, cell.y + y * cell.h, (end - x) * cell.w, cell.h);
          }
          const run = row.slice(x, end).map((c) => c[0]).join("");
          if (run.trim()) write(text, run, x, y, front);
        }
        x = end;
      }
    });
    // Phosphor glow: the same picture, blurred, added on top.
    page.globalCompositeOperation = "source-over";
    page.filter = "none";
    page.globalAlpha = 1;
    page.fillStyle = "#000";
    page.fillRect(0, 0, size, size);
    page.drawImage(scene.canvas, 0, 0);
    page.globalCompositeOperation = "lighter";
    page.globalAlpha = 0.3;
    page.filter = `blur(${size * 0.004}px)`;
    page.drawImage(scene.canvas, 0, 0);
    page.filter = "none";
    blink = true;
    compose();
  }

  function compose() {
    scene.clearRect(0, 0, size, size);
    scene.drawImage(page.canvas, 0, 0);
    if (cursor && blink) write(scene, "_", cursor[0], cursor[1], COLORS.w);
    if (fault) splitColors();
    else view.drawImage(scene.canvas, 0, 0);
  }

  function splitColors() {
    for (const [c, color] of [[red, "#ff0000"], [cyan, "#00ffff"], [blue, "#6c5eb5"]]) {
      c.globalCompositeOperation = "source-over";
      c.drawImage(scene.canvas, 0, 0);
      c.globalCompositeOperation = "multiply";
      c.fillStyle = color;
      c.fillRect(0, 0, size, size);
    }
  }

  setInterval(() => { if (grid && cursor && !document.hidden) { blink = !blink; compose(); } }, 400);

  /* ---------- faults ----------
     A monitor does not shuffle blocks of text. It draws line after line, and
     when the sync signal is disturbed the lines start late: the picture bends
     from that point and swings back to its place further down. */

  const rand = (a, b) => a + Math.random() * (b - a);
  // Smooth noise: neighbouring moments and neighbouring lines stay related.
  function noise(seed) {
    const at = (i) => { const v = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };
    return (x) => { const i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f); return at(i) * (1 - s) + at(i + 1) * s; };
  }

  // Each fault returns, for a moment t from 0 to 1: how far a line moves
  // (bend), how much static it has (snow), how far the picture slips (roll) and
  // how strongly it repeats itself to the right (echo, displaced by sway).
  const FAULTS = [
    // Signal feeding back into itself: the text leaves wavy blue echoes behind.
    { weight: 5, time: [600, 950], make() {
      const mid = rand(0.22, 0.75), wide = rand(0.08, 0.16), wave = noise(rand(0, 99)), fine = noise(rand(0, 99));
      return (t) => {
        const force = Math.sin(Math.PI * t) ** 0.7;
        const near = (y) => force * Math.exp(-(((y - mid) / wide) ** 2));
        return {
          bend: (y) => near(y) * 0.003 * wave(y * 30 + t * 6), snow: (y) => near(y) * 0.12, roll: 0,
          echo: near, sway: (y) => 0.012 * wave(y * 22 + t * 5) + 0.002 * fine(y * 260 + t * 40),
        };
      };
    } },
    // Sync pulse lost for an instant: one bend that swings back.
    { weight: 3, time: [260, 480], make() {
      const at = rand(0.15, 0.7), pull = rand(0.008, 0.02) * (Math.random() < 0.5 ? -1 : 1), reach = rand(0.05, 0.13), drift = noise(rand(0, 99));
      return (t) => {
        const force = Math.min(1, t * 8) * (1 - t) ** 1.5, from = at + drift(t * 3) * 0.02;
        return { bend: (y) => (y < from ? 0 : pull * force * Math.exp((from - y) / reach) * Math.cos((y - from) / reach)), snow: (y) => (Math.abs(y - from) < 0.012 ? force * 0.35 : 0), roll: 0 };
      };
    } },
    // Bad contact: a band of static drifts down and drags the lines with it.
    { weight: 2, time: [500, 900], make() {
      const start = rand(0.1, 0.5), travel = rand(0.15, 0.4), wide = rand(0.03, 0.06), wave = noise(rand(0, 99));
      return (t) => {
        const force = Math.sin(Math.PI * t) ** 0.6, mid = start + travel * t;
        const near = (y) => force * Math.exp(-(((y - mid) / wide) ** 2));
        return { bend: (y) => near(y) * (0.005 * wave(y * 40 + t * 30) + 0.0025 * wave(y * 300 + t * 90)), snow: (y) => near(y) * 0.45, roll: 0 };
      };
    } },
    // Vertical hold slips a little and catches again.
    { weight: 1, time: [380, 560], make() {
      const slip = rand(0.01, 0.03), top = rand(0.004, 0.01);
      return (t) => {
        const move = Math.exp(-5 * t) * Math.cos(t * 9) * Math.min(1, t * 12);
        return { bend: (y) => top * (1 - t) * Math.exp(-(y - GLASS.top) / 0.06), snow: () => 0, roll: slip * move };
      };
    } },
  ];

  function drawFault({ bend, snow, roll, echo, sway }) {
    const top = Math.round(size * GLASS.top), tall = Math.round(size * (GLASS.bottom - GLASS.top));
    const line = Math.max(1, Math.round(size / 1024));
    const shift = Math.round((roll * size) / line) * line;
    view.globalCompositeOperation = "source-over";
    view.fillStyle = "#000";
    view.fillRect(0, 0, size, size);
    view.globalCompositeOperation = "lighter";
    for (let y = 0; y < tall; y += line) {
      const from = top + ((((y - shift) % tall) + tall) % tall), to = top + y, place = to / size;
      const dx = bend(place) * size, dirt = snow(place);
      const fringe = Math.min(size * 0.0022, Math.abs(dx) * 0.08);
      if (fringe < 0.4) view.drawImage(scene.canvas, 0, from, size, line, dx, to, size, line);
      else {
        view.drawImage(red.canvas, 0, from, size, line, dx - fringe, to, size, line);
        view.drawImage(cyan.canvas, 0, from, size, line, dx + fringe, to, size, line);
      }
      const strength = echo ? echo(place) : 0;
      if (strength > 0.05) {
        const wave = sway(place) * size;
        for (let n = 1; n <= 4; n++) {
          view.globalAlpha = strength * 0.6 * 0.72 ** n;
          view.drawImage(blue.canvas, 0, from, size, line, dx + n * size * 0.017 + wave * (0.6 + n * 0.4), to, size, line);
        }
        view.globalAlpha = 1;
      }
      // Static: short streaks, a few bright and most of them faint.
      for (let n = dirt * 5; n > Math.random(); n--) {
        const level = 60 + 170 * Math.random() ** 3;
        view.fillStyle = `rgba(${level},${level},${level},${0.75 * Math.min(1, dirt + 0.2)})`;
        view.fillRect(rand(0.03, 0.97) * size, to, size * (0.001 + 0.02 * Math.random() ** 4), line);
      }
    }
    view.globalCompositeOperation = "source-over";
  }

  function glitch(kind) {
    if (fault || !grid) return;
    const bag = FAULTS.flatMap((f) => Array(f.weight).fill(f));
    const chosen = FAULTS[kind] || bag[Math.floor(Math.random() * bag.length)];
    const length = rand(...chosen.time), at = chosen.make();
    fault = chosen;
    compose();
    let begin, last = -99;
    requestAnimationFrame(function frame(now) {
      begin ??= now;
      const t = (now - begin) / length;
      if (t >= 1) { fault = null; compose(); return; }
      if (now - last > 30) { drawFault(at(t)); last = now; }
      requestAnimationFrame(frame);
    });
  }

  return {
    glitch,
    render,
    colors: COLORS,
    async start(c, r, every) {
      cols = c; rows = r;
      await document.fonts.load("16px VGA").catch(() => {});
      resize();
      addEventListener("resize", resize);
      const calm = matchMedia("(prefers-reduced-motion: reduce)");
      (function wait() {
        setTimeout(() => { if (!calm.matches && !document.hidden) glitch(); wait(); }, rand(...every) * 1000);
      })();
    },
  };
})();
