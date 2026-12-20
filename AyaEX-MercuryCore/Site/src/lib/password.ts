export const passwordMinLength = 8
export const passwordMaxLength = 128

export function passwordError(password: unknown) {
	if (typeof password !== "string" || password.length < passwordMinLength)
		return `Use at least ${passwordMinLength} characters`
	if (password.length > passwordMaxLength)
		return `Use no more than ${passwordMaxLength} characters`
}
