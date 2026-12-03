import json
from pathlib import Path
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

PACK_PATH = (
    Path(__file__).resolve().parents[2]
    / "src"
    / "data"
    / "decks"
    / "numeriqueResponsable.json"
)
PACK = json.loads(PACK_PATH.read_text(encoding="utf-8"))


def test_health_endpoint():
    res = client.get("/api/health")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "ok"
    assert data["backend"] == "FastAPI"
    assert "Scikit-learn" in data["ai_engine"]


def test_jwt_register_login_and_profile_persistence():
    import uuid

    uname = f"joueur_{uuid.uuid4().hex[:6]}"
    reg = client.post(
        "/api/auth/register",
        json={
            "username": uname,
            "email": f"{uname}@nuitinfo.fr",
            "password": "secret-password-123",
        },
    )
    assert reg.status_code == 201
    token = reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["username"] == uname

    sync = client.put(
        f"/api/profile/{PACK['id']}",
        headers=headers,
        json={
            "pack_id": PACK["id"],
            "tokens": 165,
            "total_earned": 165,
            "total_staked": 25,
            "pity_counter": 2,
            "draw_count": 3,
            "preferred_level": "auto",
            "avatar_id": "stratege",
            "mastery": {"Accessibilité": {"category": "Accessibilité", "mastery": 0.61, "exposures": 2}},
            "flipped_card_ids": ["nr-contrast"],
            "collected_card_ids": ["nr-contrast"],
            "claimed_synergies": [],
        },
    )
    assert sync.status_code == 200

    loaded = client.get(f"/api/profile/{PACK['id']}", headers=headers)
    assert loaded.status_code == 200
    assert loaded.json()["tokens"] == 165
    assert loaded.json()["avatar_id"] == "stratege"


def test_sklearn_deal_bluff_and_forge():
    deal = client.post(
        "/api/ai/deal",
        json={
            "pack_id": PACK["id"],
            "cards": PACK["cards"],
            "mastery": {"Accessibilité": {"mastery": 0.25, "exposures": 0}},
            "flipped_card_ids": [],
            "collected_card_ids": [],
            "pity_counter": 5,
            "avatar_id": "croupier",
            "random_mode": False,
            "hand_size": 3,
        },
    )
    assert deal.status_code == 200
    payload = deal.json()
    assert payload["engine"] == "python-scikit-learn"
    assert payload["pity_triggered"] is True
    assert len(payload["hand"]) == 3
    assert payload["hand"][0]["rarity"] in ("epique", "legendaire")

    bluff = client.post(
        "/api/ai/bluff",
        json={
            "pack_id": PACK["id"],
            "card": PACK["cards"][0],
            "stake": 20,
            "guessed_true": PACK["cards"][0]["bluff"]["isTrue"],
            "current_mastery": 0.25,
        },
    )
    assert bluff.status_code == 200
    assert bluff.json()["is_correct"] is True
    assert bluff.json()["next_mastery"] > 0.25

    forge = client.post(
        "/api/ai/forge-card",
        json={
            "pack_id": PACK["id"],
            "pack_name": PACK["name"],
            "pack_description": PACK["description"],
            "cards": PACK["cards"],
            "mastery": {"Accessibilité": {"mastery": 0.2}},
        },
    )
    assert forge.status_code == 200
    assert forge.json()["card"]["isAiGenerated"] is True

    chat = client.post(
        "/api/ai/chat",
        json={
            "message": "Explique mes récompenses et la roulette",
            "pack_id": PACK["id"],
            "pack_name": PACK["name"],
            "cards": PACK["cards"],
            "mastery": {"Accessibilité": {"mastery": 0.3}},
            "tokens": 120,
            "xp": 250,
            "level": 2,
            "badges_count": 2,
            "language": "fr",
        },
    )
    assert chat.status_code == 200
    assert "reply" in chat.json()
    assert chat.json()["suggested_tab"] in ("profile", "roulette", "cards", "leaderboard", "assistant")

    lb = client.get("/api/leaderboard")
    assert lb.status_code == 200
    assert len(lb.json()["entries"]) >= 5
