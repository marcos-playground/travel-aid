import type { Journey, Leg, Offer, Recommendation, Session } from "@travel-aid/api-client";

/**
 * Made-up flight search for SDQ → MIA, Feb 10–15, 2027, used only by /preview/flights to
 * review result layouts without the API. Airlines, times and prices are illustrative.
 */

function leg(airline: string, code: string, number: string, origin: string, destination: string, departsAt: string, arrivesAt: string, durationMinutes: number, cabin: string): Leg {
  return { airline, airlineCode: code, flightNumber: `${code} ${number}`, origin, destination, departsAt, arrivesAt, durationMinutes, cabin };
}

function journey(durationMinutes: number, ...legs: Leg[]): Journey {
  return { durationMinutes, legs };
}

function offer(id: string, totalUsd: number, cabin: string, outbound: Journey, inbound: Journey): Offer {
  return {
    id,
    totalUsd,
    cabin,
    outbound,
    inbound,
    travelers: 1,
    bookingUrl: "https://www.google.com/travel/flights",
    retrievedAt: "2026-11-29T10:30:00-04:00",
  };
}

const OFFERS: Offer[] = [
  // Budget pick and other low fares
  offer("budget-pick", 362, "economy",
    journey(140, leg("Spirit Airlines", "NK", "1043", "SDQ", "MIA", "2027-02-10T10:19", "2027-02-10T11:39", 140, "economy")),
    journey(140, leg("Spirit Airlines", "NK", "1044", "MIA", "SDQ", "2027-02-15T13:46", "2027-02-15T17:06", 140, "economy"))),
  offer("budget-2", 371, "economy",
    journey(140, leg("Spirit Airlines", "NK", "1047", "SDQ", "MIA", "2027-02-10T06:05", "2027-02-10T07:25", 140, "economy")),
    journey(140, leg("Spirit Airlines", "NK", "1048", "MIA", "SDQ", "2027-02-15T21:10", "2027-02-16T00:30", 140, "economy"))),
  offer("budget-3", 379, "economy",
    journey(395, leg("Avianca", "AV", "245", "SDQ", "BOG", "2027-02-10T05:40", "2027-02-10T07:35", 175, "economy"), leg("Avianca", "AV", "38", "BOG", "MIA", "2027-02-10T09:10", "2027-02-10T13:15", 245, "economy")),
    journey(410, leg("Avianca", "AV", "39", "MIA", "BOG", "2027-02-15T14:55", "2027-02-15T17:50", 235, "economy"), leg("Avianca", "AV", "246", "BOG", "SDQ", "2027-02-15T19:20", "2027-02-15T22:45", 145, "economy"))),
  offer("budget-4", 376, "economy",
    journey(330, leg("Copa Airlines", "CM", "321", "SDQ", "PTY", "2027-02-10T07:15", "2027-02-10T09:00", 165, "economy"), leg("Copa Airlines", "CM", "160", "PTY", "MIA", "2027-02-10T10:20", "2027-02-10T14:45", 165, "economy")),
    journey(345, leg("Copa Airlines", "CM", "161", "MIA", "PTY", "2027-02-15T16:00", "2027-02-15T18:10", 190, "economy"), leg("Copa Airlines", "CM", "322", "PTY", "SDQ", "2027-02-15T19:30", "2027-02-15T22:45", 135, "economy"))),

  // Mid-range pick and alternatives
  offer("mid-pick", 398, "economy",
    journey(152, leg("American Airlines", "AA", "1456", "SDQ", "MIA", "2027-02-10T10:56", "2027-02-10T12:28", 152, "economy")),
    journey(148, leg("American Airlines", "AA", "1457", "MIA", "SDQ", "2027-02-15T12:30", "2027-02-15T15:58", 148, "economy"))),
  offer("mid-2", 426, "economy",
    journey(150, leg("American Airlines", "AA", "2204", "SDQ", "MIA", "2027-02-10T15:40", "2027-02-10T17:10", 150, "economy")),
    journey(150, leg("American Airlines", "AA", "2205", "MIA", "SDQ", "2027-02-15T09:15", "2027-02-15T12:45", 150, "economy"))),
  offer("mid-3", 468, "economy",
    journey(345, leg("Delta", "DL", "577", "SDQ", "ATL", "2027-02-10T08:00", "2027-02-10T11:35", 275, "economy"), leg("Delta", "DL", "1822", "ATL", "MIA", "2027-02-10T12:50", "2027-02-10T14:45", 115, "economy")),
    journey(360, leg("Delta", "DL", "1901", "MIA", "ATL", "2027-02-15T10:05", "2027-02-15T12:05", 120, "economy"), leg("Delta", "DL", "578", "ATL", "SDQ", "2027-02-15T13:35", "2027-02-15T18:05", 270, "economy"))),

  // Luxury pick and premium cabins
  offer("luxury-pick", 904, "business",
    journey(398, leg("Copa Airlines", "CM", "319", "SDQ", "PTY", "2027-02-10T19:02", "2027-02-10T20:45", 163, "business"), leg("Copa Airlines", "CM", "164", "PTY", "MIA", "2027-02-10T21:55", "2027-02-11T00:40", 165, "business")),
    journey(431, leg("Copa Airlines", "CM", "165", "MIA", "PTY", "2027-02-15T03:31", "2027-02-15T05:40", 189, "business"), leg("Copa Airlines", "CM", "318", "PTY", "SDQ", "2027-02-15T08:20", "2027-02-15T11:42", 142, "business"))),
  offer("luxury-2", 1146, "business",
    journey(152, leg("American Airlines", "AA", "1456", "SDQ", "MIA", "2027-02-10T10:56", "2027-02-10T12:28", 152, "business")),
    journey(148, leg("American Airlines", "AA", "1457", "MIA", "SDQ", "2027-02-15T12:30", "2027-02-15T15:58", 148, "business"))),
  offer("luxury-3", 688, "premium_economy",
    journey(150, leg("American Airlines", "AA", "2204", "SDQ", "MIA", "2027-02-10T15:40", "2027-02-10T17:10", 150, "premium_economy")),
    journey(150, leg("American Airlines", "AA", "2205", "MIA", "SDQ", "2027-02-15T09:15", "2027-02-15T12:45", 150, "premium_economy"))),
];

const RECOMMENDATIONS: Recommendation[] = [
  {
    category: "budget",
    offerId: "budget-pick",
    rationale: "Cheapest fare, and it's nonstop both ways.",
    overBudgetUsd: 0,
    overBudgetPercent: 0,
    carryOn: null,
    upgradeNote: null,
  },
  {
    category: "mid-range",
    offerId: "mid-pick",
    rationale: "$36 more for American both ways, with a carry-on likely included.",
    overBudgetUsd: 0,
    overBudgetPercent: 0,
    carryOn: "likely",
    upgradeNote: null,
  },
  {
    category: "luxury",
    offerId: "luxury-pick",
    rationale: "Business class for less, with one short stop in Panama City each way.",
    overBudgetUsd: 404,
    overBudgetPercent: 80.8,
    carryOn: null,
    upgradeNote: null,
  },
];

export const SAMPLE_FLIGHT_SESSION: Session = {
  analyticsId: "preview",
  revision: 1,
  trip: {
    origin: "SDQ",
    destination: "MIA",
    departureDate: "2027-02-10",
    returnDate: "2027-02-15",
    travelers: 1,
    budgetUsd: null,
    flightBudgetUsd: 500,
  },
  preferences: { maxStops: null, earliestDepartureHour: null, cabin: null },
  messages: [
    { id: "m1", role: "user", text: "SDQ to MIA, Feb 10 to 15, 2027, 1 adult. My flight budget is $500." },
    { id: "m2", role: "assistant", text: "Here's my pick for each category. Open a category to see its other flights." },
  ],
  offers: OFFERS,
  recommendations: RECOMMENDATIONS,
  selectedOfferId: null,
  placeAirports: {},
  status: "complete",
  searchKey: "preview",
  searchedCabins: ["economy", "premium_economy", "business"],
  searchUpdatedAt: "2026-11-29T10:30:00-04:00",
  searchDepth: 1,
  lastRequestId: null,
  updatedAt: "2026-11-29T10:30:00-04:00",
};
