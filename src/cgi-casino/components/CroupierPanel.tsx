import React, { useState } from 'react';
import { BarChart3, Bot, KeyRound, Sparkles, UserCheck } from 'lucide-react';
import { DEALER_AVATARS, RARITY_LABELS } from '../ai/adaptiveEngine';
import { CardDealWeight, DealerAvatarId, ExplanationLevel, UserProfile } from '../types';

interface CroupierPanelProps {
  profile: UserProfile;
  weights: CardDealWeight[];
  llmApiKey: string;
  isGeneratingCard: boolean;
  llmError: string | null;
  backendOnline: boolean;
  onSelectAvatar: (avatarId: DealerAvatarId) => void;
  onChangePreferredLevel: (level: ExplanationLevel | 'auto') => void;
  onLlmApiKeyChange: (key: string) => void;
  onGenerateAiCard: () => void;
}

export const CroupierPanel: React.FC<CroupierPanelProps> = ({
  profile,
  weights,
  llmApiKey,
  isGeneratingCard,
  llmError,
  backendOnline,
  onSelectAvatar,
  onChangePreferredLevel,
  onLlmApiKeyChange,
  onGenerateAiCard,
}) => {
  const [showGeminiDrawer, setShowGeminiDrawer] = useState(false);
  const [showAllWeights, setShowAllWeights] = useState(false);

  const sortedWeights = [...weights].sort((a, b) => b.probabilityPercent - a.probabilityPercent);
  const displayedWeights = showAllWeights ? sortedWeights : sortedWeights.slice(0, 4);

  return (
    <aside className="croupier-panel" aria-label="Panneau du Croupier IA et transparence">
      {/* Choix d'avatar thématisé */}
      <section>
        <h3 className="panel-section-title">
          <UserCheck size={17} aria-hidden="true" />
          Style du Croupier IA
        </h3>
        <div className="avatar-grid" role="group" aria-label="Sélectionner l'avatar du Croupier IA">
          {(Object.keys(DEALER_AVATARS) as DealerAvatarId[]).map((id) => {
            const avatar = DEALER_AVATARS[id];
            return (
              <button
                key={id}
                type="button"
                className="avatar-option"
                aria-pressed={profile.avatarId === id}
                onClick={() => onSelectAvatar(id)}
                title={avatar.styleHint}
              >
                <span aria-hidden="true">{avatar.badge}</span>
                <span>{avatar.name}</span>
              </button>
            );
          })}
        </div>
        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '0.45rem 0 0' }}>
          {DEALER_AVATARS[profile.avatarId].styleHint}
        </p>
      </section>

      {/* Niveau IA (BKT) */}
      <section>
        <h3 className="panel-section-title">
          <Bot size={17} aria-hidden="true" />
          Adaptation de niveau (BKT)
        </h3>
        <div className="level-switcher" role="group" aria-label="Mode de difficulté des cartes">
          {(['auto', 'debutant', 'confirme', 'expert'] as const).map((lvl) => (
            <button
              key={lvl}
              type="button"
              className="level-chip"
              aria-pressed={profile.preferredLevel === lvl}
              onClick={() => onChangePreferredLevel(lvl)}
            >
              {lvl === 'auto'
                ? 'Auto IA'
                : lvl === 'debutant'
                ? 'Débutant'
                : lvl === 'confirme'
                ? 'Confirmé'
                : 'Expert'}
            </button>
          ))}
        </div>

        <div style={{ marginTop: '0.65rem' }}>
          {Object.values(profile.categoryMastery).map((cat) => {
            const pct = Math.round(cat.mastery * 100);
            return (
              <div key={cat.category} className="mastery-row">
                <div className="mastery-row-head">
                  <span>{cat.category}</span>
                  <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-gold)' }}>
                    {pct}%
                  </span>
                </div>
                <div className="progress-track" aria-hidden="true">
                  <div className="progress-fill" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Transparence IA : Cotes UCB1 en direct */}
      <section>
        <h3 className="panel-section-title">
          <BarChart3 size={17} aria-hidden="true" />
          Transparence IA — Cotes du sabot
        </h3>
        <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: '0 0 0.5rem' }}>
          Probabilités calculées en direct par notre bandit UCB1 + écart de maîtrise :
        </p>
        <ul
          style={{
            listStyle: 'none',
            padding: 0,
            margin: 0,
            display: 'grid',
            gap: '0.45rem',
            fontSize: '0.8rem',
          }}
        >
          {displayedWeights.map((w) => (
            <li
              key={w.cardId}
              style={{
                padding: '0.45rem 0.6rem',
                borderRadius: 'var(--radius-sm)',
                background: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                <span>{w.title}</span>
                <span style={{ color: 'var(--accent-gold)', fontFamily: 'var(--font-mono)' }}>
                  {w.probabilityPercent}%
                </span>
              </div>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.74rem' }}>
                {RARITY_LABELS[w.rarity]} • {w.reason}
              </div>
            </li>
          ))}
        </ul>

        {sortedWeights.length > 4 && (
          <button
            type="button"
            className="btn-ghost"
            style={{ width: '100%', marginTop: '0.5rem', fontSize: '0.8rem' }}
            onClick={() => setShowAllWeights((prev) => !prev)}
          >
            {showAllWeights ? 'Réduire les cotes' : `Voir toutes les cartes (${sortedWeights.length})`}
          </button>
        )}
      </section>

      {/* Extension optionnelle Gemini Live */}
      <section
        style={{
          paddingTop: '0.75rem',
          borderTop: '1px solid var(--border-subtle)',
        }}
      >
        <button
          type="button"
          className="btn-ghost"
          style={{ width: '100%', justifyContent: 'space-between' }}
          aria-expanded={showGeminiDrawer}
          onClick={() => setShowGeminiDrawer((prev) => !prev)}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
            <Sparkles size={16} color="#facc15" aria-hidden="true" />
            Forge IA (OpenAI / Scikit-learn)
          </span>
          <KeyRound size={15} aria-hidden="true" />
        </button>

        {showGeminiDrawer && (
          <div style={{ marginTop: '0.65rem', display: 'grid', gap: '0.55rem' }}>
            <label htmlFor="llm-api-input" style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              Clé API OpenAI (<code>sk-...</code>) ou Gemini (<code>AIza...</code>) — optionnelle,
              Scikit-learn génère une carte locale même sans clé :
            </label>
            <input
              id="llm-api-input"
              type="password"
              value={llmApiKey}
              onChange={(e) => onLlmApiKeyChange(e.target.value)}
              placeholder="sk-... ou AIza... (optionnel)"
              style={{
                minHeight: '42px',
                padding: '0.45rem 0.65rem',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border-subtle)',
                background: 'rgba(0, 0, 0, 0.35)',
                color: 'var(--text-primary)',
              }}
            />
            <button
              type="button"
              className="btn-secondary"
              disabled={isGeneratingCard || (!backendOnline && !llmApiKey.trim())}
              onClick={onGenerateAiCard}
            >
              <Sparkles size={16} aria-hidden="true" />
              {isGeneratingCard
                ? 'Forge en cours...'
                : llmApiKey.trim()
                ? 'Forger avec LLM (OpenAI / Gemini)'
                : 'Forger avec Scikit-learn (FastAPI)'}
            </button>
            {llmError && (
              <p role="alert" style={{ margin: 0, fontSize: '0.78rem', color: 'var(--accent-crimson)' }}>
                {llmError}
              </p>
            )}
          </div>
        )}
      </section>
    </aside>
  );
};
