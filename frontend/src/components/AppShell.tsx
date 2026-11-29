import { useState, type ReactNode } from 'react';
import { useApp } from '../state/AppContext';
import { HomeScreen } from '../screens/HomeScreen';
import { InventoryScreen } from '../screens/InventoryScreen';
import { OrdersScreen } from '../screens/OrdersScreen';
import { DeliveriesScreen } from '../screens/DeliveriesScreen';
import { ActivityScreen } from '../screens/ActivityScreen';
import { ImportProductsScreen } from '../screens/ImportProductsScreen';
import { SettingsScreen } from '../screens/SettingsScreen';

type TabId = 'home' | 'inventory' | 'orders' | 'deliveries' | 'activity';
type Overlay = 'none' | 'import' | 'settings';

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
    id: 'activity',
    label: 'Activity',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <polyline points="12 6 12 12 16 14" />
      </svg>
    ),
  },
];

export function AppShell() {
  const { auth } = useApp();
  const [tab, setTab] = useState<TabId>('home');
  const [overlay, setOverlay] = useState<Overlay>('none');

  const shopName = (() => {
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
  })();

  function selectTab(next: TabId) {
    setTab(next);
    setOverlay('none');
  }

  function renderContent() {
    if (overlay === 'settings') {
      return (
        <SettingsScreen
          onBack={() => setOverlay('none')}
          onOpenImport={() => setOverlay('import')}
        />
      );
    }
    if (overlay === 'import') {
      return <ImportProductsScreen onBack={() => setOverlay('none')} />;
    }
    switch (tab) {
      case 'inventory':
        return <InventoryScreen onOpenImport={() => setOverlay('import')} />;
      case 'orders':
        return <OrdersScreen />;
      case 'deliveries':
        return <DeliveriesScreen />;
      case 'activity':
        return <ActivityScreen onOpenHome={() => selectTab('home')} />;
      case 'home':
      default:
        return <HomeScreen />;
    }
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <h1>VaniVyappar</h1>
          <p className="eyebrow">Voice-first operations</p>
          <p className="shop-name">
            <svg
              className="shop-icon-svg"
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
          <button
            type="button"
            className="icon-button"
            aria-label="Settings"
            onClick={() => setOverlay(overlay === 'settings' ? 'none' : 'settings')}
          >
            ⚙
          </button>
        </div>
      </header>
      <main className="content">{renderContent()}</main>
      <nav className="bottom-nav" aria-label="Primary">
        {tabs.map((item) => (
          <button
            type="button"
            key={item.id}
            className="nav-button"
            aria-current={tab === item.id && overlay === 'none' ? 'page' : undefined}
            onClick={() => selectTab(item.id)}
          >
            <span className="nav-icon" aria-hidden="true">
              {item.icon}
            </span>
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
