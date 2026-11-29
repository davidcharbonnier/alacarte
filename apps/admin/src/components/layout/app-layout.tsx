import { Outlet } from '@tanstack/react-router';
import { AppShell } from './app-shell';

export function AppLayout() {
  return (
    <AppShell>
      <div className="p-6">
        <Outlet />
      </div>
    </AppShell>
  );
}
