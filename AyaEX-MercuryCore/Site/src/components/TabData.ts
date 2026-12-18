/**
 * Creates an object to provide data to the TabNav and Tab components.
 * @param url The current URL, usually obtained by `data.url`
 * @param tabs An array of tab names
 * @param icons An array of icon classes, corresponding to the tabs
 * @param name The name of the query parameter to use for the tab
 * @returns An object to provide data to the TabNav and Tab components
 * @example
 * let tabData = TabData(url, ["tab1", "tab2"], ["fa-user", "fa-gem"])
 */
export default (
	url: string,
	tabs: string[],
	icons?: string[],
	name = "tab"
) => {
	// a link to a tab that's gone (like the catalog's old Gear tab) opens the first
	const requested = new URL(url).searchParams.get(name || "tab")
	return {
		name,
		tabs,
		currentTab: requested && tabs.includes(requested) ? requested : tabs[0],
		url,
		icons,
		num: 0,
	}
}
