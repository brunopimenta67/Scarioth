import { describe, expect, it } from 'vitest';
import {
  DEMO_MIN_SPREAD_PERCENTAGE,
  createDemoSimulator,
  isDemoModeEnabled,
} from '../client/demoMode.js';

describe('client/demoMode', () => {
  it('ativa o modo demo para GitHub Pages, ?demo=1, file:// ou data-mode="demo", mantendo localhost em modo real', () => {
    expect(
      isDemoModeEnabled({
        hostname: 'brunopimenta67.github.io',
        protocol: 'https:',
        search: '',
      }),
    ).toBe(true);

    expect(
      isDemoModeEnabled({
        hostname: '127.0.0.1',
        protocol: 'http:',
        search: '?demo=1',
      }),
    ).toBe(true);

    expect(
      isDemoModeEnabled({
        hostname: '',
        protocol: 'file:',
        search: '',
      }),
    ).toBe(true);

    expect(
      isDemoModeEnabled({
        hostname: 'custom.example.com',
        protocol: 'https:',
        search: '',
        documentMode: 'demo',
      }),
    ).toBe(true);

    expect(
      isDemoModeEnabled({
        hostname: '127.0.0.1',
        protocol: 'http:',
        search: '',
      }),
    ).toBe(false);
  });

  it('gera snapshots de mercado válidos para BTCUSDT, ETHUSDT e SOLUSDT sem valores negativos', () => {
    const sim = createDemoSimulator();
    const snap = sim.nextMarketSnapshot(1_700_000_000_000);

    expect(snap.type).toBe('market_snapshot');
    expect(snap.exchanges.binance.state).toBe('connected');
    expect(snap.exchanges.kraken.state).toBe('connected');
    expect(snap.pairs.map((p) => p.pair)).toEqual(['BTCUSDT', 'ETHUSDT', 'SOLUSDT']);

    for (const item of snap.pairs) {
      expect(item.binance).not.toBeNull();
      expect(item.kraken).not.toBeNull();
      expect(item.binance!.bid).toBeGreaterThan(0);
      expect(item.binance!.ask).toBeGreaterThanOrEqual(item.binance!.bid);
      expect(item.binance!.ageMs).toBeGreaterThanOrEqual(0);
      expect(item.kraken!.bid).toBeGreaterThan(0);
      expect(item.kraken!.ask).toBeGreaterThanOrEqual(item.kraken!.bid);
      expect(item.kraken!.ageMs).toBeGreaterThanOrEqual(0);
    }
  });

  it('gera histórico inicial e oportunidades ao vivo consistentes acima do spread mínimo', () => {
    const sim = createDemoSimulator();
    const history = sim.createInitialOpportunities(1_700_000_000_000);

    expect(history).toHaveLength(12);
    for (const row of history) {
      expect(row.source).toBe('history');
      expect(row.buyExchange).not.toBe(row.sellExchange);
      expect(row.spreadAbsolute).toBeGreaterThan(0);
      expect(row.spreadPercentage).toBeGreaterThanOrEqual(DEMO_MIN_SPREAD_PERCENTAGE);
    }

    const live = sim.nextLiveOpportunity(1_700_000_005_000);
    expect(live.source).toBe('live');
    expect(live.isNew).toBe(true);
    expect(live.buyExchange).not.toBe(live.sellExchange);
    expect(live.spreadAbsolute).toBeGreaterThan(0);
    expect(live.spreadPercentage).toBeGreaterThanOrEqual(DEMO_MIN_SPREAD_PERCENTAGE);
  });
});
