// Pages keeps the ordinary gzip JSON envelope. Each column records changes
// since the last visit to this PC. The previous destination predicts the PC.
export function expandColumns(path) {
  const columns = path.stepColumns;
  if (!columns) return path;
  const previous = [];
  const offsets = new Uint32Array(columns.length);
  const steps = new Array(columns[0].length);
  let next = 0;
  for (let i = 0; i < steps.length; ++i) {
    const pc = next + columns[0][i];
    const last = previous[pc] || [];
    const row = new Array(last.length + columns[1][i]);
    row[0] = pc;
    for (let field = 1; field < row.length; ++field) {
      const col = field + 1;
      row[field] = (last[field] ?? 0) + columns[col][offsets[col]++];
    }
    steps[i] = previous[pc] = row;
    next = row[1];
  }
  delete path.stepColumns;
  path.steps = steps;
  return path;
}
