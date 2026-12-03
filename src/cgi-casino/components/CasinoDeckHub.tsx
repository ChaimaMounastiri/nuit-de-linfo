import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Coins,
  Compass,
  Dices,
  Layers,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  Trophy,
  User,
} from 'lucide-react';
import {
  createInitialProfile,
  DEALER_AVATARS,
  dealAdaptiveHand,
  detectSynergies,
  resolveExplanationLevel,
  updateMasteryBKT,
} from '../ai/adaptiveEngine';
import { generateBonusCardWithGemini } from '../ai/geminiService';
import {
  AuthSession,
  BackendHealth,
  checkBackendHealth,
  fetchLeaderboard,
  fetchRemoteProfile,
  forgeCardViaBackend,
  loadStoredSession,
  requestPythonSklearnDeal,
  sendBackendEvent,
  syncRemoteProfile,
} from '../api/backendClient';
import { casinoSounds } from '../audio/casinoSounds';
import { LanguageCode, TRANSLATIONS } from '../i18n/translations';
import { AiCopilotView } from './AiCopilotView';
import { AuthBanner } from './AuthBanner';
import { BluffDuelModal } from './BluffDuelModal';
import { CroupierPanel } from './CroupierPanel';
import { DeckCollection } from './DeckCollection';
import { FlipCard } from './FlipCard';
import { ChallengeItem, LeaderboardChallenges } from './LeaderboardChallenges';
import { BadgeItem, ProfileDashboard } from './ProfileDashboard';
import { SmartRoulette, WheelSlice } from './SmartRoulette';
import {
  AccessibilitySettings,
  AppTab,
  CasinoCard,
  CasinoDeckHubProps,
  DealResult,
  DealerAvatarId,
  ExplanationLevel,
  LeaderboardEntry,
  RewardHistoryEntry,
  SpinHistoryEntry,
  SynergyBonus,
  UserProfile,
} from '../types';
import '../styles/casino.css';

const KONAMI_SEQUENCE = [
  'ArrowUp',
  'ArrowUp',
  'ArrowDown',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ArrowLeft',
  'ArrowRight',
  'b',
  'a',
];

export const CasinoDeckHub: React.FC<CasinoDeckHubProps> = ({
  pack,
  geminiApiKey = '',
  initialTokens = 120,
  onEvent,
  onTrigger404,
}) => {
  const [customCards, setCustomCards] = useState<CasinoCard[]>([]);
  const [profile, setProfile] = useState<UserProfile>(() =>
    createInitialProfile(pack, initialTokens)
  );
  const [activeTab, setActiveTab] = useState<AppTab>('cards');
  const [language, setLanguage] = useState<LanguageCode>('fr');
  const [activeHandFlipIds, setActiveHandFlipIds] = useState<string[]>([]);
  const [bluffCard, setBluffCard] = useState<CasinoCard | null>(null);
  const [claimedSynergies, setClaimedSynergies] = useState<string[]>([]);
  const [claimedChallenges, setClaimedChallenges] = useState<string[]>([]);
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>('');
  const [llmApiKey, setLlmApiKey] = useState<string>(geminiApiKey);
  const [isGeneratingCard, setIsGeneratingCard] = useState<boolean>(false);
  const [llmError, setLlmError] = useState<string | null>(null);

  const [xp, setXp] = useState<number>(60);
  const [streakDays] = useState<number>(5);
  const [bluffWins, setBluffWins] = useState<number>(0);
  const [rewardHistory, setRewardHistory] = useState<RewardHistoryEntry[]>([]);
  const [spinHistory, setSpinHistory] = useState<SpinHistoryEntry[]>([]);
  const [leaderboardEntries, setLeaderboardEntries] = useState<LeaderboardEntry[]>([]);
  const [toast, setToast] = useState<{ message: string; kind: 'success' | 'info' } | null>(null);

  const [health, setHealth] = useState<BackendHealth | null>(null);
  const [session, setSession] = useState<AuthSession | null>(() => loadStoredSession());

  const [a11y, setA11y] = useState<AccessibilitySettings>(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    return {
      themeMode: 'dark',
      highContrast: false,
      reducedMotion: Boolean(prefersReduced),
      dyslexicFont: false,
      soundEnabled: true,
      largeText: false,
    };
  });

  const level = Math.max(1, Math.floor(xp / 200) + 1);
  const username = session?.username ?? 'Explorateur_Nuit';
  const navLabels = TRANSLATIONS[language].nav;

  const showFeedbackToast = useCallback((message: string, kind: 'success' | 'info' = 'success') => {
    setToast({ message, kind });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  const appendHistory = useCallback(
    (
      label: string,
      tokensDelta: number,
      xpDelta: number,
      source: RewardHistoryEntry['source']
    ) => {
      const nowStr = new Date().toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setRewardHistory((prev) =>
        [
          {
            id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            label,
            tokensDelta,
            xpDelta,
            source,
            timestamp: nowStr,
          },
          ...prev,
        ].slice(0, 15)
      );
    },
    []
  );

  const allCards = useMemo(() => [...pack.cards, ...customCards], [pack.cards, customCards]);

  const effectivePack = useMemo(
    () => ({
      ...pack,
      cards: allCards,
    }),
    [pack, allCards]
  );

  const [deal, setDeal] = useState<DealResult>(() =>
    dealAdaptiveHand(effectivePack, createInitialProfile(pack, initialTokens))
  );

  useEffect(() => {
    let active = true;
    void checkBackendHealth().then((h) => {
      if (!active) return;
      setHealth(h);
      if (h) {
        void fetchLeaderboard()
          .then((entries) => {
            if (active) setLeaderboardEntries(entries);
          })
          .catch(() => {});
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const freshProfile = createInitialProfile(pack, initialTokens);
    setCustomCards([]);
    setProfile(freshProfile);
    setActiveHandFlipIds([]);
    setBluffCard(null);
    setClaimedSynergies([]);
    setDeal(dealAdaptiveHand(pack, freshProfile));
    setLiveAnnouncement(`Nouveau sabot chargé : ${pack.name}.`);

    if (session?.accessToken) {
      void fetchRemoteProfile(session.accessToken, pack.id)
        .then((remote) => {
          if (!remote.exists) return;
          if (typeof remote.xp === 'number') setXp(remote.xp);
          setProfile((prev) => ({
            ...prev,
            tokens: remote.tokens ?? prev.tokens,
            totalEarned: remote.total_earned ?? prev.totalEarned,
            totalStaked: remote.total_staked ?? prev.totalStaked,
            pityCounter: remote.pity_counter ?? prev.pityCounter,
            drawCount: remote.draw_count ?? prev.drawCount,
            preferredLevel: remote.preferred_level ?? prev.preferredLevel,
            avatarId: remote.avatar_id ?? prev.avatarId,
            categoryMastery:
              remote.mastery && Object.keys(remote.mastery).length > 0
                ? remote.mastery
                : prev.categoryMastery,
            flippedCardIds: remote.flipped_card_ids ?? prev.flippedCardIds,
            collectedCardIds: remote.collected_card_ids ?? prev.collectedCardIds,
          }));
          if (remote.claimed_synergies) {
            setClaimedSynergies(remote.claimed_synergies);
          }
        })
        .catch(() => {});
    }
  }, [pack, initialTokens, session?.accessToken]);

  useEffect(() => {
    if (!session?.accessToken || !health) return;
    const timer = setTimeout(() => {
      void syncRemoteProfile(
        session.accessToken,
        pack.id,
        profile,
        claimedSynergies,
        xp,
        level
      ).catch(() => {});
    }, 350);
    return () => clearTimeout(timer);
  }, [session?.accessToken, health, pack.id, profile, claimedSynergies, xp, level]);

  const synergies = useMemo(() => {
    const collected = allCards.filter((c) => profile.collectedCardIds.includes(c.id));
    return detectSynergies(collected);
  }, [allCards, profile.collectedCardIds]);

  const badges: BadgeItem[] = useMemo(
    () => [
      {
        id: 'first-flip',
        name: 'Premier Retournement',
        description: 'Retourner au moins 1 carte mystère.',
        unlocked: profile.flippedCardIds.length >= 1,
        icon: '🃏',
      },
      {
        id: 'bluff-hunter',
        name: 'Détecteur de Bluff',
        description: 'Remporter un duel Bluff face au Croupier IA.',
        unlocked: bluffWins >= 1,
        icon: '🕵️',
      },
      {
        id: 'roulette-spinner',
        name: 'As de la Roulette',
        description: 'Effectuer un lancer sur la Roulette Intelligente.',
        unlocked: spinHistory.length >= 1,
        icon: '🎡',
      },
      {
        id: 'synergy-master',
        name: 'Stratège Poker',
        description: 'Débloquer au moins 1 synergie de deck.',
        unlocked: synergies.length >= 1,
        icon: '🏆',
      },
      {
        id: 'collector-3',
        name: 'Collectionneur Éclairé',
        description: 'Maîtriser 3 cartes dans votre classeur.',
        unlocked: profile.collectedCardIds.length >= 3,
        icon: '📚',
      },
      {
        id: 'cgi-50',
        name: 'Légende CGI 50 ans',
        description: 'Trouver l’Easter Egg 1976 (Konami ou badge).',
        unlocked:
          profile.unlockedEasterEggs.length > 0 ||
          allCards.some((c) => c.id === 'cgi-1976-legend' && profile.collectedCardIds.includes(c.id)),
        icon: '⭐',
      },
    ],
    [
      allCards,
      bluffWins,
      profile.collectedCardIds,
      profile.flippedCardIds.length,
      profile.unlockedEasterEggs.length,
      spinHistory.length,
      synergies.length,
    ]
  );

  const unlockedBadgesCount = badges.filter((b) => b.unlocked).length;

  const challenges: ChallengeItem[] = useMemo(
    () => [
      {
        id: 'daily-flip-3',
        title: 'Retourner 3 cartes mystères',
        period: 'daily',
        progress: profile.flippedCardIds.length,
        target: 3,
        rewardTokens: 30,
        rewardXp: 50,
      },
      {
        id: 'daily-roulette-1',
        title: 'Lancer la Roulette Intelligente',
        period: 'daily',
        progress: spinHistory.length,
        target: 1,
        rewardTokens: 20,
        rewardXp: 35,
      },
      {
        id: 'weekly-bluff-2',
        title: 'Réussir 2 duels Bluff ou Vérité',
        period: 'weekly',
        progress: bluffWins,
        target: 2,
        rewardTokens: 55,
        rewardXp: 90,
      },
      {
        id: 'weekly-synergy-1',
        title: 'Activer une combinaison Poker (Paire / Quinte)',
        period: 'weekly',
        progress: synergies.length,
        target: 1,
        rewardTokens: 60,
        rewardXp: 110,
      },
    ],
    [bluffWins, profile.flippedCardIds.length, spinHistory.length, synergies.length]
  );

  const handleDeal = useCallback(
    async (randomMode = false) => {
      casinoSounds.playShuffle(a11y.soundEnabled);

      let nextDeal: DealResult;
      if (health) {
        try {
          const remoteDeal = await requestPythonSklearnDeal(effectivePack, profile, randomMode);
          nextDeal = remoteDeal;
        } catch {
          nextDeal = dealAdaptiveHand(effectivePack, profile, { randomMode });
        }
      } else {
        nextDeal = dealAdaptiveHand(effectivePack, profile, { randomMode });
      }

      const hasHighTier = nextDeal.hand.some(
        (c) => c.rarity === 'epique' || c.rarity === 'legendaire'
      );

      setProfile((prev) => ({
        ...prev,
        drawCount: prev.drawCount + 1,
        pityCounter: hasHighTier ? 0 : prev.pityCounter + 1,
      }));
      setDeal(nextDeal);
      setActiveHandFlipIds([]);
      setLiveAnnouncement(
        randomMode
          ? 'Coup de Poker : 3 cartes tirées de façon purement aléatoire.'
          : `Nouveau tirage adaptatif du Croupier. ${nextDeal.dealerMessage}`
      );
      const evtPayload = { randomMode, cardIds: nextDeal.hand.map((c) => c.id) };
      onEvent?.({ type: 'deal_drawn', payload: evtPayload });
      void sendBackendEvent(pack.id, 'deal_drawn', evtPayload, session?.accessToken);
    },
    [a11y.soundEnabled, effectivePack, health, onEvent, pack.id, profile, session?.accessToken]
  );

  const handleFlipCard = useCallback(
    (card: CasinoCard) => {
      casinoSounds.playCardFlip(a11y.soundEnabled);
      setActiveHandFlipIds((prev) =>
        prev.includes(card.id) ? prev.filter((id) => id !== card.id) : [...prev, card.id]
      );

      const isNewFlip = !profile.flippedCardIds.includes(card.id);
      if (isNewFlip) {
        setXp((prev) => prev + 15);
        appendHistory(`Découverte : ${card.title}`, 0, 15, 'card');
      }

      setProfile((prev) => {
        if (prev.flippedCardIds.includes(card.id)) return prev;
        return {
          ...prev,
          flippedCardIds: [...prev.flippedCardIds, card.id],
        };
      });

      setLiveAnnouncement(`Carte retournée : ${card.title}, catégorie ${card.category}.`);
      const payload = { cardId: card.id, title: card.title };
      onEvent?.({ type: 'card_flipped', payload });
      void sendBackendEvent(pack.id, 'card_flipped', payload, session?.accessToken);
    },
    [a11y.soundEnabled, appendHistory, onEvent, pack.id, profile.flippedCardIds, session?.accessToken]
  );

  const handleCollectCard = useCallback(
    (card: CasinoCard) => {
      if (profile.collectedCardIds.includes(card.id)) return;
      casinoSounds.playChipBet(a11y.soundEnabled);

      setProfile((prev) => {
        const updated = updateMasteryBKT(prev, card.category, true, false);
        return {
          ...updated,
          tokens: updated.tokens + card.tokenReward,
          totalEarned: updated.totalEarned + card.tokenReward,
          collectedCardIds: [...updated.collectedCardIds, card.id],
        };
      });

      setXp((prev) => prev + 35);
      appendHistory(`Carte collectée : ${card.title}`, card.tokenReward, 35, 'card');
      showFeedbackToast(`+${card.tokenReward} ${pack.tokenLabel} & +35 XP (${card.title})`);
      setLiveAnnouncement(
        `Carte ${card.title} ajoutée à votre Deck ! +${card.tokenReward} ${pack.tokenLabel}.`
      );
      const payload = { cardId: card.id, reward: card.tokenReward };
      onEvent?.({ type: 'card_collected', payload });
      void sendBackendEvent(pack.id, 'card_collected', payload, session?.accessToken);
    },
    [
      a11y.soundEnabled,
      appendHistory,
      onEvent,
      pack.id,
      pack.tokenLabel,
      profile.collectedCardIds,
      session?.accessToken,
      showFeedbackToast,
    ]
  );

  const handleResolveBluff = useCallback(
    (result: {
      card: CasinoCard;
      stake: number;
      guessedTrue: boolean;
      isCorrect: boolean;
      netDelta: number;
    }) => {
      if (result.isCorrect) {
        casinoSounds.playWinJackpot(a11y.soundEnabled);
        setBluffWins((prev) => prev + 1);
        setXp((prev) => prev + 55);
        appendHistory(`Bluff gagné : ${result.card.title}`, result.netDelta, 55, 'bluff');
        showFeedbackToast(`Bluff réussi ! +${result.netDelta} jetons & +55 XP`);
      } else {
        casinoSounds.playSoftMiss(a11y.soundEnabled);
        setXp((prev) => prev + 10);
        appendHistory(`Apprentissage Bluff : ${result.card.title}`, result.netDelta, 10, 'bluff');
        showFeedbackToast(`Mise perdue, mais +10 XP de progression BKT !`, 'info');
      }

      setProfile((prev) => {
        const updated = updateMasteryBKT(
          prev,
          result.card.category,
          result.isCorrect,
          result.isCorrect && !result.card.bluff.isTrue
        );

        let nextTokens = Math.max(0, updated.tokens + result.netDelta);
        if (nextTokens < 10) {
          nextTokens += 15;
        }

        const nextCollected =
          result.isCorrect && !updated.collectedCardIds.includes(result.card.id)
            ? [...updated.collectedCardIds, result.card.id]
            : updated.collectedCardIds;

        return {
          ...updated,
          tokens: nextTokens,
          totalStaked: updated.totalStaked + result.stake,
          totalEarned:
            result.netDelta > 0 ? updated.totalEarned + result.netDelta : updated.totalEarned,
          collectedCardIds: nextCollected,
        };
      });

      setLiveAnnouncement(
        result.isCorrect
          ? `Bluff résolu avec succès ! Gain net de ${result.netDelta} ${pack.tokenLabel}.`
          : `Défi manqué. Explication révélée et profil IA ajusté.`
      );
      const payload = {
        cardId: result.card.id,
        stake: result.stake,
        isCorrect: result.isCorrect,
        netDelta: result.netDelta,
      };
      onEvent?.({ type: 'bluff_resolved', payload });
      void sendBackendEvent(pack.id, 'bluff_resolved', payload, session?.accessToken);
    },
    [
      a11y.soundEnabled,
      appendHistory,
      onEvent,
      pack.id,
      pack.tokenLabel,
      session?.accessToken,
      showFeedbackToast,
    ]
  );

  const handleRouletteResult = useCallback(
    (slice: WheelSlice) => {
      casinoSounds.playWinJackpot(a11y.soundEnabled);
      setProfile((prev) => ({
        ...prev,
        tokens: prev.tokens + slice.tokensDelta,
        totalEarned: prev.totalEarned + slice.tokensDelta,
      }));
      setXp((prev) => prev + slice.xpDelta);
      const nowStr = new Date().toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setSpinHistory((prev) => [
        {
          id: `spin-${Date.now()}`,
          sliceLabel: slice.label,
          rewardText: `+${slice.tokensDelta} / +${slice.xpDelta} XP`,
          probabilityPercent: slice.probability,
          timestamp: nowStr,
        },
        ...prev,
      ]);
      appendHistory(`Roulette : ${slice.shortLabel}`, slice.tokensDelta, slice.xpDelta, 'roulette');
      showFeedbackToast(`Roulette : ${slice.label} !`);
      setLiveAnnouncement(`Résultat de la roulette : ${slice.label}.`);
      void sendBackendEvent(pack.id, 'roulette_spun', { slice: slice.id }, session?.accessToken);
    },
    [a11y.soundEnabled, appendHistory, pack.id, session?.accessToken, showFeedbackToast]
  );

  const handleClaimChallenge = useCallback(
    (ch: ChallengeItem) => {
      if (claimedChallenges.includes(ch.id) || ch.progress < ch.target) return;
      casinoSounds.playWinJackpot(a11y.soundEnabled);
      setClaimedChallenges((prev) => [...prev, ch.id]);
      setProfile((prev) => ({
        ...prev,
        tokens: prev.tokens + ch.rewardTokens,
        totalEarned: prev.totalEarned + ch.rewardTokens,
      }));
      setXp((prev) => prev + ch.rewardXp);
      appendHistory(`Défi validé : ${ch.title}`, ch.rewardTokens, ch.rewardXp, 'challenge');
      showFeedbackToast(`Défi accompli ! +${ch.rewardTokens} jetons & +${ch.rewardXp} XP`);
      setLiveAnnouncement(`Défi validé : ${ch.title}.`);
    },
    [a11y.soundEnabled, appendHistory, claimedChallenges, showFeedbackToast]
  );

  const handleClaimSynergy = useCallback(
    (synergy: SynergyBonus) => {
      if (claimedSynergies.includes(synergy.id)) return;
      casinoSounds.playWinJackpot(a11y.soundEnabled);
      setClaimedSynergies((prev) => [...prev, synergy.id]);
      setProfile((prev) => ({
        ...prev,
        tokens: prev.tokens + synergy.bonusTokens,
        totalEarned: prev.totalEarned + synergy.bonusTokens,
      }));
      setXp((prev) => prev + 60);
      appendHistory(`Synergie : ${synergy.name}`, synergy.bonusTokens, 60, 'synergy');
      showFeedbackToast(`Synergie ${synergy.name} : +${synergy.bonusTokens} jetons & +60 XP !`);
      setLiveAnnouncement(
        `Synergie ${synergy.name} encaissée : +${synergy.bonusTokens} ${pack.tokenLabel}.`
      );
      onEvent?.({ type: 'synergy_unlocked', payload: { synergyId: synergy.id } });
    },
    [a11y.soundEnabled, appendHistory, claimedSynergies, onEvent, pack.tokenLabel, showFeedbackToast]
  );

  const handleSelectAvatar = (avatarId: DealerAvatarId) => {
    casinoSounds.playChipBet(a11y.soundEnabled);
    setProfile((prev) => ({ ...prev, avatarId }));
    setLiveAnnouncement(`Avatar du Croupier changé pour ${DEALER_AVATARS[avatarId].name}.`);
  };

  const handleChangePreferredLevel = (lvl: ExplanationLevel | 'auto') => {
    setProfile((prev) => ({ ...prev, preferredLevel: lvl }));
    setLiveAnnouncement(`Niveau d’explication défini sur : ${lvl}.`);
  };

  const handleGenerateAiCard = async () => {
    setLlmError(null);
    setIsGeneratingCard(true);
    try {
      let generated: CasinoCard;
      let sourceLabel = 'Gemini';

      if (llmApiKey.trim().startsWith('AIza')) {
        generated = await generateBonusCardWithGemini(llmApiKey, effectivePack, profile);
      } else if (health) {
        const res = await forgeCardViaBackend(
          effectivePack,
          profile,
          llmApiKey,
          session?.accessToken
        );
        generated = res.card;
        sourceLabel = res.source;
      } else {
        throw new Error('Connectez FastAPI ou fournissez une clé API Gemini / OpenAI.');
      }

      casinoSounds.playWinJackpot(a11y.soundEnabled);
      setCustomCards((prev) => [...prev, generated]);
      setDeal((prev) => ({
        ...prev,
        hand: [generated, ...prev.hand.slice(0, 2)],
        recommendedCardId: generated.id,
        dealerMessage: `${DEALER_AVATARS[profile.avatarId].name} (${sourceLabel}) a forgé : « ${generated.title} » !`,
      }));
      setActiveHandFlipIds((prev) => [...prev, generated.id]);
      showFeedbackToast(`Carte forgée (${sourceLabel}) : ${generated.title}`);
      setLiveAnnouncement(`Nouvelle carte forgée (${sourceLabel}) : ${generated.title}.`);
      onEvent?.({ type: 'ai_card_generated', payload: { cardId: generated.id, source: sourceLabel } });
    } catch (err) {
      setLlmError(
        err instanceof Error ? err.message : 'Impossible de forger une carte pour le moment.'
      );
    } finally {
      setIsGeneratingCard(false);
    }
  };

  useEffect(() => {
    let buffer: string[] = [];

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (isInput) return;

      if (!bluffCard && activeTab === 'cards') {
        if (e.key === '1' && deal.hand[0]) {
          handleFlipCard(deal.hand[0]);
        } else if (e.key === '2' && deal.hand[1]) {
          handleFlipCard(deal.hand[1]);
        } else if (e.key === '3' && deal.hand[2]) {
          handleFlipCard(deal.hand[2]);
        } else if (e.key.toLowerCase() === 'd') {
          void handleDeal(false);
        } else if (e.key.toLowerCase() === 'r') {
          void handleDeal(true);
        }
      }

      const normalized = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      buffer = [...buffer, normalized].slice(-KONAMI_SEQUENCE.length);
      if (
        buffer.length === KONAMI_SEQUENCE.length &&
        buffer.every((val, idx) => val === KONAMI_SEQUENCE[idx])
      ) {
        if (pack.secretCard && !customCards.some((c) => c.id === pack.secretCard?.id)) {
          const secret = pack.secretCard;
          casinoSounds.playWinJackpot(a11y.soundEnabled);
          setCustomCards((prev) => [...prev, secret]);
          setProfile((prev) => ({
            ...prev,
            collectedCardIds: prev.collectedCardIds.includes(secret.id)
              ? prev.collectedCardIds
              : [...prev.collectedCardIds, secret.id],
            tokens: prev.tokens + secret.tokenReward,
            unlockedEasterEggs: [...prev.unlockedEasterEggs, 'konami-cgi-50'],
          }));
          setXp((prev) => prev + 100);
          appendHistory(`Easter Egg : ${secret.title}`, secret.tokenReward, 100, 'easter_egg');
          showFeedbackToast(`Konami Code ! Carte légendaire « ${secret.title} » débloquée !`);
          setLiveAnnouncement(
            `Easter Egg Konami débloqué ! Carte légendaire « ${secret.title} » ajoutée à votre Deck.`
          );
          onEvent?.({ type: 'easter_egg_unlocked', payload: { id: 'konami-cgi-50' } });
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    a11y.soundEnabled,
    activeTab,
    appendHistory,
    bluffCard,
    customCards,
    deal.hand,
    handleDeal,
    handleFlipCard,
    onEvent,
    pack.secretCard,
    showFeedbackToast,
  ]);

  const avatar = DEALER_AVATARS[profile.avatarId];
  const pityPct = Math.min(100, Math.round((profile.pityCounter / 5) * 100));
  const xpProgressPct = Math.min(100, Math.round(((xp % 200) / 200) * 100));

  const sidebarItems: Array<{ id: AppTab; label: string; icon: React.ReactNode }> = [
    { id: 'cards', label: navLabels.cards, icon: <Sparkles size={17} aria-hidden="true" /> },
    { id: 'roulette', label: navLabels.roulette, icon: <Compass size={17} aria-hidden="true" /> },
    { id: 'profile', label: navLabels.profile, icon: <User size={17} aria-hidden="true" /> },
    { id: 'leaderboard', label: navLabels.leaderboard, icon: <Trophy size={17} aria-hidden="true" /> },
    { id: 'assistant', label: navLabels.assistant, icon: <Bot size={17} aria-hidden="true" /> },
    {
      id: 'collection',
      label: `${navLabels.collection} (${profile.collectedCardIds.length})`,
      icon: <Layers size={17} aria-hidden="true" />,
    },
  ];

  return (
    <MotionConfig reducedMotion={a11y.reducedMotion ? 'always' : 'user'}>
      <section
        className="casino-root"
        data-theme={a11y.themeMode}
        data-high-contrast={a11y.highContrast}
        data-reduced-motion={a11y.reducedMotion}
        data-dyslexic={a11y.dyslexicFont}
        data-large-text={a11y.largeText}
        aria-label={`Workspace ergonomique All-In UX : ${pack.name}`}
      >
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {liveAnnouncement}
        </div>

        <div className="ergo-shell">
          {/* Barre latérale ergonomique (façon LearnWorld / Nebula) */}
          <aside className="ergo-sidebar" aria-label="Navigation principale du module">
            <div>
              <div className="ergo-brand-row" style={{ marginBottom: '1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <span
                    aria-hidden="true"
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 10,
                      background: 'linear-gradient(135deg, #6366f1, #ec4899)',
                      display: 'grid',
                      placeItems: 'center',
                      fontWeight: 900,
                    }}
                  >
                    ♠
                  </span>
                  <div>
                    <div style={{ fontWeight: 900, fontSize: '0.98rem', color: '#ffffff' }}>
                      All-In UX
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'rgba(248,250,252,0.72)' }}>
                      CGI • 50 ans
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="lang-chip"
                  aria-label={
                    a11y.themeMode === 'dark'
                      ? TRANSLATIONS[language].topbar.lightMode
                      : TRANSLATIONS[language].topbar.darkMode
                  }
                  title={
                    a11y.themeMode === 'dark'
                      ? TRANSLATIONS[language].topbar.lightMode
                      : TRANSLATIONS[language].topbar.darkMode
                  }
                  onClick={() =>
                    setA11y((prev) => ({
                      ...prev,
                      themeMode: prev.themeMode === 'dark' ? 'light' : 'dark',
                    }))
                  }
                >
                  {a11y.themeMode === 'dark' ? (
                    <Sun size={16} aria-hidden="true" />
                  ) : (
                    <Moon size={16} aria-hidden="true" />
                  )}
                </button>
              </div>

              <div
                style={{ display: 'flex', gap: '0.25rem', marginBottom: '0.85rem' }}
                role="group"
                aria-label="Langue"
              >
                {(['fr', 'en', 'es'] as LanguageCode[]).map((code) => (
                  <button
                    key={code}
                    type="button"
                    className="lang-chip"
                    aria-pressed={language === code}
                    onClick={() => setLanguage(code)}
                  >
                    {code.toUpperCase()}
                  </button>
                ))}
              </div>

              <nav className="ergo-nav-list" aria-label="Sections de l'expérience">
                {sidebarItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="ergo-nav-btn"
                    aria-current={activeTab === item.id ? 'page' : undefined}
                    onClick={() => setActiveTab(item.id)}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                ))}

                {onTrigger404 && (
                  <button type="button" className="ergo-nav-btn" onClick={onTrigger404}>
                    <AlertTriangle size={17} aria-hidden="true" />
                    <span>{navLabels.page404}</span>
                  </button>
                )}
              </nav>
            </div>

            {/* Mini carte profil + Connexion/Déconnexion en bas de sidebar */}
            <div>
              <div className="ergo-sidebar-footer">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.5rem' }}>
                  <span aria-hidden="true" style={{ fontSize: '1.3rem' }}>
                    {avatar.badge}
                  </span>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '0.86rem', color: '#ffffff' }}>
                      {username}
                    </div>
                    <div style={{ fontSize: '0.74rem', color: '#fde047', fontWeight: 700 }}>
                      ⚡ {TRANSLATIONS[language].topbar.levelLabel} {level} • {xp} XP
                    </div>
                  </div>
                </div>
                <div className="progress-track" aria-hidden="true">
                  <div className="progress-fill" style={{ width: `${xpProgressPct}%` }} />
                </div>
              </div>

              <AuthBanner
                session={session}
                health={health}
                onSessionChange={setSession}
              />
            </div>
          </aside>

          {/* Zone principale ergonomique */}
          <div className="ergo-main">
            <header className="casino-header">
              <div className="casino-title-block">
                <div className="casino-badge-row">
                  <span className="pill-badge">
                    <Sparkles size={13} aria-hidden="true" />
                    {navLabels[activeTab]}
                  </span>
                  <span className="pill-badge pill-badge--safe">
                    <ShieldCheck size={13} aria-hidden="true" />
                    {TRANSLATIONS[language].topbar.zeroMoney}
                  </span>
                </div>
                <h2>{pack.name}</h2>
                <p style={{ margin: 0, color: 'var(--text-secondary)', maxWidth: '640px' }}>
                  {pack.description}
                </p>
              </div>

              <div className="hud-stats">
                <motion.div className="stat-chip" whileHover={{ scale: 1.03 }}>
                  <span className="stat-chip-label">{pack.tokenLabel}</span>
                  <span className="stat-chip-value">
                    <Coins
                      size={16}
                      style={{ verticalAlign: '-2px', marginRight: '4px' }}
                      aria-hidden="true"
                    />
                    {profile.tokens}
                  </span>
                </motion.div>
                <motion.div className="stat-chip" whileHover={{ scale: 1.03 }}>
                  <span className="stat-chip-label">
                    {TRANSLATIONS[language].topbar.levelLabel} {level}
                  </span>
                  <span className="stat-chip-value">{xp} XP</span>
                </motion.div>
                <motion.div className="stat-chip" whileHover={{ scale: 1.03 }}>
                  <span className="stat-chip-label">Badges</span>
                  <span className="stat-chip-value">
                    <Trophy
                      size={15}
                      style={{ verticalAlign: '-2px', marginRight: '4px' }}
                      aria-hidden="true"
                    />
                    {unlockedBadgesCount}/{badges.length}
                  </span>
                </motion.div>
              </div>
            </header>

            <AnimatePresence mode="wait">
              {activeTab === 'cards' && (
                <motion.div
                  key="cards-view"
                  className="casino-layout"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                >
                  <div>
                    <div className="table-toolbar">
                      <div className="table-actions">
                        <button
                          type="button"
                          className="btn-primary"
                          onClick={() => void handleDeal(false)}
                        >
                          <RefreshCw size={17} aria-hidden="true" />
                          Distribuer (Sabot IA — D)
                        </button>

                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => void handleDeal(true)}
                        >
                          <Dices size={17} aria-hidden="true" />
                          Coup de Poker (Aléatoire — R)
                        </button>
                      </div>

                      <div className="pity-box">
                        <div className="pity-label-row">
                          <span>Compteur de Sabot (Pity Timer)</span>
                          <strong>{profile.pityCounter}/5 avant garantie</strong>
                        </div>
                        <div className="progress-track" aria-hidden="true">
                          <motion.div
                            className="progress-fill"
                            animate={{ width: `${pityPct}%` }}
                            transition={{ duration: 0.35 }}
                          />
                        </div>
                      </div>
                    </div>

                    <motion.div
                      key={deal.dealerMessage}
                      className="dealer-banner"
                      role="status"
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.22 }}
                    >
                      <div className="dealer-avatar-badge" aria-hidden="true">
                        {avatar.badge}
                      </div>
                      <div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--accent-gold)', fontWeight: 800 }}>
                          {avatar.name} • {avatar.title}
                        </div>
                        <div style={{ fontSize: '0.94rem' }}>{deal.dealerMessage}</div>
                      </div>
                    </motion.div>

                    <div className="cards-hand-grid">
                      {deal.hand.map((card, idx) => (
                        <FlipCard
                          key={`${deal.hand.map((c) => c.id).join('-')}-${card.id}`}
                          card={card}
                          index={idx}
                          isFlipped={activeHandFlipIds.includes(card.id)}
                          isCollected={profile.collectedCardIds.includes(card.id)}
                          isRecommended={card.id === deal.recommendedCardId}
                          adaptiveLevel={resolveExplanationLevel(profile, card)}
                          tokenLabel={pack.tokenLabel}
                          onFlip={handleFlipCard}
                          onCollect={handleCollectCard}
                          onOpenBluff={setBluffCard}
                        />
                      ))}
                    </div>
                  </div>

                  <CroupierPanel
                    profile={profile}
                    weights={deal.weights}
                    llmApiKey={llmApiKey}
                    isGeneratingCard={isGeneratingCard}
                    llmError={llmError}
                    backendOnline={Boolean(health)}
                    onSelectAvatar={handleSelectAvatar}
                    onChangePreferredLevel={handleChangePreferredLevel}
                    onLlmApiKeyChange={setLlmApiKey}
                    onGenerateAiCard={() => void handleGenerateAiCard()}
                  />
                </motion.div>
              )}

              {activeTab === 'roulette' && (
                <motion.div
                  key="roulette-view"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                >
                  <SmartRoulette
                    pack={effectivePack}
                    profile={profile}
                    reducedMotion={a11y.reducedMotion}
                    spinHistory={spinHistory}
                    language={language}
                    onSpinResult={handleRouletteResult}
                    onOpenCards={() => setActiveTab('cards')}
                  />
                </motion.div>
              )}

              {activeTab === 'profile' && (
                <motion.div
                  key="profile-view"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                >
                  <ProfileDashboard
                    username={username}
                    pack={effectivePack}
                    profile={profile}
                    xp={xp}
                    level={level}
                    streakDays={streakDays}
                    badges={badges}
                    rewardHistory={rewardHistory}
                    language={language}
                  />
                </motion.div>
              )}

              {activeTab === 'leaderboard' && (
                <motion.div
                  key="leaderboard-view"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                >
                  <LeaderboardChallenges
                    username={username}
                    xp={xp}
                    level={level}
                    badgesCount={unlockedBadgesCount}
                    profile={profile}
                    entries={leaderboardEntries}
                    challenges={challenges}
                    claimedChallengeIds={claimedChallenges}
                    language={language}
                    onClaimChallenge={handleClaimChallenge}
                  />
                </motion.div>
              )}

              {activeTab === 'assistant' && (
                <motion.div
                  key="assistant-view"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                >
                  <AiCopilotView
                    pack={effectivePack}
                    profile={profile}
                    xp={xp}
                    level={level}
                    badgesCount={unlockedBadgesCount}
                    language={language}
                    openAiKey={llmApiKey}
                    onNavigateTab={setActiveTab}
                  />
                </motion.div>
              )}

              {activeTab === 'collection' && (
                <motion.div
                  key="collection-view"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                >
                  <DeckCollection
                    pack={effectivePack}
                    allCards={allCards}
                    profile={profile}
                    synergies={synergies}
                    claimedSynergyIds={claimedSynergies}
                    onClaimSynergy={handleClaimSynergy}
                    onOpenBluff={setBluffCard}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        <AnimatePresence>
          {bluffCard && (
            <BluffDuelModal
              card={bluffCard}
              availableTokens={profile.tokens}
              tokenLabel={pack.tokenLabel}
              onClose={() => setBluffCard(null)}
              onResolve={handleResolveBluff}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {toast && (
            <motion.div
              className="ergo-toast"
              role="status"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
            >
              <CheckCircle2 size={18} color="#34d399" aria-hidden="true" />
              <span>{toast.message}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </MotionConfig>
  );
};
