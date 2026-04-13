"use client";

import React, { useEffect, useRef, useState } from "react";
import mermaid from "mermaid";

export function MermaidDiagram({ chart }: { chart: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [renderedSVG, setRenderedSVG] = useState<string>("");

  useEffect(() => {
    mermaid.initialize({
      startOnLoad: false,
      theme: "neutral",
      securityLevel: "strict",
    });

    const renderChart = async () => {
      try {
        const id = `mermaid-svg-${Math.round(Math.random() * 1000000)}`;
        const { svg } = await mermaid.render(id, chart);
        setRenderedSVG(svg);
      } catch (error) {
        console.error("Mermaid parsing error:", error);
        setRenderedSVG("<p class='text-destructive text-sm'>图表渲染失败，格式可能有误。</p>");
      }
    };

    if (chart) {
      renderChart();
    }
  }, [chart]);

  if (!chart) return null;

  return (
    <div
      className="w-full overflow-x-auto p-4 flex justify-center bg-white rounded-md"
      ref={containerRef}
      dangerouslySetInnerHTML={{ __html: renderedSVG }}
    />
  );
}
