import { Button } from '@alacarte/ui/components/button';
import { Card, CardContent } from '@alacarte/ui/components/card';
import { useNavigate } from '@tanstack/react-router';
import { Ban } from 'lucide-react';
import { useAuth } from '../lib/auth/auth-context';

export function AccessDeniedPage() {
  const navigate = useNavigate();
  const { signOut } = useAuth();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-[460px]">
        <CardContent className="flex flex-col items-center gap-6 p-8 text-center">
          <div className="flex size-[72px] items-center justify-center rounded-[20px] bg-destructive/10 text-destructive">
            <Ban className="size-9" />
          </div>
          <div>
            <h1 className="mb-2 text-2xl">Access denied</h1>
            <p className="text-sm text-muted-foreground">
              Your account does not have administrator privileges. Contact an administrator if you
              believe this is an error.
            </p>
          </div>
          <div className="flex w-full gap-3">
            <Button variant="outline" className="flex-1" onClick={() => signOut()}>
              Sign out
            </Button>
            <Button className="flex-1" onClick={() => navigate({ to: '/login' })}>
              Back to sign in
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
