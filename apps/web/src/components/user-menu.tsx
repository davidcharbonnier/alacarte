import { initials } from '@alacarte/domain';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@alacarte/ui/components/alert-dialog';
import { Avatar, AvatarFallback, AvatarImage } from '@alacarte/ui/components/avatar';
import { Button, buttonVariants } from '@alacarte/ui/components/button';
import { Popover, PopoverContent, PopoverTrigger } from '@alacarte/ui/components/popover';
import { Separator } from '@alacarte/ui/components/separator';
import { useNavigate } from '@tanstack/react-router';
import { LogOut, Settings } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { $api } from '../lib/api';
import { googleSignOut } from '../lib/auth/google';
import { signOut } from '../lib/auth/session';

type Names = Parameters<typeof initials>[0];

// BAR-01: the picture, else initials; a picture that fails to load leaves the empty tinted circle.
function UserAvatar({ user, className }: { user: Names & { avatar: string }; className?: string }) {
  return (
    <Avatar className={`bg-secondary ${className ?? ''}`}>
      {user.avatar ? (
        <AvatarImage src={user.avatar} alt="" />
      ) : (
        <AvatarFallback>{initials(user)}</AvatarFallback>
      )}
    </Avatar>
  );
}

/** BAR-02/03 and AUTH-12: avatar button, 280 px popover (display name, email, Settings, Sign out), sign-out confirmation. */
export function UserMenu() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data: user } = $api.useQuery('get', '/api/user/me');
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  if (!user) return null;
  const name = user.display_name || user.email;

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button type="button" aria-label={name} className="rounded-full">
            <UserAvatar user={user} />
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" className="flex w-[280px] flex-col gap-3">
          <div className="flex flex-col items-center gap-1 text-center">
            <UserAvatar user={user} className="mb-1 size-14" />
            <p className="max-w-full truncate font-medium">{name}</p>
            {user.display_name && (
              <p className="max-w-full truncate text-sm text-muted-foreground">{user.email}</p>
            )}
          </div>
          <Separator />
          <Button
            variant="ghost"
            className="justify-start"
            onClick={() => {
              setOpen(false);
              navigate({ to: '/settings' });
            }}
          >
            <Settings />
            {t('settings')}
          </Button>
          <Button
            variant="ghost"
            className="justify-start text-destructive hover:text-destructive"
            onClick={() => {
              setOpen(false);
              setConfirming(true);
            }}
          >
            <LogOut />
            {t('signOut')}
          </Button>
        </PopoverContent>
      </Popover>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('signOut')}</AlertDialogTitle>
            <AlertDialogDescription>{t('signOutConfirmation')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({ variant: 'destructive' })}
              onClick={() => {
                googleSignOut();
                signOut();
              }}
            >
              {t('signOut')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
