# members (alphabetically: ORDER BY only works on the wrapped select) and
# pending invites, for the group's managers
SELECT
	(SELECT status, username FROM (SELECT status, username FROM $parent<-member<-user)
		ORDER BY username COLLATE LIMIT 500) AS members,
	(SELECT out.username AS username, out.status AS status, inviter.username AS inviter, created
		FROM $parent->groupInvite ORDER BY created DESC) AS invites
FROM $group;
