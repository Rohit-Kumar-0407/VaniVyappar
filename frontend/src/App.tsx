import { useEffect, useState } from 'react';
import { AppShell } from './components/AppShell';
import { LandingScreen } from './components/LandingScreen';
import { LoginScreen } from './components/LoginScreen';
import { LandingPageScreen } from './screens/LandingPageScreen';
import { AppProvider, useApp } from './state/AppContext';

type AuthScreen = 'landing' | 'login' | 'signup';

function AppContent() {
  const { auth, login } = useApp();
  const [screen, setScreen] = useState<AuthScreen>('landing');
  const [isLandingPage, setIsLandingPage] = useState(() => {
    if (typeof window !== 'undefined') {
      const isPort5174 = window.location.port === '5174';
      const hasLandingQuery = window.location.search.includes('landing');
      const isLandingPath = window.location.pathname.startsWith('/landing');
      return isPort5174 || hasLandingQuery || isLandingPath;
    }
    return false;
  });

  // Returning to the welcome screen after logout keeps the launch experience consistent.
  useEffect(() => {
    if (auth.status === 'signedOut') setScreen('landing');
  }, [auth.status]);

  if (isLandingPage) {
    return (
      <LandingPageScreen
        onGoToLogin={() => {
          setIsLandingPage(false);
          setScreen('login');
        }}
        onGoToSignup={() => {
          setIsLandingPage(false);
          setScreen('signup');
        }}
        onEnterApp={async () => {
          if (auth.status === 'signedOut') {
            try {
              await login('9999999999', '1234');
            } catch {
              // fallback
            }
          }
          setIsLandingPage(false);
        }}
      />
    );
  }

  if (auth.status === 'signedIn') return <AppShell />;

  if (screen === 'landing') {
    return (
      <LandingScreen
        onLogin={() => setScreen('login')}
        onSignup={() => setScreen('signup')}
      />
    );
  }

  return (
    <LoginScreen
      initialMode={screen}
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
