SELECT
	visibility,
	type,
	(SELECT VALUE record::id(id) FROM $parent<-created<-user)[0] AS creator
FROM $asset;
