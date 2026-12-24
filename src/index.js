import "./visuals/resourceHints.css";
import { createApp, h } from "vue";
import Game from "@/game";
import Events from "@/events";
import Profile from "modules/profile";
import DataLoader from "@/dataLoader";

import Main from "ui/main.vue";
import globalMixin from "@/globalMixin";
import ImportDialog from "ui/safeguards/importDialog.vue";
import { HALL } from "ui/safeguards/saveFile.js";
import { confirmImport, isImporting, openSaveFile } from "ui/safeguards/saveImport.js";

const copyJSON = data => JSON.parse(JSON.stringify(data));

if (__DIST) {
	console.log = function () {};
}

const vm = createApp({
	el: "#vueRoot",

	components: {
		Main,
	},
	data() {
		// hacky re-render force. used to rerender on game reload.
		return {
			active: Profile.active,
			renderKey: 1,
		};
	},
	created() {
		this.saveLink = null;
		this.game = Game;

		//this.tryAutoLogin();

		this.listen("save-file", this.saveFile, this);
		this.listen("hall-file", this.hallFile, this);

		this.listen("load-file", this.loadFile, this);
		this.listen("load", this.loadSave, this);
		this.listen("reset", this.reset, this);
		this.listen("resetHall", this.resetHall, this);

		this.listen("stat", this.doStat, this);

		this.listen("save-settings", Profile.saveSettings, Profile);

		this.listen("set-char", this.setChar, this);
		this.listen("dismiss-char", this.dismissChar, this);

		this.listen("save", this.manualSave, this);
		this.listen("autosave", this.save, this);

		this.listen("setting", this.onSetting, this);
		this.listen("logout", this.logout, this);
		this.listen("login-changed", this.onLoginChanged, this);
		//this.listen( 'try-register', this.tryRegister, this );

		/** @property {Promise} ready - first load of the game. */
		this.ready = DataLoader.requestData()
			.then(() => this.loadHall())
			.catch(err => this.onError(err));
		/** @property {?Promise} saving - last save. */
		this.saving = null;
	},
	methods: {
		onError(err) {
			console.error(err.message + "\n" + err.stack);
			this.dispatch("load-error", err.message);
		},

		onLoginChanged(loggedIn) {
			console.log("LOGGED IN: " + loggedIn);
			Profile.loggedIn = loggedIn;

			if (loggedIn) {
				this.loadHall("remote");
			}
		},

		logout() {
			Profile.logout();
		},

		tryLogin(uname, pw) {},

		loadHall(type = null) {
			//if ( forceClear ) this.reset();

			console.log("loading hall type: " + type);
			this.dispatch("pause");
			return Profile.loadHall(type).then(() => this.loadSave());
		},

		doStat(evt, val) {},

		/**
		 * Set current character.
		 */
		setChar(ind) {
			Profile.setActive(ind, this.game.state);
			this.loadSave();
		},

		dismissChar(ind) {
			Profile.dismiss(ind);
		},

		/**
		 * Load the save for the active wizard.
		 * @returns {Promise<boolean>} true if the game runs.
		 */
		async loadSave() {
			try {
				this.dispatch("pause");

				let data = await Profile.loadActive();
				return await this.setStateJSON(data);
			} catch (e) {
				console.error(e.message + "\n" + e.stack);
				return false;
			}
		},

		/**
		 * Game was revived from JSON.
		 * @param {Game} game
		 */
		gameLoaded(game) {
			if (!game) console.warn("gameloaded(): NULL");

			this.settingsLoaded(Profile.loadSettings());

			this.dispatch("game-loaded");

			console.log("Begin player id: " + game.state.pid);

			Profile.gameLoaded(game);

			this.dispatch("unpause");
		},

		/**
		 * Call on settings loaded.
		 * @param {*} vars
		 */
		settingsLoaded(vars) {
			if (!vars) return;

			this.onSetting("darkMode", vars.darkMode);
			this.onSetting("compactMode", vars.compactMode);
		},

		onSetting(setting, v) {
			if (setting === "darkMode") {
				if (v) {
					document.body.classList.remove("lightmode");
					document.body.classList.add("darkmode");
				} else {
					document.body.classList.remove("darkmode");
					document.body.classList.add("lightmode");
				}
			} else if (setting === "compactMode") {
				if (v) document.body.classList.add("compact");
				else document.body.classList.remove("compact");
			}
		},

		/**
		 *
		 * @param {*} e
		 * @returns {void}
		 */
		saveFile(e) {
			// event shouldnt be null but sometimes is.
			if (!e) return;
			try {
				e.preventDefault();
				let state = this.game.state;
				this.makeLink(state, state.player.name);
			} catch (ex) {
				console.error(ex.message + "\n" + ex.stack);
			}
		},

		/**
		 *
		 * @param {*} e
		 * @returns {void}
		 */
		async hallFile(e) {
			if (!e) return;

			try {
				e.preventDefault();

				await this.save(); // save game first.

				if (this.hallLink) URL.revokeObjectURL(this.hallLink);

				let data = await Profile.getHallSave();
				this.makeLink(data, "hall");
			} catch (ex) {
				console.error(ex.message + "\n" + ex.stack);
			}
		},

		/**
		 * Create URL link for data.
		 * @param {object} data
		 * @returns {DOMString}
		 */
		makeLink(data, saveName) {
			if (this.saveLink) URL.revokeObjectURL(this.saveLink);

			let json = JSON.stringify(data);
			let file = new Blob([json], { type: "text/json;charset=utf-8" });

			const a = document.createElement("a");
			//targ.type = 'text/json';
			a.download = a.title = saveName + ".json";

			this.saveLink = URL.createObjectURL(file);
			a.href = this.saveLink;
			a.click();
		},

		/**
		 * Show the contents of a save file. It is loaded only after the player confirms.
		 * @param {FileList|File[]} files
		 */
		loadFile(files) {
			openSaveFile(files?.[0]);
		},

		/**
		 * Load the file shown to the player.
		 */
		loadConfirmed() {
			return confirmImport({
				ready: () => this.ready,
				pause: () => this.dispatch("pause"),
				unpause: () => this.dispatch("unpause"),
				backup: this.copyProgress,
				load: (type, data) => (type === HALL ? this.setHallJSON(data) : this.setStateJSON(data)),
			});
		},

		/**
		 * Copy of the current progress in the form of a save file.
		 * @param {string} type - type of the file which is going to replace the progress.
		 * @returns {Promise<?object>} null if no game is running.
		 */
		async copyProgress(type) {
			// a save which has already started must not end after the file is loaded.
			await this.saving;
			if (!this.game.loaded) return null;

			const wizard = copyJSON(this.game.state);
			if (type !== HALL) return wizard;

			// other wizards are in the storage, the current one may be newer than its last save.
			const hall = copyJSON(await Profile.getHallSave());
			hall.chars = hall.chars.filter(c => c && c.pid !== wizard.pid);
			hall.chars.push(wizard);
			return hall;
		},

		/**
		 * Set JSON for complete hall-file with all associated wizards.
		 * @param {object} data
		 * @returns {Promise<boolean>} true if the game runs.
		 */
		async setHallJSON(data) {
			await Profile.setHallSave(data);
			return this.loadHall(); // load the hall data back. bit wasteful but organized.
		},

		/**
		 * Set wizard-state game data in the form of a json
		 * text string.
		 * @param {object} obj - raw game data.
		 * @returns {Promise<boolean>} true if the game runs.
		 */
		async setStateJSON(obj = null) {
			try {
				this.renderKey++;

				this.gameLoaded(await this.game.load(obj, Profile.getHallItems()));
				return true;
			} catch (err) {
				this.onError(err);
				return false;
			}
		},

		manualSave() {
			this.save();
		},

		save() {
			// the progress which is being replaced must not overwrite the loaded file.
			if (!this.game.loaded || isImporting()) return;
			return (this.saving = this.writeSave());
		},

		async writeSave() {
			const charsave = await Profile.saveActive(this.game.state);

			if (charsave) {
				await Profile.saveHall();
			} else {
				console.warn("ERR ON SAVE. NO SAVE.");
				alert(this.$tr("ERR ON SAVE. NO SAVE."));
			}
		},

		reset() {
			this.dispatch("pause");

			Profile.clearActive();
			this.setStateJSON(null);
		},
		async resetHall() {
			this.dispatch("pause");

			await Profile.clearAll();

			this.loadHall();
		},
	},
	render() {
		// the dialog stays while the game is rendered again.
		return [h(Main, { key: this.renderKey }), h(ImportDialog, { key: "import", onConfirm: this.loadConfirmed })];
	},
});

vm.mixin(globalMixin);
const app = vm;

app.mount("#vueRoot");
