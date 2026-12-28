import { Alert, AlertDescription, AlertTitle } from '@alacarte/ui-native/components/alert';
import { Avatar, AvatarFallback } from '@alacarte/ui-native/components/avatar';
import { Badge } from '@alacarte/ui-native/components/badge';
import { Button } from '@alacarte/ui-native/components/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@alacarte/ui-native/components/card';
import { Separator } from '@alacarte/ui-native/components/separator';
import { Skeleton } from '@alacarte/ui-native/components/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@alacarte/ui-native/components/tabs';
import { Text } from '@alacarte/ui-native/components/text';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import CircleAlert from 'lucide-react-native/icons/circle-alert';
import Info from 'lucide-react-native/icons/info';
import TriangleAlert from 'lucide-react-native/icons/triangle-alert';
import { useState } from 'react';
import { View } from 'react-native';

const meta = { title: 'Components/Display' } satisfies Meta;
export default meta;

export const Typography: StoryObj = {
  render: () => (
    <View className="gap-2">
      <Text variant="h1">A tasting notebook</Text>
      <Text variant="h2">Recently rated</Text>
      <Text variant="h3">Wines</Text>
      <Text>Body text in Figtree, with tabular figures for grades: 4.5 / 5.</Text>
      <Text variant="muted">Secondary text</Text>
    </View>
  ),
};

export const Badges: StoryObj = {
  render: () => (
    <View className="flex-row flex-wrap gap-2">
      {(['default', 'secondary', 'destructive', 'outline'] as const).map((v) => (
        <Badge key={v} variant={v}>
          <Text>{v}</Text>
        </Badge>
      ))}
    </View>
  ),
};

export const Alerts: StoryObj = {
  render: () => (
    <View className="max-w-md gap-3">
      <Alert icon={Info}>
        <AlertTitle>Saved</AlertTitle>
        <AlertDescription>
          Your rating is saved on this phone and in your notebook.
        </AlertDescription>
      </Alert>
      <Alert icon={TriangleAlert} variant="warning">
        <AlertTitle>Photo is large</AlertTitle>
        <AlertDescription>It will be resized before upload.</AlertDescription>
      </Alert>
      <Alert icon={CircleAlert} variant="destructive">
        <AlertTitle>Could not save</AlertTitle>
        <AlertDescription>Check your connection and try again.</AlertDescription>
      </Alert>
    </View>
  ),
};

export const Cards: StoryObj = {
  render: () => (
    <Card className="max-w-sm">
      <CardHeader>
        <CardTitle>Comté 24 months</CardTitle>
        <CardDescription>Cheese · Jura, France</CardDescription>
      </CardHeader>
      <CardContent>
        <Text>Nutty and a little sweet, with a long finish.</Text>
      </CardContent>
      <CardFooter className="gap-2">
        <Button size="sm">
          <Text>Rate</Text>
        </Button>
        <Button size="sm" variant="outline">
          <Text>Share</Text>
        </Button>
      </CardFooter>
    </Card>
  ),
};

function TabsDemo() {
  const [value, setValue] = useState('all');
  return (
    <Tabs value={value} onValueChange={setValue} className="max-w-sm">
      <TabsList>
        <TabsTrigger value="all">
          <Text>All</Text>
        </TabsTrigger>
        <TabsTrigger value="mine">
          <Text>My list</Text>
        </TabsTrigger>
      </TabsList>
      <TabsContent value="all">
        <Text>Every item in the catalogue.</Text>
      </TabsContent>
      <TabsContent value="mine">
        <Text>Items you rated or that were shared with you.</Text>
      </TabsContent>
    </Tabs>
  );
}

export const TabsStory: StoryObj = { name: 'Tabs', render: () => <TabsDemo /> };

export const Misc: StoryObj = {
  render: () => (
    <View className="max-w-sm gap-4">
      <View className="flex-row items-center gap-3">
        <Avatar alt="Marie Curie">
          <AvatarFallback>
            <Text>MC</Text>
          </AvatarFallback>
        </Avatar>
        <Text>Marie Curie</Text>
      </View>
      <Separator />
      <Skeleton className="h-4 w-48" />
      <Skeleton className="h-4 w-32" />
    </View>
  ),
};
