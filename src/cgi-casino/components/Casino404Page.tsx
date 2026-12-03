import React, { useState } from 'react';
import { ArrowLeft, Dices, Sparkles } from 'lucide-react';
import { CasinoCard } from '../types';

interface Casino404PageProps {
  cards: CasinoCard[];
  onBackToTable: () => void;
  onRescueCard?: (card: CasinoCard) => void;
}

export const Casino404Page: React.FC<Casino404PageProps> = ({
  cards,
  onBackToTable,
  onRescueCard,
}) => {
  const [drawn, setDrawn] = useState<CasinoCard | null>(null);

  const handleDrawEmergency = () => {
    if (cards.length === 0) return;
    const pick = cards[Math.floor(Math.random() * cards.length)];
    setDrawn(pick);
    onRescueCard?.(pick);
  };

  return (
    <section className="casino-404" aria-labelledby="casino-404-heading">
      <p className="pill-badge" style={{ marginBottom: '0.75rem' }}>
        Bonus Casino • Table Fermée
      </p>
      <h2 id="casino-404-heading" className="casino-404-code">
        404 ♠️
      </h2>
      <h3 style={{ margin: '0.25rem 0 0.75rem', fontSize: '1.4rem' }}>
        Carte introuvable dans le sabot !
      </h3>
      <p style={{ maxWidth: '540px', margin: '0 auto 1.5rem', color: 'var(--text-secondary)' }}>
        La table que vous cherchez a été remballée par le croupier. Pas d’inquiétude : tirez une
        carte de repêchage ou revenez directement à la partie principale.
      </p>

      <div style={{ display: 'flex', justifyContent: 'center', gap: '0.85rem', flexWrap: 'wrap' }}>
        <button type="button" className="btn-secondary" onClick={handleDrawEmergency}>
          <Dices size={18} aria-hidden="true" />
          Tirer une carte de repêchage
        </button>

        <button type="button" className="btn-primary" onClick={onBackToTable}>
          <ArrowLeft size={18} aria-hidden="true" />
          Retourner à la Table Principale
        </button>
      </div>

      {drawn && (
        <div
          role="status"
          style={{
            maxWidth: '460px',
            margin: '1.5rem auto 0',
            padding: '1rem',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--accent-gold)',
            background: 'rgba(16, 42, 36, 0.85)',
            textAlign: 'left',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--accent-gold)', fontWeight: 800 }}>
            <Sparkles size={16} aria-hidden="true" />
            Carte de secours tirée : {drawn.title}
          </div>
          <p style={{ margin: '0.45rem 0 0', fontSize: '0.9rem' }}>{drawn.levels.debutant}</p>
        </div>
      )}
    </section>
  );
};
