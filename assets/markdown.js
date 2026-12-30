// Turns Markdown into rows of coloured characters.
// A row is a list of [character, colour] pairs. Colours are named in crt.js:
// n (light gray) w (white) d (cyan) g (light green) a (yellow).
window.Markdown = (() => {
  const cells = (text, color = "n") => [...text].map((ch) => [ch, color]);
  const repeat = (ch, n, color) => cells(ch.repeat(Math.max(0, n)), color);

  const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", mdash: "—", ndash: "–", hellip: "…" };
  const INLINE = [
    [/^\\([\\`*_{}\[\]()#+\-.!|~<>])/, (m, c) => cells(m[1], c)],
    [/^(`+)([\s\S]*?[^`])\1(?!`)/, (m) => cells(m[2].replace(/^ (.*) $/, "$1"), "a")],
    [/^!\[([^\]]*)\]\([^)]*\)/, (m) => cells(`[IMAGE: ${m[1] || "untitled"}]`, "d")],
    [/^\[([^\]]+)\]\(\s*<?([^)\s>]+)>?[^)]*\)/, (m) => [...inline(m[1], "g"), ...(m[1] === m[2] ? [] : cells(` <${m[2]}>`, "d"))]],
    [/^<((?:https?:\/\/|mailto:)[^>\s]+)>/, (m) => cells(m[1], "g")],
    [/^https?:\/\/[^\s<>)]+/, (m) => cells(m[0], "g")],
    [/^(\*\*|__)(?=\S)([\s\S]*?\S)\1/, (m) => inline(m[2], "w")],
    [/^\*(?=\S)((?:\*\*[\s\S]+?\*\*|[^*])*?[^\s*])\*(?!\*)/, (m) => inline(m[1], "g")],
    [/^_(?=\S)([^_]*?[^\s_])_(?!\w)/, (m) => inline(m[1], "g"), true],
    [/^~~([\s\S]+?)~~/, (m) => inline(m[1], "d")],
    [/^<br\s*\/?>/i, () => [["\n", "n"]]],
    [/^<!--[\s\S]*?-->/, () => []],
    [/^<\/?[a-z][^>]*>/i, () => []],
    [/^&(#x?[0-9a-f]+|\w+);/i, (m, c) => cells(entity(m), c)],
  ];

  function entity([all, name]) {
    if (name[0] !== "#") return ENTITIES[name] ?? all;
    const n = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
    return n >= 32 && n <= 0x10ffff ? String.fromCodePoint(n) : all;
  }

  function inline(text, color) {
    const out = [];
    let i = 0;
    scan: while (i < text.length) {
      const rest = text.slice(i);
      for (const [re, make, wordStart] of INLINE) {
        if (wordStart && /\w/.test(text[i - 1] || "")) continue;
        const m = re.exec(rest);
        if (m) { out.push(...make(m, color)); i += m[0].length; continue scan; }
      }
      const ch = String.fromCodePoint(text.codePointAt(i));
      out.push([ch, color]);
      i += ch.length;
    }
    return out;
  }

  function wrap(chars, width) {
    const rows = [];
    let row = [], word = [];
    const trim = (r) => { while (r.length && r[r.length - 1][0] === " ") r.pop(); return r; };
    const flush = () => {
      if (row.length + word.length > width && row.length) { rows.push(trim(row)); row = []; }
      while (word.length > width) rows.push(word.splice(0, width));
      row.push(...word);
      word = [];
    };
    for (const cell of chars) {
      if (cell[0] === "\n") { flush(); rows.push(trim(row)); row = []; }
      else if (cell[0] === " ") { flush(); if (row.length && row.length < width) row.push(cell); }
      else word.push(cell);
    }
    flush();
    if (row.length || !rows.length) rows.push(trim(row));
    return rows;
  }

  const FENCE = /^ {0,3}(`{3,}|~{3,})/;
  const HEADING = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
  const RULE = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/;
  const QUOTE = /^ {0,3}>\s?/;
  const ITEM = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
  const DIVIDER = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
  const isTable = (lines, i) => lines[i].includes("|") && i + 1 < lines.length && lines[i + 1].includes("-") && lines[i + 1].includes("|") && DIVIDER.test(lines[i + 1]);
  const startsBlock = (lines, i) => FENCE.test(lines[i]) || HEADING.test(lines[i]) || RULE.test(lines[i]) || QUOTE.test(lines[i]) || ITEM.test(lines[i]) || isTable(lines, i);

  function heading(level, text, width) {
    if (level === 1) return [...wrap(inline(text.toUpperCase(), "w"), width), repeat("═", width, "g")];
    if (level === 2) {
      const rows = wrap(inline(text.toUpperCase(), "g"), width);
      return [...rows, repeat("─", Math.max(...rows.map((r) => r.length)), "d")];
    }
    return wrap([...cells("► ", "a"), ...inline(text, "a")], width);
  }

  function table(lines, width) {
    const split = (line) => line.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
    const head = split(lines[0]);
    const right = split(lines[1]).map((c) => /^-+:$/.test(c));
    const body = lines.slice(2).map(split);
    const grid = [head.map((c) => inline(c, "g")), ...body.map((r) => head.map((_, i) => inline(r[i] || "", "n")))];
    const sizes = head.map((_, i) => Math.max(1, ...grid.map((r) => r[i].length)));
    const room = width - 3 * head.length - 1;
    while (sizes.reduce((a, b) => a + b, 0) > room && Math.max(...sizes) > 1) sizes[sizes.indexOf(Math.max(...sizes))]--;
    const line = (l, m, r) => cells(l + sizes.map((s) => "─".repeat(s + 2)).join(m) + r, "d");
    const out = [line("┌", "┬", "┐")];
    grid.forEach((row, n) => {
      const cols = row.map((c, i) => wrap(c, sizes[i]));
      for (let y = 0; y < Math.max(...cols.map((c) => c.length)); y++) {
        const text = cells("│", "d");
        cols.forEach((c, i) => {
          const got = c[y] || [], pad = cells(" ".repeat(sizes[i] - got.length));
          text.push([" ", "n"], ...(right[i] ? [...pad, ...got] : [...got, ...pad]), [" ", "n"], ["│", "d"]);
        });
        out.push(text);
      }
      if (n === 0) out.push(line("├", "┼", "┤"));
    });
    return [...out, line("└", "┴", "┘")];
  }

  function list(lines, width) {
    const out = [];
    let i = 0;
    while (i < lines.length) {
      const m = ITEM.exec(lines[i]);
      const indent = m[1].length;
      const offset = m[0].length - m[3].length;
      const inner = [m[3]];
      let loose = false;
      for (i++; i < lines.length; i++) {
        const next = ITEM.exec(lines[i]);
        if (next && next[1].length < indent + 2) break;
        if (!lines[i].trim()) loose = true;
        inner.push(lines[i].slice(Math.min(offset, /^\s*/.exec(lines[i])[0].length)));
      }
      const task = /^\[([ xX])\]\s+/.exec(inner[0]);
      if (task) inner[0] = inner[0].slice(task[0].length);
      const mark = task ? (task[1] === " " ? "[ ] " : "[√] ") : /\d/.test(m[2]) ? m[2] + " " : "• ";
      if (loose && out.length && out[out.length - 1].length) out.push([]);
      blocks(inner, Math.max(8, width - mark.length), true).forEach((row, y) => out.push([...cells(y ? " ".repeat(mark.length) : mark, "a"), ...row]));
    }
    return out;
  }

  function blocks(lines, width, tight = false) {
    const out = [];
    const add = (rows, gap = true) => {
      if (gap && out.length && out[out.length - 1].length) out.push([]);
      out.push(...rows);
    };
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      let m;
      if (!line.trim()) { i++; continue; }
      if ((m = FENCE.exec(line))) {
        const code = [];
        for (i++; i < lines.length && !lines[i].trim().startsWith(m[1]); i++) code.push(lines[i]);
        i++;
        const rows = code.flatMap((text) => {
          const chars = cells(text, "a"), parts = [];
          do parts.push([["│", "d"], [" ", "n"], ...chars.splice(0, width - 2)]); while (chars.length);
          return parts;
        });
        add(rows);
      } else if ((m = HEADING.exec(line))) {
        add(heading(m[1].length, m[2], width)); i++;
      } else if (RULE.test(line)) {
        add([repeat("─", width, "d")]); i++;
      } else if (QUOTE.test(line)) {
        const inner = [];
        for (; i < lines.length && lines[i].trim() && (QUOTE.test(lines[i]) || !startsBlock(lines, i)); i++) inner.push(lines[i].replace(QUOTE, ""));
        add(blocks(inner, Math.max(8, width - 2)).map((row) => [["▌", "g"], [" ", "n"], ...row]));
      } else if (ITEM.test(line)) {
        const inner = [];
        for (; i < lines.length; i++) {
          if (!lines[i].trim()) {
            if (!/^\s{2,}\S/.test(lines[i + 1] || "") && !ITEM.test(lines[i + 1] || "")) break;
          } else if (inner.length && !ITEM.test(lines[i]) && !/^\s{2,}/.test(lines[i]) && (startsBlock(lines, i) || !lines[i - 1].trim())) break;
          else if (RULE.test(lines[i])) break;
          inner.push(lines[i]);
        }
        add(list(inner, width), !tight);
      } else if (isTable(lines, i)) {
        const inner = [];
        for (; i < lines.length && lines[i].includes("|"); i++) inner.push(lines[i]);
        add(table(inner, width));
      } else {
        let text = "";
        do {
          const hard = / {2,}$|\\$/.test(lines[i]);
          text += lines[i].trim().replace(/\\$/, "") + (hard ? "\n" : " ");
          i++;
        } while (i < lines.length && lines[i].trim() && !startsBlock(lines, i));
        add(wrap(inline(text.trim(), "n"), width));
      }
    }
    return out;
  }

  const clean = (text) => text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").replace(/\t/g, "    ");

  return {
    // Splits "--- title: ... ---" from the text of the post.
    split(source) {
      const text = clean(source);
      const m = /^---\n([\s\S]*?)\n---\s*(?:\n|$)/.exec(text);
      const meta = {};
      if (!m) return { meta, body: text };
      for (const line of m[1].split("\n")) {
        const kv = /^(\w+)\s*:\s*(.*?)\s*$/.exec(line);
        if (kv) meta[kv[1].toLowerCase()] = kv[2].replace(/^(["'])(.*)\1$/, "$2");
      }
      return { meta, body: text.slice(m[0].length) };
    },
    render: (body, width) => blocks(clean(body).split("\n"), width),
  };
})();
