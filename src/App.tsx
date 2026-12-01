import React from "react";
import { BrowserRouter as Router } from "react-router-dom";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { Analytics } from "@vercel/analytics/react";
// Comment out the HelmetProvider since we're not using it
// import { HelmetProvider } from 'react-helmet-async';
import "./App.css";

import { ThemeProvider } from "./design-system/context/ThemeContext";
import { TranslationProvider } from "./context/TranslationContext";
import Header from "./layout/Header";
import { AppRoutes } from "./app/routes";
import Footer from "./layout/Footer";
import AnalyticsBridge from "./pages/_app";
import { isPrivateRoute } from "./lib/privateRoutes";

const dropPrivate = <T extends { url: string }>(event: T): T | null =>
  isPrivateRoute(new URL(event.url).pathname) ? null : event;

function App() {
  return (
    // Remove HelmetProvider
    // <HelmetProvider>
    <ThemeProvider>
      <TranslationProvider>
        <Router>
          <AnalyticsBridge />
          <div className="app-ambient-bg flex flex-col min-h-screen">
            <Header />
            <main className="flex-grow">
              <AppRoutes />
            </main>
            <Footer />
          </div>
          <SpeedInsights beforeSend={dropPrivate} />
          <Analytics beforeSend={dropPrivate} />
        </Router>
      </TranslationProvider>
    </ThemeProvider>
    // </HelmetProvider>
  );
}

export default App;
