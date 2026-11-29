import assert from "node:assert/strict";
import { test } from "node:test";
import { groupByCategory } from "../src/features/planner/flight-categories.ts";

const offer = (id, totalUsd, cabin = "economy") => ({ id, totalUsd, cabin });
const pick = (category, offerId) => ({ category, offerId, rationale: "", overBudgetUsd: 0, overBudgetPercent: 0, carryOn: null, upgradeNote: null });
const summary = (groups) => Object.fromEntries(groups.map((group) => [group.category, [group.offer.id, ...group.more.map((more) => more.id)]]));

test("other flights go to Luxury by cabin and to the nearest economy pick by fare, cheapest first", () => {
  const session = {
    offers: [offer("b", 360), offer("m", 400), offer("l", 900, "business"), offer("cheap", 370), offer("mid", 395), offer("pricey", 520), offer("prem", 650, "premium_economy")],
    recommendations: [pick("budget", "b"), pick("mid-range", "m"), pick("luxury", "l")],
  };
  assert.deepEqual(summary(groupByCategory(session)), {
    budget: ["b", "cheap"],
    "mid-range": ["m", "mid", "pricey"],
    luxury: ["l", "prem"],
  });
});

test("an economy fare never lands in Luxury while an economy pick exists", () => {
  const session = {
    offers: [offer("b", 300), offer("l", 1000, "business"), offer("e", 990)],
    recommendations: [pick("budget", "b"), pick("luxury", "l")],
  };
  assert.deepEqual(summary(groupByCategory(session)), { budget: ["b", "e"], luxury: ["l"] });
});

test("without a Luxury pick, premium cabins go to the nearest pick instead of disappearing", () => {
  const session = {
    offers: [offer("b", 300), offer("m", 450), offer("biz", 1200, "business")],
    recommendations: [pick("budget", "b"), pick("mid-range", "m")],
  };
  assert.deepEqual(summary(groupByCategory(session)), { budget: ["b"], "mid-range": ["m", "biz"] });
});

test("a second recommendation keeps the planner's category instead of being placed by fare", () => {
  const session = {
    offers: [offer("b", 300), offer("m", 450), offer("b2", 440)],
    recommendations: [pick("budget", "b"), pick("mid-range", "m"), pick("budget", "b2")],
  };
  assert.deepEqual(summary(groupByCategory(session)), { budget: ["b", "b2"], "mid-range": ["m"] });
});

test("no picks means no sections, and missing offers are skipped", () => {
  assert.deepEqual(groupByCategory({ offers: [offer("a", 1)], recommendations: [] }), []);
  assert.deepEqual(groupByCategory({ offers: [offer("a", 1)], recommendations: [pick("budget", "gone")] }), []);
});
