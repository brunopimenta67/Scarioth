import { describe, expect, it, vi } from 'vitest';
import { MarketFeedStore } from '../client/marketStore.js';
import type { MarketSnapshotMessage } from '../client/types.js';

function makeSnapshot(
  timestamp: string,
  btcBinanceBid: number,
  ethBinanceBid: number,
): MarketSnapshotMessage {
  return {
    type: 'market_snapshot',
    timestamp,
    exchanges: {
      binance: { state: 'connected', isStale: false, reconnectAttempts: 0 },
      kraken: { state: 'connected', isStale: false, reconnectAttempts: 0 },
    },
    pairs: [
      {
        pair: 'BTCUSDT',
        binance: { bid: btcBinanceBid, ask: btcBinanceBid + 1, ageMs: 18 },
        kraken: { bid: 94830, ask: 94832, ageMs: 28 },
        isFresh: true,
        bestSpreadPercentage: 0.01,
        bestDirection: { buyExchange: 'binance', sellExchange: 'kraken' },
      },
      {
        pair: 'ETHUSDT',
        binance: { bid: ethBinanceBid, ask: ethBinanceBid + 0.5, ageMs: 20 },
        kraken: { bid: 3320, ask: 3321, ageMs: 32 },
        isFresh: true,
        bestSpreadPercentage: 0.012,
        bestDirection: { buyExchange: 'binance', sellExchange: 'kraken' },
      },
    ],
  };
}

describe('MarketFeedStore (isolamento de ticks sem re-render em cascata)', () => {
  it('notifica apenas os pares cuja cotação realmente mudou e calcula direção/revisão', () => {
    const store = new MarketFeedStore();
    const btcListener = vi.fn();
    const ethListener = vi.fn();
    const krakenBtcListener = vi.fn();

    const unsubBtc = store.subscribeQuote('binance', 'BTCUSDT')(btcListener);
    const unsubEth = store.subscribeQuote('binance', 'ETHUSDT')(ethListener);
    const unsubKrkBtc = store.subscribeQuote('kraken', 'BTCUSDT')(krakenBtcListener);

    store.publishSnapshot(makeSnapshot('2026-11-29T03:00:00.000Z', 94800, 3315));
    expect(btcListener).toHaveBeenCalledTimes(1);
    expect(ethListener).toHaveBeenCalledTimes(1);
    expect(krakenBtcListener).toHaveBeenCalledTimes(1);

    // Segundo snapshot: apenas BTC na Binance sobe; ETH e Kraken permanecem idênticos
    store.publishSnapshot(makeSnapshot('2026-11-29T03:00:01.000Z', 94812, 3315));
    expect(btcListener).toHaveBeenCalledTimes(2);
    expect(ethListener).toHaveBeenCalledTimes(1);
    expect(krakenBtcListener).toHaveBeenCalledTimes(1);

    const btcSlice = store.getQuoteSlice('binance', 'BTCUSDT');
    expect(btcSlice.bid).toBe(94812);
    expect(btcSlice.direction).toBe(1);
    expect(btcSlice.revision).toBe(1);

    // Terceiro snapshot: BTC na Binance cai
    store.publishSnapshot(makeSnapshot('2026-11-29T03:00:02.000Z', 94795, 3315));
    const btcDownSlice = store.getQuoteSlice('binance', 'BTCUSDT');
    expect(btcDownSlice.direction).toBe(-1);
    expect(btcDownSlice.revision).toBe(2);

    unsubBtc();
    unsubEth();
    unsubKrkBtc();
  });
});
