import type { Offer, Recommendation, Session } from "@travel-aid/api-client";

export type Category = Recommendation["category"];
export const CATEGORIES: Category[] = ["budget", "mid-range", "luxury"];

export type CategoryGroup = {
  category: Category;
  /** The planner's pick for this category. */
  recommendation: Recommendation;
  offer: Offer;
  /** The category's other flights, cheapest first. */
  more: Offer[];
};

type Pick = { recommendation: Recommendation; offer: Offer };

/**
 * One pick per category plus every other flight from the search, filed under a category.
 * The planner labels only the flights it recommends, so the rest are placed by fare: premium
 * cabins go to Luxury, economy fares to whichever of the Budget and Mid-range picks is closest
 * in price. A category without a pick has no section, so its flights go to the nearest one.
 */
export function groupByCategory(session: Session): CategoryGroup[] {
  const offers = new Map(session.offers.map((offer) => [offer.id, offer]));
  const picks = new Map<Category, Pick>();
  const labelled = new Map<string, Category>();
  for (const recommendation of session.recommendations) {
    const offer = offers.get(recommendation.offerId);
    if (!offer) continue;
    if (!picks.has(recommendation.category)) picks.set(recommendation.category, { recommendation, offer });
    if (!labelled.has(offer.id)) labelled.set(offer.id, recommendation.category);
  }
  if (!picks.size) return [];

  const picked = new Set([...picks.values()].map(({ offer }) => offer.id));
  const more: Record<Category, Offer[]> = { budget: [], "mid-range": [], luxury: [] };
  for (const offer of session.offers) {
    if (picked.has(offer.id)) continue;
    more[labelled.get(offer.id) ?? placeByFare(offer, picks)].push(offer);
  }
  return CATEGORIES.flatMap((category) => {
    const pick = picks.get(category);
    return pick ? [{ category, ...pick, more: more[category].sort((a, b) => a.totalUsd - b.totalUsd) }] : [];
  });
}

function placeByFare(offer: Offer, picks: Map<Category, Pick>): Category {
  const premium = offer.cabin !== "economy" && offer.cabin !== "unknown";
  if (premium && picks.has("luxury")) return "luxury";
  const economyPicks = premium ? [] : CATEGORIES.filter((category) => category !== "luxury" && picks.has(category));
  const candidates = economyPicks.length ? economyPicks : CATEGORIES.filter((category) => picks.has(category));
  const distance = (category: Category) => Math.abs(offer.totalUsd - picks.get(category)!.offer.totalUsd);
  return candidates.reduce((best, category) => (distance(category) < distance(best) ? category : best));
}
