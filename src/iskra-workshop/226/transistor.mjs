// Adapted scoring logic, В. Л. Баранов, Ю. Ф. Булаев, С. А. Павлючков,
// «Учебная программа “Транзистор”», МПСС 1990 № 3 pp. 83–84.
// Modern JavaScript translation © LLM, Danila Sukharev, 2027.
// X1, X2 and X3 here denote the teacher's three distinct digit keys.
// Each string contains the keys received before the question timed out.
export function transistor(responses, keys = "123") {
  if (!/^\d{3}$/.test(keys) || new Set(keys).size !== 3)
    throw new Error("Choose three distinct digits for X1, X2 and X3.");
  if (
    responses.length !== 5 ||
    responses.some(
      (s, i) =>
        typeof s !== "string" ||
        !/^\d*$/.test(s) ||
        s.length > [1, 1, 1, 3, 4][i],
    )
  )
    throw new Error("Supply up to 1, 1, 1, 3 and 4 keypresses respectively.");
  const [x1, x2, x3] = keys;
  const [junction, current, electrons, pins, signs] = responses;

  // Lines 440–570. Preserve assignments rather than comparing to a string.
  let h = 0,
    b = 0,
    d = 0;
  for (const k of pins) {
    if (k === x3) h++;
    if (k === x2) b = h;
    if (k === x1) d = b;
  }
  const pinSum = h + b + d;

  // Lines 750–860. A key other than X2 or X3 still takes a digit position.
  let polarity = 0;
  for (const [i, k] of [...signs].entries())
    if (k === x2 || k === x3) polarity += Number(k) * 10 ** (3 - i);
  const target = Number(x3) * 1100 + Number(x2) * 11;

  // Branch order from line 410. Lines 950, 1070 and 1160 test single keys.
  const correct = [
    junction === x2,
    current === x1,
    electrons === x2,
    pinSum === 3,
    polarity === target,
  ];
  const count = correct.filter(Boolean).length;
  // Lines 1210–1270 distinguish the displayed count from the report grade.
  return {
    pinSum,
    polarity,
    target,
    correct,
    count,
    grade: Math.max(2, count),
  };
}
