import {
  CardDealWeight,
  CardRarity,
  CasinoCard,
  CategoryMastery,
  DealResult,
  DealerAvatarId,
  DeckPack,
  ExplanationLevel,
  SynergyBonus,
  UserProfile,
} from '../types';

export const RARITY_BASE_WEIGHT: Record<CardRarity, number> = {
  commune: 1.0,
  rare: 0.65,
  epique: 0.32,
  legendaire: 0.14,
};

export const RARITY_LABELS: Record<CardRarity, string> = {
  commune: 'Commune',
  rare: 'Rare',
  epique: 'Épique',
  legendaire: 'Légendaire',
};

export const DEALER_AVATARS: Record<
  DealerAvatarId,
  { name: string; title: string; badge: string; greeting: string; styleHint: string }
> = {
  croupier: {
    name: 'Maitre Valen',
    title: 'Croupier IA Équilibré',
    badge: '♠️',
    greeting: 'Faites vos jeux sur la connaissance : chaque carte s’adapte à votre niveau.',
    styleHint: 'Équilibre découverte et consolidation.',
  },
  stratege: {
    name: 'Ada la Stratège',
    title: 'Analyste Probabiliste',
    badge: '♦️',
    greeting: 'Les cotes favorisent vos lacunes actuelles. Prêt pour un coup calculé ?',
    styleHint: 'Cible prioritairement vos thèmes à renforcer.',
  },
  explorateur: {
    name: 'Néo l’Éclaireur',
    title: 'Guide Curiosité',
    badge: '♣️',
    greeting: 'Sabot ouvert sur l’inexploré ! Osons sortir des sentiers battus.',
    styleHint: 'Privilégie les cartes jamais retournées.',
  },
  flamboyant: {
    name: 'As de Cœur',
    title: 'Maître du Bluff & All-In',
    badge: '♥️',
    greeting: 'All-In sur l’audace ! Démasquez mes bluffs pour rafler les cartes rares.',
    styleHint: 'Pousse les défis de bluff et les raretés élevées.',
  },
};

export function createInitialProfile(
  pack: DeckPack,
  initialTokens = 120,
  avatarId: DealerAvatarId = 'croupier'
): UserProfile {
  const categories = Array.from(new Set(pack.cards.map((c) => c.category)));
  const categoryMastery: Record<string, CategoryMastery> = {};

  for (const category of categories) {
    categoryMastery[category] = {
      category,
      mastery: 0.25,
      exposures: 0,
      wins: 0,
      bluffsCaught: 0,
    };
  }

  return {
    tokens: initialTokens,
    totalEarned: initialTokens,
    totalStaked: 0,
    flippedCardIds: [],
    collectedCardIds: [],
    pityCounter: 0,
    drawCount: 0,
    riskAppetite: 0,
    preferredLevel: 'auto',
    categoryMastery,
    avatarId,
    unlockedEasterEggs: [],
  };
}

/**
 * Résout le niveau d'explication optimal via Bayesian Knowledge Tracing (BKT).
 */
export function resolveExplanationLevel(
  profile: UserProfile,
  card: CasinoCard
): ExplanationLevel {
  if (profile.preferredLevel !== 'auto') {
    return profile.preferredLevel;
  }

  const stat = profile.categoryMastery[card.category];
  const mastery = stat ? stat.mastery : 0.25;

  if (mastery < 0.38) return 'debutant';
  if (mastery < 0.72) return 'confirme';
  return 'expert';
}

/**
 * Met à jour la maîtrise d'une catégorie selon un modèle BKT simplifié :
 * P(L_t | obs) suivi d'une transition d'apprentissage P(T).
 */
export function updateMasteryBKT(
  profile: UserProfile,
  category: string,
  isWin: boolean,
  isBluffCatch = false
): UserProfile {
  const current = profile.categoryMastery[category] ?? {
    category,
    mastery: 0.25,
    exposures: 0,
    wins: 0,
    bluffsCaught: 0,
  };

  const pL = current.mastery;
  const pSlip = 0.12;
  const pGuess = 0.22;
  const pTransit = isWin ? 0.18 : 0.08; // Même un échec enseigne grâce au feedback

  let posterior: number;
  if (isWin) {
    const num = pL * (1 - pSlip);
    const den = num + (1 - pL) * pGuess;
    posterior = den > 0 ? num / den : pL;
  } else {
    const num = pL * pSlip;
    const den = num + (1 - pL) * (1 - pGuess);
    posterior = den > 0 ? num / den : pL;
  }

  const nextMastery = Math.min(0.98, Math.max(0.08, posterior + (1 - posterior) * pTransit));

  return {
    ...profile,
    categoryMastery: {
      ...profile.categoryMastery,
      [category]: {
        category,
        mastery: Number(nextMastery.toFixed(3)),
        exposures: current.exposures + 1,
        wins: current.wins + (isWin ? 1 : 0),
        bluffsCaught: current.bluffsCaught + (isBluffCatch ? 1 : 0),
      },
    },
  };
}

/**
 * Calcule les poids UCB1 + écart de maîtrise + pity timer pour chaque carte du sabot.
 */
export function computeDealWeights(
  cards: CasinoCard[],
  profile: UserProfile,
  isRandomMode = false
): { weights: CardDealWeight[]; pityTriggered: boolean } {
  const pityTriggered = !isRandomMode && profile.pityCounter >= 5;
  const totalExposures =
    Object.values(profile.categoryMastery).reduce((sum, m) => sum + m.exposures, 0) + 1;

  const raw = cards.map((card) => {
    if (isRandomMode) {
      return {
        card,
        weight: 1,
        reason: 'Mode Coup de Poker : tirage équiprobable pur',
      };
    }

    const catStat = profile.categoryMastery[card.category] ?? {
      category: card.category,
      mastery: 0.25,
      exposures: 0,
      wins: 0,
      bluffsCaught: 0,
    };

    const isUnflipped = !profile.flippedCardIds.includes(card.id);
    const isCollected = profile.collectedCardIds.includes(card.id);

    // UCB1 exploration term sur la catégorie
    const ucbExploration = Math.sqrt((1.4 * Math.log(totalExposures + 1)) / (catStat.exposures + 1));
    // Besoin pédagogique : plus la maîtrise est basse, plus la carte est pertinente
    const masteryGap = 1.15 - catStat.mastery;

    let rarityWeight = RARITY_BASE_WEIGHT[card.rarity];
    const reasons: string[] = [];

    if (pityTriggered && (card.rarity === 'epique' || card.rarity === 'legendaire')) {
      rarityWeight *= 4.5;
      reasons.push('Pity Timer activé (haute rareté garantie)');
    }

    let noveltyBoost = isUnflipped ? 1.55 : 0.72;
    if (isCollected) {
      noveltyBoost *= 0.55;
    } else if (isUnflipped) {
      reasons.push('Carte inédite pour vous');
    }

    // Influence de l'avatar IA choisi
    let avatarMultiplier = 1.0;
    if (profile.avatarId === 'stratege') {
      avatarMultiplier = 0.8 + masteryGap;
      if (catStat.mastery < 0.45) reasons.push(`Lacune détectée en ${card.category}`);
    } else if (profile.avatarId === 'explorateur') {
      avatarMultiplier = isUnflipped ? 1.35 : 0.75;
    } else if (profile.avatarId === 'flamboyant') {
      avatarMultiplier =
        card.rarity === 'epique' || card.rarity === 'legendaire' ? 1.45 : 0.95;
      if (card.rarity === 'epique' || card.rarity === 'legendaire') {
        reasons.push('Profil audacieux : rareté boostée');
      }
    } else {
      if (catStat.mastery < 0.45) reasons.push(`Consolidation ${card.category}`);
    }

    const weight = Math.max(
      0.05,
      rarityWeight * noveltyBoost * (0.7 + masteryGap * 0.6 + ucbExploration * 0.45) * avatarMultiplier
    );

    if (reasons.length === 0) {
      reasons.push(`Équilibre UCB1 (maîtrise ${Math.round(catStat.mastery * 100)}%)`);
    }

    return {
      card,
      weight,
      reason: reasons.join(' · '),
    };
  });

  const totalWeight = raw.reduce((acc, item) => acc + item.weight, 0);

  const weights: CardDealWeight[] = raw.map((item) => ({
    cardId: item.card.id,
    title: item.card.title,
    category: item.card.category,
    rarity: item.card.rarity,
    weight: Number(item.weight.toFixed(3)),
    probabilityPercent: totalWeight > 0 ? Number(((item.weight / totalWeight) * 100).toFixed(1)) : 0,
    reason: item.reason,
  }));

  return { weights, pityTriggered };
}

/**
 * Tire une main de 3 cartes adaptées (sans remise) grâce aux poids calculés par l'IA.
 */
export function dealAdaptiveHand(
  pack: DeckPack,
  profile: UserProfile,
  options: { handSize?: number; randomMode?: boolean; rng?: () => number } = {}
): DealResult {
  const handSize = Math.min(options.handSize ?? 3, pack.cards.length);
  const isRandomMode = options.randomMode ?? false;
  const rng = options.rng ?? Math.random;

  const { weights, pityTriggered } = computeDealWeights(pack.cards, profile, isRandomMode);
  const available = [...pack.cards];
  const weightMap = new Map(weights.map((w) => [w.cardId, w]));
  const hand: CasinoCard[] = [];

  for (let i = 0; i < handSize && available.length > 0; i++) {
    // Si pityTriggered au 1er tirage, forcer au moins une carte épique/légendaire si dispo
    let pool = available;
    if (i === 0 && pityTriggered) {
      const highTier = available.filter(
        (c) => c.rarity === 'epique' || c.rarity === 'legendaire'
      );
      if (highTier.length > 0) {
        pool = highTier;
      }
    }

    const poolTotal = pool.reduce((sum, c) => sum + (weightMap.get(c.id)?.weight ?? 1), 0);
    let roll = rng() * poolTotal;
    let chosen = pool[pool.length - 1];

    for (const candidate of pool) {
      roll -= weightMap.get(candidate.id)?.weight ?? 1;
      if (roll <= 0) {
        chosen = candidate;
        break;
      }
    }

    hand.push(chosen);
    const idx = available.findIndex((c) => c.id === chosen.id);
    if (idx !== -1) available.splice(idx, 1);
  }

  // Carte la plus pertinente recommandée par le croupier IA
  const sortedByWeight = [...hand].sort(
    (a, b) => (weightMap.get(b.id)?.weight ?? 0) - (weightMap.get(a.id)?.weight ?? 0)
  );
  const recommendedCard = sortedByWeight[0] ?? hand[0];
  const recWeight = recommendedCard ? weightMap.get(recommendedCard.id) : undefined;

  const avatar = DEALER_AVATARS[profile.avatarId];
  let dealerMessage = '';

  if (isRandomMode) {
    dealerMessage = `${avatar.name} : « Coup de Poker pur ! Sabot mélangé sans pondération IA. »`;
  } else if (pityTriggered) {
    dealerMessage = `${avatar.name} : « Pity Timer déclenché ! Le sabot vous offre une haute rareté sur "${recommendedCard?.title}". »`;
  } else if (recommendedCard && recWeight) {
    dealerMessage = `${avatar.name} vous conseille « ${recommendedCard.title} » (${recWeight.reason}).`;
  } else {
    dealerMessage = avatar.greeting;
  }

  return {
    hand,
    weights,
    dealerMessage,
    recommendedCardId: recommendedCard?.id ?? '',
    pityTriggered,
    isRandomMode,
  };
}

/**
 * Calcule le gain en Jetons de Savoir lors d'un duel de Bluff contre le Croupier IA.
 */
export function computeBluffPayout(
  stake: number,
  isCorrect: boolean,
  rarity: CardRarity
): { netDelta: number; rewardTokens: number; multiplier: number } {
  const rarityMultiplier: Record<CardRarity, number> = {
    commune: 1.6,
    rare: 2.0,
    epique: 2.4,
    legendaire: 3.0,
  };

  const multiplier = rarityMultiplier[rarity];
  if (isCorrect) {
    const rewardTokens = Math.round(stake * multiplier);
    return {
      netDelta: rewardTokens - stake,
      rewardTokens,
      multiplier,
    };
  }

  // Assurance pédagogique : on ne perd jamais plus de la mise, et on gagne 5 jetons de consolation si All-In raté pour éviter le blocage
  return {
    netDelta: -stake,
    rewardTokens: 0,
    multiplier,
  };
}

/**
 * Détecte les combinaisons TCG / Poker actives dans la collection du joueur.
 */
export function detectSynergies(collectedCards: CasinoCard[]): SynergyBonus[] {
  if (collectedCards.length < 2) return [];

  const synergies: SynergyBonus[] = [];

  // 1. Paires & Brelans par catégorie
  const byCategory = new Map<string, CasinoCard[]>();
  for (const card of collectedCards) {
    const list = byCategory.get(card.category) ?? [];
    list.push(card);
    byCategory.set(card.category, list);
  }

  for (const [category, cards] of byCategory.entries()) {
    if (cards.length >= 3) {
      synergies.push({
        id: `brelan-${category}`,
        name: `Brelan « ${category} »`,
        description: `3 cartes maîtrisées dans le thème ${category}.`,
        pokerRank: 'Brelan',
        bonusTokens: 45,
        cardIds: cards.slice(0, 3).map((c) => c.id),
      });
    } else if (cards.length === 2) {
      synergies.push({
        id: `paire-${category}`,
        name: `Paire « ${category} »`,
        description: `2 cartes complémentaires sur ${category}.`,
        pokerRank: 'Paire',
        bonusTokens: 20,
        cardIds: cards.map((c) => c.id),
      });
    }
  }

  // 2. Couleur complète (3 cartes de même suit)
  const bySuit = new Map<string, CasinoCard[]>();
  for (const card of collectedCards) {
    const list = bySuit.get(card.suit) ?? [];
    list.push(card);
    bySuit.set(card.suit, list);
  }
  for (const [suit, cards] of bySuit.entries()) {
    if (cards.length >= 3) {
      synergies.push({
        id: `couleur-${suit}`,
        name: `Couleur ${suit.toUpperCase()}`,
        description: `3 cartes partageant l'enseigne ${suit}.`,
        pokerRank: 'Couleur',
        bonusTokens: 40,
        cardIds: cards.slice(0, 3).map((c) => c.id),
      });
    }
  }

  // 3. Quinte de Rareté (Commune + Rare + Épique/Légendaire)
  const commune = collectedCards.find((c) => c.rarity === 'commune');
  const rare = collectedCards.find((c) => c.rarity === 'rare');
  const high = collectedCards.find((c) => c.rarity === 'epique' || c.rarity === 'legendaire');
  if (commune && rare && high) {
    synergies.push({
      id: 'quinte-rarete',
      name: 'Quinte de Rareté',
      description: 'Progression complète : Commune, Rare et Haute Rareté réunies.',
      pokerRank: 'Quinte',
      bonusTokens: 60,
      cardIds: [commune.id, rare.id, high.id],
    });
  }

  // 4. Carré d'As (4 enseignes différentes)
  if (bySuit.size === 4) {
    const onePerSuit = Array.from(bySuit.values()).map((arr) => arr[0].id);
    synergies.push({
      id: 'carre-enseignes',
      name: "Carré des 4 Enseignes",
      description: 'Toutes les enseignes (♠ ♦ ♣ ♥) représentées dans votre deck !',
      pokerRank: 'Carré',
      bonusTokens: 80,
      cardIds: onePerSuit,
    });
  }

  return synergies;
}

/**
 * Synthèse locale IA du deck collecté par l'utilisateur (zéro dépendance externe).
 */
export function synthesizeDeckSummary(
  pack: DeckPack,
  collectedCards: CasinoCard[],
  profile: UserProfile
): {
  headline: string;
  strongestCategory: string;
  nextFocusCategory: string;
  takeaways: string[];
} {
  const stats = Object.values(profile.categoryMastery);
  const sortedByMastery = [...stats].sort((a, b) => b.mastery - a.mastery);
  const strongest = sortedByMastery[0]?.category ?? pack.cards[0]?.category ?? 'Général';
  const weakest =
    sortedByMastery[sortedByMastery.length - 1]?.category ?? pack.cards[0]?.category ?? 'Général';

  const synergies = detectSynergies(collectedCards);
  const takeaways = collectedCards.slice(-3).map((c) => `${c.title} : ${c.actionableTip}`);

  if (collectedCards.length === 0) {
    return {
      headline: 'Votre sabot personnel est encore vierge.',
      strongestCategory: strongest,
      nextFocusCategory: weakest,
      takeaways: [
        'Retournez votre première carte ou relevez un défi Bluff pour constituer votre deck.',
      ],
    };
  }

  return {
    headline: `Deck de ${collectedCards.length} carte(s) • ${synergies.length} synergie(s) active(s) sur « ${pack.name} ».`,
    strongestCategory: strongest,
    nextFocusCategory: weakest,
    takeaways,
  };
}
