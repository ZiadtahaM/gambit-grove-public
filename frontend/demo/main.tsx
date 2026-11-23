import { createRoot } from "react-dom/client";
import { SettingsProvider } from "../src/lib/settings";
import Demo from "../src/demo/Demo";
import "./demo.css";

createRoot(document.getElementById("root")!).render(<SettingsProvider demo><Demo /></SettingsProvider>);
