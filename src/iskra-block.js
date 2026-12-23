// The forward experiment uses different framing from the П7 TAP service.
// RECORD and TAPE each start in a new worker. Only the medium crosses over.
const byte = (value) => "$" + value.toString(16).padStart(2, "0").toUpperCase();
const bytes = (entry) =>
  Uint8Array.from(entry.hex.match(/../g), (x) => parseInt(x, 16));

export function blockSetup(run) {
  const {
    loadFrom,
    bytePolls,
    rewindPolls,
    atBeginning,
    badChecksum,
    flipBit,
    protectedMedia,
    badFrame,
    lossAt,
    disconnectAfter,
  } = run.p12;
  const text = ["П12 model"];
  if (loadFrom) {
    const source = {
      "p12-record-algol": "ALGOL 60 9+3",
      "p12-record-fortran": "FORTRAN IV 9+3",
      "p12-record-comment": "ALGOL 60 COMMENT",
      "p12-record-link": "FORTRAN IV EXTERNAL F",
      "p12-record-true": "ALGOL 60 after C:=TRUE and the pending B:=1",
      "p12-record-false": "ALGOL 60 after C:=FALSE and the pending B:=1",
      "p12-record-finish": "ALGOL 60 after END$",
      "p12-record-common": "FORTRAN IV after COMMON",
      "p12-record-trial": "FORTRAN IV after FUNCTION F(X)",
    }[loadFrom];
    text.push("Load " + (source || "the block") + " from " + loadFrom + ".");
  }
  if (atBeginning) text.push("The drive starts at the beginning marker.");
  if (rewindPolls)
    text.push(
      "Rewind reports motion " +
        (rewindPolls === 1 ? "once." : rewindPolls + " times."),
    );
  if (bytePolls)
    text.push("Each request gets one busy poll before completion.");
  if (badChecksum) text.push(loadFrom === "p12-record-algol"
    ? "Only the checksum changes from $60 to $61."
    : "Only the stored checksum increases by one.");
  if (flipBit)
    text.push(
      "Flip bit " +
        flipBit.bit +
        " of payload byte " +
        byte(flipBit.offset) +
        " on a copy of the recording. Keep the recorded checksum.",
    );
  if (protectedMedia) text.push("Write protection is on.");
  if (badFrame)
    text.push(
      badFrame === 1
        ? "The first separator is missing."
        : "The separator is misplaced after " + (badFrame - 2) + " bytes.",
    );
  if (lossAt) text.push("The drive drops ready on transfer " + lossAt + ".");
  if (disconnectAfter)
    text.push(
      "The interface stops answering after request " + disconnectAfter + ".",
    );
  return text.join(" ");
}

export function prepareBlock(data, run, recorded) {
  const { loadFrom, badChecksum, flipBit, xorByte } = run.p12;
  if (!loadFrom) return new Uint8Array();
  const medium = recorded ? recorded.slice() : bytes(data.p12Blocks[loadFrom]);
  if (run.p12.edits) {
    if (flipBit || xorByte || badChecksum || ![1,2].includes(run.p12.edits.length))
      throw Error("Invalid edited recording");
    for (const [offset, mask] of run.p12.edits) {
      if (!Number.isInteger(offset) || offset < 0 || offset >= medium.length-1 ||
          !Number.isInteger(mask) || mask < 1 || mask > 255)
        throw Error("Invalid payload edit");
      medium[offset] ^= mask;
    }
    medium[medium.length-1] = medium.subarray(0,-1).reduce((a,b) => (a+b)&255, 0);
  }
  if (badChecksum) medium[medium.length - 1]++;
  if (flipBit) medium[flipBit.offset] ^= 1 << flipBit.bit;
  if (xorByte) {
    const {offset, mask} = xorByte;
    if (flipBit || badChecksum || !Number.isInteger(offset) || offset < 0 ||
        offset >= medium.length-1 || !Number.isInteger(mask) || mask < 1 || mask > 255)
      throw Error("Invalid cassette byte fault");
    medium[offset] ^= mask;
  }
  return medium;
}

export function checkBlock(data, run, input, result) {
  const { block, length, position } = result;
  const saved = data.p12Blocks[run.id];
  const fault = data.p12Ends[run.id];
  const expected = fault
    ? bytes(data.p12Blocks[fault.source]).subarray(0, fault.accepted)
    : saved
      ? bytes(saved)
      : input;
  const { badFrame, lossAt, disconnectAfter } = run.p12;
  const end = fault
    ? fault.position
    : badFrame
      ? Math.max(0, badFrame - 2)
      : lossAt || disconnectAfter
        ? 0
        : expected.length;
  if (
    !block ||
    block.length !== expected.length ||
    length !== expected.length ||
    position !== end ||
    block.some((b, n) => b !== expected[n])
  )
    throw Error(
      "Cassette contents or final position differ from the circuit replay.",
    );
  if (!length) return "No bytes on the medium.";
  if (fault && length < 4089)
    return (
      length.toLocaleString("en-US") + " of 4,089 bytes accepted · no checksum"
    );
  const sum = block.subarray(0, -1).reduce((a, b) => (a + b) & 255, 0);
  return (
    "Position " +
    position.toLocaleString("en-US") +
    " of " +
    length.toLocaleString("en-US") +
    " · sum " +
    byte(sum) +
    " · stored " +
    byte(block.at(-1))
  );
}

export function showBlocks(host, data, replay, workers, inspect) {
  host.replaceChildren();
  if (data.image !== "trainer") return;
  host.innerHTML = `<h3>Save and load 9+3</h3>
    <p>RECORD sends 4,088 bytes and a checksum to device eight. A fresh machine takes only those bytes,
    then receives TAPE and DISPLAY. The last trial changes the ALGOL checksum by one.</p>
    <p>The П12 model uses the controller manual’s status and data lines. Poll counts are test inputs.
    <a href="https://github.com/ddanila/iskra-1256/blob/main/firmware/trainer-block.md">Read the protocol and its limits ↗</a></p>
    <button id="rom-block-play">Record and load both programs</button>
    <div class="tc-grid">
      <div>
        <h4>ALGOL 60</h4>
        <details><summary>Source sent to RECORD</summary><pre id="rom-source-algol"></pre></details>
        <pre id="rom-save-algol" aria-live="polite"></pre>
        <pre id="rom-load-algol" aria-live="polite"></pre>
      </div>
      <div>
        <h4>FORTRAN IV</h4>
        <details><summary>Source sent to RECORD</summary><pre id="rom-source-fortran"></pre></details>
        <pre id="rom-save-fortran" aria-live="polite"></pre>
        <pre id="rom-load-fortran" aria-live="polite"></pre>
      </div>
      <div>
        <h4>ALGOL 60 · damaged checksum</h4>
        <p>All RAM stores precede the check at $15AF. After 0145, DISPLAY can still run the program.</p>
        <pre id="rom-bad-sum" aria-live="polite"></pre>
      </div>
    </div>
    <details id="rom-controller">
      <summary>Trace the transfers and compare error paths</summary>
      <p>Choose an address to inspect the byte map and select its input, or follow a recording directly to that instruction.</p>
      <div id="rom-requests"></div>
      <h4>What happens to the last byte?</h4>
      <p>Press RECORD on an empty trainer. Losing the checksum can print 0143 twice on the same line.
      The first report selects the CRT. The next stop and readiness check go to device five.
      Use <strong>Device selected at</strong> in a recording to see the last selection.
      The display model leaves the input latch clear.</p>
      <div id="rom-endings"></div>
      <h4>What returns after TAPE?</h4>
      <p>Save ALGOL 9+3 once, then press TAPE and 1 on three fresh trainers.
      Changing bit zero of payload byte $29 changes the interpreter state from two to three.
      The next key returns through $2296 and inserts the digit.
      <a href="https://github.com/ddanila/iskra-1256/blob/main/firmware/trainer-waits.md#how-tape-reaches-2296">Follow the saved words ↗</a></p>
      <button id="rom-wait-play">Compare the same digit after TAPE</button>
      <div class="tc-grid">
        <div><h4>Intact block</h4><pre id="rom-wait-valid" aria-live="polite"></pre></div>
        <div><h4>Changed checksum</h4><pre id="rom-wait-sum" aria-live="polite"></pre></div>
        <div><h4>Changed payload</h4><pre id="rom-wait-bit" aria-live="polite"></pre></div>
      </div>
      <div id="rom-wait-returns"></div>
      <h4>What does a single changed bit do to the program?</h4>
      <p>Save the listing, then give fresh trainers the original block and a copy with one bit changed.
      The copy keeps the original checksum. Both receivers get the same keys after TAPE.
      <a href="https://github.com/ddanila/iskra-1256/blob/main/firmware/trainer-record-fields.md">Follow the changed addresses ↗</a></p>
      <label>Program field
        <select id="rom-field">
          <option value="short">COMMENT · end inside the word</option>
          <option value="reverse">COMMENT · end before the word</option>
          <option value="extra">COMMENT · end on page $10</option>
          <option value="flag">EXTERNAL F · result width</option>
        </select>
      </label>
      <p id="rom-field-change"></p>
      <details><summary>Source sent to RECORD</summary><pre id="rom-field-source"></pre></details>
      <button id="rom-field-play">Compare the two copies</button>
      <div class="tc-grid">
        <div><h4>Original</h4><pre id="rom-field-original" aria-live="polite"></pre></div>
        <div><h4>One changed bit</h4><pre id="rom-field-copy" aria-live="polite"></pre></div>
      </div>
      <div id="rom-field-paths"></div>
      <h4>What happens to an unfinished translation?</h4>
      <p>Press RECORD after the last character below. Each fresh trainer loads
      one copy and continues typing. Watch how the next key uses the saved field.
      Follow <a href="https://github.com/ddanila/iskra-1256/blob/main/firmware/trainer-pause.md">the grammar stack ↗</a>
      or <a href="https://github.com/ddanila/iskra-1256/blob/main/firmware/trainer-skip.md">a skipped alternative ↗</a>.</p>
      <label>Saved field
        <select id="rom-pause">
          <option value="class">ALGOL · saved class $20</option>
          <option value="low">ALGOL · saved class $01</option>
          <option value="live">ALGOL · live class $20</option>
          <option value="cursor">FORTRAN · grammar page</option>
          <option value="finish-skip">ALGOL · offset after END$</option>
          <option value="common-skip">FORTRAN · offset after COMMON</option>
        </select>
      </label>
      <p id="rom-pause-change"></p>
      <div class="tc-grid">
        <div><h4>Sender before RECORD</h4><pre id="rom-pause-source"></pre></div>
        <div><h4>Receiver after TAPE</h4><pre id="rom-pause-resume"></pre></div>
      </div>
      <p id="rom-pause-keys"></p>
      <button id="rom-pause-play">Compare suspended programs</button>
      <div class="tc-grid">
        <div><h4>Intact</h4><pre id="rom-pause-original" aria-live="polite"></pre></div>
        <div><h4>Checksum only</h4><pre id="rom-pause-sum" aria-live="polite"></pre></div>
        <div><h4>Changed field</h4><pre id="rom-pause-copy" aria-live="polite"></pre></div>
      </div>
      <div id="rom-pause-paths"></div>
    </details>`;
  const el = (name) => host.querySelector("#rom-" + name);
  const runs = new Map(
    data.discoveries.filter((r) => r.p12).map((r) => [r.id, r]),
  );
  const languages = ["algol", "fortran"];
  for (const language of languages)
    el("source-" + language).textContent =
      data.p12Blocks["p12-record-" + language].source;
  const play = el("block-play");
  function run(id, target, input, done) {
    const cpu = replay(
      runs.get("p12-" + id),
      el(target),
      (block) => {
        workers.delete(cpu);
        done(block);
      },
      null,
      input,
    );
    workers.add(cpu);
  }
  const pause = el("pause");
  const resume = el("pause-play");
  const describePause = () => {
    const changed = runs.get("p12-pause-" + pause.value);
    const { loadFrom, flipBit } = changed.p12;
    const block = data.p12Blocks[loadFrom];
    const before = bytes(block)[flipBit.offset];
    const address = flipBit.offset + (flipBit.offset >= 24 ? 8 : 0);
    el("pause-source").textContent = block.source;
    el("pause-resume").textContent = data.p12Resumes[changed.id].slice("<TAPE>".length)
      .replace(/^\n/, "<ENTER>\n");
    el("pause-change").textContent =
      "Flip bit " + flipBit.bit + " of payload " + byte(flipBit.offset) +
      ". RAM " + byte(address) + " changes from " + byte(before) +
      " to " + byte(before ^ (1 << flipBit.bit)) + ".";
    el("pause-keys").textContent = ({
      cursor: "Only the page fault takes $2EF3 to $2EF9. The next grammar return recovers page five.",
      live: "The pop at $24E0 replaces the live class. All three stop at error 1700.",
      "finish-skip": "Only the changed offset reads $23B4. Step past $87 and compare the next $88. All three stop normally.",
      "common-skip": "Only the changed offset reads $23BB. Watch $8E skip the count reset, then execute it on the next pass. All three print 2.",
    })[pause.value] || "The first two stop at the semicolon with error 1700. Only the changed field permits the rest of the line.";
    for (const id of ["original", "sum", "copy"]) el("pause-" + id).textContent = "";
  };
  pause.onchange = describePause;
  describePause();
  resume.onclick = () => {
    resume.disabled = pause.disabled = true;
    describePause();
    const id = "pause-" + pause.value;
    const source = runs.get("p12-" + id).p12.loadFrom;
    const [intact, sum] = pause.value === "cursor"
      ? ["pause-heading", "pause-check"]
      : ["clean", "sum"].map((kind) =>
          id.endsWith("-skip") ? id.slice(0, -4) + kind : "pause-" + kind);
    run(source.slice(4), "pause-original", null, (block) => {
      if (!block) {
        resume.disabled = pause.disabled = false;
        return;
      }
      let pending = 3;
      const done = () => {
        if (!--pending) resume.disabled = pause.disabled = false;
      };
      run(intact, "pause-original", block, done);
      run(sum, "pause-sum", block, done);
      run(id, "pause-copy", block, done);
    });
  };
  const compare = el("wait-play");
  const field = el("field");
  const trial = el("field-play");
  const describeField = () => {
    const change = runs.get("p12-field-" + field.value);
    const { loadFrom, flipBit } = change.p12;
    const block = data.p12Blocks[loadFrom];
    el("field-source").textContent = block.source;
    const before = bytes(block)[flipBit.offset];
    const address = flipBit.offset + (flipBit.offset >= 24 ? 8 : 0);
    const action = field.value === "flag" ? "DISPLAY twice" : "DEBUG and DISPLAY";
    el("field-change").textContent =
      "Payload " + byte(flipBit.offset) + " goes to RAM " + byte(address) +
      ". Bit " + flipBit.bit + " changes " + byte(before) + " to " +
      byte(before ^ (1 << flipBit.bit)) + ". Then press " + action + ".";
    el("field-original").textContent = "";
    el("field-copy").textContent = "";
  };
  describeField();
  field.onchange = describeField;
  trial.onclick = () => {
    trial.disabled = field.disabled = true;
    describeField();
    const changed = "field-" + field.value;
    const { loadFrom } = runs.get("p12-" + changed).p12;
    const original = field.value === "flag" ? "field-link" : "field-normal";
    run(loadFrom.slice(4), "field-original", null, (block) => {
      if (!block) {
        trial.disabled = field.disabled = false;
        return;
      }
      let pending = 2;
      const done = () => {
        if (!--pending) trial.disabled = field.disabled = false;
      };
      run(original, "field-original", block, done);
      run(changed, "field-copy", block, done);
    });
  };
  compare.onclick = () => {
    compare.disabled = true;
    el("wait-sum").textContent = "";
    el("wait-bit").textContent = "";
    run("record-algol", "wait-valid", null, (block) => {
      if (!block) {
        compare.disabled = false;
        return;
      }
      let pending = 3;
      const done = () => {
        if (!--pending) compare.disabled = false;
      };
      run("wait-valid-cold", "wait-valid", block, done);
      run("wait-sum", "wait-sum", block, done);
      run("wait-cold", "wait-bit", block, done);
    });
  };
  play.onclick = () => {
    play.disabled = true;
    let pending = languages.length + 1;
    const complete = () => {
      if (!--pending) play.disabled = false;
    };
    el("bad-sum").textContent = "";
    for (const language of languages) {
      el("load-" + language).textContent = "";
      run("record-" + language, "save-" + language, null, (block) => {
        if (!block) {
          complete();
          if (language === "algol") complete();
          return;
        }
        run("load-" + language, "load-" + language, block, complete);
        if (language === "algol") run("checksum", "bad-sum", block, complete);
      });
    }
  };
  for (const [label, id, pc] of [
    ["Verify RAM", "record-algol", "159B"],
    ["Skip A registers", "load-algol", "15D4"],
    ["Busy poll", "load-fortran", "1564"],
    ["Protected", "protected", "151B"],
    ["Lost ready", "drive", "1F59"],
    ["No reply", "interface", "156A"],
    ["Framing fault", "separator", "1564"],
    ["Bad sum", "checksum", "15AF"],
    ["Last payload byte", "end-payload", "1538"],
    ["Checksum request", "end-sum", "1F53"],
    ["Checksum poll", "end-poll", "1F62"],
    ["Stop write", "end-stop", "1F62"],
    ["Verification separator", "end-verify", "1580"],
    ["Intact block", "wait-valid-cold", "0F54"],
    ["Sum only", "wait-sum", "0F54"],
    ["Return to source", "wait-cold", "2296"],
    ["Return after TOO BIG", "wait-reject", "2296"],
    ["Return to grammar", "wait-bound", "2296"],
    ["Return to execution", "wait-run", "2296"],
    ["DISPLAY after damage", "wait-display", "10CD"],
    ["Unchanged end", "field-normal", "36D2"],
    ["End inside word", "field-short", "36D4"],
    ["Earlier end", "field-reverse", "36D6"],
    ["Page comparison", "field-extra", "36D2"],
    ["Original type", "field-link", "3665"],
    ["Changed type", "field-flag", "3667"],
    ["Intact class", "pause-clean", "24D6"],
    ["Changed sum", "pause-sum", "24D6"],
    ["Live class", "pause-live", "24E0"],
    ["Saved class", "pause-class", "24D6"],
    ["Low digit", "pause-low", "24D5"],
    ["Opposite literal", "pause-reverse", "3F80"],
    ["Original page", "pause-heading", "1BDD"],
    ["Sum without page change", "pause-check", "1BDD"],
    ["Grammar page", "pause-cursor", "2EF3"],
    ["Skip $87", "pause-finish-skip", "23AB"],
    ["Skip $8E", "pause-common-skip", "23AB"],
  ]) {
    const name = "p12-" + id;
    const line = document.createElement("div");
    line.className = "tc-controls";
    const button = document.createElement("button");
    button.textContent = label + " $" + pc;
    button.onclick = () => inspect(parseInt(pc, 16), name);
    const link = document.createElement("a");
    link.textContent = "Step through " + name;
    link.href =
      "?mode=trainer&firmware=trainer&pc=" +
      pc +
      "&recording=" +
      name +
      "#machine-code";
    line.append(button, link);
    const fault = data.p12Ends[name];
    if (fault) {
      const reports = document.createElement("small");
      reports.textContent = fault.messages === 2 ? "0143 twice" : "0143 once";
      line.append(reports);
    }
    el(
      fault ? "endings" : id.startsWith("wait-") ? "wait-returns" :
        id.startsWith("field-") ? "field-paths" :
        id.startsWith("pause-") ? "pause-paths" : "requests",
    ).append(line);
  }
}
