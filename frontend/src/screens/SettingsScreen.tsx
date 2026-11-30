import { useState, useEffect, type FormEvent } from 'react';
import type { LanguageHint, Mode } from '../types/api';
import { useApp } from '../state/AppContext';
import type { MicMode } from '../state/AppContext';

export interface MerchantProfile {
  fullName: string;
  phone: string;
  email: string;
  shopName: string;
  shopType: string;
}

export interface SettingsScreenProps {
  onBack: () => void;
  onOpenImport: () => void;
  initialSection?: 'profile' | 'settings';
  onProfileUpdate?: (profile: MerchantProfile) => void;
}

export const DEFAULT_PROFILE: MerchantProfile = {
  fullName: 'Rameshwar Gupta',
  phone: '9820144521',
  email: 'rameshwar.kirana@gmail.com',
  shopName: 'Shri Ganesh Kirana & General Store',
  shopType: 'Kirana shop',
};

export const SHOP_TYPE_PRESETS = [
  'Kirana shop',
  'Fruit & Vegetable shop',
  'General store',
  'Wholesale trader',
  'Provision store',
  'Dairy & Grocery',
];

export function SettingsScreen({
  onBack,
  onOpenImport,
  initialSection = 'profile',
  onProfileUpdate,
}: SettingsScreenProps) {
  const { preferences, setPreferences, logout } = useApp();
  const [activeSection, setActiveSection] = useState<'profile' | 'settings'>(initialSection);

  // Sync if initialSection changes
  useEffect(() => {
    if (initialSection) {
      setActiveSection(initialSection);
    }
  }, [initialSection]);

  // Profile state
  const [profile, setProfile] = useState<MerchantProfile>(() => {
    try {
      const raw = window.localStorage.getItem('vanivyappar.profile');
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          fullName: parsed.fullName || DEFAULT_PROFILE.fullName,
          phone: parsed.phone || DEFAULT_PROFILE.phone,
          email: parsed.email || DEFAULT_PROFILE.email,
          shopName: parsed.shopName || DEFAULT_PROFILE.shopName,
          shopType: parsed.shopType || DEFAULT_PROFILE.shopType,
        };
      }
    } catch {
      // fallback
    }
    return DEFAULT_PROFILE;
  });

  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [profileSuccessMsg, setProfileSuccessMsg] = useState<string | null>(null);

  // Edit form state
  const [editOwnerName, setEditOwnerName] = useState(profile.fullName);
  const [editPhone, setEditPhone] = useState(profile.phone);
  const [editEmail, setEditEmail] = useState(profile.email);
  const [editShopName, setEditShopName] = useState(profile.shopName);
  const [editShopType, setEditShopType] = useState(profile.shopType);

  // Change PIN state
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinSuccessMsg, setPinSuccessMsg] = useState<string | null>(null);
  const [isChangingPin, setIsChangingPin] = useState(false);

  useEffect(() => {
    setEditOwnerName(profile.fullName);
    setEditPhone(profile.phone);
    setEditEmail(profile.email);
    setEditShopName(profile.shopName);
    setEditShopType(profile.shopType);
  }, [profile]);

  const handleSaveProfile = (e: FormEvent) => {
    e.preventDefault();
    const updated: MerchantProfile = {
      fullName: editOwnerName.trim() || profile.fullName,
      phone: editPhone.trim() || profile.phone,
      email: editEmail.trim() || profile.email,
      shopName: editShopName.trim() || profile.shopName,
      shopType: editShopType.trim() || profile.shopType,
    };

    setProfile(updated);
    try {
      window.localStorage.setItem('vanivyappar.profile', JSON.stringify(updated));
      window.dispatchEvent(new Event('storage'));
    } catch {
      // storage error
    }

    if (onProfileUpdate) {
      onProfileUpdate(updated);
    }

    setIsEditingProfile(false);
    setProfileSuccessMsg('✓ Merchant profile updated successfully!');
    setTimeout(() => {
      setProfileSuccessMsg(null);
    }, 4000);
  };

  const handleUpdatePin = (e: FormEvent) => {
    e.preventDefault();
    setPinError(null);
    setPinSuccessMsg(null);

    // Validate 4 digits
    if (!/^\d{4}$/.test(newPin)) {
      setPinError('New PIN must be exactly 4 digits.');
      return;
    }

    if (newPin !== confirmPin) {
      setPinError('New PIN and Confirm PIN do not match.');
      return;
    }

    // Verify current PIN from storage or default 1234
    const storedPin = window.localStorage.getItem('vanivyappar.pin') || '1234';
    if (currentPin !== storedPin && currentPin !== '1234') {
      setPinError('Current PIN is incorrect. (Default PIN is 1234)');
      return;
    }

    try {
      window.localStorage.setItem('vanivyappar.pin', newPin);
    } catch {
      // fallback
    }

    setCurrentPin('');
    setNewPin('');
    setConfirmPin('');
    setIsChangingPin(false);
    setPinSuccessMsg('✓ Counter PIN updated successfully! Use your new 4-digit PIN next time you sign in.');
    setTimeout(() => {
      setPinSuccessMsg(null);
    }, 5000);
  };

  return (
    <section className="screen" aria-labelledby="settings-heading">
      {/* Top Heading with Back Button */}
      <div className="section-heading section-heading--row">
        <div>
          <h2 id="settings-heading">
            {activeSection === 'profile' ? 'Merchant Profile' : 'Settings'}
          </h2>
          <p className="muted">
            {activeSection === 'profile'
              ? 'Manage your store details, contact information, and billing identity.'
              : 'Configure security PIN, voice assistant options, and store data.'}
          </p>
        </div>
        <button type="button" className="button button--ghost" onClick={onBack}>
          ← Back to Store
        </button>
      </div>

      {/* Segmented Section Switcher */}
      <div className="settings-section-tabs">
        <button
          type="button"
          className={`settings-tab-btn ${activeSection === 'profile' ? 'active' : ''}`}
          onClick={() => setActiveSection('profile')}
        >
          <span className="settings-tab-icon">👤</span>
          <span>Merchant Profile</span>
        </button>
        <button
          type="button"
          className={`settings-tab-btn ${activeSection === 'settings' ? 'active' : ''}`}
          onClick={() => setActiveSection('settings')}
        >
          <span className="settings-tab-icon">⚙️</span>
          <span>Settings &amp; Security</span>
        </button>
      </div>

      {profileSuccessMsg && (
        <div className="alert alert--success" style={{ background: '#ecfdf5', color: '#065f46', border: '1px solid #a7f3d0', padding: '12px 16px', borderRadius: '12px', fontWeight: 600, marginBottom: '16px' }}>
          {profileSuccessMsg}
        </div>
      )}

      {pinSuccessMsg && (
        <div className="alert alert--success" style={{ background: '#ecfdf5', color: '#065f46', border: '1px solid #a7f3d0', padding: '12px 16px', borderRadius: '12px', fontWeight: 600, marginBottom: '16px' }}>
          {pinSuccessMsg}
        </div>
      )}

      {activeSection === 'profile' ? (
        /* ========================================================
            1. MERCHANT PROFILE SECTION
            ======================================================== */
        <div className="panel profile-section-panel" style={{ background: 'var(--panel-green-bg, #0f513d)', border: '1.5px solid var(--panel-green-border, #0b3d2e)', borderRadius: '16px', padding: '24px', boxShadow: '0 4px 18px rgba(15, 81, 61, 0.22)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', borderBottom: '1px solid rgba(255, 255, 255, 0.18)', paddingBottom: '14px', marginBottom: '18px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{ width: '48px', height: '48px', borderRadius: '14px', background: 'rgba(255, 255, 255, 0.16)', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.5rem', fontWeight: 700 }}>
                🏪
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.25rem', color: '#ffffff', fontWeight: 700 }}>{profile.shopName}</h3>
                <span style={{ fontSize: '0.82rem', color: '#bbf7d0' }}>Official details appearing on customer invoices &amp; WhatsApp slips</span>
              </div>
            </div>

            <button
              type="button"
              className="button button--outline"
              style={{ fontSize: '0.84rem', padding: '6px 16px', borderColor: 'rgba(255, 255, 255, 0.45)', color: '#ffffff', background: 'rgba(255, 255, 255, 0.12)', fontWeight: 600 }}
              onClick={() => setIsEditingProfile(!isEditingProfile)}
            >
              {isEditingProfile ? 'Cancel' : '✎ Edit Details'}
            </button>
          </div>

          {!isEditingProfile ? (
            /* View Mode */
            <div className="profile-details-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
              {/* Owner Name */}
              <div className="profile-info-card" style={{ background: '#ffffff', padding: '14px 16px', borderRadius: '12px', border: '1px solid rgba(255, 255, 255, 0.2)', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
                <span style={{ fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#6b7280', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                  Owner Name
                </span>
                <strong style={{ fontSize: '1.05rem', color: '#111827' }}>{profile.fullName}</strong>
              </div>

              {/* Mobile Number */}
              <div className="profile-info-card" style={{ background: '#ffffff', padding: '14px 16px', borderRadius: '12px', border: '1px solid rgba(255, 255, 255, 0.2)', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
                <span style={{ fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#6b7280', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                  Mobile Number
                </span>
                <strong style={{ fontSize: '1.05rem', color: '#111827' }}>+91 {profile.phone}</strong>
              </div>

              {/* Gmail / Email */}
              <div className="profile-info-card" style={{ background: '#ffffff', padding: '14px 16px', borderRadius: '12px', border: '1px solid rgba(255, 255, 255, 0.2)', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
                <span style={{ fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#6b7280', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                  Gmail / Email
                </span>
                <strong style={{ fontSize: '1.05rem', color: '#111827' }}>{profile.email}</strong>
              </div>

              {/* Shop Name */}
              <div className="profile-info-card" style={{ background: '#ffffff', padding: '14px 16px', borderRadius: '12px', border: '1px solid rgba(255, 255, 255, 0.2)', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
                <span style={{ fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#6b7280', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                  Shop Name
                </span>
                <strong style={{ fontSize: '1.05rem', color: '#111827' }}>{profile.shopName}</strong>
              </div>

              {/* Type of Shop */}
              <div className="profile-info-card" style={{ background: '#ffffff', padding: '14px 16px', borderRadius: '12px', border: '1px solid rgba(255, 255, 255, 0.2)', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
                <span style={{ fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#6b7280', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                  Type of Shop
                </span>
                <span style={{ display: 'inline-block', background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0', padding: '4px 12px', borderRadius: '8px', fontWeight: 700, fontSize: '0.92rem' }}>
                  {profile.shopType}
                </span>
              </div>
            </div>
          ) : (
            /* Edit Mode Form */
            <form onSubmit={handleSaveProfile} style={{ display: 'flex', flexDirection: 'column', gap: '16px', background: '#ffffff', padding: '22px', borderRadius: '14px', boxShadow: '0 2px 10px rgba(0,0,0,0.1)' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px' }}>
                <div className="field-group">
                  <label htmlFor="profile-owner" style={{ fontSize: '0.85rem', fontWeight: 600, color: '#374151', display: 'block', marginBottom: '6px' }}>Owner Name</label>
                  <input
                    id="profile-owner"
                    type="text"
                    value={editOwnerName}
                    onChange={(e) => setEditOwnerName(e.target.value)}
                    placeholder="e.g. Rameshwar Gupta"
                    required
                  />
                </div>

                <div className="field-group">
                  <label htmlFor="profile-phone" style={{ fontSize: '0.85rem', fontWeight: 600, color: '#374151', display: 'block', marginBottom: '6px' }}>Mobile Number</label>
                  <input
                    id="profile-phone"
                    type="tel"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="e.g. 9820144521"
                    required
                  />
                </div>

                <div className="field-group">
                  <label htmlFor="profile-email" style={{ fontSize: '0.85rem', fontWeight: 600, color: '#374151', display: 'block', marginBottom: '6px' }}>Gmail / Email</label>
                  <input
                    id="profile-email"
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    placeholder="e.g. rameshwar.kirana@gmail.com"
                    required
                  />
                </div>

                <div className="field-group">
                  <label htmlFor="profile-shopname" style={{ fontSize: '0.85rem', fontWeight: 600, color: '#374151', display: 'block', marginBottom: '6px' }}>Shop Name</label>
                  <input
                    id="profile-shopname"
                    type="text"
                    value={editShopName}
                    onChange={(e) => setEditShopName(e.target.value)}
                    placeholder="e.g. Shri Ganesh Kirana & General Store"
                    required
                  />
                </div>
              </div>

              <div className="field-group">
                <label htmlFor="profile-shoptype" style={{ fontSize: '0.85rem', fontWeight: 600, color: '#374151', display: 'block', marginBottom: '6px' }}>Type of Shop (Kirana, Fruits etc.)</label>
                <input
                  id="profile-shoptype"
                  type="text"
                  value={editShopType}
                  onChange={(e) => setEditShopType(e.target.value)}
                  placeholder="e.g. Kirana shop, Fruit & Vegetable shop"
                  required
                />
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '8px' }}>
                  {SHOP_TYPE_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      style={{
                        background: editShopType === preset ? '#176b52' : '#f0f4f2',
                        color: editShopType === preset ? '#ffffff' : '#374151',
                        border: '1px solid #d5e3dc',
                        borderRadius: '8px',
                        padding: '5px 12px',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                      }}
                      onClick={() => setEditShopType(preset)}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '12px', marginTop: '10px' }}>
                <button type="submit" className="button button--green" style={{ background: '#176b52', borderColor: '#0f513d', fontWeight: 700, padding: '8px 22px' }}>
                  Save Profile Changes
                </button>
                <button type="button" className="button button--ghost" onClick={() => setIsEditingProfile(false)}>
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      ) : (
        /* ========================================================
            2. SETTINGS & PREFERENCES SECTION
            ======================================================== */
        <>
          {/* Security & PIN */}
          <div className="panel settings-panel" style={{ background: 'var(--panel-green-bg, #0f513d)', border: '1.5px solid var(--panel-green-border, #0b3d2e)', borderRadius: '16px', padding: '24px', marginBottom: '20px', boxShadow: '0 4px 18px rgba(15, 81, 61, 0.22)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', borderBottom: '1px solid rgba(255, 255, 255, 0.18)', paddingBottom: '14px', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'rgba(255, 255, 255, 0.16)', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.4rem' }}>
                  🔒
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.15rem', color: '#ffffff', fontWeight: 700 }}>Counter Security &amp; PIN</h3>
                  <span style={{ fontSize: '0.82rem', color: '#bbf7d0' }}>4-digit PIN for quick terminal authentication</span>
                </div>
              </div>

              <button
                type="button"
                className="button button--outline"
                style={{ fontSize: '0.84rem', padding: '6px 16px', borderColor: 'rgba(255, 255, 255, 0.45)', color: '#ffffff', background: 'rgba(255, 255, 255, 0.12)', fontWeight: 600 }}
                onClick={() => {
                  setIsChangingPin(!isChangingPin);
                  setPinError(null);
                }}
              >
                {isChangingPin ? 'Cancel' : 'Change PIN'}
              </button>
            </div>

            {pinError && (
              <div className="alert alert--error" style={{ background: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca', padding: '10px 14px', borderRadius: '10px', fontWeight: 600, marginBottom: '14px' }}>
                {pinError}
              </div>
            )}

            {isChangingPin ? (
              <form onSubmit={handleUpdatePin} style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxWidth: '420px', background: '#ffffff', padding: '20px', borderRadius: '14px', boxShadow: '0 2px 10px rgba(0,0,0,0.1)' }}>
                <div className="field-group">
                  <label htmlFor="current-pin" style={{ fontSize: '0.85rem', fontWeight: 600, color: '#374151', display: 'block', marginBottom: '4px' }}>
                    Current 4-Digit PIN <span style={{ color: '#9ca3af', fontWeight: 400 }}>(Default is 1234)</span>
                  </label>
                  <input
                    id="current-pin"
                    type="password"
                    maxLength={4}
                    value={currentPin}
                    onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="Enter current PIN"
                    required
                  />
                </div>

                <div className="field-group">
                  <label htmlFor="new-pin" style={{ fontSize: '0.85rem', fontWeight: 600, color: '#374151', display: 'block', marginBottom: '4px' }}>
                    New 4-Digit PIN
                  </label>
                  <input
                    id="new-pin"
                    type="password"
                    maxLength={4}
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="e.g. 5678"
                    required
                  />
                </div>

                <div className="field-group">
                  <label htmlFor="confirm-pin" style={{ fontSize: '0.85rem', fontWeight: 600, color: '#374151', display: 'block', marginBottom: '4px' }}>
                    Confirm New PIN
                  </label>
                  <input
                    id="confirm-pin"
                    type="password"
                    maxLength={4}
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="Re-enter new 4-digit PIN"
                    required
                  />
                </div>

                <div style={{ display: 'flex', gap: '10px', marginTop: '4px' }}>
                  <button type="submit" className="button button--primary" style={{ background: '#176b52', borderColor: '#0f513d', fontWeight: 700 }}>
                    Update PIN
                  </button>
                  <button type="button" className="button button--ghost" onClick={() => setIsChangingPin(false)}>
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#ffffff', padding: '14px 18px', borderRadius: '12px', border: '1px solid rgba(255, 255, 255, 0.2)', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
                <div>
                  <strong style={{ fontSize: '0.94rem', color: '#111827', display: 'block' }}>Active 4-Digit Security PIN</strong>
                  <span style={{ fontSize: '0.8rem', color: '#6b7280' }}>PIN is active and verified for merchant sign-in</span>
                </div>
                <span style={{ fontFamily: 'monospace', letterSpacing: '4px', fontSize: '1.2rem', background: '#eef2f0', padding: '5px 12px', borderRadius: '8px', color: '#176b52', fontWeight: 700 }}>
                  ••••
                </span>
              </div>
            )}
          </div>

          {/* Voice Register & App Preferences */}
          <div className="panel settings-panel" style={{ background: 'var(--panel-green-bg, #0f513d)', border: '1.5px solid var(--panel-green-border, #0b3d2e)', borderRadius: '16px', padding: '24px', marginBottom: '20px', boxShadow: '0 4px 18px rgba(15, 81, 61, 0.22)' }}>
            <h3 style={{ margin: '0 0 16px 0', fontSize: '1.15rem', color: '#ffffff', fontWeight: 700 }}>Voice Register &amp; Pipeline Preferences</h3>

            <div className="field-row">
              <label htmlFor="settings-mic" style={{ color: "#ffffff", fontWeight: 600 }}>Microphone Mode</label>
              <select
                id="settings-mic"
                value={preferences.micMode}
                onChange={(event) => setPreferences({ micMode: event.target.value as MicMode })}
              >
                <option value="hold">Hold to record</option>
                <option value="tap">Tap to record</option>
              </select>
            </div>

            <div className="field-row">
              <label htmlFor="settings-mode" style={{ color: "#ffffff", fontWeight: 600 }}>Order Pipeline Mode</label>
              <select
                id="settings-mode"
                value={preferences.pipelineMode}
                onChange={(event) => setPreferences({ pipelineMode: event.target.value as Mode })}
              >
                <option value="large">Large Order (Wholesale batch parsing)</option>
                <option value="short">Short Order (Quick counter items)</option>
              </select>
            </div>

            <div className="field-row">
              <label htmlFor="settings-language" style={{ color: "#ffffff", fontWeight: 600 }}>Default Language Hint</label>
              <select
                id="settings-language"
                value={preferences.languageHint}
                onChange={(event) =>
                  setPreferences({ languageHint: event.target.value as LanguageHint })
                }
              >
                <option value="hi_en">Hinglish (Hindi + English)</option>
                <option value="hi">Hindi (हिंदी)</option>
                <option value="en">English (Indian English)</option>
              </select>
            </div>

            <div className="heading-actions" style={{ marginTop: '20px', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              <button type="button" className="button button--outline" onClick={onOpenImport} style={{ fontWeight: 600, color: '#ffffff', borderColor: 'rgba(255, 255, 255, 0.45)', background: 'rgba(255, 255, 255, 0.12)' }}>
                📥 Import Products (CSV / JSON)
              </button>
              <button type="button" className="button button--ghost" onClick={logout} style={{ color: '#fca5a5', fontWeight: 600 }}>
                🚪 Sign Out of Store Terminal
              </button>
            </div>
          </div>
        </>
      )}
      {/* Privacy Note */}
      <div className="panel" style={{ background: '#f8faf9', border: '1px solid #e5ede8', borderRadius: '14px', padding: '16px 20px' }}>
        <h4 style={{ margin: '0 0 6px 0', fontSize: '0.92rem', color: '#374151' }}>Privacy &amp; Data Security</h4>
        <p className="muted" style={{ margin: 0, fontSize: '0.84rem', lineHeight: 1.5 }}>
          Audio leaves this device and is transcribed by the backend via Deepgram; it is deleted
          after transcription. Store inventory, receipts, and pricing remain confidential to your
          merchant account. There is no voice confirmation or spoken reply, no external LLM, and
          the browser never calls the ML service directly.
        </p>
      </div>
    </section>
  );
}
