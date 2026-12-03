-- A soft-deleted rating no longer holds the (user_id, item_id) slot, so an item can be rated
-- again after its rating was deleted. Same index name: the Go API's AutoMigrate sees it and
-- leaves it alone on rollback.
DROP INDEX idx_ratings_user_item;
CREATE UNIQUE INDEX idx_ratings_user_item ON ratings (user_id, item_id) WHERE deleted_at IS NULL;
