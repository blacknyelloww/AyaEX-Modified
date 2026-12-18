import { describe, expect, test } from "bun:test"
import { filterChat } from "./chatFilter"

const hidden = (text: string) => "#".repeat(Array.from(text).length)

describe("hidden words", () => {
	test("the words and their endings", () => {
		for (const word of [
			"niga",
			"nigga",
			"niggas",
			"niggaz",
			"niggah",
			"nigger",
			"niggers",
			"nigguh",
			"retard",
			"retards",
			"retarded",
			"masturbate",
			"masturbating",
			"masturbation",
			"masterbate",
			"ejaculate",
			"ejaculated",
			"ejaculation",
			"sperm",
			"sperms",
		])
			expect(filterChat(word)).toBe(hidden(word))
	})

	test("any case, repeated letters and look-alikes", () => {
		for (const word of [
			"NIGGA",
			"Nigger",
			"niiiggaaa",
			"nnniggggerrr",
			"n1gga",
			"n!gg@",
			"N1GG3R",
			"r3tard",
			"RETARDED",
			"m4sturb4te",
			"$perm",
			"nígga", // accent
			"nіgga", // Cyrillic і
			"ｎｉｇｇａ", // full width
		])
			expect(filterChat(word)).toBe(hidden(word))
	})

	test("split by punctuation or spelled out", () => {
		for (const word of [
			"n.i.g.g.a",
			"n-i-g-g-e-r",
			"n*gga".replace("*", "i*"),
			"n i g g a",
			"r e t a r d",
			"s p e r m",
		])
			expect(filterChat(word)).toBe(hidden(word))
	})

	test("inside a message, the rest kept", () => {
		expect(filterChat("ur a nigga lol")).toBe("ur a ##### lol")
		expect(filterChat("stop being retarded.")).toBe("stop being ########.")
		expect(filterChat("nigga69")).toBe("#####69")
		expect(filterChat("hi, retard!")).toBe("hi, ######!")
		expect(filterChat("🙂 sperm 🙂")).toBe("🙂 ##### 🙂")
	})
})

describe("kept", () => {
	test("other swearing", () => {
		for (const text of [
			"fuck",
			"shit",
			"what the fuck",
			"holy shit",
			"fucking shitty game",
			"damn",
			"ass",
			"bitch",
		])
			expect(filterChat(text)).toBe(text)
	})

	test("words that only contain or look like one", () => {
		for (const text of [
			"snigger",
			"sniggering",
			"Niger",
			"Nigeria",
			"Nigerian food",
			"niggardly",
			"fire retardant",
			"night",
			"nigh",
			"ninja",
			"gigantic",
			"ni gas", // only some letters spaced
			"spermaceti",
			"I agree",
			"hello",
			"",
		])
			expect(filterChat(text)).toBe(text)
	})
})
