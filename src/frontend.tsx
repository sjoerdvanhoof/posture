/**
 * This file is the entry point for the React app, it sets up the root
 * element and renders the App component to the DOM.
 *
 * It is included in `src/index.html`.
 */

import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./index.css";

const elem = document.getElementById("root")!;
const app = <App />;

// https://bun.com/docs/bundler/hot-reloading#import-meta-hot-data
// import.meta.hot must be accessed directly; aliasing it to a variable
// makes Bun's HMR client throw "cannot be used indirectly" at runtime.
if (import.meta.hot) {
  (import.meta.hot.data.root ??= createRoot(elem)).render(app);
} else {
  createRoot(elem).render(app);
}
