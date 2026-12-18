LET $visibility = IF $moderate { "Moderated" } ELSE { "Deleted" };
LET $text = IF $moderate { "[removed]" } ELSE { "[deleted]" };
# (old status posts are unlisted, so they can't be removed either)
IF $comment.visibility = "Visible" AND $comment.type[0] != "status" {
	# what a moderator removes goes in the audit log, as the comment's text
	# is replaced below
	LET $was = <string> fn::currentContent($comment.content);
	LET $author = $comment<-createdComment[0]<-user[0].username;
	LET $done = UPDATE $comment SET
		visibility = $visibility,
		# replace the text, don't add to it: comment readers return every
		# version, and a removed comment's text must not stay readable
		content = [{ text: $text }]
	WHERE IF $moderate {
		true
	} ELSE {
		<-createdComment[0]<-user[0].id = $user
	} RETURN VALUE 1;
	IF $moderate AND $done {
		fn::auditLog("Moderation", string::concat(
			"Remove comment ", record::id($comment), " by ", $author ?? "?",
			': "', string::slice($was, 0, 200), '"'
		), $user);
	};
	$done;
};
