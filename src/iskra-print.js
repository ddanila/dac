// The waits are counts of status replies, independent of browser timing.
export function printerSetup(run) {
  if (run.printerDisconnected) return "Device 12 (printer) is disconnected.";
  if (!run.daro) return "";
  const { resetPolls, bytePolls, paperOut } = run.daro;
  if (paperOut) return "Device 12 answers selection, then reports a paper fault (status 0).";
  const count = (n) => n === 1 ? "one busy reply" : n + " busy replies";
  return "015-30 model · " + count(resetPolls) + " after initialization, " +
    count(bytePolls) + " after each byte.";
}

// Keep the order of CR and LF visible. Device 12 may receive raw CRT
// control codes when СЕЛЕКТ moves the console itself to the printer.
export function printerBytes(bytes) {
  const byte = (b) => b.toString(16).padStart(2, "0").toUpperCase();
  return Array.from(bytes, (b) => {
    if (b === 13) return "␍";
    if (b === 10) return "␊\n";
    if (b >= 32 && b <= 126) return String.fromCharCode(b);
    return "<" + byte(b) + ">";
  }).join("") || "No bytes sent";
}
