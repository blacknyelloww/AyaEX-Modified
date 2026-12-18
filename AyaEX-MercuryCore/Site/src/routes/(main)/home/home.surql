# Friends
# a friendship is stored one way (from whoever sent the request), so both
# directions; "a OR b" would only return the first non-empty list
SELECT status, username FROM array::union($user->friends->user, $user<-friends<-user);
