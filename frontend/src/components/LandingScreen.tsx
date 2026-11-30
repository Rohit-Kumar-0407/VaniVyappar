import logoImg from '../assets/vani-vyappar-logo.png';
import brandTextImg from '../assets/vani-vyappar-text.png';

interface LandingScreenProps {
  onLogin: () => void;
  onSignup: () => void;
}

const features = [
  { icon: '🎙️', title: 'Speak naturally', text: 'Orders, stock and deliveries in Hindi, Hinglish or English.' },
  { icon: '👀', title: 'Review before save', text: 'Every parsed change waits for your confirmation.' },
  { icon: '↩️', title: 'Undo anytime', text: 'Commit with confidence and reverse mistakes from the audit trail.' },
];

export function LandingScreen({ onLogin, onSignup }: LandingScreenProps) {
  return (
    <main className="landing-page">
      <div className="landing-glow landing-glow--one" aria-hidden="true" />
      <div className="landing-glow landing-glow--two" aria-hidden="true" />

      <section className="landing-phone" aria-labelledby="landing-title">
        <header className="landing-brand">
          <img className="landing-logo" src={logoImg} alt="VaniVyappar Logo" />
          <img className="landing-brand-text" src={brandTextImg} alt="VaniVyappar" />
        </header>

        <div className="landing-content">
          <p className="landing-eyebrow">Voice-first shop assistant</p>
          <h1 id="landing-title" className="landing-title">
            Run your shop<br />
            <span>by voice.</span>
          </h1>
          <p className="landing-subtitle">
            Speak an order or stock update, see it clearly, then confirm. No typing, no guesswork.
          </p>

          <ul className="landing-features">
            {features.map((feature) => (
              <li className="landing-feature" key={feature.title}>
                <span className="landing-feature-icon" aria-hidden="true">{feature.icon}</span>
                <span>
                  <strong>{feature.title}</strong>
                  <small>{feature.text}</small>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="landing-actions">
          <button type="button" className="landing-primary" onClick={onLogin}>
            Login
          </button>
          <button type="button" className="landing-secondary" onClick={onSignup}>
            Sign up
          </button>
        </div>

        <footer className="landing-footer">
          <span className="landing-status-dot" aria-hidden="true" />
          Voice in. Visual out.
        </footer>
      </section>
    </main>
  );
}
