import { Redirect } from 'expo-router';

// `/` is the app entry; the startup route decides where to go (NAV-01).
export default function Index() {
  return <Redirect href="/initialization" />;
}
