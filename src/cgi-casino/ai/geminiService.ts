import { CasinoCard, DeckPack, UserProfile } from '../types';

interface GeminiGenerateResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
}

/**
 * Génère une nouvelle carte TCG adaptative via l'API Gemini (optionnelle).
 * En cas d'absence de clé ou d'erreur réseau, l'application retombe proprement sur l'IA locale.
 */
export async function generateBonusCardWithGemini(
  apiKey: string,
  pack: DeckPack,
  profile: UserProfile
): Promise<CasinoCard> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new Error('Clé API Gemini manquante.');
  }

  const weakCategories = Object.values(profile.categoryMastery)
    .sort((a, b) => a.mastery - b.mastery)
    .slice(0, 2)
    .map((c) => c.category);

  const existingTitles = pack.cards.map((c) => c.title).join(', ');

  const prompt = `Tu es le Croupier IA d'un jeu de cartes TCG pédagogique sur le thème "${pack.name}" (${pack.description}).
Crée UNE nouvelle carte TCG originale en français qui comble les lacunes de l'utilisateur sur : ${weakCategories.join(', ') || pack.name}.
Ne duplique pas ces titres existants : ${existingTitles}.

Réponds STRICTEMENT avec un objet JSON valide sans markdown autour, avec exactement cette structure :
{
  "title": "Titre court et percutant (max 45 caractères)",
  "category": "Une des catégories existantes ou proche du thème",
  "suit": "coeur" | "carreau" | "pique" | "trefle",
  "rarity": "rare" | "epique",
  "levels": {
    "debutant": "Explication claire en 2 phrases simples.",
    "confirme": "Explication technique concise avec exemple concret.",
    "expert": "Analyse approfondie avec métrique ou norme."
  },
  "actionableTip": "Un conseil actionnable immédiat en 1 phrase.",
  "tags": ["tag1", "tag2"],
  "bluff": {
    "statement": "Affirmation courte vraie OU bluff crédible sur ce sujet.",
    "isTrue": true ou false,
    "subtleHint": "Indice subtil sans révéler la réponse.",
    "explanation": "Explication claire en 1-2 phrases."
  }
}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 14000);

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
        cleanKey
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.75,
            responseMimeType: 'application/json',
          },
        }),
      }
    );

    if (!res.ok) {
      throw new Error(`Erreur API Gemini (${res.status})`);
    }

    const data = (await res.json()) as GeminiGenerateResponse;
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      throw new Error('Réponse vide de Gemini.');
    }

    const parsed = JSON.parse(rawText) as Partial<CasinoCard>;
    if (!parsed.title || !parsed.levels || !parsed.bluff) {
      throw new Error('Structure JSON incomplète reçue de Gemini.');
    }

    return {
      id: `ai-gemini-${Date.now()}`,
      title: parsed.title,
      category: parsed.category || weakCategories[0] || 'Synthèse IA',
      suit: parsed.suit ?? 'pique',
      rarity: parsed.rarity === 'epique' ? 'epique' : 'rare',
      tokenReward: parsed.rarity === 'epique' ? 35 : 25,
      levels: {
        debutant: parsed.levels.debutant || 'Concept clé adapté.',
        confirme: parsed.levels.confirme || parsed.levels.debutant || 'Détail intermédiaire.',
        expert: parsed.levels.expert || parsed.levels.confirme || 'Analyse avancée.',
      },
      actionableTip: parsed.actionableTip || 'Appliquez cette bonne pratique dès maintenant.',
      tags: Array.isArray(parsed.tags) && parsed.tags.length > 0 ? parsed.tags : ['IA Gemini'],
      bluff: {
        statement: parsed.bluff.statement,
        isTrue: Boolean(parsed.bluff.isTrue),
        subtleHint: parsed.bluff.subtleHint || 'Observez les ordres de grandeur.',
        explanation: parsed.bluff.explanation || 'Explication générée par le Croupier IA.',
      },
      isAiGenerated: true,
    };
  } finally {
    clearTimeout(timeout);
  }
}
