import { useState, useCallback, useEffect, useRef } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import { ChevronLeft, ChevronRight, Download, Minus, Plus } from 'lucide-react';
import ScrollReveal from '../components/ui/ScrollReveal';
import { SectionButton } from '../components/ui/SectionButton';

const nestedPdfWorker = import.meta.glob<string>(
  '/node_modules/react-pdf/node_modules/pdfjs-dist/build/pdf.worker.min.mjs',
  { query: '?url', import: 'default', eager: true },
);

const nestedWorkerUrl = Object.values(nestedPdfWorker)[0];

pdfjs.GlobalWorkerOptions.workerSrc =
  nestedWorkerUrl ??
  new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();

const GOOGLE_DRIVE_FILE_ID = '1-_oTUMZuCiR203pV-hAcWzXeC4WCUpIL';
const RESUME_PDF_URL = '/assets/Rahul-De-Resume.pdf';
const RESUME_DOWNLOAD_FILENAME = 'Rahul-De-Resume.pdf';
const GOOGLE_DRIVE_EMBED_URL = `https://drive.google.com/file/d/${GOOGLE_DRIVE_FILE_ID}/preview`;

const MIN_ZOOM = 50;
const MAX_ZOOM = 200;
const ZOOM_STEP = 10;

const Resume = () => {
  const [showFallback, setShowFallback] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [numPages, setNumPages] = useState<number>(1);
  const [pageNumber, setPageNumber] = useState<number>(1);
  const [zoom, setZoom] = useState<number>(100);
  const viewerViewportRef = useRef<HTMLDivElement>(null);
  const [basePageWidth, setBasePageWidth] = useState<number>(0);

  useEffect(() => {
    const viewportEl = viewerViewportRef.current;
    if (!viewportEl) return;

    const updateWidth = () => {
      if (!viewerViewportRef.current) return;
      const styles = window.getComputedStyle(viewerViewportRef.current);
      const horizontalPadding =
        parseFloat(styles.paddingLeft || '0') + parseFloat(styles.paddingRight || '0');
      const availableWidth = Math.max(
        200,
        Math.floor(viewerViewportRef.current.clientWidth - horizontalPadding),
      );
      setBasePageWidth(availableWidth);
    };

    updateWidth();

    const resizeObserver = new ResizeObserver(() => {
      updateWidth();
    });

    resizeObserver.observe(viewportEl);

    return () => {
      resizeObserver.disconnect();
    };
  }, []);

  const onDocumentLoadSuccess = useCallback(({ numPages: totalPages }: { numPages: number }) => {
    setNumPages(totalPages);
    setPageNumber((prev) => Math.min(Math.max(1, prev), totalPages));
    setTimeout(() => {
      setIsLoaded(true);
    }, 250);
  }, []);

  const onDocumentLoadError = useCallback((error: Error) => {
    console.error('Failed to load resume PDF:', error);
    setShowFallback(true);
    setIsLoaded(true);
  }, []);

  const handleZoomOut = () => {
    setZoom((prev) => Math.max(MIN_ZOOM, prev - ZOOM_STEP));
  };

  const handleZoomIn = () => {
    setZoom((prev) => Math.min(MAX_ZOOM, prev + ZOOM_STEP));
  };

  const handleResetZoom = () => {
    setZoom(100);
  };

  const handlePrevPage = () => {
    setPageNumber((prev) => Math.max(1, prev - 1));
  };

  const handleNextPage = () => {
    setPageNumber((prev) => Math.min(numPages, prev + 1));
  };

  const handleDownload = () => {
    const link = document.createElement('a');
    link.href = RESUME_PDF_URL;
    link.download = RESUME_DOWNLOAD_FILENAME;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const renderedWidth = basePageWidth > 0 ? Math.round((basePageWidth * zoom) / 100) : 0;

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
        <ScrollReveal delay={0.1}>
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
                  <div
                    className={`absolute inset-0 z-10 bg-[#111113]/85 backdrop-blur-md transition-all duration-700 ease-out ${
                      isLoaded ? 'opacity-0 pointer-events-none' : 'opacity-100'
                    }`}
                  >
                    <div className="flex items-center justify-center h-full w-full">
                      <div className="text-center">
                        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-white mx-auto mb-3"></div>
                        <p className="text-zinc-300 text-sm font-medium">Loading resume...</p>
                      </div>
                    </div>
                  </div>

                  {/* Dark Scrollable Viewer Viewport */}
                  <div
                    ref={viewerViewportRef}
                    className="w-full overflow-auto px-3 pt-4 pb-16 sm:px-6 sm:pt-6 sm:pb-20 min-h-[260px] sm:min-h-[420px] max-h-[75vh] flex flex-col"
                  >
                    <div className="m-auto w-fit">
                      <div className="bg-white rounded-md shadow-[0_12px_36px_rgba(0,0,0,0.55)] overflow-hidden">
                        <Document
                          file={RESUME_PDF_URL}
                          onLoadSuccess={onDocumentLoadSuccess}
                          onLoadError={onDocumentLoadError}
                          loading={
                            <div className="flex items-center justify-center h-[220px] sm:h-[340px] w-[240px] sm:w-[480px]">
                              <div className="text-center">
                                <div className="animate-spin rounded-full h-9 w-9 border-b-2 border-neutral-800 mx-auto mb-3"></div>
                                <p className="text-neutral-600 text-sm">Loading resume...</p>
                              </div>
                            </div>
                          }
                          className="flex justify-center"
                        >
                          {renderedWidth > 0 && (
                            <Page
                              pageNumber={pageNumber}
                              width={renderedWidth}
                              renderTextLayer={false}
                              renderAnnotationLayer={false}
                              className={`transition-opacity duration-500 ease-out ${
                                isLoaded ? 'opacity-100' : 'opacity-0'
                              }`}
                            />
                          )}
                        </Document>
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
        </ScrollReveal>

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
