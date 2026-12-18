SELECT
	record::id(id) AS id,
	name,
	fn::currentContent($this.description) AS description,
	serverPing,
	privateServer,
	privateTicket,
	clientVersion,
	created,
	updated,
	maxPlayers,
	visits ?? 0 AS visits,
	(SELECT username, status
	FROM $parent<-ownsPlace<-user)[0] AS ownerUser,
	(SELECT
		in.username AS username,
		"Playing" AS status # duh
	FROM $parent<-playing
	WHERE valid AND ping > time::now() - 35s) AS players,

	count(SELECT 1 FROM $parent<-likes) AS likeCount,
	count(SELECT 1 FROM $parent<-dislikes) AS dislikeCount,
	$user IN (SELECT * FROM $parent<-likes).in AS likes,
	$user IN (SELECT * FROM $parent<-dislikes).in AS dislikes,
	count(SELECT 1 FROM $parent<-favourites) AS favouriteCount,
	$user IN (SELECT * FROM $parent<-favourites).in AS favourited,
	featured != NONE AS featured
FROM $place;
