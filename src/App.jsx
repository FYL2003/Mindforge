import React, { lazy, Suspense } from 'react';
import { ThemeProvider } from 'next-themes';
import { Toaster } from '@/components/ui/sonner';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClientInstance } from '@/lib/query-client';
import { BrowserRouter as Router, Route, Routes } from 'react-router-dom';
import PageNotFound from '@/lib/PageNotFound';
import ScrollToTop from '@/components/ScrollToTop';
import Layout from '@/components/Layout';

// Lazy-load pages so heavy deps (e.g. Recharts on Progress) stay out of the
// initial bundle and only load when their route is visited.
const Dashboard = lazy(() => import('@/pages/Dashboard'));
const Decks = lazy(() => import('@/pages/Decks'));
const NewDeck = lazy(() => import('@/pages/NewDeck'));
const DeckDetail = lazy(() => import('@/pages/DeckDetail'));
const Study = lazy(() => import('@/pages/Study'));
const Progress = lazy(() => import('@/pages/Progress'));
const DataMigration = lazy(() => import('@/pages/DataMigration'));

function RouteFallback() {
  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" />
    </div>
  );
}

function App() {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <ScrollToTop />
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route element={<Layout />}>
                <Route path="/" element={<Dashboard />} />
                <Route path="/decks" element={<Decks />} />
                <Route path="/decks/new" element={<NewDeck />} />
                <Route path="/decks/:id" element={<DeckDetail />} />
                <Route path="/study" element={<Study />} />
                <Route path="/progress" element={<Progress />} />
                {/* Import/Export — backup and restore data */}
                <Route path="/migrate" element={<DataMigration />} />
              </Route>
              <Route path="*" element={<PageNotFound />} />
            </Routes>
          </Suspense>
        </Router>
        <Toaster />
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export default App;
