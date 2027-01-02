import {JukuHostKeyboard,jukuLayout,renderJukuKeyboard,setJukuKeyboardDefinitions} from './juku-keyboard.js';
import {profileQualification} from './juku-profiles.js';
import {jukuCharacter} from './input-sequence.js';
import {installRepairBench} from './learning-repairs.js';
import {physicalParts} from './learning-physical.js';
import {createLearning} from './learning.js';
import {createJourneyWorkbench} from './journey-workbench.js';
import {createKeyboardDive} from './keyboard-dive.js';
import {createPico1715Panel} from './pico1715-panel.js';
import {infoDisk, installCatalogueCheck} from './robotron-info.js';
import {infoProgram} from './robotron-info-program.js';
import {installPracticeGuide} from './practice-guide.js';
import {installSoundMixer} from './sound-controls.js';
import {installDiagnosticReport} from './diagnostic-report.js';
import {installEvidenceControls} from './model-evidence.js';
import {installKeyboardControllerReview} from './keyboard-controller-review.js';
import {createDebugPanel} from './debug-panel.js';
import {installMeasurementPanel} from './measurement-panel.js';
import {installControlGroups} from './control-groups.js';
import {installInspectionControls} from './inspection-controls.js';
import {createCheckpointPanel} from './checkpoints.js';
import {createCollectionPanel} from './collection-backup.js';
import {createElectricalPanel} from './robotron-experiments.js';
import {createCircuitPanel} from './robotron-circuits.js';
import { createSerialPanel } from "./robotron-serial.js";
import { printerPages, activities } from "./robotron-activities.js";
import { createDiskExplorer } from "./disk-explorer.js";
import { installExhibitLayout } from "./exhibit-layout.js";
import { showAnnotation } from "./inspection.js";
import "./style.css";
import { describeDrive, createDriveSound } from "./robotron-drives.js";
const driveSound = createDriveSound();
import { createRobotronSound } from "./robotron-sound.js";
const robotronSound = createRobotronSound();
import { createFirmwareKeyboard, matrixKey } from "./robotron-matrix.js";
import { loadHistoricalRobotron, loadJukuCPM } from "./historical-media.js";
import { createScene } from "./scene.js";
import { createRobotronKeyboard } from "./robotron-keyboard.js";
import { showInspection, showSpecimenDetail } from "./inspection.js";
const $ = (id) => document.getElementById(id),
  send = (d) => Number($("machine").value)===3 && classic.active ? classic.send(d) : worker.postMessage(d);
const worker = new Worker(new URL("./emulator.worker.js", import.meta.url), {
  type: "module",
});
const checkpointPanel=createCheckpointPanel(send);
const collectionPanel=createCollectionPanel(send);
const serialPanel=createSerialPanel(send);
const electricalPanel=createElectricalPanel(send);
const circuitPanel=createCircuitPanel((c,related)=>{
  scene?.focusCircuit(c?.ref,related);if(!c)return;
  $("open-case").checked=true;$("isolate-assembly").value="motherboard";$("component-focus").value="none";
  updateCase();selectView("motherboard");
  showSpecimenDetail({title:`${c.ref} · ${c.name}`,text:`${c.role} ${c.signal} Drawing: 1715W/teil_b/Stromlaufplan ${c.sheet}.jpg in the linked archive.`,evidence:"W/M schematic relationship; specimen mapping provisional",photo:"20261014_072654600",reference:"https://xepb.org/robotron/docs/1715w.zip",sheet:`Stromlaufplan ${c.sheet}.jpg`});
},send,row=>{scene?.markTrack({unit:row.unit,c:row.cylinder,h:row.head});$('open-case').checked=true;$('isolate-assembly').value='drives';updateCase();selectView('drive-top');});
const debugPanel=createDebugPanel(send);
const keyboardDive=createKeyboardDive(send);
const journeyWorkbench=createJourneyWorkbench(send,keyboardDive);
const learning=createLearning();
installRepairBench(learning,journeyWorkbench);
document.addEventListener("journey-physical",e=>{scene?.markTrack(e.detail);$("open-case").checked=true;$("isolate-assembly").value="drives";updateCase();selectView("drive-top");});
document.addEventListener('learning-physical',e=>{const {part,open}=e.detail,p=physicalParts[part];if(!p)return;if(!/^A\d+$/.test(part))scene?.focusCircuit(null);
 if(/^A\d+$/.test(part)){scene?.focusCircuit(part);$('open-case').checked=true;$('isolate-assembly').value='motherboard';updateCase();selectView('motherboard');}
 else if(part==='keyboard'){$('open-keyboard').checked=true;updateCase();selectView('keyboard-inside');}
 else if(part==='drives'){$('open-case').checked=true;$('isolate-assembly').value='drives';updateCase();selectView('drive-top');}
 else{$('open-case').checked=true;$('isolate-assembly').value=part==='display'?'display-controller':'motherboard';updateCase();selectView(part==='display'?'display-controller':'motherboard');}
 if(open)showSpecimenDetail(part==='keyboard'?'component-keyboard':part==='display'?'display-controller':part==='drives'?'component-drives':{title:p.title,text:p.detail,reference:p.source,sheet:p.sheet,evidence:'Reference model relationship; specimen correspondence remains provisional',photo:'20261014_072654600'});
});
document.addEventListener("keyboard-dive-physical",()=>{ $("open-keyboard").checked=true;updateCase();selectView("keyboard-inside"); });
const diskExplorer=createDiskExplorer((unit,request,original)=>send({type:"inspect-disk",unit,request,original}),target=>{
  scene?.markTrack(target);
  if(target){
    $("open-case").checked=true;$("isolate-assembly").value="drives";$("component-focus").value="none";
    updateCase();selectView("drive-top");
    $("inspection-title").textContent=`Disk ${target.unit?'B':'A'} · cylinder ${target.c}, side ${target.h}`;
    $("inspection-text").textContent="Green ring: selected track. White point: its nominal head contact position. The emulator continues independently. Reopen the disk explorer to clear the marker.";
    $("viewport").scrollIntoView({block:"center"});
  }
});
document.addEventListener("explore-disk",e=>diskExplorer.open(e.detail?.unit||0));
for(const u of [0,1]){
  const button=document.createElement("button");button.textContent=`Explore disk ${u?"B":"A"}`;button.id=`explore-disk-${u}`;
  button.onclick=()=>diskExplorer.open(u);$("drive-handling").append(button);
}
const screen = $("screen"),
  ctx = screen.getContext("2d");
let replayBusy = false;
const replayDisabled = new Map();
let on = false,
  powerPending = false,
  ready = false,
  activity = 0,
  disk = false,
  diskB = false,
  diskBImage,
  scene,
  configuration = 0,
  previousPixels,
  firmwareKeyboard = false,
  hasState = false;
const classic=createPico1715Panel({screen,scene:()=>scene,debug:d=>debugPanel.message(d),onPower:value=>{
  scene?.power(value);$("power-label").textContent=value?'Power off':'Power on';$("status").textContent=value?'Running':'Powered off';
}});
const held = new Map(),
  base = new URL(import.meta.env.BASE_URL + "emulator/", location.origin);
function fail(message) {
  $("error").textContent = message;
}
try {
  $("remember-disk").checked =
    localStorage.getItem("dac-remember-disk") !== "false";
} catch {}
const query = new URLSearchParams(location.search);
const directJuku = query.get("machine") === "juku";
const museumTitle = document.title;
if (directJuku) $("machine").value = "0";
const activityName = !directJuku && query.get("activity");
const practice = activities[activityName];
let practiceGuide;
if (practice) {
  $('remember-disk').checked=false;$('remember-disk').disabled=true;
  $('guided-activities').open=true;
  practiceGuide=installPracticeGuide($('activity-instructions'),activityName,practice,send);
  if (activityName === 'info') installCatalogueCheck($('activity-instructions'));
}
const heldModelKeys = new Map();
let managedHostCaps = false;
const jukuHost = new JukuHostKeyboard(d => {
  if (!on || $("machine").value !== "0") return;
  send(d);
  const contacts = new Set();
  for (const [code,event] of jukuHost.held) {
    const id = event.type === "keyboard-contact" ? event.key :
      jukuLayout(jukuHost.profile).keys.find(k => k.codes.includes(code))?.id;
    if (id !== undefined) contacts.add(id);
  }
  if (jukuLayout(jukuHost.profile) === jukuLayout("mainboard-juku")) scene?.jukuKeys(contacts);
});
const jukuEnabled = () => on && !powerPending && !replayBusy &&
  jukuLayout(jukuHost.profile) === jukuLayout("mainboard-juku");
let classroom = false;
if (directJuku && ["stock","plus","cpm","lesson"].includes(query.get("software")))
  $("juku-software").value = query.get("software");

// Keep the same controls and keyboard focus order on narrow screens.
const narrowJuku = matchMedia("(max-width: 650px)");
function placeJukuControls() {
  const mobile = $("juku-mobile");
  const above = narrowJuku.matches && $("machine").value === "0";
  mobile.hidden = !above;
  const controls = [$("juku-software").parentElement, $("power").parentElement, $("reset").parentElement];
  if (above) mobile.append(...controls);
  else if (mobile.childElementCount) $("fidelity").before(...controls);
}
narrowJuku.addEventListener("change",placeJukuControls);
const bootKeys = document.querySelectorAll("[data-boot]");
// Only offer shortcuts at the stock ROM’s initial star prompt. Read the
// eight-pixel cell from the guest frame so slow machines and turbo agree.
function stockPrompt(pixels, width) {
  if (width !== 320) return false;
  return [8,42,28,42,8].every((bits,row)=>{
    let observed=0;
    for (let x=0;x<8;x++)
      observed=observed*2+Number(((pixels[(112+row)*width+x]>>8)&255)>180);
    return observed===bits;
  });
}
for (const button of bootKeys) button.onclick = () => {
  if (!jukuEnabled() || $("juku-software").value !== "stock") return;
  screen.focus();
  // Follow the same paced guest keyboard path as manual typing.
  for (const c of button.dataset.boot) {
    for (const down of [true,false]) send({type:"key", key:c.charCodeAt(0), down});
  }
};
function classroomGuide() {
  $("fidelity").textContent = jukuHost.profile === "mainboard-juku"
    ? "Modern DAC exercise. Power on and enter JUKU on the model, your keyboard or the Juku keyboard panel. A mistake stays in place until corrected. Reset to repeat."
    : "This exercise needs Mainboard FD1793 / Juku. Choose it under Boot media or load matching local firmware. Use the keyboard panel for JUSS and AT.";
}
function jukuPanel() {
  $("juku-keyboard-controls").hidden=Number($("machine").value)!==0;
  jukuHost.configure($("juku-profile").value,$("juku-keyboard-mode").value);
  renderJukuKeyboard($("juku-keyboard-panel"),jukuHost,()=>on&&!powerPending&&!replayBusy);
}
$("juku-keyboard-mode").onchange=()=>{release();jukuPanel();};
function release() {
  jukuHost.release();
  $("juku-keyboard-panel").querySelectorAll('[aria-pressed]').forEach(b=>b.setAttribute('aria-pressed','false'));
  if (on) send({ type: "cancel-paste" });
  held.clear();
  heldModelKeys.clear();
  managedHostCaps = false;
  keyboard.reset();
  firmwareKeys.reset();
  scene?.releaseKeys();
  if (on) send({ type: "key", key: 0, down: false });
}
function power() {
  if(Number($("machine").value)===3){classic.power().catch(e=>fail(e.message));return;}
  if (replayBusy || !ready || $("power").disabled) return;
  robotronSound.unlock().catch(e => fail(e.message));
  release();
  powerPending = true;
  $("power").disabled = true;
  $("reset").disabled = true;
  send({ type: "power", on: !on });
}
let modelKeys = [];
const keyboard = createRobotronKeyboard({
  send,
  isPowered: () => on && !powerPending && Number($("machine").value) === 2,
  onState: (state) => {
    if (firmwareKeyboard) return;
    scene?.modifiers(state);
    for (const button of $("key-list").querySelectorAll("[data-modifier]"))
      button.setAttribute(
        "aria-pressed",
        String(state[button.dataset.modifier]),
      );
  },
  onFeedback: (message) => {
    $("key-feedback").textContent = message;
  },
});
function resetMachine() {
  if (on && !powerPending) {
    release();
    send({ type: "reset" });
    if ($("machine").value==="0" && !$("screen-panel").hidden) screen.focus({preventScroll:true});
    scene?.resetFeedback();
  }
}
const firmwareKeys = createFirmwareKeyboard({
  send,
  isPowered: () => on && !powerPending,
  onFeedback: (message) => {
    $("key-feedback").textContent = message;
  },
  onState: (state) => {
    if (firmwareKeyboard) {
      scene?.modifiers(state);
      for (const id of heldModelKeys.values()) scene?.keyState(id, true);
    }
  },
});
function modelKey(key) {
  if (replayBusy) return false;
  const accepted = (firmwareKeyboard ? firmwareKeys : keyboard).activate(key);
  if (accepted && Number($("machine").value) === 2) robotronSound.key(key);
  return accepted;
}
function keyButtons(keys, geometryReady=true) {
  if(geometryReady){
  $("open-case").disabled = false;
  $("open-monitor").disabled = false;
  $("separate-parts").disabled = false;
  $("key-list-toggle").disabled = false;
  for (const id of [
    "open-keyboard",
    "transparent-covers",
    "release-clamps",
    "isolate-assembly",
    "component-focus",
    "disconnect-cables",
    "drive-demo",
    "drive-demo-play",
    "drive-demo-phase",
    "board-underside",
    "reference-board-photo",
  ])
    $(id).disabled = false;
  }
  $("key-list-toggle").disabled = false;
  modelKeys = keys;
  $("key-list").replaceChildren();
  for (const key of keys) {
    const button = document.createElement("button");
    button.textContent = key.label;
    button.dataset.key = key.id;
    button.setAttribute(
      "aria-label",
      key.label + (key.u >= 17.75 ? " · numeric or function keypad" : ""),
    );
    if (key.input.modifier) {
      button.dataset.modifier = key.input.modifier;
      button.setAttribute("aria-pressed", "false");
    }
    if (key.input.unsupported) button.title = key.input.unsupported;
    button.onclick = () => {
      if (modelKey(key)) scene?.pulse(key.id);
    };
    $("key-list").append(button);
  }
}
let driveWritable=[false,false],driveProtectSupported=false;
let driveTransferSupported = false, driveAvailable=[false,false];
let driveDoors = [false, false], driveDoorsSupported = false, drivePresent = [false,false];
function toggleDiskProtection(unit){
  if(replayBusy || !driveProtectSupported || drivePresent[unit] || !driveAvailable[unit])return;
  send({type:"drive-protect",unit,protected:driveWritable[unit]});
}
function toggleDriveLever(unit) {
  if (replayBusy || !ready || !driveDoorsSupported) return;
  send({ type: "drive-door", unit, open: !driveDoors[unit] });
}
for (const u of [0,1]) {
  const transfer=document.createElement("button");transfer.id="drive-transfer-"+u;
  transfer.textContent=`Move removed disk to ${u?"A":"B"}`;
  transfer.onclick=()=>send({type:"drive-transfer",from:u,to:1-u});
  const protect=document.createElement("button");protect.id="drive-protect-"+u;protect.onclick=()=>toggleDiskProtection(u);
  $("drive-handling").append(transfer,protect);
  $("drive-lever-"+u).onclick = () => toggleDriveLever(u);
  $("drive-media-"+u).onclick = () => {
    if (!replayBusy) send({type:"drive-inserted", unit:u, inserted:!drivePresent[u]});
  };
}
showInspection("overview");
try {
  scene = createScene($("viewport"), screen, power, resetMachine, {
    initialKind: directJuku ? 0 : 2,
    jukuEnabled,
    onJukuKey(contact,down) {
      const token = "model:"+contact;
      if (down) jukuHost.press(token,{type:"keyboard-contact",key:contact});
      else jukuHost.up(token);
    },
    onSoundPosition: value => robotronSound.position(value),
    onKey: modelKey,
    onDriveLever: toggleDriveLever,
    diskDropStatus: (from,to) => {
      if(replayBusy || !ready) return "Controls unavailable during replay or loading";
      if(drivePresent[from] || !driveAvailable[from]) return "Remove the disk first";
      if(from!==to && !driveDoors[from]) return "Open the source drive lever before moving this disk";
      if(!driveDoors[to]) return `Open drive ${to ? "B" : "A"} lever`;
      if(drivePresent[to]) return `Drive ${to ? "B" : "A"} is occupied`;
      if(from!==to && !driveTransferSupported) return "This emulator cannot move disks between drives";
      return "";
    },
    onInsertDisk: (from,to=from) => {
      if (!replayBusy && ready && driveDoorsSupported && driveDoors[to] && !drivePresent[to])
        send(from===to?{type:"drive-inserted",unit:to,inserted:true}:{type:"drive-transfer",from,to});
    },
    onEvidence: showSpecimenDetail,
    onAnnotation: showAnnotation,
    onProtect: toggleDiskProtection,
    onInspect: (name, meshName) => {
      if(name==="diskette"){diskExplorer.open(Number(meshName?.match(/([01])$/)?.[1]||0));return;}
      const focus = typeof name === "string" && name.startsWith("focus-")
        ? name.slice(6)
        : ["motherboard", "display-controller"].includes(name)
          ? name
          : null;
      if (focus) {
        $("component-focus").value = focus;
        updateCase();
      }
      showSpecimenDetail(name);
    },
    onKeysReady: keyButtons,
    onHover: (message) => {
      $("hover-key").textContent = message;
    },
  });
} catch (e) {
  fail("3D is unavailable on this device. The enlarged screen still works.");
  $("screen-panel").hidden = false;
}
const descriptions = {
  2: [
    "U880 / Z80",
    "1715W / 1715M · experimental",
    "A Z80-powered workspace, brought back to life. Explore an early functional reconstruction of its banked memory, keyboard and disk system.",
  ],
  0: [
    "8080",
    "Juku E5104 · functional core",
    "An Estonian school computer with an 8080 processor and a bilingual keyboard. Choose the stock ROM or the C12 network ROM with power off.",
  ],
  1: [
    "Z80",
    "Rev-A · bounded boot model",
    "Juku’s Z80 relative, with adapted firmware. This first portable profile reproduces its bounded boot; keyboard and disks are not yet modeled.",
  ],
};
async function configure(demo, useExhibitDefault = false) {
  if (!ready || replayBusy) return;
  const isJuku = $("machine").value === "0";
  document.body.classList.toggle("juku", isJuku);
  document.title = isJuku ? "Juku E5104 · DAC" : museumTitle;
  document.querySelector(".edition i").textContent = isJuku ? "002" : "01 / 03";
  for (const element of document.querySelectorAll("[data-juku]")) element.hidden = !isJuku;
  $("juku-keyboard-controls").hidden = !isJuku;
  $("juku-profile-label").hidden = !isJuku;
  placeJukuControls();
  const software = $("juku-software");
  if (isJuku && !demo) software.value = "local";
  else if (isJuku && !useExhibitDefault) software.value = "diagnostic";
  const preset = software.value;
  const cpm = isJuku && ["stock","plus","cpm"].includes(preset);
  $("juku-start").hidden = !cpm || preset === "cpm";
  $("juku-paths").hidden = preset !== "stock";
  $("juku-auto").hidden = preset !== "plus";
  $("juku-monitor").classList.remove("lit");
  for (const button of bootKeys) button.disabled=true;
  classroom = isJuku && software.value === "lesson" && $("juku-profile").value === "mainboard-juku";
  if(Number($("machine").value)===3){
    worker.postMessage({type:'power',on:false});on=false;configuration++;
    scene?.setMachine(3);scene?.power(false);
    $("cpu").textContent='U880 / Z80 · 2.458 MHz';$("profile").textContent='Classic 1715 + Pico1715';
    $("description").textContent='Source-built CP/M 3 with selectable controller or firmware/FPGA simulation.';
    $("media-label").textContent='CP/M 3 · one A: disk';$("number").textContent='004';
    $("fidelity").textContent='Simulation only. The public fixture bypasses the original ROM bootstrap. Physical timing is unqualified.';
    $("power-label").textContent='Power on';$("status").textContent='Powered off';
    await classic.activate();classicInspection();return;
  }
  if(classic.active)classic.deactivate();
  const ticket = ++configuration;
  practiceGuide?.configure(null);
  $("power").disabled = true;
  fail("");
  on = false;
  robotronSound.reset();
  scene?.power(false);
  $("power-label").textContent = "Power on";
  $("reset").disabled = true;
  const kind = Number($("machine").value),
    d = descriptions[kind];
  keyboard.reset();
  document.querySelector(".stage").classList.remove("typing");
  $("screen-panel").hidden = true;
  scene?.setMachine(kind);
  $("separate-parts").checked = false;
  $("open-case").checked = false;
  for (const id of ["open-keyboard", "transparent-covers", "release-clamps"])
    $(id).checked = false;
  $("isolate-assembly").value = "all";
  $("component-focus").value = "none";
  $("disconnect-cables").checked = true;
  $("drive-demo-status").hidden = true;
  $("drive-demo").checked = false;
  $("drive-demo-play").checked = false;
  $("drive-demo-phase").value = "0";
  $("reference-board-photo").checked = false;
  $("open-monitor").checked = false;
  $("viewport").dataset.interior = "false";
  $("key-list").hidden = true;
  $("key-list-toggle").textContent = "Show keyboard buttons";
  $("key-list-toggle").setAttribute("aria-expanded", "false");
  for (const element of document.querySelectorAll("[data-robotron]"))
    element.hidden = kind !== 2;
  if (isJuku) {
    if (document.querySelector('[data-control-group="inspect"][aria-pressed="true"]'))
      document.querySelector('[data-control-group="all"]')?.click();
    for (const element of document.querySelectorAll('[data-view="typing"],[data-view="keyboard"]')) element.hidden = false;
  }
  $("key-feedback").textContent = "";
  showInspection("overview");
  if (isJuku) selectView("typing", false);
  else {
    scene?.view("overview");
    for (const b of document.querySelectorAll("[data-view]"))
      b.setAttribute("aria-pressed", String(b.dataset.view === "overview"));
  }
  $("cpu").textContent = d[0];
  $("profile").textContent = d[1];
  $("description").textContent = d[2];
  $("number").textContent = kind === 2 ? "001" : kind === 0 ? "002" : "003";
  $("juku-profile-label").hidden=kind!==0;
  jukuPanel();
  $("juku-profile").disabled=false;
  $("juku-profile-status").textContent=profileQualification($("juku-profile").value);
  $("prom-label").hidden = $("glyph-label").hidden = kind !== 2;
  $("disk-label").hidden = kind === 1;
  let firmware = [],
    image;
  if (cpm) {
    ({firmware, disk: image} = await loadJukuCPM(new URL(import.meta.env.BASE_URL, location.origin),preset));
    if (ticket !== configuration) return;
    $("remember-disk").checked = false;
    const [label,guide] = {
      stock:["EKTA #0037 · JUKU1.CPM + Janet", "At * type TDD for EKDOS or TN0201 for CP/Mish. No Enter. The floppy and network drive are write-protected."],
      plus:["C12 · CP/M Plus 3.1", "Power on and wait for A>. Try dir or ver followed by Enter. The read-only NetDisk host runs in this browser."],
      cpm:["EKTA #0037 · CP/Mish 2.2", "At * type TDD without Enter. At A> type dir and press Enter. Try diag cpu next. The floppy is write-protected."]
    }[preset];
    $("media-label").textContent = label;
    $("fidelity").textContent = guide;
  } else if (useExhibitDefault && kind === 2) {
    ({ firmware, disk: image } = await loadHistoricalRobotron(
      new URL(import.meta.env.BASE_URL, location.origin),
    ));
    practiceGuide?.configure(image);
    $("media-label").textContent = "S550 · TOS/M 1.0";
    $("fidelity").textContent =
      "Historical S550 ROM and TOS/M 1.0 disk. Power on, open Screen, and wait for A>. Try DIR. This reference setup is not yet matched to Danila’s own ROMs or disks. Writes affect only a browser copy when enabled. S600 runs the reference keyboard; some shifted legends may differ from this specimen.";
  } else if (demo) {
    const names =
      kind === 2
        ? [
            [0, "robotron.bin"],
            [1, "cas.bin"],
            [2, "glyphs.bin"],
          ]
        : [[0, classroom ? "juku-classroom.bin" : kind === 0 ? "juku.bin" : "vjuga.bin"]];
    firmware = await Promise.all(
      names.map(async ([slot, name]) => {
        const r = await fetch(new URL("demo/" + name, base));
        if (!r.ok) throw Error("Diagnostic firmware could not be loaded");
        return [slot, await r.arrayBuffer()];
      }),
    );
    $("media-label").textContent = "DAC diagnostic ROM";
    $("fidelity").textContent =
      kind === 2
        ? "Original DAC diagnostic — not historical firmware. Try typing on the enlarged screen. The exterior is reconstructed from Danila’s photographs and documented dimensions; unseen details remain approximate."
        : "Original DAC pixel diagnostic. Load your firmware to see the historical boot. The shared display case is provisional geometry.";
    if (classroom) {
      $("media-label").textContent = "DAC classroom · JUKU";
      classroomGuide();
    } else if (isJuku) {
      $("fidelity").textContent = "DAC pixel diagnostic. Open Screen to see the pattern. Load the classroom ROM under Boot media to practice typing.";
    }
  } else {
    const rom = $("rom").files[0];
    if (!rom) throw Error("Select a boot ROM first.");
    firmware.push([0, await rom.arrayBuffer()]);
    if (kind === 2) {
      const p = $("prom").files[0];
      if (!p) throw Error("Robotron also needs its 256-byte CAS PROM.");
      firmware.push([1, await p.arrayBuffer()]);
      const k = $("keyboard-rom").files[0];
      if (k) firmware.push([3, await k.arrayBuffer()]);
      const g = $("glyph").files[0];
      if (g) firmware.push([2, await g.arrayBuffer()]);
    }
    const f = $("disk").files[0];
    if (f && kind !== 1) image = await f.arrayBuffer();
    $("media-label").textContent = rom.name;
    $("fidelity").textContent =
      "Your local media. Original files are untouched; export a session disk to keep changes. Hardware timing and display attributes remain under development.";
  }
  if (ticket !== configuration) return;
  const infoSession = activityName === "info" && useExhibitDefault && kind === 2;
  send({
    type: "configure",
    classroom, cpm,
    kind,
    jukuProfile:$("juku-profile").value,
    firmware,
    disk: image,
    diskB: infoSession ? infoDisk(infoProgram) : undefined,
    writableB: infoSession ? false : $("writable-b").checked,
    writable: !cpm && $("writable").checked,
    remember: !cpm && $("remember-disk").checked,
    build: import.meta.env.VITE_EMULATOR_REVISION,
  });
}
let previewPending=false, lastPreviewSize=-1;
function requestPrinterPreview(force=false){
  if(replayBusy || !ready || previewPending || document.hidden || (!force && !$("printer-panel").open))return;
  previewPending=true;send({type:"printer-preview"});
}
$("printer-panel").ontoggle=()=>{if($("printer-panel").open)requestPrinterPreview();};
document.addEventListener("visibilitychange",()=>{if(!document.hidden)requestPrinterPreview();});
worker.onmessage = async ({ data: d }) => {
  if(Number($("machine").value)===3 && d.type!=="ready")return;
  diagnosticPanel.message(d);
  keyboardControllerReview.message(d);
  debugPanel.message(d);
  keyboardDive.message(d);
  journeyWorkbench.message(d);
  if(d.type==="debug-state"&&on)$("status").textContent=d.paused?"Paused · powered on":"Running";
  checkpointPanel.message(d);
  practiceGuide?.message(d);
  if(d.type==='checkpoint-restored'){release();$("remember-disk").checked=false;}
  collectionPanel.message(d);
  circuitPanel.message(d);
  serialPanel.message(d);
  if(d.type==="capture-reset" || d.type==="configured"){lastPreviewSize=-1;previewPending=false;}
  if (d.type === "printer-preview") {
    previewPending=false;lastPreviewSize=d.bytes.byteLength;
    $("printer-paper").replaceChildren(...printerPages(new Uint8Array(d.bytes)).map((text,i) => {
      const paper = document.createElement("pre");paper.textContent = text || "(blank page)";
      paper.setAttribute("aria-label", `Printed page ${i+1}`);return paper;
    }));
  }
  if (d.type === "replay") {
    replayBusy = d.active;
    previewPending=false;
    if (d.active) {
      for (const control of document.querySelectorAll(
        "aside button, aside input, aside select, aside textarea",
      )) {
        if (control.id === "record-cancel") continue;
        replayDisabled.set(control, control.disabled);
        control.disabled = true;
      }
    } else {
      for (const [control, disabled] of replayDisabled)
        control.disabled = disabled;
      replayDisabled.clear();
    }
  }
  if (d.type === "disk-inspection") diskExplorer.receive(d);
  if(d.type==='juku-profile'){
    hasState=d.hasState;$("juku-profile-status").textContent=profileQualification(d.profile);
  }
  if (d.type === "ready") {
    try {
      const response=await fetch(new URL('juku-keyboards.json',base),{cache:'no-cache'});
      if(!response.ok)throw Error('Keyboard definitions unavailable.');
      setJukuKeyboardDefinitions(await response.json());
    } catch(error) {fail(error.message);return;}
    if(d.jukuProfiles)$("juku-profile").replaceChildren(...d.jukuProfiles.map(p=>new Option(p.name+' — '+p.firmware,p.id)));
    if(query.get("machine")==="1715")$("machine").value="3";
    ready = true;
    lastPreviewSize=-1;
    configure(true, true).catch((e) => fail(e.message));
  }
  if (d.type === "configured") {
    $("disk-save-status").textContent = "";
    disk = d.disk;
    updateDriveB(d.diskB);
    firmwareKeyboard = !!d.firmwareKeyboard;
    hasState = !!d.hasState;
    $("restore-state").disabled = !hasState;
    $("save-state").disabled = $("export-state").disabled = true;
    $("forget-disk").disabled = !disk && !diskB;
    for (const button of $("key-list").querySelectorAll("[data-key]")) {
      const key = modelKeys.find((k) => k.id === button.dataset.key);
      button.title = firmwareKeyboard
        ? "Reference matrix wiring; specimen legends may differ"
        : key?.input.unsupported || "";
    }
    $("keyboard-mode").textContent = firmwareKeyboard
      ? "Keyboard firmware · reference wiring"
      : "Character adapter · no keyboard ROM loaded";
    $("power").disabled = false;
    $("status").textContent = "Powered off";
    if (d.writableA !== undefined) $("writable").checked = d.writableA;
    if (d.writableB !== undefined) $("writable-b").checked = d.writableB;
    $("export").disabled = !disk;
    window.dispatchEvent(new Event("dac-configured"));
  }
  if (d.type === "media-moved") {
    disk=d.present[0];updateDriveB(d.present[1]);
    $("export").disabled=!disk;$("forget-disk").disabled=on||(!disk&&!diskB);
    $("writable").checked=!!d.writable[0];$("writable-b").checked=!!d.writable[1];
  }
  if (d.type === "power") {
    on = d.on;
    $("juku-profile").disabled=on;
    if ($("machine").value==="0") {
      $("juku-monitor").classList.toggle("lit",on);
      for (const button of bootKeys) button.disabled=true;
      if (on) {
        if ($("screen-panel").hidden) selectView("typing");
        screen.focus({preventScroll:true});
      }
    }
    powerPending = false;
    $("power").disabled = false;
    if (on) $("media-controls").open = false;
    if (!on) {
      keyboard.reset();
      scene?.releaseKeys();
    }
    scene?.power(on);
    if (Number($("machine").value) === 2) robotronSound.power(on).catch(e => fail(e.message));
    $("power-label").textContent = on ? "Power off" : "Power on";
    $("status").textContent = on ? "Running" : "Powered off";
    $("reset").disabled = !on;
    $("save-state").disabled = $("export-state").disabled = !on;
    for (const id of ["disk-b", "writable-b", "insert-b", "blank-b"])
      $(id).disabled = on;
    $("eject-b").disabled = on || !diskB;
    $("forget-disk").disabled = on || (!disk && !diskB);
    for (const id of [
      "load",
      "demo",
      "juku-lesson",
      "juku-software",
      "historical",
      "machine",
      "rom",
      "prom",
      "glyph",
      "keyboard-rom",
      "disk",
      "writable",
    ])
      $(id).disabled = on;
  }
  if (d.type === "frame") {
    driveProtectSupported=!!d.driveProtectSupported;
    driveWritable=d.driveProtection || (d.drives || [0,0]).map(v=>!!(v&4));
    for(const u of [0,1]){
      const button=$("drive-protect-"+u);button.disabled=replayBusy||!driveProtectSupported||!d.driveAvailable?.[u]||!!((d.drives?.[u]||0)&8);
      const label=`${driveWritable[u]?"Cover":"Uncover"} disk ${u?"B":"A"} notch`;
      // Preserve the click target while frames arrive between pointer down and up.
      if (button.textContent !== label) button.textContent = label;
      button.setAttribute("aria-pressed",String(!driveWritable[u]));
      $(u?"writable-b":"writable").checked=driveWritable[u];
    }
    driveTransferSupported = !!d.driveTransferSupported;
    driveAvailable = d.driveAvailable || [false,false];
    driveDoorsSupported = !!d.driveDoorsSupported;
    driveDoors = (d.drives || [0,0]).map(v => !!(v & 32));
    drivePresent = (d.drives || [0,0]).map(v => !!(v & 8));
    for (const u of [0,1]) {
      const transfer=$("drive-transfer-"+u);
      transfer.disabled=replayBusy||!driveTransferSupported||!driveAvailable[u]||drivePresent[u]||!driveDoors[u]||!driveDoors[1-u]||drivePresent[1-u];
      const button = $("drive-lever-"+u);
      const disabled = replayBusy || !driveDoorsSupported;
      if (button.disabled !== disabled) button.disabled = disabled;
      const label = `${driveDoors[u] ? "Close" : "Open"} drive ${u ? "B" : "A"} lever`;
      if (button.textContent !== label) button.textContent = label;
      const pressed = String(driveDoors[u]);
      if (button.getAttribute("aria-pressed") !== pressed) button.setAttribute("aria-pressed", pressed);
      const mediaButton = $("drive-media-"+u);
      const mediaDisabled = disabled || !driveDoors[u] || !d.driveAvailable?.[u];
      if (mediaButton.disabled !== mediaDisabled) mediaButton.disabled = mediaDisabled;
      const mediaLabel = `${drivePresent[u] ? "Remove" : "Insert"} disk ${u ? "B" : "A"}`;
      if (mediaButton.textContent !== mediaLabel) mediaButton.textContent = mediaLabel;
    }
    if (screen.width !== d.width || screen.height !== d.height) {
      screen.width = d.width;
      screen.height = d.height;
      previousPixels = undefined;
    }
    // Firmware often leaves the framebuffer unchanged for many frames. Avoid
    // uploading the same image and redrawing the entire 3D exhibit each time.
    const pixels = new Uint32Array(d.pixels);
    if ($("machine").value==="0" && $("juku-software").value==="stock") {
      const disabled=!jukuEnabled() || !stockPrompt(pixels,d.width);
      for (const button of bootKeys) if(button.disabled!==disabled) button.disabled=disabled;
    }
    let changed = !previousPixels || previousPixels.length !== pixels.length;
    if (!changed)
      for (let i = 0; i < pixels.length; i++)
        if (pixels[i] !== previousPixels[i]) {
          changed = true;
          break;
        }
    if (changed) {
      ctx.putImageData(
        new ImageData(new Uint8ClampedArray(d.pixels), d.width, d.height),
        0,
        0,
      );
      scene?.update();
    }
    previousPixels = pixels;
    practiceGuide?.frame(d,on&&!replayBusy);
    if (firmwareKeyboard) {
      firmwareKeys.leds(d.keyboardLeds);
      $("keyboard-mode").textContent =
        `Keyboard firmware · Caps ${d.keyboardLeds & 2 ? "on" : "off"} · SI/SO ${d.keyboardLeds & 1 ? "on" : "off"}`;
    }
    if (Number($("machine").value) === 2) {
      const drives = d.drives || [0, 0];
      scene?.drives(drives, d.driveMechanics, d.driveAvailable, d.driveLabels);
      diskExplorer.activity(drives,d.driveMechanics,on);
      if ($("drive-diagnostics").open) {
        $("drive-diagnostic-values").textContent = on
          ? drives
              .map((v, u) => describeDrive(v, d.driveMechanics?.[u], u))
              .join("\n\n")
          : "Power on to inspect drives.";
      }
      driveSound.update(drives, on, d.driveMechanics);
      $("drive-state").textContent = on
        ? drives
            .map((v, u) => {
              const sample = d.driveMechanics?.[u],
                label = u ? "B" : "A";
              if (!(v & 8)) return `${label}: empty`;
              const parts = [
                `${label}: ${v & 1 ? "motor on" : "motor off"}`,
                `track ${(v >> 8) & 255}`,
              ];
              if (sample?.mechanics !== undefined) {
                const flags = sample.mechanics;
                parts.push(
                  flags & 1 ? "ready" : v & 1 ? "spinning up" : "not ready",
                );
                if (flags & 4) parts.push("settling");
              }
              if (v & 16) parts.push("seeking");
              if (v & 2) {
                parts.push(sample?.detail & 4 ? "writing" : "reading");
                if (sample)
                  parts.push(
                    `side ${(sample.detail >> 4) & 1} sector ${(sample.detail >> 8) & 255}`,
                  );
              }
              parts.push(v & 4 ? "writable" : "protected");
              return parts.join(" · ");
            })
            .join(" / ")
        : "";
      serialPanel.frame(d,on,replayBusy);
      electricalPanel.frame(d,replayBusy);
      circuitPanel.frame(d);
      if((d.printerSize||0)!==lastPreviewSize)requestPrinterPreview();
      $("printer-state").value=String(d.printerState||0);
      $("printer-state").disabled=replayBusy||!d.printerSupported;
      $("printer-status").textContent = d.printerOverflow
        ? "Capture full (64 KB). Export and clear to continue."
        : `${d.printerSize || 0} bytes captured. ${d.printerDropped||0} bytes lost while not ready.`;
      $("printer-export").disabled = $("printer-clear").disabled =
        !d.printerSize;
    }
    const active = d.activity > activity;
    activity = d.activity;
    scene?.activity(active);
    $("disk-led").classList.toggle("active", active);
    $("disk-led").setAttribute(
      "aria-label",
      active ? "Disk transfer" : "No disk activity",
    );
  }
  if (d.type === "disk-storage") $("disk-save-status").textContent = d.message;
  if (d.type === "storage") {
    $("storage-status").textContent = d.message;
    if (d.hasState !== undefined) {
      hasState = d.hasState;
      $("restore-state").disabled = !hasState;
    }
  }
  if (d.type === "record-status") $("record-status").textContent = d.message;
  if (d.type === "mounted-a") {
    disk = true;
    scene?.media([disk, diskB]);
    $("export").disabled = false;
  }
  if (d.type === "keyboard-error") fail(d.message);
  if (d.type === "paste-status") $("paste-status").textContent = d.message;
  if (d.type === "library") {
    const selected = $("library-disks").value;
    $("library-disks").replaceChildren(
      ...d.entries.map((entry) => {
        const option = document.createElement("option");
        option.value = entry.id;
        option.textContent = `${entry.name} (${entry.size / 1024} KB)`;
        return option;
      }),
    );
    if ([...$("library-disks").options].some((o) => o.value === selected))
      $("library-disks").value = selected;
  }
  if (d.type === "input-error") $("key-feedback").textContent = d.message;
  if (d.type === "error") {
    fail(d.message);
    on = false;
    powerPending = false;
    release();
    robotronSound.reset();
    scene?.power(false);
    $("status").textContent = "Stopped";
    $("power-label").textContent = "Power on";
    $("power").disabled = !ready;
    for (const id of [
      "load",
      "demo",
      "juku-lesson",
      "juku-software",
      "historical",
      "machine",
      "rom",
      "prom",
      "glyph",
      "keyboard-rom",
      "disk",
      "writable",
    ])
      $(id).disabled = false;
    $("reset").disabled = true;
  }
  if (d.type === "mounted-b") updateDriveB(d.present);
  if (d.type === "disk" || d.type === "download") {
    const url = URL.createObjectURL(new Blob([d.bytes]));
    const a = document.createElement("a");
    a.href = url;
    a.download =
      d.name || (d.unit ? "dac-drive-b.img" : "dac-session-disk.img");
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
};
worker.onerror = (e) => fail(e.message || "Emulator worker failed");
$("power").onclick = power;
$("reset").onclick = resetMachine;
$("spatial-sound").onchange = () => robotronSound.spatial($("spatial-sound").checked);
$("drive-sound").onchange = () => {
  const enabled = $("drive-sound").checked;
  Promise.all([driveSound.enable(enabled), robotronSound.enable(enabled)]).catch(e => fail(e.message));
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden) driveSound.update([], false);
  robotronSound.visibility(document.hidden).catch(e => fail(e.message));
});
$("turbo").onchange = () =>
  send({ type: "speed", value: $("turbo").checked ? 4 : 1 });
$("load").onclick = () =>
  configure(false).catch((e) => {
    $("power").disabled = false;
    fail(e.message);
  });
$("historical").onclick = () =>
  configure(true, true).catch((e) => fail(e.message));
$("demo").onclick = () => configure(true).catch((e) => fail(e.message));
$("juku-lesson").onclick = () => {
  $("juku-software").value = "lesson";
  $("juku-software").onchange();
};
$("juku-software").onchange = () => {
  release();
  $("juku-profile").value = "mainboard-juku";
  configure(true,true).catch(e=>fail(e.message));
};
$("machine").onchange = () => {
  release();
  if ($("machine").value === "0") {
    $("juku-software").value = "stock";
    $("writable").checked = false;
    $("juku-profile").value = "mainboard-juku";
  }
  diskBImage = undefined;
  for (const id of ["rom", "prom", "glyph", "keyboard-rom", "disk"])
    $(id).value = "";
  configure(true, true).catch((e) => fail(e.message));
};
$("save-state").onclick = () => {
  release();
  send({ type: "save-state" });
};
$("restore-state").onclick = () => {
  release();
  send({ type: "restore-state" });
};
$("remember-disk").onchange = () => {
  try {
    localStorage.setItem(
      "dac-remember-disk",
      String($("remember-disk").checked),
    );
  } catch {}
  send({ type: "remember", value: $("remember-disk").checked });
};
$("forget-disk").onclick = () => {
  $("remember-disk").checked = false;
  send({ type: "forget-disk" });
};
$("export").onclick = () => send({ type: "export" });
function updateDriveB(present) {
  diskB = !!present;
  $("forget-disk").disabled = on || (!disk && !diskB);
  scene?.media([disk, diskB]);
  $("export-b").disabled = !diskB;
  $("eject-b").disabled = on || !diskB;
  $("disk-b-status").textContent = diskB
    ? "Drive B disk inserted."
    : "Drive B is empty.";
}
async function insertB(blank = false) {
  if (on) return;
  try {
    const file = $("disk-b").files[0];
    if (!blank && !file) throw Error("Choose a drive B disk first.");
    const bytes = blank
      ? new Uint8Array(819200).fill(0xe5).buffer
      : await file.arrayBuffer();
    if (bytes.byteLength < 256 || bytes.byteLength > 1048576)
      throw Error(
        "Choose an 800 KB raw image or a supported Robotron DSK image (up to 1 MB).",
      );
    diskBImage = bytes;
    send({ type: "mount-b", bytes, writable: $("writable-b").checked });
  } catch (e) {
    $("storage-status").textContent = e.message;
  }
}
$("insert-b").onclick = () => insertB();
$("blank-b").onclick = () => insertB(true);
$("eject-b").onclick = () => {
  diskBImage = undefined;
  send({ type: "mount-b" });
};
$("export-b").onclick = () => send({ type: "export", unit: 1 });
$("writable-b").onchange = () => {
  if (diskB) send({ type: "protect-b", writable: $("writable-b").checked });
};
function adjustDisplay(){
  for(const name of ["brightness","contrast","persistence"]){
    const value=+$("crt-"+name).value;$("crt-"+name+"-value").value=name==="persistence"?`${value} ms`:`${value.toFixed(2)}×`;
  }
  scene?.displaySettings({brightness: +$("crt-brightness").value, contrast: +$("crt-contrast").value, persistence: +$("crt-persistence").value});}
$("crt-brightness").oninput = adjustDisplay;
$("crt-contrast").oninput = adjustDisplay;
$("crt-persistence").oninput = adjustDisplay;
$("crt-defaults").onclick = () => {$("crt-brightness").value=1;$("crt-contrast").value=1;$("crt-persistence").value=0;adjustDisplay();};
$("printer-state").onchange=()=>send({type:"printer-state",state:Number($("printer-state").value)});
$("printer-preview").onclick = () => requestPrinterPreview(true);
$("printer-export").onclick = () => send({ type: "printer" });
$("printer-clear").onclick = () => {send({ type: "clear-printer" });$("printer-paper").replaceChildren();};
$("export-state").onclick = () => {
  release();
  send({ type: "export-state" });
};
$("import-state").onchange = async () => {
  const file = $("import-state").files[0];
  if (!file) return;
  try {
    if (file.size > 4 * 1024 * 1024) throw Error("Snapshot exceeds 4 MB.");
    release();
    send({ type: "import-state", bytes: await file.arrayBuffer() });
  } catch (e) {
    $("storage-status").textContent = e.message;
  }
  $("import-state").value = "";
};
$("screen-view").onclick = () => {
  if ($("machine").value === "0") {
    selectView("typing");
    screen.focus();
    return;
  }
  if (document.querySelector(".stage").classList.contains("typing")) {
    selectView("keyboard");
    release();
    return;
  }
  $("screen-panel").hidden = !$("screen-panel").hidden;
  if (!$("screen-panel").hidden) screen.focus();
  else release();
};
for (const id of [
  "open-keyboard",
  "transparent-covers",
  "release-clamps",
  "isolate-assembly",
  "reference-board-photo",
])
  $(id).onchange = () => {
    release();
    updateCase();
    if (id === "open-keyboard" && $(id).checked) selectView("keyboard-inside");
    if (id === "reference-board-photo" && $(id).checked) {
      $("isolate-assembly").value="display-controller";
      $("component-focus").value = "none";
      const board =
        $("isolate-assembly").value === "display-controller"
          ? "display-controller"
          : "motherboard";
      $("isolate-assembly").value = board;
      updateCase();
      selectView(board);
    }
    if (id === "isolate-assembly") {
      const assembly = $(id).value;
      selectView(
        {
          all: "overview",
          keyboard: $("open-keyboard").checked ? "keyboard-inside" : "keyboard",
          logic: "logic",
          psu: "fan-detail",
          adapters:"adapter-detail",
          "case-cover":"case-cover",
          monitor: "monitor-inside",
        }[assembly] || assembly,
      );
    }
  };
$("board-underside").onclick = () => {
  const board =
    $("isolate-assembly").value === "display-controller"
      ? "display-controller"
      : "motherboard";
  $("isolate-assembly").value = board;
  $("reference-board-photo").checked = false;
  updateCase();
  selectView(board + "-under");
};
$("component-focus").onchange = () => {
  const focus = $("component-focus").value;
  if (focus !== "none") {
    $("reference-board-photo").checked = false;
    const board = ["motherboard", "display-controller"].includes(focus);
    if (!board) $("separate-parts").checked = false;
    $("isolate-assembly").value = board ? focus : "drives";
    updateCase();
    selectView(board ? focus : "drive-top");
    showInspection(board ? focus : "focus-" + focus);
  } else updateCase();
};
$("disconnect-cables").onchange = updateCase;
for (const id of ["drive-demo", "drive-demo-play", "drive-demo-phase"])
  $(id).oninput = () => {
    if ($("drive-demo").checked) {
      $("separate-parts").checked = false;
      $("isolate-assembly").value = "drives";
      $("reference-board-photo").checked = false;
      selectView("drive-top");
      showInspection("drive-demo");
    }
    updateCase();
  };
function updateCase() {
  $("drive-demo-status").hidden = !(
    $("drive-demo").checked && $("isolate-assembly").value === "drives"
  );
  scene?.inspect({
    focus: $("component-focus").value,
    demo: $("drive-demo").checked,
    demoAnimate: $("drive-demo-play").checked,
    demoPhase: Number($("drive-demo-phase").value) / 100,
    disconnectCables: $("disconnect-cables").checked,
    referencePhoto: $("reference-board-photo").checked,
    isolated: $("isolate-assembly").value,
    transparent: $("transparent-covers").checked,
    keyboardOpen: $("open-keyboard").checked,
    clamps: $("release-clamps").checked,
  });
  const open = $("open-case").checked;
  scene?.interior(open);
  scene?.openMonitor($("open-monitor").checked);
  $("viewport").dataset.monitorInterior = String($("open-monitor").checked);
  scene?.separate($("separate-parts").checked);
  $("viewport").dataset.interior = String(open);
}
function classicInspection(){
  $('inspection-title').textContent='Classic 1715 + Pico1715';
  $('inspection-text').textContent='Interactive software workstation in a provisional enclosure. This view does not represent the 1715M motherboard or certify a physical Pico1715 board.';
}
function selectView(name, scroll = true) {
  document
    .querySelector(".stage")
    .classList.toggle("typing", name === "typing");
  $("screen-panel").hidden = name !== "typing";
  scene?.view(name === "typing" ? "keyboard" : name);
  if(Number($("machine").value)===3)classicInspection();else showInspection(name);
  for (const button of document.querySelectorAll("[data-view]"))
    button.setAttribute("aria-pressed", String(button.dataset.view === name));
  if (!scroll) return;
  // Media controls can leave the exhibit above the viewport. A selected camera
  // view should bring its subject back into view before pointer interaction.
  document
    .querySelector(".stage")
    .scrollIntoView({ block: "nearest", behavior: "instant" });
}
for (const b of document.querySelectorAll("[data-view]"))
  b.onclick = () => {
    release();
    $("screen-panel").hidden = true;
    if (b.dataset.view === "typing") $("separate-parts").checked = false;
    if (b.dataset.view === "keyboard-inside") {
      $("open-keyboard").checked = true;
      $("isolate-assembly").value = "keyboard";
    }
    if (["drive-top", "drive-rear"].includes(b.dataset.view)) {
      $("isolate-assembly").value = "drives";
      $("separate-parts").checked = false;
    }
    if (b.dataset.view === "drive-labels") {
      $("open-case").checked = true;
      $("separate-parts").checked = true;
    }
    if (["fan-detail","adapter-detail","case-cover","display-controller"].includes(b.dataset.view)) {
      $("open-case").checked=true;$("separate-parts").checked=false;
      $("isolate-assembly").value={"fan-detail":"psu","adapter-detail":"adapters","case-cover":"case-cover","display-controller":"display-controller"}[b.dataset.view];
    }
    if (b.dataset.view === "inside") $("open-case").checked = true;
    if (b.dataset.view === "monitor-inside") $("open-monitor").checked = true;
    updateCase();
    selectView(b.dataset.view);
    if (b.dataset.view === "typing" && $("machine").value === "0") screen.focus();
  };
$("open-case").onchange = () => {
  release();
  if (!$("open-case").checked) $("separate-parts").checked = false;
  updateCase();
  selectView($("open-case").checked ? "inside" : "overview");
};
$("open-monitor").onchange = () => {
  release();
  updateCase();
  selectView($("open-monitor").checked ? "monitor-inside" : "monitor");
};
$("separate-parts").onchange = () => {
  release();
  if ($("separate-parts").checked) $("open-case").checked = true;
  updateCase();
  selectView(
    $("separate-parts").checked
      ? "assembly"
      : $("open-case").checked
        ? "inside"
        : "overview",
  );
};
$("key-list-toggle").onclick = () => {
  const hidden = !$("key-list").hidden;
  $("key-list").hidden = hidden;
  $("key-list-toggle").setAttribute("aria-expanded", String(!hidden));
  $("key-list-toggle").textContent = hidden
    ? "Show keyboard buttons"
    : "Hide keyboard buttons";
};
function keyCode(e) {
  if (Number($("machine").value) === 0 && !e.ctrlKey && !e.metaKey) {
    const code = jukuCharacter(e.key);
    if (code !== undefined && code >= 128) return code;
  }
  if (Number($("machine").value) === 2) {
    if (e.key === "Delete") return 0x7f;
    if (e.key === "Insert") return 0x82;
    if (/^F([1-9]|1[0-5])$/.test(e.key))
      return modelKeys.find(
        (k) => k.label === (e.key === "F15" ? "F15" : "P" + e.key),
      )?.input.code;
  }
  if (e.key === "Enter") return 13;
  if (e.key === "Backspace") return 8;
  if (e.key === "Tab") return Number($("machine").value) === 2 ? 0x80 : 9;
  if (e.key.length === 1 && e.key.charCodeAt(0) < 128)
    return e.ctrlKey
      ? e.key.toUpperCase().charCodeAt(0) & 31
      : e.key.charCodeAt(0);
  const keys =
    Number($("machine").value) === 2
      ? { ArrowUp: 0x8b, ArrowDown: 0x8a, ArrowLeft: 0x88, ArrowRight: 0x86 }
      : { ArrowUp: 0x8b, ArrowDown: 0x80, ArrowLeft: 0x8d, ArrowRight: 0x8c };
  return keys[e.key];
}
function keyDown(e) {
  if (e.defaultPrevented || (e.target!==e.currentTarget && e.target.closest("button,input,select,textarea,a")))return;
  if (replayBusy) return;
  if (e.key === "Escape") {
    release();
    e.currentTarget.blur();
    e.preventDefault();
    return;
  }
  if(Number($("machine").value)===0 && on && !powerPending) {
    if(jukuHost.down(e))e.preventDefault();
    return;
  }
  if (
    firmwareKeyboard &&
    Number($("machine").value) === 2 &&
    on &&
    !powerPending
  ) {
    let modeled;
    const mods = { Shift: "shift", Control: "ctrl", CapsLock: "caps" };
    if (mods[e.key])
      modeled = (
        e.code === "ShiftRight" ? [...modelKeys].reverse() : modelKeys
      ).find((k) => k.input.modifier === mods[e.key]);
    else if (e.key === "Alt")
      modeled = modelKeys.find(
        (k) => k.id === (e.code === "AltRight" ? "key-014" : "key-013"),
      );
    else if (e.key === "Tab")
      modeled = modelKeys.find((k) => k.label === "Tab");
    else if (e.key === "Backspace")
      modeled = modelKeys.find((k) => k.label === "DEL");
    else {
      const value =
        e.key.length === 1 ? e.key.toLowerCase().charCodeAt(0) : keyCode(e);
      if (value !== undefined)
        modeled = modelKeys.find(
          (k) => k.input.code === value || k.input.shiftCode === value,
        );
    }
    const n = matrixKey(modeled);
    if (n !== undefined) {
      e.preventDefault();
      if (e.repeat || held.has(e.code)) return;
      robotronSound.key(modeled);
      held.set(e.code, n);
      heldModelKeys.set(e.code, modeled.id);
      // Printable case is determined by actual modifier switches in the ROM.
      send({ type: "matrix", key: n, down: true });
      scene?.keyState(modeled.id, true);
      $("key-feedback").textContent = `Sent ${modeled.label}`;
    }
    return;
  }
  if (
    Number($("machine").value) === 2 &&
    ["Shift", "Control", "CapsLock"].includes(e.key)
  ) {
    const modifier = { Shift: "shift", Control: "ctrl", CapsLock: "caps" }[
      e.key
    ];
    const modeled = modelKeys.find((k) => k.input.modifier === modifier);
    if (modeled) {
      e.preventDefault();
      if (!e.repeat && !heldModelKeys.has(e.code)) {
        robotronSound.key(modeled);
        if (modifier === "caps" && on && !powerPending) {
          keyboard.activate(modeled);
          managedHostCaps = true;
        }
      }
      heldModelKeys.set(e.code, modeled.id);
      scene?.keyState(modeled.id, true);
    }
    return;
  }
  const key = keyCode(e);
  if (
    !on ||
    powerPending ||
    key === undefined ||
    Number($("machine").value) === 1
  )
    return;
  e.preventDefault();
  if (e.repeat && Number($("machine").value) !== 2) return;
  if (Number($("machine").value) === 2) {
    const value = e.key.length === 1 ? e.key.toLowerCase().charCodeAt(0) : key;
    const modeled = modelKeys.find(
      (k) => k.input.code === value || k.input.shiftCode === value,
    );
    if (modeled) {
      if (!e.repeat && !heldModelKeys.has(e.code)) robotronSound.key(modeled);
      keyboard.activate(modeled, {
        shift: e.shiftKey,
        ctrl: e.ctrlKey,
        // Once a physical Caps press is handled here, remove the host OS's
        // capitalization before applying the shared emulated Caps state.
        upper: e.key.length === 1
          ? (e.key === e.key.toUpperCase()) !== (managedHostCaps && e.getModifierState("CapsLock"))
          : undefined,
      });
      heldModelKeys.set(e.code, modeled.id);
      for (const id of heldModelKeys.values()) scene?.keyState(id, true);
      return;
    }
  }
  held.set(e.code, key);
  const modeled = modelKeys.find(
    (k) => k.input.code === key || k.input.shiftCode === key,
  );
  if (modeled && Number($("machine").value) === 2) scene?.pulse(modeled.id);
  send({ type: "key", key, down: true });
}
function keyUp(e) {
  if(Number($("machine").value)===0 && jukuHost.up(e.code)){e.preventDefault();return;}
  const id = heldModelKeys.get(e.code);
  if (id) {
    e.preventDefault();
    heldModelKeys.delete(e.code);
    scene?.keyState(
      id,
      [...heldModelKeys.values()].includes(id),
    );
  }
  const key = held.get(e.code);
  if (key === undefined) return;
  e.preventDefault();
  held.delete(e.code);
  if (on && (!firmwareKeyboard || ![...held.values()].includes(key)))
    send({ type: firmwareKeyboard ? "matrix" : "key", key, down: false });
}
screen.onkeydown = keyDown;
screen.onkeyup = keyUp;
$("viewport").onkeydown = keyDown;
$("viewport").onkeyup = keyUp;
screen.onblur = release;
$("viewport").onblur = release;
window.addEventListener("blur", release);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) release();
  send({ type: "visibility", hidden: document.hidden });
});
send({
  type: "init",
  base: base.href,
  build: import.meta.env.VITE_EMULATOR_REVISION,
});

$("paste-send").onclick = () => {
  if(Number($("machine").value)!==0)release();
  $("paste-status").textContent = "Starting typing…";
  send({ type: "paste", text: $("paste-text").value });
};
$("paste-cancel").onclick = () => send({ type: "cancel-paste" });
$("library-save").onclick = () =>
  send({
    type: "library-save",
    name: $("disk-name").value,
    unit: Number($("library-unit").value),
  });
for (const action of ["mount", "duplicate", "reset", "export"])
  $("library-" + action).onclick = () =>
    send({
      type: "library-" + action,
      id: $("library-disks").value,
      name: $("disk-name").value,
      unit: Number($("library-unit").value),
    });
$("storage-persist").onclick = async () => {
  try {
    const ok = await navigator.storage?.persist?.();
    $("storage-durability").textContent = ok
      ? "Persistent storage granted. Keep exported backups too."
      : "Browser did not grant persistent storage. Export backups to keep them.";
  } catch (e) {
    $("storage-durability").textContent = e.message;
  }
};

$("record-start").onclick = () => {
  release();
  send({ type: "record-start" });
};
$("record-stop").onclick = () => send({ type: "record-stop" });
$("record-cancel").onclick = () => send({ type: "record-cancel" });
$("record-file").onchange = async () => {
  const file = $("record-file").files[0];
  if (!file) return;
  try {
    if (file.size > 16 * 1024 * 1024) throw Error("Recording exceeds 16 MB.");
    release();
    send({ type: "record-replay", bytes: await file.arrayBuffer() });
  } catch (e) {
    $("record-status").textContent = e.message;
  }
  $("record-file").value = "";
};

$("inspection-labels").onchange=()=>scene?.annotations($("inspection-labels").checked);
const updateSection=installInspectionControls(scene,release);
const exhibitLayout=installExhibitLayout(scene,layout=>{
  updateSection();
  updateCase();selectView(layout.view || "overview");scene?.annotations($("inspection-labels").checked);
  if(layout.camera)scene?.restoreCamera(layout.camera);
});

installMeasurementPanel(scene,release);
installEvidenceControls(scene);
const keyboardControllerReview=installKeyboardControllerReview(scene);
const diagnosticPanel=installDiagnosticReport(send,()=>({identity:scene?.modelIdentity(),layout:exhibitLayout.capture(),measurement:exhibitLayout.measurement(),part:scene?.selectedPart()}));
installSoundMixer(robotronSound,driveSound);
installControlGroups();

$("juku-profile").onchange=()=>{
  release();jukuPanel();
  if (classroom) classroomGuide();
  if(!on && ready)send({type:'juku-profile',profile:$("juku-profile").value});
};
