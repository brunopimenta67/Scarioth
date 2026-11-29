'use client';

import { motion, useReducedMotion } from 'motion/react';
import React, { useMemo } from 'react';
import {
  formatLocalTime,
  formatPairDisplay,
  formatPrice,
  formatSpreadAbsolute,
  formatSpreadPercentage,
  getOpportunityDedupKey,
} from '../../client/formatters';
import type { ExchangeName, OpportunityRow } from '../../client/types';

const ROW_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

function formatExchangeLabel(exchange: ExchangeName): string {
  return exchange === 'binance' ? 'Binance' : 'Kraken';
}

export interface OrderBookTapeSectionProps {
  rows: readonly OpportunityRow[];
  liveSessionCount: number;
  minSpreadPercentage: number | null;
  monitoredPairs: readonly string[];
  selectedPair: string;
  selectedLimit: number;
  isDemoMode: boolean;
  wsState: 'connecting' | 'connected' | 'reconnecting';
  reconnectAttempts: number;
  isLoadingHistory: boolean;
  historyError: string | null;
  onSelectPair: (pair: string) => void;
  onSelectLimit: (limit: number) => void;
  onRefresh: () => void;
}

export function OrderBookTapeSection({
  rows,
  liveSessionCount,
  minSpreadPercentage,
  monitoredPairs,
  selectedPair,
  selectedLimit,
  isDemoMode,
  wsState,
  reconnectAttempts,
  isLoadingHistory,
  historyError,
  onSelectPair,
  onSelectLimit,
  onRefresh,
}: OrderBookTapeSectionProps) {
  const prefersReducedMotion = useReducedMotion();

  const maxSpread = useMemo(() => {
    if (rows.length === 0) return null;
    return Math.max(...rows.map((r) => r.spreadPercentage));
  }, [rows]);

  let wsDotClass = 'bg-neutral-500';
  let wsLabelText = 'Painel WS: Conectando...';

  if (isDemoMode) {
    wsDotClass = 'bg-neutral-200';
    wsLabelText = 'Modo Demo: Simulação visual';
  } else if (wsState === 'connected') {
    wsDotClass = 'bg-neutral-200';
    wsLabelText = 'Painel WS: Ao vivo';
  } else if (wsState === 'reconnecting') {
    wsDotClass = 'bg-neutral-400 animate-pulse';
    wsLabelText = `Painel WS: Reconectando (${reconnectAttempts})...`;
  }

  return (
    <div className="relative z-10 border-t border-white/10 bg-black">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-10">
        <div
          id="demo-mode-banner"
          className={`mb-4 rounded-xl border border-white/20 bg-white/5 px-4 py-3 text-xs text-neutral-200 ${
            isDemoMode ? '' : 'hidden'
          }`}
        >
          <strong className="font-semibold text-white">
            Modo Demonstração (Painel Web):
          </strong>{' '}
          esta versão online usa cotações e oportunidades simuladas apenas para
          demonstrar o funcionamento visual do Scarioth. Para ver o motor real em
          operação com WebSockets da Binance/Kraken, Redis e MongoDB Time-Series,
          clone o repositório no{' '}
          <a
            href="https://github.com/brunopimenta67/Scarioth"
            target="_blank"
            rel="noreferrer"
            className="font-medium text-white underline underline-offset-2 hover:text-neutral-300"
          >
            GitHub
          </a>{' '}
          e execute localmente.
        </div>

        <aside className="rounded-xl border border-white/10 bg-zinc-950/80 px-4 py-3 text-xs text-neutral-300">
          <strong className="font-semibold text-white">
            Scanner Educacional:
          </strong>{' '}
          O Scarioth apenas monitora e registra oportunidades de spread entre
          Binance e Kraken. Ele não executa ordens reais e não considera taxas
          de corretagem (~0,1% por lado), latência de rede, profundidade do
          livro de ofertas ou slippage.
        </aside>

        {/* Faixa de KPIs idêntica ao primeiro painel */}
        <section
          aria-label="Métricas da sessão"
          className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4"
        >
          <div className="rounded-xl border border-white/10 bg-zinc-950/80 p-4">
            <p className="text-xs font-medium text-neutral-400">
              Ao vivo na sessão
            </p>
            <p
              id="kpi-live-count"
              className="mt-1 text-2xl font-bold tabular-nums text-white"
            >
              {liveSessionCount}
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-zinc-950/80 p-4">
            <p className="text-xs font-medium text-neutral-400">
              Exibidas na tabela
            </p>
            <p
              id="kpi-history-count"
              className="mt-1 text-2xl font-bold tabular-nums text-white"
            >
              {rows.length}
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-zinc-950/80 p-4">
            <p className="text-xs font-medium text-neutral-400">
              Maior spread listado
            </p>
            <p
              id="kpi-best-spread"
              className="mt-1 text-2xl font-bold tabular-nums text-neutral-200"
            >
              {maxSpread !== null ? formatSpreadPercentage(maxSpread) : '--'}
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-zinc-950/80 p-4">
            <p className="text-xs font-medium text-neutral-400">
              Spread mínimo (regra)
            </p>
            <p
              id="kpi-min-spread"
              className="mt-1 text-2xl font-bold tabular-nums text-neutral-200"
            >
              {minSpreadPercentage !== null
                ? `${minSpreadPercentage.toFixed(2)}%`
                : '--'}
            </p>
          </div>
        </section>

        {/* Histórico + Feed de Oportunidades */}
        <section
          id="opportunities"
          aria-labelledby="opportunities-heading"
          className="mt-8 rounded-2xl border border-white/10 bg-zinc-950/70 p-5"
        >
          <div className="flex flex-col gap-4 border-b border-white/10 pb-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-3">
                <h2
                  id="opportunities-heading"
                  className="text-lg font-semibold text-white"
                >
                  Oportunidades de Arbitragem
                </h2>

                <div
                  id="ws-status-badge"
                  aria-live="polite"
                  className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/70 px-3 py-1 text-xs font-medium text-neutral-300"
                >
                  <span data-dot="" className={`h-2 w-2 rounded-full ${wsDotClass}`} />
                  <span data-label="">{wsLabelText}</span>
                </div>
              </div>
              <p className="text-xs text-neutral-400">
                Combina eventos recebidos ao vivo via WebSocket com o histórico
                persistido no MongoDB Time-Series.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                id="pair-filters"
                role="group"
                aria-label="Filtrar oportunidades por par"
                className="inline-flex rounded-lg border border-white/15 bg-black p-1"
              >
                {[
                  { value: '', label: 'Todos' },
                  ...monitoredPairs.map((p) => ({
                    value: p,
                    label: formatPairDisplay(p),
                  })),
                ].map((item) => {
                  const isActive = item.value === selectedPair;
                  return (
                    <button
                      key={item.value || 'all'}
                      type="button"
                      data-pair={item.value}
                      aria-pressed={isActive}
                      onClick={() => onSelectPair(item.value)}
                      className={
                        isActive
                          ? 'rounded-md bg-white/15 px-3 py-1.5 text-xs font-semibold text-white transition'
                          : 'rounded-md px-3 py-1.5 text-xs font-medium text-neutral-400 transition hover:text-white'
                      }
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <label className="flex items-center gap-1.5 text-xs text-neutral-400">
                <span>Limite</span>
                <select
                  id="limit-select"
                  value={selectedLimit}
                  onChange={(e) => onSelectLimit(Number(e.target.value))}
                  className="rounded-lg border border-white/15 bg-black px-2.5 py-1.5 text-xs text-neutral-200 focus:border-white/40 focus:outline-none"
                >
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </label>

              <button
                id="refresh-btn"
                type="button"
                onClick={onRefresh}
                className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-neutral-200 transition hover:border-white/30 hover:bg-white/10"
              >
                Atualizar
              </button>
            </div>
          </div>

          {isLoadingHistory && (
            <div id="loading-indicator" className="mt-4 text-xs text-neutral-400">
              Carregando histórico do MongoDB...
            </div>
          )}

          {historyError && (
            <div
              id="error-banner"
              role="alert"
              className="mt-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300"
            >
              {historyError}
            </div>
          )}

          {!isLoadingHistory && rows.length === 0 && (
            <div
              id="empty-state"
              className="mt-4 rounded-lg border border-white/10 bg-black/60 px-4 py-8 text-center text-sm text-neutral-400"
            >
              Nenhuma oportunidade registrada para o filtro atual ainda. Assim
              que o spread superar o mínimo configurado, ela aparecerá aqui em
              tempo real.
            </div>
          )}

          {rows.length > 0 && (
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full divide-y divide-white/10 text-left text-sm">
                <thead>
                  <tr className="text-xs uppercase tracking-wider text-neutral-400">
                    <th className="py-3 pr-4 font-medium">Horário</th>
                    <th className="py-3 pr-4 font-medium">Par</th>
                    <th className="py-3 pr-4 font-medium">
                      Rota (Compra &rarr; Venda)
                    </th>
                    <th className="py-3 pr-4 text-right font-medium">
                      Compra (Ask)
                    </th>
                    <th className="py-3 pr-4 text-right font-medium">
                      Venda (Bid)
                    </th>
                    <th className="py-3 pr-4 text-right font-medium">
                      Spread Abs.
                    </th>
                    <th className="py-3 pr-4 text-right font-medium">
                      Spread (%)
                    </th>
                    <th className="py-3 font-medium">Origem</th>
                  </tr>
                </thead>
                <tbody
                  id="opportunities-tbody"
                  className="divide-y divide-white/10 text-neutral-200"
                >
                  {rows.map((row) => {
                    const key = getOpportunityDedupKey(row);
                    return (
                      <motion.tr
                        key={key}
                        initial={
                          row.isNew && !prefersReducedMotion
                            ? { opacity: 0, y: -6 }
                            : false
                        }
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.22, ease: ROW_EASE }}
                        className={
                          row.isNew
                            ? 'animate-row-flash'
                            : 'transition-colors hover:bg-white/5'
                        }
                      >
                        <td className="whitespace-nowrap py-3 pr-4 font-mono text-xs text-neutral-400">
                          {formatLocalTime(row.timestamp)}
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4 font-semibold text-white">
                          {formatPairDisplay(row.pair)}
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4 text-xs text-neutral-300">
                          {`${formatExchangeLabel(row.buyExchange)} -> ${formatExchangeLabel(row.sellExchange)}`}
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4 text-right font-mono text-xs tabular-nums text-neutral-300">
                          {formatPrice(row.buyPrice)}
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4 text-right font-mono text-xs tabular-nums text-neutral-300">
                          {formatPrice(row.sellPrice)}
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4 text-right font-mono text-xs tabular-nums text-neutral-200">
                          {formatSpreadAbsolute(row.spreadAbsolute)}
                        </td>
                        <td className="whitespace-nowrap py-3 pr-4 text-right font-mono text-xs font-bold tabular-nums text-white">
                          {formatSpreadPercentage(row.spreadPercentage)}
                        </td>
                        <td className="whitespace-nowrap py-3">
                          <span
                            className={
                              row.source === 'live'
                                ? 'rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-white'
                                : 'rounded-full bg-white/5 px-2.5 py-0.5 text-[11px] font-medium text-neutral-300'
                            }
                          >
                            {row.source === 'live' ? 'Ao vivo' : 'Histórico'}
                          </span>
                        </td>
                      </motion.tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
