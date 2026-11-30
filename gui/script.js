const predictBtn = document.getElementById("predict-btn");
const dateInput = document.getElementById("activity-date");
const timeInput = document.getElementById("activity-time");
const resultBox = document.getElementById("weather-result");
const statusBox = document.getElementById("status");

// DATA DEMO SEMENTARA — bukan prediksi ML sungguhan
const demoRain = [4.2, 8.6, 12.1, 2.5, 6.8, 10.3, 3.7];

predictBtn?.addEventListener("click", () => {
    const date = dateInput?.value;
    const time = timeInput?.value;

    if (!date || !time) {
        if (statusBox) {
            statusBox.textContent = "Pilih tanggal dan waktu kegiatan dulu.";
        }
        return;
    }

    // Nilai demo dipilih berdasarkan tanggal agar hasilnya konsisten saat dites
    const dayNumber = Number(date.split("-")[2]);
    const rain = demoRain[dayNumber % demoRain.length];

    let category = "Hujan ringan";
    if (rain >= 10) {
        category = "Hujan lebat";
    } else if (rain >= 5) {
        category = "Hujan sedang";
    }

    if (statusBox) {
        statusBox.textContent = "DEMO: hasil berikut hanya untuk mengetes tampilan.";
    }

    if (resultBox) {
        resultBox.textContent =
            `Tanggal: ${date}\n` +
            `Waktu kegiatan: ${time}\n` +
            `Curah hujan contoh: ${rain} mm\n` +
            `Kategori contoh: ${category}\n\n` +
            `Ini data demo, bukan prediksi cuaca aktual.`;
    }
});

const locationBtn = document.getElementById("location-btn");

locationBtn?.addEventListener("click", () => {
    if (!navigator.geolocation) {
        statusBox.textContent = "Browser tidak mendukung fitur lokasi.";
        return;
    }

    statusBox.textContent = "Meminta izin lokasi...";

    navigator.geolocation.getCurrentPosition(
        (position) => {
            const latitude = position.coords.latitude;
            const longitude = position.coords.longitude;

            statusBox.textContent =
                `Lokasi didapat: ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
        },
        () => {
            statusBox.textContent =
                "Lokasi tidak bisa diambil. Periksa izin lokasi browser.";
        }
    );
});
