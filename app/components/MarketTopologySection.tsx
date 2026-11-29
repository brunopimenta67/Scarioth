'use client';

import { useReducedMotion } from 'motion/react';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  formatCoinName,
  formatLocalTime,
  formatPairDisplay,
  formatPrice,
} from '../../client/formatters';
import type {
  ExchangeSlice,
  MarketFeedStore,
  PairQuoteSlice,
} from '../../client/marketStore';
import { withBasePath } from '../../client/siteConfig';
import type { ExchangeName } from '../../client/types';

export type RouteFilter = 'all' | ExchangeName;

const SERVER_EXCHANGE_SLICE: ExchangeSlice = {
  state: 'connecting',
  isStale: false,
  minAgeMs: null,
};

const SERVER_QUOTE_SLICE: PairQuoteSlice = {
  bid: null,
  ask: null,
  ageMs: null,
  direction: 0,
  revision: 0,
};

const COIN_SLICE_Z_OFFSETS = [
  '-6.3px',
  '-5.4px',
  '-4.5px',
  '-3.6px',
  '-2.7px',
  '-1.8px',
  '-0.9px',
  '0px',
  '0.9px',
  '1.8px',
  '2.7px',
  '3.6px',
  '4.5px',
  '5.4px',
  '6.3px',
] as const;

interface ConnectorCurve {
  id: string;
  branch: ExchangeName;
  isPrimary: boolean;
  d: string;
}

function getCrescentMarginClass(index: number, total: number): string {
  if (total <= 2) {
    return 'md:mr-0';
  }
  const half = (total - 1) / 2;
  const dist = Math.abs(index - half) / half;
  if (dist >= 0.72) {
    return 'md:mr-10 lg:mr-14';
  }
  if (dist >= 0.28) {
    return 'md:mr-4 lg:mr-5';
  }
  return 'md:mr-0';
}

function TopologyTimestamp({ store }: { store: MarketFeedStore }) {
  const timestampIso = useSyncExternalStore(
    store.subscribeTimestamp,
    store.getTimestamp,
    () => null,
  );

  return (
    <span id="last-snapshot-time" className="text-xs text-neutral-400">
      {timestampIso
        ? `Atualizado às ${formatLocalTime(timestampIso)}`
        : 'Aguardando snapshot...'}
    </span>
  );
}

interface ExchangeGlassCardProps {
  exchange: ExchangeName;
  store: MarketFeedStore;
  routeFilter: RouteFilter;
  onToggleExchange: (exchange: ExchangeName) => void;
  nodeRef: (el: HTMLButtonElement | null) => void;
}

function ExchangeGlassCard({
  exchange,
  store,
  routeFilter,
  onToggleExchange,
  nodeRef,
}: ExchangeGlassCardProps) {
  const subscribe = useMemo(
    () => store.subscribeExchange(exchange),
    [store, exchange],
  );
  const getSnapshot = useCallback(
    () => store.getExchangeSlice(exchange),
    [store, exchange],
  );
  const slice = useSyncExternalStore(
    subscribe,
    getSnapshot,
    () => SERVER_EXCHANGE_SLICE,
  );

  const isFocused = routeFilter === exchange;
  const isDimmed = routeFilter !== 'all' && routeFilter !== exchange;

  let statusText = 'Aguardando...';
  if (slice.state === 'connected' && !slice.isStale) {
    statusText = 'WS Online';
  } else if (slice.state === 'connected' && slice.isStale) {
    statusText = 'WS Stale';
  } else if (slice.state === 'reconnecting' || slice.state === 'connecting') {
    statusText = 'Reconectando...';
  } else {
    statusText = 'Offline';
  }

  return (
    <button
      ref={nodeRef}
      id={`ex-${exchange}`}
      type="button"
      data-exchange={exchange}
      aria-pressed={isFocused}
      onClick={() => onToggleExchange(exchange)}
      className={`market-glass-card relative w-[166px] cursor-pointer rounded-xl px-4 py-3.5 text-left focus:outline-none md:w-[214px] ${
        isFocused ? 'is-focused' : ''
      } ${isDimmed ? 'is-dimmed' : ''}`}
    >
      <span className="port-flare" />
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold tracking-wider text-white">
          {exchange.toUpperCase()}
        </span>
        <span
          id={`lat-${exchange}`}
          className="shrink-0 rounded border border-white/10 bg-white/5 px-2 py-0.5 text-xs tabular-nums text-neutral-300"
        >
          {slice.minAgeMs !== null ? `${slice.minAgeMs} ms` : '-- ms'}
        </span>
      </div>
      <div className="mt-2 flex items-center justify-between text-xs text-neutral-400">
        <span id={`status-${exchange}`}>{statusText}</span>
      </div>
    </button>
  );
}

interface ArcPairCardProps {
  exchange: ExchangeName;
  pair: string;
  marginClass: string;
  store: MarketFeedStore;
  routeFilter: RouteFilter;
  dotRef: (el: HTMLSpanElement | null) => void;
}

function ArcPairCard({
  exchange,
  pair,
  marginClass,
  store,
  routeFilter,
  dotRef,
}: ArcPairCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const subscribe = useMemo(
    () => store.subscribeQuote(exchange, pair),
    [store, exchange, pair],
  );
  const getSnapshot = useCallback(
    () => store.getQuoteSlice(exchange, pair),
    [store, exchange, pair],
  );
  const slice = useSyncExternalStore(
    subscribe,
    getSnapshot,
    () => SERVER_QUOTE_SLICE,
  );

  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (prefersReducedMotion || slice.revision === 0) return;
    const el = cardRef.current;
    if (!el) return;

    const cls = slice.direction >= 0 ? 'flash-tick-up' : 'flash-tick-down';
    el.classList.remove('flash-tick-up', 'flash-tick-down');
    void el.offsetWidth;
    el.classList.add(cls);

    const timer = window.setTimeout(() => {
      el.classList.remove('flash-tick-up', 'flash-tick-down');
    }, 520);

    return () => {
      window.clearTimeout(timer);
    };
  }, [slice.revision, slice.direction, prefersReducedMotion]);

  const isDimmed = routeFilter !== 'all' && routeFilter !== exchange;

  return (
    <div
      ref={cardRef}
      id={`arc-${exchange}-${pair}`}
      data-exchange={exchange}
      data-pair={pair}
      className={`market-arc-card flex h-[54px] w-full items-center justify-between gap-3 rounded-xl px-4 md:w-[264px] ${marginClass} ${
        isDimmed ? 'is-dimmed' : ''
      }`}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          ref={dotRef}
          data-port="dot"
          className="h-2 w-2 shrink-0 rounded-full bg-neutral-200 shadow-[0_0_8px_rgba(255,255,255,0.65)]"
        />
        <div className="truncate leading-tight">
          <div className="text-sm font-semibold text-white">
            {formatCoinName(pair)}
          </div>
          <div className="text-[11px] font-medium tracking-wide text-neutral-400">
            {formatPairDisplay(pair)}
          </div>
        </div>
      </div>

      <div className="shrink-0 text-right leading-tight">
        <div
          data-price=""
          className="text-sm font-semibold tabular-nums text-neutral-100"
        >
          {slice.bid !== null ? formatPrice(slice.bid) : '--'}
        </div>
        <div data-subprice="" className="text-xs tabular-nums text-neutral-400">
          {slice.ask !== null
            ? `Ask ${formatPrice(slice.ask)}`
            : 'Aguardando...'}
        </div>
      </div>
    </div>
  );
}

export interface MarketTopologySectionProps {
  marketStore: MarketFeedStore;
  monitoredPairs: readonly string[];
}

export function MarketTopologySection({
  marketStore,
  monitoredPairs,
}: MarketTopologySectionProps) {
  const prefersReducedMotion = useReducedMotion();
  const [routeFilter, setRouteFilter] = useState<RouteFilter>('all');
  const [curves, setCurves] = useState<ConnectorCurve[]>([]);

  const canvasRef = useRef<HTMLDivElement>(null);
  const hubRef = useRef<HTMLDivElement>(null);
  const exchangeRefs = useRef<Record<ExchangeName, HTMLButtonElement | null>>({
    binance: null,
    kraken: null,
  });
  const dotRefs = useRef<Map<string, HTMLSpanElement>>(new Map());
  const pathRefs = useRef<Map<string, SVGPathElement>>(new Map());
  const pulseRefs = useRef<Map<string, SVGCircleElement>>(new Map());
  const routeFilterRef = useRef<RouteFilter>(routeFilter);
  routeFilterRef.current = routeFilter;

  const arcEntries = useMemo(
    () => [
      ...monitoredPairs.map((pair) => ({ exchange: 'binance' as const, pair })),
      ...monitoredPairs.map((pair) => ({ exchange: 'kraken' as const, pair })),
    ],
    [monitoredPairs],
  );

  const handleToggleExchange = useCallback((exchange: ExchangeName) => {
    setRouteFilter((prev) => (prev === exchange ? 'all' : exchange));
  }, []);

  const buildCurves = useCallback(() => {
    const canvas = canvasRef.current;
    const hub = hubRef.current;
    const binanceEl = exchangeRefs.current.binance;
    const krakenEl = exchangeRefs.current.kraken;

    if (!canvas || !hub || !binanceEl || !krakenEl) return;

    const canvasRect = canvas.getBoundingClientRect();
    if (canvasRect.width < 768 || canvasRect.height === 0) {
      setCurves([]);
      return;
    }

    const hubRect = hub.getBoundingClientRect();
    const hubRightX = hubRect.right - canvasRect.left;
    const hubCenterY = hubRect.top + hubRect.height / 2 - canvasRect.top;

    const nextCurves: ConnectorCurve[] = [];

    for (const ex of ['binance', 'kraken'] as const) {
      const exEl = exchangeRefs.current[ex];
      if (!exEl) continue;

      const exRect = exEl.getBoundingClientRect();
      const exLeftX = exRect.left - canvasRect.left;
      const exRightX = exRect.right - canvasRect.left;
      const exCenterY = exRect.top + exRect.height / 2 - canvasRect.top;

      const dxHub = Math.max(24, (exLeftX - hubRightX) * 0.56);
      nextCurves.push({
        id: `hub-${ex}`,
        branch: ex,
        isPrimary: true,
        d: `M ${hubRightX.toFixed(1)} ${hubCenterY.toFixed(1)} C ${(hubRightX + dxHub).toFixed(1)} ${hubCenterY.toFixed(1)}, ${(exLeftX - dxHub).toFixed(1)} ${exCenterY.toFixed(1)}, ${exLeftX.toFixed(1)} ${exCenterY.toFixed(1)}`,
      });

      for (const pair of monitoredPairs) {
        const key = `${ex}:${pair}`;
        const dotEl = dotRefs.current.get(key);
        if (!dotEl) continue;

        const dotRect = dotEl.getBoundingClientRect();
        const dotX = dotRect.left + dotRect.width / 2 - canvasRect.left;
        const dotY = dotRect.top + dotRect.height / 2 - canvasRect.top;

        const dxArc = Math.max(24, (dotX - exRightX) * 0.56);
        nextCurves.push({
          id: `arc-${key}`,
          branch: ex,
          isPrimary: false,
          d: `M ${exRightX.toFixed(1)} ${exCenterY.toFixed(1)} C ${(exRightX + dxArc).toFixed(1)} ${exCenterY.toFixed(1)}, ${(dotX - dxArc).toFixed(1)} ${dotY.toFixed(1)}, ${dotX.toFixed(1)} ${dotY.toFixed(1)}`,
        });
      }
    }

    setCurves(nextCurves);
  }, [monitoredPairs]);

  useEffect(() => {
    buildCurves();
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ro = new ResizeObserver(() => {
      buildCurves();
    });
    ro.observe(canvas);
    window.addEventListener('resize', buildCurves);

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', buildCurves);
    };
  }, [buildCurves]);

  useEffect(() => {
    if (prefersReducedMotion || curves.length === 0) return;

    const lengths = new Map<string, number>();
    for (const c of curves) {
      const pathEl = pathRefs.current.get(c.id);
      if (pathEl) {
        lengths.set(c.id, pathEl.getTotalLength());
      }
    }

    let rafId = 0;
    const startTime = performance.now();

    const animatePulses = (now: number) => {
      const elapsed = (now - startTime) / 1000;
      const filter = routeFilterRef.current;

      curves.forEach((curve, idx) => {
        const pulse = pulseRefs.current.get(curve.id);
        const pathEl = pathRefs.current.get(curve.id);
        const total = lengths.get(curve.id);
        if (!pulse || !pathEl || !total) return;

        const active = filter === 'all' || filter === curve.branch;
        if (!active) {
          pulse.setAttribute('opacity', '0');
          pulse.setAttribute('r', '0');
          return;
        }

        const speed = curve.isPrimary ? 0.28 : 0.23;
        const offset = (elapsed * speed + idx * 0.17) % 1;
        const pt = pathEl.getPointAtLength(offset * total);

        pulse.setAttribute('r', '2.6');
        pulse.setAttribute('opacity', '0.9');
        pulse.setAttribute('cx', pt.x.toFixed(1));
        pulse.setAttribute('cy', pt.y.toFixed(1));
      });

      rafId = window.requestAnimationFrame(animatePulses);
    };

    rafId = window.requestAnimationFrame(animatePulses);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [curves, prefersReducedMotion]);

  const btcCoinSrc = withBasePath('/assets/btc-coin.png');

  return (
    <div className="market-stage">
      <div className="mx-auto max-w-7xl px-4 pt-10 pb-14 sm:px-6 lg:px-10 lg:pt-14 lg:pb-16">
        <header className="flex flex-col gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-xs font-semibold uppercase tracking-[0.22em] text-white sm:text-sm">
              LIVE MARKET
            </h2>
            <TopologyTimestamp store={marketStore} />
          </div>

          <div
            id="exchange-filters"
            className="flex items-center gap-1.5"
            role="group"
            aria-label="Filtro de corretoras"
          >
            {(
              [
                { value: 'all', label: 'Ambas' },
                { value: 'binance', label: 'Binance' },
                { value: 'kraken', label: 'Kraken' },
              ] as const
            ).map((btn) => {
              const active = routeFilter === btn.value;
              return (
                <button
                  key={btn.value}
                  type="button"
                  data-market-filter={btn.value}
                  aria-pressed={active}
                  onClick={() => setRouteFilter(btn.value)}
                  className={`market-ctrl-btn ${active ? 'active' : ''}`}
                >
                  {btn.label}
                </button>
              );
            })}
          </div>
        </header>

        {/* Grafo Radial de Mercado */}
        <div id="market-graph-stage" className="mt-8">
          <div
            ref={canvasRef}
            id="market-canvas"
            className="relative flex min-h-[470px] flex-col items-center justify-between gap-8 px-1 sm:px-3 md:flex-row md:gap-4"
          >
            <svg
              id="market-graph-svg"
              className="pointer-events-none absolute inset-0 z-0 hidden h-full w-full md:block"
              aria-hidden="true"
            >
              <defs>
                <linearGradient
                  id="scarioth-edge-grad"
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="0%"
                >
                  <stop offset="0%" stopColor="#a1a1aa" stopOpacity="0.32" />
                  <stop offset="55%" stopColor="#f5f5f5" stopOpacity="0.82" />
                  <stop offset="100%" stopColor="#e4e4e7" stopOpacity="0.65" />
                </linearGradient>
                <linearGradient
                  id="scarioth-edge-grad-soft"
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="0%"
                >
                  <stop offset="0%" stopColor="#71717a" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="#a1a1aa" stopOpacity="0.28" />
                </linearGradient>
                <filter
                  id="scarioth-glow-line"
                  x="-20%"
                  y="-20%"
                  width="140%"
                  height="140%"
                >
                  <feGaussianBlur stdDeviation="1.8" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              <g id="market-svg-edges">
                {curves.map((curve) => {
                  const isActive =
                    routeFilter === 'all' || routeFilter === curve.branch;
                  return (
                    <path
                      key={curve.id}
                      ref={(el) => {
                        if (el) {
                          pathRefs.current.set(curve.id, el);
                        } else {
                          pathRefs.current.delete(curve.id);
                        }
                      }}
                      d={curve.d}
                      fill="none"
                      stroke={
                        isActive
                          ? 'url(#scarioth-edge-grad)'
                          : 'url(#scarioth-edge-grad-soft)'
                      }
                      strokeWidth={isActive ? 1.65 : 1.05}
                      filter={isActive ? 'url(#scarioth-glow-line)' : undefined}
                    />
                  );
                })}
              </g>

              <g id="market-svg-pulses">
                {curves.map((curve) => {
                  const isActive =
                    routeFilter === 'all' || routeFilter === curve.branch;
                  return (
                    <circle
                      key={`pulse-${curve.id}`}
                      ref={(el) => {
                        if (el) {
                          pulseRefs.current.set(curve.id, el);
                        } else {
                          pulseRefs.current.delete(curve.id);
                        }
                      }}
                      r={isActive ? 2.6 : 0}
                      fill="#ffffff"
                      opacity={isActive ? 0.9 : 0}
                    />
                  );
                })}
              </g>
            </svg>

            {/* Coluna 1: Hub Central com Moeda Bitcoin Física em 3D */}
            <div className="relative z-10 flex shrink-0 items-center justify-center">
              <div
                ref={hubRef}
                id="hub-node"
                className="market-glass-card relative flex h-[216px] w-[216px] items-center justify-center rounded-full lg:h-[244px] lg:w-[244px]"
                style={{
                  background:
                    'radial-gradient(circle at 50% 48%, rgba(255,255,255,0.085) 0%, rgba(16,16,20,0.82) 58%, rgba(0,0,0,0.94) 100%)',
                }}
              >
                <svg
                  className="pointer-events-none absolute inset-2 h-[calc(100%-16px)] w-[calc(100%-16px)] opacity-35"
                  viewBox="0 0 180 180"
                  aria-hidden="true"
                >
                  <circle
                    cx="90"
                    cy="90"
                    r="84"
                    fill="none"
                    stroke="rgba(255,255,255,0.22)"
                    strokeWidth="1"
                    strokeDasharray="3 6"
                    className="orbit-ring"
                  />
                  <circle
                    cx="90"
                    cy="90"
                    r="68"
                    fill="none"
                    stroke="rgba(255,255,255,0.14)"
                    strokeWidth="1"
                    strokeDasharray="10 5"
                  />
                </svg>

                <div className="coin-stage z-10">
                  <div className="coin-tilt">
                    <div id="btc-rotor" className="coin-rotor">
                      {COIN_SLICE_Z_OFFSETS.map((zVal) => (
                        <span
                          key={zVal}
                          className="coin-slice"
                          aria-hidden="true"
                          style={{ '--z': zVal } as React.CSSProperties}
                        />
                      ))}
                      <div className="coin-face coin-face-front">
                        <img src={btcCoinSrc} alt="Bitcoin Scarioth" />
                      </div>
                      <div className="coin-face coin-face-back">
                        <img src={btcCoinSrc} alt="" aria-hidden="true" />
                      </div>
                    </div>
                  </div>
                </div>

                <div
                  className="coin-ground-shadow pointer-events-none absolute inset-x-0 bottom-6 mx-auto z-10"
                  aria-hidden="true"
                />
              </div>
            </div>

            {/* Coluna 2: As 2 Corretoras Conectadas */}
            <div className="relative z-10 flex shrink-0 flex-row gap-4 md:flex-col md:justify-center md:gap-10">
              <ExchangeGlassCard
                exchange="binance"
                store={marketStore}
                routeFilter={routeFilter}
                onToggleExchange={handleToggleExchange}
                nodeRef={(el) => {
                  exchangeRefs.current.binance = el;
                }}
              />
              <ExchangeGlassCard
                exchange="kraken"
                store={marketStore}
                routeFilter={routeFilter}
                onToggleExchange={handleToggleExchange}
                nodeRef={(el) => {
                  exchangeRefs.current.kraken = el;
                }}
              />
            </div>

            {/* Coluna 3: Arco Direito Crescente com Cotações Ao Vivo */}
            <div
              id="market-arc-list"
              className="relative z-10 flex w-full max-w-[300px] shrink-0 flex-col justify-between gap-3 py-1 md:w-auto md:max-w-none md:items-end md:gap-3.5"
            >
              {arcEntries.map((entry, idx) => {
                const key = `${entry.exchange}:${entry.pair}`;
                return (
                  <ArcPairCard
                    key={key}
                    exchange={entry.exchange}
                    pair={entry.pair}
                    marginClass={getCrescentMarginClass(idx, arcEntries.length)}
                    store={marketStore}
                    routeFilter={routeFilter}
                    dotRef={(el) => {
                      if (el) {
                        dotRefs.current.set(key, el);
                      } else {
                        dotRefs.current.delete(key);
                      }
                    }}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
