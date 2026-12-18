// Audio assets are stored as the uploaded file itself: a Sound's SoundId
// fetches it from /asset and the engine plays it with FMOD. Only the formats
// Roblox took and the engine's own sounds use are accepted (MP3, Ogg Vorbis
// and WAV), recognised by their contents rather than the file name.

export type AudioFormat = "mp3" | "ogg" | "wav"

export const audioMimeTypes: { [format in AudioFormat]: string } = {
	mp3: "audio/mpeg",
	ogg: "audio/ogg",
	wav: "audio/wav",
}

const ascii = (data: Uint8Array, at: number, text: string) =>
	at + text.length <= data.length &&
	[...text].every((c, i) => data[at + i] === c.charCodeAt(0))

const u32le = (data: Uint8Array, at: number) =>
	(data[at] | (data[at + 1] << 8) | (data[at + 2] << 16)) +
	data[at + 3] * 0x1000000

// MPEG audio layer III (MP3) frame headers
const mpeg1Bitrates = [
	0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320,
]
const mpeg2Bitrates = [
	0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160,
]
const sampleRates: { [version: number]: number[] } = {
	3: [44100, 48000, 32000], // MPEG 1
	2: [22050, 24000, 16000], // MPEG 2
	0: [11025, 12000, 8000], // MPEG 2.5
}

/** The length of the MP3 frame whose header is at `at`, or 0 if there isn't one */
function mp3FrameLength(data: Uint8Array, at: number) {
	if (at + 4 > data.length) return 0
	const [a, b, c] = [data[at], data[at + 1], data[at + 2]]
	if (a !== 0xff || (b & 0xe0) !== 0xe0) return 0
	const version = (b >> 3) & 3
	const layer = (b >> 1) & 3
	const bitrateIndex = c >> 4
	const rateIndex = (c >> 2) & 3
	if (
		version === 1 ||
		layer !== 1 ||
		bitrateIndex === 0 ||
		bitrateIndex === 15 ||
		rateIndex === 3
	)
		return 0

	const mpeg1 = version === 3
	const bitrate = (mpeg1 ? mpeg1Bitrates : mpeg2Bitrates)[bitrateIndex] * 1000
	const sampleRate = sampleRates[version][rateIndex]
	const padding = (c >> 1) & 1
	return Math.floor(((mpeg1 ? 144 : 72) * bitrate) / sampleRate) + padding
}

function isMp3(data: Uint8Array) {
	let at = 0
	// ID3v2 tags (title, artist, cover art...) come first
	while (ascii(data, at, "ID3") && at + 10 <= data.length) {
		const size =
			((data[at + 6] & 0x7f) << 21) |
			((data[at + 7] & 0x7f) << 14) |
			((data[at + 8] & 0x7f) << 7) |
			(data[at + 9] & 0x7f)
		at += 10 + size + (data[at + 5] & 0x10 ? 10 : 0)
	}
	// then two frames in a row (some encoders pad before the first)
	const end = Math.min(data.length, at + 64 * 1024)
	for (; at < end; at++) {
		const length = mp3FrameLength(data, at)
		if (
			length &&
			(mp3FrameLength(data, at + length) || at + length === data.length)
		)
			return true
	}
	return false
}

function isOggVorbis(data: Uint8Array) {
	if (!ascii(data, 0, "OggS") || data.length < 27) return false
	// the first packet, after the page header and its segment table
	const packet = 27 + data[26]
	return data[packet] === 1 && ascii(data, packet + 1, "vorbis")
}

function isWav(data: Uint8Array) {
	if (!ascii(data, 0, "RIFF") || !ascii(data, 8, "WAVE")) return false
	for (let at = 12; at + 8 <= data.length; ) {
		const size = u32le(data, at + 4)
		if (ascii(data, at, "fmt ")) {
			const format = data[at + 8] | (data[at + 9] << 8)
			// PCM, IEEE float or WAVE_FORMAT_EXTENSIBLE
			return (
				size >= 16 &&
				(format === 1 || format === 3 || format === 0xfffe)
			)
		}
		at += 8 + size + (size % 2)
	}
	return false
}

/** Which supported audio format the file is, if any */
export function audioFormat(data: Uint8Array): AudioFormat | undefined {
	if (isOggVorbis(data)) return "ogg"
	if (isWav(data)) return "wav"
	if (isMp3(data)) return "mp3"
}
