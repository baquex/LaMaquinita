import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/press-start-2p";
import "./styles/main.css";
import { App } from "./app/App";
import { API_BASE } from "./services/api/config";
import { startPresenceHeartbeat } from "./services/presence";

startPresenceHeartbeat(API_BASE);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
