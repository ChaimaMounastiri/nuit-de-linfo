import json
import math
import random
import time
from typing import Any

import numpy as np
from openai import OpenAI
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import Ridge
from sklearn.metrics.pairwise import cosine_similarity

from .config import settings
from .schemas import CardPayload, DealRequest

RARITY_BASE_WEIGHT = {
    "commune": 1.0,
    "rare": 0.65,
    "epique": 0.32,
    "legendaire": 0.14,
}


def update_mastery_bkt(current_mastery: float, is_win: bool) -> float:
    p_slip = 0.12
    p_guess = 0.22
    p_transit = 0.18 if is_win else 0.08

    if is_win:
        num = current_mastery * (1 - p_slip)
        den = num + (1 - current_mastery) * p_guess
    else:
        num = current_mastery * p_slip
        den = num + (1 - current_mastery) * (1 - p_guess)

    posterior = num / den if den > 0 else current_mastery
    next_val = posterior + (1 - posterior) * p_transit
    return round(min(0.98, max(0.08, next_val)), 3)


def _build_card_corpus_text(card: CardPayload) -> str:
    tags = " ".join(card.tags)
    levels_text = " ".join(card.levels.values())
    return f"{card.title} {card.category} {tags} {card.actionableTip} {levels_text}"


def compute_sklearn_recommendations(req: DealRequest) -> dict[str, Any]:
    """
    Moteur IA Python combinant :
    1. Vectorisation TF-IDF Scikit-learn + similarité cosinus pour recommander des cartes
       complémentaires aux cartes déjà explorées ou ciblant les lacunes.
    2. Régression Ridge Scikit-learn (si >= 2 cartes déjà notées par maîtrise) pour scorer
       l'intérêt pédagogique latent de chaque carte.
    3. Bandit UCB1 + Pity Timer pour équilibrer exploration et exploitation.
    """
    cards = req.cards
    if not cards:
        return {
            "hand": [],
            "weights": [],
            "dealer_message": "Sabot vide.",
            "recommended_card_id": "",
            "pity_triggered": False,
            "is_random_mode": req.random_mode,
            "engine": "python-scikit-learn",
        }

    pity_triggered = (not req.random_mode) and req.pity_counter >= 5

    # 1. Matrice TF-IDF Scikit-learn sur le corpus des cartes
    corpus = [_build_card_corpus_text(c) for c in cards]
    vectorizer = TfidfVectorizer(max_features=256, ngram_range=(1, 2))
    tfidf_matrix = vectorizer.fit_transform(corpus)

    # Profil d'intérêt : vecteur des cartes retournées/collectées, ou moyenne des catégories faibles
    flipped_indices = [i for i, c in enumerate(cards) if c.id in req.flipped_card_ids]
    collected_indices = [i for i, c in enumerate(cards) if c.id in req.collected_card_ids]

    sim_scores = np.zeros(len(cards), dtype=float)
    if flipped_indices:
        user_vec = np.asarray(tfidf_matrix[flipped_indices].mean(axis=0))
        sims = cosine_similarity(tfidf_matrix, user_vec).ravel()
        # Valorise la complémentarité modérée (éviter doublons exacts, favoriser ponts thématiques)
        sim_scores = 1.0 - np.abs(sims - 0.35)

    # 2. Régression Ridge Scikit-learn pour estimer l'utilité pédagogique par caractéristiques
    ridge_bonus = np.zeros(len(cards), dtype=float)
    if len(cards) >= 3:
        X = tfidf_matrix.toarray()
        y = np.array(
            [
                1.1 - float(req.mastery.get(c.category, {}).get("mastery", 0.25))
                for c in cards
            ],
            dtype=float,
        )
        model = Ridge(alpha=1.0)
        model.fit(X, y)
        preds = model.predict(X)
        ridge_bonus = np.clip(preds, 0.0, 1.0)

    total_exposures = (
        sum(int(m.get("exposures", 0)) for m in req.mastery.values()) + 1
    )

    raw_weights: list[dict[str, Any]] = []
    for idx, card in enumerate(cards):
        if req.random_mode:
            raw_weights.append(
                {
                    "card": card,
                    "weight": 1.0,
                    "reason": "Mode Coup de Poker : tirage équiprobable pur",
                }
            )
            continue

        cat_stat = req.mastery.get(card.category, {})
        mastery_val = float(cat_stat.get("mastery", 0.25))
        exposures = int(cat_stat.get("exposures", 0))

        ucb_explore = math.sqrt((1.4 * math.log(total_exposures + 1)) / (exposures + 1))
        mastery_gap = 1.15 - mastery_val
        rarity_w = RARITY_BASE_WEIGHT.get(card.rarity, 0.5)

        reasons: list[str] = []
        if pity_triggered and card.rarity in ("epique", "legendaire"):
            rarity_w *= 4.5
            reasons.append("Pity Timer activé")

        is_unflipped = idx not in flipped_indices
        is_collected = idx in collected_indices
        novelty = 1.55 if is_unflipped else 0.72
        if is_collected:
            novelty *= 0.55
        elif is_unflipped:
            reasons.append("Carte inédite")

        sklearn_boost = 0.25 * float(sim_scores[idx]) + 0.35 * float(ridge_bonus[idx])
        if float(ridge_bonus[idx]) > 0.55:
            reasons.append("Score Scikit-learn élevé (TF-IDF + Ridge)")

        avatar_mult = 1.0
        if req.avatar_id == "stratege":
            avatar_mult = 0.8 + mastery_gap
        elif req.avatar_id == "explorateur":
            avatar_mult = 1.35 if is_unflipped else 0.75
        elif req.avatar_id == "flamboyant" and card.rarity in ("epique", "legendaire"):
            avatar_mult = 1.45

        weight = max(
            0.05,
            rarity_w
            * novelty
            * (0.65 + mastery_gap * 0.5 + ucb_explore * 0.4 + sklearn_boost)
            * avatar_mult,
        )

        if not reasons:
            reasons.append(f"Scikit-learn TF-IDF + UCB1 (maîtrise {round(mastery_val * 100)}%)")

        raw_weights.append(
            {
                "card": card,
                "weight": weight,
                "reason": " · ".join(reasons),
            }
        )

    total_w = sum(item["weight"] for item in raw_weights) or 1.0
    weights_out = [
        {
            "cardId": item["card"].id,
            "title": item["card"].title,
            "category": item["card"].category,
            "rarity": item["card"].rarity,
            "weight": round(item["weight"], 3),
            "probabilityPercent": round((item["weight"] / total_w) * 100, 1),
            "reason": item["reason"],
        }
        for item in raw_weights
    ]

    # Échantillonnage pondéré sans remise
    hand_size = min(req.hand_size, len(cards))
    available = list(raw_weights)
    hand: list[CardPayload] = []

    for i in range(hand_size):
        pool = available
        if i == 0 and pity_triggered:
            high_tier = [x for x in available if x["card"].rarity in ("epique", "legendaire")]
            if high_tier:
                pool = high_tier

        pool_total = sum(x["weight"] for x in pool)
        roll = random.random() * pool_total
        chosen = pool[-1]
        for cand in pool:
            roll -= cand["weight"]
            if roll <= 0:
                chosen = cand
                break

        hand.append(chosen["card"])
        available = [x for x in available if x["card"].id != chosen["card"].id]

    weight_map = {w["cardId"]: w for w in weights_out}
    best_card = max(hand, key=lambda c: weight_map[c.id]["weight"])
    best_reason = weight_map[best_card.id]["reason"]

    if req.random_mode:
        dealer_msg = "Croupier Python : « Coup de Poker ! Tirage uniforme sans biais IA. »"
    elif pity_triggered:
        dealer_msg = f"Pity Timer déclenché ! Le modèle Scikit-learn recommande « {best_card.title} »."
    else:
        dealer_msg = f"Croupier Scikit-learn vous conseille « {best_card.title} » ({best_reason})."

    return {
        "hand": [c.model_dump() for c in hand],
        "weights": weights_out,
        "dealer_message": dealer_msg,
        "recommended_card_id": best_card.id,
        "pity_triggered": pity_triggered,
        "is_random_mode": req.random_mode,
        "engine": "python-scikit-learn",
    }


def forge_card_with_openai_or_local(
    pack_name: str,
    pack_description: str,
    cards: list[CardPayload],
    mastery: dict[str, dict[str, Any]],
    openai_api_key: str | None = None,
) -> tuple[dict[str, Any], str]:
    """
    Génère une carte TCG ciblant la catégorie la plus faible via OpenAI API (si clé fournie),
    ou via une synthèse locale Scikit-learn TF-IDF si aucune clé n'est fournie.
    """
    sorted_cats = sorted(
        mastery.items(),
        key=lambda kv: float(kv[1].get("mastery", 0.25)),
    )
    weak_cat = sorted_cats[0][0] if sorted_cats else (cards[0].category if cards else "Général")
    existing_titles = ", ".join(c.title for c in cards)

    api_key = (openai_api_key or settings.openai_api_key or "").strip()
    if api_key:
        try:
            client = OpenAI(api_key=api_key)
            prompt = (
                f"Tu es le Croupier IA d'un TCG pédagogique sur '{pack_name}' ({pack_description}).\n"
                f"Crée UNE carte originale en français sur la catégorie prioritaire '{weak_cat}'.\n"
                f"Ne duplique pas : {existing_titles}.\n"
                "Réponds en JSON pur avec les clés : title, category, suit (coeur|carreau|pique|trefle), "
                "rarity (rare|epique), levels (debutant, confirme, expert), actionableTip, tags (liste), "
                "bluff (statement, isTrue, subtleHint, explanation)."
            )
            completion = client.chat.completions.create(
                model=settings.openai_model,
                response_format={"type": "json_object"},
                temperature=0.7,
                messages=[
                    {"role": "system", "content": "Tu réponds uniquement en JSON valide."},
                    {"role": "user", "content": prompt},
                ],
            )
            raw = completion.choices[0].message.content or "{}"
            parsed = json.loads(raw)
            card_dict = {
                "id": f"ai-openai-{int(time.time() * 1000)}",
                "title": parsed["title"],
                "category": parsed.get("category", weak_cat),
                "suit": parsed.get("suit", "pique"),
                "rarity": "epique" if parsed.get("rarity") == "epique" else "rare",
                "tokenReward": 35 if parsed.get("rarity") == "epique" else 25,
                "levels": parsed["levels"],
                "actionableTip": parsed["actionableTip"],
                "tags": parsed.get("tags", ["OpenAI", weak_cat]),
                "bluff": parsed["bluff"],
                "isAiGenerated": True,
            }
            return card_dict, "openai-llm"
        except Exception:
            pass

    # Repli déterministe enrichi par Scikit-learn (extraction de mots-clés TF-IDF de la catégorie faible)
    cat_cards = [c for c in cards if c.category == weak_cat] or cards
    top_terms = ["accessibilité", "ergonomie", "sobriété"]
    if cat_cards:
        vec = TfidfVectorizer(max_features=6)
        vec.fit([_build_card_corpus_text(c) for c in cat_cards])
        top_terms = list(vec.get_feature_names_out())[:3]

    card_dict = {
        "id": f"ai-sklearn-{int(time.time() * 1000)}",
        "title": f"Synthèse IA — {weak_cat}",
        "category": weak_cat,
        "suit": "carreau",
        "rarity": "epique",
        "tokenReward": 30,
        "levels": {
            "debutant": f"Carte de consolidation générée par Scikit-learn autour des notions clés : {', '.join(top_terms)}.",
            "confirme": f"En croisant les cartes de « {weak_cat} », l’analyse TF-IDF met en avant {', '.join(top_terms)} comme leviers prioritaires.",
            "expert": f"Synthèse vectorielle (TF-IDF + suivi BKT) ciblant votre catégorie la moins maîtrisée ({weak_cat}) sur {pack_name}.",
        },
        "actionableTip": f"Consolidez « {weak_cat} » en appliquant les concepts : {', '.join(top_terms)}.",
        "tags": ["Scikit-learn", weak_cat, *top_terms[:2]],
        "bluff": {
            "statement": f"Dans le thème « {weak_cat} », ignorer les bases améliore automatiquement la maîtrise BKT.",
            "isTrue": False,
            "subtleHint": "Le modèle BKT récompense la progression réelle sur chaque exposition.",
            "explanation": "Bluff ! Le suivi bayésien ajuste vos cotes à partir de vos réussites et vous propose des cartes ciblées.",
        },
        "isAiGenerated": True,
    }
    return card_dict, "scikit-learn-local"


def answer_assistant_chat(
    message: str,
    pack_name: str,
    cards: list[CardPayload],
    mastery: dict[str, dict[str, Any]],
    tokens: int,
    xp: int,
    level: int,
    badges_count: int,
    language: str = "fr",
    openai_api_key: str | None = None,
) -> dict[str, Any]:
    """
    Assistant IA hybride :
    - Si une clé OpenAI est fournie : réponse conversationnelle LLM contextualisée.
    - Sinon : moteur Scikit-learn TF-IDF + détection d'intention + recommandations personnalisées.
    """
    sorted_cats = sorted(mastery.items(), key=lambda kv: float(kv[1].get("mastery", 0.25)))
    weak_cat = sorted_cats[0][0] if sorted_cats else "Accessibilité"
    weak_pct = round(float(sorted_cats[0][1].get("mastery", 0.25)) * 100) if sorted_cats else 25

    api_key = (openai_api_key or settings.openai_api_key or "").strip()
    if api_key:
        try:
            client = OpenAI(api_key=api_key)
            sys_prompt = (
                f"Tu es l'Assistant IA ergonomique de l'application 'All-In UX' ({pack_name}). "
                f"Profil joueur : Niveau {level}, {xp} XP, {tokens} jetons, {badges_count} badges, "
                f"catégorie à renforcer : {weak_cat} ({weak_pct}%). Langue demandée : {language}. "
                "Réponds en JSON avec les clés : reply (texte concis), suggested_tab "
                "('profile'|'roulette'|'cards'|'leaderboard'|'assistant'), suggested_challenge (phrase courte)."
            )
            comp = client.chat.completions.create(
                model=settings.openai_model,
                response_format={"type": "json_object"},
                temperature=0.6,
                messages=[
                    {"role": "system", "content": sys_prompt},
                    {"role": "user", "content": message},
                ],
            )
            parsed = json.loads(comp.choices[0].message.content or "{}")
            return {
                "reply": parsed.get("reply", "Je reste à votre disposition pour guider votre progression."),
                "suggested_tab": parsed.get("suggested_tab", "cards"),
                "suggested_challenge": parsed.get("suggested_challenge"),
                "source": "openai-llm",
            }
        except Exception:
            pass

    low = message.lower()
    best_card_title = cards[0].title if cards else "Carte Mystère"
    if cards:
        corpus = [_build_card_corpus_text(c) for c in cards]
        vec = TfidfVectorizer(max_features=200)
        mat = vec.fit_transform([*corpus, message])
        sims = cosine_similarity(mat[-1:], mat[:-1]).ravel()
        best_idx = int(np.argmax(sims))
        if sims[best_idx] > 0.05:
            best_card_title = cards[best_idx].title

    is_en = language.startswith("en")
    is_es = language.startswith("es")

    if any(k in low for k in ("roulette", "roue", "spin", "wheel", "proba")):
        reply = (
            f"The Smart Roulette gives you weighted draws every turn. With {tokens} tokens and priority on {weak_cat} ({weak_pct}%), aim for the 'IA Boost' or 'Défi Éclair' slice!"
            if is_en
            else f"La Roulette Intelligente pondère les probabilités selon les cases. Avec {tokens} jetons et une priorité sur « {weak_cat} » ({weak_pct}%), la case recommandée par l'IA maximise votre XP !"
        )
        return {
            "reply": reply,
            "suggested_tab": "roulette",
            "suggested_challenge": f"Lancer la Roulette et relever un défi {weak_cat} (+40 XP)",
            "source": "scikit-learn-assistant",
        }

    if any(k in low for k in ("récompense", "reward", "jeton", "token", "badge", "xp", "point")):
        reply = (
            f"You currently have Level {level} ({xp} XP), {tokens} knowledge tokens (0 real money) and {badges_count} badges. Flipping cards, catching bluffs, and unlocking Poker synergies multiply XP."
            if is_en
            else f"Vous êtes actuellement Niveau {level} ({xp} XP), avec {tokens} jetons de savoir (0 € réel) et {badges_count} badge(s). Les duels Bluff et synergies Poker rapportent le plus d'XP."
        )
        return {
            "reply": reply,
            "suggested_tab": "profile",
            "suggested_challenge": "Atteignez le prochain niveau en collectant 2 cartes complémentaires",
            "source": "scikit-learn-assistant",
        }

    if any(k in low for k in ("défi", "challenge", "classement", "rank", "leaderboard", "reto")):
        reply = (
            f"Votre défi adapté Scikit-learn : améliorez « {weak_cat} » (actuellement à {weak_pct}%). Réussissez 1 duel Bluff sur ce thème pour grimper dans le podium !"
            if not is_en
            else f"Adaptive Scikit-learn challenge: boost '{weak_cat}' (currently {weak_pct}%). Win 1 Bluff duel on this topic to climb the podium!"
        )
        return {
            "reply": reply,
            "suggested_tab": "leaderboard",
            "suggested_challenge": f"Défi sur mesure : +15% de maîtrise sur « {weak_cat} »",
            "source": "scikit-learn-assistant",
        }

    if is_es:
        reply = f"Análisis Scikit-learn: tu prioridad actual es « {weak_cat} » ({weak_pct}%). Te recomiendo explorar la carta « {best_card_title} »."
    elif is_en:
        reply = f"Scikit-learn analysis: your current priority is '{weak_cat}' ({weak_pct}%). I recommend flipping '{best_card_title}' next to maximize your XP."
    else:
        reply = f"Analyse Scikit-learn (TF-IDF + BKT) : votre priorité actuelle est « {weak_cat} » ({weak_pct}%). Je vous conseille la carte « {best_card_title} » ou un tour de Roulette IA !"

    return {
        "reply": reply,
        "suggested_tab": "cards",
        "suggested_challenge": f"Retourner et valider « {best_card_title} »",
        "source": "scikit-learn-assistant",
    }

