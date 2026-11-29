import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FlightResultsPreview } from "@/features/planner/components/flight-results-preview";
import { PlannerPage } from "@/features/planner/components/planner-page";

export const metadata: Metadata = {
  title: "Flight results preview · Travel Aid",
  robots: { index: false },
};

/**
 * The flight planner after a completed search, filled with labeled sample data, so the
 * results UI can be reviewed without the API. Hidden in production.
 */
export default function FlightResultsPreviewPage() {
  if (process.env.VERCEL_ENV === "production") notFound();

  return (
    <PlannerPage
      initialTrip={{
        origin: "SDQ",
        destination: "MIA",
        departureDate: "2027-02-10",
        returnDate: "2027-02-15",
        travelers: 1,
        budgetUsd: null,
        flightBudgetUsd: 500,
      }}
      chat={<FlightResultsPreview />}
    />
  );
}
