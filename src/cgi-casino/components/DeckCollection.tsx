import React, { useMemo, useState } from 'react';
import { Award, Layers, ShieldAlert, Sparkles } from 'lucide-react';
import {
  RARITY_LABELS,
  resolveExplanationLevel,
  synthesizeDeckSummary,
} from '../ai/adaptiveEngine';
import { CardRarity, CasinoCard, DeckPack, SynergyBonus, UserProfile } from '../types';

interface DeckCollectionProps {
  pack: DeckPack;
  allCards: CasinoCard[];
  profile: UserProfile;
  synergies: SynergyBonus[];
  claimedSynergyIds: string[];
  onClaimSynergy: (synergy: SynergyBonus) => void;
  onOpenBluff: (card: CasinoCard) => void;
}

export const DeckCollection: React.FC<DeckCollectionProps> = ({
  pack,
  allCards,
  profile,
  synergies,
  claimedSynergyIds,
  onClaimSynergy,
  onOpenBluff,
}) => {
  const [rarityFilter, setRarityFilter] = useState<CardRarity | 'all'>('all');

  const collectedCards = useMemo(
    () => allCards.filter((c) => profile.collectedCardIds.includes(c.id)),
    [allCards, profile.collectedCardIds]
  );

  const filteredCards = useMemo(() => {
    if (rarityFilter === 'all') return collectedCards;
    return collectedCards.filter((c) => c.rarity === rarityFilter);
  }, [collectedCards, rarityFilter]);

  const summary = useMemo(
    () => synthesizeDeckSummary(pack, collectedCards, profile),
    [pack, collectedCards, profile]
  );

  return (
    <div style={{ display: 'grid', gap: '1.5rem' }}>
      {/* Synthèse IA du Deck */}
      <section
        aria-label="Synthèse IA de votre deck"
        style={{
          padding: '1.15rem',
          borderRadius: 'var(--radius-lg)',
          border: '1px solid var(--border-brass)',
          background: 'rgba(16, 42, 36, 0.75)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
          <Sparkles size={18} color="#facc15" aria-hidden="true" />
          <h3 style={{ margin: 0 }}>Synthèse IA de votre Deck</h3>
        </div>
        <p style={{ margin: '0 0 0.65rem', fontWeight: 700 }}>{summary.headline}</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.75rem' }}>
          <span className="pill-badge pill-badge--safe">
            Point fort : {summary.strongestCategory}
          </span>
          <span className="pill-badge">Prochaine cible IA : {summary.nextFocusCategory}</span>
        </div>
        <ul style={{ margin: 0, paddingLeft: '1.2rem', color: 'var(--text-secondary)' }}>
          {summary.takeaways.map((tip, idx) => (
            <li key={idx}>{tip}</li>
          ))}
        </ul>
      </section>

      {/* Combinaisons / Synergies Poker */}
      <section aria-label="Combinaisons et synergies du deck">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
          <Award size={18} color="#facc15" aria-hidden="true" />
          <h3 style={{ margin: 0 }}>Combinaisons Poker &amp; Synergies TCG ({synergies.length})</h3>
        </div>

        {synergies.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>
            Collectez au moins 2 cartes d’un même thème ou 3 enseignes identiques pour déclencher des
            combinaisons (Paire, Brelan, Couleur, Quinte, Carré).
          </p>
        ) : (
          <div className="cards-hand-grid">
            {synergies.map((syn) => {
              const isClaimed = claimedSynergyIds.includes(syn.id);
              return (
                <div key={syn.id} className="synergy-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="pill-badge">{syn.pokerRank}</span>
                    <strong style={{ color: 'var(--accent-gold)' }}>
                      +{syn.bonusTokens} {pack.tokenLabel}
                    </strong>
                  </div>
                  <h4 style={{ margin: '0.5rem 0 0.25rem' }}>{syn.name}</h4>
                  <p style={{ margin: '0 0 0.75rem', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                    {syn.description}
                  </p>
                  <button
                    type="button"
                    className={isClaimed ? 'btn-ghost' : 'btn-primary'}
                    disabled={isClaimed}
                    onClick={() => onClaimSynergy(syn)}
                  >
                    {isClaimed ? 'Bonus encaissé' : `Encaisser +${syn.bonusTokens} jetons`}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Classeur de cartes */}
      <section aria-label="Classeur des cartes collectées">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.75rem',
            marginBottom: '0.85rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Layers size={18} color="#facc15" aria-hidden="true" />
            <h3 style={{ margin: 0 }}>
              Votre Classeur ({collectedCards.length}/{allCards.length})
            </h3>
          </div>

          <div className="level-switcher" role="group" aria-label="Filtrer la collection par rareté">
            {(['all', 'commune', 'rare', 'epique', 'legendaire'] as const).map((r) => (
              <button
                key={r}
                type="button"
                className="level-chip"
                aria-pressed={rarityFilter === r}
                onClick={() => setRarityFilter(r)}
              >
                {r === 'all' ? 'Toutes' : RARITY_LABELS[r]}
              </button>
            ))}
          </div>
        </div>

        {filteredCards.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>
            Aucune carte collectée dans ce filtre pour le moment. Retournez à la Table de jeu !
          </p>
        ) : (
          <div className="collection-grid">
            {filteredCards.map((card) => {
              const lvl = resolveExplanationLevel(profile, card);
              return (
                <article
                  key={card.id}
                  className={`tcg-face rarity-${card.rarity}`}
                  style={{ minHeight: '260px', position: 'relative', transform: 'none' }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.4rem' }}>
                      <span className={`rarity-pill rarity-pill--${card.rarity}`}>
                        {RARITY_LABELS[card.rarity]}
                      </span>
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {card.category}
                      </span>
                    </div>
                    <h4 style={{ margin: '0.6rem 0 0.35rem' }}>{card.title}</h4>
                    <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', margin: 0 }}>
                      {card.levels[lvl]}
                    </p>
                  </div>

                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ marginTop: '0.85rem' }}
                    onClick={() => onOpenBluff(card)}
                  >
                    <ShieldAlert size={15} aria-hidden="true" />
                    Rejouer le Duel Bluff
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
