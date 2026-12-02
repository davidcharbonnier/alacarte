import { useLocalSearchParams } from 'expo-router';
import { Stub } from '../../../components/stub';

// Stub: item list (section 8).
export default function ItemList() {
  const { itemType } = useLocalSearchParams<{ itemType: string }>();
  return <Stub title={itemType} />;
}
