import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Dices, History, Sparkles, Trophy } from 'lucide-react';
import { LanguageCode, TRANSLATIONS } from '../i18n/translations';
import { DeckPack, SpinHistoryEntry, UserProfile } from '../types';

export interface WheelSlice {
  id: string;
  label: string;
  shortLabel: string;
  probability: number; // Somme = 100
  color: string;
  tokensDelta: number;
  xpDelta: number;
  challengePrompt?: string;
}

const WHEEL_SLICES: WheelSlice[] = [
  {
    id: 'focus-25',
    label: '+25 Jetons & +20 XP',
    shortLabel: '+25 Jetons',
    probability: 26,
    color: '#2563eb',
    tokensDelta: 25,
    xpDelta: 20,
  },
  {
    id: 'xp-boost',
    label: 'Boost Savoir (+45 XP)',
    shortLabel: '+45 XP',
    probability: 22,
    color: '#7c3aed',
    tokensDelta: 10,
    xpDelta: 45,
  },
  {
    id: 'ai-challenge',
    label: 'Défi IA Éclair (+35 Jetons / +40 XP)',
    shortLabel: 'Défi IA',
    probability: 18,
    color: '#059669',
    tokensDelta: 35,
    xpDelta: 40,
    challengePrompt: 'Relevez un duel Bluff sur votre catégorie la moins maîtrisée !',
  },
  {
    id: 'lucky-15',
    label: 'Coup de Pouce (+15 Jetons / +15 XP)',
    shortLabel: '+15 Jetons',
    probability: 16,
    color: '#db2777',
    tokensDelta: 15,
    xpDelta: 15,
  },
  {
    id: 'double-synergy',
    label: 'Trésor Stratège (+50 Jetons / +55 XP)',
    shortLabel: '+50 Jetons',
    probability: 10,
    color: '#d97706',
    tokensDelta: 50,
    xpDelta: 55,
  },
  {
    id: 'jackpot-ux',
    label: 'JACKPOT All-In (+90 Jetons / +100 XP)',
    shortLabel: 'JACKPOT',
    probability: 8,
    color: '#eab308',
    tokensDelta: 90,
    xpDelta: 100,
  },
];

interface SmartRouletteProps {
  pack: DeckPack;
  profile: UserProfile;
  reducedMotion: boolean;
  spinHistory: SpinHistoryEntry[];
  language: LanguageCode;
  onSpinResult: (slice: WheelSlice) => void;
  onOpenCards?: () => void;
}

export const SmartRoulette: React.FC<SmartRouletteProps> = ({
  pack,
  profile,
  reducedMotion,
  spinHistory,
  language,
  onSpinResult,
  onOpenCards,
}) => {
  const t = TRANSLATIONS[language].roulette;
  const [rotation, setRotation] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [lastWon, setLastWon] = useState<WheelSlice | null>(null);

  // Recommandation IA basée sur le profil BKT actuel
  const aiRecommendedSlice = useMemo(() => {
    const weakest = Object.values(profile.categoryMastery).sort((a, b) => a.mastery - b.mastery)[0];
    if (profile.tokens < 40) return WHEEL_SLICES[4]; // Trésor Stratège
    if (weakest && weakest.mastery < 0.45) return WHEEL_SLICES[2]; // Défi IA Éclair
    return WHEEL_SLICES[1]; // Boost Savoir
  }, [profile.categoryMastery, profile.tokens]);

  // Géométrie des parts proportionnelles aux probabilités
  const segments = useMemo(() => {
    let currentAngle = 0;
    return WHEEL_SLICES.map((slice) => {
      const sweep = (slice.probability / 100) * 360;
      const startAngle = currentAngle;
      const endAngle = currentAngle + sweep;
      currentAngle = endAngle;
      return { slice, startAngle, endAngle, midAngle: startAngle + sweep / 2 };
    });
  }, []);

  const polarToCartesian = (cx: number, cy: number, r: number, angleDeg: number) => {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  };

  const describeArc = (cx: number, cy: number, r: number, startAngle: number, endAngle: number) => {
    const start = polarToCartesian(cx, cy, r, endAngle);
    const end = polarToCartesian(cx, cy, r, startAngle);
    const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
    return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
  };

  const handleSpin = () => {
    if (isSpinning) return;
    setIsSpinning(true);

    // Tirage pondéré réel selon les probabilités affichées
    let roll = Math.random() * 100;
    let picked = segments[segments.length - 1];
    for (const seg of segments) {
      roll -= seg.slice.probability;
      if (roll <= 0) {
        picked = seg;
        break;
      }
    }

    // Calcul de l'angle cible pour aligner midAngle sous la flèche du haut (0 deg)
    const targetMod = (360 - picked.midAngle) % 360;
    const baseTurns = reducedMotion ? 0 : 360 * 5;
    const nextRotation = rotation - (rotation % 360) + baseTurns + targetMod;

    setRotation(nextRotation);

    const delay = reducedMotion ? 120 : 2500;
    setTimeout(() => {
      setIsSpinning(false);
      setLastWon(picked.slice);
      onSpinResult(picked.slice);
    }, delay);
  };

  return (
    <div style={{ display: 'grid', gap: '1.35rem' }}>
      <div className="dealer-banner" role="status">
        <div className="dealer-avatar-badge" aria-hidden="true">
          🎯
        </div>
        <div>
          <div style={{ fontSize: '0.8rem', color: 'var(--accent-gold)', fontWeight: 800 }}>
            {t.aiAdviceLabel}
          </div>
          <div style={{ fontSize: '0.92rem' }}>
            Case cible idéale pour votre profil : <strong>{aiRecommendedSlice.label}</strong> (
            {aiRecommendedSlice.probability}% de chance).
          </div>
        </div>
      </div>

      <div className="ergo-two-col">
        {/* Roue SVG interactive */}
        <section className="ergo-surface-card" style={{ textAlign: 'center' }} aria-label={t.title}>
          <h3 style={{ margin: '0 0 0.25rem' }}>{t.title}</h3>
          <p style={{ margin: '0 0 1rem', fontSize: '0.86rem', color: 'var(--text-muted)' }}>
            {t.subtitle}
          </p>

          <div className="roulette-stage">
            <div className="roulette-pointer" aria-hidden="true">
              ▼
            </div>
            <motion.svg
              width="300"
              height="300"
              viewBox="0 0 300 300"
              animate={{ rotate: rotation }}
              transition={
                reducedMotion
                  ? { duration: 0.05 }
                  : { duration: 2.4, ease: [0.15, 0.85, 0.25, 1] }
              }
              role="img"
              aria-label="Roue de la roulette intelligente avec probabilités pondérées"
            >
              {segments.map(({ slice, startAngle, endAngle, midAngle }) => {
                const labelPos = polarToCartesian(150, 150, 96, midAngle);
                return (
                  <g key={slice.id}>
                    <path
                      d={describeArc(150, 150, 142, startAngle, endAngle)}
                      fill={slice.color}
                      stroke="#ffffff"
                      strokeWidth="2"
                    />
                    <text
                      x={labelPos.x}
                      y={labelPos.y}
                      fill="#ffffff"
                      fontSize="11"
                      fontWeight="800"
                      textAnchor="middle"
                      dominantBaseline="middle"
                      transform={`rotate(${midAngle}, ${labelPos.x}, ${labelPos.y})`}
                    >
                      {slice.shortLabel}
                    </text>
                  </g>
                );
              })}
              <circle cx="150" cy="150" r="32" fill="#0f172a" stroke="#facc15" strokeWidth="3" />
              <text
                x="150"
                y="151"
                fill="#facc15"
                fontSize="12"
                fontWeight="900"
                textAnchor="middle"
                dominantBaseline="middle"
              >
                SPIN
              </text>
            </motion.svg>
          </div>

          <button
            type="button"
            className="btn-primary"
            style={{ marginTop: '1rem', minWidth: '220px' }}
            disabled={isSpinning}
            onClick={handleSpin}
          >
            <Dices size={18} aria-hidden="true" />
            {isSpinning ? t.spinning : t.spinBtn}
          </button>

          {lastWon && (
            <motion.div
              role="status"
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              style={{
                marginTop: '1rem',
                padding: '0.85rem 1rem',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--accent-gold)',
                background: 'rgba(250, 204, 21, 0.14)',
              }}
            >
              <div style={{ fontWeight: 800, display: 'flex', justifyContent: 'center', gap: '0.4rem' }}>
                <Trophy size={18} color="#facc15" aria-hidden="true" />
                {lastWon.label}
              </div>
              {lastWon.challengePrompt && (
                <div style={{ marginTop: '0.45rem', fontSize: '0.86rem' }}>
                  {lastWon.challengePrompt}{' '}
                  {onOpenCards && (
                    <button type="button" className="level-chip" onClick={onOpenCards}>
                      Aller aux Cartes Mystères
                    </button>
                  )}
                </div>
              )}
            </motion.div>
          )}
        </section>

        {/* Probabilités transparentes + Historique */}
        <div style={{ display: 'grid', gap: '1rem' }}>
          <section className="ergo-surface-card" aria-label="Tableau des probabilités de la roulette">
            <h3 className="panel-section-title">
              <Sparkles size={17} aria-hidden="true" />
              {t.probLabel}s transparentes ({pack.tokenLabel})
            </h3>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '0.45rem' }}>
              {WHEEL_SLICES.map((s) => (
                <li
                  key={s.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '0.45rem 0.65rem',
                    borderRadius: '8px',
                    border:
                      s.id === aiRecommendedSlice.id
                        ? '1px solid var(--accent-gold)'
                        : '1px solid var(--border-subtle)',
                    background: 'var(--surface-soft)',
                    fontSize: '0.84rem',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                    <span
                      aria-hidden="true"
                      style={{
                        width: 12,
                        height: 12,
                        borderRadius: 99,
                        background: s.color,
                        display: 'inline-block',
                      }}
                    />
                    {s.label}
                  </span>
                  <strong style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-gold)' }}>
                    {s.probability}%
                  </strong>
                </li>
              ))}
            </ul>
          </section>

          <section className="ergo-surface-card" aria-label={t.historyTitle}>
            <h3 className="panel-section-title">
              <History size={17} aria-hidden="true" />
              {t.historyTitle}
            </h3>
            {spinHistory.length === 0 ? (
              <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.86rem' }}>
                {t.emptyHistory}
              </p>
            ) : (
              <ul className="ergo-history-list">
                {spinHistory.slice(0, 5).map((entry) => (
                  <li key={entry.id} className="ergo-history-item">
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.85rem' }}>{entry.sliceLabel}</div>
                      <small style={{ color: 'var(--text-muted)' }}>
                        {entry.timestamp} • {entry.probabilityPercent}%
                      </small>
                    </div>
                    <strong style={{ color: 'var(--accent-emerald)', fontSize: '0.82rem' }}>
                      {entry.rewardText}
                    </strong>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
