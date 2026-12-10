import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useInView } from 'framer-motion';
import { ArrowUpRight, Github } from 'lucide-react';
import ScrollReveal from './ui/ScrollReveal';
import { GITHUB_PROFILE_URL, GITHUB_USERNAME } from '../constants/github';
import type { ContributionCalendar, ContributionDay } from '../lib/githubContributions';

type CalendarDay = ContributionDay | null;
type TooltipState = {
  cellCenterX: number;
  x: number;
  arrowOffset: number;
  y: number;
  below: boolean;
  text: string;
};

interface ApiCalendar extends ContributionCalendar {}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const parseCalendar = (value: unknown): ApiCalendar | null => {
  if (
    !isRecord(value) ||
    typeof value.totalContributions !== 'number' ||
    !Array.isArray(value.days) ||
    typeof value.from !== 'string' ||
    typeof value.to !== 'string'
  ) {
    return null;
  }

  const days: ContributionDay[] = [];
  for (const day of value.days) {
    if (
      !isRecord(day) ||
      typeof day.date !== 'string' ||
      typeof day.contributionCount !== 'number'
    ) {
      return null;
    }
    days.push({ date: day.date, contributionCount: day.contributionCount });
  }

  if (days.length === 0) return null;
  return {
    totalContributions: value.totalContributions,
    days,
    from: value.from,
    to: value.to,
  };
};

const createWeeks = (days: ContributionDay[]): CalendarDay[][] => {
  const firstDate = new Date(`${days[0].date}T00:00:00Z`);
  const currentWeek: CalendarDay[] = Array.from(
    { length: firstDate.getUTCDay() },
    () => null,
  );
  const weeks: CalendarDay[][] = [];

  for (const day of days) {
    currentWeek.push(day);
    if (currentWeek.length === 7) {
      weeks.push([...currentWeek]);
      currentWeek.length = 0;
    }
  }

  if (currentWeek.length > 0) {
    while (currentWeek.length < 7) currentWeek.push(null);
    weeks.push(currentWeek);
  }

  return weeks;
};

const formatDate = (date: string, options?: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en', options).format(new Date(`${date}T00:00:00Z`));

const GitHubContributions = () => {
  const [calendar, setCalendar] = useState<ApiCalendar | null>(null);
  const [selectedYear, setSelectedYear] = useState<number | 'Default'>('Default');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshCount, setRefreshCount] = useState(0);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const isGridInView = useInView(gridRef, { once: true, margin: '-50px' });

  useEffect(() => {
    const controller = new AbortController();

    const fetchCalendar = async () => {
      setIsLoading(true);
      setError(null);
      setTooltip(null);

      try {
        const refreshParam = refreshCount > 0 ? '&refresh=true' : '';
        const response = await fetch(`/api/github?year=${selectedYear}${refreshParam}`, {
          signal: controller.signal,
          cache: 'no-store',
        });
        if (!response.ok) {
          throw new Error(`GitHub contribution request failed (${response.status})`);
        }

        const payload: unknown = await response.json();
        const result = parseCalendar(payload);
        if (!result) throw new Error('GitHub returned an invalid contribution calendar');
        setCalendar(result);
      } catch (requestError) {
        if (controller.signal.aborted) return;
        console.error('GitHub contribution calendar request failed:', requestError);
        setCalendar(null);
        setError('GitHub activity is temporarily unavailable. Please try again.');
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    };

    void fetchCalendar();
    return () => controller.abort();
  }, [selectedYear, refreshCount]);

  useEffect(() => {
    let lastAutomaticRefresh = Date.now();
    const refreshIfVisible = () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastAutomaticRefresh < 60_000) return;
      lastAutomaticRefresh = now;
      setRefreshCount((count) => count + 1);
    };
    const interval = window.setInterval(refreshIfVisible, 5 * 60_000);
    window.addEventListener('focus', refreshIfVisible);
    document.addEventListener('visibilitychange', refreshIfVisible);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', refreshIfVisible);
      document.removeEventListener('visibilitychange', refreshIfVisible);
    };
  }, []);

  const weeks = useMemo(
    () => (calendar ? createWeeks(calendar.days) : []),
    [calendar],
  );
  const weekCount = isLoading ? 53 : Math.max(weeks.length, 1);
  const years = [2029, 2028, 2027, 2026];

  const monthLabels = useMemo(() => {
    const labels = new Map<number, string>();
    let previousMonth = -1;

    weeks.forEach((week, index) => {
      const firstDay = week.find((day): day is ContributionDay => day !== null);
      if (!firstDay) return;

      const date = new Date(`${firstDay.date}T00:00:00Z`);
      const month = date.getUTCMonth();
      if (month !== previousMonth) {
        labels.set(index, date.toLocaleString('en', { month: 'short', timeZone: 'UTC' }));
        previousMonth = month;
      }
    });

    return labels;
  }, [weeks]);

  const getContributionColor = (count: number) => {
    if (count === 0) return 'bg-muted/80';
    if (count <= 2) return 'bg-[#00DC82]/20';
    if (count <= 5) return 'bg-[#00DC82]/50';
    if (count <= 8) return 'bg-[#00DC82]/80';
    return 'bg-[#00DC82]';
  };

  const showTooltipForCell = (cell: HTMLElement, day: ContributionDay) => {
    const rect = cell.getBoundingClientRect();
    const cellCenterX = rect.left + rect.width / 2;
    const below = rect.top < 54;
    setTooltip({
      cellCenterX,
      x: cellCenterX,
      arrowOffset: 0,
      y: below ? rect.bottom + 6 : rect.top - 6,
      below,
      text: `${formatDate(day.date, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })} · ${day.contributionCount} contribution${day.contributionCount === 1 ? '' : 's'}`,
    });
  };

  useLayoutEffect(() => {
    if (!tooltip || !tooltipRef.current) return;
    const halfWidth = tooltipRef.current.offsetWidth / 2;
    const margin = 8;
    const minX = halfWidth + margin;
    const maxX = window.innerWidth - halfWidth - margin;
    const clampedX =
      minX <= maxX
        ? Math.min(Math.max(tooltip.cellCenterX, minX), maxX)
        : window.innerWidth / 2;
    const maxArrowOffset = Math.max(0, halfWidth - 10);
    const arrowOffset = Math.min(
      Math.max(tooltip.cellCenterX - clampedX, -maxArrowOffset),
      maxArrowOffset,
    );

    if (clampedX !== tooltip.x || arrowOffset !== tooltip.arrowOffset) {
      setTooltip((prev) =>
        prev ? { ...prev, x: clampedX, arrowOffset } : null,
      );
    }
  }, [tooltip]);

  useEffect(() => {
    if (!tooltip) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (
        gridRef.current &&
        event.target instanceof Node &&
        !gridRef.current.contains(event.target)
      ) {
        setTooltip(null);
      }
    };

    const handleScroll = () => setTooltip(null);

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('scroll', handleScroll);
    };
  }, [tooltip]);

  const playClickSound = () => {
    const audio = new Audio('/Audio/mouse-click.mp3');
    audio.volume = 0.2;
    audio.play().catch((audioError) => {
      console.debug('Contribution year selector audio was unavailable:', audioError);
    });
  };

  return (
    <>
      <section id="contributions" className="pt-4 pb-8 bg-background">
        <div className="max-w-[690px] mx-auto w-full px-6">
          <ScrollReveal className="mb-6">
            <h4 className="text-2xl md:text-2xl font-extrabold text-foreground text-left font-hanken">
              GitHub Activity
            </h4>
            <p className="text-left mt-2 text-sm font-hanken text-muted-foreground">
              <a
                href={GITHUB_PROFILE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-foreground underline-offset-4 hover:underline"
              >
                {GITHUB_USERNAME}
              </a>
              's coding journey over the past year
            </p>
          </ScrollReveal>

          <ScrollReveal className="w-full mt-8" delay={0.15}>
            <div className="w-full border border-border bg-card rounded-lg p-4 sm:py-3 sm:px-5 shadow-lg">
              <div className="mb-4 sm:mb-3 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-sm font-hanken text-muted-foreground">
                  Total contributions in{' '}
                  {selectedYear === 'Default'
                    ? calendar?.to.slice(0, 4) ?? new Date().getFullYear()
                    : selectedYear}
                  :{' '}
                  <span
                    className={`text-[#00DC82] font-medium transition-all duration-300 ${
                      isLoading
                        ? 'animate-shimmer bg-gradient-to-r from-[#00DC82]/20 via-[#00DC82]/60 to-[#00DC82]/20 bg-[length:200%_100%] rounded px-2'
                        : ''
                    }`}
                  >
                    {isLoading ? 'Loading...' : calendar?.totalContributions ?? '—'}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2 font-hanken select-none items-center">
                  {years.map((year) => (
                    <button
                      key={year}
                      type="button"
                      aria-pressed={selectedYear === year}
                      onClick={() => {
                        if (selectedYear === year) {
                          setSelectedYear('Default');
                        } else {
                          setSelectedYear(year);
                        }
                        playClickSound();
                      }}
                      className={`px-3 py-1 rounded-full text-xs font-semibold transition-all duration-200 ${
                        selectedYear === year
                          ? 'bg-foreground text-background shadow-sm'
                          : 'bg-muted text-muted-foreground hover:bg-accent hover:text-foreground'
                      }`}
                    >
                      {year}
                    </button>
                  ))}
                </div>
              </div>

              {error ? (
                <div
                  role="alert"
                  className="rounded-lg border border-border px-4 py-6 text-center font-hanken text-sm text-muted-foreground"
                >
                  <p>{error}</p>
                  <a
                    href={GITHUB_PROFILE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex items-center gap-2 rounded-full border border-border px-4 py-1.5 font-semibold text-foreground transition-colors hover:bg-accent"
                  >
                    <Github size={16} aria-hidden="true" />
                    View GitHub profile
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </a>
                  <button
                    type="button"
                    onClick={() => setRefreshCount((count) => count + 1)}
                    className="ml-2 mt-3 rounded-full border border-border px-4 py-1.5 font-semibold text-foreground transition-colors hover:bg-accent"
                  >
                    Try again
                  </button>
                </div>
              ) : (
                <div
                  className="w-full overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] pb-2 sm:overflow-visible sm:pb-0"
                  onScroll={() => setTooltip(null)}
                >
                  <div
                    className="min-w-max sm:min-w-0 sm:w-full"
                    aria-busy={isLoading}
                    aria-label={`${calendar?.totalContributions ?? 0} contributions from ${calendar?.from ?? ''} to ${calendar?.to ?? ''}`}
                  >
                    <div className="mb-1 sm:mb-0.5 flex items-center">
                      <div className="mr-2 w-[24px] shrink-0 sm:w-[28px]" aria-hidden="true" />
                      <div
                        className="flex gap-[2px] sm:grid sm:min-w-0 sm:flex-1 text-[11px] sm:text-xs font-hanken text-muted-foreground/70"
                        style={{ gridTemplateColumns: `repeat(${weekCount}, minmax(0, 1fr))` }}
                      >
                        {isLoading
                          ? Array.from({ length: 53 }, (_, index) => (
                              <span key={index} className="block w-[9px] shrink-0 sm:w-auto" />
                            ))
                          : weeks.map((_, index) => (
                              <span
                                key={index}
                                className="w-[9px] shrink-0 sm:w-auto overflow-visible whitespace-nowrap"
                              >
                                {monthLabels.get(index) ?? ''}
                              </span>
                            ))}
                      </div>
                    </div>

                    <div className="flex items-stretch">
                      <div className="mr-2 grid w-[24px] shrink-0 grid-rows-7 gap-[2px] text-[11px] leading-none sm:w-[28px] font-hanken text-muted-foreground/70">
                        {['', 'Mon', '', 'Wed', '', 'Fri', ''].map((label, index) => (
                          <span key={index} className="flex items-center">
                            {label}
                          </span>
                        ))}
                      </div>

                      <div
                        ref={gridRef}
                        className="inline-flex gap-[2px] sm:grid sm:min-w-0 sm:flex-1"
                        style={{ gridTemplateColumns: `repeat(${weekCount}, minmax(0, 1fr))` }}
                      >
                        {isLoading
                          ? Array.from({ length: 53 }, (_, weekIndex) => (
                              <div key={weekIndex} className="flex flex-col gap-[2px]">
                                {Array.from({ length: 7 }, (_, dayIndex) => (
                                  <span
                                    key={dayIndex}
                                    className="w-[9px] h-[9px] sm:w-full sm:h-auto sm:aspect-square animate-pulse rounded-sm bg-muted"
                                  />
                                ))}
                              </div>
                            ))
                          : weeks.map((week, weekIndex) => (
                              <div key={weekIndex} className="flex flex-col gap-[2px]">
                                {week.map((day, dayIndex) =>
                                  day ? (
                                    <div
                                      key={day.date}
                                      role="img"
                                      aria-label={`${formatDate(day.date, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}: ${day.contributionCount} contribution${day.contributionCount === 1 ? '' : 's'}`}
                                      className={`w-[9px] h-[9px] sm:w-full sm:h-auto sm:aspect-square rounded-sm transition-all duration-300 hover:ring-2 hover:ring-[#00DC82]/40 cursor-pointer ${
                                        getContributionColor(day.contributionCount)
                                      } ${isGridInView ? 'animate-fade-in' : 'opacity-0'}`}
                                      style={{
                                        animationDelay: `${(weekIndex * 7 + dayIndex) * 12}ms`,
                                        animationFillMode: 'both',
                                      }}
                                      onPointerEnter={(event) => {
                                        if (event.pointerType === 'mouse') {
                                          showTooltipForCell(event.currentTarget, day);
                                        }
                                      }}
                                      onPointerLeave={(event) => {
                                        if (event.pointerType === 'mouse') {
                                          setTooltip(null);
                                        }
                                      }}
                                      onClick={(event) => {
                                        event.stopPropagation();
                                        showTooltipForCell(event.currentTarget, day);
                                      }}
                                    />
                                  ) : (
                                    <span
                                      key={`empty-${weekIndex}-${dayIndex}`}
                                      aria-hidden="true"
                                      className="w-[9px] h-[9px] sm:w-full sm:h-auto sm:aspect-square"
                                    />
                                  ),
                                )}
                              </div>
                            ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {!error && (
                <div className="mt-3 sm:mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 text-xs sm:text-sm text-muted-foreground">
                  <div className="flex items-center gap-1.5 sm:gap-2">
                    <span className="font-medium font-hanken">Less</span>
                    <div className="flex gap-1" aria-hidden="true">
                      <span className="h-2.5 w-2.5 sm:h-3 sm:w-3 rounded-sm bg-muted/80" />
                      <span className="h-2.5 w-2.5 sm:h-3 sm:w-3 rounded-sm bg-[#00DC82]/20" />
                      <span className="h-2.5 w-2.5 sm:h-3 sm:w-3 rounded-sm bg-[#00DC82]/50" />
                      <span className="h-2.5 w-2.5 sm:h-3 sm:w-3 rounded-sm bg-[#00DC82]/80" />
                      <span className="h-2.5 w-2.5 sm:h-3 sm:w-3 rounded-sm bg-[#00DC82]" />
                    </div>
                    <span className="font-medium font-hanken">More</span>
                  </div>
                  {calendar?.totalContributions === 0 && !isLoading && (
                    <span className="order-last w-full font-hanken text-xs sm:order-none sm:w-auto">
                      No contributions in this period
                    </span>
                  )}
                  <a
                    href={GITHUB_PROFILE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 font-hanken text-xs font-medium hover:text-foreground"
                  >
                    View profile
                    <ArrowUpRight size={13} aria-hidden="true" />
                  </a>
                </div>
              )}
            </div>
          </ScrollReveal>
        </div>
      </section>

      {tooltip &&
        createPortal(
          <div
            ref={tooltipRef}
            role="tooltip"
            className={`fixed z-[100] pointer-events-none transform -translate-x-1/2 px-3 py-1.5 text-xs font-semibold text-white bg-neutral-900 dark:text-black dark:bg-white rounded-md shadow-xl font-satoshi whitespace-nowrap ${
              tooltip.below ? '' : '-translate-y-full'
            }`}
            style={{ top: tooltip.y, left: tooltip.x }}
          >
            {tooltip.text}
            <div
              className={`absolute -translate-x-1/2 w-2 h-2 bg-neutral-900 dark:bg-white rotate-45 ${
                tooltip.below ? '-top-[4px]' : '-bottom-[4px]'
              }`}
              style={{ left: `calc(50% + ${tooltip.arrowOffset}px)` }}
            />
          </div>,
          document.body,
        )}
    </>
  );
};

export default GitHubContributions;
