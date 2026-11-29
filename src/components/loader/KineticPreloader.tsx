import { useEffect, useRef } from 'react';
import './KineticPreloader.css';

type KineticPreloaderProps = {
  onDone: () => void;
};

const DURATION = 4500;
const lerpSpeed = 7.5;

const KineticPreloader = ({ onDone }: KineticPreloaderProps) => {
  const preloaderRef = useRef<HTMLDivElement>(null);
  const countRef = useRef<HTMLSpanElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const statusRef = useRef<HTMLSpanElement>(null);
  const onDoneRef = useRef(onDone);
  const timeoutIdsRef = useRef<number[]>([]);
  const animationIdRef = useRef<number | null>(null);

  onDoneRef.current = onDone;

  useEffect(() => {
    const preloader = preloaderRef.current;
    const countEl = countRef.current;
    const fillEl = fillRef.current;
    const statusEl = statusRef.current;

    if (!preloader || !countEl || !fillEl || !statusEl) return;

    let currentProgress = 0;
    let targetProgress = 0;
    let startTime = performance.now();
    let lastFrameTime = performance.now();
    let isRunning = false;
    let lastAriaValue = -1;

    const updateDisplay = (value: number) => {
      const intValue = Math.min(Math.floor(value), 100);

      countEl.textContent = String(intValue);
      fillEl.style.width = `${value.toFixed(2)}%`;

      if (intValue !== lastAriaValue) {
        preloader.setAttribute('aria-valuenow', String(intValue));
        lastAriaValue = intValue;
      }

      if (intValue < 25) {
        statusEl.textContent = 'INITIALIZING';
      } else if (intValue < 60) {
        statusEl.textContent = 'LOADING';
      } else if (intValue < 90) {
        statusEl.textContent = 'SYNCING';
      } else if (intValue < 100) {
        statusEl.textContent = 'FINALIZING';
      } else {
        statusEl.textContent = 'READY';
      }
    };

    const finish = () => {
      isRunning = false;
      preloader.classList.add('km-completing');

      const revealTimeout = window.setTimeout(() => {
        preloader.classList.add('km-reveal');
      }, 200);

      const removeTimeout = window.setTimeout(() => {
        onDoneRef.current();
      }, 1250);

      timeoutIdsRef.current.push(revealTimeout, removeTimeout);
    };

    const tick = (now: number) => {
      if (!isRunning) return;

      const dt = Math.min((now - lastFrameTime) / 1000, 0.1);
      lastFrameTime = now;

      const elapsed = now - startTime;
      const t = Math.min(elapsed / DURATION, 1);
      const easedT = t < 0.5
        ? 4 * t * t * t
        : 1 - Math.pow(-2 * t + 2, 3) / 2;

      targetProgress = easedT * 100;
      const lerpFactor = 1 - Math.exp(-lerpSpeed * dt);
      currentProgress += (targetProgress - currentProgress) * lerpFactor;

      if (t >= 1 && 100 - currentProgress < 0.25) {
        currentProgress = 100;
        updateDisplay(100);
        finish();
        return;
      }

      updateDisplay(currentProgress);
      animationIdRef.current = requestAnimationFrame(tick);
    };

    isRunning = true;
    startTime = performance.now();
    lastFrameTime = performance.now();
    currentProgress = 0;
    targetProgress = 0;
    preloader.classList.remove('km-completing', 'km-reveal');
    updateDisplay(0);
    animationIdRef.current = requestAnimationFrame(tick);

    return () => {
      isRunning = false;
      if (animationIdRef.current !== null) {
        cancelAnimationFrame(animationIdRef.current);
        animationIdRef.current = null;
      }
      timeoutIdsRef.current.forEach((timeoutId) => window.clearTimeout(timeoutId));
      timeoutIdsRef.current = [];
    };
  }, []);

  return (
    <div
      id="km-preloader"
      ref={preloaderRef}
      className="km-preloader"
      role="progressbar"
      aria-label="Loading"
      aria-live="polite"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={0}
    >
      <div className="km-container">
        <div className="km-stage-wrapper">
          <span className="km-reticle km-reticle-tl" />
          <span className="km-reticle km-reticle-tr" />
          <span className="km-reticle km-reticle-bl" />
          <span className="km-reticle km-reticle-br" />
          <div className="km-stage">
            <div className="km-tile km-tile-1" />
            <div className="km-tile km-tile-2" />
            <div className="km-tile km-tile-3" />
            <div className="km-tile km-tile-4" />
          </div>
        </div>

        <div className="km-counter-wrap">
          <span ref={countRef} id="km-count" className="km-number">0</span>
          <span className="km-percent">%</span>
        </div>

        <div className="km-telemetry-box">
          <div className="km-meta-row">
            <span className="km-title-tag">KINETIC MORPH</span>
            <span ref={statusRef} id="km-status" className="km-status-tag">INITIALIZING</span>
          </div>
          <div className="km-track-line">
            <div ref={fillRef} id="km-fill" className="km-fill-line" />
          </div>
        </div>
      </div>
    </div>
  );
};

export default KineticPreloader;
