import { useEffect, useState } from 'react';
import { AppShell } from './components/AppShell';
import { LandingScreen } from './components/LandingScreen';
import { LoginScreen } from './components/LoginScreen';
import { AppProvider, useApp } from './state/AppContext';

type AuthScreen = 'landing' | 'login' | 'signup';

function AppContent() {
  const { auth } = useApp();
  const [screen, setScreen] = useState<AuthScreen>('landing');

  // Returning to the welcome screen after logout keeps the launch experience consistent.
  useEffect(() => {
    if (auth.status === 'signedOut') setScreen('landing');
  }, [auth.status]);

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
