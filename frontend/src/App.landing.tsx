import { useState } from 'react';
import { AppShell } from './components/AppShell';
import { LoginScreen } from './components/LoginScreen';
import { LandingPageScreen } from './screens/LandingPageScreen';
import { AppProvider, useApp } from './state/AppContext';

function AppContent() {
  const { auth, login } = useApp();
  const [view, setView] = useState<'landing' | 'app' | 'auth'>(() => {
    if (typeof window !== 'undefined') {
      const isPort5174 = window.location.port === '5174';
      const hasLandingQuery = window.location.search.includes('landing');
      const isLandingPath = window.location.pathname.startsWith('/landing');
      if (isPort5174 || hasLandingQuery || isLandingPath) {
        return 'landing';
      }
    }
    return 'app';
  });
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');

  if (view === 'landing') {
    return (
      <LandingPageScreen
        onGoToLogin={() => {
          setAuthMode('login');
          setView('auth');
        }}
        onGoToSignup={() => {
          setAuthMode('signup');
          setView('auth');
        }}
        onEnterApp={async () => {
          if (auth.status === 'signedOut') {
            try {
              await login('9999999999', '1234');
            } catch {
              // If dev memory server isn't running or demo pin fails, user can enter credentials in LoginScreen
            }
          }
          setView('app');
        }}
      />
    );
  }

  if (view === 'auth' || auth.status === 'signedOut') {
    return (
      <LoginScreen
        initialMode={authMode}
        onBackToLanding={() => setView('landing')}
      />
    );
  }

  return <AppShell />;
}

export default function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}
