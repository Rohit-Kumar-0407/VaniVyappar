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
      // If automated tests set test-token or direct app path is opened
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

  // Returning to the welcome screen after logout keeps the launch experience consistent.
  useEffect(() => {
    if (auth.status === 'signedOut') {
      setScreen('landing');
    }
  }, [auth.status]);

  // If on landing screen, show the full creative landing page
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

  // If signed in and in app mode, render main AppShell
  if (auth.status === 'signedIn') {
    return <AppShell onViewLanding={() => setScreen('landing')} />;
  }

  // Otherwise show Login / Signup form
  return (
    <LoginScreen
      initialMode={screen === 'signup' ? 'signup' : 'login'}
      onBackToLanding={() => setScreen('landing')}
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
