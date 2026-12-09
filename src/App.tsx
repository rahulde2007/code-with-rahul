import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation, Navigate, Link } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import KineticPreloader from './components/loader/KineticPreloader';
import ChatWidget from './components/chat/ChatWidget';
import SEO from './components/SEO';
import Navbar from './components/layout/Navbar';
import Hero from './components/Hero';
import Experience from './components/Experience';
import Projects from './components/Projects';
import Blog from './components/Blog';
import Footer from './components/layout/Footer';
import GitHubContributions from './components/GitHubContributions';
import Tools from './components/Tools';
import Bookshelf from './components/Bookshelf';
import Cta from './components/Cta';
import ScrollToTop from './components/common/ScrollToTop';
import PageTransition from './components/ui/PageTransition';
import CommandPalette from './components/CommandPalette';
import useUIStore from './store/useUIStore';
import useAppStore from './store/useAppStore';

const About = lazy(() => import('./pages/About'));
const BlogContent = lazy(() => import('./components/BlogContent'));
const BookThoughts = lazy(() => import('./components/BookThoughts'));
const BlogList = lazy(() => import('./pages/BlogList'));
const AllProjects = lazy(() => import('./pages/AllProjects'));
const ProjectDetail = lazy(() => import('./pages/ProjectDetail'));
const Contact = lazy(() => import('./pages/Contact'));
const Gears = lazy(() => import('./pages/Gears'));
const Extensions = lazy(() => import('./pages/Extensions'));
const Certificates = lazy(() => import('./pages/Certificates'));
const Photos = lazy(() => import('./pages/Photos'));
const Resume = lazy(() => import('./pages/Resume'));
const WorkExperience = lazy(() => import('./pages/WorkExperience'));
const BucketList = lazy(() => import('./pages/BucketList'));

const RouteFallback = () => (
  <div className="min-h-screen bg-background flex items-center justify-center">
    <div className="h-6 w-6 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-foreground" />
  </div>
);

const LazyPage = ({ children }: { children: React.ReactNode }) => (
  <PageTransition>
    <Suspense fallback={<RouteFallback />}>{children}</Suspense>
  </PageTransition>
);

const NotFound = () => (
  <div className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center px-6 text-center">
    <h1 className="text-3xl font-bold font-hanken mb-3">Page Not Found</h1>
    <p className="text-muted-foreground text-sm font-hanken mb-6">
      The page you are looking for does not exist.
    </p>
    <Link to="/" className="text-[#00DC82] hover:underline font-hanken text-sm">
      Back to Home
    </Link>
  </div>
);

const AnimatedRoutes = () => {
  const location = useLocation();

  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <Route
          path="/"
          element={
            <PageTransition>
              <Hero />
              <Experience />
              <Projects />
              <GitHubContributions />
              <Blog />
              <Tools />
              <Bookshelf />
              <Cta />
            </PageTransition>
          }
        />
        <Route path="/about" element={<LazyPage><About /></LazyPage>} />
        <Route path="/blog/:slug" element={<LazyPage><BlogContent /></LazyPage>} />
        <Route path="/thoughts/:slug" element={<LazyPage><BookThoughts /></LazyPage>} />
        <Route path="/blog" element={<LazyPage><BlogList /></LazyPage>} />
        <Route path="/all-posts" element={<Navigate to="/blog" replace />} />
        <Route path="/projects" element={<LazyPage><AllProjects /></LazyPage>} />
        <Route path="/projects/:slug" element={<LazyPage><ProjectDetail /></LazyPage>} />
        <Route path="/certificates" element={<LazyPage><Certificates /></LazyPage>} />
        <Route path="/photos" element={<LazyPage><Photos /></LazyPage>} />
        <Route path="/resume" element={<LazyPage><Resume /></LazyPage>} />
        <Route path="/experience" element={<LazyPage><WorkExperience /></LazyPage>} />
        <Route path="/contact" element={<LazyPage><Contact /></LazyPage>} />
        <Route path="/gears" element={<LazyPage><Gears /></LazyPage>} />
        <Route path="/extensions" element={<LazyPage><Extensions /></LazyPage>} />
        <Route path="/bucket-list" element={<LazyPage><BucketList /></LazyPage>} />
        <Route path="*" element={<PageTransition><NotFound /></PageTransition>} />
      </Routes>
    </AnimatePresence>
  );
};

const App = () => {
  const { isCommandPaletteOpen, setCommandPaletteOpen } = useUIStore();
  const { setActiveLink } = useAppStore();
  const [isLoaderVisible, setIsLoaderVisible] = useState(true);

  const handleLoaderDone = useCallback(() => {
    setIsLoaderVisible(false);
  }, []);

  useEffect(() => {
    if (!isLoaderVisible) return;

    const previousOverflow = document.body.style.overflow;
    document.body.classList.add('km-loading');
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.classList.remove('km-loading');
      document.body.style.overflow = previousOverflow;
    };
  }, [isLoaderVisible]);

  return (
    <Router>
      <ScrollToTop />
      <SEO />
      {isLoaderVisible && <KineticPreloader onDone={handleLoaderDone} />}
      <ChatWidget />
      <div className="min-h-screen bg-background text-foreground overflow-x-hidden relative">
        <Navbar />
        <AnimatedRoutes />
        <Footer />
        {/* Bottom blur overlay effect */}
        <div className="bottom-blur-overlay" />
        <CommandPalette
          isOpen={isCommandPaletteOpen}
          onClose={() => setCommandPaletteOpen(false)}
          onNavigate={setActiveLink}
        />
      </div>
    </Router>
  );
};

export default App;
