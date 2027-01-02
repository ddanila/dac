// © LLM, Danila Sukharev, 2027. Modern browser models and adaptations.
// © М. Алексеев, Т. Алексеева, 1988. Original РАЯ example transcribed
// by LLM, Danila Sukharev, 2027. Информатика и образование № 2, p. 69.
export const printedTest = `АЛГ ТЕСТ
НАЧ
  НАПРАВО(60)
  ВПЕРЕД(200)
  ЗВЕЗДА(9,30,20,B)
  ПОКАЖИ
КОН
АЛГ ЗВЕЗДА(A,B,C,D)
НАЧ
  ЕСЛИ A>1 И B>5 И C<180.5 ТО
    РИСУЙ
    I:=0
    ПОКА I<A НЦ
      ВПЕРЕД(B)
      НАПРАВО(C)
      НАЗАД(B)
      НАЛЕВО(360/A+C)
      I:=I+1
    КЦ
    D:=0
    НЕ РИСУЙ
  ИНАЧЕ
    D:=999
  ВСЕ
КОН`;

// Worked models of the printed examples. Each snapshot follows one instruction.
// The machine-specific П7 translations live in ino.py.
export function star(a = 9, b = 30, c = 20) {
  if (
    ![a, b, c].every(Number.isFinite) ||
    a > 200 ||
    Math.max(Math.abs(b), Math.abs(c)) > 10000
  )
    throw new RangeError(
      "Choose at most 200 teeth and magnitudes up to 10000.",
    );
  const source = printedTest.split("\n");
  source[4] = `  ЗВЕЗДА(${a},${b},${c},B)`;
  const frames = [],
    path = [];
  let x = 0,
    y = 0,
    heading = 0,
    d,
    i = 0,
    down = false;
  function step(line, value) {
    frames.push({
      line,
      value,
      x,
      y,
      heading,
      down,
      d,
      i,
      segments: path.length,
    });
  }
  function move(length) {
    x += length * Math.sin((heading * Math.PI) / 180);
    y += length * Math.cos((heading * Math.PI) / 180);
    if (down) path.push([x, y]);
  }
  step(1);
  step(2);
  heading += 60;
  step(3, 60);
  move(200);
  step(4, 200);
  const centre = [x, y];
  step(5);
  step(8);
  step(9);
  const valid = a > 1 && b > 5 && c < 180.5;
  step(10, +valid);
  if (valid) {
    down = true;
    step(11);
    step(12, i);
    while (true) {
      step(13, +(i < a));
      if (i >= a) break;
      move(b);
      step(14, b);
      heading += c;
      step(15, c);
      move(-b);
      step(16, b);
      heading -= 360 / a + c;
      step(17, 360 / a + c);
      step(18, ++i);
      step(19);
    }
    step(19); // The printed trace visits КЦ even after the final false test.
    d = 0;
    step(20, d);
    down = false;
    step(21);
    step(22);
  } else {
    d = 999;
    step(23, d);
  }
  step(24);
  step(25);
  // ПОКАЖИ parks the pen off the drawing. Its physical coordinates are unknown.
  step(6);
  step(7);
  return { source, frames, centre, path };
}

// СИМВОЛ, pp. 67–70. # marks the word boundary. Latin I stands for
// the interposed glide in the last table. Context symbols consume no output.
// Adapted rules and tables · В. Манзюра, Д. Шмелев, 1989 № 1, pp. 66–70.
export const models = [
  {
    title: "Profession suffix · -чик / -щик",
    classes: { "+": "джзст", "−": "йнр" },
    rules: ["к*→т*", "ч*→т*", "−+*→щ", "+*→ч", "*→щ"],
    input: "кабак*ик передач*ик процент*ик лет*ик гон*ик",
    output: "кабатчик передатчик процентщик летчик гонщик",
  },
  {
    title: "First person · -евать / -овать",
    classes: { W: "цжчш" },
    rules: ["увещевать→увещеваю", "Wевать#→ую#", "евать#→юю#", "овать#→ую#"],
    input: "увещевать танцевать бушевать горевать рисовать",
    output: "увещеваю танцую бушую горюю рисую",
  },
  {
    title: "Historical infinitives",
    classes: { J: "жчшщ-" },
    rules: [
      "ске→ще",
      "ке→че",
      "ге→же",
      "хе→ше",
      "Jе→а",
      "ьр→ер",
      "I-а→я",
      "ти#→ть#",
    ],
    input: "пискети крикети дьргети дыхети стоI-ети видети",
    output: "пищать кричать держать дышать стоять видеть",
  },
  {
    title: "First person · -ить",
    classes: { "+": "бвмпф" },
    rules: ["дить#→жу#", "зить#→жу#", "сить#→шу#", "тить#→чу#", "+ить#→лю#"],
    input: "ходить возить косить катить любить готовить кормить лепить графить",
    output: "хожу вожу кошу качу люблю готовлю кормлю леплю графлю",
  },
  {
    title: "Missing consonant",
    classes: { J: "еюя" },
    rules: ["*J→з’"],
    input: "ра*езд",
    output: "раз’езд",
  },
  // Adapted formulas from the 1990 follow-ups. See each source field.
  {
    title: "M1 · Prefix consonants",
    classes: { "+": "кпстфхцчшщ" },
    rules: ["#*→#с", "*+→с", "*→з"],
    input: "*делать *цепить во*делать ра*цепить",
    output: "сделать сцепить возделать расцепить",
    source: "В. Манзюра, Д. Шмелев · 1990 № 3 · p. 14",
  },
  {
    title: "M2 · Prefixes and ъ",
    classes: { "+": "кпстфхцчшщ", J: "еёюя" },
    rules: ["#*J→#съ", "#*→#с", "*+→с", "*J→зъ", "*→з"],
    input: "*езд *дать бе*ценный бе*ядерный бе*мерный",
    output: "съезд сдать бесценный безъядерный безмерный",
    source: "В. Манзюра, Д. Шмелев · 1990 № 3 · p. 14",
  },
  {
    title: "M3 · Vowel alternation",
    classes: {},
    rules: ["*ра→ира", "*ла→ила", "*→е"],
    input: "зап*рать расст*лается зап*р расст*лился",
    output: "запирать расстилается запер расстелился",
    source: "В. Манзюра, Д. Шмелев · 1990 № 3 · p. 14",
  },
  {
    title: "M4 · Single or double н",
    classes: { A: "ияа", B: "ео" },
    rules: [
      "стекля*→стеклянн",
      "оловя*→оловянн",
      "деревя*→деревянн",
      "#ветре*→#ветрен",
      "A*→н",
      "B*→нн",
    ],
    input: "кожа*ый деревя*ый ветре*ый безветре*ый лебеди*ый",
    output: "кожаный деревянный ветреный безветренный лебединый",
    source: "В. Манзюра, Д. Шмелев · 1990 № 3 · p. 14",
  },
  {
    title: "M5 · Adjective endings",
    classes: { W: "жшщ" },
    rules: [
      "W*ой→аной",
      "*ой→яной",
      "глин*→глинян",
      "кож*→кожан",
      "масл*→маслян",
      "серебр*→серебрян",
      "#ветр*→#ветрен",
      "*→енн",
    ],
    input: "лапш*ой глин*ый ветр*ой ветр*ый утр*ий",
    output: "лапшаной глиняный ветряной ветреный утренний",
    source: "В. Манзюра, Д. Шмелев · 1990 № 3 · p. 14",
  },
  {
    title: "M6 · Supply ь",
    classes: {},
    rules: [
      "барышен?→барышень",
      "боярышен?→боярышень",
      "деревен?→деревень",
      "ен?→ен",
      "?→ь",
    ],
    input: "деревен? вишен? кухон? нян?",
    output: "деревень вишен кухонь нянь",
    source: "В. Манзюра, Д. Шмелев · 1990 № 3 · p. 15",
  },
  {
    title: "M7 · Genitive plural · -ня",
    classes: { S: "бвгджзпрстчш" },
    rules: [
      "барышня→барышень",
      "боярышня→боярышень",
      "деревня→деревень",
      "кухня→кухонь",
      "йня→ен",
      "ьня→ен",
      "Sня→ен",
      "ня#→нь#",
    ],
    input: "деревня кухня кофейня спальня вишня няня",
    output: "деревень кухонь кофеен спален вишен нянь",
    source: "В. Манзюра, Д. Шмелев · 1990 № 3 · p. 15",
  },
  {
    title: "M8 · Reverse instrumental",
    classes: {},
    rules: ["дочерью→дочь", "ью#→ь#", "ом#→#", "ем#→#"],
    input: "дочерью помощью мячом матчем",
    output: "дочь помощь мяч матч",
    source: "В. Манзюра, Д. Шмелев · 1990 № 3 · p. 15",
  },
  {
    title: "M9 · Genitive plural · sibilants",
    classes: {},
    rules: ["а#→#", "е#→#", "о#→#"],
    input: "задача училище плечо",
    output: "задач училищ плеч",
    source: "В. Манзюра, Д. Шмелев · 1990 № 3 · p. 15",
  },
  {
    title: "M10 · Diminutives",
    classes: {},
    rules: ["*ка#→ик#", "йка#→ек#", "ка#→ек#"],
    input: "ключ*ка перешейка замочка",
    output: "ключик перешеек замочек",
    source: "В. Манзюра, Д. Шмелев · 1990 № 3 · p. 15",
  },
  {
    title: "M11 · Silent consonants",
    classes: { Y: "иоы", Z: "йк" },
    rules: [
      "ство#→-ств-о#",
      "ский#→-ск-ий#",
      "ской#→-ск-ой#",
      "здн→зд-н-",
      "стн→ст-н-",
      "знYZ→з-н-",
      "снYZ→с-н-",
    ],
    input: "агентство критиканство гигантский колхозник словесный",
    output: "агент-ств-о критикан-ств-о гигант-ск-ий колхоз-н-ик словес-н-ый",
    source: "В. Манзюра, Д. Шмелев · 1990 № 3 · p. 15",
  },
  {
    title: "Stress · -ент · double marks",
    classes: {},
    rules: [
      "медикамент→медикам′ент",
      "постамент→постам′ент",
      "амент→′амент",
      "регент→р′егент",
      "ент→′ент",
    ],
    input: "медикамент постамент орнамент регент студент",
    output: "медикам′′ент постам′′ент орн′ам′ент р′ег′ент студ′ент",
    source: "В. Манзюра · 1990 № 5 · p. 103 · intentional error",
  },
  {
    title: "Stress · -ент · corrected",
    classes: {},
    rules: [
      "медикамент→медикаме′нт",
      "постамент→постаме′нт",
      "амент#→а′мент*#",
      "регент#→ре′гент*#",
      "ент#→е′нт#",
      "*→",
    ],
    input: "медикамент постамент орнамент регент студент",
    output: "медикаме′нт постаме′нт орна′мент ре′гент студе′нт",
    source: "В. Манзюра · 1990 № 5 · p. 104 · modern test words",
  },
  {
    title: "Stress · -метр",
    classes: { S: "мрст" },
    rules: [
      "Sметр#→ме′тр#",
      "миллиметр#→миллиме′тр#",
      "сантиметр#→сантиме′тр#",
      "дециметр#→дециме′тр#",
      "километр#→киломе′тр#",
      "граммометр#→гра′ммоме′тр#",
      "кубометр#→кубоме′тр#",
      "аметр#→а′метр#",
      "иметр#→и′метр#",
      "ометр#→о′метр#",
    ],
    input:
      "вольтметр миллиметр сантиметр дециметр километр килограммометр кубометр вольтаметр периметр динамометр",
    output:
      "вольтме′тр миллиме′тр сантиме′тр дециме′тр киломе′тр килогра′ммоме′тр кубоме′тр вольта′метр пери′метр динамо′метр",
    source: "В. Манзюра · 1990 № 5 · p. 105 · modern test set",
  },
  {
    title: "Stress · -лог",
    classes: {},
    rules: [
      "#аполог#→#аполо′г#",
      "#мартиролог#→#мартироло′г#",
      "#монолог#→#моноло′г#",
      "#некролог#→#некроло′г#",
      "#пролог#→#проло′г#",
      "#аналог#→#ана′лог*#",
      "олог#→о′лог*#",
      "лог#→ло′г#",
      "*→",
    ],
    input: "биолог филолог монолог некролог аналог каталог минералог",
    output: "био′лог фило′лог моноло′г некроло′г ана′лог катало′г минерало′г",
    source:
      "В. Манзюра · 1990 № 5 · pp. 104–105 · modern rules from the decision tree. Unlisted -олог words are treated as animate",
  },
  {
    title: "Stress · -аж · genitive",
    classes: {},
    rules: [
      "#багаж#→#багажа′#",
      "#пейзаж#→#пейза′жа#",
      "#листаж#→#листажа′#",
      "#этаж#→#этажа′#",
      "#трикотаж#→#трикота′жа#",
    ],
    input: "багаж пейзаж листаж этаж трикотаж",
    output: "багажа′ пейза′жа листажа′ этажа′ трикота′жа",
    source:
      "В. Манзюра · 1990 № 5 · p. 105 · modern lookup rules for the printed pairs only",
  },
];
export function rewrite({ classes, rules, input }) {
  const words = input.trim().split(/\s+/);
  if (
    !input.trim() ||
    words.length > 30 ||
    rules.length > 120 ||
    Object.keys(classes).length > 20 ||
    Object.values(classes).some((s) => s.length > 31)
  )
    throw new RangeError(
      "Use 1–30 words, up to 120 rules and 20 classes of up to 31 symbols.",
    );
  const rows = [words];
  for (const rule of rules) {
    const [left, right, ...extra] = rule.split("→");
    if (!left || right === undefined || extra.length)
      throw new Error("Expected pattern→replacement");
    rows.push(
      rows.at(-1).map((word) => {
        const text = "#" + word + "#";
        let out = "";
        for (let i = 0; i < text.length; ) {
          const match = text.slice(i, i + left.length);
          if (
            match.length !== left.length ||
            ![...left].every((ch, j) =>
              (Object.hasOwn(classes, ch) ? classes[ch] : ch).includes(
                match[j],
              ),
            )
          ) {
            out += text[i++];
            continue;
          }
          let start = 0,
            end = match.length;
          while (start < end && Object.hasOwn(classes, left[start])) start++;
          while (end > start && Object.hasOwn(classes, left[end - 1])) end--;
          out += match.slice(0, start) + right + match.slice(end);
          i += left.length;
          if (out.length > 1024)
            throw new RangeError("Expansion exceeds the workbench limit.");
        }
        return out.replace(/^#|#$/g, "");
      }),
    );
  }
  return rows;
}

// А. Дуванов, «Информатика без ЭВМ», figs. 2–4. Coordinates follow
// the page, so ВНИЗ increases y. The edge swallows blocks, never the actor.
// Adapted Таракан and Корректор procedures · А. Дуванов, 1987 № 3, pp. 50–55.
export function beetle(task, alternate = false) {
  const blocks = new Map(),
    frames = [];
  const set = (x, y, label) => blocks.set(x + "," + y, label);
  let x = 0,
    y = 0;
  if (task === "дом") {
    x = 7;
    y = 4;
    set(6, 2, "д");
    set(8, 2, "м");
    set(7, 1, alternate ? "о" : "·");
    set(7, 3, alternate ? "·" : "о");
  } else if (task === "лесенка") {
    x = 2;
    y = 6;
    [..."лесенка"].forEach((letter, n) => set(3 + n, 6 - n, letter));
  } else if (task === "полет") {
    y = 3;
    set(1, 3, alternate ? "л" : "з");
    [..."емля"].forEach((letter, n) => set(10 + n, 1, letter));
    [..."уна"].forEach((letter, n) => set(10 + n, 5, letter));
  } else throw new Error(task);
  function save(op, hidden = false) {
    const grid = Array.from({ length: 7 }, () => Array(15).fill("·"));
    for (const [pos, label] of blocks) {
      const [col, row] = pos.split(",").map(Number);
      grid[row][col] =
        hidden && (task === "дом" ? col === 7 : task === "полет" && col === 1)
          ? "?"
          : label;
    }
    grid[y][x] = "◎";
    frames.push({ op, grid: grid.map((row) => row.join(" ")).join("\n") });
  }
  save(task, true);
  function walk(route) {
    for (const op of route) {
      const [dx, dy, name] = {
        U: [0, -1, "ВВЕРХ"],
        D: [0, 1, "ВНИЗ"],
        R: [1, 0, "ВПРАВО"],
        L: [-1, 0, "ВЛЕВО"],
      }[op];
      const inside = (a, b) => a >= 0 && b >= 0 && a < 15 && b < 7;
      if (inside(x + dx, y + dy)) {
        x += dx;
        y += dy;
        let carry,
          col = x,
          row = y;
        do {
          const key = col + "," + row,
            old = blocks.get(key);
          if (carry) blocks.set(key, carry);
          else blocks.delete(key);
          carry = old;
          col += dx;
          row += dy;
        } while (carry && inside(col, row));
      }
      save(name);
    }
  }
  if (task === "дом") {
    walk("U");
    if (blocks.get("7,2") !== "о") walk("LLUUURRD");
  } else if (task === "лесенка") walk("UR".repeat(6));
  else {
    walk("R");
    walk(blocks.get("2,3") === "з" ? "RRRRRRRDRUU" : "RRRRRRRURDD");
  }
  return frames;
}

export const tapes = [
  ["мяч", "*    к"],
  ["мяч1", "*       к"],
  ["плюс1", "927999"],
  ["максимум", "азбука"],
  ["киса", "киса на кугу"],
  ["кзра", "кзра акзра"],
];
export function correct(task, input) {
  const alphabet = "0123456789абвгдежзиклмнопрстуфхцчшщьыъэюя ";
  if (
    !input ||
    input.length > 64 ||
    ![...input].every((ch) => alphabet.includes(ch) || ch === "*")
  )
    throw new Error("Use 1–64 symbols from the example alphabet.");
  const tape = [...input],
    frames = [];
  let head = 0,
    box = "";
  function save(op) {
    frames.push({ op, head, box, text: tape.join("") });
  }
  function write(ch) {
    tape[head] = ch;
    save("ПИСАТЬ " + (ch === " " ? "_" : ch));
  }
  function right() {
    head++;
    save("ВПРАВО");
  }
  if (task === "плюс1") {
    if (!/^\d+$/.test(input)) throw new Error("Use decimal digits.");
    head = tape.length - 1;
    save(task);
    let carries = 0;
    while (tape[head] === "9") {
      write("0");
      head--;
      carries++;
      if (head < 0) {
        tape.unshift("·");
        head = 0;
      }
      save("ВЛЕВО");
    }
    write(tape[head] === "·" ? "1" : String(Number(tape[head]) + 1));
    for (let i = 0; i <= carries; i++) save("ГОЛОС");
  } else if (task === "мяч" || task === "мяч1") {
    if (!/^\* *к$/.test(input) || (task === "мяч" && input.length !== 6))
      throw new Error(
        "Place spaces between * and к. The fixed loop needs four spaces.",
      );
    save(task);
    do {
      write(" ");
      right();
      write("*");
    } while (head < tape.length - 1);
    if (task === "мяч1") for (let i = 0; i < head; i++) save("ГОЛОС");
  } else if (task === "максимум") {
    save(task);
    do {
      if (!box || alphabet.indexOf(box) < alphabet.indexOf(tape[head])) {
        box = tape[head];
        save("ЯЩИК+");
      }
      right();
    } while (head < tape.length);
    save("ГОЛОС");
  } else if (task === "киса" || task === "кзра") {
    const n = task === "киса" ? 12 : 10;
    if (input.length !== n) throw new Error("This loop reads " + n + " cells.");
    head = -1;
    save(task);
    for (let i = 0; i < n; i++) {
      right();
      if (task === "киса") {
        if (tape[head] === "к") write("л");
      } else if (tape[head] !== "а") {
        // Keep the word separator as a space to reproduce the answer
        // on p. 55. The printed tape distinguishes blank and space.
        if (tape[head] !== " ")
          tape[head] = alphabet[alphabet.indexOf(tape[head]) + 1];
        save("ПЛЮС");
      }
    }
    save("ГОЛОС");
  } else throw new Error(task);
  return frames;
}

// Gorbunov's printed answers. A group scores at most once. Hyphenated
// negative alternatives subtract a point. Use distinct word positions.
// Modern scorer with adapted answers · В. Горбунов, 1990 № 4, pp. 45–49.
export const questions = [
  [
    "Тип пятибалльной шкалы",
    "Шкала оценок успеваемости школьников является шкалой ранжирования.",
    [["поряд", "ранжир"]],
    ["наименов", "интервал", "отношен"],
  ],
  [
    "Противоположные мотивы",
    "1 — неситуативные, 2 — неустойчивые, 3 — отрицательные.",
    [
      ["перспек", "неситуатив"],
      ["неустойч"],
      ["отриц", "неположит", "нейтраль"],
    ],
    [],
  ],
  [
    "Уровни развития",
    "Уровень ближайшего развития — это второй уровень. Первый уровень — актуальное развитие ученика.",
    [
      ["актуальн"],
      ["перв", "1"],
      ["втор", "2"],
      ["ближ"],
      ["уров", "зон"],
      ["развит"],
    ],
    [],
  ],
];
export function grade(index, text) {
  if (text.length > 255)
    throw new RangeError("Limit the answer to 255 characters.");
  const [, , groups, negative] = questions[index];
  const words = text.toLowerCase().match(/[а-яё0-9]+/g) ?? [];
  const matched = [],
    missed = [],
    penalties = [];
  function take(options) {
    const i = words.findIndex((word) =>
      options.some((prefix) => word.startsWith(prefix)),
    );
    if (i < 0) return null;
    return words.splice(i, 1)[0];
  }
  for (const options of groups) {
    const word = take(options);
    if (word) matched.push(word);
    else missed.push(options.join("/"));
  }
  for (const prefix of negative) {
    const word = take([prefix]);
    if (word) penalties.push(word);
  }
  return {
    matched,
    missed,
    penalties,
    score: Math.max(0, matched.length - penalties.length) / groups.length,
  };
}

// Pankov's nine estimation prompts, with our own deterministic inputs.
// Modern exercises after П. Панков, 1990 № 5, pp. 65–66.
export const estimates = [
  [
    "Side of a square equal in area to a ring of radii 5 and 3",
    [Math.sqrt(16 * Math.PI)],
  ],
  ["Real root of x³ + 3x = 14", [2]],
  ["Perimeter of the triangle (0,0), (5,0), (2,4)", [10 + Math.sqrt(20)]],
  ["Vertex of y = x² − 6x + 11", [3, 2]],
  [
    "Angle opposite side 7 in a triangle with sides 5, 6, 7 (degrees)",
    [(Math.acos(0.2) * 180) / Math.PI],
  ],
  [
    "x of the vertical line halving the triangle (0,0), (8,0), (0,6)",
    [8 * (1 - Math.sqrt(0.5))],
  ],
  ["Coefficients of (7,5) in the basis (2,1), (1,2)", [3, 1]],
  ["Centroid of (1,3), (2,5), (7,4)", [10 / 3, 4]],
  ["Fraction at 37.5% along a unit line", [3 / 8]],
];
export function accuracy(estimate, target) {
  const error = Math.abs(estimate - target) / Math.abs(target);
  return error < 0.1
    ? "excellent"
    : error < 0.2
      ? "good"
      : error < 0.4
        ? "satisfactory"
        : "outside";
}

// A small construction worksheet. The sample records and schema are ours.
// Modern worksheet after Е. Большаков, Н. Перцовский, А. Трушников, 1991 № 3, p. 41.
export const sample = "Ангар 3 4\nБашня 4 4\nАрка 4 5";
export function worksheet(text, sort = "name", min = 0) {
  const rows = text
    .trim()
    .split("\n")
    .map((line) => {
      const [name, w, h, ...rest] = line.trim().split(/\s+/);
      const area = Number(w) * Number(h);
      if (
        !name ||
        rest.length ||
        !(+w > 0 && +h > 0 && Number.isFinite(area * area))
      )
        throw new Error("Enter a name and two positive dimensions per row.");
      return { name, w: +w, h: +h, area };
    })
    .filter((r) => r.area >= min);
  rows.sort((a, b) =>
    sort === "name" ? a.name.localeCompare(b.name, "ru") : a.area - b.area,
  );
  const sum = rows.reduce((s, r) => s + r.area, 0);
  const squares = rows.reduce((s, r) => s + r.area ** 2, 0);
  return {
    rows,
    sum,
    mean: rows.length ? sum / rows.length : null,
    rms: rows.length ? Math.sqrt(squares / rows.length) : null,
  };
}

// Identical samples for both readings of line 50. Host arithmetic only.
// Adapted benchmark · С. Комаров, М. Монин, 1991 № 3, pp. 32–35.
export function benchmark(random) {
  let printed = 0,
    accumulated = 0,
    sum = 0;
  for (let n = 1; n <= 100; n++) {
    let a = n;
    for (let i = 0; i < 10; i++) {
      a = Math.sqrt(a);
      printed = random();
      accumulated += printed;
    }
    for (let i = 0; i < 10; i++) {
      a = a * a;
      const r = random();
      printed += r;
      accumulated += r;
    }
    sum += a;
  }
  return {
    error: Math.abs(1010 - sum / 5),
    printed: Math.abs(1000 - printed),
    accumulated: Math.abs(1000 - accumulated),
  };
}

// Жевак, БК 1993 № 1, p. 125. Verify work counts independently of timing.
// Adapted loop · А. А. Жевак, БК 1993 № 1, pp. 125–128.
export function arrayBenchmark() {
  const cells = Array(5);
  let calls = 0,
    stores = 0;
  function subroutine() {
    calls++;
  }
  for (let k = 1; k <= 1000; k++) {
    const a = (k / 2) * 3 + 4 - 5;
    subroutine();
    for (let i = 0; i < 5; i++) {
      cells[i] = a;
      stores++;
    }
  }
  return { calls, stores, cells };
}
