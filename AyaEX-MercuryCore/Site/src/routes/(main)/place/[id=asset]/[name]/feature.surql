# puts a game on /games under Featured, or takes it off; only a change is
# saved and logged
LET $was = $place.featured;
IF $feature AND $was = NONE {
	UPDATE $place SET featured = time::now();
	fn::auditLog("Administration", string::concat('Feature game "', $place.name, '"'), $user);
} ELSE IF !$feature AND $was != NONE {
	UPDATE $place SET featured = NONE;
	fn::auditLog("Administration", string::concat('Unfeature game "', $place.name, '"'), $user);
};
