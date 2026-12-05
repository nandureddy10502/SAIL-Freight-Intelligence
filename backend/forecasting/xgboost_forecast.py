from functools import lru_cache
import pandas as pd
import numpy as np
from xgboost import XGBRegressor


@lru_cache(maxsize=1)
def _load_freight_data():
    df = pd.read_csv("data/freight.csv")
    df["date"] = pd.to_datetime(df["date"])
    return df


def create_features(df):

    df = df.copy()

    df["lag_1"] = df["freight_rate"].shift(1)
    df["lag_2"] = df["freight_rate"].shift(2)
    df["lag_3"] = df["freight_rate"].shift(3)
    df["lag_7"] = df["freight_rate"].shift(7)

    df["rolling_7"] = df["freight_rate"].rolling(7).mean()
    df["rolling_14"] = df["freight_rate"].rolling(14).mean()

    df["day_of_week"] = df["date"].dt.dayofweek
    df["day_of_year"] = df["date"].dt.dayofyear

    return df


def train_model(
    origin="Australia",
    destination="Dhamra",
    vessel_class="Panamax"
):

    df = _load_freight_data()

    df = df[
        (df["origin"] == origin) &
        (df["destination"] == destination) &
        (df["vessel_class"] == vessel_class)
    ].copy()

    if df.empty:
        raise ValueError(
            f"No freight data available for "
            f"{origin} → {destination} → {vessel_class}"
        )

    df = df.sort_values("date").reset_index(drop=True)

    if len(df) < 30:
        raise ValueError(
            f"Insufficient historical data for "
            f"{origin} → {destination} → {vessel_class}"
        )

    training_data = create_features(df).dropna()

    features = [
        "lag_1",
        "lag_2",
        "lag_3",
        "lag_7",
        "rolling_7",
        "rolling_14",
        "day_of_week",
        "day_of_year"
    ]

    X = training_data[features]
    y = training_data["freight_rate"]

    model = XGBRegressor(
        n_estimators=300,
        max_depth=5,
        learning_rate=0.05,
        subsample=0.8,
        colsample_bytree=0.8,
        objective="reg:squarederror",
        n_jobs=1,
        random_state=42
    )

    model.fit(X, y)

    return model, df, features


@lru_cache(maxsize=64)
def _forecast_future_cached(origin, destination, vessel_class, days):

    model, df, features = train_model(
        origin,
        destination,
        vessel_class
    )

    history = list(df["freight_rate"])

    last_date = df["date"].iloc[-1]

    forecasts = []

    for i in range(1, days + 1):

        current_date = last_date + pd.Timedelta(days=i)

        lag_1 = history[-1]
        lag_2 = history[-2]
        lag_3 = history[-3]
        lag_7 = history[-7]

        rolling_7 = np.mean(history[-7:])
        rolling_14 = np.mean(history[-14:])

        day_of_week = current_date.dayofweek
        day_of_year = current_date.dayofyear

        X_future = pd.DataFrame(
            [[
                lag_1,
                lag_2,
                lag_3,
                lag_7,
                rolling_7,
                rolling_14,
                day_of_week,
                day_of_year
            ]],
            columns=features
        )

        prediction = float(
            model.predict(X_future)[0]
        )

        prediction = max(prediction, 5)

        history.append(prediction)

        forecasts.append((
            current_date.strftime("%Y-%m-%d"),
            round(prediction, 2)
        ))

    return tuple(forecasts)


def forecast_future(
    origin="Australia",
    destination="Dhamra",
    vessel_class="Panamax",
    days=30
):
    cached = _forecast_future_cached(origin, destination, vessel_class, days)
    return [
        {"date": date, "forecast": value}
        for date, value in cached
    ]


if __name__ == "__main__":

    forecast = forecast_future(
        origin="Australia",
        destination="Dhamra",
        vessel_class="Panamax",
        days=30
    )

    print()
    print("ROUTE-SPECIFIC PANAMAX FREIGHT FORECAST")
    print("=======================================")

    for row in forecast:
        print(row)