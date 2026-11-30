import { AppShell } from './components/AppShell';
// import { LoginScreen } from './components/LoginScreen';
import { AppProvider, useApp } from './state/AppContext';

// function AppContent() {
//   const { auth } = useApp();
//   // if (auth.status === 'signedOut') return <LoginScreen />;
//   return <AppShell />;
// }

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
