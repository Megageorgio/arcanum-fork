
export default {
    computed: {
        blaze() { return this.state.getData("blaze"); },
        scorch() { return this.state.getData("scorch"); },
        inferno() { return this.state.getData("inferno"); },
        getStyle() {
            let style = "";
            if (!this.blaze.locked) {
                let ratio = this.blaze.value / this.blaze.max / 4;
                if (ratio > 0.01)
                    style += `, linear-gradient(transparent, rgba(255,153,85,${ratio}))`;
            }

            if (!this.scorch.locked) {
                let ratio = this.scorch.value / this.scorch.max / 4;
                if (ratio > 0.01)
                    style += `, linear-gradient(120deg, transparent, rgba(255,102,102,${ratio}))`;
            }


            if (!this.inferno.locked) {
                let ratio = this.inferno.value / this.inferno.max / 4;
                if (ratio > 0.01)
                    style += `, linear-gradient(240deg, transparent, rgba(255,17,68,${ratio}))`;
            }

            return style != "" ? "background: " + style.slice(2) : "";
        }
    }
}