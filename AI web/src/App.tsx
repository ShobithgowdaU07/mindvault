import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { AppProvider } from './store/AppContext';
import { Sidebar } from './components/Sidebar';
import { ToastContainer } from './components/Toast';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoadingSkeleton } from './components/LoadingSkeleton';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const Upload = lazy(() => import('./pages/Upload'));
const History = lazy(() => import('./pages/History'));
const DocumentLibrary = lazy(() => import('./pages/DocumentLibrary'));
const DocumentViewer = lazy(() => import('./pages/DocumentViewer'));
const KnowledgeGraphPage = lazy(() => import('./pages/KnowledgeGraphPage'));
const KnowledgeBaseExplorer = lazy(() => import('./pages/KnowledgeBaseExplorer'));
const QAChat = lazy(() => import('./pages/QAChat'));
const InferenceVisualizer = lazy(() => import('./pages/InferenceVisualizer'));
const Analytics = lazy(() => import('./pages/Analytics'));
const Settings = lazy(() => import('./pages/Settings'));
const Methodology = lazy(() => import('./pages/Methodology'));

function PageFallback() {
  return (
    <div className="mx-auto max-w-6xl p-6">
      <LoadingSkeleton rows={5} variant="stats" />
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AppProvider>
        <BrowserRouter>
          <div className="kv-app-shell min-h-screen bg-[#080B14] text-[#F5F7FF]">
            <Sidebar />
            <div className="lg:pl-72">
              <ErrorBoundary>
                <Suspense fallback={<PageFallback />}>
                  <Routes>
                    <Route path="/" element={<Dashboard />} />
                    <Route path="/upload" element={<Upload />} />
                    <Route path="/history" element={<History />} />
                    <Route path="/documents" element={<DocumentLibrary />} />
                    <Route path="/viewer" element={<DocumentViewer />} />
                    <Route path="/viewer/:id" element={<DocumentViewer />} />
                    <Route path="/graph" element={<KnowledgeGraphPage />} />
                    <Route path="/kb" element={<KnowledgeBaseExplorer />} />
                    <Route path="/qa" element={<QAChat />} />
                    <Route path="/inference" element={<InferenceVisualizer />} />
                    <Route path="/reasoning" element={<InferenceVisualizer />} />
                    <Route path="/analytics" element={<Analytics />} />
                    <Route path="/settings" element={<Settings />} />
                    <Route path="/methodology" element={<Methodology />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Suspense>
              </ErrorBoundary>
            </div>
            <ToastContainer />
          </div>
        </BrowserRouter>
      </AppProvider>
    </MotionConfig>
  );
}
