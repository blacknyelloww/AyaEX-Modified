# the active banners for signed-in users, or for logged-out visitors ($public)
SELECT
	body,
	bgColour,
	textLight,
	record::id(id) AS id
OMIT deleted
FROM banner WHERE !deleted AND active AND (public ?? false) = $public
