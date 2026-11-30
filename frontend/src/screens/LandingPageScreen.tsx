import { useState } from 'react';
import brandBannerImg from '../assets/vani-vyappar-banner.png';

export interface LandingPageProps {
  onGoToLogin: () => void;
  onGoToSignup: () => void;
  onEnterApp?: () => void;
}

interface DemoScenario {
  id: string;
  label: string;
  spokenText: string;
  language: string;
  intent: string;
  extracted: {
    customer?: string;
    items?: string;
    quantity?: string;
    amount?: string;
    slot?: string;
  };
  resultTitle: string;
  resultBadge: string;
}

const DEMO_SCENARIOS: DemoScenario[] = [
  {
    id: 'order1',
    label: '⚡ Wholesale Order (Hinglish)',
    spokenText: '"Sharmaji ko 20 packet Gemini Sunflower Oil bhejo, delivery kal subah 11 baje"',
    language: 'Hinglish (Hindi + English)',
    intent: 'CREATE_WHOLESALE_ORDER',
    extracted: {
      customer: 'Sharma Kirana Store',
      items: 'Gemini Sunflower Oil (1L Pouch)',
      quantity: '20 packets',
      amount: '₹2,900 (Paid)',
      slot: 'Tomorrow, 11:00 AM',
    },
    resultTitle: 'Wholesale Order 1 Dispatched to Queue',
    resultBadge: 'Order Created',
  },
  {
    id: 'stock1',
    label: '📦 Stock Inward (Hindi)',
    spokenText: '"Inventory mein 50 bag Madhur cheeni add karo, wholesale rate 2150 per bag"',
    language: 'Hindi (हिंदी)',
    intent: 'INVENTORY_STOCK_ADD',
    extracted: {
      items: 'Madhur Pure Crystal Sugar (50kg Bag)',
      quantity: '+50 Bags Inward',
      amount: '₹2,150 / Bag (Wholesale)',
      slot: 'Current Total: 78 Bags in Stock',
    },
    resultTitle: 'Inventory Stock Automatically Updated',
    resultBadge: 'Stock +50 Bags',
  },
  {
    id: 'dispatch1',
    label: '🚚 Dispatch & COD (Hinglish)',
    spokenText: '"Verma Provision Store ka 15 bag basmati chawal dispatch ready mark karo, Cash on Delivery"',
    language: 'Hinglish (Hindi + English)',
    intent: 'DISPATCH_DELIVERY_COD',
    extracted: {
      customer: 'Verma Provision Store',
      items: 'India Gate Basmati Rice (25kg Bag)',
      quantity: '15 bags',
      amount: '₹306 Pending COD Collection',
      slot: 'Today Afternoon (04:00 PM)',
    },
    resultTitle: 'Delivery Order 2 Marked In Transit',
    resultBadge: 'In Transit',
  },
];

interface Testimonial {
  id: string;
  name: string;
  shop: string;
  location: string;
  quote: string;
  rating: number;
  tag: string;
}

const MERCHANT_TESTIMONIALS: Testimonial[] = [
  {
    id: 't1',
    name: 'Rameshwar Gupta',
    shop: 'Shri Ganesh Kirana & General Store',
    location: 'Rasta Peth, Pune',
    quote: '"During evening rush hour from 6 PM to 9 PM, my counter used to get choked. With VaniVyappar, I just speak \'Sharmaji 2 pouch tel aur 5kg sugar\' while putting it in the carry bag. The bill is ready before the customer pulls out their purse."',
    rating: 5,
    tag: '⚡ 5x Faster Billing'
  },
  {
    id: 't2',
    name: 'Deepak Verma',
    shop: 'Verma Provision Store',
    location: 'Sadar Bazar, Nagpur',
    quote: '"The wholesale delivery tracking alone has saved me thousands. When my delivery boy leaves with 15 bags of basmati rice, I know exactly which bills are Cash on Delivery and which are UPI verified. Zero disputes at day end."',
    rating: 5,
    tag: '🚚 Zero COD Disputes'
  },
  {
    id: 't3',
    name: 'Smt. Sunita Sharma',
    shop: 'Sharma Kirana Traders',
    location: 'Main Mandi, Nashik',
    quote: '"My staff does not know computer typing or English. But they speak clear Hindi. They learned VaniVyappar in 10 minutes. It understands \'bori\' and \'packet\' like a human assistant."',
    rating: 5,
    tag: '🗣️ Pure Hindi Speech'
  },
  {
    id: 't4',
    name: 'Kishore Patel',
    shop: 'Patel Super Bazaar',
    location: 'Vashi APMC Mandi, Navi Mumbai',
    quote: '"Earlier we spent 2 hours every night tallying paper diaries after shutter down. Now billing happens on the fly as we speak. I get to go home to my family on time every single day."',
    rating: 5,
    tag: '⏰ 2 Hours Saved Daily'
  },
  {
    id: 't5',
    name: 'Mahesh Deshmukh',
    shop: 'Jay Bhavani Grain & Spices',
    location: 'Chhatrapati Sambhaji Nagar',
    quote: '"The stock alerts are a lifesaver. When Gemini sunflower oil dips below 5 boxes, it immediately warns me. Never missed a bulk supply order to local hotels since installing this."',
    rating: 5,
    tag: '📦 Zero Stock-Outs'
  },
  {
    id: 't6',
    name: 'Anil Agarwal',
    shop: 'Agarwal Wholesale Mart',
    location: 'Market Yard, Pune',
    quote: '"Customers love getting instant WhatsApp receipts with their store name and item list. It builds trust, and zero udhaar disputes because everything has clear timestamped logs."',
    rating: 5,
    tag: '📲 WhatsApp Thermal Bills'
  },
  {
    id: 't7',
    name: 'Rajesh Kothari',
    shop: 'Kothari Dry Fruits & Provisions',
    location: 'APMC Market, Mumbai',
    quote: '"My hands are always dusty weighing cashews and badam. Being able to bill by voice from 2 feet away without touching any dirty phone screen is a massive game changer for hygiene."',
    rating: 5,
    tag: '✋ Clean Hands-Free'
  },
  {
    id: 't8',
    name: 'Pooja Yadav',
    shop: 'Shree Ram Daily Needs',
    location: 'Thane West',
    quote: '"The 4-digit PIN security is so simple. My counter helper can make bills without messing with shop settings or wholesale profit margins. Best app made specifically for Indian kiranas."',
    rating: 5,
    tag: '🔒 Safe 4-Digit PIN'
  }
];

export function LandingPageScreen({ onGoToLogin, onGoToSignup, onEnterApp }: LandingPageProps) {
  const [activeDemo, setActiveDemo] = useState<DemoScenario>(DEMO_SCENARIOS[0]);
  const [isSimulatingAudio, setIsSimulatingAudio] = useState(false);

  const handleSimulate = (scenario: DemoScenario) => {
    setActiveDemo(scenario);
    setIsSimulatingAudio(true);
    setTimeout(() => {
      setIsSimulatingAudio(false);
    }, 900);
  };

  return (
    <div className="landing-page">
      {/* ========================================================
          STICKY TOP NAVIGATION
          ======================================================== */}
      <header className="landing-nav-header">
        <div className="landing-nav-container">
          {/* Brand Banner: Exact image provided + Tagline */}
          <div className="landing-header-brand-wrap">
            <img
              src={brandBannerImg}
              alt="VaniVyappar"
              className="landing-header-brand-banner"
            />
            <div className="landing-header-tagline-wrap">
              <span className="landing-header-tagline">VOICE FIRST OPERATIONS</span>
            </div>
          </div>

          {/* Right Side: Login & Sign up buttons only */}
          <div className="landing-header-actions">
            <button
              type="button"
              className="landing-auth-pill-btn landing-auth-pill-btn--login"
              onClick={onGoToLogin}
              aria-label="Login"
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
              <span>Login</span>
            </button>
            <button
              type="button"
              className="landing-auth-pill-btn landing-auth-pill-btn--signup"
              onClick={onGoToSignup}
              aria-label="Sign up"
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <line x1="19" y1="8" x2="19" y2="14" />
                <line x1="22" y1="11" x2="16" y2="11" />
              </svg>
              <span>Sign up</span>
            </button>
          </div>
        </div>
      </header>

      {/* ========================================================
          HERO SECTION
          ======================================================== */}
      <section className="landing-hero-section">
        <div className="landing-hero-container">
          <div className="landing-hero-badge">
            <span className="landing-hero-badge-dot"></span>
            Built for Bharat&apos;s 12 Million+ Kirana &amp; Wholesale Merchants
          </div>

          <h1 className="landing-hero-title">
            Bol Ke Vyappar Chalao,
            <span className="landing-hero-title-highlight"> Ab Vyappar Made Easy.</span>
          </h1>

          <p className="landing-hero-slogan">
            Yeh h naye Bharat ki nishani, Bolke aage badhega India
          </p>

          <p className="landing-hero-subtitle">
            Weigh grains, pack spices, or count cash while speaking your customer orders in natural Hindi or Hinglish.
            VaniVyappar creates wholesale bills, adjusts live stock, and sends WhatsApp thermal receipts in under 5 seconds.
          </p>

          <div className="landing-hero-cta-row">
            <button
              type="button"
              className="landing-hero-cta-btn landing-hero-cta-btn--primary"
              onClick={onGoToSignup}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                <line x1="12" y1="19" x2="12" y2="23" />
                <line x1="8" y1="23" x2="16" y2="23" />
              </svg>
              <span>Get Started Free</span>
            </button>

            <a
              href="#interactive-demo"
              className="landing-hero-cta-btn landing-hero-cta-btn--secondary"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                <polygon points="5 3 19 12 5 21 5 3" />
              </svg>
              <span>Try Live Voice Sandbox</span>
            </a>

            {onEnterApp && (
              <button
                type="button"
                className="landing-hero-cta-btn landing-hero-cta-btn--ghost"
                onClick={onEnterApp}
              >
                Launch App Directly ⚡
              </button>
            )}
          </div>

          <div className="landing-hero-metrics-pill-row">
            <div className="landing-hero-metric-pill">
              <strong>🗣️ Hindi / Hinglish / English</strong>
              <span>Voice Assistant</span>
            </div>
            <div className="landing-hero-metric-pill">
              <strong>📦 Live Stock</strong>
              <span>Monitoring</span>
            </div>
            <div className="landing-hero-metric-pill">
              <strong>🚚 Deliveries &amp;</strong>
              <span>Order Status</span>
            </div>
            <div className="landing-hero-metric-pill">
              <strong>🧾 Digital</strong>
              <span>Receipts</span>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================
          WHY VANIVYAPPAR IS IMPORTANT SECTION
          ======================================================== */}
      <section id="why-important" className="landing-section landing-section--why">
        <div className="landing-section-container">
          <div className="landing-section-header">
            <span className="landing-section-tag">NEED OF VANIVYAPPAR</span>
            <h2 className="landing-section-heading">Main Problems Faced by Indian Shopkeepers</h2>
            <p className="landing-section-sub">
              A busy Kirana merchant doesn't have time to sit behind a desktop computer or type with oil-covered fingers while 10 customers wait at the counter.
            </p>
          </div>

          <div className="landing-problems-journey-wrapper">
            {/* Hand-drawn style connecting path */}
            <svg
              className="landing-problems-path-svg"
              viewBox="0 0 1000 420"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="probPathGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#059669" />
                  <stop offset="30%" stopColor="#10b981" />
                  <stop offset="70%" stopColor="#047857" />
                  <stop offset="100%" stopColor="#10b981" />
                </linearGradient>
                <filter id="probGlow" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="3.5" result="blur" />
                  <feComposite in="SourceGraphic" in2="blur" operator="over" />
                </filter>
              </defs>
              
              {/* Connecting curve matching user drawing */}
              <path
                d="M 18 160 C 60 160 85 160 145 160 C 200 160 260 310 380 310 C 450 310 500 240 560 240 C 600 240 620 310 650 310 C 740 310 790 160 870 160 C 920 160 950 250 982 320"
                stroke="url(#probPathGrad)"
                strokeWidth="5"
                strokeDasharray="10 6"
                strokeLinecap="round"
                filter="url(#probGlow)"
              />
              
              {/* Start node */}
              <circle cx="18" cy="160" r="11" fill="#0f513d" stroke="#10b981" strokeWidth="4.5" />
              <circle cx="18" cy="160" r="4.5" fill="#6ee7b7" />
              
              {/* End node */}
              <circle cx="982" cy="320" r="11" fill="#0f513d" stroke="#10b981" strokeWidth="4.5" />
              <circle cx="982" cy="320" r="4.5" fill="#6ee7b7" />
            </svg>

            {/* 4 Staggered Problem Boxes */}
            <div className="landing-problems-grid">
              {/* Box 1: Top Left */}
              <div className="landing-problem-box landing-problem-box--top">
                <div className="landing-problem-box-header">
                  <span className="landing-problem-num">01</span>
                  <div className="landing-problem-icon-badge">✋</div>
                </div>
                <h3 className="landing-problem-title">Busy &amp; Dusty Hands</h3>
                <p className="landing-problem-desc">
                  Weighing grains, scooping sugar, or pouring cooking oil leaves flour and oil on fingers. Touching mobile screens slows the rush and ruins devices.
                </p>
                <div className="landing-problem-solved-badge">
                  <span>✓ Hands-Free Voice Entry</span>
                </div>
              </div>

              {/* Box 2: Bottom Left */}
              <div className="landing-problem-box landing-problem-box--bottom">
                <div className="landing-problem-box-header">
                  <span className="landing-problem-num">02</span>
                  <div className="landing-problem-icon-badge">🗣️</div>
                </div>
                <h3 className="landing-problem-title">Language &amp; Typing Barrier</h3>
                <p className="landing-problem-desc">
                  English POS dropdowns and barcodes fail when Indian wholesale trade runs on spoken Hinglish: <em>&quot;20 packet tel bhejo, 50 bori atta kal subah&quot;</em>.
                </p>
                <div className="landing-problem-solved-badge">
                  <span>✓ Native Hindi &amp; Hinglish AI</span>
                </div>
              </div>

              {/* Box 3: Bottom Right */}
              <div className="landing-problem-box landing-problem-box--bottom">
                <div className="landing-problem-box-header">
                  <span className="landing-problem-num">03</span>
                  <div className="landing-problem-icon-badge">⚠️</div>
                </div>
                <h3 className="landing-problem-title">Sudden Stock-Outs</h3>
                <p className="landing-problem-desc">
                  Discovering that sugar or oil is finished only when a customer asks for it costs merchants ₹5,000+ weekly in lost sales to neighboring shops.
                </p>
                <div className="landing-problem-solved-badge">
                  <span>✓ Real-Time Low-Stock Warnings</span>
                </div>
              </div>

              {/* Box 4: Top Right */}
              <div className="landing-problem-box landing-problem-box--top">
                <div className="landing-problem-box-header">
                  <span className="landing-problem-num">04</span>
                  <div className="landing-problem-icon-badge">📒</div>
                </div>
                <h3 className="landing-problem-title">Lost Slips &amp; Forgotten Udhaar</h3>
                <p className="landing-problem-desc">
                  Paper khata slips tear or get lost during delivery dispatches, leading to disputes with customers and painful uncollected Cash on Delivery.
                </p>
                <div className="landing-problem-solved-badge">
                  <span>✓ 1-Tap WhatsApp Receipts</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================
          INTERACTIVE VOICE SIMULATOR SANDBOX
          ======================================================== */}
      <section id="interactive-demo" className="landing-section landing-section--demo">
        <div className="landing-section-container">
          <div className="landing-section-header">
            <div className="landing-live-tag-container">
              <button
                type="button"
                className="landing-green-glowing-btn"
                onClick={() => handleSimulate(activeDemo)}
                aria-label="Try VaniVyappar live in action"
                title="Click to simulate live voice command"
              >
                <span className="landing-glow-dot-pulse" aria-hidden="true"></span>
                <span>Live Demo</span>
              </button>
              <span className="landing-section-tag landing-section-tag--demo">
                LIVE INTERACTIVE PLATFORM
              </span>
            </div>
            <h2 className="landing-section-heading landing-section-heading--demo">
              Try Vani Vyappar in Action!
            </h2>
            <p className="landing-section-sub">
              Tap any realistic shopkeeper phrase below to watch how VaniVyappar transcribes speech, extracts entities, and executes the operation instantaneously.
            </p>
          </div>

          <div className="landing-demo-box">
            {/* Left Column: Sample Phrases */}
            <div className="landing-demo-left">
              <h4 className="landing-demo-column-title">1. Choose a Merchant Voice Command:</h4>
              <div className="landing-demo-scenarios-list">
                {DEMO_SCENARIOS.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    className={`landing-demo-scenario-btn ${activeDemo.id === sc.id ? 'landing-demo-scenario-btn--active' : ''}`}
                    onClick={() => handleSimulate(sc)}
                  >
                    <div className="landing-demo-scenario-top">
                      <span className="landing-demo-scenario-badge">{sc.label}</span>
                      <span className="landing-demo-scenario-lang">{sc.language}</span>
                    </div>
                    <p className="landing-demo-scenario-quote">{sc.spokenText}</p>
                  </button>
                ))}
              </div>

              <div className="landing-demo-mic-trigger">
                <button
                  type="button"
                  className={`landing-demo-mic-btn ${isSimulatingAudio ? 'landing-demo-mic-btn--listening' : ''}`}
                  onClick={() => handleSimulate(activeDemo)}
                >
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                    <path d="M19 10v2a7 7 0 0 1-14 0v-2" fill="none" stroke="currentColor" strokeWidth="2" />
                    <line x1="12" y1="19" x2="12" y2="23" stroke="currentColor" strokeWidth="2" />
                    <line x1="8" y1="23" x2="16" y2="23" stroke="currentColor" strokeWidth="2" />
                  </svg>
                  <span>{isSimulatingAudio ? 'Transcribing Voice Input...' : 'Simulate Voice Trigger'}</span>
                </button>
                <span className="landing-demo-mic-note">Or speak directly in the app after login!</span>
              </div>
            </div>

            {/* Right Column: Live Result Slip */}
            <div className="landing-demo-right">
              <h4 className="landing-demo-column-title">2. AI Extraction &amp; Instant Execution:</h4>

              <div className="landing-demo-execution-card">
                <div className="landing-demo-exec-header">
                  <div className="landing-demo-pulse-indicator">
                    <span className="landing-demo-pulse-circle"></span>
                    <span>AI Engine Status: Processed (0.38s)</span>
                  </div>
                  <span className="landing-demo-exec-badge">{activeDemo.resultBadge}</span>
                </div>

                <div className="landing-demo-transcription-bubble">
                  <span className="landing-demo-bubble-label">TRANSCRIPTION:</span>
                  <p className="landing-demo-bubble-text">{activeDemo.spokenText}</p>
                </div>

                <div className="landing-demo-parsed-grid">
                  {activeDemo.extracted.customer && (
                    <div className="landing-demo-parsed-item">
                      <span className="landing-demo-item-label">Customer</span>
                      <strong className="landing-demo-item-val">{activeDemo.extracted.customer}</strong>
                    </div>
                  )}
                  {activeDemo.extracted.items && (
                    <div className="landing-demo-parsed-item">
                      <span className="landing-demo-item-label">Item &amp; SKU</span>
                      <strong className="landing-demo-item-val">{activeDemo.extracted.items}</strong>
                    </div>
                  )}
                  {activeDemo.extracted.quantity && (
                    <div className="landing-demo-parsed-item">
                      <span className="landing-demo-item-label">Quantity</span>
                      <strong className="landing-demo-item-val">{activeDemo.extracted.quantity}</strong>
                    </div>
                  )}
                  {activeDemo.extracted.amount && (
                    <div className="landing-demo-parsed-item">
                      <span className="landing-demo-item-label">Price / Value</span>
                      <strong className="landing-demo-item-val">{activeDemo.extracted.amount}</strong>
                    </div>
                  )}
                  {activeDemo.extracted.slot && (
                    <div className="landing-demo-parsed-item">
                      <span className="landing-demo-item-label">Dispatch / Stock</span>
                      <strong className="landing-demo-item-val">{activeDemo.extracted.slot}</strong>
                    </div>
                  )}
                </div>

                <div className="landing-demo-action-bar">
                  <span className="landing-demo-action-text">✓ {activeDemo.resultTitle}</span>
                  <button
                    type="button"
                    className="landing-demo-test-btn"
                    onClick={onGoToSignup}
                  >
                    Use in Your Store →
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================
          CORE FEATURES OVERVIEW
          ======================================================== */}
      <section id="features" className="landing-section landing-section--features">
        <div className="landing-section-container">
          <div className="landing-section-header">
            <span className="landing-section-tag">EVERYTHING VANI VYAPPAR DOES FOR YOU</span>
            <h2 className="landing-section-heading">Everything You Need to Power Your Daily Operations</h2>
            <p className="landing-section-sub">
              Engineered with deep empathy for high-traffic retail counters, wholesale grain mandis, and general provision stores.
            </p>
          </div>

          <div className="landing-features-grid">
            <div className="landing-feature-card">
              <div className="landing-feature-icon-wrap">🎙️</div>
              <h3>Hands-Free Voice Register</h3>
              <p>
                Natural microphone voice recognition tuned for Hindi, Hinglish, and Indian English with 98.6% Kirana SKU recognition.
              </p>
              <ul className="landing-feature-list">
                <li>Understands colloquial Kirana measurements</li>
                <li>One-tap confirmation or full automated execution</li>
                <li>Review queue for ambiguous verbal instructions</li>
              </ul>
            </div>

            <div className="landing-feature-card">
              <div className="landing-feature-icon-wrap">📦</div>
              <h3>Live Wholesale Inventory</h3>
              <p>
                Pre-loaded with popular Indian brand staples (Gemini, Fortune, Saffola, Madhur Sugar, India Gate Basmati, Aashirvaad Atta).
              </p>
              <ul className="landing-feature-list">
                <li>Wholesale unit variants: 1L Pouch, 5L Can, 50kg Bag</li>
                <li>Instant visual low-stock red badges</li>
                <li>One-click stock refresh and inventory import</li>
              </ul>
            </div>

            <div className="landing-feature-card">
              <div className="landing-feature-icon-wrap">🚚</div>
              <h3>Delivery &amp; COD Route Dispatch</h3>
              <p>
                Manage morning and afternoon delivery dispatches, driver assignments, and pending cash-on-delivery collections.
              </p>
              <ul className="landing-feature-list">
                <li>High, Medium, and Low priority sorting</li>
                <li>Dark navy blue &apos;In Transit&apos; status tracking</li>
                <li>Clear delivery addresses without confusing code clutter</li>
              </ul>
            </div>

            <div className="landing-feature-card">
              <div className="landing-feature-icon-wrap">🧾</div>
              <h3>Thermal Receipts &amp; WhatsApp Bills</h3>
              <p>
                Give customers professional slips on the spot or dispatch digital PDF receipts directly to their WhatsApp.
              </p>
              <ul className="landing-feature-list">
                <li>Compact 58mm / 80mm thermal receipt generator</li>
                <li>Automatic subtotal, discount, and GST breakdowns</li>
                <li>Full audit commit logs for peace of mind</li>
              </ul>
            </div>

            <div className="landing-feature-card">
              <div className="landing-feature-icon-wrap">🔒</div>
              <h3>Quick 4-Digit Counter PIN Security</h3>
              <p>
                Designed for staff rotation. Prevent unauthorized changes while allowing authorized assistants fast counter access.
              </p>
              <ul className="landing-feature-list">
                <li>Fast login with mobile number and 4-digit PIN</li>
                <li>No complicated passwords for counter assistants</li>
                <li>Local profile persistence per device</li>
              </ul>
            </div>

            <div className="landing-feature-card">
              <div className="landing-feature-icon-wrap">📊</div>
              <h3>Daily Store Health Dashboard</h3>
              <p>
                Real-time snapshot of today&apos;s sales, active wholesale orders, pending dispatches, and urgent reorder advisories.
              </p>
              <ul className="landing-feature-list">
                <li>Clean high-contrast emerald &amp; mint layout</li>
                <li>Instant order dispatch status counts</li>
                <li>Quick operations shortcuts to voice and receipts</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================
          MERCHANT STORIES / TESTIMONIALS
          ======================================================== */}
      <section id="testimonials" className="landing-section landing-section--testimonials">
        <div className="landing-section-container">
          <div className="landing-section-header">
            <span className="landing-section-tag">TESTED ON THE SHOP FLOOR</span>
            <h2 className="landing-section-heading">Trusted by Kirana Store Owners Across Maharashtra</h2>
            <p className="landing-section-sub">
              Over 1,200+ grocers and wholesale merchants save time and eliminate billing errors every day.
            </p>
          </div>
        </div>

        {/* Continuous Rotating Horizontal Feedbacks Carousel / Marquee */}
        <div className="landing-testimonials-marquee-wrapper" aria-label="Customer feedbacks rotating carousel">
          <div className="landing-testimonials-track">
            {/* First set of testimonials */}
            {MERCHANT_TESTIMONIALS.map((t) => (
              <div key={t.id} className="landing-testimonial-card">
                <div className="landing-testimonial-top">
                  <div className="landing-testimonial-rating" aria-label="5 stars">★★★★★</div>
                  <span className="landing-testimonial-pill">{t.tag}</span>
                </div>
                <p className="landing-testimonial-quote">{t.quote}</p>
                <div className="landing-testimonial-author">
                  <strong>{t.name}</strong>
                  <span className="landing-testimonial-shop">{t.shop}</span>
                  <span className="landing-testimonial-city">{t.location}</span>
                </div>
              </div>
            ))}
            {/* Duplicated set for seamless continuous infinite rotation */}
            {MERCHANT_TESTIMONIALS.map((t) => (
              <div key={`${t.id}-duplicate`} className="landing-testimonial-card" aria-hidden="true">
                <div className="landing-testimonial-top">
                  <div className="landing-testimonial-rating">★★★★★</div>
                  <span className="landing-testimonial-pill">{t.tag}</span>
                </div>
                <p className="landing-testimonial-quote">{t.quote}</p>
                <div className="landing-testimonial-author">
                  <strong>{t.name}</strong>
                  <span className="landing-testimonial-shop">{t.shop}</span>
                  <span className="landing-testimonial-city">{t.location}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="landing-testimonials-marquee-hint">
          <span>💡 Hover over any card to pause rotation and read</span>
        </div>
      </section>

      {/* ========================================================
          FINAL CTA FOOTER BANNER
          ======================================================== */}
      <section className="landing-final-cta-section">
        <div className="landing-final-cta-container">
          <h2 className="landing-final-cta-title">Upgrade Your Kirana Store to Voice Today</h2>
          <p className="landing-final-cta-sub">
            Join hundreds of forward-thinking merchants running hands-free, faster, and more profitable shops.
          </p>

          <div className="landing-final-cta-buttons">
            <button
              type="button"
              className="landing-final-btn landing-final-btn--primary"
              onClick={onGoToSignup}
            >
              🚀 Create Merchant Account (Free)
            </button>
            <button
              type="button"
              className="landing-final-btn landing-final-btn--secondary"
              onClick={onGoToLogin}
            >
              🔑 Existing Merchant Login
            </button>
          </div>

          <p className="landing-final-note">Instant setup in 60 seconds · Android &amp; PC compatible</p>
        </div>
      </section>

      {/* ========================================================
          FOOTER
          ======================================================== */}
      <footer className="landing-footer">
        <div className="landing-footer-container">
          <div className="landing-footer-left">
            <div className="landing-footer-brand">
              <img src={brandBannerImg} alt="VaniVyappar" className="landing-footer-banner-img" />
              <span className="landing-footer-brand-name">VaniVyappar</span>
            </div>
            <p className="landing-footer-desc">
              Voice-First Commerce &amp; Operating System empowering India&apos;s micro, small, and medium retailers.
            </p>
          </div>

          <div className="landing-footer-links">
            <div className="landing-footer-col">
              <h4>Product</h4>
              <a href="#features">Voice Assistant</a>
              <a href="#features">Wholesale Inventory</a>
              <a href="#features">Delivery Dispatch</a>
              <a href="#features">Thermal Receipts</a>
            </div>
            <div className="landing-footer-col">
              <h4>Operations</h4>
              <button type="button" onClick={onGoToLogin} className="landing-footer-link-btn">Merchant Login</button>
              <button type="button" onClick={onGoToSignup} className="landing-footer-link-btn">New Store Register</button>
              <button
                type="button"
                onClick={() => alert('VaniVyappar Mobile App download starting (Android APK / PWA)...')}
                className="landing-footer-link-btn landing-footer-download-btn"
              >
                📲 Download App
              </button>
            </div>
            <div className="landing-footer-col">
              <h4>Support</h4>
              <a href="mailto:vanivyappar2026@gmail.com" className="landing-footer-email-link">
                ✉️ vanivyappar2026@gmail.com
              </a>
              <span>Pune Mandi Support Hub</span>
              <span>Mon - Sat: 8 AM - 10 PM</span>
              <span>Hindi &amp; Hinglish Helpdesk</span>
            </div>
          </div>
        </div>

        <div className="landing-footer-bottom">
          <p>© 2026 VaniVyappar Technologies. Built with pride for Indian merchants &amp; retailers.</p>
        </div>
      </footer>
    </div>
  );
}
