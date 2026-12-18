LET $asset = CREATE ONLY asset CONTENT {
	id: $id,
	description: [{
		text: $description,
	}],
	name: $name,
	price: $price,
	type: $assetType,
	visibility: $visibility,
};
RELATE $user->ownsAsset->$asset;
RELATE $user->created->$asset;
