LET $place = (SELECT VALUE id FROM place WHERE serverTicket = $ticket)[0];
IF $place {
	# The first report of a session (one per Play, and a player has one per
	# place: see the place page's ?/join) is a visit. Counted before the loop,
	# as the place can only be updated once in this block.
	LET $visits = count(SELECT 1 FROM $place<-playing
		WHERE in.username IN $players AND ping > time::now() - 5m AND !visited);
	UPDATE $place SET serverPing = time::unix(), visits += $visits;
	# the gameserver reports who is connected: keep each player's current
	# playing record alive (one that's still recent, so a ping can't bring back
	# an old visit), traversing from the place rather than the whole table
	FOR $username IN $players {
		LET $edge = (SELECT id, ping FROM $place<-playing
			WHERE in.username = $username AND ping > time::now() - 5m
			ORDER BY ping DESC LIMIT 1)[0].id;
		IF $edge {
			UPDATE $edge SET valid = true, ping = time::now(), visited = true;
			# their Last played: one record per player and place, updated or
			# made (INSERT ... ON DUPLICATE KEY can't see this block's variables)
			LET $player = (SELECT VALUE in FROM ONLY $edge);
			LET $played = (SELECT VALUE id FROM played WHERE in = $player AND out = $place)[0];
			IF $played {
				UPDATE $played SET last = time::now();
			} ELSE {
				RELATE $player->played->$place;
			};
		};
	};
};
# the reported players who joined through the website (playtime rewards)
RETURN IF $place THEN array::distinct(SELECT VALUE record::id(in) FROM $place<-playing
	WHERE in.username IN $players AND ping > time::now() - 10s) ELSE [] END;
