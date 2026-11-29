import asyncio
import json
import threading
from collections.abc import Iterator
from datetime import datetime
from typing import Any
from uuid import uuid4

import pytest
from fli.models import Airline, Airport
from fli.models.google_flights.base import FlightLeg, FlightResult, SeatType
from fli.search import SearchFlights
from opentelemetry.sdk.trace import ReadableSpan, TracerProvider
from opentelemetry.sdk.trace.export import SimpleSpanProcessor
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter
from test_planning import offer

from travel_aid import debug_trace
from travel_aid.planning.models import PlanningEvent, Preferences, Session, Trip, TurnRequest
from travel_aid.planning.workflow import run_turn
from travel_aid.providers.fli import search_cabin
from travel_aid.settings import Settings

TRIP = Trip(
    origin="SDQ",
    destination="JFK",
    departureDate="2099-02-10",
    returnDate="2099-02-15",
    travelers=2,
)


def row(price: float, *, self_transfer: bool = False) -> tuple[FlightResult, FlightResult]:
    def result(origin: str, destination: str, day: str) -> FlightResult:
        return FlightResult(
            legs=[
                FlightLeg(
                    airline=Airline.AA,
                    flight_number=str(int(price)),
                    departure_airport=Airport[origin],
                    arrival_airport=Airport[destination],
                    departure_datetime=datetime.fromisoformat(f"{day}T10:00:00"),
                    arrival_datetime=datetime.fromisoformat(f"{day}T14:00:00"),
                    duration=240,
                    cabin=SeatType.ECONOMY,
                )
            ],
            duration=240,
            stops=0,
            price=price,
            currency="USD",
            self_transfer=self_transfer,
        )

    return result("SDQ", "JFK", "2099-02-10"), result("JFK", "SDQ", "2099-02-15")


@pytest.fixture
def spans(monkeypatch: pytest.MonkeyPatch) -> Iterator[InMemorySpanExporter]:
    exporter = InMemorySpanExporter()
    provider = TracerProvider()
    provider.add_span_processor(SimpleSpanProcessor(exporter))
    monkeypatch.setattr(debug_trace, "_tracer", provider.get_tracer("test"))
    monkeypatch.setattr(debug_trace, "enabled", lambda: True)
    yield exporter


def by_name(exporter: InMemorySpanExporter) -> dict[str, ReadableSpan]:
    return {span.name: span for span in exporter.get_finished_spans()}


def output(span: ReadableSpan) -> Any:
    return json.loads(str((span.attributes or {})["output.value"]))


@pytest.mark.parametrize(
    "settings, vercel",
    [
        (Settings(_env_file=None), None),
        (Settings(_env_file=None, phoenix_tracing=True, environment="production"), None),
        (Settings(_env_file=None, phoenix_tracing=True), "1"),
    ],
)
def test_tracing_is_local_development_only(
    monkeypatch: pytest.MonkeyPatch, settings: Settings, vercel: str | None
) -> None:
    monkeypatch.setattr(debug_trace, "get_settings", lambda: settings)
    if vercel:
        monkeypatch.setenv("VERCEL", vercel)
    assert not debug_trace.enabled()


def test_disabled_tracing_is_a_no_op() -> None:
    with debug_trace.span("anything", input={"a": 1}) as step:
        step.output({"b": 2})
        assert not step.active


def test_provider_span_explains_kept_and_rejected_rows(
    monkeypatch: pytest.MonkeyPatch, spans: InMemorySpanExporter
) -> None:
    monkeypatch.setattr(SearchFlights, "build_flight_booking_url", lambda *a, **k: "https://e.test")
    monkeypatch.setattr(
        SearchFlights,
        "search",
        lambda self, filters, **kwargs: [row(700), row(500, self_transfer=True)],
    )
    offers = search_cabin(
        TRIP,
        {"origin": ["SDQ"], "destination": ["JFK"]},
        Preferences(),
        "economy",
        threading.Event(),
        float("inf"),
    )
    assert [o.totalUsd for o in offers] == [700]
    found = by_name(spans)
    cabin = found["google flights: economy"]
    request = found["google flights request: cheapest"]
    assert request.parent is not None and request.parent.span_id == cabin.context.span_id
    assert output(request)["rowCount"] == 2
    result = output(cabin)
    assert [o["totalUsd"] for o in result["kept"]] == [700]
    assert {r["reason"] for r in result["rejected"]} == {"self_transfer"}


def test_turn_records_validation_cache_and_picks(
    monkeypatch: pytest.MonkeyPatch, spans: InMemorySpanExporter
) -> None:
    monkeypatch.setattr(
        "travel_aid.planning.workflow.search_cabin", lambda *args: [offer("e", 700)]
    )

    async def noop(value: Session | PlanningEvent) -> None:
        pass

    session = Session(trip=TRIP)
    command = TurnRequest(requestId=uuid4(), expectedRevision=0, patch={"travelers": 2})
    asyncio.run(run_turn(session, command, threading.Event(), noop, noop))
    found = by_name(spans)
    assert output(found["validate: accepted"])["searchAirports"] == {
        "origin": ["SDQ"],
        "destination": ["JFK"],
    }
    assert output(found["search: cache decision"])["cached"] is False
    assert [p["id"] for p in output(found["recommend: budget"])["picks"]] == ["e"]
