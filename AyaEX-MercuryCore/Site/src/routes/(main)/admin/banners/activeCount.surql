# active banners for signed-in users, or for logged-out visitors ($public)
count(SELECT 1 FROM banner WHERE active AND !deleted AND (public ?? false) = $public);
