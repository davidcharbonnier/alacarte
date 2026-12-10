import { Alert, AlertDescription, AlertTitle } from '@alacarte/ui/components/alert';
import { Badge } from '@alacarte/ui/components/badge';
import { Button } from '@alacarte/ui/components/button';
import { Card, CardContent, CardHeader, CardTitle } from '@alacarte/ui/components/card';
import { Input } from '@alacarte/ui/components/input';
import { Label } from '@alacarte/ui/components/label';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { TriangleAlert } from 'lucide-react';

const meta = { title: 'Components/Overview' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Buttons: Story = {
  render: () => (
    <div className="flex flex-wrap gap-3">
      <Button>Rate</Button>
      <Button variant="secondary">Browse</Button>
      <Button variant="outline">Share</Button>
      <Button variant="ghost">Cancel</Button>
      <Button variant="destructive">
        <TriangleAlert /> Delete
      </Button>
      <Button disabled>Disabled</Button>
      <Button size="sm">Compact</Button>
      <Button size="lg">Large</Button>
    </div>
  ),
};

export const Badges: Story = {
  render: () => (
    <div className="flex flex-wrap gap-3">
      <Badge>Default</Badge>
      <Badge variant="secondary">Secondary</Badge>
      <Badge variant="destructive">Destructive</Badge>
      <Badge variant="outline">Outline</Badge>
    </div>
  ),
};

export const Alerts: Story = {
  render: () => (
    <div className="flex max-w-lg flex-col gap-3">
      <Alert>
        <AlertTitle>Saved</AlertTitle>
        <AlertDescription>Your tasting notes are up to date.</AlertDescription>
      </Alert>
      <Alert variant="warning">
        <TriangleAlert />
        <AlertTitle>Shared with 3 people</AlertTitle>
        <AlertDescription>Removing this rating removes it for them too.</AlertDescription>
      </Alert>
      <Alert variant="destructive">
        <TriangleAlert />
        <AlertTitle>Could not delete</AlertTitle>
        <AlertDescription>Try again in a moment.</AlertDescription>
      </Alert>
    </div>
  ),
};

export const CardWithForm: Story = {
  render: () => (
    <Card className="max-w-sm">
      <CardHeader>
        <CardTitle>New tasting note</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <Label htmlFor="note">Note</Label>
        <Input id="note" placeholder="Nutty, long finish" />
        <Button>Save note</Button>
      </CardContent>
    </Card>
  ),
};
