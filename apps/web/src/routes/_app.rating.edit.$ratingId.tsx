import { createFileRoute } from '@tanstack/react-router';
import { requireNumericId } from '../lib/params';
import { RatingEditPage } from '../pages/rating-edit';

export const Route = createFileRoute('/_app/rating/edit/$ratingId')({
  beforeLoad: ({ params }) => requireNumericId(params.ratingId, 'invalidRatingId'),
  component: () => {
    const { ratingId } = Route.useParams();
    return <RatingEditPage ratingId={ratingId} />;
  },
});
