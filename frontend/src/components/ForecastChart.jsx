import { useMemo, useState } from "react";

function formatShortDate(dateStr) {
  if (!dateStr) return "";
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function ForecastChart({ forecast }) {
  const [hoveredIndex, setHoveredIndex] = useState(null);
  const points = forecast?.full;
  const spotRate = forecast?.current ?? 0;
  const vesselClass = forecast?.vessel_class ?? "";

  const chart = useMemo(() => {
    if (!points || points.length < 2) return null;

    const width = 880;
    const height = 280;
    const pad = { top: 20, right: 64, bottom: 36, left: 56 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const values = [...points.map((p) => p.forecast), spotRate];
    const rawMin = Math.min(...values);
    const rawMax = Math.max(...values);
    const span = Math.max(rawMax - rawMin, 0.5);
    const yMin = rawMin - span * 0.22;
    const yMax = rawMax + span * 0.22;

    const xFor = (i) => pad.left + (i / (points.length - 1)) * plotW;
    const yFor = (val) =>
      pad.top + plotH - ((val - yMin) / (yMax - yMin)) * plotH;

    const coords = points.map((p, i) => ({
      index: i,
      day: i + 1,
      date: p.date,
      label: formatShortDate(p.date),
      value: p.forecast,
      x: xFor(i),
      y: yFor(p.forecast),
    }));

    const linePath = coords
      .map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
      .join(" ");

    const areaPath = `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${(
      pad.top + plotH
    ).toFixed(1)} L${coords[0].x.toFixed(1)},${(pad.top + plotH).toFixed(1)} Z`;

    const tickCount = 4;
    const yTicks = Array.from({ length: tickCount + 1 }, (_, i) => {
      const val = yMin + ((yMax - yMin) * i) / tickCount;
      return { value: val, y: yFor(val) };
    });

    const spotY = yFor(spotRate);

    const xLabelIndices = [
      0,
      Math.min(6, points.length - 1),
      Math.min(13, points.length - 1),
      Math.min(20, points.length - 1),
      points.length - 1,
    ];

    const milestoneIndices = [6, 13, 29].filter((idx) => idx < points.length);

    return {
      width,
      height,
      pad,
      plotW,
      plotH,
      coords,
      linePath,
      areaPath,
      yTicks,
      spotY,
      xLabelIndices,
      milestoneIndices,
    };
  }, [points, spotRate]);

  if (!chart) return null;

  const activePoint =
    hoveredIndex !== null ? chart.coords[hoveredIndex] : null;
  const activeDelta = activePoint ? activePoint.value - spotRate : null;
  const activePct =
    activePoint && spotRate > 0 ? (activeDelta / spotRate) * 100 : null;

  const handleMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * chart.width;
    const clamped = Math.max(
      chart.pad.left,
      Math.min(chart.pad.left + chart.plotW, relX)
    );
    const ratio = (clamped - chart.pad.left) / chart.plotW;
    const idx = Math.round(ratio * (chart.coords.length - 1));
    setHoveredIndex(idx);
  };

  return (
    <div className="forecast-chart-shell">
      <div className="chart-readout">
        {activePoint ? (
          <>
            <span className="chart-readout-day mono">
              Day {activePoint.day} · {activePoint.label}
            </span>
            <span className="chart-readout-val mono">
              ${activePoint.value.toFixed(2)}/t
            </span>
            <span
              className={`chart-readout-delta mono ${
                activeDelta > 0.005
                  ? "is-negative"
                  : activeDelta < -0.005
                    ? "is-positive"
                    : ""
              }`}
            >
              {activeDelta >= 0 ? "+" : "-"}$
              {Math.abs(activeDelta).toFixed(2)}/t ({activePct >= 0 ? "+" : ""}
              {activePct.toFixed(1)}% vs spot)
            </span>
          </>
        ) : (
          <span className="chart-readout-hint">
            Hover across the 30-day curve to inspect daily XGBoost projections against today&apos;s spot rate
          </span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${chart.width} ${chart.height}`}
        className="forecast-svg"
        role="img"
        aria-label={`30-day freight rate forecast for ${vesselClass}`}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoveredIndex(null)}
      >
        <defs>
          <linearGradient id="forecastFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e0a43b" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#e0a43b" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Horizontal hairline grid and Y-axis ticks */}
        {chart.yTicks.map((t, i) => (
          <g key={i}>
            <line
              x1={chart.pad.left}
              x2={chart.pad.left + chart.plotW}
              y1={t.y}
              y2={t.y}
              className="chart-grid-line"
            />
            <text
              x={chart.pad.left - 12}
              y={t.y + 4}
              textAnchor="end"
              className="chart-axis-text"
            >
              ${t.value.toFixed(2)}
            </text>
          </g>
        ))}

        {/* Current spot reference line */}
        <line
          x1={chart.pad.left}
          x2={chart.pad.left + chart.plotW}
          y1={chart.spotY}
          y2={chart.spotY}
          className="chart-spot-line"
        />
        <text
          x={chart.pad.left + chart.plotW + 8}
          y={chart.spotY + 4}
          className="chart-spot-label"
        >
          Spot ${spotRate.toFixed(2)}
        </text>

        {/* Subtle area fill */}
        <path d={chart.areaPath} fill="url(#forecastFill)" />

        {/* Main forecast line */}
        <path d={chart.linePath} className="chart-line" />

        {/* Day 7, Day 14, Day 30 milestone markers */}
        {chart.milestoneIndices.map((idx) => {
          const pt = chart.coords[idx];
          const isHovered = hoveredIndex === idx;
          return (
            <circle
              key={idx}
              cx={pt.x}
              cy={pt.y}
              r={isHovered ? 5 : 3.25}
              className="chart-milestone"
            />
          );
        })}

        {/* Active hover crosshair */}
        {activePoint && (
          <g>
            <line
              x1={activePoint.x}
              x2={activePoint.x}
              y1={chart.pad.top}
              y2={chart.pad.top + chart.plotH}
              className="chart-crosshair"
            />
            <circle
              cx={activePoint.x}
              cy={activePoint.y}
              r={5}
              className="chart-active-dot"
            />
          </g>
        )}

        {/* X-axis dates */}
        {chart.xLabelIndices.map((idx) => {
          const pt = chart.coords[idx];
          return (
            <text
              key={idx}
              x={pt.x}
              y={chart.height - 10}
              textAnchor={
                idx === 0
                  ? "start"
                  : idx === chart.coords.length - 1
                    ? "end"
                    : "middle"
              }
              className="chart-axis-text"
            >
              Day {pt.day} · {pt.label}
            </text>
          );
        })}
      </svg>
    </div>
  );
}
