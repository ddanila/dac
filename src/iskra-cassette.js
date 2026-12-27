import archive from "./iskra-cassette.json";

const guide = {
  "189": ["March 1989 · entry 27", "Read March 1989. This copy prints 27 where the copy at zone 147 prints 37. Both give a total of 5375. The years in the tables do not date the recording."],
  "147": ["March 1989 · entry 37", "The March 1989 entry is 37. Compare the other copy to see which figures and spacing changed."],
  "119": ["Monthly totals · 3876", "Page two covers 1989–1997. Look for the paper feeds in HEX and the two signature lines at the bottom."],
  "080": ["Monthly table · blank rows", "The program lays out a form with dashes in the monthly columns. It still prints a total of 3876."],
  "035": ["ПРИБОР 2А · checklist", "Inspection and repair instructions. The damaged first copy was repaired from this intact text. Character input reads the tape, but individual variables hold only part of each long field."],
  "070": ["1980–1988 · fragment", "The opening is missing. This reading begins at the surviving continuation marker, with its first bit inferred. Earlier statements are unknown."],
  "033": ["Numeric fields · 46", "The first field holds 46. The remaining fields hold zeros. Numeric input reaches an unmapped firmware byte at $23C5."],
};

const byId = id => archive.records.find(record => record.id === id);
const el = key => document.getElementById("reel-" + key);

// Preserve ASCII lookalikes, spacing and the contents of the closing zone.
function readFields(tape) {
  const decoder = new TextDecoder("koi8-r");
  const fields = [];
  for (let i = 0; i < tape.length; i += 256) {
    const zone = tape.subarray(i, i + 256);
    const end = zone.indexOf(0x17);
    if (end < 2 || zone[end - 1] !== 0x1f) throw Error("Incomplete zone");
    const payload = zone.subarray(i === 0 ? 2 : 1, end - 1);
    fields.push(...decoder.decode(payload).split("\x1f"));
  }
  return fields;
}

export function cassetteReader(asset, replay) {
  const choice = el("choice");
  const page = el("page");
  const play = el("play");
  const compare = el("compare");
  const url = new URL(location.href);
  const requested = url.searchParams.get("recording");
  const order = ["189","147","119","080","035","070","033"];
  for (const id of order) choice.add(new Option(guide[id][0], id));
  choice.value = order.includes(requested) ? requested : order[0];
  el("source").href = "https://github.com/ddanila/iskra-1256/tree/" +
    archive.revision + "/captures/cassettes/recovered";

  async function get(record) {
    if (!record.file) return { lines: record.fields };
    const tape = new Uint8Array(await asset("recovered/" + record.file, record.sha256));
    return { tape, lines: readFields(tape) };
  }

  let pending = 0;
  async function show(diff = false) {
    const request = ++pending;
    const item = byId(choice.value);
    const program = item.kind === "program";
    const other = { "189": "147", "147": "189" }[item.id];
    el("note").textContent = guide[item.id][1];
    el("copies").textContent = "Start zones · " +
      item.copies.map(c => c.zone + " (" + c.status + ")").join(", ");
    el("label").textContent = program ? "П7 · Source listing" :
      item.kind === "fragment" ? "Partial listing" : "Recorded fields";
    play.hidden = el("tap").hidden = true;
    compare.hidden = !other;
    compare.setAttribute("aria-pressed", String(diff));
    compare.textContent = diff ? "Full listing" : "Compare copies";
    el("text").disabled = true;
    el("reset").textContent = "";
    page.replaceChildren();
    el("status").textContent = "Reading cassette…";
    try {
      const [{tape, lines}, previous] = await Promise.all([
        get(item), diff ? get(byId(other)) : null,
      ]);
      if (request !== pending) return;
      function row(line, number, change = "", basis) {
        const node = document.createElement("div");
        node.className = change;
        const label = document.createElement("span");
        label.textContent = number;
        node.append(label);
        if (basis === undefined) node.append(line);
        else {
          // Keep fixed columns aligned, including differences in whitespace.
          let start = 0;
          while (line[start] === basis[start] && start < line.length) start++;
          let end = line.length;
          while (end > start && line[end-1] === basis[end-1]) end--;
          const mark = document.createElement("mark");
          mark.textContent = line.slice(start,end);
          node.append(line.slice(0,start),mark,line.slice(end));
        }
        page.append(node);
      }
      lines.forEach((line, i) => {
        if (!diff) row(line, i + 1);
        else if (line !== previous.lines[i]) {
          row(previous.lines[i], other + " / " + (i + 1), "alternate", line);
          row(line, item.id + " / " + (i + 1), "selected", previous.lines[i]);
        }
      });
      page.scrollTop = page.scrollLeft = 0;
      el("status").textContent = diff
        ? "Changed statements only. The margin gives the start zone and line number. Green marks the selected copy."
        : lines.length + (program ? " statements" : " fields") +
          " · Line numbers added for reading. Original spacing and mixed alphabets preserved.";
      el("text").disabled = false;
      el("text").onclick = () => {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(new Blob(["; © Unknown author, c. 1989. Recovered from a period cassette by LLM, Danila Sukharev, 2026\n" + lines.join("\n") + "\n"], {type:"text/plain;charset=utf-8"}));
        link.download = "iskra-" + item.id + ".txt";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      };
      if (tape) {
        el("tap").href = import.meta.env.BASE_URL + "iskra-1256/recovered/" + item.file;
        play.hidden = el("tap").hidden = false;
        play.textContent = program ? "Restart & print table ▶" : "Restart & read text ▶";
        el("reset").textContent = program
          ? "Clears RAM, selects 64 KiB and runs the original tape on П7. Output goes to printer 12."
          : "Clears RAM and reads character data with 4 KiB.";
        play.onclick = () => replay(tape, item);
      }
    } catch (error) {
      if (request === pending) el("status").textContent = error.message + ". Choose a recording to retry.";
    }
  }
  compare.onclick = () => show(compare.getAttribute("aria-pressed") !== "true");
  choice.onchange = () => {
    const state = new URL(location.href);
    state.searchParams.set("recording", choice.value);
    state.hash = "recovered";
    history.replaceState(null, "", state);
    show();
  };
  show();
}
