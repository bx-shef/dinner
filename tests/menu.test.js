import { describe, it, expect } from "vitest";
import { initial, needs, shopping, apply } from "../shared/menu";
describe("Семейный план", () => {
  it("планирует одну готовку супа и два разных гарнира", () => {
    const s = initial();
    expect(needs(s)).toEqual({ soup: 6, chop: 8, pasta: 4, buckwheat: 4 });
    apply(s, { type: "side", id: "rice" });
    expect(shopping(s).rice).toBe(280);
    expect(shopping(s).buckwheat).toBeUndefined();
  });
  it("считает ссобойку отдельно и исключает суп", () => {
    const s = initial();
    apply(s, { type: "box", day: 1, ids: ["chop", "pasta"] });
    expect(needs(s).chop).toBe(9);
    expect(() => apply(s, { type: "box", day: 0, ids: ["soup"] })).toThrow();
  });
  it("считает запас и уже съеденные порции один раз", () => {
    const s = initial();
    apply(s, { type: "buy", id: "pasta", qty: 200 });
    apply(s, { type: "cook", id: "pasta", qty: 4 });
    apply(s, { type: "eat", id: "pasta" });
    expect(s.stock.pasta).toBe(80);
    expect(s.cooked.pasta - s.eaten.pasta).toBe(3);
    expect(shopping(s).pasta).toBeUndefined();
  });
  it("не списывает часть ингредиентов при нехватке", () => {
    const s = initial();
    const old = { ...s.stock };
    expect(() => apply(s, { type: "cook", id: "soup", qty: 2 })).toThrow();
    expect(s.stock).toEqual(old);
  });
  it("подключает праздничное меню независимо", () => {
    const s = initial();
    apply(s, { type: "festive", ids: ["salad"] });
    apply(s, { type: "party", value: true });
    expect(shopping(s).peas).toBe(160);
    apply(s, { type: "party", value: false });
    expect(shopping(s).peas).toBeUndefined();
  });
});
