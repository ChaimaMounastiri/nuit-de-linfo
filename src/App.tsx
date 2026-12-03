import React, { useEffect, useState } from 'react';
import { Code2, FileJson, Layers, Sparkles } from 'lucide-react';
import { Casino404Page, CasinoDeckHub, CasinoEvent, DeckPack } from './cgi-casino';
import { BUILTIN_PACKS } from './data/decks';
import './app.css';

export const App: React.FC = () => {
  const [selectedPackId, setSelectedPackId] = useState<string>(BUILTIN_PACKS[0].id);
  const [customPack, setCustomPack] = useState<DeckPack | null>(null);
  const [showJsonImporter, setShowJsonImporter] = useState(false);
  const [jsonDraft, setJsonDraft] = useState(() => JSON.stringify(BUILTIN_PACKS[0], null, 2));
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [is404View, setIs404View] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.location.hash === '#/404'
  );
  const [eventLog, setEventLog] = useState<string[]>([]);
  const [siteXp, setSiteXp] = useState<number>(0);
  const [cgiClicks, setCgiClicks] = useState<number>(0);
  const [unlockedFooterEgg, setUnlockedFooterEgg] = useState<boolean>(false);

  useEffect(() => {
    const onHashChange = () => {
      setIs404View(window.location.hash === '#/404');
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const basePack =
    selectedPackId === 'custom' && customPack
      ? customPack
      : BUILTIN_PACKS.find((p) => p.id === selectedPackId) ?? BUILTIN_PACKS[0];

  // Si l'utilisateur clique 3 fois sur le badge CGI 1976 dans le pied de page, on injecte la carte collector directement dans le sabot actif
  const activePack: DeckPack =
    unlockedFooterEgg && basePack.secretCard
      ? {
          ...basePack,
          cards: basePack.cards.some((c) => c.id === basePack.secretCard?.id)
            ? basePack.cards
            : [basePack.secretCard, ...basePack.cards],
        }
      : basePack;

  const handleModuleEvent = (event: CasinoEvent) => {
    const timestamp = new Date().toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    if (event.type === 'card_collected') {
      setSiteXp((prev) => prev + 25);
    } else if (event.type === 'bluff_resolved' && event.payload.isCorrect) {
      setSiteXp((prev) => prev + 35);
    } else if (event.type === 'synergy_unlocked') {
      setSiteXp((prev) => prev + 50);
    }

    setEventLog((prev) => [`[${timestamp}] ${event.type}`, ...prev].slice(0, 6));
  };

  const handleApplyCustomJson = () => {
    setJsonError(null);
    try {
      const parsed = JSON.parse(jsonDraft) as DeckPack;
      if (!parsed.id || !parsed.name || !Array.isArray(parsed.cards) || parsed.cards.length === 0) {
        throw new Error('Le JSON doit contenir id, name et un tableau cards non vide.');
      }
      setCustomPack(parsed);
      setSelectedPackId('custom');
      setShowJsonImporter(false);
    } catch (err) {
      setJsonError(err instanceof Error ? err.message : 'JSON invalide.');
    }
  };

  const handleCgiEasterClick = () => {
    const next = cgiClicks + 1;
    setCgiClicks(next);
    if (next >= 3 && !unlockedFooterEgg) {
      setUnlockedFooterEgg(true);
      setEventLog((prev) => ['[Easter Egg] Carte CGI 1976 débloquée dans le sabot !', ...prev].slice(0, 6));
    }
  };

  return (
    <div className="host-shell">
      <a href="#main-casino-content" className="skip-link">
        Aller directement au contenu principal
      </a>

      <header className="host-topbar">
        <div className="host-brand">
          <h1>All-In sur l’Expérience Utilisateur</h1>
          <p>
            Module TCG &amp; Croupier IA Adaptatif — Défi CGI Nuit de l’Info (Ergonomie &amp;
            Accessibilité)
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <span
            style={{
              padding: '0.45rem 0.9rem',
              borderRadius: '999px',
              border: '1px solid rgba(52, 211, 153, 0.45)',
              background: 'rgba(52, 211, 153, 0.12)',
              color: '#6ee7b7',
              fontWeight: 800,
              fontSize: '0.85rem',
            }}
          >
            XP Site Principal : {siteXp} pts
          </span>

          <button
            type="button"
            className="pack-pill"
            onClick={() => setShowJsonImporter((prev) => !prev)}
            aria-expanded={showJsonImporter}
          >
            <FileJson size={16} style={{ verticalAlign: '-3px', marginRight: '6px' }} aria-hidden="true" />
            Adapter à votre JSON
          </button>
        </div>
      </header>

      {/* Sélecteur de thématique pour démontrer la réutilisabilité */}
      <nav aria-label="Choisir la thématique du projet principal" className="pack-selector">
        {BUILTIN_PACKS.map((p) => (
          <button
            key={p.id}
            type="button"
            className="pack-pill"
            aria-pressed={!is404View && selectedPackId === p.id}
            onClick={() => {
              setIs404View(false);
              window.location.hash = '';
              setSelectedPackId(p.id);
            }}
          >
            <Layers size={15} style={{ verticalAlign: '-2px', marginRight: '6px' }} aria-hidden="true" />
            {p.name}
          </button>
        ))}

        {customPack && (
          <button
            type="button"
            className="pack-pill"
            aria-pressed={!is404View && selectedPackId === 'custom'}
            onClick={() => {
              setIs404View(false);
              setSelectedPackId('custom');
            }}
          >
            <Sparkles size={15} style={{ verticalAlign: '-2px', marginRight: '6px' }} aria-hidden="true" />
            Pack Perso : {customPack.name}
          </button>
        )}
      </nav>

      {/* Éditeur / Importeur JSON live pour tester n'importe quel contenu de site */}
      {showJsonImporter && (
        <section
          aria-label="Importateur de contenu JSON personnalisé"
          style={{
            padding: '1rem',
            marginBottom: '1.25rem',
            borderRadius: '14px',
            border: '1px solid rgba(250, 204, 21, 0.45)',
            background: 'rgba(15, 23, 42, 0.85)',
          }}
        >
          <h2 style={{ margin: '0 0 0.5rem', fontSize: '1.05rem' }}>
            Injecter le contenu JSON de votre projet principal
          </h2>
          <p style={{ margin: '0 0 0.75rem', fontSize: '0.88rem', color: '#cbd5e1' }}>
            Modifiez ce JSON (ou collez celui de votre site) pour générer instantanément votre jeu
            de cartes TCG et son Croupier IA :
          </p>
          <textarea
            aria-label="Contenu JSON du deck"
            value={jsonDraft}
            onChange={(e) => setJsonDraft(e.target.value)}
            rows={8}
            style={{
              width: '100%',
              padding: '0.75rem',
              borderRadius: '8px',
              border: '1px solid rgba(148, 163, 184, 0.35)',
              background: '#050c0b',
              color: '#e2e8f0',
              fontFamily: 'monospace',
              fontSize: '0.82rem',
            }}
          />
          {jsonError && (
            <p role="alert" style={{ color: '#fb7185', margin: '0.5rem 0 0' }}>
              {jsonError}
            </p>
          )}
          <div style={{ display: 'flex', gap: '0.65rem', marginTop: '0.75rem' }}>
            <button type="button" className="pack-pill" onClick={handleApplyCustomJson}>
              Charger ce contenu dans le TCG
            </button>
            <button
              type="button"
              className="pack-pill"
              onClick={() => setShowJsonImporter(false)}
            >
              Fermer
            </button>
          </div>
        </section>
      )}

      <main id="main-casino-content">
        {is404View ? (
          <div className="casino-root">
            <Casino404Page
              cards={activePack.cards}
              onBackToTable={() => {
                window.location.hash = '';
                setIs404View(false);
              }}
            />
          </div>
        ) : (
          <CasinoDeckHub
            pack={activePack}
            onEvent={handleModuleEvent}
            onTrigger404={() => {
              window.location.hash = '#/404';
              setIs404View(true);
            }}
          />
        )}
      </main>

      {/* Preuve d'intégration hôte : flux d'événements remontés au site principal */}
      <section className="host-integration-strip" aria-label="Intégration avec l'application hôte">
        <div>
          <h2 style={{ margin: '0 0 0.4rem', fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Code2 size={17} color="#facc15" aria-hidden="true" />
            Intégration directe dans votre projet
          </h2>
          <p style={{ margin: 0, fontSize: '0.85rem', color: '#cbd5e1' }}>
            Importez <code>&lt;CasinoDeckHub pack=&#123;monContenu&#125; onEvent=&#123;...&#125; /&gt;</code>{' '}
            depuis <code>src/cgi-casino</code>. Chaque action émet des événements vers votre site
            (XP, badges, suivi de lecture).
          </p>
        </div>

        <div>
          <h2 style={{ margin: '0 0 0.4rem', fontSize: '0.95rem' }}>
            Journal d’événements reçus par l’hôte
          </h2>
          {eventLog.length === 0 ? (
            <p style={{ margin: 0, fontSize: '0.84rem', color: '#94a3b8' }}>
              Retournez une carte ou jouez un bluff pour observer les événements en direct.
            </p>
          ) : (
            <ul style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.82rem', color: '#6ee7b7' }}>
              {eventLog.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <footer className="host-footer">
        <span>
          Nuit de l’Info — Défi CGI « All in sur l’expérience utilisateur » • Aucun argent réel
        </span>

        <button
          type="button"
          className="easter-trigger"
          onClick={handleCgiEasterClick}
          title="Indice Easter Egg : cliquez 3 fois ou saisissez le Konami Code (↑↑↓↓←→←→BA)"
        >
          {unlockedFooterEgg
            ? '★ Carte CGI 1976 (50 ans) ajoutée au sabot !'
            : `CGI • 1976–2026 (50 ans) ${cgiClicks > 0 ? `(${cgiClicks}/3)` : ''}`}
        </button>
      </footer>
    </div>
  );
};

export default App;
