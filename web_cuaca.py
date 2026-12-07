import joblib
import pandas as pd
from pathlib import Path
from http.server import HTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse
import requests
import json
import html
import os
import math
import mimetypes
from datetime import datetime, timedelta
import secrets
import string



# PARTY ROOM - PENYIMPANAN SEMENTARA
party_rooms = {}
PARTY_MAX_PLAYERS = 4
PARTY_ROOM_TTL = 60 * 60

def bersihkan_party_rooms():
    sekarang = datetime.now().timestamp()
    for kode, ruang in list(party_rooms.items()):
        peserta_lama = [
            token for token, peserta in ruang["participants"].items()
            if sekarang - peserta.get("last_seen", ruang["updated_at"]) > 90
        ]
        for token in peserta_lama:
            del ruang["participants"][token]

        if (
            not ruang["participants"]
            or sekarang - ruang["updated_at"] > PARTY_ROOM_TTL
        ):
            del party_rooms[kode]

def buat_kode_party():
    karakter = string.ascii_uppercase + "23456789"
    while True:
        kode = "".join(secrets.choice(karakter) for _ in range(6))
        if kode not in party_rooms:
            return kode

URL = "https://api.open-meteo.com/v1/forecast"

PARAMS = {
    "latitude": -6.9219,
    "longitude": 107.6069,
    "timezone": "Asia/Jakarta",
    "past_days": 7,
    "forecast_days": 7,
    "current": (
        "temperature_2m,relative_humidity_2m,"
        "apparent_temperature,precipitation,rain,weather_code,"
        "uv_index,wind_speed_10m,wind_direction_10m,surface_pressure"
    ),
    "daily": (
        "temperature_2m_max,temperature_2m_min,"
        "precipitation_sum,precipitation_probability_max,"
        "weather_code,sunrise,sunset,"
        "uv_index_max,apparent_temperature_max,"
        "apparent_temperature_min,wind_speed_10m_max,"
        "wind_direction_10m_dominant"
    ),
    "hourly": (
        "relative_humidity_2m,apparent_temperature,"
        "uv_index,wind_speed_10m,wind_direction_10m,"
        "surface_pressure"
    )
}

def klasifikasi_hujan(mm):
    if mm == 0:
        return "Tidak ada hujan"
    elif mm <= 5:
        return "Hujan ringan"
    elif mm <= 20:
        return "Hujan sedang"
    return "Hujan tinggi"

def ambil_data():
    response = requests.get(URL, params=PARAMS, timeout=20)
    response.raise_for_status()
    return response.json()

def buat_halaman(data):
    current = data["current"]
    daily = data["daily"]
    today = current["time"][:10]

    # Tujuh hari sebelum hari ini
    histori = [
        (tanggal, hujan)
        for tanggal, hujan in zip(
            daily["time"], daily["precipitation_sum"]
        )
        if tanggal < today
    ][-7:]

    total = sum(hujan or 0 for _, hujan in histori)
    puncak = max(histori, key=lambda item: item[1] or 0) if histori else (today, 0)
    maksimum = max([h or 0 for _, h in histori], default=0) or 1

    # Dua hari setelah hari ini
    ramalan = [
        i for i, tanggal in enumerate(daily["time"])
        if tanggal > today
    ][:2]

    def kartu_ramalan(i):
        tanggal = daily["time"][i]
        hujan = daily["precipitation_sum"][i] or 0
        peluang = daily["precipitation_probability_max"][i]
        return f"""
        <div class="forecast">
          <b>{tanggal}</b>
          <h2>{daily['temperature_2m_max'][i]}°C</h2>
          <p>Suhu minimum: {daily['temperature_2m_min'][i]}°C</p>
          <p>Hujan: {hujan} mm</p>
          <p>Peluang hujan: {peluang}%</p>
          <small>{klasifikasi_hujan(hujan)}</small>
        </div>"""

    bars = ""
    for tanggal, hujan in histori:
        nilai = hujan or 0
        lebar = nilai / maksimum * 100
        bars += f"""
        <div class="bar-row">
          <span>{tanggal[5:]}</span>
          <div class="track">
            <div class="bar" style="width:{lebar}%"></div>
          </div>
          <b>{nilai} mm</b>
        </div>"""

    return f"""<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="1800">
<title>Cuaca Bandung</title>
<style>
* {{ box-sizing:border-box; }}
body {{
  margin:0; padding:18px; background:#edf5ff;
  font-family:Arial,sans-serif; color:#183653;
}}
main {{ max-width:650px; margin:auto; }}
header {{ padding:8px 4px 18px; }}
h1 {{ margin-bottom:5px; }}
p {{ line-height:1.5; }}
.card {{
  background:white; padding:20px; border-radius:20px;
  margin:14px 0; box-shadow:0 4px 16px #174a7e12;
}}
.hero {{ background:#2367ad; color:white; }}
.temp {{ font-size:54px; font-weight:bold; margin:12px 0; }}
.grid {{ display:grid; grid-template-columns:1fr 1fr; gap:10px; }}
.metric {{ background:#f0f6ff; padding:13px; border-radius:12px; }}
.metric b {{ display:block; font-size:20px; margin-top:7px; }}
.forecasts {{ display:grid; grid-template-columns:1fr 1fr; gap:10px; }}
.forecast {{ background:#f0f6ff; padding:12px; border-radius:14px; }}
.forecast h2 {{ margin:12px 0; }}
.bar-row {{
  display:grid; grid-template-columns:52px 1fr 55px;
  gap:8px; align-items:center; margin:13px 0; font-size:12px;
}}
.track {{ background:#e1eaf5; height:12px; border-radius:10px; overflow:hidden; }}
.bar {{ height:100%; background:#3289dc; border-radius:10px; }}
small,.note {{ color:#63788d; }}
.hero small {{ color:#e5f2ff; }}
footer {{ font-size:12px; padding:12px 3px; }}
</style>
</head>
<body>
<main>
<header>
  <h1>🌦️ Cuaca Bandung</h1>
  <p>Monitoring cuaca dan analisis curah hujan</p>
</header>

<section class="card hero">
  <p>Cuaca saat ini · Bandung</p>
  <div class="temp">{current['temperature_2m']}°C</div>
  <p>Kode cuaca: {current['weather_code']}</p>
  <div class="grid">
    <div class="metric">Kelembapan
      <b>{current['relative_humidity_2m']}%</b>
    </div>
    <div class="metric">Curah hujan saat ini
      <b>{current['precipitation']} mm</b>
    </div>
  </div>
  <p><small>Waktu data: {current['time']}</small></p>
</section>

<section class="card">
  <h2>📅 Prakiraan 2 Hari</h2>
  <div class="forecasts">
    {''.join(kartu_ramalan(i) for i in ramalan)}
  </div>
</section>

<section class="card">
  <h2>🌧️ Analisis 7 Hari Terakhir</h2>
  <p>Total curah hujan: <b>{round(total, 2)} mm</b></p>
  <p>Hari dengan hujan tertinggi: <b>{puncak[0]}</b>
     ({puncak[1]} mm)</p>
  <p>Klasifikasi puncak: <b>{klasifikasi_hujan(puncak[1] or 0)}</b></p>
  <hr>
  {bars}
</section>

<footer>
  Sumber: Open-Meteo API · Data model cuaca, bukan pengukuran
  langsung stasiun. Kategori hujan merupakan aturan sederhana
  untuk demonstrasi, bukan standar peringatan resmi.
</footer>
</main>
</body>
</html>"""

MODEL_PATH = (
    Path(__file__).resolve().parent
    / "backend"
    / "rainfall_model_candidate.joblib"
)
bundle = joblib.load(MODEL_PATH)

models = bundle["models"]
feature_cols = bundle["feature_cols"]
latest_features = bundle["latest_features"]
base_date = pd.to_datetime(bundle["base_date"])
selected_model = bundle["selected_model"]

class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        path = urlparse(self.path).path

        # Endpoint prediksi ML
        if path == "/api/ml/forecast":
            try:
                rows = []
                X = latest_features[feature_cols]

                for horizon in range(1, 8):
                    estimator = models[horizon][selected_model]
                    prediction_log = float(estimator.predict(X)[0])
                    prediction = max(0.0, math.expm1(prediction_log))

                    rf_mm = prediction if selected_model == "rf" else None
                    hgb_mm = prediction if selected_model == "hgb" else None

                    target_date = base_date + pd.Timedelta(days=horizon)

                    rows.append({
                        "horizon": f"t+{horizon}",
                        "date": target_date.strftime("%Y-%m-%d"),
                        "rf_mm": round(rf_mm, 2) if rf_mm is not None else None,
                        "hgb_mm": round(hgb_mm, 2) if hgb_mm is not None else None,
                        "rain_mm": round(prediction, 2)
                    })

                hasil = json.dumps({
                    "base_date": base_date.strftime("%Y-%m-%d"),
                    "model": selected_model,
                    "forecast": rows
                }).encode("utf-8")

                self.send_response(200)
                self.send_header(
                    "Content-Type", "application/json; charset=utf-8"
                )
                self.send_header("Content-Length", str(len(hasil)))
                self.end_headers()
                self.wfile.write(hasil)

            except Exception as error:
                pesan = json.dumps(
                    {"error": str(error)}
                ).encode("utf-8")
                self.send_response(500)
                self.send_header(
                    "Content-Type", "application/json; charset=utf-8"
                )
                self.send_header("Content-Length", str(len(pesan)))
                self.end_headers()
                self.wfile.write(pesan)

            return
        # Endpoint data cuaca terkini Open-Meteo
        if path == "/api/weather/live":
            try:
                data = ambil_data()
                hasil = json.dumps({
                    "source": "Open-Meteo",
                    "current": data["current"],
                    "daily": {
                        "time": data["daily"]["time"],
                        "weather_code": data["daily"]["weather_code"],
                        "temperature_2m_max": data["daily"]["temperature_2m_max"],
                        "temperature_2m_min": data["daily"]["temperature_2m_min"],
                        "precipitation_sum": data["daily"]["precipitation_sum"],
                        "precipitation_probability_max": data["daily"]["precipitation_probability_max"],
                        "sunrise": data["daily"]["sunrise"],
                        "sunset": data["daily"]["sunset"],
                        "uv_index_max": data["daily"]["uv_index_max"],
                        "apparent_temperature_max": data["daily"]["apparent_temperature_max"],
                        "apparent_temperature_min": data["daily"]["apparent_temperature_min"],
                        "wind_speed_10m_max": data["daily"]["wind_speed_10m_max"],
                        "wind_direction_10m_dominant": data["daily"]["wind_direction_10m_dominant"]
                    },
                    "hourly": {
                        "time": data["hourly"]["time"],
                        "relative_humidity_2m": data["hourly"]["relative_humidity_2m"],
                        "apparent_temperature": data["hourly"]["apparent_temperature"],
                        "uv_index": data["hourly"]["uv_index"],
                        "wind_speed_10m": data["hourly"]["wind_speed_10m"],
                        "wind_direction_10m": data["hourly"]["wind_direction_10m"],
                        "surface_pressure": data["hourly"]["surface_pressure"]
                    },
                    "timezone": data.get("timezone", "Asia/Jakarta")
                }).encode("utf-8")

                self.send_response(200)
                self.send_header(
                    "Content-Type", "application/json; charset=utf-8"
                )
                self.send_header("Content-Length", str(len(hasil)))
                self.end_headers()
                self.wfile.write(hasil)

            except Exception as error:
                pesan = json.dumps({"error": str(error)}).encode("utf-8")
                self.send_response(500)
                self.send_header(
                    "Content-Type", "application/json; charset=utf-8"
                )
                self.send_header("Content-Length", str(len(pesan)))
                self.end_headers()
                self.wfile.write(pesan)

            return

        # Sajikan GUI RainPlan Bandung
        gui_dir = (Path(__file__).resolve().parent / "gui").resolve()
        relative_path = "index.html" if path == "/" else path.lstrip("/")
        file_path = (gui_dir / relative_path).resolve()

        try:
            file_path.relative_to(gui_dir)
        except ValueError:
            self.send_error(404)
            return

        if not file_path.is_file():
            self.send_error(404)
            return

        isi = file_path.read_bytes()
        content_type = mimetypes.guess_type(str(file_path))[0] or "application/octet-stream"

        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(isi)))
        self.end_headers()
        self.wfile.write(isi)

    def do_POST(self):
        def kirim(status, data):
            hasil = json.dumps(data).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(hasil)))
            self.end_headers()
            self.wfile.write(hasil)

        if urlparse(self.path).path != "/api/party/action":
            self.send_error(404)
            return

        try:
            panjang = int(self.headers.get("Content-Length", "0"))
            if panjang < 1 or panjang > 4096:
                kirim(400, {"error": "Ukuran permintaan tidak valid."})
                return

            data = json.loads(self.rfile.read(panjang).decode("utf-8"))
            aksi = data.get("action")
            nama = str(data.get("name", "Petualang")).strip()[:24] or "Petualang"
            sekarang = datetime.now().timestamp()

            bersihkan_party_rooms()

            if aksi == "create":
                if len(party_rooms) >= 20:
                    kirim(503, {"error": "Ruang sedang penuh. Coba lagi nanti."})
                    return
                kode = buat_kode_party()
                token = secrets.token_urlsafe(18)
                party_rooms[kode] = {
                    "updated_at": sekarang,
                    "participants": {
                        token: {
                        "player_id": secrets.token_hex(4),
                        "name": nama,
                        "role": "host",
                        "last_seen": sekarang,
                        "character": 0,
                        "position": None
                    }
                    }
                }
                kirim(201, {
                    "success": True,
                    "code": kode,
                    "token": token,
                    "player_id": party_rooms[kode]["participants"][token]["player_id"],
                    "name": nama,
                    "players": 1,
                    "max_players": PARTY_MAX_PLAYERS
                })
                return

            kode = str(data.get("code", "")).strip().upper()
            token = str(data.get("token", "")).strip()
            ruang = party_rooms.get(kode)

            if not ruang:
                kirim(404, {"error": "Ruang tidak ditemukan atau sudah kedaluwarsa."})
                return

            if aksi == "status":
                if token not in ruang["participants"]:
                    kirim(403, {"error": "Token peserta tidak valid."})
                    return

                ruang["participants"][token]["last_seen"] = sekarang
                ruang["updated_at"] = sekarang
                kirim(200, {
                    "success": True,
                    "code": kode,
                    "players": len(ruang["participants"]),
                    "max_players": PARTY_MAX_PLAYERS,
                    "participants": [
                        {
                            "id": peserta["player_id"],
                            "name": peserta["name"],
                            "role": peserta["role"],
                            "character": peserta.get("character", 0),
                            "position": peserta.get("position")
                        }
                        for peserta in ruang["participants"].values()
                    ]
                })
                return

            if aksi == "update_position":
                if token not in ruang["participants"]:
                    kirim(403, {"error": "Token peserta tidak valid."})
                    return

                try:
                    lat = float(data.get("lat"))
                    lng = float(data.get("lng"))
                    character = int(data.get("character", 0))
                except (ValueError, TypeError):
                    kirim(400, {"error": "Posisi atau karakter tidak valid."})
                    return

                if not (-90 <= lat <= 90 and -180 <= lng <= 180):
                    kirim(400, {"error": "Koordinat tidak valid."})
                    return

                if character not in range(4):
                    kirim(400, {"error": "Pilihan karakter tidak valid."})
                    return

                peserta = ruang["participants"][token]
                peserta["position"] = {"lat": lat, "lng": lng}
                peserta["character"] = character
                peserta["last_seen"] = sekarang
                ruang["updated_at"] = sekarang

                kirim(200, {"success": True})
                return

            if aksi == "join":
                if len(ruang["participants"]) >= PARTY_MAX_PLAYERS:
                    kirim(409, {"error": "Ruang sudah penuh."})
                    return

                token = secrets.token_urlsafe(18)
                ruang["participants"][token] = {
                    "player_id": secrets.token_hex(4),
                    "name": nama,
                    "role": "player",
                    "last_seen": sekarang,
                    "character": 0,
                    "position": None
                }
                ruang["updated_at"] = sekarang
                kirim(200, {
                    "success": True,
                    "code": kode,
                    "token": token,
                    "player_id": ruang["participants"][token]["player_id"],
                    "name": nama,
                    "players": len(ruang["participants"]),
                    "max_players": PARTY_MAX_PLAYERS
                })
                return

            if aksi == "leave":
                if token not in ruang["participants"]:
                    kirim(403, {"error": "Token peserta tidak valid."})
                    return

                peserta_keluar = ruang["participants"].pop(token)

                if ruang["participants"]:
                    if peserta_keluar["role"] == "host":
                        token_baru = next(iter(ruang["participants"]))
                        ruang["participants"][token_baru]["role"] = "host"

                    ruang["updated_at"] = sekarang
                    jumlah = len(ruang["participants"])
                else:
                    del party_rooms[kode]
                    jumlah = 0

                kirim(200, {"success": True, "players": jumlah})
                return

            kirim(400, {"error": "Aksi tidak dikenal."})

        except (ValueError, TypeError, json.JSONDecodeError):
            kirim(400, {"error": "Format JSON tidak valid."})
        except Exception:
            kirim(500, {"error": "Terjadi kesalahan pada server."})

    def log_message(self, format, *args):
        print(args[0])

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 8000))
    server = HTTPServer(("0.0.0.0", port), Handler)
    print("Aplikasi cuaca berjalan!")
    print("Buka browser: http://127.0.0.1:8000")
    print("Tekan CTRL+C untuk menghentikan aplikasi.")
    server.serve_forever()
