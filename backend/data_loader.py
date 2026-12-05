import pandas as pd
import numpy as np

def get_ports_data():
    # Read the real world data
    df = pd.read_csv("data/new_ports_csv.csv")
    
    # Group by Port to find the maximum allowed dimensions across all berths
    grouped = df.groupby("Port").agg({
        "Draft_m": "max",
        "LOA_m": "max",
        "Beam_m": "max"
    }).reset_index()
    
    # Rename columns to match what the engine expects
    grouped = grouped.rename(columns={
        "Port": "port",
        "Draft_m": "max_draft",
        "LOA_m": "max_loa",
        "Beam_m": "max_beam"
    })
    
    # Load old proxy data to fill in the missing columns if available
    try:
        proxy_df = pd.read_csv("data/ports.csv")
        # Merge the missing columns from the proxy data
        grouped = pd.merge(
            grouped, 
            proxy_df[["port", "handling_rate", "congestion", "waiting_days"]], 
            on="port", 
            how="left"
        )
    except FileNotFoundError:
        # If proxy data is deleted or unavailable, we generate empty columns
        grouped["handling_rate"] = np.nan
        grouped["congestion"] = np.nan
        grouped["waiting_days"] = np.nan

    # For any port that didn't have proxy data (or if proxy data file was missing),
    # we generate sensible default values based on the draft size.
    def calculate_handling_rate(draft):
        return round(draft * 3000, 0)
        
    def calculate_waiting_days(draft):
        return round(max(0.5, 4.0 - 0.2 * draft), 1)
        
    def calculate_congestion(wait_days):
        return round(wait_days * 0.2, 2)
    
    # Fill NaN values with our formulas
    if grouped["handling_rate"].isna().any():
        grouped["handling_rate"] = grouped["handling_rate"].fillna(grouped["max_draft"].apply(calculate_handling_rate))
    
    if grouped["waiting_days"].isna().any():
        grouped["waiting_days"] = grouped["waiting_days"].fillna(grouped["max_draft"].apply(calculate_waiting_days))
        
    if grouped["congestion"].isna().any():
        grouped["congestion"] = grouped["congestion"].fillna(grouped["waiting_days"].apply(calculate_congestion))
        
    return grouped
