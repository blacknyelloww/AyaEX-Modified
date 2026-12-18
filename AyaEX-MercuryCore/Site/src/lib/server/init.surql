# Overwrites are needed to ensure that the schema is correct when changing in dev mode/on deployment

DEFINE NAMESPACE OVERWRITE main;
DEFINE DATABASE OVERWRITE main STRICT;

DEFINE TABLE OVERWRITE asset SCHEMAFULL TYPE NORMAL;
	# privileged assets are 8 digits, user-uploaded assets are 9 (max is 2^31-1 = 2147483647 (usually), we need numeric ids for reasons... eugh)
	DEFINE FIELD OVERWRITE id ON asset TYPE int;
	DEFINE FIELD OVERWRITE created ON asset TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE description ON asset TYPE array<object> DEFAULT ALWAYS [];
		DEFINE FIELD OVERWRITE description.*.text ON asset TYPE string;
		DEFINE FIELD OVERWRITE description.*.updated ON asset TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE forSale ON asset TYPE bool DEFAULT true;
	DEFINE FIELD OVERWRITE name ON asset TYPE string;
	DEFINE FIELD OVERWRITE price ON asset TYPE int DEFAULT 0;
	DEFINE FIELD OVERWRITE type ON asset TYPE int;
	DEFINE FIELD OVERWRITE updated ON asset TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE visibility ON asset TYPE string DEFAULT "Pending";
	# game passes (type 34) and badges (type 21) belong to a place
	DEFINE FIELD OVERWRITE place ON asset TYPE option<record<place>>;
	DEFINE INDEX OVERWRITE assetPlace ON asset FIELDS place;

# In-game store and badges (see lib/server/store.ts). Developer products are
# bought repeatedly in game; each purchase leaves a receipt that the gameserver
# processes (ProcessReceipt) and then marks complete.
DEFINE TABLE OVERWRITE devProduct SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON devProduct TYPE int;
	DEFINE FIELD OVERWRITE place ON devProduct TYPE record<place>;
	DEFINE FIELD OVERWRITE name ON devProduct TYPE string;
	DEFINE FIELD OVERWRITE description ON devProduct TYPE string DEFAULT "";
	DEFINE FIELD OVERWRITE price ON devProduct TYPE int; # whole currency units
	DEFINE FIELD OVERWRITE forSale ON devProduct TYPE bool DEFAULT true;
	DEFINE FIELD OVERWRITE created ON devProduct TYPE datetime DEFAULT time::now();
	DEFINE INDEX OVERWRITE devProductPlace ON devProduct FIELDS place;

DEFINE TABLE OVERWRITE productReceipt SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON productReceipt TYPE string;
	DEFINE FIELD OVERWRITE product ON productReceipt TYPE record<devProduct>;
	DEFINE FIELD OVERWRITE user ON productReceipt TYPE record<user>;
	DEFINE FIELD OVERWRITE place ON productReceipt TYPE record<place>;
	DEFINE FIELD OVERWRITE price ON productReceipt TYPE int;
	DEFINE FIELD OVERWRITE requestId ON productReceipt TYPE string; # client retries reuse it
	DEFINE FIELD OVERWRITE created ON productReceipt TYPE datetime DEFAULT time::now();
	DEFINE FIELD OVERWRITE completed ON productReceipt TYPE option<datetime>;
	DEFINE INDEX OVERWRITE productReceiptRequest ON productReceipt FIELDS user, requestId UNIQUE;
	DEFINE INDEX OVERWRITE productReceiptPending ON productReceipt FIELDS place, user, completed;

DEFINE TABLE OVERWRITE awardedBadge SCHEMAFULL TYPE RELATION FROM user TO asset ENFORCED;
	DEFINE FIELD OVERWRITE id ON awardedBadge TYPE string;
	DEFINE FIELD OVERWRITE time ON awardedBadge TYPE datetime DEFAULT time::now();
	DEFINE INDEX OVERWRITE awardedBadgeUnique ON awardedBadge FIELDS in, out UNIQUE;

DEFINE TABLE OVERWRITE auditLog SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON auditLog TYPE string;
	DEFINE FIELD OVERWRITE action ON auditLog TYPE string;
	DEFINE FIELD OVERWRITE created ON auditLog TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE note ON auditLog TYPE string;
	DEFINE FIELD OVERWRITE user ON auditLog TYPE record<user>;

DEFINE TABLE OVERWRITE banner SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON banner TYPE string;
	DEFINE FIELD OVERWRITE active ON banner TYPE bool DEFAULT ALWAYS true;
	DEFINE FIELD OVERWRITE bgColour ON banner TYPE string;
	DEFINE FIELD OVERWRITE body ON banner TYPE string;
	DEFINE FIELD OVERWRITE created ON banner TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE creator ON banner TYPE record<user>;
	DEFINE FIELD OVERWRITE deleted ON banner TYPE bool;
	# shown to logged-out visitors (the landing and sign-in pages) instead of to
	# signed-in users; banners made before this have none, and count as false
	DEFINE FIELD OVERWRITE public ON banner TYPE bool DEFAULT ALWAYS false;
	DEFINE FIELD OVERWRITE textLight ON banner TYPE bool;

# a short admin notice in "Latest news" beside the sign-in forms (Admin > Notices)
DEFINE TABLE OVERWRITE notice SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON notice TYPE string;
	DEFINE FIELD OVERWRITE active ON notice TYPE bool DEFAULT ALWAYS true;
	DEFINE FIELD OVERWRITE body ON notice TYPE string DEFAULT ALWAYS "";
	DEFINE FIELD OVERWRITE created ON notice TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE creator ON notice TYPE record<user>;
	DEFINE FIELD OVERWRITE title ON notice TYPE string;

DEFINE TABLE OVERWRITE comment SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON comment TYPE string;
	DEFINE FIELD OVERWRITE author ON comment COMPUTED
		(SELECT status, username FROM $this<-createdComment<-user)[0];
	DEFINE FIELD OVERWRITE content ON comment TYPE array<object> DEFAULT ALWAYS [];
		DEFINE FIELD OVERWRITE content.*.text ON comment TYPE string;
		DEFINE FIELD OVERWRITE content.*.updated ON comment TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE created ON comment TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE dislikes ON comment COMPUTED
		($user IN $this<-dislikes<-user.id);
	DEFINE FIELD OVERWRITE likes ON comment COMPUTED
		($user IN $this<-likes<-user.id);
	DEFINE FIELD OVERWRITE pinned ON comment TYPE bool DEFAULT ALWAYS false;
	DEFINE FIELD OVERWRITE score ON comment COMPUTED
		count(<-likes) - count(<-dislikes);
	DEFINE FIELD OVERWRITE type ON comment TYPE array;
		# ["status"] -> status post
		# ["status", "{status id}"] -> status post comment
		# ["forum", "{category id}"] -> forum post
		# ["forum", "{category id}", "{post id}"] -> forum post comment
		# ["asset", "{asset id}"] -> asset comment
		# ["asset", "{asset id}", "{comment id}"] -> asset comment comment
	DEFINE FIELD OVERWRITE visibility ON comment TYPE string DEFAULT "Visible";
# Removing a comment used to add "[deleted]"/"[removed]" after its text, which
# stayed readable. Now it replaces it; this clears the old ones (idempotent).
UPDATE comment
	SET content = [{ text: IF visibility = "Moderated" { "[removed]" } ELSE { "[deleted]" } }]
	WHERE visibility != "Visible" AND array::len(content) > 1;

DEFINE TABLE OVERWRITE commentLink SCHEMAFULL TYPE RELATION FROM comment TO comment ENFORCED;
	DEFINE FIELD OVERWRITE id ON commentLink TYPE string;

DEFINE TABLE OVERWRITE created SCHEMAFULL TYPE RELATION FROM user TO asset ENFORCED;
	DEFINE FIELD OVERWRITE id ON created TYPE string;
	DEFINE FIELD OVERWRITE created ON created TYPE datetime DEFAULT ALWAYS time::now();

DEFINE TABLE OVERWRITE createdComment SCHEMAFULL TYPE RELATION FROM user TO comment ENFORCED;
	DEFINE FIELD OVERWRITE id ON createdComment TYPE string;

DEFINE TABLE OVERWRITE dislikes SCHEMAFULL TYPE RELATION FROM user TO asset | comment | place ENFORCED;
	DEFINE FIELD OVERWRITE id ON dislikes TYPE string;
	DEFINE FIELD OVERWRITE created ON dislikes TYPE datetime DEFAULT ALWAYS time::now();

DEFINE TABLE OVERWRITE follows SCHEMAFULL TYPE RELATION FROM user TO user ENFORCED;
	DEFINE FIELD OVERWRITE id ON follows TYPE string;
	DEFINE FIELD OVERWRITE created ON follows TYPE datetime DEFAULT ALWAYS time::now();

DEFINE TABLE OVERWRITE forumCategory SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON forumCategory TYPE string;
	DEFINE FIELD OVERWRITE created ON forumCategory TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE description ON forumCategory TYPE string;
	DEFINE FIELD OVERWRITE name ON forumCategory TYPE string;

DEFINE TABLE OVERWRITE friends SCHEMAFULL TYPE RELATION FROM user TO user ENFORCED;
	DEFINE FIELD OVERWRITE id ON friends TYPE string;
	DEFINE FIELD OVERWRITE created ON friends TYPE datetime DEFAULT ALWAYS time::now();

DEFINE TABLE OVERWRITE group SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON group TYPE string;
	DEFINE FIELD OVERWRITE created ON group TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE name ON group TYPE string;
	# who can join: "open", "invite" (invited users only) or "closed" (nobody new)
	DEFINE FIELD OVERWRITE joinMode ON group TYPE string DEFAULT "open" ASSERT $value IN ["open", "invite", "closed"];
	# the group's ID in game (IsInGroup...); hashed from the record ID when not set
	DEFINE FIELD OVERWRITE engineId ON group TYPE option<int>;
	# when its icon (data/groupicons/<id>.avif) was uploaded; NONE without one
	DEFINE FIELD OVERWRITE icon ON group TYPE option<datetime>;

DEFINE TABLE OVERWRITE groupInvite SCHEMAFULL TYPE RELATION FROM group TO user ENFORCED;
	DEFINE FIELD OVERWRITE id ON groupInvite TYPE string;
	DEFINE FIELD OVERWRITE created ON groupInvite TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE inviter ON groupInvite TYPE record<user>;

DEFINE TABLE OVERWRITE hasSession SCHEMAFULL TYPE RELATION FROM user TO session ENFORCED;
	DEFINE FIELD OVERWRITE id ON hasSession TYPE string;

DEFINE TABLE OVERWRITE imageAsset SCHEMAFULL TYPE RELATION FROM asset TO asset ENFORCED;
	DEFINE FIELD OVERWRITE id ON imageAsset TYPE string;

DEFINE TABLE OVERWRITE likes SCHEMAFULL TYPE RELATION FROM user TO asset | comment | place ENFORCED;
	DEFINE FIELD OVERWRITE id ON likes TYPE string;
	DEFINE FIELD OVERWRITE created ON likes TYPE datetime DEFAULT ALWAYS time::now();

DEFINE TABLE OVERWRITE member SCHEMAFULL TYPE RELATION FROM user TO group ENFORCED;
	DEFINE FIELD OVERWRITE id ON member TYPE string;
	DEFINE FIELD OVERWRITE created ON member TYPE datetime DEFAULT ALWAYS time::now();

DEFINE TABLE OVERWRITE moderation SCHEMAFULL TYPE RELATION FROM user TO user ENFORCED;
	DEFINE FIELD OVERWRITE id ON moderation TYPE string;
	DEFINE FIELD OVERWRITE active ON moderation TYPE bool;
	DEFINE FIELD OVERWRITE note ON moderation TYPE string;
	DEFINE FIELD OVERWRITE time ON moderation TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE timeEnds ON moderation TYPE datetime;
	DEFINE FIELD OVERWRITE type ON moderation TYPE string;

# News posts, written in Markdown by administrators (routes/(main)/admin/news).
# A post is shown once its published date has passed; with no date it's a draft.
# A cover image, if there is one, is data/news/<id>.avif.
DEFINE TABLE OVERWRITE news SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON news TYPE string;
	DEFINE FIELD OVERWRITE author ON news TYPE record<user>;
	DEFINE FIELD OVERWRITE body ON news TYPE string;
	DEFINE FIELD OVERWRITE cover ON news TYPE bool DEFAULT false;
	DEFINE FIELD OVERWRITE created ON news TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE excerpt ON news TYPE string DEFAULT "";
	DEFINE FIELD OVERWRITE published ON news TYPE option<datetime>;
	DEFINE FIELD OVERWRITE title ON news TYPE string;
	DEFINE FIELD OVERWRITE updated ON news TYPE datetime DEFAULT time::now();
DEFINE INDEX OVERWRITE newsPublished ON news FIELDS published;

DEFINE TABLE OVERWRITE notification SCHEMAFULL TYPE RELATION FROM user TO user ENFORCED;
	DEFINE FIELD OVERWRITE id ON notification TYPE string;
	DEFINE FIELD OVERWRITE created ON notification TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE note ON notification TYPE string;
	DEFINE FIELD OVERWRITE read ON notification TYPE bool;
	DEFINE FIELD OVERWRITE relativeId ON notification TYPE string;
	DEFINE FIELD OVERWRITE type ON notification TYPE string;

DEFINE TABLE OVERWRITE ownsAsset SCHEMAFULL TYPE RELATION FROM user TO asset ENFORCED;
	DEFINE FIELD OVERWRITE id ON ownsAsset TYPE string;
	DEFINE FIELD OVERWRITE created ON ownsAsset TYPE datetime DEFAULT ALWAYS time::now();

DEFINE TABLE OVERWRITE ownsGroup SCHEMAFULL TYPE RELATION FROM user TO group ENFORCED;
	DEFINE FIELD OVERWRITE id ON ownsGroup TYPE string;

DEFINE TABLE OVERWRITE ownsPlace SCHEMAFULL TYPE RELATION FROM user TO place ENFORCED;
	DEFINE FIELD OVERWRITE id ON ownsPlace TYPE string;

# Team Create: the users a place's owner lets edit it with them, live, in
# Studio ($lib/server/teamCreate.ts)
DEFINE TABLE OVERWRITE editsPlace SCHEMAFULL TYPE RELATION FROM user TO place ENFORCED;
	DEFINE FIELD OVERWRITE id ON editsPlace TYPE string;
	DEFINE FIELD OVERWRITE created ON editsPlace TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE INDEX OVERWRITE editsPlaceUnique ON editsPlace FIELDS in, out UNIQUE;

# a game a user favourited from its page (Favourites on /games)
DEFINE TABLE OVERWRITE favourites SCHEMAFULL TYPE RELATION FROM user TO place ENFORCED;
	DEFINE FIELD OVERWRITE id ON favourites TYPE string;
	DEFINE FIELD OVERWRITE created ON favourites TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE INDEX OVERWRITE favouritesUnique ON favourites FIELDS in, out UNIQUE;

# a game a user played, and when they were last in it (Last played on the home
# page and /games): kept by the gameservers' presence pings (serverpresence),
# one record per user and place
DEFINE TABLE OVERWRITE played SCHEMAFULL TYPE RELATION FROM user TO place ENFORCED;
	DEFINE FIELD OVERWRITE id ON played TYPE string;
	DEFINE FIELD OVERWRITE last ON played TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE INDEX OVERWRITE playedUnique ON played FIELDS in, out UNIQUE;

DEFINE TABLE OVERWRITE place SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON place TYPE int;
	DEFINE FIELD OVERWRITE created ON place TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE dedicated ON place TYPE bool DEFAULT ALWAYS false;
	DEFINE FIELD OVERWRITE clientVersion ON place TYPE int DEFAULT ALWAYS 2016;
	DEFINE FIELD OVERWRITE deleted ON place TYPE bool DEFAULT false;
	DEFINE FIELD OVERWRITE description ON place TYPE array<object> DEFAULT ALWAYS [];
	DEFINE FIELD OVERWRITE description.*.text ON place TYPE string;
	DEFINE FIELD OVERWRITE description.*.updated ON place TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE maxPlayers ON place TYPE int DEFAULT 0;
	DEFINE FIELD OVERWRITE name ON place TYPE string DEFAULT "";
	DEFINE FIELD OVERWRITE privateServer ON place TYPE bool DEFAULT false;
	DEFINE FIELD OVERWRITE privateTicket ON place TYPE string DEFAULT rand::id();
	# avatar rig: R6 (the default), R15, or Both (each player's choice,
	# user.avatarRig; $lib/rigTypes.ts)
	DEFINE FIELD OVERWRITE rigType ON place TYPE string DEFAULT ALWAYS "R6"
		ASSERT $value IN ["Both", "R6", "R15"];
	DEFINE FIELD OVERWRITE serverAddress ON place TYPE string DEFAULT "";
	DEFINE FIELD OVERWRITE serverPing ON place TYPE int DEFAULT 0;
	DEFINE FIELD OVERWRITE serverPort ON place TYPE int;
	DEFINE FIELD OVERWRITE serverTicket ON place TYPE string DEFAULT rand::id();
	# Team Create is on: the place is edited on its edit server, the only
	# thing that then writes its file
	DEFINE FIELD OVERWRITE teamCreate ON place TYPE bool DEFAULT ALWAYS false;
	# counts the editors' "save now" requests; the edit server saves when it changes
	DEFINE FIELD OVERWRITE teamCreateSave ON place TYPE int DEFAULT ALWAYS 0;
	DEFINE FIELD OVERWRITE updated ON place TYPE datetime DEFAULT ALWAYS time::now();
	# when an administrator featured it on /games; NONE when it isn't
	DEFINE FIELD OVERWRITE featured ON place TYPE option<datetime>;
	# sessions a gameserver reported as connected (game/serverpresence)
	DEFINE FIELD OVERWRITE visits ON place TYPE int DEFAULT ALWAYS 0;
# a default only fills a field when the record is written, so the places from
# before visits were counted start at 0 here (a read of them gave NONE)
UPDATE place SET visits = 0 WHERE visits = NONE RETURN NONE;

DEFINE TABLE OVERWRITE playing SCHEMAFULL TYPE RELATION FROM user TO place ENFORCED;
	DEFINE FIELD OVERWRITE id ON playing TYPE string;
	DEFINE FIELD OVERWRITE ping ON playing TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE valid ON playing TYPE bool DEFAULT true;
	# the place's visits counted this session (its first report by the gameserver)
	DEFINE FIELD OVERWRITE visited ON playing TYPE bool DEFAULT ALWAYS false;
	# the private link the session was opened with (?/join), if the place was
	# private: join and streaming checks compare it with the current one
	DEFINE FIELD OVERWRITE privateTicket ON playing TYPE option<string>;
# Every Play click used to leave an edge behind forever; ?/join now removes
# finished ones, and this clears the old ones (nothing accepts them after 5m)
DELETE playing WHERE ping < time::now() - 5m;

# Places no longer choose a dedicated server: the hosting mode comes from the
# Site config, and the option is gone from the settings UI
UPDATE place SET dedicated = false WHERE dedicated = true;

# One-time proof that the Site sent a player to a gameserver: issued with the
# Aya join configuration, spent by the gameserver when the player arrives
DEFINE TABLE OVERWRITE joinTicket SCHEMAFULL;
	DEFINE FIELD OVERWRITE user ON joinTicket TYPE record<user>;
	DEFINE FIELD OVERWRITE place ON joinTicket TYPE record<place>;
	DEFINE FIELD OVERWRITE created ON joinTicket TYPE datetime DEFAULT time::now();

DEFINE TABLE OVERWRITE recentlyWorn SCHEMAFULL TYPE RELATION FROM user TO asset ENFORCED;
	DEFINE FIELD OVERWRITE id ON recentlyWorn TYPE string;
	DEFINE FIELD OVERWRITE time ON recentlyWorn TYPE datetime DEFAULT ALWAYS time::now();

# Device sign-in for the Switch app (routes/api/switch): the device shows the
# code, a signed-in player approves it on /device, and the device, polling
# with its secret token (only the hash is kept), gets a session.
DEFINE TABLE OVERWRITE deviceCode SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON deviceCode TYPE string;
	DEFINE FIELD OVERWRITE code ON deviceCode TYPE string;
	DEFINE FIELD OVERWRITE created ON deviceCode TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE expires ON deviceCode TYPE datetime;
	DEFINE FIELD OVERWRITE tokenHash ON deviceCode TYPE string;
	DEFINE FIELD OVERWRITE user ON deviceCode TYPE option<record<user>>;
	DEFINE INDEX OVERWRITE deviceCodeCode ON deviceCode FIELDS code UNIQUE;
	DEFINE INDEX OVERWRITE deviceCodeToken ON deviceCode FIELDS tokenHash UNIQUE;

# Codes for making a new recovery phrase (lib/server/resetCode.ts), from an
# administrator or by email. code is the hash of the code.
DEFINE TABLE OVERWRITE recoveryCode SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON recoveryCode TYPE string;
	DEFINE FIELD OVERWRITE code ON recoveryCode TYPE string DEFAULT rand::string(6);
	DEFINE FIELD OVERWRITE created ON recoveryCode TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE expires ON recoveryCode TYPE datetime DEFAULT ALWAYS time::now() + 1d;
	DEFINE FIELD OVERWRITE used ON recoveryCode TYPE bool DEFAULT false;
	DEFINE FIELD OVERWRITE user ON recoveryCode TYPE record<user>;
	DEFINE INDEX OVERWRITE recoveryCodeCode ON recoveryCode FIELDS code;

DEFINE TABLE OVERWRITE regKey SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON regKey TYPE string;
	DEFINE FIELD OVERWRITE created ON regKey TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE creator ON regKey TYPE record<user>;
	DEFINE FIELD OVERWRITE expiry ON regKey TYPE option<datetime>; # null -> NULL, undefined -> NONE
	DEFINE FIELD OVERWRITE usesLeft ON regKey TYPE int;
	# set for keys handed out by the Discord bot (DiscordBot/), one per Discord account
	DEFINE FIELD OVERWRITE discordId ON regKey TYPE option<string>;
	DEFINE FIELD OVERWRITE discordName ON regKey TYPE option<string>;
	DEFINE INDEX OVERWRITE regKeyDiscordId ON regKey FIELDS discordId;
	# how it was made: "purchase" (a member bought it) or "application" (an
	# approved application); NONE = by an administrator or the Discord bot
	DEFINE FIELD OVERWRITE kind ON regKey TYPE option<string>;
	DEFINE INDEX OVERWRITE regKeyCreator ON regKey FIELDS creator;

# Applications to join from people without an invite (lib/server/invites.ts).
# The applicant checks it with a secret code; only its hash is kept.
DEFINE TABLE OVERWRITE application SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON application TYPE string;
	DEFINE FIELD OVERWRITE about ON application TYPE string;
	DEFINE FIELD OVERWRITE contact ON application TYPE string DEFAULT ALWAYS "";
	DEFINE FIELD OVERWRITE created ON application TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE key ON application TYPE option<record<regKey>>;
	DEFINE FIELD OVERWRITE note ON application TYPE string DEFAULT ALWAYS "";
	DEFINE FIELD OVERWRITE reviewed ON application TYPE option<datetime>;
	DEFINE FIELD OVERWRITE reviewer ON application TYPE option<record<user>>;
	DEFINE FIELD OVERWRITE status ON application TYPE string DEFAULT ALWAYS "pending"
		ASSERT $value IN ["pending", "approved", "rejected"];
	DEFINE FIELD OVERWRITE tokenHash ON application TYPE string;
	DEFINE FIELD OVERWRITE username ON application TYPE string;
	DEFINE INDEX OVERWRITE applicationToken ON application FIELDS tokenHash UNIQUE;
	DEFINE INDEX OVERWRITE applicationStatus ON application FIELDS status;

# Registrations and applications that passed the proof of work
# (lib/server/pow.ts): how many there were lately sets its difficulty. Kept
# for a week, the longest window Admin > Invites allows.
DEFINE TABLE OVERWRITE powAttempt SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE action ON powAttempt TYPE string
		ASSERT $value IN ["register", "apply"];
	DEFINE FIELD OVERWRITE time ON powAttempt TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE INDEX OVERWRITE powAttemptTime ON powAttempt FIELDS action, time;

DEFINE TABLE OVERWRITE render SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON render TYPE string;
	DEFINE FIELD OVERWRITE created ON render TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE completed ON render TYPE option<datetime>; # hmm...
	DEFINE FIELD OVERWRITE relativeId ON render TYPE string | int;
	DEFINE FIELD OVERWRITE status ON render TYPE string DEFAULT "Pending";
	DEFINE FIELD OVERWRITE type ON render TYPE string;

DEFINE TABLE OVERWRITE report SCHEMAFULL TYPE RELATION FROM user TO user ENFORCED;
	DEFINE FIELD OVERWRITE id ON report TYPE string;
	DEFINE FIELD OVERWRITE category ON report TYPE string;
	DEFINE FIELD OVERWRITE note ON report TYPE string;
	DEFINE FIELD OVERWRITE time ON report TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE url ON report TYPE string;

DEFINE TABLE OVERWRITE request SCHEMAFULL TYPE RELATION FROM user TO user ENFORCED;
	DEFINE FIELD OVERWRITE id ON request TYPE string;
	DEFINE FIELD OVERWRITE created ON request TYPE datetime DEFAULT ALWAYS time::now();

DEFINE TABLE OVERWRITE session SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON session TYPE string;
	DEFINE FIELD OVERWRITE created ON session TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE expires ON session TYPE datetime DEFAULT ALWAYS time::now() + 30d;

# Shoutbox messages (lib/server/shoutbox). Ids are ULIDs. Edits keep the earlier
# versions in history, and deleted messages are kept for moderators.
DEFINE TABLE OVERWRITE shout SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON shout TYPE string;
	DEFINE FIELD OVERWRITE author ON shout TYPE record<user>;
	DEFINE FIELD OVERWRITE body ON shout TYPE string;
	DEFINE FIELD OVERWRITE channel ON shout TYPE record<shoutChannel>;
	DEFINE FIELD OVERWRITE created ON shout TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE deleted ON shout TYPE bool DEFAULT ALWAYS false;
	DEFINE FIELD OVERWRITE deletedBy ON shout TYPE option<record<user>>;
	DEFINE FIELD OVERWRITE edited ON shout TYPE option<datetime>;
	DEFINE FIELD OVERWRITE history ON shout TYPE array<string> DEFAULT ALWAYS [];
	# the message this one replies to, in the same channel
	DEFINE FIELD OVERWRITE replyTo ON shout TYPE option<record<shout>>;
	DEFINE INDEX OVERWRITE shoutChannelCreated ON shout FIELDS channel, created;

# Emoji reactions to shoutbox messages: one per person and emoji, and at most
# maxReactions (lib/shoutbox/limits.ts) different emoji on a message
DEFINE TABLE OVERWRITE reacted SCHEMAFULL TYPE RELATION FROM user TO shout ENFORCED;
	DEFINE FIELD OVERWRITE id ON reacted TYPE string;
	DEFINE FIELD OVERWRITE created ON reacted TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE emoji ON reacted TYPE string;

# Shoutbox channels, managed by administrators. readLevel and writeLevel are the
# lowest permission levels (lib/permissionLevels.ts) that can see and post in
# them, and slowmode the seconds between one person's messages.
DEFINE TABLE OVERWRITE shoutChannel SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON shoutChannel TYPE string;
	DEFINE FIELD OVERWRITE created ON shoutChannel TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE deleted ON shoutChannel TYPE bool DEFAULT ALWAYS false;
	DEFINE FIELD OVERWRITE description ON shoutChannel TYPE string DEFAULT ALWAYS "";
	DEFINE FIELD OVERWRITE name ON shoutChannel TYPE string;
	DEFINE FIELD OVERWRITE position ON shoutChannel TYPE int DEFAULT ALWAYS 0;
	DEFINE FIELD OVERWRITE readLevel ON shoutChannel TYPE int DEFAULT ALWAYS 1
		ASSERT $value >= 1 AND $value <= 5;
	DEFINE FIELD OVERWRITE slowmode ON shoutChannel TYPE int DEFAULT ALWAYS 0
		ASSERT $value >= 0 AND $value <= 3600;
	DEFINE FIELD OVERWRITE writeLevel ON shoutChannel TYPE int DEFAULT ALWAYS 1
		ASSERT $value >= 1 AND $value <= 5;

# the awesomest table in Mercury Core
# What's in it? Nobody knooooowssssssss
DEFINE TABLE OVERWRITE stuff SCHEMALESS;

DEFINE TABLE OVERWRITE user SCHEMAFULL TYPE NORMAL;
	DEFINE FIELD OVERWRITE id ON user TYPE string;
	DEFINE FIELD OVERWRITE admin ON user TYPE bool DEFAULT count(SELECT 1 FROM user) == 0; # Only the first account should be admin
	# the avatar type the user plays as where a place lets players choose ($lib/rigTypes.ts)
	DEFINE FIELD OVERWRITE avatarRig ON user TYPE string DEFAULT ALWAYS "R6"
		ASSERT $value IN ["R6", "R15"];
	DEFINE FIELD OVERWRITE bodyColours ON user TYPE object;
		DEFINE FIELD OVERWRITE bodyColours.Head ON user TYPE int;
		DEFINE FIELD OVERWRITE bodyColours.LeftArm ON user TYPE int;
		DEFINE FIELD OVERWRITE bodyColours.LeftLeg ON user TYPE int;
		DEFINE FIELD OVERWRITE bodyColours.RightArm ON user TYPE int;
		DEFINE FIELD OVERWRITE bodyColours.RightLeg ON user TYPE int;
		DEFINE FIELD OVERWRITE bodyColours.Torso ON user TYPE int;
	DEFINE FIELD OVERWRITE created ON user TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE css ON user TYPE string DEFAULT ALWAYS "";
	# Aya client channel the user plays on (lib/clientChannels.ts)
	DEFINE FIELD OVERWRITE clientChannel ON user TYPE string DEFAULT ALWAYS "stable"
		ASSERT $value IN ["stable", "dev"];
	DEFINE FIELD OVERWRITE description ON user TYPE array<object> DEFAULT ALWAYS [];
		DEFINE FIELD OVERWRITE description.*.text ON user TYPE string;
		DEFINE FIELD OVERWRITE description.*.updated ON user TYPE datetime DEFAULT ALWAYS time::now();
	DEFINE FIELD OVERWRITE email ON user TYPE string
		ASSERT string::is_email($value) OR $value == "";
	# Accounts sign in with a recovery phrase (lib/phrase.ts); this is its
	# public key. Passwords are only kept until an account has a phrase, or
	# until an administrator ends password sign-in (lib/server/phrase.ts).
	DEFINE FIELD OVERWRITE authKey ON user TYPE option<string>;
	DEFINE FIELD OVERWRITE phraseSet ON user TYPE option<datetime>;
	DEFINE FIELD OVERWRITE hashedPassword ON user TYPE option<string>;
	# set by staff to stop an account buying or handing out invites
	DEFINE FIELD OVERWRITE invitesRevoked ON user TYPE option<bool>;
	DEFINE FIELD OVERWRITE lastOnline ON user TYPE datetime DEFAULT ALWAYS time::now();
	# playtime rewards (lib/server/playtime.ts): when the user was last seen in a
	# game, and when their next reward is due
	DEFINE FIELD OVERWRITE lastInGame ON user TYPE option<datetime>;
	DEFINE FIELD OVERWRITE playRewardAt ON user TYPE option<datetime>;
	DEFINE FIELD OVERWRITE permissionLevel ON user TYPE int;
	DEFINE FIELD OVERWRITE status ON user TYPE string COMPUTED
		IF ->playing[WHERE valid AND ping > time::now() - 35s] {
			"Playing"
		} ELSE IF lastOnline > time::now() - 35s {
			"Online"
		} ELSE {
			"Offline"
		}; # parens no longer needed
	DEFINE FIELD OVERWRITE theme ON user TYPE int DEFAULT 0;
	DEFINE FIELD OVERWRITE username ON user TYPE string;
DEFINE INDEX IF NOT EXISTS usernameI ON user COLUMNS username UNIQUE;
DEFINE INDEX OVERWRITE userAuthKey ON user FIELDS authKey UNIQUE;
# DEFINE INDEX IF NOT EXISTS emailI ON user COLUMNS email UNIQUE; # doesn't work with empty strings

DEFINE TABLE OVERWRITE used SCHEMAFULL TYPE RELATION FROM user TO regKey ENFORCED;
	DEFINE FIELD OVERWRITE id ON used TYPE string;

DEFINE TABLE OVERWRITE wearing SCHEMAFULL TYPE RELATION FROM user TO asset ENFORCED;
	DEFINE FIELD OVERWRITE id ON wearing TYPE string;
	DEFINE FIELD OVERWRITE time ON wearing TYPE datetime DEFAULT ALWAYS time::now();

DEFINE FUNCTION OVERWRITE fn::assetId() {
	RETURN rand::int(100_000_000, 999_999_999);
};

DEFINE FUNCTION OVERWRITE fn::auditLog($action: string, $note: string, $user: record<user>) {
	CREATE auditLog CONTENT {
		action: $action,
		note: $note,
		user: $user,
	};
};

# how many pages $count things fill, $size to a page (at least one)
DEFINE FUNCTION OVERWRITE fn::clampPages($count: number, $size: number) {
	RETURN math::max([math::ceil(<float> $count / $size), 1]);
};

DEFINE FUNCTION OVERWRITE fn::currentContent($thing: array) {
	RETURN (SELECT text, updated FROM $thing
	ORDER BY updated)[$].text
};

# Whether $user may see an asset: it's visible, they made it, or they're staff
# (as on the catalog page). Comments on an asset follow the same rule, so a
# pending or moderated item's id and name don't leak through them.
DEFINE FUNCTION OVERWRITE fn::assetVisible($asset: record<asset>, $user: record<user>) {
	RETURN (SELECT VALUE
		visibility = "Visible"
		OR $user.permissionLevel >= 3
		OR $user IN <-created<-user
	FROM ONLY $asset) ?? false;
};

DEFINE FUNCTION OVERWRITE fn::getComments($comment: record<comment>, $depth: number, $user: record<user>) {
    IF $depth > 9 {
        RETURN [];
    };

	LET $kind = (SELECT VALUE type FROM ONLY $comment);
	IF $kind[0] == "asset" AND !fn::assetVisible(type::record("asset", $kind[1]), $user) {
		RETURN [];
	};
	# old status posts (the feed the shoutbox replaced) and their replies are
	# unlisted: they're kept, but nothing shows them any more
	IF $kind[0] == "status" {
		RETURN [];
	};

	RETURN SELECT
		record::id(id) AS id,
		author,
		SELECT text, updated FROM $parent.content
		ORDER BY updated DESC AS content,
		array::flatten(
			(SELECT 
				fn::getComments($this.id, $depth + 1, $user) AS comments,
				pinned,
				score
			FROM $comment<-commentLink<-comment
			ORDER BY pinned DESC, score DESC).comments
		) AS comments,
		created,
		dislikes,
		likes,
		SELECT VALUE record::id(id)
		FROM $comment->commentLink->comment AS parentId,
		pinned,
		score,
		type,
		visibility,
		(IF type[0] == "forum" {
			{
				type: "forum", // for easier switching n things
				category: (SELECT VALUE name
					FROM ONLY type::record("forumCategory", $this.type[1])),
				post: IF type[2] {
					(SELECT fn::currentContent($this.content) AS currentContent
						FROM ONLY type::record("comment", $this.type[2])).currentContent
				},
			}
		} ELSE IF type[0] == "asset" {
			{
				type: "asset",
				asset: (SELECT VALUE name
					FROM ONLY type::record("asset", $this.type[1])),
				slug: "", // replaced l8r
			}
		}) AS info
	FROM $comment;
};

DEFINE FUNCTION OVERWRITE fn::notify($sender: record, $receiver: record, $type: string, $note: string, $relativeId: string) {
	RETURN RELATE $sender->notification->$receiver CONTENT {
		note: $note,
		read: false,
		relativeId: $relativeId,
		type: $type,
	};
};

# Events are mad awesome but they result in bugs that are FUCKING IMPOSSIBLE TO TRACK DOWN
# IF SOMETHING INSANE IS HAPPENING TO THE DATABASE THE CAUSE IS PROBABLY HERE
DEFINE EVENT OVERWRITE bannerCreateLog ON TABLE banner
WHEN $event = "CREATE" THEN
	fn::auditLog("Administration", string::concat('Create banner "', $after.body, '"'), $after.creator);
DEFINE EVENT OVERWRITE bannerDeleteLog ON TABLE banner
WHEN $event = "UPDATE" AND !$before.deleted AND $after.deleted THEN
	fn::auditLog("Administration", string::concat('Delete banner "', $after.body, '"'), $after.creator);
DEFINE EVENT OVERWRITE regKeyCreateLog ON TABLE regKey
WHEN $event = "CREATE" THEN
	fn::auditLog("Administration", string::concat("Create registration key ", record::id($after.id)), $after.creator);

# separation of concerns, maaaan

DEFINE FUNCTION OVERWRITE fn::filterInventory($thing: object, $user: record<user>) {
	RETURN $user IN $thing<-ownsAsset<-user
		AND $thing.type IN [2, 8, 11, 12, 13, 18]
};

DEFINE FUNCTION OVERWRITE fn::filterGames($thing: object) {
	RETURN !$thing.privateServer AND !$thing.deleted
};

# remember to get ya parameters in the right order here
DEFINE FUNCTION OVERWRITE fn::search($query: string, $match: string) {
	RETURN string::similarity::fuzzy($query, $match) > 0;
};

# The status feed became the shoutbox (2026-10-18). The first time the site
# starts with it, make the default channel and copy the status posts into it.
IF !(SELECT VALUE id FROM shoutChannel LIMIT 1) {
	CREATE shoutChannel:general CONTENT {
		name: "general",
		description: "Talk about anything",
	};
	# (a FOR straight over a SELECT with no rows fails in SurrealDB 3.0.1, so
	# it goes through a variable, which a fresh database needs)
	LET $statuses = (
		SELECT
			created,
			fn::currentContent(content) AS body,
			(<-createdComment<-user)[0] AS author,
			visibility
		FROM comment WHERE type = ["status"]
	);
	FOR $status IN $statuses {
		# (filtering on visibility in the WHERE above fails in SurrealDB 3.0.1)
		IF $status.author AND $status.visibility == "Visible" {
			CREATE type::record("shout", rand::ulid()) CONTENT {
				author: $status.author,
				body: $status.body,
				channel: shoutChannel:general,
				created: $status.created,
			};
		};
	};
};
