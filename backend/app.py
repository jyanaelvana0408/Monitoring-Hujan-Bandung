from flask import Flask, jsonify
from flask_cors import CORS
import joblib
import pandas as pd
from pathlib import Path

app = Flask(__name__)
CORS(app)

MODEL_PATH = Path(__file__).resolve().parent.parent / "rainfall_model.joblib"
bundle = joblib.load(MODEL_PATH)

models = bundle["models"]
feature_cols = bundle["feature_cols"]
latest_features = bundle["latest_features"]
base_date = pd.to_datetime(bundle["base_date"])

@app.route("/health", methods=["GET"])
def health():
    return jsonify({"status": "ok", "base_date": base_date.strftime("%Y-%m-%d")})

@app.route("/forecast", methods=["GET"])
def forecast():
    rows = []

    for horizon in range(1, 8):
        model = models[horizon]
        prediction = float(model.predict(latest_features[feature_cols])[0])
        prediction = max(0.0, prediction)

        target_date = base_date + pd.Timedelta(days=horizon)
        rows.append({
            "horizon": f"t+{horizon}",
            "date": target_date.strftime("%Y-%m-%d"),
            "rain_mm": round(prediction, 2)
        })

    return jsonify({
        "base_date": base_date.strftime("%Y-%m-%d"),
        "model": "HistGradientBoosting",
        "forecast": rows
    })

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=False)
