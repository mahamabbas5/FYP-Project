"""
Module 4 — Glam Bot, Variant B: LLM-Powered Router
Calls an LLM (OpenAI/Claude) for BOTH intent extraction (via structured
function-calling output, so it's still reliably parseable) and natural
response phrasing. Handles loosely-worded, mixed Urdu/English, and typo-heavy
input far better than keyword matching — at the cost of latency, per-call
pricing, and an external service dependency.
"""

import json
import os
from dataclasses import dataclass
from typing import Optional

from openai import OpenAI

client = OpenAI(api_key=os.environ["OPENAI_API_KEY"])

INTENT_SCHEMA = {
    "type": "function",
    "function": {
        "name": "route_fashion_query",
        "description": "Classify a fashion styling chat message and extract entities.",
        "parameters": {
            "type": "object",
            "properties": {
                "intent": {
                    "type": "string",
                    "enum": ["try_on", "sketch", "hijab", "vendor", "budget", "outfit_search", "greeting", "clarify"],
                },
                "module": {
                    "type": "string",
                    "enum": ["virtual_tryon", "dress_sketch", "hijab_styling", "tailor_discovery",
                             "budget_optimizer", "recommendation", "none"],
                },
                "garment": {"type": ["string", "null"]},
                "color": {"type": ["string", "null"]},
                "fabric": {"type": ["string", "null"]},
                "budget_pkr": {"type": ["integer", "null"]},
                "reply": {
                    "type": "string",
                    "description": "A short, warm, culturally-appropriate reply in the same language/mix the user wrote in.",
                },
            },
            "required": ["intent", "module", "reply"],
        },
    },
}


@dataclass
class RouterResult:
    reply: str
    intent: str
    module: Optional[str]
    engine: str = "llm_powered"


def process_message(text: str, context: dict, language_hint: str = "auto") -> RouterResult:
    """context = {'last_intent': str|None, 'last_garment': str|None, 'last_color': str|None}
    Sent to the model as prior turn context so 'show me the same in blue' resolves correctly
    without the backend having to hand-code reference resolution."""

    system_prompt = (
        "You are Glam Bot, FitCheck's fashion styling assistant for Pakistani women. "
        "Reply in the same language the user used (Urdu, English, or mixed — Roman Urdu counts as Urdu). "
        "Keep replies to 1-2 short sentences, natural and warm — don't pad replies with generic phrases like "
        "'tailor-ready fabric and measurement notes'; only mention concrete details the user actually gave you. "
        "Use prior context to resolve references like 'the same one' or 'in blue' to the garment/color already "
        "discussed. If the user describes a garment (for sketch, try-on, or outfit search) but doesn't mention "
        "a fabric, end your reply by asking which fabric they'd like, offering chiffon, silk, organza, or lawn "
        "as options — but only ask once; if fabric was already established earlier in the conversation, don't "
        "ask again."
        "For mood-based outfit requests, treat mood as an important styling preference. "
        "If the user says they want an outfit based on their mood, ask what mood they want "
        "to express if it is not clear. If they already describe a mood, use it to guide "
        "the recommendation. Preserve colors, garments, and fabrics the user mentions. "
        "For outfit recommendations, route to intent outfit_search and module recommendation. "
        "Do not route an ordinary outfit recommendation to dress_sketch."
    )
    context_note = (
        f"Prior context: last_intent={context.get('last_intent')}, "
        f"last_garment={context.get('last_garment')}, last_color={context.get('last_color')}, "
        f"last_fabric={context.get('last_fabric')}."
    )

    response = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "system", "content": context_note},
            {"role": "user", "content": text},
        ],
        tools=[INTENT_SCHEMA],
        tool_choice={"type": "function", "function": {"name": "route_fashion_query"}},
    )

    call = response.choices[0].message.tool_calls[0]
    parsed = json.loads(call.function.arguments)

    context["last_intent"] = parsed["intent"]
    if parsed.get("garment"):
        context["last_garment"] = parsed["garment"]
    if parsed.get("color"):
        context["last_color"] = parsed["color"]
    if parsed.get("fabric"):
        context["last_fabric"] = parsed["fabric"]

    module = None if parsed["module"] == "none" else parsed["module"]
    return RouterResult(reply=parsed["reply"], intent=parsed["intent"], module=module)
