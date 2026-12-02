import { useLocalSearchParams } from 'expo-router';
import { NotFound } from '../../../components/not-found';
import { Stub } from '../../../components/stub';

// Stub: item detail (section 10).
export default function ItemDetail() {
  const { itemId } = useLocalSearchParams<{ itemId: string }>();
  return /^\d+$/.test(itemId) ? <Stub title={`#${itemId}`} /> : <NotFound />; // NAV-04
}
