"use client";

import { useState } from "react";
import { ArrowUpIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupTextarea } from "@/components/ui/input-group";
import { cn } from "@/lib/utils";
import { SAMPLE_FLIGHT_SESSION } from "../sample-flight-session";
import { FlightResults } from "./flight-results";

/** The flight chat after a finished search, filled with sample data, without the API. */
export function FlightResultsPreview() {
  const [session, setSession] = useState(SAMPLE_FLIGHT_SESSION);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 sm:px-6">
      <div className="flex flex-1 flex-col gap-4 py-8 sm:py-12">
        <div className="space-y-2">
          <h2 className="font-heading text-2xl font-extrabold tracking-tight">Find your flight</h2>
          <p className="max-w-prose text-muted-foreground">Tell me where you’re flying from and to (a city, region or airport), your dates and number of adults. You can add a flight budget or refine your preferences as we go.</p>
          <p className="text-xs text-muted-foreground">Sample data: airlines, times and prices are made up.</p>
        </div>
        {session.messages.map((message) => (
          <p key={message.id} className={cn("max-w-[56ch] rounded-2xl px-4 py-2.5 whitespace-pre-wrap", message.role === "user" ? "self-end rounded-br-md bg-primary text-primary-foreground" : "self-start rounded-bl-md bg-secondary text-secondary-foreground")}>
            {message.text}
          </p>
        ))}
        <FlightResults session={session} disabled={false} onSelect={(offerId) => setSession({ ...session, selectedOfferId: offerId })} />
        <div className="flex gap-2">
          <Button variant="outline" size="sm">More options</Button>
          <Button variant="outline" size="sm">Refresh flights</Button>
        </div>
      </div>
      <form className="sticky bottom-0 flex flex-col gap-2 bg-background pt-2 pb-4 sm:pb-6" onSubmit={(event) => event.preventDefault()}>
        <InputGroup className="rounded-2xl border-2 border-foreground/85 bg-card dark:bg-card">
          <InputGroupTextarea aria-label="Message" placeholder="Describe your flight…" className="max-h-48 min-h-14 text-base" />
          <InputGroupAddon align="block-end" className="justify-end">
            <Button type="submit" size="sm" disabled className="rounded-full bg-hibiscus px-4 font-heading font-extrabold text-white hover:bg-hibiscus/85">
              Send <ArrowUpIcon data-icon="inline-end" />
            </Button>
          </InputGroupAddon>
        </InputGroup>
      </form>
    </div>
  );
}
