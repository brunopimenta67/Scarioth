import type {
  ExchangeMarketQuote,
  ExchangeName,
  MarketPairSnapshot,
  MarketSnapshotMessage,
  OpportunityRow,
} from './types.js';

export const DEMO_MIN_SPREAD_PERCENTAGE = 0.01;

export interface DemoModeContext {
  hostname: string;
  protocol: string;
  search: string;
  documentMode?: string;
}

/**
 * Detecta se o painel está rodando em modo vitrine (GitHub Pages, arquivo local ou ?demo=1),
 * mantendo o modo local padrão conectado ao backend quando servido em 127.0.0.1 / localhost.
 */
export function isDemoModeEnabled(ctx?: DemoModeContext): boolean {
  const documentMode =
    ctx?.documentMode ??
    (typeof document !== 'undefined' ? document.documentElement?.dataset.mode : undefined);
  const hostname =
    ctx?.hostname ?? (typeof window !== 'undefined' ? window.location.hostname : '');
  const protocol =
    ctx?.protocol ?? (typeof window !== 'undefined' ? window.location.protocol : '');
  const search = ctx?.search ?? (typeof window !== 'undefined' ? window.location.search : '');

  if (search) {
    const params = new URLSearchParams(search);
    if (params.get('demo') === '0') {
      return false;
    }
    if (params.get('demo') === '1') {
      return true;
    }
  }

  if (documentMode === 'demo') {
    return true;
  }

  if (
    typeof process !== 'undefined' &&
    process.env?.NEXT_PUBLIC_SCARIOTH_DEMO === '1' &&
    !ctx
  ) {
    return true;
  }

  if (hostname.toLowerCase().endsWith('.github.io')) {
    return true;
  }

  if (protocol === 'file:') {
    return true;
  }

  return false;
}

interface PairSimConfig {
  pair: string;
  anchorMid: number;
  spreadWidth: number;
  stepSize: number;
  decimals: number;
}

const DEMO_PAIR_CONFIGS: readonly PairSimConfig[] = [
  { pair: 'BTCUSDT', anchorMid: 94820.5, spreadWidth: 11.5, stepSize: 16.0, decimals: 2 },
  { pair: 'ETHUSDT', anchorMid: 3318.4, spreadWidth: 0.85, stepSize: 1.4, decimals: 2 },
  { pair: 'SOLUSDT', anchorMid: 242.85, spreadWidth: 0.08, stepSize: 0.22, decimals: 2 },
];

interface PairLiveState {
  config: PairSimConfig;
  binanceMid: number;
  krakenMid: number;
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function buildQuote(
  mid: number,
  spreadWidth: number,
  decimals: number,
  ageMs: number,
): ExchangeMarketQuote {
  const halfSpread = spreadWidth / 2;
  const bid = roundTo(Math.max(0.01, mid - halfSpread), decimals);
  const ask = roundTo(Math.max(bid, mid + halfSpread), decimals);
  return { bid, ask, ageMs };
}

function computeSpreadFromQuotes(
  binance: ExchangeMarketQuote,
  kraken: ExchangeMarketQuote,
): {
  bestDirection: { buyExchange: ExchangeName; sellExchange: ExchangeName };
  bestSpreadPercentage: number;
  buyPrice: number;
  sellPrice: number;
  spreadAbsolute: number;
} {
  const binToKrkAbs = kraken.bid - binance.ask;
  const binToKrkPct = (binToKrkAbs / binance.ask) * 100;

  const krkToBinAbs = binance.bid - kraken.ask;
  const krkToBinPct = (krkToBinAbs / kraken.ask) * 100;

  if (binToKrkPct >= krkToBinPct) {
    return {
      bestDirection: { buyExchange: 'binance', sellExchange: 'kraken' },
      bestSpreadPercentage: binToKrkPct,
      buyPrice: binance.ask,
      sellPrice: kraken.bid,
      spreadAbsolute: binToKrkAbs,
    };
  }

  return {
    bestDirection: { buyExchange: 'kraken', sellExchange: 'binance' },
    bestSpreadPercentage: krkToBinPct,
    buyPrice: kraken.ask,
    sellPrice: binance.bid,
    spreadAbsolute: krkToBinAbs,
  };
}

export interface DemoSimulator {
  nextMarketSnapshot: (nowMs?: number) => MarketSnapshotMessage;
  createInitialOpportunities: (nowMs?: number) => OpportunityRow[];
  nextLiveOpportunity: (nowMs?: number) => OpportunityRow;
}

/**
 * Simulador determinístico/realista para o painel web em modo vitrine,
 * alimentando o grafo radial (Page 2) e a tabela de oportunidades sem exigir backend ativo.
 */
export function createDemoSimulator(): DemoSimulator {
  const pairStates: PairLiveState[] = DEMO_PAIR_CONFIGS.map((config, idx) => ({
    config,
    binanceMid: config.anchorMid,
    krakenMid: config.anchorMid + (idx % 2 === 0 ? config.spreadWidth * 1.4 : -config.spreadWidth * 1.2),
  }));

  let oppCounter = 0;

  function stepMid(current: number, anchor: number, stepSize: number): number {
    const pullToAnchor = (anchor - current) * 0.08;
    const randomMove = (Math.random() - 0.5) * 2 * stepSize;
    return Math.max(1, current + pullToAnchor + randomMove);
  }

  function nextMarketSnapshot(nowMs: number = Date.now()): MarketSnapshotMessage {
    const pairs: MarketPairSnapshot[] = pairStates.map((st, idx) => {
      st.binanceMid = stepMid(st.binanceMid, st.config.anchorMid, st.config.stepSize);
      st.krakenMid = stepMid(st.krakenMid, st.config.anchorMid, st.config.stepSize * 1.05);

      const binAge = 14 + Math.floor(Math.random() * 14) + idx * 2;
      const krkAge = 24 + Math.floor(Math.random() * 16) + idx * 2;

      const binance = buildQuote(
        st.binanceMid,
        st.config.spreadWidth,
        st.config.decimals,
        binAge,
      );
      const kraken = buildQuote(
        st.krakenMid,
        st.config.spreadWidth * 1.15,
        st.config.decimals,
        krkAge,
      );

      const spreadInfo = computeSpreadFromQuotes(binance, kraken);

      return {
        pair: st.config.pair,
        binance,
        kraken,
        isFresh: true,
        bestSpreadPercentage: spreadInfo.bestSpreadPercentage,
        bestDirection: spreadInfo.bestDirection,
      };
    });

    return {
      type: 'market_snapshot',
      timestamp: new Date(nowMs).toISOString(),
      exchanges: {
        binance: { state: 'connected', isStale: false, reconnectAttempts: 0 },
        kraken: { state: 'connected', isStale: false, reconnectAttempts: 0 },
      },
      pairs,
    };
  }

  function buildOpportunityRow(
    stateItem: PairLiveState,
    timestampMs: number,
    source: 'history' | 'live',
    preferDirectionFlip: boolean,
  ): OpportunityRow {
    const { config } = stateItem;
    const buyExchange: ExchangeName = preferDirectionFlip ? 'kraken' : 'binance';
    const sellExchange: ExchangeName = buyExchange === 'binance' ? 'kraken' : 'binance';

    const baseBid = stateItem.binanceMid;
    const buyPrice = roundTo(baseBid, config.decimals);
    const targetPct = 0.015 + Math.random() * 0.065;
    const rawAbs = Math.max(0.02, buyPrice * (targetPct / 100));
    const sellPrice = roundTo(buyPrice + rawAbs, Math.max(config.decimals, 2));
    const spreadAbsolute = Math.max(0.01, sellPrice - buyPrice);
    const spreadPercentage = (spreadAbsolute / buyPrice) * 100;

    oppCounter += 1;
    return {
      id: `demo-${timestampMs}-${oppCounter}`,
      timestamp: new Date(timestampMs).toISOString(),
      pair: config.pair,
      buyExchange,
      sellExchange,
      buyPrice,
      sellPrice,
      spreadAbsolute,
      spreadPercentage,
      source,
      isNew: source === 'live',
    };
  }

  function createInitialOpportunities(nowMs: number = Date.now()): OpportunityRow[] {
    const rows: OpportunityRow[] = [];
    for (let i = 0; i < 12; i += 1) {
      const stateItem = pairStates[i % pairStates.length];
      if (!stateItem) {
        continue;
      }
      const ts = nowMs - (i + 1) * 48_000 - Math.floor(Math.random() * 12_000);
      rows.push(buildOpportunityRow(stateItem, ts, 'history', i % 2 === 1));
    }
    return rows.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
  }

  function nextLiveOpportunity(nowMs: number = Date.now()): OpportunityRow {
    const idx = Math.floor(Math.random() * pairStates.length);
    const stateItem = pairStates[idx] ?? pairStates[0];
    if (!stateItem) {
      return {
        id: `demo-${nowMs}-fallback`,
        timestamp: new Date(nowMs).toISOString(),
        pair: 'BTCUSDT',
        buyExchange: 'binance',
        sellExchange: 'kraken',
        buyPrice: 94820.5,
        sellPrice: 94865.2,
        spreadAbsolute: 44.7,
        spreadPercentage: (44.7 / 94820.5) * 100,
        source: 'live',
        isNew: true,
      };
    }

    return buildOpportunityRow(stateItem, nowMs, 'live', Math.random() > 0.5);
  }

  return {
    nextMarketSnapshot,
    createInitialOpportunities,
    nextLiveOpportunity,
  };
}
