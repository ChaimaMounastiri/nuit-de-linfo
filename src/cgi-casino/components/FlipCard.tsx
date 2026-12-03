import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  Coins,
  FlipHorizontal,
  ShieldAlert,
  Sparkles,
  Star,
} from 'lucide-react';
import { RARITY_LABELS } from '../ai/adaptiveEngine';
import { CardSuit, CasinoCard, ExplanationLevel } from '../types';

const SUIT_SYMBOLS: Record<CardSuit, { symbol: string; label: string }> = {
  coeur: { symbol: '♥', label: 'Cœur' },
  carreau: { symbol: '♦', label: 'Carreau' },
  pique: { symbol: '♠', label: 'Pique' },
  trefle: { symbol: '♣', label: 'Trèfle' },
};

const LEVEL_LABELS: Record<ExplanationLevel, string> = {
  debutant: 'Débutant',
  confirme: 'Confirmé',
  expert: 'Expert',
};

interface FlipCardProps {
  card: CasinoCard;
  index: number;
  isFlipped: boolean;
  isCollected: boolean;
  isRecommended: boolean;
  adaptiveLevel: ExplanationLevel;
  tokenLabel: string;
  onFlip: (card: CasinoCard) => void;
  onCollect: (card: CasinoCard) => void;
  onOpenBluff: (card: CasinoCard) => void;
}

export const FlipCard: React.FC<FlipCardProps> = ({
  card,
  index,
  isFlipped,
  isCollected,
  isRecommended,
  adaptiveLevel,
  tokenLabel,
  onFlip,
  onCollect,
  onOpenBluff,
}) => {
  const [manualLevel, setManualLevel] = useState<ExplanationLevel | null>(null);
  const activeLevel = manualLevel ?? adaptiveLevel;
  const suitInfo = SUIT_SYMBOLS[card.suit];

  return (
    <motion.article
      className="tcg-card-scene"
      initial={{ opacity: 0, y: 16, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.28, delay: index * 0.07 }}
      whileHover={{ y: -4 }}
      aria-label={`Carte ${index + 1} : ${isFlipped ? card.title : 'face cachée'}`}
    >
      <div className={`tcg-card ${isFlipped ? 'tcg-card--flipped' : ''}`}>
        {/* FACE AVANT (Dos de carte Casino avant retournement) */}
        <div className={`tcg-face tcg-face--front rarity-${card.rarity}`}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '0.5rem',
            }}
          >
            <span className={`rarity-pill rarity-pill--${card.rarity}`}>
              {RARITY_LABELS[card.rarity]}
            </span>
            <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', fontWeight: 700 }}>
              {suitInfo.symbol} {card.category}
            </span>
          </div>

          <div>
            {isRecommended && (
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  padding: '0.25rem 0.65rem',
                  borderRadius: '999px',
                  background: 'rgba(250, 204, 21, 0.2)',
                  color: 'var(--accent-gold)',
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  marginBottom: '0.4rem',
                }}
              >
                <Sparkles size={14} aria-hidden="true" />
                Conseillée par le Croupier IA
              </div>
            )}

            <div className="card-suit-emblem" aria-hidden="true">
              {suitInfo.symbol}
            </div>

            <h3 style={{ margin: '0.35rem 0', fontSize: '1.15rem', fontWeight: 800 }}>
              Carte #{index + 1} — Mystère du Sabot
            </h3>
            <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              Niveau IA préparé : <strong>{LEVEL_LABELS[adaptiveLevel]}</strong> • Récompense : +
              {card.tokenReward} {tokenLabel}
            </p>
          </div>

          <button
            type="button"
            className="btn-primary"
            aria-pressed={isFlipped}
            onClick={() => onFlip(card)}
          >
            <FlipHorizontal size={18} aria-hidden="true" />
            Retourner la carte (Touche {index + 1})
          </button>
        </div>

        {/* FACE ARRIÈRE (Contenu révélé & adapté par l'IA) */}
        <div className={`tcg-face tcg-face--back rarity-${card.rarity}`}>
          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.4rem',
                flexWrap: 'wrap',
              }}
            >
              <span className={`rarity-pill rarity-pill--${card.rarity}`}>
                {card.isAiGenerated && <Sparkles size={12} aria-hidden="true" />}
                {card.isEasterEgg && <Star size={12} aria-hidden="true" />}
                {RARITY_LABELS[card.rarity]}
              </span>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 700 }}>
                {suitInfo.symbol} {suitInfo.label} • {card.category}
              </span>
            </div>

            <h3 style={{ margin: '0.6rem 0 0.3rem', fontSize: '1.1rem', fontWeight: 800 }}>
              {card.title}
            </h3>

            {/* Sélecteur de profondeur IA */}
            <div
              className="level-switcher"
              role="group"
              aria-label={`Niveau d'explication pour ${card.title}`}
            >
              {(['debutant', 'confirme', 'expert'] as ExplanationLevel[]).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  className="level-chip"
                  aria-pressed={activeLevel === lvl}
                  onClick={() => setManualLevel(lvl)}
                >
                  {LEVEL_LABELS[lvl]}
                  {adaptiveLevel === lvl && manualLevel === null ? ' (IA)' : ''}
                </button>
              ))}
            </div>

            <p style={{ margin: '0.45rem 0', fontSize: '0.92rem', color: 'var(--text-primary)' }}>
              {card.levels[activeLevel]}
            </p>

            <div className="card-tip-box">
              <strong>À retenir :</strong> {card.actionableTip}
            </div>
          </div>

          <div className="card-actions-row">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => onOpenBluff(card)}
            >
              <ShieldAlert size={16} aria-hidden="true" />
              Défi Bluff du Croupier (Miser des jetons)
            </button>

            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                type="button"
                className="btn-primary"
                style={{ flex: 1 }}
                disabled={isCollected}
                onClick={() => onCollect(card)}
              >
                {isCollected ? (
                  <>
                    <CheckCircle2 size={16} aria-hidden="true" />
                    Dans votre Deck
                  </>
                ) : (
                  <>
                    <Coins size={16} aria-hidden="true" />
                    Collecter (+{card.tokenReward})
                  </>
                )}
              </button>

              <button
                type="button"
                className="btn-ghost"
                aria-label={`Masquer la carte ${card.title}`}
                onClick={() => onFlip(card)}
              >
                Masquer
              </button>
            </div>
          </div>
        </div>
      </div>
    </motion.article>
  );
};
