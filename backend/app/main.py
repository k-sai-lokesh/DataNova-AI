from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, FileResponse
import pandas as pd
import numpy as np
import json
import os
import sys
import shutil
import io
from typing import Optional
from pydantic import BaseModel

from app.analytics import (
    profile_dataset,
    clean_dataset,
    run_diagnostics,
    run_forecasts,
    generate_recommendations
)

app = FastAPI(title="DataNova AI Backend", version="1.0.0")

# Enable CORS for Next.js frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # In production, restrict this to the frontend URL
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

UPLOAD_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)

# In-memory storage for active datasets to avoid loading from disk repeatedly
CURRENT_DATASETS = {}

# Sample datasets
SAMPLE_DATASETS_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "samples")
os.makedirs(SAMPLE_DATASETS_DIR, exist_ok=True)

# Define request schemas
class CleanOptions(BaseModel):
    remove_duplicates: bool = True
    missing_strategy: str = "impute" # "impute" or "drop"
    handle_outliers: bool = True

class ChatRequest(BaseModel):
    message: str
    dataset_name: str

# Create sample datasets on startup if they don't exist
@app.on_event("startup")
def create_sample_datasets():
    # 1. E-Commerce Sales Dataset
    sales_path = os.path.join(SAMPLE_DATASETS_DIR, "ecommerce_sales.csv")
    if not os.path.exists(sales_path):
        np_rng = os.environ.get("TEST_RNG_SEED", "42")
        np.random.seed(int(np_rng)) if np_rng.isdigit() else np.random.seed(42)
        dates = pd.date_range(start="2025-01-01", periods=180, freq="D")
        categories = ["Electronics", "Apparel", "Home & Kitchen", "Office Supplies", "Premium Goods"]
        regions = ["North America", "Europe", "Asia-Pacific", "South India", "Latin America"]
        
        data = []
        for date in dates:
            for cat in categories:
                for reg in regions:
                    # Generate some realistic sales, pricing, and discount data
                    base_sales = 5000 if reg == "North America" else 3000
                    if reg == "South India" and cat == "Electronics":
                        base_sales *= 1.5 # Boost sales in South India for Electronics
                        
                    # Seasonality / Trend
                    day_factor = 1 + 0.15 * np.sin(2 * np.pi * date.dayofyear / 365)
                    trend_factor = 1 + 0.002 * (date - dates[0]).days # Growth
                    
                    qty = int(np.random.randint(10, 100) * day_factor * trend_factor)
                    price = float(np.random.choice([299.99, 49.99, 120.0, 15.5, 999.0] if cat == "Electronics" or cat == "Premium Goods" else [19.99, 39.99, 9.99]))
                    discount = float(np.random.choice([0.0, 0.05, 0.10, 0.15, 0.20], p=[0.5, 0.2, 0.15, 0.1, 0.05]))
                    
                    revenue = qty * price * (1 - discount)
                    profit = revenue * (0.45 - discount) # Lower margin if high discount
                    
                    data.append({
                        "Date": date.strftime("%Y-%m-%d"),
                        "Region": reg,
                        "Category": cat,
                        "Quantity": qty,
                        "Price": price,
                        "Discount": discount,
                        "Revenue": round(revenue, 2),
                        "Profit": round(profit, 2),
                        "Customer_Satisfaction": round(np.random.uniform(3.5, 5.0), 2)
                    })
        pd.DataFrame(data).to_csv(sales_path, index=False)
        
    # 2. Customer Churn Dataset
    churn_path = os.path.join(SAMPLE_DATASETS_DIR, "customer_churn.csv")
    if not os.path.exists(churn_path):
        np.random.seed(42)
        n_customers = 1000
        
        tenure = np.random.randint(1, 72, n_customers)
        monthly_charges = np.random.uniform(19.99, 120.0, n_customers)
        total_charges = tenure * monthly_charges * np.random.uniform(0.95, 1.05, n_customers)
        
        # Determine churn based on tenure, contract type and charges
        churn_prob = 1 / (1 + np.exp(-(
            -0.05 * tenure + 
            0.01 * monthly_charges - 
            1.5 * (np.random.choice([0, 1], n_customers, p=[0.7, 0.3])) # Contract: 1 for Year, 0 for Month-to-Month
        )))
        churn = (np.random.rand(n_customers) < churn_prob).astype(int)
        
        data = {
            "CustomerID": [f"CUST-{i:04d}" for i in range(n_customers)],
            "Age": np.random.randint(18, 75, n_customers),
            "Gender": np.random.choice(["Male", "Female"], n_customers),
            "Tenure": tenure,
            "Contract": np.random.choice(["Month-to-month", "One year", "Two year"], n_customers, p=[0.5, 0.3, 0.2]),
            "MonthlyCharges": np.round(monthly_charges, 2),
            "TotalCharges": np.round(total_charges, 2),
            "PaymentMethod": np.random.choice(["Electronic check", "Mailed check", "Bank transfer", "Credit card"], n_customers),
            "SupportTickets": np.random.poisson(lam=1.5, size=n_customers),
            "Churn": churn
        }
        pd.DataFrame(data).to_csv(churn_path, index=False)

@app.get("/api/health")
def health():
    return {"status": "healthy", "service": "DataNova AI Engine"}

@app.get("/api/samples")
def list_samples():
    files = os.listdir(SAMPLE_DATASETS_DIR)
    return {"samples": [f.replace(".csv", "") for f in files if f.endswith(".csv")]}

@app.post("/api/upload")
def upload_dataset(file: UploadFile = File(...)):
    try:
        file_path = os.path.join(UPLOAD_DIR, file.filename)
        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
            
        # Parse file
        if file.filename.endswith(".csv"):
            df = pd.read_csv(file_path)
        elif file.filename.endswith((".xlsx", ".xls")):
            df = pd.read_excel(file_path)
        elif file.filename.endswith(".json"):
            df = pd.read_json(file_path)
        elif file.filename.endswith(".parquet"):
            df = pd.read_parquet(file_path)
        else:
            raise HTTPException(status_code=400, detail="Unsupported file format")
            
        CURRENT_DATASETS[file.filename] = df
        
        # Profile dataset
        profile = profile_dataset(df)
        diagnostics = run_diagnostics(df, profile["target_column"])
        
        # Run forecast on the target
        forecast = {}
        if len(profile["column_types"]["datetime"]) > 0:
            date_col = profile["column_types"]["datetime"][0]
            target_col = profile["target_column"]
            forecast = run_forecasts(df, date_col, target_col)
            
        recs = generate_recommendations(profile, diagnostics, forecast)
        
        return {
            "dataset_name": file.filename,
            "profile": profile,
            "diagnostics": diagnostics,
            "forecast": forecast,
            "recommendations": recs
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to process file: {str(e)}")

@app.get("/api/load_sample/{name}")
def load_sample(name: str):
    try:
        filename = f"{name}.csv"
        file_path = os.path.join(SAMPLE_DATASETS_DIR, filename)
        if not os.path.exists(file_path):
            raise HTTPException(status_code=404, detail="Sample dataset not found")
            
        df = pd.read_csv(file_path)
        CURRENT_DATASETS[filename] = df
        
        # Profile dataset
        profile = profile_dataset(df)
        diagnostics = run_diagnostics(df, profile["target_column"])
        
        # Run forecast on the target
        forecast = {}
        if len(profile["column_types"]["datetime"]) > 0:
            date_col = profile["column_types"]["datetime"][0]
            target_col = profile["target_column"]
            forecast = run_forecasts(df, date_col, target_col)
        elif name == "ecommerce_sales": # Force Date column parsing if not caught
            df["Date"] = pd.to_datetime(df["Date"])
            forecast = run_forecasts(df, "Date", "Revenue")
            
        recs = generate_recommendations(profile, diagnostics, forecast)
        
        return {
            "dataset_name": filename,
            "profile": profile,
            "diagnostics": diagnostics,
            "forecast": forecast,
            "recommendations": recs
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to load sample: {str(e)}")

@app.post("/api/clean")
def clean_dataset_endpoint(
    dataset_name: str = Form(...),
    remove_duplicates: bool = Form(True),
    missing_strategy: str = Form("impute"),
    handle_outliers: bool = Form(True)
):
    if dataset_name not in CURRENT_DATASETS:
        # Check files on disk
        file_path = os.path.join(UPLOAD_DIR, dataset_name)
        if not os.path.exists(file_path):
            file_path = os.path.join(SAMPLE_DATASETS_DIR, dataset_name)
            if not os.path.exists(file_path):
                raise HTTPException(status_code=404, detail="Dataset not found")
        
        if file_path.endswith(".csv"):
            df = pd.read_csv(file_path)
        else:
            df = pd.read_excel(file_path)
        CURRENT_DATASETS[dataset_name] = df
        
    df = CURRENT_DATASETS[dataset_name]
    
    # Clean the dataset
    options = {
        "remove_duplicates": remove_duplicates,
        "missing_strategy": missing_strategy,
        "handle_outliers": handle_outliers
    }
    
    cleaned_df = clean_dataset(df, options)
    
    # Store cleaned version back
    CURRENT_DATASETS[dataset_name] = cleaned_df
    
    # Re-profile
    profile = profile_dataset(cleaned_df)
    diagnostics = run_diagnostics(cleaned_df, profile["target_column"])
    forecast = {}
    if len(profile["column_types"]["datetime"]) > 0:
        forecast = run_forecasts(cleaned_df, profile["column_types"]["datetime"][0], profile["target_column"])
    recs = generate_recommendations(profile, diagnostics, forecast)
    
    return {
        "dataset_name": dataset_name,
        "message": "Dataset successfully cleaned and re-profiled.",
        "profile": profile,
        "diagnostics": diagnostics,
        "forecast": forecast,
        "recommendations": recs
    }

@app.post("/api/chat")
def chat_analyst(request: ChatRequest):
    message_lower = request.message.lower()
    dataset_name = request.dataset_name
    
    if dataset_name not in CURRENT_DATASETS:
        return {"response": "Please upload or select a dataset first to enable the AI Analyst."}
        
    df = CURRENT_DATASETS[dataset_name]
    profile = profile_dataset(df)
    target = profile["target_column"]
    
    # Quick analysis logic
    response_text = ""
    chart_data = None
    table_data = None
    
    try:
        is_asking_changes = any(w in message_lower for w in ["change", "changes", "found", "founded", "find", "findings", "insight", "insights", "what did you", "detect", "detected", "result", "results"])
        
        if is_asking_changes:
            diagnostics = run_diagnostics(df, target)
            anoms = diagnostics.get("anomalies", {"count": 0, "percentage": 0})
            
            # Forecast summary
            forecast_summary = ""
            if len(profile["column_types"]["datetime"]) > 0:
                date_col = profile["column_types"]["datetime"][0]
                forecast = run_forecasts(df, date_col, target)
                if "error" not in forecast:
                    fc = forecast["forecast"]
                    forecast_summary = f"Holt-Winters projection estimates a target value between {round(fc[0]['value'], 2)} and {round(fc[-1]['value'], 2)}."
                else:
                    forecast_summary = "Forecast generation is currently unavailable."
            else:
                forecast_summary = "No datetime timeline detected to forecast trends."
                
            # Recommendations summary
            recs = generate_recommendations(profile, diagnostics, {})
            recs_summary = ""
            for i, r in enumerate(recs[:2]):
                recs_summary += f"\n  - **{r['title']}** (ROI: {r['roi']} | Priority: {r['priority']})"
                
            # Features summary
            features_summary = ""
            if "feature_importance" in diagnostics:
                features_summary = ", ".join([f"`{x['feature']}` ({x['importance']}%)" for x in diagnostics["feature_importance"][:3]])
            else:
                features_summary = "No significant numeric drivers isolated."
                
            response_text = f"""### AI-Driven Findings & Key Changes
Here is the complete registry of insights, anomalies, and changes discovered in the dataset:

1. **Ingestion & Data Structure**:
   - Inferred Business Domain: **{profile['domain']}**
   - Identified Target Variable: `{target}`
   - Health Rating: **{profile['health']['health_score']}%** (Completeness: {round(100 - profile['health']['missing_percent'], 1)}%)

2. **Data Anomalies & Issues Discovered**:
   - Duplicated rows: **{profile['health']['duplicate_count']}**
   - Statistical outliers: **{profile['health']['outlier_count']}**
   - Isolation Forest Anomalies: **{anoms['count']}** records ({anoms['percentage']}% of dataset)

3. **Driving Forces (Impact on {target})**:
   - Top metrics influencing `{target}`: {features_summary}

4. **Predictive Analytics & Timeline Trends**:
   - {forecast_summary}

5. **Top Prescriptive Recommendations**:
   {recs_summary}

*Tip: You can use the **Data Cleaning Panel** (Chapter 3) to automatically apply fixes for the duplicates and outliers identified above!*
"""
        elif "summary" in message_lower or "summarize" in message_lower:
            response_text = f"""### Dataset Summary
- **Business Domain**: {profile['domain']}
- **Total Records**: {profile['rows']} rows and {profile['columns_count']} columns.
- **Data Health Score**: {profile['health']['health_score']}/100.
- **Primary Metric detected**: `{target}`.
- **Key Columns**:
  - *Numerical*: {', '.join(profile['column_types']['numerical'][:4])}
  - *Categorical*: {', '.join(profile['column_types']['categorical'][:4])}
  - *Datetime*: {', '.join(profile['column_types']['datetime'])}
"""
        elif "anomaly" in message_lower or "anomalies" in message_lower or "outlier" in message_lower:
            diagnostics = run_diagnostics(df, target)
            anoms = diagnostics.get("anomalies", {"count": 0, "percentage": 0})
            response_text = f"""### Anomaly & Outlier Report
- **Anomalies Detected**: {anoms['count']} rows ({anoms['percentage']}% of the dataset).
- **Impact**: Anomalies could represent operational exceptions, sensor faults, or extreme customer transactions.
- **Action**: You can use the **Data Cleaning Panel** to automatically clip or handle these anomalies.
"""
            # Add anomalies table
            if anoms['count'] > 0:
                indices = anoms['indices']
                anom_rows = df.iloc[indices].head(5)
                table_data = {
                    "headers": list(anom_rows.columns),
                    "rows": anom_rows.values.tolist()
                }
        elif "segment" in message_lower or "cluster" in message_lower:
            diagnostics = run_diagnostics(df, target)
            segments = diagnostics.get("segmentation", [])
            if len(segments) > 0:
                response_text = "### Customer/Record Segmentation\nWe discovered the following clusters in your dataset based on numerical characteristics:\n\n"
                for seg in segments:
                    response_text += f"- **{seg['name']}** ({seg['size_percentage']}% of data, {seg['size']} rows):\n"
                    response_text += f"  - Characteristics: {', '.join(seg['characteristics'])}\n"
            else:
                response_text = "Not enough numerical variables found to run K-Means segmentation (minimum of 2 required)."
        elif "predict" in message_lower or "forecast" in message_lower:
            if len(profile["column_types"]["datetime"]) > 0:
                date_col = profile["column_types"]["datetime"][0]
                forecast = run_forecasts(df, date_col, target)
                if "error" not in forecast:
                    response_text = f"""### Time Series Forecast for `{target}`
- **Methodology**: Holt-Winters Triple Exponential Smoothing.
- **Model Confidence**: {forecast['confidence_score']}%
- **Key Trend**: The forecast projects `{target}` averages will stand at {round(sum(x['value'] for x in forecast['forecast'])/len(forecast['forecast']), 2)} in the upcoming period.
"""
                    chart_data = {
                        "type": "forecast",
                        "historical": forecast["historical"][-30:], # Last 30 historical points
                        "forecast": forecast["forecast"]
                    }
                else:
                    response_text = f"Could not generate forecast: {forecast['error']}"
            else:
                response_text = "Time-series forecasting requires at least one Datetime column in the dataset."
        elif "sql" in message_lower:
            response_text = f"""### Auto-Generated SQL
Here is the ANSI-SQL query that summarizes your primary metrics:
```sql
SELECT 
    COUNT(*) AS total_records,
    ROUND(AVG({target}), 2) AS average_{target},
    ROUND(SUM({target}), 2) AS total_{target}
FROM dataset_table
GROUP BY 1 
ORDER BY total_{target} DESC;
```
*You can execute this query in your data warehouse (e.g. Snowflake, BigQuery, DuckDB).*
"""
        elif "python" in message_lower:
            response_text = f"""### Auto-Generated Python Analysis Script
You can use this script to replicate the analysis locally:
```python
import pandas as pd
import numpy as np

# Load data
df = pd.read_csv('dataset.csv')

# Dynamic Aggregation
target_col = '{target}'
print("--- SUMMARY STATISTICS ---")
print(df[target_col].describe())

# Correlation with other numeric variables
numeric_df = df.select_dtypes(include=[np.number])
correlations = numeric_df.corr()[target_col].sort_values(ascending=False)
print("\\n--- TOP CORRELATIONS ---")
print(correlations)
```
"""
        elif "recommend" in message_lower or "should we do" in message_lower:
            diagnostics = run_diagnostics(df, target)
            forecast = {}
            if len(profile["column_types"]["datetime"]) > 0:
                forecast = run_forecasts(df, profile["column_types"]["datetime"][0], target)
            recs = generate_recommendations(profile, diagnostics, forecast)
            
            response_text = "### Prescriptive Recommendations\nHere is your AI Action Plan:\n\n"
            for i, rec in enumerate(recs):
                response_text += f"{i+1}. **{rec['title']}** (ROI: {rec['roi']} | Impact: {rec['impact']})\n"
                response_text += f"   - *Details*: {rec['description']}\n"
        else:
            # General Query: Try to compute statistics on columns if they are mentioned
            found_col = None
            for col in df.columns:
                if col.lower() in message_lower:
                    found_col = col
                    break
                    
            if found_col:
                stat = profile["statistics"][found_col]
                if stat["type"] == "numerical":
                    response_text = f"""I checked the column **{found_col}** in the dataset:
- **Average**: {round(stat['mean'], 2)}
- **Range**: {round(stat['min'], 2)} to {round(stat['max'], 2)}
- **Data Completeness**: {stat['non_null_count']}/{profile['rows']} values.
"""
                    # Get top correlations
                    correlations = []
                    if found_col in profile["correlation_matrix"]:
                        corr_dict = profile["correlation_matrix"][found_col]
                        sorted_corr = sorted(corr_dict.items(), key=lambda x: abs(x[1]), reverse=True)
                        for other_col, val in sorted_corr:
                            if other_col != found_col and abs(val) > 0.1:
                                correlations.append(f"`{other_col}` ({'+' if val > 0 else ''}{val})")
                        if correlations:
                            response_text += f"- **Key Correlations**: Influenced by/linked to {', '.join(correlations[:3])}."
                else:
                    cats = stat.get("top_categories", {})
                    response_text = f"I checked the categorical column **{found_col}** in the dataset. Here are the top classes:\n"
                    for cat, cnt in list(cats.items())[:3]:
                        response_text += f"- **{cat}**: {cnt} times ({round(cnt/profile['rows']*100, 1)}%)\n"
            else:
                response_text = f"""I am your AI Chat Analyst. I can inspect your dataset and execute queries, forecasts, or clustering on your behalf.
Try asking me:
- *"Summarize this dataset"*
- *"Show customer segments"*
- *"What will happen next to {target}?"*
- *"Find anomalies in the dataset"*
- *"Generate the SQL for this"*
"""
    except Exception as e:
        response_text = f"Error performing dynamic analysis: {str(e)}"
        
    return {
        "response": response_text,
        "chart_data": chart_data,
        "table_data": table_data
    }

@app.post("/api/export_report")
def export_report(
    dataset_name: str = Form(...),
    format: str = Form("markdown") # "markdown", "excel", "json"
):
    if dataset_name not in CURRENT_DATASETS:
        raise HTTPException(status_code=404, detail="Dataset not found")
        
    df = CURRENT_DATASETS[dataset_name]
    profile = profile_dataset(df)
    target = profile["target_column"]
    diagnostics = run_diagnostics(df, target)
    forecast = {}
    if len(profile["column_types"]["datetime"]) > 0:
        forecast = run_forecasts(df, profile["column_types"]["datetime"][0], target)
    recs = generate_recommendations(profile, diagnostics, forecast)
    
    if format == "json":
        report_data = {
            "profile": profile,
            "diagnostics": diagnostics,
            "forecast": forecast,
            "recommendations": recs
        }
        return JSONResponse(content=report_data)
        
    elif format == "excel":
        # Create an Excel report in memory
        output = io.BytesIO()
        with pd.ExcelWriter(output, engine='xlsxwriter' if 'xlsxwriter' in sys.modules else 'openpyxl') as writer:
            # Sheet 1: Data Overview
            summary_df = pd.DataFrame([
                {"Metric": "Business Domain", "Value": profile["domain"]},
                {"Metric": "Rows Count", "Value": profile["rows"]},
                {"Metric": "Columns Count", "Value": profile["columns_count"]},
                {"Metric": "Health Score", "Value": f"{profile['health']['health_score']}%"},
                {"Metric": "Target Column", "Value": target}
            ])
            summary_df.to_excel(writer, sheet_name='Executive Summary', index=False)
            
            # Sheet 2: Recommendations
            recs_df = pd.DataFrame(recs)
            recs_df.to_excel(writer, sheet_name='AI Action Plan', index=False)
            
            # Sheet 3: Schema Stats
            stats_rows = []
            for col, val in profile["statistics"].items():
                stats_rows.append({
                    "Column": col,
                    "Type": val["type"],
                    "Completeness": f"{val['non_null_count']}/{profile['rows']}",
                    "Min": val.get("min", "N/A"),
                    "Max": val.get("max", "N/A"),
                    "Mean": val.get("mean", "N/A")
                })
            pd.DataFrame(stats_rows).to_excel(writer, sheet_name='Data Dictionary', index=False)
            
        output.seek(0)
        return FileResponse(
            output, 
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", 
            filename=f"DataNova_AI_Report_{dataset_name.split('.')[0]}.xlsx"
        )
        
    else: # Default Markdown Report
        md = f"""# DATANOVA AI EXECUTIVE REPORT
**Dataset**: {dataset_name}
**Domain**: {profile['domain']}
**Health Score**: {profile['health']['health_score']}/100

---

## 1. Executive Summary
The dataset has {profile['rows']} rows and {profile['columns_count']} columns, showing a data health rating of {profile['health']['health_score']}% due to {profile['health']['missing_count']} missing elements and {profile['health']['duplicate_count']} duplicated rows.
The primary business KPI identified is **{target}**.

## 2. Diagnostics & Root Cause Analysis
- **Segments Discovered**: {len(diagnostics.get('segmentation', []))} distinct clusters.
- **Anomalies**: {diagnostics.get('anomalies', {}).get('count', 0)} outlying records detected.
- **Top Business Drivers (Feature Importance)**:
"""
        for item in diagnostics.get("feature_importance", [])[:3]:
            md += f"  - `{item['feature']}`: {item['importance']}%\n"
            
        md += """
## 3. Forecasting Summary
"""
        if "forecast" in forecast and not "error" in forecast:
            fc = forecast["forecast"]
            md += f"- **Method**: Holt-Winters Exponential Smoothing (Confidence: {forecast['confidence_score']}%)\n"
            md += f"- **Forecast Period**: {len(fc)} intervals\n"
            md += f"- **Predicted Value Range**: {round(fc[0]['value'], 2)} to {round(fc[-1]['value'], 2)}\n"
        else:
            md += "Time-series forecast could not be calculated (no datetime column).\n"
            
        md += "\n## 4. Business Recommendations\n"
        for i, rec in enumerate(recs):
            md += f"### Recommendation {i+1}: {rec['title']} (Priority: {rec['priority']})\n"
            md += f"- **Impact**: {rec['impact']} | Expected ROI: {rec['roi']}\n"
            md += f"- **Risk Assessment**: {rec['risk']} (Confidence: {rec['confidence']}%)\n"
            md += f"- **Action Plan**: {rec['description']}\n\n"
            
        return {"report": md}

if __name__ == "__main__":
    import uvicorn
    import sys
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
