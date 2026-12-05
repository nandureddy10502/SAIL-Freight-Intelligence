export function PortClearance({ vessel, port }) {
  const dimensions = [
    {
      label: "Draft",
      actual: vessel.draft,
      limit: port.max_draft,
      unit: "m",
      decimals: 1,
    },
    {
      label: "Length overall (LOA)",
      actual: vessel.loa,
      limit: port.max_loa,
      unit: "m",
      decimals: 0,
    },
    {
      label: "Beam",
      actual: vessel.beam,
      limit: port.max_beam,
      unit: "m",
      decimals: 0,
    },
  ];

  return (
    <div className="clearance-box">
      <div className="clearance-header">
        <div>
          <h3>Berth clearance envelope</h3>
          <p>
            {vessel.vessel} dimensions against {port.name} physical berth limits
          </p>
        </div>
        <span className="clearance-status">Within limits</span>
      </div>

      <div className="clearance-list">
        {dimensions.map((dim) => {
          const ratio = Math.min((dim.actual / dim.limit) * 100, 100);
          const margin = dim.limit - dim.actual;
          const isTight = ratio >= 90;

          return (
            <div className="clearance-item" key={dim.label}>
              <div className="clearance-row-top">
                <span className="clearance-label">{dim.label}</span>
                <div className="clearance-values mono">
                  <strong>
                    {dim.actual.toFixed(dim.decimals)} {dim.unit}
                  </strong>
                  <span className="clearance-sep">/</span>
                  <span>
                    {dim.limit.toFixed(dim.decimals)} {dim.unit} max
                  </span>
                  <span className={`clearance-margin ${isTight ? "is-tight" : ""}`}>
                    +{margin.toFixed(dim.decimals)} {dim.unit} margin
                  </span>
                </div>
              </div>

              <div className="clearance-track" aria-hidden="true">
                <div
                  className={`clearance-fill ${isTight ? "is-tight" : ""}`}
                  style={{ width: `${ratio.toFixed(1)}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
