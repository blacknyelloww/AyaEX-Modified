DELETE $asset;
IF $imageAsset != NONE {
	DELETE $imageAsset;
};
fn::auditLog("Moderation", $note, $user);
