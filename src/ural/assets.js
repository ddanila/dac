export { default as MachineWorker } from "./worker.js?worker";

const root = new URL("./ural-1/", document.baseURI);
export const asset = (path) => new URL(path, root).href;
