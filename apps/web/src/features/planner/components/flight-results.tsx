"use client";

import { useState } from "react";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { CheckIcon, ChevronDownIcon, GemIcon, LuggageIcon, PiggyBankIcon, ScaleIcon, type LucideIcon } from "lucide-react";
import type { Journey, Offer, Recommendation, Session } from "@travel-aid/api-client";
import { Button } from "@/components/ui/button";
import { formatAmount, formatDuration } from "@/features/recommendations/format";
import { cn } from "@/lib/utils";
import { groupByCategory, type Category, type CategoryGroup } from "../flight-categories";

const CATEGORY: Record<Category, { label: string; Icon: LucideIcon; tag: string; edge: string }> = {
  budget: { label: "Budget", Icon: PiggyBankIcon, tag: "bg-sunny text-night", edge: "border-l-sunny" },
  "mid-range": { label: "Mid-range", Icon: ScaleIcon, tag: "bg-lagoon text-night", edge: "border-l-lagoon" },
  luxury: { label: "Luxury", Icon: GemIcon, tag: "bg-hibiscus text-white", edge: "border-l-hibiscus" },
};

type ResultsProps = { session: Session; disabled: boolean; onSelect: (offerId: string) => void };

// Fli's times are airport-local; read them as written instead of in the browser's time zone.
const hhmm = (value: string) => value.slice(11, 16);
const day = (value: string) => parseISO(value.slice(0, 10));
const dayLabel = (value: string) => format(day(value), "EEE, MMM d");
const airlines = (journey: Journey) => [...new Set(journey.legs.map((leg) => leg.airline))].join(" + ");
const travelersLabel = (offer: Offer) => `${offer.travelers} adult${offer.travelers === 1 ? "" : "s"}`;
function cabinLabel(cabin: string) {
  if (cabin === "unknown") return "Cabin unknown";
  if (cabin === "mixed") return "Mixed cabins";
  const text = cabin.replaceAll("_", " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
function stopsLabel(journey: Journey) {
  const stops = journey.legs.slice(0, -1).map((leg) => leg.destination);
  return stops.length === 0 ? "Nonstop" : `${stops.length} stop${stops.length === 1 ? "" : "s"} · ${stops.join(", ")}`;
}

function Time({ value, code, shift = 0, end }: { value: string; code: string; shift?: number; end?: boolean }) {
  return (
    <div className={cn(end && "text-right")}>
      <p className="font-mono text-lg leading-none font-bold tabular-nums">
        {hhmm(value)}
        {shift > 0 && <sup className="ml-0.5 text-[10px] text-warning-foreground" title={`Arrives ${shift} day${shift === 1 ? "" : "s"} later`}>+{shift}</sup>}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">{code}</p>
    </div>
  );
}

/** Departure and arrival times with the route line between them; airline and date on the side. */
function JourneyLine({ journey }: { journey: Journey }) {
  const first = journey.legs[0];
  const last = journey.legs.at(-1);
  if (!first || !last) return null;
  const stops = journey.legs.slice(0, -1);
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-xs text-muted-foreground sm:hidden">
        <span className="font-bold text-foreground">{airlines(journey)}</span> · {dayLabel(first.departsAt)}
      </p>
      <div className="grid grid-cols-[3.5rem_1fr_3.5rem] items-center gap-3 sm:grid-cols-[8rem_3.5rem_1fr_3.5rem]">
        <div className="hidden min-w-0 sm:block">
          <p className="truncate text-sm font-bold" title={airlines(journey)}>{airlines(journey)}</p>
          <p className="text-xs text-muted-foreground">{dayLabel(first.departsAt)}</p>
        </div>
        <Time value={first.departsAt} code={first.origin} />
        <div className="text-center text-xs text-muted-foreground">
          <p className={cn(stops.length === 0 && "font-bold text-positive-foreground")}>{stopsLabel(journey)}</p>
          <div className="relative my-1.5 h-0.5 rounded-full bg-border">
            {stops.map((leg, index) => (
              <span key={leg.destination + index} className="absolute top-1/2 size-2 -translate-1/2 rounded-full bg-warning-foreground"
                style={{ left: `${((index + 1) / (stops.length + 1)) * 100}%` }} />
            ))}
          </div>
          <p>{formatDuration(journey.durationMinutes)}</p>
        </div>
        <Time value={last.arrivesAt} code={last.destination} shift={differenceInCalendarDays(day(last.arrivesAt), day(first.departsAt))} end />
      </div>
    </div>
  );
}

function BudgetPill({ session, offer }: { session: Session; offer: Offer }) {
  const budget = session.trip.flightBudgetUsd;
  if (!budget) return null;
  const difference = offer.totalUsd - budget;
  return (
    <span className={cn("inline-flex w-fit items-center rounded-full px-2.5 py-0.5 text-xs font-bold",
      difference > 0 ? "bg-warning text-warning-foreground" : "bg-positive text-positive-foreground")}>
      {difference > 0
        ? `${formatAmount(difference)} over budget (+${Math.round((difference / budget) * 100)}%)`
        : difference === 0 ? "On budget" : `${formatAmount(difference)} under budget`}
    </span>
  );
}

function ChooseButton({ selected, disabled, onClick, small, className }: {
  selected: boolean; disabled: boolean; onClick: () => void; small?: boolean; className?: string;
}) {
  return (
    <Button size={small ? "sm" : "default"} variant={selected ? "secondary" : small ? "outline" : "default"} className={className}
      disabled={disabled} aria-pressed={selected} onClick={onClick}>
      {selected ? <><CheckIcon data-icon="inline-start" />Selected</> : "Choose"}
    </Button>
  );
}

/** Flight numbers per leg, plus the link to confirm the price with the seller. */
function OfferLinks({ offer }: { offer: Offer }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-2 text-sm">
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        <button type="button" className="flex items-center gap-1 text-sea-deep hover:underline dark:text-lagoon" aria-expanded={open} onClick={() => setOpen(!open)}>
          Flight details <ChevronDownIcon className={cn("size-3.5 transition-transform", open && "rotate-180")} />
        </button>
        <a className="text-sea-deep hover:underline dark:text-lagoon" href={offer.bookingUrl} target="_blank" rel="noopener noreferrer">Check current price on Google Flights ↗</a>
      </div>
      {open && (
        <ul className="flex flex-col gap-1.5 text-xs text-muted-foreground">
          {[...offer.outbound.legs, ...offer.inbound.legs].map((leg, index) => (
            <li key={index}>
              <span className="font-bold text-foreground">{leg.flightNumber}</span> · {leg.airline} · {leg.origin} {hhmm(leg.departsAt)} → {leg.destination} {hhmm(leg.arrivesAt)} · {cabinLabel(leg.cabin)}
            </li>
          ))}
          <li>Checked {new Date(offer.retrievedAt).toLocaleString("en-US")}. Baggage and fare rules are confirmed by the seller.</li>
        </ul>
      )}
    </div>
  );
}

/** The planner's pick: itinerary on the left, price and the button on the right. */
function PickCard({ group, session, disabled, onSelect }: ResultsProps & { group: CategoryGroup }) {
  const { offer, recommendation } = group;
  const selected = session.selectedOfferId === offer.id;
  return (
    <article className={cn("grid gap-4 rounded-2xl border-2 bg-card p-4 sm:grid-cols-[1fr_auto] sm:gap-x-8 sm:p-5",
      selected ? "border-sea dark:border-lagoon" : "border-border", "border-l-8", CATEGORY[group.category].edge)}>
      <div className="flex min-w-0 flex-col gap-4">
        <JourneyLine journey={offer.outbound} />
        <JourneyLine journey={offer.inbound} />
      </div>
      <div className="flex flex-col gap-2 border-t pt-4 sm:w-48 sm:items-end sm:border-t-0 sm:pt-0 sm:text-right">
        <p className="font-heading text-3xl leading-none font-extrabold tabular-nums">{formatAmount(offer.totalUsd)}</p>
        <p className="text-xs text-muted-foreground">Round trip · {travelersLabel(offer)} · {cabinLabel(offer.cabin)}</p>
        <BudgetPill session={session} offer={offer} />
        {recommendation.carryOn === "likely" && (
          <p className="flex items-center gap-1 text-xs text-muted-foreground"><LuggageIcon aria-hidden className="size-3.5 shrink-0" />Carry-on likely, not confirmed</p>
        )}
        <ChooseButton className="mt-auto w-full" selected={selected} disabled={disabled} onClick={() => onSelect(offer.id)} />
      </div>
      <div className="border-t pt-3 sm:col-span-2"><OfferLinks offer={offer} /></div>
    </article>
  );
}

/** "Show 3 more budget flights": the category's other fares, opened in place. */
function MoreInCategory({ group, session, disabled, onSelect }: ResultsProps & { group: CategoryGroup }) {
  // Start open when the saved choice is one of these, so it's never hidden.
  const [open, setOpen] = useState(() => group.more.some((offer) => offer.id === session.selectedOfferId));
  if (!group.more.length) return null;
  const name = CATEGORY[group.category].label.toLowerCase();
  const count = group.more.length;
  return (
    <div className="flex flex-col gap-3">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
        className="flex w-fit items-center gap-1.5 text-left text-sm font-bold text-sea-deep hover:underline dark:text-lagoon">
        <ChevronDownIcon className={cn("size-4 shrink-0 transition-transform", open && "rotate-180")} />
        <span>
          {open ? `Hide other ${name} flights` : `Show ${count} more ${name} flight${count === 1 ? "" : "s"}`}
          {!open && <span className="font-normal whitespace-nowrap text-muted-foreground"> · from {formatAmount(group.more[0].totalUsd)}</span>}
        </span>
      </button>
      {open && (
        <ul className="flex flex-col divide-y overflow-hidden rounded-2xl border bg-card">
          {group.more.map((offer) => {
            const selected = session.selectedOfferId === offer.id;
            return (
              <li key={offer.id} className={cn("grid gap-3 p-4 sm:grid-cols-[1fr_auto] sm:gap-x-8", selected && "bg-accent ring-2 ring-sea ring-inset dark:ring-lagoon")}>
                <div className="flex min-w-0 flex-col gap-3">
                  <JourneyLine journey={offer.outbound} />
                  <JourneyLine journey={offer.inbound} />
                  <OfferLinks offer={offer} />
                </div>
                <div className="flex flex-wrap items-center gap-2 sm:w-48 sm:flex-col sm:items-end sm:text-right">
                  <p className="font-heading text-xl font-extrabold tabular-nums">{formatAmount(offer.totalUsd)}</p>
                  <span className="text-xs text-muted-foreground">{cabinLabel(offer.cabin)}</span>
                  <BudgetPill session={session} offer={offer} />
                  <ChooseButton small className="ml-auto sm:ml-0 sm:w-full" selected={selected} disabled={disabled} onClick={() => onSelect(offer.id)} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function CategoryTag({ category }: { category: Category }) {
  const { label, Icon, tag } = CATEGORY[category];
  return (
    <h3 className={cn("inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full px-3 py-1 font-heading text-sm font-extrabold", tag)}>
      <Icon aria-hidden className="size-4" />{label}
    </h3>
  );
}

function RecommendationNote({ recommendation }: { recommendation: Recommendation }) {
  return (
    <p className="text-sm text-muted-foreground">
      {recommendation.rationale}
      {recommendation.upgradeNote && <> {recommendation.upgradeNote}</>}
    </p>
  );
}

/** One section per category: the planner's pick, then the category's other flights on demand. */
export function FlightResults(props: ResultsProps) {
  const groups = groupByCategory(props.session);
  if (!groups.length) return null;
  return (
    <section aria-label="Flight recommendations" className="flex flex-col gap-8">
      {groups.map((group) => (
        <section key={group.category} aria-label={`${CATEGORY[group.category].label} flights`} className="flex flex-col gap-3">
          <header className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <CategoryTag category={group.category} />
            <RecommendationNote recommendation={group.recommendation} />
          </header>
          <PickCard {...props} group={group} />
          <MoreInCategory key={`${group.category}:${props.session.searchKey}`} {...props} group={group} />
        </section>
      ))}
      <p className="text-xs text-muted-foreground">Quotes from Google Flights. Selecting a flight saves your preference; booking happens with the seller.</p>
    </section>
  );
}
