import type {
  ExchangeConnectionState,
  ExchangeMarketQuote,
  ExchangeName,
  MarketPairSnapshot,
  MarketSnapshotMessage,
} from './types.js';

export interface ExchangeSlice {
  state: ExchangeConnectionState;
  isStale: boolean;
  minAgeMs: number | null;
}

export interface PairQuoteSlice {
  bid: number | null;
  ask: number | null;
  ageMs: number | null;
  direction: -1 | 0 | 1;
  revision: number;
}

const DEFAULT_EXCHANGE_SLICE: ExchangeSlice = {
  state: 'connecting',
  isStale: false,
  minAgeMs: null,
};

const DEFAULT_QUOTE_SLICE: PairQuoteSlice = {
  bid: null,
  ask: null,
  ageMs: null,
  direction: 0,
  revision: 0,
};

type Listener = () => void;

export class MarketFeedStore {
  private timestampIso: string | null = null;
  private readonly exchanges: Record<ExchangeName, ExchangeSlice> = {
    binance: { ...DEFAULT_EXCHANGE_SLICE },
    kraken: { ...DEFAULT_EXCHANGE_SLICE },
  };
  private readonly quotes = new Map<string, PairQuoteSlice>();

  private readonly timestampListeners = new Set<Listener>();
  private readonly exchangeListeners: Record<ExchangeName, Set<Listener>> = {
    binance: new Set(),
    kraken: new Set(),
  };
  private readonly quoteListeners = new Map<string, Set<Listener>>();

  public getTimestamp = (): string | null => this.timestampIso;

  public subscribeTimestamp = (listener: Listener): (() => void) => {
    this.timestampListeners.add(listener);
    return () => {
      this.timestampListeners.delete(listener);
    };
  };

  public getExchangeSlice = (exchange: ExchangeName): ExchangeSlice => this.exchanges[exchange];

  public subscribeExchange =
    (exchange: ExchangeName) =>
    (listener: Listener): (() => void) => {
      this.exchangeListeners[exchange].add(listener);
      return () => {
        this.exchangeListeners[exchange].delete(listener);
      };
    };

  public getQuoteSlice = (exchange: ExchangeName, pair: string): PairQuoteSlice => {
    const key = `${exchange}:${pair}`;
    return this.quotes.get(key) ?? DEFAULT_QUOTE_SLICE;
  };

  public subscribeQuote =
    (exchange: ExchangeName, pair: string) =>
    (listener: Listener): (() => void) => {
      const key = `${exchange}:${pair}`;
      let set = this.quoteListeners.get(key);
      if (!set) {
        set = new Set();
        this.quoteListeners.set(key, set);
      }
      set.add(listener);
      return () => {
        set?.delete(listener);
      };
    };

  public publishSnapshot(msg: MarketSnapshotMessage): void {
    if (msg.timestamp !== this.timestampIso) {
      this.timestampIso = msg.timestamp;
      for (const listener of this.timestampListeners) {
        listener();
      }
    }

    for (const exchange of ['binance', 'kraken'] as const) {
      const nextMinAge = computeMinAge(msg.pairs, exchange);
      const exInfo = msg.exchanges[exchange];
      const prev = this.exchanges[exchange];

      if (
        prev.state !== exInfo.state ||
        prev.isStale !== exInfo.isStale ||
        prev.minAgeMs !== nextMinAge
      ) {
        this.exchanges[exchange] = {
          state: exInfo.state,
          isStale: exInfo.isStale,
          minAgeMs: nextMinAge,
        };
        for (const listener of this.exchangeListeners[exchange]) {
          listener();
        }
      }
    }

    for (const item of msg.pairs) {
      this.updatePairExchangeQuote('binance', item.pair, item.binance);
      this.updatePairExchangeQuote('kraken', item.pair, item.kraken);
    }
  }

  private updatePairExchangeQuote(
    exchange: ExchangeName,
    pair: string,
    quote: ExchangeMarketQuote | null,
  ): void {
    const key = `${exchange}:${pair}`;
    const prev = this.quotes.get(key) ?? DEFAULT_QUOTE_SLICE;
    const nextBid = quote ? quote.bid : null;
    const nextAsk = quote ? quote.ask : null;
    const nextAge = quote ? quote.ageMs : null;

    if (prev.bid === nextBid && prev.ask === nextAsk && prev.ageMs === nextAge) {
      return;
    }

    let direction: -1 | 0 | 1 = 0;
    if (prev.bid !== null && nextBid !== null && nextBid !== prev.bid) {
      direction = nextBid > prev.bid ? 1 : -1;
    }

    this.quotes.set(key, {
      bid: nextBid,
      ask: nextAsk,
      ageMs: nextAge,
      direction,
      revision: direction !== 0 ? prev.revision + 1 : prev.revision,
    });

    const listeners = this.quoteListeners.get(key);
    if (listeners) {
      for (const listener of listeners) {
        listener();
      }
    }
  }
}

function computeMinAge(
  pairs: readonly MarketPairSnapshot[],
  exchange: ExchangeName,
): number | null {
  let minAge: number | null = null;
  for (const item of pairs) {
    const q = item[exchange];
    if (q && (minAge === null || q.ageMs < minAge)) {
      minAge = q.ageMs;
    }
  }
  return minAge;
}
