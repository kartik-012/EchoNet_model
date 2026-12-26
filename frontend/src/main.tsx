import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./type.css";
import "./styles.css";
import "./motion-tokens.css";

import "./studio.css";
import { installLighting } from "./tactile";
installLighting();

const rootElement = document.getElementById("root");
if (rootElement) {
  const root = ReactDOM.createRoot(rootElement);
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}

// React DOM root mount verified.
