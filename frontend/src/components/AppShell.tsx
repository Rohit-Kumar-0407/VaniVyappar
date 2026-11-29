import { useState } from 'react';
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

const tabs: Array<{ id: TabId; label: string; icon: string }> = [
  { id: 'home', label: 'Home', icon: '⌂' },
  { id: 'inventory', label: 'Inventory', icon: '▤' },
  { id: 'orders', label: 'Orders', icon: '▣' },
  { id: 'deliveries', label: 'Deliveries', icon: '➜' },
  { id: 'activity', label: 'Activity', icon: '◷' },
];

export function AppShell() {
  const { auth } = useApp();
  const [tab, setTab] = useState<TabId>('home');
  const [overlay, setOverlay] = useState<Overlay>('none');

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
          <p className="eyebrow">Voice-first operations</p>
          <h1>VaniVyappar</h1>
        </div>
        <div className="header-actions">
          <span className="business-chip" title="Business ID">
            {auth.businessId ?? 'Business'}
          </span>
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
