import { createFileRoute } from '@tanstack/react-router';
import { Stub } from '../components/stub';
import { requireNumericId } from '../lib/params';

// The parent (the rated item's detail) comes from the rating's `item` (D-05) once the screen loads it; /home until then.
export const Route = createFileRoute('/_app/rating/edit/$ratingId')({
  beforeLoad: ({ params }) => requireNumericId(params.ratingId, 'invalidRatingId'),
  component: () => <Stub titleKey="editRating" back={{ to: '/home' }} />,
});
