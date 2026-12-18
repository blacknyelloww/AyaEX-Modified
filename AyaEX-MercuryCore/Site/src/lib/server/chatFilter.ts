/*
 * The chat filter (routes/(rbxclient)/moderation/filtertext): it hides slurs
 * and sexual words in in-game chat. Ordinary swearing stays.
 *
 * A word matches as a whole word, so "snigger", "Niger" and "fire retardant"
 * stay. It matches in any case, with its letters repeated ("niiigga"), written
 * with look-alikes ("n1gg@", accented or Cyrillic letters), split by
 * punctuation ("n.i.g.g.a") or spelled out letter by letter ("n i g g a").
 * Every character of a match becomes a #, as on Roblox.
 */

// The words, each with the endings hidden with it. A doubled letter needs at
// least two ("nigger" but not the country Niger); any other letter at least one.
const words = [
	// nigga, niga
	"niga",
	"nigas",
	"nigaz",
	"nigah",
	"nigahs",
	// nigger
	"nigger",
	"niggers",
	"niggerz",
	"niguh",
	"niguhs",
	// retard
	"retard",
	"retards",
	"retarded",
	"retardation",
	// masturbate, and its common misspelling
	"masturbate",
	"masturbates",
	"masturbated",
	"masturbating",
	"masturbation",
	"masturbator",
	"masturbators",
	"masterbate",
	"masterbates",
	"masterbated",
	"masterbating",
	"masterbation",
	// ejaculate
	"ejaculate",
	"ejaculates",
	"ejaculated",
	"ejaculating",
	"ejaculation",
	"ejaculations",
	// sperm
	"sperm",
	"sperms",
]

// characters written in place of a letter
const lookAlikes: { [letter: string]: string } = {
	a: "a4@",
	b: "b8",
	c: "ck(",
	e: "e3",
	g: "g69",
	i: "i1!|",
	o: "o0",
	s: "s5$",
	t: "t7+",
}

// Cyrillic and other letters that look like Latin ones (accents and
// full-width letters are folded by NFKD)
const homoglyphs: { [char: string]: string } = {
	а: "a",
	е: "e",
	о: "o",
	і: "i",
	ӏ: "i",
	ı: "i",
	ѕ: "s",
	с: "c",
	р: "p",
	х: "x",
	у: "y",
	к: "k",
	м: "m",
	т: "t",
	ԁ: "d",
	ɡ: "g",
	ј: "j",
}

// One lowercase character for each character of the text (a code point), so
// that a match's position is also its position in the text. Anything that
// isn't a single UTF-16 unit (most emoji) becomes \0, which isn't a letter.
function fold(char: string) {
	const [base = char] = char.normalize("NFKD")
	const lower = base.toLowerCase()
	const folded = homoglyphs[lower] ?? lower
	return folded.length === 1 ? folded : "\0"
}

const inClass = (chars: string) => `[${chars.replace(/[\\\]^[-]/g, "\\$&")}]`

const punctuation = "[^\\p{L}\\p{N}\\s]*" // between the letters of "n.i.g.g.a"
const gap = "[^\\p{L}\\p{N}]+" // between those of "n i g g a"

// "nigger" -> [["n", 1], ["i", 1], ["g", 2], ["e", 1], ["r", 1]]
function runs(word: string) {
	const result: [string, number][] = []
	for (const letter of word) {
		const last = result.at(-1)
		if (last && last[0] === letter) last[1]++
		else result.push([letter, 1])
	}
	return result
}

function pattern(word: string) {
	const letters = runs(word).map(([letter, min]) => ({
		c: inClass(lookAlikes[letter] ?? letter),
		more: min - 1,
	}))
	// the letters together, each repeated, with punctuation between them
	const compact = letters
		.map(({ c, more }) => `${c}(?:${punctuation}${c}){${more},}`)
		.join(punctuation)
	// the letters spelled out: a gap (spaces too) before each one
	const spaced = letters
		.map(({ c, more }) => `${c}(?:(?:${gap})?${c}){${more},}`)
		.join(gap)
	return `${compact}|${spaced}`
}

// whole words only: no letter right before or after (digits may be, as in
// "nigga69")
const filter = new RegExp(
	`(?<!\\p{L})(?:${words.map(pattern).join("|")})(?!\\p{L})`,
	"gu"
)

/** The text with every filtered word replaced by #s. */
export function filterChat(text: string) {
	const chars = Array.from(text)
	const folded = chars.map(fold).join("")
	let changed = false
	for (const match of folded.matchAll(filter)) {
		for (let i = match.index; i < match.index + match[0].length; i++)
			chars[i] = "#"
		changed = true
	}
	return changed ? chars.join("") : text
}
