import { useEffect, useRef, useState } from 'react';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import type { PricePoint, StockMetadata, StockPrice } from '../types/trading';
import { api, ApiError } from '../services/api';

const MAX_HISTORY_POINTS = 60;

export type TickDirection = 'up' | 'down' | 'flat';

interface StreamState {
  stocks: Record<string, StockPrice>;
  metadata: Record<string, StockMetadata>;
  history: Record<string, PricePoint[]>;
  flashes: Record<string, TickDirection>;
  wsConnected: boolean;
  loading: boolean;
  error: string | null;
}

export function useMarketStream(token: string | null, onUnauthorized: () => void) {
  const [state, setState] = useState<StreamState>({
    stocks: {},
    metadata: {},
    history: {},
    flashes: {},
    wsConnected: false,
    loading: true,
    error: null,
  });

  const symbolsKeyRef = useRef<string>('');
  const clientRef = useRef<Client | null>(null);
  const flashTimersRef = useRef<Record<string, number>>({});

  const applyTick = (incoming: StockPrice) => {
    setState((prev) => {
      const existing = prev.stocks[incoming.symbol];
      const direction: TickDirection = !existing
        ? 'flat'
        : incoming.price > existing.price
          ? 'up'
          : incoming.price < existing.price
            ? 'down'
            : 'flat';

      const prevHist = prev.history[incoming.symbol] ?? [];
      const lastPoint = prevHist[prevHist.length - 1];
      const shouldAppend =
        !lastPoint || lastPoint.timestamp !== incoming.timestamp || lastPoint.price !== incoming.price;

      const nextHist = shouldAppend
        ? [...prevHist, { price: incoming.price, timestamp: incoming.timestamp }].slice(
            -MAX_HISTORY_POINTS
          )
        : prevHist;

      return {
        ...prev,
        stocks: {
          ...prev.stocks,
          [incoming.symbol]: incoming,
        },
        history: {
          ...prev.history,
          [incoming.symbol]: nextHist,
        },
        flashes:
          direction !== 'flat'
            ? { ...prev.flashes, [incoming.symbol]: direction }
            : prev.flashes,
      };
    });

    if (flashTimersRef.current[incoming.symbol]) {
      window.clearTimeout(flashTimersRef.current[incoming.symbol]);
    }
    flashTimersRef.current[incoming.symbol] = window.setTimeout(() => {
      setState((prev) => ({
        ...prev,
        flashes: { ...prev.flashes, [incoming.symbol]: 'flat' },
      }));
    }, 650);
  };

  useEffect(() => {
    if (!token) {
      setState({
        stocks: {},
        metadata: {},
        history: {},
        flashes: {},
        wsConnected: false,
        loading: false,
        error: null,
      });
      return;
    }

    let cancelled = false;

    const connectWebSocket = (symbols: string[]) => {
      if (clientRef.current) {
        clientRef.current.deactivate();
      }

      const wsEndpoint = import.meta.env.VITE_WS_URL ?? '/websocket';
      const client = new Client({
        webSocketFactory: () => new SockJS(wsEndpoint) as WebSocket,
        reconnectDelay: 3000,
        heartbeatIncoming: 10000,
        heartbeatOutgoing: 10000,
        onConnect: () => {
          if (cancelled) return;
          setState((prev) => ({ ...prev, wsConnected: true }));
          symbols.forEach((sym) => {
            client.subscribe(`/topic/prices/${sym}`, (message) => {
              try {
                const payload = JSON.parse(message.body) as StockPrice;
                applyTick(payload);
              } catch {
                // ignore malformed frame
              }
            });
          });
        },
        onDisconnect: () => {
          if (!cancelled) {
            setState((prev) => ({ ...prev, wsConnected: false }));
          }
        },
        onWebSocketClose: () => {
          if (!cancelled) {
            setState((prev) => ({ ...prev, wsConnected: false }));
          }
        },
      });

      client.activate();
      clientRef.current = client;
    };

    const loadInitial = async () => {
      try {
        const [list, metaList] = await Promise.all([
          api.getAllStocks(token),
          api.getStockList(token).catch(() => [] as StockMetadata[]),
        ]);
        if (cancelled) return;

        setState((prev) => {
          const nextStocks: Record<string, StockPrice> = {};
          const nextMeta: Record<string, StockMetadata> = { ...prev.metadata };
          const nextHistory = { ...prev.history };

          metaList.forEach((m) => {
            nextMeta[m.symbol] = m;
          });

          list.forEach((item) => {
            nextStocks[item.symbol] = item;
            if (!nextHistory[item.symbol] || nextHistory[item.symbol].length === 0) {
              nextHistory[item.symbol] = [
                { price: item.open, timestamp: item.timestamp },
                { price: item.price, timestamp: item.timestamp },
              ];
            }
          });
          return {
            ...prev,
            stocks: nextStocks,
            metadata: nextMeta,
            history: nextHistory,
            loading: false,
            error: null,
          };
        });

        const sortedSymbols = list.map((s) => s.symbol).sort();
        const key = sortedSymbols.join(',');
        if (key && key !== symbolsKeyRef.current) {
          symbolsKeyRef.current = key;
          connectWebSocket(sortedSymbols);
        }
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          onUnauthorized();
          return;
        }
        setState((prev) => ({
          ...prev,
          loading: false,
          error: err instanceof Error ? err.message : 'Failed to load market data',
        }));
      }
    };

    loadInitial();

    const pollInterval = window.setInterval(() => {
      if (!clientRef.current?.connected) {
        loadInitial();
      }
    }, 3000);

    return () => {
      cancelled = true;
      symbolsKeyRef.current = '';
      window.clearInterval(pollInterval);
      if (clientRef.current) {
        clientRef.current.deactivate();
        clientRef.current = null;
      }
      Object.values(flashTimersRef.current).forEach((id) => window.clearTimeout(id));
    };
  }, [token, onUnauthorized]);

  return {
    stocks: Object.values(state.stocks).sort((a, b) => a.symbol.localeCompare(b.symbol)),
    stockMap: state.stocks,
    metadataMap: state.metadata,
    history: state.history,
    flashes: state.flashes,
    wsConnected: state.wsConnected,
    loading: state.loading,
    error: state.error,
  };
}
