import { useCallback, useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import { ensureInitialPresets } from '../db/seed';
import { toDateKey } from '../features/session/calculations';
import { HomeScreen } from '../features/home/HomeScreen';
import { AnalyticsScreen } from '../features/analytics/AnalyticsScreen';
import { HallPresetsScreen } from '../features/halls/HallPresetsScreen';
import { SettingsScreen } from '../features/settings/SettingsScreen';
import { StartSessionSheet } from '../features/session/StartSessionSheet';
import { ActiveSessionScreen } from '../features/session/ActiveSessionScreen';
import { FinishSessionSheet } from '../features/session/FinishSessionSheet';
import { BottomNav, type NavRoute } from './BottomNav';
import { Toast, type ToastMessage } from '../components/Toast';

export function App() {
  const [route, setRoute] = useState<NavRoute>('home');
  const [selectedDateKey, setSelectedDateKey] = useState(() => toDateKey(new Date()));
  const [startSheetOpen, setStartSheetOpen] = useState(false);
  const [finishSheetOpen, setFinishSheetOpen] = useState(false);
  const [activeMinimized, setActiveMinimized] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    void ensureInitialPresets();
  }, []);

  const activeSession =
    useLiveQuery(
      () => db.sessions.where('status').equals('active').first(),
      []
    ) ?? null;

  const notify = useCallback((text: string, tone: 'neutral' | 'error' = 'neutral') => {
    setToast({ id: Date.now(), text, tone });
  }, []);

  const showActiveFullscreen = Boolean(activeSession) && !activeMinimized;

  const handleStartOrResume = () => {
    if (activeSession) {
      setActiveMinimized(false);
      return;
    }
    setStartSheetOpen(true);
  };

  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-[480px] flex-col bg-obsidian text-chalk shadow-2xl">
      <Toast toast={toast} onDismiss={() => setToast(null)} />

      {showActiveFullscreen && activeSession ? (
        <ActiveSessionScreen
          session={activeSession}
          onMinimize={() => setActiveMinimized(true)}
          onOpenFinish={() => setFinishSheetOpen(true)}
          onNotify={notify}
        />
      ) : (
        <div className="safe-top flex min-h-[100dvh] flex-1 flex-col">
          {route === 'home' && (
            <HomeScreen
              selectedDateKey={selectedDateKey}
              onSelectDateKey={setSelectedDateKey}
              onNotify={notify}
            />
          )}
          {route === 'analytics' && <AnalyticsScreen />}
          {route === 'halls' && <HallPresetsScreen onNotify={notify} />}
          {route === 'settings' && <SettingsScreen onNotify={notify} />}

          <BottomNav
            route={route}
            activeSession={activeSession}
            onNavigate={setRoute}
            onStartOrResume={handleStartOrResume}
          />
        </div>
      )}

      <StartSessionSheet
        open={startSheetOpen}
        onClose={() => setStartSheetOpen(false)}
        defaultDateKey={toDateKey(new Date())}
        onStarted={() => {
          setStartSheetOpen(false);
          setActiveMinimized(false);
          notify('実戦を開始しました');
        }}
        onNotify={notify}
      />

      <FinishSessionSheet
        open={finishSheetOpen}
        session={activeSession}
        onClose={() => setFinishSheetOpen(false)}
        onCompleted={() => {
          setFinishSheetOpen(false);
          setActiveMinimized(false);
          if (activeSession) {
            setSelectedDateKey(activeSession.dateKey);
          }
          setRoute('home');
        }}
        onDiscarded={() => {
          setFinishSheetOpen(false);
          setActiveMinimized(false);
          setRoute('home');
        }}
        onNotify={notify}
      />
    </div>
  );
}
