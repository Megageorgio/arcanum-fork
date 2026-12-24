const PADDING = 20;
/**
 * Smallest distance between a popup and the edge of the screen.
 */
const EDGE = 4;

/**
 *
 * @param {*} elm
 * @param {DOMRect} targRect
 */
const getTop = (elm, targRect) => {
	const y = targRect.top - 40;

	return y < PADDING
		? PADDING
		: y + elm.offsetHeight > window.innerHeight - PADDING
			? Math.max(EDGE, window.innerHeight - PADDING - elm.offsetHeight)
			: y;
};

/**
 * Vertical position for an element that can't be placed at the side of its target:
 * below or above it, or wherever it fits.
 * @param {HTMLElement} elm
 * @param {DOMRect} targRect
 */
const getTopBeside = (elm, targRect) => {
	const last = window.innerHeight - EDGE - elm.offsetHeight;
	const below = targRect.bottom + EDGE;
	if (below >= EDGE && below <= last) return below;
	const above = targRect.top - EDGE - elm.offsetHeight;
	return above >= EDGE && above <= last ? above : getTop(elm, targRect);
};

export const centerX = elm => {
	elm.style.left = (window.innerWidth - elm.offsetWidth) / 2 + "px";
};

export const centerXY = (elm, pctY) => {
	const style = elm.style;
	style.left = (window.innerWidth - elm.offsetWidth) / 2 + "px";
	style.top = (pctY || 0.5) * (window.innerHeight - elm.offsetHeight) + "px";
};

/**
 *
 * @param {HTMLElement} elm - element being positioned
 * @param {HTMLElement} target - target being rolled over.
 * @param {number} [pad=32] - padding distance between element and popup.
 */
export const positionAt = (elm, target, pad = 32) => {
	const style = elm.style;
	const rect = target.getBoundingClientRect();
	//let myBox = this.$el.getBoundingClientRect();

	const width = elm.offsetWidth;
	const right = rect.left + target.offsetWidth + pad;
	const left = rect.left - width - pad;
	const wanted = rect.left < window.innerWidth / 2 ? right : left;
	// never leave the screen, even when neither side of the target is wide enough.
	const x = Math.max(EDGE, Math.min(wanted, window.innerWidth - width - EDGE));

	style.left = x + "px";
	style.top = (x === wanted ? getTop(elm, rect) : getTopBeside(elm, rect)) + "px";
};

export const getChild = targ => {
	/**
	 * Give priority to buttons so popup wont be on click.
	 */
	if (targ.children) {
		let c = targ.children[0];

		for (let t of targ.children) {
		}
	}

	return targ;
};
