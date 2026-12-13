import React from "react";
import { createRoot } from "react-dom/client";
import "@patternfly/patternfly/patternfly.css";
import "./app.scss";
import { initCockpitTheme } from "./lib/theme";
import { App } from "./app";

initCockpitTheme();

const container = document.getElementById("app");
if (container) {
    const root = createRoot(container);
    root.render(<App />);
}
