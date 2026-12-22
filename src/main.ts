import { createApp } from "vue";
import { createPinia } from "pinia";
import App from "./App.vue";
import router from "./router";
import "@fontsource-variable/inter";
import "@fontsource-variable/geist-mono";
import "./style.css";
import "./commerce-management.css";
import "./workspace.css";
import "./shell.css";

const app = createApp(App);
app.use(createPinia());
app.use(router);
app.mount("#app");
