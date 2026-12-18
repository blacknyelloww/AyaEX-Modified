DELETE $user->playing
WHERE out = $place AND ping > time::now() - 5m
RETURN NONE;
