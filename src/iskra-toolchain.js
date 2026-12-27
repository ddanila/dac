// Exported by Iskra tools/browser.py from tools/toolchain.mjs. Edit upstream.
// Project services shared by the native driver and the isolated DAC worker.
// All instruction encoding and arithmetic (including conditional assembly)
// go through the same C assembler. No dynamic evaluation of source code.
const upper = (s) => s.toUpperCase();
const hex = (n, width = 4) => upper(n.toString(16)).padStart(width, "0");
const next = (pc, n) => (pc & 0x3f00) | ((pc + n) & 255);
const chars = /'[^']'|"[^"]*"|'''|;.*$/g;
const word = /\$[a-f0-9]+|'[^']'|"[^"]*"|'''|[.]?[a-z_]\w*(?:\.\w+)*/gi;
export function split(line) {
  for (const match of line.matchAll(chars))
    if (match[0][0] === ";")
      return [line.slice(0, match.index).trim(), match[0].trimEnd()];
  return [line.trim(), ""];
}
const parts = (text) => /^(?:([.\w]+):\s*)?([^\s,]+)?\s*(.*)$/.exec(text);
const kinds = ["label", "constant", "register", "variable"];
export function definition(name, value, type, length, line) {
  return { name, value, type: kinds[type], length, line };
}
function diagnostic(loc, code, message, column = 1, related) {
  return {
    ...loc,
    code,
    message,
    column,
    end: column + 1,
    severity: code[0] === "E" ? "error" : "warning",
    related,
  };
}
function path(file, relative) {
  if (/^[\\/]|[:\\\x00-\x1f]/.test(relative)) return null;
  const stack = file.split("/").slice(0, -1);
  for (const part of relative.split("/")) {
    if (part === "..") {
      if (!stack.pop()) return null;
    } else if (part && part !== ".") stack.push(part);
  }
  return stack.join("/");
}
const tokenize = (text) =>
  text.match(
    /'[^']'|'''|"[^"]*"|\$[\da-f]*|0[bBoO]\d+|\d+|\.?[a-z_]\w*(?:\.\w+)*|==|!=|<=|>=|<<|>>|\S/gi,
  ) || [];
function argumentsOf(text) {
  const values = [];
  let depth = 0,
    part = "";
  for (const token of tokenize(text)) {
    if (token === "," && !depth) {
      values.push(part.trim());
      part = "";
      continue;
    }
    if (token === "(") depth++;
    if (token === ")") depth--;
    part += token + " ";
  }
  if (part || values.length) values.push(part.trim());
  return values;
}
// Programming appendix p. 158. The keyboard ROM folds shared glyphs into
// Latin and sets bit 7 on the remaining letters in the Cyrillic row.
const cyrillic = "ЮАБЦДЕФГХИЙКЛМНОПЯРСТУЖВЬЫЗШЭЩЧ";
const shared = "АВСЕНКМОРТХ";
function encodeText(key, operand, stop) {
  if (!/^"(?:[^"]|"")+"$/.test(operand))
    stop("Expected nonempty quoted text. Double a quote inside a string.");
  const bytes = [];
  for (const ch of operand.slice(1, -1).replaceAll('""', '"')) {
    const i = cyrillic.indexOf(ch),
      common = shared.indexOf(ch);
    let code = ch.codePointAt(0);
    if (ch === "Ъ") code = 0x5f;
    else if (ch === "¤") code = 0x24;
    else if (i >= 0) {
      if (key === ".BOSGI") code = 0x60 + i;
      else code = common < 0 ? 0xe0 + i : "ABCEHKMOPTX".charCodeAt(common);
    } else if (code < 32 || code > 0x5e || ch === "$")
      stop(
        "Cannot encode " + ch + " in " + key + ". Use .byte for raw values.",
      );
    bytes.push("$" + hex(key === ".ISKRA7" ? code & 127 : code, 2));
  }
  return ".byte " + bytes.join(",");
}

export function expand(entry, read, backend) {
  const files = new Map(),
    macros = new Map(),
    uses = [],
    rows = [],
    trace = [],
    active = [];
  let bytes = 0,
    serial = 0,
    visits = 0,
    conditions = 0,
    input = 0,
    global = false;
  let here = { file: entry, line: 1 };
  const stop = (message) => {
    throw Object.assign(Error(message), {
      issue: diagnostic(here, "E1001", message),
    });
  };
  function include(file) {
    if (!file || active.includes(file))
      stop("Invalid or circular include " + (file || "outside project"));
    if (!files.has(file)) {
      let text;
      try {
        text = read(file);
      } catch {
        stop("Cannot read include " + file);
      }
      if (typeof text !== "string") stop("Missing source file " + file);
      input += new TextEncoder().encode(text).length;
      if (input >= 1048576 || text.includes("\0"))
        stop("Source must be under 1 MiB with no NUL bytes");
      const lines = text.split(/\r?\n/);
      if (lines.length > 131072) stop("Source exceeds line limit");
      files.set(
        file,
        lines.map((text, i) => ({
          text: split(text)[0],
          file,
          line: i + 1,
          column: text.search(/\S/) + 1,
          suppress: split(text)[1]
            .match(/lint-disable\s+(.+)/i)?.[1]
            .match(/W[0-9]+/g),
        })),
      );
    }
    active.push(file);
    block(
      files.get(file),
      0,
      files.get(file).length,
      new Map(),
      0,
      active.length,
    );
    active.pop();
  }
  function evaluate(expr) {
    if (++conditions > 256) stop("Too many conditional expressions");
    uses.push({ expr, ...here });
    const constants = rows
      .filter((r) => /^\.equ\s/i.test(r.text))
      .map((r) => r.text);
    const a = backend([...constants, ".equ __TEST_VALUE, " + expr].join("\n"));
    if (a.error)
      stop(
        "Expected a constant expression using prior .equ declarations. " +
          a.error,
      );
    return a.defs.at(-1).value;
  }
  const scopes = [];
  function block(lines, from, to, vars, id, depth) {
    if (depth > 32 || trace.length + active.length > 32)
      stop("Expansion nesting exceeds 32");
    const base = scopes.length;
    for (let i = from; i < to; i++) {
      const { file, line } = lines[i];
      here = { file, line, ...(trace.length ? { via: [...trace] } : {}) };
      if (++visits > 131072) stop("Expansion limit exceeded");
      let text = lines[i].text;
      if (text.length > 1023) stop("Statement exceeds 1023 characters");
      if (!text) continue;
      if (id && !global && /^\.[A-Za-z_]\w*:/.test(text)) {
        rows.push({ ...here, text: "__MACRO_ROOT:" });
        global = true;
      }
      if (id)
        text = text.replace(
          word,
          (t) =>
            vars.get(upper(t)) ??
            (t.startsWith(".") &&
            !/^\.(?:equ|reg|var|ram|org|bank|kind|assert|expect|byte|scope|endscope|bcd|nibbles|bosgi|iskra7?|fill|hole|if|else|endif|repeat|endrepeat|include|macro|endmacro)$/i.test(
              t,
            )
              ? ".__M" + id + "_" + t.slice(1)
              : t),
        );
      if (text.length > 1023)
        stop("Expanded statement exceeds 1023 characters");
      let [, label, op = "", operand] = parts(text);
      const key = upper(op);
      if (key === ".SCOPE" || key === ".ENDSCOPE") {
        if (label || operand) stop("Use " + key + " on its own line");
        if (key === ".SCOPE") {
          if (scopes.length >= 32) stop("Alias nesting exceeds 32");
          scopes.push(new Map());
        } else if (scopes.length === base) stop("Unmatched .endscope");
        else scopes.pop();
        continue;
      }
      if (scopes.length && operand && key !== ".MACRO") {
        if (key === ".REG" || key === ".EQU") {
          const name = upper(/^([a-z_]\w*)\s*,/i.exec(operand)?.[1] || "");
          if (!name || /^(A[0-7]|B[0-9A-F]|LO|HI|BANK|PAGE|SIZEOF)$/.test(name))
            stop("Expected an alias name followed by a comma");
          if (scopes.at(-1).has(name)) stop("Duplicate alias " + name);
          scopes.at(-1).set(name, "__S" + ++serial + "_" + name);
        }
        operand = operand.replace(word, (t) => {
          for (let j = scopes.length - 1; j >= 0; j--) {
            const alias = scopes[j].get(upper(t));
            if (alias) return alias;
          }
          return t;
        });
        text = (label ? label + ": " : "") + op + " " + operand;
        if (text.length > 1023)
          stop("Expanded statement exceeds 1023 characters");
      }
      if (label && !label.startsWith(".")) global = true;
      if (key === ".INCLUDE") {
        const m = /^"([^"]+)"$/.exec(operand);
        if (label || !m)
          stop('Use .include "relative/path.asm" on its own line');
        include(path(file, m[1]));
      } else if ([".IF", ".REPEAT", ".MACRO"].includes(key)) {
        if (label) stop("Put labels on a separate line before blocks");
        let j = i + 1,
          other = -1;
        const stack = [key];
        for (; j < to; j++) {
          if (++visits > 262144) stop("Expansion limit exceeded");
          const token = upper(parts(lines[j].text)[2] || "");
          if ([".IF", ".REPEAT", ".MACRO"].includes(token)) stack.push(token);
          if (token === ".ELSE" && stack.length === 1) {
            if (other !== -1 || key !== ".IF") stop("Unexpected .else");
            other = j;
          }
          if ([".ENDIF", ".ENDREPEAT", ".ENDMACRO"].includes(token)) {
            if (token !== ".END" + stack.pop().slice(1))
              stop("Mismatched " + token);
            if (!stack.length) break;
          }
        }
        if (j === to) stop("Unclosed " + key);
        if (key === ".MACRO") {
          const [name, ...params] = upper(operand).split(/[,\s]+/);
          if (
            /^(?:A[0-7]|B[0-9A-F])$/.test(name) ||
            ![name, ...params].every((n) => /^[A-Z_]\w*$/.test(n)) ||
            new Set(params).size !== params.length ||
            macros.has(name)
          )
            stop("Invalid or duplicate macro " + name);
          macros.set(name, {
            lines,
            from: i + 1,
            to: j,
            params,
            file,
            line,
            name,
          });
        } else if (key === ".IF") {
          if (evaluate(operand))
            block(lines, i + 1, other < 0 ? j : other, vars, id, depth + 1);
          else if (other >= 0) block(lines, other + 1, j, vars, id, depth + 1);
        } else {
          const n = evaluate(operand);
          if (n < 0 || n > 16384) stop("Repeat count outside 0..16384");
          for (let k = 0; k < n; k++)
            block(lines, i + 1, j, vars, ++serial, depth + 1);
        }
        i = j;
      } else if (macros.has(key)) {
        if (label) stop("Put labels on a separate line before a macro call");
        const m = macros.get(key),
          args = argumentsOf(operand);
        if (m.params.length !== args.length || args.some((a) => !a))
          stop("Wrong arguments for " + key);
        if (trace.some((t) => t.name === key)) stop("Recursive macro " + key);
        trace.push({ file, line, name: key });
        block(
          m.lines,
          m.from,
          m.to,
          new Map(m.params.map((p, k) => [p, args[k]])),
          ++serial,
          depth + 1,
        );
        trace.pop();
      } else {
        if (key === ".NIBBLES" || key === ".BCD") {
          if (key === ".BCD" && /[^0-9 "]/.test(operand))
            stop("Packed decimal accepts only digit pairs");
          if (!/^"(?:[a-f0-9]{2} *)+"$/i.test(operand))
            stop("Use quoted pairs of hexadecimal digits, high nibble first.");
          const pairs = operand.match(/[a-f0-9]{2}/gi);
          text =
            (label ? label + ": " : "") +
            ".byte " +
            pairs.map((pair) => "$" + pair).join(",");
          if (text.length > 1023)
            stop("Split long nibble sequences across lines");
        } else if (key === ".BOSGI" || key === ".ISKRA" || key === ".ISKRA7") {
          text = (label ? label + ": " : "") + encodeText(key, operand, stop);
          if (text.length > 1023) stop("Split long encoded text across lines");
        }
        bytes += text.length + 1;
        if (bytes >= 1048576 || rows.length >= 65535)
          stop("Expanded program too large");
        rows.push({ ...here, text, column: lines[i].column });
      }
    }
    if (scopes.length !== base) stop("Unclosed .scope");
  }
  include(entry);
  return { rows, macros, files, uses };
}

function expression(s) {
  const tokens = tokenize(s);
  let result = "",
    prev = "",
    unary = false;
  for (let t of tokens) {
    if (/^\$[a-f0-9]+$/i.test(t)) t = upper(t);
    const tight =
      !result ||
      /^[,\])]/.test(t) ||
      /^[[(]$/.test(prev) ||
      unary ||
      (t === "(" && /^(lo|hi|page|bank|sizeof)$/i.test(prev)) ||
      (t === "[" && /^[\w.]/.test(prev));
    unary = /^[-~]$/.test(t) && (!prev || /^[,([+*/%<>=!&|^-]/.test(prev));
    result += (tight ? "" : " ") + t;
    prev = t;
  }
  return result;
}

export function format(source) {
  const out = [];
  let group = [];
  function flush() {
    const width = Math.max(0, ...group.map((x) => x[0].length));
    for (const [code, note] of group)
      out.push(note ? code.padEnd(width + 2) + note : code);
    group = [];
  }
  for (const raw of source.split(/\r?\n/)) {
    const [body, note] = split(raw);
    if (!body) {
      flush();
      if (note || out.at(-1)) out.push(note);
      continue;
    }
    const [, label, op, rest] = parts(body);
    if (label) {
      flush();
      out.push(label + ":" + (!op && note ? "  " + note : ""));
    }
    if (!op) continue;
    const directive = op.startsWith(".");
    const token = directive ? op.toLowerCase() : "    " + upper(op);
    let args = expression(rest);
    if (/^\.(?:include|iskra7?|scope|endscope|bcd|nibbles|bosgi)$/i.test(op))
      args = rest;
    if (/^\.macro$/i.test(op)) args = rest.replace(/\s*,\s*/g, ", ");
    if (/^\$[a-f0-9]+$/i.test(args))
      args =
        "$" +
        args
          .slice(1)
          .padStart(
            /^(\.org|CALL|CALL13|JMP|BNW1|BW1|BW2)$/i.test(op) ? 4 : 2,
            "0",
          );
    group.push([
      token +
        (args
          ? " ".repeat(directive ? 1 : Math.max(1, 13 - token.length)) + args
          : ""),
      note,
    ]);
    if (group.length >= 128) flush();
  }
  flush();
  return out.join("\n").trimEnd() + "\n";
}

function location(row) {
  if (!row) return { line: 1 };
  const { text, ...loc } = row;
  return loc;
}
function diagnose(error, row) {
  const message = error.error;
  const code = /branch crosses/.test(message)
    ? "E2103"
    : /bank/.test(message)
      ? "E2104"
      : /RAM|register|variable/.test(message)
        ? "E2200"
        : /symbol|constant|label/.test(message)
          ? "E2001"
          : "E2000";
  return diagnostic(location(row), code, message, error.column);
}

export function project(entry, read, backend, options = {}) {
  const issues = [];
  let expanded;
  try {
    expanded = expand(entry, read, backend);
  } catch (e) {
    if (!e.issue) throw e;
    return { issues: [e.issue] };
  }
  const { rows, files, macros } = expanded;
  const text = rows.map((r) => r.text);
  // Encode the alternate entry independently. Keep the primary layout and
  // line numbers intact, then require both encodings to agree byte for byte.
  const overlaps = [];
  for (let i = 0; i < text.length; i++) {
    const match = /^\.overlap\s+\$([a-f0-9]{4})$/i.exec(text[i].trim());
    if (!match) continue;
    const instruction = text[i + 1]?.trim();
    const alt = instruction && /^[a-z]/i.test(instruction) &&
      !instruction.includes(":") && backend(instruction);
    const width = alt && !alt.error && alt.starts[0];
    const pc = parseInt(match[1], 16);
    const shared = width === 2 && /^CALL13\s/i.test(instruction);
    if (width !== 1 && !(width === 2 && (pc & 255) !== 255 &&
        (shared || /^(ORI|ANDI|XORI|ADDI)\s/i.test(instruction))))
      return { issues: [diagnostic(location(rows[i]), "E1101",
        "Expected one byte, a page-local immediate or a shared CALL13 after .overlap")] };
    overlaps.push({ i, pc, width, byte: alt.bytes[0], shared, low: alt.bytes[1] });
    // At $38B4 the preceding JMP supplies the CALL opcode and the next
    // instruction supplies its low address byte. Only immediates add bytes.
    text[i] = "";
    text[i + 1] = width === 1 || shared ? "" : ".byte $" + hex(alt.bytes[1], 2);
  }
  const source = text.join("\n");
  let result = backend(source);
  // Recover at statement boundaries for diagnostics only. Never load a recovery image.
  for (let n = 0; result.error && n < 16; n++) {
    const i = result.line - 1;
    const issue = diagnose(result, rows[i]);
    if (text[i]) {
      const [, label, op, rest] = parts(text[i]);
      const token = /mnemonic/.test(issue.message) ? op : rest || op || label;
      const column = rows[i].column || 1;
      issue.column = column + Math.max(0, text[i].indexOf(token));
      issue.end = issue.column + (token?.length || 1);
    }
    if (/duplicate symbol/.test(issue.message)) {
      const name = text[i]
        ?.replace(/^\.(reg|var|equ)\s+/i, "")
        .split(/[:,\s=\[]/)[0];
      const origin = rows
        .slice(0, i)
        .find(
          (r) =>
            upper(
              r.text.replace(/^\.(reg|var|equ)\s+/i, "").split(/[:,\s=\[]/)[0],
            ) === upper(name),
        );
      if (origin) issue.related = location(origin);
    }
    issues.push(issue);
    if (!text[i] || !options.multiple || source.length > 65536) break;
    text[i] = "";
    result = backend(text.join("\n"));
  }
  if (issues.length) return { issues };
  const { defs, bytes, lines, starts, expected } = result;
  for (const { i, pc, byte, width, shared, low } of overlaps) {
    if (!(pc & 255) || lines[pc - 1] !== i || lines[pc] !== i ||
        starts[pc - 1] !== 2 || starts[pc] || bytes[pc] !== byte)
      return { issues: [diagnostic(location(rows[i]), "E1102",
        "Alternate instruction must match the preceding operand")] };
    if (shared && (!starts[pc + 1] || bytes[pc + 1] !== low ||
        result.kind[pc] !== result.kind[pc + 1]))
      return { issues: [diagnostic(location(rows[i]), "E1103",
        "CALL13 low byte must match the following instruction opcode")] };
    starts[pc] = width;
    lines[pc] = i + 2;
  }
  const names = new Map(defs.map((s) => [s.name, s]));
  const xref = Object.create(null);
  for (const s of defs) {
    s.at = location(rows[s.line - 1]);
    xref[s.name] = [];
  }
  for (const [name, m] of macros) {
    if (names.has(name) || options.instructions?.includes(name))
      issues.push(
        diagnostic(
          { file: m.file, line: m.line },
          "E1001",
          "Macro shadows existing name " + name,
        ),
      );
    else {
      const macro = { name, type: "macro", at: { file: m.file, line: m.line } };
      xref[name] = [];
      defs.push(macro);
    }
  }
  for (const { expr, file, line } of expanded.uses)
    for (const t of tokenize(expr))
      if (names.has(upper(t))) xref[upper(t)].push({ file, line });
  let parent = "";
  for (const row of rows) {
    const [, label, op = "", args] = parts(row.text);
    if (label && !label.startsWith(".")) parent = upper(label);
    const input = /^\.(reg|var|equ)$/i.test(op)
      ? args.replace(/^[\w.]+/, "")
      : args;
    for (const t of tokenize(input)) {
      const name = (t[0] === "." ? parent : "") + upper(t);
      if (names.has(name)) xref[name].push(location(row));
    }
    for (const via of row.via || []) {
      const locs = xref[via.name];
      if (
        locs &&
        (locs.at(-1)?.line !== via.line || locs.at(-1)?.file !== via.file)
      )
        locs.push(via);
    }
  }
  const warn = (loc, code, msg, related) => {
    if (!loc || issues.length >= 512) return;
    const file = files.get(loc.file);
    if (
      [file?.[loc.line - 1], file?.[loc.line - 2]].some((r) =>
        r?.suppress?.includes(code),
      )
    )
      return;
    issues.push(diagnostic(loc, code, msg, 1, related));
  };
  if (options.lint) {
    for (const d of defs)
      if (
        !(options.overlay && d.type === "label") &&
        !xref[d.name]?.length &&
        !["DONE", "START", "RESET_LINE", "POWER_ON"].includes(d.name) &&
        (d.type !== "label" || (d.value !== 0 && d.value !== 256))
      )
        warn(d.at, "W100", "Unused " + d.type + " " + d.name);
    const loc = (pc) => location(rows[lines[pc] - 1]);
    const literals = new Map(),
      seen = new Set(),
      reached = new Set();
    const addresses = Object.keys(starts).map(Number);
    const operands = new Set(
      addresses.filter((pc) => starts[pc] === 2).map((pc) => next(pc, 1)),
    );
    for (const pc of addresses) {
      const arg = bytes[next(pc, 1)];
      if (
        [36, 37].includes(bytes[pc]) &&
        /\[\s*(?:\$|\d)/.test(rows[lines[pc] - 1].text)
      ) {
        const n = (literals.get(arg) || 0) + 1;
        literals.set(arg, n);
        if (n === 3)
          warn(
            loc(pc),
            "W104",
            "Repeated RAM address $" + hex(arg, 2) + ". Consider .var",
          );
      }
      if ((pc & 255) === 255 && starts[pc] === 2)
        warn(loc(pc), "W205", "Operand wraps to page start");
    }
    if (options.base) {
      const checks = rows.filter((r) => /^\.expect\s/i.test(r.text));
      for (const [k, v] of Object.entries(expected)) {
        if (issues.length >= 512) break;
        if (!options.base.kind[k] || options.base.bytes[k] !== v) {
          const row =
            checks.find((r) =>
              new RegExp(
                "^\\.expect\\s+\\$0*" + Number(k).toString(16) + "\\s*,",
                "i",
              ).test(r.text),
            ) || checks[0];
          issues.push(
            diagnostic(
              location(row),
              "E3002",
              "Expected byte mismatch at $" + hex(+k),
            ),
          );
        }
      }
    }
    if (options.overlay) {
      const groups = new Set();
      for (const k in lines)
        if (!Object.hasOwn(expected, k) && !groups.has(lines[k])) {
          groups.add(lines[k]);
          if (options.base?.kind[k] === 1 && bytes[k] !== options.base.bytes[k])
            warn(
              loc(+k),
              "W302",
              "Unguarded change to retained byte at $" + hex(+k),
            );
          else warn(loc(+k), "W301", "Overlay lacks .expect for $" + hex(+k));
        }
    }
    const todo = [
      [0, 0, 0],
      [256, 0, 0],
    ];
    const unknown = addresses.some((p) => [0x30, 0x38].includes(bytes[p]));
    while (todo.length) {
      const [pc, bank, depth] = todo.pop();
      const key = pc + bank * 2 + depth * 32768;
      if (seen.has(key) || !starts[pc]) continue;
      seen.add(key);
      reached.add(pc);
      const op = bytes[pc],
        arg = bytes[next(pc, 1)],
        after = next(pc, starts[pc]);
      if (op < 32 || (op >= 44 && op <= 47)) {
        const target = op < 32 ? bank | (op * 256) | arg : (pc & 0x3f00) | arg;
        const row = rows[lines[pc] - 1];
        const [, , mnemonic, operand] = parts(row.text);
        if (
          upper(mnemonic) === "CALL" &&
          names.has(upper(operand)) &&
          names.get(upper(operand)).value !== target
        )
          warn(
            loc(pc),
            "W206",
            "Incoming bank selects $" + hex(target) + " instead of " + operand,
          );
        if (!starts[target] && (!options.overlay || lines[target]))
          warn(
            loc(pc),
            "W201",
            "Target $" +
              hex(target) +
              (operands.has(target)
                ? " is an operand"
                : lines[target]
                  ? " is data or a hole"
                  : " is outside emitted code"),
            lines[target] ? loc(target) : undefined,
          );
        if (op < 32 && depth === 16)
          warn(
            loc(pc),
            "W203",
            "A call path can exceed the 16-entry return stack",
          );
        else todo.push([target, bank, depth + (op < 32 ? 1 : 0)]);
      }
      if ([47, 48, 51, 56, 59].includes(op)) continue;
      if (
        !starts[after] &&
        !options.overlay &&
        (operands.has(after) || (lines[after] && !result.kind[after]))
      )
        warn(
          loc(pc),
          "W204",
          "Execution falls into an operand or hole at $" + hex(after),
        );
      const latch =
        op < 32 ? pc & 8192 : [49, 57].includes(op) ? (pc & 8192) ^ 8192 : bank;
      todo.push([after, latch, depth]);
    }
    if (!unknown && !options.overlay && starts[0]) {
      let last = -2;
      for (const pc of addresses)
        if (!reached.has(pc)) {
          if (pc !== last)
            warn(
              loc(pc),
              "W202",
              "No static path from power or reset to $" + hex(pc),
            );
          last = pc + starts[pc];
        }
    }
    let previous = "";
    for (const row of rows) {
      if (/^\.(kind|bank)\b/i.test(row.text) && upper(row.text) === previous)
        warn(location(row), "W103", "Repeated directive");
      previous = upper(row.text);
      if (/^(?:SUBK|ADDK)\.ST\b/i.test(row.text) && row === rows[0])
        warn(
          location(row),
          "W105",
          "Retained cell is not selected before store",
        );
    }
  }
  return {
    ...result,
    source,
    rows,
    xref,
    issues,
    dependencies: [...files.keys()].slice(1),
  };
}

// Reassemble before returning any formatted edits, including edits to includes.
export function formatted(entry, read, backend, options, file = entry) {
  const before = project(entry, read, backend, options);
  if (before.issues.some((d) => d.severity === "error")) return before;
  const text = format(read(file));
  const after = project(
    entry,
    (f) => (f === file ? text : read(f)),
    backend,
    options,
  );
  const signature = (a) =>
    JSON.stringify([
      a.bytes,
      a.kind,
      a.expected,
      a.starts,
      a.origins,
      a.defs?.map(({ name, type, value, length }) => [
        name,
        type,
        value,
        length,
      ]),
    ]);
  if (
    after.issues.some((d) => d.severity === "error") ||
    signature(before) !== signature(after) ||
    format(text) !== text
  )
    return {
      issues: [
        diagnostic(
          { file, line: 1 },
          "E3001",
          "Formatting changed program meaning or was unstable",
        ),
      ],
    };
  return { ...after, formatted: text };
}

// Table entries come from iskra_describe_extended and the C decoder. Only
// instructions whose size and argument are known may absorb an operand.
export function disassemble(
  bytes,
  mask,
  isa,
  {
    defs = [],
    starts,
    retained,
    rows = [],
    lines = {},
    roles = [],
    edges = {},
    bounded = {},
    audited = {},
    experimental = false,
  } = {},
) {
  const at = new Map(),
    regs = new Map(),
    ram = new Map(),
    used = new Set();
  const constants = new Map(),
    synonyms = new Map();
  const labels = new Map(),
    notes = new Map(),
    references = [],
    decl = [];
  const validName = (n) =>
    /^[a-z_]\w*(?:\.\w+)*$/i.test(n) && !/^(?:A[0-7]|B[0-9A-F])$/i.test(n);
  for (const s of defs) {
    if (
      !validName(s.name) ||
      used.has(upper(s.name)) ||
      !Number.isInteger(s.value)
    )
      continue;
    used.add(upper(s.name));
    if (s.type === "label" && s.value >= 0 && s.value < 16384) {
      if (labels.has(s.value))
        synonyms.set(s.value, [
          ...(synonyms.get(s.value) || []),
          labels.get(s.value),
        ]);
      labels.set(s.value, s.name);
      if (s.evidence) notes.set(s.value, s.evidence.replace(/[\r\n]/g, " "));
    }
    if (
      s.type === "constant" &&
      s.value >= -2147483648 &&
      s.value <= 2147483647
    ) {
      constants.set(upper(s.name), s);
      decl.push(
        ".equ " +
          s.name +
          ", " +
          (s.value === -2147483648 ? "-2147483647 - 1" : s.value),
      );
    }
    if (s.type === "register" && s.value >= 24 && s.value < 48) {
      const token =
        s.value < 32 ? "A" + (s.value - 24) : "B" + hex(s.value - 32, 1);
      decl.push(".reg " + s.name + ", " + token);
      regs.set(token, s.name);
    }
    if (
      s.type === "variable" &&
      s.value >= 0 &&
      s.value < 65536 &&
      Number.isInteger(s.length || 1) &&
      (s.length || 1) > 0
    ) {
      decl.push(
        ".var " +
          s.name +
          (s.length > 1 ? "[" + s.length + "]" : "") +
          " = $" +
          hex(s.value),
      );
      for (let i = 0; i < (s.length || 1) && s.value + i < 256; i++)
        ram.set(s.value + i, s.name + (i ? " + " + i : ""));
    }
  }
  // Reviewed firmware has a complete boundary map and names for known targets.
  // Leave speculative bank destinations numeric.
  const reviewed = starts && retained != null;
  function label(pc) {
    if (reviewed && !labels.has(pc)) return "$" + hex(pc);
    if (!labels.has(pc)) {
      let name =
        pc === 0 ? "power_on" : pc === 256 ? "reset_line" : "L" + hex(pc);
      while (used.has(upper(name))) name = "_" + name;
      used.add(upper(name));
      labels.set(pc, name);
    }
    return labels.get(pc);
  }
  const banks = new Uint8Array(16384),
    operands = new Set(),
    calls = new Map();
  const queue = [];
  for (const pc of [0, 256])
    if (mask[pc]) {
      label(pc);
      queue.push([pc, 1]);
    }
  for (const pc of labels.keys()) if (roles[pc] & 1) queue.push([pc, 0]);
  const branch = (pc, dest, bits) => {
    if (dest < 0 || dest >= 16384) return;
    label(dest);
    queue.push([dest, bits]);
  };
  const sharedCall = (pc) =>
    reviewed && (pc & 255) !== 255 && starts[pc - 1] === 2 &&
    starts[pc] === 2 && bytes[pc] < 32 && starts[pc + 1] &&
    mask[pc] === mask[pc + 1];
  const alternate = (pc) =>
    reviewed && starts[pc - 1] === 2 && (pc & 255) && !sharedCall(pc - 1) &&
    (starts[pc] === 1 || sharedCall(pc) || (starts[pc] === 2 &&
      isa[bytes[pc]]?.form === "imm" && mask[pc] === mask[pc + 1] &&
      !starts[pc + 1] && !(roles[pc + 1] & 1)));
  // A TABLE read can select the opcode itself, even the TABLE opcode
  // at trainer $0B01. Require both a retirement and a matching source
  // boundary. A table read alone still cannot turn data into code.
  const boundedStart = (pc) => reviewed && bounded[pc] && bounded[pc] === starts[pc];
  // The keyboard catalog may read an opcode only as data. The separate
  // audit manifest requires retirement in a completed circuit replay.
  const auditStart = (pc) => reviewed && audited[pc] && audited[pc] === starts[pc];
  const sharedOpcode = (pc) =>
    reviewed && (roles[pc] === 5 ||
      (roles[pc] === 4 && (boundedStart(pc) || auditStart(pc)))) &&
    starts[pc] === isa[bytes[pc]]?.size;
  const status = (pc) => roles[pc] & 1 ? "executed" :
    auditStart(pc) ? "audit" : boundedStart(pc) ? "bounded" :
    starts?.[pc] ? "source" : "inferred";
  function walk() {
    while (queue.length) {
      const [pc, bits] = queue.pop();
      if (
        !mask[pc] ||
        (starts && !starts[pc]) ||
        (roles[pc] & 6 && !alternate(pc) && !sharedOpcode(pc)) ||
        (at.has(pc) && !(bits & ~banks[pc]))
      )
        continue;
      const op = bytes[pc],
        info = isa[op],
        arg = bytes[pc + 1];
      if (
        !info ||
        info.name === ".byte" ||
        (info.experimental && !experimental) ||
        (info.size === 2 && ((pc & 255) === 255 || !mask[pc + 1])) ||
        (info.form === "page" && arg > 63)
      )
        continue;
      at.set(pc, info);
      banks[pc] |= bits;
      if (info.size === 2) operands.add(pc + 1);
      const fall = next(pc, info.size);
      if (op < 32) {
        const low = op * 256 + arg;
        const dest = calls.get(pc) || new Set();
        for (const target of edges[pc] || [])
          if ((target & 8191) === low) dest.add(target);
        for (const bank of [0, 1])
          if (bits & (1 << bank)) dest.add(bank * 8192 + low);
        calls.set(pc, dest);
        for (const target of dest) branch(pc, target, 1 << (target >> 13));
        queue.push([fall, 1 << (pc >> 13)]);
      } else if (info.form === "page") {
        for (const target of edges[pc] || [])
          branch(pc, target, 1 << (target >> 13));
      } else if (!info.name.startsWith("RET")) {
        if (info.form === "branch") branch(pc, (pc & 0x3f00) | arg, bits);
        if (op !== 47)
          queue.push([
            fall,
            info.name.startsWith("BANK") ? 1 << ((pc >> 13) ^ 1) : bits,
          ]);
      }
    }
  }
  walk();
  for (let i = 0; i < 16384; i++)
    if (roles[i] & 1 || starts?.[i]) queue.push([i, 0]);
  walk();
  const output = [
    reviewed
      ? "; Iskra-1256 reader offsets. Reviewed firmware boundaries and names."
      : "; Iskra-1256 reader offsets. Generated L labels are inferred.",
    ...decl,
  ];
  const decoded = {},
    counts = {};
  let kind = 0;
  for (let pc = 0; pc < 16384; ) {
    for (const name of synonyms.get(pc) || []) output.push(name + ":");
    if (labels.has(pc))
      output.push(
        label(pc) + ":" + (notes.has(pc) ? "  ; " + notes.get(pc) : ""),
      );
    if (!mask[pc]) {
      let end = pc + 1;
      while (end < 16384 && !mask[end] && !labels.has(end)) end++;
      output.push(".hole " + (end - pc) + "  ; $" + hex(pc) + " unknown");
      pc = end;
      continue;
    }
    if (mask[pc] !== kind) {
      kind = mask[pc];
      output.push(".kind " + (kind === 2 ? 2 : 1));
    }
    const info = at.get(pc),
      op = bytes[pc],
      arg = bytes[pc + 1];
    const retainedOperand =
      reviewed && kind === 2 && mask[pc + 1] === 1 && retained[pc + 1] === arg;
    const dual = alternate(pc + 1) && at.get(pc + 1)?.size === starts[pc + 1];
    const conflict =
      (operands.has(pc) && !sharedCall(pc - 1) && (!!info || roles[pc] & 1)) ||
      (roles[pc] & 1 && roles[pc] & 6 && !sharedOpcode(pc)) ||
      (info?.size === 2 &&
        ((!reviewed && labels.has(pc + 1)) ||
          (!dual && (at.has(pc + 1) || roles[pc + 1] & (reviewed ? 1 : 5))) ||
          (mask[pc + 1] !== kind && !retainedOperand)));
    let n = 1,
      text = ".byte $" + hex(op, 2),
      manual = "-",
      note = conflict
        ? "conflict"
        : roles[pc] & 4
          ? "table"
          : roles[pc] & 2
            ? "operand"
            : "literal";
    if (info && !conflict) {
      n = info.size;
      if (reviewed && n === 2 && labels.has(pc + 1)) {
        const aliases = [...(synonyms.get(pc + 1) || []), labels.get(pc + 1)];
        for (const name of aliases)
          output.push(".equ " + name + ", $" + hex(pc + 1));
      }
      if (n === 2 && retainedOperand)
        output.push(".expect $" + hex(pc + 1) + ", $" + hex(arg, 2));
      text = info.template;
      manual = info.manual;
      note = status(pc);
      if (info.form === "branch") {
        const target = (pc & 0x3f00) | arg;
        references.push({ pc, target, type: "branch" });
        text = info.name + " " + label(target);
      } else if (op < 32) {
        const targets = [...calls.get(pc)];
        for (const target of targets)
          references.push({ pc, target, type: "call" });
        if (targets.length === 1) {
          output.push(".bank " + (targets[0] >> 13));
          text = "CALL " + label(targets[0]);
        } else text = "CALL13 $" + hex(op * 256 + arg);
      } else if (info.form === "direct")
        text = info.name + " [" + (ram.get(arg) ?? "$" + hex(arg, 2)) + "]";
      else if (n === 2) text = info.name + " $" + hex(arg, 2);
      else
        text = text.replace(
          /\b(?:B[0-9A-F]|A[0-7])\b/g,
          (r) => regs.get(r) ?? r,
        );
      // Require a direct source reference AND an equal encoded operand. A
      // coincidental match between a literal and a constant is not evidence.
      const original = rows[lines[pc] - 1]?.text;
      if (original && ["imm", "small", "page"].includes(info.form)) {
        const key = upper(parts(original)[3]);
        const constant = constants.get(key);
        if (
          constant &&
          constant.value === (info.form === "small" ? (op & 3) + 1 : arg)
        )
          text = info.name + " " + constant.name;
      }
      decoded[pc] = text;
    }
    counts[note] = (counts[note] || 0) + 1;
    if (sharedOpcode(pc) && !conflict) note += " + table";
    const dest = edges[pc] || [];
    if (info?.form === "page")
      for (const target of dest)
        references.push({ pc, target, type: "dispatch" });
    if (dest.length)
      note +=
        " -> " + dest.map((i) => labels.get(i) || "$" + hex(i)).join(", ");
    output.push(
      "    " +
        text.padEnd(19) +
        " ; " +
        hex(pc) +
        " " +
        hex(op, 2) +
        (n === 2 ? " " + hex(arg, 2) : "   ") +
        " " +
        manual +
        " " +
        note,
    );
    if (n === 2 && dual) {
      const entry = at.get(pc + 1);
      const role = status(pc + 1);
      const extra = entry.size === 2 ? hex(bytes[pc + 2], 2) : "";
      const shared = sharedCall(pc + 1);
      const alternateText = shared ? "CALL13 $" + hex(arg * 256 + bytes[pc + 2])
        : entry.template + (extra ? " $" + extra : "");
      if (shared)
        for (const target of calls.get(pc + 1))
          references.push({ pc: pc + 1, target, type: "call" });
      decoded[pc + 1] = alternateText;
      counts[role] = (counts[role] || 0) + 1;
      output.push(".overlap $" + hex(pc + 1),
        "    " + alternateText.padEnd(19) + " ; " + hex(pc + 1) +
        " " + hex(arg, 2) + " " + extra.padEnd(2) + " " + entry.manual + " " + role);
      if (!shared) n += entry.size - 1;
    }
    pc += n;
  }
  return {
    source: output.join("\n") + "\n",
    references,
    counts,
    labels: Object.fromEntries(labels),
    decoded,
  };
}

export function stage(c, text) {
  const bytes = new TextEncoder().encode(text);
  if (bytes.length >= c.lab_capacity() || bytes.includes(0))
    throw Error("Expanded source must be under 1 MiB with no NUL bytes");
  const target = new Uint8Array(
    c.memory.buffer,
    c.lab_source(),
    c.lab_capacity(),
  );
  target.set(bytes);
  target[bytes.length] = 0;
}
export function wasm(c, source, { wrap = false, experimental = false } = {}) {
  stage(c, source);
  const buffer = c.memory.buffer,
    mem = new Uint8Array(buffer);
  const string = (p) =>
    new TextDecoder().decode(mem.subarray(p, mem.indexOf(0, p)));
  if (!c.lab_check(wrap, experimental))
    return {
      line: c.lab_error_line(),
      column: c.lab_column(),
      error: string(c.lab_error()),
    };
  const u8 = (p) => new Uint8Array(buffer, p, 16384);
  const bytes = Array.from(u8(c.lab_candidate())),
    kind = Array.from(u8(c.lab_mask()));
  const map = new Uint32Array(buffer, c.lab_mapping(), 16384),
    origin = new Uint16Array(buffer, c.lab_origins(), 16384);
  const sizes = u8(c.lab_starts()),
    checks = u8(c.lab_checks()),
    values = u8(c.lab_expected());
  const defs = [],
    starts = {},
    lines = {},
    origins = {},
    expected = {};
  for (let i = 0; i < 16384; i++) {
    if (map[i]) {
      lines[i] = map[i];
      origins[i] = origin[i];
    }
    if (sizes[i]) starts[i] = sizes[i];
    if (checks[i]) expected[i] = values[i];
  }
  for (let i = 0; c.lab_symbol(i); i++)
    defs.push(
      definition(
        string(c.lab_symbol(i)),
        c.lab_value(i),
        c.lab_type(i),
        c.lab_length(i),
        c.lab_definition(i),
      ),
    );
  return { bytes, kind, lines, origins, starts, expected, defs };
}
