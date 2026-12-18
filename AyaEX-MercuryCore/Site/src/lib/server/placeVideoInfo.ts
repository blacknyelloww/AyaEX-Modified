const cdata = (value: string) =>
	`<![CDATA[${value.replaceAll("]]>", "]]]]><![CDATA[>")}]]>`

export default function placeVideoInfo(placeName: string, creatorName: string) {
	return `<?xml version="1.0"?><entry xmlns="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/" xmlns:yt="http://gdata.youtube.com/schemas/2007"><media:group><media:title type="plain">${cdata(placeName)}</media:title><media:description type="plain">${cdata(`Created by ${creatorName}`)}</media:description><media:category scheme="http://gdata.youtube.com/schemas/2007/categories.cat">Games</media:category><media:keywords>ROBLOX, video, online virtual world</media:keywords></media:group></entry>`
}
