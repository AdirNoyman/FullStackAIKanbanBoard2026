from unittest.mock import patch, MagicMock


def make_mock_response(content: str):
    msg = MagicMock()
    msg.content = content
    choice = MagicMock()
    choice.message = msg
    resp = MagicMock()
    resp.choices = [choice]
    return resp


def test_ai_chat_no_action(seeded_client):
    mock_resp = make_mock_response('{"response": "I can help you with that.", "action": null}')
    with patch("ai.get_client") as mock_client:
        mock_client.return_value.chat.completions.create.return_value = mock_resp
        res = seeded_client.post("/api/ai/chat", json={"message": "Hello", "history": []})
    assert res.status_code == 200
    data = res.json()
    assert data["response"] == "I can help you with that."
    assert data["action"] is None
    assert data["changed_card_ids"] == []


def test_ai_chat_create_card(seeded_client):
    board = seeded_client.get("/api/board").json()
    col_id = board[0]["id"]

    mock_resp = make_mock_response(
        f'{{"response": "Created a card.", "action": {{"operation": "create_card", "column_id": {col_id}, "title": "AI Card", "priority": "high", "color": null}}}}'
    )
    with patch("ai.get_client") as mock_client:
        mock_client.return_value.chat.completions.create.return_value = mock_resp
        res = seeded_client.post("/api/ai/chat", json={"message": "Add a card", "history": []})

    assert res.status_code == 200
    data = res.json()
    assert len(data["changed_card_ids"]) == 1

    board2 = seeded_client.get("/api/board").json()
    col_cards = next(c for c in board2 if c["id"] == col_id)["cards"]
    assert any(c["title"] == "AI Card" for c in col_cards)


def test_ai_chat_move_card(seeded_client):
    board = seeded_client.get("/api/board").json()
    card_id = board[0]["cards"][0]["id"]
    target_col_id = board[1]["id"]

    mock_resp = make_mock_response(
        f'{{"response": "Moved card.", "action": {{"operation": "move_card", "card_id": {card_id}, "column_id": {target_col_id}}}}}'
    )
    with patch("ai.get_client") as mock_client:
        mock_client.return_value.chat.completions.create.return_value = mock_resp
        res = seeded_client.post("/api/ai/chat", json={"message": "Move it", "history": []})

    assert res.status_code == 200
    assert card_id in res.json()["changed_card_ids"]


def test_ai_chat_edit_card(seeded_client):
    board = seeded_client.get("/api/board").json()
    card_id = board[0]["cards"][0]["id"]

    mock_resp = make_mock_response(
        f'{{"response": "Edited card.", "action": {{"operation": "edit_card", "card_id": {card_id}, "title": "Updated by AI", "priority": "low"}}}}'
    )
    with patch("ai.get_client") as mock_client:
        mock_client.return_value.chat.completions.create.return_value = mock_resp
        res = seeded_client.post("/api/ai/chat", json={"message": "Edit it", "history": []})

    assert res.status_code == 200
    assert card_id in res.json()["changed_card_ids"]
