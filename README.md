# SAIL Freight Intelligence

**Risk-aware bulk vessel chartering and freight decision engine for overseas raw-material procurement into East Coast India ports.**

Built for **Smart India Hackathon (Problem Statement SIH26006 — Ministry of Steel / Steel Authority of India Limited)**, this full-stack system turns a bulk cargo requirement into an auditable chartering decision: **which vessel to hire, whether it physically fits the discharge berth, when to enter the market, and which contract horizon minimizes risk-adjusted total voyage cost.**

**Stack:** Python · FastAPI · XGBoost · NumPy · Pandas · React 19 · Vite

---

## 1. The Problem

Steel Authority of India Limited (SAIL) imports millions of tonnes of bulk raw materials (such as coking coal from Australia and other overseas origins) through East Coast Indian ports — **Dhamra, Paradip, Visakhapatnam, Gangavaram, Gopalpur, Sagar-Sandheads, and Haldia**.

In practice, bulk vessel chartering fails or overpays for four coupled reasons:

1. **Reactive market entry:** Chartering on demand exposes procurement desks to volatile dry-bulk spot rates without quantifying whether waiting 7 or 14 days is statistically likely to save money.
2. **Hard physical port constraints:** East Coast Indian ports vary sharply in maximum **Draft** (`9.5 m` at Haldia to `18.0 m` at Gangavaram), **LOA**, **Beam**, cargo handling rates, and congestion wait times. A vessel class with a lower headline `$/tonne` freight rate is useless if it cannot physically berth or incurs heavy demurrage.
3. **Hidden total voyage economics:** Comparing freight quotes in isolation ignores vessel speed, bunker fuel burn, port handling costs, and congestion-driven demurrage (`$25,000/day`).
4. **Disconnected tooling:** Existing academic models and generic dashboards treat freight forecasting, berth feasibility, and voyage cost estimation as separate silos — leaving planners to stitch spreadsheets together manually without an auditable rationale.

---

## 2. The Solution

Instead of stopping at a standalone ML price prediction, **SAIL Freight Intelligence** integrates forecasting, physical engineering constraints, voyage economics, and Monte Carlo risk simulation into one deterministic decision pipeline:

```mermaid
flowchart LR
    A[Cargo Requirement<br/>Tonnes · Origin · Port] --> B[Vessel & Berth<br/>Feasibility Filter]
    B --> C[30-Day XGBoost<br/>Route Forecast]
    C --> D[Voyage Economics<br/>Freight + Fuel + Port + Demurrage]
    D --> E[Monte Carlo Risk<br/>1,000 Simulations]
    E --> F[Risk-Adjusted Timing<br/>& Contract Strategy]
    F --> G[Explainable Charter<br/>Recommendation UI]
```

### Core Engines

| Module | What It Does | Key Details |
| :--- | :--- | :--- |
| **Vessel & Berth Feasibility** (`backend/vessel_engine.py`) | Filters the fleet against cargo DWT, vessel availability, and both loading & discharge port physical limits (**Draft, LOA, Beam**). | Produces explicit rejection reasons per vessel (e.g., *"Destination port draft limit exceeded"*, *"Vessel DWT is insufficient"*). |
| **Route-Specific Forecasting** (`backend/forecasting/xgboost_forecast.py`) | Trains a 300-tree `XGBRegressor` per `(origin, destination, vessel_class)` series using lag (`1, 2, 3, 7`), rolling mean (`7d, 14d`), and calendar seasonality features, then rolls forward 30 daily predictions. | Trained on 51,100 historical route/class observations across `Handysize`, `Supramax`, `Panamax`, and `Capesize`. |
| **Voyage Economics** (`backend/economics/voyage_cost.py`) | Calculates all-in landed logistics cost per feasible vessel: `Ocean Freight + Bunker Fuel + Port Handling + Congestion Waiting / Demurrage`. | Accounts for route distance (`nm`), vessel service speed (`kn`), daily fuel burn (`35 t/day` @ `$600/t`), and port-specific waiting days. |
| **Monte Carlo Risk Engine** (`backend/risk_engine.py`) | Runs 1,000 normal-distribution rate simulations around the 7-day and 14-day forecasts to compute **P10 / P50 / P90 cost**, **expected downside cost**, and **probability waiting is cheaper**. | Adds downside freight exposure directly to voyage cost so vessels are ranked by **risk-adjusted total cost**, not naive spot rate. |
| **Timing & Contract Optimizer** (`backend/economics/optimization.py`, `backend/economics/contract_strategy.py`) | Evaluates **Charter Now vs. Wait 7 Days vs. Wait 14 Days**, and compares **Spot (1 voyage)**, **Short-Term (4 voyages)**, and **Medium-Term (8 voyages)** contracts. | Enforces a **≥55% probability gate** before recommending waiting — preventing speculative delays when downside risk outweighs expected savings. |
| **Decision Workspace UI** (`frontend/src/App.jsx`) | Operations-grade React dashboard with an interactive 30-day SVG forecast curve (spot baseline + hover crosshair), scaled berth-clearance gauges, segmented cost breakdown, ranked feasible fleet table, and plain-English decision rationale. | Built for long-session procurement analysis: tabular monospace figures, zero decorative clutter, live API state handling. |

### Sample Verified Output (`50,000 t` · `Australia → Dhamra`)

- **Recommended Strategy:** `Spot charter · Charter now`
- **Selected Vessel:** `Ocean Star` (`Panamax`, `70,000 DWT`, `13.2 m` draft vs. `14.5 m` Dhamra limit → `+1.3 m` margin)
- **Estimated Voyage Cost:** `$1,206,034` (`$24.12/t` base · `$24.38/t` risk-adjusted across `8.62` sea days)
- **Timing Analysis:** Waiting 7 days adds `+$2,000` expected cost with only `45.8%` probability of being cheaper → safely rejects waiting and recommends chartering immediately.

---

## 3. Why This Approach Is Better

Rather than claiming to replace global commercial suites like Kpler or Veson IMOS, this system is engineered specifically for **SAIL's overseas-to-East-Coast bulk procurement workflow** and improves on typical forecasting prototypes in five practical ways:

| Dimension | Typical Forecast Notebook / Reactive Desk | SAIL Freight Intelligence |
| :--- | :--- | :--- |
| **Decision Output** | Outputs a raw number (*"Panamax will be $19.04/t next week"*). | Outputs an actionable charter plan: vessel, berth fit, timing window, contract horizon, and total dollar exposure. |
| **Physical Practicality** | Ignores port infrastructure — can pick a cheap Capesize that physically cannot enter shallow Indian ports. | Enforces **Draft, LOA, Beam, DWT, and availability** up front and visualizes exact clearance margins in meters. |
| **Uncertainty Handling** | Trusts point forecasts, causing costly losses if spot rates spike while waiting. | Uses **1,000-run Monte Carlo simulation** + a **55% probability threshold** so waiting is only recommended when risk-adjusted savings are justified. |
| **Full Cost Accounting** | Compares ocean freight rate per tonne alone. | Optimizes **all-in risk-adjusted voyage cost** (freight + bunker fuel + port handling + waiting demurrage + downside risk). |
| **Auditability & Trust** | Black-box ML score or LLM-generated guess that finance teams cannot sign off on. | Every vessel rejection, cost component, and timing threshold is **deterministic, reproducible, and explained** in the response payload and UI. |

---

## 4. Project Structure

```text
SAIL-Freight-Intelligence/
├── backend/
│   ├── main.py                        # FastAPI service & REST endpoints
│   ├── decision_engine.py             # End-to-end orchestration pipeline
│   ├── vessel_engine.py               # Fleet & loading/discharge berth feasibility
│   ├── risk_engine.py                 # 1,000-trial Monte Carlo freight risk simulation
│   ├── scenario_engine.py             # Now / 7-day / 14-day voyage cost comparison
│   ├── market_data.py                 # Current spot rate lookup
│   ├── data_loader.py                 # Port berth dimension aggregation & fallback loader
│   ├── economics/
│   │   ├── voyage_cost.py             # Freight, bunker fuel, port & demurrage calculator
│   │   ├── optimization.py            # Risk-adjusted charter timing optimizer
│   │   └── contract_strategy.py       # Spot vs. short-term vs. medium-term evaluator
│   ├── forecasting/
│   │   ├── xgboost_forecast.py        # Route/class XGBoost 30-day recursive forecaster
│   │   └── evaluate_forecast.py       # Naive persistence baseline evaluator (MAE/RMSE)
│   ├── data/                          # Route distances, vessel specs, East Coast port limits & historical freight
│   └── requirements.txt
├── frontend/
│   ├── index.html
│   ├── package.json
│   └── src/
│       ├── App.jsx                    # Charter decision workspace
│       ├── App.css                    # Design tokens, layout & responsive styles
│       ├── index.css                  # Base typography & neutral palette
│       └── components/
│           ├── ForecastChart.jsx      # Interactive 30-day SVG forecast chart with spot baseline
│           ├── PortClearance.jsx      # Scaled Draft / LOA / Beam berth clearance gauges
│           └── Icons.jsx              # Unified 16px vector icon set
└── SAIL_Freight_Decision_Intelligence_PRD.txt  # Full SIH26006 PRD & literature review
```

---

## 5. Quick Start

### Prerequisites
- **Python 3.10+**
- **Node.js 18+** and **npm**

### 1. Start the Backend API

Run commands from inside `backend/` (CSV datasets are resolved relative to `backend/data/`):

```bash
cd backend
pip install -r requirements.txt
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

- Health check: `http://127.0.0.1:8000/health`
- Interactive Swagger docs: `http://127.0.0.1:8000/docs`

### 2. Start the Frontend Workspace

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open **`http://localhost:5173`** in your browser.

> **Note on compute time:** Each `/api/decision` request trains route-specific XGBoost models across all feasible vessels on the fly against 51k historical rows, so an analysis typically takes 15–40 seconds on CPU.

---

## 6. API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Service health check (`{"status": "healthy"}`) |
| `GET` | `/api/decision?cargo_quantity=50000&origin=Australia&destination=Dhamra` | Runs full vessel feasibility, 30-day forecasting, voyage economics, Monte Carlo risk, timing, and contract strategy |
| `GET` | `/api/forecast?vessel_class=Panamax&days=30` | Returns 30-day XGBoost freight rate projections for a given vessel class |

Standalone backend diagnostics (run from `backend/`):

```bash
python inspect_freight.py
python forecasting/xgboost_forecast.py
python forecasting/evaluate_forecast.py
```

---

## 7. Data Scope & Production Path

- **Port constraints & routes:** Models real East Coast Indian steel-import ports (`Dhamra`, `Paradip`, `Visakhapatnam`, `Gangavaram`, `Gopalpur`, `Sagar-Sandheads`, `Haldia`) with berth draft/LOA/beam dimensions and overseas route distances.
- **Freight & fleet datasets:** Commercial Baltic Exchange / Platts route histories and live AIS feeds are proprietary, so this SIH prototype uses structured synthetic/proxy historical freight (`51,100` daily rows) and representative bulk carrier specs (`Handysize` to `Capesize`).
- **Drop-in production upgrade:** Data ingestion is decoupled from the forecasting, risk, and optimization modules — commercial freight indices, live bunker prices, and AIS port-congestion feeds can replace the CSV loaders without changing the decision engine or API contract.
