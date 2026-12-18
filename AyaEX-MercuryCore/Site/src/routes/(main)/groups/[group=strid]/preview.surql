# the first members shown on the group's page: the owner, then the newest
SELECT in.status AS status, in.username AS username, created,
	in IN $group<-ownsGroup<-user AS owner
FROM $group<-member
ORDER BY owner DESC, created DESC
LIMIT 9;
