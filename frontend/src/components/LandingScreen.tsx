import { useEffect, useState } from 'react';
import logoImg from '../assets/vani-vyappar-logo.png';
import brandTextImg from '../assets/vani-vyappar-text.png';

interface LandingScreenProps {
  onLogin: () => void;
  onSignup: () => void;
}

const mobileFeatures = [
  { icon: '🎙️', title: 'Speak naturally', text: 'Orders, stock and deliveries in Hindi, Hinglish or English.' },
  { icon: '👀', title: 'Review before save', text: 'Every parsed change waits for your confirmation.' },
  { icon: '↩️', title: 'Undo anytime', text: 'Commit with confidence and reverse mistakes from the audit trail.' },
];

const webProblems = [
  {
    icon: '⏱️',
    title: 'Manual entry slows the counter',
    text: 'Typing orders during rush hours breaks focus and creates queues.',
    fix: 'Speak the order and review a structured draft in seconds.',
  },
  {
    icon: '🧾',
    title: 'Stock mistakes cost money',
    text: 'Missed quantities or wrong items lead to wrong billing and lost stock.',
    fix: 'Every field is visible before commit, with candidates when ambiguous.',
  },
  {
    icon: '🌐',
    title: 'Language should not be a barrier',
    text: 'Shopkeepers switch naturally between Hindi, Hinglish, and English.',
    fix: 'Voice capture supports mixed language input with visual confirmation.',
  },
  {
    icon: '🔍',
    title: 'Actions need accountability',
    text: 'When records change, you need to know what happened and recover safely.',
    fix: 'Audit trail, review-before-write, and undo after commit.',
  },
];

const webSteps = [
  {
    title: 'Speak',
    text: 'Record an order, stock update, or delivery instruction from the Voice screen.',
    detail: 'Deepgram speech-to-text captures audio; no spoken replies.',
  },
  {
    title: 'Review',
    text: 'See parsed items, quantities, prices, and warnings before anything is saved.',
    detail: 'Missing or ambiguous fields stay blank/needs check — never guessed.',
  },
  {
    title: 'Confirm',
    text: 'Tap to confirm. Strict short orders can auto-confirm only when safe.',
    detail: 'Deterministic backend validates, normalizes, and writes.',
  },
  {
    title: 'Track',
    text: 'Manage inventory, orders, deliveries, and billing from one app.',
    detail: 'Undo committed actions from the audit trail when needed.',
  },
];

function useIsDesktop() {
  const query = '(min-width: 900px)';
  const getMatch = () => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia(query).matches;
  };
  const [isDesktop, setIsDesktop] = useState(getMatch);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(query);
    const onChange = (event: MediaQueryListEvent) => setIsDesktop(event.matches);
    setIsDesktop(media.matches);
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', onChange);
      return () => media.removeEventListener('change', onChange);
    }
    media.addListener(onChange);
    return () => media.removeListener(onChange);
  }, []);

  return isDesktop;
}

function MobileLanding({ onLogin, onSignup }: LandingScreenProps) {
  return (
    <main className="landing-mobile-page">
      <div className="landing-mobile-glow landing-mobile-glow--one" aria-hidden="true" />
      <div className="landing-mobile-glow landing-mobile-glow--two" aria-hidden="true" />

      <section className="landing-mobile-phone" aria-labelledby="landing-mobile-title">
        <header className="landing-mobile-brand">
          <img className="landing-mobile-logo" src={logoImg} alt="VaniVyappar Logo" />
          <img className="landing-mobile-brand-text" src={brandTextImg} alt="VaniVyappar" />
        </header>

        <div className="landing-mobile-content">
          <p className="landing-mobile-eyebrow">Voice-first shop assistant</p>
          <h1 id="landing-mobile-title" className="landing-mobile-title">
            Run your shop<br />
            <span>by voice.</span>
          </h1>
          <p className="landing-mobile-subtitle">
            Speak an order or stock update, see it clearly, then confirm. No typing, no guesswork.
          </p>

          <ul className="landing-mobile-features">
            {mobileFeatures.map((feature) => (
              <li className="landing-mobile-feature" key={feature.title}>
                <span className="landing-mobile-feature-icon" aria-hidden="true">{feature.icon}</span>
                <span>
                  <strong>{feature.title}</strong>
                  <small>{feature.text}</small>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="landing-mobile-actions">
          <button type="button" className="landing-mobile-primary" onClick={onLogin}>
            Login
          </button>
          <button type="button" className="landing-mobile-secondary" onClick={onSignup}>
            Sign up
          </button>
        </div>

        <footer className="landing-mobile-footer">
          <span className="landing-mobile-status-dot" aria-hidden="true" />
          Voice in. Visual out.
        </footer>
      </section>
    </main>
  );
}

function WebLanding({ onLogin, onSignup }: LandingScreenProps) {
  return (
    <div className="landing-web-page">
      <header className="landing-web-nav">
        <div className="landing-web-nav-inner">
          <div className="landing-web-brand">
            <img src={logoImg} alt="VaniVyappar Logo" className="landing-web-logo" />
            <div>
              <img src={brandTextImg} alt="VaniVyappar" className="landing-web-brand-text" />
              <p className="landing-web-tagline">Voice-first operations for Indian shops</p>
            </div>
          </div>
          <nav className="landing-web-links" aria-label="Landing">
            <a href="#how-it-works">How it works</a>
            <a href="#features">Features</a>
            <a href="#trust">Trust & safety</a>
          </nav>
          <div className="landing-web-nav-actions">
            <button type="button" className="landing-web-btn landing-web-btn--ghost" onClick={onLogin}>Login</button>
            <button type="button" className="landing-web-btn landing-web-btn--primary" onClick={onSignup}>Sign up</button>
          </div>
        </div>
      </header>

      <main>
        <section className="landing-web-hero">
          <div className="landing-web-hero-inner">
            <p className="landing-web-eyebrow">Voice in. Visual out.</p>
            <h1 id="landing-title" className="landing-web-title">
              Run your shop <span>by voice.</span>
            </h1>
            <p className="landing-web-subtitle">
              VaniVyappar turns spoken shop instructions into clear, reviewable actions. Capture orders,
              stock updates, and deliveries in Hindi, Hinglish, or English — then confirm before anything is saved.
            </p>
            <div className="landing-web-cta-row">
              <button type="button" className="landing-web-btn landing-web-btn--primary landing-web-btn--large" onClick={onSignup}>Create account</button>
              <button type="button" className="landing-web-btn landing-web-btn--outline landing-web-btn--large" onClick={onLogin}>Login to your shop</button>
            </div>
            <div className="landing-web-metrics" aria-label="App highlights">
              <div className="landing-web-metric"><strong>3</strong><span>Languages supported</span></div>
              <div className="landing-web-metric"><strong>Review-first</strong><span>No silent writes</span></div>
              <div className="landing-web-metric"><strong>Undo</strong><span>Audit-backed recovery</span></div>
            </div>
          </div>
        </section>

        <section className="landing-web-section" aria-labelledby="why-title">
          <div className="landing-web-container">
            <p className="landing-web-section-tag">Why VaniVyappar</p>
            <h2 id="why-title" className="landing-web-section-title">Built for real shop counter workflows</h2>
            <p className="landing-web-section-sub">
              Designed for kirana and small retail operations where speed matters, but accuracy matters more.
            </p>
            <div className="landing-web-grid landing-web-grid--4">
              {webProblems.map((item) => (
                <article className="landing-web-card" key={item.title}>
                  <div className="landing-web-card-icon" aria-hidden="true">{item.icon}</div>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                  <p className="landing-web-card-fix"><strong>How we help:</strong> {item.fix}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="landing-web-section landing-web-section--alt" id="how-it-works" aria-labelledby="how-title">
          <div className="landing-web-container">
            <p className="landing-web-section-tag">How it works</p>
            <h2 id="how-title" className="landing-web-section-title">Speak, review, confirm, track</h2>
            <div className="landing-web-grid landing-web-grid--4">
              {webSteps.map((step, index) => (
                <article className="landing-web-step" key={step.title}>
                  <div className="landing-web-step-num">{index + 1}</div>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                  <small>{step.detail}</small>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="landing-web-section" id="features" aria-labelledby="features-title">
          <div className="landing-web-container">
            <p className="landing-web-section-tag">App details</p>
            <h2 id="features-title" className="landing-web-section-title">Everything you need to run daily operations</h2>
            <div className="landing-web-grid landing-web-grid--3">
              <article className="landing-web-detail">
                <h3>Voice Assistant</h3>
                <p>Use the center Voice action to capture commands quickly. The app parses speech into structured intents and shows them visually.</p>
                <ul>
                  <li>Hindi, Hinglish, and English input</li>
                  <li>Short and large order modes</li>
                  <li>Text fallback when needed</li>
                </ul>
              </article>
              <article className="landing-web-detail">
                <h3>Inventory, Orders, Deliveries</h3>
                <p>Keep core shop records in one place. Review parsed changes before they affect stock or order state.</p>
                <ul>
                  <li>Inventory visibility and updates</li>
                  <li>Order and delivery tracking</li>
                  <li>Billing and daily summaries</li>
                </ul>
              </article>
              <article className="landing-web-detail">
                <h3>Safe by design</h3>
                <p>VaniVyappar is built to avoid guesswork. It asks for confirmation when needed and keeps an audit trail.</p>
                <ul>
                  <li>No guessed missing fields</li>
                  <li>Tap-only confirmation before commit</li>
                  <li>Undo support after commit</li>
                </ul>
              </article>
            </div>
          </div>
        </section>

        <section className="landing-web-section landing-web-section--alt" id="trust" aria-labelledby="trust-title">
          <div className="landing-web-container landing-web-trust">
            <div>
              <p className="landing-web-section-tag">Trust & safety</p>
              <h2 id="trust-title" className="landing-web-section-title">Review before write. Audit after write.</h2>
              <p className="landing-web-section-sub landing-web-section-sub--left">
                The app is designed for operational safety: deterministic backend logic handles validation and writes,
                while the UI makes every change understandable before you confirm.
              </p>
            </div>
            <div className="landing-web-trust-box" role="list" aria-label="Safety guarantees">
              <div className="landing-web-trust-item" role="listitem"><strong>Parse-only AI boundary</strong><span>ML parses intent; backend owns business rules and database writes.</span></div>
              <div className="landing-web-trust-item" role="listitem"><strong>No silent assumptions</strong><span>Ambiguous values are marked for review with candidates.</span></div>
              <div className="landing-web-trust-item" role="listitem"><strong>Visual confirmation</strong><span>Voice input is transcribed and displayed; no spoken confirmation.</span></div>
              <div className="landing-web-trust-item" role="listitem"><strong>Audit trail</strong><span>Committed actions can be inspected and undone.</span></div>
            </div>
          </div>
        </section>

        <section className="landing-web-final">
          <div className="landing-web-container landing-web-final-inner">
            <h2>Ready to run your shop by voice?</h2>
            <p>Start with login or create a new account. Your voice commands stay reviewable and under your control.</p>
            <div className="landing-web-cta-row">
              <button type="button" className="landing-web-btn landing-web-btn--primary landing-web-btn--large" onClick={onSignup}>Get started</button>
              <button type="button" className="landing-web-btn landing-web-btn--outline landing-web-btn--large" onClick={onLogin}>Login</button>
            </div>
          </div>
        </section>
      </main>

      <footer className="landing-web-footer">
        <div className="landing-web-container landing-web-footer-inner">
          <div>
            <strong>VaniVyappar</strong>
            <p>Voice-first shop assistant for orders, inventory, deliveries, and billing.</p>
          </div>
          <p>© 2026 VaniVyappar. Voice in. Visual out.</p>
        </div>
      </footer>
    </div>
  );
}

export function LandingScreen({ onLogin, onSignup }: LandingScreenProps) {
  const isDesktop = useIsDesktop();
  return isDesktop ? <WebLanding onLogin={onLogin} onSignup={onSignup} /> : <MobileLanding onLogin={onLogin} onSignup={onSignup} />;
}
