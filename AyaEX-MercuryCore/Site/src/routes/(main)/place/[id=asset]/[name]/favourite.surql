IF $favourite {
	IF $user NOT IN $place<-favourites<-user {
		RELATE $user->favourites->$place;
	};
} ELSE {
	DELETE $user->favourites WHERE out = $place;
};
