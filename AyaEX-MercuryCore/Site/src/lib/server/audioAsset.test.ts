import { describe, expect, test } from "bun:test"
import { audioFormat } from "./audioAsset"

const bytes = (...parts: (string | number[] | Uint8Array)[]) => {
	const out: number[] = []
	for (const part of parts)
		if (typeof part === "string")
			for (const c of part) out.push(c.charCodeAt(0))
		else out.push(...part)
	return new Uint8Array(out)
}
const zeros = (n: number) => new Array(n).fill(0)

// MPEG 1 layer III, 128 kbps, 44.1 kHz, no padding: 417-byte frames
const mp3Frame = bytes([0xff, 0xfb, 0x90, 0x00], zeros(413))
const id3 = bytes("ID3", [3, 0, 0, 0, 0, 0, 20], zeros(20))
const ogg = (codec: string) =>
	bytes("OggS", zeros(22), [1, 30], codec, zeros(30 - codec.length))
const wav = (format: number) =>
	bytes(
		"RIFF",
		[36, 0, 0, 0],
		"WAVE",
		"fmt ",
		[16, 0, 0, 0],
		[format & 0xff, format >> 8],
		[1, 0],
		zeros(12),
		"data",
		zeros(4)
	)

describe("audioFormat", () => {
	test("MP3, with or without ID3 tags", () => {
		expect(audioFormat(bytes(mp3Frame, mp3Frame))).toBe("mp3")
		expect(audioFormat(bytes(id3, mp3Frame, mp3Frame))).toBe("mp3")
		expect(audioFormat(bytes(id3, zeros(7), mp3Frame, mp3Frame))).toBe(
			"mp3"
		)
	})

	test("Ogg Vorbis but not other Ogg codecs", () => {
		expect(audioFormat(ogg("\x01vorbis"))).toBe("ogg")
		expect(audioFormat(ogg("OpusHead"))).toBeUndefined()
	})

	test("PCM and float WAV", () => {
		expect(audioFormat(wav(1))).toBe("wav")
		expect(audioFormat(wav(3))).toBe("wav")
		expect(audioFormat(wav(0x55))).toBeUndefined() // MP3 inside WAV
	})

	test("anything else", () => {
		expect(
			audioFormat(bytes([0x89], "PNG\r\n\x1a\n", zeros(100)))
		).toBeUndefined()
		expect(audioFormat(bytes("<roblox!", zeros(100)))).toBeUndefined()
		expect(
			audioFormat(bytes("just some text, not audio at all"))
		).toBeUndefined()
		expect(audioFormat(new Uint8Array(0))).toBeUndefined()
		// one stray frame header in other data isn't an MP3
		expect(
			audioFormat(bytes(zeros(50), [0xff, 0xfb, 0x90, 0x00], zeros(50)))
		).toBeUndefined()
		expect(audioFormat(bytes(id3))).toBeUndefined()
	})
})
