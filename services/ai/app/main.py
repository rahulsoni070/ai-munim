"""The Python AI service. Express is the only one who calls it.

    POST /v1/parse-sale   a typed sale -> items (Express checks the prices)
    POST /v1/chat         a question   -> answer, cards, and proposals (Express asks for approval)

Start it:  cd services/ai && uvicorn app.main:app --reload --port 8000
"""
from typing import Annotated, Literal

from fastapi import BackgroundTasks, Depends, FastAPI
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from . import agent, parse_sale, tracing
from .auth import User, current_user
from .llm import ModelDown, Usage
from .settings import check_ready, get_settings

check_ready()
app = FastAPI(title="AI Munim, AI service", docs_url=None, redoc_url=None, openapi_url=None)
LoggedIn = Annotated[User, Depends(current_user)]


class SaleText(BaseModel):
    text: str = Field(min_length=1, max_length=500)
    products: list[str] = Field(default=[], max_length=2000)


class Turn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=1000)


class Question(BaseModel):
    message: str = Field(min_length=1, max_length=500)
    history: list[Turn] = Field(default=[], max_length=8)


@app.exception_handler(ModelDown)
def model_down(request, error):
    return JSONResponse({"error": str(error)}, status_code=503)


@app.get("/health")
def health():
    return {"ok": True}


# These are normal `def`, not `async def`: FastAPI then runs each one in its own thread,
# so one slow AI answer does not block the others.
@app.post("/v1/parse-sale")
def parse(body: SaleText, user: LoggedIn, later: BackgroundTasks):
    usage = Usage()
    with tracing.step("parse-sale", "chain", input=body.text, metadata={"shop_id": user.shop_id}):
        parsed = parse_sale.parse_sale(body.text, body.products, usage)
    later.add_task(tracing.send_now)
    return {"parsed": parsed, "engine": engine(), "usage": usage.calls}


@app.post("/v1/chat")
def chat(body: Question, user: LoggedIn, later: BackgroundTasks):
    usage = Usage()
    answer = agent.chat(user, body.message, [turn.model_dump() for turn in body.history], usage)
    later.add_task(tracing.send_now)
    return {**answer, "engine": engine(), "usage": usage.calls}


def engine() -> str:
    return f"{get_settings().llm_model} (Python agent)"
