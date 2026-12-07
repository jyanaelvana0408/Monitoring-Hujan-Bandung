const API_URL = "https://monitoring-hujan-bandung.de.deplexo.com/api/ml/forecast"
const WEATHER_API_URL = "https://monitoring-hujan-bandung.de.deplexo.com/api/weather/live";
const dateInput = document.getElementById("activity-date");
const startInput = document.getElementById("start-time");
const endInput = document.getElementById("end-time");
const nameInput = document.getElementById("activity-name");
const locationInput = document.getElementById("activity-location");
const predictBtn = document.getElementById("predict-btn");
const resultBox = document.getElementById("prediction-result");
const saveBtn = document.getElementById("save-btn");
const activityList = document.getElementById("activity-list");

let lastPrediction = null;
let calendarForecast = [];
let calendarForecastLoading = false;
let calendarForecastLoaded = false;
let weatherDataCache = null;

// CUACA TERKINI OPEN-METEO
function deskripsiCuaca(code) {
    const kondisi = {
        0: "Cerah",
        1: "Cerah berawan",
        2: "Berawan sebagian",
        3: "Berawan",
        45: "Berkabut",
        48: "Kabut tebal",
        51: "Gerimis ringan",
        53: "Gerimis sedang",
        55: "Gerimis lebat",
        61: "Hujan ringan",
        63: "Hujan sedang",
        65: "Hujan lebat",
        80: "Hujan lokal ringan",
        81: "Hujan lokal sedang",
        82: "Hujan lokal lebat",
        95: "Badai petir"
    };

    return kondisi[code] || "Kondisi tidak diketahui";
}


let kategoriAksesoriCuaca = "cerah";

function buatIkonKarakter(index) {
    const nomor = Number(index) + 1;
    const akhiran = kategoriAksesoriCuaca === "cerah"
        ? ""
        : "_" + kategoriAksesoriCuaca;

    const gambar = akhiran
        ? `Karakter${nomor}${akhiran}.png`
        : `karakter${nomor}.png`;

    return L.icon({
        iconUrl: `map-${gambar}`,
        iconSize: [48, 60],
        iconAnchor: [24, 54],
        popupAnchor: [0, -52],
        className: "rainplan-map-character"
    });
}


function perbaruiGambarKarakter() {
    const gambar = document.getElementById("weather-character");
    if (!gambar) return;

    const nomor = selectedCharacter + 1;
    const akhiran = kategoriAksesoriCuaca === "cerah"
        ? ""
        : "_" + kategoriAksesoriCuaca;

    gambar.src = akhiran
        ? `Karakter${nomor}${akhiran}.png`
        : `karakter${nomor}.png`;
}

function perbaruiDuniaCuaca(code) {
    const world = document.getElementById("weather-world");
    const rain = document.getElementById("world-rain");
    const icon = document.querySelector(".world-weather-info .weather-icon");

    if (!world || !rain || !icon) return;

    const kode = Number(code);

    world.classList.remove(
        "weather-clear", "weather-cloudy", "weather-fog", "weather-rain"
    );

    if ([65, 66, 67, 82, 95, 96, 99].includes(kode)) {
        kategoriAksesoriCuaca = "jas";
        world.classList.add("weather-rain");
        rain.style.display = "block";
        icon.textContent = [95, 96, 99].includes(kode) ? "⛈️" : "🌧️";

    } else if ([51, 53, 55, 61, 63, 80, 81].includes(kode)) {
        kategoriAksesoriCuaca = "payung";
        world.classList.add("weather-rain");
        rain.style.display = "block";
        icon.textContent = "🌦️";

    } else if ([45, 48].includes(kode)) {
        kategoriAksesoriCuaca = "syal";
        world.classList.add("weather-fog");
        rain.style.display = "none";
        icon.textContent = "🌫️";

    } else if ([2, 3].includes(kode)) {
        kategoriAksesoriCuaca = "syal";
        world.classList.add("weather-cloudy");
        rain.style.display = "none";
        icon.textContent = "☁️";

    } else {
        kategoriAksesoriCuaca = "cerah";
        world.classList.add("weather-clear");
        rain.style.display = "none";
        icon.textContent = "☀️";
    }

    perbaruiGambarKarakter();
}


function isiParameterCuaca(id, nilai) {
    const elemen = document.getElementById(id);
    if (elemen) elemen.textContent = nilai;
}

function tampilkanCuacaTanggal(dateString) {
    if (!weatherDataCache || !dateString) return;

    const data = weatherDataCache;
    const daily = data.daily || {};
    const hourly = data.hourly || {};
    const index = (daily.time || []).indexOf(dateString);
    const today = data.current?.time?.slice(0, 10);
    const status = document.getElementById("live-weather-status");
    const labelKelembapan = document.querySelector(
        "#live-humidity"
    )?.parentElement?.querySelector("span");

    const tampilkan = (id, nilai, satuan = "") => {
        isiParameterCuaca(
            id,
            nilai == null || !Number.isFinite(Number(nilai))
                ? "—"
                : Number(nilai).toFixed(1) + satuan
        );
    };

    const sunrise = daily.sunrise?.[index];
    const sunset = daily.sunset?.[index];

    isiParameterCuaca(
        "live-sunrise",
        sunrise ? sunrise.slice(11, 16) + " WIB" : "—"
    );
    isiParameterCuaca(
        "live-sunset",
        sunset ? sunset.slice(11, 16) + " WIB" : "—"
    );

    if (dateString === today) {
        const cuaca = data.current;

        isiParameterCuaca("live-temperature", cuaca.temperature_2m + "°C");
        isiParameterCuaca("live-humidity", cuaca.relative_humidity_2m + "%");
        isiParameterCuaca("live-rain", (cuaca.precipitation ?? "—") + " mm");

        if (labelKelembapan) labelKelembapan.textContent = "Kelembapan";

        isiParameterCuaca("live-uv", cuaca.uv_index ?? "—");
        tampilkan("live-apparent", cuaca.apparent_temperature, "°C");
        tampilkan("live-wind", cuaca.wind_speed_10m, " km/jam");
        tampilkan("live-wind-direction", cuaca.wind_direction_10m, "°");
        tampilkan("live-pressure", cuaca.surface_pressure, " hPa");

        isiParameterCuaca("live-condition", deskripsiCuaca(cuaca.weather_code));
        perbaruiDuniaCuaca(cuaca.weather_code);

        if (status) status.textContent = "Menampilkan cuaca terkini";
        isiParameterCuaca(
            "live-weather-time",
            "Pembaruan: " + cuaca.time.replace("T", " ") +
            " WIB | Sumber: " + data.source
        );
        return;
    }

    if (index < 0) {
        if (status) status.textContent =
            "Data cuaca untuk tanggal ini tidak tersedia";

        ["live-temperature", "live-humidity", "live-rain",
         "live-uv", "live-apparent", "live-wind",
         "live-wind-direction", "live-pressure",
         "live-sunrise", "live-sunset"].forEach(id =>
            isiParameterCuaca(id, "—")
        );

        if (labelKelembapan) labelKelembapan.textContent = "Kelembapan";
        isiParameterCuaca("live-condition", "Data tidak tersedia");
        isiParameterCuaca("live-weather-time", "");
        return;
    }

    const kode = daily.weather_code?.[index];
    const maks = daily.temperature_2m_max?.[index];
    const min = daily.temperature_2m_min?.[index];
    const hujan = daily.precipitation_sum?.[index];

    isiParameterCuaca(
        "live-temperature",
        min == null || maks == null ? "—" : min + "°C – " + maks + "°C"
    );
    isiParameterCuaca("live-rain", hujan == null ? "—" : hujan + " mm");

    if (labelKelembapan) labelKelembapan.textContent = "Kelembapan rata-rata";

    const waktu = hourly.time || [];
    const indeksJam = waktu
        .map((jam, i) => jam.slice(0, 10) === dateString ? i : -1)
        .filter(i => i >= 0);

    function rataRata(nama) {
        const nilai = indeksJam
            .map(i => hourly[nama]?.[i])
            .filter(v => v != null && Number.isFinite(Number(v)))
            .map(Number);

        return nilai.length
            ? nilai.reduce((a, b) => a + b, 0) / nilai.length
            : null;
    }

    function maksimum(nama) {
        const nilai = indeksJam
            .map(i => hourly[nama]?.[i])
            .filter(v => v != null && Number.isFinite(Number(v)))
            .map(Number);

        return nilai.length ? Math.max(...nilai) : null;
    }

    function rataArahAngin() {
        const sudut = indeksJam
            .map(i => hourly.wind_direction_10m?.[i])
            .filter(v => v != null && Number.isFinite(Number(v)))
            .map(v => Number(v) * Math.PI / 180);

        if (!sudut.length) return null;

        const x = sudut.reduce((sum, v) => sum + Math.cos(v), 0);
        const y = sudut.reduce((sum, v) => sum + Math.sin(v), 0);

        return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
    }

    isiParameterCuaca(
        "live-humidity",
        rataRata("relative_humidity_2m") == null
            ? "—"
            : Math.round(rataRata("relative_humidity_2m")) + "%"
    );

    isiParameterCuaca(
        "live-uv",
        maksimum("uv_index") == null
            ? "—"
            : maksimum("uv_index").toFixed(1)
    );

    tampilkan("live-apparent", rataRata("apparent_temperature"), "°C");
    tampilkan("live-wind", rataRata("wind_speed_10m"), " km/jam");
    tampilkan("live-wind-direction", rataArahAngin(), "°");
    tampilkan("live-pressure", rataRata("surface_pressure"), " hPa");

    isiParameterCuaca("live-condition", deskripsiCuaca(kode));
    perbaruiDuniaCuaca(kode);

    if (status) {
        status.textContent = "Menampilkan cuaca " + formatTanggal(dateString);
    }

    isiParameterCuaca(
        "live-weather-time",
        "Sumber: " + data.source + " | Data per jam"
    );
}

async function ambilCuacaLive() {
    const status = document.getElementById("live-weather-status");
    if (status) status.textContent = "Mengambil data cuaca...";

    try {
        if (location.hostname === "127.0.0.1" || location.hostname === "localhost") {
            const dates = [
                "2026-12-07", "2026-12-08", "2026-12-09",
                "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"
            ];
            weatherDataCache = {
                source: "Data preview lokal",
                current: {
                    time: "2026-12-07T11:00",
                    temperature_2m: 30,
                    relative_humidity_2m: 55,
                    precipitation: 0.28,
                    apparent_temperature: 34,
                    uv_index: 7.9,
                    wind_speed_10m: 8.1,
                    wind_direction_10m: 93,
                    surface_pressure: 934.9,
                    weather_code: 80
                },
                daily: {
                    time: dates,
                    weather_code: [80, 81, 95, 81, 53, 80, 80],
                    temperature_2m_max: [29, 28, 27, 28, 29, 28, 29],
                    temperature_2m_min: [22, 22, 21, 22, 22, 21, 22],
                    precipitation_sum: [4.2, 8.1, 18.5, 7.3, 1.2, 5.0, 4.5],
                    precipitation_probability_max: [60, 75, 90, 70, 35, 65, 55],
                    sunrise: dates.map(d => d + "T05:25"),
                    sunset: dates.map(d => d + "T17:50")
                }
            };
        } else {
            const response = await fetch(WEATHER_API_URL, { cache: "no-store" });
            if (!response.ok) throw new Error("HTTP " + response.status);
            weatherDataCache = await response.json();
        }

        const tanggal = selectedDate || weatherDataCache.current.time.slice(0, 10);
        tampilkanCuacaTanggal(tanggal);

    } catch (error) {
        console.error("Cuaca live:", error);
        if (status) status.textContent = "Gagal memuat cuaca: " + error.message;
    }
}

ambilCuacaLive();
setInterval(ambilCuacaLive, 15 * 60 * 1000);

let selectedCharacter = 0;

function kategoriHujan(rain) {
    if (rain < 1) return "Hampir tidak ada hujan";
    if (rain < 5) return "Hujan ringan";
    if (rain < 10) return "Hujan sedang";
    return "Hujan lebat";
}

// PREDIKSI MACHINE LEARNING HGB
predictBtn?.addEventListener("click", async () => {
    const date = dateInput.value;
    const start = startInput.value;
    const end = endInput.value;

    if (!date || !start || !end) {
        resultBox.textContent = "Lengkapi tanggal, waktu mulai, dan waktu selesai.";
        return;
    }

    if (end <= start) {
        resultBox.textContent = "Waktu selesai harus setelah waktu mulai.";
        return;
    }

    predictBtn.disabled = true;
    resultBox.textContent = "Mengambil prediksi dari server ML...";

    try {
        const response = await fetch(API_URL);

        if (!response.ok) {
            throw new Error("Server merespons " + response.status);
        }

        const data = await response.json();
        const forecast = data.forecast?.find(item => item.date === date);

        if (!forecast) {
            const first = data.forecast?.[0]?.date;
            const last = data.forecast?.[data.forecast.length - 1]?.date;

            resultBox.textContent = first && last
                ? `Tanggal belum tersedia. Prediksi server tersedia ${first} sampai ${last}.`
                : "Data prediksi belum tersedia.";
            lastPrediction = null;
            return;
        }

        const rain = Number(forecast.rain_mm);

        if (!Number.isFinite(rain)) {
            throw new Error("Nilai prediksi tidak valid.");
        }

        const category = kategoriHujan(rain);

        lastPrediction = {
            date,
            rain,
            category,
            model: data.model,
            base_date: data.base_date
        };

        resultBox.textContent =
            "PREDIKSI BERHASIL\n\n" +
            `Tanggal kegiatan: ${date}\n` +
            `Waktu kegiatan: ${start}–${end}\n` +
            `Prediksi curah hujan harian: ${rain.toFixed(2)} mm\n` +
            `Kategori: ${category}\n\n` +
            `Model: ${data.model}\n` +
            `Tanggal dasar model: ${data.base_date}\n\n` +
            "Catatan: angka ini merupakan prediksi harian, bukan prediksi khusus per jam.";
    } catch (error) {
        console.error(error);
        lastPrediction = null;
        resultBox.textContent =
            "Gagal mengambil prediksi dari server. Periksa koneksi internet atau coba lagi.";
    } finally {
        predictBtn.disabled = false;
    }
});

// DAFTAR DAN PENYIMPANAN KEGIATAN
function ambilKegiatan() {
    try {
        return JSON.parse(localStorage.getItem("rainplan_activities") || "[]");
    } catch {
        return [];
    }
}

function tampilkanKegiatan() {
    if (!activityList) return;

    const activities = ambilKegiatan();
    activityList.innerHTML = "";

    if (activities.length === 0) {
        const item = document.createElement("li");
        item.textContent = "Belum ada kegiatan yang disimpan.";
        activityList.appendChild(item);
        return;
    }

    activities.forEach((activity, index) => {
        const item = document.createElement("li");
        item.textContent =
            `${activity.name} — ${activity.date}, ${activity.start}–${activity.end} | ` +
            `${activity.location} | ${activity.category || "Belum diprediksi"}`;

        const removeBtn = document.createElement("button");
        removeBtn.textContent = "Hapus";
        removeBtn.type = "button";
        removeBtn.addEventListener("click", () => {
            const updated = ambilKegiatan();
            updated.splice(index, 1);
            localStorage.setItem("rainplan_activities", JSON.stringify(updated));
            tampilkanKegiatan();
        });

        item.appendChild(document.createTextNode(" "));
        item.appendChild(removeBtn);
        activityList.appendChild(item);
    });
}

saveBtn?.addEventListener("click", () => {
    const name = nameInput.value.trim();
    const date = dateInput.value;
    const start = startInput.value;
    const end = endInput.value;
    const location = locationInput.value.trim();

    if (!name || !date || !start || !end) {
        resultBox.textContent = "Lengkapi nama kegiatan, tanggal, dan waktu sebelum menyimpan.";
        return;
    }

    if (end <= start) {
        resultBox.textContent = "Waktu selesai harus setelah waktu mulai.";
        return;
    }

    const activities = ambilKegiatan();

    activities.push({
        name,
        date,
        start,
        end,
        location,
        category: lastPrediction?.date === date ? lastPrediction.category : null,
        rain: lastPrediction?.date === date ? lastPrediction.rain : null
    });

    localStorage.setItem("rainplan_activities", JSON.stringify(activities));
    tampilkanKegiatan();
    resultBox.textContent = "Kegiatan berhasil disimpan!";
});


// PILIH KARAKTER

const characterButtons = document.querySelectorAll(".character");

characterButtons.forEach((button, index) => {

    // Efek tombol saat disentuh atau ditekan
    button.addEventListener("pointerdown", () => {
        button.classList.add("pressing");
    });

    // Kembalikan tombol saat sentuhan dilepas
    function lepasTekanan() {
        button.classList.remove("pressing");
    }

    button.addEventListener("pointerup", lepasTekanan);
    button.addEventListener("pointerleave", lepasTekanan);
    button.addEventListener("pointercancel", lepasTekanan);

    // Fungsi memilih karakter
    button.addEventListener("click", () => {
        selectedCharacter = index;

        const weatherCharacter = document.getElementById("weather-character");
        if (weatherCharacter) {
            perbaruiGambarKarakter();
        }

        characterButtons.forEach((other, i) => {
            other.classList.toggle("selected", i === index);
            other.setAttribute("aria-pressed", i === index ? "true" : "false");
        });

        if (window.karakter) {
            window.karakter.setIcon(buatIkonKarakter(index));
        }
    });
});

// PETA BANDUNG DAN ANIMASI KARAKTER
window.rainMap = null;
window.karakter = null;

window.initRainMap = function () {
    if (window.rainMap) {
        setTimeout(() => window.rainMap.invalidateSize(), 150);
        return;
    }

    const mapElement = document.getElementById("map");
    if (!mapElement || typeof L === "undefined") return;

    const titikAwal = [-6.8616, 107.58996];

    window.rainMap = L.map("map").setView(titikAwal, 15);

    const tiles = L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        { attribution: "&copy; OpenStreetMap contributors" }
    ).addTo(window.rainMap);

    window.karakter = L.marker(titikAwal, {
        icon: buatIkonKarakter(selectedCharacter)
    }).addTo(window.rainMap);

    // Posisi Party Room hanya dibagikan melalui ketukan manual.
    window.rainMap.on("click", event => {
        if (typeof window.pilihPosisiParty === "function") {
            window.pilihPosisiParty(event.latlng);
        }
    });

    const status = document.getElementById("location-status");
    const gpsIndicator = document.getElementById("gps-indicator");
    const locationBtn = document.getElementById("location-btn");

    let lokasiTerakhir = null;
    let gpsWatcher = null;

    function ubahStatusGPS(pesan, aktif = false) {
        if (status) status.textContent = pesan;
        if (gpsIndicator) {
            gpsIndicator.textContent = aktif ? "● GPS Aktif" : "● GPS";
            gpsIndicator.classList.toggle("gps-active", aktif);
        }
    }

    function mulaiPantauGPS() {
        if (!navigator.geolocation) {
            ubahStatusGPS("Browser tidak mendukung fitur lokasi.");
            return;
        }

        if (gpsWatcher !== null) return;

        ubahStatusGPS("Meminta izin dan mencari lokasi...");

        gpsWatcher = navigator.geolocation.watchPosition(
            position => {
                const lat = position.coords.latitude;
                const lng = position.coords.longitude;
                lokasiTerakhir = [lat, lng];

                window.karakter.setLatLng(lokasiTerakhir);

                if (!window.gpsPernahDitemukan) {
                    window.rainMap.setView(lokasiTerakhir, 17);
                    window.gpsPernahDitemukan = true;
                } else {
                    window.rainMap.panTo(lokasiTerakhir, {
                        animate: true,
                        duration: 0.5
                    });
                }

                ubahStatusGPS(
                    `GPS aktif · Akurasi ±${Math.round(position.coords.accuracy)} m`,
                    true
                );
            },
            error => {
                gpsWatcher = null;

                const pesan = error.code === 1
                    ? "Izin lokasi ditolak. Aktifkan izin lokasi browser."
                    : error.code === 2
                    ? "Lokasi belum tersedia. Coba lagi."
                    : "Waktu pencarian lokasi habis. Coba lagi.";

                ubahStatusGPS(pesan);
            },
            {
                enableHighAccuracy: true,
                maximumAge: 5000,
                timeout: 15000
            }
        );
    }

    locationBtn?.addEventListener("click", () => {
        if (!lokasiTerakhir) {
            mulaiPantauGPS();
            ubahStatusGPS("Sedang mencari lokasi...");
            return;
        }

        window.rainMap.setView(lokasiTerakhir, 17);
        window.karakter.openPopup();
    });

    window.mulaiPantauGPS = mulaiPantauGPS;

    tiles.on("load", () => {
        if (!lokasiTerakhir) {
            ubahStatusGPS("Peta siap · Menunggu lokasi GPS.");
        }
    });

    tiles.on("tileerror", () => {
        ubahStatusGPS("Peta gagal dimuat. Periksa koneksi internet.");
    });

    setTimeout(() => window.rainMap.invalidateSize(), 200);
    };
// ===================================
// KALENDER MINGGUAN RAINPLAN
// ===================================

let selectedDate = "";
let weekOffset = 0;

const calendarGrid = document.getElementById("calendar-grid");
const calendarMonth = document.getElementById("calendar-month");
const activityModal = document.getElementById("activity-modal");
const modalDateTitle = document.getElementById("modal-date-title");
const selectedDateTitle = document.getElementById("selected-date-title");
const openActivityModal = document.getElementById("open-activity-modal");

function tanggalLokal(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function formatTanggal(dateString) {
    return new Date(dateString + "T00:00:00").toLocaleDateString(
        "id-ID",
        {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
        }
    );
}

function ikonKodeCuaca(code) {
    const kode = Number(code);

    if (kode === 0) return "☀️";
    if (kode === 1 || kode === 2) return "🌤️";
    if (kode === 3) return "☁️";
    if (kode === 45 || kode === 48) return "🌫️";
    if ([51, 53, 55, 56, 57].includes(kode)) return "🌦️";
    if ([61, 63, 65, 66, 67, 80, 81, 82].includes(kode)) return "🌧️";
    if ([71, 73, 75, 77, 85, 86].includes(kode)) return "❄️";
    if ([95, 96, 99].includes(kode)) return "⛈️";

    return "";
}

function ikonCuacaKalender(dateString) {
    const ramalan = calendarForecast.find(item => item.date === dateString);
    if (!ramalan || ramalan.weather_code == null) return "";

    return ikonKodeCuaca(ramalan.weather_code);
}

function muatRamalanKalender() {
    if (calendarForecastLoading || calendarForecastLoaded) return;

    // Data preview khusus localhost agar simbol langsung muncul
    if (location.hostname === "127.0.0.1" || location.hostname === "localhost") {
        calendarForecast = [
            { date: "2026-12-06", weather_code: 51 },
            { date: "2026-12-07", weather_code: 80 },
            { date: "2026-12-08", weather_code: 81 },
            { date: "2026-12-09", weather_code: 95 },
            { date: "2026-12-10", weather_code: 81 },
            { date: "2026-12-11", weather_code: 53 },
            { date: "2026-12-12", weather_code: 80 }
        ];
        calendarForecastLoaded = true;
        renderCalendar();
        return;
    }

    calendarForecastLoading = true;

    fetch(WEATHER_API_URL, { cache: "no-store" })
        .then(response => {
            if (!response.ok) throw new Error("HTTP " + response.status);
            return response.json();
        })
        .then(data => {
            const daily = data.daily || {};
            const dates = daily.time || [];
            const codes = daily.weather_code || [];

            calendarForecast = dates.map((date, index) => ({
                date: date,
                weather_code: codes[index]
            }));
        })
        .catch(error => {
            console.error("Ramalan kalender:", error);
        })
        .finally(() => {
            calendarForecastLoading = false;
            calendarForecastLoaded = true;
            renderCalendar();
        });
}

function renderCalendar() {
    if (!calendarGrid || !calendarMonth) return;

    if (!calendarForecastLoaded && !calendarForecastLoading) {
        muatRamalanKalender();
    }

    const today = new Date();
    const sunday = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate() - today.getDay() + weekOffset * 7
    );

    const saturday = new Date(sunday);
    saturday.setDate(sunday.getDate() + 6);

    const opsiBulan = { month: "long", year: "numeric" };

    calendarMonth.textContent =
        sunday.toLocaleDateString("id-ID", opsiBulan) +
        (sunday.getMonth() !== saturday.getMonth()
            ? " – " + saturday.toLocaleDateString("id-ID", opsiBulan)
            : "");

    const activities = ambilKegiatan();
    const datesWithActivities = new Set(
        activities.map(activity => activity.date)
    );

    calendarGrid.innerHTML = "";

    const namaHari = [
        "Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"
    ];

    for (let i = 0; i < 7; i++) {
        const date = new Date(sunday);
        date.setDate(sunday.getDate() + i);

        const dateString = tanggalLokal(date);
        const button = document.createElement("button");

        button.type = "button";
        button.className = "calendar-day";
        button.innerHTML = `
            <span>${namaHari[i]}</span>
            <strong>${date.getDate()}</strong>
            <small class="calendar-weather-icon">${ikonCuacaKalender(dateString)}</small>
        `;

        if (dateString === tanggalLokal(today)) {
            button.classList.add("today");
        }

        if (datesWithActivities.has(dateString)) {
            button.classList.add("has-activity");
        }

        if (dateString === selectedDate) {
            button.classList.add("selected");
        }

        button.addEventListener("click", () => {
            selectedDate = dateString;
            dateInput.value = dateString;
            modalDateTitle.textContent = formatTanggal(dateString);
            if (selectedDateTitle) selectedDateTitle.textContent = formatTanggal(dateString);

            renderCalendar();
            tampilkanKegiatan();
            tampilkanCuacaTanggal(selectedDate);
        });

        calendarGrid.appendChild(button);
    }
}

// Tampilkan kegiatan sesuai tanggal yang dipilih
function tampilkanKegiatan() {
    if (!activityList) return;

    const activities = ambilKegiatan().filter(
        activity => activity.date === selectedDate
    );

    activityList.innerHTML = "";

    if (activities.length === 0) {
        const item = document.createElement("li");
        item.textContent = "Belum ada kegiatan pada tanggal ini.";
        activityList.appendChild(item);
        return;
    }

    activities.forEach(activity => {
        const item = document.createElement("li");

        item.textContent =
            `${activity.name} — ${activity.start}–${activity.end} | ` +
            `${activity.location} | ${activity.category || "Belum diprediksi"}`;

        const removeBtn = document.createElement("button");
        removeBtn.type = "button";
        removeBtn.textContent = "Hapus";

        removeBtn.addEventListener("click", () => {
            const updated = ambilKegiatan();

            const index = updated.findIndex(saved =>
                saved.name === activity.name &&
                saved.date === activity.date &&
                saved.start === activity.start &&
                saved.end === activity.end &&
                saved.location === activity.location
            );

            if (index !== -1) {
                updated.splice(index, 1);
                localStorage.setItem(
                    "rainplan_activities",
                    JSON.stringify(updated)
                );
            }

            tampilkanKegiatan();
            renderCalendar();
        });

        item.appendChild(document.createTextNode(" "));
        item.appendChild(removeBtn);
        activityList.appendChild(item);
    });
}

// Navigasi minggu
document.getElementById("prev-week")?.addEventListener("click", () => {
    weekOffset--;
    renderCalendar();
});

document.getElementById("next-week")?.addEventListener("click", () => {
    weekOffset++;
    renderCalendar();
});

// Buka popup melalui tombol Tambah Kegiatan
openActivityModal?.addEventListener("click", () => {
    modalDateTitle.textContent = formatTanggal(selectedDate);
    dateInput.value = selectedDate;
    activityModal.hidden = false;
});

// Tutup popup
document.getElementById("close-modal")?.addEventListener("click", () => {
    activityModal.hidden = true;
});

// Klik area luar popup
activityModal?.addEventListener("click", event => {
    if (event.target === activityModal) {
        activityModal.hidden = true;
    }
});

// Tanggal form mengikuti tanggal yang dipilih
dateInput?.addEventListener("change", () => {
    if (dateInput.value) {
        selectedDate = dateInput.value;
        modalDateTitle.textContent = formatTanggal(selectedDate);
        if (selectedDateTitle) selectedDateTitle.textContent = formatTanggal(selectedDate);
        renderCalendar();
        tampilkanKegiatan();
    }
});

// Perbarui kalender setelah kegiatan disimpan
const tombolSimpanLama = saveBtn;

tombolSimpanLama?.addEventListener("click", () => {
    setTimeout(() => {
        renderCalendar();
        tampilkanKegiatan();
    }, 100);
});

// Inisialisasi kalender
selectedDate = tanggalLokal(new Date());
dateInput.value = selectedDate;
modalDateTitle.textContent = formatTanggal(selectedDate);
if (selectedDateTitle) selectedDateTitle.textContent = formatTanggal(selectedDate);

renderCalendar();
tampilkanKegiatan();







// PARTY ROOM - INTEGRASI SERVER
(() => {
    const PARTY_API_URL =
        "https://monitoring-hujan-bandung.de.deplexo.com/api/party/action";

    const createBtn = document.getElementById("create-room-btn");
    const joinBtn = document.getElementById("join-room-btn");
    const codeInput = document.getElementById("room-code-input");
    const playerNameInput = document.getElementById("party-player-name");
    const status = document.getElementById("collab-status");

    if (!createBtn || !joinBtn || !codeInput || !playerNameInput || !status) return;

    let partySession = null;
    let partyPollTimer = null;
    let partyBusy = false;
    let partyStatusBusy = false;

    const leaveBtn = document.createElement("button");
    leaveBtn.type = "button";
    leaveBtn.id = "leave-room-btn";
    leaveBtn.className = "collab-leave-btn";
    leaveBtn.textContent = "Keluar Ruang";
    leaveBtn.hidden = true;
    status.insertAdjacentElement("afterend", leaveBtn);

    function setStatus(message) {
        status.textContent = message;
    }

    function updateButtons() {
        createBtn.disabled = partyBusy || Boolean(partySession);
        joinBtn.disabled = partyBusy || Boolean(partySession);
        leaveBtn.disabled = partyBusy || !partySession;
        leaveBtn.hidden = !partySession;
    }

    async function partyRequest(action, extra = {}) {
        const response = await fetch(PARTY_API_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                action,
                name: playerNameInput.value.trim(),
                ...extra
            })
        });

        let result;
        try {
            result = await response.json();
        } catch (_) {
            throw new Error("Server mengirim respons yang tidak dikenali.");
        }

        if (!response.ok) {
            const error = new Error(
                result.error || "Permintaan ke server gagal."
            );
            error.status = response.status;
            throw error;
        }

        return result;
    }

    function stopPartyPolling() {
        if (partyPollTimer) {
            clearInterval(partyPollTimer);
            partyPollTimer = null;
        }
    }

    const partyMarkers = new Map();

    function clearPartyMarkers() {
        if (window.rainMap) {
            partyMarkers.forEach(marker => window.rainMap.removeLayer(marker));
        }
        partyMarkers.clear();
    }

    function renderPartyMarkers(participants) {
        if (!window.rainMap || typeof L === "undefined") return;

        const markersAktif = new Set();

        (participants || []).forEach(person => {
            if (!person || !person.id || !partySession) return;
            if (person.id === partySession.playerId || !person.position) return;

            const lat = Number(person.position.lat);
            const lng = Number(person.position.lng);
            const character = Number(person.character);

            if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
            if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return;

            const nomorKarakter =
                Number.isInteger(character) && character >= 0 && character < 4
                    ? character : 0;

            markersAktif.add(person.id);

            const popup = document.createElement("div");
            popup.textContent = (person.name || "Petualang") +
                (person.role === "host" ? " · Host" : "");

            let marker = partyMarkers.get(person.id);

            if (!marker) {
                marker = L.marker([lat, lng], {
                    icon: buatIkonKarakter(nomorKarakter)
                }).addTo(window.rainMap);
                marker.bindPopup(popup);
                partyMarkers.set(person.id, marker);
            } else {
                marker.setLatLng([lat, lng]);
                marker.setIcon(buatIkonKarakter(nomorKarakter));
                marker.setPopupContent(popup);
            }
        });

        partyMarkers.forEach((marker, id) => {
            if (!markersAktif.has(id)) {
                window.rainMap.removeLayer(marker);
                partyMarkers.delete(id);
            }
        });
    }

    function showPartyInfo(data) {
        const names = (data.participants || [])
            .map(person => person.name)
            .join(", ");

        renderPartyMarkers(data.participants || []);

        setStatus(
            "Ruang " + data.code +
            " · " + data.players + "/" + data.max_players +
            " pemain · " + names
        );
    }

    window.pilihPosisiParty = async function (latlng) {
        if (!partySession || partyBusy || !latlng) return;

        const sesiSaatIni = partySession;
        setStatus("Mengirim posisi pilihan ke teman-teman...");

        try {
            await partyRequest("update_position", {
                code: sesiSaatIni.code,
                token: sesiSaatIni.token,
                lat: latlng.lat,
                lng: latlng.lng,
                character: selectedCharacter
            });

            if (partySession === sesiSaatIni) {
                setStatus("Posisi berhasil dibagikan ke Party Room.");
            }
        } catch (error) {
            if (partySession === sesiSaatIni) {
                setStatus("Gagal membagikan posisi: " + error.message);
            }
        }
    };

    async function refreshPartyStatus() {
        if (!partySession || partyBusy || partyStatusBusy) return;

        const sesiSaatIni = partySession;
        partyStatusBusy = true;

        try {
            const data = await partyRequest("status", {
                code: sesiSaatIni.code,
                token: sesiSaatIni.token
            });

            if (partySession !== sesiSaatIni || partyBusy) return;

            showPartyInfo(data);
        } catch (error) {
            if (partySession !== sesiSaatIni || partyBusy) return;

            const sesiTidakValid =
                error.status === 403 || error.status === 404;

            if (sesiTidakValid) {
                stopPartyPolling();
                partySession = null;
                clearPartyMarkers();
                updateButtons();
                setStatus("Sesi ruang sudah berakhir: " + error.message);
            } else {
                setStatus("Koneksi terganggu. Mencoba kembali...");
            }
        } finally {
            partyStatusBusy = false;
        }
    }

    function startPartyPolling() {
        stopPartyPolling();
        refreshPartyStatus();
        partyPollTimer = setInterval(refreshPartyStatus, 20000);
    }

    createBtn.addEventListener("click", async () => {
        if (partyBusy || partySession) return;

        const playerName = playerNameInput.value.trim();
        if (!playerName) {
            setStatus("Masukkan nama pemain terlebih dahulu.");
            playerNameInput.focus();
            return;
        }

        partyBusy = true;
        updateButtons();
        setStatus("Sedang membuat ruang...");

        try {
            const data = await partyRequest("create");

            if (
                !data ||
                !/^[A-Z0-9]{6}$/.test(data.code || "") ||
                typeof data.token !== "string" ||
                !data.token.trim() ||
                typeof data.player_id !== "string" ||
                !data.player_id.trim()
            ) {
                throw new Error("Respons pembuatan ruang dari server tidak lengkap.");
            }

            partySession = {
                code: data.code,
                token: data.token,
                playerId: data.player_id
            };
            codeInput.value = data.code;
            showPartyInfo({
                code: data.code,
                players: data.players,
                max_players: data.max_players,
                participants: [{ name: data.name }]
            });

            try {
                await navigator.clipboard.writeText(data.code);
                setStatus("Kode " + data.code + " berhasil disalin · 1/4 pemain");
            } catch (_) {
                setStatus("Ruang dibuat! Kode: " + data.code + " · 1/4 pemain");
            }

            startPartyPolling();
        } catch (error) {
            setStatus("Gagal membuat ruang: " + error.message);
        } finally {
            partyBusy = false;
            updateButtons();
        }
    });

    joinBtn.addEventListener("click", async () => {
        if (partyBusy || partySession) return;

        const playerName = playerNameInput.value.trim();
        if (!playerName) {
            setStatus("Masukkan nama pemain terlebih dahulu.");
            playerNameInput.focus();
            return;
        }

        const code = codeInput.value.trim().toUpperCase();

        if (!/^[A-Z0-9]{6}$/.test(code)) {
            setStatus("Masukkan kode ruang yang terdiri dari 6 karakter.");
            return;
        }

        partyBusy = true;
        updateButtons();
        setStatus("Sedang bergabung ke ruang...");

        try {
            const data = await partyRequest("join", { code });
            if (!data || typeof data.player_id !== "string" || !data.player_id.trim()) {
                throw new Error("ID peserta dari server tidak tersedia.");
            }
            partySession = {
                code: data.code,
                token: data.token,
                playerId: data.player_id
            };
            showPartyInfo({
                code: data.code,
                players: data.players,
                max_players: data.max_players,
                participants: [{ name: data.name }]
            });
            startPartyPolling();
        } catch (error) {
            setStatus("Gagal bergabung: " + error.message);
        } finally {
            partyBusy = false;
            updateButtons();
        }
    });

    leaveBtn.addEventListener("click", async () => {
        if (!partySession || partyBusy) return;

        partyBusy = true;
        updateButtons();
        setStatus("Sedang keluar dari ruang...");

        try {
            await partyRequest("leave", {
                code: partySession.code,
                token: partySession.token
            });
            setStatus("Kamu sudah keluar dari ruang.");
        } catch (error) {
            setStatus("Gagal keluar: " + error.message);
        } finally {
            stopPartyPolling();
            partySession = null;
            clearPartyMarkers();
            partyBusy = false;
            updateButtons();
        }
    });

    codeInput.addEventListener("input", () => {
        codeInput.value = codeInput.value
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, "")
            .slice(0, 6);
    });

    createBtn.disabled = false;
    joinBtn.disabled = false;
    updateButtons();
    setStatus("Siap membuat atau bergabung ke ruang.");
})();
