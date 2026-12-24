import { reactive, watch } from "vue";
import { RollOver, ItemOver, ItemOut, PinItem, TrackPointer } from "@/ui/popups/itemPopup.vue";

/**
 * Inspect mode: a press pins the description of what is under the pointer and never uses it.
 * Descriptions come from the same itemOver handlers as with a mouse, so nothing new is revealed.
 */
export const Inspect = reactive({ active: false });

/**
 * Elements which use key presses for text. A list takes them to find its options.
 */
export const TEXT_FIELDS =
	"textarea, select, [contenteditable], input:not([type=checkbox], [type=radio], [type=button], [type=range], [type=file])";

/**
 * Navigation and filters keep working while inspecting. Everything else is blocked,
 * including controls added later: a missing entry here only makes a control wait.
 */
const PASS = [
	"[data-inspect-pass]",
	"[role=tab]",
	".menu-items",
	".groupTitle",
	".titlebar",
	".schooltitle",
	".table-head",
	".gloss-item",
	".popup-close",
	".close-btn",
	"select",
	"textarea",
	"label",
	"a",
	"input:not([type=button], [type=submit])",
].join(", ");

const INTRO = "Choose anything on the screen to see its description. It will not be used. Close this card to return to the game.";
const NO_CARD = "There is no description for this button.";

const passes = elm => !elm?.closest || elm.closest(PASS) !== null;
const hasCard = () => RollOver.item != null || RollOver.text != null;

/**
 * Element the player pointed at. Disabled controls don't get presses of their own (see main.vue),
 * so they are searched for inside the element which got the press.
 */
export function pressedElement({ target, detail, clientX: x, clientY: y }) {
	// without a pointer there are no coordinates: the target is the focused element.
	if (!detail || !target.querySelectorAll) return target;
	for (const elm of target.querySelectorAll(":disabled")) {
		const r = elm.getBoundingClientRect();
		if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return elm;
	}
	return target;
}

/**
 * Pin the description of an element. The current card stays if the element has none.
 * @returns {boolean} true if there was something to show.
 */
export function pinElement(elm) {
	if (!elm?.dispatchEvent) return false;
	const old = { ...RollOver };
	ItemOut();
	elm.dispatchEvent(new Event("mouseenter"));
	// only the bar of a vital has a description, its name is part of the same row.
	if (!hasCard()) elm.closest?.(".statbar")?.querySelector(".barspan > *")?.dispatchEvent(new Event("mouseenter"));
	if (PinItem()) return true;

	Object.assign(RollOver, old);
	return false;
}

function pinText(elm, text) {
	ItemOut();
	ItemOver({ currentTarget: elm }, text);
	PinItem();
}

/** A window which waits for an answer keeps the screen, the mode can't start above it. */
export function startInspect(button) {
	if (button.ownerDocument?.querySelector("[aria-modal=true]")) return;
	Inspect.active = true;
	pinText(button, INTRO);
}

/** Close the card and return to normal clicks. */
export function stopInspect() {
	Inspect.active = false;
	ItemOut();
}

/**
 * Listen on the window, before any handler of the page.
 * @param {() => ?HTMLElement} getButton - the "?" button, null while there is no game.
 * @returns {() => void} removes the listeners.
 */
export function listenInspect(getButton, root = window) {
	// the press was blocked, so its release and click must be blocked too, even if the mode ended in between.
	// A press which started before the mode keeps its release: hold-to-repeat buttons stop on it.
	let held = false;

	const press = e => {
		held = Inspect.active && !passes(e.target);
		if (held) e.stopImmediatePropagation();
	};
	const release = e => {
		if (held) e.stopImmediatePropagation();
	};
	const click = e => {
		const wasHeld = held && e.detail > 0;
		held = false;
		const inspecting = Inspect.active && !passes(e.target);
		if (!wasHeld && !inspecting) return;

		e.preventDefault();
		e.stopImmediatePropagation();
		if (!inspecting) return;

		const elm = pressedElement(e);
		if (!pinElement(elm) && elm.closest("button, input")) pinText(elm, NO_CARD);
	};
	const key = e => {
		if (e.key === "Escape") {
			if (!Inspect.active && !RollOver.pinned) return;
			stopInspect();
			e.preventDefault();
			e.stopImmediatePropagation();
			return;
		}
		if (e.code !== "KeyI" || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
		if (e.target?.closest?.(TEXT_FIELDS)) return;
		const button = getButton();
		if (!button) return;

		if (RollOver.pinned) stopInspect();
		else if (!PinItem() && !pinElement(e.target)) startInspect(button);
	};

	const events = {
		pointerover: TrackPointer,
		pointerdown: press,
		mousedown: press,
		pointerup: release,
		mouseup: release,
		click,
		keydown: key,
	};
	for (const p in events) root.addEventListener(p, events[p], true);
	// a window which opens closes the card itself. The mode must not outlive the card.
	const unwatch = watch(
		() => RollOver.pinned,
		pinned => {
			if (!pinned) Inspect.active = false;
		},
	);
	return () => {
		unwatch();
		for (const p in events) root.removeEventListener(p, events[p], true);
		stopInspect();
	};
}
