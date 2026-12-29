import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@alacarte/ui-native/components/alert-dialog';
import { Button } from '@alacarte/ui-native/components/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@alacarte/ui-native/components/dialog';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@alacarte/ui-native/components/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@alacarte/ui-native/components/popover';
import { Text } from '@alacarte/ui-native/components/text';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { useState } from 'react';
import { View } from 'react-native';
import { expect, screen, userEvent, waitFor } from 'storybook/test';

const meta = { title: 'Components/Overlays' } satisfies Meta;
export default meta;

// The story tests run axe after `play`, so these overlays are checked open.
async function open(trigger: string, content: string) {
  await userEvent.click(screen.getByRole('button', { name: trigger }));
  await expect(await screen.findByText(content)).toBeVisible();
}

export const DialogStory: StoryObj = {
  name: 'Dialog',
  render: () => (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Text>Share rating</Text>
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share this rating?</DialogTitle>
          <DialogDescription>
            The people you pick will see your grade and notes. You can unshare at any time.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">
              <Text>Cancel</Text>
            </Button>
          </DialogClose>
          <DialogClose asChild>
            <Button>
              <Text>Share</Text>
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
};

export const AlertDialogStory: StoryObj = {
  name: 'AlertDialog',
  render: () => (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="destructive">
          <Text>Delete rating</Text>
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this rating?</AlertDialogTitle>
          <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>
            <Text>Cancel</Text>
          </AlertDialogCancel>
          <AlertDialogAction>
            <Text>Delete</Text>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  ),
};

export const PopoverStory: StoryObj = {
  name: 'Popover',
  play: () => open('Grade scale', 'Grades run from 0.5 to 5 in half steps.'),
  render: () => (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline">
          <Text>Grade scale</Text>
        </Button>
      </PopoverTrigger>
      <PopoverContent aria-label="Grade scale">
        <Text>Grades run from 0.5 to 5 in half steps.</Text>
      </PopoverContent>
    </Popover>
  ),
};

export const DropdownMenuStory: StoryObj = {
  name: 'DropdownMenu',
  play: async () => {
    await open('Account', 'Sign out');
    // Focus still returns to the trigger, which is out of the tab order only while open.
    await userEvent.keyboard('{Escape}');
    const trigger = screen.getByRole('button', { name: 'Account' });
    await waitFor(() => expect(trigger).toHaveFocus());
    await expect(trigger).toHaveAttribute('tabindex', '0');
    await open('Account', 'Sign out');
  },
  render: () => (
    <View className="items-start">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline">
            <Text>Account</Text>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-48">
          <DropdownMenuLabel>Marie Curie</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem>
            <Text>Settings</Text>
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive">
            <Text>Sign out</Text>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </View>
  ),
};

export const DropdownMenuChoicesStory: StoryObj = {
  name: 'DropdownMenu with choices',
  play: async () => {
    await open('View', 'Sort by');
    await userEvent.click(screen.getByText('More'));
    await expect(await screen.findByText('Export list')).toBeVisible();
  },
  render: () => (
    <View className="items-start">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline">
            <Text>View</Text>
          </Button>
        </DropdownMenuTrigger>
        {/* `asChild={false}` must not bring the focusable `Pressable` back on the web. */}
        <DropdownMenuContent asChild={false} className="w-48">
          <DropdownMenuCheckboxItem checked onCheckedChange={() => {}}>
            <Text>Favourites only</Text>
          </DropdownMenuCheckboxItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>Sort by</DropdownMenuLabel>
          <DropdownMenuRadioGroup value="name" onValueChange={() => {}}>
            <DropdownMenuRadioItem value="name">
              <Text>Name</Text>
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="grade">
              <Text>Grade</Text>
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Text>More</Text>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent asChild={false}>
              <DropdownMenuItem>
                <Text>Export list</Text>
              </DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuContent>
      </DropdownMenu>
    </View>
  ),
};

const NAMES = [
  { 'aria-label': 'First' },
  { 'aria-labelledby': 'second' },
  {},
  { 'aria-label': 'Last' },
];

function Renamed() {
  const [step, setStep] = useState(0);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline">
          <Text>Rename</Text>
        </Button>
      </PopoverTrigger>
      <PopoverContent {...NAMES[step]}>
        <Text nativeID="second">Second</Text>
        <Button onPress={() => setStep(step + 1)}>
          <Text>Next name</Text>
        </Button>
      </PopoverContent>
    </Popover>
  );
}

// A test, not a catalogue entry: the name copied onto the web dialog follows the props.
export const PopoverRenamedStory: StoryObj = {
  tags: ['!dev'],
  play: async () => {
    await open('Rename', 'Second');
    const dialog = screen.getByRole('dialog');
    const next = screen.getByRole('button', { name: 'Next name' });
    await expect(dialog).toHaveAttribute('aria-label', 'First');
    await userEvent.click(next);
    await expect(dialog).not.toHaveAttribute('aria-label');
    await expect(dialog).toHaveAttribute('aria-labelledby', 'second');
    await userEvent.click(next);
    await expect(dialog).not.toHaveAttribute('aria-labelledby');
    // Named again, so axe checks a named dialog.
    await userEvent.click(next);
    await expect(dialog).toHaveAttribute('aria-label', 'Last');
  },
  render: () => <Renamed />,
};
