import { useState, useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { ChevronLeft, ChevronRight, Download, Minus, Plus } from 'lucide-react';
import ScrollReveal from '../components/ui/ScrollReveal';
import { SectionButton } from '../components/ui/SectionButton';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const GOOGLE_DRIVE_FILE_ID = '1-_oTUMZuCiR203pV-hAcWzXeC4WCUpIL';
const RESUME_PDF_URL = '/assets/Rahul-De-Resume.pdf';
const RESUME_DOWNLOAD_FILENAME = 'Rahul-De-Resume.pdf';
const GOOGLE_DRIVE_EMBED_URL = `https://drive.google.com/file/d/${GOOGLE_DRIVE_FILE_ID}/preview`;

const MIN_ZOOM = 50;
const MAX_ZOOM = 200;
const ZOOM_STEP = 10;

// High-DPI rendering bounds: keep text sharp on 1x, fractional-DPR, and small mobile viewports
// without exceeding safe GPU canvas texture limits.
const MIN_RENDER_PIXEL_WIDTH = 1440;
const MAX_SUPERSAMPLE_RATIO = 4;
const MAX_CANVAS_DIMENSION = 3840;

let cachedPdfUrl: string | null = null;
let cachedPdfPromise: Promise<PDFDocumentProxy> | null = null;

function getResumeDocument(url: string): Promise<PDFDocumentProxy> {
  if (cachedPdfPromise && cachedPdfUrl === url) {
    return cachedPdfPromise;
  }

  const loadingTask = pdfjsLib.getDocument({
    url,
    disableRange: false,
    disableStream: false,
    disableAutoFetch: true,
    rangeChunkSize: 65536,
  });

  cachedPdfUrl = url;
  cachedPdfPromise = loadingTask.promise.catch((error) => {
    if (cachedPdfUrl === url) {
      cachedPdfUrl = null;
      cachedPdfPromise = null;
    }
    throw error;
  });

  return cachedPdfPromise;
}

function isRenderCancelled(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === 'RenderingCancelledException' || error.name === 'AbortException')
  );
}

const Resume = () => {
  const [showFallback, setShowFallback] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [isPageRendering, setIsPageRendering] = useState(false);
  const [numPages, setNumPages] = useState<number>(1);
  const [pageNumber, setPageNumber] = useState<number>(1);
  const [zoom, setZoom] = useState<number>(100);
  const [basePageWidth, setBasePageWidth] = useState<number>(0);
  const [devicePixelRatio, setDevicePixelRatio] = useState<number>(() =>
    typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
  );
  const [pdfDocument, setPdfDocument] = useState<PDFDocumentProxy | null>(null);

  const viewerViewportRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);
  const activePageRef = useRef<PDFPageProxy | null>(null);
  const hasRenderedOnceRef = useRef(false);

  // Measure available viewport width before paint and update only when floored width changes
  useLayoutEffect(() => {
    const viewportEl = viewerViewportRef.current;
    if (!viewportEl) return;

    const updateWidth = () => {
      const el = viewerViewportRef.current;
      if (!el) return;
      const styles = window.getComputedStyle(el);
      const horizontalPadding =
        parseFloat(styles.paddingLeft || '0') + parseFloat(styles.paddingRight || '0');
      const availableWidth = Math.max(
        200,
        Math.floor(el.getBoundingClientRect().width - horizontalPadding),
      );
      setBasePageWidth((prev) => (prev === availableWidth ? prev : availableWidth));
    };

    updateWidth();

    const resizeObserver = new ResizeObserver(updateWidth);
    resizeObserver.observe(viewportEl);

    return () => {
      resizeObserver.disconnect();
    };
  }, []);

  // Track devicePixelRatio changes (e.g., moving window across monitors or browser zoom)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    let mediaQueryList: MediaQueryList | null = null;
    const handleDprChange = () => {
      const nextDpr = window.devicePixelRatio || 1;
      setDevicePixelRatio((prev) => (prev === nextDpr ? prev : nextDpr));
    };

    const bindDprListener = () => {
      mediaQueryList?.removeEventListener('change', onChange);
      mediaQueryList = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
      mediaQueryList.addEventListener('change', onChange);
    };

    const onChange = () => {
      handleDprChange();
      bindDprListener();
    };

    bindDprListener();
    window.addEventListener('resize', handleDprChange);

    return () => {
      mediaQueryList?.removeEventListener('change', onChange);
      window.removeEventListener('resize', handleDprChange);
    };
  }, []);

  // Load (or reuse cached) PDF document once
  useEffect(() => {
    let isMounted = true;

    getResumeDocument(RESUME_PDF_URL)
      .then((doc) => {
        if (!isMounted) return;
        setPdfDocument(doc);
        setNumPages(doc.numPages);
        setPageNumber((prev) => Math.min(Math.max(1, prev), doc.numPages));
      })
      .catch((error) => {
        if (!isMounted) return;
        console.error('Failed to load resume PDF:', error);
        setShowFallback(true);
        setIsLoaded(true);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Render only the active page at high DPI; lazily fetch additional pages only when viewed
  useEffect(() => {
    if (!pdfDocument || basePageWidth <= 0 || showFallback) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    let isCancelled = false;

    const renderActivePage = async () => {
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
        renderTaskRef.current = null;
      }

      if (hasRenderedOnceRef.current) {
        setIsPageRendering(true);
      }

      try {
        const page = await pdfDocument.getPage(pageNumber);
        if (isCancelled) return;

        if (activePageRef.current && activePageRef.current !== page) {
          activePageRef.current.cleanup();
        }
        activePageRef.current = page;

        const unscaledViewport = page.getViewport({ scale: 1 });
        const targetCssWidth = Math.max(1, Math.round((basePageWidth * zoom) / 100));
        const cssScale = targetCssWidth / unscaledViewport.width;
        const cssViewport = page.getViewport({ scale: cssScale });
        const targetCssHeight = Math.max(1, cssViewport.height);

        const desiredScale = Math.max(
          devicePixelRatio,
          2,
          MIN_RENDER_PIXEL_WIDTH / targetCssWidth,
        );
        const outputScale = Math.min(
          desiredScale,
          MAX_SUPERSAMPLE_RATIO,
          MAX_CANVAS_DIMENSION / targetCssWidth,
          MAX_CANVAS_DIMENSION / targetCssHeight,
        );

        const renderViewport = page.getViewport({ scale: cssScale * outputScale });
        const pixelWidth = Math.max(1, Math.round(renderViewport.width));
        const pixelHeight = Math.max(1, Math.round(renderViewport.height));

        const context = canvas.getContext('2d', { alpha: false });
        if (!context || isCancelled) return;

        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
        canvas.style.width = `${targetCssWidth}px`;
        canvas.style.height = `${targetCssHeight}px`;

        const renderTask = page.render({
          canvas,
          canvasContext: context,
          viewport: renderViewport,
          background: '#ffffff',
        });

        renderTaskRef.current = renderTask;
        await renderTask.promise;

        if (isCancelled) return;

        renderTaskRef.current = null;
        hasRenderedOnceRef.current = true;
        setIsPageRendering(false);
        setIsLoaded(true);
      } catch (error) {
        if (isCancelled || isRenderCancelled(error)) return;
        console.error('Failed to render resume page:', error);
        setIsPageRendering(false);
        setShowFallback(true);
        setIsLoaded(true);
      }
    };

    renderActivePage();

    return () => {
      isCancelled = true;
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
        renderTaskRef.current = null;
      }
    };
  }, [pdfDocument, pageNumber, basePageWidth, zoom, devicePixelRatio, showFallback]);

  // Release canvas backing memory and page resources on unmount
  useEffect(() => {
    const canvas = canvasRef.current;
    return () => {
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
        renderTaskRef.current = null;
      }
      if (activePageRef.current) {
        activePageRef.current.cleanup();
        activePageRef.current = null;
      }
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
    };
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoom((prev) => Math.max(MIN_ZOOM, prev - ZOOM_STEP));
  }, []);

  const handleZoomIn = useCallback(() => {
    setZoom((prev) => Math.min(MAX_ZOOM, prev + ZOOM_STEP));
  }, []);

  const handleResetZoom = useCallback(() => {
    setZoom(100);
  }, []);

  const handlePrevPage = useCallback(() => {
    setPageNumber((prev) => Math.max(1, prev - 1));
  }, []);

  const handleNextPage = useCallback(() => {
    setPageNumber((prev) => Math.min(numPages, prev + 1));
  }, [numPages]);

  const handleDownload = useCallback(() => {
    const link = document.createElement('a');
    link.href = RESUME_PDF_URL;
    link.download = RESUME_DOWNLOAD_FILENAME;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, []);

  return (
    <div className="min-h-screen bg-background pt-20 md:pt-28 pb-24 md:pb-16">
      <div className="max-w-[690px] mx-auto w-full px-6">
        {/* Header */}
        <ScrollReveal>
          <div className="text-left mb-10 md:mb-12">
            <h4 className="text-3xl md:text-4xl font-bold font-outfit mb-3 text-foreground">
              Resume
            </h4>
            <p className="text-muted-foreground mt-2 font-poppins text-sm md:text-base">
              My professional resume and experience overview.
            </p>
          </div>
        </ScrollReveal>

        {/* Resume Viewer */}
        <div className="w-full flex justify-center">
          <div className="relative w-full rounded-xl border border-border bg-[#111113] shadow-2xl overflow-hidden">
            {showFallback ? (
              <iframe
                src={GOOGLE_DRIVE_EMBED_URL}
                className="w-full h-[65vh] sm:h-[80vh] border-0 bg-[#111113]"
                title="Resume Viewer"
                allowFullScreen
              />
            ) : (
              <>
                {/* Loading Overlay */}
                {!isLoaded && (
                  <div className="absolute inset-0 z-10 bg-[#111113]/90 backdrop-blur-sm flex items-center justify-center">
                    <div className="text-center">
                      <div className="animate-spin rounded-full h-9 w-9 border-2 border-zinc-600 border-t-white mx-auto mb-3" />
                      <p className="text-zinc-300 text-sm font-medium">Loading resume...</p>
                    </div>
                  </div>
                )}

                {/* Dark Scrollable Viewer Viewport */}
                <div
                  ref={viewerViewportRef}
                  className="w-full overflow-auto px-3 pt-4 pb-16 sm:px-6 sm:pt-6 sm:pb-20 min-h-[260px] sm:min-h-[420px] max-h-[75vh] flex flex-col"
                >
                  <div className="my-auto min-w-full w-fit flex justify-center">
                    <div className="relative bg-white rounded-md shadow-[0_12px_36px_rgba(0,0,0,0.55)] overflow-hidden">
                      <canvas
                        ref={canvasRef}
                        aria-label={`Resume page ${pageNumber} of ${numPages}`}
                        className={`block select-none transition-opacity duration-200 ease-out ${
                          isLoaded ? 'opacity-100' : 'opacity-0'
                        }`}
                      />
                      {isPageRendering && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute top-2 right-2 h-4 w-4 rounded-full border-2 border-neutral-400 border-t-neutral-800 animate-spin"
                        />
                      )}
                    </div>
                  </div>
                </div>

                {/* Custom Floating Bottom Toolbar */}
                <div
                  role="toolbar"
                  aria-label="Resume viewer controls"
                  className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1 sm:gap-1.5 px-2.5 py-1.5 sm:px-3.5 sm:py-1.5 rounded-full bg-neutral-900/90 backdrop-blur-md border border-white/15 shadow-[0_8px_30px_rgba(0,0,0,0.5)] text-zinc-200 max-w-[calc(100%-16px)] select-none"
                >
                  <button
                    type="button"
                    onClick={handlePrevPage}
                    disabled={pageNumber <= 1 || !isLoaded}
                    aria-label="Previous page"
                    title="Previous page"
                    className="p-1 sm:p-1.5 rounded-full hover:bg-white/10 active:scale-95 disabled:opacity-35 disabled:pointer-events-none transition-all cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </button>

                  <span
                    aria-live="polite"
                    className="text-[11px] sm:text-xs font-medium font-hanken tabular-nums whitespace-nowrap px-1 text-zinc-200"
                  >
                    Page {pageNumber} / {numPages}
                  </span>

                  <button
                    type="button"
                    onClick={handleNextPage}
                    disabled={pageNumber >= numPages || !isLoaded}
                    aria-label="Next page"
                    title="Next page"
                    className="p-1 sm:p-1.5 rounded-full hover:bg-white/10 active:scale-95 disabled:opacity-35 disabled:pointer-events-none transition-all cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </button>

                  <div className="w-px h-4 bg-white/15 mx-0.5 shrink-0" aria-hidden="true" />

                  <button
                    type="button"
                    onClick={handleZoomOut}
                    disabled={zoom <= MIN_ZOOM || !isLoaded}
                    aria-label="Zoom out"
                    title="Zoom out"
                    className="p-1 sm:p-1.5 rounded-full hover:bg-white/10 active:scale-95 disabled:opacity-35 disabled:pointer-events-none transition-all cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={handleResetZoom}
                    disabled={!isLoaded}
                    aria-label={`Zoom level ${zoom}%, click to reset`}
                    title="Reset zoom (100%)"
                    className="px-1.5 py-0.5 rounded-full hover:bg-white/10 text-[11px] sm:text-xs font-medium font-hanken tabular-nums whitespace-nowrap text-zinc-200 transition-colors cursor-pointer disabled:opacity-35 disabled:pointer-events-none"
                  >
                    {zoom}%
                  </button>

                  <button
                    type="button"
                    onClick={handleZoomIn}
                    disabled={zoom >= MAX_ZOOM || !isLoaded}
                    aria-label="Zoom in"
                    title="Zoom in"
                    className="p-1 sm:p-1.5 rounded-full hover:bg-white/10 active:scale-95 disabled:opacity-35 disabled:pointer-events-none transition-all cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Download Button */}
        <ScrollReveal delay={0.15}>
          <div className="text-center mt-8 sm:mt-12">
            <SectionButton
              onClick={handleDownload}
              text="Download Resume"
              icon={
                <Download className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors" />
              }
              className="text-base sm:text-sm py-2 sm:py-1.5"
            />
          </div>
        </ScrollReveal>

        {/* Footer */}
        <ScrollReveal delay={0.2}>
          <div className="text-center mt-6 sm:mt-8">
            <p className="text-sm text-muted-foreground font-satoshi">
              Resume last updated: October 2026
            </p>
          </div>
        </ScrollReveal>
      </div>
    </div>
  );
};

export default Resume;
