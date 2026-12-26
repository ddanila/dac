// Static imports pin expected identities in the application build as well as
// documenting them beside the downloadable media.
import juku from "./juku-media.json";
import robotron from "./robotron-media.json";
async function verifiedFiles(base, folder, manifest) {
  return Promise.all(
    manifest.files.map(async (entry) => {
      const url = new URL(`media/${folder}/${entry.file}`, base);
      url.searchParams.set("v", entry.sha256);
      const response = await fetch(url);
      if (!response.ok)
        throw Error(`Historical media could not be loaded: ${entry.file}`);
      const data = await response.arrayBuffer();
      const digest = Array.from(
        new Uint8Array(await crypto.subtle.digest("SHA-256", data)),
        (b) => b.toString(16).padStart(2, "0"),
      ).join("");
      if (data.byteLength !== entry.size || digest !== entry.sha256)
        throw Error(`Historical media integrity check failed: ${entry.file}`);
      return data;
    }),
  );
}

const presets = {
  stock: ["ekta37.bin", "JUKU1.CPM", "juku-net-system.bin", "juku.img"],
  plus: ["juku-network-rom-abi1.5-c12.bin", "cpm-plus-juku-network-rom-c12-fastboot-v16.bin", "cpm-plus-juku-c12-full.img"],
  cpm: ["ekta37.bin", "juku.img"],
};

export async function loadJukuCPM(base, preset) {
  const files = presets[preset].map(file => ({file, ...juku[file]}));
  const bytes = await verifiedFiles(base, "juku", {files});
  if (preset === "plus") return {firmware: bytes.map((data, slot) => [slot, data])};
  const [rom, disk, system, floppy] = bytes;
  const firmware = [[0, rom]];
  if (system) {
    // The FDC image interleaves heads. NetDisk expects side zero in track order.
    const volume = new Uint8Array(80 * 5120);
    for (let t = 0; t < 80; t++)
      volume.set(new Uint8Array(floppy, t * 10240, 5120), t * 5120);
    firmware.push([1, system], [2, volume.buffer]);
  }
  return {firmware, disk};
}

export async function loadHistoricalRobotron(base) {
  const bytes = await verifiedFiles(base, "robotron", robotron);
  return {
    firmware: [
      [0, bytes[0]],
      [1, bytes[1]],
      [3, bytes[3]],
    ],
    disk: bytes[2],
  };
}
