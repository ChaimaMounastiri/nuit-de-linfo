import React, { useState } from 'react';
import {
  Contrast,
  Eye,
  Globe,
  Keyboard,
  Moon,
  Sparkles,
  Sun,
  Type,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { LanguageCode, TRANSLATIONS } from '../i18n/translations';
import { AccessibilitySettings } from '../types';

interface AccessibilityBarProps {
  settings: AccessibilitySettings;
  language: LanguageCode;
  onChange: (next: AccessibilitySettings) => void;
  onLanguageChange: (lang: LanguageCode) => void;
}

export const AccessibilityBar: React.FC<AccessibilityBarProps> = ({
  settings,
  language,
  onChange,
  onLanguageChange,
}) => {
  const [showShortcuts, setShowShortcuts] = useState(false);
  const t = TRANSLATIONS[language].topbar;

  const toggle = (
    key: 'highContrast' | 'reducedMotion' | 'dyslexicFont' | 'soundEnabled' | 'largeText'
  ) => {
    onChange({ ...settings, [key]: !settings[key] });
  };

  const toggleTheme = () => {
    onChange({
      ...settings,
      themeMode: settings.themeMode === 'dark' ? 'light' : 'dark',
    });
  };

  return (
    <>
      <div className="a11y-bar" role="region" aria-label="Outils d'ergonomie, thème et langue">
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            fontSize: '0.84rem',
            fontWeight: 700,
            color: 'var(--text-secondary)',
          }}
        >
          <Eye size={16} aria-hidden="true" />
          Ergonomie &amp; A11y
        </span>

        <div className="a11y-controls">
          <button
            type="button"
            className="a11y-btn"
            aria-pressed={settings.themeMode === 'light'}
            onClick={toggleTheme}
          >
            {settings.themeMode === 'dark' ? (
              <Sun size={15} aria-hidden="true" />
            ) : (
              <Moon size={15} aria-hidden="true" />
            )}
            {settings.themeMode === 'dark' ? t.lightMode : t.darkMode}
          </button>

          <button
            type="button"
            className="a11y-btn"
            aria-pressed={settings.highContrast}
            onClick={() => toggle('highContrast')}
          >
            <Contrast size={15} aria-hidden="true" />
            {t.highContrast}
          </button>

          <button
            type="button"
            className="a11y-btn"
            aria-pressed={settings.reducedMotion}
            onClick={() => toggle('reducedMotion')}
          >
            <Sparkles size={15} aria-hidden="true" />
            {t.reducedMotion}
          </button>

          <button
            type="button"
            className="a11y-btn"
            aria-pressed={settings.dyslexicFont}
            onClick={() => toggle('dyslexicFont')}
          >
            <Type size={15} aria-hidden="true" />
            {t.dyslexic}
          </button>

          <button
            type="button"
            className="a11y-btn"
            aria-pressed={settings.largeText}
            onClick={() => toggle('largeText')}
          >
            <span aria-hidden="true" style={{ fontWeight: 800 }}>
              A+
            </span>
            {t.largeText}
          </button>

          <button
            type="button"
            className="a11y-btn"
            aria-pressed={settings.soundEnabled}
            onClick={() => toggle('soundEnabled')}
          >
            {settings.soundEnabled ? (
              <Volume2 size={15} aria-hidden="true" />
            ) : (
              <VolumeX size={15} aria-hidden="true" />
            )}
            {settings.soundEnabled ? t.soundOn : t.soundOff}
          </button>

          <div
            className="a11y-btn"
            style={{ padding: '0.2rem 0.5rem', gap: '0.35rem' }}
            role="group"
            aria-label="Langue de l'interface"
          >
            <Globe size={14} aria-hidden="true" />
            {(['fr', 'en', 'es'] as LanguageCode[]).map((code) => (
              <button
                key={code}
                type="button"
                className="lang-chip"
                aria-pressed={language === code}
                onClick={() => onLanguageChange(code)}
              >
                {code.toUpperCase()}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="a11y-btn"
            aria-expanded={showShortcuts}
            onClick={() => setShowShortcuts(true)}
          >
            <Keyboard size={15} aria-hidden="true" />
            {t.shortcuts}
          </button>
        </div>
      </div>

      {showShortcuts && (
        <div
          className="casino-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="shortcuts-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowShortcuts(false);
          }}
        >
          <div className="casino-modal">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '1rem',
              }}
            >
              <h3 id="shortcuts-title" style={{ margin: 0 }}>
                {t.shortcuts} (Navigation 100 % accessible)
              </h3>
              <button
                type="button"
                className="btn-ghost"
                aria-label="Fermer les raccourcis clavier"
                onClick={() => setShowShortcuts(false)}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <ul style={{ paddingLeft: '1.2rem', margin: 0, display: 'grid', gap: '0.6rem' }}>
              <li>
                <kbd>1</kbd>, <kbd>2</kbd>, <kbd>3</kbd> : Retourner la carte 1, 2 ou 3
              </li>
              <li>
                <kbd>D</kbd> : Distribuer un tirage adaptatif (Scikit-learn / BKT)
              </li>
              <li>
                <kbd>R</kbd> : Tirage aléatoire « Coup de Poker »
              </li>
              <li>
                <kbd>Tab</kbd> / <kbd>Maj+Tab</kbd> : Parcourir toute l’interface sans souris
              </li>
              <li>
                <kbd>Échap</kbd> : Fermer une fenêtre modale
              </li>
            </ul>
          </div>
        </div>
      )}
    </>
  );
};
