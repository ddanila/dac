import evidence from "./iskra-rom-evidence.json";
import { printerSetup, printerBytes } from "./iskra-print.js";
import { blockSetup, checkBlock, prepareBlock, showBlocks } from "./iskra-block.js";

const hex = n => n.toString(16).padStart(4, "0").toUpperCase();
const count = n => n.toLocaleString("en-US");
const palette = ["#586260", "#b8d692", "#71bcd7", "#df8dae", "#e7b367", "#df8dae", "#df8dae", "#df8dae"];
const roles = [[1,"Instruction"], [2,"Operand"], [4,"Table read"]];
const provenance = ["Missing", "Retained", "Reconstructed"];

export async function mountAudit(host, machine, asset, trainer) {
  const versions = import.meta.env.VITE_ISKRA_ROLES;
  const images = await Promise.all(["p7","trainer"].map(async image => {
    const bytes = await asset("roles-" + image + ".json", versions[image]);
    const data = JSON.parse(new TextDecoder().decode(bytes));
    if (data.image !== image || data.roles.length !== 16384)
      throw Error("Firmware coverage revision mismatch");
    return data;
  }));
  // The byte maps pin the replay build. The historical exhibit retains its own CPU report.
  if (!images[0].wasm || images[0].wasm!==images[1].wasm)
    throw Error("Different replay builds");
  // An older supplement must never change a refreshed map or block replay.
  const available = !!evidence.counts && versions.trainer === evidence.map &&
    images[1].revision === evidence.revision && images[1].wasm === evidence.wasm;
  const filters = {
    "bounded-only": ["Only in bounded recordings", r => r.tier === "bounded"],
    "keyboard": ["Stock keyboard · completed", r => r.tier === "keyboard"],
    "keyboard-bounded": ["Stock keyboard · bounded", r => r.tier === "keyboard-bounded"],
    "media": ["Cassette fault · completed", r => r.tier === "media"],
    "media-bounded": ["Cassette fault · bounded", r => r.tier === "media-bounded"],
    "edited": ["Edited cassette · completed", r => r.tier === "edited"],
    "edited-bounded": ["Edited cassette · bounded", r => r.tier === "edited-bounded"],
    "excluded": ["Proven unreachable in CPU model", r => r.tier === "excluded"],
    "unresolved": ["Still unresolved", r => ["unresolved","selector"].includes(r.tier)],
    "slots": ["Unresolved data slots", r => r.tier === "unresolved" && r.slot],
    "pattern": ["Unresolved raw $38", (r, i) => r.tier === "unresolved" &&
      r.kind === "raw" && data.rom.slice(2*i, 2*i+2) === "38"],
    "pairs": ["Unresolved TABLE RET starts", (r, i) => r.tier === "unresolved" && r.pair === i],
  };
  const supplement = i => available && data.image === "trainer" && evidence.extra[i];
  const module=await WebAssembly.compile(await asset("audit.wasm",images[0].wasm));
  host.innerHTML = `
    <p>Each square is one ROM byte. Colors and totals reflect completed sessions. Unseen bytes may still be executable. Reconstructed bytes remain experimental.</p>
    <div class="tc-controls">
      <label>Firmware<select id="rom-image"><option>П7</option><option>П10 + П9 trainer</option></select></label>
      <label>Show<select id="rom-filter">
        <option value="all">All roles</option><option value="baseline">Baseline map</option><option value="new">New evidence</option>
        <option value="1">Instructions</option><option value="2">Operands</option><option value="4">Table reads</option>
        <option value="mixed">Overlapping roles</option><option value="zero">Unseen</option>
        <option value="issues">Source conflicts</option><option value="branch">One-sided branches</option>
        <option value="text">Unread text</option><option value="static">Unexecuted instructions</option>
        <option value="bounded">Bounded recordings</option>
      </select></label>
      <label>Provenance<select id="rom-origin"><option value="">All bytes</option>
        <option value="1">Retained</option><option value="2">Reconstructed</option><option value="0">Missing</option>
      </select></label>
    </div>
    <p id="rom-totals"></p>
    <section id="rom-closure" hidden>
      <p id="rom-accounted"></p>
      <details><summary>Coverage by configuration and proof assumptions</summary>
        <p>Each row covers its own workloads. The stock keyboard row includes tests with the cassette disconnected. Only observed keyboard reads count toward stock coverage. An exclusion rules out fetches, operands and lookups from power or reset in the functional model, allowing arbitrary initial memory and device replies. It does not establish historical padding.</p>
        <table><thead><tr><th>Profile</th><th>Completed</th><th>Bounded only</th><th>Excluded</th><th>Open</th></tr></thead>
          <tbody id="rom-profiles"></tbody></table>
      </details>
    </section>
    <details id="rom-bounded" hidden>
      <summary>Bounded circuit recordings</summary>
      <p>Each link opens a ROM read. DISPATCH selects a destination and TABLE loads the byte into ACC.
        The recordings below end before a keyboard wait. Completed-session totals exclude them.</p>
      <div id="rom-prefixes"></div>
    </details>
    <details id="rom-string">
      <summary>Save, rewind and reload a string</summary>
      <p>Save TEST from СА01 on a blank cassette, rewind with F04(2) and load СА02.
        The final print reads the second variable. Both directions use the same
        backward copy loop for four letters and four spaces.</p>
      <div class="tc-controls" id="rom-string-links"></div>
      <button id="rom-string-play">Replay string transfer</button>
      <pre id="rom-string-result" aria-live="polite"></pre>
      <a href="?firmware=p7&pc=366A#machine-code">Step through the eight stores in the firmware explorer</a>
    </details>
    <section id="rom-jumps">
      <h3>One digit changes the jump</h3>
      <p>Run a stored conditional jump with <code>СЧЕТ 1 СТОП</code>. The machine shows whether it took the jump to М01. At $1827 the firmware subtracts B4 from zero. The result selects either the whole message or its last eight characters.</p>
      <button id="rom-compare">Replay both jumps</button>
      <div class="tc-grid">
        <div>
          <h4>1 = 2 · НЕ ВЫПОЛНЕН</h4>
          <p>B4 = 1 · $182A calls <button id="rom-skipped">$1A45</button> · reads $0507–0511</p>
          <pre id="rom-negative" aria-live="polite"></pre>
        </div>
        <div>
          <h4>1 = 1 · ВЫПОЛНЕН</h4>
          <p>B4 = 0 · $182E calls <button id="rom-taken">$1A3A</button> · reads $050A–0511</p>
          <pre id="rom-positive" aria-live="polite"></pre>
        </div>
      </div>
    </section>
    <section id="rom-words">
      <h3 id="rom-word-title"></h3>
      <p id="rom-explanation"></p>
      <div class="tc-controls" id="rom-path"></div>
      <button id="rom-word-compare"></button>
      <div class="tc-grid">
        <div><h4 id="rom-hit-title"></h4><pre id="rom-hit" aria-live="polite"></pre></div>
        <div><h4 id="rom-control-title"></h4><pre id="rom-control" aria-live="polite"></pre></div>
      </div>
    </section>
    <section id="rom-cassette" hidden>
      <h3>Cassette execution</h3>
      <section id="rom-blocks"></section>
      <h3>Compare the short TAP adapter</h3>
      <p>Three cold starts with 4 KiB. Choose a highlighted branch to see where execution diverges.
        This adapter uses 256-byte zones. The trainer tries to verify a much longer block.</p>
      <button id="rom-tapes">Replay all three</button>
      <div class="tc-grid">
        <div>
          <h4>Disconnected · TAPE</h4>
          <pre id="rom-offline" aria-live="polite"></pre>
          <p>Device 8 gives no answer to command $0F. The status check falls through to the error handler.</p>
          <div class="tc-controls" id="rom-offline-links"></div>
        </div>
        <div>
          <h4>Empty · TAPE</h4>
          <pre id="rom-empty" aria-live="polite"></pre>
          <p>Command $0C finds no zone. The adapter supplies 4,089 zeros.
            The checksum test falls through to END OF FILE.</p>
          <div class="tc-controls" id="rom-empty-links"></div>
        </div>
        <div>
          <h4>Empty · RECORD</h4>
          <pre id="rom-record" aria-live="polite"></pre>
          <p>Commands $08 and $09 send 4,088 bytes and a sum. Only 256 bytes fit.
            On read 25, command $0D returns $02. After polling, A4 holds $00.
            Three mismatches at RAM $0020 lead to error 0145.</p>
          <div class="tc-controls" id="rom-record-links"></div>
        </div>
      </div>
      <details id="rom-zone" hidden>
        <summary id="rom-zone-summary"></summary>
        <p>Offsets $00–17 come from RAM $0000–0017. The highlighted byte at offset $18 maps to RAM $0020.
          The firmware skips the eight A registers and sums the full block modulo 256.</p>
        <pre id="rom-dump"></pre>
      </details>
    </section>
    <details id="rom-dictionary" hidden>
      <summary id="rom-coverage"></summary>
      <p>A complete lookup reads the length, offset and every spelling byte in order. The editor also reads lengths on their own.</p>
      <label>Dictionary entry <select id="rom-token"></select></label>
      <div id="rom-evidence" aria-live="polite"></div>
      <div class="tc-controls" id="rom-slots"></div>
      <pre id="rom-output" aria-live="polite"></pre>
    </details>
    <div class="tc-grid"><div>
      <div class="tc-key" id="rom-key"></div>
      <canvas id="rom-map" width="1024" height="1024" tabindex="0" aria-label="ROM bytes, 128 per row. Use arrows to move or enter a hexadecimal address."></canvas>
      <div class="tc-controls"><button id="rom-prev">Previous</button><button id="rom-next">Next match</button><span id="rom-count"></span></div>
    </div><div>
      <label>Address (hex) <input id="rom-address" size="5" maxlength="4" spellcheck="false"></label>
      <section id="rom-byte" aria-live="polite"></section>
      <h3>Replay a discovery</h3>
      <p>The replay starts a separate machine and leaves your current program running.</p>
      <div class="tc-controls"><select aria-label="Recorded session" id="rom-run"></select><button id="rom-play">Replay</button></div>
      <p id="rom-info"></p><pre id="rom-screen" aria-live="polite"></pre>
    </div></div>`;
  const el = key => host.querySelector("#rom-" + key);
  const canvas = el("map"), ctx = canvas.getContext("2d");
  let data, pc, matches, incoming, worker;
  const bounded = new Map();
  function dispatchLink({name, reader, slot, target, step, table, at, role, guard, opcode}) {
    let caption;
    if (role) {
      caption = (role === "outcome" ? "additional branch exit" : role)+" at $"+hex(at);
    } else {
      const reading = table === undefined ? " → $"+hex(target) :
        " = $"+hex(table).slice(-2)+" · next $"+hex(target);
      caption = "$"+hex(reader)+" reads $"+hex(slot)+reading;
    }
    const stop = guard === undefined ? "" : " · stops before $"+hex(guard)+" ($"+hex(opcode).slice(-2)+")";
    const link = node("a", name+" #"+step+" · "+caption+stop);
    link.href = "?mode=trainer&firmware=trainer&pc="+hex(at ?? reader)+"&bounded="+encodeURIComponent(name)+"#machine-code";
    return link;
  }
  function showBounded() {
    for (const [key, [title]] of Object.entries(filters)) {
      el("filter").querySelector('[value="'+key+'"]')?.remove();
      if (available && data.image === "trainer") el("filter").add(new Option(title, key));
    }
    const show = available && data.image === "trainer";
    el("closure").hidden = !show;
    if (show) {
      const {completed, bounded: partial, excluded, open} = evidence.counts;
      el("accounted").textContent = "Including additional keyboard runs, cassette faults and edited recordings · " + count(completed) +
        " completed + " + partial + " bounded only + " + excluded + " excluded by proof = " +
        count(16384-open) + " accounted for (" + ((16384-open)*100/16384).toFixed(2) +
        "%). " + open + " remain open. Map colors use the original session set.";
      el("profiles").replaceChildren();
      for (const [name, stats] of Object.entries(evidence.profiles)) {
        const row = node("tr","");
        row.append(node("th",name), ...["completed","bounded","excluded","open"].map(k=>node("td",count(stats[k] || 0))));
        el("profiles").append(row);
      }
    }
    bounded.clear();
    el("prefixes").replaceChildren();
    el("bounded").hidden = !data.prefixes?.length;
    el("filter").querySelector('[value="bounded"]').disabled = !data.prefixes?.length;
    for (const item of data.prefixes || []) {
      const row = node("div","");
      row.append(dispatchLink(item));
      el("prefixes").append(row);
      for (const address of new Set([item.reader, item.slot, item.target, item.guard])) {
        if (address === undefined) continue;
        if (!bounded.has(address)) bounded.set(address, []);
        bounded.get(address).push(item);
      }
    }
    for (const [pc, uses] of Object.entries(data.prefixUses || {})) {
      const entries = bounded.get(+pc) || [];
      for (const [name, step, role] of uses) {
        if (!entries.some(item => item.name === name))
          entries.push({name, step, role, at: +pc});
      }
      bounded.set(+pc, entries);
    }
  }
  const comparisons = new Set();
  const node = (tag,text) => {
    const item = document.createElement(tag);
    item.textContent = text;
    return item;
  };
  for (const [i,title] of ["Unseen","Instruction","Operand","Overlap","Table read"].entries()) {
    const key = node("span",title);
    key.style.borderBottom = "4px solid " + palette[i];
    el("key").append(key);
  }

  function draw() {
    ctx.fillStyle = "#101716";
    ctx.fillRect(0,0,1024,1024);
    const map = el("filter").value==="baseline" ? data.baseline : data.roles;
    for(const i of matches) {
      ctx.fillStyle = palette[map[i]];
      ctx.fillRect(i%128*8, (i>>7)*8, 7,7);
    }
    const x = pc%128*8, y = (pc>>7)*8;
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#111";
    ctx.strokeRect(x-4,y-4,16,16);
    ctx.strokeStyle = "white";
    ctx.strokeRect(x-2,y-2,12,12);
  }

  function select(address) {
    pc = Math.max(0,Math.min(16383,address));
    el("address").value = hex(pc);
    draw();
    const [file,line,source,label] = data.source[pc];
    const role = Number(data.roles[pc]);
    const byte = data.mask[pc] === "0" ? "—" : "$"+data.rom.slice(pc*2,pc*2+2).toUpperCase();
    const detail = el("byte");
    detail.replaceChildren(node("h3","$"+hex(pc)+" · "+byte+" · "+provenance[data.mask[pc]]),
      node("pre",(label ? label+"\n" : "")+source));
    const link = node("a",data.paths[file]+" · line "+line+" ↗");
    link.href = "https://github.com/ddanila/iskra-1256/blob/"+data.revision+"/firmware/"+data.paths[file]+"#L"+line;
    link.target="_blank";
    link.rel="noopener";
    detail.append(link,node("p",count(data.hits[pc] || 0)+" retirements in completed sessions on the original map · "+(data.issues[pc] || ["No source conflict"]).join(", ")));
    const extra = supplement(pc);
    if (extra) {
      const reading = mask => roles.filter(([bit]) => mask & bit).map(([,label]) => label).join(", ");
      const note = {
        bounded: "Bounded recording only · "+reading(extra.bounded),
        keyboard: "Completed stock keyboard replay.",
        "keyboard-bounded": "Bounded stock keyboard recording. No completed wait verified.",
        excluded: "Proven unreachable in the functional CPU model from power or reset. No fetch, argument or lookup is possible under the stated assumptions.",
        media: "Completed cassette fault replay · table read.",
        "media-bounded": "Bounded cassette fault recording · table read. No completed wait verified.",
        edited: "Completed edited cassette replay.",
        "edited-bounded": "Bounded edited cassette recording. No completed wait verified.",
        unresolved: "Unresolved · no evidence of use in the tested paths. Padding remains unproved.",
      }[extra.tier];
      const info = node("p", note);
      if (extra.keyboard) {
        const {id, role, pc: reader, contacts, step, retired} = extra.keyboard;
        info.append(" "+({O:"Opcode",A:"Operand",L:"Lookup"})[role]+" at PC $"+hex(reader)+
          ", step "+count(step)+". Cold power, 4 KiB RAM, no tape.");
        if (extra.selector) info.append(" Dispatch at $0F54 enters via $0F8F and $06D9. The low digit of A3 is five. The branch at $06C9 falls through without a forced selector.");
        if (retired) {
          info.append(" Final wait after "+count(retired)+" instructions.");
          const play = node("button","Replay keyboard sequence");
          const screen = node("pre","");
          const run = {id:"keyboard-"+id, image:"trainer",ramKiB:4,contacts,keyboardRoute:true};
          play.onclick = () => {
            worker?.terminate();
            el("play").disabled = play.disabled = true;
            worker = replay(run,screen,()=>{ el("play").disabled = play.disabled = false; });
          };
          detail.append(play,screen);
        }
        const keys = node("details","");
        keys.append(node("summary","Keyboard contacts in hexadecimal"),node("p",contacts.join(" ")));
        detail.append(keys);
      }
      for (const h of extra.routes || []) {
        const [a,x,b,y] = h.change;
        const edits = y ? [[a,x],[b,y]] : [[a,x]];
        const loadFrom = "p12-record-"+h.source;
        const contacts = h.key === 256 ? ["27"] : ["27",h.key.toString(16).padStart(2,"0")];
        const description = edits.map(([offset,mask]) =>
          "$"+hex(offset).slice(-2)+" XOR $"+hex(mask).slice(-2)).join(", ");
        info.append(" "+({O:"Opcode",A:"Operand",L:"Lookup"})[h.role]+" at PC $"+hex(h.pc)+
          ", step "+count(h.step)+". Edit "+loadFrom+" ("+description+"), recompute the checksum and press TAPE"+
          (h.key === 256 ? "." : " then "+(h.key === 83 ? "DISPLAY" : "A")+"."));
        if (h.retired) {
          const play = node("button","Replay edited cassette · "+h.role);
          const screen = node("pre","");
          const run = {id:"edited-"+pc+"-"+h.role,image:"trainer",ramKiB:4,contacts,p12:{loadFrom,atBeginning:true,edits}};
          play.onclick = () => {
            worker?.terminate();
            el("play").disabled = play.disabled = true;
            worker = replay(run,screen,()=>{ el("play").disabled = play.disabled = false; });
          };
          detail.append(play,screen);
        }
      }
      if (extra.media) {
        const {run,step} = extra.media;
        const mask = run.p12.xorByte?.mask ?? (1 << run.p12.flipBit.bit);
        info.append(" Dispatch $0F54 at step "+count(step)+". Change payload $29 on "+run.p12.loadFrom+
          " with XOR $"+hex(mask).slice(-2)+", retain the original checksum, then press TAPE and A.");
        if (extra.tier === "media") {
          const play = node("button","Replay cassette fault");
          const screen = node("pre","");
          play.onclick = () => {
            worker?.terminate();
            el("play").disabled = play.disabled = true;
            worker = replay(run,screen,()=>{ el("play").disabled = play.disabled = false; });
          };
          detail.append(play,screen);
        }
      } else if (!extra.routes && !extra.keyboard && extra.may) {
        info.append(" Roles still possible in the model · "+reading(extra.may)+".");
      }
      if (extra.slot) info.append(" Forced read at $"+hex(extra.slot[0])+" with ACC=$"+hex(extra.slot[1]).slice(-2)+".");
      if (extra.pair !== undefined) info.append(" TABLE RET byte pattern at $"+hex(extra.pair)+".");
      const method = node("a","How we tested these bytes ↗");
      method.href = "https://github.com/ddanila/iskra-1256/blob/"+evidence.research+"/docs/trainer-rom.md#accounting-for-every-byte";
      info.append(" ",method);
      detail.append(info);
    }
    if (bounded.has(pc)) {
      const panel=node("details","");
      panel.open=bounded.get(pc).length<=3 || el("filter").value==="bounded";
      panel.append(node("summary","Bounded recordings · excluded from totals"));
      for (const item of bounded.get(pc)) {
        const row=node("div","");
        row.append(dispatchLink(item));
        panel.append(row);
      }
      detail.append(panel);
    }
    if (el("filter").value==="baseline") {
      const earlier=roles.filter(([bit])=>data.baseline[pc]&bit).map(([,name])=>name);
      detail.append(node("p","Baseline · "+(earlier.join(", ")||"Unseen")+". Counts and witnesses include the expanded search."));
    }
    let witness;
    for(const [bit,name] of roles) if(role&bit) {
      const id = data.runs[data.witness[pc][bit]];
      detail.append(node("div",name+" · "+id+(data.baseline[pc]&bit?" · baseline":" · new")));
      if (data.discoveries.some(r => r.id===id)) witness=id;
    }
    if (witness && el("run").value!==witness) {
      el("run").value=witness;
      describe();
    }
    for (const [name,addresses] of [["Transfers from",incoming[pc]],["Transfers to",data.edges[pc]],["Table readers",data.readers[pc]],["Static references",data.static[pc]]]) {
      if (!addresses?.length) continue;
      const row = node("p",name+" ");
      for (const dest of addresses) {
        const button = node("button",hex(dest));
        button.onclick=()=>select(dest);
        row.append(button);
      }
      detail.append(row);
    }
  }

  function filter() {
    const origin=el("origin").value, key=el("filter").value;
    matches=[];
    for (let i=0;i<16384;i++) {
      if (origin && data.mask[i]!==origin) continue;
      const r=Number(data.roles[i]), notes=data.issues[i]||[];
      if (key==="all" || key==="baseline" || (r&Number(key)) ||
          (key==="bounded" && bounded.has(i)) ||
          (filters[key] && supplement(i) && filters[key][1](supplement(i),i)) ||
          (key==="new" && data.roles[i]!==data.baseline[i]) ||
          (key==="mixed" && (r&(r-1))) || (key==="zero" && !r) ||
          (key==="issues" && notes.some(n=>/^(executed |operand in |read as data)/.test(n))) ||
          (key==="branch" && notes.includes("one successor")) ||
          (key==="text" && notes.includes("unread text")) ||
          (key==="static" && notes.includes("unexecuted instruction"))) matches.push(i);
    }
    el("count").textContent=count(matches.length)+" matches";
    el("prev").disabled=el("next").disabled=!matches.length;
    select(matches.includes(pc)||!matches.length ? pc : matches[0]);
  }
  function describe() {
    worker?.terminate();
    el("play").disabled=false;
    el("screen").textContent="";
    const r=data.discoveries[el("run").selectedIndex];
    const keys=r.contacts.length+r.contacts.filter(k=>k.includes("@")||k.includes("+")).length;
    el("info").textContent=r.ramKiB+" KiB · "+keys+" contacts · "+count(r.retired)+" recorded retirements"+
      (r.disconnected ? " · Cassette disconnected" : "")+
      (r.p12 ? " · "+blockSetup(r) : "")+
      (r.printerDisconnected ? " · Printer disconnected" : r.daro ? " · "+printerSetup(r) : "")+
      (r.contacts.includes("reset") ? " · Keyboard Reset (S108)" : "");
  }
  function change() {
    for(const cpu of comparisons) cpu.terminate();
    comparisons.clear();
    for(const key of ["hit","control","negative","positive"]) el(key).textContent="";
    el("compare").disabled=false;
    data=images[el("image").selectedIndex];
    el("jumps").hidden=data.image!=="p7";
    el("string").hidden=data.image!=="p7";
    el("string-result").textContent="";
    el("string-play").disabled=false;
    showCassette();
    showWords();
    showDictionary();
    showBounded();
    pc=data.image==="p7" ? 0x1a3a : 0x094f;
    el("filter").value="all";
    el("origin").value="";
    incoming={};
    for (const [from,to] of Object.entries(data.edges))
      for(const dest of to) (incoming[dest]??=[]).push(Number(from));
    const total = s => s.replaceAll("0","").length;
    const before=total(data.baseline), now=total(data.roles);
    el("totals").textContent=count(before)+" baseline → "+count(now)+" of 16,384 bytes observed ("+(100*now/16384).toFixed(2)+"%) · "+data.runs.length+" sessions · "+count(now-before)+" newly reached bytes";
    el("run").replaceChildren(...data.discoveries.map(r=>new Option(r.id,r.id)));
    describe();
    filter();
  }
  function replay(r, screen, done, onZone, recorded) {
    screen.textContent="Replaying…";
    const tape=r.p12 ? prepareBlock(data,r,recorded) : undefined;
    const cpu=new Worker(new URL("./iskra.worker.js",import.meta.url),{type:"module"});
    const finish=(text, block)=>{
      screen.textContent=text;
      cpu.terminate();
      done(block);
    };
    cpu.onerror=()=>finish("Replay failed.");
    const paper=[];
    const captureTape = !!data.p12Resumes?.[r.id];
    let report;
    const display = (cells, width, height) => {
      const lines = [];
      for (let y = 0; y < height; y++)
        lines.push(Array.from(cells.subarray(y*64,y*64+width), b => machine.screenGlyphs[b]).join("").trimEnd());
      return lines.join("\n").trimEnd();
    };
    cpu.onmessage=({data:f})=>{
      if (f.tapeScreen) report = display(f.tapeScreen, f.width, f.height);
      if(f.paper) paper.push(...f.paper);
      if(!f.done)return;
      if(f.error)return finish(f.error);
      if (r.id===roundTrip && (f.length!==512 || f.position!==512))
        return finish("Replay stopped before the end of the second tape zone.");
      if (onZone && f.zone) onZone(f.zone);
      const final = display(f.cells, f.width, f.height);
      if (captureTape && report === undefined) return finish("Missing screen after TAPE.");
      const output = captureTape
        ? "After TAPE\n" + report + "\n\nAfter the remaining keys\n" + (final || "(blank)")
        : final;
      const extra=(paper.length || r.daro || r.printerDisconnected)
        ? "\n\nPrinter bytes (␍ CR, ␊ LF, <hex>)\n"+printerBytes(paper)
        : "";
      let medium = "";
      if (r.p12) {
        try {
          medium = "\n\n"+checkBlock(data,r,tape,f);
        } catch (error) {
          return finish(error.message);
        }
      }
      finish(output+extra+medium+(r.keyboardRoute ? "\n\nKeyboard wait reached." : ""), f.block);
    };
    cpu.postMessage({module,disconnected:r.disconnected,printerDisconnected:r.printerDisconnected,daro:r.daro,p12:r.p12,tape,captureTape,inspectZone:!!onZone,trainer:r.image==="trainer",reset:true,contacts:r.contacts,kib:r.ramKiB,adc:r.adc});
    return cpu;
  }
  el("play").onclick=()=>{
    describe();
    el("play").disabled=true;
    worker=replay(data.discoveries[el("run").selectedIndex], el("screen"), ()=>{
      el("play").disabled=false;
    });
  };
  function inspect(address,id) {
    el("filter").value="all";
    el("origin").value="";
    pc=address;
    filter();
    if (id) {
      el("run").value=id;
      describe();
    }
    el("address").focus();
  }
  function compare(button,pair) {
    button.disabled=true;
    let pending=pair.length;
    for(const [id,screen,onZone] of pair) {
      const run=data.discoveries.find(r=>r.id===id);
      const cpu=replay(run,screen,()=>{
        comparisons.delete(cpu);
        if (!--pending) button.disabled=false;
      },onZone);
      comparisons.add(cpu);
    }
  }
  const roundTrip = "p7-string-rewind";
  for(const [caption, address] of [
    ["Write",0x20e4],["Rewind slot",0x1f74],["Status",0x1f7e],["Read",0x3600],
    ["Marker",0x364d],["Copy",0x366a],["Count",0x3670]
  ]) {
    const button=node("button",caption+" $"+hex(address));
    button.onclick=()=>inspect(address,roundTrip);
    el("string-links").append(button);
  }
  el("string-play").onclick=()=>compare(el("string-play"),[[roundTrip,el("string-result")]]);
  el("skipped").onclick=()=>inspect(0x1a45,"jump-skipped");
  el("taken").onclick=()=>inspect(0x1a3a,"jump-taken");
  el("compare").onclick=()=>compare(el("compare"),[
    ["jump-skipped",el("negative")],["jump-taken",el("positive")]
  ]);
  function showCassette() {
    el("cassette").hidden=data.image!=="trainer";
    showBlocks(el("blocks"),data,replay,comparisons,inspect);
    if (el("cassette").hidden) return;
    const cases=[
      ["offline","dictionary-disconnected",[["$1F59 → $1F5B",0x1f59],["Call",0x1f5b],["Error",0x011f]]],
      ["empty","dictionary-eof",[["$1F59 → $1F5D",0x1f59],["Dispatch",0x1564],["Slot",0x1568],["Branch",0x15b2],["Call",0x15b6]]],
      ["record","cassette-record",[["$1504 → $150F",0x1504],["Write",0x1535],["Sum",0x154a],["Compare",0x159e],
        ["Retry",0x15c0],["Call",0x15ca]]],
    ];
    const play=el("tapes");
    play.disabled=false;
    el("zone").hidden=true;
    for(const [key,id,links] of cases) {
      el(key).textContent="";
      const buttons=links.map(([label,pc],index)=>{
        const b=node("button",index===0 ? label : label+" $"+hex(pc));
        b.onclick=()=>inspect(pc,id);
        return b;
      });
      el(key+"-links").replaceChildren(...buttons);
    }
    function showZone(bytes) {
      const sum=bytes.reduce((a,b)=>(a+b)&255,0);
      el("zone-summary").textContent="Recorded zone · "+bytes.length+" bytes · zone sum $"+
        hex(sum).slice(2)+" · 4,088-byte block sum $23";
      const dump=el("dump");
      dump.replaceChildren();
      bytes.forEach((value,i)=>{
        if(i%16===0) dump.append((i?"\n":"")+hex(i)+" ");
        const byte=hex(value).slice(2);
        dump.append(" ",i===0x18 ? node("mark",byte) : byte);
      });
      el("zone").hidden=false;
    }
    play.onclick=()=>{
      el("zone").hidden=true;
      compare(play,cases.map(([key,id])=>[id,el(key),key==="record"?showZone:null]));
    };
  }
  let dictionaryWorker;
  function showDictionary() {
    dictionaryWorker?.terminate();
    el("dictionary").hidden=data.image!=="trainer";
    if (el("dictionary").hidden) return;
    const entries=data.dictionary;
    const token=t=>"$"+hex(t).slice(2);
    el("coverage").textContent="Trainer dictionary · "+entries.filter(e=>e.count).length+
      " of "+entries.length+" entries observed";
    const picker=el("token");
    picker.replaceChildren(...entries.map(e=>new Option(
      token(e.token)+" · "+e.text.trim()+(e.count?"":" · unseen"),String(e.token))));
    picker.value="207";
    picker.onchange=()=>{
      dictionaryWorker?.terminate();
      el("output").textContent="";
      const e=entries[picker.selectedIndex];
      const info=el("evidence"), controls=el("slots");
      info.replaceChildren(node("p",count(e.lengths)+" length reads · "+count(e.selections)+
        " selections · "+count(e.offsets)+" offset reads · "+count(e.count)+" complete lookups"),
        node("p",e.first?"First complete lookup in "+e.first+".":"No complete lookup in these sessions."));
      controls.replaceChildren();
      function button(title,action) {
        const b=node("button",title);
        b.onclick=action;
        controls.append(b);
        return b;
      }
      function address(label,pc) {
        button(label+" $"+hex(pc),()=>inspect(pc,e.replays[0]));
      }
      address("Length",e.lengthSlot);
      address("Offset",e.offsetSlot);
      address("Text",e.start);
      address("Last byte",e.start+e.size-1);
      for(const caller of Object.keys(e.callers))
        button("Caller $"+hex(Number(caller)),()=>inspect(Number(caller),
          e.replays.includes(e.callers[caller])?e.callers[caller]:null)).title=e.callers[caller];
      for(const t of e.shared) {
        const other=entries.find(x=>x.token===t);
        button("Shares text with "+other.text.trim(),()=>{
          picker.value=String(t);
          picker.onchange();
        });
      }
      if(e.token===0xcf) {
        info.append(node("p","TAPE with an empty virtual cassette returns 4,089 zero bytes. "+
          "The branch at $15B2 falls through to diagnostic $12. The П12 model reaches the same text after checking a complete recording."));
        address("Branch",0x15b2);
      }
      if(e.token===0xdf) {
        info.append(node("p","PROGRAM shares the letters P and R. In token-tail-pr an empty "+
          "diagnostic name makes the firmware walk all 65,536 addresses. It reads $DF at $0E1E "+
          "and selects both PR slots. The letters scroll off the screen before RUN. "+
          "This lookup does not establish a PR key or command."));
        address("Name scan",0x211c);
        address("Expansion",0x0ce7);
      }
      if(e.replays.length) {
        const run=data.discoveries.find(r=>r.id===e.replays[0]);
        const play=button("Replay "+run.id,()=>{
          play.disabled=true;
          dictionaryWorker=replay(run,el("output"),()=>{play.disabled=false;});
        });
      }
    };
    picker.onchange();
  }
  function showWords() {
    const pause=data.image==="trainer";
    const id=pause?"word-pause":"word-print";
    el("word-title").textContent=pause?"What makes the trainer say PAUSE?":"How ПЕЧАТЬ changes a listing";
    el("explanation").textContent=pause
      ? "Both runs start A=2**3. with CHAR. In the first, a second key arrives after 6,000 instructions. The next keyboard poll selects diagnostic 0015 and token $CA. Without the key the program reaches STOP."
      : "Both programs contain two СТОП statements. ПРОГР 1 shows the first. Adding ПЕЧАТЬ makes the parser read the whole word and list both statements. The echo of the key comes from a separate table at $0366.";
    el("hit-title").textContent=pause?"CHAR with a second key · PAUSE":"ПРОГР 1 ПЕЧАТЬ · Both lines";
    el("control-title").textContent=pause?"CHAR alone · STOP":"ПРОГР 1 · First line";
    const path=pause
      ? [["Branch",0xf47],["Token",0xd8e],["Length",0xb7f],["Offset",0xbc9],["Reader",0xa07],["PAUSE",0xa29]]
      : [["Parser",0x2a42],["Reader",0x28de],["ПЕЧАТЬ",0x28a3],["Call",0x6fb],["Listing",0x1d3]];
    el("path").replaceChildren(...path.map(([label,address])=>{
      const button=node("button",label+" $"+hex(address));
      button.onclick=()=>inspect(address,id);
      return button;
    }));
    const button=el("word-compare");
    button.disabled=false;
    button.textContent=pause?"Compare PAUSE and STOP":"Compare listings";
    button.onclick=()=>compare(button,[[id,el("hit")],[pause?"word-stop":"word-line",el("control")]]);
  }
  el("run").onchange=describe;
  el("address").onchange=e=>select(/^[0-3]?[0-9a-f]{1,3}$/i.test(e.target.value) ? parseInt(e.target.value,16) : pc);
  el("image").onchange=change;
  el("filter").onchange=el("origin").onchange=filter;
  el("next").onclick=()=>select(matches.find(i=>i>pc)??matches[0]);
  el("prev").onclick=()=>select(matches.findLast(i=>i<pc)??matches.at(-1));
  canvas.onclick=e=>{
    const rect=canvas.getBoundingClientRect();
    select(Math.floor((e.clientY-rect.top)*128/rect.height)*128+Math.floor((e.clientX-rect.left)*128/rect.width));
  };
  canvas.onkeydown=e=>{
    const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-128,ArrowDown:128}[e.key];
    if(step){e.preventDefault();select(pc+step);}
  };
  el("image").selectedIndex=Number(trainer);
  change();
}
