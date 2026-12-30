import time

import jwt
import pytest
from conftest import calls, says
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)
SECRET = "test-secret-test-secret-test-secret!"


@pytest.fixture
def ask(shops):
    def send(message, shop="ramesh"):
        token = jwt.encode({"sub": "u1", "shopId": shops[shop], "role": "owner", "aud": "munim-ai", "exp": time.time() + 60}, SECRET, "HS256")
        res = client.post("/v1/chat", json={"message": message}, headers={"authorization": f"Bearer {token}"})
        assert res.status_code == 200, res.text
        return res.json()

    return send


SALES = "SELECT SUM(total_rupees) AS sales_rupees FROM sales"


def test_only_express_can_call(shops):
    assert client.post("/v1/chat", json={"message": "hi"}).status_code == 401
    wrong = jwt.encode({"sub": "u", "shopId": shops["ramesh"], "role": "owner", "aud": "munim-ai", "exp": time.time() + 60}, "x" * 40, "HS256")
    assert client.post("/v1/chat", json={"message": "hi"}, headers={"authorization": f"Bearer {wrong}"}).status_code == 401


def test_looks_first_then_answers(ask, model):
    model.will(calls("run_sql", sql=SALES, title="Total bikri"), says("Aapne ₹28 ka maal becha."))
    answer = ask("total kitna becha?")
    assert answer["reply"] == "Aapne ₹28 ka maal becha."
    assert answer["cards"][0]["text"] == "Total bikri: ₹28"
    assert answer["trail"] == [{"tool": "run_sql", "ok": True}]
    assert len(answer["usage"]) == 2
    # Gemini's hidden signature must travel back with the next request.
    assert model.requests[1]["messages"][2]["tool_calls"][0]["extra_content"]["google"]["thought_signature"] == "keep-me"


def test_a_refused_query_is_fixed_in_the_loop(ask, model):
    model.will(calls("run_sql", sql="DELETE FROM sales", title="x"), calls("run_sql", sql="SELECT wrong FROM sales", title="x"),
               calls("run_sql", sql=SALES, title="Bikri"), says("₹28"))
    answer = ask("bikri?")
    assert [t["ok"] for t in answer["trail"]] == [False, False, True]
    assert "Refused" in model.requests[1]["messages"][-1]["content"]


def test_a_made_up_number_is_sent_back_then_dropped(ask, model):
    look = calls("run_sql", sql=SALES, title="Bikri")
    model.will(look, says("You sold ₹5,000!"), says("You sold ₹28."))
    assert ask("bikri?")["reply"] == "You sold ₹28."
    model.will(look, says("You sold ₹5,000!"), says("Really, ₹5,000."))
    answer = ask("bikri?")
    assert answer["reply"] == ""  # the wrong sentence is gone, the right table stays
    assert answer["cards"][0]["rows"] == [{"sales_rupees": 28.0}]


def test_another_shop_stays_hidden(ask, model):
    model.will(calls("run_sql", sql="SELECT customer FROM udhaar", title="Udhaar"), says("Mohan"))
    assert ask("kaun?")["cards"][0]["rows"] == [{"customer": "Mohan"}]


def test_gst_needs_a_real_tag(ask, model, shops):
    from app.gst import search_gst
    right = search_gst(shops["ramesh"], "biscuits")[0]
    assert right["percent"] == 5
    model.will(calls("search_gst", goods="biscuits"), says("Biscuits: 5%"), says(f"Biscuits: 5% [GST:{right['id']}]"))
    answer = ask("biscuit pe gst?")
    assert answer["reply"] == "Biscuits: 5%"
    assert answer["cards"][-1]["entries"][0]["source"]["page"] == 81


def test_a_bill_is_only_proposed(ask, model):
    model.will(calls("propose_sale", items=[{"name": "Maggi", "qty": 2}], customer="Mohan", payment="udhaar"), says("Please approve the bill."))
    answer = ask("mohan ko 2 maggi udhaar likho")
    assert answer["proposals"][0]["tool"] == "record_sale"
    assert answer["cards"] == []


def test_it_stops_after_six_rounds(ask, model):
    model.will(*[calls("run_sql", sql=SALES, title="x")] * 5, says("₹28"))
    ask("loop")
    assert len(model.requests) == 6
    assert model.requests[-1]["tool_choice"] == "none"
