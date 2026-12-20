SELECT username, status, !!authKey AS hasPhrase, !!hashedPassword AS hasPassword
FROM user
WHERE id NOT IN (
	SELECT VALUE out
	FROM moderation
	WHERE active = true
);
