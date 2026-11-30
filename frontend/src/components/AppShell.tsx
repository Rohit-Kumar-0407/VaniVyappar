import { useState, useEffect, type ReactNode } from 'react';
import { HomeScreen } from '../screens/HomeScreen';
import { VoiceAssistantScreen } from '../screens/VoiceAssistantScreen';
import { BillingScreen } from '../screens/BillingScreen';
import { InventoryScreen } from '../screens/InventoryScreen';
import { OrdersScreen } from '../screens/OrdersScreen';
import { DeliveriesScreen } from '../screens/DeliveriesScreen';
import { ImportProductsScreen } from '../screens/ImportProductsScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import brandBannerImg from '../assets/vani-vyappar-banner.png';

type TabId = 'home' | 'voice' | 'inventory' | 'orders' | 'deliveries' | 'billing';
type Overlay = 'none' | 'import' | 'settings' | 'profile';

const tabPaths: Record<TabId, string> = {
  voice: '/',
  home: '/home',
  inventory: '/inventory',
  orders: '/orders',
  deliveries: '/deliveries',
  billing: '/billing',
};

function tabFromPath(pathname: string): TabId {
  const path = pathname.replace(/\/+$/, '') || '/';
  const match = (Object.keys(tabPaths) as TabId[]).find((id) => tabPaths[id] === path);
  return match ?? 'voice';
}

const tabs: Array<{ id: TabId; label: string; icon: ReactNode }> = [
  {
    id: 'home',
    label: 'Home',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        <polyline points="9 22 9 12 15 12 15 22" />
      </svg>
    ),
  },
  {
    id: 'voice',
    label: 'Voice Assistant',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
        <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
        <line x1="12" y1="19" x2="12" y2="22" />
      </svg>
    ),
  },
  {
    id: 'inventory',
    label: 'Inventory',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
        <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
        <line x1="12" y1="22.08" x2="12" y2="12" />
      </svg>
    ),
  },
  {
    id: 'orders',
    label: 'Orders',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
        <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
        <path d="M9 12h6M9 16h6" />
      </svg>
    ),
  },
  {
    id: 'deliveries',
    label: 'Deliveries',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="1" y="3" width="15" height="13" rx="2" />
        <polygon points="16 8 20 8 23 11 23 16 16 16 8" />
        <circle cx="5.5" cy="18.5" r="2.5" />
        <circle cx="18.5" cy="18.5" r="2.5" />
      </svg>
    ),
  },
  {
    id: 'billing',
    label: 'Billing',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="16" y1="13" x2="8" y2="13" />
        <line x1="16" y1="17" x2="8" y2="17" />
        <polyline points="10 9 9 9 8 9" />
      </svg>
    ),
  },
];

export interface AppShellProps {
  onViewLanding?: () => void;
}

export function AppShell({ onViewLanding }: AppShellProps = {}) {
  const [tab, setTab] = useState<TabId>(() => tabFromPath(window.location.pathname));
  const [overlay, setOverlay] = useState<Overlay>('none');

  const [shopName, setShopName] = useState(() => {
    try {
      const raw = window.localStorage.getItem('vanivyappar.profile');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.shopName === 'string' && parsed.shopName.trim()) {
          return parsed.shopName.trim();
        }
      }
    } catch {
      // fallback
    }
    return 'Shri Ganesh Kirana & General Store';
  });

  useEffect(() => {
    const handleStorage = () => {
      try {
        const raw = window.localStorage.getItem('vanivyappar.profile');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed.shopName === 'string' && parsed.shopName.trim()) {
            setShopName(parsed.shopName.trim());
          }
        }
      } catch {
        // fallback
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Browser back/forward keeps the visible screen in sync with the URL.
  useEffect(() => {
    const handlePopState = () => {
      setTab(tabFromPath(window.location.pathname));
      setOverlay('none');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  function selectTab(next: TabId) {
    setTab(next);
    setOverlay('none');
    if (window.location.pathname !== tabPaths[next]) {
      window.history.pushState({}, '', tabPaths[next]);
    }
  }

  function renderTab(item: (typeof tabs)[number]) {
    return (
      <button
        key={item.id}
        type="button"
        className="nav-button"
        onClick={() => selectTab(item.id)}
        aria-current={tab === item.id && overlay === 'none' ? 'page' : undefined}
      >
        <span className="nav-icon">{item.icon}</span>
        <span>{item.label}</span>
      </button>
    );
  }

  function renderContent() {
    if (overlay === 'profile' || overlay === 'settings') {
      return (
        <SettingsScreen
          initialSection={overlay}
          onBack={() => setOverlay('none')}
          onOpenImport={() => setOverlay('import')}
          onProfileUpdate={(updated) => {
            setShopName(updated.shopName);
          }}
        />
      );
    }
    if (overlay === 'import') {
      return <ImportProductsScreen onBack={() => setOverlay('none')} />;
    }
    switch (tab) {
      case 'voice':
        return (
          <VoiceAssistantScreen
            onOpenDeliveries={() => selectTab('deliveries')}
          />
        );
      case 'billing':
        return (
          <BillingScreen
            onOpenVoice={() => selectTab('voice')}
            onOpenDeliveries={() => selectTab('deliveries')}
          />
        );
      case 'inventory':
        return <InventoryScreen onOpenImport={() => setOverlay('import')} />;
      case 'orders':
        return <OrdersScreen />;
      case 'deliveries':
        return <DeliveriesScreen />;
      case 'home':
      default:
        return (
          <HomeScreen
            onOpenVoice={() => selectTab('voice')}
            onOpenBilling={() => selectTab('billing')}
          />
        );
    }
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        {/* Top: Big prominent brand banner */}
        <div className="app-header-top-row">
          <img
            src={brandBannerImg}
            alt="VaniVyappar"
            className="app-header-brand-banner"
          />
        </div>

        {/* Bottom: Shop details on left, Settings directly under Profile on right */}
        <div className="app-header-bottom-row">
          <div className="app-header-shop-info">
            <p className="eyebrow">Voice-first operations</p>
            <p className="shop-name">
              <svg
                className="shop-icon-svg"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7" />
                <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
                <path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4" />
                <path d="M2 7h20" />
                <path d="M22 7v3a2 2 0 0 1-2 2v0a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12v0a2 2 0 0 1-2-2V7" />
              </svg>
              <span>{shopName}</span>
            </p>
          </div>

          <div className="header-actions">
            {onViewLanding && (
              <button
                type="button"
                className="settings-header-btn landing-return-header-btn"
                aria-label="Website"
                onClick={onViewLanding}
                title="View Website / Landing Page"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="2" y1="12" x2="22" y2="12" />
                  <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                </svg>
                <span>Website</span>
              </button>
            )}
            <button
              type="button"
              className={`settings-header-btn profile-header-btn ${overlay === 'profile' ? 'settings-header-btn--active' : ''}`}
              aria-label="Profile"
              onClick={() => setOverlay(overlay === 'profile' ? 'none' : 'profile')}
            >
              <svg
                width="14"
                height="14"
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
              <span>Profile</span>
            </button>
            <button
              type="button"
              className={`settings-header-btn ${overlay === 'settings' ? 'settings-header-btn--active' : ''}`}
              aria-label="Settings"
              onClick={() => setOverlay(overlay === 'settings' ? 'none' : 'settings')}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
              <span>Settings</span>
            </button>
          </div>
        </div>
      </header>
      <main className="content">{renderContent()}</main>
      <nav className="bottom-nav" aria-label="Primary">
        <div className="nav-side nav-side--left">
          {tabs.filter((item) => item.id === 'home' || item.id === 'inventory' || item.id === 'orders').map(renderTab)}
        </div>
        <button
          type="button"
          className="nav-voice"
          aria-label="Voice Assistant"
          aria-current={tab === 'voice' && overlay === 'none' ? 'page' : undefined}
          onClick={() => selectTab('voice')}
        >
          <span className="nav-voice-badge">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
              <line x1="12" y1="19" x2="12" y2="22" />
            </svg>
          </span>
          <span className="nav-voice-label">Voice</span>
        </button>
        <div className="nav-side nav-side--right">
          {tabs.filter((item) => item.id === 'deliveries' || item.id === 'billing').map(renderTab)}
        </div>
      </nav>
    </div>
  );
}
