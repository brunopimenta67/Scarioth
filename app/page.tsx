'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEMO_MIN_SPREAD_PERCENTAGE,
  createDemoSimulator,
  isDemoModeEnabled,
} from '../client/demoMode';
import { mergeOpportunities } from '../client/formatters';
import { MarketFeedStore } from '../client/marketStore';
import type {
  OpportunitiesApiResponse,
  OpportunityRow,
  ServerWsMessage,
} from '../client/types';
import { EditorialHero } from './components/EditorialHero';
import { LiquidityFieldCanvas } from './components/LiquidityFieldCanvas';
import { MarketTopologySection } from './components/MarketTopologySection';
import { OrderBookTapeSection } from './components/OrderBookTapeSection';
import { ScrollProgressBar } from './components/ScrollProgressAndNav';

const DEFAULT_PAIRS: readonly string[] = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT'];

export default function ScariothPage() {
  const marketStore = useRef<MarketFeedStore | null>(null);
  if (marketStore.current === null) {
    marketStore.current = new MarketFeedStore();
  }
  const spreadPulseRef = useRef<number>(0);

  const [isDemoMode, setIsDemoMode] = useState<boolean>(() =>
    process.env.NEXT_PUBLIC_SCARIOTH_DEMO === '1',
  );
  const [monitoredPairs, setMonitoredPairs] =
    useState<readonly string[]>(DEFAULT_PAIRS);
  const [minSpreadPercentage, setMinSpreadPercentage] = useState<number | null>(
    null,
  );

  const [selectedPair, setSelectedPair] = useState<string>('');
  const [selectedLimit, setSelectedLimit] = useState<number>(50);
  const [rows, setRows] = useState<OpportunityRow[]>([]);
  const [liveSessionCount, setLiveSessionCount] = useState<number>(0);

  const [wsState, setWsState] = useState<
    'connecting' | 'connected' | 'reconnecting'
  >('connecting');
  const [reconnectAttempts, setReconnectAttempts] = useState<number>(0);
  const [isLoadingHistory, setIsLoadingHistory] = useState<boolean>(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const demoHistoryRef = useRef<OpportunityRow[]>([]);
  const activeAbortRef = useRef<AbortController | null>(null);
  const selectedPairRef = useRef<string>(selectedPair);
  const selectedLimitRef = useRef<number>(selectedLimit);
  selectedPairRef.current = selectedPair;
  selectedLimitRef.current = selectedLimit;

  const ensurePairsSynced = useCallback((incomingPairs: readonly string[]) => {
    if (incomingPairs.length === 0) return;
    const normalized = incomingPairs.map((p) => p.trim().toUpperCase());
    setMonitoredPairs((prev) => {
      if (
        prev.length === normalized.length &&
        prev.every((val, i) => val === normalized[i])
      ) {
        return prev;
      }
      return normalized;
    });
  }, []);

  const loadHistory = useCallback(
    async (
      demoActive: boolean,
      pairFilter: string,
      limit: number,
      replaceExisting: boolean,
    ) => {
      if (activeAbortRef.current) {
        activeAbortRef.current.abort();
        activeAbortRef.current = null;
      }

      if (demoActive) {
        const filtered = pairFilter
          ? demoHistoryRef.current.filter((item) => item.pair === pairFilter)
          : demoHistoryRef.current;

        setRows((prev) =>
          mergeOpportunities(
            filtered.map((r) => ({ ...r, isNew: false })),
            replaceExisting ? [] : prev,
            limit,
          ),
        );
        setHistoryError(null);
        setIsLoadingHistory(false);
        return;
      }

      const controller = new AbortController();
      activeAbortRef.current = controller;

      setIsLoadingHistory(true);
      setHistoryError(null);
      if (replaceExisting) {
        setRows([]);
      }

      const params = new URLSearchParams({ limit: String(limit) });
      if (pairFilter) {
        params.set('pair', pairFilter);
      }

      try {
        const response = await fetch(
          `/api/opportunities?${params.toString()}`,
          { signal: controller.signal },
        );
        if (!response.ok) {
          throw new Error(`Servidor retornou status ${response.status}`);
        }

        const payload = (await response.json()) as OpportunitiesApiResponse;
        const historyRows: OpportunityRow[] = payload.data.map((item) => ({
          ...item,
          source: 'history',
          isNew: false,
        }));

        setRows((prev) =>
          mergeOpportunities(historyRows, replaceExisting ? [] : prev, limit),
        );
        setHistoryError(null);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        setHistoryError(
          'Não foi possível carregar o histórico do MongoDB. Verifique se o backend está online e tente novamente.',
        );
      } finally {
        if (activeAbortRef.current === controller) {
          activeAbortRef.current = null;
          setIsLoadingHistory(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    const store = marketStore.current;
    if (!store) return;

    const demoDetected = isDemoModeEnabled();
    setIsDemoMode(demoDetected);

    if (demoDetected) {
      const simulator = createDemoSimulator();
      setMinSpreadPercentage(DEMO_MIN_SPREAD_PERCENTAGE);
      setWsState('connected');
      setReconnectAttempts(0);

      const initialRows = simulator.createInitialOpportunities();
      demoHistoryRef.current = initialRows;
      void loadHistory(
        true,
        selectedPairRef.current,
        selectedLimitRef.current,
        true,
      );

      store.publishSnapshot(simulator.nextMarketSnapshot());

      const quoteInterval = window.setInterval(() => {
        store.publishSnapshot(simulator.nextMarketSnapshot());
      }, 1200);

      const oppInterval = window.setInterval(() => {
        const liveRow = simulator.nextLiveOpportunity();
        demoHistoryRef.current = [
          liveRow,
          ...demoHistoryRef.current.slice(0, 99),
        ];
        spreadPulseRef.current = 1;
        setLiveSessionCount((c) => c + 1);

        const activePair = selectedPairRef.current;
        const activeLimit = selectedLimitRef.current;
        if (!activePair || liveRow.pair === activePair) {
          setRows((prev) => {
            const cleared = prev.map((r) =>
              r.isNew ? { ...r, isNew: false } : r,
            );
            return mergeOpportunities([liveRow], cleared, activeLimit);
          });
        }
      }, 4500);

      return () => {
        window.clearInterval(quoteInterval);
        window.clearInterval(oppInterval);
      };
    }

    void loadHistory(
      false,
      selectedPairRef.current,
      selectedLimitRef.current,
      true,
    );

    let disposed = false;
    let activeSocket: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let attempts = 0;

    const connectWs = () => {
      if (disposed) return;

      const wsProtocol =
        window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${wsProtocol}//${window.location.host}/ws`;

      setWsState(attempts > 0 ? 'reconnecting' : 'connecting');
      const socket = new WebSocket(wsUrl);
      activeSocket = socket;

      socket.addEventListener('open', () => {
        if (disposed || activeSocket !== socket) return;
        const recovered = attempts > 0;
        attempts = 0;
        setReconnectAttempts(0);
        setWsState('connected');

        if (recovered) {
          void loadHistory(
            false,
            selectedPairRef.current,
            selectedLimitRef.current,
            false,
          );
        }
      });

      socket.addEventListener('message', (event: MessageEvent<string>) => {
        if (
          disposed ||
          activeSocket !== socket ||
          typeof event.data !== 'string'
        ) {
          return;
        }

        let msg: ServerWsMessage;
        try {
          msg = JSON.parse(event.data) as ServerWsMessage;
        } catch {
          return;
        }

        if (msg.type === 'welcome') {
          setMinSpreadPercentage(msg.minSpreadPercentage);
          ensurePairsSynced(msg.monitoredPairs);
          return;
        }

        if (msg.type === 'market_snapshot') {
          ensurePairsSynced(msg.pairs.map((p) => p.pair));
          store.publishSnapshot(msg);
          return;
        }

        if (msg.type === 'opportunity') {
          spreadPulseRef.current = 1;
          setLiveSessionCount((c) => c + 1);

          const activePair = selectedPairRef.current;
          const activeLimit = selectedLimitRef.current;
          if (!activePair || msg.data.pair === activePair) {
            const liveRow: OpportunityRow = {
              ...msg.data,
              source: 'live',
              isNew: true,
            };
            setRows((prev) => {
              const cleared = prev.map((r) =>
                r.isNew ? { ...r, isNew: false } : r,
              );
              return mergeOpportunities([liveRow], cleared, activeLimit);
            });
          }
        }
      });

      socket.addEventListener('close', () => {
        if (disposed || activeSocket !== socket) return;
        activeSocket = null;
        const delayMs = Math.min(1000 * 2 ** attempts, 15_000);
        attempts += 1;
        setReconnectAttempts(attempts);
        setWsState('reconnecting');

        reconnectTimer = window.setTimeout(() => {
          reconnectTimer = null;
          connectWs();
        }, delayMs);
      });
    };

    connectWs();

    return () => {
      disposed = true;
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      if (activeSocket) {
        activeSocket.close();
      }
      if (activeAbortRef.current) {
        activeAbortRef.current.abort();
      }
    };
  }, [ensurePairsSynced, loadHistory]);

  const handleSelectPair = useCallback(
    (nextPair: string) => {
      if (nextPair === selectedPairRef.current) return;
      setSelectedPair(nextPair);
      void loadHistory(isDemoMode, nextPair, selectedLimitRef.current, true);
    },
    [isDemoMode, loadHistory],
  );

  const handleSelectLimit = useCallback(
    (nextLimit: number) => {
      if (!Number.isFinite(nextLimit) || nextLimit <= 0) return;
      setSelectedLimit(nextLimit);
      void loadHistory(isDemoMode, selectedPairRef.current, nextLimit, true);
    },
    [isDemoMode, loadHistory],
  );

  const handleRefresh = useCallback(() => {
    void loadHistory(
      isDemoMode,
      selectedPairRef.current,
      selectedLimitRef.current,
      false,
    );
  }, [isDemoMode, loadHistory]);

  return (
    <>
      <LiquidityFieldCanvas spreadPulseRef={spreadPulseRef} />
      <ScrollProgressBar />

      <main id="main-content">
        <EditorialHero />

        <section id="scanner" aria-label="Painel Scarioth" className="min-h-screen bg-black">
          <MarketTopologySection
            marketStore={marketStore.current}
            monitoredPairs={monitoredPairs}
          />

          <OrderBookTapeSection
            rows={rows}
            liveSessionCount={liveSessionCount}
            minSpreadPercentage={minSpreadPercentage}
            monitoredPairs={monitoredPairs}
            selectedPair={selectedPair}
            selectedLimit={selectedLimit}
            isDemoMode={isDemoMode}
            wsState={wsState}
            reconnectAttempts={reconnectAttempts}
            isLoadingHistory={isLoadingHistory}
            historyError={historyError}
            onSelectPair={handleSelectPair}
            onSelectLimit={handleSelectLimit}
            onRefresh={handleRefresh}
          />
        </section>
      </main>
    </>
  );
}
