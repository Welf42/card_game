import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./app/App.tsx";

// StrictMode is intentionally not used — it double-invokes effects, which was noisy
// for the socket connection lifecycle. Re-enable when that's made idempotent.

//  TODO: currently the viewport on mobile is not working as it should - need to fix how i implement the background
createRoot(document.getElementById("root")!).render(<App />);
