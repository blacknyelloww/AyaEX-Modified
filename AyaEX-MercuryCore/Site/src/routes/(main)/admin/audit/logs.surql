# a page of the audit log, newest first, filtered by kind ($action), staff
# member ($username) and words in the note ($q); then how many pages there
# are, and who can be picked in the staff filter
# (the user's fields are read directly: a $parent subquery is empty in a LET)
LET $rows = SELECT
	action,
	created,
	note,
	{ status: user.status, username: user.username } AS user
FROM auditLog
WHERE (!$action OR action = $action)
	AND (!$username OR user.username = $username)
	AND (!$q OR string::contains(string::lowercase(note), string::lowercase($q)));

SELECT * FROM $rows
ORDER BY created DESC
LIMIT 100 START ($page - 1) * 100;

fn::clampPages(array::len($rows), 100);

SELECT VALUE username FROM user WHERE permissionLevel >= 3 ORDER BY username;
