document.addEventListener("DOMContentLoaded", function () {

    // THEME SYSTEM
    const themeToggle = document.getElementById("themeToggle");

    let savedTheme = localStorage.getItem("drivex-theme");

    if (savedTheme === "light") {
        document.body.classList.add("light-theme");
        if (themeToggle) themeToggle.textContent = "🌙";
    } else {
        if (themeToggle) themeToggle.textContent = "☀️";
    }

    if (themeToggle) {
        themeToggle.addEventListener("click", function () {
            document.body.classList.toggle("light-theme");

            if (document.body.classList.contains("light-theme")) {
                localStorage.setItem("drivex-theme", "light");
                themeToggle.textContent = "🌙";
            } else {
                localStorage.setItem("drivex-theme", "dark");
                themeToggle.textContent = "☀️";
            }
        });
    }

    // LOAD CARS AUTOMATICALLY
    loadCars();

});

async function loadCars() {

    const carGrid = document.getElementById("carGrid");

    if (!carGrid) {
        console.error("Car Grid element not found!");
        return;
    }

    carGrid.innerHTML = "<p>Loading cars...</p>";

    try {

        const response = await fetch("http://localhost:5000/api/cars");

        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error("API response failed");
        }

        const cars = result.cars;

        if (!cars || cars.length === 0) {
            carGrid.innerHTML = "<p>No cars available.</p>";
            return;
        }

        carGrid.innerHTML = cars.map(car => `

           <div class="car-card">

    ${
        car.ImageURL
        ? `<img src="${escapeHTML(car.ImageURL)}"
             alt="${escapeHTML(car.CarName)}"
             class="car-image">`
        : `<div class="car-image-placeholder">
             Image Coming Soon
           </div>`
    }

    <div class="car-card-content">

                    <h3>${escapeHTML(car.CarName)}</h3>

                    <p>Brand: ${escapeHTML(car.Brand)}</p>

                    <p>Model: ${car.ModelYear}</p>

                    <p>Fuel: ${escapeHTML(car.FuelType)}</p>

                    <p>Transmission: ${escapeHTML(car.Transmission)}</p>

                    <p>Seats: ${car.Seats}</p>

                    <div class="car-price">
                        Rs. ${Number(car.DailyRate).toLocaleString()} / Day
                    </div>

                    <p>Status: ${escapeHTML(car.AvailabilityStatus)}</p>

                    <a href="login.html" class="book-btn">
                        Book Now
                    </a>

                </div>

            </div>

        `).join("");

        console.log("DriveX: All cars loaded successfully!");

    } catch (error) {

        console.error("Cars Loading Error:", error);

        carGrid.innerHTML = `
            <p>Unable to load cars. Please check server connection.</p>
        `;

    }
}

// HTML SECURITY
function escapeHTML(value) {

    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);

}