"""Auth flow integration tests."""

from app.core.security import decode_token, hash_pin, verify_pin


def test_hash_and_verify_pin():
    hashed = hash_pin("1234")
    assert hashed != "1234"
    assert verify_pin("1234", hashed)
    assert not verify_pin("9999", hashed)
    assert not verify_pin("1234", "not-a-hash")


def test_login_refresh_me(api):
    client, _db, headers = api
    tokens = client.post(
        "/v1/auth/login", json={"phone": "9999999999", "pin": "1234"}
    ).json()
    assert tokens["token_type"] == "bearer"
    assert decode_token(tokens["access_token"]).business_id is not None
    assert decode_token(tokens["refresh_token"], "refresh").token_type == "refresh"

    refreshed = client.post(
        "/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]}
    )
    assert refreshed.status_code == 200
    assert refreshed.json()["access_token"]

    me = client.get("/v1/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["role"] == "owner"
    assert me.json()["phone"] == "9999999999"


def test_login_rejects_wrong_pin_and_missing_token(api):
    client, _db, _headers = api
    bad = client.post("/v1/auth/login", json={"phone": "9999999999", "pin": "0000"})
    assert bad.status_code == 401
    missing = client.get("/v1/auth/me")
    assert missing.status_code == 401
    assert client.get("/v1/pending").status_code == 401


def test_access_token_cannot_be_used_as_refresh(api):
    client, _db, headers = api
    token = headers["Authorization"].split(" ", 1)[1]
    res = client.post("/v1/auth/refresh", json={"refresh_token": token})
    assert res.status_code == 401
