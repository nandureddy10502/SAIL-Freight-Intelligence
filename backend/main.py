from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from decision_engine import run_decision
from economics.voyage_cost import calculate_voyage_cost
from forecasting.xgboost_forecast import forecast_future


app = FastAPI(
    title="SAIL Freight Decision Intelligence Engine",
    description="Decision support API for vessel chartering and bulk cargo procurement",
    version="1.0.0"
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"]
)


@app.get("/")
def root():
    return {
        "message": "SAIL Freight Decision Engine API",
        "status": "running"
    }


@app.get("/health")
def health():
    return {
        "status": "healthy"
    }


@app.get("/api/forecast")
def get_forecast(
    origin: str = "Australia",
    destination: str = "Dhamra",
    vessel_class: str = "Panamax",
    days: int = Query(30, ge=1, le=90)
):
    try:
        forecast = forecast_future(
            origin=origin,
            destination=destination,
            vessel_class=vessel_class,
            days=days
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return {
        "origin": origin,
        "destination": destination,
        "vessel_class": vessel_class,
        "days": days,
        "forecast": forecast
    }


@app.get("/api/decision")
def get_decision(
    cargo_quantity: int = Query(50000, gt=0),
    origin: str = "Australia",
    destination: str = "Dhamra"
):
    return run_decision(
        cargo_quantity=cargo_quantity,
        origin=origin,
        destination=destination
    )


@app.get("/api/scenario")
def get_scenario(
    cargo_quantity: int = Query(50000, gt=0),
    freight_rate: float = Query(19.00, ge=0),
    distance_nm: float = Query(3000, gt=0),
    vessel_speed: float = Query(14.5, gt=0),
    fuel_price: float = Query(600, ge=0),
    fuel_consumption: float = Query(35, ge=0),
    port_cost: float = Query(75000, ge=0),
    waiting_days: float = Query(1.2, ge=0),
    demurrage_per_day: float = Query(25000, ge=0)
):
    result = calculate_voyage_cost(
        cargo_quantity=cargo_quantity,
        freight_rate=freight_rate,
        distance_nm=distance_nm,
        vessel_speed=vessel_speed,
        fuel_price=fuel_price,
        fuel_consumption=fuel_consumption,
        port_cost=port_cost,
        waiting_days=waiting_days,
        demurrage_per_day=demurrage_per_day
    )

    return {
        "inputs": {
            "cargo_quantity": cargo_quantity,
            "freight_rate": freight_rate,
            "distance_nm": distance_nm,
            "vessel_speed": vessel_speed,
            "fuel_price": fuel_price,
            "fuel_consumption": fuel_consumption,
            "port_cost": port_cost,
            "waiting_days": waiting_days,
            "demurrage_per_day": demurrage_per_day
        },
        "result": result
    }
