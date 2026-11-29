import { DashboardStats } from '../components/dashboard/dashboard-stats';
import { useAuth } from '../lib/auth/auth-context';

export function DashboardPage() {
  const { user } = useAuth();

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="mb-1 text-3xl">
          {user?.display_name ? `Welcome back, ${user.display_name}` : 'Dashboard'}
        </h1>
        <p className="text-muted-foreground">Manage items, users, and schemas</p>
      </div>
      <DashboardStats />
    </div>
  );
}
