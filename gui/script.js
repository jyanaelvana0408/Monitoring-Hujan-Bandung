const API_URL =
    "https://monitoring-hujan-bandung.de.deplexo.com/api/ml/forecast";

const predictBtn = document.getElementById("predict-btn");
const dateInput = document.getElementById("activity-date");
const timeInput = document.getElementById("activity-time");
const resultBox = document.getElementById("weather-result");
const statusBox = document.getElementById("status");

predictBtn?.addEventListener("click", async () => {
    const date = dateInput?.value;
    const time = timeInput?.value;

    if (!date || !time) {
        if (statusBox) {
            statusBox.textContent = "Pilih tanggal dan waktu kegiatan dulu.";
        }
        return;
    }

    if (statusBox) {
        statusBox.textContent = "Mengambil prediksi dari server...";
    }

    if (predictBtn) {
        predictBtn.disabled = true;
    }

    try {
        const response = await fetch(API_URL);

        if (!response.ok) {
            throw new Error(`Server merespons ${response.status}`);
        }

        const data = await response.json();
        const forecast = data.forecast?.find(item => item.date === date);

        if (!forecast) {
            if (statusBox) {
                statusBox.textContent =
                    "Tanggal tersebut belum tersedia dalam prediksi server.";
            }

            if (resultBox) {
                const firstDate = data.forecast?.[0]?.date;
                const lastDate = data.forecast?.[data.forecast.length - 1]?.date;

                resultBox.textContent = firstDate && lastDate
                    ? `Prediksi yang tersedia: ${firstDate} sampai ${lastDate}.`
                    : "Data prediksi belum tersedia.";
            }
            return;
        }

        const rain = Number(forecast.rain_mm);

        let category = "Hujan lebat";
        if (rain < 1) {
            category = "Hujan sangat ringan / hampir tidak ada";
        } else if (rain < 5) {
            category = "Hujan ringan";
        } else if (rain < 10) {
            category = "Hujan sedang";
        }

        if (statusBox) {
            statusBox.textContent =
                `Prediksi ML berhasil diambil. Model: ${data.model}`;
        }

        if (resultBox) {
            resultBox.textContent =
                `Tanggal kegiatan: ${date}\n` +
                `Waktu kegiatan: ${time}\n` +
                `Prediksi curah hujan harian: ${rain.toFixed(2)} mm\n` +
                `Kategori: ${category}\n\n` +
                `Model: ${data.model}\n` +
                `Tanggal dasar model: ${data.base_date}`;
        }
    } catch (error) {
        console.error(error);

        if (statusBox) {
            statusBox.textContent =
                "Gagal mengambil prediksi. Periksa koneksi atau alamat API.";
        }

        if (resultBox) {
            resultBox.textContent =
                "Prediksi belum bisa dimuat dari server. Coba lagi nanti.";
        }
    } finally {
        if (predictBtn) {
            predictBtn.disabled = false;
        }
    }
});

const locationBtn = document.getElementById("location-btn");

locationBtn?.addEventListener("click", () => {
    if (!navigator.geolocation) {
        if (statusBox) {
            statusBox.textContent = "Browser tidak mendukung fitur lokasi.";
        }
        return;
    }

    if (statusBox) {
        statusBox.textContent = "Meminta izin lokasi...";
    }

    navigator.geolocation.getCurrentPosition(
        (position) => {
            const latitude = position.coords.latitude;
            const longitude = position.coords.longitude;

            if (statusBox) {
                statusBox.textContent =
                    `Lokasi didapat: ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
            }
        },
        () => {
            if (statusBox) {
                statusBox.textContent =
                    "Lokasi tidak bisa diambil. Periksa izin lokasi browser.";
            }
        }
    );
});
