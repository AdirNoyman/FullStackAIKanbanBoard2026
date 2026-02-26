def test_board_seeded_on_first_login(seeded_client):
    res = seeded_client.get("/api/board")
    assert res.status_code == 200
    board = res.json()
    assert len(board) == 5
    titles = [col["title"] for col in board]
    assert "Backlog" in titles
    assert "Done" in titles
    total_cards = sum(len(col["cards"]) for col in board)
    assert total_cards == 10


def test_board_requires_auth(client):
    res = client.get("/api/board")
    assert res.status_code in (401, 403)


def test_rename_column(seeded_client):
    board = seeded_client.get("/api/board").json()
    col_id = board[0]["id"]
    res = seeded_client.patch(f"/api/columns/{col_id}", json={"title": "New Name"})
    assert res.status_code == 200
    assert res.json()["title"] == "New Name"


def test_create_card(seeded_client):
    board = seeded_client.get("/api/board").json()
    col_id = board[0]["id"]
    res = seeded_client.post("/api/cards", json={"column_id": col_id, "title": "Test Card", "priority": "high"})
    assert res.status_code == 201
    card = res.json()
    assert card["title"] == "Test Card"
    assert card["priority"] == "high"
    assert card["column_id"] == col_id


def test_update_card(seeded_client):
    board = seeded_client.get("/api/board").json()
    card_id = board[0]["cards"][0]["id"]
    res = seeded_client.patch(f"/api/cards/{card_id}", json={"title": "Updated", "priority": "low", "color": "yellow"})
    assert res.status_code == 200
    assert res.json()["title"] == "Updated"
    assert res.json()["color"] == "yellow"


def test_delete_card(seeded_client):
    board = seeded_client.get("/api/board").json()
    col_id = board[1]["id"]
    create_res = seeded_client.post("/api/cards", json={"column_id": col_id, "title": "To Delete"})
    card_id = create_res.json()["id"]
    del_res = seeded_client.delete(f"/api/cards/{card_id}")
    assert del_res.status_code == 204


def test_reorder_card(seeded_client):
    board = seeded_client.get("/api/board").json()
    card_id = board[0]["cards"][0]["id"]
    target_col_id = board[1]["id"]
    res = seeded_client.post("/api/cards/reorder", json={
        "card_id": card_id,
        "new_column_id": target_col_id,
        "new_position": 0,
    })
    assert res.status_code == 200

    updated = seeded_client.get("/api/board").json()
    target_col_cards = next(c for c in updated if c["id"] == target_col_id)["cards"]
    assert any(c["id"] == card_id for c in target_col_cards)
