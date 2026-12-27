import { useEffect } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { I18nProvider } from "../i18n/I18nProvider";
import { Header } from "../components/Header";
import { HomePage } from "../pages/HomePage";
import { GamePage } from "../pages/GamePage";
import { NotFoundPage } from "../pages/NotFoundPage";
import { ensureSession } from "../services/api/session";

export function AppRoutes() {
  return (
    <>
      <Header />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/games/:slug" element={<GamePage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </>
  );
}

export function App() {
  // Create the anonymous session early; failures are non-fatal (retried when a session is needed).
  useEffect(() => {
    ensureSession().catch(() => undefined);
  }, []);

  return (
    <I18nProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </I18nProvider>
  );
}
