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
        iconSize: [64, 80],
        iconAnchor: [32, 72],
        popupAnchor: [0, -70],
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


async function ambilCuacaLive() {
    const status = document.getElementById("live-weather-status");
    status.textContent = "Fungsi cuaca live dijalankan...";

    try {
        const response = await fetch(WEATHER_API_URL);

        if (!response.ok) {
            throw new Error("HTTP " + response.status);
        }

        const data = await response.json();
        const cuaca = data.current;

        document.getElementById("live-temperature").textContent =
            cuaca.temperature_2m + "°C";

        document.getElementById("live-humidity").textContent =
            cuaca.relative_humidity_2m + "%";

        document.getElementById("live-rain").textContent =
            cuaca.precipitation + " mm";

        document.getElementById("live-condition").textContent =
            deskripsiCuaca(cuaca.weather_code);

        perbaruiDuniaCuaca(cuaca.weather_code);

        status.textContent = "Data cuaca berhasil diperbarui";

        document.getElementById("live-weather-time").textContent =
            "Pembaruan: " + cuaca.time.replace("T", " ") +
            " WIB | Sumber: " + data.source;

    } catch (error) {
        console.error("Cuaca live:", error);
status.textContent = "Gagal memuat cuaca: " + error.message;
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

    if (!name || !date || !start || !end || !location) {
        resultBox.textContent = "Lengkapi nama kegiatan, tanggal, waktu, dan lokasi sebelum menyimpan.";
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

function renderCalendar() {
    if (!calendarGrid || !calendarMonth) return;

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
            const index = updated.indexOf(activity);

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





