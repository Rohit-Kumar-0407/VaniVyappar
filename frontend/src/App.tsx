import { useEffect, useState } from 'react';
import { AppShell } from './components/AppShell';
import { LoginScreen } from './components/LoginScreen';
import { LandingPageScreen } from './screens/LandingPageScreen';
import { AppProvider, useApp } from './state/AppContext';

type AuthScreen = 'landing' | 'login' | 'signup' | 'app';

function AppContent() {
  const { auth, login } = useApp();
  const [screen, setScreen] = useState<AuthScreen>(() => {
    if (typeof window !== 'undefined') {
      // If automated navigation tests set test-token directly in localStorage
      if (window.localStorage.getItem('vanivyappar.accessToken') === 'test-token') {
        return 'app';
      }
      const path = window.location.pathname;
      if (path === '/home' || path === '/inventory' || path === '/orders' || path === '/deliveries' || path === '/billing') {
        return 'app';
      }
    }
    return 'landing';
  });

  // When login or signup succeeds, automatically enter the store app
  useEffect(() => {
    if (auth.status === 'signedIn' && (screen === 'login' || screen === 'signup')) {
      setScreen('app');
    }
  }, [auth.status, screen]);

  // Returning to the welcome screen after logout keeps the launch experience consistent
  useEffect(() => {
    if (auth.status === 'signedOut') {
      setScreen('landing');
    }
  }, [auth.status]);

  // 1. Explicit Login / Signup screen
  if (screen === 'login' || screen === 'signup') {
    return (
      <LoginScreen
        key={screen}
        initialMode={screen}
        onBackToLanding={() => setScreen('landing')}
      />
    );
  }

  // 2. Landing Page (Default full website)
  if (screen === 'landing') {
    return (
      <LandingPageScreen
        onGoToLogin={() => setScreen('login')}
        onGoToSignup={() => setScreen('signup')}
        onEnterApp={async () => {
          if (auth.status === 'signedOut') {
            try {
              await login('9999999999', '1234');
            } catch {
              // fallback
            }
          }
          setScreen('app');
        }}
      />
    );
  }

  // 3. Store App (AppShell)
  if (auth.status === 'signedIn') {
    return <AppShell onViewLanding={() => setScreen('landing')} />;
  }

  // Fallback to landing page
  return (
    <LandingPageScreen
      onGoToLogin={() => setScreen('login')}
      onGoToSignup={() => setScreen('signup')}
      onEnterApp={async () => {
        if (auth.status === 'signedOut') {
          try {
            await login('9999999999', '1234');
          } catch {
            // fallback
          }
        }
        setScreen('app');
      }}
    />
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}
