"""Local-only Phoenix tracing: the full, unredacted planning data of each turn.

PostHog telemetry deliberately drops content. This is its local debugging counterpart: what
the AI was given and returned (LangChain spans come from the OpenInference instrumentor), every
Google Flights request Fli made, which rows were kept or dropped and why, and which offers each
category picked. It holds user messages, so it only runs with ``PHOENIX_TRACING=true``,
``ENVIRONMENT=development``, and never on Vercel. Recording never raises into the workflow.
"""

import atexit
import json
import logging
import os
from collections.abc import Iterator
from contextlib import AbstractContextManager, ExitStack, contextmanager, nullcontext, suppress
from contextvars import ContextVar
from typing import Any, Literal

from pydantic_core import to_jsonable_python

from travel_aid.planning.models import Journey, Offer
from travel_aid.settings import get_settings

logger = logging.getLogger(__name__)
Kind = Literal["CHAIN", "TOOL", "LLM", "RETRIEVER", "AGENT"]
_tracer: Any = None
_configured = False
# Innermost span opened here, with the LangChain run span that was active when it opened.
# LangChain spans never become the current OTel span, so nesting is resolved by hand.
_open: ContextVar[tuple[Any, Any] | None] = ContextVar("debug_trace_span", default=None)


def enabled() -> bool:
    settings = get_settings()
    return (
        settings.phoenix_tracing
        and settings.environment == "development"
        and not os.getenv("VERCEL")
    )


def setup() -> None:
    """Export spans to a local Phoenix collector; idempotent and a no-op unless enabled."""
    global _tracer, _configured
    if _configured or not enabled():
        return
    _configured = True
    settings = get_settings()
    try:
        from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter
        from opentelemetry.sdk.resources import Resource
        from opentelemetry.sdk.trace import TracerProvider
        from opentelemetry.sdk.trace.export import BatchSpanProcessor

        provider = TracerProvider(
            resource=Resource.create(
                {
                    "service.name": "travel-aid-api",
                    "openinference.project.name": settings.phoenix_project,
                }
            )
        )
        provider.add_span_processor(
            BatchSpanProcessor(OTLPSpanExporter(endpoint=settings.phoenix_collector_endpoint))
        )
        # Flush pending spans when the dev server reloads or a script exits.
        atexit.register(provider.shutdown)
        _tracer = provider.get_tracer("travel_aid")
    except Exception:
        logger.warning("Phoenix tracing could not start", exc_info=True)
        return
    try:
        from openinference.instrumentation.langchain import LangChainInstrumentor

        LangChainInstrumentor().instrument(tracer_provider=provider)
    except ImportError:
        logger.warning("Install dev dependencies (uv sync) to trace LangChain model calls")
    logger.info("Phoenix tracing on: %s", settings.phoenix_collector_endpoint)


def dumps(value: Any) -> str:
    return json.dumps(to_jsonable_python(value, fallback=repr), ensure_ascii=False)


class Step:
    """Handle for an open span; every method is a no-op when tracing is off."""

    def __init__(self, span: Any = None):
        self.span = span

    @property
    def active(self) -> bool:
        """Whether detail is recorded; skip building expensive debug payloads otherwise."""
        return self.span is not None

    def output(self, value: Any) -> None:
        self._set({"output.value": dumps(value), "output.mime_type": "application/json"})

    def metadata(self, **values: Any) -> None:
        self._set({"metadata": dumps(values)})

    def failed(self, error: BaseException) -> None:
        if self.span is None:
            return
        try:
            from opentelemetry.trace import Status, StatusCode

            self.span.record_exception(error)
            self.span.set_status(Status(StatusCode.ERROR, f"{type(error).__name__}: {error}"))
        except Exception:
            pass

    def _set(self, attributes: dict[str, Any]) -> None:
        if self.span is None:
            return
        with suppress(Exception):
            self.span.set_attributes(attributes)


def _langchain_span() -> Any:
    try:
        from openinference.instrumentation.langchain import get_current_span

        return get_current_span()
    except Exception:
        return None


def _parent(node: Any) -> Any:
    """Our innermost span opened inside this same LangGraph node, else the node, else current."""
    from opentelemetry import trace

    mine = _open.get()
    if mine is not None and (node is None or mine[1] is node):
        return trace.set_span_in_context(mine[0])
    if node is not None:
        return trace.set_span_in_context(node)
    return None


@contextmanager
def span(
    name: str,
    *,
    kind: Kind = "CHAIN",
    input: Any = None,
    session_id: str | None = None,
    **metadata: Any,
) -> Iterator[Step]:
    """Open a span nested where the work happens; exceptions are recorded and re-raised."""
    if _tracer is None:
        yield Step()
        return
    with ExitStack() as stack:
        current = None
        node = _langchain_span()
        try:
            attributes: dict[str, Any] = {"openinference.span.kind": kind}
            if input is not None:
                attributes |= {"input.value": dumps(input), "input.mime_type": "application/json"}
            if metadata:
                attributes["metadata"] = dumps(metadata)
            if session_id:
                attributes["session.id"] = session_id
                stack.enter_context(_session(session_id))
            current = stack.enter_context(
                _tracer.start_as_current_span(name, context=_parent(node), attributes=attributes)
            )
        except Exception:
            logger.warning("Trace span %s dropped", name, exc_info=True)
        if current is None:
            yield Step()
            return
        token = _open.set((current, node))
        try:
            yield Step(current)
        finally:
            _open.reset(token)


def _session(session_id: str) -> AbstractContextManager[Any]:
    """Tag LangChain spans with the session too, so Phoenix groups the whole journey."""
    try:
        from openinference.instrumentation import using_session

        return using_session(session_id)
    except ImportError:
        return nullcontext()


def record(name: str, *, input: Any = None, output: Any = None, **metadata: Any) -> None:
    """A decision point: one instant span with what went in and what came out."""
    with span(name, input=input, **metadata) as step:
        if output is not None:
            step.output(output)


def leg_text(journey: Journey) -> str:
    """'SDQ 10:00 → MIA 12:10 (AA 1234) · MIA 13:30 → JFK 16:40 (AA 567)'."""
    return " · ".join(
        f"{leg.origin} {leg.departsAt[11:16]} → {leg.destination} {leg.arrivesAt[11:16]} "
        f"({leg.airlineCode} {leg.flightNumber})"
        for leg in journey.legs
    )


def brief(offer: Offer, reason: str | None = None) -> dict[str, Any]:
    """A readable one-glance summary of an application offer."""
    summary: dict[str, Any] = {
        "id": offer.id,
        "totalUsd": offer.totalUsd,
        "cabin": offer.cabin,
        "stops": sum(len(j.legs) - 1 for j in (offer.outbound, offer.inbound)),
        "hours": round((offer.outbound.durationMinutes + offer.inbound.durationMinutes) / 60, 1),
        "outbound": f"{offer.outbound.legs[0].departsAt[:10]} {leg_text(offer.outbound)}",
        "inbound": f"{offer.inbound.legs[0].departsAt[:10]} {leg_text(offer.inbound)}",
    }
    if reason:
        summary["reason"] = reason
    return summary


def provider_row(pair: Any) -> dict[str, Any]:
    """Summarize a raw Fli round-trip pair before it becomes an application offer."""
    try:
        directions = [
            " · ".join(
                f"{leg.departure_airport.name} {leg.departure_datetime:%Y-%m-%d %H:%M} → "
                f"{leg.arrival_airport.name} {leg.arrival_datetime:%H:%M} "
                f"({leg.airline.name.lstrip('_')} {leg.flight_number})"
                for leg in result.legs
            )
            for result in pair
        ]
        return {
            "price": pair[0].price,
            "currency": pair[0].currency,
            "selfTransfer": any(result.self_transfer for result in pair),
            "outbound": directions[0] if directions else None,
            "inbound": directions[1] if len(directions) > 1 else None,
        }
    except Exception:
        return {"unreadable": repr(pair)[:500]}
