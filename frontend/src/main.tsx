import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Toaster } from "sonner";
import App from "./App";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
      <Toaster
        theme="dark"
        position="top-center"
        toastOptions={{
          style: {
            background: "rgba(17,22,42,0.9)",
            border: "1px solid rgba(255,255,255,0.08)",
            color: "#E6E9F2",
            backdropFilter: "blur(12px)",
          },
        }}
      />
    </BrowserRouter>
  </React.StrictMode>
);
