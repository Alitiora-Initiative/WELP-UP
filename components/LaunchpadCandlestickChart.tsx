'use client';

import {
  CandlestickSeries,
  ColorType,
  HistogramSeries,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from 'lightweight-charts';
import { useEffect, useRef, useState } from 'react';
import { CandlestickChart, RefreshCw } from 'lucide-react';

type Interval = '1m' | '5m' | '15m' | '1h';
type Candle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};
type CandleResponse = {
  state?: string;
  error?: string;
  interval?: Interval;
  candles?: Candle[];
  tradeCount?: number;
  signaturesScanned?: number;
  updatedAt?: string;
};

const INTERVALS: Interval[] = ['1m', '5m', '15m', '1h'];

export function LaunchpadCandlestickChart({ mint, refreshKey = 0 }: { mint: string; refreshKey?: number }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const didFitRef = useRef(false);
  const [interval, setIntervalValue] = useState<Interval>('1m');
  const [data, setData] = useState<CandleResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const chart = createChart(container, {
      autoSize: true,
      height: 320,
      layout: {
        background: { type: ColorType.Solid, color: '#0e1410' },
        textColor: '#8c9a8e',
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: 10,
      },
      grid: {
        vertLines: { color: '#202923' },
        horzLines: { color: '#202923' },
      },
      rightPriceScale: { borderColor: '#29332d', scaleMargins: { top: 0.08, bottom: 0.24 } },
      timeScale: {
        borderColor: '#29332d',
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 4,
      },
      crosshair: {
        vertLine: { color: '#56634e', labelBackgroundColor: '#283421' },
        horzLine: { color: '#56634e', labelBackgroundColor: '#283421' },
      },
      localization: { priceFormatter: (price: number) => price.toExponential(5) + ' SOL' },
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#a8d75b',
      downColor: '#e7857b',
      borderUpColor: '#a8d75b',
      borderDownColor: '#e7857b',
      wickUpColor: '#a8d75b',
      wickDownColor: '#e7857b',
      priceLineVisible: true,
      lastValueVisible: true,
    });
    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceScaleId: 'volume',
      priceFormat: { type: 'volume' },
      lastValueVisible: false,
      priceLineVisible: false,
    });
    chart.priceScale('volume').applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
      borderVisible: false,
    });

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;

    // Lightweight Charts v5 autoSize uses a ResizeObserver on the host container.
    return () => {
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
      didFitRef.current = false;
    };
  }, []);

  useEffect(() => {
    let disposed = false;
    let requestInFlight = false;
    const refresh = async (initial = false) => {
      if (requestInFlight) return;
      requestInFlight = true;
      if (!initial) setRefreshing(true);
      try {
        const response = await fetch(
          '/api/pools/' + encodeURIComponent(mint) + '/candles?interval=' + interval,
          { cache: 'no-store' },
        );
        const result = await response.json() as CandleResponse;
        if (!response.ok) throw new Error(result.error || 'On-chain candle history is unavailable.');
        if (!disposed) {
          setData(result);
          setError('');
        }
      } catch (caught) {
        if (!disposed) setError(caught instanceof Error ? caught.message : 'Could not refresh on-chain candles.');
      } finally {
        requestInFlight = false;
        if (!disposed) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    };

    const initialTimer = window.setTimeout(() => {
      setLoading(true);
      void refresh(true);
    }, 0);
    const timer = window.setInterval(() => { void refresh(); }, 5_000);
    return () => {
      disposed = true;
      window.clearTimeout(initialTimer);
      window.clearInterval(timer);
    };
  }, [mint, interval, refreshKey]);

  useEffect(() => {
    const candles = (data?.candles ?? []).filter((candle) =>
      Number.isInteger(candle.time)
      && [candle.open, candle.high, candle.low, candle.close, candle.volume].every(Number.isFinite)
      && candle.open > 0
      && candle.high > 0
      && candle.low > 0
      && candle.close > 0
      && candle.volume >= 0,
    );

    if (!candleSeriesRef.current || !volumeSeriesRef.current) return;

    candleSeriesRef.current.setData(candles.map((candle) => ({
      time: candle.time as UTCTimestamp,
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close,
    })));
    volumeSeriesRef.current.setData(candles.map((candle) => ({
      time: candle.time as UTCTimestamp,
      value: candle.volume,
      color: candle.close >= candle.open ? '#64833f99' : '#9b504a99',
    })));

    if (candles.length && !didFitRef.current) {
      chartRef.current?.timeScale().fitContent();
      didFitRef.current = true;
    }
    if (!candles.length) didFitRef.current = false;
  }, [data]);

  return (
    <section className="wl-live-chart" aria-label="Live on-chain candlestick and volume chart">
      <div className="wl-live-chart-toolbar">
        <div className="wl-live-chart-intervals" role="group" aria-label="Candle interval">
          {INTERVALS.map((value) => (
            <button
              type="button"
              key={value}
              className={interval === value ? 'is-active' : ''}
              aria-pressed={interval === value}
              onClick={() => setIntervalValue(value)}
            >
              {value}
            </button>
          ))}
        </div>
        <span className="wl-live-chart-updated">
          {refreshing ? <RefreshCw size={11} className="wl-chart-spin" /> : null}
          5s RPC refresh
        </span>
      </div>
      <div className="wl-live-chart-canvas">
        <div ref={containerRef} className="wl-live-chart-container" />
        {!loading && !error && (data?.candles?.length ?? 0) === 0 ? (
          <div className="wl-live-chart-empty">
            <CandlestickChart size={20} />
            <strong>Awaiting first trade</strong>
            <span>The pool has no parsed DBC swaps for this interval. No sample or generated candles are shown.</span>
          </div>
        ) : null}
        {loading ? (
          <div className="wl-live-chart-loading"><RefreshCw size={15} className="wl-chart-spin" /> Reading verified swap history…</div>
        ) : null}
      </div>
      {error ? <p className="wl-live-chart-error" role="alert">{error}</p> : null}
      <div className="wl-live-chart-foot">
        <span>{data?.tradeCount ?? 0} parsed swaps · {data?.signaturesScanned ?? 0} signatures checked</span>
        <span>Volume: SOL · Source: DBC vault token-balance deltas</span>
      </div>
    </section>
  );
}
