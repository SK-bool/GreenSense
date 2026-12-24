(() => {
    const { sensors, statusUrl, seriesUrl } = JSON.parse(document.getElementById('config').textContent);
    const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    const number = new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 1 });
    const valueFormat = new Intl.NumberFormat('nl-NL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const charts = {};
    let range = '24u';

    const formatTime = (ms, full = false) => new Date(ms).toLocaleString('nl-NL', full
        ? { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }
        : range === '7d' ? { day: 'numeric', month: 'short' } : { hour: '2-digit', minute: '2-digit' });

    // Verticale lijn bij het aangewezen meetpunt.
    const crosshair = {
        id: 'crosshair',
        afterDatasetsDraw({ ctx, chartArea, tooltip }) {
            if (!tooltip?.getActiveElements().length) return;
            ctx.save();
            ctx.strokeStyle = css('--muted');
            ctx.beginPath();
            ctx.moveTo(tooltip.caretX, chartArea.top);
            ctx.lineTo(tooltip.caretX, chartArea.bottom);
            ctx.stroke();
            ctx.restore();
        },
    };

    // Stippellijn op de grens waarop pomp, ventilator of lamp aangaat.
    const threshold = {
        id: 'threshold',
        beforeDatasetsDraw({ ctx, chartArea, scales }, _, { value }) {
            const y = scales.y.getPixelForValue(value);
            ctx.save();
            ctx.strokeStyle = css('--muted');
            ctx.setLineDash([5, 4]);
            ctx.beginPath();
            ctx.moveTo(chartArea.left, y);
            ctx.lineTo(chartArea.right, y);
            ctx.stroke();
            ctx.restore();
        },
    };

    // Streepjes op ronde kloktijden: elke 10 minuten, 4 uur of dag.
    function setTimeTicks(axis) {
        const minutes = { '1u': 10, '24u': 240, '7d': 1440 }[range];
        const tick = new Date(axis.min);
        tick.setHours(0, 0, 0, 0);
        axis.ticks = [];
        for (; tick <= axis.max; tick.setMinutes(tick.getMinutes() + minutes)) {
            if (tick >= axis.min) axis.ticks.push({ value: tick.getTime() });
        }
    }

    function createChart(sensor) {
        const color = css(`--sensor-${sensor.id}`);
        return new Chart(document.getElementById(`chart-${sensor.id}`), {
            type: 'line',
            data: { datasets: [{ data: [], borderColor: color, backgroundColor: color, borderWidth: 2, pointRadius: 0, pointHoverRadius: 5, tension: 0.2 }] },
            options: {
                animation: false,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                scales: {
                    x: { type: 'linear', grid: { display: false }, border: { color: css('--line') }, afterBuildTicks: setTimeTicks, ticks: { color: css('--muted'), autoSkip: false, maxRotation: 0, callback: (v) => formatTime(v) } },
                    y: { grace: '5%', suggestedMin: sensor.threshold, suggestedMax: sensor.threshold, grid: { color: css('--line') }, border: { display: false }, ticks: { color: css('--muted'), maxTicksLimit: 5, callback: (v) => number.format(v) } },
                },
                plugins: {
                    legend: { display: false },
                    threshold: { value: sensor.threshold },
                    tooltip: { displayColors: false, callbacks: { title: ([p]) => formatTime(p.parsed.x, true), label: (p) => `${number.format(p.parsed.y)} ${sensor.unit}` } },
                },
            },
            plugins: [crosshair, threshold],
        });
    }

    async function getJson(url) {
        const response = await fetch(url, { headers: { Accept: 'application/json' } });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
    }

    async function updateCharts() {
        const requested = range;
        const { series } = await getJson(`${seriesUrl}?range=${requested}`);
        if (requested !== range) return; // Ondertussen is een andere periode gekozen

        const hours = { '1u': 1, '24u': 24, '7d': 168 }[range];
        for (const { id } of sensors) {
            const chart = charts[id];
            chart.data.datasets[0].data = series[id].map(([x, y]) => ({ x, y }));
            chart.options.scales.x.min = Date.now() - hours * 3600e3;
            chart.options.scales.x.max = Date.now();
            chart.update();
            chart.canvas.parentElement.querySelector('.empty').hidden = series[id].length > 0;
        }
    }

    async function updateStatus() {
        for (const sensor of (await getJson(statusUrl)).sensors) {
            const tile = document.querySelector(`[data-sensor="${sensor.id}"]`);
            tile.dataset.status = sensor.status;
            tile.querySelector('[data-value]').textContent = sensor.value === null ? '–' : valueFormat.format(sensor.value);
            tile.querySelector('[data-status-text]').textContent = sensor.status_text;
        }
    }

    async function refresh(...tasks) {
        const results = await Promise.allSettled(tasks.map((task) => task()));
        document.getElementById('error').hidden = results.every((r) => r.status === 'fulfilled');
    }

    for (const button of document.querySelectorAll('[data-range]')) {
        button.addEventListener('click', () => {
            range = button.dataset.range;
            document.querySelectorAll('[data-range]').forEach((b) => b.setAttribute('aria-pressed', b === button));
            refresh(updateCharts);
        });
    }

    function createCharts() {
        for (const sensor of sensors) {
            charts[sensor.id]?.destroy();
            charts[sensor.id] = createChart(sensor);
        }
        refresh(updateCharts);
    }

    createCharts();
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', createCharts);
    setInterval(() => document.hidden || refresh(updateStatus), 10000);
    setInterval(() => document.hidden || refresh(updateCharts), 60000);
})();
