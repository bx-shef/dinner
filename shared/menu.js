export const products = {
  potato: "Картофель",
  carrot: "Морковь",
  onion: "Лук",
  pork: "Свинина",
  pasta: "Макароны",
  buckwheat: "Гречка",
  rice: "Рис",
  flour: "Мука",
  oats: "Овсяные хлопья",
  peas: "Зелёный горошек",
};
export const baseRecipes = {
  soup: ["Овощной суп", { potato: 100, carrot: 30, onion: 15 }],
  chop: ["Отбивные", { pork: 140, flour: 10 }],
  pasta: ["Макароны", { pasta: 80 }],
  buckwheat: ["Гречка", { buckwheat: 70 }],
  rice: ["Рис", { rice: 70 }],
  oats: ["Овсянка", { oats: 50 }],
  salad: ["Овощной салат", { potato: 70, carrot: 30, peas: 40 }],
};
export function isSoup(state, id) {
  const r = state.recipes[id];
  return (
    id === "soup" ||
    r?.[2] === "soup" ||
    /суп|борщ|рассольник|солянка|бульон|щи(?:$| )/i.test(r?.[0] || "")
  );
}
export function initial() {
  return {
    products: { ...products },
    startDate: new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Minsk",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date()),
    recipes: structuredClone(baseRecipes),
    stock: { potato: 300, pasta: 200 },
    cooked: {},
    eaten: {},
    notes: {},
    side: "buckwheat",
    breakfasts: ["", ""],
    boxes: [[], []],
    away: false,
    guests: 4,
    party: false,
    festive: [],
    family: ["Муж", "Член семьи 2", "Член семьи 3", "Член семьи 4"].map(
      (name) => ({ name, avoid: [] }),
    ),
  };
}
export function needs(s) {
  const n = { soup: 6, chop: 8, pasta: 4 };
  const add = (id, count) => {
    if (id) n[id] = (n[id] || 0) + count;
  };
  add(s.side, 4);
  for (const b of s.breakfasts) add(b, 4);
  for (const box of s.boxes) for (const id of box) add(id, 1);
  if (s.party) for (const id of s.festive) add(id, s.guests);
  return n;
}
export function shopping(s) {
  const total = {};
  for (const [id, qty] of Object.entries(needs(s))) {
    const toCook = Math.max(0, qty - (s.cooked[id] || 0));
    for (const [item, grams] of Object.entries(s.recipes[id][1]))
      total[item] = (total[item] || 0) + toCook * grams;
  }
  return Object.fromEntries(
    Object.entries(total)
      .map(([k, v]) => [k, Math.max(0, v - (s.stock[k] || 0))])
      .filter(([, v]) => v > 0),
  );
}
export function apply(s, a) {
  const check = (value, msg = "Проверьте введённые данные") => {
    if (!value) throw Error(msg);
  };
  const qty = (v, max = 100000) => Number.isInteger(v) && v > 0 && v <= max;
  const has = (obj, k) => typeof k === "string" && Object.hasOwn(obj, k);
  const recipe = (id) => has(s.recipes, id);
  const day = () => check([0, 1].includes(a.day));
  switch (a.type) {
    case "stock":
    case "buy":
      check(has(s.products, a.id) && (qty(a.qty) || a.qty === 0));
      s.stock[a.id] = a.type === "buy" ? (s.stock[a.id] || 0) + a.qty : a.qty;
      break;
    case "side":
      check(recipe(a.id) && a.id !== "chop" && a.id !== "pasta");
      s.side = a.id;
      break;
    case "breakfast":
      day();
      check(a.id === "" || recipe(a.id));
      s.breakfasts[a.day] = a.id;
      break;
    case "box":
      day();
      check(
        Array.isArray(a.ids) &&
          a.ids.length <= 4 &&
          a.ids.every((id) => recipe(id) && !isSoup(s, id)) &&
          new Set(a.ids).size === a.ids.length,
      );
      s.boxes[a.day] = a.ids;
      break;
    case "party":
    case "away":
      check(typeof a.value === "boolean");
      s[a.type] = a.value;
      break;
    case "guests":
      check(qty(a.qty, 40));
      s.guests = a.qty;
      break;
    case "festive":
      check(
        Array.isArray(a.ids) &&
          a.ids.length <= 40 &&
          a.ids.every(recipe) &&
          new Set(a.ids).size === a.ids.length,
      );
      s.festive = a.ids;
      break;
    case "prepared":
    case "cook":
      check(recipe(a.id) && qty(a.qty, 200));
      if (a.type === "cook") {
        const entries = Object.entries(s.recipes[a.id][1]);
        for (const [k, g] of entries)
          check(
            (s.stock[k] || 0) >= g * a.qty,
            "Для готовки пополните запасы или выберите «Уже готово»",
          );
        for (const [k, g] of entries) s.stock[k] -= g * a.qty;
      }
      s.cooked[a.id] = (s.cooked[a.id] || 0) + a.qty;
      break;
    case "eat":
      check(
        recipe(a.id) && (s.cooked[a.id] || 0) > (s.eaten[a.id] || 0),
        "Готовые порции закончились",
      );
      s.eaten[a.id] = (s.eaten[a.id] || 0) + 1;
      break;
    case "note":
      check(recipe(a.id) && typeof a.text === "string" && a.text.length <= 400);
      s.notes[a.id] = a.text;
      break;
    case "profile":
      check(
        qty(a.index + 1, 4) &&
          typeof a.name === "string" &&
          a.name.trim() &&
          a.name.length <= 40 &&
          (a.age == null || (Number.isInteger(a.age) && a.age >= 0 && a.age <= 125)) &&
          Array.isArray(a.avoid) &&
          a.avoid.every((k) => has(s.products, k)),
      );
      s.family[a.index] = { ...s.family[a.index], name: a.name.trim(), avoid: a.avoid };
      if (a.age !== undefined) s.family[a.index].age = a.age;
      break;
    case "ingredient":
      check(typeof a.name === "string" && a.name.trim() && a.name.length <= 60);
      s.products[a.id] = a.name.trim();
      break;
    case "recipe":
      check(typeof a.name === "string" && a.name.trim() && a.name.length <= 90);
      check(
        a.ingredients &&
          Object.keys(a.ingredients).length > 0 &&
          Object.entries(a.ingredients).every(
            ([k, g]) => has(s.products, k) && qty(g, 5000),
          ),
      );
      s.recipes[a.id] = [
        a.name.trim(),
        a.ingredients,
        a.soup ? "soup" : "dish",
      ];
      break;
    default:
      throw Error("Неизвестное действие");
  }
  return s;
}
