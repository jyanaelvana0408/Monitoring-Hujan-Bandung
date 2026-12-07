from flask import Flask, jsonify
from flask_cors import CORS
import joblib
import numpy as np
import pandas as pd
from pathlib import Path

app = Flask(__name__)
CORS(app)

MODEL_PATH = Path(__file__).resolve().parent / "rainfall_model_candidate.joblib"
bundle = joblib.load(MODEL_PATH)

models = bundle["models"]
feature_cols = bundle["feature_cols"]
latest_features = bundle["latest_features"]
base_date = pd.to_datetime(bundle["base_date"])

@app.route("/health", methods=["GET"])
def health():
    return jsonify({
        "status": "ok",
        "base_date": base_date.strftime("%Y-%m-%d"),
        "model": "RF + HGB"
    })

@app.route("/forecast", methods=["GET"])
def forecast():
    rows = []
    X = latest_features[feature_cols]

    for horizon in range(1, 8):
        model_pair = models[horizon]

        rf_log = float(model_pair["rf"].predict(X)[0])
        hgb_log = float(model_pair["hgb"].predict(X)[0])

        rf_mm = max(0.0, float(np.expm1(rf_log)))
        hgb_mm = max(0.0, float(np.expm1(hgb_log)))
        prediction = (rf_mm + hgb_mm) / 2.0

        target_date = base_date + pd.Timedelta(days=horizon)

        rows.append({
            "horizon": f"t+{horizon}",
            "date": target_date.strftime("%Y-%m-%d"),
            "rf_mm": round(rf_mm, 2),
            "hgb_mm": round(hgb_mm, 2),
            "rain_mm": round(prediction, 2)
        })

    return jsonify({
        "base_date": base_date.strftime("%Y-%m-%d"),
        "model": "RandomForest + HistGradientBoosting",
        "forecast": rows
    })

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=False)
