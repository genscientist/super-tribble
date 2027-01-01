(() => {
  const { CONFIG, GLYPHS, CRT, Markdown } = window;
  const COLS = 72, ROWS = 26;
 
  const text = document.getElementById("text");
  const keys = document.getElementById("keys");
  const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
 
  /* ---------- drawing: a grid of characters ---------- */
 
  let grid;
 
  const known = (ch) => {
    const n = ch.codePointAt(0);
    return GLYPHS.ranges.some(([a, b]) => n >= a && n <= b);
  };
  // Emoji and other characters the font lacks would break the columns.
  const safeText = (text) => [...String(text).normalize("NFC").replace(/[\u200d\ufe0f]/g, "")].map((ch) => (ch === "\n" || known(ch) ? ch : "?")).join("");
 
  const clear = () => { grid = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => [" ", "n"])); };
  function putCells(x, y, cells) {
    cells.forEach(([ch, color], i) => { if (grid[y] && x + i >= 0 && x + i < COLS) grid[y][x + i] = [known(ch) ? ch : "?", color]; });
  }
  const put = (x, y, text, color = "n") => putCells(x, y, [...safeText(text)].map((ch) => [ch, color]));
  const center = (y, text, color) => put(Math.floor((COLS - [...text].length) / 2), y, text, color);
  const fit = (text, n) => { const t = [...safeText(text)]; return (t.length > n ? [...t.slice(0, n - 1), "…"] : t).join("").padEnd(n); };
 
  function flush() {
    CRT.render(grid);
    text.textContent = grid.map((row) => row.map((c) => c[0]).join("")).join("\n");
  }
 
  function box(x, y, w, h, color = "b", chars = "┌─┐│└┘") {
    const [tl, hz, tr, vt, bl, br] = chars;
    put(x, y, tl + hz.repeat(w - 2) + tr, color);
    for (let i = 1; i < h - 1; i++) { put(x, y + i, vt, color); put(x + w - 1, y + i, vt, color); }
    put(x, y + h - 1, bl + hz.repeat(w - 2) + br, color);
  }
 
  // The title, drawn with the pixels of the font itself. Two of them fit in
  // one character, and the lower part fades with the old shading blocks.
  function logo(y) {
    const colors = ["w", "g", "g", "h", "h"], full = ["█", "█", "█", "█", "▓"];
    const letters = [...CONFIG.title.toUpperCase()].slice(0, 9)
      .map((ch) => ({ bits: GLYPHS.big[ch], width: ch === "-" ? 4 : 7 }));
    let x = Math.floor((COLS - letters.reduce((n, l) => n + l.width + 1, -1)) / 2);
    for (const { bits, width } of letters) {
      for (let row = 0; bits && row < 5; row++) {
        for (let col = 0; col < width; col++) {
          const on = (line) => (bits[line] >> (7 - col)) & 1;
          const top = on(2 + row * 2), bottom = on(3 + row * 2);
          if (top || bottom) put(x + col, y + row, top && bottom ? full[row] : top ? "▀" : "▄", colors[row]);
        }
      }
      x += width + 1;
    }
  }
 
  function hints(list) {
    const width = list.reduce((n, [key, label]) => n + key.length + label.length + 3, list.length - 1);
    let x = Math.floor((COLS - width) / 2);
    put(x - 1, ROWS - 1, " ".repeat(width + 2));
    for (const [key, label] of list) {
      put(x, ROWS - 1, "[", "d"); put(x + 1, ROWS - 1, key, "a");
      put(x + 1 + key.length, ROWS - 1, "→", "d"); put(x + 2 + key.length, ROWS - 1, label);
      put(x + 2 + key.length + label.length, ROWS - 1, "]", "d");
      x += key.length + label.length + 4;
    }
  }
 
  function header(left, right) {
    box(0, 0, COLS, 3);
    const name = `${CONFIG.title} v${CONFIG.version}`;
    center(0, `│${name}│`, "d");
    center(0, name, "w");
    put(2, 1, left, "w");
    put(COLS - 2 - right.length, 1, right, "g");
    box(0, 3, COLS, ROWS - 3);
  }
 
  /* ---------- the screens ---------- */
 
  let view;            // { draw(), key(name), char(ch) }
  let user = null;
  let posts = [];
  const draw = () => { clear(); view.draw(); flush(); };
  const show = (next) => { view = next; draw(); };
 
  function bootView() {
    const checks = [
      ["CORE MEMORY", "640K"], ["I/O VECTORS", ""], ["CONSOLE DRIVERS", "VGA"],
      ["CHARACTER SET", "KOI-8"], ["TAPE ARCHIVE", "MOUNTED"], ["ACCESS CONTROL", "LOCKED"],
    ];
    let step = 0;
    const me = {
      draw() {
        put(0, 0, `${CONFIG.title} OPERATING SYSTEM, Ver.${CONFIG.version}`, "w");
        put(0, 1, CONFIG.subtitle, "a");
        checks.slice(0, step).forEach(([name, info], i) => {
          put(0, 3 + i, name); put(26, 3 + i, "Check", "d"); put(40, 3 + i, info, "a"); put(56, 3 + i, "OK", "g");
        });
        if (step > checks.length) put(0, 4 + checks.length, "SYSTEM READY", "g");
        put(0, 3 + Math.min(step, checks.length) + (step > checks.length ? 3 : 0), "_", "cur");
      },
      key: () => show(loginView()),
      char: () => show(loginView()),
    };
    (async () => {
      for (; step <= checks.length; ) { await sleep(230); if (view !== me) return; step++; draw(); }
      await sleep(1500);
      if (view === me) show(loginView());
    })();
    return me;
  }
 
  function loginView() {
    let name = "", pass = "", field = 0, message = null, busy = false;
    const MAX = 20;
    async function submit() {
      const id = name.trim().toLowerCase();
      const ok = Object.hasOwn(CONFIG.users, id) && CONFIG.users[id].toLowerCase() === pass.trim().toLowerCase();
      busy = true;
      message = [" CHECKING... ", "d"];
      draw();
      await sleep(500);
      if (ok) {
        message = [" ACCESS GRANTED ", "inv g"];
        draw();
        user = id;
        sessionStorage.setItem("user", id);
        await Promise.all([loadPosts(), sleep(700)]);
        show(listView());
        return;
      }
      name = pass = ""; field = 0; busy = false;
      message = [" ACCESS DENIED ", "inv r"];
      draw();
    }
    return {
      draw() {
        logo(3);
        center(9, CONFIG.subtitle, "a");
        box(17, 12, 38, 6, "b", "╔═╗║╚╝");
        center(12, " IDENTIFY YOURSELF ", "w");
        put(25, 14, "LOGIN:", field === 0 ? "w" : "d");
        put(22, 15, "PASSWORD:", field === 1 ? "w" : "d");
        put(32, 14, name, "g");
        put(32, 15, "*".repeat(pass.length), "g");
        if (!busy) put(32 + (field ? pass : name).length, 14 + field, "_", "cur");
        if (message) center(20, message[0], message[1]);
        hints([["Enter", "Accept"], ["↑↓", "Switch field"], ["Bksp", "Delete"]]);
      },
      key(k) {
        if (busy) return;
        if (k === "Enter") {
          if (field === 0) { if (name.trim()) field = 1; }
          else { submit(); return; }
        } else if (k === "Up" || k === "Down") field = 1 - field;
        else if (k === "Backspace") { if (field) pass = pass.slice(0, -1); else name = name.slice(0, -1); }
        else if (k === "Escape") { name = pass = ""; field = 0; }
        draw();
      },
      char(ch) {
        if (busy) return;
        message = null;
        if (field) pass = (pass + ch).slice(0, MAX); else name = (name + ch).slice(0, MAX);
        draw();
      },
    };
  }
 
  function logout() {
    user = null; posts = [];
    sessionStorage.removeItem("user");
    show(loginView());
  }
 
  let loadFailed = false;
  async function loadPosts() {
    const get = async (url) => {
      const res = await fetch(url, { cache: "no-cache" });
      if (!res.ok) throw new Error(`${url}: ${res.status}`);
      return res;
    };
    try {
      const list = (await (await get("posts.json")).json()).filter(Boolean);
      posts = await Promise.all(list.map(async (item) => {
        const file = item.file.split("/").pop().replace(/\.md$/i, "");
        const named = /^(\d{4}-\d{2}-\d{2})[-_ ]*(.*)$/.exec(file);
        let meta = {}, body = "**THIS RECORD COULD NOT BE READ.**";
        try { ({ meta, body } = Markdown.split(await (await get(item.file.split("/").map(encodeURIComponent).join("/"))).text())); } catch (e) { console.error(e); }
        let title = item.title || meta.title;
        // Without a title on top, a first "# Heading" is used as the title.
        const first = /^\s*#\s+(.+?)\s*#*\s*(?:\n|$)/.exec(body);
        if (first && (!title || title === first[1])) { title = first[1]; body = body.slice(first[0].length); }
        return {
          file: item.file, body,
          title: String(title || (named ? named[2] : file).replace(/[-_]+/g, " ").trim() || file),
          date: String(item.date || meta.date || (named ? named[1] : "")).slice(0, 10),
          author: String(item.author || meta.author || "-"),
        };
      }));
      posts.sort((a, b) => b.date.localeCompare(a.date) || b.file.localeCompare(a.file));
      loadFailed = false;
    } catch (e) {
      console.error(e);
      posts = [];
      loadFailed = true;
    }
  }
 
  function listView(selected = 0) {
    const TOP = 14, PAGE = 8;
    let typed = "";
    const move = (n) => { selected = Math.max(0, Math.min(posts.length - 1, n)); };
    const start = () => Math.floor(selected / PAGE) * PAGE;
    return {
      draw() {
        header("RECORDS", user);
        logo(5);
        center(10, CONFIG.subtitle, "a");
        put(3, 12, "No.", "d"); put(8, 12, "DATE", "d"); put(20, 12, "TITLE", "d"); put(58, 12, "AUTHOR", "d");
        put(2, 13, "─".repeat(COLS - 4), "d");
        if (!posts.length) center(17, loadFailed ? " ARCHIVE OFFLINE " : "THE ARCHIVE IS EMPTY", loadFailed ? "inv r" : "d");
        posts.slice(start(), start() + PAGE).forEach((post, i) => {
          const n = start() + i, on = n === selected, y = TOP + i;
          if (on) put(2, y, " ".repeat(COLS - 4), "inv g");
          const paint = (color) => (on ? "inv g" : color);
          put(3, y, String(n + 1).padStart(3, "0"), paint("a"));
          put(8, y, fit(post.date || "-", 10), paint("d"));
          put(20, y, fit(post.title, 36), paint("n"));
          put(58, y, fit(post.author, 11), paint("g"));
        });
        if (posts.length) {
          put(3, 23, "SELECT>", "w"); put(11, 23, typed, "a"); put(11 + typed.length, 23, "_", "cur");
          const pages = Math.ceil(posts.length / PAGE);
          const info = `PAGE ${start() / PAGE + 1}/${pages}`;
          put(COLS - 3 - info.length, 23, info, "d");
        }
        hints(posts.length ? [["↑↓", "Move"], ["0-9", "Number"], ["Enter", "Read"], ["Q", "Logout"]] : [["R", "Retry"], ["Q", "Logout"]]);
      },
      key(k) {
        if (k === "Enter") {
          if (posts.length) { show(readView(selected)); return; }
        } else if (k === "Backspace") { typed = typed.slice(0, -1); if (+typed) move(typed - 1); draw(); return; }
        const steps = { Up: -1, Down: 1, PageUp: -PAGE, PageDown: PAGE, Left: -PAGE, Right: PAGE, Home: -Infinity, End: Infinity };
        if (k in steps) move(selected + steps[k]);
        typed = "";
        draw();
      },
      async char(ch) {
        const c = ch.toLowerCase();
        if (c === "q") { logout(); return; }
        if (c === "r" && !posts.length) { const me = view; await loadPosts(); if (view === me) draw(); return; }
        if (/\d/.test(c)) {
          // "1" then "2" selects 12; an impossible number starts over.
          typed = +(typed + c) <= posts.length ? typed + c : +c <= posts.length ? c : "";
          if (+typed) move(typed - 1);
        }
        draw();
      },
    };
  }
 
  function readView(index) {
    const TOP = 4, HEIGHT = ROWS - 5, WIDTH = COLS - 6;
    const post = posts[index];
    const lines = [
      ...Markdown.render("# " + post.title.replace(/([\\`*_\[\]<>&~])/g, "\\$1"), WIDTH),
      [...safeText(`${post.date || "-"}  ${post.author}`)].map((ch) => [ch, "d"]),
      [],
      ...Markdown.render(safeText(post.body), WIDTH),
      [],
      [..."-- END OF RECORD --"].map((ch) => [ch, "d"]),
    ];
    const last = Math.max(0, lines.length - HEIGHT);
    let top = 0;
    const back = () => show(listView(index));
    const go = (n) => { if (posts[n]) show(readView(n)); };
    return {
      draw() {
        header(`RECORD ${String(index + 1).padStart(3, "0")}/${String(posts.length).padStart(3, "0")}`, user);
        lines.slice(top, top + HEIGHT).forEach((line, i) => putCells(3, TOP + i, line));
        if (last) {
          const size = Math.max(2, Math.round((HEIGHT * HEIGHT) / lines.length));
          const at = Math.round((top / last) * (HEIGHT - size));
          for (let i = 0; i < HEIGHT; i++) put(COLS - 1, TOP + i, i >= at && i < at + size ? "█" : "│", i >= at && i < at + size ? "g" : "b");
        }
        hints([["↑↓", "Scroll"], ["Space", "Page"], ["N", "Next"], ["P", "Previous"], ["B", "Back"]]);
      },
      key(k) {
        if (k === "Backspace" || k === "Escape") { back(); return; }
        if (k === "Left") { go(index - 1); return; }
        if (k === "Right") { go(index + 1); return; }
        const steps = { Up: -1, Down: 1, Enter: 1, PageUp: 2 - HEIGHT, PageDown: HEIGHT - 2, Home: -Infinity, End: Infinity };
        if (!(k in steps)) return;
        top = Math.max(0, Math.min(last, top + steps[k]));
        draw();
      },
      char(ch) {
        const c = ch.toLowerCase();
        if (c === " ") this.key("PageDown");
        else if (c === "b") back();
        else if (c === "q") logout();
        else if (c === "n") go(index + 1);
        else if (c === "p") go(index - 1);
      },
    };
  }
 
  /* ---------- keyboard ---------- */
 
  // The key codes are a fallback for the browser inside Second Life.
  const NAMES = {
    ArrowUp: "Up", ArrowDown: "Down", ArrowLeft: "Left", ArrowRight: "Right", PageUp: "PageUp", PageDown: "PageDown",
    Home: "Home", End: "End", Enter: "Enter", Backspace: "Backspace", Escape: "Escape",
    38: "Up", 40: "Down", 37: "Left", 39: "Right", 33: "PageUp", 34: "PageDown", 36: "Home", 35: "End", 13: "Enter", 8: "Backspace", 27: "Escape",
  };
  const focus = () => keys.focus({ preventScroll: true });
 
  addEventListener("keydown", (e) => {
    focus();
    // Not used: in Second Life the viewer keeps Tab for its own windows.
    if (e.key === "Tab" || e.keyCode === 9) { e.preventDefault(); return; }
    if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
    const name = NAMES[e.key] || (e.key && e.key !== "Unidentified" ? null : NAMES[e.keyCode]);
    if (!name) return;
    e.preventDefault();
    view.key(name);
  });
  // Letters are read from a hidden text field, so every keyboard layout works.
  const typed = () => {
    const text = keys.value;
    keys.value = "";
    for (const ch of text) view.char(ch);
  };
  keys.addEventListener("input", (e) => { if (!e.isComposing) typed(); });
  keys.addEventListener("compositionend", typed);
  // The mouse does nothing, a click only gives the keyboard to the terminal.
  addEventListener("mousedown", (e) => { e.preventDefault(); focus(); });
  addEventListener("contextmenu", (e) => e.preventDefault());
  addEventListener("focus", focus);
 
  /* ---------- start ---------- */
 
  (async () => {
    document.title = CONFIG.title;
    focus();
    await CRT.start(COLS, ROWS, CONFIG.glitchEvery);
    const saved = sessionStorage.getItem("user");
    if (saved && Object.hasOwn(CONFIG.users, saved)) {
      user = saved;
      await loadPosts();
      show(listView());
    } else show(bootView());
  })();
})();
 
