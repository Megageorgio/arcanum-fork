import { StrMod } from "@/modules/parsing";
import { IOV } from "@/util/util";
import Mod from "@/values/mods/mod";

export default function ModTests() {
	let mod1, mod2;

	// Base Mod Tests
	mod1 = StrMod("10+10%", "test");
	console.assert(mod1 instanceof Mod, "Mod Creation: FAILED");

	// 1 - Tests for False setCount value
	// 1.1 - If neither count nor source are set
	mod1._count = undefined;
	mod1._source = undefined;
	mod2 = mod1.instantiate({ setCount: IOV.setCount.FALSE });
	console.assert(mod2.count == mod1.count, "Mod Instantiation: Value - 1.1: FAILED. Unexpected inequality.");
	console.assert(mod2.count == null, "Mod Instantiation: Value - 1.1: FAILED. Value doesn't match expected.");

	// 1.2 - If source is set, but not count
	mod1._count = undefined;
	mod1._source = 2;
	mod2 = mod1.instantiate({ setCount: IOV.setCount.FALSE });
	console.assert(mod2.count != mod1.count, "Mod Instantiation: Value - 1.2: FAILED. Unexpected equality.");
	console.assert(mod2.count == null, "Mod Instantiation: Value - 1.2: FAILED. Value doesn't match expected.");

	// 1.3 - If count is set, but not source
	mod1._count = 1;
	mod1._source = undefined;
	mod2 = mod1.instantiate({ setCount: IOV.setCount.FALSE });
	console.assert(mod2.count != mod1.count, "Mod Instantiation: Value - 1.3: FAILED. Unexpected equality.");
	console.assert(mod2.count == null, "Mod Instantiation: Value - 1.3: FAILED. Value doesn't match expected.");

	// 2 - Tests for Exists setCount value
	// 2.1 - If neither count nor source are set
	mod1._count = undefined;
	mod1._source = undefined;
	mod2 = mod1.instantiate({ setCount: IOV.setCount.EXISTS });
	console.assert(mod2.count == mod1.count, "Mod Instantiation: Value - 2.1: FAILED. Unexpected inequality.");
	console.assert(mod2.count == null, "Mod Instantiation: Value - 2.1: FAILED. Value doesn't match expected.");

	// 2.2 - If source is set, but not count
	mod1._count = undefined;
	mod1._source = 2;
	mod2 = mod1.instantiate({ setCount: IOV.setCount.EXISTS });
	console.assert(mod2.count != mod1.count, "Mod Instantiation: Value - 2.2: FAILED. Unexpected equality.");
	console.assert(mod2.count == null, "Mod Instantiation: Value - 2.2: FAILED. Value doesn't match expected.");

	// 2.3 - If count is set, but not source
	mod1._count = 1;
	mod1._source = undefined;
	mod2 = mod1.instantiate({ setCount: IOV.setCount.EXISTS });
	console.assert(mod2.count === mod1.count, "Mod Instantiation: Value - 2.3: FAILED. Unexpected inequality.");
	console.assert(mod2.count === 1, "Mod Instantiation: Value - 2.3: FAILED. Value doesn't match expected.");

	// 2.4 - If both count and source are set
	mod1._count = 1;
	mod1._source = 2;
	mod2 = mod1.instantiate({ setCount: IOV.setCount.EXISTS });
	console.assert(mod2.count === mod1.count, "Mod Instantiation: Value - 2.4: FAILED. Unexpected inequality.");
	console.assert(
		mod2.count === 1,
		"Mod Instantiation: Value - 2.4: FAILED. Instance's value doesn't match expected.",
	);

	// 2.5 - Edge case - If count is set to 0
	mod1._count = 0;
	mod1._source = undefined;
	mod2 = mod1.instantiate({ setCount: IOV.setCount.EXISTS });
	console.assert(mod2.count === mod1.count, "Mod Instantiation: Value - 2.5: FAILED. Unexpected equality.");
	console.assert(mod2.count === 0, "Mod Instantiation: Value - 2.5: FAILED. Value doesn't match expected.");

	// 3 - Tests for True setCount value
	// 3.1 - If neither count nor source are set
	mod1._count = undefined;
	mod1._source = undefined;
	mod2 = mod1.instantiate({ setCount: IOV.setCount.TRUE });
	console.assert(mod2.count != mod1.count, "Mod Instantiation: Value - 3.1: FAILED. Unexpected equality.");
	console.assert(
		mod2.count === 0,
		"Mod Instantiation: Value - 3.1: FAILED. Instance's value doesn't match expected.",
	);

	// 3.2 - If source is set, but not count
	mod1._count = undefined;
	mod1._source = 2;
	mod2 = mod1.instantiate({ setCount: IOV.setCount.TRUE });
	console.assert(mod2.count === mod1.count, "Mod Instantiation: Value - 3.2: FAILED. Unexpected inequality.");
	console.assert(
		mod2.count === 2,
		"Mod Instantiation: Value - 3.2: FAILED. Instance's value doesn't match expected.",
	);

	// 3.3 - If count is set, but not source
	mod1._count = 1;
	mod1._source = undefined;
	mod2 = mod1.instantiate({ setCount: IOV.setCount.TRUE });
	console.assert(mod2.count === mod1.count, "Mod Instantiation: Value - 3.3: FAILED. Unexpected inequality.");
	console.assert(
		mod2.count === 1,
		"Mod Instantiation: Value - 3.3: FAILED. Instance's value doesn't match expected.",
	);

	// 3.4 - If both count and source are set
	mod1._count = 1;
	mod1._source = 2;
	mod2 = mod1.instantiate({ setCount: IOV.setCount.TRUE });
	console.assert(mod2.count === mod1.count, "Mod Instantiation: Value - 3.4: FAILED. Unexpected inequality.");
	console.assert(
		mod2.count === 1,
		"Mod Instantiation: Value - 3.4: FAILED. Instance's value doesn't match expected.",
	);
}
