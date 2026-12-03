import React from 'react';
import { motion } from 'framer-motion';
import { Award, CheckCircle2, Coins, Flame, History, Lock, Star, TrendingUp } from 'lucide-react';
import { DEALER_AVATARS } from '../ai/adaptiveEngine';
import { LanguageCode, TRANSLATIONS } from '../i18n/translations';
import { DeckPack, RewardHistoryEntry, UserProfile } from '../types';

export interface BadgeItem {
  id: string;
  name: string;
  description: string;
  unlocked: boolean;
  icon: string;
}

interface ProfileDashboardProps {
  username: string;
  pack: DeckPack;
  profile: UserProfile;
  xp: number;
  level: number;
  streakDays: number;
  badges: BadgeItem[];
  rewardHistory: RewardHistoryEntry[];
  language: LanguageCode;
}

export const ProfileDashboard: React.FC<ProfileDashboardProps> = ({
  username,
  pack,
  profile,
  xp,
  level,
  streakDays,
  badges,
  rewardHistory,
  language,
}) => {
  const t = TRANSLATIONS[language].profile;
  const avatar = DEALER_AVATARS[profile.avatarId];

  const xpForCurrentLevel = (level - 1) * 200;
  const xpIntoLevel = xp - xpForCurrentLevel;
  const xpProgressPct = Math.min(100, Math.max(5, Math.round((xpIntoLevel / 200) * 100)));

  const categories = Object.values(profile.categoryMastery);
  const unlockedBadgesCount = badges.filter((b) => b.unlocked).length;

  // Coordonnées du Radar SVG (3 à 6 axes)
  const radarAxes = categories.length >= 3 ? categories.slice(0, 6) : [
    ...categories,
    { category: 'Bluff', mastery: Math.min(0.95, 0.25 + profile.totalStaked / 200), exposures: 1, wins: 0, bluffsCaught: 0 },
    { category: 'Synergie', mastery: Math.min(0.95, 0.2 + profile.collectedCardIds.length * 0.12), exposures: 1, wins: 0, bluffsCaught: 0 },
  ].slice(0, 4);

  const cx = 130;
  const cy = 120;
  const maxR = 78;
  const angleStep = (Math.PI * 2) / Math.max(3, radarAxes.length);

  const polygonPoints = radarAxes
    .map((axis, idx) => {
      const angle = -Math.PI / 2 + idx * angleStep;
      const r = maxR * Math.max(0.18, axis.mastery);
      return `${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`;
    })
    .join(' ');

  return (
    <div style={{ display: 'grid', gap: '1.35rem' }}>
      {/* Hero Profil façon LearnWorld */}
      <motion.section
        className="ergo-hero-card"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        aria-label={t.title}
      >
        <div className="ergo-hero-banner">
          <div className="ergo-hero-identity">
            <div className="ergo-avatar-circle" aria-hidden="true">
              {avatar.badge}
            </div>
            <div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: '#ffffff' }}>
                  {username}
                </h3>
                <span className="hero-level-pill">
                  ⚡ {TRANSLATIONS[language].topbar.levelLabel} {level}
                </span>
                <span className="hero-badge-pill">{avatar.name}</span>
              </div>
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem', color: 'rgba(255,255,255,0.88)' }}>
                {pack.name} • {t.nextLevel} : {xpIntoLevel} / 200 XP
              </p>
            </div>
          </div>

          <div className="ergo-xp-bar-wrap" aria-label={`Progression XP : ${xpProgressPct}%`}>
            <div className="progress-track" style={{ background: 'rgba(255,255,255,0.22)' }}>
              <motion.div
                className="progress-fill"
                animate={{ width: `${xpProgressPct}%` }}
                transition={{ duration: 0.4 }}
              />
            </div>
          </div>
        </div>

        {/* 4 Tuiles KPI */}
        <div className="ergo-kpi-grid">
          <div className="ergo-kpi-tile">
            <Star size={20} color="#eab308" aria-hidden="true" />
            <div className="ergo-kpi-val">{xp} XP</div>
            <div className="ergo-kpi-lbl">{t.points}</div>
          </div>
          <div className="ergo-kpi-tile">
            <Coins size={20} color="#38bdf8" aria-hidden="true" />
            <div className="ergo-kpi-val">{profile.tokens}</div>
            <div className="ergo-kpi-lbl">{pack.tokenLabel}</div>
          </div>
          <div className="ergo-kpi-tile">
            <Flame size={20} color="#fb7185" aria-hidden="true" />
            <div className="ergo-kpi-val">{streakDays} j</div>
            <div className="ergo-kpi-lbl">{TRANSLATIONS[language].topbar.streakLabel}</div>
          </div>
          <div className="ergo-kpi-tile">
            <Award size={20} color="#34d399" aria-hidden="true" />
            <div className="ergo-kpi-val">
              {unlockedBadgesCount}/{badges.length}
            </div>
            <div className="ergo-kpi-lbl">{t.badgesTitle}</div>
          </div>
        </div>
      </motion.section>

      {/* Grille Radar + Compétences */}
      <div className="ergo-two-col">
        <section className="ergo-surface-card" aria-label={t.skillReport}>
          <h3 className="panel-section-title">
            <TrendingUp size={18} aria-hidden="true" />
            {t.skillReport}
          </h3>
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <svg
              width="260"
              height="240"
              viewBox="0 0 260 240"
              role="img"
              aria-label="Graphique radar des compétences par thème"
            >
              {[0.33, 0.66, 1].map((scale) => (
                <polygon
                  key={scale}
                  points={radarAxes
                    .map((_, idx) => {
                      const a = -Math.PI / 2 + idx * angleStep;
                      const r = maxR * scale;
                      return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
                    })
                    .join(' ')}
                  fill="none"
                  stroke="var(--border-subtle)"
                  strokeWidth="1"
                />
              ))}
              {radarAxes.map((axis, idx) => {
                const a = -Math.PI / 2 + idx * angleStep;
                const x2 = cx + maxR * Math.cos(a);
                const y2 = cy + maxR * Math.sin(a);
                const lx = cx + (maxR + 22) * Math.cos(a);
                const ly = cy + (maxR + 18) * Math.sin(a);
                return (
                  <g key={axis.category}>
                    <line x1={cx} y1={cy} x2={x2} y2={y2} stroke="var(--border-subtle)" strokeWidth="1" />
                    <text
                      x={lx}
                      y={ly}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill="var(--text-secondary)"
                      fontSize="10.5"
                      fontWeight="700"
                    >
                      {axis.category.slice(0, 14)}
                    </text>
                  </g>
                );
              })}
              <polygon
                points={polygonPoints}
                fill="rgba(99, 102, 241, 0.28)"
                stroke="var(--accent-primary)"
                strokeWidth="2.5"
              />
            </svg>
          </div>
        </section>

        <section className="ergo-surface-card" aria-label={t.historyTitle}>
          <h3 className="panel-section-title">
            <History size={18} aria-hidden="true" />
            {t.historyTitle}
          </h3>
          {rewardHistory.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', margin: 0 }}>{t.emptyHistory}</p>
          ) : (
            <ul className="ergo-history-list">
              {rewardHistory.slice(0, 6).map((item) => (
                <li key={item.id} className="ergo-history-item">
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{item.label}</div>
                    <small style={{ color: 'var(--text-muted)' }}>{item.timestamp}</small>
                  </div>
                  <div style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: '0.82rem' }}>
                    {item.tokensDelta !== 0 && (
                      <div style={{ color: item.tokensDelta > 0 ? 'var(--accent-emerald)' : 'var(--accent-crimson)' }}>
                        {item.tokensDelta > 0 ? `+${item.tokensDelta}` : item.tokensDelta} jetons
                      </div>
                    )}
                    {item.xpDelta > 0 && <div style={{ color: 'var(--accent-gold)' }}>+{item.xpDelta} XP</div>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Badges obtenus */}
      <section className="ergo-surface-card" aria-label={t.badgesTitle}>
        <h3 className="panel-section-title">
          <Award size={18} aria-hidden="true" />
          {t.badgesTitle} ({unlockedBadgesCount}/{badges.length})
        </h3>
        <div className="ergo-badges-grid">
          {badges.map((badge) => (
            <div
              key={badge.id}
              className={`ergo-badge-card ${badge.unlocked ? 'ergo-badge-card--unlocked' : ''}`}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '1.5rem' }} aria-hidden="true">
                  {badge.icon}
                </span>
                {badge.unlocked ? (
                  <CheckCircle2 size={17} color="#34d399" aria-label="Débloqué" />
                ) : (
                  <Lock size={15} color="var(--text-muted)" aria-label="Verrouillé" />
                )}
              </div>
              <div style={{ fontWeight: 800, marginTop: '0.35rem', fontSize: '0.92rem' }}>
                {badge.name}
              </div>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                {badge.description}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
