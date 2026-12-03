import { useLocalSearchParams } from 'expo-router';
import { ItemFormScreen } from '../../../components/item-form-screen';

/** Create item (section 11). */
export default function CreateItem() {
  const { itemType } = useLocalSearchParams<{ itemType: string }>();
  return <ItemFormScreen type={itemType} />;
}
