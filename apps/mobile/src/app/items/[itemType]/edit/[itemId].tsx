import { useLocalSearchParams } from 'expo-router';
import { ItemFormScreen } from '../../../../components/item-form-screen';
import { NotFound } from '../../../../components/not-found';

/** Edit item (section 11). */
export default function EditItem() {
  const { itemType, itemId } = useLocalSearchParams<{ itemType: string; itemId: string }>();
  return /^\d+$/.test(itemId) ? (
    <ItemFormScreen type={itemType} id={Number(itemId)} />
  ) : (
    <NotFound />
  ); // NAV-04
}
