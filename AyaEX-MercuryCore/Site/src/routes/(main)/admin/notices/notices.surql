# every notice, newest first, for Admin > Notices
SELECT
	record::id(id) AS id,
	title,
	body,
	active,
	created,
	(SELECT status, username FROM $parent.creator)[0] AS creator
FROM notice
ORDER BY created DESC;
