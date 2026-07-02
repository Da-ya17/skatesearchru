const cityInput = document.getElementById('cityInput');
const searchBtn = document.getElementById('searchBtn');
const resultsDiv = document.getElementById('results');
const loadingDiv = document.getElementById('loading');
const errorDiv = document.getElementById('error');

searchBtn.addEventListener('click', handleSearch);
cityInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleSearch();
});

async function handleSearch() {
    const city = cityInput.value.trim();
    if (!city) {
        showError('Введите название города');
        return;
    }

    clearResults();
    hideError();
    showLoading(true);

    try {
        const bounds = await geocodeCity(city);
        const items = await findSkateparks(bounds);
        renderResults(items, city);
    } catch (err) {
        console.error(err);
        showError('Ошибка: ' + err.message);
    } finally {
        showLoading(false);
    }
}

async function geocodeCity(city) {
    const url = 'https://nominatim.openstreetmap.org/search?' + new URLSearchParams({
        q: city,
        format: 'json',
        limit: '1',
    });

    const res = await fetch(url, {
        headers: { 'User-Agent': 'skate-finder/1.0' },
    });
    if (!res.ok) throw new Error('Ошибка геокодирования города');

    const data = await res.json();
    if (data.length === 0) throw new Error('Город не найден');

    return {
        minLat: parseFloat(data[0].boundingbox[0]),
        maxLat: parseFloat(data[0].boundingbox[1]),
        minLon: parseFloat(data[0].boundingbox[2]),
        maxLon: parseFloat(data[0].boundingbox[3]),
    };
}

async function findSkateparks(bounds) {
    const overpassQuery = `[out:json];(
  node["sport"="skateboard"](${bounds.minLat},${bounds.minLon},${bounds.maxLat},${bounds.maxLon});
  way["sport"="skateboard"](${bounds.minLat},${bounds.minLon},${bounds.maxLat},${bounds.maxLon});
  relation["sport"="skateboard"](${bounds.minLat},${bounds.minLon},${bounds.maxLat},${bounds.maxLon});
);out center;`;

    const res = await fetch('https://overpass-api.de/api/interpreter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Accept': 'application/json' },
        body: 'data=' + encodeURIComponent(overpassQuery),
    });

    if (!res.ok) throw new Error('Ошибка поиска площадок');

    const data = await res.json();
    return data.elements || [];
}

function renderResults(elements, city) {
    const withCoords = elements.filter(el => {
        if (el.type === 'node') return el.lat && el.lon;
        return el.center?.lat && el.center?.lon;
    });

    if (withCoords.length === 0) {
        resultsDiv.innerHTML = `<p class="error" style="display:block">В городе ${escapeHtml(city)} не найдено скейт площадок</p>`;
        return;
    }

    let html = `<h2 style="margin-bottom:16px;font-size:18px;color:#fff;">Найдено в городе ${escapeHtml(city)}: ${withCoords.length}</h2>`;

    for (const el of withCoords) {
        const name = el.tags?.name || 'Скейт площадка';

        let lat, lon;
        if (el.type === 'node') {
            lat = el.lat;
            lon = el.lon;
        } else if (el.center) {
            lat = el.center.lat;
            lon = el.center.lon;
        }

        const ymLink = `https://yandex.ru/maps/?pt=${lon},${lat}&z=17&l=map`;
        const dgLink = `https://2gis.ru/geo/${lon},${lat}`;

        html += `
            <div class="result-item">
                <h3>${escapeHtml(name)}</h3>
                <div class="links">
                    <a href="${ymLink}" target="_blank" rel="noopener">Яндекс Карты</a>
                    <a href="${dgLink}" target="_blank" rel="noopener">2ГИС</a>
                </div>
            </div>
        `;
    }

    resultsDiv.innerHTML = html;
}

function showLoading(show) {
    loadingDiv.classList.toggle('hidden', !show);
}

function showError(msg) {
    errorDiv.textContent = msg;
    errorDiv.classList.remove('hidden');
}

function hideError() {
    errorDiv.classList.add('hidden');
}

function clearResults() {
    resultsDiv.innerHTML = '';
}

function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}
