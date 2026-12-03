from typing import Any, Literal
from pydantic import BaseModel, Field


class RegisterRequest(BaseModel):
    username: str = Field(min_length=3, max_length=60)
    email: str = Field(min_length=5, max_length=140)
    password: str = Field(min_length=6, max_length=128)


class LoginRequest(BaseModel):
    username: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    auth_provider: str = "jwt"
    username: str
    email: str
    avatar_id: str


class UserPublic(BaseModel):
    id: int
    username: str
    email: str
    auth_provider: str
    avatar_id: str


class CardPayload(BaseModel):
    id: str
    title: str
    category: str
    suit: Literal["coeur", "carreau", "pique", "trefle"]
    rarity: Literal["commune", "rare", "epique", "legendaire"]
    tokenReward: int = 15
    levels: dict[str, str]
    actionableTip: str
    tags: list[str] = []
    bluff: dict[str, Any]
    isAiGenerated: bool | None = None
    isEasterEgg: bool | None = None


class DealRequest(BaseModel):
    pack_id: str
    cards: list[CardPayload]
    mastery: dict[str, dict[str, Any]] = {}
    flipped_card_ids: list[str] = []
    collected_card_ids: list[str] = []
    pity_counter: int = 0
    avatar_id: str = "croupier"
    random_mode: bool = False
    hand_size: int = 3


class BluffResolveRequest(BaseModel):
    pack_id: str
    card: CardPayload
    stake: int = Field(ge=0)
    guessed_true: bool
    current_mastery: float = 0.25


class ForgeCardRequest(BaseModel):
    pack_id: str
    pack_name: str
    pack_description: str
    cards: list[CardPayload]
    mastery: dict[str, dict[str, Any]] = {}
    openai_api_key: str | None = None


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=1000)
    pack_id: str
    pack_name: str
    cards: list[CardPayload] = []
    mastery: dict[str, dict[str, Any]] = {}
    tokens: int = 120
    xp: int = 0
    level: int = 1
    badges_count: int = 0
    language: str = "fr"
    openai_api_key: str | None = None


class ProfileSyncRequest(BaseModel):
    pack_id: str
    tokens: int
    xp: int = 0
    level: int = 1
    total_earned: int
    total_staked: int
    pity_counter: int
    draw_count: int
    preferred_level: str = "auto"
    avatar_id: str = "croupier"
    mastery: dict[str, Any] = {}
    flipped_card_ids: list[str] = []
    collected_card_ids: list[str] = []
    claimed_synergies: list[str] = []


class EventLogRequest(BaseModel):
    pack_id: str
    event_type: str
    payload: dict[str, Any] = {}
