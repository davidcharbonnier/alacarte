import { useTranslation } from 'react-i18next';
import { DashboardStats } from '../components/dashboard/dashboard-stats';
import { useAuth } from '../lib/auth/auth-context';

export function DashboardPage() {
  const { t } = useTranslation();
  const { user } = useAuth();

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="mb-1 text-3xl">
          {user?.display_name
            ? t('admin.welcomeBack', { name: user.display_name })
            : t('admin.dashboard')}
        </h1>
        <p className="text-muted-foreground">{t('admin.dashboardSubtitle')}</p>
      </div>
      <DashboardStats />
    </div>
  );
}
