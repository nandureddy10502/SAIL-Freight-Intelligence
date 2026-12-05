import { useEffect, useState } from "react";
import "./App.css";
import {
  AlertIcon,
  ArrowRightIcon,
  BrandMark,
  CheckIcon,
  ChevronDownIcon,
  MinusIcon,
  TrendDownIcon,
  TrendUpIcon,
  XIcon,
} from "./components/Icons";
import { ForecastChart } from "./components/ForecastChart";
import { PortClearance } from "./components/PortClearance";

const API_BASE = (
  import.meta.env.VITE_API_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

function formatDollars(value) {
  return `$${Math.round(value).toLocaleString("en-US")}`;
}

function formatRate(value) {
  return `$${Number(value).toFixed(2)}`;
}

function formatSavingDelta(saving) {
  const rounded = Math.round(saving);
  if (rounded > 0) {
    return {
      text: `-${formatDollars(rounded)} vs now`,
      tone: "is-positive",
    };
  }
  if (rounded < 0) {
    return {
      text: `+${formatDollars(Math.abs(rounded))} vs now`,
      tone: "is-negative",
    };
  }
  return { text: "$0 vs now", tone: "" };
}

function formatRateDelta(target, current) {
  const diff = target - current;
  const pct = current > 0 ? (diff / current) * 100 : 0;
  if (Math.abs(diff) < 0.005) {
    return { text: "Flat vs spot", tone: "" };
  }
  const sign = diff > 0 ? "+" : "-";
  return {
    text: `${sign}$${Math.abs(diff).toFixed(2)}/t (${sign}${Math.abs(pct).toFixed(1)}% vs spot)`,
    tone: diff > 0 ? "is-negative" : "is-positive",
  };
}

function formatTimingLabel(raw) {
  if (!raw) return "";
  const map = {
    "CHARTER NOW": "Charter now",
    "WAIT 7 DAYS": "Wait 7 days",
    "WAIT 14 DAYS": "Wait 14 days",
  };
  return map[raw] || raw.charAt(0) + raw.slice(1).toLowerCase();
}

function formatContractLabel(raw) {
  if (!raw) return "";
  const map = {
    SPOT: "Spot charter",
    "SHORT-TERM MULTIPLE VOYAGE": "Short-term multi-voyage",
    "MEDIUM-TERM MULTIPLE VOYAGE": "Medium-term multi-voyage",
  };
  return map[raw] || raw.charAt(0) + raw.slice(1).toLowerCase();
}

function App() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [apiOffline, setApiOffline] = useState(false);

  const [cargoQuantity, setCargoQuantity] = useState(50000);
  const [origin, setOrigin] = useState("Australia");
  const [destination, setDestination] = useState("Dhamra");
  const [contractPreference, setContractPreference] =
    useState("Let system optimize");

  const fetchDecision = async (paramsObj, signal) => {
    const params = new URLSearchParams({
      cargo_quantity: String(paramsObj.cargoQuantity),
      origin: paramsObj.origin,
      destination: paramsObj.destination,
    });

    const response = await fetch(
      `${API_BASE}/api/decision?${params.toString()}`,
      { signal }
    );

    if (!response.ok) {
      throw new Error(`Backend returned HTTP ${response.status}`);
    }

    const result = await response.json();

    if (result.error) {
      const domainErr = new Error(result.error);
      domainErr.isDomainError = true;
      throw domainErr;
    }

    return result;
  };

  useEffect(() => {
    const controller = new AbortController();

    fetchDecision(
      { cargoQuantity: 50000, origin: "Australia", destination: "Dhamra" },
      controller.signal
    )
      .then((result) => {
        setData(result);
        setError("");
        setApiOffline(false);
      })
      .catch((err) => {
        if (err.name === "AbortError") return;
        setApiOffline(!err.isDomainError);
        setError(err.message || "Unable to connect to the backend service");
        setData(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, []);

  const handleAnalyze = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const result = await fetchDecision({
        cargoQuantity,
        origin,
        destination,
      });
      setData(result);
      setApiOffline(false);
    } catch (err) {
      setApiOffline(!err.isDomainError);
      setError(err.message || "Unable to connect to the backend service");
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  const sortedFeasible = data
    ? [...data.vessel_analysis].sort(
        (a, b) =>
          a.risk_adjusted_cost_per_tonne - b.risk_adjusted_cost_per_tonne
      )
    : [];

  const nextBestVessel = data
    ? sortedFeasible.find((v) => v.vessel !== data.best_vessel.vessel)
    : null;

  const maxFeasibleRate = sortedFeasible.length
    ? Math.max(...sortedFeasible.map((v) => v.risk_adjusted_cost_per_tonne))
    : 1;

  const day7Delta = data
    ? formatRateDelta(data.forecast.day_7, data.forecast.current)
    : null;
  const day14Delta = data
    ? formatRateDelta(data.forecast.day_14, data.forecast.current)
    : null;

  const day30ChangePct = data
    ? ((data.forecast.day_30 - data.forecast.current) / data.forecast.current) *
      100
    : 0;

  const wait7Delta = data
    ? formatSavingDelta(data.scenarios.wait_7.estimated_saving)
    : null;
  const wait14Delta = data
    ? formatSavingDelta(data.scenarios.wait_14.estimated_saving)
    : null;

  const costParts = data
    ? (() => {
        const bv = data.best_vessel;
        const portAndOther = Math.max(
          0,
          bv.total_cost - bv.freight_cost - bv.fuel_cost - bv.waiting_cost
        );
        const totalWithRisk = bv.risk_adjusted_cost || 1;
        return [
          {
            label: "Ocean freight",
            value: bv.freight_cost,
            pct: (bv.freight_cost / totalWithRisk) * 100,
            cls: "seg-freight",
          },
          {
            label: "Bunker fuel",
            value: bv.fuel_cost,
            pct: (bv.fuel_cost / totalWithRisk) * 100,
            cls: "seg-fuel",
          },
          {
            label: "Port & waiting",
            value: bv.waiting_cost + portAndOther,
            pct: ((bv.waiting_cost + portAndOther) / totalWithRisk) * 100,
            cls: "seg-port",
          },
          {
            label: "Rate risk buffer",
            value: bv.risk_cost,
            pct: (bv.risk_cost / totalWithRisk) * 100,
            cls: "seg-risk",
          },
        ];
      })()
    : [];

  const statusTone = apiOffline
    ? "is-error"
    : loading
      ? "is-busy"
      : error
        ? "is-busy"
        : "is-live";
  const statusLabel = apiOffline
    ? "API unreachable"
    : loading
      ? "Running model"
      : error
        ? "No feasible match"
        : "Engine ready";

  return (
    <div className="shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <BrandMark />
            <span className="brand-name">SAIL Freight</span>
            <span className="brand-divider" aria-hidden="true" />
            <span className="brand-sub">Bulk chartering desk</span>
          </div>

          <div className="route-strip mono" aria-label="Active trade passage">
            <span>{data ? data.cargo.origin : origin}</span>
            <span className="route-track" aria-hidden="true">
              <span className="route-track-dot" />
            </span>
            <span>{data ? data.cargo.destination : destination}</span>
            {data && (
              <>
                <span className="route-sep">·</span>
                <span className="route-dist">
                  {data.route.distance_nm.toLocaleString("en-US")} nm
                </span>
              </>
            )}
          </div>

          <div className="engine-status" role="status" aria-live="polite">
            <span className={`status-dot ${statusTone}`} aria-hidden="true" />
            <span>{statusLabel}</span>
          </div>
        </div>
      </header>

      <main className="workspace">
        {/* 1. PROCUREMENT REQUIREMENT */}
        <section className="panel control-panel" aria-label="Procurement requirement">
          <div className="control-header">
            <div>
              <h1>Charter decision workspace</h1>
              <p>
                Evaluate feasible vessels, berth clearance, and 30-day freight timing for bulk raw-material imports
              </p>
            </div>
          </div>

          <form className="control-form" onSubmit={handleAnalyze}>
            <div className="field">
              <label htmlFor="cargo-qty">Cargo quantity</label>
              <div className="input-with-unit">
                <input
                  id="cargo-qty"
                  type="number"
                  min="1000"
                  step="1000"
                  className="tabular"
                  value={cargoQuantity}
                  onChange={(e) => setCargoQuantity(Number(e.target.value))}
                />
                <span className="unit-tag mono">t</span>
              </div>
            </div>

            <div className="field">
              <label htmlFor="origin-port">Loading region</label>
              <div className="select-wrap">
                <select
                  id="origin-port"
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                >
                  <option value="Australia">Australia</option>
                  <option value="USA" disabled>
                    USA (unavailable)
                  </option>
                  <option value="Mozambique" disabled>
                    Mozambique (unavailable)
                  </option>
                  <option value="Russia" disabled>
                    Russia (unavailable)
                  </option>
                  <option value="Indonesia" disabled>
                    Indonesia (unavailable)
                  </option>
                </select>
                <ChevronDownIcon className="select-chevron" />
              </div>
            </div>

            <div className="field">
              <label htmlFor="dest-port">Discharge port</label>
              <div className="select-wrap">
                <select
                  id="dest-port"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                >
                  <option value="Dhamra">Dhamra</option>
                  <option value="Paradip">Paradip</option>
                  <option value="Visakhapatnam">Visakhapatnam</option>
                  <option value="Gangavaram">Gangavaram</option>
                  <option value="Gopalpur">Gopalpur</option>
                  <option value="Sagar-Sandheads">Sagar-Sandheads</option>
                  <option value="Haldia">Haldia</option>
                </select>
                <ChevronDownIcon className="select-chevron" />
              </div>
            </div>

            <div className="field">
              <label htmlFor="contract-pref">Contract constraint</label>
              <div className="select-wrap">
                <select
                  id="contract-pref"
                  value={contractPreference}
                  onChange={(e) => setContractPreference(e.target.value)}
                >
                  <option value="Let system optimize">Optimize automatically</option>
                  <option value="Spot">Spot only</option>
                  <option value="Short Term">Short-term only</option>
                  <option value="Medium Term">Medium-term only</option>
                </select>
                <ChevronDownIcon className="select-chevron" />
              </div>
            </div>

            <div className="form-action">
              <button
                type="submit"
                className="btn-primary"
                disabled={loading}
              >
                {loading ? "Analyzing…" : "Analyze voyage"}
                {!loading && <ArrowRightIcon />}
              </button>
            </div>
          </form>

          {error && (
            <div className="alert-banner" role="alert">
              <AlertIcon />
              <span>{error}</span>
            </div>
          )}
        </section>

        {/* LOADING STATE ON INITIAL FETCH */}
        {loading && !data && !error && (
          <section className="panel loading-panel" aria-live="polite">
            <div className="loading-title">Running freight forecast and vessel optimization</div>
            <p className="loading-sub">
              Training 30-day XGBoost curves across feasible vessels for{" "}
              <span className="mono">
                {cargoQuantity.toLocaleString("en-US")} t
              </span>{" "}
              from {origin} to {destination}. This typically takes 15 to 40 seconds.
            </p>
            <div className="skeleton-row" aria-hidden="true">
              <div className="skeleton-block" />
              <div className="skeleton-block" />
              <div className="skeleton-block" />
              <div className="skeleton-block" />
            </div>
          </section>
        )}

        {data && (
          <div className={`results-stack ${loading ? "is-refreshing" : ""}`}>
            {/* 2. FINAL DECISION & CARGO SUMMARY */}
            <section className="decision-band">
              <div className="panel decision-primary">
                <div className="decision-left">
                  <span className="eyebrow">Recommended procurement strategy</span>
                  <div className="decision-headline-row">
                    <h2>
                      {formatContractLabel(data.contract_strategy.recommendation)}
                      <span className="headline-sep" aria-hidden="true">·</span>
                      <span className="accent-text">
                        {formatTimingLabel(data.timing.recommendation)}
                      </span>
                    </h2>
                  </div>
                  <p className="decision-sub">
                    Assign <strong>{data.best_vessel.vessel}</strong> ({data.best_vessel.class}) for{" "}
                    <span className="mono">
                      {data.cargo.quantity.toLocaleString("en-US")} t
                    </span>{" "}
                    on {data.cargo.origin} to {data.cargo.destination} (
                    <span className="mono">
                      {data.route.distance_nm.toLocaleString("en-US")} nm
                    </span>
                    , <span className="mono">{data.best_vessel.voyage_days}</span> days at sea)
                  </p>
                </div>

                <div className="decision-cost">
                  <span className="eyebrow">Estimated voyage cost</span>
                  <div className="cost-figure mono">
                    {formatDollars(data.best_vessel.total_cost)}
                  </div>
                  <div className="cost-meta mono">
                    {formatRate(data.best_vessel.cost_per_tonne)}/t base ·{" "}
                    {formatRate(data.best_vessel.risk_adjusted_cost_per_tonne)}/t risk-adjusted
                  </div>
                </div>
              </div>

              {/* 3. MARKET METRICS */}
              <div className="metrics-row">
                <div className="stat-card">
                  <span className="stat-label">Current spot rate</span>
                  <div className="stat-value mono">
                    {formatRate(data.forecast.current)}
                    <span className="stat-unit">/t</span>
                  </div>
                  <span className="stat-meta">
                    {data.forecast.vessel_class} benchmark
                  </span>
                </div>

                <div className="stat-card">
                  <span className="stat-label">7-day forecast</span>
                  <div className="stat-value mono">
                    {formatRate(data.forecast.day_7)}
                    <span className="stat-unit">/t</span>
                  </div>
                  <span className={`stat-meta mono ${day7Delta.tone}`}>
                    {day7Delta.text}
                  </span>
                </div>

                <div className="stat-card">
                  <span className="stat-label">14-day forecast</span>
                  <div className="stat-value mono">
                    {formatRate(data.forecast.day_14)}
                    <span className="stat-unit">/t</span>
                  </div>
                  <span className={`stat-meta mono ${day14Delta.tone}`}>
                    {day14Delta.text}
                  </span>
                </div>

                <div className="stat-card">
                  <span className="stat-label">Charter timing</span>
                  <div className="stat-value accent-text">
                    {formatTimingLabel(data.timing.recommendation)}
                  </div>
                  <span className="stat-meta mono">
                    {data.scenarios.wait_7.probability_wait_cheaper.toFixed(1)}% chance 7d is cheaper
                  </span>
                </div>
              </div>
            </section>

            {/* 4. VESSEL INTELLIGENCE + FEASIBLE VESSELS (ASYMMETRIC 7/5 SPLIT) */}
            <section className="split-7-5">
              <div className="panel">
                <div className="panel-head">
                  <div>
                    <h2>Selected vessel</h2>
                    <p>Lowest risk-adjusted voyage cost among berth-compatible carriers</p>
                  </div>
                  <span className="quiet-tag mono">Optimal</span>
                </div>

                <div className="selected-vessel-head">
                  <div>
                    <div className="vessel-title">{data.best_vessel.vessel}</div>
                    <div className="vessel-class">
                      {data.best_vessel.class} · {data.best_vessel.speed} kn service speed
                    </div>
                  </div>
                  <div className="selected-vessel-rate">
                    <div className="rate-big mono">
                      {formatRate(data.best_vessel.risk_adjusted_cost_per_tonne)}
                      <span>/t</span>
                    </div>
                    <div className="rate-sub">Risk-adjusted</div>
                  </div>
                </div>

                <div className="spec-strip">
                  <div className="spec-cell">
                    <span>Deadweight</span>
                    <strong className="mono">
                      {data.best_vessel.dwt.toLocaleString("en-US")} t
                    </strong>
                  </div>
                  <div className="spec-cell">
                    <span>Voyage duration</span>
                    <strong className="mono">
                      {data.best_vessel.voyage_days} days
                    </strong>
                  </div>
                  <div className="spec-cell">
                    <span>Spot freight</span>
                    <strong className="mono">
                      {formatRate(data.best_vessel.current_rate)}/t
                    </strong>
                  </div>
                  <div className="spec-cell">
                    <span>Risk-adjusted total</span>
                    <strong className="mono">
                      {formatDollars(data.best_vessel.risk_adjusted_cost)}
                    </strong>
                  </div>
                </div>

                {/* Cost structure bar */}
                <div className="cost-breakdown">
                  <div className="breakdown-head">
                    <span>Voyage cost composition</span>
                    <span className="mono">
                      {formatDollars(data.best_vessel.risk_adjusted_cost)} total
                    </span>
                  </div>
                  <div className="breakdown-bar" aria-hidden="true">
                    {costParts.map((part) => (
                      <div
                        key={part.label}
                        className={`breakdown-seg ${part.cls}`}
                        style={{ width: `${Math.max(part.pct, 1.5)}%` }}
                        title={`${part.label}: ${formatDollars(part.value)}`}
                      />
                    ))}
                  </div>
                  <div className="breakdown-legend">
                    {costParts.map((part) => (
                      <div className="legend-item" key={part.label}>
                        <span className={`legend-dot ${part.cls}`} aria-hidden="true" />
                        <span className="legend-name">{part.label}</span>
                        <span className="legend-val mono">{formatDollars(part.value)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {nextBestVessel && (
                  <div className="runner-up">
                    <div>
                      <span className="runner-label">Next best feasible vessel</span>
                      <div className="runner-name">
                        {nextBestVessel.vessel} <span>· {nextBestVessel.class}</span>
                      </div>
                    </div>
                    <div className="runner-price mono">
                      <strong>
                        {formatRate(nextBestVessel.risk_adjusted_cost_per_tonne)}/t
                      </strong>
                      <span className="is-negative">
                        +$
                        {(
                          nextBestVessel.risk_adjusted_cost_per_tonne -
                          data.best_vessel.risk_adjusted_cost_per_tonne
                        ).toFixed(2)}
                        /t vs selected
                      </span>
                    </div>
                  </div>
                )}

                <div className="criteria-block">
                  <h3>Selection criteria satisfied</h3>
                  <ul className="criteria-list">
                    {data.vessel_selection.selection_basis.map((item) => (
                      <li key={item}>
                        <CheckIcon className="icon-positive" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* FEASIBLE FLEET RANKING */}
              <div className="panel">
                <div className="panel-head">
                  <div>
                    <h2>Feasible fleet</h2>
                    <p>Ranked by risk-adjusted cost per tonne</p>
                  </div>
                  <span className="quiet-count mono">
                    {sortedFeasible.length} vessels
                  </span>
                </div>

                <div className="fleet-table" role="table" aria-label="Feasible vessels">
                  <div className="fleet-row fleet-head" role="row">
                    <span role="columnheader">Vessel</span>
                    <span role="columnheader" className="align-right">DWT</span>
                    <span role="columnheader" className="align-right">Voyage</span>
                    <span role="columnheader" className="align-right">Risk-adj /t</span>
                  </div>

                  {sortedFeasible.map((vessel) => {
                    const isSelected = vessel.vessel === data.best_vessel.vessel;
                    const barPct =
                      (vessel.risk_adjusted_cost_per_tonne / maxFeasibleRate) *
                      100;

                    return (
                      <div
                        className={`fleet-row ${isSelected ? "is-selected" : ""}`}
                        role="row"
                        key={vessel.vessel}
                      >
                        <div className="fleet-vessel-cell" role="cell">
                          <div className="fleet-vessel-top">
                            <span className="fleet-name">{vessel.vessel}</span>
                            {isSelected && (
                              <span className="selected-indicator">Selected</span>
                            )}
                          </div>
                          <span className="fleet-sub">{vessel.class}</span>
                          <div className="fleet-mini-track" aria-hidden="true">
                            <div
                              className={`fleet-mini-bar ${isSelected ? "is-selected" : ""}`}
                              style={{ width: `${barPct.toFixed(1)}%` }}
                            />
                          </div>
                        </div>

                        <span className="mono align-right fleet-meta" role="cell">
                          {(vessel.dwt / 1000).toFixed(0)}k t
                        </span>

                        <span className="mono align-right fleet-meta" role="cell">
                          {vessel.voyage_days} d
                        </span>

                        <span
                          className={`mono align-right fleet-rate ${isSelected ? "accent-text" : ""}`}
                          role="cell"
                        >
                          {formatRate(vessel.risk_adjusted_cost_per_tonne)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* 5. REJECTED VESSELS */}
            {data.rejected_vessels && data.rejected_vessels.length > 0 && (
              <section className="panel">
                <div className="panel-head">
                  <div>
                    <h2>Excluded vessels</h2>
                    <p>Carriers eliminated by capacity, availability, or berth constraints</p>
                  </div>
                  <span className="quiet-count mono">
                    {data.rejected_vessels.length} excluded
                  </span>
                </div>

                <div className="rejected-table" role="table" aria-label="Excluded vessels">
                  <div className="rejected-row rejected-head" role="row">
                    <span role="columnheader">Vessel</span>
                    <span role="columnheader">Class</span>
                    <span role="columnheader" className="align-right">DWT</span>
                    <span role="columnheader">Exclusion reasons</span>
                  </div>

                  {data.rejected_vessels.map((vessel) => (
                    <div
                      className="rejected-row"
                      role="row"
                      key={vessel.vessel}
                    >
                      <span className="rejected-name" role="cell">
                        {vessel.vessel}
                      </span>
                      <span className="rejected-class" role="cell">
                        {vessel.class}
                      </span>
                      <span className="mono align-right rejected-dwt" role="cell">
                        {vessel.dwt.toLocaleString("en-US")} t
                      </span>
                      <div className="rejected-reasons" role="cell">
                        {vessel.reasons.map((reason, idx) => (
                          <span className="reason-item" key={idx}>
                            <XIcon className="icon-negative" />
                            <span>{reason}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* 6. PORT INTELLIGENCE (BERTH CLEARANCE ENVELOPE) */}
            <section className="panel">
              <div className="panel-head">
                <div>
                  <h2>Port intelligence · {data.port.name}</h2>
                  <p>Discharge berth limits, congestion profile, and vessel physical fit</p>
                </div>
                <span className="quiet-count mono">East Coast India</span>
              </div>

              <div className="port-layout">
                <div className="port-specs">
                  <div className="port-spec-cell">
                    <span>Handling rate</span>
                    <strong className="mono">
                      {data.port.handling_rate.toLocaleString("en-US")} t/day
                    </strong>
                  </div>
                  <div className="port-spec-cell">
                    <span>Port congestion</span>
                    <strong className="mono">
                      {(data.port.congestion * 100).toFixed(0)}%
                    </strong>
                  </div>
                  <div className="port-spec-cell">
                    <span>Average waiting time</span>
                    <strong className="mono">
                      {data.port.waiting_days} days
                    </strong>
                  </div>
                  <div className="port-spec-cell">
                    <span>Max berth draft</span>
                    <strong className="mono">
                      {data.port.max_draft.toFixed(1)} m
                    </strong>
                  </div>
                  <div className="port-spec-cell">
                    <span>Max berth LOA</span>
                    <strong className="mono">{data.port.max_loa} m</strong>
                  </div>
                  <div className="port-spec-cell">
                    <span>Max berth beam</span>
                    <strong className="mono">{data.port.max_beam} m</strong>
                  </div>
                </div>

                <PortClearance vessel={data.best_vessel} port={data.port} />
              </div>
            </section>

            {/* 7. 30-DAY FREIGHT FORECAST (CENTERPIECE CHART) */}
            <section className="panel forecast-section">
              <div className="panel-head">
                <div>
                  <h2>30-day freight forecast</h2>
                  <p>
                    Route-specific XGBoost trajectory for {data.forecast.vessel_class} · {data.cargo.origin} to {data.cargo.destination}
                  </p>
                </div>

                <div className="forecast-summary-pills mono">
                  <div>
                    <span>Spot</span>
                    <strong>{formatRate(data.forecast.current)}/t</strong>
                  </div>
                  <div>
                    <span>30-day</span>
                    <strong>{formatRate(data.forecast.day_30)}/t</strong>
                  </div>
                  <div>
                    <span>Range</span>
                    <strong>
                      {formatRate(data.contract_strategy.forecast_min)}–
                      {formatRate(data.contract_strategy.forecast_max)}
                    </strong>
                  </div>
                </div>
              </div>

              <ForecastChart forecast={data.forecast} />

              <div className="forecast-footer">
                <div className="outlook-cell">
                  <span>30-day expected move</span>
                  <strong
                    className={`mono ${
                      day30ChangePct > 0.05
                        ? "is-negative"
                        : day30ChangePct < -0.05
                          ? "is-positive"
                          : ""
                    }`}
                  >
                    {day30ChangePct >= 0 ? "+" : ""}
                    {day30ChangePct.toFixed(1)}% vs spot
                  </strong>
                </div>

                <div className="outlook-cell">
                  <span>Market direction</span>
                  <strong className="outlook-dir">
                    {data.forecast.day_30 > data.forecast.current ? (
                      <>
                        <TrendUpIcon className="icon-negative" />
                        <span>Upward rate pressure</span>
                      </>
                    ) : data.forecast.day_30 < data.forecast.current ? (
                      <>
                        <TrendDownIcon className="icon-positive" />
                        <span>Downward rate pressure</span>
                      </>
                    ) : (
                      <>
                        <MinusIcon />
                        <span>Stable market</span>
                      </>
                    )}
                  </strong>
                </div>

                <div className="outlook-cell">
                  <span>30-day average</span>
                  <strong className="mono">
                    {formatRate(data.contract_strategy.average_30d_rate)}/t
                  </strong>
                </div>

                <div className="outlook-cell">
                  <span>Forecast volatility (σ)</span>
                  <strong className="mono">
                    ${data.contract_strategy.volatility.toFixed(2)}/t
                  </strong>
                </div>
              </div>
            </section>

            {/* 8. CHARTER TIMING & CONTRACT STRATEGY */}
            <section className="split-6-6">
              <div className="panel">
                <div className="panel-head">
                  <div>
                    <h2>Charter timing scenarios</h2>
                    <p>Total voyage cost and probability of lower rates if chartering is deferred</p>
                  </div>
                  <span className="quiet-tag mono">
                    {formatTimingLabel(data.timing.recommendation)}
                  </span>
                </div>

                <div className="scenario-list">
                  <div
                    className={`scenario-row ${
                      data.timing.recommendation === "CHARTER NOW"
                        ? "is-recommended"
                        : ""
                    }`}
                  >
                    <div className="scenario-main">
                      <div className="scenario-name-row">
                        <strong>Charter now</strong>
                        {data.timing.recommendation === "CHARTER NOW" && (
                          <span className="selected-indicator">Recommended</span>
                        )}
                      </div>
                      <span className="scenario-meta mono">
                        {formatRate(data.scenarios.current.cost_per_tonne)}/t all-in · Spot baseline
                      </span>
                    </div>
                    <div className="scenario-figures mono">
                      <strong>
                        {formatDollars(data.scenarios.current.total_cost)}
                      </strong>
                      <span>Baseline</span>
                    </div>
                  </div>

                  <div
                    className={`scenario-row ${
                      data.timing.recommendation === "WAIT 7 DAYS"
                        ? "is-recommended"
                        : ""
                    }`}
                  >
                    <div className="scenario-main">
                      <div className="scenario-name-row">
                        <strong>Wait 7 days</strong>
                        {data.timing.recommendation === "WAIT 7 DAYS" && (
                          <span className="selected-indicator">Recommended</span>
                        )}
                      </div>
                      <span className="scenario-meta mono">
                        {data.scenarios.wait_7.probability_wait_cheaper.toFixed(1)}% chance cheaper ·{" "}
                        {formatRate(data.scenarios.wait_7.cost_per_tonne)}/t
                      </span>
                    </div>
                    <div className="scenario-figures mono">
                      <strong>
                        {formatDollars(data.scenarios.wait_7.total_cost)}
                      </strong>
                      <span className={wait7Delta.tone}>{wait7Delta.text}</span>
                    </div>
                  </div>

                  <div
                    className={`scenario-row ${
                      data.timing.recommendation === "WAIT 14 DAYS"
                        ? "is-recommended"
                        : ""
                    }`}
                  >
                    <div className="scenario-main">
                      <div className="scenario-name-row">
                        <strong>Wait 14 days</strong>
                        {data.timing.recommendation === "WAIT 14 DAYS" && (
                          <span className="selected-indicator">Recommended</span>
                        )}
                      </div>
                      <span className="scenario-meta mono">
                        {data.scenarios.wait_14.probability_wait_cheaper.toFixed(1)}% chance cheaper ·{" "}
                        {formatRate(data.scenarios.wait_14.cost_per_tonne)}/t
                      </span>
                    </div>
                    <div className="scenario-figures mono">
                      <strong>
                        {formatDollars(data.scenarios.wait_14.total_cost)}
                      </strong>
                      <span className={wait14Delta.tone}>{wait14Delta.text}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="panel">
                <div className="panel-head">
                  <div>
                    <h2>Contract strategy</h2>
                    <p>Rate commitment comparison across voyage horizons</p>
                  </div>
                  <span className="quiet-tag mono">
                    {formatContractLabel(data.contract_strategy.recommendation)}
                  </span>
                </div>

                <div className="scenario-list">
                  {[
                    {
                      key: "SPOT",
                      name: "Spot charter",
                      voyages: "1 voyage",
                      rate: data.contract_strategy.strategies.spot.rate_per_tonne,
                      perVoyage:
                        data.contract_strategy.strategies.spot.cost_per_voyage,
                    },
                    {
                      key: "SHORT-TERM MULTIPLE VOYAGE",
                      name: "Short-term contract",
                      voyages: `${data.contract_strategy.strategies.short_term.voyages} voyages`,
                      rate: data.contract_strategy.strategies.short_term
                        .rate_per_tonne,
                      perVoyage:
                        data.contract_strategy.strategies.short_term
                          .cost_per_voyage,
                    },
                    {
                      key: "MEDIUM-TERM MULTIPLE VOYAGE",
                      name: "Medium-term contract",
                      voyages: `${data.contract_strategy.strategies.medium_term.voyages} voyages`,
                      rate: data.contract_strategy.strategies.medium_term
                        .rate_per_tonne,
                      perVoyage:
                        data.contract_strategy.strategies.medium_term
                          .cost_per_voyage,
                    },
                  ].map((item) => {
                    const isRec =
                      data.contract_strategy.recommendation === item.key;
                    return (
                      <div
                        className={`scenario-row ${isRec ? "is-recommended" : ""}`}
                        key={item.key}
                      >
                        <div className="scenario-main">
                          <div className="scenario-name-row">
                            <strong>{item.name}</strong>
                            {isRec && (
                              <span className="selected-indicator">
                                Recommended
                              </span>
                            )}
                          </div>
                          <span className="scenario-meta mono">
                            {item.voyages} · {formatDollars(item.perVoyage)} freight/voyage
                          </span>
                        </div>
                        <div className="scenario-figures mono">
                          <strong>{formatRate(item.rate)}/t</strong>
                          <span>Freight rate</span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <p className="panel-footnote">
                  {data.contract_strategy.explanation}
                </p>
              </div>
            </section>

            {/* 9. EXPLANATION */}
            <section className="panel rationale-panel">
              <h2>Decision rationale</h2>
              <p>{data.explanation}</p>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
