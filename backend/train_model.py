from datetime import datetime, timedelta, timezone
import glob
import joblib
import os
import time

import numpy as np
import openmeteo_requests
import pandas as pd
import requests_cache
from retry_requests import retry
from sklearn.ensemble import HistGradientBoostingRegressor, RandomForestRegressor
from sklearn.metrics import accuracy_score, mean_absolute_error, root_mean_squared_error

# ==========================================
# 1. KONFIGURASI LOKASI, AMBANG HUJAN & JADWAL
# ==========================================
BASE_DIR = (
    os.path.dirname(os.path.abspath(__file__))
    if "__file__" in globals()
    else os.getcwd()
)
WIB = timezone(timedelta(hours=7))
LATITUDE = -6.9175
LONGITUDE = 107.6191
START_DATE = "2020-01-01"
TARGET_COL = "om_precipitation_sum"

# Ambang batas curah hujan (mm/hari): >= 1.0 mm dianggap "Hujan"
THRESHOLD_HUJAN_MM = 1.0

# Pengaturan update otomatis di terminal VS Code
MODE_OTOMATIS = os.getenv("MODE_OTOMATIS", "True").lower() == "true"
JAM_UPDATE_WIB = 7     # Update otomatis setiap jam 07:00 WIB
MENIT_UPDATE_WIB = 0


def klasifikasi_hujan(mm: float) -> tuple[str, str]:
    """Menentukan status Hujan / Tidak Hujan dan kategori intensitasnya."""
    if mm < THRESHOLD_HUJAN_MM:
        return "Tidak Hujan", "Cerah / Berawan"
    if mm < 20.0:
        return "Hujan", "Hujan Ringan"
    if mm < 50.0:
        return "Hujan", "Hujan Sedang"
    return "Hujan", "Hujan Lebat"


def jalankan_prediksi() -> None:
    end_date = (datetime.now(WIB).date() - timedelta(days=1)).strftime("%Y-%m-%d")

    # ==========================================
    # 2. AMBIL DATA HARIAN OPEN-METEO
    # ==========================================
    cache_path = os.path.join(BASE_DIR, ".cache")
    cache_session = requests_cache.CachedSession(cache_path, expire_after=3600)
    retry_session = retry(cache_session, retries=5, backoff_factor=0.2)
    openmeteo = openmeteo_requests.Client(session=retry_session)

    url = "https://archive-api.open-meteo.com/v1/archive"
    params = {
        "latitude": LATITUDE,
        "longitude": LONGITUDE,
        "start_date": START_DATE,
        "end_date": end_date,
        "daily": [
            "precipitation_sum",
            "temperature_2m_max",
            "temperature_2m_min",
            "relative_humidity_2m_mean",
            "surface_pressure_mean",
            "wind_speed_10m_mean",
        ],
        "wind_speed_unit": "ms",
    }

    responses = openmeteo.weather_api(url, params=params)
    response = responses[0]

    lat_dir = "S" if response.Latitude() < 0 else "N"
    lon_dir = "W" if response.Longitude() < 0 else "E"
    print(
        f"Koordinat: {abs(response.Latitude())}°{lat_dir} "
        f"{abs(response.Longitude())}°{lon_dir} | "
        f"Rentang: {START_DATE} s.d. {end_date}"
    )

    daily = response.Daily()
    daily_data = {
        "date": pd.date_range(
            start=pd.to_datetime(daily.Time(), unit="s", utc=True),
            end=pd.to_datetime(daily.TimeEnd(), unit="s", utc=True),
            freq=pd.Timedelta(seconds=daily.Interval()),
            inclusive="left",
        ),
        "precipitation_sum": daily.Variables(0).ValuesAsNumpy(),
        "temperature_2m_max": daily.Variables(1).ValuesAsNumpy(),
        "temperature_2m_min": daily.Variables(2).ValuesAsNumpy(),
        "relative_humidity_2m_mean": daily.Variables(3).ValuesAsNumpy(),
        "surface_pressure_mean": daily.Variables(4).ValuesAsNumpy(),
        "wind_speed_10m_mean": daily.Variables(5).ValuesAsNumpy(),
    }

    df_om = pd.DataFrame(data=daily_data)
    df_om["date"] = pd.to_datetime(df_om["date"]).dt.strftime("%Y-%m-%d")
    df_om = df_om.add_prefix("om_").rename(columns={"om_date": "date"})

    # ==========================================
    # 3. GABUNG DATA NASA POWER (JIKA FILE CSV ADA)
    # ==========================================
    nasa_files = glob.glob(os.path.join(BASE_DIR, "*POWER_Point_Daily*.csv"))
    if nasa_files:
        nasa_csv_path = nasa_files[0]
        print("Membaca file NASA POWER:", nasa_csv_path)

        with open(nasa_csv_path, "r", encoding="utf-8") as f:
            lines = f.readlines()

        skip_n = 0
        for idx, line in enumerate(lines):
            if "-END HEADER-" in line:
                skip_n = idx + 1
                break

        df_nasa_raw = pd.read_csv(nasa_csv_path, skiprows=skip_n)

        if "YYYYMMDD" in df_nasa_raw.columns:
            df_nasa_raw["date"] = pd.to_datetime(
                df_nasa_raw["YYYYMMDD"].astype(str), format="%Y%m%d"
            ).dt.strftime("%Y-%m-%d")
        elif {"YEAR", "MO", "DY"}.issubset(df_nasa_raw.columns):
            df_nasa_raw["date"] = pd.to_datetime(
                df_nasa_raw[["YEAR", "MO", "DY"]].rename(
                    columns={"YEAR": "year", "MO": "month", "DY": "day"}
                )
            ).dt.strftime("%Y-%m-%d")
        elif {"YEAR", "DOY"}.issubset(df_nasa_raw.columns):
            df_nasa_raw["date"] = pd.to_datetime(
                df_nasa_raw["YEAR"].astype(str)
                + "-"
                + df_nasa_raw["DOY"].astype(str).str.zfill(3),
                format="%Y-%j",
            ).dt.strftime("%Y-%m-%d")

        if "PS" in df_nasa_raw.columns:
            df_nasa_raw["PS"] = pd.to_numeric(df_nasa_raw["PS"], errors="coerce") * 10.0

        ignore_cols = {"date", "YEAR", "MO", "DY", "DOY", "YYYYMMDD"}
        nasa_keep = ["date"] + [c for c in df_nasa_raw.columns if c not in ignore_cols]
        df_nasa = df_nasa_raw[nasa_keep].rename(
            columns={c: f"nasa_{c}" for c in nasa_keep if c != "date"}
        )

        df_merged = (
            pd.merge(df_om, df_nasa, on="date", how="left")
            .sort_values("date")
            .reset_index(drop=True)
        )
    else:
        print("File CSV NASA POWER tidak ditemukan, memakai data Open-Meteo saja.")
        df_merged = df_om.sort_values("date").reset_index(drop=True)

    # ==========================================
    # 4. PEMBERSIHAN DATA & REKAYASA FITUR
    # ==========================================
    df_clean = df_merged.copy()
    df_clean["date_dt"] = pd.to_datetime(df_clean["date"])
    df_clean = (
        df_clean.sort_values("date_dt")
        .drop_duplicates(subset=["date"])
        .reset_index(drop=True)
    )

    numeric_cols = [c for c in df_clean.columns if c not in ["date", "date_dt"]]
    for c in numeric_cols:
        df_clean[c] = pd.to_numeric(df_clean[c], errors="coerce")
        df_clean.loc[df_clean[c] <= -900, c] = np.nan
        df_clean.loc[~np.isfinite(df_clean[c]), c] = np.nan

    for c in numeric_cols:
        low_c = c.lower()
        if "precip" in low_c or "prectotcorr" in low_c or "ws" in low_c:
            df_clean.loc[df_clean[c] < 0, c] = np.nan
        elif "rh" in low_c:
            df_clean.loc[(df_clean[c] < 0) | (df_clean[c] > 100), c] = np.nan
        elif "ps" in low_c:
            df_clean.loc[(df_clean[c] < 800) | (df_clean[c] > 1100), c] = np.nan
        elif "t2m" in low_c:
            df_clean.loc[(df_clean[c] < -10) | (df_clean[c] > 50), c] = np.nan

    # Buang baris paling akhir yang datanya memang belum rilis dari Open-Meteo
    last_valid_idx = df_clean[TARGET_COL].last_valid_index()
    if last_valid_idx is not None:
        df_clean = df_clean.loc[:last_valid_idx].reset_index(drop=True)

    df_clean[numeric_cols] = (
        df_clean[numeric_cols]
        .interpolate(method="linear", limit=14, limit_direction="both")
        .ffill()
        .bfill()
    )

    df_exp = df_clean.copy()
    doy = df_exp["date_dt"].dt.dayofyear
    df_exp["day_of_year"] = doy
    df_exp["sin_doy"] = np.sin(2 * np.pi * doy / 365.25)
    df_exp["cos_doy"] = np.cos(2 * np.pi * doy / 365.25)

    num_cols_exp = [c for c in df_exp.columns if c not in ["date", "date_dt"]]
    extra_cols = {}

    for col in num_cols_exp:
        if "WSC" in col or col in ["nasa_YEAR", "nasa_DOY"]:
            continue
        for lag in [1, 2, 3, 7, 14]:
            extra_cols[f"{col}_lag{lag}"] = df_exp[col].shift(lag)

    for w in [3, 7, 14]:
        extra_cols[f"{TARGET_COL}_roll{w}_mean"] = (
            df_exp[TARGET_COL].shift(1).rolling(w, min_periods=1).mean()
        )
        extra_cols[f"{TARGET_COL}_roll{w}_max"] = (
            df_exp[TARGET_COL].shift(1).rolling(w, min_periods=1).max()
        )
        extra_cols[f"{TARGET_COL}_roll{w}_sum"] = (
            df_exp[TARGET_COL].shift(1).rolling(w, min_periods=1).sum()
        )

    for aux_col in [
        "om_relative_humidity_2m_mean",
        "om_surface_pressure_mean",
        "nasa_RH2M",
        "nasa_PS",
    ]:
        if aux_col in df_exp.columns:
            extra_cols[f"{aux_col}_roll3_mean"] = (
                df_exp[aux_col].shift(1).rolling(3, min_periods=1).mean()
            )
            extra_cols[f"{aux_col}_roll7_mean"] = (
                df_exp[aux_col].shift(1).rolling(7, min_periods=1).mean()
            )

    target_cols_exp = []
    for h in range(1, 8):
        t_name = f"target_t+{h}"
        extra_cols[t_name] = df_exp[TARGET_COL].shift(-h)
        target_cols_exp.append(t_name)

    df_exp_feat = pd.concat(
        [df_exp, pd.DataFrame(extra_cols, index=df_exp.index)], axis=1
    )
    feature_cols_exp = [
        c
        for c in df_exp_feat.columns
        if c not in ["date", "date_dt"] + target_cols_exp + ["nasa_YEAR", "nasa_DOY"]
    ]

    df_model_exp = df_exp_feat.dropna(
        subset=feature_cols_exp + target_cols_exp
    ).reset_index(drop=True)

    # ==========================================
    # 5. EVALUASI KRONOLOGIS (80% LATIH / 20% UJI)
    # ==========================================
    split_idx = int(len(df_model_exp) * 0.8)
    train_exp = df_model_exp.iloc[:split_idx].copy()
    test_exp = df_model_exp.iloc[split_idx:].copy()

    X_tr = train_exp[feature_cols_exp]
    X_te = test_exp[feature_cols_exp]

    rows_eval = []
    for t_col in target_cols_exp:
        y_tr = train_exp[t_col].to_numpy()
        y_te = test_exp[t_col].to_numpy()
        y_tr_log = np.log1p(np.clip(y_tr, 0, None))

        rf_log = RandomForestRegressor(
            n_estimators=200,
            max_depth=12,
            min_samples_leaf=3,
            random_state=42,
            n_jobs=-1,
        )
        rf_log.fit(X_tr, y_tr_log)
        pred_rf = np.clip(np.expm1(rf_log.predict(X_te)), 0, None)

        hgb_log = HistGradientBoostingRegressor(
            max_iter=250,
            learning_rate=0.04,
            max_depth=7,
            min_samples_leaf=20,
            random_state=42,
        )
        hgb_log.fit(X_tr, y_tr_log)
        pred_hgb = np.clip(np.expm1(hgb_log.predict(X_te)), 0, None)

        cls_true = (y_te >= THRESHOLD_HUJAN_MM).astype(int)
        rows_eval.append({
            "Horizon": t_col,
            "RF_MAE": round(mean_absolute_error(y_te, pred_rf), 3),
            "RF_RMSE": round(root_mean_squared_error(y_te, pred_rf), 3),
            "HGB_MAE": round(mean_absolute_error(y_te, pred_hgb), 3),
            "HGB_RMSE": round(root_mean_squared_error(y_te, pred_hgb), 3),
            "HGB_Akurasi_Hujan_%": round(
                accuracy_score(cls_true, (pred_hgb >= THRESHOLD_HUJAN_MM).astype(int))
                * 100,
                1,
            ),
        })

    df_eval = pd.DataFrame(rows_eval)
    eval_csv_path = os.path.join(BASE_DIR, "output_evaluasi_model.csv")
    df_eval.to_csv(eval_csv_path, index=False)

    # Pilih model berdasarkan rata-rata MAE tujuh horizon
    rf_mae_avg = df_eval["RF_MAE"].mean()
    hgb_mae_avg = df_eval["HGB_MAE"].mean()
    selected_model = "rf" if rf_mae_avg <= hgb_mae_avg else "hgb"

    print(f"Rata-rata MAE RF: {rf_mae_avg:.3f}")
    print(f"Rata-rata MAE HGB: {hgb_mae_avg:.3f}")
    print(f"Model terpilih untuk deployment: {selected_model}")

    # ==========================================
    # 6. PREDIKSI 7 HARI KE DEPAN + STATUS HUJAN
    # ==========================================
    df_latest_exp = df_exp_feat.dropna(subset=feature_cols_exp).reset_index(drop=True)
    latest_row_exp = df_latest_exp.iloc[[-1]]
    X_latest_exp = latest_row_exp[feature_cols_exp]
    base_date_exp = pd.to_datetime(latest_row_exp["date"].iloc[0])

    models = {} 
    pred_rows = []
    for h, t_col in enumerate(target_cols_exp, start=1):
        valid_sub = df_model_exp.dropna(subset=feature_cols_exp + [t_col])
        X_all = valid_sub[feature_cols_exp]
        y_all_log = np.log1p(np.clip(valid_sub[t_col].to_numpy(), 0, None))

        rf_m = RandomForestRegressor(
            n_estimators=200,
            max_depth=12,
            min_samples_leaf=3,
            random_state=42,
            n_jobs=-1,
        )
        rf_m.fit(X_all, y_all_log)
        p_rf = float(np.clip(np.expm1(rf_m.predict(X_latest_exp)[0]), 0, None))

        hgb_m = HistGradientBoostingRegressor(
            max_iter=250,
            learning_rate=0.04,
            max_depth=7,
            min_samples_leaf=20,
            random_state=42,
        )
        hgb_m.fit(X_all, y_all_log)
        p_hgb = float(np.clip(np.expm1(hgb_m.predict(X_latest_exp)[0]), 0, None))
        models[h] = {
            selected_model: rf_m if selected_model == "rf" else hgb_m
        }

        rata2_mm = p_rf if selected_model == "rf" else p_hgb
        status_hujan, kategori = klasifikasi_hujan(rata2_mm)

        target_date = (base_date_exp + pd.Timedelta(days=h)).strftime("%Y-%m-%d")
        pred_rows.append({
            "Dijalankan_Pada": datetime.now(WIB).strftime("%Y-%m-%d %H:%M:%S"),
            "Base_Date": base_date_exp.strftime("%Y-%m-%d"),
            "Horizon": f"t+{h}",
            "Tanggal_Target": target_date,
            "Pred_RF_mm": round(p_rf, 2),
            "Pred_HGB_mm": round(p_hgb, 2),
            "Rata2_mm": round(rata2_mm, 2),
            "Status": status_hujan,
            "Kategori": kategori,
        })

    bundle = {
        "models": models,
        "selected_model": selected_model,
        "feature_cols": feature_cols_exp,
        "latest_features": X_latest_exp,
        "base_date": base_date_exp.strftime("%Y-%m-%d"),
    }

    model_candidate_path = os.path.join(BASE_DIR, "rainfall_model_candidate.joblib")
    joblib.dump(bundle, model_candidate_path)
    print(f"\nModel kandidat tersimpan ke: {model_candidate_path}")

    df_forecast = pd.DataFrame(pred_rows)
    forecast_csv_path = os.path.join(BASE_DIR, "output_prediksi_7_hari.csv")
    df_forecast.to_csv(forecast_csv_path, index=False)

    base_date_str = base_date_exp.strftime("%Y-%m-%d")
    print(f"\nPrediksi 7 Hari ke Depan (Data Terakhir Open-Meteo: {base_date_str}):")
    print(df_forecast.to_string(index=False))
    print(f"\nHasil tersimpan ke: {forecast_csv_path}")


def jalankan_dengan_retry() -> None:
    """Mengulang otomatis tiap 10 menit jika internet sedang terputus."""
    while True:
        try:
            jalankan_prediksi()
            return
        except KeyboardInterrupt:
            raise
        except Exception as e:
            print(f"\n[ERROR] Gagal mengambil/memproses data: {e}")
            print("Akan dicoba ulang dalam 10 menit...")
            time.sleep(600)


# ==========================================
# 7. PENJADWAL OTOMATIS HARIAN (VS CODE)
# ==========================================
if __name__ == "__main__":
    if not MODE_OTOMATIS:
        jalankan_prediksi()
    else:
        print("=== MODE UPDATE OTOMATIS AKTIF ===")
        print(
            f"Jadwal update harian: setiap pukul {JAM_UPDATE_WIB:02d}:{MENIT_UPDATE_WIB:02d} WIB."
        )
        print("Biarkan terminal VS Code tetap terbuka. Tekan Ctrl + C untuk berhenti.\n")

        try:
            # Langsung jalankan sekali saat program pertama kali dinyalakan
            jalankan_dengan_retry()

            while True:
                sekarang = datetime.now(WIB)
                jadwal_berikutnya = sekarang.replace(
                    hour=JAM_UPDATE_WIB,
                    minute=MENIT_UPDATE_WIB,
                    second=0,
                    microsecond=0,
                )
                if jadwal_berikutnya <= sekarang:
                    jadwal_berikutnya += timedelta(days=1)

                print(
                    f"\nMenunggu update berikutnya pada "
                    f"{jadwal_berikutnya.strftime('%Y-%m-%d %H:%M:%S')} WIB..."
                )

                # Cek waktu tiap 30 detik agar tetap akurat meski laptop sempat sleep
                while datetime.now(WIB) < jadwal_berikutnya:
                    time.sleep(30)

                print(
                    f"\n[{datetime.now(WIB).strftime('%Y-%m-%d %H:%M:%S')} WIB] "
                    "Menjalankan update prediksi harian..."
                )
                jalankan_dengan_retry()
        except KeyboardInterrupt:
            print("\nProgram otomatis dihentikan.")
