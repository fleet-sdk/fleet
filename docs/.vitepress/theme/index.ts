import type { Theme } from "vitepress";
import DefaultTheme from "vitepress/theme";
import PackageLayers from "./components/PackageLayers.vue";
import TransactionFlow from "./components/TransactionFlow.vue";

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component("PackageLayers", PackageLayers);
    app.component("TransactionFlow", TransactionFlow);
  }
} satisfies Theme;
