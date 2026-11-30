import { useEffect, useRef } from 'react';
import { init, use, type ComposeOption } from 'echarts/core';
import { BarChart, TreemapChart, type BarSeriesOption, type TreemapSeriesOption } from 'echarts/charts';
import { GridComponent, TooltipComponent, type GridComponentOption, type TooltipComponentOption } from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';

use([BarChart, TreemapChart, GridComponent, TooltipComponent, SVGRenderer]);

export type ChartOption = ComposeOption<BarSeriesOption | TreemapSeriesOption | GridComponentOption | TooltipComponentOption>;

export default function EChartsRenderer({ option }: { option: ChartOption }) {
  const target = useRef<HTMLDivElement>(null);
  const chartRef = useRef<ReturnType<typeof init> | null>(null);
  useEffect(() => {
    const element = target.current;
    if (!element) return;
    const chart = init(element, undefined, { renderer: 'svg' });
    chartRef.current = chart;
    let frame = 0;
    let lastWidth = chart.getWidth(), lastHeight = chart.getHeight();
    const resize = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const width = element.clientWidth, height = element.clientHeight;
        if (!width || !height || (width === lastWidth && height === lastHeight)) return;
        lastWidth = width;
        lastHeight = height;
        chart.resize();
      });
    };
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : undefined;
    if (observer) observer.observe(element);
    else window.addEventListener('resize', resize);
    return () => {
      observer?.disconnect();
      if (!observer) window.removeEventListener('resize', resize);
      if (frame) cancelAnimationFrame(frame);
      chart.dispose();
      chartRef.current = null;
    };
  }, []);
  useEffect(() => { chartRef.current?.setOption(option, { notMerge: true }); }, [option]);
  return <div className="dc-widget-echarts" ref={target} aria-hidden="true"/>;
}
