# the groups the user is in, biggest first
SELECT
	record::id(id) AS id,
	name,
	icon,
	count(<-member) AS memberCount
FROM $user->member->group
ORDER BY memberCount DESC, name COLLATE;

# a page of every group, biggest first
SELECT
	record::id(id) AS id,
	name,
	icon,
	count(<-member) AS memberCount
FROM group
ORDER BY memberCount DESC, name COLLATE
LIMIT 50 START ($page - 1) * 50;

fn::clampPages(
	count(SELECT 1 FROM group),
	50
);
